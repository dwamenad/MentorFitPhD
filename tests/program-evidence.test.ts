import test from 'node:test';
import assert from 'node:assert/strict';
import {faculty} from '../server/faculty/coverage';
import {programFor} from '../src/lib/program-evidence';
import {matchesByline} from '../server/discovery';
import {getAdmissionRecord,recruitingStatus} from '../src/lib/admissions-evidence';
import {doctoral} from '../src/lib/relevance';

test('all confirmed subjects have program sources and reviewed exceptions stay scoped',()=>{
  const rows=[...faculty()];
  for(const row of rows)if(row.confirmed)for(const [field,source] of row.subjects)
    assert.ok(programFor({...row,field,source}),row.name);
  for(const name of ['Scott McCalla','Abdeslam Maghraoui','Marcelo G. Simoes']){
    assert.equal(rows.find(r=>r.name===name)?.confirmed,false);
  }
  for(const [name,status] of [['Alan King','Listed'],['Carolyn A. Corbett','Closed']]){
    const r=rows.find(r=>r.name===name)!;
    const [[field,source]]=r.subjects;
    const p={id:'roster-'+name,fullName:name,institution:r.institution,department:field,urls:{},publications:[],directory:{...r,field,source}};
    assert.ok(doctoral(p));
    assert.equal(doctoral({...p,directory:{...p.directory,source:'https://example.edu/graduate-faculty/'}}),false);
    const record=getAdmissionRecord(p);
    assert.equal(recruitingStatus(record,{entryYear:2027,entryTerm:'Fall'}),status);
    assert.equal(recruitingStatus(record,{entryYear:2028,entryTerm:'Fall'}),'Unknown');
  }
});
test('matching author ID does not override conflicting name, ORCID or campus evidence',()=>{
  const author={id:'A1',display_name:'Sam Lin',orcid:'0000-0000-0000-0001',last_known_institutions:[{id:'I1'}]};
  const byline={author,institutions:[{id:'I1'}]};
  const work={id:'W1',authorships:[byline]};
  assert.ok(matchesByline(author,work));
  for(const conflict of [{display_name:'Max Lin'},{orcid:'0000-0000-0000-0002'},{last_known_institutions:[{id:'I2'}]}])
    assert.equal(matchesByline({...author,...conflict},work),false);
  assert.equal(matchesByline(author,{...work,authorships:[byline,byline]}),false);
});
