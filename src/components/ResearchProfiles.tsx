import { useState } from 'react';
import { toast } from 'sonner';
import type { StudentProfile } from '@/types';
import { readStored } from '@/lib/persistence';

export function ResearchProfiles({profile,storageKey,onRun,disabled}:{
  profile:StudentProfile; storageKey:string; onRun:(p:StudentProfile)=>void; disabled:boolean;
}) {
  const [saved,setSaved]=useState(()=>readStored<StudentProfile[]>(storageKey,[]));
  function persist(rows:StudentProfile[]) {
    try { localStorage.setItem(storageKey,JSON.stringify(rows)); setSaved(rows); }
    catch { toast.error('Could not save research profiles on this device.'); }
  }
  return <details className="rounded-xl border bg-card px-4 py-1 text-sm">
    <summary className="cursor-pointer py-2 text-accent font-semibold">Research profiles ({saved.length})</summary>
    <p className="mb-2 text-muted-foreground">Saved on this device. Searches share your shortlist and application notes.</p>
    <button className="min-h-10 font-semibold text-accent" disabled={disabled || !profile.researchInterests.trim() || saved.some(p=>JSON.stringify(p)===JSON.stringify(profile))}
      onClick={()=>persist([...saved,profile])}>Save current profile</button>
    {saved.map((p,i)=><div key={i} className="flex items-center gap-3 border-t py-2">
      <button disabled={disabled} className="min-w-0 flex-1 text-left underline [overflow-wrap:anywhere]" onClick={()=>onRun(p)}>
        {p.researchInterests} · {[p.primaryTopic,p.field,...p.methods,...(p.preferredCountries || []),p.entryTerm,p.entryYear].filter(Boolean).join(' · ')}
      </button>
      <button className="min-h-10" onClick={()=>persist(saved.filter((_,j)=>j!==i))}>Forget</button>
    </div>)}
  </details>;
}
