import {indexFilters} from '@/lib/index-filters';
import {useState} from 'react';
import {toast} from 'sonner';
import type {StudentProfile} from '../../types';
import {isSupportedCountryCode} from '../../lib/countries';

type Query=Pick<StudentProfile,'researchInterests'|'primaryTopic'|'preferredCountries'|'methods'|'doctoralOnly'|'field'|'interestTags'|'indexFilters'>;
function read(key:string):Query[]{
  try{
    const list=JSON.parse(localStorage.getItem(key)??'[]');
    const strings=(v:unknown)=>Array.isArray(v) && v.every(s=>typeof s==='string');
    return Array.isArray(list)?list.filter(q=>typeof q?.researchInterests==='string' && q.researchInterests.trim() &&
      typeof q.field==='string' && (!q.primaryTopic || typeof q.primaryTopic==='string') &&
      Array.isArray(q.preferredCountries) && q.preferredCountries.every(isSupportedCountryCode) &&
      strings(q.methods) && strings(q.interestTags) && typeof q.doctoralOnly==='boolean').slice(0,20):[];
  }catch{return []}
}
export function SavedSearches({storageKey,profile,onRun,disabled}:{storageKey:string;profile:StudentProfile;onRun:(query:Query)=>void;disabled:boolean}){
  const [items,setItems]=useState(()=>read(storageKey));
  const {researchInterests,primaryTopic,preferredCountries,methods,field}=profile;
  const current:Query={indexFilters:indexFilters(profile.indexFilters),researchInterests,primaryTopic,preferredCountries,methods,field,doctoralOnly:!!profile.doctoralOnly,interestTags:profile.interestTags??[]};
  const saved=items.some(q=>JSON.stringify(q)===JSON.stringify(current));
  function update(next:Query[]){
    try{
      if(next.length>20)return toast.info('Remove a saved search before adding another.');
      localStorage.setItem(storageKey,JSON.stringify(next));
      setItems(next);
    }catch{toast.error('Could not save changes in this browser.')}
  }
  return <details className="text-sm">
    <summary className="cursor-pointer py-2 font-medium text-accent">Saved searches ({items.length})</summary>
    <div className="rounded-xl border bg-card px-3 py-2">
      <p className="text-xs text-muted-foreground">Saved on this browser only. Resetting your workspace clears these searches.</p>
      {!profile.directoryQuery && !profile.browseOnly && researchInterests.trim() &&
        <button disabled={disabled||saved} className="min-h-11 font-semibold text-accent" onClick={()=>update([current,...items])}>{saved?'Current search saved':'Save current search'}</button>}
      {items.map((item,i)=><div className="flex items-center justify-between gap-3 border-t" key={i}>
        <button disabled={disabled} className="min-h-11 min-w-0 break-words py-2 text-left" onClick={()=>onRun({
          indexFilters:indexFilters(item.indexFilters),researchInterests:item.researchInterests,primaryTopic:item.primaryTopic,field:item.field,
          methods:item.methods,preferredCountries:item.preferredCountries,interestTags:item.interestTags,doctoralOnly:item.doctoralOnly
        })}>
          <span className="font-semibold text-accent">{item.researchInterests}</span>
          <span className="block text-xs">{[item.preferredCountries.join(', ')||'All countries',...item.methods,...Object.values(indexFilters(item.indexFilters)??{}).map(x=>x===true?'Projects':x),item.doctoralOnly?'Doctoral advisors':''].filter(Boolean).join(' · ')}</span>
        </button>
        <button className="min-h-11 text-xs underline" aria-label={'Remove saved search '+item.researchInterests} onClick={()=>update(items.filter(q=>q!==item))}>Remove</button>
      </div>)}
    </div>
  </details>
}
