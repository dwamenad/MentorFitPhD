import { AdmissionsExamples } from './dashboard/AdmissionsEvidence';
import { CheckCircle2, Scale } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { EvidenceMeter } from '@/components/ui/metric-card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scoreToTone } from '@/lib/design-tokens';
import { identityConfidenceToScore } from '@/lib/identity-resolution';
import type { MatchDimensionKey, MatchResult, Professor, StudentProfile } from '@/types';
import { DecisionBrief } from './dashboard/DecisionBrief';

type ComparisonMetricKey =
  | MatchDimensionKey
  | 'overallScore'
  | 'fitScore'
  | 'evidenceConfidenceScore'
  | 'identityConfidence'
  | 'sourceConfidence'
  | 'strongestSignal'
  | 'weakestSignal'
  | 'verify';

const DIMENSIONS: Array<{ key: ComparisonMetricKey; label: string }> = [
  { key: 'overallScore', label: 'Overall score' },
  { key: 'fitScore', label: 'Fit score' },
  { key: 'evidenceConfidenceScore', label: 'Evidence confidence' },
  { key: 'topic', label: 'Topic fit' },
  { key: 'methods', label: 'Methods fit' },
  { key: 'careerAlignment', label: 'Career alignment' },
  { key: 'activity', label: 'Activity' },
  { key: 'mentorship', label: 'Advising evidence' },
  { key: 'identityConfidence', label: 'Identity confidence' },
  { key: 'sourceConfidence', label: 'Source confidence' },
  { key: 'strongestSignal', label: 'Strongest signal' },
  { key: 'weakestSignal', label: 'Weakest signal' },
  { key: 'verify', label: 'Verify before outreach' },
];

export function ComparisonView({
  professors,
  matches,
  profile,
}: {
  professors: Professor[];
  matches: MatchResult[];
  profile: StudentProfile;
}) {
  if (professors.length === 0) {
    return (
      <div className="mf-panel rounded-2xl border-dashed py-20 text-center">
        <p className="text-sm text-muted-foreground">
          Go back to Ranked Results, select at least two professors for comparison, then reopen the compare view.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="mf-panel-strong rounded-2xl border border-border p-5 sm:p-6">
        <p className="flex items-center gap-2 text-xs font-semibold text-accent"><Scale aria-hidden="true" className="size-4" /> Comparison Summary</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Compare your advisor options</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Start with why each researcher might fit and one paper to read. Check admissions and recruiting separately before committing to an application.</p>
        {professors.length === 1 ? <p className="mt-3 text-sm text-muted-foreground">Add a second researcher to compare them.</p> : null}
      </section>

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {professors.map(professor => {
          const match = matches.find(entry => entry.professorId === professor.id);
          if (!match) return null;
          return (
            <article key={professor.id} className="mf-panel min-w-0 rounded-2xl border border-border p-4 sm:p-5">
              <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{professor.fullName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{[professor.institution, professor.country].filter(Boolean).join(' · ')}</p>
              <div className="mt-4"><DecisionBrief professor={professor} match={match} profile={profile} compare /></div>
              <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                Research fit <strong className="mr-3 text-foreground">{match.fitScore}/100</strong>
                Evidence confidence <strong className="text-foreground">{match.evidenceConfidenceScore}/100</strong>
              </p>
            </article>
          );
        })}
      </div>

      <AdmissionsExamples />

      <details className="mf-panel overflow-hidden rounded-2xl border border-border">
        <summary className="min-h-12 cursor-pointer px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-accent">Detailed scores and caveats</summary>
        <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-border bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-56 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Dimension</TableHead>
              {professors.map((professor) => (
                <TableHead key={professor.id} className="text-center text-sm font-bold text-foreground">
                  {professor.fullName}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {DIMENSIONS.map((dimension) => (
              <TableRow key={dimension.key} className="border-border hover:bg-muted/20">
                <TableCell className="text-xs font-semibold text-muted-foreground">{dimension.label}</TableCell>
                {professors.map((professor) => {
                  const match = matches.find((entry) => entry.professorId === professor.id);
                  const numericValue = getNumericMetricValue(professor, match, dimension.key);
                  const textValue = getTextMetricValue(professor, match, dimension.key);
                  const winner = getDimensionWinner(professors, matches, dimension.key);

                  return (
                    <TableCell key={professor.id} className="text-center">
                      {typeof numericValue === 'number' ? (
                        <div className="flex flex-col items-center gap-2">
                          <span className={`text-sm font-bold ${winner === professor.id ? 'text-accent' : 'text-foreground'}`}>
                            {numericValue}%
                          </span>
                          <EvidenceMeter value={numericValue} tone={winner === professor.id ? scoreToTone(numericValue) : 'neutral'} className="w-24" />
                          {winner === professor.id ? (
                            <Badge variant="outline" className="border-success/20 bg-success/10 text-success">
                              <CheckCircle2 className="mr-1 size-3" />
                              Strongest
                            </Badge>
                          ) : null}
                        </div>
                      ) : (
                        <p className="mx-auto max-w-56 text-sm leading-relaxed text-muted-foreground">{textValue}</p>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      </details>
    </div>
  );
}

function getDimensionWinner(
  professors: Professor[],
  matches: MatchResult[],
  key: ComparisonMetricKey,
) {
  if (getMetricKind(key) !== 'number') {
    return undefined;
  }

  const ranked = professors.flatMap(professor => {
    const value = getNumericMetricValue(professor, matches.find(entry => entry.professorId === professor.id), key);
    return typeof value === 'number' ? [{ id: professor.id, value }] : [];
  }).sort((a, b) => b.value - a.value);
  return ranked.length > 1 && ranked[0].value > ranked[1].value ? ranked[0].id : undefined;
}

function getMetricKind(key: ComparisonMetricKey) {
  return ['strongestSignal', 'weakestSignal', 'verify'].includes(key) ? 'text' : 'number';
}

function getNumericMetricValue(professor: Professor, match: MatchResult | undefined, key: ComparisonMetricKey) {
  if (!match) {
    return undefined;
  }

  if (key === 'overallScore') {
    return match.overallScore;
  }

  if (key === 'fitScore') {
    return match.fitScore;
  }

  if (key === 'evidenceConfidenceScore') {
    return match.evidenceConfidenceScore;
  }

  if (key === 'identityConfidence') {
    return identityConfidenceToScore(professor.identityResolution?.confidence ?? 'low');
  }

  if (key === 'sourceConfidence') {
    return Math.round((professor.sourceConfidence ?? 0.5) * 100);
  }

  if (key === 'strongestSignal' || key === 'weakestSignal' || key === 'verify') {
    return undefined;
  }

  return match.subscores[key];
}

function getTextMetricValue(_professor: Professor, match: MatchResult | undefined, key: ComparisonMetricKey) {
  if (!match) {
    return 'n/a';
  }

  if (key === 'strongestSignal') {
    return match.strongestSignals.map(formatSignalLabel).join(', ');
  }

  if (key === 'weakestSignal') {
    return formatSignalLabel(match.weakestSignal);
  }

  if (key === 'verify') {
    return match.scoreAudit.manualVerificationSuggestions[0] ?? match.scoreAudit.missingEvidence[0] ?? 'Review current work before outreach.';
  }

  return 'n/a';
}

function formatSignalLabel(signal: MatchDimensionKey) {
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
