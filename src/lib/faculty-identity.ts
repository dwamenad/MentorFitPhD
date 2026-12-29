import {disciplineLabels} from './academic-fields.js';
// A rejection screen, never positive evidence of an appointment. Shared roster
// pages are valid sources, but cannot be passed off as individual profile URLs.
const nonPerson = /\b(?:universit(?:y|ies)|colleges?|school|department|division|faculty|staff|laborator(?:y|ies)|labs?|institute|committee|consortium|working group|study group|research group|network|collaboration|team|editors?|editorial|journal|society|association|foundation|office|libraries|library|news|project|programs?|centre|center|editorial board|partners|archives|services|professor|lecturer|chair|directory|contact|students|admissions|academic|homepage|website|profile|alumni|research|sciences?|engineering|technology|mathematics|chemistry|physics|psychology|neuroscience|biology|economics|informatics|education|nursing|medicine|studies|biogeography|publications|systems|transportation|administration|statistics|computing|computational|biomedical|management|development|climate|undergraduate|external affiliate|general counsel|report|media|museum|extension|authors|international|consortia|departmental|collective|llc|inc)\b/iu;
const subjects=/^(?:computer science|artificial intelligence|machine learning|deep learning|public health|mental health|social work|social policy|data analytics|business analytics|fine arts|liberal arts|criminal justice|natural language processing|human computer interaction|working memory|eye tracking|decision making|public policy|environmental health|global health|information security|computer vision|applied math|political economy|law review|behavioral finance|english literature|medical imaging|supply chain|marketing|law|history|business|finance|accounting|philosophy|sociology|linguistics|anthropology|geography|mathematics|statistics|psychology|biology|chemistry|physics|neuroscience|economics|engineering|education|medicine|nursing|architecture|biochemistry|cybersecurity|bioinformatics|mathematical sciences|cognitive science|data science|political science|environmental science|electrical engineering|mechanical engineering|civil engineering|chemical engineering|biomedical engineering|software engineering|cognitive neuroscience|developmental psychology|clinical psychology|behavioral economics|educational psychology|organizational behavior|computer engineering|information systems|molecular biology|social psychology|quantum computing)$/i;
const normalize=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
export function academicSubject(value:string){
  const key=normalize(value);
  if(/^(?:department|school|college|university) of /.test(key))return false;
  return disciplineLabels(key).length>0 || subjects.test(key);
}
export function identityIssue(name:string,profileUrl?:string,school?:string,field?:string,host?:string){
  if(typeof name!=='string'||!name.trim())return 'missing name';
  const key=normalize(name);
  if(nonPerson.test(key)||academicSubject(key)||/^(?:the auk|the lancet|the .* group|.* research team|.* working group|.* consortium)$/.test(key)||key==='view more'||key==='learn more'||key==='read more'||key==='more information'||key==='bindingdb'||/図書館|大学|대학교/.test(name))return 'non-person label';
  if((school && key===normalize(school))||(field && key===normalize(field)))return 'institution or field';
  if(/[\d@;:|<>]|https?:|\s&\s|\sand\s/i.test(name)||!/[\p{L}]/u.test(key))return 'malformed or multiple names';
  if((!key.includes(' ') || /^[-–]/.test(name)) && !/[\p{Script=Han}\p{Script=Hangul}\p{Script=Thai}\p{Script=Katakana}\p{Script=Hiragana}]/u.test(key))return 'insufficient identity';
  if(profileUrl){
    try{
      const url=new URL(profileUrl);
      if(host && !('.'+url.hostname).endsWith('.'+host))return 'wrong campus domain';
      const path=decodeURIComponent(url.pathname).replace(/\/+$/,'').replace(/\/index\.html?$/i,'');
      if(url.protocol!=='https:'||!path||/\/(?:departments?|schools?|colleges?|divisions?|programs?|subjects?|degrees|majors)\/[^/]+$|\/(?:faculty|directory|people|staff|departments|programs|about|home|index\.html?)$/i.test(path))return 'non-person profile URL';
      // Department imports require an individual slug, including compound surnames.
      const compact=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}]/gu,'');
      const surname=compact(key.split(' ').at(-1)!);
      if(!surname || !compact(path).includes(surname))return 'profile name mismatch';
    }catch{return 'invalid profile URL'}
  }
  return undefined;
}

// Suggest plausible variants only. Never use this to join records, assign
// appointments or open a single identity without the applicant's choice.
export function nameVariant(queryKey:string, nameKey:string) {
  const q=queryKey.split(' '), n=nameKey.split(' ');
  if(q.length<2 || n.length<2 || q[0].length<2 || q[0]!==n[0] ||
    q.at(-1)!==n.at(-1) || queryKey===nameKey)return false;
  if(q.length===2)return true;
  if(n.length===2)return q.slice(1,-1).every(part=>part.length===1);
  return q.length===n.length && q.slice(1,-1).every((part,i)=>{
    const other=n[i+1];
    return part===other || (part.length===1 || other.length===1) && part[0]===other[0];
  });
}
