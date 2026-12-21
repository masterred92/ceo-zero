// Diagnostic only: no individual pay setting, payroll integration or employment decision.
const require = (ok, message) => { if (!ok) throw new TypeError(message); };
const amount = x => Number.isSafeInteger(x) && x >= 0;
const positive = x => amount(x) && x > 0;
const label = x => typeof x === 'string' && x.trim().length > 0;
const median = xs => { const a=[...xs].sort((a,b)=>a-b); const m=Math.floor(a.length/2); return a.length%2?a[m]:a[m-1]+(a[m]-a[m-1])/2; };
const round = x => Math.round(x*100)/100;
export const remunerationPolicy = Object.freeze({
  annualBaseFloor: 50000, peerSpreadThreshold: 0.10, leadershipRatioThreshold: 8, minimumCohortSize: 3
});
export function auditRemuneration(data, policy=remunerationPolicy) {
  require(positive(policy.annualBaseFloor) && Number.isFinite(policy.peerSpreadThreshold) && policy.peerSpreadThreshold>=0 && policy.peerSpreadThreshold<=1 &&
    Number.isFinite(policy.leadershipRatioThreshold) && policy.leadershipRatioThreshold>=1 &&
    Number.isInteger(policy.minimumCohortSize) && policy.minimumCohortSize>=3,'Invalid remuneration policy');
  require(data?.currency==='USD' && Array.isArray(data.roles) && data.roles.length<=10000 && Array.isArray(data.records) && data.records.length>0 && data.records.length<=100000,'USD scenario with role definitions and records required');
  const roles=new Map();
  for(const r of data.roles){
    require(r&&label(r.id)&&label(r.title)&&label(r.scope)&&positive(r.minBase)&&positive(r.maxBase)&&r.maxBase>=r.minBase && typeof r.leadership==='boolean','Invalid role definition');
    require(!roles.has(r.id),'Duplicate role ID');roles.set(r.id,r);
  }
  const groups=new Map(),ids=new Set(),flags=[];
  for(const e of data.records){
    require(e&&label(e.id)&&!ids.has(e.id)&&roles.has(e.roleId),'Unknown role or duplicate anonymised record');
    require(positive(e.annualBaseFTE)&&amount(e.annualVariableFTE)&&amount(e.annualEquityFTE)&&amount(e.annualBenefitsFTE),'All four annual FTE compensation components must be provided');
    ids.add(e.id);
    const role=roles.get(e.roleId), total=e.annualBaseFTE+e.annualVariableFTE+e.annualEquityFTE+e.annualBenefitsFTE;
    require(amount(total),'Total compensation out of range');
    const row={id:e.id,base:e.annualBaseFTE,total};
    if(!groups.has(e.roleId))groups.set(e.roleId,[]);
    groups.get(e.roleId).push(row);
    if(row.base<policy.annualBaseFloor)flags.push({type:'base-floor',roleId:e.roleId,recordId:e.id,gap:policy.annualBaseFloor-row.base});
    if(row.base<role.minBase||row.base>role.maxBase)flags.push({type:'outside-role-band',roleId:e.roleId,recordId:e.id,direction:row.base<role.minBase?'below':'above'});
  }
  const cohorts=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([roleId,rows])=>{
    const role=roles.get(roleId);
    if(rows.length<policy.minimumCohortSize)return {roleId,title:role.title,count:rows.length,suppressed:true};
    const base=rows.map(x=>x.base),total=rows.map(x=>x.total);
    const minmax=xs=>xs.reduce(([lo,hi],v)=>[Math.min(lo,v),Math.max(hi,v)],[Infinity,-Infinity]);
    const [baseMin,baseMax]=minmax(base),[totalMin,totalMax]=minmax(total);
    const spread=(baseMax-baseMin)/median(base);
    const totalSpread=(totalMax-totalMin)/median(total);
    if(spread>policy.peerSpreadThreshold)flags.push({type:'peer-base-spread',roleId,spread:round(spread*100)});
    if(totalSpread>policy.peerSpreadThreshold)flags.push({type:'peer-total-spread',roleId,spread:round(totalSpread*100)});
    return {roleId,title:role.title,count:rows.length,suppressed:false,medianBase:median(base),medianTotal:median(total),baseSpreadPct:round(spread*100),totalSpreadPct:round(totalSpread*100)};
  });
  const leaders=[],workers=[];
  for(const [roleId,rows] of groups)(roles.get(roleId).leadership?leaders:workers).push(...rows.map(x=>x.total));
  // Suppress all ratio calculations if either aggregate is too small.
  const leadershipRatio=leaders.length>=policy.minimumCohortSize&&workers.length>=policy.minimumCohortSize?round(median(leaders)/median(workers)):null;
  if(leadershipRatio!==null&&median(leaders)/median(workers)>policy.leadershipRatioThreshold)flags.push({type:'leadership-ratio',ratio:leadershipRatio});
  // Return aggregate counts, never individual salaries or IDs. A trusted reviewer investigates offline.
  const counts={};
  if(!cohorts.some(c=>c.suppressed))for(const flag of flags)counts[flag.type]=(counts[flag.type]??0)+1;
  return {mode:'diagnostic-only',reviewRequired:flags.length>0||cohorts.some(c=>c.suppressed)||leadershipRatio===null,
    recordsReviewed:data.records.length,cohorts,leadershipRatio,flagCounts:counts,flagCountsSuppressed:cohorts.some(c=>c.suppressed),
    limitations:['Role groupings and bands need independent validation.','Unadjusted spreads are review signals, not findings of discrimination.','Small cohorts are suppressed; incomplete coverage requires review.','This module never recommends individual raises, reductions or employment decisions.']};
}
export const sampleRemuneration = {
  currency:'USD',
  roles:[
    {id:'support',title:'Customer support specialist',scope:'Same duties, level and pay market; synthetic',minBase:50000,maxBase:65000,leadership:false},
    {id:'operations',title:'Operations specialist',scope:'Same duties, level and pay market; synthetic',minBase:58000,maxBase:76000,leadership:false},
    {id:'executive',title:'Executive leadership',scope:'Illustrative leadership cohort; synthetic',minBase:150000,maxBase:400000,leadership:true}
  ],
  records:[
    ['A','support',46000,0,0,8000],['B','support',55000,2000,0,8000],['C','support',60000,3000,0,8000],
    ['D','operations',62000,4000,0,8000],['E','operations',63000,4000,0,8000],['F','operations',64000,4000,0,8000],
    ['G','executive',310000,120000,180000,20000],['H','executive',320000,120000,200000,20000],['I','executive',330000,120000,220000,20000]
  ].map(([id,roleId,annualBaseFTE,annualVariableFTE,annualEquityFTE,annualBenefitsFTE])=>({id,roleId,annualBaseFTE,annualVariableFTE,annualEquityFTE,annualBenefitsFTE}))
};
