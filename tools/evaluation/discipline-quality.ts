import {researchListings} from '../../server/faculty/research';
import {departmentMatch,disciplineLabels} from '../../src/lib/academic-fields';
import {canonical} from '../../server/faculty/supervisors';
import type {StudentProfile} from '../../src/types';
for(const topic of ['psychology','physics','chemistry','economics','history','sociology','computer science','biology','anthropology','educational psychology','machine learning']){
 const p={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[]} as StudentProfile;
 const hits=researchListings(p,false);
 const rows=hits.filter(x=>!x.directory?.grant);
 const fields=rows.filter(x=>departmentMatch(canonical(x.department),disciplineLabels(topic)));
 console.log(topic,rows.length,fields.length,new Set(rows.map(r=>r.institution)).size,rows.filter(x=>x.directory?.research).length,rows.filter(x=>x.publications.length).length);
}
