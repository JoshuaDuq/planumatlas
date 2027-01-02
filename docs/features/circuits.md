---
search_title: Brain pathways and circuits in 3D
---

# Circuits

We assembled 43 guided tours of brain pathways for teaching, with 121 landmarks in all. Each tour follows one pathway, or one branch of a loop, through two to six landmarks, and each landmark is an atlas region on the subject's brain (Fig. 1). The order of the landmarks comes from the published literature, mostly from tracer studies in macaques, and human regions stand for the structures studied there. At 16 landmarks we also show a bundle tracked in the diffusion magnetic resonance imaging (MRI) of the subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). No other connection was measured in this individual. Each tour is linked to a deficit reported in patients, but its clinical accuracy has not been validated.

```{figure} figures/circuits-1-light.webp
:alt: Three panels of coloured cerebellar and brainstem structures on black. a, the left cerebellar hemisphere from behind with its lobules in different colours and lobule V outlined in white. b, the same view with the left hemispheric lobules removed, the dentate nucleus in lilac, outlined in white, and everything else a translucent grey. c, the right brainstem, thalamus and corpus callosum seen from the midline in translucent grey, with the small red nucleus in red, outlined in white, below the thalamus.
:name: fig-circuits-1

**Three landmarks of one tour, Cerebellar output and crossing.** **a**, [Landmark 1](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&region=learning:lobule-v-left&view=posterior&cam=-22.5,-3.8,175.6,-17.8,-3.9,31.5&hemi=left&cortex=0&tab=circuits&circuit=cerebellar), left lobule V, seen from behind. **b**, [Landmark 2](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&hidden=learning:crus-i-left,learning:crus-ii-left,learning:lobule-ix-left,learning:lobule-v-left,learning:lobule-vi-left,learning:lobule-viib-left,learning:lobule-viiia-left,learning:lobule-viiib-left,learning:lobule-x-left,learning:lobules-i-iv-left&region=learning:left:dentate&focus=1&view=posterior&cam=-22.8,-15.3,189.6,-17.8,-15.5,34.6&hemi=left&cortex=0&tab=circuits&circuit=cerebellar&step=dentate), the left dentate nucleus, in the same view, with the ten left lobules that cover it hidden. **c**, [Landmark 4](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&hidden=learning:right:midbrain,learning:right:vta&region=learning:right:red-nucleus&focus=1&view=left&cam=-149.6,17.5,2.6,3.2,10.6,7.6&hemi=right&cortex=0&tab=circuits&circuit=cerebellar&step=red-nucleus), the right red nucleus, seen from the midline, with the right midbrain territory and ventral tegmental area hidden. A white outline marks the landmark. In **b** and **c** only the landmark keeps its atlas colour, and the other structures are grey and translucent. Each landmark is framed with a margin of 12 mm, on its own side of the brain and without the cortex. All panels show CDMD `sub_013` with the teaching-set structures. Scale bars are valid at the depth of the camera's target.
```

## Data

The tours are published in [`data/circuits.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/circuits.yaml) (revision 2026-12-24; Table 1). Their bibliography has 317 works: 303 articles indexed in PubMed, one of them a preprint, and 14 book chapters from the NCBI Bookshelf. Each tour lists the anatomical sources of its route separately from the patient studies behind its linked deficit.

**Table 1 | Tours.** Landmarks are given as the regions displayed. A side applies to every landmark after it until the other side is given, except the caudal medulla, corpus callosum and nodulus, which are midline structures. "Passage" marks a structure that the fibres cross without a relay. Cortical areas are those of HCP-MMP1.0 unless named as gyri, sulci or poles. The third column gives the species of the main tracing, degeneration or recording studies cited for the direction of the route, or "human anatomy" where the sources are textbooks and studies of human anatomy. GPi and GPe, internal and external segments of the globus pallidus; SLF, superior longitudinal fasciculus.

| Tour | Landmarks | Direction studied in | Linked deficit |
| :--- | :--- | :--- | :--- |
| **Vision** | | | |
| Visual pathway | Optic chiasm → left optic tract → dorsal lateral geniculate nucleus → V1 | Human anatomy | Homonymous hemianopia |
| Cortical visual motion pathway | Right V1 → MT → MST | Macaque | Akinetopsia |
| Ventral visual branch to V4 | Right V1 → V2 → V4 | Macaque | Cerebral achromatopsia |
| Inferior pulvinar projection to visual area MT | Right inferior pulvinar → MT | Macaque | Akinetopsia |
| Direct geniculate input to visual area MT | Right dorsal lateral geniculate nucleus → MT | Macaque | Akinetopsia |
| **Touch, pain and taste** | | | |
| Dorsal column–medial lemniscus pathway | Left ventral posterolateral nucleus → 3b → OP1 → OP4 | Macaque | Somatosensory loss |
| Spinothalamic pathway | Left dorsal horn → right spinal lemniscus → ventral posterior inferior nucleus → OP1 | Human (cord), macaque | Central post-stroke pain |
| Insulo-orbitofrontal gustatory pathway | Right MI → 47s | Macaque | Central taste impairment |
| **Descending motor pathways** | | | |
| Corticospinal descent and crossing | Left area 4 → midbrain → caudal medulla → right lateral corticospinal tract | Human anatomy | Post-stroke hemiparesis |
| Rubrospinal descent and crossing | Right red nucleus → left rubrospinal tract | Macaque | Holmes tremor |
| **Basal ganglia** | | | |
| Basal ganglia motor loops | Direct branch, left area 4 → putamen → GPi → ventral anterior thalamic nucleus (parvocellular); indirect branch, putamen → GPe → subthalamic nucleus → GPi | Macaque, squirrel monkey | Parkinsonism |
| Nigrostriatal projection to the putamen | Left substantia nigra → putamen | Macaque | Parkinsonism |
| Motor hyperdirect pathway | Left area 4 → subthalamic nucleus (dorsolateral) | Macaque | Hemichorea and hemiballism |
| Comparing area 25 and the ventral pallidal relay | Left area 25 → nucleus accumbens → ventral pallidum → ventral tegmental area | Macaque, mouse | Impaired decision-making |
| Associative corticostriatal projection to the caudate head | Left area 46 → caudate head | Macaque | Working-memory impairment |
| **Cerebellum** | | | |
| Cerebellar output and crossing | Left lobule V → dentate nucleus → superior cerebellar peduncle → right red nucleus (passage) → thalamus → area 4 | Capuchin | Cerebellar ataxia |
| Motor corticopontocerebellar pathway | Left area 4 → pontine nuclei → right pons → lobule V | Macaque, capuchin | Ataxic hemiparesis |
| Direct vestibular input to the cerebellar nodulus | Left inferior cerebellar peduncle → nodulus (vermis X) | Macaque | Acute vertigo from cerebellar stroke |
| Ventral spinocerebellar input | Right ventral spinocerebellar tract → superior cerebellar peduncle → left lobules I–IV | Cat | Cerebellar ataxia |
| Dorsal spinocerebellar entry into the cerebellum | Right inferior cerebellar peduncle → lobules I–IV | Cat, macaque | Cerebellar ataxia |
| Olivocerebellar input to the flocculus | Left inferior cerebellar peduncle → flocculus (lobule X) | Rabbit, macaque | Gaze-evoked nystagmus |
| Crossed dentate–putamen pathway | Left dentate nucleus → right thalamus → putamen | Macaque | Secondary dystonia |
| Crossed subthalamic projection to Crus II | Left subthalamic nucleus → right Crus II | Capuchin | Cerebellar cognitive affective syndrome |
| **Hippocampal formation** | | | |
| Hippocampal–diencephalic pathway | Left caudal subiculum → fornix → mammillary body → mammillothalamic tract → anteroventral thalamic nucleus | Macaque | Amnesia |
| Direct entorhinal input to CA1 | Left entorhinal cortex → caudal subiculum (passage) → CA1 | Macaque | Amnesia |
| Schaffer collaterals from CA3 to CA1 | Left CA2–CA3 → CA1 | Macaque | Amnesia |
| Retrosplenial pathway to the presubiculum | Right PHA2 → retrosplenial cortex → presubiculum | Macaque | Topographical disorientation |
| Septohippocampal projection to CA1 | Right septal nuclei (for the medial septal nucleus) → CA1 | Macaque, rat | Amnesia |
| Hippocampal CA1 projection to the subiculum | Left CA1 → alveus → rostral subiculum | Rat | Amnesia |
| **Amygdala and mediodorsal thalamus** | | | |
| Amygdalar output through the stria terminalis | Left central amygdalar nucleus (medial part) → stria terminalis → bed nucleus of the stria terminalis | Macaque | Impaired emotion recognition |
| Amygdalar input to the mediodorsal thalamus | Right basal amygdalar nucleus → mediodorsal nucleus (magnocellular) | Macaque | Material-specific memory impairment |
| Mediodorsal thalamic projection to dorsal prefrontal cortex | Left mediodorsal nucleus (parvocellular) → 9-46d | Macaque | Amnesia |
| Basal amygdalar projection to subgenual area 25 | Left basal amygdalar nucleus → area 25 | Macaque | Impaired emotion recognition |
| **Association pathways** | | | |
| SLF III to the frontal operculum | Left PF → area 44 | Macaque | Limb apraxia |
| Orbitofrontal–temporopolar branch of the uncinate fasciculus | Right 11l → TGd | Macaque | Impaired cognitive estimation |
| Dorsal frontotemporal branch of the arcuate fasciculus | Left 8Ad → STV | Macaque | Aphasia |
| Frontal aslant tract · opercular branch | Left area 44 → 6ma | Macaque | Supplementary motor area syndrome |
| Dorsal frontoparietal branch · SLF II | Right 8Ad → PGp | Macaque | Hemispatial neglect |
| Parietotemporal branch · middle longitudinal fasciculus | Left angular gyrus → superior temporal sulcus | Macaque | Aphasia |
| Visual input for reading via the posterior inferior longitudinal fasciculus | Left occipital pole → lateral occipitotemporal sulcus | Proposed; not traced | Pure alexia |
| **Commissural pathways** | | | |
| Callosal pathway between supplementary motor areas | Left 6mp → corpus callosum (central) → right 6mp | Macaque | Supplementary motor area syndrome |
| Intertemporal projection through the anterior commissure | Right STGa → anterior commissure, right side → left side → STGa | Macaque | Impaired cognitive estimation |
| Callosal connection between primary auditory regions | Right A1 → corpus callosum (posterior) → left A1 | Owl monkey, tamarin | Pure word deafness |

## Method

### Order of the landmarks

We ordered the landmarks of a tour by the direction of its projections. In most tours the evidence for this direction comes from animals, by tracer injections, degeneration after lesions or recordings (Table 1), and the tour states which species was studied. Human dissection, histology and diffusion tractography are cited for the course of a bundle and for the correspondence between regions, because they do not show the direction in which its axons conduct. Each tour also lists the relays, branches and inputs that it omits and what remains unresolved in humans.

### Regions of the landmarks

We assigned each landmark to one atlas region. Cortical landmarks are areas of HCP-MMP1.0 ([cortical atlases](cortical-atlases.md)), except in two association tours that use Destrieux parcels. Deep landmarks are NextBrain or teaching-set structures ([internal anatomy](internal-anatomy.md)), and landmarks in the cord are PAM50 labels ([spinal cord](spinal-cord.md)). A note with each landmark explains how the region approximates the structure. Many regions are larger than the structure they represent: the whole thalamus stands for the territory that receives cerebellar output, and the whole of CA1 for the layer in which Schaffer collaterals end. Others are the proposed human counterparts of an animal area, such as OP1 and OP4 for the second somatosensory (S2) and parietal ventral (PV) areas of the macaque.

One landmark was chosen from patient data instead. The first projection of the retrosplenial tour was traced from macaque area TF. On the MNI template, human area TF is centred 38 mm from the lesion peak of the tour's patient study ([Blondiaux et al., 2024](https://pubmed.ncbi.nlm.nih.gov/38234234/); MNI 25, −41, −4). We therefore used PHA2, the parahippocampal area nearest that peak (13 to 14 mm to its centre, 4 mm to its nearest midthickness vertex). PHA2 is not the published counterpart of macaque TF.

### Excitatory and inhibitory projections

The tour of the basal ganglia motor loops gives the sign of each projection, on the evidence of Table 2. An excitatory projection preserves the direction of a change in activity and an inhibitory one reverses it. From motor cortex to thalamus, the direct branch (+ − −) therefore preserves the change and the indirect branch (+ − − + −) reverses it. **Trace excitation and inhibition** follows an increase or a decrease from a chosen landmark along these projections and gives the result of each branch separately.

**Table 2 | Signs of the projections in the basal ganglia motor loops.** The sign of the subthalamic projection is that of its early excitatory component.

| Projection | Sign | Species | Source |
| :--- | :--- | :--- | :--- |
| Motor cortex to putamen | Excitatory | Monkey | [Nambu et al. (2002)](https://pubmed.ncbi.nlm.nih.gov/12364509/) |
| Putamen to GPi and to GPe | Inhibitory | Monkey | [Kita et al. (2006)](https://pubmed.ncbi.nlm.nih.gov/16775143/) |
| GPe to subthalamic nucleus | Inhibitory | Mouse | [Chu et al. (2015)](https://pubmed.ncbi.nlm.nih.gov/25578364/) |
| Subthalamic nucleus to GPi | Excitatory | Monkey | [Kita et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/16177028/) |
| GPi to thalamus | Inhibitory | Monkey | [Anderson & Turner (1991)](https://pubmed.ncbi.nlm.nih.gov/1753292/) |

### Linked deficits

Each tour is linked to one deficit of the [deficits](deficits.md) catalogue, and at least one of its patient studies must support that deficit there. These studies associate damage to a region with the deficit and do not test the connections of the tour.

### Tracked bundles

Eight tours show a bundle of the subject's own diffusion MRI ([tracts](tracts.md)) at 16 landmarks: the corticospinal tract, the middle and right inferior cerebellar peduncles, the fourth callosal segment of TractSeg, SLF III, the uncinate fasciculus, the middle longitudinal fasciculus and the anterior thalamic radiation. A bundle is always drawn whole, although the tour may concern only some of its fibres. For the bundles between two cortical landmarks, we counted the streamlines with one end within 3 mm of each landmark's surface (Table 3), and we do not draw a bundle on a brain where none joins them.

## Display

The search covers the name, route and landmarks of each tour. Some tours are also found by other names in common use, such as *Papez circuit* or *pyramidal tract*, which the list shows as keywords.

A tour opens on its whole route, with a number at the position of each landmark inside a see-through cortex. The numbers give the order of the landmarks and do not trace the fibres. Each landmark is then shown in turn on its own side of the brain, with the regions that cover it hidden, and can be located on the T1-weighted image in [linked MRI](linked-mri.md). A cortical or deep landmark keeps its atlas colour and the rest of the brain is grey. A landmark that other anatomy covers is shown through it.

**Tour landmarks on MRI** shows a section through every landmark of the brain at the same scale. In **Place the markers**, the user marks each landmark on the unlabelled section, and the viewer gives the in-plane distance in millimetres from each mark to the landmark's reference point.

The sheet of a region lists the tours that use it. For a cortical region, it also lists landmarks of another atlas when the region covers at least 30% of the landmark's pial area or lies at least half within it.

On the [MNI template](mni-template.md), 39 tours are available. The other four have a landmark in the spinal cord, which the template lacks. The bundles there are those of the HCP1065 population-averaged atlas, which can be drawn in two tours, for the uncinate fasciculus and the anterior thalamic radiation.

## Validation

The identity of every cited work is checked against its PubMed or Bookshelf record, as described under [deficits](deficits.md#validation). No test covers the clinical accuracy of the tours.

**Table 3 | Streamlines that join the cortical landmarks of a tour.** Streamlines with one end within 3 mm of each landmark, out of all those in the bundle. The counts were made once and are not stored in a published file.

| Bundle | Landmarks | CDMD | MNI template |
| :--- | :--- | ---: | ---: |
| Left SLF III | PF, 44 | 549 of 2,000 | 0 of 660 |
| Right uncinate fasciculus | 11l, TGd | 153 of 891 | 1,079 of 2,357 |
| Left middle longitudinal fasciculus | Angular gyrus, superior temporal sulcus | 360 of 3,178 | 0 of 419 |
| Callosal segment 4 | Left and right 6mp | 256 of 2,000 | Not in the atlas |
| Left inferior longitudinal fasciculus | Occipital pole, lateral occipitotemporal sulcus | 0 of 3,736 | 0 of 5,303 |

The reading tour therefore shows no bundle on either brain, and the tours of SLF III and the middle longitudinal fasciculus show theirs on CDMD only. Segment 4 contains 256 of the 416 callosal streamlines that join the two 6mp parcels. The left inferior cerebellar peduncle is not drawn in the vestibular and olivocerebellar tours, because at most 16 of its 2,000 streamlines end within 3 mm of the bounding box of the nodulus and at most 2 within 3 mm of that of the flocculus.

## Limitations

For most tours, the cited studies establish neither the direction nor the exact endpoints of the projection in humans, and the correspondence between an animal area and a human region is approximate.

Some tours join projections that were traced separately. In the spinothalamic tour, it remains unresolved whether the thalamic neurons that receive spinal input also project to S2. The tour from area 25 to the ventral tegmental area combines a projection traced in macaques with two traced in mice, and the cited studies do not show the whole sequence in one species.

Every tour is incomplete. The visual tour omits the retina and optic nerves and has no landmark for the optic radiations. The motor loops omit the dopaminergic input from the substantia nigra, nigral output and the hyperdirect pathway, and the hippocampal–diencephalic tour follows one branch of the Papez circuit. A relay or crossing without an atlas label has no landmark, such as the parts of the inferior olive that supply the flocculus.

The signs of Table 2 describe a scheme without weights, timing or feedback. It cannot predict the combined effect of the two branches, a movement or a symptom. Single axons of the putamen branch to both pallidal segments in squirrel monkeys ([Lévesque & Parent, 2005](https://pubmed.ncbi.nlm.nih.gov/16087877/)), so the two branches need not correspond to separate populations of neurons.

Streamlines are estimates from diffusion MRI and do not give a direction. Those of the middle cerebellar peduncle run from one cerebellar hemisphere to the other and do not show an origin in the pontine nuclei. The corticospinal streamlines end near the caudal medulla, above the crossing, and mostly come from the leg area ([tracts](tracts.md#limitations)).

A linked deficit can rest on few patients. That of the amygdala–mediodorsal tour, on the right, rests on one patient, who lost visual memory. A second patient of the same report, with damage on the left, lost verbal memory.

The distance given in **Place the markers** is measured to one point of the region, and a mark at some distance from it can still lie inside the region.

## Code availability

Code
: [`web/src/lib/core/learning/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/learning) (catalogue checks and signs), [`web/src/features/circuits/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/circuits) (display)

Configuration
: [`data/circuits.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/circuits.yaml) (tours), [`data/archived-circuit-tours.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/archived-circuit-tours.yaml) (32 withdrawn tours, not displayed)

Tests
: `web/src/lib/core/learning/*.test.ts`, `web/src/features/circuits/*.test.ts`

```bash
npm test --prefix web -- learning circuits
```
