# Claude connector

The Planum connector draws brain structures inside a conversation with Claude. An answer about the hippocampus, for example, can come with an interactive 3D view of it and a section of the MRI it was segmented from. The connector is free, needs no account and only reads published data. It is for education and research, and must not inform diagnosis or treatment.

## Setup

1. In Claude, open [Connectors](https://claude.ai/customize/connectors) and add a custom connector ([Claude's instructions](https://claude.com/docs/connectors/custom/add-unlisted)).
2. Enter the address `https://mcp.planumatlas.com/mcp`. No sign-in is asked for.
3. Ask a question about where a brain structure lies.

Three questions that draw a card:

- "Where are the hippocampus and the amygdala?"
- "How do the caudate nucleus, putamen and globus pallidus fit together?"
- "What does the arcuate fasciculus look like?"

## Data

All structures come from one healthy adult, CDMD `sub_013`. The card names the source of each.

| Structures | Source | Terms |
| :--- | :--- | :--- |
| MRI and cortical surface | MGH CDMD, reconstructed with FreeSurfer 8.2 | CC0 1.0 |
| Gyri and lobes; sulci | Desikan-Killiany; Destrieux | CC0 1.0 |
| Deep structures | NextBrain, SuperSynth and FreeSurfer aseg segmentations of the same scan | CC0 1.0 |
| Cerebellar lobules | CerebNet | CC BY 4.0 for the model |
| Arousal nuclei of the brainstem | SegmentAAN | FreeSurfer Software License |
| Tracts | RecoBundles; TractSeg | CC0 1.0; CC BY 4.0 |

The citations are in [References](../reference/references.md).

## Method

Claude sends the names of up to four structures. The server looks them up among 153 names and returns the 3D shapes, one MRI section and the limits of each segmentation. A name outside the list is not drawn, and the card says so.

The shapes are simplified from the published meshes. No published vertex lies more than 1 mm from the simplified surface, and the volume of a deep structure changes by at most 2%. Tracts show an even share of the published streamlines, and the card gives that share.

## Display

- Drag the brain to rotate it.
- Move the slider to change the MRI section. Coronal and axial sections follow the radiological convention, with the person's right on the left of the image.
- Select a part of the brain or of the section to read its name, and for a region its definition and sources.
- **Open in Planum** opens the same structures in the full atlas.

The card is written in French when the conversation is in French, and in English otherwise.

## Limitations

- One brain cannot show how much people differ.
- A segmentation can leave out part of a structure or place it a few millimetres away. The card states the known limits under the name of the structure.
- Functional areas, Brodmann areas and networks are not drawn. The pituitary, the pineal gland and the internal capsule are not drawn either.
- The card gives the name, position and definition of a structure. The rest of the answer is written by Claude and is not checked by Planum.

## Troubleshooting

No card appears
: Check that the connector is turned on in the conversation, then ask for the structure by name: "Show me the thalamus with Planum". Cards need a version of Claude that displays interactive connectors.

"This view has no region named …"
: The structure is not in the list. Ask for the anatomical region it lies in. Broca's area, for example, lies in the inferior frontal gyrus.

The 3D view or the section fails to load
: Use **Try again** on the card. The 3D view needs WebGL 2.

Another problem
: Report it on [GitHub](https://github.com/JoshuaDuq/planumatlas/issues) or write to <joshua.duquette.1@ulaval.ca>. Report a security problem through [GitHub's private form](https://github.com/JoshuaDuq/planumatlas/security/advisories/new).

## Privacy

The connector receives the names of the structures to draw, not the conversation. The [privacy policy](../reference/connector-privacy.md) describes what is processed.

## Code availability

The server, the card and their tests are in [`mcp-app/`](https://github.com/JoshuaDuq/planumatlas/tree/main/mcp-app), under the GNU AGPL 3.0 or later.
