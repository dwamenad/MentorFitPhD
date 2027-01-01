import {faculty} from '../server/faculty/coverage'
import {writeFileSync} from 'node:fs'
const rows=[...faculty()].filter(p=>!p.grant && Date.parse(p.checked)<=Date.now() && Date.now()-Date.parse(p.checked)<180*86400000 && (!p.expiry || Date.parse(p.expiry)>Date.now()))
console.log(rows.length)
writeFileSync('.cache/facultyrows.json',JSON.stringify(rows))
