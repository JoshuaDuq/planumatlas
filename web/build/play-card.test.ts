// BUILD-22: the X player card at /play/ and the web app manifest (SW-13) point at what the site serves.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withEmbed } from '../src/lib/core/embed.ts';

const site = 'https://planumatlas.com/';
const publicFile = (path: string) =>
  fileURLToPath(new URL(`../../public/${path}`, import.meta.url));
const head = (html: string) =>
  Object.fromEntries(
    [...html.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]*)"/g)].map((match) => [
      match[1]!,
      match[2]!,
    ]),
  );

describe('BUILD-22 the player card', () => {
  const html = readFileSync(publicFile('play/index.html'), 'utf8');
  const tags = head(html);
  const page = head(readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8'));

  it('plays the opening view as a course page frames it, beside the site’s own still', () => {
    expect(tags['twitter:card']).toBe('player');
    expect(tags['twitter:player']).toBe(withEmbed(site, true));
    expect(tags['twitter:image']).toBe(page['og:image']);
    expect(existsSync(publicFile(new URL(tags['twitter:image']!).pathname.slice(1)))).toBe(true);
    expect(tags['og:url']).toBe(site);
  });

  it('is kept out of search, and sends a reader on to the site', () => {
    expect(tags.robots).toBe('noindex');
    expect(html).toContain(`<link rel="canonical" href="${site}" />`);
    expect(html).toContain("location.replace('../');");
  });
});

describe('BUILD-22 the web app manifest', () => {
  const manifest = JSON.parse(readFileSync(publicFile('manifest.webmanifest'), 'utf8')) as {
    icons: { src: string; sizes: string }[];
  };

  it('names a 192 and a 512 px icon the site publishes', () => {
    expect(manifest.icons.map(({ sizes }) => sizes)).toEqual(['192x192', '512x512']);
    for (const { src } of manifest.icons) expect(existsSync(publicFile(src)), src).toBe(true);
  });
});
