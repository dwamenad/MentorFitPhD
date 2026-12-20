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
