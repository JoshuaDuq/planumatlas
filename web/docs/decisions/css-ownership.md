# CSS cascade layers

`src/styles/index.css` declares the layers, from lowest to highest priority, and `src/main.ts` imports it before any component.

```css
@layer tokens, base, elements, components, features, a11y;
```

| Layer                        | Content                                                                    | Location                             |
| ---------------------------- | -------------------------------------------------------------------------- | ------------------------------------ |
| `tokens`, `base`, `elements` | Design tokens, document defaults, and shared elements such as `kbd`        | `src/styles/`                        |
| `components`                 | Shared widgets                                                             | `<style>` blocks of `src/lib/ui/`    |
| `features`                   | Panels, stage and masthead                                                 | `<style>` blocks of the features     |
| `a11y`                       | Forced colours, increased contrast and reduced motion                      | `src/styles/a11y.css` and components |

Svelte adds a class to component selectors, which raises their specificity. Layers decide between rules whatever their specificity, so accessibility rules always win.

## Rules

- Every rule of a component's `<style>` block sits in a top-level `@layer components`, `features` or `a11y`. Only `@keyframes`, `@property` and `@font-face` may sit outside a layer.
- Layers are not nested. An `@layer a11y` inside `components` would create `components.a11y`, which ranks below `features`.
- Forced-colours and `prefers-contrast` rules are written as `@layer a11y { @media (forced-colors: active) { … } }`.
- Hover styles sit inside `@media (hover: hover) and (pointer: fine)` or its negation.
- `!important` reverses the order of layers, so the lowest layer wins. We use it only where a rule must win over every later layer: in `base.css` for `[hidden]`, the change of theme and `data-instant`, and in the tour to hide a card of driver.js.
- A `var(--x)` without a fallback must name a declared token.
- Line heights come from `--lh-caption`, `--lh-ui`, `--lh-prose` and `--lh-title`.

`src/styles/layer-order.test.ts` and `src/styles/stylesheets.test.ts` check these rules.
