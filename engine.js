// A deterministic policy kernel. Model output must be validated as untrusted input.
export const dimensions = ['financial','customer','workforce','resilience'];
export const basePolicy = Object.freeze({
  minCash: 50000, maxDelegatedSpend: 10000, maxRisk: 2, maxEvidenceAgeDays: 30,
  weights: Object.freeze({financial: 35, customer: 25, workforce: 25, resilience: 15})
});
const assert = (ok, msg) => { if (!ok) throw new TypeError(msg); };
const money = (n) => Number.isSafeInteger(n) && n >= 0;
const validText = (x) => typeof x === 'string' && x.trim().length > 0;
const date = x => {
  if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d{3})?Z)?$/.test(x)||!Number.isFinite(Date.parse(x)))return false;
  const iso=new Date(x).toISOString();return x.length===10?iso.slice(0,10)===x:iso===(x.includes('.')?x:x.replace('Z','.000Z'));
};
const dense = a => Array.isArray(a)&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const boundedText = x=>validText(x)&&x.length<=4096;
const idOK = x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(x);
export function validatePolicy(p) {
  assert(p && typeof p==='object' && money(p.minCash) && money(p.maxDelegatedSpend), 'Invalid financial limits');
  assert(Number.isInteger(p.maxRisk) && p.maxRisk >= 1 && p.maxRisk <= 5, 'Invalid risk limit');
  assert(Number.isInteger(p.maxEvidenceAgeDays) && p.maxEvidenceAgeDays >= 0 && p.maxEvidenceAgeDays<=3650, 'Invalid evidence age limit');
  assert(p.weights&&Object.keys(p.weights).length===dimensions.length&&dimensions.every(k => Object.hasOwn(p.weights,k)&& Number.isFinite(p.weights[k]) && p.weights[k] >= 0 && p.weights[k]<=100), 'Invalid weights');
  assert(Math.abs(dimensions.reduce((sum,k)=>sum+p.weights[k],0)-100)<1e-9, 'Weights must total 100');
}
export function evaluate(proposal, company, policy, now) {
  validatePolicy(policy);
  assert(money(company.cash) && date(now), 'Invalid company state or review date');
  assert(proposal&&idOK(proposal.id) && boundedText(proposal.title), 'Proposal requires an ID and title');
  assert(money(proposal.cost) && Number.isInteger(proposal.risk) && proposal.risk>=1 && proposal.risk<=5, 'Invalid cost or risk');
  assert(typeof proposal.reversible==='boolean' && typeof proposal.sensitive==='boolean', 'Explicit action classifications required');
  assert(dense(proposal.evidence) && proposal.evidence.length<=100 && dense(proposal.concerns) && proposal.concerns.length<=100 && proposal.concerns.every(boundedText), 'Evidence and concerns required');
  assert(dimensions.every(k => Number.isFinite(proposal.impacts?.[k]) && Math.abs(proposal.impacts[k])<=100), 'Impact outside -100 to 100');
  const evidence = proposal.evidence.filter(e=>boundedText(e?.source) && date(e?.asOf) && Date.parse(e.asOf)<=Date.parse(now) && Date.parse(now)-Date.parse(e.asOf)<=policy.maxEvidenceAgeDays*86400000);
  const blocks=[], escalations=[];
  const remaining=company.cash-proposal.cost;
  if(remaining<policy.minCash) blocks.push('Cash reserve floor would be breached.');
  if(evidence.length===0 || evidence.length!==proposal.evidence.length) blocks.push('Evidence missing, stale, future-dated or invalid.');
  if(proposal.impacts.workforce < -30) escalations.push('Material workforce impact requires human review.');
  if(proposal.kind==='worker-rights-interference') blocks.push('Worker rights interference is prohibited.');
  if(!['operational','remuneration','employment','capital','worker-rights-interference'].includes(proposal.kind)) escalations.push('Unclassified action requires human review.');
  if(['remuneration','employment'].includes(proposal.kind)) escalations.push('Employment or remuneration action requires independent human review.');
  if(proposal.sensitive) escalations.push('Sensitive decision requires human review.');
  if(!proposal.reversible) escalations.push('Irreversible action requires human review.');
  if(proposal.cost>policy.maxDelegatedSpend) escalations.push('Above delegated budget.');
  if(proposal.risk>policy.maxRisk) escalations.push('Risk exceeds delegated authority.');
  if(proposal.concerns.length) escalations.push('Unresolved objections require human review.');
  const score=dimensions.reduce((sum,k)=>sum+policy.weights[k]*proposal.impacts[k]/100,0);
  if(score<=0) blocks.push('No positive weighted benefit demonstrated.');
  const status=blocks.length?'blocked':escalations.length?'review':'eligible';
  return {id:proposal.id,title:proposal.title,status,score:Math.round(score*100)/100,remaining,blocks,escalations,evidenceCount:evidence.length,reviewedAt:now};
}
export function assessGreedyPortfolio(proposals, company, policy, now) {
  validatePortfolioInputs(proposals,company,policy,now);

  const ranked=proposals.map(p=>({p,result:evaluate(p,company,policy,now)}))
    .sort((a,b)=>b.result.score-a.result.score || (a.p.id<b.p.id?-1:a.p.id>b.p.id?1:0));
  let cash=company.cash, delegated=0;
  return ranked.map(({p,result})=>{
    const row={...result,selected:false};
    if(result.status==='eligible'){
      if(cash-p.cost<policy.minCash || p.cost>policy.maxDelegatedSpend-delegated){
        row.status='review'; row.escalations=[...row.escalations,'Combined portfolio exceeds delegated budget or reserve.'];
      }else{cash-=p.cost;delegated+=p.cost;row.selected=true;}
    }
    return row;
  });
}
function validatePortfolioInputs(proposals,company,policy,now){
  validatePolicy(policy);
  assert(company&&money(company.cash)&&date(now),'Invalid company state or review date');
  assert(dense(proposals)&&proposals.length<=1000&&proposals.every(p=>p&&idOK(p.id))&&new Set(proposals.map(p=>p.id)).size===proposals.length,'Invalid or duplicate proposal ID, or oversized portfolio');
}
export function assessPortfolio(proposals,company,policy,now){
  validatePortfolioInputs(proposals,company,policy,now);
  const rows=proposals.map(p=>({p,result:evaluate(p,company,policy,now)})).sort((a,b)=>a.p.id<b.p.id?-1:a.p.id>b.p.id?1:0);
  const eligible=rows.filter(x=>x.result.status==='eligible');
  // Fail closed for large portfolios: no misleading claim of global optimality.
  let best={units:0,cost:0,ids:[]};
  const cap=Math.max(0,Math.min(company.cash-policy.minCash,policy.maxDelegatedSpend));
  if(eligible.length<=18){
    const suffix=new Array(eligible.length+1).fill(0);
    for(let i=eligible.length-1;i>=0;i--)suffix[i]=suffix[i+1]+Math.round(eligible[i].result.score*100);
    function visit(i,cost,units,ids){
      if(units+suffix[i]<best.units)return;
      if(i===eligible.length){
        if(units>best.units||units===best.units&&(cost<best.cost||cost===best.cost&&JSON.stringify(ids)<JSON.stringify(best.ids)))best={units,cost,ids};
        return;
      }
      const {p,result}=eligible[i];
      if(p.cost<=cap-cost)visit(i+1,cost+p.cost,units+Math.round(result.score*100),[...ids,p.id]);
      visit(i+1,cost,units,ids);
    }
    visit(0,0,0,[]);
  }
  return rows.map(({p,result})=>{
    const selected=best.ids.includes(p.id);
    if(result.status==='eligible'&&!selected)return {...result,selected:false,status:'review',escalations:[...result.escalations,eligible.length>18?'Portfolio exceeds exact solver limit; independent review required.':'Combined portfolio optimization did not select this proposal.']};
    return {...result,selected};
  }).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
}
// Browser sandbox decisions are recomputed from the complete cycle state, never from a caller-provided result.
export function cyclePortfolio(log,proposals,company,policy,now){
  validatePortfolioInputs(proposals,company,policy,now);
  assert(dense(log),'Invalid cycle history');
  let spent=0;const closed=new Set();
  for(const entry of log){
    const p=proposals.find(x=>x.id===entry.proposalId);
    assert(p&&!closed.has(p.id)&&['simulate','reject','refer'].includes(entry.decision),'Invalid or duplicate cycle record');
    if(entry.decision==='simulate'){
      assert(p.cost<=policy.maxDelegatedSpend-spent&&p.cost<=company.cash-policy.minCash-spent,'Recorded spend exceeds cycle limits');
      spent+=p.cost;
    }
    closed.add(p.id);
  }
  return assessPortfolio(proposals.filter(p=>!closed.has(p.id)),{...company,cash:company.cash-spent},{...policy,maxDelegatedSpend:policy.maxDelegatedSpend-spent},now);
}
export function recordDecision(log,proposals,company,policy,now,proposalId,actor,decision,at,note) {
  assert(boundedText(actor)&&date(at)&&boundedText(note),'Actor, time and reason required');
  assert(['simulate','reject','refer'].includes(decision),'Unsupported decision');
  const result=cyclePortfolio(log,proposals,company,policy,now).find(x=>x.id===proposalId);
  assert(result,'Unknown or previously decided proposal');
  assert(decision!=='simulate'||result.status==='eligible'&&result.selected===true,'Cannot simulate non-selected action');
  assert(decision!=='refer'||result.status==='review','Only review proposals can be referred');
  return [...log,{sequence:log.length+1,proposalId,title:result.title,actor,decision,at,note,status:result.status,score:result.score}];
}
export const demo = Object.freeze({
  company:{name:'Northstar Services',cash:82000,monthlyRevenue:124000,monthlyCosts:119000,employees:34},
  now:'2026-12-21T15:00:00Z',
  proposals:[
    {id:'p1',kind:'operational',title:'Improve customer onboarding',cost:6000,risk:1,reversible:true,sensitive:false,impacts:{financial:25,customer:70,workforce:15,resilience:20},evidence:[{source:'Synthetic customer support analysis',asOf:'2026-12-20'}],concerns:[]},
    {id:'p2',kind:'operational',title:'Renegotiate supplier contracts',cost:3500,risk:2,reversible:true,sensitive:false,impacts:{financial:55,customer:5,workforce:10,resilience:35},evidence:[{source:'Synthetic supplier spend ledger',asOf:'2026-12-19'}],concerns:[]},
    {id:'p3',kind:'operational',title:'Pilot employee scheduling improvements',cost:4500,risk:2,reversible:true,sensitive:false,impacts:{financial:15,customer:12,workforce:55,resilience:30},evidence:[{source:'Synthetic workload survey',asOf:'2026-12-20'}],concerns:[]},
    {id:'p4',kind:'employment',title:'Restructure workforce',cost:8000,risk:4,reversible:false,sensitive:true,impacts:{financial:80,customer:-20,workforce:-75,resilience:-25},evidence:[{source:'Synthetic expense forecast',asOf:'2026-12-19'}],concerns:['Employee and service continuity impact unresolved.']},
    {id:'p5',kind:'capital',title:'Acquire competitor',cost:52000,risk:5,reversible:false,sensitive:true,impacts:{financial:90,customer:55,workforce:5,resilience:10},evidence:[{source:'Synthetic acquisition teaser',asOf:'2026-12-18'}],concerns:['Due diligence incomplete.']}
  ]
});
