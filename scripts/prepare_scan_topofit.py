"""TopoFit and its template alignment as ONNX graphs, for the surfaces of a reader's scan.

Run with FreeSurfer 8.2's Python and onnx 1.16.2. fspython resets PYTHONPATH, so call
its interpreter directly:

    FS=$FREESURFER_HOME; PYTHONPATH=$FS/python/packages:<onnx> \
        $FS/python/bin/python3 scripts/prepare_scan_topofit.py data/cdmd/mri/orig.mgz

Writes web/src/lib/core/user-scan/topofit/:
- align.onnx, topofit.onnx: deepsurfer's two models, weights only;
- template.json: the template-alignment source points, the template's 120 base
  triangles, its left-to-right affine, its voxel-to-world matrix and the convex hull
  of its vertices, which bounds the hemisphere crop. Prettier formats it.

The models run once on the image as `dsurffe fit-cortex` does, and each model's
inputs and outputs are recorded. Ops that ONNX on WebGPU lacks are then replaced:
- EdgeConv (a kernel-1 conv of [x_v, x_u - x_v], then the mean over edges into v)
  becomes (W1 - W2) x_v + W2 mean_u(x_u) + b, over a padded neighbour table;
- mesh pooling (scatter_reduce amax) becomes a padded gather and a max;
- grid_sample becomes trilinear interpolation from gathers (align_corners, zeros);
- each 3x3x3 Conv3d becomes three Conv2Ds over depth slices, because
  onnxruntime-web's WebGPU provider has no fast Conv3D.
The neighbour and pooling tables are graph inputs, rebuilt in the browser from the
120 base triangles (topology.ts). The replaced models must reproduce the recorded
outputs within TOLERANCE_MM before they are exported.
"""

import json
import sys
from pathlib import Path

import deepsurfer.surf.conv as conv_mod
import deepsurfer.surf.deform as deform_mod
import deepsurfer.surf.template as template_mod
import numpy as np
import surfa as sf
import torch
from deepsurfer.modules.align import load_alignment_model
from deepsurfer.modules.topofit import load_topofit_model
from scipy.spatial import ConvexHull

OUT = Path(__file__).resolve().parents[1] / "web/src/lib/core/user-scan/topofit"
# The replaced models against deepsurfer's own, in mm: crop voxels are 1 mm.
TOLERANCE_MM = 1e-3


def record(models, image):
    """Each model's input tensors and outputs on one image, as `dsurffe fit-cortex`."""
    records = {name: [] for name in models}
    for name, model in models.items():
        model.register_forward_hook(
            lambda m, args, output, name=name: records[name].append(
                ([a.detach().clone() for a in args], output)
            )
        )
    affines = models["align"].estimate(image)
    for hemi in ("lh", "rh"):
        models["topofit"].estimate(image, affines[hemi], hemi=hemi)
    return records


def unique_edges(faces):
    """Sorted unique edges, each in the direction of its first occurrence in the faces."""
    edges = np.stack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]], 1)
    edges = edges.reshape(-1, 2)
    _, first = np.unique(np.sort(edges, 1), axis=0, return_index=True)
    return edges[first]


def subdivide(faces, edges, nv):
    """Midpoint subdivision; the midpoint of edge i is vertex nv + i."""
    pairs = np.sort(edges, 1)
    keys = pairs[:, 0] * (1 << 20) + pairs[:, 1]

    def mid(a, b):
        key = np.minimum(a, b) * (1 << 20) + np.maximum(a, b)
        return nv + np.searchsorted(keys, key)

    a, b, c = faces.T
    ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
    quads = ((ab, bc, ca), (ab, ca, a), (bc, ab, b), (ca, bc, c))
    return np.concatenate([np.stack(t, 1) for t in quads])


def padded(target, n):
    """Rows of `target` grouped by value: (n, K) row indices, padded with the first."""
    target = target.long()
    order = torch.argsort(target, stable=True)
    counts = torch.bincount(target, minlength=n)
    width = int(counts.max())
    starts = torch.cumsum(counts, 0) - counts
    slot = torch.arange(len(target)) - starts[target[order]]
    table = torch.full((n, width), -1, dtype=torch.long)
    table[target[order], slot] = order
    first = table[:, :1].clone()
    first[first < 0] = 0
    return torch.where(table < 0, first, table), counts


def template_tables(topologies):
    """Graph inputs per resolution r: neighbor_table and edge_count, and below the top
    resolution edges and pool_table."""
    faces = topologies[0].faces.numpy()
    names, values = [], []
    for r, topology in enumerate(topologies):
        edges = unique_edges(faces)
        if not np.array_equal(edges, topology.unique_edges.numpy()):
            raise ValueError(f"Resolution {r}: the edges differ from deepsurfer's.")
        nv = topology.nv
        target = torch.from_numpy(np.concatenate([edges[:, 0], edges[:, 1]]))
        source = torch.from_numpy(np.concatenate([edges[:, 1], edges[:, 0]]))
        edge_table, edge_count = padded(target, nv)
        group = [
            ("neighbor_table", source[edge_table]),
            ("edge_count", edge_count.float()[:, None]),
        ]
        if r < len(topologies) - 1:
            group.insert(0, ("edges", edges))
            pooled = np.concatenate([np.arange(nv), edges[:, 0], edges[:, 1]])
            into = np.concatenate([np.arange(nv), np.tile(nv + np.arange(len(edges)), 2)])
            rows, _ = padded(torch.from_numpy(pooled), nv)
            group.append(("pool_table", torch.from_numpy(into)[rows]))
            faces = subdivide(faces, edges, nv)
        for name, value in group:
            value = torch.as_tensor(value)
            names.append(f"{name}_{r}")
            values.append(value if value.is_floating_point() else value.int())
    return names, values


def use_tables(topologies, values):
    """Point every topology at its graph-input tables."""
    values = iter(values)
    for r, topology in enumerate(topologies):
        top = r == len(topologies) - 1
        edges = None if top else next(values)
        neighbor_table, edge_count = next(values), next(values)
        pool_table = None if top else next(values)
        topology.unique_edges = edges
        width = torch.arange(neighbor_table.shape[1], dtype=edge_count.dtype)
        mask = (width[None] < edge_count).float()[..., None]
        topology._onnx = (neighbor_table, mask, edge_count, pool_table)


def edge_conv_forward(self, features, topology):
    neighbors, mask, count, _ = topology._onnx
    weight = self.conv1d.weight[..., 0]
    local_weight = weight[:, : self.in_channels]
    edge_weight = weight[:, self.in_channels :]
    mean = (features[neighbors] * mask).sum(1) / count
    reduced = (
        features @ (local_weight - edge_weight).T
        + mean @ edge_weight.T
        + self.conv1d.bias
    )
    return self.activation(reduced) if self.activation is not None else reduced


def pool(self, features, zeros=None, reduce="max"):
    if reduce not in ("max", "amax"):
        raise ValueError(f"The port pools by maximum, not {reduce}.")
    return features[self._onnx[3]].amax(1)


def sample_grid(data, points, gridshape=None):
    """Trilinear interpolation, zero outside. float32 index arithmetic (exact below
    2**24 voxels) and one int32 cast per corner: WebGPU has no int64."""
    shape = torch._shape_as_tensor(data)[1:].to(points.dtype)
    channels = data.shape[0]
    flat = data.reshape(channels, -1)
    base = torch.floor(points)
    frac = points - base
    result = 0
    for corner in range(8):
        offset = ((corner >> 2) & 1, (corner >> 1) & 1, corner & 1)
        index = base + torch.tensor(offset, dtype=points.dtype)
        clipped = torch.minimum(torch.clamp(index, min=0), shape - 1)
        inside = (clipped == index).to(points.dtype)
        weight = 1
        for axis, o in enumerate(offset):
            weight = weight * (frac[:, axis] if o else 1 - frac[:, axis])
        weight = weight * (inside[:, 0] * inside[:, 1] * inside[:, 2])
        linear = (clipped[:, 0] * shape[1] + clipped[:, 1]) * shape[2] + clipped[:, 2]
        result = result + flat[:, linear.int()].T * weight[:, None]
    return result


def conv3d_forward(self, x):
    """3x3x3 convolution (stride 1, padding 1) as three Conv2Ds over depth slices."""
    if (
        self.kernel_size != (3, 3, 3) or self.padding != (1, 1, 1) or self.stride != (1, 1, 1)
        or self.dilation != (1, 1, 1) or self.groups != 1 or x.shape[0] != 1
    ):
        raise ValueError("The port covers 3x3x3 convolutions of stride 1 and padding 1, one volume at a time.")
    depth = x.shape[2]
    slices = torch.nn.functional.pad(x, (0, 0, 0, 0, 1, 1))[0].transpose(0, 1)
    conv2d = torch.nn.functional.conv2d
    y = conv2d(slices[0:depth], self.weight[:, :, 0], self.bias, padding=1)
    for k in (1, 2):
        y = y + conv2d(slices[k : k + depth], self.weight[:, :, k], padding=1)
    return y.transpose(0, 1).unsqueeze(0)


class TopoFit(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, image, affine, *tables):
        m = self.model
        use_tables(m.topology_collection, tables)
        image_shape = torch._shape_as_tensor(image)[1:].float()
        vertices = (affine @ m.template_vertices.T).T[:, :-1]
        features = m.image_net(image.unsqueeze(0)).squeeze(0)
        for i, block in enumerate(m.deformation_blocks):
            vertices = block(features, vertices, image_shape=image_shape)
            if m.block_should_upsample[i]:
                resolution = m.graph_block_resolutions[i]
                vertices = m.topology_collection[resolution].upsample(vertices)
        exterior = m.pial_deformation_block(features, vertices, image_shape=image_shape)
        return vertices, exterior


class Align(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, image, vox2world):
        # Barycentres from marginal sums: the model's weighted means, without three
        # image-sized coordinate grids in the graph.
        m = self.model
        features = m.unet(image.unsqueeze(0)).squeeze(0)
        mass = features.sum((1, 2, 3)) + 1e-6
        axes = []
        for keep in range(3):
            marginal = features.sum([d for d in (1, 2, 3) if d != keep + 1])
            index = torch.arange(marginal.shape[-1], dtype=marginal.dtype)
            axes.append((marginal * index).sum(-1) / mass)
        target = torch.cat([torch.stack(axes, dim=-1), m.ones], dim=-1)
        return (vox2world @ target.T).T, mass


def template(align, topofit):
    mesh = topofit.template_mesh
    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    source = torch.cat([align.world_source_points(), align.ones], dim=-1)
    return {
        "template_vox2world": np.asarray(mesh.geom.vox2world.matrix).tolist(),
        "left_to_right": np.asarray(topofit.left2right.matrix).tolist(),
        "template_hull": np.round(vertices[ConvexHull(vertices).vertices], 6).tolist(),
        "base_faces": topofit.topology_collection[0].faces.numpy().tolist(),
        "align_source": source.detach().numpy().tolist(),
    }


def main():
    torch.set_num_threads(4)
    device = torch.device("cpu")
    align = load_alignment_model(device)
    topofit = load_topofit_model(device)
    records = record({"align": align, "topofit": topofit}, sf.load_volume(sys.argv[1]))

    conv_mod.EdgeConv.forward = edge_conv_forward
    template_mod.TemplateMeshTopology.pool = pool
    deform_mod.sample_grid = sample_grid
    torch.nn.Conv3d.forward = conv3d_forward

    wrapped = TopoFit(topofit).eval()
    names, tables = template_tables(topofit.topology_collection)
    with torch.no_grad():
        for hemi, ((image, affine), result) in zip(("lh", "rh"), records["topofit"]):
            interior, exterior = wrapped(image, affine, *tables)
            for name, ours in (("interior", interior), ("exterior", exterior)):
                error = float((ours - result[name]).abs().max())
                print(f"{hemi} {name}: {error:.2e} mm from deepsurfer's")
                if not error <= TOLERANCE_MM:
                    raise SystemExit(f"{hemi} {name}: {error:.2e} mm from deepsurfer's, over {TOLERANCE_MM:g}.")
        (image, vox2world), (source, target, _) = records["align"][0]
        aligned, _ = Align(align).eval()(image, vox2world)
        error = float((aligned - target).abs().max())
        print(f"align target: {error:.2e} mm from deepsurfer's")
        if not error <= TOLERANCE_MM:
            raise SystemExit(f"align target: {error:.2e} mm from deepsurfer's, over {TOLERANCE_MM:g}.")
        ones = torch.cat([align.world_source_points(), align.ones], dim=-1)
        if not torch.equal(ones, source):
            raise SystemExit("The align source points differ from deepsurfer's.")

        image, affine = records["topofit"][0][0]
        torch.onnx.export(
            wrapped,
            (image, affine, *tables),
            str(OUT / "topofit.onnx"),
            opset_version=17,
            input_names=["image", "affine", *names],
            output_names=["interior", "exterior"],
            dynamic_axes={"image": {1: "x", 2: "y", 3: "z"}},
        )
        image, vox2world = records["align"][0][0]
        torch.onnx.export(
            Align(align).eval(),
            (image, vox2world),
            str(OUT / "align.onnx"),
            opset_version=17,
            input_names=["image", "vox2world"],
            output_names=["target", "mass"],
        )
    (OUT / "template.json").write_text(json.dumps(template(align, topofit)) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
