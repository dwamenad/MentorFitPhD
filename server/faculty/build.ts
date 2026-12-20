import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parse } from 'csv-parse';
import { Roster, populate, parseSearch, search } from './index';
import { indexRoot, indexFile } from './location';

const releases: {year:number; url:string; sha256:string; rows:number}[] =
  JSON.parse(readFileSync('server/faculty/releases.json','utf8'));

async function load(release: typeof releases[number], roster: Roster) {
  const {year,url,sha256,rows} = release;
  if (new URL(url).origin !== 'https://dadosabertos.capes.gov.br') throw Error('Invalid source');
  const folder = process.env.CAPES_INPUT_DIR;
  const bytes = folder ? readFileSync(join(folder,year+'.csv')) :
    await fetch(url, { redirect:'error', signal:AbortSignal.timeout(240000) }).then(async r => {
      if (!r.ok) throw Error('CAPES unavailable for '+year);
      return Buffer.from(await r.arrayBuffer());
    });
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Review changed release '+year);
  const parser = parse({ columns:true, delimiter:';', encoding:'latin1', max_record_size:16384 });
  let count = 0;
  // Do not include a source row in error output.
  try {
    parser.end(bytes);
    for await (const row of parser) {
      roster.add(row,year);
      count++;
    }
  } catch { throw Error('Invalid faculty data in '+year); }
  if (count !== rows) throw Error('Incomplete release '+year);
  console.log(year, count, 'appointments processed');
}

async function main() {
  const roster = new Roster();
  for (const release of releases) await load(release,roster);
  mkdirSync(indexRoot,{recursive:true,mode:0o700});
  const temporary = indexFile+'.'+randomUUID();
  try {
    const db = new DatabaseSync(temporary);
    try {
      const summary = populate(db,roster);
      console.log(summary);
      if (summary.profiles < 100000 || summary.latest < 85000 ||
          !search(db,parseSearch({query:'psicologia'})!).records.length ||
          db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') {
        throw Error('Directory validation failed');
      }
    } finally { db.close(); }
    renameSync(temporary,indexFile);
  } finally { rmSync(temporary,{force:true}); }
}
void main();
