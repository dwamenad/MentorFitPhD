import {createContext,useContext,useState} from 'react';
import type {Professor} from '@/types';
import type {Supervisor} from '@/lib/faculty-index';
import type {AdvisorAction} from './FacultyDirectory';
import {Button} from './ui/button';

export const DirectoryWorkspace=createContext<{
  showFaculty?:(query:string,country:string,doctoral:boolean,rows:Supervisor[],more:boolean,offset:number,filters?:import('@/types').StudentProfile['indexFilters'])=>void;
  openUrl?:(url:string)=>Promise<void>;
  selecting:boolean; professors:Professor[]; shortlistIds:string[]; comparisonIds:string[];
}>({selecting:false,professors:[],shortlistIds:[],comparisonIds:[]});

export function AdvisorActions({person,onAdvisor}:{person:Supervisor;onAdvisor:AdvisorAction}) {
  const workspace=useContext(DirectoryWorkspace);
  const record=workspace.professors.find(p=>p.directory?.name===person.name && p.directory.institution===person.institution);
  const saved=record && workspace.shortlistIds.includes(record.id);
  const comparing=record && workspace.comparisonIds.includes(record.id);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  return <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label={person.name}>
    {['View profile','Save','Compare'].map(action=>{
      const label=action==='Save' && saved?'Saved':action==='Compare' && comparing?'Comparing':action;
      return <Button variant="outline" key={action} disabled={workspace.selecting || busy || action!==label}
        onClick={async()=>{
          setBusy(true);
          setFailed(false);
          try {await onAdvisor(person,action)} catch {setFailed(true)} finally {setBusy(false)}
        }}>{label}</Button>
    })}
    <span aria-live="polite" className={busy?"text-xs self-center":"sr-only"}>{busy?'Checking publication records…':[saved && 'Saved',comparing && 'Added to comparison'].filter(Boolean).join(', ')}</span>
    {failed && <span role="alert">Could not evaluate this listing. Try again.</span>}
  </div>
}
