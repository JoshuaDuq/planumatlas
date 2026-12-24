import sys

import numpy as np
from nibabel.freesurfer.io import read_annot, read_geometry, read_morph_data

from brain_model.sources import ROOT, read_config

sys.path.insert(0, str(ROOT / "scripts"))
from correct_destrieux import crown_patch


def test_only_the_largest_crown_inside_the_sulcus_is_taken():
    # A strip of unit squares: vertices 2k and 2k+1 face each other across column k.
    columns = 10
    vertices = np.array([[k, side, 0] for k in range(columns) for side in (0, 1)], float)
    faces = np.array([f for k in range(0, 2 * columns - 2, 2) for f in ([k, k + 1, k + 2], [k + 1, k + 3, k + 2])])
    depth = np.repeat([-1, 1, -1, -1, -1, 0, -1, -1, -1, -1], 2)
    inside = np.repeat([True] * 8 + [False] * 2, 2)
    patch, area = crown_patch(vertices, faces, depth, inside)
    assert sorted(patch // 2) == [2, 2, 3, 3, 4, 4]
    assert np.isclose(area, 3)


def test_the_templates_right_superior_frontal_sulcus_holds_no_gyral_crown():
    source = read_config("mni152")["source_directory"]
    vertices, faces = read_geometry(source / "surf/rh.pial")
    labels, _, names = read_annot(source / "label/rh.aparc.a2009s.annot")
    _, area = crown_patch(
        vertices, faces, read_morph_data(source / "surf/rh.sulc"), labels == names.index(b"S_front_sup")
    )
    # The left sulcus, which FreeSurfer labelled without the error, holds at most 120 mm².
    assert area < 120
