export type AwardSource = 'nih' | 'nsf';

export interface AwardRecord {
  id: string;
  title: string;
  institution: string;
  role: 'Contact PI' | 'Listed PI' | 'PI' | 'Co-PI';
  startDate: string | null;
  endDate: string | null;
  budgetStart?: string | null;
  budgetEnd?: string | null;
  amountUSD?: number;
  fiscalYear?: number;
  url: string;
}

export interface AwardResult {
  checkedAt?: string;
  partial?: boolean;
  source: AwardSource;
  status: 'matched' | 'no-match' | 'unavailable' | 'ambiguous';
  awards: AwardRecord[];
}
