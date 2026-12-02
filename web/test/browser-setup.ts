// Browser tests never ask GitHub: the masthead's star count stays unknown, so its name is fixed.
// A test that wants a count stubs `fetch` itself.
import { REPOSITORY_API } from '../src/lib/core/methods.ts';

const network = globalThis.fetch;
globalThis.fetch = (input, init) =>
  String(input instanceof Request ? input.url : input) === REPOSITORY_API
    ? Promise.resolve(new Response(null, { status: 503 }))
    : network(input, init);
