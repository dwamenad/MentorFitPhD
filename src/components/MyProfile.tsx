import { SUPPORTED_COUNTRIES } from '@/lib/countries';
import { ANY_DISCIPLINE, TARGET_DISCIPLINES } from '@/lib/profile-config';
import type { StudentProfile } from '@/types';
import { ResearchProfiles } from './ResearchProfiles';
import { Button } from './ui/button';

const input='mt-1 block w-full rounded-lg border bg-background px-3 py-2.5 font-normal text-foreground';
const list=(text:string)=>[...new Set(text.split(',').map(t=>t.trim()).filter(Boolean))];
export type ProfileDraft = { profile: StudentProfile; methods: string; tags: string };
export function MyProfile({profile,storageKey,onSave,onCancel,edits,onEdit}:{profile:StudentProfile;storageKey:string;
  edits?:ProfileDraft; onEdit:(draft:ProfileDraft)=>void;
  onSave:(p:StudentProfile)=>void;onCancel:()=>void}) {
  const {profile:draft,methods,tags}=edits ?? {
    profile, methods:profile.methods.join(', '), tags:profile.interestTags?.join(', ') || '',
  };
  const patch=(values:Partial<StudentProfile>)=>onEdit({profile:{...draft,...values},methods,tags});
  return <div className="mx-auto max-w-2xl space-y-4">
    <h1 className="font-serif text-3xl font-semibold">Research brief</h1>
    <p className="text-sm text-muted-foreground">Research interests are required. All other fields are optional. Keep personal details out of search terms.</p>
    {edits && <p className="text-sm font-medium text-accent">Unsaved changes stay here while you switch tabs. Save before reloading.</p>}
    <form className="mf-panel grid min-w-0 grid-cols-1 gap-4 rounded-xl p-4 text-sm font-medium sm:p-6" onSubmit={e=>{
      e.preventDefault();
      if (!draft.researchInterests.trim()) return;
      onSave({...draft,field:draft.field.trim()||ANY_DISCIPLINE,researchInterests:draft.researchInterests.trim(),name:draft.name.trim() || 'Guest researcher',
        browseOnly:false,methods:list(methods),interestTags:list(tags),primaryTopic:draft.primaryTopic?.trim() || undefined});
    }}>
      <label>Research interests<textarea className={input} required rows={3} maxLength={800} value={draft.researchInterests} onChange={e=>patch({researchInterests:e.target.value})}/></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Priority topic<input className={input} value={draft.primaryTopic??''} onChange={e=>patch({primaryTopic:e.target.value})} placeholder="Optional exact focus"/></label>
        <label>Methods<input className={input} value={methods} onChange={e=>onEdit({profile:draft,methods:e.target.value,tags})} placeholder="fMRI, interviews"/></label>
        <label>Discipline<input list="disciplines" className={input} value={draft.field} onChange={e=>patch({field:e.target.value})}/></label>
        <datalist id="disciplines">{TARGET_DISCIPLINES.map(field=><option key={field} value={field}/>)}</datalist>
        <label>Related topics<input className={input} value={tags} onChange={e=>onEdit({profile:draft,methods,tags:e.target.value})} placeholder="Separate with commas"/></label>
        <label>Entry term<input className={input} value={draft.entryTerm??''} onChange={e=>patch({entryTerm:e.target.value})}/></label>
        <label>Entry year<input type="number" min={2000} max={2200} className={input} value={draft.entryYear??''} onChange={e=>patch({entryYear:Number(e.target.value)||undefined})}/></label>
      </div>
      <fieldset><legend>Countries · leave empty for all</legend><div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {SUPPORTED_COUNTRIES.map(({code,label})=><label key={code} className="flex min-h-11 items-center rounded-lg px-2 has-checked:bg-accent/10 gap-2"><input type="checkbox"
          checked={draft.preferredCountries.includes(code)} onChange={e=>patch({preferredCountries:e.target.checked?[...draft.preferredCountries,code]:draft.preferredCountries.filter(c=>c!==code)})}/>{label}</label>)}
      </div></fieldset>
      <label>Display name<input className={input} placeholder="Alex Chen" value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!draft.researchInterests.trim()}>Save and search</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel editing</Button></div>
    </form>
    <ResearchProfiles profile={profile} storageKey={storageKey} disabled={!!edits} onRun={onSave}/>
  </div>;
}
