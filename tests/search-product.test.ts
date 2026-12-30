import assert from 'node:assert/strict';
import {test} from 'node:test';
import {campusAndField,searchFocus,topicAlias} from '../src/lib/search-focus';
import {directoryDiscovery} from '../server/faculty/research';
import {publicationSearch} from '../server/services/publication-search';
import type {StudentProfile,Professor} from '../src/types';

const profile={id:'guest',name:'Private name',field:'Any discipline',preferredCountries:['US'],methods:[],researchInterests:'AI',interestTags:['private tag']} as StudentProfile;

test('abbreviations keep topic intent and use identical directory rankings',()=>{
  assert.equal(topicAlias(' Ai '),'artificial intelligence');
  assert.equal(topicAlias('Ai Yamamoto'),undefined);
  const a=directoryDiscovery(profile,false);
  const b=directoryDiscovery({...profile,researchInterests:'artificial intelligence'},false);
  assert.ok(a.leads.length>0);
  assert.deepEqual(a.leads,b.leads);
  assert.ok(a.discoveryMeta.candidateCount>a.leads.length);
  assert.equal(a.discoveryMeta.resultCount,a.leads.length);
});

test('question refinements retain both concepts and partial evidence stays related',()=>{
  const question='I want to study how social media affects adolescent mental health';
  assert.deepEqual(searchFocus(question).alternatives,['social media','adolescent mental health']);
  const rows=directoryDiscovery({...profile,researchInterests:question},false).leads;
  assert.ok(rows.some(p=>p.directory?.connection==="topic"));
  assert.ok(rows.some(p=>p.directory?.connection==="field"));
  for(const p of rows.filter(r=>r.directory?.connection==='topic')){
    for(const word of ['social','media','adolescent','mental','health'])
      assert.ok((p.directory?.field ?? p.department).toLowerCase().split(/[^a-z]+/).includes(word),word);
  }
});

test('optional publication discovery scopes records and excludes personal fields',async()=>{
  const lookup:Parameters<typeof publicationSearch>[1]=async (input,options)=>{
    assert.equal(options?.publicGuest,true);
    assert.equal(input.name,'Guest');
    assert.deepEqual(input.interestTags,[]);
    assert.equal(input.researchInterests,'artificial intelligence');
    const people=[{countryCode:'US',publications:[{}]},{countryCode:'US',publications:[]},{countryCode:'CA',publications:[{}]}] as Professor[];
    return {professors:people,partial:false,discoveryMeta:{sources:[],candidateCount:3,resultCount:3,generatedAt:new Date().toISOString()}};
  };
  assert.equal((await publicationSearch(profile,lookup)).professors.length,1);
  assert.equal((await publicationSearch({...profile,doctoralOnly:true},lookup,async()=>[])).professors.length,0);
});

test('publication outages keep only fresh in-scope evidence and identify the fallback',async()=>{
  const {rankIndexed}=await import('../server/services/paper-index');
  const now=Date.now();
  const work={title:'Artificial intelligence',year:new Date().getFullYear(),keywords:[]};
  const author={id:'openalex-a999',fullName:'Sample Author',countryCode:'US',publications:[work]} as Professor;
  const records=[{expires:now+1000,professor:author},{expires:now,professor:author},{expires:now+1000,professor:{...author,countryCode:'GB'}}];
  const failed=async()=>{throw Error('offline')};
  const out=await publicationSearch(profile,failed,query=>Promise.resolve(rankIndexed(records,query,now)));
  assert.equal(out.professors.length,1);
  assert.ok(out.partial);
  assert.match(out.discoveryMeta.sources[0].detail,/cached OpenAlex/);
  const empty=async()=>({...out,professors:[],partial:false});
  const fallback=await publicationSearch(profile,empty,query=>Promise.resolve(rankIndexed(records,query,now)));
  assert.deepEqual(fallback.professors,[author]);
  await assert.rejects(publicationSearch(profile,failed,async()=>[]),/offline/);
});

test('department imports preserve source identity without inferring doctoral roles',async()=>{
  const {departmentListings}=await import('../server/faculty/us-index');
  const {profileByUrl}=await import('../server/faculty/supervisors');
  const schools=(await import('../server/faculty/us-schools.json',{with:{type:'json'}})).default;
  const rows=Array.from(departmentListings());
  assert.ok(rows.length);
  for (const row of rows){
    assert.equal(row.confirmed,false);
    assert.ok(!row.grant);
    const subject=row.subjects[0][0];
    assert.ok(subject.trim().length>=4);
    assert.doesNotMatch(row.role,/emerit|retired|adjunct|visiting|former|deceased/i);
    if(row.role.endsWith('Professor of Research') && subject!=='Research'){
      assert.notEqual(subject,'University faculty');
      assert.ok(row.subjects[0][1].includes('https://'));
    } else if(/Professor (of|in) /.test(row.role)) {
      assert.ok(row.role.endsWith(' '+subject));
    } else {
      // Structured cards carry the discipline separately from the complete role.
      assert.match(row.role,/^(?:[A-Z][A-Za-z.'-]+ ){0,5}Professor(?: - Instructional)?(?: and [A-Za-z0-9+ ]+)?$/);
    }
    const profileUrl=new URL(row.profileUrl!);
    const checked=Date.parse(row.checked);
    assert.equal(profileByUrl(profileUrl.href,checked)?.name,row.name);
    assert.equal(profileByUrl(profileUrl.href,checked+180*86400000),undefined);
    assert.equal(profileUrl.protocol,'https:');
    assert.ok(('.'+profileUrl.hostname).endsWith('.'+schools.find(s=>s.id===row.unit)?.host));
    const source=new URL(row.subjects[0][1]);
    assert.equal(source.protocol,'https:');
    assert.ok(('.'+source.hostname).endsWith('.'+schools.find(s=>s.id===row.unit)?.host));
  }
});

test('paging exposes candidates past 150 without repeating or dropping reserved records',()=>{
  const p={...profile,researchInterests:'adolescent mental health'};
  const first=directoryDiscovery(p,true);
  const all=first.leads.slice();
  for(let i=1;i<first.discoveryMeta.resultPages!;i++) {
    const next=directoryDiscovery(p,true,i);
    assert.equal(next.discoveryMeta.directoryPage,i);
    all.push(...next.leads);
  }
  assert.ok(all.length>150);
  assert.equal(all.length,first.discoveryMeta.candidateCount);
  assert.equal(new Set(all.map(r=>r.id)).size,all.length);
});

test('calendar exports only relevant dates without private notes or invalid calendar lines',async()=>{
  const {exportCalendar}=await import('../src/lib/application-dates');
  const p={id:'id',fullName:'Example, Name\nATTENDEE:bad',application:{stage:'Submitted',deadline:'2027-11-12',followUp:'2028-01-02',notes:'PRIVATE'}} as Professor;
  const text=exportCalendar([p]);
  assert.match(text,/DTSTART;VALUE=DATE:20280102/);
  assert.doesNotMatch(text,/PRIVATE|20271112|\nATTENDEE:/);
});

test('campus plus subject queries require both pieces on the same listing',()=>{
  assert.ok(campusAndField('Temple Psychology','Temple University','Psychology and Neuroscience'));
  assert.ok(campusAndField('Psychology Temple University','Temple University','Psychology and Neuroscience'));
  assert.ok(!campusAndField('Temple Psychology','Temple University','English'));
  assert.ok(!campusAndField('University Psychology','Temple University','Psychology'));
  assert.ok(!campusAndField('Temple Economics Methods','Temple University','Economics'));
});

test('new departments are searchable by institution, field and exact name with dated evidence',async()=>{
  const {queryFaculty}=await import('../server/faculty/query');
  const {indexFilters}=await import('../src/lib/index-filters');
  for(const [institution,field,name] of [['Temple University','Psychology','Jason Chein'],
    ['Northeastern University','Applied Psychology','Jessica Hoffman'],['Yale University','Anthropology','Anne Underhill']]){
    const p={...profile,researchInterests:field,indexFilters:indexFilters({institution})};
    const rows=directoryDiscovery(p,true).leads;
    const row=rows.find(p=>p.fullName===name);
    assert.ok(row?.directory,institution);
    assert.equal(row.directory.confirmed,false);
    assert.ok(!row.directory.grant && row.directory.checked && row.directory.source.startsWith('https://'));
    const lookup=await queryFaculty({mode:'suggest',country:'US',query:name});
    assert.ok('records' in lookup.body && lookup.body.records.some(r=>'institution' in r && r.institution===institution && r.name===name));
    assert.ok(!directoryDiscovery({...p,doctoralOnly:true},true).leads.some(r=>r.id===row.id));
  }
});

test('exact names precede broad token hits before the first directory page is cut',async()=>{
  const {queryFaculty}=await import('../server/faculty/query');
  const page=async(offset:number)=>{
    const {body}=await queryFaculty({mode:'suggest',country:'US',query:'Joyce Joyce',offset});
    assert.ok('records' in body);
    return body.records.map(r=>r.name);
  };
  const first=await page(0);
  assert.equal(first[0],'Joyce Joyce');
  assert.ok(!(await page(10)).includes('Joyce Joyce'));
});

test('discipline aliases apply only to a complete field and preserve narrow qualifiers',async()=>{
  const {departmentMatch,disciplineLabels}=await import('../src/lib/academic-fields');
  const labels=disciplineLabels('psychology');
  assert.ok(departmentMatch('department of psychological sciences',labels));
  assert.ok(!departmentMatch('psychology of music',labels));
  assert.deepEqual(disciplineLabels('developmental psychology'),[]);
  assert.ok(departmentMatch('mathematical sciences',disciplineLabels('mathematics')));
  const result=directoryDiscovery({...profile,researchInterests:'psychology',
    indexFilters:{institution:'',department:'Psychological Sciences',method:'',projects:false,evidence:'faculty'}},true);
  assert.ok(result.leads.some(p=>p.directory?.connection==='topic' && p.directory.field==='Psychological Sciences'));
});

test('offline title matches require fresh bylines and never establish supervision',async()=>{
  const {titleFallback}=await import('../server/services/paper-index');
  const input={...profile,researchInterests:'artificial intelligence'};
  const now=Date.parse('2026-12-29T12:00:00Z');
  const rows=titleFallback(input,now);
  assert.ok(rows.length>0);
  for(const p of rows){
    assert.ok(!p.directory && p.candidateEvidence==='topic' && p.publications.length);
    assert.equal(new Set(p.publications.map(w=>w.id)).size,p.publications.length);
    for(const w of p.publications)assert.match(w.id!,/^https:\/\/openalex.org\/W[0-9]+$/);
  }
  assert.deepEqual(titleFallback({...input,doctoralOnly:true},now),[]);
  assert.deepEqual(titleFallback({...input,preferredCountries:['CA']},now),[]);
  assert.deepEqual(titleFallback(input,Date.parse('2100-01-01')),[]);
});

test('shared subtopics alone do not earn a discipline specialization bonus',async()=>{
  const {researchListings}=await import('../server/faculty/research');
  const {subtopics}=await import('../src/lib/topic-concepts');
  researchListings({...profile,researchInterests:'sociology'},true,rows=>{
    const shared=rows.filter(d=>!d.grant && !/sociology/i.test(d.field) &&
      subtopics('sociology').some(term=>d.field.toLowerCase().includes(term)));
    assert.ok(shared.length);
    assert.ok(shared.every(d=>(d.topicStrength??0)<=0));
  });
});
