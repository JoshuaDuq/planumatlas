---
search_title: Sulcal depth map of the human cortex
---

# Sulcal depth

Planum colours the cortex by FreeSurfer's sulcal depth, the signed distance that each point of the white surface moves when the folded cortex is inflated (Fig. 1). The value is positive in sulci, which move outwards, and negative on gyral crowns, with 0 at the mean of the hemisphere. We display FreeSurfer's values for `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and for the MNI152NLin2009cAsym template. They show the folding pattern and are not distances from the outer surface of the brain. A user's [own scan](your-scan.md#sulcal-depth) is coloured in the same way if it has FreeSurfer's surfaces or was registered in the browser.

```{figure} figures/sulcal-depth-1-light.webp
:alt: Two lateral views of the left hemisphere of CDMD coloured by sulcal depth, blue on the crowns and red in the sulci, above a key reading −18 to +18 mm. a, the pial surface, almost all blue. b, the white surface, where the opened sulci show red floors.
:name: fig-sulcal-depth-1

**Sulcal depth on the pial and white surfaces.** CDMD `sub_013`, left hemisphere, lateral view, from −18 mm (blue) through the hemisphere's mean (light grey) to +18 mm (red). **a**, [Pial surface](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0&colors=sulc). Mostly gyral crowns are visible. **b**, White surface (**Display** › **Cortex surface** › **White**; not stored in a link), on which the sulci are open. The deepest values are in the lateral sulcus and the circular sulcus of the insula. Scale bars are valid at the depth of the camera's target.
```

## Data

The values are `surf/lh.sulc` and `surf/rh.sulc` of each brain's FreeSurfer 8.2 reconstruction, in millimetres. The definition is that given by [B. Fischl on the FreeSurfer list (6 February 2024)](https://mail.nmr.mgh.harvard.edu/archives/list/freesurfer@nmr.mgh.harvard.edu/message/TTBM7NHDAERVRINLE4WN5FRVZ3MCC32N/). In each of the four hemispheres the mean is 0.000 mm and the standard deviation 5.4–5.5 mm. Depth ranges from −14.0 to 17.4 mm on CDMD and from −12.2 to 16.3 mm on the template.

## Display

**Colour** › **Sulcal depth** uses a symmetric scale centred on 0, whose limits are the largest absolute depth rounded up to a whole millimetre, ±18 mm on CDMD and ±17 mm on the template. No vertex lies outside the scale. The colours are Moreland's diverging cool–warm map (matplotlib's `coolwarm`). Its two ends are equally light (L\* 37.7), so that neither sign appears stronger, and the neutral centre (L\* 88.1) marks the hemisphere's mean.

The label under the pointer gives the depth at the vertex. The map is the same under every atlas and covers the medial wall, where FreeSurfer also computes a depth. Deep structures, the cerebellum and cut faces have none. The values published for CDMD differ from FreeSurfer's by at most 0.00024 mm ([dissection and display](dissection-and-display.md#validation)).

## Limitations

Depth is measured to an inflated, smooth surface and relative to the hemisphere's mean. A shallow sulcus within a deep fold can therefore have a higher value than a deep sulcus on a crown.

On the template, the depth is that of the surface of an averaged image and describes no person's sulci. The medial wall is not cortex, and its values refer to the reconstructed surface where it crosses the corpus callosum and the brainstem.

## Code availability

Code
: [`web/src/lib/core/catalog/sulcal-depth.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/sulcal-depth.ts) (colour scale), [`brain_model/build.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/build.py) (published field)

Tests
: `web/src/lib/core/catalog/sulcal-depth.test.ts`, `web/src/lib/engine/render/network-colors.svelte.test.ts`

```bash
npm test --prefix web -- sulcal-depth
npm run test:browser --prefix web -- network-colors
```
