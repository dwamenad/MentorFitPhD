import { useId, useState, type MouseEvent } from 'react';
import { ArrowUpRight, Bookmark, BookmarkCheck, CheckCircle2, ChevronDown, Eye, GitCompareArrows, ShieldCheck, Trash2 } from 'lucide-react';

import { scoreToTone } from '@/lib/design-tokens';
import { formatDisplayBand, getConfidenceMeta, getIdentityMeta, getProvenanceBadges } from '@/lib/provenance';
import type { MatchResult, Professor } from '@/types';
import { StatusPill } from './ui/metric-card';
import { SourceBadgeRow } from './dashboard/SourceBadgeRow';
import { ScoreAuditPanel } from './dashboard/ScoreAuditPanel';

export function ProfessorCard({
  professor,
  match,
  rank,
  isCompared,
  isShortlisted,
  onOpenDetails,
  onToggleComparison,
  onToggleShortlist,
  onDelete,
}: {
  professor: Professor;
  match: MatchResult;
  rank: number;
  isCompared: boolean;
  isShortlisted: boolean;
  onOpenDetails: () => void;
  onToggleComparison: () => void;
  onToggleShortlist: () => void;
  onDelete: (event: MouseEvent) => void;
}) {
  const confidence = getConfidenceMeta(match);
  const identity = getIdentityMeta(professor);
  const provenanceBadges = getProvenanceBadges(professor);
  const [auditOpen, setAuditOpen] = useState(false);
  const auditPanelId = useId();
  const topCaveat = match.scoreAudit.missingEvidence[0] ?? match.caveats[0];

  return (
    <article
      className={`group mf-card-hover relative rounded-2xl border p-4 ${
        isCompared ? 'mf-panel-strong border-accent/70 shadow-lg shadow-accent/10' : 'mf-panel border-border hover:border-accent/40'
      }`}
    >
      <div className="grid gap-4 lg:grid-cols-[52px_minmax(0,1fr)_auto] lg:items-start">
        <div className="flex items-center gap-3 lg:flex-col lg:gap-1">
          <div className="flex size-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-sm font-bold text-accent">
            {rank}
          </div>
          <div className="text-left lg:text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Fit</p>
            <p className="text-lg font-bold text-accent">{match.fitScore}</p>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{professor.fullName}</h3>
              <StatusPill tone={scoreToTone(match.fitScore)}>
                {formatDisplayBand(match.displayBand)}
              </StatusPill>
              {isShortlisted ? (
                <StatusPill tone="strong">
                  Shortlisted
                </StatusPill>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {[professor.institution, professor.department, professor.country].filter(Boolean).join(' • ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SourceBadgeRow badges={provenanceBadges} />
            <span className="rounded-full border border-white/10 px-2 py-1 text-xs text-muted-foreground">Evidence {match.evidenceConfidenceScore}</span>
          </div>

          <div className="grid gap-3 border-y border-white/10 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
            <p className="text-sm leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Why it fits:</span> {match.evidence[0] ?? match.explanation}</p>
            <ScoreMark label="Topic" value={match.subscores.topic} />
            <ScoreMark label="Methods" value={match.subscores.methods} />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-accent" /> {confidence.label}</span>
            <span className="text-white/20">/</span>
            <span>{identity.label}</span>
            <span className="text-white/20">/</span>
            <span><ArrowUpRight className="mr-1 inline size-3.5 text-accent" />Strongest: {match.strongestSignals.map(formatSignalLabel).join(', ')}</span>
          </div>

          {topCaveat ? (
            <div className="border-l-2 border-amber-500/70 pl-3 text-xs leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">Check before outreach:</span> {topCaveat}
            </div>
          ) : null}

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setAuditOpen((current) => !current);
            }}
            aria-expanded={auditOpen}
            aria-controls={auditPanelId}
            className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-accent/10"
          >
            Why this score?
            <ChevronDown className={`size-4 transition-transform ${auditOpen ? 'rotate-180' : ''}`} />
          </button>

          {auditOpen ? (
            <div id={auditPanelId}>
              <ScoreAuditPanel match={match} />
            </div>
          ) : null}
        </div>

        <div className="flex flex-row flex-wrap gap-2 lg:flex-col lg:items-end">
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent/40 hover:bg-accent/10"
          >
            <Eye className="size-3.5" />
            View dossier
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleShortlist();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              isShortlisted
                ? 'border-accent/30 bg-accent/10 text-accent'
                : 'border-border text-muted-foreground hover:border-accent/40 hover:text-foreground'
            }`}
          >
            {isShortlisted ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
            {isShortlisted ? 'Shortlisted' : 'Shortlist'}
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleComparison();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              isCompared
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-border text-muted-foreground hover:border-accent/40 hover:text-foreground'
            }`}
          >
            {isCompared ? <CheckCircle2 className="size-3.5" /> : <GitCompareArrows className="size-3.5" />}
            {isCompared ? 'Selected' : 'Compare'}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Remove ${professor.fullName} from workspace`}
          >
            <Trash2 className="size-3.5" />
            Remove
          </button>
        </div>
      </div>
    </article>
  );
}

function ScoreMark({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-[58px] text-right">
      <p className="text-base font-bold text-accent">{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
    </div>
  );
}

function formatSignalLabel(signal: MatchResult['strongestSignals'][number]) {
  switch (signal) {
    case 'topic':
      return 'topic fit';
    case 'methods':
      return 'methods fit';
    case 'trajectory':
      return 'trajectory';
    case 'activity':
      return 'activity';
    case 'network':
      return 'network';
    case 'mentorship':
      return 'advising evidence';
    case 'careerAlignment':
      return 'career alignment';
    default:
      return signal;
  }
}
