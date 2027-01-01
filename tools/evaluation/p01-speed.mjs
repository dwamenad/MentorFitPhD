const t=performance.now();
const {directoryDiscovery}=await import('../../server/faculty/research.ts');
const ms=[performance.now()-t];
for(const q of ['visual attention','sleep disorders','behavioral economics','language development','organic chemistry','quantum optics','social cognition','robotics','environmental policy','computational biology']){
 const st=performance.now();directoryDiscovery({preferredCountries:['US'],field:'Any discipline',researchInterests:q,methods:[]},false);ms.push(Math.round(performance.now()-st))
}
console.log(JSON.stringify(ms))
