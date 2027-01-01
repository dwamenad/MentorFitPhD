// Only normalize spelling in the multi-word fallback. Never stem names,
// discipline labels, or the actual evidence displayed on a card.
function topicForm(word:string) {
  if(word.length<5)return word;
  const base=word.replace(/^(behavi|col|fav|lab|tum|neighb)our/, '$1or')
    .replace(/(model|label|travel)l(ing|ed)$/, '$1$2')
    .replace(/(organ|personal|special|visual|optim|recogn)is(ed|ation|ations|ing)$/, '$1iz$2');
  if(/(series|species|news|physics|economics|genetics|politics|statistics|mathematics)$/.test(base))return base;
  if(/[^aeiou]ies$/.test(base))return base.slice(0,-3)+'y';
  if(/(sses|ches|shes|xes)$/.test(base))return base.slice(0,-2);
  return /[^siu]s$/.test(base)?base.slice(0,-1):base;
}

// Require a shared literal search token and a compact span within one item.
// Avoid joining subjects across a list or distant sentences in a biography.
export function compactTopic(words:string[],parts:string[][]) {
  const required=words.map(topicForm);
  if(words.length<2 || new Set(required).size!==words.length)return false;
  return parts.some(tokens=>{
    const forms=tokens.map(topicForm);
    return forms.some((form,start)=>{
      if(!required.includes(form))return false;
      const end=start+required.length+2;
      return tokens.slice(start,end).some(t=>words.includes(t)) &&
        required.every(t=>{
          const position=forms.indexOf(t,start);
          return position>=start && position<end;
        });
    });
  });
}
