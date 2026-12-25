/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {num,cents,cents6}=globalThis.LQDDValues;
const {needsPlanReview}=globalThis.LQDDMeasurementGeometry;
// A ceramic piece is entered in the explicitly selected unit; calculations use cm.
function ceramicDimensions(s){
 const parse=v=>/^\d+(?:[.,]\d+)?$/.test(String(v??'').trim())?Number(String(v).replace(',','.')):NaN;
 const factor=s.tileDimensionUnit==='m'?100:1;
 return [parse(s.tw)*factor,parse(s.th)*factor].map(v=>Number(v.toFixed(8)));
}
function validCeramicDimensions(s){return ceramicDimensions(s).every(v=>Number.isFinite(v)&&v>=2&&v<=500)}
function invalidSavedCeramic(s){return !!s&&['tileFloor','tileWall'].includes(s.job)&&(!s.tileProduct||s.tileProduct==='manual')&&s.texture==='custom'&&!validCeramicDimensions(s)}
function materialPurchaseUnit(x){return x.tileBoxArea?'caja':x.insulationPackArea?'paquete':[10482612,10482626,10482654,10922814,10922821,25100809].includes(Number(x.ref))&&/bolsa/i.test(x.name||'')?'bolsa':x.materialUnit||'ud'}
const wholePurchaseUnit=unit=>['ud','saco','saca','caja','bolsa','paquete','rollo','bote','lata','palet'].includes(unit);
function materialQuantityUnit(x,n){const u=materialPurchaseUnit(x);return n===1?u:({ud:'ud',saco:'sacos',saca:'sacas',caja:'cajas',bolsa:'bolsas',paquete:'paquetes'})[u]||u}
function materialNeedsReview(d,x){return invalidSavedCeramic(x.mcConfig)||(!!x.calculationGroupId&&d.materials.some(m=>m.calculationGroupId===x.calculationGroupId&&invalidSavedCeramic(m.mcConfig)))||!!x.stale||(!!x.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===x.measurementId)))}
function materialGroupKey(x){return x.calculationGroupId||(x.calculationMode==='advanced-system'?'legacy-'+x.measurementId+'-'+(x.system||x.calculationName||'materials'):'single-'+x.id)}
function materialGroups(d){
 const map=new Map();
 for(const x of d.materials||[]){
  const k=materialGroupKey(x);
  if(!map.has(k))map.set(k,[]);
  map.get(k).push(x);
 }
 return map;
}
function aggregateShopping(list){
 const map=new Map();
 for(const x of list){
  const key=JSON.stringify([x.name,x.materialUnit,x.provider||'',num(x.unitPrice)]);
  if(!map.has(key))map.set(key,{...x,calculated:0});
  map.get(key).calculated+=num(x.calculated??x.quantity);
 }
 return [...map.values()].sort((a,b)=>(a.provider||'').localeCompare(b.provider||'')||String(a.name||'').localeCompare(String(b.name||'')));
}

function supply(x,d){
 const key=JSON.stringify([x.name,x.materialUnit,x.provider||'',num(x.unitPrice)]);
 const conf=d.inventory?.[key]||{},stock=Math.max(0,num(conf.stock)),rawPack=Math.max(0,num(conf.pack)),whole=wholePurchaseUnit(materialPurchaseUnit(x)),pack=whole&&!Number.isInteger(rawPack)?0:rawPack;
 const required=Math.max(0,num(x.calculated??x.quantity)),missing=Math.max(0,cents6(required-stock));
 const packages=pack&&missing?Math.max(1,Math.ceil(missing/pack-1e-10)):0;
 const originalUnitPrice=num(x.unitPrice),priceInput=String(conf.price??'').trim();
 const unitPrice=priceInput!==''&&/^\d+(?:[.,]\d+)?$/.test(priceInput)?num(priceInput):originalUnitPrice;
 const buy=pack?cents6(packages*pack):whole?Math.max(0,Math.ceil(missing-1e-10)):missing;
 const usedStock=Math.min(required,stock),requiredValue=cents(required*unitPrice),stockValue=cents(usedStock*unitPrice),purchaseValue=cents(buy*unitPrice);
 return {...x,key,stock,pack,required,usedStock,requiredValue,stockValue,purchaseValue,packages,originalUnitPrice,unitPrice,stockInput:conf.stock??'',packInput:conf.pack??'',priceInput,calculated:buy,alt:conf.alt??''}
}
function shoppingTotals(lines){return {required:cents(lines.reduce((n,x)=>n+x.requiredValue,0)),covered:cents(lines.reduce((n,x)=>n+x.stockValue,0)),purchase:cents(lines.reduce((n,x)=>n+x.purchaseValue,0))}}

// La lista de compras registra lo marcado sin modificar stock, coste interno ni presupuesto.
function shoppingChecklistLine(x,d){
 const total=Math.max(0,num(x.calculated)),marked=Math.max(0,num(d.inventory?.[x.key]?.purchasedQuantity)),purchasedQuantity=Math.min(total,marked);
 const pendingQuantity=Math.max(0,cents6(total-purchasedQuantity)),purchased=total>0&&pendingQuantity===0;
 return {...x,purchasedQuantity,pendingQuantity,purchased,pendingValue:cents(pendingQuantity*num(x.unitPrice))};
}
function shoppingChecklistTotals(lines){
 return {...shoppingTotals(lines),purchase:cents(lines.reduce((n,x)=>n+x.pendingValue,0))};
}

globalThis.LQDDMaterialQuantities=Object.freeze({ceramicDimensions,validCeramicDimensions,invalidSavedCeramic,materialPurchaseUnit,wholePurchaseUnit,materialQuantityUnit,materialNeedsReview,materialGroupKey,materialGroups,aggregateShopping,supply,shoppingTotals,shoppingChecklistLine,shoppingChecklistTotals});
})();
