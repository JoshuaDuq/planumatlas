/** Bundles src/view.ts and the meshes into one page, which loads nothing else: dist/assets/view.json. */
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const { outputFiles } = await build({
  entryPoints: [at('src/view.ts').pathname],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  loader: { '.gz': 'binary' },
  // Zod carries its messages in fifty languages, and the view reads none of them.
  plugins: [
    {
      name: 'no-zod-locales',
      setup: ({ onLoad }) =>
        onLoad({ filter: /zod\/v4\/locales\/index\.js$/ }, () => ({
          contents: 'export {}',
        })),
    },
  ],
  write: false,
});
// A closing tag inside a string would end the script element.
const script = outputFiles[0]!.text.replaceAll('</script', '<\\/script');
const html = readFileSync(at('src/view.html'), 'utf8').replace('/* view */', () => script);
writeFileSync(at('dist/assets/view.json'), JSON.stringify(html));
console.log(`view ${(html.length / 1e6).toFixed(2)} MB`);
