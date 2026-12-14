"""public/scan-tools/NOTICE.txt: the tools' modifications, FreeSurfer's Part B and the licence
texts of the third-party code the tools link (wasm-ld --trace of each tool).

usage: notice.py <freesurfer-home> <freesurfer-src> <itk-src> <emscripten-root> <out>

<emscripten-root> holds Emscripten's LICENSE and system/, and cache/ with its zlib port.
"""

import re
import sys
from pathlib import Path

FS_HOME, SRC, ITK, EM, OUT = (Path(a) for a in sys.argv[1:6])
FS_DOCS = FS_HOME / "docs"
VXL = ITK / "Modules/ThirdParty/VNL/src/vxl"

PREFACE = (
    'All or portions of this licensed product (such portions are the "Software") have been '
    "obtained under license from The General Hospital Corporation and are subject to the "
    "following terms and conditions:"
)

# The BSD licence of hostap's README, which base64.cpp's header refers to.
HOSTAP_BSD = """Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

3. Neither the name(s) of the above-listed copyright holder(s) nor the
   names of its contributors may be used to endorse or promote products
   derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE."""


def text(path):
    return Path(path).read_text(encoding="utf-8", errors="replace").strip("\n")


def header(path, start, end):
    """The lines of a source file's leading comment from the one matching start to the one matching end."""
    lines = text(path).splitlines()
    first = next(i for i, line in enumerate(lines) if re.search(start, line))
    last = next(i for i in range(first, len(lines)) if re.search(end, lines[i]))
    return "\n".join(lines[first : last + 1])


MODIFIED = """\
mris_remesh, mris_smooth, mris_inflate, mris_curvature, mris_place_surface,
mris_sphere and mris_register in this folder (<tool>.js and <tool>.wasm) are MODIFIED VERSIONS of
the programs of the same names in FreeSurfer 8.2.0 (tag v8.2.0 of
https://github.com/freesurfer/freesurfer). They are not the original FreeSurfer
programs. They were modified as follows:
- compiled to WebAssembly with Emscripten 7.0.1, without OpenMP, without ITK's
  image classes (FS_NO_ITK) and without FIPS_SUPPORT;
- platform conditionals and the version string extended to Emscripten.
The licence check (chklc) is kept: each tool reads the user's own FreeSurfer
licence file, from https://surfer.nmr.mgh.harvard.edu/registration.html.
The patch, the build and this notice's sources are in the Planum repository,
scripts/scan-tools/ (https://github.com/JoshuaDuq/planumatlas).

lh.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif and its rh counterpart are
FreeSurfer 8.2.0's folding atlases (average/), unmodified.

The complete FreeSurfer Software License Agreement is at
https://planumatlas.com/models/licenses/FreeSurfer.html. Its Part B applies to the
tools and the atlases and is reproduced here as it requires."""
THIRD_PARTY = """\
MGH's licence grants no rights in the software below; each is distributed under
its own terms, reproduced here."""

sla = text(FS_DOCS / "license.freesurfer_SLA.txt")
part_b = sla[sla.index("PART B.") : sla.index("PART C.")].strip()

components = [
    (
        "FreeSurfer 8.2.0 contributions: DICOMRead.cpp",
        "Some functions copyright (c) Joerg-R. Hill, December 2000, distributed by MGH as part of FreeSurfer under the Software License above.",
    ),
    (
        "ITK 4.13.0 (VNL numerics: vnl, vnl_algo, vcl)",
        text(ITK / "NOTICE") + "\n\n" + text(ITK / "LICENSE"),
    ),
    ("VXL (VNL, as distributed with ITK)", text(FS_DOCS / "license.vxl.txt")),
    (
        "netlib routines of VXL's v3p_netlib (BLAS, LINPACK, EISPACK, LAPACK, L-BFGS), translated by f2c",
        "LAPACK routines:\n\n" + text(FS_DOCS / "license.lapack.txt"),
    ),
    ("libf2c (f2c runtime, in v3p_netlib)", text(VXL / "v3p/netlib/libf2c/Notice")),
    (
        "Independent JPEG Group's libjpeg",
        "This software is based in part on the work of the Independent JPEG Group.\n\n"
        + text(SRC / "packages/jpeg/LICENSE"),
    ),
    ("LibTIFF", text(SRC / "packages/tiff/LICENSE")),
    ("libxml2", text(SRC / "packages/xml2/LICENSE")),
    ("Expat", text(SRC / "packages/expat/LICENSE")),
    ("MINC", text(SRC / "packages/minc/LICENSE")),
    ("netCDF", text(SRC / "packages/netcdf/LICENSE")),
    ("NrrdIO (Teem)", text(SRC / "packages/nrrdio/copyright.NrrdIO")),
    (
        "RSNA/Washington University CTN DICOM library (packages/dicom)",
        header(
            SRC / "packages/dicom/dcm.c", r"Copyright \(C\) 1993", r"copyright notice\."
        ),
    ),
    ("dcm2niix", text(FS_DOCS / "license.dcm2niix.txt")),
    (
        "cJSON (in dcm2niix)",
        header(
            SRC / "packages/dcm2niix/cJSON.cpp",
            r"Copyright \(c\) 2009",
            r"THE SOFTWARE\.",
        ),
    ),
    (
        "NanoJPEG (ujpeg, in dcm2niix)",
        header(
            SRC / "packages/dcm2niix/ujpeg.cpp",
            r"Copyright \(c\) 2009",
            r"IN THE SOFTWARE\.",
        ),
    ),
    (
        "base64 (in dcm2niix)",
        header(
            SRC / "packages/dcm2niix/base64.cpp",
            r"Copyright \(c\) 2005",
            r"BSD license",
        )
        + "\n\n"
        + HOSTAP_BSD,
    ),
    ("NIfTI-1 I/O library (nifti1_io, znzlib)", text(FS_DOCS / "license.nifti.txt")),
    ("GIFTI I/O library (gifticlib)", text(FS_DOCS / "license.gifti.txt")),
    ("Cephes Math Library", "Copyright 1984, 1987, 1995 by Stephen L. Moshier."),
    (
        "zlib 1.4 (Emscripten port)",
        header(
            next((EM / "cache/ports/zlib").glob("*/zlib.h")),
            r"Copyright \(C\)",
            r"madler@alumni",
        ),
    ),
    ("Emscripten runtime and system libraries", text(EM / "LICENSE")),
    ("musl libc (in Emscripten)", text(EM / "system/lib/libc/musl/COPYRIGHT")),
    ("libc++ (in Emscripten)", text(EM / "system/lib/libcxx/LICENSE.TXT")),
    ("libc++abi (in Emscripten)", text(EM / "system/lib/libcxxabi/LICENSE.TXT")),
    (
        "compiler-rt builtins (in Emscripten)",
        text(EM / "system/lib/compiler-rt/LICENSE.TXT"),
    ),
    (
        "dlmalloc (in Emscripten)",
        "Written by Doug Lea and released to the public domain, as explained at http://creativecommons.org/publicdomain/zero/1.0/",
    ),
]

rule = "=" * 78
parts = [
    'FreeSurfer surface-registration tools of Planum\'s "Your scan"',
    rule,
    "",
    MODIFIED,
    "",
    rule,
    PREFACE,
    "",
    part_b,
    "",
    rule,
    "Third-party software linked into the tools",
    rule,
    "",
    THIRD_PARTY,
]
for name, body in components:
    parts += ["", "-" * 78, name, "-" * 78, "", body]
OUT.write_text("\n".join(parts) + "\n", encoding="utf-8")
print(OUT, OUT.stat().st_size)
