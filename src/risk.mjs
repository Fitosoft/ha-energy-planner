import { recommend, simulate, validWindows } from './model.mjs';

export function recommendRisk(cases, config, initialSoc) {
  const reference=cases.find(c=>c.name==='P50');
  if(!reference||cases.length!==3)throw Error('Preisrisiko benötigt P10, P50 und P90');
  for(const c of cases)if(c.slots.length!==reference.slots.length||c.slots.some((s,i)=>s.start!==reference.slots[i].start||s.end!==reference.slots[i].end||s.loadKwh!==reference.slots[i].loadKwh||s.price!==reference.slots[i].price))throw Error('PV-Vergleiche benötigen denselben Verbrauch und dieselben Preise');
  const unique=new Map([['[]',{source:'Keine Zwangsladung',windows:[]}]]);
  const targets=[...new Set([...Array.from({length:10},(_,i)=>(i+1)*10),config.battery.maxSoc])].filter(t=>t>=config.battery.minSoc&&t<=config.battery.maxSoc);
  // Evaluate every single window across all PV forecasts, including compromises
  // that are never the cheapest choice in an individual forecast.
  const singles=[];
  function evaluateSingle(w, central) {
    const costs=[];
    for(const c of cases){
      const o=c===reference ? central : simulate(c.slots,config.battery,initialSoc,[w],config.exportEurPerKwh);
      if(o.pvHoldViolation)return;
      costs.push(o.cost);
    }
    singles.push({window:{...w},costs});
  }
  for(const c of cases){
    const seed=recommend(c.slots,config,initialSoc,c===reference ? evaluateSingle : undefined).windows;
    const variations=seed.reduce((plans,w)=>plans.flatMap(windows=>[windows,...targets.map(targetSoc=>[...windows,{...w,targetSoc}])]),[[]]);
    for(const windows of variations){
      if(!validWindows(reference.slots,windows,config.battery))continue;
      const key=JSON.stringify(windows);
      if(!unique.has(key))unique.set(key,{source:c.name,windows});
    }
  }
  let candidates=[...unique.values()];
  for(const p of candidates){
    if(!validWindows(reference.slots,p.windows,config.battery))throw Error('Ungültige Gerätefenster im Preisvergleich');
    p.outcomes=cases.map(c=>({name:c.name,...simulate(c.slots,config.battery,initialSoc,p.windows,config.exportEurPerKwh)}));
  }
  candidates=candidates.filter(p=>p.outcomes.every(o=>!o.pvHoldViolation));
  const best=cases.map((c,i)=>Math.min(...candidates.map(p=>p.outcomes[i].cost)));
  for(const {costs} of singles) for(let i=0;i<cases.length;i++)best[i]=Math.min(best[i],costs[i]);
  const referenceIndex=cases.indexOf(reference);
  const duration=p=>p.windows.reduce((sum,w)=>sum+w.end-w.start,0);
  const compare=(a,b)=>a.maxExtraCost-b.maxExtraCost ||
    a.outcomes[referenceIndex].cost-b.outcomes[referenceIndex].cost ||
    a.windows.length-b.windows.length || duration(a)-duration(b);
  let single=null;
  for(const {window,costs} of singles){
    const p={source:'Einzelfenster',windows:[window],outcomes:costs.map(cost=>({cost})),
      maxExtraCost:Math.max(...costs.map((cost,i)=>cost-best[i]))};
    if(!single || compare(p,single)<0)single=p;
  }
  if(single && !unique.has(JSON.stringify(single.windows))){
    single.outcomes=cases.map(c=>({name:c.name,...simulate(c.slots,config.battery,initialSoc,single.windows,config.exportEurPerKwh)}));
    candidates.push(single);
  }
  for(const p of candidates)p.maxExtraCost=Math.max(...p.outcomes.map((o,i)=>o.cost-best[i]));
  candidates.sort(compare);
  // One half cent is the total simplicity budget, never a stepwise search threshold.
  const near=candidates.filter(p=>p.maxExtraCost<=candidates[0].maxExtraCost+.005);
  near.sort((a,b)=>a.windows.length-b.windows.length || compare(a,b));
  const chosen=near[0],baseline=simulate(reference.slots,config.battery,initialSoc,[],config.exportEurPerKwh,true);
  return {baseline,windows:chosen.windows,...simulate(reference.slots,config.battery,initialSoc,chosen.windows,config.exportEurPerKwh,true),
    savings:baseline.cost-chosen.outcomes[referenceIndex].cost,
    method:'Preisrisiko-Vergleich: Alle gültigen Einzelfenster und P10/P50/P90-Fenster mit Ziel-SOC-Variationen und Weglassen einzelner Fenster sowie keine Zwangsladung prüfen; größte vermeidbare Kostenabweichung minimieren. Höchstens zwei Fenster insgesamt. Keine Eintrittswahrscheinlichkeiten oder globale Optimalität unterstellt.',
    risk:{singleCount:singles.length,reference:'P50',selectedSource:chosen.source,maxExtraCostEur:chosen.maxExtraCost,
      cases:cases.map((c,i)=>({name:c.name,pvKwh:c.slots.reduce((n,s)=>n+s.pvKwh,0),cost:chosen.outcomes[i].cost,bestCandidateCost:best[i],extraCost:chosen.outcomes[i].cost-best[i],finalSoc:chosen.outcomes[i].finalSoc,importKwh:chosen.outcomes[i].importKwh,exportKwh:chosen.outcomes[i].exportKwh})),
      candidates:candidates.map(p=>({source:p.source,windows:p.windows,maxExtraCostEur:p.maxExtraCost,outcomes:p.outcomes.map(({trace,...o})=>o)}))}};
}
