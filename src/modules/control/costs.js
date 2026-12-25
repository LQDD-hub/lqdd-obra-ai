/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {num,cents}=globalThis.LQDDValues;
const {parseLabourCost,labourCostAmount,labourCostConfirmed}=globalThis.LQDDLabourCosts;
const {materialGroupKey,materialGroups,shoppingZoneLines,shoppingTotals}=globalThis.LQDDMaterialQuantities;
const {quoteAmounts,budgetAmount}=globalThis.LQDDBudgetTotals;
const COST_LABELS={materials:'Materiales',labour:'Personal',transport:'Transporte',other:'Otros gastos'};
const journalCategory=r=>r.kind==='Materiales'?'materials':r.kind==='Jornada'?'labour':r.kind==='Transporte'?'transport':['Cobro','Antes','Durante','Después'].includes(r.kind)?null:'other';
const journalLabel=r=>COST_LABELS[journalCategory(r)]||r.kind;
const COST_CATEGORIES=Object.keys(COST_LABELS);
const expenseAmount=r=>cents(r.kind==='Jornada'&&r.paymentBasis==='day'?num(r.rate):num(r.units)*num(r.rate));
const journalHours=r=>num(r.paymentBasis==='day'?r.hours:r.units);
const workerKey=name=>String(name||'').trim().toLocaleLowerCase('es').replace(/\s+/g,' ');
function dailyJournalEntry(values){
 const hours=parseLabourCost(values.hours),rate=parseLabourCost(values.rate),description=String(values.description||'').trim();
 if(hours===null||hours<=0||hours>24||rate===null||!description)return null;
 return {paymentBasis:'day',units:1,hours,rate,description};
}
function existingWorkerDay(d,name,date){return (d.journal||[]).filter(r=>!r.removed&&r.kind==='Jornada'&&r.date===date&&workerKey(r.name)===workerKey(name))}

function classifyBudgetCost(line){
 if(line.materialId||line.calculationGroupId||line.source==='materials-calculation')return 'materials';
 if(line.source==='labour')return 'sale';
 if([...COST_CATEGORIES,'sale'].includes(line.costCategory))return line.costCategory;
 return /^(transporte|portes?|gasolina|gasoil|combustible|peajes?)\b/i.test(String(line.name||'').trim())?'transport':'other';
}
function costPlan(d){
 const materials=d.materials||[],budget=d.budget||[],groups=materialGroups(d);
 const materialIds=new Set(materials.map(r=>r.id).filter(Boolean));
 const jobs=budget.filter(r=>r.type==='labor'),jobIds=new Set(jobs.map(r=>r.id).filter(Boolean));
 const includedGroups=new Set(),includedMaterials=new Set(),includedJobs=new Set();
 const value=shoppingTotals(shoppingZoneLines(d,globalThis.LQDDProjectZones.zoneFor));
 const planned={materials:value.required,labour:cents(jobs.reduce((sum,r)=>sum+labourCostAmount(r),0)),transport:0,other:0};
 const manual=[];
 const entries=budget.filter(r=>r.type!=='labor');
 for(const line of entries){
  const group=line.calculationGroupId||(line.source==='materials-calculation'?line.sourceId:'');
  if(group&&groups.has(group)){includedGroups.add(group);continue}
  if(line.materialId&&materialIds.has(line.materialId)){includedMaterials.add(line.materialId);continue}
  if(line.source==='labour'&&line.sourceId&&jobIds.has(line.sourceId)){includedJobs.add(line.sourceId);continue}
  const category=classifyBudgetCost(line);
  if(!line.materialId&&!group&&line.source!=='materials-calculation'&&line.source!=='labour')manual.push(line);
  if(category!=='sale')planned[category]=cents(planned[category]+budgetAmount(line));
 }
 const unsentMaterials=materials.filter(x=>!includedGroups.has(materialGroupKey(x))&&!includedMaterials.has(x.id)).length;
 const unsentJobs=jobs.filter(x=>!includedJobs.has(x.id)).length;
 return {planned,value,manual,unsentMaterials,unsentJobs,labourJobs:jobs,unconfirmedLabour:jobs.filter(job=>!labourCostConfirmed(job)).length,orphanLabour:entries.filter(line=>line.source==='labour'&&!jobIds.has(line.sourceId)).length,hasQuote:entries.length>0};
}
function costBasis(planned,journal,value){
 return JSON.stringify([COST_CATEGORIES.map(k=>planned[k]),COST_CATEGORIES.map(k=>journal[k]),value.required,value.covered,value.purchase]);
}
function closedCostAmounts(raw,journal){
 const amounts={};
 for(const k of COST_CATEGORIES){
  const v=raw?.[k];if(v===undefined||v===null||String(v).trim()==='')return null;
  const n=Number(String(v).trim().replace(',','.'));if(!Number.isFinite(n)||n<0||n>1e10||cents(n)<journal[k])return null;
  amounts[k]=cents(n);
 }
 return amounts;
}
function costs(d){
 const rows=(d.journal||[]).filter(r=>!r.removed),journal={materials:0,labour:0,transport:0,other:0};
 let paid=0;
 for(const r of rows){
  const amount=expenseAmount(r);
  if(r.kind==='Cobro')paid=cents(paid+amount);
  else {const category=journalCategory(r);if(category)journal[category]=cents(journal[category]+amount)}
 }
 const plan=costPlan(d),basis=costBasis(plan.planned,journal,plan.value),closure=d.costClosure;
 // Los cierres de tres categorías conservan su validez si no hay transporte que separar.
 const legacyBasis=JSON.stringify([[plan.planned.materials,plan.planned.labour,cents(plan.planned.other+plan.planned.transport)],[journal.materials,journal.labour,cents(journal.other+journal.transport)],plan.value.required,plan.value.covered,plan.value.purchase]);
 const legacyClosure=!!closure?.amounts&&closure.amounts.transport===undefined;
 const compatibleLegacy=legacyClosure&&closure.basis===legacyBasis&&!plan.planned.transport&&!journal.transport;
 const reviewed=closedCostAmounts(compatibleLegacy?{...closure.amounts,transport:0}:closure?.amounts,journal);
 const complete=d.costsComplete===true&&(closure?.basis===basis||compatibleLegacy)&&!!reviewed;
 const needsCloseReview=d.costsComplete===true&&!complete;
 // Preserve forecasts and journal independently. Final verified amounts replace (not add to) estimates.
 const forecast=Object.fromEntries(COST_CATEGORIES.map(k=>[k,complete?reviewed[k]:Math.max(plan.planned[k],journal[k])]));
 const sum=obj=>cents(COST_CATEGORIES.reduce((n,k)=>n+obj[k],0));
 const spent=sum(journal),costTotal=sum(forecast),expected=sum(plan.planned);
 const q=quoteAmounts(d.budgetQuote||{vatRate:21},d.budget||[]);
 return {...plan,complete,needsCloseReview,basis,rows,spent,q,labour:journal.labour,paid,journal,forecast,expected,costTotal,margin:cents(q.base-costTotal)}
}
function budgetPayments(d,total){
 const payments=(d.journal||[]).filter(r=>r.kind==='Cobro'&&!r.removed).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 const paid=cents(payments.reduce((sum,r)=>sum+expenseAmount(r),0)),balance=cents(total-paid);
 return {payments,paid,pending:Math.max(0,balance),excess:Math.max(0,-balance)};
}

globalThis.LQDDControlCosts=Object.freeze({COST_LABELS,COST_CATEGORIES,journalCategory,journalLabel,expenseAmount,journalHours,workerKey,dailyJournalEntry,existingWorkerDay,classifyBudgetCost,costPlan,costBasis,closedCostAmounts,costs,budgetPayments});
})();
