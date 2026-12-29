import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { RANKING_EVALUATION_FIXTURES } from './fixtures/ranking-evaluation';

test('guest manual preview handles ORCID, unsafe URLs, missing records and malformed bodies', async () => {
  process.env.VERCEL = '1';
  mock.module('node:dns/promises', { namedExports: { lookup: async () => [{ address: '8.8.8.8', family: 4 }] } });
  const upstream = mock.method(globalThis, 'fetch', async (url: string) => {
    if (new URL(url).hostname==='api.openalex.org') return Response.json({results:[]});
    assert.equal(new URL(url).hostname, 'pub.orcid.org');
    return url.includes('7114') ? Response.json({ name: { 'credit-name': { value: 'Test Researcher' } } })
      : new Response('private upstream diagnostic', { status: 404 });
  });
  const { fetch: preview } = await import('../api/ingest-profile.js');
  const run = (url: string) => preview(new Request('https://localhost/api/ingest-profile', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url, studentProfile: RANKING_EVALUATION_FIXTURES[0].profile }),
  }));
  for (const url of ['file:///example', 'http://127.0.0.1', 'https://user:password@example.org']) {
    assert.equal((await run(url)).status, 400);
  }
  assert.equal(upstream.mock.callCount(), 0);
  const response = await run('https://orcid.org/0000-0002-7114-4621');
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.professor.fullName, 'Test Researcher');
  assert.equal(data.professor.institution, 'Not verified');
  assert.equal(data.requestId, response.headers.get('x-request-id'));
  const missing = await run('https://orcid.org/0000-0000-0000-0000');
  assert.equal(missing.status, 404);
  assert.doesNotMatch(await missing.text(), /diagnostic/);
  assert.equal(upstream.mock.callCount(), 2);
  assert.equal((await preview(new Request('https://localhost/api/ingest-profile', { method: 'POST', body: '{' }))).status, 400);
});

test('public page extraction rejects binary and oversized streams', async () => {
  const { readPageBody } = await import('../server/services/http');
  async function* body() {
    yield Buffer.alloc(1024 * 1024);
    yield Buffer.from('extra');
  }
  await assert.rejects(readPageBody(body(), 'text/html'), /limit/);
  await assert.rejects(readPageBody(body(), 'application/octet-stream'), /format/);
});

test('public ORCID name plus matching OpenAlex author links only authored publications',async()=>{
  const id='0000-0002-7114-9000';
  const author={id:'https://openalex.org/A56789',display_name:'Test Researcher',orcid:'https://orcid.org/'+id};
  const work={id:'https://openalex.org/W9123',display_name:'Gambling disorder',publication_year:2026,authorships:[{author}]};
  mock.method(globalThis,'fetch',async(url:string)=>{
    const address=new URL(url);
    if(address.hostname==='pub.orcid.org') return Response.json({name:{'credit-name':{value:author.display_name}}});
    if(address.pathname==='/authors') return Response.json({results:[author]});
    if(address.pathname==='/authors/A56789') return Response.json(author);
    return Response.json({results:[work,{...work,id:'W123',authorships:[]}]});
  });
  const {manualPreview}=await import('../server/services/manual-preview.js');
  const {body}=await manualPreview(author.orcid,{...RANKING_EVALUATION_FIXTURES[0].profile,researchInterests:'Gambling'},undefined,undefined,true);
  assert.ok('professor' in body);
  assert.deepEqual(body.professor.publications.map(p=>p.id),[work.id]);
  assert.ok(body.professor.identityResolution?.matchedSources.includes('orcid'));
});
