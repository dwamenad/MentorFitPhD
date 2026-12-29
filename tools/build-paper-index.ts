// Compile only public author metadata and titles from unexpired source caches.
// Do not index search requests, saved workspaces, notes or article abstracts.
import {readFile,readdir,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {buildDiscoveredProfessor} from '../server/discovery';
import type {OpenAlexAuthor,OpenAlexWork} from '../server/services/openalex';
import {dataRoot,paperPath,type IndexedAuthor} from '../server/services/paper-index';
const now=Date.now();
async function* entries<T>(source:string) {
  const folder=join(dataRoot,'api-cache',source);
  for(const file of (await readdir(folder)).sort()){
    if(!file.endsWith('.json'))continue;
    const row=JSON.parse(await readFile(join(folder,file),'utf8'));
    const expires=Date.parse(row.expiresAt);
    if(row.source===source && row.status==='success' && expires>now && Date.parse(row.createdAt)<=now)
      yield {value:row.payload as T,expires};
  }
}
async function build(){
  const authors=new Map<string,{author:OpenAlexAuthor;expires:number;works:Map<string,OpenAlexWork>}>();
  for await(const {value:author,expires} of entries<OpenAlexAuthor>('openalex-author-v2')){
    if(/^https:\/\/openalex.org\/A\d+$/.test(author.id) && author.display_name && author.retrievedAt)
      authors.set(author.id,{author,expires,works:new Map()});
  }
  for await(const {value,expires} of entries<OpenAlexWork[]>('openalex-author-works-v3')){
    for(const work of value){
      if(!work.display_name || !/^https:\/\/openalex.org\/W\d+$/.test(work.id))continue;
      for(const ref of work.authorships??[]){
        const item=authors.get(ref.author?.id??'');
        if(!item || item.works.size>=40)continue;
        item.works.set(work.id,{...work,abstract_inverted_index:undefined});
        item.expires=Math.min(expires,item.expires);
      }
    }
  }
  const records:IndexedAuthor[]=[];
  for(const [id,{author,expires,works}] of authors){
    if(!works.size)continue;
    const built=await buildDiscoveredProfessor({
      authorId:id.split('/').pop()!,displayName:author.display_name!,matchedWorks:[...works.values()],
      countryHints:[],institutionHints:[],score:0,
    },[],true,'',{author,recent:[],related:[]});
    if(built?.professor.countryCode)records.push({expires,professor:built.professor});
  }
  if(!records.length)throw Error('No fresh publication evidence. Existing index unchanged.');
  // Only the public compiler output may enter a deployment. Never copy the cache.
  const target=process.argv.includes('--public-snapshot')
    ? join(process.cwd(),'server/faculty/us-publications.json.gz') : paperPath;
  if(process.argv.includes('--public-snapshot')){
    for(const {professor} of records)delete professor.aliases;
    if(/\S+@\w+/.test(JSON.stringify(records)))throw Error('Review email-like metadata before publishing.');
  }
  const tmp=target+'.'+process.pid+'.tmp';
  await writeFile(tmp,gzipSync(JSON.stringify({version:1,records})),{mode:0o600});
  await rename(tmp,target);
  console.log(records.length,'authors',new Set(records.flatMap(r=>r.professor.publications.map(p=>p.id))).size,'distinct works');
}
build().catch(e=>{console.error(e.message);process.exitCode=1});
