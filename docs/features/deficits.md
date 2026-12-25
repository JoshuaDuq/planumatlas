# Deficits

The **Deficits** tab maps 222 acquired adult deficits onto the atlas regions that published patient studies associate with them (Fig. 1). The catalogue holds 597 findings drawn from 1,621 PubMed-indexed studies. Of these findings, 388 map 185 distinct regions and 209 keep their citations with no region. Each profile holds one to six findings. Each finding cites its supporting studies and any qualifying ones, states its limitation and how the study's anatomy became atlas parcels, and is painted in its own colour. The catalogue is a curated selection, not a systematic review, and its parcels are atlas labels on one reference brain, not lesion volumes.

```{figure} figures/deficits-1-light.webp
:alt: Three panels. a, a brain seen from the right with an opaque beige cortex, the superior frontal gyrus painted magenta and the inferior frontal opercular and triangular parts green, above a key of the two findings with colours. b, the same view with the cortex hidden, in which both putamina and the right caudate and pallidum are painted green among unpainted deep structures. c, the side panel showing the finding "Chronic impairment of emotional speech expression" with its regions, reported finding, and study design and limitations.
:name: fig-deficits-1

**Findings of one deficit profile, each in its own colour and with its evidence.** **a**, [The expressive aprosodia profile](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=deficits&deficit=aprosodia&view=right) on the brain seen from the right, each finding in the colour of the key. The first of its three findings maps no region: the stage's key hatches it, and the key printed here leaves it out. The third (green) maps the right inferior frontal opercular and triangular parts, the right short insular gyri, the right caudate and pallidum, and both putamina. The opaque cortex hides the deep structures. **b**, The same profile after **Show 5 deep structures**, which hides the cortex and frames the internal anatomy, with the putamina and the right caudate and pallidum in green. The pallidum is drawn as two segments. **c**, The evidence of the third finding, with its regions, its reported finding, and its study design and limitations. It rests on a lesion–symptom mapping study of 673 people (Peters et al. 2026, *Cortex*, [10.1016/j.cortex.2026.08.016](https://doi.org/10.1016/j.cortex.2026.08.016), PMID 42767166). All panels show CDMD `sub_013` with the Destrieux cortex and the teaching-set structures. Scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Content |
| :--- | :--- |
| [`data/neuropsychology.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/neuropsychology.yaml), revision 2026-12-24 | 6 groups, 222 deficits, 597 findings (`associations`), 1,621 references |
| [`data/reference-records.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/reference-records.json), fetched 2026-11-16, with later additions | 2,449 identity records (2,414 PubMed articles, 14 Bookshelf chapters, 21 works recorded by digital object identifier (DOI) alone: 20 datasets and 1 article) for every work cited in the repository and the published manifests |
| `public/models/<anatomy>/manifest.json` | The region ids and source labels that mappings must resolve to |
| `public/models/<anatomy>/neuropsych-domains.json` | Teaching-set stand-ins for FreeSurfer structures (`units`); Functions maps that cite a finding (`lesion_checks`) |

The 1,621 references span 1970–2026: 612 case series, 576 case reports, 414 lesion-mapping studies and 19 meta-analyses. Extraction scope is `abstract` for 67 and `full-text` for 1,554. Of the 564 group studies that support a finding, 558 record how many patients they analysed, and six come from sources that give no count for that analysis. For 86 studies, a finding rests on a different sample or on part of the patients, and 186 evidence entries carry their own count. Fifteen references carry a recorded published correction. The 597 findings hold 2,045 evidence entries (990 supporting, 1,055 qualifying), and 533 findings carry at least one qualifying entry. By laterality, 223 findings are bilateral, 110 on either side, 138 left and 126 right. Sixty-two findings name a main site that no region draws.

Findings per profile: one (31 profiles), two (83), three (59), four (30), five (11: material-specific memory, source memory, recollection and familiarity, visual verticality, visual allesthesia, smooth pursuit, ocular tilt reaction, post-stroke urinary retention, agrammatism, palilalia, pathological laughter and crying) and six (8: pure sensory stroke, aphasia, amnesia, hemispatial neglect, limb apraxia, working memory, verbal fluency, sign language aphasia). Profiles per group: sensorimotor 72, perception and visuospatial abilities 44, language, reading and number 34, attention and executive functions 30, social and emotional functions 27, memory 15. The 814 mappings point to 185 distinct regions: Destrieux parcels (443 mappings), FreeSurfer `aseg` structures (148), NextBrain structures (143) and teaching-set structures (`learning:`, 80). No finding maps an arousal nucleus of the SegmentAAN layer. 209 findings have no mapping.

| Record | Fields |
| :--- | :--- |
| `groups` | `id`, `name`. Ids, order and wording equal the Functions groups |
| `deficits` | `id`, `group`, `name`, `domain`, `summary`, `aliases` (search terms) |
| `associations` | `id`, `deficit`, `title`, `network`, `laterality` (`left`, `right`, `either`, `bilateral`), optional `undrawn` (the main site no region draws), `finding`, `limitation`, `mapping_note`, `mappings` (`region`, `source_name`; may be empty), `evidence` (`reference`, `role`: `supporting` or `qualifying`, optional `patients`) |
| `references` | `id`, `title`, `authors`, `year`, `journal`, `doi`, `pmid`, `method`, `scope` (`abstract`, `full-text`), optional `patients`, `population`, optional `corrections` (`doi`, `summary`) |

Every free-text field is given in English and French, except a reference's `title`, `authors` and `journal`, which are recorded once.

## Method

### Admission of a study

A reference enters the catalogue with a PubMed identifier (PMID) and a DOI and one of four patient designs: `lesion-mapping`, `meta-analysis`, `case-report` or `case-series`. Its `population` states who was studied. Its `scope` records whether the finding was extracted from the abstract or the full text. It does not record independent review. Its `patients`, given for the group studies that support a finding, counts the patients in the analysis behind those findings, not those enrolled. The study's own lesion comparison group is included. Healthy controls and control lesions borrowed from other studies are not. A finding that describes single cases or one subgroup of a series counts those patients alone. Where a study's findings rest on different samples, the evidence entry gives the count, which replaces the reference's for that finding. A meta-analysis whose finding pools only some of its studies has no count unless the source gives one for them. A finding needs at least one `supporting` reference. A `qualifying` reference narrows, extends or opposes it (another task, a different site, an overlapping cohort, a failed replication). A published erratum or correction is recorded on the reference with a bilingual summary of what changes. A work with a retraction or expression of concern is refused.

### Mapping to parcels

A mapping names a region id of the published manifest, `<atlas>:<hemisphere>:<code>`, and that region's source label. The `mapping_note` states how the study's anatomy became the parcels, including where a whole parcel stands for part of it. A `left` or `right` finding rests on injury to that side, or on a lesion map of a mixed cohort that is significant on that side alone, and may map only regions of that hemisphere. An `either` finding rests on patients injured on one side only, left in some and right in others, and may map both sides. A `bilateral` finding may also map both. It rests on injury to both sides or to the midline, or on a cohort that mixes these with one-sided injury or leaves the side unresolved. Revision 2026-12-21 reclassified 89 findings from `bilateral` to `either`, each where its text or study population states that the injuries were one-sided. Revision 2026-12-24 gave 11 findings the side of their injuries or of their significant result: six are now `left` and five `right`. Findings whose anatomy has no parcel, or that rest on normative connectivity, uncorrected statistics, white matter other than the callosal segments, or unresolved locations, keep their citations and an empty or reduced `mappings`. Connected network nodes are not painted as lesion sites. The right postcentral and supramarginal association with personal neglect did not survive its study's lesion-volume adjustment, so the finding says so and is left uncoloured. Where the regions named by a study are drawn but its main site has no parcel, `undrawn` names that site, as the corticospinal tract for arm paresis. Every profile must have at least one finding that maps a region.

### Record validation

`validateClinicalData` runs on every load and throws, naming the record, when a check fails. Across the catalogue it refuses a missing revision date (`YYYY-MM-DD`), a duplicate or blank id, and a translated field that is missing or blank in `en` or `fr` or that carries any other key. For groups and deficits it refuses an unknown group, a group with no deficits, and aliases that are not lists of non-empty terms. For a reference it refuses a blank title, authors or journal, a DOI not matching `10.NNNN/…`, a non-numeric PMID, a PMID already entered, a year before 1800, a `patients` value that is not a positive whole number, an unknown method or scope, and a malformed correction. For a finding it refuses an unknown deficit or reference, an invalid laterality or role, an evidence `patients` value that is not a positive whole number, an `undrawn` site on a finding with no region, no supporting evidence, an unknown or `non-region` mapped region, a `source_name` that differs from the region's (compared canonically), a hemisphere that contradicts the laterality, and a region mapped twice in one finding. A profile with no mapped region is refused.

A profile shows its regions in 3D with the cut off, so a mapped region drawn only on cuts is refused too.

### Citation identity

`scripts/fetch_references.py` collected every PMID, Bookshelf accession and DOI cited in `data/neuropsychology.yaml`, `data/circuits.yaml`, `data/archived-circuit-tours.yaml`, eight `config/*.yaml` source files, `docs/reference/references.md`, the tract catalogues (`data/diffusion-*.yaml`) and the citation fields of every published manifest. It fetched PubMed records with E-utilities `efetch` in batches of 100 (title, authors, journal-issue year, DOI, PubMed Central identifier (PMCID) and correction or retraction links) and Bookshelf chapters with `esearch`/`esummary`. A DOI missing from PubMed was taken from Crossref only when Crossref's title and first-author surname matched PubMed's. A DOI that only a manifest or a tract catalogue cites, and that no fetched PubMed record carries, was recorded alone from its registration agency, Crossref or DataCite. Each correction notice was resolved to one DOI through Crossref's `updates:` filter, else through a search by title and International Standard Serial Number (ISSN). Zero or several matches stop the run. Requests were spaced by 0.5 s (E-utilities) and 1.2 s (Crossref) and retried up to three times on HTTP 429, honouring `Retry-After`. Abstracts are not stored. The year is PubMed's `PubDate` year (the first year of a `MedlineDate` range), not the online-first year.

`references.test.ts` reads only the records file and makes no request. For each clinical reference, its DOI, title (ignoring case, accents and punctuation), author surnames, year and recorded corrections must equal the fetched record, so a real but wrong PMID fails.

### Search

Queries and texts are lower-cased and stripped of accents and of a possessive *'s*, and an en dash counts as a hyphen. A deficit matches when the query is a substring of its name, domain, an alias, or the title or network of one of its findings, in the interface language. A deficit whose name equals the query ranks first. The rest follow in alphabetical order. A query that matches nothing is offered the nearest deficit name or alias. The other tabs that find the same words are listed under the field, each with its count.

The name of a syndrome is an alias of each deficit that is one of its defining signs and that has a finding at its lesion site (Table 1). Weber syndrome therefore finds midbrain ptosis and not hemiparesis, which has no midbrain finding. Millard-Gubler syndrome is not listed: its abducens and facial palsies have no profile.

**Table 1. Syndromes found by name.**

| Syndrome | Deficits found | Source |
| :--- | :--- | :--- |
| Weber | Midbrain ptosis | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Benedikt | Midbrain ptosis, Holmes tremor | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Claude | Midbrain ptosis | [Broadley et al. 2001](https://doi.org/10.1007/s004150170030) |
| Parinaud, dorsal midbrain | Vertical gaze palsy, impaired ocular convergence | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Foville | Horizontal gaze palsy | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Wallenberg, lateral medullary | Crossed sensory loss, central Horner syndrome, cerebellar ataxia, dysphagia, ocular lateropulsion | [Schmidt 2000](https://doi.org/10.1007/s003470070090); ocular lateropulsion, [Kim et al. 2004](https://doi.org/10.1212/wnl.62.12.2287) |
| Dejerine, medial medullary | Post-stroke hemiparesis | [Rousslang et al. 2020](https://doi.org/10.25259/JCIS_172_2019) |
| Dejerine–Roussy, thalamic pain | Central post-stroke pain | [Patel et al. 2017](https://doi.org/10.1016/j.jocn.2017.06.025) |
| Gerstmann | Finger agnosia, left–right disorientation, acalculia, acquired dysgraphia | [Ardila 2020](https://doi.org/10.1007/s11910-020-01069-9) |
| Bálint | Simultanagnosia, optic ataxia, acquired oculomotor apraxia | [Rizzo & Vecera 2002](https://doi.org/10.1136/jnnp.72.2.162) |
| Korsakoff | Amnesia | [Arts et al. 2017](https://doi.org/10.2147/NDT.S130078) |
| Pure motor stroke | Post-stroke hemiparesis | [Arboix et al. 2001](https://doi.org/10.1136/jnnp.71.2.239) |
| Dysarthria–clumsy hand | Dysarthria | [Arboix et al. 2004](https://pubmed.ncbi.nlm.nih.gov/14742595/) |

### Compare deficits

Open **Compare deficits** on a profile and search for a second profile. The initial list puts profiles with a shared atlas label or publication first, alphabetically within each group. The comparison includes all findings in both profiles, even when the brain shows a single finding.

**Atlas labels** groups findings by the exact region identifier in `data/neuropsychology.yaml`, before any display substitutions. A label counts once per profile regardless of how many findings map to it. An identical atlas label and side do not establish lesion overlap. Separate labels cannot establish a dissociation. Findings without a mapping remain available in a separate section. **Open region** uses the current display settings to locate the region. **Back to finding** returns to the original profile, where reopening the comparison recalls the pair.

**Publications** groups by PubMed identifier. A publication can play different roles across findings. Counts describe the selected catalogue and cannot establish independent samples, strength of evidence or diagnostic accuracy. Expand a finding in either view for the authors’ results, interpretation limits, mapping notes, sources and corrections.

**Download evidence (CSV)** writes one row per citation within a finding, with the content revision, language, profile pair, finding, role, PMID, DOI, population, source scope and correction details. The pipe-separated region fields describe the finding as a whole. Empty fields indicate an unmapped finding or no shared label. The export never assigns individual papers to individual parcels.

### Paint

For a profile with findings $a_1,\dots,a_n$ in authored order ($n \le 6$, else `findingPaint` throws), finding $a_k$ takes colour $C_k$ of `FINDING_COLORS` = (57, 135, 229), (213, 81, 129), (0, 131, 0), (201, 133, 0), (98, 80, 214), (232, 123, 164). Region $r$ takes $C_{\min\{k\,:\,r \in a_k\}}$, the colour of the first finding that cites it. A chosen finding paints only its own regions in its own colour. A FreeSurfer structure is also painted on its teaching-set stand-ins, so it shows whichever internal anatomy is drawn. The stand-ins are the units drawn with its functions score (`units`) and any teaching unit built from that structure alone with the same volume, such as the corpus callosum's segments.

## Display

Opening a profile draws its mapped regions together. The cortical atlas is switched to the commonest atlas among them if the loaded one draws none, and the internal anatomy to the level that draws the most cited structures, by their own models or their teaching-set stand-ins; the level already loaded wins a tie. Cuts are turned off, isolation is cleared, both hemispheres are shown, the cortex is shown only if a cortical region is cited, and the regions are framed. If the profile's view does not clearly show every cited cortical region, or every structure where no cortex is cited, the view that clearly shows the most is taken, never the one opposite a one-sided mapping. A region with less than a tenth of its surface in sight is named as out of sight. The cortex stays opaque, so cortical colours read as the key gives them. The profile's meta line counts the mapped regions drawn and coloured in the current view.

When the paint colours both cortical regions and drawn deep structures, the profile's **Show *n* deep structures** button hides the cortex and frames the structures (Fig. 1b). **Show the cortex** brings it back and frames the whole brain. The stage key lists the findings in their colours, and choosing one shows it alone; **All findings** returns to the whole profile. Opening a finding's row in the profile makes the same choice, and closing it shows them all. A finding with no region coloured in the current view is hatched in the key and in the profile, whichever finding is chosen, and one whose drawn regions all take an earlier finding's colour is marked **Shared regions**. While a profile's map is on the brain, the list of deficits shows it under **On the brain** with **Resume**. With **Colour** set to **T1 MRI** (T1-weighted magnetic resonance imaging), the findings are painted over the scan, which shows wherever nothing is painted, and the key says so. The profile's **Linked MRI** opens the [linked MRI](linked-mri.md) at the first finding's first region, or the chosen finding's, with the paint over the planes.

In normal vision the first three colours and the cortex colour (#d0ada0) differ pairwise by OKLab $\Delta E \ge 20.7$. Under full-severity dichromacy simulation (the matrices of Machado, Oliveira & Fernandes 2009; IEEE Trans. Vis. Comput. Graph. 15, 1291–1298, [doi:10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113)) the smallest difference is 13.0 for protanopia and deuteranopia and 11.3 for tritanopia (blue against green). These values were computed for this page; no repository test checks them.

The clinical caveat stands under the profile's title and meta line. Each finding is one closed row: its title, its side and regions, the main site that is not drawn where there is one, and how many studies of each design support it, with their patients and how many others qualify it, as in "1 lesion-mapping study (n = 480), qualified by 1". Several studies of one design give the smallest and largest count. A design with an uncounted study gives none, and case reports are named alone. The row does not grade the evidence. One row is open at a time. It lists the finding's regions as links, then the network, the reported finding, the studies' design and limitations, the mapping note and each publication (Fig. 1c). A publication shows its role, design, title (linked to doi.org), authors, year, journal, population, extraction scope, PubMed link and corrections. Titles, authors and journals stay in English. **Related activation maps** lists the Functions maps whose `lesion_checks` cite one of the profile's findings, and each row opens its map ([functions](functions.md)). **Guided circuits** lists each [circuit](circuits.md) whose record names the deficit, and a row opens it at its first landmark. Twenty-nine of the 222 profiles have one. On CDMD, **Aphasia** also has **Stroke cases**, which opens the [stroke cases](stroke-cases.md) of the left lateral superior temporal gyrus. **Restore previous view** returns to the scene and tab from before the first profile opened.

A region's inspector lists the deficits mapped on it under **Linked deficits**, those with the most supporting studies there first. Each row splits that count into **Group** (lesion mapping and meta-analyses) and **Cases** (case reports and series). The count orders the list and does not grade the evidence. On a cortical region of another atlas it lists instead the Destrieux regions with mapped deficits that hold at least 10% of its pial area, each with that share and its own deficits under it. The region's name opens it. A finding opened alone with none of its regions in sight is framed so that they show, on the internal anatomy that draws them if the one shown does not, and closing it brings the deficit's view back. The [lesion report](lesion-report.md#method) ranks deficits by the share of cited regions a placed sphere reaches, and each [circuit](circuits.md) links to its deficit. URL state is `tab=deficits&deficit=<id>`. The chosen finding is not part of the link.

On the Montreal Neurological Institute (MNI) [template](mni-template.md) a profile is listed only if every finding's regions exist there, and the list's coverage line counts those that are not. Every profile is listed there.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `data.test.ts` CAT-50 | Revision 2026-12-24: 6 groups, 222 deficits, 1,621 references, 597 findings | passes |
| `data.test.ts` | On CDMD sub_013 every published deficit resolves its regions, source labels and evidence; every profile has a colour per finding | passes |
| `data.test.ts` | On the MNI template every profile resolves; a copy of the template without its subthalamic nuclei leaves out hemichorea alone and, built as complete, is refused | passes |
| `data.test.ts`, `catalog.test.ts` CAT-49 | The six colours; a seventh finding throws; no profile has more than six findings, and aphasia's six paint 7 regions | passes |
| `catalog.test.ts` | Each finding takes the next colour, a shared region the first, and one finding can be shown alone | passes |
| `data.test.ts` | Named mapping limits hold (motor neglect, amusia, Holmes tremor, alien hand, coma, personal neglect, affective theory of mind) | passes |
| `data.test.ts` | Optic ataxia colours the parcels at the reported junction, and the arm-paresis finding names its undrawn tract | passes |
| `data.test.ts` | Every group study that supports a finding records its patients, except 10 named studies; an evidence entry repeats no count of its reference | passes |
| `evidence-basis.test.ts` | A row's studies by design, their patients as one count or a range, the finding's own count before the study's, and none where a study gives none | passes |
| `validate.test.ts` CAT-44 | Each refusal under Record validation, and acceptance of boundary values | passes |
| `data.test.ts`, `catalog.test.ts` | Each syndrome of Table 1 finds its deficits and no other, in English and French; an eponym matches with or without its possessive, and with either dash | passes |
| `catalog.test.ts`, `data.test.ts` CAT-45, CAT-42 | Case- and accent-insensitive search with the named deficit first; "aphasai" → Aphasia, "amnesie" → Amnésie, "abc" → none | passes |
| `references.test.ts` | Each cited work matches its fetched record; no retraction or expression of concern; the records file holds exactly the cited works | passes |
| `tests/test_neuropsych_domains.py` | A Functions lesion check must name an existing finding; deficit groups equal the Functions groups in order and wording | passes |

Among the mapping limits that `data.test.ts` fixes by name, the parietal motor-neglect, amusia-network and Holmes-tremor-network findings paint no region. Alien hand paints the mid-posterior callosal segment (`aseg:midline:252`) and the right thalamus, not the anterior or posterior callosum (`255`, `254`, `251`). The dorsolateral-pons coma finding rests on a 2 mm³ focus and paints no region. Affective theory of mind after ventromedial injury paints the left gyrus rectus alone, the side its authors conclude on.

## Limitations

The literature is selected, not systematically reviewed. Clinical accuracy has not been validated, and the catalogue is not diagnostic or prognostic. Of the 1,621 references, 67 were extracted from the abstract only. A single case does not show that the same lesion is required in everyone. Consortium, cohort and registry studies can share participants, so the patient counts of two studies do not add up to a sample.

Group associations drawn on one reference brain do not predict an individual patient's deficit.

A parcel can be drawn whole where a study implicated part of it. Anatomy without a parcel, such as white matter other than the corpus callosum, is left uncoloured. Only one internal-anatomy level is drawn at a time, so a structure mapped on another level stays undrawn.

Beyond the third colour, finding colours are not guaranteed to stay distinguishable. The key names each finding.

## Code availability

Code
: [`web/src/lib/core/clinical/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/clinical) (`validate.ts`, `catalog.ts`, `load.ts`), [`web/src/features/deficits/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/deficits), [`scripts/fetch_references.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_references.py)

Configuration
: [`data/neuropsychology.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/neuropsychology.yaml); [`config/neuropsych-domains.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/neuropsych-domains.yaml) (`lesion_checks`)

Tests
: `web/src/lib/core/clinical/*.test.ts`, `web/src/lib/core/learning/references.test.ts`, `web/src/features/deficits/*.test.ts`, [`tests/test_neuropsych_domains.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_neuropsych_domains.py)

```bash
uv run python scripts/fetch_references.py   # rewrites data/reference-records.json; needs network access
npm test --prefix web -- clinical references
npm run test:browser --prefix web -- deficits
uv run pytest tests/test_neuropsych_domains.py
```

