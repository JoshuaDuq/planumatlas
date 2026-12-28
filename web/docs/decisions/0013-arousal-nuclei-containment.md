# 0013 Containment check for the arousal nuclei

Status: accepted on 2026-11-17, after the first runs and before the revised check was applied.

## Context

Before placing the brainstem arousal nuclei on CDMD, we fixed two checks. The centroids of the dorsal raphe, ventral tegmental area (VTA) and periaqueductal grey had to lie within 3 mm of NextBrain's, and at least 95% of every nucleus had to lie in `aseg`'s Brain-Stem label (16).

Both methods failed the second check. SegmentAAN passed the first (1.23, 0.44 and 1.20 mm), but only 3.0% of its VTA, 54–65% of its pedunculotegmental nuclei and 89.6% of its periaqueductal grey lay in Brain-Stem. For SynthMorph's VTA the share was 28.9%.

The check was meant to detect a nucleus placed in the wrong tissue. However, `aseg` labels the ventral midbrain, which contains the VTA, as ventral diencephalon (VentralDC) and not as Brain-Stem. The check therefore rejected nuclei that were correctly placed.

## Decision

The envelope is `aseg`'s Brain-Stem (16) and left and right VentralDC (28, 60). At least 95% of each of the 16 sided nuclei must lie in it, and the published nuclei are restricted to it. The centroid check, the selection rule and the requirement that every nucleus pass are unchanged.

The ventricles stay outside the envelope. Part of the periaqueductal grey falls in the ventricle label, but counting ventricle as tissue would fit the check to this result.

## Outcome

We applied the revised check once, to the existing outputs. SegmentAAN's VTA and pedunculotegmental nuclei then lay at least 99% inside. Its periaqueductal grey lay 90.7% inside, with 9.0% in `aseg`'s 4th-Ventricle label, which includes the aqueduct. SynthMorph failed both checks (periaqueductal grey 82.7% inside, 17.3% in 4th-Ventricle). Neither method passed, and the nuclei were not published under this decision ([0014](0014-arousal-nuclei-grey-exception.md)). The [methods page](../../../docs/features/arousal-nuclei.md) reports the first and the revised check.
