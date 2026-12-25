/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {num,cents}=globalThis.LQDDValues;
const {materialGroups,materialNeedsReview}=globalThis.LQDDMaterialQuantities;
const {zoneFor,zoneKey}=globalThis.LQDDProjectZones;
const {needsPlanReview}=globalThis.LQDDMeasurementGeometry;
function budgetNeedsReview(d,lines=d.budget){return lines.some(b=>b.needsMaterialReview||(!!b.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===b.measurementId)))||d.materials.some(m=>materialNeedsReview(d,m)&&(b.materialId&&b.materialId===m.id||b.calculationGroupId&&b.calculationGroupId===m.calculationGroupId||b.source==='materials-calculation'&&b.sourceId&&b.sourceId===m.calculationGroupId)))}
function quoteAmounts(q,rows){
 const entries=rows.filter(b=>b.type!=='labor').map(x=>({...x,unitPrice:+(num(x.unitPrice)*(1+Math.max(0,num(q.uplift))/100)).toFixed(6)}));
 const subtotal=cents(entries.reduce((s,b)=>s+cents(num(b.quantity)*b.unitPrice),0));
 const discountRate=Math.max(0,Math.min(100,num(q.discountRate))),discount=cents(subtotal*discountRate/100);
 const base=cents(subtotal-discount),vatRate=Math.max(0,Math.min(100,num(q.vatRate))),vat=cents(base*vatRate/100);
 return {entries,subtotal,discountRate,discount,base,vatRate,vat,total:cents(base+vat)}
}
const budgetAmount=r=>cents(num(r.quantity)*num(r.unitPrice));
// Partidas compartidas: sólo se agrupan por identidad de medición, nunca por parecido de nombres.
function isMeasurementBudgetLine(b){return b.type!=='labor'&&!b.materialId&&!b.calculationGroupId&&!b.sourceId&&!b.source}
function budgetMeasurementId(d,b,materials=materialGroups(d)){
 const exists=id=>!!id&&(d.measurements||[]).some(m=>m.id===id);
 if(b.source==='labour'){
  const job=(d.budget||[]).find(x=>x.type==='labor'&&x.id===b.sourceId);
  if(job)return exists(job.measurementId)?job.measurementId:null;
 }
 if(exists(b.measurementId))return b.measurementId;
 if(b.materialId){const m=(d.materials||[]).find(x=>x.id===b.materialId);return exists(m?.measurementId)?m.measurementId:null}
 const k=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
 const linked=k?materials.get(k):null;
 // A legacy calculation can be recovered only when all its saved products share one valid measurement.
 if(linked?.length&&exists(linked[0].measurementId)&&linked.every(m=>m.measurementId===linked[0].measurementId))return linked[0].measurementId;
 return null;
}
function removeRepeatedHeading(value,heading){
 let text=String(value||'').trim(),key=zoneKey(heading);if(!key)return text;
 while(text){
  const before=text,normalized=zoneKey(text);
  if(normalized===key)return '';
  if(normalized.startsWith(key+' · ')||normalized.startsWith(key+' - ')||normalized.startsWith(key+' — ')||normalized.startsWith(key+':')||normalized.startsWith(key+' '))text=text.slice(String(heading).length).replace(/^[\s·:–—-]+/,'');
  else if(normalized.endsWith(' · '+key)||normalized.endsWith(' - '+key)||normalized.endsWith(' — '+key)||normalized.endsWith(' '+key))text=text.slice(0,-String(heading).length).replace(/[\s·:–—-]+$/,'').replace(/\s+(?:en|del|de la)$/i,'');
  if(before===text)break;
 }
 return text;
}

function createBudgetGrouping({labourLinkIssue}){
function budgetPartGroups(d,entries){
 const groups=new Map(),materials=materialGroups(d),measurements=new Map((d.measurements||[]).map(m=>[m.id,m]));
 entries.filter(b=>b.type!=='labor').forEach((b,index)=>{
  const id=budgetMeasurementId(d,b,materials),linkedMeasurement=measurements.get(id);
  const job=b.source==='labour'?(d.budget||[]).find(x=>x.type==='labor'&&x.id===b.sourceId):null;
  const issue=labourLinkIssue(job?{...job,name:b.name||job.name}:(b.source==='labour'?b:null),linkedMeasurement),measurement=issue?null:linkedMeasurement;
  const calculation=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
  const key=measurement?'measurement:'+id:calculation?'calculation:'+calculation:'line:'+index;
  if(!groups.has(key))groups.set(key,{key,measurement,issue,reviewMeasurement:issue?linkedMeasurement:null,reviewJobId:issue?job?.id:null,title:measurement?.name||(calculation?String(b.name||'Cálculo de materiales').split(' · ')[0]:b.name)||'Partida',items:[],total:0});
  groups.get(key).items.push(b);
 });
 for(const g of groups.values()){
  g.items.sort((a,b)=>Number(a.source==='labour')-Number(b.source==='labour'));
  g.total=cents(g.items.reduce((n,b)=>n+budgetAmount(b),0));
 }
 return [...groups.values()];
}
function budgetZoneGroups(d,entries){
 const list=new Map();
 for(const group of budgetPartGroups(d,entries)){
  const zone=zoneFor(d,group.measurement||group.items[0]);
  if(!list.has(zone))list.set(zone,{zone,groups:[],total:0});
  list.get(zone).groups.push(group);list.get(zone).total=cents(list.get(zone).total+group.total);
 }
 return [...list.values()].sort((a,b)=>a.zone==='Varios'?1:b.zone==='Varios'?-1:0);
}

 return {budgetPartGroups,budgetZoneGroups};
}

globalThis.LQDDBudgetTotals=Object.freeze({budgetNeedsReview,quoteAmounts,budgetAmount,isMeasurementBudgetLine,budgetMeasurementId,removeRepeatedHeading,createBudgetGrouping});
})();
