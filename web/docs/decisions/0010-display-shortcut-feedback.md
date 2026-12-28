# 0010 Announcing display shortcuts

Status: accepted.

## Context

The single-key shortcuts for the display changed the picture without a message. A screen reader user could not tell which hemisphere was shown or whether the names were on (WCAG 4.1.3). The same settings in the Display popover are toggle buttons, whose state a screen reader reads.

## Decision

After a shortcut, the live region names the new setting, for example "Cortex hidden". This applies to C (cortex), U (internal anatomy), S (spinal cord), H (hemisphere), E (exploded view), N (names on the brain), F (focus) and I (isolation).

- A change that needs a download is announced once it is complete.
- If the change clears the selection, only the existing notice that names the lost region is given.
- A press in the Display popover is not announced, because the button already reports its state.

## Consequences

Turning the brain stays silent, because an orientation is not a setting. `boot.svelte.test.ts` checks what the live region says.
