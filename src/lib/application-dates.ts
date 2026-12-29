import type { Professor } from '../types';
import { application } from './applications';

export function applicationDates(records:Professor[]) {
  return records.flatMap(p=>{
    const plan=application(p);
    if(['Declined','Withdrawn'].includes(plan.stage))return [];
    const events=[{label:'Follow up',date:plan.followUp}];
    if(!['Submitted','Interviewed','Offer'].includes(plan.stage))events.push({label:'Apply',date:plan.deadline});
    return events.flatMap(({label,date})=>date && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)?[{label,date,p}]:[]);
  }).sort((a,b)=>a.date.localeCompare(b.date));
}

// Fold calendar lines at UTF-8 boundaries. Include only the name, action and
// local calendar date. Private notes, contact history and links stay in the app.
function fold(line:string) {
  const encoder=new TextEncoder();
  let result='',bytes=0;
  for(const char of line){
    const size=encoder.encode(char).length;
    if(bytes+size>75){result+='\r\n ';bytes=1}
    result+=char;
    bytes+=size;
  }
  return result;
}
export function exportCalendar(records:Professor[],now=new Date()){
  const stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,'');
  const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MentorFit//Application dates//EN'];
  for(const {label,date,p} of applicationDates(records)){
    const name=p.fullName.replace(/[\r\n]+/g,' ').replace(/[\\;,]/g,c=>'\\'+c);
    rows.push('BEGIN:VEVENT','UID:'+encodeURIComponent(p.id)+'-'+label.replace(' ','-')+'@mentorfit.local',
      'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'SUMMARY:'+label+' — '+name,'END:VEVENT');
  }
  return [...rows,'END:VCALENDAR',''].map(fold).join('\r\n');
}
