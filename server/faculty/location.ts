import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const indexRoot = join(process.cwd(), '.data', 'faculty');
export const indexFile = join(indexRoot, 'capes.sqlite');
export function hasFacultyIndex() {
  return process.env.FACULTY_INDEX_ENABLED !== 'false';
}
export function hasBrazilIndex() {
  return process.env.FACULTY_INDEX_ENABLED !== 'false' && existsSync(indexFile);
}
