import {useEffect,useState} from 'react';
import {findSupervisors} from '@/lib/api';
import type {Supervisor} from '@/lib/faculty-index';
import type {StudentProfile} from '@/types';
import {AdvisorActions} from './AdvisorActions';
import type {AdvisorAction} from './FacultyDirectory';

export function TopicSupervisors({profile,expanded,onAdvisor}:{profile:StudentProfile;expanded:boolean;onAdvisor:AdvisorAction}) {
  const topic=(profile.primaryTopic || profile.researchInterests).trim().slice(0,240);
  const scope=profile.preferredCountries.join(',');
  const [rows,setRows]=useState<Supervisor[]>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const request=new AbortController();
    setRows(undefined);
    setFailed(false);
    findSupervisors(topic,profile.field.slice(0,100),scope?scope.split(','):[],request.signal)
      .then(data=>{if(!request.signal.aborted)setRows(data.records)})
      .catch(()=>{if(!request.signal.aborted)setFailed(true)});
    return ()=>request.abort();
  },[topic,profile.field,scope,retry]);
  if(failed)return <p role="status">Supervisor listings unavailable. <button className="underline" onClick={()=>setRetry(n=>n+1)}>Retry directory search</button></p>;
  if(!rows)return <p role="status" className="text-sm">Checking doctoral supervision records…</p>;
  if(!rows.length)return <p className="text-sm text-muted-foreground">No matching doctoral listings in the current directory for this search.</p>;
  return <details open={expanded} className="rounded-xl border bg-card px-4 text-sm">
    <summary className="cursor-pointer py-4 font-semibold text-accent">Doctoral supervisors · {rows.length} directory suggestions</summary>
    <p className="pb-3 text-muted-foreground">Universities list these researchers as doctoral supervisors. Check availability and project fit directly. Publication matches appear separately.</p>
    <ul className="divide-y">{rows.map(person=><li key={person.name+person.institution} className="py-4 [overflow-wrap:anywhere]">
      <p className="font-semibold text-accent">{person.connection==='topic'?'Topic overlap':'Related field'} · {person.field}</p>
      <h3 className="mt-1 font-serif text-xl">{person.name}</h3>
      <p>{person.institution} · {person.country}</p>
      <p className="text-muted-foreground">{person.role}</p>
      <a className="inline-flex min-h-10 items-center underline" href={person.source} target="_blank" rel="noreferrer">University source · checked {person.checked}</a>
      <AdvisorActions person={person} onAdvisor={onAdvisor}/>
    </li>)}</ul>
  </details>
}
