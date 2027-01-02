// The head script that answers for the app when one of its startup scripts does not arrive.
import { afterEach, expect, test } from 'vitest';
import index from '../../index.html?raw';

const script = index
  .match(/<script>[\s\S]*?<\/script>/g)!
  .filter((source) => source.includes('start-failure'))
  .join('');

let frame: HTMLIFrameElement;
afterEach(() => frame.remove());

/** A page with the head script and one startup script, once every script has loaded or failed. */
async function open(lang: string, src: string): Promise<Document> {
  frame = document.createElement('iframe');
  frame.srcdoc = `<!doctype html><html lang="${lang}"><head>${script}</head>
    <body><div id="app"></div><script type="module" src="${src}"></script></body></html>`;
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve));
  document.body.append(frame);
  await loaded;
  return frame.contentDocument!;
}
const missing = new URL('/assets/missing-abc.js', location.href).href;

test.each([
  ['en', 'Planum could not be downloaded. Check the connection and reload.', 'Reload'],
  ['fr', 'Planum n’a pas pu être téléchargé. Vérifiez la connexion et rechargez.', 'Recharger'],
])(
  'a startup script that does not arrive is said in %s, with a reload',
  async (lang, text, name) => {
    const page = await open(lang, missing);
    const alert = page.querySelector('[role=alert]')!;
    expect(alert.querySelector('p')!.textContent).toBe(text);
    const button = alert.querySelector('button')!;
    expect(button.textContent).toBe(name);
    const again = new Promise((resolve) => frame.addEventListener('load', resolve));
    button.click();
    await again;
    expect(frame.contentDocument).not.toBe(page);
  },
);

test('says it once however many scripts are missing', async () => {
  const page = await open('en', missing);
  const second = page.createElement('script');
  second.type = 'module';
  second.src = `${missing}?2`;
  const failed = new Promise((resolve) => second.addEventListener('error', resolve));
  page.head.append(second);
  await failed;
  expect(page.querySelectorAll('[role=alert]')).toHaveLength(1);
});

test.each([
  ['a startup script that arrives', 'data:text/javascript,'],
  ['another site’s script that does not', 'https://127.0.0.1:1/beacon.js'],
])('says nothing for %s', async (_, src) => {
  const page = await open('en', src);
  expect(page.querySelector('[role=alert]')).toBeNull();
});
