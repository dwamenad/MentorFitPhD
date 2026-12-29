// Prefer explicit research abbreviations over incidental substrings of a name.
const abbreviations = new Map([
  ['ai','artificial intelligence'], ['nlp','natural language processing'],
  ['ml','machine learning'], ['hci','human computer interaction'],
  ['fmri','functional magnetic resonance imaging'], ['eeg','electroencephalography'],
  ['mri','magnetic resonance imaging'], ['gis','geographic information systems'],
]);
export function topicAlias(input:string) {
  return abbreviations.get(input.trim().toLowerCase());
}

// Only strip introductory language. Retain both sides of a research question.
export function searchFocus(input:string) {
  const raw=input.trim();
  const text=raw.replace(/^(?:i(?:'m| am) interested in |i (?:want|would like) to |i'd like to )/i,'')
    .replace(/^(?:studying|study|explore|investigate|understand|examine)\s+/i,'')
    .replace(/^how\s+(?:(?:does|do|can)\s+)?/i,'').replace(/[?.!]+$/,'').trim() || raw;
  const parts=text.split(/\s+(?:affects?|influences?|impacts?|predicts?|relates? to|is associated with|using|through)\s+/i)
    .map(s=>s.trim()).filter(s=>s.length>2).slice(0,4);
  return {topic:topicAlias(text) ?? text, alternatives:parts.length>1 ? [...new Set(parts)] : []};
}

// Only route a mixed query to the directory if one row explains all terms.
// A generic word such as "university" alone is not a campus identifier.
export function campusAndField(query:string,institution:string,field:string){
  const words=(s:string)=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)??[];
  const campus=new Set(words(institution)),subject=new Set(words(field));
  const terms=words(query).filter(t=>!['the','of','at','and','in','department','university','college','school'].includes(t));
  return terms.some(t=>campus.has(t) && !subject.has(t)) &&
    terms.some(t=>subject.has(t) && !campus.has(t)) &&
    terms.every(t=>campus.has(t) || subject.has(t));
}
