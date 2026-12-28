# 0006 Phone sheet

Status: accepted.

## Context

On a phone the workspace is a sheet over the brain, with three rest positions: peek, half and full. The APG has no pattern for a bottom sheet, and its window splitter describes a continuous ratio.

## Decision

- The sheet is a non-modal region. It has no dialog role and does not trap focus, and the brain behind it remains usable.
- The handle is a button with `aria-controls`, named for what a press does ("Expand panel" or "Collapse panel"). It steps through peek, half, full and back to peek. It is the alternative to dragging that WCAG 2.5.7 requires.
- At peek the panels are `visibility: hidden`, which removes them from the Tab order and the accessibility tree. If focus is in a panel when the layout changes to the sheet, the sheet opens to half. If the sheet settles at peek, focus moves to the handle.
- A change of position that the user makes directly is announced. Changes that follow from a resize or another action are not.
- With reduced motion, or from the keyboard, the sheet moves without animation.

## Consequences

The sheet reports how much of the canvas it covers and does not resize the canvas. In landscape the same sheet opens from the side ([0011](0011-side-sheet-on-narrow-landscape.md)).
