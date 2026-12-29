import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';

type Model={anchors:string[];width:number;vocabulary:Map<string,number>;stop:Set<string>;idf:Float32Array;
  components:Float32Array;works:string[];documents:Int8Array;norms:Float32Array};
let model:Model|undefined;

function load():Model{
  if(model)return model;
  const file=join(process.cwd(),'server/faculty/us-vectors.json.gz');
  const data=JSON.parse(gunzipSync(readFileSync(file)).toString());
  const width:number=data.width;
  const floats=(s:string)=>{
    const bytes=Buffer.from(s,'base64');
    return new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  };
  const idf=floats(data.idf), components=floats(data.projection);
  const documents=new Int8Array(Buffer.from(data.vectors,'base64'));
  if(data.version!==2 || data.anchors.length!==data.terms.length || width!==160 || components.length!==width*data.terms.length ||
     idf.length!==data.terms.length || documents.length!==width*data.works.length)throw Error('Invalid semantic snapshot');
  const norms=new Float32Array(data.works.length);
  for(let i=0;i<norms.length;i++){
    let sum=0;
    for(let j=i*width;j<(i+1)*width;j++)sum+=documents[j]*documents[j];
    norms[i]=Math.sqrt(sum);
  }
  return model={anchors:data.anchors,width,idf,components,documents,norms,works:data.works,
    stop:new Set(data.stop),vocabulary:new Map(data.terms.map((term:string,i:number)=>[term,i]))};
}

// Fold a query into the same TF-IDF / truncated SVD space used for papers.
// Scores order discovery leads only. They are not probabilities of a match.
export function semanticWorks(query:string){
  const result=new Map<string,number>();
  const {anchors,width,vocabulary,stop,idf,components,documents,norms,works}=load();
  const words=(query.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').match(/\b[a-z]{2,}\b/g)??[]).filter(w=>!stop.has(w));
  if(!words.length || words.some(w=>!vocabulary.has(w)))return result;
  const counts=new Map<number,number>();
  for(const term of [...words,...words.slice(1).map((w,i)=>words[i]+' '+w)]){
    const idx=vocabulary.get(term);
    if(idx!==undefined)counts.set(idx,(counts.get(idx)??0)+1);
  }
  const vector=new Float32Array(width);
  for(const [idx,count] of counts){
    const weight=(1+Math.log(count))*idf[idx];
    for(let j=0;j<width;j++)vector[j]+=components[idx*width+j]*weight;
  }
  const length=Math.hypot(...vector);
  if(length<1e-6)return result;
  // Reject partial matches such as video processing for reward processing.
  // Only the compact postings are exported, never the underlying abstracts.
  const supported=new Uint16Array(works.length);
  const distinct=new Set(words);
  for(const word of distinct){
    const bytes=Buffer.from(anchors[vocabulary.get(word)!],'base64');
    for(let j=0;j<bytes.length;j+=4)supported[bytes.readUInt32LE(j)]++;
  }
  for(let i=0;i<works.length;i++){
    if(supported[i]!==distinct.size)continue;
    if(!norms[i])continue;
    let dot=0;
    for(let j=0;j<width;j++)dot+=documents[i*width+j]*vector[j];
    const cosine=dot/(norms[i]*length);
    if(cosine>=.38)result.set(works[i],cosine);
  }
  return result;
}
