# 0008 Dialogs

Status: accepted; mount rule revised.

## Context

A dialog must appear above the page, make the rest of it inert and return focus when it closes, wherever its markup is.

## Decision

- Every dialog uses the `Dialog` wrapper around a native `<dialog>` opened with `showModal()`. The browser places it in the top layer, makes the page inert and closes it on Escape. The wrapper returns focus to the control that opened it, or to a fallback if that control is gone.
- Dialogs of the whole page (shortcuts, provenance, linked MRI, statistics, a user's scan, feedback) are mounted by the regions in `src/app/regions/`.
- A dialog that belongs to one section, such as the comparison of donor sections, is mounted by that section. We first required every dialog to be mounted at the root of the app, which the top layer makes unnecessary.

## Consequences

Whether a dialog is open is stored by the feature that owns it. The WebGL canvases of the linked MRI exist only while its dialog is open.
