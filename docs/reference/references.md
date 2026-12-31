# References and licensing

This page lists the publications and datasets on which Planum's layers are based, the version of each dataset, the terms under which we redistribute the data and the acknowledgements that those terms require. The subject is `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD).

## Bibliography

Entries are grouped by layer. A sentence after some entries states the version that we used and what we took from it. Years are those of the journal issue in PubMed. We checked the first author, title, year and DOI of every paper that has both a PMID and a DOI against its PubMed, Bookshelf or Crossref record (`scripts/fetch_references.py`), here and in the clinical and circuit data. Dataset DOIs, and papers without one of the two identifiers, were not checked in this way.

### Cortical and subcortical atlases

- **Destrieux cortical parcellation (`aparc.a2009s`).**
  Destrieux, C., Fischl, B., Dale, A., & Halgren, E. (2010). Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature. *NeuroImage*, 53(1), 1–15. [doi:10.1016/j.neuroimage.2010.06.010](https://doi.org/10.1016/j.neuroimage.2010.06.010). PMID 20547229.
- **Desikan-Killiany cortical parcellation (`aparc`).**
  Desikan, R. S., Ségonne, F., Fischl, B., Quinn, B. T., Dickerson, B. C., Blacker, D., … Albert, M. S., & Killiany, R. J. (2006). An automated labeling system for subdividing the human cerebral cortex on MRI scans into gyral based regions of interest. *NeuroImage*, 31(3), 968–980. [doi:10.1016/j.neuroimage.2006.01.021](https://doi.org/10.1016/j.neuroimage.2006.01.021). PMID 16530430.
- **HCP-MMP1.0 multimodal cortical parcellation.**
  Glasser, M. F., Coalson, T. S., Robinson, E. C., Hacker, C. D., Harwell, J., Yacoub, E., Ugurbil, K., Andersson, J., Beckmann, C. F., Jenkinson, M., Smith, S. M., & Van Essen, D. C. (2016). A multi-modal parcellation of human cerebral cortex. *Nature*, 536(7615), 171–178. [doi:10.1038/nature18933](https://doi.org/10.1038/nature18933). PMID 27437579.

  Mills, K. (2016). HCP-MMP1.0 projected on fsaverage. figshare, version 2. [10.6084/m9.figshare.3498446.v2](https://doi.org/10.6084/m9.figshare.3498446.v2). We used this projection of the parcellation to `fsaverage` (CC BY 4.0).
- **Yeo 7 and Yeo 17 resting-state functional networks.**
  Yeo, B. T. T., Krienen, F. M., Sepulcre, J., Sabuncu, M. R., Lashkari, D., Hollinshead, M., Roffman, J. L., Smoller, J. W., Zöllei, L., Polimeni, J. R., Fischl, B., Liu, H., & Buckner, R. L. (2011). The organization of the human cerebral cortex estimated by intrinsic functional connectivity. *Journal of Neurophysiology*, 106(3), 1125–1165. [doi:10.1152/jn.00338.2011](https://doi.org/10.1152/jn.00338.2011). PMID 21653723.
- **Striatal networks.**
  Choi, E. Y., Yeo, B. T. T., & Buckner, R. L. (2012). The organization of the human striatum estimated by intrinsic functional connectivity. *Journal of Neurophysiology*, 108(8), 2242–2263. [doi:10.1152/jn.00270.2012](https://doi.org/10.1152/jn.00270.2012). PMID 22832566. We used the 7-network loose-mask volume distributed with FreeSurfer 8.2 (`average/Choi_JNeurophysiol12_MNI152`).
- **Cole-Anticevic Brain-wide Network Partition (CAB-NP).**
  Ji, J. L., Spronk, M., Kulkarni, K., Repovš, G., Anticevic, A., & Cole, M. W. (2019). Mapping the human brain's cortical-subcortical functional network organization. *NeuroImage*, 185, 35–57. [doi:10.1016/j.neuroimage.2018.10.006](https://doi.org/10.1016/j.neuroimage.2018.10.006). PMID 30291974. We used label key v1.1.6 from [ColeLab/ColeAnticevicNetPartition](https://github.com/ColeLab/ColeAnticevicNetPartition), commit `e4ea9fd`.
- **Orbitofrontal, ventromedial prefrontal and anterior cingulate groupings of HCP-MMP areas.**
  Rolls, E. T., Deco, G., Huang, C.-C., & Feng, J. (2022). The human orbitofrontal cortex, vmPFC, and anterior cingulate cortex effective connectome: emotion, memory, and action. *Cerebral Cortex*, 33(2), 330–356. [doi:10.1093/cercor/bhac070](https://doi.org/10.1093/cercor/bhac070). PMID 35233615.
- **Posterior and midcingulate groupings of HCP-MMP areas.**
  Rolls, E. T., Wirth, S., Deco, G., Huang, C.-C., & Feng, J. (2023). The human posterior cingulate, retrosplenial, and medial parietal cortex effective connectome, and implications for memory and navigation. *Human Brain Mapping*, 44(2), 629–655. [doi:10.1002/hbm.26089](https://doi.org/10.1002/hbm.26089). PMID 36178249.
- **Neurosynth meta-analytic database (neuropsychological domains).**
  Yarkoni, T., Poldrack, R. A., Nichols, T. E., Van Essen, D. C., & Wager, T. D. (2011). Large-scale automated synthesis of human functional neuroimaging data. *Nature Methods*, 8(8), 665–670. [doi:10.1038/nmeth.1635](https://doi.org/10.1038/nmeth.1635). PMID 21706013. We used version 7 of the database and computed the consistency maps with NiMARE 0.22.1.

  Salo, T., Yarkoni, T., Nichols, T. E., Poline, J.-B., Bilgel, M., Bottenhorn, K. L., Eickhoff, S. B., Jarecka, D., Kent, J. D., Kimbler, A., Nielson, D. M., Oudyk, K. M., Peraza, J. A., Pérez, A., Reeders, P. C., Yanes, J. A., & Laird, A. R. (2023). NiMARE: Neuroimaging Meta-Analysis Research Environment. *Aperture Neuro*, 3. [10.52294/001c.87681](https://doi.org/10.52294/001c.87681). The article has no PubMed record.
- **Schaefer multi-scale parcellation.**
  Schaefer, A., Kong, R., Gordon, E. M., Laumann, T. O., Zuo, X. N., Holmes, A. J., Eickhoff, S. B., & Yeo, B. T. T. (2018). Local-global parcellation of the human cerebral cortex from intrinsic functional connectivity MRI. *Cerebral Cortex*, 28(9), 3095–3114. [doi:10.1093/cercor/bhx179](https://doi.org/10.1093/cercor/bhx179). PMID 28981612.
- **FreeSurfer automated segmentation (`aseg`, `wmparc`).**
  Fischl, B., Salat, D. H., Busa, E., Albert, M., Dieterich, M., Haselgrove, C., van der Kouwe, A., Killiany, R., Kennedy, D., Klaveness, S., Montillo, A., Makris, N., Rosen, B., & Dale, A. M. (2002). Whole brain segmentation: automated labeling of neuroanatomical structures in the human brain. *Neuron*, 33(3), 341–355. [doi:10.1016/S0896-6273(02)00569-X](https://doi.org/10.1016/S0896-6273(02)00569-X). PMID 11832223.

  Fischl, B., van der Kouwe, A., Destrieux, C., Halgren, E., Ségonne, F., Salat, D. H., Busa, E., Seidman, L. J., Goldstein, J., Kennedy, D., Caviness, V., Makris, N., Rosen, B., & Dale, A. M. (2004). Automatically parcellating the human cerebral cortex. *Cerebral Cortex*, 14(1), 11–22. [doi:10.1093/cercor/bhg087](https://doi.org/10.1093/cercor/bhg087). PMID 14654453.
- **NextBrain probabilistic histological atlas.**
  Casamitjana, A., Mancini, M., Robinson, E., Peter, L., Annunziata, R., Althonayan, J., … Jaunmuktane, Z., & Iglesias, J. E. (2025). A probabilistic histological atlas of the human brain for MRI segmentation. *Nature*, 648(8094), 678–685. [doi:10.1038/s41586-025-09708-2](https://doi.org/10.1038/s41586-025-09708-2). PMID 41193801. We segmented the subject and the MNI template with this atlas in FreeSurfer 8.2 ([internal anatomy](../features/internal-anatomy.md)).

  Puonti, O., Nolan, J., Dicamillo, R., Balbastre, Y., Casamitjana, A., Mancini, M., … Jaunmuktane, Z., & Iglesias, J. E. (2026). Fast segmentation with the NextBrain histological atlas. *Imaging Neuroscience*, 4, IMAG.a.1244. [doi:10.1162/imag.a.1244](https://doi.org/10.1162/imag.a.1244). PMID 42212221. The segmentation method, as distributed with FreeSurfer 8.2 (`mri_histo_atlas_segment_fireants`). FreeSurfer calls the paper's BrainFM segmentation module SuperSynth.

  The sections under **[Donor tissue](../features/donor-tissue.md)** are Luxol fast blue sections of the five donor hemispheres of Casamitjana et al. (2025), with their label maps, from the UCL BrainAtlas repositories ([P57-16](https://github.com/UCL/BrainAtlas-P57-16/tree/21b097d599fbeae883119c768ff7897dd438d4d2), [P41-16](https://github.com/UCL/BrainAtlas-P41-16/tree/9c29e15e2eef6db902296f53de636d57fc5aa6a1), [P58-16](https://github.com/UCL/BrainAtlas-P58-16/tree/a74f3a7a679df49a2cc62a15268724b4492ad9cd), [P85-18](https://github.com/UCL/BrainAtlas-P85-18/tree/7cac312e766d603e82928845538f2a2996ec38cb), [EX9-19](https://github.com/UCL/BrainAtlas-EX9-19/tree/91c191c3deddca9ef5393349dc1d55f058599b0e)). The study's deposit is on the [UCL Research Data Repository](https://doi.org/10.5522/04/24243835).

  Billot, B., Magdamo, C., Cheng, Y., Arnold, S. E., Das, S., & Iglesias, J. E. (2023). Robust machine learning segmentation for large-scale analysis of heterogeneous clinical brain MRI datasets. *Proceedings of the National Academy of Sciences*, 120(9), e2216399120. [doi:10.1073/pnas.2216399120](https://doi.org/10.1073/pnas.2216399120). PMID 36802420. SuperSynth predicts the Dice of its own segmentation with the quality-control regressor of this paper, in which a class with a predicted Dice under 0.65 is a failure.

  Pauli, W. M., Nili, A. N., & Tyszka, J. M. (2018). A high-resolution probabilistic in vivo atlas of human subcortical brain nuclei. *Scientific Data*, 5, 180063. [doi:10.1038/sdata.2018.63](https://doi.org/10.1038/sdata.2018.63). PMID 29664465. We compared NextBrain's labels, among them the [substantia nigra](../features/internal-anatomy.md#substantia-nigra), with CIT168 v1.1.0 (CC BY 4.0), and used it as a control when we placed the template's [subthalamic nucleus](../features/mni-template.md#subthalamic-nucleus). Planum does not publish it.

  Keuken, M. C., Bazin, P.-L., Backhouse, K., Beekhuizen, S., Himmer, L., Kandola, A., Lafeber, J. J., Prochazkova, L., Trutti, A., Schäfer, A., Turner, R., & Forstmann, B. U. (2017). Effects of aging on T₁, T₂*, and QSM MRI values in the subcortex. *Brain Structure & Function*, 222(6), 2487–2505. [doi:10.1007/s00429-016-1352-4](https://doi.org/10.1007/s00429-016-1352-4). PMID 28168364. Volume of the red nucleus in young adults, from manual segmentations at 7 T, compared with [NextBrain's](../features/internal-anatomy.md#limitations).

  Zwirner, J., Möbius, D., Bechmann, I., Arendt, T., Hoffmann, K.-T., Jäger, C., Lobsien, D., Möbius, R., Planitzer, U., Winkler, D., Morawski, M., & Hammer, N. (2017). Subthalamic nucleus volumes are highly consistent but decrease age-dependently: a combined magnetic resonance imaging and stereology approach in humans. *Human Brain Mapping*, 38(2), 909–922. [doi:10.1002/hbm.23427](https://doi.org/10.1002/hbm.23427). PMID 27726278. Post-mortem volume of the subthalamic nucleus, compared with NextBrain's.

  Kim, H. H., Jang, W., Kim, C. W., & Choi, J. Y. (2024). Longitudinal investigation of optic chiasm in patients with traumatic brain injury. *BMC Ophthalmology*, 24(1), 422. [doi:10.1186/s12886-024-03697-y](https://doi.org/10.1186/s12886-024-03697-y). PMID 39334049. Volume of the optic chiasm in healthy controls, compared with NextBrain's.

  Grinberg, L. T., & Heinsen, H. (2007). Computer-assisted 3D reconstruction of the human basal forebrain complex. *Dementia & Neuropsychologia*, 1(2), 140–146. [doi:10.1590/s1980-57642008dn10200005](https://doi.org/10.1590/s1980-57642008dn10200005). PMID 29213380. Volume of the basal nucleus of Meynert, compared with NextBrain's.
- **Deep cerebellar nuclei.**
  Tellmann, S., Bludau, S., Eickhoff, S., Mohlberg, H., Minnerop, M., & Amunts, K. (2015). Cytoarchitectonic mapping of the human brain cerebellar nuclei in stereotaxic space and delineation of their co-activation patterns. *Frontiers in Neuroanatomy*, 9, 54. [doi:10.3389/fnana.2015.00054](https://doi.org/10.3389/fnana.2015.00054). PMID 26029057. Volumes of the deep cerebellar nuclei in ten post-mortem brains, compared with NextBrain's.

### Reference datasets and tools

- **MGH Connectome Diffusion Microstructure Dataset (CDMD).**
  Tian, Q., Fan, Q., Witzel, T., Polackal, M. N., Ohringer, N. A., Ngamsombat, C., Russo, A. W., Machado, N., Brewer, K., Wang, F., Setsompop, K., Polimeni, J. R., Keil, B., Wald, L. L., Rosen, B. R., Klawiter, E. C., Nummenmaa, A., & Huang, S. Y. (2022). Comprehensive diffusion MRI dataset for in vivo human brain microstructure mapping using 300 mT/m gradients. *Scientific Data*, 9(1), 7. [doi:10.1038/s41597-021-01092-6](https://doi.org/10.1038/s41597-021-01092-6). PMID 35042861. Figshare collection [10.6084/m9.figshare.c.5315474.v1](https://doi.org/10.6084/m9.figshare.c.5315474.v1).
- **DIPY.**
  Garyfallidis, E., Brett, M., Amirbekian, B., Rokem, A., van der Walt, S., Descoteaux, M., Nimmo-Smith, I., & Dipy Contributors (2014). Dipy, a library for the analysis of diffusion MRI data. *Frontiers in Neuroinformatics*, 8, 8. [doi:10.3389/fninf.2014.00008](https://doi.org/10.3389/fninf.2014.00008). PMID 24600385. We used DIPY 1.12.1 for the model fit, tractography and bundle recognition of CDMD's tracts.
- **RecoBundles.**
  Garyfallidis, E., Côté, M.-A., Rheault, F., Sidhu, J., Hau, J., Petit, L., Fortin, D., Cunanne, S., & Descoteaux, M. (2018). Recognition of white matter bundles using local and global streamline-based registration and clustering. *NeuroImage*, 170, 283–295. [doi:10.1016/j.neuroimage.2017.07.015](https://doi.org/10.1016/j.neuroimage.2017.07.015). PMID 28712994.
- **HCP842 bundle atlas.**
  Yeh, F.-C., Panesar, S., Fernandes, D., Meola, A., Yoshino, M., Fernandez-Miranda, J. C., Vettel, J. M., & Verstynen, T. (2018). Population-averaged atlas of the macroscale human structural connectome and its network topology. *NeuroImage*, 178, 57–68. [doi:10.1016/j.neuroimage.2018.05.027](https://doi.org/10.1016/j.neuroimage.2018.05.027). PMID 29758339. We used its RecoBundles curation ([figshare 7375883](https://doi.org/10.6084/m9.figshare.7375883.v2), no licence stated) as the model for bundle recognition only, and publish none of its streamlines.
- **HCP1065 tract atlas.**
  Yeh, F.-C. (2022). Population-based tract-to-region connectome of the human brain and its hierarchical topology. *Nature Communications*, 13(1), 4933. [doi:10.1038/s41467-022-32595-4](https://doi.org/10.1038/s41467-022-32595-4). PMID 35995773. The tracts of the MNI template are its population-averaged streamlines ([release `hcp1065`](https://github.com/data-others/atlas/releases/tag/hcp1065), CC BY-SA 4.0).
- **TractSeg.**
  Wasserthal, J., Neher, P., & Maier-Hein, K. H. (2018). TractSeg - Fast and accurate white matter tract segmentation. *NeuroImage*, 183, 239–253. [doi:10.1016/j.neuroimage.2018.07.070](https://doi.org/10.1016/j.neuroimage.2018.07.070). PMID 30086412. We used TractSeg 2.10 (Apache-2.0) with its pretrained weights (CC BY 4.0, Zenodo) for 18 of CDMD's bundles: SLF I–III, seven callosal segments, the middle and inferior cerebellar peduncles and the anterior thalamic radiations.
- **MRtrix3.**
  Tournier, J.-D., Smith, R., Raffelt, D., Tabbara, R., Dhollander, T., Pietsch, M., Christiaens, D., Jeurissen, B., Yeh, C.-H., & Connelly, A. (2019). MRtrix3: A fast, flexible and open software framework for medical image processing and visualisation. *NeuroImage*, 202, 116137. [doi:10.1016/j.neuroimage.2019.116137](https://doi.org/10.1016/j.neuroimage.2019.116137). PMID 31473352. We used version 3.0.8 (MPL-2.0) to compute the constrained spherical deconvolution (CSD) peaks for TractSeg, to align them to its template and to compute CDMD's fractional anisotropy (FA).
- **Validity of tractography.**
  Maier-Hein, K. H., Neher, P. F., Houde, J.-C., Côté, M.-A., Garyfallidis, E., Zhong, J., … Descoteaux, M. (2017). The challenge of mapping the human connectome based on diffusion tractography. *Nature Communications*, 8(1), 1349. [doi:10.1038/s41467-017-01285-x](https://doi.org/10.1038/s41467-017-01285-x). PMID 29116093. [Correction](https://doi.org/10.1038/s41467-019-12867-2) (2019). Cited for the false bundles that tractography can produce.
- **Pyramidal tract atlas.**
  Chenot, Q., Tzourio-Mazoyer, N., Rheault, F., Descoteaux, M., Crivello, F., Zago, L., Mellet, E., Jobard, G., Joliot, M., Mazoyer, B., & Petit, L. (2019). A population-based atlas of the human pyramidal tract in 410 healthy participants. *Brain Structure & Function*, 224(2), 599–612. [doi:10.1007/s00429-018-1798-7](https://doi.org/10.1007/s00429-018-1798-7). PMID 30460551. Cited for the lateral projections that tractography misses. Planum does not publish the atlas.
- **CerebNet.**
  Faber, J., Kügler, D., Bahrami, E., Heinz, L.-S., Timmann, D., Ernst, T. M., … Diedrichsen, J., ESMI MRI Study Group, & Reuter, M. (2022). CerebNet: A fast and reliable deep-learning pipeline for detailed cerebellum sub-segmentation. *NeuroImage*, 264, 119703. [doi:10.1016/j.neuroimage.2022.119703](https://doi.org/10.1016/j.neuroimage.2022.119703). PMID 36349595. We used CerebNet as distributed with FastSurfer v2.6.0 (Apache-2.0) for CDMD's cerebellar lobules, with its checkpoints v1.0.0 (Kügler, Faber, Bahrami-Rad & Reuter, [doi:10.5281/zenodo.10390742](https://doi.org/10.5281/zenodo.10390742), CC BY 4.0). The same checkpoints, converted to ONNX and run with `onnxruntime-web` 1.31.1 (MIT), segment the [lobules of a user's own scan](../features/your-scan.md#cerebellar-lobules).
- **Hippocampal subfields.**
  Iglesias, J. E., Augustinack, J. C., Nguyen, K., Player, C. M., Player, A., Wright, M., … Fischl, B., & Van Leemput, K. (2015). A computational atlas of the hippocampal formation using ex vivo, ultra-high resolution MRI: Application to adaptive segmentation of in vivo MRI. *NeuroImage*, 115, 117–137. [doi:10.1016/j.neuroimage.2015.04.042](https://doi.org/10.1016/j.neuroimage.2015.04.042). PMID 25936807. The method of FreeSurfer 8.2's `segment_subregions hippo-amygdala`, whose output Planum [does not read](../features/your-scan.md#options-tested-and-rejected).
- **Amygdala nuclei.**
  Saygin, Z. M., Kliemann, D., Iglesias, J. E., van der Kouwe, A. J. W., Boyd, E., Reuter, M., … Fischl, B., & Augustinack, J. C. (2017). High-resolution magnetic resonance imaging reveals nuclei of the human amygdala: manual segmentation to automatic atlas. *NeuroImage*, 155, 370–382. [doi:10.1016/j.neuroimage.2017.04.046](https://doi.org/10.1016/j.neuroimage.2017.04.046). PMID 28479476. The method of the amygdala nuclei in the same output.
- **Thalamic nuclei.**
  Iglesias, J. E., Insausti, R., Lerma-Usabiaga, G., Bocchetta, M., Van Leemput, K., Greve, D. N., … Caballero-Gaudes, C., & Paz-Alonso, P. M. (2018). A probabilistic atlas of the human thalamic nuclei combining ex vivo MRI and histology. *NeuroImage*, 183, 314–326. [doi:10.1016/j.neuroimage.2018.08.012](https://doi.org/10.1016/j.neuroimage.2018.08.012). PMID 30121337. The method of FreeSurfer 8.2's `segment_subregions thalamus`, whose output Planum [does not read](../features/your-scan.md#options-tested-and-rejected).
- **Brainstem structures.**
  Iglesias, J. E., Van Leemput, K., Bhatt, P., Casillas, C., Dutt, S., Schuff, N., Truran-Sacrey, D., Boxer, A., & Fischl, B. (2015). Bayesian segmentation of brainstem structures in MRI. *NeuroImage*, 113, 184–195. [doi:10.1016/j.neuroimage.2015.02.065](https://doi.org/10.1016/j.neuroimage.2015.02.065). PMID 25776214. The method of FreeSurfer 8.2's `segment_subregions brainstem`, whose output Planum [does not read](../features/your-scan.md#options-tested-and-rejected).
- **Arterial territories.**
  Liu, C.-F., Hsu, J., Xu, X., Kim, G., Sheppard, S. M., Meier, E. L., Miller, M. I., Hillis, A. E., & Faria, A. V. (2023). Digital 3D Brain MRI Arterial Territories Atlas. *Scientific Data*, 10(1), 74. [doi:10.1038/s41597-022-01923-0](https://doi.org/10.1038/s41597-022-01923-0). PMID 36739282. We used the atlas and its b0 template from the authors' [repository](https://github.com/Chin-Fu-Liu/Acute-stroke_Detection_Segmentation), commit `159df3a`.
- **Arteries of the corpus callosum.**
  Türe, U., Yaşargil, M. G., & Krisht, A. F. (1996). The arteries of the corpus callosum: a microsurgical anatomic study. *Neurosurgery*, 39(6), 1075–1085. [doi:10.1097/00006123-199612000-00001](https://doi.org/10.1097/00006123-199612000-00001). PMID 8938760. Source of the name of the callosal arterial territory.
- **SUIT cerebellar template.**
  Diedrichsen, J. (2006). A spatially unbiased atlas template of the human cerebellum. *NeuroImage*, 33(1), 127–138. [doi:10.1016/j.neuroimage.2006.05.056](https://doi.org/10.1016/j.neuroimage.2006.05.056). PMID 16904911. We registered this template to each brain for the functional cerebellar atlas.
- **SUIT cerebellar lobules.**
  Diedrichsen, J., Balsters, J. H., Flavell, J., Cussans, E., & Ramnani, N. (2009). A probabilistic MR atlas of the human cerebellum. *NeuroImage*, 46(1), 39–46. [doi:10.1016/j.neuroimage.2009.01.045](https://doi.org/10.1016/j.neuroimage.2009.01.045). PMID 19457380. We transformed this atlas with the same registration to compare it with CerebNet's lobules. Planum does not publish it.
- **Functional cerebellar atlas.**
  Nettekoven, C., Zhi, D., Shahshahani, L., Pinho, A. L., Saadon-Grosman, N., Buckner, R. L., & Diedrichsen, J. (2024). A hierarchical atlas of the human cerebellum for functional precision mapping. *Nature Communications*, 15, 8376. [doi:10.1038/s41467-024-52371-w](https://doi.org/10.1038/s41467-024-52371-w). PMID 39333089. We used the symmetric 32-region map from the Diedrichsen lab's [cerebellar atlas collection](https://github.com/DiedrichsenLab/cerebellar_atlases), commit `6857dfa`.
- **Julich-Brain.**
  Amunts, K., Mohlberg, H., Bludau, S., & Zilles, K. (2020). Julich-Brain: A 3D probabilistic atlas of the human brain's cytoarchitecture. *Science*, 369(6506), 988–992. [doi:10.1126/science.abb4588](https://doi.org/10.1126/science.abb4588). PMID 32732281. We used version 3.1 (Amunts, Mohlberg, Bludau, Caspers, Lewis, Eickhoff & Pieperhoff, EBRAINS, [doi:10.25493/KNSN-XB4](https://doi.org/10.25493/KNSN-XB4)): the maps on `fsaverage` and the probability maps on MNI152NLin2009cAsym.
- **Harvard Ascending Arousal Network Atlas.**
  Edlow, B. L., Takahashi, E., Wu, O., Benner, T., Dai, G., Bu, L., Grant, P. E., Greer, D. M., Greenberg, S. M., Kinney, H. C., & Folkerth, R. D. (2012). Neuroanatomic connectivity of the human ascending arousal system critical to consciousness and its disorders. *Journal of Neuropathology & Experimental Neurology*, 71(6), 531–546. [doi:10.1097/NEN.0b013e3182588293](https://doi.org/10.1097/NEN.0b013e3182588293). PMID 22592840. Histology and diffusion data of version 1.0 of the atlas.

  Edlow, B. L., Olchanyi, M., Freeman, H. J., Li, J., Maffei, C., Snider, S. B., Zöllei, L., Iglesias, J. E., Augustinack, J., Bodien, Y. G., Haynes, R. L., Greve, D. N., Diamond, B. R., Stevens, A., Giacino, J. T., Destrieux, C., van der Kouwe, A., Brown, E. N., Folkerth, R. D., … Kinney, H. C. (2024). Multimodal MRI reveals brainstem connections that sustain wakefulness in human consciousness. *Science Translational Medicine*, 16(745), eadj4303. [doi:10.1126/scitranslmed.adj4303](https://doi.org/10.1126/scitranslmed.adj4303). PMID 38691619. Histology of version 2.0. We used the atlas itself from Dryad: Harvard Ascending Arousal Network Atlas – Version 2.0 (Edlow & Kinney, 2023, CC0 1.0, [10.5061/dryad.zw3r228d2](https://doi.org/10.5061/dryad.zw3r228d2)).
- **SegmentAAN.**
  Olchanyi, M. D., Augustinack, J., Haynes, R. L., Lewis, L. D., Cicero, N., Li, J., Destrieux, C., Folkerth, R. D., Kinney, H. C., Fischl, B., Brown, E. N., Iglesias, J. E., & Edlow, B. L. (2025). Automated MRI Segmentation of Brainstem Nuclei Critical to Consciousness. *Human Brain Mapping*, 46(14), e70357. [doi:10.1002/hbm.70357](https://doi.org/10.1002/hbm.70357). PMID 41074651. We segmented the [arousal nuclei](../features/arousal-nuclei.md) with SegmentAAN as distributed with FreeSurfer 8.2.
- **Spinal Cord Toolbox.**
  De Leener, B., Lévy, S., Dupont, S. M., Fonov, V. S., Stikov, N., Collins, D. L., Callot, V., & Cohen-Adad, J. (2017). SCT: Spinal Cord Toolbox, an open-source software for processing spinal cord MRI data. *NeuroImage*, 145, 24–43. [doi:10.1016/j.neuroimage.2016.10.009](https://doi.org/10.1016/j.neuroimage.2016.10.009). PMID 27720818. We used version 7.3 (LGPL-3.0) to segment CDMD's cord, label its vertebral levels and register PAM50 to it.
- **Contrast-agnostic cord segmentation.**
  Bédard, S., Karthik, E. N., Tsagkas, C., Pravatà, E., Granziera, C., Smith, A., Weber II, K. A., & Cohen-Adad, J. (2025). Towards contrast-agnostic soft segmentation of the spinal cord. *Medical Image Analysis*, 101, 103473. [doi:10.1016/j.media.2025.103473](https://doi.org/10.1016/j.media.2025.103473). PMID 39874684.
- **PAM50.**
  De Leener, B., Fonov, V. S., Collins, D. L., Callot, V., Stikov, N., & Cohen-Adad, J. (2018). PAM50: Unbiased multimodal template of the brainstem and spinal cord aligned with the ICBM152 space. *NeuroImage*, 165, 170–179. [doi:10.1016/j.neuroimage.2017.10.041](https://doi.org/10.1016/j.neuroimage.2017.10.041). PMID 29061527.
- **PAM50 white-matter atlas.**
  Lévy, S., Benhamou, M., Naaman, C., Rainville, P., Callot, V., & Cohen-Adad, J. (2015). White matter atlas of the human spinal cord with estimation of partial volume effect. *NeuroImage*, 119, 262–271. [doi:10.1016/j.neuroimage.2015.06.040](https://doi.org/10.1016/j.neuroimage.2015.06.040). PMID 26099457.

- **SynthMorph.**
  Hoffmann, M., Hoopes, A., Greve, D. N., Fischl, B., & Dalca, A. V. (2024). Anatomy-aware and acquisition-agnostic joint registration with SynthMorph. *Imaging Neuroscience*, 2, 1–33. [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197). PMID 39015335. We used `mri_synthmorph` of FreeSurfer 8.2 to register the templates of the published coordinates, arterial territories, cerebellar and striatal maps and stroke lesions.
- **Brainchop.**
  Plis, S. M., Masoud, M., Hu, F., Hanayik, T., Ghosh, S. S., Drake, C., Newman-Norlund, R., & Rorden, C. (2024). Brainchop: Providing an edge ecosystem for deployment of neuroimaging artificial intelligence models. *Aperture Neuro*, 4. [doi:10.52294/001c.123059](https://doi.org/10.52294/001c.123059). PMID 39301517. The MindSnap model of `@brainchop/core` 1.1.7 (MIT) segments a user's own scan in the browser ([your scan](../features/your-scan.md)). MindSnap had no published paper when we added it.

  Masoud, M., Hu, F., & Plis, S. (2023). Brainchop: In-browser MRI volumetric segmentation and rendering. *Journal of Open Source Software*, 8(83), 5098. [10.21105/joss.05098](https://doi.org/10.21105/joss.05098). The journal is not indexed in PubMed.
- **SynthStroke.**
  Chalcroft, L., Pappas, I., Price, C. J., & Ashburner, J. (2025). Synthetic Data for Robust Stroke Segmentation. *Machine Learning for Biomedical Imaging*, 2025, 317–346. [10.59275/j.melba.2025-f3g6](https://doi.org/10.59275/j.melba.2025-f3g6). The journal is not indexed in PubMed. The network of the authors' [SPM toolbox](https://github.com/liamchalcroft/SynthStrokeSPM) (commit `a25beb4`, MIT), converted to ONNX, suggests the outline of a chronic stroke on a [user's scan](../features/lesions-in-a-scan.md#data).
- **dcm2niix.**
  Li, X., Morgan, P. S., Ashburner, J., Smith, J., & Rorden, C. (2016). The first step for neuroimaging data analysis: DICOM to NIfTI conversion. *Journal of Neuroscience Methods*, 264, 47–56. [doi:10.1016/j.jneumeth.2016.03.001](https://doi.org/10.1016/j.jneumeth.2016.03.001). PMID 26945974. We used `@niivue/dcm2niix` 1.4.20261029, a WebAssembly build of dcm2niix.
- **TopoFit.**
  Hoopes, A., Iglesias, J. E., Fischl, B., Greve, D., & Dalca, A. V. (2022). TopoFit: Rapid reconstruction of topologically-correct cortical surfaces. *Proceedings of Machine Learning Research*, 172, 508–520. [proceedings.mlr.press/v172/hoopes22a.html](https://proceedings.mlr.press/v172/hoopes22a.html). PMID 37220495; the proceedings assign no DOI. The `deepsurfer` models of FreeSurfer 8.2, converted to ONNX and run with `onnxruntime-web` 1.31.1 (MIT), fit the white and pial surfaces of a user's own scan.
- **FastSurfer.**
  Henschel, L., Conjeti, S., Estrada, S., Diers, K., Fischl, B., & Reuter, M. (2020). FastSurfer - A fast and accurate deep learning based neuroimaging pipeline. *NeuroImage*, 219, 117012. [doi:10.1016/j.neuroimage.2020.117012](https://doi.org/10.1016/j.neuroimage.2020.117012). PMID 32526386. [Your scan](../features/your-scan.md) opens FastSurfer subject folders. We used FastSurfer 2.6 on the same T1 as the comparison for a scan's registration.
- **Amsterdam Open MRI Collection (AOMIC).**
  Snoek, L., van der Miesen, M. M., Beemsterboer, T., van der Leij, A., Eigenhuis, A., & Scholte, H. S. (2021). The Amsterdam Open MRI Collection, a set of multimodal MRI datasets for individual difference analyses. *Scientific Data*, 8(1), 85. [doi:10.1038/s41597-021-00870-6](https://doi.org/10.1038/s41597-021-00870-6). PMID 33741990. The T1 of AOMIC-PIOP1 `sub-0022` is one of the test scans of [your scan](../features/your-scan.md).
- **NeuroVault.**
  Gorgolewski, K. J., Varoquaux, G., Rivera, G., Schwarz, Y., Ghosh, S. S., Maumet, C., Sochat, V. V., Nichols, T. E., Poldrack, R. A., Poline, J.-B., Yarkoni, T., & Margulies, D. S. (2015). NeuroVault.org: A web-based repository for collecting and sharing unthresholded statistical maps of the human brain. *Frontiers in Neuroinformatics*, 9, 8. [doi:10.3389/fninf.2015.00008](https://doi.org/10.3389/fninf.2015.00008). PMID 25914639. **Overlay** opens its public images, which it publishes under CC0 1.0. Planum distributes none of them.
- **Multi-subject, multi-modal dataset (OpenNeuro `ds000117`).**
  Wakeman, D. G., & Henson, R. N. (2015). A multi-subject, multi-modal human neuroimaging dataset. *Scientific Data*, 2, 150001. [doi:10.1038/sdata.2015.1](https://doi.org/10.1038/sdata.2015.1). PMID 25977808. We used the T1 of `sub-01` to test the registration of a user's scan, and it [informed no setting](../features/your-scan.md#scans-opened-in-the-browser).
- **Neurocognitive aging data (OpenNeuro `ds003592`).**
  Spreng, R. N., Setton, R., Alter, U., Cassidy, B. N., Darboh, B., DuPre, E., Kantarovich, K., Lockrow, A. W., Mwilambwe-Tshilobo, L., Luh, W.-M., Kundu, P., & Turner, G. R. (2022). Neurocognitive aging data release with behavioral, structural and multi-echo functional MRI measures. *Scientific Data*, 9(1), 119. [doi:10.1038/s41597-022-01231-7](https://doi.org/10.1038/s41597-022-01231-7). PMID 35351925. [Correction](https://doi.org/10.1038/s41597-024-03265-5) (2024). Fourteen of its T1 scans are among the 21 of our [evaluation of a user's scan](../features/your-scan.md#healthy-adults-aged-2032-and-6086).
- **Dallas Lifespan Brain Study (OpenNeuro `ds004856`).**
  Park, D. C., Hennessee, J. P., Smith, E. T., Chan, M. Y., Chen, X., Dakanali, M., Farrell, M. E., Liu, P., Lu, H., Rofsky, N., Sun, X., Tamminga, C., Moore, W., Kennedy, K. M., Rodrigue, K., & Wig, G. S. (2025). The Dallas Lifespan Brain Study: A Comprehensive Adult Lifespan Data Set of Brain and Cognitive Aging. *Scientific Data*, 12(1), 846. [doi:10.1038/s41597-025-04847-7](https://doi.org/10.1038/s41597-025-04847-7). PMID 40419566. Seven of its T1 scans are among the same 21.
- **Brain tumour connectomics, preoperative data (OpenNeuro `ds001226`).**
  Aerts, H., Schirner, M., Jeurissen, B., Van Roost, D., Achten, E., Ritter, P., & Marinazzo, D. (2018). Modeling Brain Dynamics in Brain Tumor Patients Using the Virtual Brain. *eNeuro*, 5(3). [doi:10.1523/ENEURO.0083-18.2018](https://doi.org/10.1523/ENEURO.0083-18.2018). PMID 29911173. We tested segmentation in the presence of a [tumour](../features/lesions-in-a-scan.md#two-scans-with-a-tumour) on two of its T1 scans, and SynthStroke's outline on six others, with their tumour masks. One more was used to develop the method.
- **Stroke Outcome Optimization Project (OpenNeuro `ds004889`).**
  Absher, J., Goncher, S., Newman-Norlund, R., Perkins, N., Yourganov, G., Vargas, J., Sivakumar, S., Parti, N., Sternberg, S., Teghipco, A., Gibson, M., Wilson, S., Bonilha, L., & Rorden, C. (2024). The stroke outcome optimization project: Acute ischemic strokes from a comprehensive stroke center. *Scientific Data*, 11(1), 839. [doi:10.1038/s41597-024-03667-5](https://doi.org/10.1038/s41597-024-03667-5). PMID 39095364. We tested SynthStroke's [outline](../features/lesions-in-a-scan.md#validation) on one of its T1 scans.
- **Focal cortical dysplasia type II, presurgical MRI (OpenNeuro `ds004199`).**
  Schuch, F., Walger, L., Schmitz, M., David, B., Bauer, T., Harms, A., Fischbach, L., Schulte, F., Schidlowski, M., Reiter, J., Bitzer, F., von Wrede, R., Rácz, A., Baumgartner, T., Borger, V., Schneider, M., Flender, A., Becker, A., Vatter, H., … Rüber, T. (2023). An open presurgery MRI dataset of people with epilepsy and focal cortical dysplasia type II. *Scientific Data*, 10(1), 475. [doi:10.1038/s41597-023-02386-7](https://doi.org/10.1038/s41597-023-02386-7). PMID 37474522. We tested SynthStroke's outline on six of its T1 scans.
- **NextBrain Data Extension (OpenNeuro `ds005422`).**
  Iglesias, J. E., Casamitjana, A., Edlow, B. L., Bocchetta, M., Kliemann, D., Mancini, M., Peter, L., Robinson, E., Annunziata, R., Althonayan, J., Crampsie, S., Blackburn, E., Billot, B., Atzeni, A., Puonti, O., Balbastre, Y., Schmidt, P., Hughes, J., Augustinack, J. C., … Jaunmuktane, Z. NextBrain Data Extension (version 1.0.1) [Data set]. *OpenNeuro*. [10.18112/openneuro.ds005422.v1.0.1](https://doi.org/10.18112/openneuro.ds005422.v1.0.1). CC0. We compared the [structures drawn whole](../features/internal-anatomy.md#validation) with its manual labels of a post-mortem brain.
- **Cortical thickness measure.**
  Fischl, B., & Dale, A. M. (2000). Measuring the thickness of the human cerebral cortex from magnetic resonance images. *Proceedings of the National Academy of Sciences*, 97(20), 11050–11055. [doi:10.1073/pnas.200033797](https://doi.org/10.1073/pnas.200033797). PMID 10984517.
- **Grey–white contrast (`pctsurfcon`).**
  Salat, D. H., Lee, S. Y., van der Kouwe, A. J., Greve, D. N., Fischl, B., & Rosas, H. D. (2009). Age-associated alterations in cortical gray and white matter signal intensity and gray to white matter contrast. *NeuroImage*, 48(1), 21–28. [doi:10.1016/j.neuroimage.2009.06.074](https://doi.org/10.1016/j.neuroimage.2009.06.074). PMID 19580876.
- **Topological defects (`mris_fix_topology`).**
  Ségonne, F., Pacheco, J., & Fischl, B. (2007). Geometrically accurate topology-correction of cortical surfaces using nonseparating loops. *IEEE Transactions on Medical Imaging*, 26(4), 518–529. [doi:10.1109/TMI.2006.887364](https://doi.org/10.1109/TMI.2006.887364). PMID 17427739.
- **Euler number of the uncorrected surface.**
  Rosen, A. F. G., Roalf, D. R., Ruparel, K., Blake, J., Seelaus, K., Villa, L. P., Ciric, R., Cook, P. A., Davatzikos, C., Elliott, M. A., Garcia de La Garza, A., Gennatas, E. D., Quarmley, M., Schmitt, J. E., Shinohara, R. T., Tisdall, M. D., Craddock, R. C., Gur, R. E., Gur, R. C., & Satterthwaite, T. D. (2018). Quantitative assessment of structural image quality. *NeuroImage*, 169, 407–418. [doi:10.1016/j.neuroimage.2017.12.059](https://doi.org/10.1016/j.neuroimage.2017.12.059). PMID 29278774.

### Group data and templates

None of these data were measured in the subject. We assigned them by the name of an area, projected them through the registered spheres or transformed them by registering a template.

- **Receptor fingerprints.**
  Zilles, K., Bacha-Trams, M., Palomero-Gallagher, N., Amunts, K., & Friederici, A. D. (2015). Common molecular basis of the sentence comprehension network revealed by neurotransmitter receptor fingerprints. *Cortex*, 63, 79–89. [doi:10.1016/j.cortex.2014.07.007](https://doi.org/10.1016/j.cortex.2014.07.007). PMID 25243991.

  Palomero-Gallagher, N., & Zilles, K. (2018). Cyto- and receptor architectonic mapping of the human brain. *Handbook of Clinical Neurology*, 150, 355–387. [doi:10.1016/B978-0-444-63639-3.00024-4](https://doi.org/10.1016/B978-0-444-63639-3.00024-4). PMID 29496153.

  Ruland, S. H., Palomero-Gallagher, N., Hoffstaedter, F., Eickhoff, S. B., Mohlberg, H., & Amunts, K. (2022). The inferior frontal sulcus: Cortical segregation, molecular architecture and function. *Cortex*, 153, 235–256. [doi:10.1016/j.cortex.2022.03.019](https://doi.org/10.1016/j.cortex.2022.03.019). PMID 35568575. The study that identified areas ifs1–ifs4, ifj1 and ifj2.

  The EBRAINS DOIs of the 36 datasets are listed under [Receptor datasets](#receptor-datasets).
- **Cell density by layer (BigBrain).**
  Amunts, K., Lepage, C., Borgeat, L., Mohlberg, H., Dickscheid, T., Rousseau, M. É., Bludau, S., Bazin, P. L., Lewis, L. B., Oros-Peusquens, A. M., Shah, N. J., Lippert, T., Zilles, K., & Evans, A. C. (2013). BigBrain: an ultrahigh-resolution 3D human brain model. *Science*, 340(6139), 1472–1475. [doi:10.1126/science.1235381](https://doi.org/10.1126/science.1235381). PMID 23788795. BigBrain is one post-mortem brain.

  Wagstyl, K., Larocque, S., Cucurull, G., Lepage, C., Cohen, J. P., Bludau, S., Palomero-Gallagher, N., Lewis, L. B., Funck, T., Spitzer, H., Dickscheid, T., Fletcher, P. C., Romero, A., Zilles, K., Amunts, K., Bengio, Y., & Evans, A. C. (2020). BigBrain 3D atlas of cortical layers: Cortical and laminar thickness gradients diverge in sensory and motor cortices. *PLOS Biology*, 18(4), e3000678. [doi:10.1371/journal.pbio.3000678](https://doi.org/10.1371/journal.pbio.3000678). PMID 32243449. Source of the donor's sex and age.

  Upschulte, E., Harmeling, S., Amunts, K., & Dickscheid, T. (2022). Contour proposal networks for biomedical instance segmentation. *Medical Image Analysis*, 77, 102371. [doi:10.1016/j.media.2022.102371](https://doi.org/10.1016/j.media.2022.102371). PMID 35180674. The cell segmentation method of the twelve EBRAINS datasets "Layer-specific distributions of segmented cells" (Dickscheid, Bludau, Paquola, Schiffer, Upschulte & Amunts, 2021), whose DOIs are listed in [cell density by layer](../features/cortical-layers.md#data).
- **Functional connectivity.**
  Domhof, J. W. M., Jung, K., Eickhoff, S. B., & Popovych, O. V. (2021). Parcellation-induced variation of empirical and simulated brain connectomes at group and subject levels. *Network Neuroscience*, 5(3), 798–830. [doi:10.1162/netn_a_00202](https://doi.org/10.1162/netn_a_00202). PMID 34746628. We used the EBRAINS dataset "Atlas based HCP connectomes" v1.2 ([10.25493/3PMM-FPW](https://doi.org/10.25493/3PMM-FPW)), computed from HCP S1200 data on Julich-Brain's volumetric map. The network matrix uses the same dataset for Schaefer's 200 parcels (17-network version), with the 7-network label of each parcel from the CBIG centroid tables of Schaefer et al. (2018, above).

  Achard, S., Coeurjolly, J.-F., Lafaye de Micheaux, P., Lbath, H., & Richiardi, J. (2023). Inter-regional correlation estimators for functional magnetic resonance imaging. *NeuroImage*, 282, 120388. [doi:10.1016/j.neuroimage.2023.120388](https://doi.org/10.1016/j.neuroimage.2023.120388). PMID 37805021. Cited for the dependence of correlations on region size.
- **F-TRACT stimulation responses.**
  Trebaul, L., Deman, P., Tuyisenge, V., Jedynak, M., Hugues, E., Rudrauf, D., … Kahane, P., & David, O. (2018). Probabilistic functional tractography of the human cortex revisited. *NeuroImage*, 181, 414–429. [doi:10.1016/j.neuroimage.2018.07.039](https://doi.org/10.1016/j.neuroimage.2018.07.039). PMID 30025851. We used the parcellation-based atlas F-TRACT_P_01_v2307 (Jedynak, Boyer, Lemaréchal, Trebaul, Tadel, … & F-TRACT Consortium, 2023, EBRAINS, [10.25493/JYVR-WJ7](https://doi.org/10.25493/JYVR-WJ7)), on the areas of Julich-Brain 3.0.

  Lemaréchal, J.-D., Jedynak, M., Trebaul, L., Boyer, A., Tadel, F., Bhattacharjee, M., … David, O., & F-TRACT consortium (2022). A brain atlas of axonal and synaptic delays based on modelling of cortico-cortical evoked potentials. *Brain*, 145(5), 1653–1667. [doi:10.1093/brain/awab362](https://doi.org/10.1093/brain/awab362). PMID 35416942. Cited for the increase of delays with distance. Its modelled axonal delays are not shown.
- **Thalamocortical stimulation responses.**
  Lyu, D., Stiger, J. R., Lusk, Z., Buch, V., & Parvizi, J. (2025). Mapping human thalamocortical connectivity with electrical stimulation and recording. *Nature Neuroscience*, 28(8), 1797–1809. [doi:10.1038/s41593-025-02009-x](https://doi.org/10.1038/s41593-025-02009-x). PMID 40664975. We used the authors' Zenodo record ([10.5281/zenodo.16939708](https://doi.org/10.5281/zenodo.16939708)), a later version of the deposit cited in the paper ([10.5281/zenodo.15330862](https://doi.org/10.5281/zenodo.15330862)). We assigned contacts to Destrieux areas through HCP's `fs_LR`-to-`fsaverage` sphere deformations.
- **Visual field map.**
  Benson, N. C., Jamison, K. W., Arcaro, M. J., Vu, A. T., Glasser, M. F., Coalson, T. S., Van Essen, D. C., Yacoub, E., Ugurbil, K., Winawer, J., & Kay, K. (2018). The Human Connectome Project 7 Tesla retinotopy dataset: Description and population receptive field analysis. *Journal of Vision*, 18(13), 23. [doi:10.1167/18.13.23](https://doi.org/10.1167/18.13.23). PMID 30593068.

  Benson, N. C., Butt, O. H., Brainard, D. H., & Aguirre, G. K. (2014). Correction of distortion in flattened representations of the cortical surface allows prediction of V1–V3 functional organization from anatomy. *PLoS Computational Biology*, 10(3), e1003538. [doi:10.1371/journal.pcbi.1003538](https://doi.org/10.1371/journal.pcbi.1003538). PMID 24676149.

  Benson, N. C., & Winawer, J. (2018). Bayesian analysis of retinotopic maps. *eLife*, 7, e40224. [doi:10.7554/eLife.40224](https://doi.org/10.7554/eLife.40224). PMID 30520736. This study fitted the template to the HCP 7T group average and measured its error. We used version 4.0 of the template, from [neuropythy](https://github.com/noahbenson/neuropythy), commit `a3d240f`.

  Wang, L., Mruczek, R. E., Arcaro, M. J., & Kastner, S. (2015). Probabilistic maps of visual topography in human cortex. *Cerebral Cortex*, 25(10), 3911–3931. [doi:10.1093/cercor/bhu277](https://doi.org/10.1093/cercor/bhu277). PMID 25452571. We used the maximum-probability atlas on `fsaverage` that the HCP 7T retinotopy dataset distributes (`atlasmgz.zip`, [OSF bw9ec](https://osf.io/bw9ec/)). Its 25 topographic maps cover 22 visual areas, because V1, V2 and V3 each have a dorsal and a ventral map.
- **Body map.**
  Barch, D. M., Burgess, G. C., Harms, M. P., Petersen, S. E., Schlaggar, B. L., Corbetta, M., … Van Essen, D. C., & WU-Minn HCP Consortium (2013). Function in the human connectome: Task-fMRI and individual differences in behavior. *NeuroImage*, 80, 169–189. [doi:10.1016/j.neuroimage.2013.05.033](https://doi.org/10.1016/j.neuroimage.2013.05.033). PMID 23684877. We used the group z maps of the motor task in 486 people, for the foot, hand and tongue, each minus the average of the movements ([NeuroVault collection 457](https://neurovault.org/collections/457/)).

  Van Essen, D. C., Smith, S. M., Barch, D. M., Behrens, T. E. J., Yacoub, E., Ugurbil, K., & WU-Minn HCP Consortium (2013). The WU-Minn Human Connectome Project: An overview. *NeuroImage*, 80, 62–79. [doi:10.1016/j.neuroimage.2013.05.041](https://doi.org/10.1016/j.neuroimage.2013.05.041). PMID 23684880.

  Wu, J., Ngo, G. H., Greve, D., Li, J., He, T., Fischl, B., Eickhoff, S. B., & Yeo, B. T. T. (2018). Accurate nonlinear mapping between MNI volumetric and FreeSurfer surface coordinate systems. *Human Brain Mapping*, 39(9), 3793–3808. [doi:10.1002/hbm.24213](https://doi.org/10.1002/hbm.24213). PMID 29770530. We projected the maps to `fsaverage` with this registration-fusion mapping (RF-ANTs).
- **Language network.**
  Lipkin, B., Tuckute, G., Affourtit, J., Small, H., Mineroff, Z., Kean, H., … Nieto-Castañón, A., & Fedorenko, E. (2022). Probabilistic atlas for the language network based on precision fMRI data from >800 individuals. *Scientific Data*, 9(1), 529. [doi:10.1038/s41597-022-01645-3](https://doi.org/10.1038/s41597-022-01645-3). PMID 36038572. We used the surface version of the atlas on `fsaverage` (`FS Atlas.zip`, [figshare](https://doi.org/10.6084/m9.figshare.20425209.v1)).
- **Aphasia Recovery Cohort.**
  Gibson, M., Newman-Norlund, R., Bonilha, L., Fridriksson, J., Hickok, G., Hillis, A. E., den Ouden, D. B., & Rorden, C. (2024). The Aphasia Recovery Cohort, an open-source chronic stroke repository. *Scientific Data*, 11(1), 981. [doi:10.1038/s41597-024-03819-7](https://doi.org/10.1038/s41597-024-03819-7). PMID 39251640. We used OpenNeuro ds004884 v1.0.2 ([10.18112/openneuro.ds004884.v1.0.2](https://doi.org/10.18112/openneuro.ds004884.v1.0.2)), and the normalised lesions and mean T1 of the cohort from the authors' [demonstration repository](https://github.com/neurolabusc/AphasiaRecoveryCohortDemo), commit `1d24ad4`. Twelve of its T1 scans test the [outline and filling](../features/lesions-in-a-scan.md#validation) of a stroke on a user's scan.
- **Disorder effects (ENIGMA).**
  Larivière, S., Paquola, C., Park, B. Y., Royer, J., Wang, Y., Benkarim, O., … Thompson, P. M., & Bernhardt, B. C. (2021). The ENIGMA Toolbox: multiscale neural contextualization of multisite neuroimaging datasets. *Nature Methods*, 18(7), 698–700. [doi:10.1038/s41592-021-01186-4](https://doi.org/10.1038/s41592-021-01186-4). PMID 34194050. We used the tables of the toolbox's repository ([MICA-MNI/ENIGMA](https://github.com/MICA-MNI/ENIGMA)), commit `b08974b`. The paper of each working group, with its PMID and, for three of them, an erratum, is listed in [disorder effects](../features/disorder-effects.md#data).
- **MNI152NLin2009cAsym template.**
  Fonov, V., Evans, A. C., Botteron, K., Almli, C. R., McKinstry, R. C., Collins, D. L., & Brain Development Cooperative Group (2011). Unbiased average age-appropriate atlases for pediatric studies. *NeuroImage*, 54(1), 313–327. [doi:10.1016/j.neuroimage.2010.07.033](https://doi.org/10.1016/j.neuroimage.2010.07.033). PMID 20656036. The 2009c template was first described in an abstract without a PMID: Fonov, Evans, McKinstry, Almli & Collins (2009), *NeuroImage*, 47, S102 ([10.1016/S1053-8119(09)70884-5](https://doi.org/10.1016/S1053-8119(09)70884-5)). We used the file distributed by TemplateFlow.
- **SPM12 tissue probability maps.**
  Ashburner, J., & Friston, K. J. (2005). Unified segmentation. *NeuroImage*, 26(3), 839–851. [doi:10.1016/j.neuroimage.2005.02.018](https://doi.org/10.1016/j.neuroimage.2005.02.018). PMID 15955494. We used `TPM.nii` of SPM12 (version 7771), built from the [IXI dataset](https://brain-development.org/ixi-dataset/).

### Receptor datasets

Each fingerprint is a separate EBRAINS dataset of receptor densities measured by Zilles, Palomero-Gallagher and colleagues. The six datasets of ifs1–ifs4, ifj1 and ifj2 are by Ruland, Palomero-Gallagher and Amunts. Please cite the datasets that you show by their DOIs.

| Measured in | DOI |
| :--- | :--- |
| Area 3b (PostCG) | [10.25493/tzby-96w](https://doi.org/10.25493/tzby-96w) |
| Area 4p (PreCG) | [10.25493/j5jr-yh0](https://doi.org/10.25493/j5jr-yh0) |
| Area 7A (SPL) | [10.25493/dqj7-kc8](https://doi.org/10.25493/dqj7-kc8) |
| Dorsal part of Area 44 (IFG) | [10.25493/yqcr-1dq](https://doi.org/10.25493/yqcr-1dq) |
| Ventral part of Area 44 (IFG) | [10.25493/p82m-pvm](https://doi.org/10.25493/p82m-pvm) |
| Area 45 (IFG) | [10.25493/qfsy-ywc](https://doi.org/10.25493/qfsy-ywc) |
| Area ifs1 (IFS) | [10.25493/shg2-7rs](https://doi.org/10.25493/shg2-7rs) |
| Area ifs2 (IFS) | [10.25493/14m7-qjr](https://doi.org/10.25493/14m7-qjr) |
| Area ifs3 (IFS) | [10.25493/z5jn-j28](https://doi.org/10.25493/z5jn-j28) |
| Area ifs4 (IFS) | [10.25493/yf9r-j87](https://doi.org/10.25493/yf9r-j87) |
| Area ifj1 (IFS, PreCS) | [10.25493/js85-vqd](https://doi.org/10.25493/js85-vqd) |
| Area ifj2 (IFS, PreCS) | [10.25493/vn1a-q2r](https://doi.org/10.25493/vn1a-q2r) |
| Area FG1 (FusG) | [10.25493/qn6k-chn](https://doi.org/10.25493/qn6k-chn) |
| Area FG2 (FusG) | [10.25493/vfcw-hxz](https://doi.org/10.25493/vfcw-hxz) |
| Area PF (IPL) | [10.25493/vsfy-eyf](https://doi.org/10.25493/vsfy-eyf) |
| Area PFcm (IPL) | [10.25493/5qdp-arh](https://doi.org/10.25493/5qdp-arh) |
| Area PFm (IPL) | [10.25493/fs3t-2r8](https://doi.org/10.25493/fs3t-2r8) |
| Area PFop (IPL) | [10.25493/9g1p-02s](https://doi.org/10.25493/9g1p-02s) |
| Area PFt (IPL) | [10.25493/e7pm-fdc](https://doi.org/10.25493/e7pm-fdc) |
| Area PGa (IPL) | [10.25493/62w8-ryf](https://doi.org/10.25493/62w8-ryf) |
| Area PGp (IPL) | [10.25493/x71t-hz](https://doi.org/10.25493/x71t-hz) |
| Area TE 1.0 (HESCHL) | [10.25493/ahx0-9pu](https://doi.org/10.25493/ahx0-9pu) |
| Area TE 2.1 (STG) | [10.25493/c279-428](https://doi.org/10.25493/c279-428) |
| Area hOc1 (V1, 17, CalcS) | [10.25493/p8sd-jmh](https://doi.org/10.25493/p8sd-jmh) |
| Dorsal part of Area hOc2 (V2, 18) | [10.25493/zj7e-kxz](https://doi.org/10.25493/zj7e-kxz) |
| Ventral part of Area hOc2 (V2, 18) | [10.25493/2e5c-pvm](https://doi.org/10.25493/2e5c-pvm) |
| Dorsal part of Area hOc3 (Cuneus) | [10.25493/4etw-9xb](https://doi.org/10.25493/4etw-9xb) |
| Ventral part of Area hOc3 (LingG) | [10.25493/tbmx-bz9](https://doi.org/10.25493/tbmx-bz9) |
| CA1 (Hippocampus) | [10.25493/y7yv-6q6](https://doi.org/10.25493/y7yv-6q6) |
| CA2 (Hippocampus) | [10.25493/4f4s-w5a](https://doi.org/10.25493/4f4s-w5a) |
| CA3 (Hippocampus) | [10.25493/xfhr-x41](https://doi.org/10.25493/xfhr-x41) |
| DG (Hippocampus) | [10.25493/m8pk-c82](https://doi.org/10.25493/m8pk-c82) |
| Putamen | [10.25493/4gz1-shh](https://doi.org/10.25493/4gz1-shh) |
| Globus pallidus | [10.25493/tprg-5vh](https://doi.org/10.25493/tprg-5vh) |
| Mediodorsal thalamic nucleus | [10.25493/gky8-nzr](https://doi.org/10.25493/gky8-nzr) |
| Anterior thalamic nucleus | [10.25493/kktt-1tk](https://doi.org/10.25493/kktt-1tk) |

## Licences

| Files | Source | Licence |
| :--- | :--- | :--- |
| `fsaverage` assets (built locally, not published) | FreeSurfer distribution | FreeSurfer Software License |
| `cdmd` assets and tracts | MGH CDMD, figshare | CC0 1.0 |
| `cortical-thickness.json`, `thickness-destrieux.field`, `thickness-desikan.field` | FreeSurfer 8.2 thickness of CDMD `sub_013` | CC0 1.0; the HCP-MMP, Julich-Brain and Schaefer means in `cortical-thickness.json` follow those atlases' rows |
| `cdmd` SLF I–III, callosal segments, cerebellar peduncles and anterior thalamic radiations | TractSeg pretrained weights | CC BY 4.0 (attribution) |
| `mni152` tracts (`public/diffusion/mni152-hcp1065/`) | HCP1065 population-averaged tract atlas (Yeh 2022) | CC BY-SA 4.0, with the HCP acknowledgment |
| HCP-MMP-derived files | Human Connectome Project, as projected to `fsaverage` by Mills (2016, figshare) | WU-Minn HCP Open Access Data Use Terms; CC BY 4.0 for the projection |
| `cab-np.json` | CAB-NP (Rutgers, Yale) | Non-commercial |
| `cortex-julich.glb`, `ribbon-julich.labels`, `tissues-julich.volume`, `thickness-julich.field` | Julich-Brain 3.1 (EBRAINS) | CC BY-NC-SA 4.0 |
| `mni152nlin2009casym/julich-probabilities.json`, `julich-probabilities.field` | Julich-Brain 3.1 probability maps (EBRAINS) | CC BY-NC-SA 4.0 |
| `tissues-arterial.volume`, the cortex meshes' `_TERRITORY` attribute, arterial regions and territory shares in `manifest.json` | Liu et al. 2023 | CC BY-SA 4.0 |
| `tissues-nettekoven.volume`, cerebellar functional regions and shares in `manifest.json` | Nettekoven et al. 2024 on the SUIT template (Diedrichsen lab) | CC BY-NC 3.0 |
| `tissues-choi.volume`, striatal network regions and shares in `manifest.json` | Choi et al. 2012, distributed with FreeSurfer 8.2 | FreeSurfer Software License |
| `cortex-schaefer.glb`, `ribbon-schaefer.labels`, `tissues-schaefer.volume`, `thickness-schaefer.field`, `networks-17-<atlas>.field`, `networks-17.json` | Schaefer 2018 (ThomasYeoLab/CBIG) | MIT |
| `neuropsych-domains.json`, area scores | Neurosynth | ODbL 1.0 |
| `receptor-fingerprints.json` | Zilles, Palomero-Gallagher, Ruland, Amunts and colleagues' receptor datasets (EBRAINS) | CC BY-NC-SA 4.0 |
| `stimulation-ftract.json` | F-TRACT_P_01_v2307 (EBRAINS) | CC BY-NC-SA 4.0 |
| `cortical-layers.json` | BigBrain cell datasets (EBRAINS) | CC BY-NC-SA 4.0 |
| `functional-connectivity.json` | Atlas based HCP connectomes v1.2 (EBRAINS) | CC BY 4.0; HCP Open Access Data Use Terms |
| `network-connectivity.json` | Atlas based HCP connectomes v1.2 (EBRAINS); Schaefer 2018 network labels (ThomasYeoLab/CBIG) | CC BY 4.0; HCP Open Access Data Use Terms; MIT for the labels |
| `arousal-nuclei.glb`, the arousal nuclei in `manifest.json` | FreeSurfer 8.2 SegmentAAN (Olchanyi et al. 2025) on CDMD and the MNI template; names and colours from the Harvard Ascending Arousal Network Atlas 2.0 (CC0 1.0) | FreeSurfer Software License |
| `stimulation-responses.json` | Lyu et al. 2025 (Zenodo) | CC BY 4.0 |
| `language-<atlas>.field`, the language network in `manifest.json` | LanA (Lipkin et al. 2022, figshare) | CC BY 4.0 |
| `disorder-effects.json` | ENIGMA working groups' summary statistics, as republished by the ENIGMA Toolbox | BSD-3-Clause |
| `retinotopy.json` | Benson template v4.0 (neuropythy) | AGPL-3.0 |
| `retinotopy.json` `visual_areas`, the cortex meshes' `_WANG_AREA` attribute, the visual areas in `manifest.json` | Wang et al. 2015, as distributed with the HCP 7T retinotopy dataset (OSF) | CC BY 4.0 |
| `stroke-cases.json`, `stroke-cases.masks` | Aphasia Recovery Cohort (OpenNeuro) and its authors' normalised lesions | CC0 1.0; BSD-2-Clause |
| `coordinates-mni152nlin2009casym.field` | MNI152NLin2009cAsym (McConnell Brain Imaging Centre, via TemplateFlow) | MNI template licence |
| `coordinates-spm12.field` | SPM12 tissue probability maps, built from IXI | GPL-2.0-or-later; IXI under CC BY-SA 3.0 |
| NextBrain-derived files | FreeSurfer 8.2 | None stated beyond FreeSurfer's |
| `public/histology/nextbrain-donors/`, `public/histology/nextbrain-brainstem/` | NextBrain donor sections (UCL BrainAtlas repositories) | CC0 1.0 |
| `spinal-cord.glb` | PAM50 (Spinal Cord Toolbox) on CDMD's cord | MIT |
| `mindsnap.bin` and Brainchop's runtime, in the viewer's bundle | `@brainchop/core` 1.1.7 | MIT; the package states no other terms for the weights |
| dcm2niix's worker and WebAssembly, in the viewer's bundle | `@niivue/dcm2niix` 1.4.20261029 | BSD-2-Clause; OpenJPEG, CharLS, zlib, cJSON, NanoJPEG and the Emscripten runtime, compiled into it, under their own terms |
| `web/src/lib/core/user-scan/topofit/align.onnx`, `topofit.onnx`, `template.json` | TopoFit, from FreeSurfer 8.2's `deepsurfer`, converted to ONNX | FreeSurfer Software License |
| `web/src/lib/core/user-scan/cerebnet/cerebnet-axial.onnx`, `cerebnet-coronal.onnx`, `cerebnet-sagittal.onnx` | CerebNet checkpoints v1.0.0 (Kügler, Faber, Bahrami-Rad & Reuter, Zenodo), converted to ONNX | CC BY 4.0 (attribution) |
| `web/src/lib/core/user-scan/lesion/synthstroke.onnx` | SynthStroke's network, from the SynthStrokeSPM toolbox, converted to ONNX | MIT |
| `web/src/lib/core/user-scan/fsaverage/sphere.bin`, `labels.bin` | `fsaverage`'s registered sphere and its five atlases' labels | FreeSurfer Software License; each atlas's own row above |
| `web/src/lib/core/user-scan/fsaverage/language.bin` | LanA on `fsaverage` (Lipkin et al. 2022, figshare), as bytes | CC BY 4.0 |
| `web/src/lib/core/user-scan/fsaverage/body.bin` | The HCP motor task's group maps on `fsaverage`: the movement with the highest z at each vertex, and the movements that reach the threshold | HCP Open Access Data Use Terms |
| `public/scan-tools/<tool>.js`, `<tool>.wasm` | FreeSurfer 8.2.0's `mris_remesh`, `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register`, modified and compiled to WebAssembly | FreeSurfer Software License; the linked libraries' licences, in `public/scan-tools/NOTICE.txt` |
| `public/scan-tools/lh.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif` and its `rh.` counterpart | FreeSurfer 8.2.0's folding atlases, unmodified | FreeSurfer Software License |
| Viewer and pipeline code | This repository | AGPL-3.0-or-later ([`LICENSE`](https://github.com/JoshuaDuq/planumatlas/blob/main/LICENSE), [`NOTICE`](https://github.com/JoshuaDuq/planumatlas/blob/main/NOTICE)) |

The AGPL covers the code and not the data. Anyone who runs a modified version for others, including as a website, must offer them its source. Code committed before 29 October 2026 was published under the MIT License, and copies obtained under it keep those terms.

### FreeSurfer Software License (`fsaverage`)

These files are modified versions of FreeSurfer data (converted, resampled and re-encoded) and not the original files. They are distributed under Part B of the FreeSurfer Software License Agreement (Version 1.0, February 2011), reproduced as it requires:

> All or portions of this licensed product (such portions are the "Software") have been obtained under license from The General Hospital Corporation and are subject to the following terms and conditions:
>
> License from MGH with Right to Sublicense ("Software License")
>
> As used in this Software License, "you" means the individual downloading and/or using, reproducing, modifying, displaying and/or distributing the Software and the institution or entity which employs or is otherwise affiliated with such individual in connection therewith. The General Hospital Corporation, Boston MA, USA ("MGH") hereby grants you, with right to sublicense, with respect to MGH's rights in the software, and data, if any, which is the subject of this Software License (collectively, the "Software"), a royalty-free, non-exclusive license to use, reproduce, make derivative works of, display and distribute the Software, provided that: (a) you accept and adhere to all of the terms and conditions of this Software License; (b) in connection with any copy of or sublicense of all or any portion of the Software, all of the terms and conditions in this Software License shall appear in and shall apply to such copy and such sublicense, including without limitation all source and executable forms and on any user documentation, prefaced with the following words: "All or portions of this licensed product (such portions are the "Software") have been obtained under license from The General Hospital Corporation and are subject to the following terms and conditions:" (c) you preserve and maintain all applicable attributions, copyright notices and licenses included in or applicable to the Software; (d) modified versions of the Software must be clearly identified and marked as such, and must not be misrepresented as being the original Software; and (e) you consider making, but are under no obligation to make, the source code of any of your modifications to the Software freely available to others on an open source basis. The license granted in this Software License includes without limitation the right to (i) incorporate the Software into proprietary programs (subject to any restrictions applicable to such programs), (ii) add your own copyright statement to your modifications of the Software, and (iii) provide additional or different license terms and conditions in your sublicenses of modifications of the Software; provided that in each case your use, reproduction or distribution of such modifications otherwise complies with the conditions stated in this Software License. This Software License does not grant any rights with respect to third party software, except those rights that MGH has been authorized by a third party to grant to you, and accordingly you are solely responsible for (i) obtaining any permissions from third parties that you need to use, reproduce, make derivative works of, display and distribute the Software, and (ii) informing your sublicensees, including without limitation your end-users, of their obligations to secure any such required permissions. The Software has been designed for research purposes only and has not been reviewed or approved by the Food and Drug Administration or by any other agency. YOU ACKNOWLEDGE AND AGREE THAT CLINICAL APPLICATIONS ARE NEITHER RECOMMENDED NOR ADVISED. Any commercialization of the Software is at the sole risk of the party or parties engaged in such commercialization. You further agree to use, reproduce, make derivative works of, display and distribute the Software in compliance with all applicable governmental laws, regulations and orders, including without limitation those relating to export and import control. The Software is provided "AS IS" and neither MGH nor any contributor to the software (each a "Contributor") shall have any obligation to provide maintenance, support, updates, enhancements or modifications thereto. MGH AND ALL CONTRIBUTORS SPECIFICALLY DISCLAIM ALL EXPRESS AND IMPLIED WARRANTIES OF ANY KIND INCLUDING, BUT NOT LIMITED TO, ANY WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. IN NO EVENT SHALL MGH OR ANY CONTRIBUTOR BE LIABLE TO ANY PARTY FOR DIRECT, INDIRECT, SPECIAL, INCIDENTAL, EXEMPLARY OR CONSEQUENTIAL DAMAGES HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY ARISING IN ANY WAY RELATED TO THE SOFTWARE, EVEN IF MGH OR ANY CONTRIBUTOR HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. TO THE MAXIMUM EXTENT NOT PROHIBITED BY LAW OR REGULATION, YOU FURTHER ASSUME ALL LIABILITY FOR YOUR USE, REPRODUCTION, MAKING OF DERIVATIVE WORKS, DISPLAY, LICENSE OR DISTRIBUTION OF THE SOFTWARE AND AGREE TO INDEMNIFY AND HOLD HARMLESS MGH AND ALL CONTRIBUTORS FROM AND AGAINST ANY AND ALL CLAIMS, SUITS, ACTIONS, DEMANDS AND JUDGMENTS ARISING THEREFROM. None of the names, logos or trademarks of MGH or any of MGH's affiliates or any of the Contributors, or any funding agency, may be used to endorse or promote products produced in whole or in part by operation of the Software or derived from or based on the Software without specific prior written permission from the applicable party. Any use, reproduction or distribution of the Software which is not in accordance with this Software License shall automatically revoke all rights granted to you under this Software License and render Paragraphs 1 and 2 of this Software License null and void. This Software License does not grant any rights in or to any intellectual property owned by MGH or any Contributor except those rights expressly granted hereunder.

The arousal nuclei (`arousal-nuclei.glb`), SegmentAAN's segmentations of the CC0 subject and of the MNI template, are distributed under the same terms.

The TopoFit graphs and template used for the surfaces of a user's own scan (`align.onnx`, `topofit.onnx`, `template.json`) are FreeSurfer 8.2's models converted to another format, and are distributed under the same terms.

The tools that register the cortex of a user's own scan to `fsaverage` (`public/scan-tools/`) are modified versions of FreeSurfer 8.2.0's programs, compiled to WebAssembly. They retain the licence check, and each tool reads the user's own FreeSurfer licence file. They are distributed under the same terms, which are included in each `.js` and `.wasm` file. `NOTICE.txt` in the same folder lists the modifications and contains the licences of the linked libraries. The folding atlases in that folder are FreeSurfer's files, unmodified.

The complete agreement is in [`public/models/licenses/FreeSurfer.html`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/FreeSurfer.html).

### CC0 1.0 (CDMD)

CDMD is dedicated to the public domain. We made the following changes, which `provenance.json` records, to the files in `public/diffusion/cdmd-sub-013/`:

- The T1 is the file imported by the reconstruction, stored as int16 with a scale and offset on the same header, grid and affine.
- The 35 TRK bundles were tracked from the subject's diffusion data (17 by RecoBundles, 18 by TractSeg). Their ends were trimmed inside the brain, and they were resampled to 0.5 mm steps. In the left and right bundles, streamlines that run 10 mm or more in the opposite cerebral hemisphere were removed.
- The FA map is the tensor FA of the same diffusion data, resampled onto the T1.

The 18 TractSeg bundles also credit TractSeg, whose pretrained weights are [CC BY 4.0](#cc-by-40-stimulation-responses).

### NextBrain

The atlas and the SuperSynth model come from FreeSurfer's distribution server, and the segmentation tool is part of FreeSurfer 8.2. The NextBrain paper states no separate licence, and Planum claims none beyond FreeSurfer's. The earlier source of NextBrain labels warped to MNI space published no licence. The unpublished `fsaverage` brain still uses it, and that volume is therefore not redistributed.

The donor sections come from the five UCL BrainAtlas repositories, which state no licence. The study's deposit on the UCL Research Data Repository is CC0 1.0, and the repository's team confirmed in December 2026 that the BrainAtlas repositories are also to be treated as CC0. The published images are crops of those sections at reduced resolution, with the outlines of the donors' labels.

### HCP Open Access Data Use Terms

`cortex-hcp-mmp.glb`, `ribbon-hcp-mmp.labels`, `tissues-hcp-mmp.volume`, `functional-regions.json` and `cab-np.json` derive from HCP-MMP1.0. `functional-connectivity.json` and `network-connectivity.json` derive from HCP S1200 data, and their data descriptor states that the HCP terms also apply. Three sets of files derive from the HCP motor task's group maps: `body-map-<atlas>.field`; `data/fsaverage/surf/?h.tfMRI_MOTOR_*-AVG_zstat1.mgz`, the maps projected to `fsaverage`; and `web/src/lib/core/user-scan/fsaverage/body.bin`, which gives the movement with the highest z there. The terms pass to every recipient, require an acknowledgement in the wording given under [Acknowledgements](#acknowledgements) and forbid identifying or contacting participants. Full terms: [`HCP-Data-Use-Terms.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/HCP-Data-Use-Terms.txt).

### CAB-NP licence

Non-commercial only. Redistribution is allowed without permission if no financial return is made, the conditions are passed on and the original files are included. The assignments are therefore stored in `cab-np.json`, separately from the meshes, with the unmodified [licence](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/CAB-NP.txt) and [label key](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/CAB-NP-LabelKey.txt). Commercial use needs a licence from the universities.

### CC BY-NC-SA 4.0 (Julich-Brain)

Non-commercial, share-alike. The Julich-Brain files derived for each brain remain under CC BY-NC-SA 4.0, with the dataset and Amunts et al. (2020) credited and the changes stated (projection to each brain; gap maps and medial masks left unassigned; the MNI152 probability maps rounded to 1/255 and stored sparse). Full terms: [`Julich-Brain-CC-BY-NC-SA-4.0.pdf`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/Julich-Brain-CC-BY-NC-SA-4.0.pdf).

### CC BY-SA 4.0 (arterial territories)

Attribution, share-alike. The arterial territory files derived for each brain remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with Liu et al. (2023) credited and the changes stated (registration of the atlas's template to each brain, nearest-neighbour transfer, cerebral tissue under a vertebro-basilar label assigned to its nearest cerebral territory, the medial lenticulostriate territory renamed, and territories derived for each vertex and region). The atlas's label file states CC BY-SA 4.0 but links to the CC BY legal code, and its NITRC project page lists the licence as Attribution. Planum follows the stricter of the two. The rest of each cortex mesh remains under the terms of its own source.

### CC BY-SA 4.0 (HCP1065 tract atlas)

Attribution, share-alike. The 23 TRK files in `public/diffusion/mni152-hcp1065/` remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with Yeh (2022) credited and the changes stated in `provenance.json`: every fourth streamline of each atlas file kept, the points read at their voxel centres and multiplied by the template's scale of 0.9, the five parts of the cingulum joined into one bundle per side, each end trimmed inside the template's brain, and the lines resampled to 0.5 mm steps. The atlas is derived from Human Connectome Project data, and `provenance.json` includes the HCP acknowledgement. The brain outline in the same folder is that of the template.

### CC BY-NC 3.0 (functional cerebellar atlas)

Non-commercial, with attribution. The SUIT template and the atlases distributed with it, including the map of Nettekoven et al. (2024), are under [CC BY-NC 3.0 Unported](https://creativecommons.org/licenses/by-nc/3.0/) ([licence file](https://github.com/DiedrichsenLab/cerebellar_atlases/blob/6857dfa732de6dd60c94da2f84d0b15ccf316618/tpl-SUIT/LICENSE)). The files derived for each brain credit Nettekoven et al. (2024) and Diedrichsen (2006) and state the changes, which are registration to that brain and restriction to its cerebellar cortex.

### Open Database License (`neuropsych-domains.json`)

Derived from Neurosynth under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and shared under it. Public use must attribute Neurosynth (Yarkoni et al. 2011), and derived databases must remain under the ODbL.

### MIT (`spinal-cord.glb`)

PAM50 and its white-matter atlas are distributed through the Spinal Cord Toolbox's OSF project, which declares the MIT licence. The PAM50 repository itself states none. The copyright notice must be kept with the cord. Full terms: [`PAM50.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/PAM50.txt).

The Schaefer parcellation is distributed in the CBIG repository under the MIT licence, whose notice is included as [`Schaefer-CBIG-MIT.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/Schaefer-CBIG-MIT.txt).

### CC BY-NC-SA 4.0 (receptor fingerprints, F-TRACT, cortical layers)

Non-commercial, share-alike, as for Julich-Brain. Each file credits its sources and states the changes made:

- `receptor-fingerprints.json` credits each dataset by its DOI ([Receptor datasets](#receptor-datasets)). Each fingerprint was assigned to the region of the same name in each brain.
- `stimulation-ftract.json` credits F-TRACT_P_01_v2307 and Trebaul et al. (2018). The areas of Julich-Brain 3.0 were matched to those of 3.1 by name. Rates are given only for pairs recorded in at least three implantations, and peak delays only where a rate is given, each with the distance between the centroids of the two areas in that brain.
- `cortical-layers.json` credits BigBrain and each cell dataset. The cell counts of each dataset were converted to densities per layer, averaged over its patches and assigned to the Julich-Brain area of the same name.

### CC BY 4.0 (stimulation responses)

Attribution. The files below credit their sources, and we made these changes:

- `stimulation-responses.json` credits Lyu et al. (2025) and its Zenodo record, and states the changes. The authors' classifications of single pairs were pooled into response rates for each pair of their labels, by side, and contacts were assigned to Destrieux areas through HCP's sphere deformations.
- `functional-connectivity.json` credits Domhof et al. (2021) and its EBRAINS dataset. The correlations of each Julich-Brain area were assigned to the parcel of the same name.
- `network-connectivity.json` credits the same sources. The matrices of the 200 subjects were averaged in Fisher z, each Schaefer parcel was assigned its 7-network label, and the parcels were sorted by network.
- The 18 TractSeg bundles were made with TractSeg's pretrained weights, which are credited in the bibliography.
- The HCP-MMP1.0 files use the projection to `fsaverage` of Mills (2016). Each area was projected to each brain through the registered spheres.
- `language-<atlas>.field` and `language.bin` derive from LanA (Lipkin et al. 2022). The share of people was projected from `fsaverage` to each cortex and stored as bytes.
- The visual areas are those of Wang et al. (2015), credited with the HCP 7T retinotopy dataset that distributes them. Each area was projected from `fsaverage` to the subject by the nearest vertex of the registered spheres, and a position for its name was chosen in each area.
- The CerebNet graphs (`web/src/lib/core/user-scan/cerebnet/`) credit the CerebNet checkpoints v1.0.0 by David Kügler, Jenny Faber, Emad Bahrami-Rad and Martin Reuter (Zenodo, [10.5281/zenodo.10390742](https://doi.org/10.5281/zenodo.10390742)). FastSurfer's networks were converted to ONNX by `scripts/prepare_scan_cerebnet.py`, with max pooling and max unpooling rewritten as strided maxima and masks, maxout as elementwise maxima and PReLU as LeakyReLU, and the weights stored as float16. If the browser segmented the lobules of a scan, the scan's `provenance.json` states the checkpoints, their licence and this change.

### AGPL-3.0 (visual field map)

neuropythy distributes the Benson template under the [GNU AGPL 3.0](https://www.gnu.org/licenses/agpl-3.0.html), and `retinotopy.json`, derived from it, remains under that licence, which is also the licence of Planum's code. Its source is the commit given in the bibliography. We projected the template from `fsaverage` to the subject through the registered spheres, for V1–V3 only.

### CC0 1.0 and BSD-2-Clause (stroke cases)

The Aphasia Recovery Cohort is dedicated to the public domain. The normalised lesion maps and the cohort's mean T1 come from Chris Rorden's demonstration repository under the BSD-2-Clause licence, whose notice is included as [`ARC-normalised-lesions-BSD-2-Clause.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/ARC-normalised-lesions-BSD-2-Clause.txt). We transformed each lesion to the subject through a registration of that mean T1, and measured its overlap with the subject's regions.

### MIT (Brainchop)

**Open your scan…** segments a T1-weighted scan with the MindSnap model and runtime of `@brainchop/core`. Its MIT licence and the package's third-party notices are included as [`Brainchop-MIT.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/Brainchop-MIT.txt).

### MIT (SynthStroke)

**Open your scan…** suggests the outline of a stroke with the network of the SynthStrokeSPM toolbox, Copyright (c) 2025 Liam Chalcroft. `scripts/prepare_scan_synthstroke.py` converts it to ONNX, with PReLU rewritten as LeakyReLU, the lesion's softmax probability as an equivalent expression, and the weights stored as float16. The licence is included as [`SynthStroke-MIT.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/SynthStroke-MIT.txt).

### BSD-2-Clause (dcm2niix)

**Open your scan…** reads a DICOM series with dcm2niix, which Planum runs unmodified as the WebAssembly build of `@niivue/dcm2niix`. Its copyright notice, conditions and disclaimer, and those of the libraries compiled into it, are included as [`dcm2niix-BSD-2-Clause.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/dcm2niix-BSD-2-Clause.txt).

### BSD-3-Clause (disorder effects)

The ENIGMA Toolbox repository distributes its summary statistics under the BSD 3-Clause licence, whose notice is included as [`ENIGMA-Toolbox-BSD-3-Clause.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/ENIGMA-Toolbox-BSD-3-Clause.txt). We assigned the rows of each table to the regions of each brain by name, and kept only those that pass the table's false discovery rate.

### MNI template licence and GPL-2.0 (published coordinates)

Each coordinate field is derived from a registration of its template to the brain shown, and the copyright notices of both templates are included in `manifest.json`. MNI152NLin2009cAsym is distributed under this notice:

> Copyright (C) 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University.
>
> Permission to use, copy, modify, and distribute this software and its documentation for any purpose and without fee is hereby granted, provided that the above copyright notice appear in all copies. The authors and McGill University make no representations about the suitability of this software for any purpose. It is provided “as is” without express or implied warranty. The authors are not responsible for any data loss, equipment damage, property loss, or injury to subjects or patients resulting from the use or misuse of this software package.

SPM12's tissue probability maps are part of SPM12 (version 7771), Copyright (C) 1991,1994-2020 Wellcome Centre for Human Neuroimaging, under the [GNU GPL 2.0 or later](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html), whose text is included as [`SPM12-GPL-2.0.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/models/licenses/SPM12-GPL-2.0.txt). They are built from the IXI dataset, which is under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

(acknowledgements)=
(citation)=
## Citation and acknowledgements

A paper, poster or talk that shows a view from Planum should cite Planum ([`CITATION.cff`](https://github.com/JoshuaDuq/planumatlas/blob/main/CITATION.cff); RRID:SCR_029332) and the sources of that view in the bibliography. The following datasets should be cited by their DOIs as well as their papers: CDMD, Julich-Brain 3.1, the [receptor datasets](#receptor-datasets), F-TRACT, the HCP connectomes behind functional connectivity, the [BigBrain cell datasets](../features/cortical-layers.md#data), Lyu et al.'s Zenodo record and the Aphasia Recovery Cohort. **References for this view**, in the Provenance sheet, lists the sources of the current view, with the acknowledgement below if a layer derived from HCP data is shown. The list can be copied as text or saved as BibTeX or RIS.

**Human Connectome Project.** The HCP terms require an acknowledgement, in this wording, for HCP-MMP and everything derived from it: the HCP-MMP atlas, the functional divisions and the CAB-NP networks. The same wording applies to the visual field map, which is fitted to HCP 7T data, the body map, which uses HCP group task maps, functional connectivity, which is computed from HCP S1200 data, and the tracts of the MNI template (HCP1065).

> Data were provided [in part] by the Human Connectome Project, WU-Minn Consortium (Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657) funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for Neuroscience Research; and by the McDonnell Center for Systems Neuroscience at Washington University.

**Computing.** CDMD's RecoBundles tracts and the Neurosynth term scores were computed on Rorqual, a cluster of Calcul Québec and the Digital Research Alliance of Canada. Publications about Planum itself therefore include the [Alliance's acknowledgement](https://www.alliancecan.ca/en/our-services/advanced-research-computing/acknowledging-alliance):

> This research was enabled in part by support provided by Calcul Québec (calculquebec.ca) and the Digital Research Alliance of Canada (alliancecan.ca).

## Intended use

Research and education only. Planum is not a medical device, has not been reviewed by any regulator, and must not be used for diagnosis, treatment or any clinical decision.
