import type { StudentProfile } from '../types.js';

const synonyms: Record<string, string> = {
  gambling: 'wagering sports betting', 'decision neuroscience':'neuroeconomics',
  'computational psychiatry':'computational psychopathology', 'reading instruction':'literacy instruction',
  neuroeconomics: 'value based decision making', fmri: 'functional magnetic resonance imaging',
  eeg: 'electroencephalography', cognition: 'cognitive', adolescents: 'adolescence',
  dementia: 'neurodegeneration', 'machine learning': 'statistical learning',
};
const stop = new Set('the and for how are with from this that their into study studies research interested using through about want understand investigate would like effects between across'.split(' '));

export function terms(text: string) {
  return [...new Set(text.normalize('NFKC').toLowerCase().replace(/\S+@\S+|https?:\/\/\S+/g, ' ')
    .match(/[\p{L}][\p{L}\p{M}]{2,}/gu)?.filter(word => !stop.has(word)))];
}

export function intent(profile: StudentProfile) {
  const tags = terms((profile.interestTags ?? []).join(' '));
  const topics = [...new Set([...terms(profile.primaryTopic ?? ''), ...terms(profile.researchInterests).filter(word=>!['does','what','which','can','behavior','change','health','science'].includes(word)), ...tags])].slice(0, 16);
  const phrases = topics.join(' ');
  const related = Object.entries(synonyms).filter(([key]) => (' '+phrases+' ').includes(' '+key+' ')).map(([, value]) => value);
  return { topics, related, tags, methods: terms(profile.methods.join(' ')) };
}
