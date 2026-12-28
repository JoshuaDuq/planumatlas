/** `node src/main.ts` serves http://127.0.0.1:3917/mcp; `--stdio` serves Claude Desktop. */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { read } from './disk.ts';
import { createHttpApp, PORT } from './http.ts';
import { createServer } from './server.ts';

if (process.argv.includes('--stdio')) {
  await createServer(read).connect(new StdioServerTransport());
} else {
  createHttpApp().listen(PORT, '127.0.0.1', (error) => {
    if (error) throw error;
    console.log(`http://127.0.0.1:${PORT}/mcp`);
  });
}
