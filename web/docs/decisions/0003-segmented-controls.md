# 0003 Segmented controls

Status: accepted.

## Context

Segmented controls look alike but differ in what a choice costs. In an APG radio group the arrow keys select, so a user who moves past an option applies it. This is unsuitable for a choice that moves the camera, rebuilds a section or downloads a file.

## Decision

- A mutually exclusive choice that is cheap to apply is a **radio group** (`ChoiceGroup`): language, theme, single-key shortcuts, hemisphere, tree scope and the planes of the linked MRI. Tab enters on the checked option, the arrows move and select with wrapping, and Space selects.
- An action, or a choice that is expensive to apply, is a **toolbar** of `aria-pressed` buttons (`ToggleToolbar`): view presets, cut mode, colours and the data lists. The arrows, Home and End only move focus, and Enter or Space presses.

A radio group always has a value. Each group is named by its visible label. Targets measure at least 24 × 24 CSS px (WCAG 2.5.8).

## Consequences

We do not use Bits UI's `ToggleGroup` or `Toolbar.GroupItem` for an exclusive choice, because in single mode both give the buttons radio roles without the keyboard behaviour of a radio group.
