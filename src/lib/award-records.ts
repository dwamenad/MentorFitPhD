export type AwardSource = 'nih' | 'nsf';

export interface AwardRecord {
  id: string;
  title: string;
  institution: string;
  role: 'Contact PI' | 'Listed PI' | 'PI' | 'Co-PI';
  startDate: string | null;
  endDate: string | null;
  url: string;
}

export interface AwardResult {
  source: AwardSource;
  status: 'matched' | 'no-match' | 'unavailable' | 'ambiguous';
  awards: AwardRecord[];
}
