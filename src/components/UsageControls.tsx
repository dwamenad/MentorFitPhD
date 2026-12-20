import { useState } from 'react';
import { disableUsage, enableUsage, readUsage } from '@/lib/usage';

export function UsageControls() {
  const [data, setData] = useState(readUsage);
  const [failed, setFailed] = useState(false);
  const total = data ? data.completed + data.partial + data.failed : 0;
  return <details className="text-sm" onToggle={() => setData(readUsage())}>
    <summary className="cursor-pointer py-3 font-semibold text-accent">Privacy and usage statistics</summary>
    <p>Optional counts and timings stay in this browser. No usage statistics are sent to MentorFit. They exclude names, searches, links and notes. After 30 days they expire and are cleared on next use. Turning statistics off erases them now.</p>
    <label className="flex min-h-11 items-center gap-2 font-semibold">
      <input type="checkbox" checked={!!data} onChange={e => {
        setFailed(!(e.target.checked ? enableUsage() : disableUsage()));
        setData(readUsage());
      }}/>Keep local usage statistics
    </label>
    {failed && <p role="alert">Browser storage unavailable. Check your site data settings.</p>}
    {data && <ul className="space-y-1">
      <li>Profile setup starts / finishes · {data.onboardingStarted} / {data.onboardingCompleted}</li>
      <li>Searches started · {data.discoveryStarted} · Complete {data.completed} · Partial {data.partial} · Failed {data.failed}</li>
      <li>Failure rate · {total ? Math.round(100 * data.failed / total) + '%' : '—'} · Recoveries {data.recovered}</li>
      <li>Mean search time · {total ? Math.round(data.latencyMs / total) + ' ms' : '—'}</li>
      <li>Sources successful / attempted · {data.successfulSources} / {data.attemptedSources}</li>
      <li>Profiles viewed · {data.resultInspected} · Useful {data.useful} · Not useful {data.notUseful}</li>
      <li>First save or useful rating · {data.activationSeconds == null ? '—' : data.activationSeconds + ' s after opt-in'}</li>
      <li>First useful rating · {data.usefulSeconds == null ? '—' : data.usefulSeconds + ' s after opt-in'}</li>
      <li>Saves {data.shortlistSaved} · Comparisons {data.compared} · Funding views {data.fundingOpened}</li>
      <li>Applications started / marked submitted · {data.applicationCreated} / {data.submitted}</li>
      <li>Returns after 30 minutes away · {data.returnVisit}</li>
    </ul>}
  </details>;
}
