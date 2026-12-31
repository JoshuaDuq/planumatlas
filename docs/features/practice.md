---
search_title: Practise naming brain structures in 3D
---

# Practice

**Practice**, in the **Anatomy** tab, asks where structures lie on the brain and what they are called. A round has up to 12 questions on one set of structures. It gives no score, keeps no record and needs no account. The questions use the published surfaces and labels of the brain on display, and a structure's definition follows each answer.

## Method

### Sets

**Table 1 | Sets of structures.** A set is offered when it has at least four structures.

| Set | Structures |
| :--- | :--- |
| Deep structures | 21 structures of the [teaching set](internal-anatomy.md): basal ganglia, thalamus, limbic structures, ventricles, midbrain nuclei, the dentate nucleus and the superior cerebellar peduncle |
| Cortical gyri | 28 regions of the [Desikan-Killiany atlas](cortical-atlases.md) |
| Your highlights | [Highlighted](dissection-and-display.md#highlights) regions of the atlas and level of internal anatomy on display |

Six Desikan-Killiany regions are left out. The pericalcarine cortex, the banks of the superior temporal sulcus and the transverse temporal gyrus lie inside a sulcus, the insula lies under the opercula, and the frontal and temporal poles are cut by convention.

### Questions

Questions alternate between finding a named structure on the brain and naming a coloured one. Deep structures are shown in 3D and on a coronal or sagittal section in turn. A structure that others cover in 3D is always found on a section. A round starts with large structures, and those under 300 mm³ come after the fourth question.

A naming question offers the structure and three of the nearest others, by the distance between centroids. Six pairs that textbooks can give one name, such as the entorhinal and parahippocampal cortex, are never offered together.

### Answers

Either side of the brain is correct. A click within 3 mm of the structure on the plane of the screen counts as close and can be tried once more, as does a click on the other member of one of the six pairs. On a touch screen the margin is at least 16 pixels. Clicks on white matter are ignored.

The correct structure is then shown in blue and a wrong one in raspberry. At the end of the round, blue marks the structures found or named and raspberry those to review. **Practise these again** asks each missed structure the other way round until all are answered.

During a round, the controls that change the anatomy, its colours or the section are put away. The address of the page and **Share this view** keep the view from before the round, which returns on **Leave practice**.

## Limitations

The boundaries are those of the atlas and share its errors. A border between two gyri is a convention of the Desikan-Killiany protocol, and other atlases place it elsewhere ([atlas comparison](atlas-comparison.md)).

Practice is not available on a [user's own scan](your-scan.md), or while a map, a simulated lesion or a stroke case is drawn on the brain. Finding a structure needs a mouse or a touch screen. With a keyboard, **Show answer** moves the round on.

## Code availability

Code
: [`web/src/lib/core/practice/questions.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/practice/questions.ts) (sets, order and names offered), [`web/src/lib/controller/practice.svelte.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/controller/practice.svelte.ts) (rounds and answers), [`web/src/features/practice/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/practice) (panel)

Tests
: `web/src/lib/core/practice/questions.test.ts`, `web/src/features/practice/practice.svelte.test.ts`
