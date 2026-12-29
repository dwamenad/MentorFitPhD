// Emit a dated inventory with grant-only leads separated from faculty.
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { supervisors } from '../server/faculty/supervisors.js';

const reviewed = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewed) || !Number.isFinite(Date.parse(reviewed))) {
  throw new Error('Pass the review date as YYYY-MM-DD');
}
const counts = new Map<string,number[]>();
for (let offset=0; ; offset+=10) {
  const page = supervisors({country:'US',mode:'schools',query:'',offset}, Date.parse(reviewed))!;
  for (const item of page.records) {
    if (!('id' in item) || counts.has(item.id)) throw new Error('Unexpected institution');
    counts.set(item.id,[item.listed,item.eligible,item.leads]);
  }
  if (!page.more) break;
}
const [header,...rows]:string[][] = parse(readFileSync('docs/us-doctoral-institutions-2024.csv'));
const output = [header.slice(0,11).concat('Doctoral role evidence','Project leads','Reviewed UTC')];
for (const row of rows) {
  const [faculty,eligible,leads]=counts.get(row[4]) ?? [0,0,0];
  if ((row[0]==='1') !== counts.has(row[4])) throw new Error('IPEDS scope mismatch');
  const status=faculty ? 'Partial faculty coverage' : leads ? 'Project leads only' : 'Needs source review';
  output.push([...row.slice(0,8),status,String(faculty),row[10],String(eligible),String(leads),reviewed]);
}
for (const row of output) {
  console.log(row.map(s=>/[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s).join(','));
}
