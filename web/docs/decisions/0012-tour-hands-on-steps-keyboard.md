# 0012 Tour exercises from the keyboard

Status: accepted.

## Context

Some cards of the guided tour ask the user to try something. They described only pointer gestures, and the card that asks for a region accepted only a click on the brain. The arrow keys, which turn the brain, moved between cards while a card had focus.

## Decision

Each exercise has a button that moves focus to the control concerned.

| Card              | Button             | Completed by                                                                  |
| ----------------- | ------------------ | ----------------------------------------------------------------------------- |
| Welcome to Planum | **Use arrow keys** | Turning the brain                                                             |
| Choose a region   | **Search regions** | Selecting a region in the search, in the tree or on the brain                 |
| Cut through it    | **Use arrow keys** | Moving the section slider                                                     |

Moving focus alone does not complete an exercise, and **Next** skips it.

## Consequences

The exercises work with the single-key shortcuts turned off.
