// Directional subtopics for discovery. A child does not imply every sibling.
// Keep broader or adjacent fields out of the direct-topic tier.
const subfields:Record<string,string[]> = {
  'business':['business administration','business analytics','corporate finance','financial accounting','managerial accounting','supply chain management','marketing strategy','organizational behavior','entrepreneurship','strategic management','consumer behavior','operations management'],
  'machine learning':['statistical learning','representation learning','graph neural networks','deep learning','supervised learning','unsupervised learning','transfer learning','federated learning'],
  'psychology':['cognitive psychology','social psychology','developmental psychology','psychological science','psychological research'],
  'biology':['genomics','molecular genetics','cell signaling','cell signalling','evolutionary ecology','microbial ecology','gene expression'],
  'chemistry':['chemical synthesis','organic synthesis','catalysis','electrochemistry','photochemistry','analytical chemistry'],
  'economics':['econometrics','macroeconomics','microeconomics','economic development','monetary policy','labor markets'],
  'sociology':['social stratification','social inequality','social mobility','sociological theory'],
  'mathematics':['number theory','algebraic geometry','partial differential equations','mathematical analysis','differential geometry'],
  'anthropology':['ethnography','archaeology','archaeological research','ethnographic research'],
  'neuroscience':['neural circuits','synaptic plasticity','neuronal activity','brain connectivity'],
  'epidemiology':['disease surveillance','infectious disease transmission','population based cohort'],
  'decision science':['decision sciences','decision making','judgment and choice','decision theory','behavioral decision research','decision neuroscience'],
  'computational psychiatry':['computational models of psychiatric disorders','reinforcement learning and mental health','reinforcement learning and psychiatric disorders','computational neuroscience and mental health','machine learning for mental disorders'],
  'behavioral economics':['behavioural economics','behavioral finance','behavioural finance','economic psychology'],
  'cognitive neuroscience':['neural basis of cognition','neural correlates of cognition','neuroscience of language','neural mechanisms of cognition','neuroscience of memory','neuroscience of attention','affective neuroscience emotion and cognition'],
  'artificial intelligence':['large language models','language models','generative ai','llms','ai driven','ai models','ai approaches','ai institute','machine learning','reinforcement learning','deep learning','natural language processing','computer vision','automated reasoning','intelligent agents'],
  'biomedical engineering':['immunoengineering','biomaterials engineering','bioengineering','tissue engineering','medical engineering','neural engineering','biomedical imaging','biomedical devices'],
  'environmental psychology':['conservation psychology','environmental behavior','environmental behaviour','environmental decision making','psychology of climate change','nature and mental health','green space and mental health','human nature interaction'],
  'cancer biology':['cancer development','cancer cell','cancer cells','carcinogenesis','tumor progression','tumour progression','tumor biology','tumour biology','cancer cell biology','cancer genetics','cancer metabolism','tumor suppressors','tumour suppressors','cancer immunotherapy','cancer stem cells','tumor microenvironment'],
  'political science':['comparative politics','political theory','electoral behavior','electoral behaviour','political institutions','international relations','political economy'],
  'urban planning':['urban and regional planning','urban design and planning','urban transportation planning','city and regional planning','urban and environmental planning','town planning'],
  'educational psychology':['mathematics learning','math development','mathematics development','psychology of education','academic motivation','self regulated learning','multimedia learning','mathematical learning','cognitive psychology in education','student motivation'],
};
export function subtopics(topic:string) {
  return Object.hasOwn(subfields,topic) ? subfields[topic] : [];
}

// Interchangeable phrases preserve surrounding qualifiers in compound queries.
// Directional subfields above only apply when the whole query is the parent.
const equivalents = [
  ['artificial intelligence','ai'], ['behavioral','behavioural'], ['behavior','behaviour'], ['modeling','modelling'],
  ['organizational','organisational'], ['aging','ageing'], ['pediatric','paediatric'],
  ['tumor','tumour'], ['labor','labour'], ['archaeology','archeology'],
  ['genome wide association studies','genome wide association study','gwas'],
  ['magnetic resonance imaging','mri'], ['functional magnetic resonance imaging','fmri'],
  ['electroencephalography','eeg'], ['geographic information systems','gis'],
  ['human computer interaction','hci'], ['natural language processing','nlp'],
  ['second language acquisition','l2 acquisition'], ['art history','history of art'],
  ['music cognition','music perception and cognition'], ['public administration','public management'],
  ['freshwater ecology','freshwater ecosystem ecology'], ['earth sciences','earth science'],
  ['materials science','material science'], ['operations research','operational research'],
  ['renewable energy','renewable energies'], ['international law','law of nations'],
];

export function equivalentTopics(focus:string) {
  const variants=new Set([focus]);
  for(const group of equivalents) {
    for(const value of [...variants]) {
      const padded=' '+value+' ';
      const phrase=group.find(p=>padded.includes(' '+p+' '));
      if(!phrase) continue;
      for(const replacement of group) {
        variants.add(padded.replace(' '+phrase+' ',' '+replacement+' ').trim());
        if(variants.size>=16) return [...variants];
      }
    }
  }
  return [...variants];
}

// Related work is a discovery lead, never evidence that a person works
// on every concept in a discipline. Match whole phrases within a single work.
const neighbors:Record<string,string[]> = {
  neuroeconomics:['economic behavior','reward processing','computational decision making','behavioral economics','behavioural economics','economic choice'],
  'decision neuroscience':['reward processing','computational decision making','neural correlates of choice'],
  'working memory':['short term memory','visuospatial memory','memory maintenance'],
  'selective attention':['attentional control','attentional selection','visual attention'],
  'machine learning':['deep learning','statistical learning','neural networks'],
  'climate change':['climate adaptation','carbon emissions','climate policy'],
  'mental health':['depressive symptoms','anxiety disorders','psychological distress'],
  'cancer immunotherapy':['immune checkpoint','car t cells','checkpoint blockade'],
  'public health':['population health','health disparities','health equity'],
  'cognitive neuroscience':['brain imaging','functional connectivity','cognitive control'],
  'renewable energy':['photovoltaics','wind power','solar energy'],
  'urban planning':['land use','urban design'],
  'reading instruction':['reading comprehension','phonics'],
  'labor economics':['labor markets','industrial relations'],
  'medieval history':['medieval studies'],
};
export function relatedTopics(topic:string){
  return Object.hasOwn(neighbors,topic)?neighbors[topic]:[];
}
