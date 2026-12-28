# 0011 Side sheet on a narrow landscape screen

Status: accepted.

## Context

In landscape on a low screen (at most 480 CSS px high), the sheet opens from the side. Its rests are peek (216 px, or the width of the tabs), half (0.5 of the width) and full (0.62). The tabs measured about 370 px, so on a screen narrower than about 600 px the three rests were equal and the handle had no effect (WCAG 4.1.2). At 400% zoom on a 1280 × 1024 screen, which gives 320 × 256 CSS px, the sheet covered the brain and could not be moved off it (WCAG 1.4.10).

## Decision

- The tabs scroll inside the sheet, and peek stays narrower than half by at least the width of the handle.
- Full is at least 320 px wide, so that text can be read and typed, but leaves at least the width of the handle to the brain. At 320 × 256 the three rests are 116, 160 and 276 px without safe-area insets.
- Where 0.62 of the width is less than 320 px, choosing a tab, opening a selection or starting a search opens the sheet to full. Moving focus between tabs does not.
- In that case the handle sits beside the tabs, and the view controls are grouped behind one button.

## Alternatives

We considered the bottom sheet for these screens, and a side sheet whose peek shows only the handle. Scrolling the tabs keeps the modes within reach at every rest.
