---
search_title: Functional divisions of the HCP-MMP cortical atlas
---

# Functional divisions

We assigned the areas of HCP-MMP1.0, the multimodal parcellation of the Human Connectome Project (HCP), to published groupings at two levels. The first level is the 22 cortical sections of Glasser et al. (2016). The second consists of 21 named regions, such as Broca's area or the midcingulate cortex, that Glasser et al. (2016) and Rolls et al. (2022, 2023) defined as sets of HCP-MMP areas. All 360 areas have a section and 114 have a named region (Fig. 1). Six areas are contested, because the supplement of Glasser et al. places each of them in two sections. The groupings come from the literature and were not measured in the subject.

```{figure} figures/functional-divisions-1-light.webp
:alt: Three panels. a, the medial surface of the left hemisphere in HCP-MMP area colours with the small area 23c outlined in white above the corpus callosum. b, the Functional division section of that area, naming its named region, midcingulate cortex, and its section, section 7, with a note on its contested placement and links to both sources. c, a dot matrix of the 21 named regions against Glasser's 22 sections, in which several named regions have dots in two sections.
:name: fig-functional-divisions-1

**Sections and named regions of the HCP-MMP areas.** **a**, [HCP-MMP area 23c](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&region=hcp-mmp:left:38) (outlined) on the medial surface of the left hemisphere of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). The scale bar is valid at the depth of the camera's target. **b**, Divisions of the same area, with a note on its contested section. **c**, Number of areas of the left hemisphere shared by each named region and each section (n = 57 areas with a named region). Dot area and the adjacent figure give the count. A region with dots in two columns contains areas of two sections. ACC, anterior cingulate cortex; OFC, orbitofrontal cortex (in the tables, one HCP-MMP area); PCC, posterior cingulate cortex; vmPFC, ventromedial prefrontal cortex. Other abbreviations are given in Table 2.
```

## Data

We transcribed the lists of areas from three publications:

- Glasser et al. (2016; [doi:10.1038/nature18933](https://doi.org/10.1038/nature18933); PMID 27437579), Neuroanatomical Supplementary Results, pp. 8–10, 19–36 and 73, and Table 1 (pp. 81–86);
- Rolls et al. (2022; [doi:10.1093/cercor/bhac070](https://doi.org/10.1093/cercor/bhac070); PMID 35233615), Methods (p. 333) and Fig. 1;
- Rolls et al. (2023; [doi:10.1002/hbm.26089](https://doi.org/10.1002/hbm.26089); PMID 36178249), Methods 2.3, Fig. 1 and the headings of sections 3.2–3.5.

The lists are in [`config/functional-regions.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/functional-regions.yaml), and the assignments are published in `functional-regions.json`.

**Table 1 | Sections of Glasser et al. (2016).** The sections partition the 180 areas of a hemisphere. A number in parentheses after a contested area is the section in which the text of the supplement places it.

| No. | Section | HCP-MMP areas |
| ---: | :--- | :--- |
| 1 | Primary visual cortex (V1) | V1 |
| 2 | Early visual cortex | V2, V3, V4 |
| 3 | Dorsal stream visual cortex | V3A, V3B, V6, V6A, V7, IPS1 |
| 4 | Ventral stream visual cortex | V8, VVC, PIT, FFC, VMV1, VMV2, VMV3 |
| 5 | MT+ complex and neighboring visual areas | V3CD, LO1, LO2, LO3, V4t, FST, MT, MST, PH |
| 6 | Somatosensory and motor cortex | 4, 3a, 3b, 1, 2 |
| 7 | Paracentral lobular and mid cingulate cortex | 24dd, 24dv, 6mp, 6ma, SCEF, 5m, 5L, 5mv, 23c (18) |
| 8 | Premotor cortex | 55b, 6d, 6a, FEF, 6v, 6r, PEF |
| 9 | Posterior opercular cortex | 43, FOP1, OP4, OP1, OP2-3 |
| 10 | Early auditory cortex | A1, LBelt, MBelt, PBelt, RI, 52 (12), PFcm (9) |
| 11 | Auditory association cortex | A4, A5, STSdp, STSda, STSvp, STSva, STGa, TA2 |
| 12 | Insular and frontal opercular cortex | PI, Ig, PoI1, PoI2, FOP2, FOP3, MI, AVI, AAIC, Pir, FOP4, FOP5 |
| 13 | Medial temporal cortex | H, PreS, EC, PeEc, PHA1, PHA2, PHA3, TF (14) |
| 14 | Lateral temporal cortex | PHT, TE1p, TE1m, TE1a, TE2p, TE2a, TGv, TGd |
| 15 | Temporo-parieto-occipital junction | TPOJ1, TPOJ2, TPOJ3, STV, PSL |
| 16 | Superior parietal cortex | LIPv, LIPd, VIP, AIP, MIP, 7PC, 7AL, 7Am, 7PL, 7Pm |
| 17 | Inferior parietal cortex | PGp, PGs, PGi, PFm, PF, PFt, PFop, IP0, IP1, IP2 |
| 18 | Posterior cingulate cortex | DVT, ProS, POS1, POS2, RSC, v23ab, d23ab, 31pv, 31pd, 31a, 23d, PCV, 7m |
| 19 | Anterior cingulate and medial prefrontal cortex | 33pr, p24pr, a24pr, p24, a24, p32pr, a32pr, d32, p32, s32, 8BM, 9m, 10v, 10r, 25, pOFC (20) |
| 20 | Orbital and polar frontal cortex | 47s, 47m, 11l, 13l, a10p, p10p, 10pp, 10d, OFC |
| 21 | Inferior frontal cortex | 44, 45, IFJp, IFJa, IFSp, IFSa, 47l, p47r, a47r (20) |
| 22 | Dorsolateral prefrontal cortex | 8C, 8Av, i6-8, s6-8, SFL, 8BL, 9p, 9a, 8Ad, p9-46v, a9-46v, 46, 9-46d |

**Table 2 | Named regions.** The regions contain 57 areas per hemisphere.

| Region | Source | HCP-MMP areas |
| :--- | :--- | :--- |
| Primary visual cortex (V1) | Glasser 2016 | V1 |
| Middle temporal area (MT) | Glasser 2016 | MT |
| Fusiform face complex (FFC) | Glasser 2016 | FFC |
| Primary motor cortex (M1) | Glasser 2016 | 4 |
| Primary somatosensory cortex (S1) | Glasser 2016 | 3a, 3b, 1, 2 |
| Secondary somatosensory cortex (SII) | Glasser 2016 | OP1 |
| Supplementary motor area (SMA) | Glasser 2016 | 6mp, 6ma, SCEF |
| Frontal eye fields (FEF) | Glasser 2016 | FEF |
| Premotor eye field (PEF) | Glasser 2016 | PEF |
| Broca's area (on the right, its homologue) | Glasser 2016 | 44, 45 |
| Primary auditory cortex (A1) | Glasser 2016 | A1 |
| Lateral orbitofrontal cortex | Rolls 2022 | 47s, 47l, a47r, p47r, 47m |
| Medial orbitofrontal cortex | Rolls 2022 | 11l, 13l, OFC, pOFC |
| Subgenual cingulate cortex | Rolls 2022 | 25 |
| Pregenual anterior cingulate cortex | Rolls 2022 | s32, a24, p24, p32, d32 |
| Area 10 and related ventromedial prefrontal cortex regions | Rolls 2022 | 10v, 10r, 10d, 9m |
| Supracallosal anterior cingulate cortex | Rolls 2022 | a32pr, a24pr, 33pr, p32pr, p24pr |
| Midcingulate cortex | Rolls 2023 | 23c, 24dd, 24dv |
| Postero-ventral posterior cingulate division (group 1) | Rolls 2023 | 31pd, 31pv, 7m, d23ab, v23ab |
| Antero-dorsal posterior cingulate division (group 2) | Rolls 2023 | RSC, 31a, 23d, PCV, POS2, POS1 |
| Dorsal visual transitional area and ProS (group 3) | Rolls 2023 | DVT, ProS |

## Method

We assigned whole areas by name, in the same way in both hemispheres. An area belongs to one section and to at most one named region.

The two levels are separate because the groups of Rolls et al. do not respect the sections. The lateral orbitofrontal cortex contains areas of sections 20 and 21, and the medial orbitofrontal cortex and area 10 contain areas of sections 19 and 20. Each of the other named regions lies within one section.

For the six contested areas, we follow the primary section given in Table 1 of the supplement. MNE's `fetch_hcp_mmp_parcellation(combine=True)` follows the text of the supplement instead.

## Display

In the region sheet of an HCP-MMP area, **Functional division** gives the named region, if there is one, and the section, with their areas and sources. For a contested area it gives both sections. The **Functions** tab lists areas with their named region or, failing that, their section. The divisions are not drawn on the surface.

## Limitations

The divisions group whole HCP-MMP areas, and their borders on the subject are those of the projected parcellation ([cortical atlases](cortical-atlases.md#limitations)).

The location of the frontal eye fields differs between sources. In a meta-analysis of eye-movement studies, their peaks lay beside the FEF area of Glasser et al., in areas 6a and i6-8 ([Bedini et al., 2023](https://pubmed.ncbi.nlm.nih.gov/37093304/)).

The three sources do not define dorsomedial prefrontal cortex, a dorsolateral prefrontal cortex narrower than section 22, the temporoparietal junction or the intraparietal sulcus as sets of HCP-MMP areas. These have no named region.

## Code availability

Code
: [`brain_model/layers/functional_regions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/functional_regions.py)

Configuration
: [`config/functional-regions.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/functional-regions.yaml)

Tests
: [`tests/test_functional_regions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_functional_regions.py)
