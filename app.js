import {basePolicy,demo,dimensions,assessPortfolio,recordDecision} from './engine.js';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
let scenario=structuredClone(demo),policy=structuredClone(basePolicy),log=[],results=[];
function fail(e){$('error').hidden=false;$('error').textContent=e.message;}
function clearError(){$('error').hidden=true;}
function refresh(){
  results=assessPortfolio(scenario.proposals,scenario.company,policy,scenario.now);
  const c=scenario.company;
  $('company').textContent=c.name+' · scenario as of '+scenario.now.slice(0,10);
  const simulated=log.filter(x=>x.decision==='simulate').reduce((s,x)=>s+scenario.proposals.find(p=>p.id===x.proposalId).cost,0);
  $('metrics').replaceChildren(...[['Cash before simulation',money(c.cash)],['Simulated spending',money(simulated)],['Selected proposals',results.filter(x=>x.selected).length],['Review or blocked',results.filter(x=>!x.selected).length]].map(([name,v])=>{const d=el('div',undefined,'metric');d.append(el('span',name),el('strong',v));return d;}));
  $('queue-count').textContent=results.length+' proposals';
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
    const add=(label,decision,cls)=>{const b=el('button',label,cls);b.onclick=()=>{try{clearError();log=recordDecision(log,p,r,'Demo operator',decision,new Date().toISOString(),note.value);refresh();}catch(e){fail(e);}};controls.append(b);};
    if(r.selected)add('Simulate action','simulate');if(r.status==='review')add('Refer to board','refer');add('Reject','reject','secondary');d.append(controls);return d;
  }));
  $('records').replaceChildren(...(log.length?log.map(x=>{const d=el('div',undefined,'record');d.append(el('strong',x.sequence+'. '+x.title+' — '+x.decision),el('p',x.actor+' · '+x.at+' · '+x.note));return d;}):[el('div','No decisions recorded yet.','empty')]));
}
function fields(){const f=$('policy');for(const k of ['minCash','maxDelegatedSpend','maxRisk','maxEvidenceAgeDays'])f.elements[k].value=policy[k];$('weights').replaceChildren(...dimensions.map(k=>{const l=el('label',k);const i=el('input');i.type='number';i.name=k;i.min=0;i.max=100;i.required=true;i.value=policy.weights[k];l.append(i);return l;}));}
$('policy').onsubmit=e=>{e.preventDefault();try{clearError();const f=new FormData(e.target),next={minCash:+f.get('minCash'),maxDelegatedSpend:+f.get('maxDelegatedSpend'),maxRisk:+f.get('maxRisk'),maxEvidenceAgeDays:+f.get('maxEvidenceAgeDays'),weights:Object.fromEntries(dimensions.map(k=>[k,+f.get(k)]))};assessPortfolio(scenario.proposals,scenario.company,next,scenario.now);if(log.length&&!confirm('Start a new cycle and clear the session record? Export it first if needed.'))return;policy=next;log=[];refresh();}catch(e){fail(e);}};
$('reset').onclick=()=>{if(log.length&&!confirm('Reset and clear session record?'))return;scenario=structuredClone(demo);policy=structuredClone(basePolicy);log=[];clearError();fields();refresh();};
$('import').onchange=async e=>{try{clearError();const file=e.target.files[0];if(!file)return;if(file.size>1_000_000)throw Error('Scenario exceeds 1 MB');const next=JSON.parse(await file.text());if(typeof next.company?.name!=='string'||!next.proposals?.length)throw Error('Scenario requires company name and proposals');assessPortfolio(next.proposals,next.company,policy,next.now);if(log.length&&!confirm('Replace scenario and clear session record?'))return;scenario=next;log=[];refresh();}catch(err){fail(err);}finally{e.target.value='';}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,scenario,policy,results,records:log,mode:'simulation'},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='executive-zero-cycle.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
fields();refresh();
