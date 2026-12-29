// Match academic vocabulary in context. Never infer eligibility or an opening here.
const fields: [RegExp,RegExp][] = [
  [/\b(memory|attention|cognition|cognitive|neuroimaging|fmri|eeg|neuroscience|neuroeconomics|decision neuroscience|sleep|executive functions?)\b/, /\b(cognitive|cognition|neuroscience|neurosciences|neurobiology|psychology|neuropsychology)\b/],
  [/\b(mental health|depression|anxiety|psychiatry|autism|addiction|gambling)\b/, /\b(psychology|mental health|psychiatry|psychiatric)\b/],
  [/\b(machine learning|artificial intelligence|deep learning|neural networks?|computer vision|language models?|algorithms?)\b/, /\b(informatics|computer science|data science|machine learning|artificial intelligence)\b/],
  [/\b(minimum wage|economics|labor market|labour market|inflation|econometrics)\b/, /\b(economics|econometrics)\b/],
  [/\b(reading instruction|literacy|teacher|classroom|pedagogy|education)\b/, /\b(education|literacy|teaching|pedagogy)\b/],
  [/\b(epidemiology|population health|public health|health policy|health disparities)\b/, /\b(public health|epidemiology|health policy|population health)\b/],
  [/\b(pharmacology|drug targets?|receptor binding|ligand binding)\b/, /\b(pharmacology|pharmaceutical|biochemistry)\b/],
  [/\b(climate|ecology|biodiversity|conservation)\b/, /\b(ecology|environmental|climate|conservation)\b/],
];
export function relatedField(topic:string) {
  return fields.find(([pattern])=>pattern.test(topic))?.[1];
}

// Guard against vocabulary collisions without requiring the paper to name its discipline.
const conflicts: [RegExp,RegExp,RegExp][] = [
  [/\b(memory|attention|cognition|cognitive|neuroscience|neuroimaging|psychology|fmri|eeg)\b/,
   /\b(budget revision|accounting|investment selection|large scale group decision|consensus reaching|multicriteria|multiattribute|fuzzy sets|working memory hardware|cache memory|memory allocation|grouped query attention|multi head attention|gpu memory|tensor memory|self attention|transformer models?)\b/,
   /\b(brain|fmri|eeg|neuroimaging|neural activity|participants|human subjects|cognitive control|cognitive neuroscience|eye tracking)\b/],
  [/\b(machine learning|artificial intelligence|computer science|neural networks?)\b/,
   /\b(synapses|neurons|cerebral cortex|neurophysiology)\b/,
   /\b(machine learning|artificial|deep learning|classifier|algorithm|computational model|neural network model)\b/],
  [/\b(education|literacy|classroom|reading instruction)\b/,
   /\b(reading frame|genome sequencing|dna sequencing)\b/,
   /\b(students|education|classroom|teaching)\b/],
];
export function conflictsWithDiscipline(question:string, field:string, paper:string) {
  const context=question+' '+field.toLowerCase();
  return conflicts.some(([requested,collision,bridge])=>requested.test(context) &&
    collision.test(paper) && !collision.test(question) && !bridge.test(paper));
}
