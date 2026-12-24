import { verifiedFaculty } from '@/lib/appointments';
import { getAdmissionRecord, recruitingStatus } from '@/lib/admissions-evidence';
import { alignmentLabel } from '@/lib/relevance';
import type { Professor, MatchResult, StudentProfile } from '@/types';

export function MatchStatus({ professor, match, profile, overview=false }: {
  overview?:boolean;
  professor: Professor; match: MatchResult; profile: StudentProfile;
}) {
  const record=getAdmissionRecord(professor);
  const status=recruitingStatus(record,profile);
  return <div className="@container"><dl className="grid gap-2 @sm:grid-cols-3 @max-sm:[&>div]:flex @max-sm:[&>div]:justify-between @max-sm:[&>div]:gap-2 @max-sm:[&_dd]:text-right rounded-xl bg-muted/60 px-3 py-2 text-xs [overflow-wrap:anywhere] sm:text-sm">
    <div><dt className="text-muted-foreground">{overview?'Topics and methods':'Research alignment'}</dt>
      <dd className="font-semibold text-accent">{alignmentLabel(match,professor)}</dd></div>
    <div><dt className="text-muted-foreground">Faculty listing</dt>
      <dd className="font-semibold">{verifiedFaculty(professor)?'Documented':'Unverified'}</dd></div>
    <div><dt className="text-muted-foreground">Recruiting</dt>
      <dd className="font-semibold">{status}{status!=='Unknown' && record && ' · '+record.cycle}</dd></div>
  </dl></div>;
}
