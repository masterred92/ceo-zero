// Synthetic financial laboratory. All monetary amounts are integer USD cents.
const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
const cents=n=>Number.isSafeInteger(n)&&n>=0;
const signed=n=>Number.isSafeInteger(n);
const accounts=['cash','receivables','equipment','payables','equity','revenue','payroll','suppliers','maintenance','training'];
const debitNormal=new Set(['cash','receivables','equipment','payroll','suppliers','maintenance','training']);
export class Ledger {
  #balances=Object.fromEntries(accounts.map(a=>[a,0]));
  #entries=[];
  post(id,description,lines){
    check(typeof id==='string'&&id.length>0&&!this.#entries.some(e=>e.id===id)&&typeof description==='string'&&description.length>0,'Unique journal id and description required');
    check(Array.isArray(lines)&&lines.length>=2&&lines.length<=1000&&Array.from(lines).every(l=>accounts.includes(l.account)&&cents(l.debit)&&cents(l.credit)&&((l.debit>0)!==(l.credit>0))),'Invalid journal line');
    const debits=lines.reduce((s,l)=>s+l.debit,0),credits=lines.reduce((s,l)=>s+l.credit,0);
    check(cents(debits)&&debits===credits,'Journal must balance');
    const next={...this.#balances};
    for(const l of lines){next[l.account]+=debitNormal.has(l.account)?l.debit-l.credit:l.credit-l.debit;check(signed(next[l.account]),'Monetary overflow');}
    check(next.cash>=0&&next.payables>=0&&next.receivables>=0,'Negative cash or obligation balance');
    this.#balances=next;this.#entries.push(structuredClone({id,description,lines}));
  }
  snapshot(){
    const b={...this.#balances},assets=b.cash+b.receivables+b.equipment,expenses=b.payroll+b.suppliers+b.maintenance+b.training,totalEquity=b.equity+b.revenue-expenses;
    check([assets,expenses,totalEquity,b.payables+totalEquity].every(signed)&&assets===b.payables+totalEquity,'Accounting equation failed');
    return {balances:b,assets,liabilities:b.payables,equity:totalEquity,netIncome:b.revenue-expenses,entries:this.#entries.length};
  }
  journal(){return structuredClone(this.#entries)}
}
const transfer=(ledger,id,desc,dr,cr,amount)=>{if(amount)ledger.post(id,desc,[{account:dr,debit:amount,credit:0},{account:cr,debit:0,credit:amount}])};
export function npvCents(cost,flows,discountRate){
  check(cents(cost)&&Array.isArray(flows)&&flows.length>0&&flows.every(signed)&&Number.isFinite(discountRate)&&discountRate> -1,'Invalid NPV inputs');
  const result=flows.reduce((s,v,i)=>s+v/Math.pow(1+discountRate,i+1),-cost);check(Number.isFinite(result)&&Math.abs(result)<=Number.MAX_SAFE_INTEGER,'NPV overflow');return Math.round(result)||0;
}
// Compare complete projects; mandatory maintenance has explicit precedence and partial funding is forbidden.
export function allocateCapital({cash,reserve,mandatory,projects,discountRate}){
  check(cents(cash)&&cents(reserve)&&Array.isArray(mandatory)&&Array.isArray(projects)&&projects.length<=18&&Number.isFinite(discountRate)&&discountRate>-1,'Invalid capital plan');
  const all=[...mandatory,...projects];check(all.every(p=>typeof p.id==='string'&&p.id.length>0&&cents(p.cost))&&new Set(all.map(p=>p.id)).size===all.length,'Invalid or duplicate projects');
  const required=mandatory.reduce((s,p)=>s+p.cost,0),capacity=Math.max(0,cash-reserve);
  check(cents(required),'Mandatory obligations overflow');
  if(required>capacity)return {status:'infeasible-mandatory-obligations',required,capacity,selected:[],unfundedMandatory:mandatory.map(p=>p.id)};
  const ranked=projects.map(p=>({...p,npv:npvCents(p.cost,p.flows,discountRate)})).filter(p=>p.npv>0).sort((a,b)=>a.id<b.id?-1:1);
  let best={ids:[],cost:0,npv:0};
  function visit(i,ids,cost,npv){if(i===ranked.length){if(npv>best.npv||(npv===best.npv&&cost<best.cost))best={ids,cost,npv};return;}
    const p=ranked[i];if(p.cost<=capacity-required-cost)visit(i+1,[...ids,p.id],cost+p.cost,npv+p.npv);visit(i+1,ids,cost,npv);}
  visit(0,[],0,0);
  return {status:'feasible',required,capacity,selected:[...mandatory.map(p=>p.id),...best.ids],discretionaryNpv:best.npv,committed:required+best.cost,residual:capacity-required-best.cost};
}
export const defaultEconomy=Object.freeze({openingCash:18000000,cashReserve:5000000,monthlyRevenue:12000000,monthlyPayroll:6500000,monthlySuppliers:4500000,monthlyMaintenance:300000,livingWagePayroll:7000000,horizon:12});
export function shockSeries(seed,horizon){
  check(Number.isSafeInteger(seed)&&seed>=0&&Number.isInteger(horizon)&&horizon>=1&&horizon<=120,'Invalid simulation range');
  let x=seed>>>0;const next=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};
  return Array.from({length:horizon},()=>({demandBp:Math.round(8500+next()*3000),supplierBp:Math.round(9500+next()*2000)}));
}
export function simulateEconomy(config=defaultEconomy,seed=1,strategy='baseline',shocks=shockSeries(seed,config.horizon)){
  const keys=['openingCash','cashReserve','monthlyRevenue','monthlyPayroll','monthlySuppliers','monthlyMaintenance','livingWagePayroll'];
  check(keys.every(k=>cents(config[k]))&&config.monthlyPayroll>0&&config.livingWagePayroll>0&&Number.isInteger(config.horizon)&&config.horizon>=1&&config.horizon<=120,'Invalid economy inputs');
  check(['baseline','needs-floor','reserve-constrained-needs'].includes(strategy)&&shocks.length===config.horizon&&shocks.every(s=>cents(s.demandBp)&&cents(s.supplierBp)&&s.demandBp<=20000&&s.supplierBp<=20000),'Invalid strategy or shocks');
  const ledger=new Ledger(),months=[];let wage=config.monthlyPayroll,failed=false,reserveBreaches=0;
  transfer(ledger,'opening','Opening equity','cash','equity',config.openingCash);
  for(let i=0;i<config.horizon;i++){
    const n=i+1,shock=shocks[i],sales=Math.round(config.monthlyRevenue*(shock.demandBp/10000)),supply=Math.round(config.monthlySuppliers*(shock.supplierBp/10000));
    const before=ledger.snapshot().balances.cash;
    // No wage reductions. Sustained raises are recurring obligations; reserve strategy only raises if
    // three months of downside costs appear supportable using the same conservative assumption for all seeds.
    if(strategy==='needs-floor')wage=Math.max(wage,config.livingWagePayroll);
    if(strategy==='reserve-constrained-needs'&&before>=config.cashReserve+3*Math.max(0,config.livingWagePayroll+Math.ceil(config.monthlySuppliers*1.15)+config.monthlyMaintenance-Math.floor(config.monthlyRevenue*.85)))wage=Math.max(wage,config.livingWagePayroll);
    transfer(ledger,n+'-sale','Cash sales','cash','revenue',sales);
    transfer(ledger,n+'-payroll','Payroll accrued','payroll','payables',wage);
    transfer(ledger,n+'-supplier','Supplier bill accrued','suppliers','payables',supply);
    transfer(ledger,n+'-maintenance','Maintenance accrued','maintenance','payables',config.monthlyMaintenance);
    const pending=ledger.snapshot();
    if(pending.balances.cash>=pending.liabilities)transfer(ledger,n+'-settle','Settle obligations','payables','cash',pending.liabilities);
    else failed=true; // Explicit distress: no hidden borrowing, no artificial payment priority.
    const snap=ledger.snapshot();
    if(snap.balances.cash<config.cashReserve)reserveBreaches++;
    months.push({month:n,cash:snap.balances.cash,liabilities:snap.liabilities,netIncome:snap.netIncome,payroll:wage,livingPayrollTargetMet:wage>=config.livingWagePayroll,livingPayrollTargetPaid:!failed&&wage>=config.livingWagePayroll,distress:failed});
    if(failed)break;
  }
  return {strategy,seed,months,failed,reserveBreaches,final:ledger.snapshot(),journal:ledger.journal(),limitations:'Synthetic aggregate payroll target is not proof of individual living-wage coverage. No tax, credit, inventory, demand elasticity or productivity response to wage changes.'};
}
export function compareEconomies(config=defaultEconomy,trials=100){
  check(Number.isInteger(trials)&&trials>=1&&trials<=1000,'Invalid number of trials');
  return ['baseline','needs-floor','reserve-constrained-needs'].map(strategy=>{
    const runs=Array.from({length:trials},(_,i)=>simulateEconomy(config,i+1,strategy));
    return {strategy,trials,distressRuns:runs.filter(r=>r.failed).length,reserveBreaches:runs.reduce((s,r)=>s+r.reserveBreaches,0),
      targetAccruedMonths:runs.reduce((s,r)=>s+r.months.filter(m=>m.livingPayrollTargetMet).length,0),
      targetPaidMonths:runs.reduce((s,r)=>s+r.months.filter(m=>m.livingPayrollTargetPaid).length,0),plannedMonths:trials*config.horizon,
      observedMonths:runs.reduce((s,r)=>s+r.months.length,0),meanClosingCash:Math.round(runs.reduce((s,r)=>s+r.final.balances.cash,0)/trials),meanUnpaidLiabilities:Math.round(runs.reduce((s,r)=>s+r.final.liabilities,0)/trials),meanClosingNetLiquidity:Math.round(runs.reduce((s,r)=>s+r.final.balances.cash-r.final.liabilities,0)/trials)};
  });
}
// Verified savings are allocated once, after replacement and transition costs.
// All pools are non-negative cents; excess consumer pool remains in reserves.
export function distributeSavings(input){
  const fields=['grossRecurringSavings','replacementOperatingCost','transitionCost','existingCash','minimumReserve','units','currentPriceCents'];
  check(fields.every(k=>cents(input[k]))&&input.units>0&&input.currentPriceCents>0,'Invalid savings inputs');
  const names=['workers','customers','community','owners','reinvestment'];
  check(input.weights&&Object.keys(input.weights).length===names.length&&names.every(k=>Number.isInteger(input.weights[k])&&input.weights[k]>=0&&input.weights[k]<=10000)&&names.reduce((s,k)=>s+input.weights[k],0)===10000,'Basis-point shares must total 10,000');
  const costs=input.replacementOperatingCost+input.transitionCost;check(cents(costs),'Cost overflow');
  const net=input.grossRecurringSavings-costs,shortfall=Math.max(0,input.minimumReserve-input.existingCash);
  const reserve=Math.min(Math.max(net,0),shortfall),pool=Math.max(0,net-reserve);
  const shares=Object.fromEntries(names.map(k=>[k,Number(BigInt(pool)*BigInt(input.weights[k])/10000n)]));
  const unallocated=pool-names.reduce((s,k)=>s+shares[k],0);
  const maxDiscount=BigInt(input.units)*BigInt(input.currentPriceCents);
  const priceDiscount=Math.min(input.currentPriceCents,Math.floor(shares.customers/input.units));
  const consumerDelivered=priceDiscount*input.units;check(cents(consumerDelivered)&&BigInt(consumerDelivered)<=maxDiscount,'Consumer credit overflow');
  const residual=shares.customers-consumerDelivered+unallocated;shares.customers=consumerDelivered;
  check(names.reduce((s,k)=>s+shares[k],0)+residual+reserve===Math.max(net,0),'Savings not conserved');
  return {netSavings:net,reserveContribution:reserve,shares,retainedResidual:residual,priceDiscountCents:priceDiscount,
    newPriceCents:input.currentPriceCents-priceDiscount,status:net<0?'negative-net-savings':shortfall>reserve?'reserve-shortfall':'illustrative-distribution'};
}
