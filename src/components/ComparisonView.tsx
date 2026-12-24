import { affiliationLabel, programTerms } from '@/lib/appointments';
import { MatchStatus } from './dashboard/MatchStatus';
import { useState } from 'react';
import { doctoral } from '@/lib/relevance';

import { Scale } from 'lucide-react';

import { grants } from '@/lib/applications';
import { directoryEntry } from '@/lib/opportunities';
import { rankedReadings } from '@/lib/decision-brief';
import type { MatchResult, Professor, StudentProfile } from '@/types';
import { DecisionBrief } from './dashboard/DecisionBrief';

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
      <div className="mf-panel rounded-2xl border-dashed px-4 py-12 text-center">
        <h1 className="mb-2 text-2xl font-semibold">Choose advisors to compare</h1>
        <p className="text-sm text-muted-foreground">
          Select Compare on two to four researcher cards in Discover or Shortlist.
        </p>
      </div>
    );
  }

  const rows = professors.map(p => {
    const match = matches.find(m => m.professorId === p.id);

    const papers = rankedReadings(p, profile).filter(item=>item.score>=55);
    const terms = [...new Set(papers.flatMap(item => item.sharedTerms))];
    const methods = [...new Set(papers.flatMap(item => item.sharedMethods))];
    return {
      'Doctoral eligibility': doctoral(p)?'Directory evidence':'Unknown',
      'Topic overlap': terms.slice(0, 6).join(', ') || (papers.length ? 'No shared terms found' : 'Unknown'),
      'Shared methods': !profile.methods.length ? 'No preference' : methods.join(', ') ||
        (p.publications.some(item => item.methods.length) ? 'No overlap found' : 'Unknown'),
      'Evidence': papers.length ? papers.length + ' papers · ' + (p.retrievedAt?.slice(0, 10) || 'date unknown') : 'Unknown',
      'Documented grants': grants(p),
      'Program': directoryEntry(p)?.program || (p.application?.program ? 'My link · ' + p.application.program : 'Unknown'),
      'Affiliation source':affiliationLabel(p),
      'Location': [p.institution, p.country].filter(Boolean).join(' · ') || 'Unknown',
      'Program deadline': programTerms(p,profile)?.deadline || 'Unknown',
      'Program funding': programTerms(p,profile)?.support || 'Unknown',
      'My deadline': p.application?.deadline || 'Unknown',
      'Unresolved checks': p.directory ? 'Verify doctoral supervision and openings for your entry cycle with the department.' : match?.scoreAudit.manualVerificationSuggestions[0] || 'Confirm supervision and funding',
    };
  });
  return (
    <div className="space-y-5">
      <section className="mf-panel-strong rounded-xl border border-border p-4 sm:p-6">
        <p className="flex items-center gap-2 text-xs font-semibold text-accent"><Scale aria-hidden="true" className="size-4" /> Comparison Summary</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Compare your advisor options</h1>
        <label className="my-3 flex flex-wrap items-center gap-3 text-sm">Show first<select className="rounded-lg border bg-background p-2" value={priority} onChange={e=>setPriority(e.target.value)}>
          {Object.keys(rows[0]).filter(key=>rows.some(row=>!row[key as keyof typeof row].startsWith('Unknown'))).map(key=><option key={key}>{key}</option>)}
        </select></label>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Start with why each researcher might fit and one paper to read. Check admissions and recruiting separately before committing to an application.</p>
        {professors.length === 1 ? <p className="mt-3 text-sm text-muted-foreground">Add a second researcher to compare them.</p> : null}
      </section>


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
              <div className="mt-3"><MatchStatus professor={professor} match={match} profile={profile}/></div>
            </article>
          );
        })}
      </div>

      <p className="text-sm text-muted-foreground">Application details · Highlighted rows differ. Scroll across for advisors and down for more checks. Grants do not confirm a funded position.</p>
      <div className="mf-panel max-h-[65dvh] max-w-full overflow-auto rounded-2xl border" role="region" aria-label="Application comparison" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-left text-sm [overflow-wrap:anywhere]">
          <caption className="sr-only">Application details</caption>
          <thead><tr><th scope="col" className="sticky top-0 left-0 z-20 min-w-24 border-r border-b bg-card p-2 sm:min-w-32 sm:p-3">Check</th>{professors.map(p =>
            <th key={p.id} scope="col" className="sticky top-0 z-10 min-w-52 border-b bg-card p-3">{p.fullName}</th>)}</tr></thead>
          <tbody>{(Object.keys(rows[0]) as (keyof typeof rows[number])[]).filter(key=>rows.some(row=>!row[key].startsWith('Unknown')))
            .sort((a,b)=>Number(b===priority)-Number(a===priority)).map(key =>
            <tr key={key} className={new Set(rows.map(row => row[key])).size > 1 ? 'bg-accent/10' : ''}>
              <th scope="row" className="sticky left-0 border-t border-r bg-card p-2 sm:p-3">{key}</th>
              {rows.map((row, i) => <td key={professors[i].id} className={'border-t p-3 align-top whitespace-pre-wrap ' +
                (row[key].startsWith('Unknown') ? 'font-semibold text-muted-foreground' : '')}>{row[key]}</td>)}
            </tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
