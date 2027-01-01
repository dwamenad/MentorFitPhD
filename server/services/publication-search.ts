import {indexFilters,matchesIndexFilters} from '../../src/lib/index-filters.js';
import { cachedPublications } from './paper-index.js';
import type { StudentProfile } from '../../src/types.js';
import { searchFocus } from '../../src/lib/search-focus.js';
import { doctoral } from '../../src/lib/relevance.js';
import { discoverAcademicProfessors } from '../discovery.js';

// Only an explicit publication search enters this path. Directory search never
// waits on a network service. Keep private workspace data out of provider calls.
export async function publicationSearch(profile:StudentProfile, lookup=discoverAcademicProfessors, offline=cachedPublications) {
  const query=searchFocus(profile.primaryTopic || profile.researchInterests).topic;
  const input:StudentProfile={
    ...(indexFilters(profile.indexFilters)?{indexFilters:indexFilters(profile.indexFilters)}:{}),
    id:'publication-search', name:'Guest', field:profile.field,
    researchInterests:query, preferredCountries:profile.preferredCountries ?? [],
    doctoralOnly:!!profile.doctoralOnly, methods:profile.methods ?? [], interestTags:[],
    careerGoal:'Academic',preferences:profile.preferences,
  };
  const eligible=(p:import('../../src/types.js').Professor)=>p.publications.length && matchesIndexFilters(p,input.indexFilters) &&
    (!input.doctoralOnly || doctoral(p)) &&
    (!input.preferredCountries.length || (p.countryCode && input.preferredCountries.some(c=>c===p.countryCode)));
  const backup=async()=>{
    const professors=(await offline(input)).filter(eligible);
    if(!professors.length)return;
    return {professors,partial:true,discoveryMeta:{
      candidateCount:professors.length,resultCount:professors.length,generatedAt:new Date().toISOString(),
      sources:[{source:'openAlex' as const,status:'degraded' as const,detail:professors.every(p=>p.candidateEvidence==='topic')
        ?'Showing cached OpenAlex title matches only. Author profiles unavailable.'
        :'Showing unexpired cached OpenAlex publications.'}],
    }};
  };
  let result;
  try {
    result=await lookup(input,{publicGuest:true});
  }catch(error){
    const saved=await backup();
    if(saved)return saved;
    throw error;
  }
  const professors=result.professors.filter(eligible);
  if(!professors.length){
    const saved=await backup();
    if(saved)return saved;
  }
  return {...result,professors,discoveryMeta:{...result.discoveryMeta,resultCount:professors.length}};
}
