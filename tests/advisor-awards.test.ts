import assert from 'node:assert/strict';
import test from 'node:test';
import { fetch as route } from '../api/advisor-awards.js';
import { matchNih, matchNsf, validAwardTarget } from '../server/services/award-records.js';

const advisor = { fullName: 'Jane R. Rivera', institution: 'Example University' };
const nih = { appl_id: 123, project_title: 'Behavioral research award', core_project_num: 'R01MH000001',
  fiscal_year: 2025, project_start_date: '2024-01-01T00:00:00', project_end_date: '2027-01-01T00:00:00',
  organization: { org_name: 'EXAMPLE UNIV.' },
  principal_investigators: [{ full_name: 'Jane Rita Rivera', profile_id: 17, is_contact_pi: true }] };
const nsf = { id: '1234567', title: 'Decision sciences project', awardeeName: 'Example University',
  startDate: '01/01/2024', expDate: '12/31/2027', pdPIName: 'Will Green',
  coPDPI: ['Jane Rita Rivera test@example.com'] };

test('NIH preserves role and record link while deduplicating annual award records', () => {
  const r = matchNih({ results: [nih, { ...nih, appl_id: 456, fiscal_year: 2026 }] }, advisor);
  assert.equal(r.status, 'matched');
  assert.equal(r.awards.length, 1);
  assert.equal(r.awards[0].role, 'Contact PI');
  assert.equal(r.awards[0].url, 'https://reporter.nih.gov/project-details/456');
});

test('Name-only, affiliation-only, and conflicting middle name are not enough', () => {
  const otherName = { ...nih, principal_investigators: [{ full_name: 'Jane Marie Rivera' }] };
  const otherSchool = { ...nih, organization: { org_name: 'Other University' } };
  assert.equal(matchNih({ results: [otherName, otherSchool] }, advisor).status, 'no-match');
  assert.equal(matchNsf({ response: { award: [{ ...nsf, awardeeName: 'Other University' }] } }, advisor, '2022-01-01').status, 'no-match');
});

test('Two NIH identities at the same institution are withheld', () => {
  const duplicate = { ...nih, principal_investigators: [{ full_name: 'Jane Rita Rivera', profile_id: 19 }] };
  assert.deepEqual(matchNih({ results: [nih, duplicate] }, advisor), { source: 'nih', status: 'ambiguous', awards: [] });
});

test('NSF links a named co-PI but does not pass through email or money', () => {
  const r = matchNsf({ response: { award: [nsf] } }, advisor, '2022-01-01');
  assert.equal(r.awards[0].role, 'Co-PI');
  assert.equal(r.awards[0].endDate, '2027-12-31');
  assert.equal(r.awards[0].url, 'https://www.nsf.gov/awardsearch/showAward?AWD_ID=1234567');
  assert.doesNotMatch(JSON.stringify(r), /@|estimatedTotalAmt/);
});

test('Malformed upstream data is not mistaken for no awards', () => {
  assert.throws(() => matchNih({}, advisor));
  assert.throws(() => matchNsf({}, advisor, '2022-01-01'));
  assert.equal(matchNsf({ response: { award: [] } }, advisor, '2022-01-01').status, 'no-match');
});

test('Public lookup validates method and bounded body', async () => {
  assert.equal(validAwardTarget({ fullName: 'https://example.com/', institution: 'Example University' }), null);
  assert.equal((await route(new Request('https://localhost/api/advisor-awards'))).status, 405);
  assert.equal((await route(new Request('https://localhost/api/advisor-awards', { method: 'POST', body: 'x'.repeat(2049) }))).status, 413);
  assert.equal((await route(new Request('https://localhost/api/advisor-awards', { method: 'POST', body: '{}' }))).status, 400);
});

test('annual awards stay separate from project dates and amounts never accumulate', () => {
  const annual = { ...nih, budget_start: '2025-02-01', budget_end: '2026-01-31', award_amount: 120000 };
  const { awards } = matchNih({ results: [annual, { ...annual, award_amount: 90000, fiscal_year: 2024 }] }, advisor);
  assert.equal(awards.length, 1);
  assert.equal(awards[0].amountUSD, 120000);
  assert.equal(awards[0].budgetEnd, '2026-01-31');
  assert.equal(awards[0].endDate, '2027-01-01');
  assert.equal(matchNsf({ response: { award: [{ ...nsf, expDate: '02/31/2027' }] } }, advisor, '2022-01-01').awards.length, 0);
});
