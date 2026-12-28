/** The server on Cloudflare Workers: MCP at /mcp, a fresh server for each request. */
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createServer } from './server.ts';

/** Cloudflare's own: bytes piped through it do not pass through JavaScript. */
declare const IdentityTransformStream: new () => TransformStream<Uint8Array, Uint8Array>;
interface Context {
  waitUntil(work: Promise<void>): void;
}
interface Env {
  ASSETS: { fetch(url: string): Promise<Response> };
}

const HTTP = {
  sessionIdGenerator: undefined,
  enableJsonResponse: true,
  maxRequestBodySize: 100_000,
};

// A free Worker has 10 ms of CPU time a request, and the first ones also compile the code they run.
// Startup has a limit of its own, so the same calls are made there, without the files, until the
// code is compiled. An answer over HTTP cannot be made at startup, but a notification has none, and
// goes through the same checks.
const notification = { jsonrpc: '2.0', method: 'notifications/initialized' };
const calls = [
  ['tools/list', {}],
  [
    'tools/call',
    { name: 'show_brain_regions', arguments: { regions: ['frontal lobe', 'basal ganglia'] } },
  ],
] as const;
for (let round = 0; round < 20; round++) {
  const [caller, called] = InMemoryTransport.createLinkedPair();
  await createServer(async () => '{"cuts":{}}').connect(called);
  for (const [id, [method, params]] of calls.entries()) {
    const answered = new Promise((resolve) => (caller.onmessage = resolve));
    await caller.send({ jsonrpc: '2.0', id, method, params } as any);
    await answered;
  }
  const transport = new WebStandardStreamableHTTPServerTransport(HTTP);
  await createServer(async () => '').connect(transport);
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  const request = new Request('https://mcp.planumatlas.com/mcp', { method: 'POST', headers });
  const { status } = await transport.handleRequest(request, { parsedBody: notification });
  if (status !== 202) throw new Error(`A notification got ${status} at startup.`);
}

export default {
  async fetch(request: Request, { ASSETS }: Env, context: Context): Promise<Response> {
    if (new URL(request.url).pathname !== '/mcp') return new Response(null, { status: 404 });
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    // The view is 3.6 MB: to read it and write it out again takes most of the 10 ms. The answer is
    // written around a mark instead, and the file sent in its place.
    const mark = JSON.stringify(crypto.randomUUID());
    let view: ReadableStream<Uint8Array> | undefined;
    let reads = 0;
    const server = createServer(async (path) => {
      // Every call reads one file. A batch of a hundred would send 360 MB.
      if (reads++) throw new Error('Ask for one picture a request.');
      const file = await ASSETS.fetch(`https://assets.local/${path}`);
      if (!file.ok) {
        const problem = `${path} could not be read (${file.status}).`;
        // The MCP library turns the error into an answer, so it would not be logged.
        console.error(problem);
        throw new Error(problem);
      }
      if (path !== 'view.json') return file.text();
      view = file.body!;
      return mark;
    });
    const transport = new WebStandardStreamableHTTPServerTransport(HTTP);
    await server.connect(transport);
    const answer = await transport.handleRequest(request);
    if (!view) return answer;
    const [start, end] = (await answer.text()).split(mark);
    const { readable, writable } = new IdentityTransformStream();
    const write = async (text: string) => {
      const writer = writable.getWriter();
      await writer.write(new TextEncoder().encode(text));
      writer.releaseLock();
    };
    const send = async (file: ReadableStream<Uint8Array>) => {
      await write(start!);
      await file.pipeTo(writable, { preventClose: true });
      await write(end!);
      await writable.close();
    };
    context.waitUntil(send(view));
    return new Response(readable, answer);
  },
};
