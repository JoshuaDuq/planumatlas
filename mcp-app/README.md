# Planum in a chat (prototype)

An [MCP](https://modelcontextprotocol.io) server with one tool, `show_brain_regions`. In a client that
supports MCP Apps, such as Claude or ChatGPT, it draws up to four named structures in an interactive
3D view inside the answer.

- 153 names: the 34 Desikan-Killiany cortical regions, 11 sulci, 69 internal structures, 17 groups of
  them such as the lobes and the basal ganglia, and 22 tracts. The internal structures cover all of
  Planum's teaching set and five of its arousal nuclei. All are drawn on CDMD `sub_013`, in English and French.
- The tracts are Planum's 35 published bundles, from RecoBundles and TractSeg. The card draws an even
  share of each bundle's own streamlines, about 300 for both sides, and says what share that is.
  A tract alone is coloured by direction (red left–right, green front–back, blue up–down). Beside other
  structures it takes one colour. On the MRI, a dot marks each streamline that crosses the section.
- A sulcus is the cortex that lines it, as the Destrieux atlas labels it. That atlas labels the lateral
  sulcus only in part and the cingulate sulcus together with its gyrus, so those two are not offered.
- The pineal gland and the habenula are not offered: too little of them is labelled in this brain.
- The lobes follow
  [FreeSurfer's mapping](https://surfer.nmr.mgh.harvard.edu/fswiki/CorticalParcellation) of the
  Desikan-Killiany regions, with the cingulate cortex apart.
- A cortical region answers to its name with "gyrus", "cortex" or neither.
- A name may be plural or give a side: "hippocampi", "left hippocampus". The side sets the hemisphere drawn.
- A name outside that list is not drawn, and the card says so. If none is known, the answer lists the
  names available.
- Every picture comes with one MRI section, on the plane that crosses the most of the structures, then
  the most of their sides, with enough brain around them. A view from the side gets no sagittal section.
  Internal structures are outlined by the cuts of their 3D meshes. Cortical regions are outlined
  between the pial and white surfaces, with the site's own `ribbon-wedges.ts`. Coronal and axial
  sections are radiological.
- The fornix is drawn, outlined and credited from SuperSynth's segmentation, as on the site's 3D view.
- Around internal structures and tracts the cortex is a neutral grey, clear where it faces the reader and
  denser where a fold turns away. A teal line, the slider's colour, marks the section on the brain,
  unless the section faces the reader.
- Around surface cortex the brain is solid, and its folds hide what lies behind them.
- Where a published name promises more than its label holds, a note says so. Most come from the site's
  segmentation limits, the rest from `LIMITS` in `src/regions.ts`.
  The card keeps these limits in view and folds away what describes the shape.
- A shape at least 10% smaller than its label says by how much, which `build/scene.ts` measures. Surfaces
  cut the corners of voxels in small nuclei and thin tracts, and leave open fissures out of the vermis.
- A nucleus of the brainstem is drawn inside a grey outline of the midbrain, pons and medulla.
- A structure that would hide another one asked for, as the midbrain hides the red nucleus, is
  see-through too. `build/scene.ts` measures which do. Two or more internal structures open from
  slightly below, where fewer of them hide each other.
- A slider moves the section, where the client lets a view call its server. Each step is read with
  `read_mri_section`, which only the view can see.
- Tapping the brain moves the section to that point, where the client lets a view call its server.
- Tapping the brain or the section names a part and passes the name to the model, where the client allows it.
- A tapped part is defined, with its main connection and links to the papers, from the site's `data/region-definitions.yaml`.
  Groups and tracts have no definition.
- The model is told the viewpoint, the section and how far each structure's centre lies from the first
  one's, for differences of 4 mm or more. Tracts have no centre, and a structure and its own part get
  no distance. Distances are the scanned person's, along axes turned level with the MNI template by the
  published registration. The pictures keep the head as it lay in the scanner, about 16° nose-up.
- A 3D view or a section that fails says so and can be tried again.
- `build/scene.ts` simplifies the published meshes. No published vertex lies more than 1 mm from the
  simplified surface, and no internal structure changes by more than 2% of its published volume.
  Streamlines are straightened by at most 0.3 mm and rounded to 0.2 mm steps.

## Run

```bash
npm ci --prefix ../web --ignore-scripts
npm ci && npm test          # builds first; the view's tests need Chrome
npm start                  # http://127.0.0.1:3917/mcp
npx wrangler dev           # the Cloudflare Worker, at http://localhost:8787/mcp
node host/server.ts        # http://127.0.0.1:3918/host?region=thalamus, a local test host
node eval/tool-choice.ts    # does Claude call the tool? needs a signed-in claude command
```

For Claude Desktop, add to `claude_desktop_config.json`, with absolute paths:

```json
{ "mcpServers": { "planum": { "command": "node", "args": ["…/mcp-app/src/main.ts", "--stdio"] } } }
```

## Hosting

`src/worker.ts` serves the same tools on Cloudflare Workers, set up in `wrangler.jsonc` for
`mcp.planumatlas.com`. `npm run build` writes every MRI section, 1 mm apart, to `dist/assets/planes`
(462 files, 32 MB), so an answer reads one file instead of the whole scan. The local server reads the
same files. It needs no account and keeps no session, and reads one file a request, so that a batch
cannot ask for hundreds. The Worker logs errors, not requests.

```bash
npm run build && npx wrangler deploy
```

## Before a public release

- A trial in the Claude app and in ChatGPT. The view is 3.6 MB.

The [documentation page](../docs/features/claude-connector.md) and the
[privacy policy](../docs/reference/connector-privacy.md) are part of the site's docs. A change to what
the server receives or logs changes the policy too.
