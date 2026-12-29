import {identityIssue} from './faculty-identity.js';
import type { Professor } from '../types.js';
import type { Supervisor } from './faculty-index.js';

// Each decision is tied to an author identity, a dated institutional source and,
// when available, a separate graduate program source. Never infer an opening.
type Review = {
  id: string; name: string; orcid: string; institution: string;
  country: 'US' | 'NL' | 'DE'; field: string; faculty: string;
  biography?:string;
  admissions?: { deadline:string; support:string; url:string; funding?:string };
  unit?: string; role: string; program?: string; policy?: string;
  doctoral: boolean; checked: string; emeritus?:boolean;
};

const checked = '2026-12-21';
// Historical records remain available for reading, never as prospective advisors.
// These source-backed exclusions do not expire with annual appointment reviews.
const memorials=new Map([
  ['A5002137622','https://bse.berkeley.edu/node/1551'],
  ['A5086892529','https://literacyresearchassociation.org/wp-content/uploads/2024/04/LRA-2020-Conf-PROGRAM-11-24-2020-Interactive.pdf#page=7'],
]);
export function memorial(p:Professor) {
  const id=p.identityResolution?.identifiers.openAlexId ?? p.id;
  return memorials.get(id.split('/').pop()!.replace(/^openalex-/i,'').toUpperCase());
}

export const reviews: Review[] = [
  {id:'A5079215020',name:'Nell K. Duke',unit:'170976',orcid:'0000-0001-5392-4627',institution:'University of Michigan',
    country:'US',field:'Marsal Family School of Education',faculty:'https://marsal.umich.edu/directory/faculty-staff/nell-k-duke',
    role:'Professor, Marsal Family School of Education',doctoral:false,checked:'2026-12-22'},
  {id:'A5036357902',name:'Philip S. Yu',orcid:'0000-0002-3491-5968',institution:'University of Illinois Chicago',unit:'145600',
    country:'US',field:'Computer Science',faculty:'https://cs.uic.edu/profiles/philip-yu/',
    role:'Distinguished Professor of Computer Science',doctoral:false,checked:'2026-12-22'},
  {id:'A5021331681',name:'Lisa A. Giddings',orcid:'0000-0002-2816-6446',institution:'University of Wisconsin–La Crosse',
    country:'US',field:'Economics',faculty:'https://www.uwlax.edu/profile/lgiddings/',
    role:'Professor of Economics',doctoral:false,checked:'2026-12-22'},
  {id:'A5082537412',name:'Stephan Lefebvre',orcid:'0000-0003-2490-4445',institution:'Bucknell University',
    country:'US',field:'Economics',faculty:'https://www.bucknell.edu/fac-staff/stephan-lefebvre',
    role:'Assistant Professor of Economics',doctoral:false,checked:'2026-12-22'},
  {id:'A5078597198',name:'Sharon R. Vaughn',orcid:'0000-0001-8305-5549',institution:'The University of Texas at Austin',unit:'228778',
    country:'US',field:'Education',faculty:'https://education.utexas.edu/faculty/sharon_vaughn/',
    role:'Endowed Chair in Education',doctoral:false,checked:'2026-12-22'},
  {id:'A5079024960',name:'Shelley A. Blozis',orcid:'0000-0002-8272-3258',institution:'University of California, Davis',unit:'110644',
    country:'US',field:'Quantitative Psychology',faculty:'https://psychology.ucdavis.edu/graduate/how-to-apply',
    role:'Listed Fall 2027 Psychology PhD mentor',doctoral:true,checked:'2026-12-22'},
  {id:'A5048203690',name:'Timothy Shanahan',orcid:'0000-0001-5806-7804',institution:'University of Illinois Chicago',
    country:'US',field:'Education',faculty:'https://education.uic.edu/profiles/shanahan-timothy/',
    role:'Distinguished Professor Emeritus',emeritus:true,doctoral:false,checked:'2026-12-22'},
  {id:'A5075273256',name:'John T. Guthrie',orcid:'',institution:'University of Maryland, College Park',
    country:'US',field:'Literacy',faculty:'https://education.umd.edu/directory/john-guthrie',
    role:'Professor of Literacy Emeritus',emeritus:true,doctoral:false,checked:'2026-12-22'},
  {
    id:'A5070022287', name:'Ruth Janke van Holst', orcid:'0000-0002-1184-9355',
    institution:'Amsterdam UMC, University of Amsterdam', country:'NL', field:'Psychiatry',
    faculty:'https://www.amsterdamumc.org/en/research/researchers/ruth-van-holst',
    role:'Associate professor of psychiatry', doctoral:false, checked,
  },
  {
    id:'A5019405028', name:'Soyoung Q. Park', orcid:'0000-0002-2869-6172',
    institution:'German Institute of Human Nutrition', country:'DE', field:'Decision Neuroscience and Nutrition',
    faculty:'https://mentalhealth.charite.de/en/metas/person/person/address_detail/prof_dr_soyoung_q_park',
    role:'Department head', doctoral:false, checked,
  },
  {
    admissions:{deadline:'December 1, 2026, 11:59 pm Pacific',support:'Stipend and health benefits',url:'https://dornsife.usc.edu/psyc/doctoral-program/',funding:''},
    biography:'Payam Piray is an assistant professor of psychology at USC. He uses computational models to study how people learn from mistakes and make decisions under uncertainty.',
    id:'A5081297044', name:'Payam Piray', orcid:'0000-0002-8100-6628',
    institution:'University of Southern California', unit:'123961', country:'US', field:'Brain and Cognitive Science · Psychology',
    faculty:'https://dornsife.usc.edu/profile/payam-piray/',
    program:'https://dornsife.usc.edu/psyc/brain-and-cognitive-science-faculty/',
    policy:'https://dornsife.usc.edu/psyc/graduate-students-and-postdocs/',
    role:'USC lists a potential Fall 2027 Psychology PhD mentor. Confirm openings directly.', doctoral:true, checked,
  },
  {
    admissions:{deadline:'December 1, 2026',support:'Tuition and stipend',url:'https://ngp.usc.edu/admissions-overview/',funding:'https://ngp.usc.edu/faqs/'},
    biography:'Antoine Bechara is a member of USC’s Neuroscience Graduate Program research faculty.',
    id:'A5002353808', name:'Antoine Bechara', orcid:'0000-0001-5127-2549',
    institution:'University of Southern California', unit:'123961', country:'US', field:'Neuroscience Graduate Program',
    faculty:'https://dornsife.usc.edu/profile/antoine-bechara/',
    program:'https://ngp.usc.edu/research-faculty/alphabetic-directory/',
    policy:'https://ngp.usc.edu/wp-content/uploads/2026/08/Orientation-Handbook.pdf',
    role:'Neuroscience PhD program faculty · program mentors must be NGP faculty. Confirm lab capacity.', doctoral:false, checked,
  },
  {
    id:'A5003508601', name:'Elizabeth A. Phelps', orcid:'0000-0002-6215-8159',
    institution:'Harvard University', unit:'166027', country:'US', field:'Psychology',
    faculty:'https://psychology.fas.harvard.edu/people/elizabeth-phelps-0',
    program:'https://grad.psychology.fas.harvard.edu/admissions',
    role:'Current Psychology faculty · the PhD program draws primary advisors from this department. Confirm availability.', doctoral:false, checked,
  },
  {
    id:'A5013927853', name:'Oriel FeldmanHall', orcid:'0000-0002-0726-3861',
    institution:'Brown University', unit:'217156', country:'US', field:'Cognitive and Psychological Sciences',
    faculty:'https://copsy.brown.edu/graduate-study',
    program:'https://graduateprograms.brown.edu/graduate-program/psychology-phd',
    role:'Graduate program advisor · individual PhD supervision needs confirmation', doctoral:false, checked,
  },
  {
    admissions:{deadline:'December 3, 2026, 11:59 pm Eastern',support:'Stipend, full tuition and medical and dental insurance',url:'https://www.bme.jhu.edu/academics/graduate/phd-program/apply-to-the-phd-program/',funding:''},
    biography:'Sridevi Sarma directs the Neuromedical Control Systems Lab at Johns Hopkins. Her biomedical engineering research applies computational models to epilepsy and chronic pain.',
    id:'A5088809750', name:'Sridevi V. Sarma', orcid:'0000-0002-4817-6625',
    institution:'Johns Hopkins University', unit:'162928', country:'US', field:'Biomedical Engineering',
    faculty:'https://engineering.jhu.edu/faculty/sridevi-sarma/',
    program:'https://www.bme.jhu.edu/academics/graduate/phd-program/apply-to-the-phd-program/admissions-committees/',
    role:'Listed as a potential Neuroengineering mentor in the Biomedical Engineering PhD program. Confirm lab availability.', doctoral:true, checked,
  },
  {
    id:'A5013584913', name:'Jorge Alvaro Gonzalez-Martinez', orcid:'0000-0002-9936-7034',
    institution:'University of Pittsburgh', unit:'215293', country:'US', field:'Neurological Surgery',
    faculty:'https://www.neurosurgery.pitt.edu/people/jorge-gonzalez-martinez',
    role:'Professor of neurological surgery · PhD supervision needs confirmation', doctoral:false, checked,
  },
];

export function fresh(date:string, now=Date.now()) {
  const age=now-Date.parse(date);
  return age>=0 && age<180*86400000;
}

export function appointment(id:string, name:string, orcid?:string, now=Date.now()) {
  const key=id.split('/').pop()?.replace(/^openalex-/i,'').toUpperCase();
  return reviews.find(r=>r.id===key && r.name.toLowerCase()===name.trim().toLowerCase()
    && (!orcid || orcid.split('/').pop()===r.orcid) && fresh(r.checked,now));
}

export function listing(r:Review):Supervisor|undefined {
  if (r.country!=='US' || r.emeritus) return;
  return {name:r.name,institution:r.institution,country:r.country,role:r.role,confirmed:r.doctoral,
    field:r.field,checked:r.checked,source:r.program ?? r.faculty};
}

export function reviewed(p: Professor) {
  const identity=p.identityResolution;
  if (identity?.possibleDuplicateIds.length || p.claims?.some(c=>c.conflict) ||
    identity?.warnings.some(w=>w.includes('Conflicting ORCID'))) return;
  if (identity?.identifiers.orcidId && p.urls.orcid && identity.identifiers.orcidId!==p.urls.orcid.replace(/\/$/,'').split('/').pop()) return;
  const id=identity?.identifiers.openAlexId ?? p.id;
  if (p.id.startsWith('openalex-') && p.id.toLowerCase()!=='openalex-'+id.toLowerCase() && id!==p.id) return;
  if (p.id.startsWith('roster-') && !identity?.identifiers.openAlexId && !p.urls.orcid) {
    const d=p.directory;
    return reviews.find(r=>d && d.name===r.name && d.institution===r.institution && d.country===r.country &&
      d.source===(r.program??r.faculty) && fresh(d.checked) && (!d.expiry || Date.now()<Date.parse(d.expiry)) &&
      p.fullName===r.name && p.institution===r.institution && fresh(r.checked));
  }
  return appointment(id,p.fullName,identity?.identifiers.orcidId ?? p.urls.orcid);
}

// Reconcile records already saved on this device as well as fresh responses.
export function reconcile(p:Professor):Professor {
  const row=reviewed(p);
  if (!row) return p;
  const changed=p.institution!==row.institution;
  const claims=(p.claims ?? []).filter(c=>c.label!=='Reviewed appointment');
  claims.push({label:'Reviewed appointment',value:row.institution,source:row.faculty,retrievedAt:row.checked,
    extraction:'Institutional listing',confidence:'high',conflict:false});
  const country={US:'United States',NL:'Netherlands',DE:'Germany'}[row.country];
  return {...p,institution:row.institution,countryCode:row.country,country,department:row.field,
    directory:listing(row),claims,urls:{...p.urls,faculty:row.faculty},
    ...(changed ? {institutionId:undefined,awardRecords:undefined,fundingEvidence:undefined,
      bio:undefined,reportedRole:undefined,identityResolution:p.identityResolution && {...p.identityResolution,
        evidence:p.identityResolution.evidence.filter(e=>!e.includes(p.institution))}} : {})};
}

const key=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// Keep campus and locality qualifiers. Never match on a university acronym alone.
export const campusKey=(s:string)=>key(s.replace(/&/g,' and ')).replace(/^the /,'');
export const personKey=(s:string)=>key(s).replace(/^(dr|prof|professor) /,'');

export function validDirectory(p:Professor) {
  const d=p.directory, identity=p.identityResolution;
  if (memorial(p) || !d || /emeritus|appointment requires confirmation/i.test(d.role) || identityIssue(d.name,d.profileUrl,d.institution,d.field) || d.grant || !fresh(d.checked) || (d.expiry && !(Date.now()<Date.parse(d.expiry))) ||
      !/^https:\/\//i.test(d.source) || personKey(d.name)!==personKey(p.fullName) || campusKey(d.institution)!==campusKey(p.institution) ||
      (p.countryCode && d.country!==p.countryCode) || p.claims?.some(c=>c.conflict) ||
      identity?.possibleDuplicateIds.length || identity?.warnings.some(w=>w.includes('Conflicting ORCID'))) return false;
  if (identity?.identifiers.orcidId && p.urls.orcid && identity.identifiers.orcidId!==p.urls.orcid.replace(/\/$/,'').split('/').pop()) return false;
  const indexed=reviews.find(r=>key(r.name)===key(d.name) && key(r.institution)===key(d.institution));
  return !indexed || (!(identity?.identifiers.openAlexId || p.id.startsWith('openalex-') || p.urls.orcid) || reviewed(p)===indexed);
}

export function verifiedFaculty(p:Professor) {
  const row=reviewed(p);
  return row ? !row.emeritus && row.institution===p.institution && row.country===p.countryCode : validDirectory(p);
}

export function lastPublicationYear(p:Professor) {
  const years=p.affiliationHistory?.filter(h=>campusKey(h.institution)===campusKey(p.institution)).flatMap(h=>h.years) ?? [];
  return years.length ? Math.max(...years) : undefined;
}

export function affiliationLabel(p:Professor) {
  if (memorial(p)) return 'Historical record · deceased';
  if (reviewed(p)?.emeritus) return 'Emeritus · supervision unverified';
  if (verifiedFaculty(p)) return reviewed(p) ? 'Institutional listing' : 'University directory';
  const year=lastPublicationYear(p);
  return year ? 'Publication affiliation ('+year+') · current role unverified' : 'Current affiliation unverified';
}

export function programTerms(p:Professor, profile:import('../types.js').StudentProfile) {
  if (profile.entryTerm?.toLowerCase()!=='fall' || Number(profile.entryYear)!==2027 || !verifiedFaculty(p)) return;
  return reviewed(p)?.admissions;
}
