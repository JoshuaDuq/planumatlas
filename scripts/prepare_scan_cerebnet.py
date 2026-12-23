"""CerebNet's three networks as ONNX graphs, for the cerebellar lobules of a reader's scan.

Run with FreeSurfer 8.2's Python (its torch) and onnx 1.16.2, on FastSurfer v2.6.0's source and
CerebNet checkpoints as scripts/segment_cerebellum.py pins them:

    FS=$FREESURFER_HOME; PYTHONPATH=<onnx> $FS/python/bin/python3 \
        scripts/prepare_scan_cerebnet.py data/cache/fastsurfer/src data/cdmd/mri

Writes web/src/lib/core/user-scan/cerebnet/cerebnet-<plane>.onnx: FastSurferCNN as CerebNet
builds it (CerebNet/models), with the ops onnxruntime-web's WebGPU provider lacks rewritten. Each
change computes the same numbers:
- max pooling with indices and max unpooling (PyTorch 2.1's exporter has no max_unpool2d): the
  2 x 2 window's four pixels as strided slices, their maximum, and masks of the first maximum in
  PyTorch's scan order (its kernel keeps a value only when strictly greater); unpooling places the
  decoder's input at the masked pixel and zero elsewhere, through pixel_shuffle;
- maxout (unsqueeze, cat, max over the new axis): an elementwise maximum;
- PReLU with one slope: LeakyReLU with that slope.
The rewritten networks must give FastSurfer's modules' logits within TOLERANCE of their largest,
on stacks cut from CDMD's T1 around its cerebellum, before they are exported. Their float32
weights are then stored as float16, each cast back to float32 in the graph: onnxruntime folds the
casts when it creates a session, so the networks compute in float32 and only the download halves.
"""

import hashlib
import importlib.util
import logging
import subprocess
import sys
import types
from pathlib import Path

import nibabel as nib
import numpy as np
import onnx
import torch
import torch.nn.functional as F
from onnx import TensorProto, helper, numpy_helper

OUT = Path(__file__).resolve().parents[1] / "web/src/lib/core/user-scan/cerebnet"
PLANES = ("axial", "coronal", "sagittal")
COMMIT = "1dc024735371f65bc4b94a272cf596be6ddf4f21"
# Zenodo 10.5281/zenodo.10390742, as scripts/segment_cerebellum.py pins them.
CHECKPOINTS = {
    "axial": "7e93f3e69dc6a8e7b11d223b59069a9f09f7f48474eb3bd31ea70cee3f603e33",
    "coronal": "3a6fb6c3ea1b5f549d00f99840cc9dd406dd1c0552213c7871f5fc0ef5ca9036",
    "sagittal": "182a3984905035dd99eac640943292ce5a5872e77e0ba87823622758bc3fc495",
}
FILTERS = 64
SIDE = 128
# Of the largest logit: the rewrite reorders no sum, so only rounding differs.
TOLERANCE = 1e-4
CEREBELLUM = (7, 8, 46, 47)


def fastsurfer_networks(source):
    """CerebNet/models/networks.py, importable without FastSurfer's Python 3.12 utilities."""
    utils = types.ModuleType("FastSurferCNN.utils")
    utils.logging = types.SimpleNamespace(get_logger=logging.getLogger)
    sys.modules.update(
        {"FastSurferCNN": types.ModuleType("FastSurferCNN"), "FastSurferCNN.utils": utils}
    )
    for name in ("CerebNet", "CerebNet.models"):
        package = types.ModuleType(name)
        package.__path__ = [str(source / name.replace(".", "/"))]
        sys.modules[name] = package
    modules = {}
    for name in ("sub_module", "networks"):
        spec = importlib.util.spec_from_file_location(
            f"CerebNet.models.{name}", source / f"CerebNet/models/{name}.py"
        )
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
        modules[name] = module
    return modules["networks"]


def build(networks, source, plane):
    params = {
        "model_name": "FastSurferCNN",
        "num_classes": 17 if plane == "sagittal" else 28,
        "num_filters": FILTERS,
        "num_channels": 7,
        "kernel_h": 5,
        "kernel_w": 5,
        "kernel_c": 1,
        "stride_conv": 1,
        "pool": 2,
        "stride_pool": 2,
    }
    model = networks.build_model(params)
    checkpoint = source / f"checkpoints/CerebNet_{plane}_v1.0.0.pkl"
    if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != CHECKPOINTS[plane]:
        raise SystemExit(f"CerebNet checkpoint checksum mismatch: {checkpoint.name}")
    state = torch.load(checkpoint, map_location="cpu")["model_state"]
    model.load_state_dict(state)
    return model.eval()


def slope(prelu):
    (value,) = prelu.weight.detach().tolist()
    return value


def dense(block, x, first):
    """CompetitiveDenseBlock(Input).forward with elementwise maxima and LeakyReLU."""
    a = slope(block.prelu)
    if first:
        x0 = block.bn1(block.conv0(block.bn0(x)))
        x1 = block.bn2(block.conv1(F.leaky_relu(x0, a)))
        return block.bn3(block.conv2(F.leaky_relu(torch.maximum(x1, x0), a)))
    x1_max = torch.maximum(block.bn1(block.conv0(F.leaky_relu(x, a))), x)
    x2_max = torch.maximum(block.bn2(block.conv1(F.leaky_relu(x1_max, a))), x1_max)
    out = block.conv2(F.leaky_relu(x2_max, a))
    return out if block.outblock else block.bn3(out)


def pool(x):
    """2 x 2 max pooling and masks of the window's first maximum (a b / c d), from And and Not
    alone: the WebGPU provider has no Or."""
    a, b, c, d = x[:, :, 0::2, 0::2], x[:, :, 0::2, 1::2], x[:, :, 1::2, 0::2], x[:, :, 1::2, 1::2]
    m = torch.maximum(torch.maximum(a, b), torch.maximum(c, d))
    ma = a == m
    not_a = ~ma
    mb = (b == m) & not_a
    not_ab = not_a & ~mb
    mc = (c == m) & not_ab
    md = not_ab & ~mc
    return m, (ma, mb, mc, md)


def unpool(x, masks, size):
    """`size` is the pooled side as a constant, so the graph holds no shape ops, which the WebGPU
    provider places on the CPU."""
    zero = torch.zeros((), dtype=x.dtype)
    stacked = torch.stack([torch.where(m, x, zero) for m in masks], dim=2)
    return F.pixel_shuffle(stacked.reshape(-1, 4 * FILTERS, size, size), 2)


class Rewritten(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.m = model

    def forward(self, x):
        m = self.m
        skips = []
        for i, block in enumerate((m.encode1, m.encode2, m.encode3, m.encode4)):
            out = dense(block, x, first=i == 0)
            x, masks = pool(out)
            skips.append((out, masks))
        x = dense(m.bottleneck, x, first=False)
        decoders = (m.decode4, m.decode3, m.decode2, m.decode1)
        for level, (block, (skip, masks)) in enumerate(zip(decoders, reversed(skips))):
            x = dense(block, torch.maximum(unpool(x, masks, SIDE >> (4 - level)), skip), first=False)
        return m.classifier(x)


def stacks(subject, plane):
    """Sixteen 7-slice stacks along `plane` of the 128^3 box around the cerebellum of the subject's
    aseg, each scaled to 0-1 as CerebNet scales its stacks."""
    t1 = np.asarray(nib.load(subject / "orig.mgz").dataobj, dtype=np.float32)
    aseg = np.asarray(nib.load(subject / "aseg.mgz").dataobj)
    inside = np.argwhere(np.isin(aseg, CEREBELLUM))
    centre = (inside.min(0) + inside.max(0)) // 2
    lower = np.clip(centre - SIDE // 2, 0, np.array(t1.shape) - SIDE)
    box = t1[tuple(slice(start, start + SIDE) for start in lower)]
    # LIA voxel axes: axial slices along I-S (axis 1), coronal along A-P (2), sagittal along L-R (0).
    box = np.moveaxis(box, {"axial": 1, "coronal": 2, "sagittal": 0}[plane], 0)
    out = np.stack([box[n - 3 : n + 4] for n in range(8, SIDE - 8, 7)][:16])
    low = out.min(axis=(1, 2, 3), keepdims=True)
    high = out.max(axis=(1, 2, 3), keepdims=True)
    return torch.from_numpy((out - low) / np.maximum(high - low, 1e-6))


def float16_storage(model):
    """The float32 initializers stored as float16, each cast back in the graph; zero ones (padding
    planes) become ConstantOfShape nodes."""
    graph = model.graph
    keep, nodes = [], []
    for init in graph.initializer:
        array = numpy_helper.to_array(init)
        if init.data_type != TensorProto.FLOAT or array.size < 1024:
            keep.append(init)
        elif not array.any():
            shape = numpy_helper.from_array(np.array(array.shape, np.int64), f"{init.name}__shape")
            keep.append(shape)
            nodes.append(
                helper.make_node(
                    "ConstantOfShape",
                    [shape.name],
                    [init.name],
                    value=numpy_helper.from_array(np.zeros(1, np.float32)),
                )
            )
        else:
            half = numpy_helper.from_array(array.astype(np.float16), f"{init.name}__fp16")
            keep.append(half)
            nodes.append(helper.make_node("Cast", [half.name], [init.name], to=TensorProto.FLOAT))
    del graph.initializer[:]
    graph.initializer.extend(keep)
    existing = list(graph.node)
    del graph.node[:]
    graph.node.extend(nodes + existing)
    onnx.checker.check_model(model)
    return model


def main():
    source, subject = Path(sys.argv[1]), Path(sys.argv[2])
    commit = subprocess.run(
        ["git", "-C", str(source), "rev-parse", "HEAD"], check=True, capture_output=True, text=True
    ).stdout.strip()
    if commit != COMMIT:
        raise SystemExit(f"Expected FastSurfer v2.6.0 ({COMMIT}), found {commit}.")
    torch.set_num_threads(4)
    networks = fastsurfer_networks(source)
    for plane in PLANES:
        model = build(networks, source, plane)
        rewritten = Rewritten(model).eval()
        x = stacks(subject, plane)
        with torch.no_grad():
            reference, ported = model(x), rewritten(x)
        error = float((reference - ported).abs().max() / reference.abs().max())
        print(f"{plane}: {error:.2e} of the largest logit from FastSurfer's")
        if not error <= TOLERANCE:
            raise SystemExit(f"{plane}: the port differs from FastSurfer's model by {error:.2e}, over {TOLERANCE:g}.")
        path = OUT / f"cerebnet-{plane}.onnx"
        torch.onnx.export(
            rewritten,
            x[:2],
            str(path),
            opset_version=17,
            input_names=["stack"],
            output_names=["logits"],
            dynamic_axes={"stack": {0: "slices"}, "logits": {0: "slices"}},
            do_constant_folding=True,
        )
        onnx.save(float16_storage(onnx.load(path)), path)
        print(f"  wrote {path.name}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
