import { affiliationLabel } from '@/lib/appointments';
import { getAdmissionRecord } from '@/lib/admissions-evidence';
import { useState } from 'react';
import { doctoral } from '@/lib/relevance';
import { AdmissionsExamples } from './dashboard/AdmissionsEvidence';
import { Scale } from 'lucide-react';

import { grants } from '@/lib/applications';
import { directoryEntry } from '@/lib/opportunities';
import { rankedReadings } from '@/lib/decision-brief';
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
  profile,onRemove,
}: {
  onRemove:(id:string)=>void;
  professors: Professor[];
  matches: MatchResult[];
  profile: StudentProfile;
}) {
  const [priority,setPriority]=useState('Topic overlap');
  if (professors.length === 0) {
    return (
      <div className="mf-panel rounded-2xl border-dashed py-20 text-center">
        <p className="text-sm text-muted-foreground">
          Go back to Ranked Results, select at least two professors for comparison, then reopen the compare view.
        </p>
      </div>
    );
  }

  const rows = professors.map(p => {
    const match = matches.find(m => m.professorId === p.id);
    const admission=getAdmissionRecord(p);
    const papers = rankedReadings(p, profile).filter(item=>item.score>=55);
    const terms = [...new Set(papers.flatMap(item => item.sharedTerms))];
    const methods = [...new Set(papers.flatMap(item => item.sharedMethods))];
    return {
      'Doctoral eligibility': doctoral(p)?'Directory evidence':'Unknown',
      'Topic overlap': terms.slice(0, 6).join(', ') || (papers.length ? 'No shared terms found' : 'Unknown'),
      'Shared methods': !profile.methods.length ? 'No preference' : methods.join(', ') ||
        (p.publications.some(item => item.methods.length) ? 'No overlap found' : 'Unknown'),
      'Evidence': papers.length ? papers.length + ' papers · ' + (p.retrievedAt?.slice(0, 10) || 'date unknown') : 'Unknown',
      'Recruiting': admission ? admission.cycle+' · '+admission.recruiting+' · checked '+admission.checked : 'Unknown · ' + ([profile.entryTerm, profile.entryYear].filter(Boolean).join(' ') || 'cycle unspecified'),
      'Documented grants': grants(p),
      'Program': directoryEntry(p)?.program || (p.application?.program ? 'My link · ' + p.application.program : 'Unknown'),
      'Affiliation source':affiliationLabel(p),
      'Location': [p.institution, p.country].filter(Boolean).join(' · ') || 'Unknown',
      'My deadline': p.application?.deadline || 'Unknown',
      'Unresolved checks': match?.scoreAudit.manualVerificationSuggestions[0] || 'Confirm supervision and funding',
    };
  });
  return (
    <div className="space-y-5">
      <section className="mf-panel-strong rounded-2xl border border-border p-5 sm:p-6">
        <p className="flex items-center gap-2 text-xs font-semibold text-accent"><Scale aria-hidden="true" className="size-4" /> Comparison Summary</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Compare your advisor options</h1>
        <label className="my-3 flex flex-wrap items-center gap-3 text-sm">Show first<select className="rounded-lg border bg-background p-2" value={priority} onChange={e=>setPriority(e.target.value)}>
          {Object.keys(rows[0]).filter(key=>rows.some(row=>!row[key as keyof typeof row].startsWith('Unknown'))).map(key=><option key={key}>{key}</option>)}
        </select></label>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Start with why each researcher might fit and one paper to read. Check admissions and recruiting separately before committing to an application.</p>
        {professors.length === 1 ? <p className="mt-3 text-sm text-muted-foreground">Add a second researcher to compare them.</p> : null}
      </section>

      <AdmissionsExamples />
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {professors.map(professor => {
          const match = matches.find(entry => entry.professorId === professor.id);
          if (!match) return null;
          return (
            <article key={professor.id} className="mf-panel min-w-0 rounded-2xl border border-border p-4 sm:p-5">
              <button className="float-right min-h-10 px-2 text-sm text-accent underline" onClick={()=>onRemove(professor.id)}>Remove</button>
              <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{professor.fullName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{[professor.institution, professor.country].filter(Boolean).join(' · ')}</p>
              <div className="mt-4"><DecisionBrief professor={professor} match={match} profile={profile} compare /></div>
              <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                Research fit <strong className="mr-3 text-foreground">{professor.publications.length ? match.fitScore + "/100" : "Unknown"}</strong>
                Evidence confidence <strong className="text-foreground">{match.evidenceConfidenceScore}/100</strong>
              </p>
            </article>
          );
        })}
      </div>

      <div className="mf-panel max-w-full overflow-x-auto rounded-2xl border" role="region" aria-label="Application comparison" tabIndex={0}>
        <table className="w-full text-left text-sm [overflow-wrap:anywhere]">
          <caption className="p-4 text-left">Application details · Highlighted rows differ. Grants do not confirm a funded position.</caption>
          <thead><tr><th scope="col" className="min-w-32 p-3">Check</th>{professors.map(p =>
            <th key={p.id} scope="col" className="min-w-52 p-3">{p.fullName}</th>)}</tr></thead>
          <tbody>{(Object.keys(rows[0]) as (keyof typeof rows[number])[]).filter(key=>rows.some(row=>!row[key].startsWith('Unknown')))
            .sort((a,b)=>Number(b===priority)-Number(a===priority)).map(key =>
            <tr key={key} className={new Set(rows.map(row => row[key])).size > 1 ? 'bg-accent/10' : ''}>
              <th scope="row" className="border-t p-3">{key}</th>
              {rows.map((row, i) => <td key={professors[i].id} className={'border-t p-3 align-top whitespace-pre-wrap ' +
                (row[key].startsWith('Unknown') ? 'font-semibold text-muted-foreground' : '')}>{row[key]}</td>)}
            </tr>)}</tbody>
        </table>
      </div>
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


                  return (
                    <TableCell key={professor.id} className="text-center">
                      {typeof numericValue === 'number' ? (
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-sm font-bold">{numericValue}%</span>
                          <EvidenceMeter value={numericValue} tone={scoreToTone(numericValue)} className="w-24" />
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

function getNumericMetricValue(professor: Professor, match: MatchResult | undefined, key: ComparisonMetricKey) {
  if (!match) {
    return undefined;
  }

  if (!professor.publications.length && ['overallScore','fitScore','topic','methods','careerAlignment','activity','mentorship'].includes(key)) return undefined;
  if (key === 'methods' && match.assessment?.methods == null) return undefined;
  if (key === 'sourceConfidence' && professor.sourceConfidence == null) return undefined;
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
    return 'Unknown';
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

  return 'Unknown';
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
