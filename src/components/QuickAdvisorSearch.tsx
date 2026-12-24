import { recordUsage } from '@/lib/usage';
import { useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { DiscoverySearch } from './DiscoverySearch';
import { SUPPORTED_COUNTRIES, isSupportedCountryCode, type SupportedCountryCode } from '@/lib/countries';
import { METHOD_GROUPS, ANY_DISCIPLINE, getPreferencePreset } from '@/lib/profile-config';
import type { StudentProfile } from '@/types';

export function guestProfile(researchInterests: string, country: SupportedCountryCode | '', example: boolean): StudentProfile {
  return {
    id: crypto.randomUUID(),
    name: example ? 'Example search' : 'Guest researcher',
    field: example ? 'Psychology' : ANY_DISCIPLINE,
    researchInterests,
    methods: example ? ['EEG', 'fMRI'] : [],
    interestTags: example ? ['Working memory', 'Selective attention'] : [],
    careerGoal: 'Other',
    preferredCountries: country ? [country] : [],
    preferencePreset: 'balanced',
    preferences: { ...getPreferencePreset('balanced').weights },
  };
}

export function QuickAdvisorSearch({ hasSavedProfile, onSearch, onAdvanced, onAdvisor }: {
  hasSavedProfile?:boolean;

  onAdvisor?:import('./FacultyDirectory').AdvisorAction;
  onSearch: (profile: StudentProfile) => void;
  onAdvanced: () => void;
}) {
  const [method,setMethod]=useState("");
  const [topic, setTopic] = useState('');
  const [country, setCountry] = useState<SupportedCountryCode | ''>('');
  const [error, setError] = useState('');

  const submitted = useRef(false);

  function start(profile: StudentProfile) {
    if (submitted.current) return;
    submitted.current = true;
    recordUsage('onboardingStarted');
    onSearch(profile);
  }

  function submit() {
    if (topic.trim().length < 2) {
      setError('Enter at least two characters to search.');
      document.getElementById('quick-search-topic')?.focus();
      return;
    }
    start({...guestProfile(topic.trim(), country, false),methods:method?[method]:[]});
  }

  return (
    <form onSubmit={e=>{e.preventDefault();submit()}} noValidate aria-label="Quick advisor search" className="max-w-2xl text-left">
      <label htmlFor="quick-search-topic" className="mb-2 block text-sm font-semibold">Search by topic, name, university, department or public profile URL</label>
      <p id="quick-search-hint" className="mb-3 text-sm text-muted-foreground">Use public terms only. Searches go to public academic services.</p>
      <DiscoverySearch value={topic} setValue={v=>{setTopic(v);setError('')}} landing country={country} onAdvisor={onAdvisor} onTopic={submit} validationError={error}>
        <div className="min-w-0 flex-1">
          <label htmlFor="quick-search-country" className="block text-xs font-semibold">Country <span className="font-normal text-muted-foreground">(optional)</span></label>
          <select id="quick-search-country" name="country" value={country} onChange={event => {
            const value = event.target.value;
            const selected = isSupportedCountryCode(value) ? value : '';
            setCountry(selected);

          }} className="mt-1 min-h-11 w-full rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <option value="">Any country</option>
            {SUPPORTED_COUNTRIES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
        <label className="min-w-0 flex-1 text-xs font-semibold">Method
          <select className="mt-1 block min-h-11 w-full rounded-lg border bg-card px-2 text-sm font-normal" value={method} onChange={e=>setMethod(e.target.value)}>
            <option value="">Any method</option>
            {METHOD_GROUPS.flatMap(g=>g.methods).map(m=><option key={m}>{m}</option>)}
          </select>
        </label>
      </DiscoverySearch>
      <div className="mt-3 flex flex-wrap gap-2">{['Cognitive neuroscience','Artificial intelligence','Public health'].map(t=>
        <button type="button" key={t} className="rounded-full border px-3 py-2 text-xs text-accent hover:bg-muted" onClick={()=>{setTopic(t);setError('')}}>{t}</button>)}</div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <button type="button" onClick={() => start(guestProfile('working memory and selective attention', country, true))}
          className="inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          Try an example <ArrowRight aria-hidden="true" className="size-3.5" />
        </button>
        <button type="button" onClick={onAdvanced} aria-label={hasSavedProfile?"Return to workspace":undefined} className="min-h-11 rounded px-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent">{hasSavedProfile?'Workspace':'Add research preferences'}</button>
      </div>
    </form>
  );
}
