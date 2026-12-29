import {academicSubject,identityIssue,nameVariant} from '../lib/faculty-identity.js';
import type {IndexFilters} from '@/lib/index-filters';
import {useImperativeHandle} from 'react';
import { campusAndField, topicAlias } from '@/lib/search-focus';
import { DirectoryWorkspace } from "./AdvisorActions";
import { useContext, useEffect, useRef, useState } from 'react';
import { Search, ArrowUp, LoaderCircle } from 'lucide-react';
import { searchFaculty } from '@/lib/api';
import { countries, pageSize, type Supervisor } from '@/lib/faculty-index';
import { personKey } from '@/lib/appointments';
import type { AdvisorAction } from './FacultyDirectory';
import { Button } from './ui/button';

export type DirectoryControls={apply:(filters?:IndexFilters,reset?:boolean)=>void};
type Props={
  indexFilters?:IndexFilters; controls?:React.Ref<DirectoryControls>;
  value:string; setValue:(value:string)=>void; onTopic:(value:string)=>void;
  children?: React.ReactNode; validationError?: string;
  directoryQuery?:string; directoryMore?:boolean; directoryOffset?:number; doctoral?:boolean; country?:string; onAdvisor?:AdvisorAction; disabled?:boolean; landing?:boolean;
};

export function DiscoverySearch({indexFilters,controls,directoryQuery,directoryMore,directoryOffset=0,doctoral=false,value,setValue,onTopic,country='',onAdvisor,disabled,landing,children,validationError}:Props) {
  const workspace=useContext(DirectoryWorkspace);
  const [rows,setRows]=useState<Supervisor[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [offset,setOffset]=useState(0);
  const [more,setMore]=useState(false);
  const [focused,setFocused]=useState(false);
  const last=useRef('');
  const term=value.trim();
  const key=JSON.stringify([country,term,offset,doctoral,indexFilters]);
  const isUrl=/^[a-z][a-z0-9+.-]*:\/\//i.test(term);
  const eligible=!academicSubject(term) && !topicAlias(term) && !isUrl && !!onAdvisor && term.length>=2 && term.length<=120 &&
    term.split(/\s+/).length<=10 && (!country || Object.hasOwn(countries,country));
  useEffect(()=>{
    if (!focused || last.current===key) return;
    setRows([]);setMore(false);setError('');
    if (!eligible || indexFilters?.projects) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const data=await searchFaculty({mode:'suggest',indexFilters,country,query:term,institution:'',historical:false,doctoral,offset},controller.signal);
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
    try {await onAdvisor(person,action);if(action!=='View profile')return;setRows([]);last.current='';setFocused(false)}
    catch {setError('Could not open that profile. Try again.')}
    finally {setBusy(false)}
  }
  const pending=useRef<AbortController | null>(null);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
  async function submit(){
    if (busy || disabled) return;
    if (isUrl && workspace.openUrl) {
      setBusy(true);setFocused(false);setError('');
      try {
        const parsed=new URL(term);
        if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
          setError('Enter a public HTTP or HTTPS profile URL.');return;
        }
        parsed.hash='';
        await workspace.openUrl(parsed.href);
      }
      catch (err) {setError(err instanceof Error ? err.message : 'Could not read this public profile.')}
      finally {setBusy(false)}
      return;
    }
    if (eligible) {
      const request=new AbortController();
      pending.current=request;
      const timeout=setTimeout(()=>request.abort(),4000);
      setBusy(true);
      setError('');
      setFocused(false);
      try {
        const data=await searchFaculty({mode:'suggest',indexFilters,country,query:term,institution:'',historical:false,doctoral,offset:0},request.signal);
        const matches=data.records.filter((p):p is Supervisor=>'confirmed' in p);
        const exact=matches.filter(r=>personKey(r.name)===personKey(term) || r.candidate?.id==='openalex-'+term.toLowerCase());
        const variants=matches.some(r=>nameVariant(personKey(term),personKey(r.name)));
        if (!variants && exact.length===1 && !exact[0].grant && !identityIssue(exact[0].name,exact[0].profileUrl,exact[0].institution,exact[0].field)) return await choose(exact[0],'View profile');
        if (matches.length && (variants || /^(?:university|college|department|school|université|institute) of | (?:university|college|institute)$/i.test(term) ||
            matches.some(p=>campusAndField(term,p.institution,p.field) || (' '+personKey(p.name)+' ').includes(' '+personKey(term)+' ') || (' '+personKey(p.institution)+' ').includes(' '+personKey(term)+' ')))) {
          if (workspace.showFaculty) {
            workspace.showFaculty(term,country,doctoral,matches,data.more,0,indexFilters);
            return;
          }
          last.current=JSON.stringify([country,term,0,doctoral,indexFilters]);
          setOffset(0);setFocused(true);setRows(matches);setMore(data.more);
          return;
        }
      } catch {
        // Let the main search report any directory outage.
      } finally {clearTimeout(timeout);setBusy(false)}
      if(pending.current!==request)return;
    }
    setFocused(false);onTopic(term);
  }
  useImperativeHandle(controls,()=>({
    apply:(filters,reset)=>void browse(0,reset?false:doctoral,reset?'':country,filters)
  }));
  async function browse(next:number,only:boolean,region:string,filters?:IndexFilters) {
    if (!directoryQuery || busy || disabled) return;
    const request=new AbortController();
    pending.current?.abort();
    pending.current=request;
    setBusy(true);setError('');setFocused(false);
    try {
      const data=await searchFaculty({mode:'suggest',indexFilters:filters,country:region,query:directoryQuery,institution:'',historical:false,doctoral:only,offset:next},request.signal);
      if(request.signal.aborted)return;
      workspace.showFaculty?.(directoryQuery,region,only,data.records.filter((r):r is Supervisor=>'confirmed' in r),data.more,next,filters);
    } catch {setError('Unable to load faculty. Try again.')}
    finally {setBusy(false)}
  }
  const action = <Button type="button" disabled={disabled||busy} className="min-h-11 bg-accent px-3 sm:px-5 text-accent-foreground" onClick={submit}>{landing?<><span className="sr-only">Find advisors</span>{busy?<LoaderCircle className="animate-spin"/>:<ArrowUp/>}</>:'Search'}</Button>;
  return <div className="@container min-w-0 [overflow-wrap:anywhere]" onKeyDown={e=>{if(e.key==='Escape')setFocused(false)}}>
    <div className="flex items-center gap-2 rounded-xl border border-input bg-card p-1.5 focus-within:ring-2 focus-within:ring-accent">
      <Search aria-hidden className="ml-2 size-4 shrink-0 text-muted-foreground"/>
      <input type="text" disabled={busy||disabled} id={landing?'quick-search-topic':'discover-query'}
        aria-label={landing?undefined:'Search researchers'}
        aria-invalid={validationError ? true : undefined}
        aria-describedby={landing ? (validationError ? 'quick-search-error quick-search-hint' : 'quick-search-hint') : undefined}
        placeholder={landing ? 'Topic, name, or university' : 'Topic, name, institution or profile URL'}
        value={value} maxLength={800} autoComplete="off" onFocus={()=>setFocused(landing===true)}
        onChange={e=>{last.current='';setRows([]);setMore(false);setError('');setValue(e.target.value);setOffset(0);setFocused(true)}}
        onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing){e.preventDefault();submit()}}}
        className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none"/>
      {!landing && action}
    </div>
    {directoryQuery && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
      <button type="button" className="min-h-11 rounded-lg border px-3 aria-pressed:bg-accent aria-pressed:text-accent-foreground" aria-pressed={doctoral} disabled={busy} onClick={()=>browse(0,!doctoral,country,indexFilters)}>Doctoral advisors</button>
      <select className="min-h-11 rounded-lg border bg-card px-2" aria-label="Country" disabled={busy} value={country} onChange={e=>browse(0,doctoral,e.target.value,indexFilters)}>
        <option value="">All countries</option>
        {Object.entries(countries).map(([code,label])=><option key={code} value={code}>{label}</option>)}
      </select>
      {directoryOffset>0 && <button type="button" disabled={busy} onClick={()=>browse(directoryOffset-pageSize,doctoral,country,indexFilters)}>Previous matches</button>}
      {directoryMore && <button type="button" disabled={busy} onClick={()=>browse(directoryOffset+pageSize,doctoral,country,indexFilters)}>More matches</button>}
      <button type="button" className="min-h-11 text-accent underline" onClick={()=>onTopic(directoryQuery)}>Search directory topics instead</button>
    </div>}
    {validationError && <p id="quick-search-error" role="alert" className="mt-2 text-sm font-medium text-destructive">{validationError}</p>}
    {landing && <div className="filter-bar">
      {children}
      {action}
    </div>}

    {error && <p role="alert" className="py-2 text-sm">{error} {!isUrl && <button type="button" className="underline" onClick={()=>{setError('');setFocused(false);onTopic(term)}}>Search directory topics</button>}</p>}
    {focused && (rows.length>0 || offset>0) && <section aria-label="Matching faculty" className="mt-1 rounded-xl border bg-card p-2 text-sm">
      <button type="button" className="min-h-10 text-left font-semibold text-accent underline" onClick={()=>{setFocused(false);onTopic(term)}}>Search directory topics for “{term}”</button>
      <ul className="divide-y">{rows.map((row,i)=><li key={row.name+row.institution+i} className="flex flex-wrap items-center gap-2 py-2">
        <button type="button" disabled={busy} onClick={()=>choose(row,'View profile')} className="min-w-40 flex-1 text-left hover:underline">
          <strong className="block">{row.name}</strong>{row.institution} · {row.field}
        </button>
        {['Save','Compare'].map(action=>{
          const id=row.candidate?.id ?? workspace.professors.find(p=>p.directory?.name===row.name && p.directory.institution===row.institution)?.id;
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
    {busy && <p role="status">Opening profile…</p>}
  </div>
}
