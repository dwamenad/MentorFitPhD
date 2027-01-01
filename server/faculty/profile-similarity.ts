import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

function load(){
  const data:{width:number;keys:string[];terms:string[];stop:string[];projection:string;vectors:string}=
    JSON.parse(gunzipSync(readFileSync('server/faculty/us-profile-vectors.json.gz')).toString());
  const bytes=Buffer.from(data.projection,'base64');
  const projection=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  const vectors=new Int8Array(Buffer.from(data.vectors,'base64'));
  if(data.width!==128||vectors.length!==data.keys.length*data.width||projection.length!==data.terms.length*data.width)
    throw Error('Invalid profile vector dimensions');
  return {projection,vectors,width:data.width,stop:new Set(data.stop),
    vocabulary:new Map(data.terms.map((word,i)=>[word,i])),index:new Map(data.keys.map((k,i)=>[k,i]))};
}
let model:ReturnType<typeof load>|undefined;

// Only score source-matched documents that already share a query token.
// No vector can confer an appointment, a direct match or a doctoral role.
export function profileSimilarity(topic:string){
  const {width,vocabulary,projection,index,vectors,stop}=model??=load();
  const words=(topic.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/\b[a-z]{2,}\b/g)??[]).filter(w=>!stop.has(w));
  if(!words.length||words.some(w=>!vocabulary.has(w)))return ()=>0;
  const q=new Float32Array(width);
  const terms=[...words,...words.slice(1).map((w,i)=>words[i]+' '+w)];
  const counts=new Map<string,number>();
  for(const t of terms)counts.set(t,(counts.get(t)??0)+1);
  for(const [term,count] of counts){
    const i=vocabulary.get(term);
    if(i===undefined)continue;
    for(let j=0;j<width;j++)q[j]+=projection[i*width+j]*(1+Math.log(count));
  }
  const length=Math.hypot(...q);
  return (school:string,name:string,url:string)=>{
    const i=index.get(school+'|'+name+'|'+url);
    if(i===undefined||length<1e-6)return 0;
    let dot=0,norm=0;
    for(let j=0;j<width;j++){
      const v=vectors[i*width+j];dot+=q[j]*v;norm+=v*v;
    }
    return norm?Math.min(1,Math.max(0,dot/(Math.sqrt(norm)*length))):0;
  };
}
