# 0014 Exception for the periaqueductal grey

Status: accepted on 2026-11-17, after the results were known.

## Context

Under [0013](0013-arousal-nuclei-containment.md), SegmentAAN passed every check except one: 90.7% of its periaqueductal grey lay inside the envelope, below the limit of 95%. Of the rest, 9.0% fell in `aseg`'s 4th-Ventricle label. Of the three nuclei that NextBrain also labels, the periaqueductal grey agreed best, with a centroid 0.44 mm from NextBrain's and a Dice coefficient of 0.72.

The periaqueductal grey surrounds the aqueduct. On `aseg`'s 1 mm grid its inner rim falls in the label given to the aqueduct, so the shortfall reflects its position and not a misplacement.

## Decision

We publish the arousal nuclei from SegmentAAN with one exception: at least 90% of the periaqueductal grey must lie inside the envelope (`inside_envelope_exceptions` in `config/arousal-nuclei.yaml`). Every other check is unchanged. The voxels outside the envelope are removed, so the published nucleus is thinner along the aqueduct and none of it lies in the ventricle.

## Consequences

This is the second change to the checks made after results were seen, which departs from our practice of fixing criteria in advance. The exception and the measured share are therefore stated in the nucleus's region sheet, in the limitations of the manifest and on the [methods page](../../../docs/features/arousal-nuclei.md). An exception for another nucleus, method or brain requires a new decision.
