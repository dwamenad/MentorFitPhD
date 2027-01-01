import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {entries,candidateVersion} from '../server/faculty/candidates';
const rows=entries().filter(e=>e.row[5] && Number.isFinite(e.start) && Number.isFinite(e.end));
writeFileSync('server/faculty/us-title-index.json.gz',gzipSync(JSON.stringify({version:candidateVersion(),rows})));
console.log(rows.length,'dated title rows');
