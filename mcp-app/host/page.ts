import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

// The policy the MCP Apps specification sets for a view that declares no domains.
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' data:",
  "connect-src 'none'",
].join('; ');

const query = new URLSearchParams(location.search);
const theme = query.get('theme') ?? 'light';
const args = {
  regions: query.getAll('region'),
  ...(query.has('hemisphere') && { hemisphere: query.get('hemisphere') }),
  ...(query.has('language') && { language: query.get('language') }),
};
document.documentElement.dataset.theme = theme;
const log = (line: string) =>
  document.querySelector('#log')!.append(`${Math.round(performance.now())} ms  ${line}\n`);
const frame = document.querySelector('iframe')!;

const client = new Client({ name: 'test-host', version: '0.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', location.href)));
const { tools } = await client.listTools();
const tool = tools.find(({ name }) => name === 'show_brain_regions')!;
const { resourceUri } = tool._meta!.ui as { resourceUri: string };
const { contents } = await client.readResource({ uri: resourceUri });
const html = (contents[0] as { text: string }).text;

const context: NonNullable<ConstructorParameters<typeof AppBridge>[3]>['hostContext'] = {
  theme: theme as 'light' | 'dark',
  displayMode: 'inline',
  availableDisplayModes: ['inline', 'fullscreen'],
};
const bridge = new AppBridge(
  client,
  { name: 'test-host', version: '0.0.0' },
  {
    openLinks: {},
    ...(!query.has('alone') && { serverTools: {} }),
    updateModelContext: { text: {} },
  },
  { hostContext: context },
);
bridge.onopenlink = async ({ url }) => {
  log(`open link: ${url}`);
  return { isError: query.has('refuse') };
};
bridge.onupdatemodelcontext = async ({ content }) => {
  log(
    `to the model: ${content?.map((part: { type: string; text?: string }) => part.text ?? part.type)}`,
  );
  return {};
};
bridge.onrequestdisplaymode = async ({ mode }) => {
  log(`display mode ${mode}`);
  frame.classList.toggle('full', mode === 'fullscreen');
  bridge.setHostContext({ ...context, displayMode: mode });
  return { mode };
};
bridge.onsizechange = ({ height }) => {
  log(`height ${height}`);
  if (height && !frame.classList.contains('full')) frame.style.height = `${height + 26}px`;
};
async function ask(args: Record<string, unknown>) {
  await bridge.sendToolInput({ arguments: args });
  const result = (await client.callTool({ name: tool.name, arguments: args })) as CallToolResult;
  for (const part of result.content) if (part.type === 'text') log(part.text);
  await bridge.sendToolResult(result);
}
// From the console: a second answer for the same view.
Object.assign(window, { ask });
bridge.oninitialized = () => ask(args);
await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
frame.srcdoc = html.replace(
  '<meta charset="utf-8" />',
  `$&<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
);
