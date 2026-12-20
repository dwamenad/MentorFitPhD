import test from 'node:test';
import assert from 'node:assert/strict';
import { guestGuard, guestReply } from '../server/services/guest-api';
import { safeReportLink } from '../src/lib/report';

test('cross-site rejection does not consume guest capacity and limits give retry guidance', () => {
  const guard = guestGuard(1);
  const request = new Request('https://example.org/', {method:'POST'});
  assert.equal(guard(new Request(request,{headers:{'sec-fetch-site':'cross-site'}}),guestReply())?.status,403);
  assert.equal(guard(request,guestReply()),undefined);
  const limited = guard(request,guestReply());
  assert.equal(limited?.status,429);
  assert.ok(Number(limited?.headers.get('retry-after')) > 0);
});

test('report links only allow credential-free web addresses', () => {
  assert.ok(safeReportLink('https://example.edu/a'));
  for (const link of ['file:///a','data:text/plain,example','https://user@example.edu','relative',null]) {
    assert.equal(safeReportLink(link),false);
  }
});
