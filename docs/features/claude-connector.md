---
search_title: 3D brain anatomy in Claude
---

# Claude connector

The Planum connector displays brain structures inside a conversation with Claude. An answer about the hippocampus, for example, can include an interactive 3D view of the structure and a section of the MRI from which it was segmented. The connector is free, needs no account and reads only published data. It is for education and research and must not inform diagnosis or treatment.

## Setup

1. In Claude, open [Connectors](https://claude.ai/customize/connectors) and add a custom connector ([Claude's instructions](https://claude.com/docs/connectors/custom/add-unlisted)).
2. Enter the address `https://mcp.planumatlas.com/mcp`. No sign-in is required.
3. Ask about a brain structure, for example "Where are the hippocampus and the amygdala?" or "What does the arcuate fasciculus look like?"

## Data

All structures are those of one healthy adult, subject `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). The card cites the source of each, and the full citations are in [References](../reference/references.md).

**Table 1 | Sources of the structures.**

| Structures | Source | Terms |
| :--- | :--- | :--- |
| MRI and cortical surface | MGH CDMD, reconstructed with FreeSurfer 8.2 | CC0 1.0 |
| Gyri and lobes; sulci | Desikan-Killiany; Destrieux | CC0 1.0 |
| Deep structures | NextBrain, SuperSynth and FreeSurfer aseg segmentations of the same scan | CC0 1.0 |
| Cerebellar lobules | CerebNet | CC BY 4.0 for the model |
| Arousal nuclei of the brainstem | SegmentAAN | FreeSurfer Software License |
| Tracts | RecoBundles; TractSeg | CC0 1.0; CC BY 4.0 |

## Method

Claude sends the names of up to four structures. The server matches them against a list of 153 names and returns the 3D shapes, one MRI section and the known limits of each segmentation. A name outside the list is not displayed, and the card says so.

We simplified the shapes from the published meshes. No published vertex lies more than 1 mm from the simplified surface, and the volume of a deep structure changes by at most 2%. For tracts, the card displays a subset of the published streamlines and states its proportion.

## Display

The brain can be rotated, and a slider moves the MRI section. Coronal and axial sections follow the radiological convention, with the subject's right on the left of the image. Selecting a part of the brain or of the section gives its name and, for a region, its definition and sources. **Open in Planum** opens the same structures in the full atlas. The card is in French when the conversation is in French, and in English otherwise.

## Limitations

The card gives the name, position and definition of a structure. Claude writes the rest of the answer, and Planum does not check it.

A segmentation can omit part of a structure or displace it by a few millimetres, and the card states the known limits below the name of the structure. One brain cannot show how much people differ. Functional areas, Brodmann areas and networks are not available, nor are the pituitary, the pineal gland and the internal capsule.

## Troubleshooting

No card appears
: Check that the connector is turned on in the conversation, then ask for the structure by name ("Show me the thalamus with Planum"). Cards need a version of Claude that displays interactive connectors.

"This view has no region named …"
: The structure is not in the list. Ask for the anatomical region that contains it, such as the inferior frontal gyrus for Broca's area.

"This picture is from an earlier version of Planum"
: The connector was updated after the card was drawn, and the card could not request the new version. Ask for the structure again.

The 3D view or the section fails to load
: Use **Try again** on the card. The 3D view needs WebGL 2.

Another problem
: Report it on [GitHub](https://github.com/JoshuaDuq/planumatlas/issues) or write to <joshua.duquette.1@ulaval.ca>. Report a security problem through [GitHub's private form](https://github.com/JoshuaDuq/planumatlas/security/advisories/new).

## Privacy

The connector receives the names of the structures and no other part of the conversation. The [privacy policy](../reference/connector-privacy.md) describes what is processed.

## Code availability

The server, the card and their tests are in [`mcp-app/`](https://github.com/JoshuaDuq/planumatlas/tree/main/mcp-app), under the GNU AGPL 3.0 or later.
