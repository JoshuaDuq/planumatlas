/** The server on Cloudflare Workers: MCP at /mcp, a fresh server for each request. */
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createServer } from './server.ts';

interface Env {
  ASSETS: { fetch(url: string): Promise<Response> };
}

export default {
  async fetch(request: Request, { ASSETS }: Env): Promise<Response> {
    if (new URL(request.url).pathname !== '/mcp') return new Response(null, { status: 404 });
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    const server = createServer(async (path) => {
      const file = await ASSETS.fetch(`https://assets.local/${path}`);
      if (!file.ok) {
        const problem = `${path} could not be read (${file.status}).`;
        // The MCP library turns the error into an answer, so it would not be logged.
        console.error(problem);
        throw new Error(problem);
      }
      return file.text();
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 100_000,
    });
    await server.connect(transport);
    return transport.handleRequest(request);
  },
};
