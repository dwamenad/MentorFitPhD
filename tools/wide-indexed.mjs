// Takes only campus-scoped search responses. Never reads the test cohort.
export function indexedAppointments(results,schools,day){
  const appointments=new Map();
  for(const {area,h,s} of results){
    const matches=schools.filter(x=>('.'+h).endsWith('.'+x.host));
    if(matches.length!==1)continue;
    const school=matches[0];
    const field=area.replace(/^Department of | Program$/g,'');
    if(!/^[A-Z][a-zA-Z &,-]{3,55}$/.test(field))continue;
    const pages=[...s.matchAll(/^([^\n]{2,150}) \((https:\/\/[^\s)]+)\)\n/gm)];
    for(const [i,m] of pages.entries()){
      const name=m[1].split(/ \| | - |, Ph/)[0].trim();
      if(!/^[A-Z][a-zA-Z'’-]+(?: [A-Z][A-Za-z.'’-]*){1,4}$/.test(name))continue;
      const url=m[2], path=url.replace('https://'+h+'/','').toLowerCase();
      if(!url.startsWith('https://'+h+'/')||!/(?:about[_-]?us|faculty|directory|people|profiles?)\//.test(path)||/news|events|archive|\.pdf|students|emerit|alumni|jobs|[?#]/.test(path))continue;
      if(!path.split('/').at(-1).split(/[._-]/).includes(name.split(' ').at(-1).toLowerCase()))continue;
      const body=s.slice(m.index+m[0].length,pages[i+1]?.index).replace(/^[^\n]*?Crawled: [^;]+;/,'');
      if(/emerit|retired|deceased|in memoriam|passed away|former professor|visiting professor|adjunct/i.test(body))continue;
      const direct=body.slice(0,720).match(/(?:^|\n)\s*#{1,4} ((?:Associate |Assistant |Full )?Professor)(?:\s*\.{3}|\s*\n)/);
      const named=body.split(name+', ')[1]?.slice(0,140).split('Professor of ')[1];
      const explicit=named?.toLowerCase().startsWith(field.toLowerCase());
      if(!explicit&&(!direct||h===school.host))continue;
      appointments.set(url,[school.id,name,direct?.[1]??'Professor',field,url,day]);
    }
  }
  return [...appointments.values()];
}

// Optional fallback for public university pages that return no readable HTML.
// A search connector supplies public result text for every linked academic unit.
export function programOrigins(text,domain){
  return [...text.matchAll(/## ([^\n]+)\n(?:L\d+: *\n)?L\d+: 【\d+†Learn More†([\w.-]+)】/g)]
    .map(([,area,h])=>({area,h})).filter(x=>x.h.endsWith('.'+domain));
}
export function searchQueries({area,h},domain){
  const field=area.replace(/^Department of | Program$/g,'');
  const queries=[{area,h,q:'site:'+h+' "Professor" '+area+' faculty associate professor research'}];
  if(/^[a-z ]+$/i.test(field))queries.push({area,h:domain,q:'site:'+domain+' "Professor of '+field+'" "Honored Faculty" endowed professor'});
  return queries;
}
