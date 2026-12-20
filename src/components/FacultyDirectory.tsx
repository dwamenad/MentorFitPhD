import { useEffect, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { searchFaculty } from '@/lib/api';
import { capesSource, latestYear, pageSize, type DirectoryPage } from '@/lib/faculty-index';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';

const empty = { query:'', institution:'', historical:false, doctoral:false, offset:0 };

export function FacultyDirectory() {
  return <Dialog>
    <DialogTrigger className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent hover:underline">
      <BookOpen className="size-4" /> Browse graduate faculty in Brazil
    </DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogTitle className="pr-7 text-xl">Brazilian graduate faculty</DialogTitle>
      <DialogDescription>CAPES records show graduate faculty appointments through 2024. Check current employment, supervision and openings with the university. Results are alphabetical and separate from your rankings.</DialogDescription>
      <DirectorySearch />
    </DialogContent>
  </Dialog>;
}

function DirectorySearch() {
  const [fields,setFields] = useState(empty);
  const [submitted,setSubmitted] = useState(empty);
  const [data,setData] = useState<DirectoryPage>();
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
      const found = await searchFaculty(input,controller.signal);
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
  return <div className="min-w-0 space-y-3">
    <form className="grid gap-3" onSubmit={e=>{ e.preventDefault(); void run(fields); }}>
      <label>Name or field in Portuguese
        <Input maxLength={80} placeholder="e.g. Psicologia" value={fields.query} onChange={e=>setFields({...fields,query:e.target.value})} />
      </label>
      <label>University or acronym
        <Input maxLength={40} placeholder="e.g. USP" value={fields.institution} onChange={e=>setFields({...fields,institution:e.target.value})} />
      </label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.doctoral} onChange={e=>setFields({...fields,doctoral:e.target.checked})}/>Doctoral programs only</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields.historical} onChange={e=>setFields({...fields,historical:e.target.checked})}/>Include people last listed before {latestYear} (back to 2019)</label>
      <Button type="submit" disabled={busy || !fields.query.trim() && !fields.institution.trim()}>Search faculty</Button>
    </form>
    <p ref={status} tabIndex={-1} role="status" className="text-sm text-muted-foreground">
      {busy ? 'Searching faculty…' : error || (data ? (data.records.length ?
        'Showing ' + (submitted.offset+1) + '–' + (submitted.offset+data.records.length) : 'No matches. Try fewer terms or a university acronym.') +
        ' · Profiles in scope before search filters · ' + (submitted.historical ? data.profiles : data.latest).toLocaleString('en-US') : 'Search with at least three letters. Accents are optional.')}
    </p>
    {data?.records.map((person,i)=><article className="space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]" key={i}>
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
