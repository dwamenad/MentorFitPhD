import {identityIssue} from '../../src/lib/faculty-identity.js';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import schools from './us-schools.json' with {type:'json'};
import type { Listing } from './directory.js';

type Release = {
  checked:string;
  sources:string[];
  people:[string,string,string,string,number][];
  investigators:[string,string,[string,'NIH'|'NSF'|'NEH',string,string][]][];
};
const units=new Map(schools.map(s=>[s.id,s]));
let snapshot:Release;
function release() {
  return snapshot ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-index.json.gz'))).toString('utf8'));
}
function base(unit:string,name:string) {
  const school=units.get(unit)!;
  return {name,unit,institution:school.name,acronym:school.host.split('.')[0],country:'US' as const,confirmed:false,checked:release().checked};
}
type RosterSnapshot = Pick<Release,'checked'|'sources'> & {
  people:[string,string,string,string,number,boolean][];
};
let rosters:RosterSnapshot;
type DepartmentRow=[string,string,string,string,string,string,string];
let departments:DepartmentRow[];
export function* departmentListings():Generator<Listing> {
  departments ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-departments.json.gz'))).toString('utf8'));
  for(const [unit,name,role,field,directory,profileUrl,checked] of departments) {
    if(identityIssue(name,profileUrl,units.get(unit)?.name,field,units.get(unit)?.host))continue;
    yield {...base(unit,name),role,checked,profileUrl,subjects:[[field,directory]]};
  }
}
// The department directory is the evidence. Shared sources must never be
// resolved as individual profile URLs or confer doctoral eligibility.
type SupplementRow=[string,string,string,string,string,string];
let supplement:SupplementRow[];
export function* rosterSupplement():Generator<Listing> {
  supplement ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-supplement.json.gz'))).toString('utf8'));
  for(const [unit,name,role,field,directory,checked] of supplement){
    const school=units.get(unit);
    if(!school || identityIssue(name,undefined,school.name,field))continue;
    const source=new URL(directory);
    if(source.protocol!=='https:' || !('.'+source.hostname).endsWith('.'+school.host))continue;
    yield {...base(unit,name),role,checked,subjects:[[field,directory]]};
  }
}
export function* usCatalog():Generator<Listing> {
  const additions=[...usProfiles()];
  const replaced=new Set(additions.map(p=>p.unit+'|'+p.name));
  yield* additions;
  yield* rosterSupplement();
  for(const row of departmentListings()){
    const key=row.unit+'|'+row.name;
    if(replaced.has(key))continue;
    yield row;
    // Prefer the named profile to a generic roster. Never inherit a role.
    replaced.add(key);
  }
  const {people,sources}=release();
  for(const [unit,name,role,field,index] of people)
    if(!identityIssue(name) && (!['University faculty','Faculty roster'].includes(field) || !replaced.has(unit+'|'+name))) yield {...base(unit,name),role,subjects:[[field,sources[index]]]};
  rosters ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-rosters.json.gz'))).toString('utf8'));
  for(const [unit,name,role,field,index,confirmed] of rosters.people)
    if(!identityIssue(name) && (confirmed || !['University faculty','Faculty roster'].includes(field) || !replaced.has(unit+'|'+name))) yield {...base(unit,name),role,confirmed,checked:rosters.checked,subjects:[[field,rosters.sources[index]]]};
}
export function* usProjects():Generator<Listing> {
  for(const [unit,name,projects] of release().investigators) {
    if(identityIssue(name))continue;
    const subjects=projects.map(([title,agency,id,end])=>[title,agency==='NIH'
      ? 'https://reporter.nih.gov/project-details/'+id
      : agency==='NEH' ? 'https://awardsearch.neh.gov/AwardDetail.aspx?gn='+id
      : 'https://www.nsf.gov/awardsearch/showAward?AWD_ID='+id,end]);
    yield {...base(unit,name),grant:true,role:'Project investigator · university role unverified',subjects};
  }
}

type Extracted = [string,string,string,string,string,'section'|'biography'|'appointment','new'|'generic'|'additional'|'separate'];
let extracted: Extracted[];

// Individual pages carry their own freshness and never inherit a doctoral role.
export function* usProfiles(onlyExisting=false):Generator<Listing> {
  extracted ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-profiles.json.gz'))).toString('utf8'));
  for(const [unit,name,subject,source,checked,method,kind] of extracted) {
    if(identityIssue(name))continue;
    if (onlyExisting !== (kind==='additional' || kind==='separate')) continue;
    yield {...base(unit,name), checked, role:'Faculty profile · '+(method==='section'?'listed interests':method==='appointment'?'appointment field':'research biography'),
      subjects:[[subject,source]]};
  }
}

// Manually corroborated name, campus, award and research subject. Keep the
// grant as primary evidence and never infer eligibility from this link.
const reviewedLinks = [
  ['167358','Aravind Nagulu','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2513548',
    'https://coe.northeastern.edu/people/nagulu-aravind/'],
  ['167358','Aravind Nagulu','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2519886',
    'https://coe.northeastern.edu/people/nagulu-aravind/'],
  ['190150','Dusan Bogunovic','https://reporter.nih.gov/project-details/11133030',
    'https://www.vagelos.columbia.edu/profile/dusan-bogunovic-phd'],
  ['190150','Dusan Bogunovic','https://reporter.nih.gov/project-details/11162341',
    'https://www.vagelos.columbia.edu/profile/dusan-bogunovic-phd'],
  ['190150','Dusan Bogunovic','https://reporter.nih.gov/project-details/11163212',
    'https://www.vagelos.columbia.edu/profile/dusan-bogunovic-phd'],
  ['190150','Hanrui Zhang','https://reporter.nih.gov/project-details/11037155',
    'https://www.vagelos.columbia.edu/profile/hanrui-zhang-phd'],
  ['190150','Hanrui Zhang','https://reporter.nih.gov/project-details/11049082',
    'https://www.vagelos.columbia.edu/profile/hanrui-zhang-phd'],
  ['190150','Hanrui Zhang','https://reporter.nih.gov/project-details/11116894',
    'https://www.vagelos.columbia.edu/profile/hanrui-zhang-phd'],
  ['219356','Weiwei Zhang','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2431845',
    'https://www.sdstate.edu/directory/weiwei-zhang'],
  ['133650','Jinwei Liu','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2400459',
    'https://www.famu.edu/info/faculty-staff/profiles/cst/jinwei-liu.php'],
  ['133650','Jinwei Liu','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2417643',
    'https://www.famu.edu/info/faculty-staff/profiles/cst/jinwei-liu.php'],
  ['156125','Kapildeb Ambal','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2328822',
    'https://www.wichita.edu/profiles/academics/fairmount_college_of_liberal_arts_and_sciences/Physics/Faculty/Ambal-Kapildeb.php'],
  ['156125','Zhiyong Shan','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2452674',
    'https://www.wichita.edu/profiles/academics/engineering/SoC/01_Faculty/Shan-Zhiyong.php'],
  ['166513','Christopher Skinner','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2409315',
    'https://www.uml.edu/sciences/eeas/people/faculty/skinner-christopher.aspx'],
  ['166513','Guangming Jing','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2348740',
    'https://www.uml.edu/sciences/mathematics/people/jing-guangming.aspx'],
  ['166513','James Garrison','https://awardsearch.neh.gov/AwardDetail.aspx?gn=DOI-299582-24',
    'https://www.uml.edu/fahss/philosophy/faculty/garrison-james.aspx'],
  ['166513','Joris Roos','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2555784',
    'https://www.uml.edu/sciences/mathematics/people/roos-joris.aspx'],
  ['166513','Lei Chen','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2347299',
    'https://www.uml.edu/engineering/mechanical-industrial/faculty/chen-lei.aspx'],
  ['166513','Lewis Tseng','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2449640',
    'https://www.uml.edu/engineering/electrical-computer/faculty/tseng-lewis.aspx'],
  ['166513','Matthew Gage','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2217246',
    'https://www.uml.edu/score/participants/gage-matthew.aspx'],
  ['166513','Natalia Palacios','https://reporter.nih.gov/project-details/11053146',
    'https://www.uml.edu/health-sciences/public-health/faculty/palacios-natalia.aspx'],
  ['167358','Ali Abur','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2330377',
    'https://coe.northeastern.edu/people/abur-ali/'],
  ['181002','Brian J. North','https://reporter.nih.gov/project-details/11085146',
    'https://www.creighton.edu/campus-directory/north-brian-j'],
  ['190150','Francesca Bartolini','https://reporter.nih.gov/project-details/11178319',
    'https://www.vagelos.columbia.edu/profile/francesca-bartolini-phd'],
  ['190150','Francesca Bartolini','https://reporter.nih.gov/project-details/11297496',
    'https://www.vagelos.columbia.edu/profile/francesca-bartolini-phd'],
  ['219356','Guanghui Hua','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2418755',
    'https://www.sdstate.edu/directory/guanghui-hua'],
  ['219356','Guanghui Hua','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2308712',
    'https://www.sdstate.edu/directory/guanghui-hua'],
  ['240727','Sean McCrea','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2230119',
    'https://www.uwyo.edu/psychology/faculty/mccrea.html'],
  ['104179','Jennifer Jenkins','https://awardsearch.neh.gov/AwardDetail.aspx?gn=HND-285001-22',
    'https://english.arizona.edu/people/jennifer-jenkins'],
  ['160755','Eric Dumonteil','https://reporter.nih.gov/project-details/11010756',
    'https://sph.tulane.edu/trmd/eric-dumonteil'],
  ['160755','Shengmin Yan','https://reporter.nih.gov/project-details/10947440',
    'https://medicine.tulane.edu/departments/pathology-laboratory-medicine/faculty/shengmin-yan-phd'],
  ['160755','Shengmin Yan','https://reporter.nih.gov/project-details/11146494',
    'https://medicine.tulane.edu/departments/pathology-laboratory-medicine/faculty/shengmin-yan-phd'],
  ['171100','Kristen Vroom','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2417475',
    'https://lbc.msu.edu/about/faculty-and-staff-directory/kristen-vroom'],
  ['190594','Nicora Placa','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2122762',
    'https://education.hunter.cuny.edu/about/faculty-staff/nicora-placa/'],
  ['194310','Zhan Zhang','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2237097',
    'https://www.pace.edu/profile/zhan-zhang?seidenberg'],
  ['219356','Aritra Banerjee','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2327384',
    'https://www.sdstate.edu/directory/aritra-banerjee'],
  ['219356','Gazala Ameen','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2334732',
    'https://www.sdstate.edu/directory/gazala-ameen'],
  ['219356','Michelle Lichtenberg','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2437420',
    'https://www.sdstate.edu/directory/michelle-lichtenberg'],
  ['219356','Semhar Michael','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2428037',
    'https://www.sdstate.edu/directory/semhar-michael'],
  ['219471','Haoran Sun','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2247635',
    'https://www.usd.edu/research-and-faculty/faculty-and-staff/haoran-sun'],
  ['236948','Joanne Wang','https://reporter.nih.gov/project-details/11129723',
    'https://sop.washington.edu/people/joanne-wang/'],
  ['236948','Joanne Wang','https://reporter.nih.gov/project-details/11179280',
    'https://sop.washington.edu/people/joanne-wang/'],
  ['236948','Joanne Wang','https://reporter.nih.gov/project-details/11314961',
    'https://sop.washington.edu/people/joanne-wang/'],
  ['104179','Jennifer Jenkins','https://awardsearch.neh.gov/AwardDetail.aspx?gn=HAA-284912-22',
    'https://english.arizona.edu/people/jennifer-jenkins'],
  ['104179','Takeshi Inomata','https://awardsearch.neh.gov/AwardDetail.aspx?gn=HB-301965-25',
    'https://anthropology.arizona.edu/people/takeshi-inomata?_ga=2.235315652.456249831.1691432062-386280435.1668016597'],
  ['126614','Lauren Blum','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2442556',
    'https://lasp.colorado.edu/people/lauren-blum/'],
  ['152080','Anand Pillay','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2054271',
    'https://math.nd.edu/people/faculty/anand-pillay/'],
  ['152080','Matthew Novack','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2644104',
    'https://math.nd.edu/people/faculty/matthew-novack/'],
  ['163268','Cynthia Matuszek','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2145642',
    'https://www.csee.umbc.edu/people/tenure-track-faculty/cynthia-matuszek/'],
  ['190150','Rebecca Anne Haeusler','https://reporter.nih.gov/project-details/11180238',
    'https://www.vagelos.columbia.edu/profile/rebecca-haeusler-phd'],
  ['217925','Jeong-Ho Kim','https://reporter.nih.gov/project-details/11309760',
    'https://ciu.edu/faculty/jeong-ho-kim/'],
  ['239169','Rashmi Sood','https://reporter.nih.gov/project-details/11141032',
    'https://www.mcw.edu/departments/pathology-and-laboratory-medicine/people/rashmi-sood-phd'],
  ['106704','Kari Naylor','https://www.nsf.gov/awardsearch/showAward?AWD_ID=2313843',
    'https://uca.edu/biology/facultystaff/kari-naylor-ph-d/'],
  ['161457','Ling Cao','https://reporter.nih.gov/project-details/11161156',
    'https://www.une.edu/people/ling-cao'],
];
export function projectProfile(unit:string|undefined,name:string,award:string,now:number) {
  const link=reviewedLinks.find(r=>r[0]===unit && r[1]===name && r[2]===award);
  if(!link) return undefined;
  for(const existing of [false,true]) for(const p of usProfiles(existing)) {
    const reviewed=Date.parse(p.checked);
    if(p.unit===unit && p.name===name && p.subjects[0][1]===link[3] &&
       now>=reviewed && now<reviewed+180*86400000) return link[3];
  }
}

type DepartmentEvidence=[string,string,string,string,string,string,boolean];
let evidenceRows:DepartmentEvidence[];
export function* departmentEvidence(existing=false):Generator<Listing>{
  evidenceRows??=JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-department-evidence.json.gz'))).toString());
  for(const [unit,name,field,source,profileUrl,checked,alreadyListed] of evidenceRows){
    if(alreadyListed!==existing)continue;
    yield {...base(unit,name),checked,role:'Department faculty listing',profileUrl:profileUrl||undefined,subjects:[[field,source]]};
  }
}
