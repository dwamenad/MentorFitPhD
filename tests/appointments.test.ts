import { application } from '../src/lib/applications';
import test from 'node:test';
import assert from 'node:assert/strict';
import { appointment, reconcile, reviews, affiliationLabel } from '../src/lib/appointments';
import { doctoral } from '../src/lib/relevance';
import { resolveInstitution } from '../server/discovery';
import { supervisors } from '../server/faculty/supervisors';
import type { Professor } from '../src/types';

const person=(id:string):Professor=>{
  const row=reviews.find(r=>r.id===id)!;
  return {id:'openalex-'+id.toLowerCase(),fullName:row.name,institution:'Wrong university',
    countryCode:'US',department:'Unknown',urls:{orcid:'https://orcid.org/'+row.orcid},publications:[]};
};

test('correct stale US affiliations in saved and discovered records, retaining application data',()=>{
  for(const [id,country] of [['A5070022287','NL'],['A5019405028','DE']]){
    const p=reconcile({...person(id),awardRecords:[],institutionId:'old',application:{...application(person(id)),notes:'Keep this'}});
    assert.equal(p.application?.notes,'Keep this');
    assert.equal(p.countryCode,country);
    assert.equal(p.institutionId,undefined);
    assert.equal(p.awardRecords,undefined);
    assert.equal(doctoral(p),false);
    assert.deepEqual(reconcile(p),p);
  }
});
test('ID, name, ORCID, source date and conflicting evidence guard appointments',()=>{
  const p=person('A5081297044');
  assert.equal(appointment('A5081297044','Someone Else'),undefined);
  assert.equal(appointment('A5081297044',p.fullName,undefined,Date.parse('2027-06-20')),undefined);
  assert.equal(affiliationLabel(reconcile({...p,urls:{orcid:'other'}})),'Current affiliation unverified');
  assert.equal(doctoral(reconcile(person('A5088809750'))),true);
  const reviewed=reconcile(p);
  assert.equal(doctoral(reviewed),true);
  assert.equal(doctoral({...reviewed,claims:reviewed.claims!.map(c=>({...c,conflict:true}))}),false);
  assert.equal(doctoral({...reviewed,institution:'Unrelated university'}),false);
  for (const id of ['A5002353808','A5003508601','A5013927853']) assert.equal(doctoral(reconcile(person(id))),false);
});
test('cross-country affiliations require corroboration and an award is not counted twice',()=>{
  const us={display_name:'University of Southern California',country_code:'US',type:'education'};
  const entries=[{display_name:'Other University',country_code:'CA',type:'education'},us];
  assert.equal(resolveInstitution({id:'A1',display_name:'Other Person',last_known_institutions:entries}),undefined);
  assert.equal(resolveInstitution({id:'A5081297044',display_name:'Payam Piray',last_known_institutions:entries}),us);
  const rows=supervisors({query:'Payam Piray',country:'US',grants:true})!.records;
  assert.equal(rows.length,1);
  assert.ok('confirmed' in rows[0] && rows[0].confirmed && !rows[0].grant);
});

test('historical records cannot qualify as current faculty or prospective supervisors',()=>{
  for(const id of ['openalex-a5002137622','openalex-a5086892529']){
    const p={...person('A5079215020'),id};
    assert.equal(affiliationLabel(p),'Historical record · deceased');
    assert.equal(doctoral(p),false);
  }
  const duke=reconcile(person('A5079215020'));
  assert.equal(duke.institution,'University of Michigan');
  assert.equal(doctoral(duke),false);
});
