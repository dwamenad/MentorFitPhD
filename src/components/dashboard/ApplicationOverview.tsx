import type {Professor} from '../../types';
import {applicationDates,exportCalendar} from '../../lib/application-dates';
import {application,download} from '../../lib/applications';
import {doctoral} from '../../lib/relevance';

export function ApplicationOverview({records,onSelect}:{records:Professor[];onSelect:(name:string)=>void}) {
  if(!records.length)return null;
  const groups=new Map<string,Professor[]>();
  for(const p of records){
    const key=p.institution || 'Institution unknown';
    const group=groups.get(key)??[];
    group.push(p);
    groups.set(key,group);
  }
  const now=new Date();
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const reminders=applicationDates(records);
  return <details className="rounded-xl border bg-card px-3 text-sm open:pb-3">
    <summary className="cursor-pointer py-3 font-semibold text-accent">Application overview · {groups.size} {groups.size===1?'institution':'institutions'}{reminders.length>0 && ' · Next date '+reminders[0].date}</summary>
    <p className="mb-2 text-xs text-muted-foreground">All saved advisors. Add your dates and program links under Manage application.</p>
    {reminders.length>0 && <button className="min-h-11 font-semibold text-accent underline" onClick={()=>download('mentorfit-dates.ics',exportCalendar(records))}>Download dates for my calendar</button>}
    {reminders.length>0 && <ul className="mb-3 divide-y">{reminders.map(({p,date,label})=>
      <li key={p.id+label} className="flex flex-wrap items-center gap-x-3">
        <time dateTime={date}>{date}</time>
        {date<=today && <strong>{date===today?'Today':'Past due'}</strong>}
        <button className="min-h-11 text-left font-semibold text-accent underline" onClick={()=>onSelect(p.fullName)}>{label} · {p.fullName}</button>
      </li>)}</ul>}
    {[...groups].map(([school,people])=>{
      const programs=[...new Set(people.map(p=>(application(p).program??'').trim()).filter(url=>/^https:\/\//i.test(url)))];
      return <div key={school} className="border-t py-2">
        <p className="font-semibold">{school}</p>
        <p className="text-xs text-muted-foreground">{people.length} saved · {people.filter(doctoral).length} with documented doctoral roles</p>
        <div className="flex flex-wrap gap-x-4">{people.map(p=><button key={p.id} className="min-h-11 text-left text-accent underline" onClick={()=>onSelect(p.fullName)}>{p.fullName} · {application(p).stage}</button>)}</div>
        {programs.map(url=><a key={url} className="block break-all py-2 underline" href={url} target="_blank" rel="noreferrer">{url}</a>)}
      </div>
    })}
  </details>
}
