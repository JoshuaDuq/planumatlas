import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createTestHarness } from 'wrangler';
import { read } from '../src/disk.ts';
import { createServer } from '../src/server.ts';
import hostedServer from '../src/worker.ts';

const ADDRESS = 'https://mcp.planumatlas.com/mcp';
const worker = createTestHarness({
  workers: [{ configPath: new URL('../wrangler.jsonc', import.meta.url).pathname }],
});
const hosted = new Client({ name: 'test', version: '0.0.0' });
const local = new Client({ name: 'test', version: '0.0.0' });

before(async () => {
  await worker.listen();
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    hosted.connect(
      new StreamableHTTPClientTransport(new URL(ADDRESS), {
        fetch: (url, init) => worker.fetch(String(url), init as any) as any,
      }),
    ),
    createServer(read).connect(theirs),
    local.connect(ours),
  ]);
});
after(async () => {
  await hosted.close();
  await worker.close();
});

const posted = (body: string) => ({
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  },
  body,
});
const post = (body: string) => worker.fetch(ADDRESS, posted(body));

test('the Worker gives the answers of the local server', async () => {
  assert.deepEqual(await hosted.listTools(), await local.listTools());
  const view = { uri: 'ui://planum/region' };
  assert.deepEqual(await hosted.readResource(view), await local.readResource(view));
  const section = (plane: string, at: number) => ({
    name: 'read_mri_section',
    arguments: { plane, at, members: ['desikan:left:24', 'learning:left:thalamus'] },
  });
  const show = (args: object) => ({ name: 'show_brain_regions', arguments: { ...args } });
  for (const call of [
    show({ regions: ['thalamus', 'precentral gyrus', 'arcuate fasciculus'] }),
    show({ regions: ['left hippocampus', 'M1'], language: 'fr' }),
    show({ regions: ['M1'] }),
    show({ regions: [] }),
    section('axial', 0),
    section('coronal', -30),
    section('sagittal', 12),
    section('axial', 500),
  ]) {
    assert.deepEqual(await hosted.callTool(call), await local.callTool(call), JSON.stringify(call));
  }
});

test('only a POST to /mcp is answered, and the files are not served by themselves', async () => {
  for (const path of ['/', '/view.json', '/planes/axial/0.json']) {
    assert.equal((await worker.fetch(new URL(path, ADDRESS))).status, 404, path);
  }
  const get = await worker.fetch(ADDRESS);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('Allow'), 'POST');
});

test('a malformed or oversized request is refused without a stack trace', async () => {
  const malformed = await post('{');
  assert.equal(malformed.status, 400);
  assert.doesNotMatch(await malformed.text(), /\bat .*\.(ts|js)/);
  assert.equal((await post(`"${'a'.repeat(100_001)}"`)).status, 413);
});

test('a batch gets one picture, not a hundred', async () => {
  const read = { jsonrpc: '2.0', method: 'resources/read', params: { uri: 'ui://planum/region' } };
  const batch = Array.from({ length: 100 }, (_, id) => ({ ...read, id }));
  const answers = (await (await post(JSON.stringify(batch))).json()) as any[];
  assert.equal(answers.length, 100);
  assert.equal(answers.filter(({ result }) => result).length, 1);
});

test('a file that cannot be read is an error, and is logged', async (context) => {
  const logged = context.mock.method(console, 'error', () => {}).mock;
  const ASSETS = { fetch: async () => new Response(null, { status: 404 }) };
  const ask = async (method: string, params: object) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
    const answer = await hostedServer.fetch(
      new Request(ADDRESS, posted(body)),
      { ASSETS },
      { waitUntil() {} },
    );
    return (await answer.json()) as any;
  };
  const view = await ask('resources/read', { uri: 'ui://planum/region' });
  assert.match(view.error.message, /view\.json could not be read \(404\)/);
  const { result } = await ask('tools/call', {
    name: 'show_brain_regions',
    arguments: { regions: ['thalamus'] },
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /could not be read \(404\)/);
  assert.equal(logged.callCount(), 2);
});
