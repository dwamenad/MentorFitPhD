import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { application, draft, download, exportText, stages, type Application } from '@/lib/applications';
import { paperUrl } from '@/lib/decision-brief';
import type { Professor, StudentProfile } from '@/types';

const input = 'block mt-1 w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm text-foreground';
const label = 'block min-w-0 text-xs font-semibold text-muted-foreground';
const action = 'min-h-10 text-sm font-semibold text-accent hover:underline';

export function SavedTools({ records, stage, onStage, reading, onReading }: {
  records: Professor[]; stage: string; onStage: (s: string) => void;
  reading: boolean; onReading: (v: boolean) => void;
}) {
  const unread = records.flatMap(p => application(p).papers).filter(p => !p.read).length;
  return <div className="flex flex-wrap items-center gap-2">
    <select className={input + ' mt-0 max-w-44'} aria-label="Filter by stage" value={stage} onChange={e => onStage(e.target.value)}>
      <option value="">All stages</option>
      {stages.map(s => <option key={s}>{s}</option>)}
    </select>
    <Button variant={reading ? 'default' : 'outline'} aria-pressed={reading} onClick={() => onReading(!reading)}>Reading list · {unread} unread</Button>
    <div className="flex flex-wrap gap-4 sm:ml-auto">
      <button className={action} disabled={!records.length} onClick={() => download('mentorfit-saved.csv', exportText(records, true))}>Export CSV</button>
      <button className={action} disabled={!records.length} onClick={() => download('mentorfit-saved.txt', exportText(records, false))}>Export report</button>
    </div>
    <p className="w-full text-xs text-muted-foreground">Exports include all saved advisors, personal notes and reading records. Search by name, tag or notes.</p>
  </div>;
}

export function ApplicationEditor({ professor, profile, onChange, reading }: {
  professor: Professor; profile: StudentProfile; onChange: (value: Application | undefined) => void; reading: boolean;
}) {
  const a = application(professor);
  const patch = (change: Partial<Application>) => onChange({ ...a, ...change });
  const [documentName, setDocumentName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const text = draft(professor, profile);
  const papers = <section className="space-y-3">
    <h3 className="font-serif text-xl">Reading list</h3>
    {!a.papers.length && <p className="text-sm text-muted-foreground">Open View evidence, then Publications to save papers here.</p>}
    {a.papers.map((paper, index) => {
      const url = paperUrl(paper.id);
      const update = (changes: Partial<typeof paper>) => patch({ papers: a.papers.map((p,i) => i === index ? { ...p, ...changes } : p) });
      return <div key={paper.id} className="space-y-2 rounded-xl border bg-background p-3">
        {url ? <a className="font-semibold text-accent underline" href={url} target="_blank" rel="noreferrer">{paper.title}</a> : paper.title}
        <label className={label}>Why I saved this paper<textarea className={input} maxLength={1500} value={paper.rationale} onChange={e => update({ rationale: e.target.value })}/></label>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2"><input type="checkbox" checked={paper.read} onChange={e => update({ read: e.target.checked })}/>Read</label>
          <button className={action} onClick={() => patch({ papers: a.papers.filter(p => p !== paper) })}>Remove paper</button>
        </div>
      </div>;
    })}
  </section>;
  if (reading) return <article className="mf-panel space-y-3 rounded-2xl p-4 text-sm [overflow-wrap:anywhere]">
    <h2 className="font-semibold">{professor.fullName}</h2>{papers}
  </article>;
  return <details className="rounded-xl border bg-card p-3 text-sm [overflow-wrap:anywhere]">
    <summary className="cursor-pointer font-semibold text-accent">
      <span className="mr-2 text-foreground">{professor.fullName}</span>
      <span>Application · {a.stage}</span>{a.deadline && ' · ' + a.deadline}
      {a.followUp && <span className="ml-2">Follow up · {a.followUp}</span>}
      {a.tags && <span className="ml-3 font-normal text-muted-foreground">{a.tags}</span>}
      {a.next && <p className="mt-1 font-normal text-foreground">Next · {a.next}</p>}
    </summary>
    <div className="mt-4 grid min-w-0 gap-5 md:grid-cols-2">
      <section className="min-w-0 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <label className={label}>Application stage<select className={input} value={a.stage} onChange={e => patch({ stage: e.target.value as Application['stage'] })}>
            {stages.map(s => <option key={s}>{s}</option>)}
          </select></label>
          <label className={label}>My deadline<input className={input} type="date" value={a.deadline} onChange={e => patch({ deadline: e.target.value })}/></label>
        </div>
        <label className={label}>Tags<input className={input} maxLength={240} placeholder="Neuroeconomics, priority" value={a.tags} onChange={e => patch({ tags: e.target.value })}/></label>
        <label className={label}>Program link<input className={input} type="url" placeholder="https://" maxLength={1000} value={a.program} onChange={e => patch({ program: e.target.value })}/></label>
        {/^https:\/\/[^\s]+$/i.test(a.program) && <a className={action} href={a.program} target="_blank" rel="noreferrer">Visit my program link</a>}
        <label className={label}>Next action<input className={input} maxLength={300} value={a.next} onChange={e => patch({ next: e.target.value })}/></label>
        <label className={label}>Private notes<textarea className={input} rows={4} maxLength={5000} value={a.notes} onChange={e => patch({ notes: e.target.value })}/></label>
        <label className={label}>Contact history<textarea className={input} maxLength={5000} placeholder="Date, channel and response" value={a.contacts ?? ''} onChange={e=>patch({contacts:e.target.value})}/></label>
        <label className={label}>Follow up on<input type="date" className={input} value={a.followUp ?? ''} onChange={e=>patch({followUp:e.target.value})}/></label>
        <h3 className="font-serif text-xl">Verified by me</h3>
        {['Supervisor eligibility','Recruiting for my cycle','Funding terms','Application deadline'].map(check=>
          <label className="flex items-center gap-2" key={check}><input type="checkbox" checked={a.checks?.includes(check) ?? false}
            onChange={e=>patch({checks:e.target.checked?[...(a.checks ?? []),check]:a.checks?.filter(c=>c!==check)})}/>{check}</label>)}
        <h3 className="font-serif text-xl">Document checklist</h3>
        {a.documents.map((doc, index) => <label key={index} className="flex items-center gap-2">
          <input type="checkbox" checked={doc.done} onChange={e => patch({ documents: a.documents.map((d,i) => i === index ? { ...d, done: e.target.checked } : d) })}/>{doc.name}
        </label>)}
        <form className="flex items-center gap-2" onSubmit={e => {
          e.preventDefault();
          if (!documentName.trim()) return;
          patch({ documents: [...a.documents, { name: documentName.trim(), done: false }] });
          setDocumentName('');
        }}>
          <input className={input} aria-label="Document name" placeholder="Document name" maxLength={120} value={documentName} onChange={e => setDocumentName(e.target.value)}/>
          <Button variant="outline" type="submit">Add task</Button>
        </form>
      </section>
      <div className="min-w-0 space-y-4">
        {papers}
        <section className="space-y-2 border-t pt-4">
          <h3 className="font-serif text-xl">Outreach</h3>
          {text ? <><p>Review and copy before leaving this view. Draft edits are temporary. Nothing is sent.</p>
            {message === null ? <Button variant="outline" onClick={() => setMessage(text)}>Draft outreach</Button> :
              <><textarea className={input} aria-label="Outreach draft" rows={10} value={message} onChange={e => setMessage(e.target.value)}/>
                <Button onClick={async () => {
                  try { await navigator.clipboard.writeText(message); toast.success('Draft copied.'); }
                  catch { toast.error('Select the draft text and copy it manually.'); }
                }}>Copy draft</Button></>}
          </> : <p>A linked paper with topic overlap is needed for a draft.</p>}
        </section>
        {professor.application && <button className={action + ' text-destructive'} onClick={() => {
          if (window.confirm('Delete this application and its reading list? The advisor will stay saved.')) {
            onChange(undefined); setMessage(null);
          }
        }}>Delete application data</button>}
      </div>
    </div>
  </details>;
}
