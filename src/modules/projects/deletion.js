/* Eliminación coherente de registros del proyecto. No se eliminan recibos, cobros ni planos independientes. */
(() => {
'use strict';
const {materialGroupKey,materialPurchaseUnit,shoppingZoneLines}=globalThis.LQDDMaterialQuantities;
const {zoneFor}=globalThis.LQDDProjectZones;
const {num}=globalThis.LQDDValues;
const groupForLine=x=>x.calculationGroupId||(x.source==='materials-calculation'?x.sourceId:null);
const categoryForMaterial=x=>({brick:'tabique',block:'bloque',drywall:'pladur',ceiling:'techo',tileFloor:'solado',tileWall:'alicatado',render:'enfoscado',gypsum:'yeso',concrete:'hormigon'})[x.mcConfig?.job||x.system];
function cascadeRemoval(d,target,genericName=x=>String(x||'')){
 const measurements=d.measurements||[],materials=d.materials||[],budget=d.budget||[];
 const mids=new Set(),groups=new Set(),matids=new Set(),jobs=new Set(),lines=new Set();
 const put=(set,id)=>{if(id)set.add(id)};
 const selected=(target.ids||[target.id]).filter(Boolean);
 const rowsIn=k=>materials.filter(x=>materialGroupKey(x)===k);
 const matchingMaterial=b=>{
  if(b.materialId&&materials.some(x=>x.id===b.materialId))return materials.find(x=>x.id===b.materialId);
  const k=groupForLine(b),rows=k?rowsIn(k):[];if(!rows.length)return null;
  const name=genericName(b.name);
  const matches=rows.filter(x=>{const n=genericName(x.name),full=genericName((x.calculationName?x.calculationName+' · ':'')+x.name);return name===n||name===full||name.endsWith(' · '+n)});
  if(matches.length===1)return matches[0];
  const exact=matches.filter(x=>materialPurchaseUnit(x)===b.unit&&Math.abs(num(x.calculated??x.quantity)-num(b.quantity))<1e-6&&Math.abs(num(x.unitPrice)-num(b.unitPrice))<1e-6);
  if(exact.length===1)return exact[0];
  return false;
 };
 if(target.kind==='measurement')selected.forEach(id=>put(mids,id));
 if(target.kind==='material-group')selected.forEach(id=>put(groups,id));
 if(target.kind==='material')selected.forEach(id=>put(matids,id));
 if(target.kind==='labour')selected.forEach(id=>put(jobs,id));
 if(target.kind==='budget'||target.kind==='budget-group'){
  for(const b of budget.filter(x=>selected.includes(x.id)&&x.type!=='labor')){
   put(lines,b.id);
   if(b.source==='labour'){put(jobs,b.sourceId);continue}
   const group=groupForLine(b);
   if(target.kind==='budget-group'&&group){put(groups,group);continue}
   if(group||b.materialId){
    const material=matchingMaterial(b);
    if(material===false)return {error:'No se puede identificar de forma inequívoca este material antiguo. Elimina el cálculo completo desde Materiales para evitar borrar otra referencia.'};
    if(material)put(matids,material.id);
   }else if(!b.source&&!b.sourceId&&b.measurementId){put(mids,b.measurementId)}
  }
 }
 // Un cálculo es indivisible si su medición se elimina; no se dejan partes huérfanas.
 for(const x of materials)if(mids.has(x.measurementId))put(groups,materialGroupKey(x));
 for(const k of groups)for(const x of rowsIn(k))put(matids,x.id);
 // Si se quita la última referencia de un cálculo, también desaparece el cálculo.
 for(const k of new Set(materials.filter(x=>matids.has(x.id)).map(materialGroupKey)))if(rowsIn(k).every(x=>matids.has(x.id)))put(groups,k);
 for(const j of budget.filter(x=>x.type==='labor')){
  if(mids.has(j.measurementId)||groups.has(j.materialGroupId)){put(jobs,j.id);continue}
  // Compatibilidad: un trabajo antiguo sólo se vincula por inferencia si tiene una única coincidencia.
  if(!j.materialGroupId&&j.measurementId&&j.category){
   const candidates=new Set(materials.filter(x=>x.measurementId===j.measurementId&&categoryForMaterial(x)===j.category).map(materialGroupKey));
   if(candidates.size===1&&groups.has([...candidates][0]))put(jobs,j.id);
  }
 }
 for(const b of budget){
  if(b.type==='labor'){if(jobs.has(b.id))put(lines,b.id);continue}
  if(mids.has(b.measurementId)||groups.has(groupForLine(b))||matids.has(b.materialId)||b.source==='labour'&&jobs.has(b.sourceId)){put(lines,b.id);continue}
  if(groupForLine(b)&&materials.some(x=>matids.has(x.id)&&materialGroupKey(x)===groupForLine(b))){
   const linked=matchingMaterial(b);if(linked===false)return {error:'Hay referencias antiguas ambiguas en este cálculo. Elimina el cálculo completo para no borrar un material equivocado.'};
   if(linked&&matids.has(linked.id))put(lines,b.id);
  }
 }
 let remaining=materials.filter(x=>!matids.has(x.id));
 // Mantener la configuración en el primer registro restante, y recordar las referencias eliminadas.
 for(const k of new Set(materials.filter(x=>matids.has(x.id)).map(materialGroupKey))){
  if(groups.has(k))continue;
  const old=rowsIn(k),config=old.find(x=>x.mcConfig)?.mcConfig;
  if(config){
   const removed=old.filter(x=>matids.has(x.id)),first=remaining.find(x=>materialGroupKey(x)===k);
   const overrides={...config.quantityOverrides};
   for(const x of removed)overrides[JSON.stringify([config.job,x.ref||'',x.name,materialPurchaseUnit(x)])]=0;
   remaining=remaining.map(x=>x===first?{...x,mcConfig:{...config,quantityOverrides:overrides}}:x);
  }
 }
 const next={...d,measurements:measurements.filter(x=>!mids.has(x.id)),materials:remaining,budget:budget.filter(x=>!lines.has(x.id)),budgetQuoteReady:false};
 if(d.openings)next.openings=d.openings.filter(x=>!mids.has(x.measurementId));
 if(d.inventory){
  const before=shoppingZoneLines(d,zoneFor),after=shoppingZoneLines(next,zoneFor),keepers=new Set(after.map(x=>x.key)),removedKeys=new Set(before.filter(x=>!keepers.has(x.key)).map(x=>x.key));
  for(const x of before){const reference=JSON.parse(x.key)[2];if(!after.some(y=>JSON.parse(y.key)[2]===reference))removedKeys.add(reference)}
  next.inventory=Object.fromEntries(Object.entries(d.inventory).filter(([k])=>!removedKeys.has(k)));
 }
 const counts={measurements:measurements.length-next.measurements.length,materials:materials.length-next.materials.length,labour:budget.filter(x=>x.type==='labor'&&lines.has(x.id)).length,budget:budget.filter(x=>x.type!=='labor'&&lines.has(x.id)).length};
 return {next,counts,measurementIds:[...mids],groupIds:[...groups],labourIds:[...jobs]};
}
// Never infer ownership from room names or dimensions: only editor IDs are evidence.
function measurementPlanId(m){
 if(typeof m?.planId==='string'&&m.planId)return m.planId;
 if(!m?.sourcePlan||typeof m.elementId!=='string')return '';
 return /^(pc-[a-z0-9]+-[a-z0-9]{1,5})-(?:floor-|piece-|pc-)/i.exec(m.elementId)?.[1]||'';
}
function planMeasurementIds(d,planId){
 return (d.measurements||[]).filter(m=>measurementPlanId(m)===planId||(!m.planId&&m.sourcePlan&&typeof m.elementId==='string'&&m.elementId.startsWith(planId+'-'))).map(m=>m.id).filter(Boolean);
}
function orphanPlanMeasurementIds(d,plans,draft){
 // A missing/unreadable collection is not proof of deletion; don't destroy data.
 if(!Array.isArray(plans)||plans.some(p=>!p||typeof p.id!=='string'||!Array.isArray(p.walls)||!Array.isArray(p.openings)))return [];
 const living=new Set(plans.map(p=>p.id));
 if(draft?.plan&&draft.id===draft.plan.id&&!draft.base)living.add(draft.id);
 return (d.measurements||[]).filter(m=>{const id=measurementPlanId(m);return id&&!living.has(id)}).map(m=>m.id).filter(Boolean);
}
function orphanBudget(d){
 const budget=d.budget||[],materials=d.materials||[],measurements=d.measurements||[];
 const stale=b=>b.type!=='labor'&&(
  b.source==='materials-calculation'&&groupForLine(b)&&!materials.some(x=>materialGroupKey(x)===groupForLine(b)||b.materialId===x.id)||
  b.source==='labour'&&b.sourceId&&!budget.some(x=>x.type==='labor'&&x.id===b.sourceId)||
  b.materialId&&!materials.some(x=>x.id===b.materialId)||
  !b.source&&!b.materialId&&b.measurementId&&!measurements.some(x=>x.id===b.measurementId));
 const remaining=budget.filter(b=>!stale(b));return remaining.length===budget.length?null:{next:{...d,budget:remaining,budgetQuoteReady:false}};
}
globalThis.LQDDDeletion=Object.freeze({cascadeRemoval,orphanBudget,planMeasurementIds,orphanPlanMeasurementIds});
})();
