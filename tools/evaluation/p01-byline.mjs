import {topicCandidates} from '../../server/faculty/candidates.ts';
import {researchPhrases} from '../../server/faculty/research.ts';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
const report=[];
for(const {q} of JSON.parse(fs.readFileSync(process.argv[2]))){
 const {direct,related}=researchPhrases(q);
 const rows=topicCandidates({preferredCountries:['US'],field:'Any discipline',researchInterests:q},direct,related);
 report.push({q,total:rows.length,hash:createHash('sha256').update(JSON.stringify(rows)).digest('hex')});
}
console.log(JSON.stringify(report,null,2));
