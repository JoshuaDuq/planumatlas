# 0004 Tabs with manual activation

Status: accepted.

## Context

Choosing a mode can replace the whole scene. **Tracts**, for example, loads the diffusion data. With automatic activation, moving past a tab with the arrow keys would load it.

## Decision

- The tablist follows the APG Tabs pattern with manual activation: the arrows, Home and End move focus, with wrapping, and Enter, Space or a click selects.
- There is one tablist, and each panel is labelled by its tab.
- The tablist is one Tab stop, on the selected mode at entry. Tab and Shift+Tab leave it in one step, and the Tab stop then returns to the selected mode.
- The page's own Up and Down shortcuts do not act while focus is on a tab.

## Consequences

The tablist in `Workspace.svelte` is our own. Bits UI's version added an empty panel for each mode and did not report a press on the selected mode, which here returns to the list.
