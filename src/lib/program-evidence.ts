import type { Supervisor } from './faculty-index.js';

// Only reviewed program rosters may confer privileges. A department label
// beside a campus-wide graduate appointment is not a program roster.
const programs:[RegExp,string][]=[
 [/^www\.grad\.ubc\.ca\/prospective-students\/graduate-degree-programs\/phd-/, ''],
 [/^www\.utas\.edu\.au\/research\/degrees\/available-projects\//,'Tasmania doctoral project'],
 [/^ed261\.u-paris\.fr\/candidatures\//,'ED 261'],
 [/^www\.nottingham\.ac\.uk\/psychology\/study-with-us\/phd-by-research\//,'Psychology'],
 [/^psychology\.clas\.asu\.edu\/admissions\/doctoral-admissions\//,'Psychology'],
 [/^www\.bme\.jhu\.edu\/academics\/graduate\/phd-program\//,'Biomedical Engineering'],
 [/^cs\.nyu\.edu\/dynamic\/people\/faculty\/type\/21\//,'Computer Science'],
 [/^artsci\.tamu\.edu\/psychological-brain-sciences\/academics\/graduate\/phd-program/,'Clinical Psychology'],
 [/^(psychology\.ucdavis\.edu\/graduate\/how-to-apply|dornsife\.usc\.edu\/psyc\/)/,'Psychology'],
 [/^hsc\.wvu\.edu\/research-and-graduate-education\/graduate-education\/phd-programs\//,'Biomedical Sciences'],
 [/^www\.vagelos\.columbia\.edu\/education\/academic-programs\/vagelos-institutes-biomedical-research-/,'VIBRE biomedical research'],
 [/^alliedhealth\.llu\.edu\/academics\/allied-health-studies\/rehabilitation-sciences-phd\//,'Rehabilitation Sciences'],
 [/^www\.bu\.edu\/sargent\/academics\/departments-programs\/health-sciences\/doctor-of-philosophy-phd-/,'Health Sciences'],
 [/^healthsciences\.missouri\.edu\/phd-in-health-and-rehabilitation-science\/faculty-mentors/,'Health and Rehabilitation Science'],
 [/^(arts-sciences\.buffalo\.edu\/psychology\/apply\.graduate-admissions|gallaudet\.edu\/psychology\/ph-d-in-clinical-psychology\/faculty-mentors)/,'Clinical Psychology'],
 [/^www\.gc\.cuny\.edu\/psychology\/training-areas\/health-psychology-and-clinical-science/,'Health Psychology and Clinical Science'],
 [/^hrs\.osu\.edu\/academics\/academic-resources\/office-of-student-services\/ms-and-phd-faculty-advis/,'Health and Rehabilitation Sciences'],
];
export const kingProfile='https://campus.und.edu/directory/index.html/employee/alan.king';
export function programFor(row:Pick<Supervisor,'role'|'source'|'field'|'name'|'institution'>){
  if(!row.source.startsWith('https://') || /emerit|former|retired/i.test(row.role))return;
  if(row.source===kingProfile && row.name==='Alan King' && row.institution==='University of North Dakota')return 'Clinical Psychology';
  if(row.role==='PhD program faculty'){
    if(row.institution==='New York University' && row.field==='Neural Science' &&
      row.source==='https://med.nyu.edu/research/vilcek-institute-graduate-biomedical-sciences/phd-program/phd-neural-science/faculty')return row.field;
    if(row.institution==='Case Western Reserve University' && row.field==='Clinical Psychology' &&
      row.source==='https://psychsciences.case.edu/graduate/clinical-psych/admissions-information/accepting-students/')return row.field;
    return;
  }
  if(!/PhD|ED 261 thesis supervisor/i.test(row.role))return;
  const match=programs.find(([pattern])=>pattern.test(row.source.slice(8)));
  return match ? match[1] || row.field : undefined;
}
