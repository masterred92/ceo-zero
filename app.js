import {basePolicy,demo,dimensions,assessPortfolio,cyclePortfolio,recordDecision} from './engine.js';
import {auditRemuneration,remunerationPolicy,sampleRemuneration} from './remuneration.js';
import {auditLocalMarket,screenWageSuppression,assessCommunity,sampleCommunity,communityPolicy} from './community.js';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const demoScenario=()=>structuredClone({...demo,remuneration:sampleRemuneration,community:sampleCommunity});
let scenario=demoScenario(),policy=structuredClone(basePolicy),payPolicy=structuredClone(remunerationPolicy),payAudit=null,communityAudit=null,log=[],results=[];
function fail(e){$('error').hidden=false;$('error').textContent=e.message;}
function clearError(){$('error').hidden=true;}
function refreshPay(){
  payAudit=scenario.remuneration?auditRemuneration(scenario.remuneration,payPolicy):null;
  const status=$('pay-status');status.textContent=payAudit?(payAudit.reviewRequired?'Review required':'No threshold alerts'):'No compensation data';status.className='tag '+(payAudit?.reviewRequired?'review':'');
  const summary=$('pay-summary'),cohorts=$('pay-cohorts');summary.replaceChildren();cohorts.replaceChildren();
  if(!payAudit){summary.append(el('p','Import a scenario containing remuneration data to run diagnostics.'));return;}
  const labels={'base-floor':'Below annual base floor','outside-role-band':'Outside role band','peer-base-spread':'Peer base pay spread','peer-total-spread':'Peer total pay spread','leadership-ratio':'Leadership ratio threshold'};
  const bar=el('div',undefined,'pay-overview');for(const [label,value] of [['Records reviewed',payAudit.recordsReviewed],['Leadership / worker median total pay',payAudit.leadershipRatio===null?'Suppressed':payAudit.leadershipRatio+'×'],['Diagnostic flags',payAudit.flagCountsSuppressed?'Suppressed':Object.values(payAudit.flagCounts).reduce((a,b)=>a+b,0)]]){const d=el('div',undefined,'metric');d.append(el('span',label),el('strong',value));bar.append(d);}summary.append(bar);
  for(const [k,n] of Object.entries(payAudit.flagCounts))summary.append(el('p',labels[k]+': '+n,'reason'));
  for(const c of payAudit.cohorts){const d=el('div',undefined,'record');d.append(el('strong',c.title+' · '+c.count+' records'));d.append(el('p',c.suppressed?'Compensation statistics suppressed: insufficient cohort size.':'Median base '+money(c.medianBase)+' · median total '+money(c.medianTotal)+' · base spread '+c.baseSpreadPct+'% · total spread '+c.totalSpreadPct+'%'));cohorts.append(d);}
}
function payFields(){const f=$('pay-policy');f.elements.annualBaseFloor.value=payPolicy.annualBaseFloor;f.elements.spread.value=payPolicy.peerSpreadThreshold*100;f.elements.leadershipRatioThreshold.value=payPolicy.leadershipRatioThreshold;}
$('pay-policy').onsubmit=e=>{e.preventDefault();try{clearError();const f=new FormData(e.target),next={...payPolicy,annualBaseFloor:+f.get('annualBaseFloor'),peerSpreadThreshold:+f.get('spread')/100,leadershipRatioThreshold:+f.get('leadershipRatioThreshold')};auditRemuneration(scenario.remuneration??sampleRemuneration,next);payPolicy=next;refreshPay();refreshCommunity();}catch(err){fail(err);}};
function reviewCommunity(sc){
  if(!sc.community)return null;
  const date=sc.now.slice(0,10),data=sc.community;
  return {market:sc.remuneration&&data.market?auditLocalMarket(sc.remuneration,data.market,date,communityPolicy,payPolicy.annualBaseFloor):null,sector:data.sector?screenWageSuppression(data.sector,date):null,outcomes:data.outcomes?assessCommunity(data.outcomes):null};
}
function refreshCommunity(){
  communityAudit=reviewCommunity(scenario);
  const container=$('community-results');container.replaceChildren();
  if(!communityAudit){container.append(el('p','No community-market observations supplied.'));return;}
  const {market,sector,outcomes}=communityAudit;
  const section=(title,lines)=>{const d=el('div',undefined,'record');d.append(el('h3',title));for(const line of lines)d.append(el('p',line,'reason'));container.append(d);};
  if(market)section('Local wage reference · '+market.geography,[market.referenceFloorAnnual===null?'Reference unavailable: evidence missing or stale.':'Uniform needs-based floor: '+money(market.referenceFloorAnnual)+' / year',...market.results.map(r=>r.title+': '+(r.status==='review'?money(r.referenceAnnual)+' reference · '+r.belowReferenceCount+' below reference · local market discount '+r.localMarketDiscountPct+'%':r.status))]);
  if(sector)section('Sector wage suppression screening',[sector.scope+' · '+sector.years.join('–'),'Real compensation '+sector.realCompensationGrowthPct+'% · productivity '+sector.productivityGrowthPct+'% · gap '+sector.gapPctPoints+' percentage points','Labour share change: '+sector.labourShareChangePctPoints+' points · employer HHI: '+(sector.employerHHI??'Unavailable'),sector.signals.join(' · ')||'No threshold signals',sector.conclusion]);
  if(outcomes){const labels={realMedianWageIndex:'Real median wage index',livingWageCoveragePct:'Living wage coverage (%)',localSupplierSpendPct:'Local purchasing (%)',predictableSchedulePct:'Predictable schedules (%)',voluntaryTurnoverPct:'Voluntary turnover (%)',injuriesPer100FTE:'Injuries per 100 FTE',grievancesResolvedOnTimePct:'Grievances resolved on time (%)'};section('Worker and community outcomes',[outcomes.scope,...outcomes.results.map(r=>labels[r.metric]+': '+r.baseline+' → '+r.current+' ('+r.status+')'),outcomes.missingSafeguards.length?'Worker-rights safeguards not verified: '+outcomes.missingSafeguards.join(', '):'All declared worker-rights safeguards present; independent verification required.',outcomes.conclusion]);}
}
function refresh(){
  refreshPay();refreshCommunity();
  results=cyclePortfolio(log,scenario.proposals,scenario.company,policy,scenario.now);
  const c=scenario.company;
  $('company').textContent=c.name+' · scenario as of '+scenario.now.slice(0,10);
  const simulated=log.filter(x=>x.decision==='simulate').reduce((s,x)=>s+scenario.proposals.find(p=>p.id===x.proposalId).cost,0);
  $('metrics').replaceChildren(...[['Cash after simulation',money(c.cash-simulated)],['Simulated spending',money(simulated)],['Selected proposals',results.filter(x=>x.selected).length],['Review or blocked',results.filter(x=>!x.selected).length]].map(([name,v])=>{const d=el('div',undefined,'metric');d.append(el('span',name),el('strong',v));return d;}));
  $('queue-count').textContent=results.length+' pending';
  $('queue').replaceChildren(...results.map(r=>{
    const p=scenario.proposals.find(x=>x.id===r.id),d=el('article',undefined,'proposal'),top=el('div',undefined,'proposal-top');
    top.append(el('h3',r.title),el('span',r.selected?'Selected':r.status==='review'?'Human review':'Blocked','tag '+r.status));d.append(top);
    const details=el('div',undefined,'details');for(const text of ['Score '+r.score.toFixed(2),money(p.cost)+' cost','Risk '+p.risk+'/5',r.evidenceCount+' valid evidence items'])details.append(el('span',text));d.append(details);
    const impacts=el('div',undefined,'impacts');for(const k of dimensions){const a=el('div',k,'impact');a.append(el('strong',(p.impacts[k]>0?'+':'')+p.impacts[k],p.impacts[k]<0?'negative':'positive'));impacts.append(a);}d.append(impacts);
    for(const text of [...r.blocks,...r.escalations])d.append(el('div',text,'reason'));
    for(const evidence of p.evidence)d.append(el('div','Evidence: '+(evidence?.source??'Invalid source')+' · '+(evidence?.asOf??'No date'),'reason'));
    const prior=log.find(x=>x.proposalId===p.id);
    if(prior){d.append(el('div','Recorded: '+prior.decision+' — '+prior.note,'reason'));return d;}
    const controls=el('div',undefined,'decision-actions'),note=el('input');note.placeholder='Decision reason (required)';note.setAttribute('aria-label','Reason for '+p.title);controls.append(note);
    const add=(label,decision,cls)=>{const b=el('button',label,cls);b.onclick=()=>{try{clearError();log=recordDecision(log,scenario.proposals,scenario.company,policy,scenario.now,p.id,'Demo operator',decision,new Date().toISOString(),note.value);refresh();}catch(e){fail(e);}};controls.append(b);};
    if(r.selected)add('Simulate action','simulate');if(r.status==='review')add('Refer to board','refer');add('Reject','reject','secondary');d.append(controls);return d;
  }));
  $('records').replaceChildren(...(log.length?log.map(x=>{const d=el('div',undefined,'record');d.append(el('strong',x.sequence+'. '+x.title+' — '+x.decision),el('p',x.actor+' · '+x.at+' · '+x.note));return d;}):[el('div','No decisions recorded yet.','empty')]));
}
function fields(){const f=$('policy');for(const k of ['minCash','maxDelegatedSpend','maxRisk','maxEvidenceAgeDays'])f.elements[k].value=policy[k];$('weights').replaceChildren(...dimensions.map(k=>{const l=el('label',k);const i=el('input');i.type='number';i.name=k;i.min=0;i.max=100;i.required=true;i.value=policy.weights[k];l.append(i);return l;}));}
$('policy').onsubmit=e=>{e.preventDefault();try{clearError();const f=new FormData(e.target),next={minCash:+f.get('minCash'),maxDelegatedSpend:+f.get('maxDelegatedSpend'),maxRisk:+f.get('maxRisk'),maxEvidenceAgeDays:+f.get('maxEvidenceAgeDays'),weights:Object.fromEntries(dimensions.map(k=>[k,+f.get(k)]))};assessPortfolio(scenario.proposals,scenario.company,next,scenario.now);if(log.length&&!confirm('Start a new cycle and clear the session record? Export it first if needed.'))return;policy=next;log=[];refresh();}catch(e){fail(e);}};
$('reset').onclick=()=>{if(log.length&&!confirm('Reset and clear session record?'))return;scenario=demoScenario();policy=structuredClone(basePolicy);payPolicy=structuredClone(remunerationPolicy);log=[];clearError();fields();payFields();refresh();};
$('import').onchange=async e=>{try{clearError();const file=e.target.files[0];if(!file)return;if(file.size>1_000_000)throw Error('Scenario exceeds 1 MB');const next=JSON.parse(await file.text());if(typeof next.company?.name!=='string'||!next.proposals?.length)throw Error('Scenario requires company name and proposals');assessPortfolio(next.proposals,next.company,policy,next.now);if(next.remuneration)auditRemuneration(next.remuneration,payPolicy);reviewCommunity(next);if(log.length&&!confirm('Replace scenario and clear session record?'))return;scenario=next;log=[];refresh();}catch(err){fail(err);}finally{e.target.value='';}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:3,scenario:{company:{name:scenario.company.name,cash:scenario.company.cash},now:scenario.now,proposals:scenario.proposals.map(({id,title,kind,cost,risk,reversible,sensitive,impacts})=>({id,title,kind,cost,risk,reversible,sensitive,impacts}))},policy,payPolicy,payAudit,communityPolicy,communityAudit,results,records:log,mode:'simulation'},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='executive-zero-cycle.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
fields();payFields();refresh();
