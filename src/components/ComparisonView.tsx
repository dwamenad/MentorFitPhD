import { CheckCircle2, Scale } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { EvidenceMeter, MetricCard, SectionLabel, StatusPill } from '@/components/ui/metric-card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { scoreToTone } from '@/lib/design-tokens';
import { identityConfidenceToScore } from '@/lib/identity-resolution';
import { formatDisplayBand, getConfidenceMeta, getIdentityMeta, getProvenanceBadges } from '@/lib/provenance';
import type { MatchDimensionKey, MatchResult, Professor } from '@/types';
import { RadarChartComponent } from './RadarChart';
import { SourceBadgeRow } from './dashboard/SourceBadgeRow';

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

const SUMMARY_DIMENSIONS: Array<{ key: ComparisonMetricKey; label: string }> = [
  { key: 'topic', label: 'Topic fit' },
  { key: 'methods', label: 'Methods fit' },
  { key: 'careerAlignment', label: 'Career alignment' },
  { key: 'trajectory', label: 'Research trajectory' },
  { key: 'activity', label: 'Activity' },
];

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
}: {
  professors: Professor[];
  matches: MatchResult[];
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

  const summaryWinners = SUMMARY_DIMENSIONS.map((dimension) => {
    const sorted = [...professors]
      .map((professor) => {
        const match = matches.find((entry) => entry.professorId === professor.id);
        const value = getNumericMetricValue(professor, match, dimension.key) ?? 0;
        return {
          professor,
          value,
        };
      })
      .sort((left, right) => right.value - left.value);

    return {
      label: dimension.label,
      professor: sorted[0]?.professor,
      value: sorted[0]?.value ?? 0,
    };
  });

  return (
    <div className="space-y-8">
      {professors.length === 1 ? (
        <div className="mf-panel rounded-2xl border-dashed p-4 text-sm text-muted-foreground">
          Comparison becomes much more meaningful with at least two researchers in the set.
        </div>
      ) : null}

      <section className="mf-panel-strong rounded-[28px] p-6">
        <div className="flex items-center gap-2">
          <Scale className="size-4 text-accent" />
          <SectionLabel>Comparison Summary</SectionLabel>
        </div>
        <div className="mt-5 grid gap-3 lg:grid-cols-5">
          {summaryWinners.map((winner) => (
            <div key={winner.label}>
              <MetricCard
                label={winner.label}
                value={winner.professor?.fullName ?? 'n/a'}
                detail={`${winner.value}% best visible signal`}
                tone={scoreToTone(winner.value)}
                barValue={winner.value}
              />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        {professors.map((professor) => {
          const match = matches.find((entry) => entry.professorId === professor.id);
          if (!match) {
            return null;
          }

          const confidence = getConfidenceMeta(match);
          const identity = getIdentityMeta(professor);

          return (
            <div key={professor.id} className="mf-panel rounded-[28px] p-5">
              <div className="rounded-2xl border border-border/50 bg-muted/20 p-2">
                <RadarChartComponent match={match} size={160} />
              </div>

              <div className="mt-4">
                <h4 className="text-lg font-bold">{professor.fullName}</h4>
                <p className="mt-1 text-sm text-muted-foreground">{[professor.institution, professor.country].filter(Boolean).join(' • ')}</p>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <div>
                  <p className="mf-muted-kicker">Overall score</p>
                  <p className="mt-2 text-3xl font-bold text-accent">{match.overallScore}</p>
                </div>
                <div className="text-right">
                  <StatusPill tone={scoreToTone(match.fitScore)}>{formatDisplayBand(match.displayBand)}</StatusPill>
                  <p className="text-xs text-muted-foreground">Fit {match.fitScore} • Evidence {match.evidenceConfidenceScore}</p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <Badge variant="outline" className="justify-center rounded-full border-accent/20 bg-accent/10 text-accent">
                  {confidence.label}
                </Badge>
                <Badge variant="outline" className="justify-center rounded-full border-border bg-background/40">
                  {identity.label}
                </Badge>
              </div>

              <div className="mt-4">
                <SourceBadgeRow badges={getProvenanceBadges(professor)} />
              </div>

              <div className="mt-4 space-y-2">
                {match.evidence.slice(0, 2).map((item) => (
                  <div key={item} className="rounded-xl border border-border bg-background/45 p-3 text-sm leading-relaxed">
                    {item}
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                <p className="mf-muted-kicker">Primary caution</p>
                <p className="mt-2 text-sm leading-relaxed">{match.caveats[0] ?? 'No major caveat recorded.'}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mf-panel overflow-hidden rounded-[28px]">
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

  return [...professors]
    .map((professor) => {
      const match = matches.find((entry) => entry.professorId === professor.id);
      const value = getNumericMetricValue(professor, match, key) ?? 0;
      return {
        professorId: professor.id,
        value,
      };
    })
    .sort((left, right) => right.value - left.value)[0]?.professorId;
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
