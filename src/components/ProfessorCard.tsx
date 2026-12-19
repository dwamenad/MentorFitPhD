import { useId, useState, type MouseEvent } from 'react';
import { Bookmark, BookmarkCheck, ChevronDown, GitCompareArrows, Trash2 } from 'lucide-react';
import { getConfidenceMeta, getProvenanceBadges } from '@/lib/provenance';
import type { MatchResult, Professor, StudentProfile } from '@/types';
import { DecisionBrief } from './dashboard/DecisionBrief';
import { SourceBadgeRow } from './dashboard/SourceBadgeRow';
import { ScoreAuditPanel } from './dashboard/ScoreAuditPanel';

const secondary = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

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
  const topCaveat = match.scoreAudit.missingEvidence[0] ?? match.caveats[0];

  return (
    <article className={`mf-panel min-w-0 rounded-2xl border p-4 sm:p-5 ${isCompared ? 'border-accent/60' : 'border-border'}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted-foreground">Result {rank}</p>
          <h3 className="mt-1 text-xl font-bold tracking-tight [overflow-wrap:anywhere]">{professor.fullName}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{[professor.institution, professor.department, professor.country].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      <div className="mt-4"><DecisionBrief professor={professor} match={match} profile={profile} /></div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
        <span><strong className="text-foreground">Research fit:</strong> {match.fitScore}/100</span>
        <span><strong className="text-foreground">Evidence confidence:</strong> {match.evidenceConfidenceScore}/100</span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onOpenDetails} className={`${secondary} border-accent/50 bg-accent/10 text-accent hover:bg-accent/20`}>View evidence</button>
        <button type="button" onClick={onToggleShortlist} aria-pressed={isShortlisted} className={secondary}>
          {isShortlisted ? <BookmarkCheck aria-hidden="true" className="size-4 text-accent" /> : <Bookmark aria-hidden="true" className="size-4" />}
          {isShortlisted ? 'Saved' : 'Save'}
        </button>
        <button type="button" onClick={onToggleComparison} aria-pressed={isCompared} className={secondary}>
          <GitCompareArrows aria-hidden="true" className="size-4" /> Compare
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setAuditOpen(open => !open)} aria-expanded={auditOpen} aria-controls={auditPanelId} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-xs font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          Why this score? <ChevronDown aria-hidden="true" className={`size-4 ${auditOpen ? 'rotate-180' : ''}`} />
        </button>
          <button type="button" onClick={onDelete} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-accent" aria-label={`Remove ${professor.fullName} from workspace`}>
            <Trash2 aria-hidden="true" className="size-4" /> Remove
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
