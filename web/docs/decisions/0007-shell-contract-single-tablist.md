# 0007 One tablist and one instance of each panel

Status: accepted.

## Context

The workspace is a side panel on a wide screen and a sheet on a phone. Rendering it twice, or moving it in the DOM, would lose focus, scroll position and state when the layout changes.

## Decision

- Nothing moves in the DOM. The order is the sheet's grip (phone only), the tablist, then the panels.
- CSS places the tablist and the grip in each layout.
- Each panel is mounted once and stays mounted. The inactive one is `hidden`.
- Code may read the layout to decide behaviour, but not to render a tablist or a panel a second time.

## Consequences

The workspace keeps its focus, Tab stop and state when a window is resized or a phone is turned.
