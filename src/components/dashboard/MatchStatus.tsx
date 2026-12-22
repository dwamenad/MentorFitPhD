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
  return <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs [overflow-wrap:anywhere] sm:text-sm">
    <div><dt className="text-muted-foreground">{overview?'Topics and methods':'Research alignment'}</dt>
      <dd className="font-semibold text-accent">{alignmentLabel(match,professor)}</dd></div>
    <div><dt className="text-muted-foreground">Evidence quality</dt>
      <dd className="font-semibold">{verifiedFaculty(professor)?'Verified':'Partial'}</dd></div>
    <div><dt className="text-muted-foreground">Recruiting</dt>
      <dd className="font-semibold">{status}{status!=='Unknown' && record && ' · '+record.cycle}</dd></div>
  </dl>;
}
