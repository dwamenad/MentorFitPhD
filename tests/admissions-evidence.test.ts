import assert from 'node:assert/strict';
import test from 'node:test';
import { admissionRecords, formatApplication, getAdmissionRecord } from '../src/lib/admissions-evidence.js';

test('advisor recruiting and program application status are independent', () => {
  const [smith, olson, labar, mcauley] = admissionRecords;
  assert.equal(smith.recruiting, 'listed');
  assert.equal(olson.recruiting, 'not-recruiting');
  assert.equal(labar.recruiting, 'listed');
  assert.equal(formatApplication(smith, '2026-12-19').label, 'Standard deadline passed');
  assert.equal(formatApplication(labar, '2026-12-19').date, 'Dec 1, 2026');
  assert.equal(formatApplication(smith, '2026-11-15').label, 'Standard deadline listed');
  assert.equal(formatApplication(mcauley, '2026-12-19').label, 'Applications closed');
  assert.ok(admissionRecords.every(r => r.cycle === 'Fall 2027'));
});

test('an exact OpenAlex ID and institution are required; homonyms stay unverified', () => {
  const fixture = (id: string, institution: string) => ({
    fullName:'David V. Smith', institution, identityResolution: { identifiers: { openAlexId: id } },
  }) as Parameters<typeof getAdmissionRecord>[0];
  assert.equal(getAdmissionRecord(fixture('https://openalex.org/A5070030457', 'Temple University'))?.advisor, 'David V. Smith');
  assert.equal(getAdmissionRecord(fixture('A5070030457', 'Northeastern University')), undefined);
  assert.equal(getAdmissionRecord(fixture('A5104780493', 'Temple University')), undefined);
  const smith=fixture('A5070030457','Temple University');
  assert.equal(getAdmissionRecord({...smith,fullName:'Someone Else'}),undefined);
  assert.equal(getAdmissionRecord({...smith,identityResolution:{...smith.identityResolution!,possibleDuplicateIds:['other']}}),undefined);
  assert.equal(getAdmissionRecord({fullName:'David V. Smith', institution: 'Temple University' }), undefined);
});

import { recruitingStatus } from '../src/lib/admissions-evidence';

test('recruiting labels require a current, cycle-specific record and avoid stale openings',()=>{
  const now=Date.parse('2026-12-21');
  const cycle={entryTerm:'Fall',entryYear:2027};
  const open={...admissionRecords[0],application:{kind:'standard-deadline' as const,date:'2027-01-01'}};
  assert.equal(recruitingStatus(open,cycle,now),'Open');
  assert.equal(recruitingStatus(admissionRecords[1],cycle,now),'Closed');
  assert.equal(recruitingStatus(open,{...cycle,entryYear:2028},now),'Unknown');
  assert.equal(recruitingStatus({...open,checked:'2025-01-01'},cycle,now),'Unknown');
  assert.equal(recruitingStatus(admissionRecords[0],cycle,now),'Unknown');
  assert.equal(recruitingStatus(undefined,cycle,now),'Unknown');
});
