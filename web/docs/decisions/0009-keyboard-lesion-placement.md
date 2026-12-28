# 0009 Placing a lesion from the keyboard

Status: proposed.

## Context

**Add** › **Lesion** places its sphere only by a click on the brain or on a cut face. The lesion and its report therefore cannot be reached from the keyboard (WCAG 2.1.1, level A). **Coordinate** is no substitute, because it places a sphere at a published MNI coordinate.

## Options

1. _Place at the selected region._ While a region is selected, the Lesion popover offers a button that places the sphere at the region's centroid. The selection can be reached from the keyboard, and every region has a published centroid. The centre is limited to those points.
2. _Typed coordinates._ Three fields take a point in the subject's surface RAS millimetres. Any point is possible, but the user must know that space.
3. _Enter on the canvas._ Enter places the sphere on the surface at the centre of the view. No control is added, but the centre of the view is not marked.

## Recommendation

Option 1, with the placement announced as a click's is. It adds one button and no coordinate space. A browser test should place a lesion with the keyboard alone.
