# Planum connector (prototype)

An [MCP](https://modelcontextprotocol.io) server with one tool, `show_brain_regions`. In a client that
supports MCP Apps, such as Claude or ChatGPT, the tool displays up to four named structures in an
interactive 3D view, with one section of the MRI. The
[documentation page](../docs/features/claude-connector.md) describes the connector for users, with its
sources and limitations.

## Structures

The tool recognises 153 names, in English and French: 34 Desikan-Killiany cortical regions, 11 Destrieux
sulci, 69 internal structures, 17 groups of these (such as the lobes and the basal ganglia) and 22 tracts.
All are those of CDMD `sub_013`.

- The lobes follow [FreeSurfer's mapping](https://surfer.nmr.mgh.harvard.edu/fswiki/CorticalParcellation)
  of the Desikan-Killiany regions, with the cingulate cortex kept separate.
- The lateral and cingulate sulci are excluded because the Destrieux atlas labels the first only in part
  and the second together with its gyrus. The pineal gland and the habenula are excluded because too
  little of them is labelled in this subject.
- Names may be plural or include a side ("left hippocampus"), which selects the hemisphere.
- Known limits of a segmentation are listed in `LIMITS` in `src/regions.ts` and shown on the card.
- Definitions come from `data/region-definitions.yaml`. Groups and tracts have none.

## Geometry

`build/scene.ts` simplifies the published meshes. No published vertex lies more than 1 mm from the
simplified surface, and the volume of an internal structure changes by at most 2%. Streamlines are
simplified within 0.3 mm and rounded to 0.2 mm, and each tract is displayed with about 300 of its
streamlines over both sides. When the simplified shape of a structure is at least 10% smaller than its
label, the card states the difference.

The MRI section is the plane that crosses the most structures. Internal structures are outlined from
their 3D meshes, and cortical regions between the pial and white surfaces. Coronal and axial sections
are radiological. The model also receives how far the centre of each other structure lies from that of
the first along each axis. Differences under 4 mm, tracts, and structures that contain one another are
left out. These distances are the subject's, along axes aligned with the MNI template.

## Run

```bash
npm ci --prefix ../web --ignore-scripts
npm ci && npm test          # builds first; the view's tests need Chrome
npm run check               # types; reads the files of the build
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

`src/worker.ts` serves the same tool from Cloudflare Workers at `mcp.planumatlas.com`, with the settings
in `wrangler.jsonc`. `npm run build` writes every MRI section, 1 mm apart, to `dist/assets/planes`
(462 files, 32 MB), so each answer reads one file. The Worker logs errors and does not log requests.

```bash
npm run build && npx wrangler deploy
```

Deployment is manual. When a push to `main` changes a file the Worker is built from, the summary of the
Connector workflow asks for a redeploy.

Any change to what the server receives or logs also requires a change to the
[privacy policy](../docs/reference/connector-privacy.md).

Before a public release, the connector still has to be tried in the Claude app and in ChatGPT.
