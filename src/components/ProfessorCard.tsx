import { useId, useState, type MouseEvent } from 'react';
import { Bookmark, BookmarkCheck, ChevronDown, GitCompareArrows, Trash2 } from 'lucide-react';
import { getConfidenceMeta, getProvenanceBadges } from '@/lib/provenance';
import type { MatchResult, Professor, StudentProfile } from '@/types';
import { DecisionBrief } from './dashboard/DecisionBrief';
import { SourceBadgeRow } from './dashboard/SourceBadgeRow';
import { ScoreAuditPanel } from './dashboard/ScoreAuditPanel';

const secondary = 'inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-2 text-xs sm:px-3 sm:text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export function ProfessorCard({ professor, match, profile, rank, isCompared, isShortlisted, onOpenDetails, onToggleComparison, onToggleShortlist, onDelete }: {
  professor: Professor;
  match: MatchResult;
  profile: StudentProfile;
  rank: number;
  isCompared: boolean;
  isShortlisted: boolean;
  onOpenDetails: () => void;
  onToggleComparison: () => void;
  onToggleShortlist: () => void;
  onDelete: (event: MouseEvent) => void;
}) {
  const [auditOpen, setAuditOpen] = useState(false);
  const auditPanelId = useId();
  const fit = match.displayBand === 'insufficient_evidence' || !professor.publications.length
    ? 'Unknown' : match.fitScore >= 75 ? 'High' : match.fitScore >= 55 ? 'Moderate' : 'Limited';
  const topCaveat = match.scoreAudit.missingEvidence[0] ?? match.caveats[0];

  return (
    <article className={`mf-panel min-w-0 rounded-2xl border p-4 sm:p-5 ${isCompared ? 'border-accent/60' : 'border-border'}`}>
      <div className="flex items-start gap-3">
        <span className="mt-1 font-serif text-xl text-accent">{String(rank).padStart(2, '0')}</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-2xl font-semibold leading-tight [overflow-wrap:anywhere]">{professor.fullName}</h3>
          <p className="mt-1 text-sm [overflow-wrap:anywhere]">{[professor.institution, professor.country].filter(Boolean).join(' · ')}</p>
          <SourceLine professor={professor} />
        </div>
        <button type="button" onClick={onDelete} className="grid size-10 place-items-center text-muted-foreground hover:text-destructive" aria-label={`Remove ${professor.fullName} from workspace`}>
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="my-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span><strong className="text-accent">Research fit:</strong> {fit}</span>
        <span><strong className="text-foreground">Evidence confidence:</strong> {getConfidenceMeta(match).label.replace(' evidence confidence','')}</span>
        {match.assessment && <span>{match.assessment.group} · {match.assessment.role}</span>}
        {Boolean(professor.identityResolution?.possibleDuplicateIds.length) && <span>Possible duplicate · check identity</span>}
        <span>Funding: {professor.fundingEvidence?.activeProjectCount ? 'NIH project on file' : 'Unverified'}</span>
      </div>
      <DecisionBrief professor={professor} match={match} profile={profile} />
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
        <button type="button" onClick={onOpenDetails} className={`${secondary} border-accent bg-accent text-accent-foreground hover:bg-accent/90`}>View evidence</button>
        <button type="button" onClick={onToggleShortlist} aria-pressed={isShortlisted} className={secondary}>
          {isShortlisted ? <BookmarkCheck aria-hidden="true" className="size-4 text-accent" /> : <Bookmark aria-hidden="true" className="size-4" />}
          {isShortlisted ? 'Saved' : 'Save'}
        </button>
        <button type="button" onClick={onToggleComparison} aria-pressed={isCompared} className={secondary}>
          <GitCompareArrows aria-hidden="true" className="size-4" /> Compare
        </button>

        <button type="button" onClick={() => setAuditOpen(open => !open)} aria-expanded={auditOpen} aria-controls={auditPanelId} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 sm:ml-auto text-xs font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          Why this score? <ChevronDown aria-hidden="true" className={`size-4 ${auditOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id={auditPanelId} hidden={!auditOpen} className="space-y-3">
        {auditOpen ? <>
          <SourceBadgeRow badges={getProvenanceBadges(professor)} />
          <p className="text-xs text-muted-foreground">{getConfidenceMeta(match).summary}{topCaveat ? ` ${topCaveat}` : ''}</p>
          <ScoreAuditPanel match={match} />
        </> : null}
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
