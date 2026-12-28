# 0001 UI components: Bits UI behind Planum wrappers

Status: accepted.

## Context

HTML has no element for several of the widgets we need, and their keyboard and ARIA behaviour is easy to get wrong. We compared Bits UI 2.20.2 with the WAI-ARIA Authoring Practices Guide (APG) patterns, in its source and in Chromium.

| Component  | Finding                                                                                                                                        | Use                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| RadioGroup | Matches the APG while the group has a value                                                                                                    | `ChoiceGroup`                |
| Switch     | Matches the APG                                                                                                                                | `Switch`                     |
| Tooltip    | Sets no `role="tooltip"`                                                                                                                       | `Tooltip`, which adds it     |
| Popover    | Traps focus by default. In a portal, Tab from the last control leaves the document                                                             | `Popover`, corrected ([0005](0005-settings-and-data-disclosure.md)) |
| Toolbar    | `Toolbar.GroupItem` with `type="single"` gives `role="radio"` inside a toolbar                                                                 | None: `Toolbar` is our own   |
| Tabs       | Matches the APG, but puts a stub panel per tab in the page and does not report a press on the selected tab                                     | None: the tablist is our own |
| Combobox   | Sets no `aria-controls` on the input and no name on the listbox                                                                                | None: `SearchCombobox` is our own |

## Decision

- `bits-ui` is pinned to an exact version in `web/package.json`.
- Each kit component is wrapped once, in `src/lib/ui/`. Features do not import `bits-ui`, and the props of a wrapper expose no kit type.
- Wrappers are styled through the kit's `data-*` attributes and scoped CSS in `@layer components`.
- Where HTML has the widget, we use the native element: `<dialog>`, `<details>`, `<input type="range">`, `<input type="number">`, `<select>` and `<progress>`.
- We write a component ourselves where the kit has none (treegrid, bottom sheet, announcer) or does not follow the pattern (table above).

## Bundle budget

The Bits UI wrappers and the Svelte runtime together must stay under 85 kB after gzip. `.github/scripts/ui-bundle-budget.mjs` measures them in CI: it builds an entry that mounts every wrapper and compresses the output with `gzip -9`. Investigate an excess before raising the budget.

## Consequences

If Bits UI is no longer maintained (no release for 12 months, an unfixed WCAG defect, or a Svelte major version it does not support), we fork it under its MIT licence or replace the inside of the wrappers. Feature code does not change.
