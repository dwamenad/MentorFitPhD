import { DirectoryWorkspace } from "./AdvisorActions";
import { useContext, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { searchFaculty } from '@/lib/api';
import { countries, pageSize, type Supervisor } from '@/lib/faculty-index';
import { personKey } from '@/lib/appointments';
import type { AdvisorAction } from './FacultyDirectory';
import { Button } from './ui/button';

type Props={
  value:string; setValue:(value:string)=>void; onTopic:(value:string)=>void;
  children?: React.ReactNode; validationError?: string;
  country?:string; onAdvisor?:AdvisorAction; disabled?:boolean; landing?:boolean;
};

export function DiscoverySearch({value,setValue,onTopic,country='',onAdvisor,disabled,landing,children,validationError}:Props) {
  const workspace=useContext(DirectoryWorkspace);
  const [rows,setRows]=useState<Supervisor[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [offset,setOffset]=useState(0);
  const [more,setMore]=useState(false);
  const [focused,setFocused]=useState(false);
  const last=useRef('');
  const term=value.trim();
  const key=JSON.stringify([country,term,offset]);
  const eligible=!!onAdvisor && term.length>=2 && term.length<=120 &&
    term.split(/\s+/).length<=10 && (!country || Object.hasOwn(countries,country));
  useEffect(()=>{
    if (!focused || last.current===key) return;
    setRows([]);setMore(false);setError('');
    if (!eligible) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const data=await searchFaculty({mode:'suggest',country,query:term,institution:'',historical:false,doctoral:false,offset},controller.signal);
        if (!controller.signal.aborted) {
          last.current=key;
          setRows(data.records.filter((p):p is Supervisor=>'confirmed' in p));
          setMore(data.more);
        }
      } catch {if(!controller.signal.aborted)setError('Faculty suggestions unavailable. Topic search is still available.')}
    },320);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[key,term,eligible,focused,country,offset]);
  async function choose(person:Supervisor,action:string) {
    if(!onAdvisor || busy)return;
    setBusy(true);
    try {await onAdvisor(person,action);if(action!=='View profile')return;setValue('');setRows([]);last.current='';setFocused(false)}
    catch {setError('Could not open that profile. Try again.')}
    finally {setBusy(false)}
  }
  async function submit(){
    if (busy || disabled) return;
    if (eligible) {
      setBusy(true);
      setError('');
      setFocused(false);
      try {
        const data=await searchFaculty({mode:'suggest',country,query:term,institution:'',historical:false,doctoral:false,offset:0},new AbortController().signal);
        const matches=data.records.filter((p):p is Supervisor=>'confirmed' in p);
        const exact=matches.filter(r=>personKey(r.name)===personKey(term));
        if (exact.length===1) return await choose(exact[0],'View profile');
        if (matches.length) {
          last.current=JSON.stringify([country,term,0]);
          setOffset(0);setFocused(true);setRows(matches);setMore(data.more);
          return;
        }
      } catch {
        setError('Faculty lookup unavailable. Retry or search publications.');
        return;
      } finally {setBusy(false)}
    }
    setFocused(false);onTopic(term);
  }
  const action = <Button type="button" disabled={disabled||busy} className="min-h-11 bg-accent px-3 sm:px-5 text-accent-foreground" onClick={submit}>{landing?'Find advisors':'Search'}</Button>;
  return <div className="@container min-w-0 [overflow-wrap:anywhere]" onKeyDown={e=>{if(e.key==='Escape')setFocused(false)}}>
    <div className="flex items-center gap-2 rounded-xl border border-input bg-card p-1.5 focus-within:ring-2 focus-within:ring-accent">
      <Search aria-hidden className="ml-2 size-4 shrink-0 text-muted-foreground"/>
      <input type="text" disabled={busy||disabled} id={landing?'quick-search-topic':'discover-query'}
        aria-label={landing?'Topic, professor, university or department':'Search researchers'}
        aria-invalid={validationError ? true : undefined}
        aria-describedby={landing ? (validationError ? 'quick-search-error quick-search-hint' : 'quick-search-hint') : undefined}
        placeholder={landing ? 'e.g. social cognition' : 'Topic or name'}
        value={value} maxLength={800} autoComplete="off" onFocus={()=>setFocused(true)}
        onChange={e=>{last.current='';setRows([]);setMore(false);setError('');setValue(e.target.value);setOffset(0);setFocused(true)}}
        onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing){e.preventDefault();submit()}}}
        className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none"/>
      {!landing && action}
    </div>
    {validationError && <p id="quick-search-error" role="alert" className="mt-2 text-sm font-medium text-destructive">{validationError}</p>}
    {landing && <div className="mt-3 flex flex-col gap-3 @sm:flex-row @sm:items-end">
      {children}
      {action}
    </div>}
    {!landing && term && <p className="mt-1 text-xs text-muted-foreground">Typing filters current results. Press Search to look up faculty or search publications.</p>}
    {error && <p role="alert" className="py-2 text-sm">{error} <button type="button" className="underline" onClick={()=>{setError('');setFocused(false);onTopic(term)}}>Search publications</button></p>}
    {focused && (rows.length>0 || offset>0) && <section aria-label="Matching faculty" className="mt-1 rounded-xl border bg-card p-2 text-sm">
      <button type="button" className="min-h-10 text-left font-semibold text-accent underline" onClick={()=>{setFocused(false);onTopic(term)}}>Search publications for “{term}”</button>
      <ul className="max-h-80 divide-y overflow-auto">{rows.map((row,i)=><li key={row.name+row.institution+i} className="flex flex-wrap items-center gap-2 py-2">
        <button type="button" disabled={busy} onClick={()=>choose(row,'View profile')} className="min-w-40 flex-1 text-left hover:underline">
          <strong className="block">{row.name}</strong>{row.institution} · {row.field}
        </button>
        {['Save','Compare'].map(action=>{
          const id=workspace.professors.find(p=>p.directory?.name===row.name && p.directory.institution===row.institution)?.id;
          const selected=id && (action==='Save'?workspace.shortlistIds:workspace.comparisonIds).includes(id);
          return <button type="button" disabled={workspace.selecting || busy || !!selected} key={action} onClick={()=>choose(row,action)}
            className="min-h-10 px-1 text-xs font-semibold text-accent">{selected?(action==='Save'?'Saved':'Comparing'):action}</button>
        })}
      </li>)}</ul>
      <div className="flex justify-between">
        {offset>0 && <button type="button" onClick={()=>setOffset(offset-pageSize)}>Previous matches</button>}
        {more && <button type="button" onClick={()=>setOffset(offset+pageSize)}>More matches</button>}
        <button type="button" onClick={()=>setFocused(false)}>Dismiss</button>
      </div>
    </section>}
    {busy && <p role="status">Checking publications…</p>}
  </div>
}
