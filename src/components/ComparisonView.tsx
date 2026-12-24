import { affiliationLabel, programTerms } from '@/lib/appointments';
import { alignmentLabel } from '@/lib/relevance';
import { getAdmissionRecord, recruitingStatus } from '@/lib/admissions-evidence';
import { doctoral } from '@/lib/relevance';



import { grants } from '@/lib/applications';
import { directoryEntry } from '@/lib/opportunities';
import { rankedReadings } from '@/lib/decision-brief';
import type { MatchResult, Professor, StudentProfile } from '@/types';

export function ComparisonView({
  professors,
  matches,
  profile,onRemove,hide,setHide,priority,setPriority,
}: {
  hide:boolean;
  setHide:(value:boolean)=>void;
  priority:string;
  setPriority:(value:string)=>void;
  onRemove:(id:string)=>void;
  professors: Professor[];
  matches: MatchResult[];
  profile: StudentProfile;
}) {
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
      'Research fit':match?alignmentLabel(match,p):'Unknown',
      'Recruiting':recruitingStatus(getAdmissionRecord(p),profile),
      'Relevant papers':String(papers.length),
      'Research methods':[...new Set(papers.flatMap(item=>item.publication.methods))].slice(0,6).join(', ') || 'Unknown',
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
        <h1 className="text-3xl">Compare advisors</h1>
        <label className="my-3 flex flex-wrap items-center gap-3 text-sm">Show first<select className="rounded-lg border bg-background p-2" value={priority} onChange={e=>setPriority(e.target.value)}>
          {Object.keys(rows[0]).map(key=><option key={key}>{key}</option>)}
        </select></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={hide} onChange={e=>setHide(e.target.checked)}/>Hide identical rows</label>
        <p className="text-sm text-muted-foreground">{professors.length===1?'Add a second advisor to see differences.':'Highlighted rows differ. Grants do not confirm student funding.'}</p>
      </section>
      {hide && professors.length>1 && new Set(rows.map(row=>JSON.stringify(row))).size===1 &&
        <p role="status">All criteria are identical. Uncheck Hide identical rows to view them.</p>}
      <div className="mf-panel max-w-full overflow-x-auto rounded-2xl border" role="region" aria-label="Application comparison" tabIndex={0}>
        <table className="w-full border-separate border-spacing-0 text-left text-sm [overflow-wrap:anywhere]">
          <caption className="sr-only">Application details</caption>
          <thead><tr><th scope="col" className="sticky top-0 left-0 z-20 min-w-24 border-r border-b bg-card p-2 sm:min-w-32 sm:p-3">Check</th>{professors.map(p =>
            <th key={p.id} aria-label={p.fullName} scope="col" className="sticky top-0 z-10 min-w-52 border-b bg-card p-3">{p.fullName}
              <div className="flex items-center gap-4 text-xs font-medium text-accent">
                <a aria-label={'View profile for '+p.fullName} className="py-4 underline" id={'view-'+p.id} href={'#researcher/'+encodeURIComponent(p.id)}>View profile</a>
                <button aria-label={'Remove '+p.fullName+' from comparison'} className="min-h-11 underline" onClick={()=>onRemove(p.id)}>Remove</button>
              </div></th>)}</tr></thead>
          <tbody>{(Object.keys(rows[0]) as (keyof typeof rows[number])[]).filter(key=>!hide || rows.length===1 || new Set(rows.map(row=>row[key])).size>1)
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
