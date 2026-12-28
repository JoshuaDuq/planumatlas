import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { read } from './disk.ts';
import { createServer } from './server.ts';

export const PORT = 3917;

/** An Express app answering MCP at /mcp, a fresh server for each request. */
export function createHttpApp() {
  const app = createMcpExpressApp();
  // Otherwise a malformed request is answered with a stack trace.
  app.set('env', 'production');
  app.post('/mcp', async (request, response) => {
    const server = createServer(read);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    response.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(request, response, request.body);
  });
  app.all('/mcp', (_, response) => {
    response.status(405).end();
  });
  return app;
}
