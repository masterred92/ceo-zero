// Durable, local-only institutional sandbox. Actor IDs are fixture identities, not authenticated accounts.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {evaluate,validatePolicy} from './engine.js';
const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=4096;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const money=v=>Number.isSafeInteger(v)&&v>=0;
const clone=v=>JSON.parse(JSON.stringify(v));
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const roles=['operator','finance','risk','board','worker','auditor'];
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const member=(s,actor,role)=>s.actors.find(a=>a.id===actor&&(!role||a.role===role));
const get=(s,proposalId)=>{const p=s.proposals.find(p=>p.proposal.id===proposalId);check(p,'Unknown proposal');return p};
const open=p=>check(p.state==='pending','Proposal is not pending');
const requireReason=v=>check(text(v),'Documented reason required');
function apply(state,event){
  const {type,actor,at,data:d}=event;
  check(iso(at),'Invalid event timestamp');
  if(type==='genesis'){
    check(state===null&&actor==='system'&&money(d.cash)&&Array.isArray(d.actors)&&d.actors.every(a=>id(a.id)&&roles.includes(a.role))&&new Set(d.actors.map(a=>a.id)).size===d.actors.length,'Invalid genesis');
    validatePolicy(d.policy);
    for(const role of ['operator','finance','risk','worker','auditor'])check(d.actors.some(a=>a.role===role),'Missing role: '+role);
    check(d.actors.filter(a=>a.role==='board').length>=3,'Three distinct board actors required');
    return {cash:d.cash,spent:0,policy:d.policy,policyVersion:1,actors:d.actors,proposals:[],amendment:null,lastAt:at};
  }
  check(state&&member(state,actor)&&Date.parse(at)>=Date.parse(state.lastAt),'Unknown actor or nonmonotonic time');
  const s=state;s.lastAt=at;
  if(type==='submit'){
    check(member(s,actor,'operator'),'Only operator may submit');
    const p=d.proposal;check(p&&id(p.id)&&!s.proposals.some(x=>x.proposal.id===p.id),'Invalid or duplicate proposal');
    const result=evaluate(p,{cash:s.cash},s.policy,at);
    s.proposals.push({proposal:p,submittedBy:actor,policyVersion:s.policyVersion,revision:sha(p),state:'pending',approvals:[],challenges:[],initialResult:result});return s;
  }
  if(type==='amend-propose'){
    check(member(s,actor,'board')&&!s.amendment,'Only board may propose one amendment at a time');
    validatePolicy(d.policy);requireReason(d.reason);
    s.amendment={policy:d.policy,proposer:actor,reason:d.reason,approvals:[],revision:sha(d.policy)};return s;
  }
  if(type==='amend-vote'){
    const a=s.amendment;check(a&&member(s,actor,'board')&&actor!==a.proposer&&!a.approvals.includes(actor)&&a.revision===d.revision,'Independent, exact amendment vote required');
    requireReason(d.reason);a.approvals.push(actor);
    if(a.approvals.length===2){
      s.policy=a.policy;s.policyVersion++;s.amendment=null;
      for(const p of s.proposals)if(p.state==='pending')p.state='stale-policy';
    }
    return s;
  }
  const p=get(s,d.proposalId);
  if(type==='outcome'){
    check(member(s,actor,'auditor')&&p.state==='simulated'&&!p.outcome,'Independent auditor must record one outcome after simulation');
    requireReason(d.evidence);check(Number.isFinite(d.observed)&&text(d.metric),'Observed outcome and metric required');
    p.outcome={metric:d.metric,observed:d.observed,evidence:d.evidence,actor,at};return s;
  }
  open(p);check(p.policyVersion===s.policyVersion&&d.revision===p.revision,'Stale policy or proposal revision');
  requireReason(d.reason);
  if(type==='challenge'){
    check(['risk','finance','worker','auditor','board'].includes(member(s,actor).role),'Independent challenger required');
    check(!p.challenges.some(c=>c.actor===actor&&!c.resolved),'Open challenge already exists');
    p.challenges.push({actor,reason:d.reason,resolved:false});p.approvals=[];return s;
  }
  if(type==='resolve'){
    const c=p.challenges.find(c=>c.actor===actor&&!c.resolved);check(c,'Only challenger may resolve own objection');c.resolved=true;c.resolution=d.reason;return s;
  }
  if(type==='approve'){
    const role=member(s,actor).role;
    check(['finance','risk','worker'].includes(role)&&actor!==p.submittedBy&&!p.approvals.some(a=>a.actor===actor||a.role===role),'Distinct independent approver role required');
    check(p.challenges.every(c=>c.resolved),'Open objection');
    const r=evaluate(p.proposal,{cash:s.cash},s.policy,at);check(r.status==='eligible','Policy does not permit delegated simulation');
    p.approvals.push({actor,role,at});return s;
  }
  if(type==='reject'){
    check(member(s,actor,'risk')||member(s,actor,'board')||actor===p.submittedBy,'No rejection authority');p.state='rejected';return s;
  }
  if(type==='simulate'){
    check(member(s,actor,'operator')&&actor===p.submittedBy,'Submitting operator required');
    check(p.challenges.every(c=>c.resolved)&&['finance','risk','worker'].every(r=>p.approvals.some(a=>a.role===r)),'Independent approval quorum and no open challenges required');
    check(p.approvals.every(a=>Date.parse(at)-Date.parse(a.at)<=86400000),'Approval stale');
    const result=evaluate(p.proposal,{cash:s.cash},s.policy,at);check(result.status==='eligible','Policy no longer permits action');
    const cost=p.proposal.cost;check(cost<=s.policy.maxDelegatedSpend-s.spent,'Cycle budget already committed');
    check(cost<=s.cash-s.policy.minCash,'Cash reserve would be breached');
    s.cash-=cost;s.spent+=cost;p.state='simulated';p.simulatedAt=at;return s;
  }
  throw Error('Unsupported event type');
}
export class Institution {
  constructor(path=':memory:',clock=()=>new Date().toISOString()){
    this.db=new DatabaseSync(path);this.clock=clock;
    this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, payload TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL);');
  }
  read(){
    let state=null,prev='GENESIS',seq=0;
    for(const row of this.db.prepare('SELECT seq,payload,prev,hash FROM events ORDER BY seq').iterate()){
      check(row.seq===seq+1&&row.prev===prev&&row.hash===sha([row.seq,row.prev,row.payload]),'Ledger integrity failure');
      const event=JSON.parse(row.payload);state=apply(state,event);seq=row.seq;prev=row.hash;
    }
    return {version:seq,head:prev,state:state?clone(state):null};
  }
  append(expectedVersion,type,actor,data){
    this.db.exec('BEGIN IMMEDIATE');
    try{
      const prev=this.read();check(Number.isInteger(expectedVersion)&&expectedVersion===prev.version,'Concurrent or stale command');
      const event={type,actor,at:this.clock(),data:clone(data)};const state=apply(prev.state,event);
      const payload=JSON.stringify(event),seq=prev.version+1,hash=sha([seq,prev.head,payload]);
      this.db.prepare('INSERT INTO events(seq,payload,prev,hash) VALUES(?,?,?,?)').run(seq,payload,prev.head,hash);
      this.db.exec('COMMIT');return {version:seq,head:hash,state:clone(state)};
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  close(){this.db.close();}
}
export const fixtureActors=[{id:'ops',role:'operator'},{id:'finance',role:'finance'},{id:'risk',role:'risk'},{id:'worker',role:'worker'},{id:'audit',role:'auditor'},{id:'board-a',role:'board'},{id:'board-b',role:'board'},{id:'board-c',role:'board'}];
