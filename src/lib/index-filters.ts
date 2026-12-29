import {campusKey,personKey} from './appointments.js';

export type IndexFilters = {institution:string; department:string; method:string; projects:boolean; evidence?:"faculty"|"authors"};
export const emptyIndexFilters:IndexFilters={institution:'',department:'',method:'',projects:false};

export function indexFilters(value:unknown):IndexFilters | undefined {
  if(!value || typeof value!=='object')return;
  const input=value as Record<string,unknown>;
  const text=(v:unknown)=>typeof v==='string'?v.trim().slice(0,100):'';
  const result={institution:text(input.institution),department:text(input.department),
    method:text(input.method),projects:input.projects===true};
  if(input.evidence==='faculty' || input.evidence==='authors')return {...result,evidence:input.evidence};
  return Object.values(result).some(Boolean)?result:undefined;
}

export function compileFilters(value:unknown){
  const filters=indexFilters(value);
  if(!filters)return;
  const school=campusKey(filters.institution);
  const required=[filters.department,filters.method].filter(Boolean).map(personKey);
  return (institution:string,field:string,grant=false)=>{
    if(filters.evidence==='faculty' && grant)return false;
    if(filters.projects && !grant)return false;
    // An award title supports a method search but cannot establish a department.
    if(grant && filters.department)return false;
    if(filters.institution && (!school || !(' '+campusKey(institution)+' ').includes(' '+school+' ')))return false;
    if(!required.length)return true;
    const label=' '+personKey(field)+' ';
    return required.every(term=>term && label.includes(' '+term+' '));
  };
}

export function matchesIndexFilters(p:import('../types.js').Professor,value:unknown){
  const filters=indexFilters(value);
  if(!filters)return true;
  if(filters.evidence==='authors' && !p.candidateEvidence)return false;
  if(filters.evidence==='faculty' && (!p.directory || p.directory.grant))return false;
  const check=compileFilters(filters)!;
  if(check(p.institution,p.directory?.field || p.department || '',p.directory?.grant))return true;
  if(p.directory || filters.projects || !filters.method)return false;
  const department=compileFilters({...filters,method:''});
  if(department && !department(p.institution,p.department || ''))return false;
  const method=compileFilters({method:filters.method})!;
  return p.publications.some(work=>method('',[work.title,work.abstract,...work.methods,...work.keywords].join(' ')));
}
