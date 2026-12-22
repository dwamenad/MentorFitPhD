import { ArrowUpRight } from 'lucide-react';
import type { Professor } from '@/types';
import { admissionRecords, formatApplication, getAdmissionRecord, type AdmissionRecord } from '@/lib/admissions-evidence';
import { SectionLabel } from '@/components/ui/metric-card';

const sourceClass = 'inline-flex min-h-8 items-center gap-1 font-semibold text-accent underline decoration-accent/40 underline-offset-4';

function RecordDetails({ record }: { record: AdmissionRecord }) {
  const application = formatApplication(record);
  return (
    <div className="space-y-2 text-xs leading-relaxed">
      <p className="font-semibold">{record.track} · {record.cycle}</p>
      <dl className="grid gap-2 rounded-lg border border-border bg-background/40 p-3">
        <div><dt className="text-muted-foreground">Advisor recruiting</dt>
          <dd className="font-semibold">{record.recruiting === 'listed' ? 'Listed as recruiting when checked' : 'Not recruiting for this cycle'}</dd></div>
        <div><dt className="text-muted-foreground">Program applications</dt>
          <dd className="font-semibold">{application.label}{application.date ? ` · ${application.date}` : ''}</dd></div>
      </dl>
      {record.note && <p className="text-muted-foreground">{record.note}</p>}
      <div className="flex flex-wrap gap-x-3">
        <a className={sourceClass} href={record.recruitingUrl} target="_blank" rel="noreferrer">Recruiting source <ArrowUpRight aria-hidden="true" className="size-3" /></a>
        <a className={sourceClass} href={record.admissionsUrl} target="_blank" rel="noreferrer">Program admissions <ArrowUpRight aria-hidden="true" className="size-3" /></a>
      </div>
      <p className="text-muted-foreground">Sources checked {record.checked}.</p>
    </div>
  );
}

export function AdmissionsEvidence({ professor }: { professor: Professor }) {
  const record = getAdmissionRecord(professor);
  if (!record) return (
    <dl className="grid grid-cols-2 gap-3 text-xs">
      <div><dt className="text-muted-foreground">Advisor recruiting</dt><dd className="mt-1 font-semibold">Not verified</dd></div>
      <div><dt className="text-muted-foreground">How to apply</dt><dd className="mt-1 font-semibold">Check program admissions</dd></div>
    </dl>
  );
  return <RecordDetails record={record} />;
}

export function AdmissionsExamples() {
  return (
    <details className="min-w-0 rounded-xl border border-border bg-muted/20">
      <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">See four sourced admissions examples</summary>
      <div className="space-y-3 px-3 pb-3">
        <p className="text-xs text-muted-foreground">These dated examples cover Fall 2027. Check application deadlines and funding separately.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          {admissionRecords.map(record => <article key={record.id} className="space-y-2 rounded-xl border border-border bg-card p-3">
            <h3 className="text-sm font-bold">{record.advisor}</h3>
            <p className="text-xs text-muted-foreground">{record.institution}</p>
            <RecordDetails record={record} />
          </article>)}
        </div>
      </div>
    </details>
  );
}

export function AdmissionsPanel({ professor }: { professor: Professor }) {
  if (!getAdmissionRecord(professor)) return null;
  return <section aria-label="Can I still apply?" className="min-w-0 space-y-3 rounded-2xl border border-border bg-background/45 p-4">
    <SectionLabel muted>Can I still apply?</SectionLabel>
    {getAdmissionRecord(professor) && <AdmissionsEvidence professor={professor} />}

  </section>;
}
