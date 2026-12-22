import { affiliationLabel, verifiedFaculty } from '@/lib/appointments';
import { alignmentLabel } from '@/lib/relevance';
import { getAdmissionRecord } from '@/lib/admissions-evidence';
import { doctoral } from '@/lib/relevance';
import { type MouseEvent } from 'react';
import { Bookmark, BookmarkCheck, GitCompareArrows, Trash2 } from 'lucide-react';
import type { MatchResult, Professor, StudentProfile } from '@/types';
import { DecisionBrief } from './dashboard/DecisionBrief';
const secondary = 'inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-2 text-xs sm:px-3 sm:text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export function ProfessorCard({ professor, match, profile, isCompared, isShortlisted, onOpenDetails, onToggleComparison, onToggleShortlist, onDelete }: {
  professor: Professor;
  match: MatchResult;
  profile: StudentProfile;

  isCompared: boolean;
  isShortlisted: boolean;
  onOpenDetails: () => void;
  onToggleComparison: () => void;
  onToggleShortlist: () => void;
  onDelete: (event: MouseEvent) => void;
}) {
  const admission=getAdmissionRecord(professor);
  return (
    <article className={`mf-panel min-w-0 rounded-2xl border p-4 sm:p-5 ${isCompared ? 'border-accent/60' : 'border-border'}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {professor.retainedFromPreviousSearch && <strong className="text-xs">Previous search</strong>}
          <h3 className="font-serif text-2xl font-semibold leading-tight [overflow-wrap:anywhere]">{professor.fullName}</h3>
          <p className="mt-1 text-sm [overflow-wrap:anywhere]">{[professor.institution, professor.country].filter(Boolean).join(' · ')}</p>
          <p className="mt-1 text-sm text-muted-foreground">{professor.directory?.field ?? professor.department}{!verifiedFaculty(professor) && ' · '+affiliationLabel(professor)}</p>
        </div>
        <strong className="max-w-24 text-sm text-accent sm:max-w-none">{alignmentLabel(match,professor)}</strong>
        <button type="button" onClick={onDelete} className="grid size-10 place-items-center text-muted-foreground hover:text-destructive" aria-label={`Remove ${professor.fullName} from workspace`}>
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="my-3 flex flex-wrap items-center border-b pb-3 gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="rounded-full bg-accent/10 px-3 py-1 font-semibold text-accent">{doctoral(professor)?'Doctoral advisor listed':'Supervision unverified'}</span>
        <span>Faculty evidence · {verifiedFaculty(professor)?'Verified':'Partial'}</span>
        <span className="rounded-full bg-amber-500/10 px-3 py-1 font-medium text-amber-900 dark:text-amber-200">{admission ? admission.cycle+' · '+(admission.recruiting==='listed'?'Listed when checked':'Not recruiting'):'Recruiting unknown'}</span>
        {Boolean(professor.identityResolution?.possibleDuplicateIds.length) && <span>Possible duplicate · check identity</span>}
      </div>
      <DecisionBrief professor={professor} match={match} profile={profile} />
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
        <button id={'view-'+professor.id} type="button" onClick={onOpenDetails} className={`${secondary} flex-1 justify-center border-accent bg-accent text-accent-foreground hover:bg-accent/90`}>View profile</button>
        <button type="button" onClick={onToggleShortlist} aria-pressed={isShortlisted} className={secondary}>
          {isShortlisted ? <BookmarkCheck aria-hidden="true" className="size-4 text-accent" /> : <Bookmark aria-hidden="true" className="size-4" />}
          {isShortlisted ? 'Saved' : 'Save'}
        </button>
        <button type="button" onClick={onToggleComparison} aria-pressed={isCompared} className={secondary}>
          <GitCompareArrows aria-hidden="true" className="size-4" /> Compare
        </button>

      </div>
    </article>
  );
}

export function SourceLine({ professor }: { professor: Professor }) {
  const date = professor.retrievedAt ? new Date(professor.retrievedAt) : null;
  return <p className="mt-1 text-xs text-muted-foreground">
    {professor.retainedFromPreviousSearch && <strong>Previous search · </strong>}
    {professor.profileOrigin === 'discovery' ? 'OpenAlex · Last known' : professor.sourceType ?? 'Manual profile'}
    {' · '}{date && Number.isFinite(+date) ? date.toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'Date unknown'}
  </p>;
}
