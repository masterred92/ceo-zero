// Bounded exhaustive portfolio oracle: research tool, not an autonomous execution path.
import {evaluate,assessGreedyPortfolio} from '../engine.js';
const limit=18;
const assert=(condition,message)=>{if(!condition)throw new TypeError(message)};
const better=(a,b)=>a.units>b.units||(a.units===b.units&&(a.cost<b.cost||(a.cost===b.cost&&JSON.stringify(a.ids)<JSON.stringify(b.ids))));
export function optimum(proposals,company,policy,now){
  assert(Array.isArray(proposals)&&proposals.length<=limit,'Oracle limited to 18 proposals');
  assert(new Set(proposals.map(p=>p.id)).size===proposals.length,'Duplicate proposal ID');
  // Evaluate all inputs and retain only the same policy-eligible candidates as the baseline.
  // Existing evaluate returns scores rounded to centi-points, which is the objective for this experiment.
  const options=proposals.map(p=>({p,r:evaluate(p,company,policy,now)})).filter(x=>x.r.status==='eligible').sort((a,b)=>a.p.id<b.p.id?-1:a.p.id>b.p.id?1:0);
  const capacity=Math.max(0,Math.min(company.cash-policy.minCash,policy.maxDelegatedSpend));
  let best={ids:[],cost:0,units:0};
  function visit(i,ids,cost,units){
    if(i===options.length){const result={ids,cost,units};if(better(result,best))best=result;return;}
    visit(i+1,ids,cost,units);
    const {p,r}=options[i];
    if(cost+p.cost<=capacity)visit(i+1,[...ids,p.id],cost+p.cost,units+Math.round(r.score*100));
  }
  visit(0,[],0,0);
  return {ids:best.ids,cost:best.cost,score:best.units/100};
}
export function comparePortfolio(proposals,company,policy,now){
  const greedy=assessGreedyPortfolio(proposals,company,policy,now).filter(r=>r.selected);
  const ids=greedy.map(r=>r.id).sort();
  const cost=ids.reduce((s,id)=>s+proposals.find(p=>p.id===id).cost,0);
  const units=greedy.reduce((s,r)=>s+Math.round(r.score*100),0);
  const exact=optimum(proposals,company,policy,now);
  const regret=Math.round(exact.score*100)-units;
  assert(regret>=0,'Oracle score below baseline');
  return {greedy:{ids,cost,score:units/100},exact,regret:regret/100};
}
export const experimentPolicy={
  minCash:10000,maxDelegatedSpend:10000,maxRisk:2,maxEvidenceAgeDays:30,
  weights:{financial:35,customer:25,workforce:25,resilience:15}
};
const now='2026-12-21T00:00:00Z';
const make=(id,cost,impact,more={})=>({id,title:id,kind:'operational',cost,risk:1,reversible:true,sensitive:false,impacts:{financial:impact,customer:impact,workforce:impact,resilience:impact},evidence:[{source:'Synthetic experimental fixture',asOf:'2026-12-20'}],concerns:[],...more});
export const counterexample=[make('large',10000,90),make('small-a',5000,65),make('small-b',5000,65),make('sensitive',100,100,{kind:'employment'})];
export function makeTrial(seed){
  let x=seed>>>0;
  const random=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296};
  const integer=(a,b)=>a+Math.floor(random()*(b-a+1));
  return {company:{cash:integer(14000,26000)},proposals:Array.from({length:12},(_,i)=>{
    let p=make('p'+String(i).padStart(2,'0'),integer(500,10000),integer(1,90));
    p.impacts={financial:integer(-10,100),customer:integer(-15,100),workforce:integer(-45,100),resilience:integer(-10,100)};
    if(random()<.12)p.risk=4;if(random()<.06)p.concerns=['Synthetic unresolved concern'];if(random()<.05)p.kind='worker-rights-interference';return p;
  })};
}
export function experiment(trials=200,firstSeed=1){
  assert(Number.isInteger(trials)&&trials>=1&&trials<=10000&&Number.isInteger(firstSeed)&&firstSeed>=0,'Invalid trial range');
  const outcomes=[];
  for(let seed=firstSeed;seed<firstSeed+trials;seed++){const {company,proposals}=makeTrial(seed);outcomes.push(comparePortfolio(proposals,company,experimentPolicy,now));}
  const count=outcomes.filter(x=>x.regret>0).length;
  return {trials,firstSeed,suboptimalTrials:count,suboptimalPct:100*count/trials,meanRegret:outcomes.reduce((s,x)=>s+x.regret,0)/trials,worstRegret:Math.max(...outcomes.map(x=>x.regret)),counterexample:comparePortfolio(counterexample,{cash:20000},experimentPolicy,now),limitations:'Synthetic in-sample portfolios; additive assumed scores, no interaction effects, causal outcomes or real business performance.'};
}
