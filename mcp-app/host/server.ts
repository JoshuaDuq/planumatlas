/**
 * A page that hosts the view as a chat client does: http://127.0.0.1:3918/host?region=thalamus.
 * The query takes the tool's arguments, `theme`, `refuse` (no link opens) and `alone` (the view may
 * call no tool).
 */
import { build } from 'esbuild';
import { createHttpApp } from '../src/http.ts';

const PORT = 3918;
const { outputFiles } = await build({
  entryPoints: [new URL('page.ts', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  write: false,
});
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MCP Apps host</title>
<style>body{margin:24px auto;max-width:680px;padding:0 12px;font:14px system-ui}
iframe{width:100%;border:1px solid #8886;border-radius:12px;box-sizing:border-box;padding:12px}
iframe.full{position:fixed;inset:0;height:100vh!important;padding:0;border:0;border-radius:0}
html[data-theme=dark]{background:#1f1e1d;color:#eee;color-scheme:dark}</style>
<iframe sandbox="allow-scripts"></iframe><pre id="log" style="white-space:pre-wrap"></pre>
<script type="module">${outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script>`;

createHttpApp()
  .get('/host', (_, response) => {
    response.type('html').send(page);
  })
  .listen(PORT, '127.0.0.1', (error) => {
    if (error) throw error;
    console.log(`http://127.0.0.1:${PORT}/host`);
  });
