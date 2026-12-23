import { parse } from 'yaml';
import type { Plugin } from 'vite';
import { expect, test, vi } from 'vitest';
import { yamlRecords } from './yaml-records.ts';

vi.mock('yaml', { spy: true });

type Handler = (request: unknown, response: { setHeader(): void; end(text: string): void }) => void;

test('the development server parses the clinical records once, however many pages ask for their text', () => {
  let handler: Handler | undefined;
  const { configureServer } = yamlRecords() as Plugin & {
    configureServer: (server: unknown) => void;
  };
  configureServer({ middlewares: { use: (_path: string, use: Handler) => (handler = use) } });
  const ask = () => {
    let body = '';
    handler!(null, { setHeader: () => {}, end: (text) => (body = text) });
    return body;
  };
  const first = ask();
  expect(Object.keys(JSON.parse(first)).sort()).toEqual(['associations', 'references']);
  expect(ask()).toBe(first);
  expect(parse).toHaveBeenCalledTimes(1);
});
