import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

// Stub resolution and the upstream API. No real searches or credentials are used.
test('guest discovery returns real result shapes and distinguishes empty and failed searches', async () => {
  process.env.VERCEL = '1';
  mock.module('node:dns/promises', {
    namedExports: { lookup: async () => [{ address: '8.8.8.8', family: 4 }] },
  });
  const author = { id: 'https://openalex.org/A12345', display_name: 'Alex Researcher' };
  const institution = { display_name: 'Example University', country_code: 'US' };
  const work = { id: 'https://openalex.org/W123', display_name: 'Trust and decision-making', publication_year: 2025,
    authorships: [{ author, institutions: [institution] }] };
  let calls = 0;
  let mode: 'match' | 'empty' | 'error' = 'match';

  mock.method(globalThis, 'fetch', async (url: string) => {
    calls++;
    const address = new URL(url);
    assert.equal(address.hostname, 'api.openalex.org');
    if (mode === 'error') return new Response(null, { status: 403 });
    if (address.pathname.startsWith('/authors/')) {
      return Response.json({ ...author, last_known_institutions: [institution] });
    }
    const wrong = { ...work, id: 'W456', authorships: [{ author: { ...author, id: 'A987' } }] };
    return Response.json({ results: mode === 'match' ? (address.searchParams.has('search') ? [work] : [wrong]) : [] });
  });

  const { default: handler } = await import('../api/discover-researchers.js');
  const request = (method: string, body?: string) =>
    new Request('https://example.com/api/discover-researchers', { method, body });
  const run = (researchInterests: string) => handler.fetch(request('POST', JSON.stringify({
    studentProfile: { field: researchInterests, researchInterests },
  })));
  assert.equal((await handler.fetch(request('GET'))).status, 405);
  assert.equal((await handler.fetch(request('POST', '{}'))).status, 400);
  assert.equal((await handler.fetch(request('POST', 'x'.repeat(12001)))).status, 413);

  const match = await run('decision trust');
  assert.equal(match.status, 200);
  const found = await match.json();
  assert.equal(found.professors[0].fullName, 'Alex Researcher');
  assert.deepEqual(found.discoveryMeta.sources.map((source: { source: string }) => source.source), ['openAlex']);
  assert.equal(found.partial, false);
  assert.deepEqual(found.professors[0].publications.map((p: {id: string}) => p.id), [work.id]);
  assert.equal(found.professors[0].claims[1].source, work.id);
  const cold = calls;
  await run('decision trust');
  assert.equal(calls, cold);
  const expanded = await handler.fetch(request('POST', JSON.stringify({
    expanded: true, studentProfile: {field: 'Psychology', researchInterests: 'decision trust learning social reward'},
  })));
  const next = await expanded.json();
  assert.equal(next.discoveryMeta.expanded, true);
  assert.ok(next.discoveryMeta.queryCount <= 5 && next.professors.length <= 10);
  mode = 'empty';
  const empty = await run('auditory processing');
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).professors, []);
  mode = 'error';
  const unavailable = await run('social reasoning');
  assert.equal(unavailable.status, 503);
  const failure = await unavailable.json();
  assert.equal(failure.error, 'Researcher search is temporarily unavailable.');
  assert.equal(failure.code, 'SERVICE_UNAVAILABLE');
  assert.equal(failure.requestId, unavailable.headers.get('x-request-id'));
});
