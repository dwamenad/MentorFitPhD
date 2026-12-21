import { reviewed } from '@/lib/appointments';
import { AdmissionsPanel } from './AdmissionsEvidence';
import { useState } from 'react';
import type { Professor, StudentProfile } from '@/types';
import { publicProfile, rankedReadings } from '@/lib/decision-brief';
import { cycleStatus, directoryEntry } from '@/lib/opportunities';
import { addPaper } from '@/lib/applications';
import { AdvisorAwards } from './AdvisorAwards';

const box = 'space-y-3 rounded-2xl border bg-background/60 p-4 text-sm leading-relaxed';
const link = 'font-semibold text-accent underline underline-offset-4';

export function ResearchSections({ professor, profile, onUpdate, saved, canSave, onSave }: {
  professor: Professor; profile: StudentProfile; saved: boolean; canSave: boolean;
  onSave: () => void; onUpdate: (changes: Partial<Professor>) => void;
}) {
  const [recent, setRecent] = useState(false);
  const readings = rankedReadings(professor, profile);
  if (recent) readings.sort((a, b) => b.publication.year - a.publication.year);
  const entry = directoryEntry(professor);
  const review = reviewed(professor);
  const source = publicProfile(professor);
  const cycle = [profile.entryTerm, profile.entryYear].filter(Boolean).join(' ') || 'unspecified cycle';
  const notice = entry?.notice;
  const today = new Date().toISOString().slice(0, 10);
  const lab = entry?.lab ?? professor.urls.lab;
  const check = source ? <a className={link} href={source.url} target="_blank" rel="noreferrer">Check the researcher record</a> :
    <a className={link} href={'https://www.google.com/search?q=' + encodeURIComponent(professor.fullName + ' ' + professor.institution + ' faculty directory')} target="_blank" rel="noreferrer">Find the official directory</a>;
  return <>
    <section className={box} data-section="Publications">
      <h3 className="font-serif text-2xl">Publications</h3>
      {readings.length ? <>
        <div className="flex gap-2">
          {['Relevant', 'Recent'].map((label, i) => <button key={label} aria-pressed={recent === Boolean(i)}
            className="min-h-11 rounded-lg border px-3 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            onClick={() => setRecent(Boolean(i))}>{label}</button>)}
        </div>
        <ol className="divide-y">{readings.map(({ publication: paper, sharedTerms, sharedMethods, url }) =>
          <li key={paper.id} className="space-y-1 py-3">
            {url ? <a href={url} className={link} target="_blank" rel="noreferrer">{paper.title}</a> : <strong>{paper.title}</strong>}
            <p className="text-xs text-muted-foreground">{paper.year || 'Undated'} · {paper.venue || 'Venue unknown'} · {url ? new URL(url).hostname : 'No direct source link'}</p>
            <p>{sharedTerms.length ? 'Shared terms · ' + sharedTerms.join(', ') : 'No shared topic terms identified.'}</p>
            {sharedMethods.length > 0 && <p>Possible shared methods · {sharedMethods.join(', ')}</p>}
            {professor.application?.papers.some(item => item.id === paper.id) ?
              <p className="text-accent">In reading list · manage in Saved</p> :
              <button className="min-h-11 font-semibold text-accent underline" disabled={!canSave} onClick={() => {
                if (!saved) onSave();
                onUpdate({ application: addPaper(professor, paper, [...sharedTerms, ...sharedMethods].join(', ')) });
              }}>{!canSave ? 'Saved list full' : saved ? 'Save paper' : 'Save advisor and paper'}</button>}
            {paper.abstract && <details><summary className="cursor-pointer font-medium">Read source abstract</summary><p>{paper.abstract}</p></details>}
          </li>)}</ol>
      </> : <p>No publications verified for this record. {check}</p>}
    </section>
    <section className="space-y-3" data-section="Funding & Projects">
      <h3 className="font-serif text-2xl">Funding &amp; Projects</h3>
      <AdvisorAwards professor={professor} onUpdate={onUpdate} />
    </section>
    <section className={box} data-section="Lab & Students">
      <h3 className="font-serif text-2xl">Lab &amp; Students</h3>
      {lab?.startsWith('https://') ? <a className={link} href={lab} target="_blank" rel="noreferrer">Visit lab website</a> : check}
      <p>No verified doctoral roster or lab project list on file. Check current projects and supervision directly with the lab.</p>
      {entry && <p>Lab listed by the <a href={entry.faculty} className={link} target="_blank" rel="noreferrer">faculty directory</a> · checked {entry.notice.checked}</p>}
    </section>
    <section className={box} data-section="Admissions & Recruiting">
      <h3 className="font-serif text-2xl">Admissions &amp; Recruiting</h3>
      <p>Lab recruiting · {cycleStatus(notice, 'lab', cycle, today)} for {cycle}</p>
      <p>Program admissions · {cycleStatus(notice, 'program', cycle, today)} for {cycle}</p>
      {entry && notice ? <>
        <a className={link} href={entry.roster} target="_blank" rel="noreferrer">{entry.program} faculty</a>
        <p>Department notice · {notice.cycle} · {notice.status} · checked {notice.checked}</p>
        <p>{entry.requirements}</p>
        <a className={link} href={notice.url} target="_blank" rel="noreferrer">Verify the current program requirements</a>
      </> : review?.program ? <p><a className={link} href={review.program} target="_blank" rel="noreferrer">{review.field} · checked {review.checked}</a> · {review.role}</p> : <p>No verified program record. {check}</p>}
      <AdmissionsPanel professor={professor} />
      <p>Confirm deadlines, stipend and funding guarantees with the program. Check whether admission is department-wide or requires a supervisor first. Contacting a PI does not submit an application.</p>
    </section>
  </>;
}
