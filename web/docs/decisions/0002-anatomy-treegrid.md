# 0002 Anatomy tree as an APG treegrid

Status: accepted.

## Context

A row of the anatomy tree has two controls, one that selects the region and one that shows or hides it. The APG tree pattern does not allow a control inside a tree item. The treegrid pattern gives each control its own cell.

## Decision

The tree has `role="treegrid"` and an accessible name. Rows carry `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded` on parents and `aria-selected` on the selected region. The tree is one Tab stop, the focused row or cell, and moving focus does not select. Rows under a collapsed parent are skipped.

| Key           | On a row                                                               | In a cell                                                     |
| ------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| Up, Down      | Previous or next visible row                                           | Same cell of the previous or next row                         |
| Right         | Expands a collapsed parent, otherwise moves to the first cell          | Next cell                                                     |
| Left          | Collapses an expanded parent, otherwise moves to the parent row        | Previous cell, or the row from the first cell                 |
| Home, End     | First or last row                                                      | First or last cell of the row; with Ctrl, of the first or last row |
| Enter, Space  | Selects the region                                                     | Presses the button of the cell                                |
| Escape        |                                                                        | Returns to the row                                            |
| `*`           | Expands the parents at the same level                                  |                                                               |
| `V`           | Shows or hides the region                                              | Shows or hides the region                                     |

## Consequences

Bits UI has no treegrid, so `src/lib/ui/Treegrid.svelte` is our own. The unit and browser tests cover roles, states and keys. They do not replace a test with a screen reader.
