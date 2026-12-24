import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CircleCheck, Landmark, Search, Users } from 'lucide-react';
import { searchFaculty } from '@/lib/api';
import { capesSource, latestYear, pageSize, countries, type FacultyPage, type School } from '@/lib/faculty-index';
import { Button } from './ui/button';
import { Input } from './ui/input';

const empty = { grants:false, query:'', institution:'', historical:false, doctoral:false, offset:0 };
const count = (n:number) => n.toLocaleString('en-US');
const link = 'inline-flex min-h-10 items-center gap-1 font-semibold text-accent underline-offset-4 hover:underline';
const tab = 'flex items-center gap-2 border-b-2 border-transparent px-2 py-3 font-semibold text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-accent aria-pressed:text-accent';
const check = 'flex min-h-9 items-center gap-2 text-sm [&_input]:size-4 [&_input]:shrink-0 [&_input]:accent-current';

export type AdvisorAction = (person:import('@/lib/faculty-index').Supervisor, action:string)=>Promise<void>;
export function SearchOptions({brazilIndex,onAdvisor,preferredCountry}:{brazilIndex?:boolean;onAdvisor:AdvisorAction;preferredCountry?:string}) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  return <div className="min-w-0" onKeyDown={e=>{
    if(e.key==='Escape' && open){setOpen(false);trigger.current?.focus()}
  }}>
    <button ref={trigger} type="button" aria-expanded={open} onClick={()=>setOpen(!open)}
      className="min-h-10 text-sm font-medium text-accent hover:underline">Browse faculty directory <span aria-hidden="true">{open ? "−" : "+"}</span></button>
    {open && <section aria-label="Faculty directory" className="rounded-xl border bg-card text-sm">
      <Directory preferredCountry={preferredCountry} onAdvisor={async(p,a)=>{await onAdvisor(p,a);setOpen(false)}} brazilIndex={brazilIndex}/>
    </section>}
  </div>
}

function Directory({brazilIndex,onAdvisor,preferredCountry}:{brazilIndex?:boolean;onAdvisor:AdvisorAction;preferredCountry?:string}) {
    const [country,setCountry] = useState(preferredCountry && Object.hasOwn(countries,preferredCountry) ? preferredCountry : 'US');
    const [schools,setSchools] = useState(false);
    const [selected,setSelected] = useState<School>();
    const previous = useRef(empty);
    function switchView(next:boolean) {
      previous.current=empty;
      setSelected(undefined);
      setSchools(next);
    }
    return <>
      <div className="border-b px-4 pt-4 sm:px-7 sm:pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl">Filter faculty listings</h2>
          <select aria-label="Country" className="h-10 rounded-lg border bg-background px-3 font-medium" value={country}
            onChange={e=>{ setCountry(e.target.value); switchView(false); }}>
            {Object.entries(countries).map(([code,name])=><option key={code} value={code}>{name}</option>)}
            {brazilIndex && <option value="BR">Brazil</option>}
          </select>
        </div>
        {preferredCountry==='FR' && <p className="mt-2 text-sm">France is available for publication searches only. This directory starts with the United States.</p>}
        <p className="my-2 text-sm text-muted-foreground">
          {country==='BR' ? 'Historical CAPES appointments through 2024. Confirm current roles with the institution.'
            : schools && !selected ? 'Search US research doctorate institutions. A school may have no indexed faculty yet.'
            : 'Doctoral mentors appear first.'}
        </p>
        {country==='US' && (selected ?
          <button className="flex min-h-11 items-center gap-2 text-left font-semibold text-accent" onClick={()=>setSelected(undefined)}>
            <ArrowLeft className="size-4 shrink-0"/> Back to US institutions
          </button> :
          <div className="flex gap-4">
            <button className={tab} aria-pressed={!schools} onClick={()=>switchView(false)}><Users className="size-4"/>Faculty</button>
            <button className={tab} aria-label="Browse US doctoral institutions" aria-pressed={schools} onClick={()=>switchView(true)}><Landmark className="size-4"/>US institutions</button>
          </div>)}
      </div>
      <DirectorySearch onAdvisor={onAdvisor} key={country+(selected?.id ?? String(schools))} country={country} schools={schools && !selected}
        selected={selected} initial={selected ? {...empty,grants:Boolean(selected.leads)} : previous.current}
        onSelect={(school,search)=>{previous.current=search;setSelected(school);}} />
    </>;
}

function DirectorySearch({country, schools, selected, initial, onSelect,onAdvisor}: {
  onAdvisor:AdvisorAction;
  country:string; schools:boolean; selected?:School; initial:typeof empty; onSelect:(school:School,search:typeof empty)=>void;
}) {
  const [evaluating,setEvaluating]=useState('');
  const [failure,setFailure]=useState('');
  const brazil = country === 'BR';
  const [fields,setFields] = useState(initial);
  const [submitted,setSubmitted] = useState(initial);
  const [data,setData] = useState<FacultyPage>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const status = useRef<HTMLDivElement>(null);
  const current = useRef<AbortController | null>(null);
  const results = useRef<HTMLDivElement>(null);

  async function run(input:typeof empty, focus=true) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError('');
    setData(undefined);
    setSubmitted(input);
    try {
      const found = await searchFaculty({...input,country,mode:schools?'schools':'people',unit:selected?.id},controller.signal);
      if (!controller.signal.aborted) setData(found);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Search unavailable.');
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        if (focus) {
          status.current?.focus({preventScroll:true});
          if (results.current && status.current) results.current.scrollTop = status.current.offsetTop;
        }
      }
    }
  }
  // The parent keys this view by country, mode and institution.
  useEffect(()=>{
    if (!brazil) void run(initial,false);
    return ()=>current.current?.abort();
  },[]);

  const reset = {...empty};
  const hasFilters = fields.query || fields.institution || fields.doctoral || fields.grants || fields.historical;
  const total = data?.total;
  return <div className="relative min-h-0 overflow-y-auto overscroll-contain" ref={results}>
    <form className="space-y-2 bg-muted/25 px-4 py-4 sm:px-7" onSubmit={e=>{e.preventDefault();void run({...fields,offset:0});}}>
      {selected && <h3 className="font-serif text-xl">{selected.name}</h3>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 space-y-1 font-medium">{schools ? 'Doctoral field' : 'Name or field / department'}{brazil && ' in Portuguese'}
          <Input className="h-11 bg-background" maxLength={80} placeholder={brazil?'Psicologia':schools?'e.g. Computer science':'e.g. Psychology'} value={fields.query} onChange={e=>setFields({...fields,query:e.target.value})}/>
        </label>
        {!selected && <label className="min-w-0 flex-1 space-y-1 font-medium">{schools ? 'Institution, city, state code or IPEDS ID' : 'University or acronym'}
          <Input className="h-11 bg-background" maxLength={40} placeholder={brazil?'USP':schools?'e.g. Durham or NC':'All universities'} value={fields.institution} onChange={e=>setFields({...fields,institution:e.target.value})}/>
        </label>}
        <Button type="submit" className="h-11 px-4" disabled={busy || brazil && !fields.query.trim() && !fields.institution.trim()}>
          <Search/>{schools ? 'Search institutions' : 'Search faculty'}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className={check}><input type="checkbox" checked={fields.doctoral} onChange={e=>setFields({...fields,doctoral:e.target.checked,grants:false})}/>
          {brazil?'Doctoral programs only':schools?'Only schools with reviewed doctoral mentors':'Only named PhD supervisors or eligible doctoral mentors'}
        </label>
        {country==='US' && !schools && !fields.doctoral && <label className={check}>
          <input type="checkbox" checked={fields.grants} onChange={e=>setFields({...fields,grants:e.target.checked})}/>Include NSF CAREER investigators
        </label>}
        {brazil && <label className={check}><input type="checkbox" checked={fields.historical} onChange={e=>setFields({...fields,historical:e.target.checked})}/>Include people last listed before {latestYear} (back to 2019)</label>}
        {hasFilters && <button type="button" className="min-h-9 font-semibold text-accent hover:underline" onClick={()=>{
          setFields(reset);
          if (!brazil) void run(reset,false);
          else {current.current?.abort();setBusy(false);setData(undefined);setError('');}
        }}>Clear filters</button>}
      </div>
      {fields.grants && <p className="text-xs text-muted-foreground">An NSF award alone cannot verify a faculty appointment or supervision.</p>}
    </form>
    <div ref={status} tabIndex={-1} role="status" className="flex flex-wrap justify-between gap-1 border-y bg-secondary/50 px-4 py-3 text-sm sm:px-7">
      {busy ? 'Searching…' : error || (!data ? 'Enter at least three letters. Accents are optional.' : !data.records.length ?
        'No matches. Try fewer terms or clear the filters.' : <>
          <strong>{submitted.offset+1}–{submitted.offset+data.records.length}{total!==undefined && ' of '+count(total)} {schools?'matching institutions':'results'}</strong>
          <span className="text-muted-foreground">{schools ? 'IPEDS · 2024'
            : brazil ? count(submitted.historical?data.profiles:data.latest)+' CAPES profiles before filters'
            : count(data.confirmed??0)+' with doctoral evidence · '+(selected?'Selected school':countries[country as keyof typeof countries])}</span>
        </>)}
    </div>
    <div className="divide-y">
    {data?.records.map((person,i)=>'id' in person ? <article key={person.id} className="space-y-1 px-4 py-5 sm:px-7 [overflow-wrap:anywhere]">
      <h3 className="font-serif text-lg">{person.name}</h3>
      <p>{person.city}, {person.state} · IPEDS {person.id}</p>
      {person.faculty2023 !== null && <p>Full-time instructional faculty in 2023 · {person.faculty2023.toLocaleString('en-US')}</p>}
      {person.fields.length > 0 && <details>
        <summary className="cursor-pointer">{person.fields[0]}{person.fields.length>1 && ' and '+(person.fields.length-1)+' other fields'}</summary>
        <p>{person.fields.join(' · ')}</p>
      </details>}
      <p>{person.listed ? person.listed+' indexed faculty · '+person.eligible+' with doctoral role evidence' : 'No reviewed faculty profiles yet.'}</p>
      <div className="flex flex-wrap items-center gap-3">
        {person.leads>0 && <span>{person.leads} NSF investigator leads</span>}
        {(person.listed>0 || person.leads>0) && <Button onClick={()=>onSelect(person,submitted)}>{person.leads ? 'View profiles and leads' : 'View faculty'}</Button>}
        <a className={link} target="_blank" rel="noreferrer" href={'https://nces.ed.gov/collegenavigator/?id='+person.id}>NCES record</a>
        <a className={link} target="_blank" rel="noreferrer"
          href={'https://www.google.com/search?q='+encodeURIComponent('site:'+person.host+' "'+person.name+'" '+submitted.query+' doctoral graduate faculty')}>Search university site</a>
      </div>
    </article> : 'source' in person ? <article key={i} className="flex flex-wrap items-start justify-between gap-3 px-4 py-5 transition-colors hover:bg-muted/30 sm:px-7">
      <div className="min-w-0 flex-[1_1_22rem] space-y-1 [overflow-wrap:anywhere]">
        <h3 className="font-serif text-xl">{person.name}</h3>
        <p className="font-medium">{person.institution}</p>
        <p className="text-muted-foreground">{person.field}</p>
      </div>
      <div className="min-w-0 sm:max-w-[45%] sm:text-right">
        <p className={person.confirmed?'font-semibold text-accent':'font-medium'}>
          {person.confirmed && <CircleCheck aria-hidden="true" className="mr-1 inline size-4"/>}{person.role}
        </p>
        <a className={link} target="_blank" rel="noreferrer" href={person.source}>{person.grant ? 'NSF award' : 'University source'} <ArrowUpRight className="size-4"/></a>
        <span className="ml-2 text-xs text-muted-foreground">Checked {person.checked}</span>
        {!person.grant && <div className="flex flex-wrap gap-2 pt-2">
          {['View profile','Save','Compare'].map(action=><Button variant="outline" key={action} disabled={!!evaluating}
            onClick={async()=>{setEvaluating(person.name);setFailure('');
              try {await onAdvisor(person,action)} catch {setFailure(person.name)} finally {setEvaluating('')}
            }}>{action}</Button>)}
          {evaluating===person.name && <span role="status">Checking publication records…</span>}
          {failure===person.name && <span role="alert">Could not evaluate this listing. Try again.</span>}
        </div>}
      </div>
    </article> : <article className="space-y-1 px-4 py-5 sm:px-7 [overflow-wrap:anywhere]" key={i}>
      <h3 className="font-serif text-lg">{person.name}</h3>
      {person.appointments.map((a,j)=><div key={j}>
        <p className="font-semibold">{a.institution} ({a.acronym})</p>
        <p>{a.program} · {a.role} faculty · {a.doctoral ? 'Doctoral program' : 'Master’s program'}</p>
        <p className="text-muted-foreground">{a.field}</p>
      </div>)}
      <a className="inline-block py-2 text-accent underline" target="_blank" rel="noreferrer" href={capesSource(person.year)}>CAPES · last listed {person.year} · CC BY</a>
    </article>)}
    </div>
    {data && (data.more || submitted.offset>0) && <div className="flex justify-between border-t p-4">
      <Button variant="outline" className="h-11" disabled={!submitted.offset} onClick={()=>void run({...submitted,offset:submitted.offset-pageSize})}>Previous</Button>
      <Button variant="outline" className="h-11" disabled={!data.more} onClick={()=>void run({...submitted,offset:submitted.offset+pageSize})}>Next</Button>
    </div>}
  </div>;
}
