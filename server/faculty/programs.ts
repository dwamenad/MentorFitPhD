import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {identityIssue} from '../../src/lib/faculty-identity.js';
import {assessListing,type Listing} from './directory.js';

const rows:string[][]=JSON.parse(gunzipSync(readFileSync('server/faculty/us-program-mentors.json.gz')).toString());
export const programFaculty:Listing[]=rows.flatMap(([unit,institution,name,field,source,checked,interest])=>{
  if(identityIssue(name,undefined,institution,field))return [];
  const row=assessListing({unit,institution,name,country:'US',role:'PhD program faculty',acronym:'',
    checked,confirmed:true,subjects:[[field,source]],
    research:interest?{interests:[interest],source,checked,publications:[]}:undefined});
  return row.confirmed?[row]:[];
});
