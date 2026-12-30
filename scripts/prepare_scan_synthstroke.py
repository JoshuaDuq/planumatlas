"""SynthStroke's network as an ONNX graph, to suggest a lesion's outline on a reader's scan.

Run with torch 2.8, onnx 1.24, onnxruntime, scipy and nibabel, on a checkout of the SPM toolbox at COMMIT:

    git clone https://github.com/liamchalcroft/SynthStrokeSPM data/cache/synthstroke-spm
    python scripts/prepare_scan_synthstroke.py data/cache/synthstroke-spm

Writes web/src/lib/core/user-scan/lesion/synthstroke.onnx. The toolbox ships the weights as a MATLAB
dlnetwork (data/unet.mat), imported from ONNX. Its convolutions and PReLU slopes are read from that
file and put back in MONAI's UNet as the PyTorch repository configures it (liamchalcroft/SynthStroke,
synthstroke_model.py `ModelConfig`). Two ops are rewritten, each computing the same numbers:
- PReLU with one slope: LeakyReLU with that slope;
- the softmax's lesion class: 1 / (1 + the sum of exp(other - lesion)), so the graph returns one
  channel and transposes none.
The graph must match the softmax within TOLERANCE, and outline the toolbox's own test scan at
MINIMUM_DICE against its manual mask, before it is written. Weights are stored as float16 and cast
back to float32 in the graph, as CerebNet's (prepare_scan_cerebnet.py).
"""

import hashlib
import io
import struct
import subprocess
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import onnx
import onnxruntime
import scipy.io
import torch
import torch.nn.functional as F

from prepare_scan_cerebnet import float16_storage

OUT = (
    Path(__file__).resolve().parents[1]
    / "web/src/lib/core/user-scan/lesion/synthstroke.onnx"
)
COMMIT = "a25beb4782a80d46cead0154930e67a2d60606c3"
WEIGHTS = "cb01182844862cd80bbe304a6ce4e721b6ca5bfe693703c72e5f24e4fa73b482"
SIDE = 192
LEVELS = 5
LESION = 5
THRESHOLD = 0.167
TOLERANCE = 1e-4
MINIMUM_DICE = 0.8


def matlab_objects(path):
    """The property values of the dlnetwork `path` holds: MATLAB keeps an object's in a nameless
    variable at the end of the file (its function workspace), itself a MAT-file without a header."""
    workspace = scipy.io.loadmat(path)["__function_workspace__"].tobytes()
    header = io.BytesIO()
    scipy.io.savemat(header, {"x": np.zeros(1)})
    # Eight bytes of version, then the first element: its type, its length and its data.
    length = struct.unpack("<I", workspace[12:16])[0]
    inner = scipy.io.loadmat(
        io.BytesIO(header.getvalue()[:128] + workspace[8 : 16 + length])
    )
    return inner["__function_workspace__"]["MCOS"][0, 0][0]["_ObjectMetadata"].ravel()


def parameters(path):
    """The convolutions in the network's order, and the PReLU slopes."""
    convolutions, scalars = [], []
    for value in matlab_objects(path):
        if not isinstance(value, np.ndarray):
            continue
        if "Weights" in (value.dtype.names or ()):
            weights, bias = (
                value[key].ravel()[0]["Value"].ravel()[0] for key in ("Weights", "Bias")
            )
            # MATLAB keeps a kernel's three axes first, then PyTorch's two channel axes reversed.
            convolutions.append(
                (
                    torch.from_numpy(
                        np.ascontiguousarray(weights.transpose(4, 3, 0, 1, 2))
                    ),
                    torch.from_numpy(bias.ravel().copy()),
                )
            )
        elif value.dtype == np.float32 and value.size == 1:
            scalars.append(float(value.ravel()[0]))
    # The other scalars are the instance norms' epsilon and exponent, and the crop of each
    # transposed convolution.
    slopes = [s for s in scalars if s not in (0.5, 4.0) and abs(s - 1e-5) > 1e-9]
    if (len(convolutions), len(slopes)) != (4 * LEVELS + 1, 3 * LEVELS):
        raise SystemExit("unet.mat does not hold the network this script rebuilds")
    return convolutions, slopes


class UNet(torch.nn.Module):
    """MONAI's UNet with one residual unit a level: logits, or the lesion's probability."""

    def __init__(self, convolutions, slopes):
        super().__init__()
        self.weights = torch.nn.ParameterList([w for w, _ in convolutions])
        self.biases = torch.nn.ParameterList([b for _, b in convolutions])
        self.slopes = slopes

    def conv(self, x, n, stride=1):
        return F.conv3d(x, self.weights[n], self.biases[n], stride, 1)

    def act(self, x, n):
        return F.leaky_relu(F.instance_norm(x, eps=1e-5), self.slopes[n])

    def logits(self, x):
        skips = []
        for level in range(LEVELS):
            x = self.act(self.conv(x, 2 * level + 1, 2), level) + self.conv(
                x, 2 * level, 2
            )
            skips.append(x)
        x = self.act(self.conv(x, 2 * LEVELS), LEVELS) + x
        for level in range(LEVELS):
            up, unit = 2 * LEVELS + 1 + 2 * level, LEVELS + 1 + 2 * level
            x = torch.cat([skips[-1 - level], x], 1)
            x = F.conv_transpose3d(x, self.weights[up], self.biases[up], 2, 1, 1)
            x = self.act(x, unit)
            y = self.conv(x, up + 1)
            x = (y if level == LEVELS - 1 else self.act(y, unit + 1)) + x
        return x

    def forward(self, x):
        logits = self.logits(x)
        others, lesion = logits[:, :LESION], logits[:, LESION:]
        return 1 / (1 + torch.exp(others - lesion).sum(1, keepdim=True))


def equalized(volume, levels=64, bins=256):
    """MATLAB's histeq of a volume scaled to 0-1, then z-scored, as the toolbox prepares a scan."""
    scaled = (volume - volume.min()) / (volume.max() - volume.min())
    index = np.floor(scaled * (bins - 1) + 0.5).astype(int)
    counts = np.bincount(index.ravel(), minlength=bins).astype(float)
    wanted = np.arange(1, levels + 1) * volume.size / levels
    slack = np.minimum(np.append(counts[:-1], 0), np.insert(counts[1:], 0, 0)) / 2
    error = wanted[:, None] - np.cumsum(counts) + slack
    error[error < -volume.size * np.sqrt(np.finfo(float).eps)] = volume.size
    values = (error.argmin(0) / (levels - 1))[index]
    return ((values - values.mean()) / values.std()).astype(np.float32)


def centred(volume):
    """`volume` cropped or padded with zeros to SIDE on each axis, about its middle."""
    for axis, size in enumerate(volume.shape):
        if size > SIDE:
            start = -(-(size - SIDE) // 2)
            volume = np.take(volume, range(start, start + SIDE), axis)
        else:
            pad = [(0, 0)] * 3
            pad[axis] = ((SIDE - size) // 2, -(-(SIDE - size) // 2))
            volume = np.pad(volume, pad)
    return volume


def main():
    source = Path(sys.argv[1])
    commit = subprocess.run(
        ["git", "-C", str(source), "rev-parse", "HEAD"],
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()
    if commit != COMMIT:
        raise SystemExit(f"Expected SynthStrokeSPM at {COMMIT}, found {commit}.")
    weights = source / "data/unet.mat"
    if hashlib.sha256(weights.read_bytes()).hexdigest() != WEIGHTS:
        raise SystemExit("unet.mat checksum mismatch")
    model = UNet(*parameters(weights)).eval()

    scan = nib.load(source / "test_input/mprage_img.nii").get_fdata(dtype=np.float32)
    manual = centred(
        np.asarray(nib.load(source / "test_input/manual_seg.nii").dataobj) > 0.5
    )
    x = torch.from_numpy(centred(equalized(scan))[None, None])
    OUT.parent.mkdir(exist_ok=True)
    torch.onnx.export(
        model,
        x,
        str(OUT),
        opset_version=17,
        input_names=["t1"],
        output_names=["lesion"],
        dynamo=False,
    )
    onnx.save(float16_storage(onnx.load(OUT)), OUT)

    with torch.no_grad():
        reference = torch.softmax(model.logits(x), 1)[:, LESION:].numpy()
        rewritten = model(x).numpy()
    error = float(np.abs(rewritten - reference).max())
    session = onnxruntime.InferenceSession(str(OUT), providers=["CPUExecutionProvider"])
    (stored,) = session.run(None, {"t1": x.numpy()})
    found = stored[0, 0] > THRESHOLD
    dice = (
        2
        * np.count_nonzero(found & manual)
        / (np.count_nonzero(found) + np.count_nonzero(manual))
    )
    print(
        f"{error:.1e} from the softmax; Dice {dice:.3f} on the toolbox's test scan; {OUT.stat().st_size} bytes"
    )
    if not (error <= TOLERANCE and dice >= MINIMUM_DICE):
        OUT.unlink()
        raise SystemExit("The converted network does not reproduce SynthStroke's.")


if __name__ == "__main__":
    main()
