import { useEffect, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { searchFaculty } from '@/lib/api';
import { capesSource, latestYear, pageSize, countries, type FacultyPage, type School } from '@/lib/faculty-index';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';

const empty = { grants:false, query:'', institution:'', historical:false, doctoral:false, offset:0 };

export function FacultyDirectory({brazilIndex}: {brazilIndex?:boolean}) {
  const [country,setCountry] = useState('US');
  const [browse,setBrowse] = useState(false);
  const [selected,setSelected] = useState<School>();
  return <Dialog>
    <DialogTrigger className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent hover:underline">
      <BookOpen className="size-4" /> Browse graduate faculty
    </DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogTitle className="pr-7 text-xl">Graduate faculty directory</DialogTitle>
      <DialogDescription>{country === 'BR'
        ? 'CAPES records show appointments through 2024. Confirm current employment and supervision with the university.'
        : 'University-listed PhD supervisors and eligible mentors appear first. Other listings may cover multiple degrees. Confirm availability and funding directly.'} Results are separate from your rankings.</DialogDescription>
      <label>Country
        <select className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3" value={country} onChange={e=>{setCountry(e.target.value);setBrowse(false);setSelected(undefined);}}>
          {Object.entries(countries).map(([code,name])=><option key={code} value={code}>{name}</option>)}
          {brazilIndex && <option value="BR">Brazil</option>}
        </select>
      </label>
      {country === 'US' && <Button variant="outline" onClick={()=>{
        setBrowse(!browse || Boolean(selected));
        setSelected(undefined);
      }}>{selected ? 'Back to US institutions' : browse ? 'Search all US faculty' : 'Browse US doctoral institutions'}</Button>}
      {selected && <p className="font-semibold">{selected.name}</p>}
      <DirectorySearch key={country+(selected?.id ?? String(browse))} country={country}
        schools={browse && !selected} unit={selected?.id} showLeads={Boolean(selected?.leads)} onSelect={setSelected} />
    </DialogContent>
  </Dialog>;
}

function DirectorySearch({country, schools, unit, showLeads, onSelect}: {
  country:string; schools:boolean; unit?:string; showLeads:boolean; onSelect:(school:School)=>void;
}) {
  const brazil = country === 'BR';
  const [fields,setFields] = useState({...empty,grants:showLeads});
  const [submitted,setSubmitted] = useState(empty);
  const [data,setData] = useState<FacultyPage>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const status = useRef<HTMLParagraphElement>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function run(input: typeof empty) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError('');
    setData(undefined);
    setSubmitted(input);
    try {
      const found = await searchFaculty({...input,country,mode:schools?'schools':'people',unit},controller.signal);
      if (!controller.signal.aborted) setData(found);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Search unavailable.');
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        status.current?.focus();
      }
    }
  }
  useEffect(()=>{
    if (schools || unit) void run({...empty,grants:showLeads});
  },[schools,unit,showLeads]);

  return <div className="min-w-0 space-y-3">
    {schools && <p className="text-sm">IPEDS 2024 lists research or scholarship doctorates. Fields reflect reported awards. Faculty totals are historical and do not establish PhD supervision.</p>}
    <form className="grid gap-3" onSubmit={e=>{ e.preventDefault(); void run(fields); }}>
      <label>{schools ? 'Doctoral field' : 'Name or field'}{brazil && ' in Portuguese'}
        <Input maxLength={80} placeholder={brazil ? 'e.g. Psicologia' : 'Optional'} value={fields.query} onChange={e=>setFields({...fields,query:e.target.value})} />
      </label>
      {!unit && <label>{schools ? 'Institution, city, state code or IPEDS ID' : 'University or acronym'}
        <Input maxLength={40} placeholder={brazil ? 'e.g. USP' : 'Optional'} value={fields.institution} onChange={e=>setFields({...fields,institution:e.target.value})} />
      </label>}
      {!brazil && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={fields.doctoral} onChange={e=>setFields({...fields,doctoral:e.target.checked})}/>
        {schools ? 'Only schools with reviewed doctoral mentors' : 'Only named PhD supervisors or eligible doctoral mentors'}
      </label>}
      {country==='US' && !schools && !fields.doctoral && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={fields.grants} onChange={e=>setFields({...fields,grants:e.target.checked})}/>
        Include NSF CAREER investigators with unverified faculty appointments
      </label>}
      {brazil && <>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.doctoral} onChange={e=>setFields({...fields,doctoral:e.target.checked})}/>Doctoral programs only</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.historical} onChange={e=>setFields({...fields,historical:e.target.checked})}/>Include people last listed before {latestYear} (back to 2019)</label>
      </>}
      <Button type="submit" disabled={busy || brazil && !fields.query.trim() && !fields.institution.trim()}>{schools ? 'Search institutions' : 'Search faculty'}</Button>
    </form>
    <p ref={status} tabIndex={-1} role="status" className="text-sm text-muted-foreground">
      {busy ? 'Searching faculty…' : error || (data ? (data.records.length ?
        'Showing ' + (submitted.offset+1) + '–' + (submitted.offset+data.records.length) : 'No matches. Try fewer terms or a university acronym.') +
        (schools ? ' · ' + data.total + ' matching institutions of ' + data.profiles : data.total === undefined
          ? ' · Profiles in scope before search filters · ' + (submitted.historical ? data.profiles : data.latest).toLocaleString('en-US')
          : ' · ' + data.total.toLocaleString('en-US') + ' matches · ' + data.confirmed?.toLocaleString('en-US') + ' of ' + data.profiles.toLocaleString('en-US') + (unit ? ' at this institution' : ' in this country') + ' have PhD role evidence') : brazil ? 'Search with at least three letters. Accents are optional.' : 'Leave both fields blank to browse this country.')}
    </p>
    {data?.records.map((person,i)=>'id' in person ? <article key={person.id} className="space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]">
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
        {(person.listed>0 || person.leads>0) && <Button onClick={()=>onSelect(person)}>{person.leads ? 'View profiles and leads' : 'View faculty'}</Button>}
        <a className="py-2 text-accent underline" target="_blank" rel="noreferrer" href={'https://nces.ed.gov/collegenavigator/?id='+person.id}>NCES record</a>
        <a className="py-2 text-accent underline" target="_blank" rel="noreferrer"
          href={'https://www.google.com/search?q='+encodeURIComponent('site:'+person.host+' "'+person.name+'" '+submitted.query+' doctoral graduate faculty')}>Search university site</a>
      </div>
    </article> : 'source' in person ? <article key={i} className="space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]">
      <h3 className="font-serif text-lg">{person.name}</h3>
      <p className="font-semibold">{person.institution}</p>
      <p>{person.role} · {person.field}</p>
      <a className="inline-block py-2 text-accent underline" target="_blank" rel="noreferrer" href={person.source}>{person.grant ? 'NSF award' : 'University source'} · checked {person.checked}</a>
    </article> : <article className="space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]" key={i}>
      <h3 className="font-serif text-lg">{person.name}</h3>
      {person.appointments.map((a,j)=><div key={j}>
        <p className="font-semibold">{a.institution} ({a.acronym})</p>
        <p>{a.program} · {a.role} faculty · {a.doctoral ? 'Doctoral program' : 'Master’s program'}</p>
        <p className="text-muted-foreground">{a.field}</p>
      </div>)}
      <a className="inline-block py-2 text-accent underline" target="_blank" rel="noreferrer" href={capesSource(person.year)}>CAPES · last listed {person.year} · CC BY</a>
    </article>)}
    {data && <div className="flex justify-between">
      <Button variant="outline" disabled={!submitted.offset} onClick={()=>void run({...submitted,offset:submitted.offset-pageSize})}>Previous</Button>
      <Button variant="outline" disabled={!data.more} onClick={()=>void run({...submitted,offset:submitted.offset+pageSize})}>Next</Button>
    </div>}
  </div>;
}
