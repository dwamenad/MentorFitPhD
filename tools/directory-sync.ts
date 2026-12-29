import {identityIssue} from '../src/lib/faculty-identity.js';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { countries } from '../src/lib/faculty-index.js';
import { divider, header, listing } from '../server/faculty/directory.js';
import schools from '../server/faculty/us-schools.json' with {type:'json'};

const id = '10ZrIx_yJu6GwblA6C6xRz8ewPjdB9IkxOVlxUFLHbIk';
const destination = new URL('../server/faculty/directory.json',import.meta.url);
const units = new Set(schools.map(s=>s.id));
const validDate = (s:string) => /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;

export function validate(input:string[][]) {
  if (JSON.stringify(input[0]) !== JSON.stringify(header)) throw Error('Unexpected Directory A:K headers');
  const seen = new Set<string>();
  const records:string[][] = [];
  for (const [i,values] of input.slice(1).entries()) {
    if (!values.length || values.every(v=>v==='')) continue;
    const fail=(reason:string):never=>{throw Error('Directory row '+(i+2)+' — '+reason)};
    if (values.length>header.length || values.some(s=>typeof s!=='string' || /[\r\n\t@]|^[=+\-]/.test(s) || s.trim()!==s))
      fail('unexpected column, formula, contact or whitespace');
    const row = header.map((_,index)=>values[index]??'');
    const r = listing(row);
    if(identityIssue(r.name,undefined,r.institution,row[3]))fail('invalid personal identity');
    if (row.slice(0,8).some(s=>!s) || !Object.hasOwn(countries,r.country)) fail('missing field or unsupported country');
    if (!['Grant lead','Faculty listing','Doctoral evidence'].includes(row[4])) fail('invalid evidence');
    if (!validDate(r.checked) || Date.parse(r.checked)>Date.now() ||
      (r.expiry && (!validDate(r.expiry) || r.expiry<=r.checked))) fail('invalid review or expiry date');
    if (r.unit && (r.country!=='US' || !units.has(r.unit))) fail('invalid IPEDS ID');
    if (r.subjects.length!==row[7].split(divider).length) fail('fields and sources must be paired');
    for (const [field,source] of r.subjects) {
      if (!field || !URL.canParse(source)) fail('missing subject or URL');
      const url=new URL(source);
      if (url.protocol!=='https:' || url.username || url.password ||
          (r.grant !== (url.hostname==='www.nsf.gov')) || (r.grant && r.country!=='US')) fail('source incompatible with evidence');
    }
    const key = [r.institution,r.name].join('|').normalize('NFC').toLowerCase();
    if (seen.has(key)) fail('duplicate person at institution');
    seen.add(key);
    records.push(row);
  }
  return records.sort((a,b)=>a[2].localeCompare(b[2],'en') || a[1].localeCompare(b[1],'en') || a[0].localeCompare(b[0],'en'));
}

async function readDirectory(file?:string):Promise<string[][]> {
  if (file) return (await readFile(file,'utf8')).trimEnd().split(/\r?\n/).map(line=>JSON.parse(line));
  const token = process.env.GOOGLE_SHEETS_ACCESS_TOKEN;
  if (!token) throw Error('Supply a read-only Google Sheets access token or a JSONL export of Directory!A:K');
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/Directory!A:K?valueRenderOption=FORMULA',
    {headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000)});
  if (!res.ok) throw Error('Directory read failed, HTTP '+res.status);
  return (await res.json()).values;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const rows=validate(await readDirectory(process.argv[2]));
  const prior:string[][]=JSON.parse(await readFile(destination,'utf8'));
  const keys=new Set(rows.map(r=>JSON.stringify(r.slice(0,2))));
  const removed=prior.filter(r=>!keys.has(JSON.stringify(r.slice(0,2))));
  if (rows.length<19000 || removed.length) throw Error('Incomplete export or removed identities. Review source changes before replacement.');
  const temp=new URL('./directory.json.tmp',destination);
  await writeFile(temp,'[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n');
  await rename(temp,destination);
  console.log('Validated '+rows.length+' directory records. Inspect the diff and run npm run verify before release.');
}
