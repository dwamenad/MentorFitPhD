import {programFor} from '@/lib/program-evidence';

import { rankedReadings } from '@/lib/decision-brief';
import { alignmentLabel } from '@/lib/relevance';
import { getAdmissionRecord, recruitingStatus } from '@/lib/admissions-evidence';
import { verifiedFaculty } from '@/lib/appointments';
import { doctoral } from '@/lib/relevance';
import { type MouseEvent } from 'react';
import { Bookmark, BookmarkCheck, GitCompareArrows, Ellipsis } from 'lucide-react';
import type { MatchResult, Professor, StudentProfile } from '@/types';
const cardAction = 'inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-2 text-xs sm:px-3 sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const secondary = cardAction + ' hover:bg-muted';

export function ProfessorCard({ professor, match, profile, isCompared, isShortlisted, onOpenDetails, onToggleComparison, onToggleShortlist, onSimilar, onDelete }: {
  professor: Professor;
  match: MatchResult;
  profile: StudentProfile;

  isCompared: boolean;
  isShortlisted: boolean;
  onOpenDetails: () => void;
  onToggleComparison: () => void;
  onToggleShortlist: () => void;
  onSimilar?: (term:string)=>void;
  onDelete: (event: MouseEvent) => void;
}) {

  const authorId=professor.identityResolution?.identifiers.openAlexId ?? professor.id.replace(/^openalex-/i,'');
  const readings=rankedReadings(professor,profile);
  const lead=readings[0];
  const direct=readings.filter(r=>r.score>=55);
  const terms=[...new Set(direct.flatMap(r=>r.sharedTerms))].slice(0,3);
  const names = professor.fullName.trim().replace(/^Dr\.?\s+/i, '').split(/\s+/);
  const suggestions=[...new Set([
    ...professor.publications.flatMap(p=>p.keywords).slice(0,8),
    ...(professor.directory?.field ?? professor.department ?? '').split(/[;,•]/)
  ].map(v=>v.trim()).filter(t=>t.length>=3 && t.length<=80 && !/university faculty|@|https?:/i.test(t)
    && t.toLowerCase()!==profile.researchInterests.trim().toLowerCase()))].slice(0,3);
  const initials = (names[0].slice(0,1) + (names.length > 1 ? names[names.length-1].slice(0,1) : '')).toUpperCase();
  return (
    <article aria-labelledby={'advisor-'+professor.id} className={`mf-panel @container min-w-0 [overflow-wrap:anywhere] rounded-2xl border px-4 py-3 sm:px-5 ${isCompared ? 'border-accent/60' : 'border-border'}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="advisor-initials" style={{backgroundColor: `hsl(${(initials.charCodeAt(0)*47)%360} 58% 89%)`}}>{initials}</span>
        <div className="min-w-0 flex-1">
          {professor.retainedFromPreviousSearch && <strong className="text-xs">Previous search</strong>}
          <h2 id={'advisor-'+professor.id} className="font-serif text-xl font-semibold leading-tight [overflow-wrap:anywhere]"><button className="text-left hover:underline" onClick={onOpenDetails}>{professor.fullName}</button></h2>
          <p className="mt-1 text-sm [overflow-wrap:anywhere]">{[professor.institution, professor.country].filter(Boolean).join(' · ')}</p>
        </div>
        <details className="relative">
          <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-lg hover:bg-muted" aria-label={`More actions for ${professor.fullName}`}><Ellipsis size={18}/></summary>
          <button type="button" onClick={onDelete} className="absolute right-0 z-10 w-48 rounded-lg border bg-card p-3 text-sm text-destructive shadow-md">Remove from workspace</button>
        </details>
      </div>
      <div className="my-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <strong className="text-accent">{professor.directory?.semanticProfile ? 'Related profile · semantic similarity' : professor.directory?.matchedResearch && professor.directory.research?.interests.includes(professor.directory.matchedResearch)
          ? 'Research interest listed' : professor.candidateEvidence==='semantic'?'Semantic lead':!professor.publications.length && professor.directory?.connection ? (professor.directory.connection==='topic'?(professor.directory.grant?'Project topic':'University-listed topic'):'Related field'):alignmentLabel(match,professor)}</strong>
        <span>Recruiting · {recruitingStatus(getAdmissionRecord(professor),profile)}</span>
        <span className="rounded-full bg-accent/10 px-3 py-1 font-semibold text-accent">{doctoral(professor)?'PhD mentor · '+programFor(professor.directory!):'Supervision unverified'}</span>
        {Boolean(professor.identityResolution?.possibleDuplicateIds.length) && <span>Possible duplicate · check identity</span>}
      </div>
      {verifiedFaculty(professor) ? <strong className="text-sm text-accent">Verified faculty listing</strong> :
        professor.candidateEvidence && <p className="text-sm"><a className="font-semibold underline" href={'https://openalex.org/'+authorId.toUpperCase()} target="_blank" rel="noreferrer">{professor.publications.length?'Publication candidate':'OpenAlex author'}</a> · Appointment unverified{professor.candidateEvidence==='semantic'?' · Similar paper based on title and abstract terms':professor.candidateEvidence==='related'?' · Related concept':''}</p>}
      {professor.directory && (!lead || professor.directory.connection) && <p className="text-sm">
        <a className="underline" href={professor.directory.source} target="_blank" rel="noreferrer">{professor.directory.grant?'Project investigator · faculty role unverified':'University listing'}</a>
        {professor.directory.connection==='field'?' · Related field':' '} · {professor.directory.field}{!lead && '. Publication fit unknown.'}</p>}
      {professor.directory?.matchedResearch && professor.directory.research && <p className="text-sm">
        <a className="underline" href={professor.directory.research.source} target="_blank" rel="noreferrer">
          {professor.directory.research.interests.includes(professor.directory.matchedResearch)?'Research interest':'Publication'}
        </a> · {professor.directory.matchedResearch}
      </p>}
      {direct.length>0 && <p className="text-sm">{direct.length} relevant {direct.length===1?'paper':'papers'} on {terms.join(', ')}</p>}
      {lead && lead.publication.title!==professor.directory?.matchedResearch && <p className="flex min-w-0 gap-1 text-sm text-muted-foreground">
        {lead.url ? <a className="min-w-0 truncate underline" href={lead.url} target="_blank" rel="noreferrer">{lead.publication.title}</a>
          : <span className="min-w-0 truncate">{lead.publication.title}</span>}
        <span className="shrink-0">· {lead.publication.year || 'Undated'}</span>
      </p>}
      <div role="group" aria-label={'Actions for '+professor.fullName} className="mt-2 flex flex-wrap items-center gap-2">
        <button id={'view-'+professor.id} type="button" onClick={onOpenDetails} className={`${cardAction} mr-auto justify-center border-accent bg-accent text-accent-foreground hover:bg-accent/90`}>View profile</button>
        <button type="button" onClick={onToggleShortlist} aria-pressed={isShortlisted} className={secondary}>
          {isShortlisted ? <BookmarkCheck aria-hidden="true" className="size-4 text-accent" /> : <Bookmark aria-hidden="true" className="size-4" />}
          {isShortlisted ? 'Saved' : 'Save'}
        </button>
        <button type="button" onClick={onToggleComparison} aria-pressed={isCompared} className={secondary}>
          <GitCompareArrows aria-hidden="true" className="size-4" /> Compare
        </button>

      </div>
      {onSimilar && suggestions.length>0 && <details className="mt-1 text-sm">
        <summary className="cursor-pointer py-1 font-semibold text-accent">Find similar advisors</summary>
        <p className="text-xs text-muted-foreground">Start a new search from this researcher’s work or listed field.</p>
        <div className="flex flex-wrap gap-x-4">{suggestions.map(term=><button key={term} className="min-h-11 text-left text-accent underline" onClick={()=>onSimilar(term)}>{term}</button>)}</div>
      </details>}
    </article>
  );
}

export function SourceLine({ professor }: { professor: Professor }) {
  const date = professor.retrievedAt ? new Date(professor.retrievedAt) : null;
  return <p className="mt-1 text-xs text-muted-foreground">
    {professor.retainedFromPreviousSearch && <strong>Previous search · </strong>}
    {professor.directory ? (professor.directory.grant?'Project record':'University directory') : professor.profileOrigin === 'discovery' ? 'OpenAlex · Last known' : professor.sourceType ?? 'Manual profile'}
    {' · '}{date && Number.isFinite(+date) ? date.toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'Date unknown'}
  </p>;
}
