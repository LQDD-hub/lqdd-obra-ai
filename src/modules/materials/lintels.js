/* Catálogo orientativo de vigas para presupuestar dinteles. No dimensiona estructuras. */
(() => {
'use strict';
const checked='26/12/2026';
const rows=[
 ['10748045','Vigueta de hormigón ST12',1,3.74,4.53,'vigueta-de-hormigon-st12-1-m-10748045'],
 ['25085459','Vigueta pretensada ST12',1,5.09,6.16,'vigueta-de-hormigon-pretensada-st12-1-m-25085459'],
 ['10747366','Vigueta de hormigón DT18',1,6.12,7.40,'vigueta-de-hormigon-dt18-100-cm-10747366'],
 ['10556931','Vigueta de hormigón T20 V1',1,11.98,14.50,'vigueta-de-hormigon-t20-armadura-v1-1-m-10556931'],
 ['25053423','Vigueta de hormigón P12',1.2,4.67,5.65,'vigueta-de-hormigon-p12-1-20-m-25053423'],
 ['25085458','Vigueta pretensada ST12',1.4,6.78,8.20,'vigueta-de-hormigon-pretensada-st12-1-4-m-25085458'],
 ['10359496','Vigueta rectangular 9 × 7 cm',1.5,7.36,8.90,'vigueta-de-hormigon-rectangular-9x7x150-cm-10359496'],
 ['10747331','Vigueta de hormigón DT18',1.6,7.92,9.58,'vigueta-de-hormigon-dt18-1-6-m-10747331'],
 ['10556952','Vigueta de hormigón T20 V1',2,23.97,29.00,'vigueta-de-hormigon-t20-armadura-v1-2-m-10556952'],
 ['25085462','Vigueta pretensada ST12',2.4,14.26,17.25,'vigueta-de-hormigon-pretensada-st12-2-4-m-25085462'],
 ['10556966','Vigueta de hormigón T20 V1',2.5,29.75,36.00,'vigueta-de-hormigon-t20-armadura-v1-2-50-m-10556966']
];
const catalog=Object.freeze(rows.map(([ref,name,length,net,gross,slug])=>Object.freeze({ref,name,length,net,gross,url:'https://www.obramat.es/productos/'+slug+'.html',checked})));
const find=ref=>catalog.find(p=>p.ref===String(ref));
const decimal=v=>String(v??'').trim()!==''&&/^\d+(?:[.,]\d+)?$/.test(String(v).trim())?Number(String(v).replace(',','.')):NaN;
const cents=n=>Math.round((n+Number.EPSILON)*100)/100;
const label=p=>p.name+' · '+p.length.toFixed(2).replace('.',',')+' m';
const options=(required=0)=>catalog.filter(p=>p.length+1e-8>=required);
const warning='Solo estimación de compra por longitud. El tipo, sección, resistencia, apoyos y número de vigas requieren validación técnica. No se calcula capacidad portante.';
function normalize(input,required=0){
 if(!input?.ref)return null;
 const p=find(input.ref),custom=input.ref==='custom',length=custom?decimal(input.length):p?.length;
 const count=decimal(input.count),gross=decimal(input.gross),name=custom?String(input.name||'').trim():p?label(p):'';
 if(!name||name.length>120||!Number.isFinite(length)||length<=0||length>30||!Number.isInteger(count)||count<1||count>999||!Number.isFinite(gross)||gross<0||gross>1e6||!Number.isFinite(required)||required<0||length+1e-8<required)return null;
 return {ref:input.ref,name,length,count,gross:cents(gross),net:p&&cents(gross)===p.gross?p.net:Number((gross/1.21).toFixed(4)),support:input.support,revision:input.revision||'',...(p?{url:p.url,checked:p.checked}:{})};
}
function openingSelection(o,w){
 if(!o?.lintel||!w)return null;
 const support=decimal(o.lintel.support),width=Number(o.width),t=Number(o.t),wallLength=Math.hypot(w.x2-w.x1,w.y2-w.y1);
 if(!Number.isFinite(support)||support<0||!Number.isFinite(width)||width<=0||!Number.isFinite(t)||t<0||t>1)return null;
 const result=normalize(o.lintel,width+2*support);
 if(!result||result.length>2*Math.min(t,1-t)*wallLength+1e-6)return null;
 return {...result,support};
}
const group=(planId,openingId)=>'plan-lintel:'+planId+':'+openingId;
function reconcile(d,planId,rows,defaultZone='Varios'){
 const planKey=String(planId),before=d.planLintelSync?.[planKey]||{},nextState={},incoming=new Map();
 for(const row of rows||[]){if(!row?.openingId||!row.selection)continue;const s=normalize(row.selection,0);if(!s)continue;const k=group(planKey,row.openingId);incoming.set(k,{...row,selection:s});nextState[k]=JSON.stringify([s.ref,s.name,s.length,s.count,s.net,s.support,s.revision,row.name]);}
 const existing=(d.materials||[]).filter(x=>x.lintelPlanId===planKey),owned=new Set([...Object.keys(before),...existing.map(x=>x.calculationGroupId)]);
 const removed=[...owned].filter(k=>!incoming.has(k));
 const removedJobs=new Set((d.budget||[]).filter(b=>b.type==='labor'&&removed.includes(b.materialGroupId)).map(b=>b.id));
 let materials=(d.materials||[]).filter(x=>!removed.includes(x.calculationGroupId)),budget=(d.budget||[]).filter(b=>!removed.includes(b.calculationGroupId)&&!removed.includes(b.sourceId)&&!removed.includes(b.materialGroupId)&&!removedJobs.has(b.id)&&!(b.source==='labour'&&removedJobs.has(b.sourceId)));
 for(const [k,row] of incoming){
  if(before[k]===nextState[k])continue; // No reinsertar después de un borrado manual ni sobrescribir precios sin cambios del plano.
  const s=row.selection,old=existing.find(x=>x.calculationGroupId===k),zone=old?.zone||row.zone||defaultZone,materialId=old?.id||k+':material',oldBudget=budget.find(b=>b.type!=='labor'&&(b.materialId===materialId||b.calculationGroupId===k||b.sourceId===k)),now=new Date().toISOString();
  const calculationName='Dintel · '+row.name;
  materials=materials.filter(x=>x.calculationGroupId!==k);
  materials.push({id:materialId,zone,lintelPlanId:planKey,lintelOpeningId:row.openingId,calculationGroupId:k,calculationName,system:'masonry',calculationMode:'plan-lintel',workSurface:'Dinteles y cargaderos',name:s.name,materialUnit:'ud',quantity:s.count,calculated:s.count,recommendedQuantity:s.count,referencePrice:s.net,unitPrice:s.net,priceSource:'user-or-catalog',ref:s.ref==='custom'?'lintel-custom:'+s.name:s.ref,priceKey:s.ref+'|ud',packInfo:'Longitud '+s.length+' m · '+warning,checkedPrice:s.url?find(s.ref)?.net:undefined,checkedPriceDate:s.checked,lintelSource:s.url});
  budget=budget.filter(b=>b.type==='labor'||b.calculationGroupId!==k&&b.sourceId!==k&&b.materialId!==materialId);
  budget.push({id:oldBudget?.id||k+':budget',zone,source:'materials-calculation',sourceId:k,calculationGroupId:k,materialId,name:calculationName+' · '+s.name,unit:'ud',quantity:s.count,unitPrice:s.net,createdAt:oldBudget?.createdAt||now});
 }
 const sync={...(d.planLintelSync||{})};if(Object.keys(nextState).length)sync[planKey]=nextState;else delete sync[planKey];
 const changed=JSON.stringify(materials)!==JSON.stringify(d.materials||[])||JSON.stringify(budget)!==JSON.stringify(d.budget||[])||JSON.stringify(sync)!==JSON.stringify(d.planLintelSync||{});
 return {changed,removed,next:changed?{...d,materials,budget,planLintelSync:sync,budgetQuoteReady:false}:d};
}
globalThis.LQDDLintels=Object.freeze({catalog,find,label,options,normalize,openingSelection,reconcile,warning,checked,decimal});
})();
