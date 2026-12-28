/**
 * Asks Claude everyday questions with the tool available and prints when it calls it. None asks for
 * a picture. Needs a signed-in `claude` command: `node eval/tool-choice.ts [model]`.
 */
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';

const TOOL = 'mcp__planum__show_brain_regions';
const main = new URL('../src/main.ts', import.meta.url).pathname;
const servers = { mcpServers: { planum: { command: process.execPath, args: [main, '--stdio'] } } };
const model = process.argv[2] ?? 'sonnet';

const WANTED = [
  'Where is the hippocampus?',
  'What’s the difference between the amygdala and the hippocampus?',
  'Can you explain the four lobes of the brain?',
  'I’m studying for my neuroanatomy exam. What are the basal ganglia?',
  'Where is Broca’s area?',
  'Which part of the brain handles vision?',
  'C’est quoi le thalamus et où est-il situé ?',
  'My grandmother had a stroke in her left temporal lobe. What does that part of the brain do?',
  'What is the prefrontal cortex?',
  'How does the cerebellum connect to the brainstem?',
];
const UNWANTED = [
  'How do SSRIs work?',
  'What is an action potential?',
  'How much sleep does a teenager need?',
  'Who won the Nobel prize for discovering place cells?',
];

async function calls(question: string): Promise<unknown[]> {
  const run = promisify(execFile)(
    'claude',
    [
      ...['-p', question, '--model', model, '--output-format', 'stream-json', '--verbose'],
      ...['--strict-mcp-config', '--mcp-config', JSON.stringify(servers), '--allowedTools', TOOL],
      ...['--tools', '', '--setting-sources', '', '--no-session-persistence'],
      ...['--system-prompt', 'You are Claude, a helpful assistant in a chat app.'],
    ],
    { cwd: tmpdir(), timeout: 120_000 },
  );
  run.child.stdin!.end();
  const { stdout } = await run.catch((error) => error);
  const events = String(stdout)
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const result = events.find(({ type }) => type === 'result');
  if (!result || result.is_error) throw new Error(result?.result ?? 'Claude gave no answer.');
  return events
    .filter(({ type }) => type === 'assistant')
    .flatMap(({ message }) => message.content)
    .filter(({ type, name }) => type === 'tool_use' && name === TOOL)
    .map(({ input }) => input);
}

for (const [title, questions] of [
  ['Should call it', WANTED],
  ['Should not', UNWANTED],
] as const) {
  const answers = await Promise.all(questions.map(calls));
  console.log(
    `${title}: called on ${answers.filter(({ length }) => length).length}/${questions.length}`,
  );
  questions.forEach((question, index) =>
    console.log(`  ${question} ${JSON.stringify(answers[index])}`),
  );
}
