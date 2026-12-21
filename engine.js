// A deterministic policy kernel. Model output must be validated as untrusted input.
export const dimensions = ['financial','customer','workforce','resilience'];
export const basePolicy = Object.freeze({
  minCash: 50000, maxDelegatedSpend: 10000, maxRisk: 2, maxEvidenceAgeDays: 30,
  weights: Object.freeze({financial: 35, customer: 25, workforce: 25, resilience: 15})
});
const assert = (ok, msg) => { if (!ok) throw new TypeError(msg); };
const money = (n) => Number.isSafeInteger(n) && n >= 0;
const validText = (x) => typeof x === 'string' && x.trim().length > 0;
const date = x => typeof x === 'string' && Number.isFinite(Date.parse(x));
export function validatePolicy(p) {
  assert(money(p.minCash) && money(p.maxDelegatedSpend), 'Invalid financial limits');
  assert(Number.isInteger(p.maxRisk) && p.maxRisk >= 1 && p.maxRisk <= 5, 'Invalid risk limit');
  assert(Number.isInteger(p.maxEvidenceAgeDays) && p.maxEvidenceAgeDays >= 0, 'Invalid evidence age limit');
  assert(dimensions.every(k => Number.isFinite(p.weights?.[k]) && p.weights[k] >= 0), 'Invalid weights');
  assert(dimensions.reduce((sum,k)=>sum+p.weights[k],0)===100, 'Weights must total 100');
}
export function evaluate(proposal, company, policy, now) {
  validatePolicy(policy);
  assert(money(company.cash) && date(now), 'Invalid company state or review date');
  assert(validText(proposal.id) && validText(proposal.title), 'Proposal requires an ID and title');
  assert(money(proposal.cost) && Number.isInteger(proposal.risk) && proposal.risk>=1 && proposal.risk<=5, 'Invalid cost or risk');
  assert(typeof proposal.reversible==='boolean' && typeof proposal.sensitive==='boolean', 'Explicit action classifications required');
  assert(Array.isArray(proposal.evidence) && Array.isArray(proposal.concerns), 'Evidence and concerns required');
  assert(dimensions.every(k => Number.isFinite(proposal.impacts?.[k]) && Math.abs(proposal.impacts[k])<=100), 'Impact outside -100 to 100');
  const evidence = proposal.evidence.filter(e=>validText(e?.source) && date(e?.asOf) && Date.parse(e.asOf)<=Date.parse(now) && Date.parse(now)-Date.parse(e.asOf)<=policy.maxEvidenceAgeDays*86400000);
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
export function assessPortfolio(proposals, company, policy, now) {
  assert(Array.isArray(proposals) && new Set(proposals.map(p=>p.id)).size===proposals.length, 'Duplicate proposal ID');
  const ranked=proposals.map(p=>({p,result:evaluate(p,company,policy,now)}))
    .sort((a,b)=>b.result.score-a.result.score || (a.p.id<b.p.id?-1:a.p.id>b.p.id?1:0));
  let cash=company.cash, delegated=0;
  return ranked.map(({p,result})=>{
    const row={...result,selected:false};
    if(result.status==='eligible'){
      if(cash-p.cost<policy.minCash || delegated+p.cost>policy.maxDelegatedSpend){
        row.status='review'; row.escalations=[...row.escalations,'Combined portfolio exceeds delegated budget or reserve.'];
      }else{cash-=p.cost;delegated+=p.cost;row.selected=true;}
    }
    return row;
  });
}
export function recordDecision(log, proposal, result, actor, decision, at, note) {
  assert(validText(actor)&&date(at)&&validText(note), 'Actor, time and reason required');
  assert(result.id===proposal.id && result.title===proposal.title, 'Proposal mismatch');
  assert(['simulate','reject','refer','approve-for-review'].includes(decision),'Unsupported decision');
  assert(decision!=='simulate'||result.status==='eligible'&&result.selected===true,'Cannot simulate non-selected action');
  assert(decision!=='approve-for-review'||result.status==='review','Only review decisions may be acknowledged');
  assert(!log.some(x=>x.proposalId===proposal.id&&x.decision==='simulate')||decision!=='simulate','Already simulated');
  return [...log,{sequence:log.length+1,proposalId:proposal.id,title:proposal.title,actor,decision,at,note,status:result.status,score:result.score}];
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
