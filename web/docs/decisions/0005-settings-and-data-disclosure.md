# 0005 Settings and data lists as disclosures

Status: accepted.

## Context

The settings panel (⋯) and the data lists contain radio groups, toolbars and buttons. `role="menu"` allows only menu items and has another keyboard model.

## Decision

Both are APG disclosures: a button with `aria-expanded` and `aria-controls` opens a labelled region of ordinary controls. They use the `Popover` wrapper with these settings.

- Focus is not trapped, and the content follows the button in the DOM, without a portal, so Tab continues in document order (WCAG 2.4.3).
- The popover closes when focus leaves it, on a press outside and on Escape. Only Escape or a command returns focus to the button.
- One such popover is open at a time.
- In the settings panel, a choice made with the keyboard leaves the panel open, so that the arrows can move through the options. A choice made with a pointer, or a command, closes it.
- The data lists are toolbars ([0003](0003-segmented-controls.md)), and a choice leaves them open.

## Consequences

The popovers of the stage tools share the wrapper but stay open while the user works on the brain. They close from their button, with Escape, or when another stage tool opens.
