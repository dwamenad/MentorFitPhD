// Whole disciplines only. Never expand a fragment of a narrower research query.
const groups = [
  ['psychology','psychological science','psychological sciences'],
  ['biology','biological sciences','biological science'],
  ['mathematics','mathematical sciences','math'],
  ['chemistry','chemical sciences'],
  ['physics'],
  ['political science','political sciences','politics'],
  ['computer science','computing science','computer sciences'],
  ['neuroscience','neurosciences','neural science'],
  ['economics','economic sciences'],
  ['linguistics','language science','language sciences'],
  ['statistics','statistical science','statistical sciences'],
  ['earth science','earth sciences','geosciences'],
  ['environmental science','environmental sciences'],
  ['communication','communication studies'],
  ['education','educational studies'],
  ['philosophy'],['anthropology'],['sociology'],['history'],['english'],['geography'],
  ['engineering'],['law'],['music'],['architecture'],['literature'],['nursing'],
  ['public health'],['social work'],['business'],['public policy'],['biochemistry']
];
const byLabel=new Map(groups.flatMap(group=>group.map(label=>[label,group] as const)));
export function disciplineLabels(topic:string) {
  return byLabel.get(topic) ?? [];
}
export function departmentMatch(label:string,labels:readonly string[]) {
  const subject=label.trim().replace(/^(?:department|division|school|college) of | department$/g,'');
  return labels.includes(subject);
}
