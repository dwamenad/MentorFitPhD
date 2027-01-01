export const latestYear = 2024;
export const pageSize = 10;
export function capesSource(year: number) {
  const release = year >= 2021 ? '2021-a-2024' : '2017-a-2020';
  return 'https://dadosabertos.capes.gov.br/dataset/' + release + '-docentes-da-pos-graduacao-stricto-sensu-no-brasil';
}

export type Appointment = {
  institution: string; acronym: string; program: string; field: string;
  role: 'Permanent' | 'Collaborating' | 'Visiting'; doctoral: boolean;
};
export type FacultyRecord = {
  name: string; year: number; appointments: Appointment[];
};
export type DirectoryPage = {
  records: FacultyRecord[]; more: boolean; profiles: number; latest: number; built: string;
};

export const countries = {
  US: 'United States', CA: 'Canada', GB: 'United Kingdom', AU: 'Australia', FR: 'France',
};
export type Supervisor = {
  name: string; country: keyof typeof countries; field: string; institution: string;
  matchedResearch?: string;
  research?: {identity?:{orcid:string;author:string;evidence:string;expires:string;added:string[]};source:string;checked:string;interests:string[];publications:import('../types.js').Publication[]};
  candidate?: import('../types.js').Professor;
  semanticProfile?:boolean; discoveryRank?:number; topicStrength?:number; profileUrl?: string; connection?: 'field'|'topic'; grant?: boolean; confirmed: boolean; role: string; source: string; checked: string;
};
export type School = {
  id:string; name:string; city:string; state:string; fields:string[]; host:string;
  faculty2023:number | null; listed:number; eligible:number; leads:number;
};
export type FacultyPage = Omit<DirectoryPage,'records'> & { total?: number; confirmed?: number; records: (FacultyRecord | Supervisor | School)[] };
