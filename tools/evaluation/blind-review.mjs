// A reviewer sees the search topic and public evidence, without model scores,
// rank, cohort labels, or benchmark inclusion. No data leaves the browser.
import {readFileSync,writeFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
const dir=process.argv[2]||'output/benchmark/candidate';
const results=JSON.parse(readFileSync(dir+'/results.json'));
const rows=results.flatMap(r=>r.initial.slice(0,20).map(({name,school,source})=>({q:r.q,name,school,source})));
for(let n=rows.length-1;n>0;n--){const j=randomInt(n+1);[rows[n],rows[j]]=[rows[j],rows[n]]}
const enc=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const cards=rows.map(({name,school,source,q},i)=>{
 if(!source.startsWith('https://'))throw Error('Missing source');
 return `<article><div><b>${enc(q)}</b><br><a target="_blank" rel="noreferrer" href="${enc(source)}">${enc(name)} ↗</a><br><small>${enc(school)}</small></div><select aria-label="Relevance for ${enc(name)}"><option value="">Choose a rating</option><option>Direct</option><option>Adjacent</option><option>Unrelated</option><option>Wrong identity</option><option>Insufficient evidence</option></select><input aria-label="Notes for ${enc(name)}" placeholder="Evidence or second source"></article>`;
}).join('');
writeFileSync(dir+'/blind-review.html',`<!DOCTYPE html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>US faculty review</title>
<style>body{font:16px/1.5 system-ui;color:#172536;max-width:920px;margin:5vw auto;padding:16px}article,header{display:flex;gap:15px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #ccd4de;padding:20px 0}div{flex:1 0 230px}a{color:#06605a}b{text-transform:capitalize}select,input,button{padding:12px;border:1px solid #9daaba;border-radius:8px;background:white}header{position:sticky;top:0;background:white;justify-content:space-between}button{background:#103c3a;color:white;cursor:pointer}small{color:#425662}</style>
<h1>US faculty relevance review</h1><p>Check each university source and verify the name and campus. Choose Direct for explicit research in the field or a clear subfield, Adjacent for related work only, and Unrelated for conflicting subject matter. A department heading alone is insufficient. Record the strongest evidence. Mark incorrect affiliations or people as Wrong identity.</p>
<p>Results from ten searches are shuffled. Review every returned card up to 20 per search. This set contains ${rows.length} cards. Ratings remain in this browser. Download a copy before closing.</p><header><strong></strong><button>Download ratings</button></header>${cards}
<script>
const rows=Array.from(document.querySelectorAll('article'));
function records(){return rows.map(r=>({field:r.querySelector('b').textContent,name:r.querySelector('a').textContent.slice(0,-2),source:r.querySelector('a').href,rating:r.querySelector('select').value,notes:r.querySelector('input').value}))}
function update(){const a=records(),count=a.filter(x=>x.rating).length;document.querySelector('strong').textContent=count+' / '+a.length+' reviewed'+(count===a.length?' · '+a.filter(x=>x.rating==='Direct').length+' direct · '+a.filter(x=>x.rating==='Wrong identity').length+' wrong identities':'');try{localStorage.setItem('faculty-review-v1',JSON.stringify(a))}catch{}}
try{const prior=JSON.parse(localStorage.getItem('faculty-review-v1')||'[]');records().forEach((x,i)=>{const y=prior.find(v=>v.field===x.field&&v.source===x.source&&v.name===x.name);if(y){rows[i].querySelector('select').value=y.rating;rows[i].querySelector('input').value=y.notes}})}catch{}
document.addEventListener('input',update);update();document.querySelector('button').onclick=()=>{const a=document.createElement('a');a.download='ratings.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(records(),null,2)],{type:'application/json'}));a.click();URL.revokeObjectURL(a.href)}
</script></html>`);
