import {auditRemuneration} from './remuneration.js';
// All inputs are observations or explicitly stated policy assumptions, not individual employment decisions.
const check=(ok,msg)=>{if(!ok)throw new TypeError(msg)};
const pos=n=>Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER;
const nonneg=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER;
const pct=n=>nonneg(n)&&n<=100;
const str=x=>typeof x==='string'&&x.trim().length>0;
const round=n=>Math.round(n*100)/100;
const change=(a,b)=>100*(b/a-1);
const median=xs=>{const a=[...xs].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2};
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const fresh=(e,now,age)=>e&&str(e.source)&&validDate(e.asOf)&&Date.parse(e.asOf)<=Date.parse(now)&&Date.parse(now)-Date.parse(e.asOf)<=age*86400000;
export const communityPolicy=Object.freeze({marketPremiumPct:5,needsBufferPct:10,maxBenchmarkAgeDays:730,minimumCohortSize:3,annualizedGapPctPoints:2,realMarketDiscountPct:15,employerHHIAlert:2500,annualLabourShareDropPctPoints:1});
export function auditLocalMarket(remuneration,bench,now,policy=communityPolicy,companyBaseFloor=0){
  auditRemuneration(remuneration);
  check(Number.isSafeInteger(companyBaseFloor)&&companyBaseFloor>=0,'Invalid company base floor');
  check(validDate(now),'Use ISO review date');
  check([policy.marketPremiumPct,policy.needsBufferPct,policy.realMarketDiscountPct].every(pct)&&Number.isInteger(policy.maxBenchmarkAgeDays)&&policy.maxBenchmarkAgeDays>=0&&Number.isInteger(policy.minimumCohortSize)&&policy.minimumCohortSize>=3,'Invalid market review policy');
  check(bench?.currency==='USD'&&str(bench.geography)&&str(bench.householdReference)&&pos(bench.livingWageAnnual)&&pos(bench.legalFloorAnnual)&&pos(bench.priceIndex)&&Array.isArray(bench.roles),'Invalid market benchmark');
  const byRole=new Map();
  for(const r of bench.roles){
    check(str(r.roleId)&&str(r.occupation)&&pos(r.localMedianAnnual)&&pos(r.nationalMedianAnnual)&&!byRole.has(r.roleId),'Invalid or duplicate occupation benchmark');
    byRole.set(r.roleId,r);
  }
  const commonFresh=[bench.needsEvidence,bench.legalEvidence,bench.priceEvidence].every(e=>fresh(e,now,policy.maxBenchmarkAgeDays));
  const floor=commonFresh?Math.ceil(Math.max(companyBaseFloor,bench.legalFloorAnnual,bench.livingWageAnnual*(100+policy.needsBufferPct)/100)):null;
  const results=[];
  for(const role of remuneration.roles){
    const people=remuneration.records.filter(e=>e.roleId===role.id),r=byRole.get(role.id);
    if(people.length<policy.minimumCohortSize){results.push({roleId:role.id,title:role.title,status:'suppressed'});continue;}
    if(!commonFresh||!r||!fresh(r.evidence,now,policy.maxBenchmarkAgeDays)){results.push({roleId:role.id,title:role.title,status:'missing-or-stale-evidence'});continue;}
    check(people.every(e=>pos(e.annualBaseFTE)),'Invalid base compensation');
    const reference=Math.ceil(Math.max(floor,role.minBase,r.localMedianAnnual*(100+policy.marketPremiumPct)/100));
    const current=median(people.map(e=>e.annualBaseFTE));
    const purchasingPowerPeer=r.nationalMedianAnnual*bench.priceIndex/100;
    check(Number.isSafeInteger(reference)&&Number.isFinite(purchasingPowerPeer)&&purchasingPowerPeer>0&&Number.isFinite(100*(1-r.localMedianAnnual/purchasingPowerPeer)),'Benchmark arithmetic overflow');
    results.push({roleId:role.id,title:role.title,status:'review',referenceAnnual:reference,medianBaseAnnual:current,
      medianGapPct:round(100*(current/reference-1)),localMarketDiscountPct:round(100*(1-r.localMedianAnnual/purchasingPowerPeer)),marketDiscountAlert:100*(1-r.localMedianAnnual/purchasingPowerPeer)>=policy.realMarketDiscountPct,
      belowReferenceCount:people.filter(e=>e.annualBaseFTE<reference).length});
  }
  return {mode:'diagnostic-only',geography:bench.geography,householdReference:bench.householdReference,referenceFloorAnnual:floor,results,
    reviewRequired:floor===null||results.some(r=>r.status!=='review'||r.belowReferenceCount>0||r.marketDiscountAlert),
    method:'max(company floor, documented role minimum, legal floor, living costs + buffer, local occupation median + premium); national price-adjusted comparison is a diagnostic only'};
}
export function screenWageSuppression(sector,now,policy=communityPolicy){
  check(validDate(now)&&str(sector?.scope)&&str(sector?.deflator)&&Array.isArray(sector.periods)&&sector.periods.length>=2,'Comparable sector history and deflator required');
  check([policy.annualizedGapPctPoints,policy.realMarketDiscountPct,policy.annualLabourShareDropPctPoints].every(nonneg)&&Number.isInteger(policy.maxBenchmarkAgeDays)&&policy.maxBenchmarkAgeDays>=0&&pos(policy.employerHHIAlert)&&policy.employerHHIAlert<=10000,'Invalid sector alert thresholds');
  const periods=[...sector.periods].sort((a,b)=>a.year-b.year);
  check(periods.every((p,i)=>Number.isInteger(p.year)&&p.year>=1900&&p.year<=Number(now.slice(0,4))&&(!i||p.year>periods[i-1].year)&&pos(p.realHourlyCompensationIndex)&&pos(p.realOutputPerHourIndex)&&pct(p.labourSharePct)&&fresh(p.evidence,now,policy.maxBenchmarkAgeDays)),'Invalid or stale sourced sector series');
  const a=periods[0],b=periods.at(-1);
  const realPay=change(a.realHourlyCompensationIndex,b.realHourlyCompensationIndex),productivity=change(a.realOutputPerHourIndex,b.realOutputPerHourIndex);
  const years=b.year-a.year,annualComp=100*(Math.pow(b.realHourlyCompensationIndex/a.realHourlyCompensationIndex,1/years)-1),annualProductivity=100*(Math.pow(b.realOutputPerHourIndex/a.realOutputPerHourIndex,1/years)-1);
  check([realPay,productivity,annualComp,annualProductivity].every(Number.isFinite),'Sector growth overflow');
  let hhi=null;
  if(sector.employerEmploymentSharesPct!==undefined){
    const shares=sector.employerEmploymentSharesPct;
    check(Array.isArray(shares)&&shares.length>0&&shares.every(pct)&&Math.abs(shares.reduce((s,x)=>s+x,0)-100)<0.000001&&fresh(sector.concentrationEvidence,now,policy.maxBenchmarkAgeDays),'Complete employer shares and fresh evidence required');
    hhi=round(shares.reduce((s,x)=>s+x*x,0));
  }
  const flags=[];
  if(annualProductivity-annualComp>=policy.annualizedGapPctPoints)flags.push('productivity-compensation divergence');
  if((a.labourSharePct-b.labourSharePct)/years>=policy.annualLabourShareDropPctPoints)flags.push('declining labour share');
  if(hhi!==null&&hhi>=policy.employerHHIAlert)flags.push('employer concentration');
  return {scope:sector.scope,years:[a.year,b.year],realCompensationGrowthPct:round(realPay),productivityGrowthPct:round(productivity),gapPctPoints:round(productivity-realPay),
    annualCompensationGrowthPct:round(annualComp),annualProductivityGrowthPct:round(annualProductivity),annualizedGapPctPoints:round(annualProductivity-annualComp),labourShareChangePctPoints:round(b.labourSharePct-a.labourSharePct),employerHHI:hhi,signals:flags,
    conclusion:flags.length?'Investigate potential wage suppression; causation not established.':'No configured signal triggered; not proof of competitive wages.',
    limitations:['Comparable sector scope and series definitions must be validated.','Demand, capital investment, occupational mix and measurement choices may explain gaps.','Concentration alone does not establish market power, collusion or illegality.']};
}
export function assessCommunity(data){
  const keys={realMedianWageIndex:'higher',livingWageCoveragePct:'higher',localSupplierSpendPct:'higher',predictableSchedulePct:'higher',voluntaryTurnoverPct:'lower',injuriesPer100FTE:'lower',grievancesResolvedOnTimePct:'higher'};
  check(data&&str(data.scope)&&str(data.source)&&data.baseline&&data.current,'Community scope, source and observations required');
  const results=Object.entries(keys).map(([k,direction])=>{
    const a=data.baseline[k],b=data.current[k];
    check((k.endsWith('Pct')?[a,b].every(pct):[a,b].every(nonneg)),'Invalid observation: '+k);
    return {metric:k,baseline:a,current:b,delta:round(b-a),direction,status:a===b?'unchanged':(direction==='higher'?b>a:b<a)?'improved':'worsened'};
  });
  // Rights are obligations, not optimization weights. Do not collect union activity or target union participation.
  const safeguards=['independentWorkerRepresentation','collectiveBargainingProtected','nonRetaliation','confidentialGrievanceChannel','independentAppeal'];
  const missingSafeguards=safeguards.filter(k=>data.workerRights?.[k]!==true);
  return {scope:data.scope,results,missingSafeguards,reviewRequired:missingSafeguards.length>0||results.some(x=>x.status==='worsened'),
    conclusion:'Observed changes only; attribution requires an independent comparator and credible counterfactual. Worker representation remains protected regardless of outcomes.'};
}
const evidence={source:'Synthetic demonstration series; not actual market data',asOf:'2026-12-01'};
export const sampleCommunity={
  market:{currency:'USD',geography:'Illustrative local labour market',householdReference:'One adult, no children; uniform role-neutral benchmark',livingWageAnnual:48000,legalFloorAnnual:30000,priceIndex:95,needsEvidence:evidence,legalEvidence:evidence,priceEvidence:evidence,roles:[
    {roleId:'support',occupation:'Illustrative customer support',localMedianAnnual:47000,nationalMedianAnnual:62000,evidence},
    {roleId:'operations',occupation:'Illustrative operations',localMedianAnnual:65000,nationalMedianAnnual:70000,evidence},
    {roleId:'executive',occupation:'Illustrative executive leadership',localMedianAnnual:290000,nationalMedianAnnual:300000,evidence}]},
  sector:{scope:'Illustrative customer support sector, same geography',deflator:'Synthetic consistent consumer-price basis',periods:[
    {year:2021,realHourlyCompensationIndex:100,realOutputPerHourIndex:100,labourSharePct:64,evidence},
    {year:2026,realHourlyCompensationIndex:103,realOutputPerHourIndex:125,labourSharePct:56,evidence}],
    employerEmploymentSharesPct:[45,35,20],concentrationEvidence:evidence},
  outcomes:{scope:'Illustrative company and local supply chain',source:'Synthetic paired observations',baseline:{realMedianWageIndex:100,livingWageCoveragePct:83,localSupplierSpendPct:30,predictableSchedulePct:65,voluntaryTurnoverPct:18,injuriesPer100FTE:2,grievancesResolvedOnTimePct:65},
    current:{realMedianWageIndex:105,livingWageCoveragePct:89,localSupplierSpendPct:40,predictableSchedulePct:78,voluntaryTurnoverPct:15,injuriesPer100FTE:1.5,grievancesResolvedOnTimePct:82},
    workerRights:{independentWorkerRepresentation:true,collectiveBargainingProtected:true,nonRetaliation:true,confidentialGrievanceChannel:true,independentAppeal:false}}
};
