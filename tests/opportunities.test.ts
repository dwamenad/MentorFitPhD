import assert from 'node:assert/strict';
import test from 'node:test';
import { cycleStatus, directoryEntry, type Notice } from '../src/lib/opportunities';
import { RANKING_EVALUATION_FIXTURES } from './fixtures/ranking-evaluation';
import { buildIdentityResolution } from '../src/lib/identity-resolution';

test('a dated opening cannot cross cycles, expiry, or department and lab boundaries', () => {
  const notice: Notice = { scope: 'lab', cycle: 'Fall 2027', status: 'open',
    checked: '2026-10-01', expires: '2026-12-01', url: 'https://example.edu/lab' };
  assert.equal(cycleStatus(notice, 'lab', notice.cycle, '2026-11-01'), 'open');
  assert.equal(cycleStatus(notice, 'program', notice.cycle, '2026-11-01'), 'unknown');
  assert.equal(cycleStatus(notice, 'lab', notice.cycle, '2026-12-02'), 'unknown');
  assert.equal(cycleStatus(notice, 'lab', 'Fall 2028', '2026-11-01'), 'unknown');
  assert.equal(cycleStatus(undefined, 'lab', notice.cycle, '2026-11-01'), 'unknown');
});

test('directory attribution requires a consistent name, ID and institution', () => {
  const p = { ...RANKING_EVALUATION_FIXTURES[0].professors.strong, fullName: 'Antonio Rangel',
    institution: 'California Institute of Technology', id: 'openalex-a5103949769' };
  const record = { ...p, identityResolution: buildIdentityResolution(p) };
  assert.ok(directoryEntry(record));
  assert.equal(directoryEntry({ ...record, institution: 'Other University' }), undefined);
  assert.equal(directoryEntry({ ...record, fullName: 'Other Researcher' }), undefined);
});
