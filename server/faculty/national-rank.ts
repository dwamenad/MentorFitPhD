import {relatedField} from '../../src/lib/discipline.js';
import {disciplineLabels,departmentMatch} from '../../src/lib/academic-fields.js';

// The parent discipline supplies fallback leads only. Never turn a department
// into a direct claim about someone's research or doctoral eligibility.
const domains:[RegExp,string][]=[
  [/\b(economic[s]?|econometrics|macroeconomics|microeconomics|inflation|international trade|monetary policy|labor market[s]?|public finance)\b/,'economics'],
  [/\b(psychology|cognition|attention|perception|memory|decision making|reasoning|child development|personality|emotions?)\b/,'psychology'],
  [/\b(neuroscience|synapses|brain imaging|motor control|neural circuits|neurobiology)\b/,'neuroscience'],
  [/\b(chemistry|catalysis|electrochemistry|organic synthesis|chemical biology|chemical synthesis|photochemistry)\b/,'chemistry'],
  [/\b(physics|astrophysics|quantum|optics|condensed matter|biophysics|cosmology|relativity)\b/,'physics'],
  [/\b(biology|genetics|genomics|microbiology|cell signaling|ecology|evolutionary biology|biodiversity)\b/,'biology'],
  [/\b(machine learning|computer vision|artificial intelligence|algorithms|programming languages|computer graphics|distributed systems)\b/,'computer science'],
  [/\b(statistics|bayesian inference|statistical modeling|causal inference)\b/,'statistics'],
  [/\b(mathematics|algebra|geometry|number theory|differential equations)\b/,'mathematics'],
  [/\b(history|historiography)\b/,'history'],
  [/\b(political science|electoral behavior|international relations|comparative politics)\b/,'political science'],
  [/\b(sociology|social inequality|social stratification)\b/,'sociology'],
  [/\b(education|pedagogy|literacy|instructional design)\b/,'education'],
  [/\b(linguistics|phonology|syntax|language acquisition)\b/,'linguistics'],
];
export function parentLabels(topic:string){
  if(disciplineLabels(topic).length)return [];
  const parent=domains.find(([pattern])=>pattern.test(topic));
  return parent?disciplineLabels(parent[1]):[];
}

export function focusBonus(label:string,focus:string,field:string,parents:string[]){
  // A short named specialty is stronger than a passing mention in long text.
  const literal=label.includes(' '+focus+' ');
  const length=label.trim().split(' ').length;
  const topical=literal?(length<=8?16:length<=24?10:4):0;
  const aligned=departmentMatch(field,parents)||relatedField(focus)?.test(field);
  return topical+(aligned?8:0);
}

// Count different evidence items, not duplicated text, bylines or keywords.
export function supportBonus(items:Set<string>|undefined){
  return Math.min(3,Math.max(0,(items?.size??0)-1))*9;
}

// These phrases describe narrower work within the topic. Adjacent work is
// handled separately so it never establishes a direct research connection.
const narrower:Record<string,string[]>={
  'macroeconomics':['macroeconomic theory','macroeconomic fluctuations','monetary economics','business cycles','macroeconomic policy'],
  'labor economics':['economics of labor','economics of labour','labor market economics','wage inequality','labor supply','labour supply'],
  'public economics':['public finance','economics of taxation','optimal taxation'],
  'international trade':['trade policy','trade liberalization','trade agreements','international trade flows'],
  'industrial organization':['industrial organisation','economics of competition'],
  'development economics':['economics of development','economic development'],
  'social psychology':['social cognition','intergroup relations','social perception'],
  'developmental psychology':['cognitive development','social development in children','infant cognition','developmental psychopathology'],
  'decision making':['judgment and choice','judgement and choice','decision processes','decisions under uncertainty','decision theory'],
  'cognitive neuroscience':['neural basis of memory','neural basis of attention','neural mechanisms of decision making'],
  'condensed matter physics':['condensed matter','solid state physics','quantum materials'],
  'particle physics':['high energy physics','elementary particles','neutrino physics','collider physics'],
  'astrophysics':['stellar evolution','galaxy formation','gravitational waves','high energy astronomy','stellar dynamics'],
  'biophysics':['biophysical chemistry','biological physics','molecular biophysics'],
  'quantum optics':['cavity quantum electrodynamics','quantum photonics'],
  'organic synthesis':['synthetic organic chemistry','organic total synthesis','asymmetric synthesis'],
  'inorganic chemistry':['organometallic chemistry','coordination chemistry','bioinorganic chemistry'],
  'physical chemistry':['chemical physics','molecular spectroscopy','chemical thermodynamics'],
  'chemical biology':['chemical genetics','chemical proteomics','chemoproteomics'],
  'catalysis':['electrocatalysis','photocatalysis','organocatalysis','biocatalysis'],
  'ecology':['community ecology','ecosystem dynamics','population ecology'],
  'genetics':['genetic variation','genome editing','population genomics'],
  'language acquisition':['language development in children','child language development'],
  'robotics':['robot learning','robot manipulation','robot navigation'],
  'public policy':['policy evaluation','policy analysis'],
};
export function narrowerTopics(topic:string){
  return Object.hasOwn(narrower,topic)?narrower[topic]:[];
}

// A matching title is weaker than an explicit interest. Count distinct
// corroboration only on the same profile, never across namesakes.
export function personalBonus(interest:boolean,paper:boolean){
  return (interest?64:0)+(paper?44:0);
}
