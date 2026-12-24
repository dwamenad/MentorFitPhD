import { reviewed, programTerms } from '@/lib/appointments';
import { AdmissionsPanel } from './AdmissionsEvidence';
import { useState } from 'react';
import type { Professor, StudentProfile } from '@/types';
import { paperUrl, publicProfile, rankedReadings } from '@/lib/decision-brief';
import { cycleStatus, directoryEntry } from '@/lib/opportunities';
import { addPaper } from '@/lib/applications';
import { AdvisorAwards } from './AdvisorAwards';

const box = 'space-y-3 rounded-2xl border bg-background/60 p-4 text-sm leading-relaxed';
const link = 'font-semibold text-accent underline underline-offset-4';

export function ResearchSections({ section,onAll,professor, profile, onUpdate, saved, canSave, onSave }: {
  section:string; onAll:()=>void; professor: Professor; profile: StudentProfile; saved: boolean; canSave: boolean;
  onSave: () => void; onUpdate: (changes: Partial<Professor>) => void;
}) {
  const [recent, setRecent] = useState(false);
  const readings = rankedReadings(professor, profile);
  const overview=section==='Overview';
  if (recent && !overview) readings.sort((a, b) => b.publication.year - a.publication.year);
  const entry = directoryEntry(professor);
  const review = reviewed(professor);
  const source = publicProfile(professor);
  const cycle = [profile.entryTerm, profile.entryYear].filter(Boolean).join(' ') || 'unspecified cycle';
  const terms=programTerms(professor,profile);
  const notice = entry?.notice;
  const today = new Date().toISOString().slice(0, 10);
  const projects=professor.awardRecords?.flatMap(r=>r.awards).filter(a=>a.startDate && a.startDate<=today && a.endDate && a.endDate>=today) ?? [];
  const methods=[...new Set(readings.flatMap(r=>r.publication.methods))];
  const lab = entry?.lab ?? professor.urls.lab;
  const check = source ? <a className={link} href={source.url} target="_blank" rel="noreferrer">Check the researcher record</a> :
    <a className={link} href={'https://www.google.com/search?q=' + encodeURIComponent(professor.fullName + ' ' + professor.institution + ' faculty directory')} target="_blank" rel="noreferrer">Find the official directory</a>;
  return <>
    {(overview || section==='Publications') && <section className={box} data-section="Publications">
      <h2 className="font-serif text-2xl">{overview?'Start with these papers':'Publications'}</h2>
      {methods.length>0 && <p>Methods mentioned in the papers · {methods.join(', ')}</p>}
      {readings.length ? <>
        {!overview && <div className="flex gap-2">
          {['Relevant', 'Recent'].map((label, i) => <button key={label} aria-pressed={recent === Boolean(i)}
            className="min-h-11 rounded-lg border px-3 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            onClick={() => setRecent(Boolean(i))}>{label}</button>)}
        </div>}
        <ol className="divide-y">{(overview?readings.slice(0,3):readings).map(({ publication: paper, sharedTerms, sharedMethods, url }) =>
          <li key={paper.id} className="space-y-1 py-3">
            {url ? <a href={url} className={link} target="_blank" rel="noreferrer">{paper.title}</a> : <strong>{paper.title}</strong>}
            <p className="text-xs text-muted-foreground">{paper.year || 'Undated'} · {paper.venue || 'Venue unknown'} · {url ? new URL(url).hostname : 'No direct source link'}</p>
            {paper.versions?.map(paperUrl).filter(Boolean).map((url,i)=><a className={link+' mr-3'} key={url} href={url} target="_blank" rel="noreferrer">Version {i+2}</a>)}
            <p>{sharedTerms.length ? 'Shared terms · ' + sharedTerms.join(', ') : 'No shared topic terms identified.'}</p>
            {sharedMethods.length > 0 && <p>Possible shared methods · {sharedMethods.join(', ')}</p>}
            {professor.application?.papers.some(item => item.id === paper.id) ?
              <p className="text-accent">In reading list · manage in Shortlist</p> :
              <button className="min-h-11 font-semibold text-accent underline" disabled={!canSave} onClick={() => {
                if (!saved) onSave();
                onUpdate({ application: addPaper(professor, paper, [...sharedTerms, ...sharedMethods].join(', ')) });
              }}>{!canSave ? 'Saved list full' : saved ? 'Save paper' : 'Save advisor and paper'}</button>}
            {paper.abstract && <details><summary className="cursor-pointer font-medium">Read source abstract</summary><p>{paper.abstract}</p></details>}
          </li>)}</ol>
      </> : <p>No publications verified for this record. {check}</p>}
      {overview && readings.length>3 && <button className={link+' min-h-11'} onClick={onAll}>View all publications ({readings.length})</button>}
      {overview && readings[0]?.sharedTerms.length>0 && <p>Ask the researcher about “{readings[0].publication.title}” — are you extending this work on {readings[0].sharedTerms[0]} with incoming PhD students?</p>}
    </section>}
    {section==='Opportunities' && <>
    <section className={box} data-section="Lab & Students">
      <h2 className="font-serif text-xl">Lab and current projects</h2>
      {lab?.startsWith('https://') ? <a className={link} href={lab} target="_blank" rel="noreferrer">Visit lab website</a> : check}
      {projects.length ? projects.map(a=><p key={a.id}><a className={link} href={a.url} target="_blank" rel="noreferrer">{a.title}</a> · award through {a.endDate}</p>) :
        <p>No active project dates on file. Check public awards in Opportunities or visit the lab for current projects.</p>}
      {entry && <p>Lab listed by the <a href={entry.faculty} className={link} target="_blank" rel="noreferrer">faculty directory</a> · checked {entry.notice.checked}</p>}
    </section>
    <section className="space-y-3" data-section="Opportunities">
      <h3 className="font-serif text-2xl">Opportunities</h3>
      <AdvisorAwards professor={professor} onUpdate={onUpdate} />
    </section>
    <section className={box} data-section="Admissions & Recruiting">
      <h3 className="font-serif text-2xl">Admissions &amp; Recruiting</h3>

      {terms ? <div>
        <p><a href={terms.url} className={link} target="_blank" rel="noreferrer">{cycle} application deadline</a> · {terms.deadline}</p>
        <p><a href={terms.funding||terms.url} className={link} target="_blank" rel="noreferrer">Program funding</a> · {terms.support}</p>
      </div> : <p>Confirm the deadline and stipend with the program for {cycle}.</p>}
      <p>Program admissions · {cycleStatus(notice, 'program', cycle, today)} for {cycle}</p>
      {entry && notice ? <>
        <a className={link} href={entry.roster} target="_blank" rel="noreferrer">{entry.program} faculty</a>
        <p>Department notice · {notice.cycle} · {notice.status} · checked {notice.checked}</p>
        <p>{entry.requirements}</p>
        <a className={link} href={notice.url} target="_blank" rel="noreferrer">Verify the current program requirements</a>
      </> : review?.program ? <a className={link} href={review.program} target="_blank" rel="noreferrer">Program information</a> : <p>No verified program record.</p>}
      <AdmissionsPanel professor={professor} />
      <p>Check whether admission is department-wide or requires a supervisor first.</p>
    </section>
    </>}
  </>;
}
