/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {uid}=globalThis.LQDDValues;
const equalPlanMeasurements=(a,b)=>['category','unit','name','sourcePlan','planId','elementType','length','width','height','result','area','perimeter','openingArea','sill'].every(k=>{const x=a[k]??(typeof b[k]==='number'?0:''),y=b[k]??(typeof a[k]==='number'?0:'');return typeof x==='number'&&typeof y==='number'?Math.abs(x-y)<1e-8:x===y});
function planMeasurementFromItem(item,sourceName){
  const category=String(item.category||'estancia'),area=Number(item.area)||0,perimeter=Number(item.perimeter)||0,line=Number(item.length)||0;
  let unit=String(item.unit||'m²'),result=area,name=String(item.name||'Elemento del plano');
  if(category==='wall'&&item.elementId){unit='m²';result=area}
  else if(category==='wall'||category==='dimension'){unit='ml';result=line;}
  else if(category==='door'||category==='window'||(category==='element'&&item.elementId&&unit==='ud')){unit='ud';result=1;}
  else if(!(area>0)){return null;}
  if(!(result>0&&Number.isFinite(result)))return null;
  const m={elementId:item.elementId,planId:item.planId,elementType:item.elementType,id:uid(),planSyncStatus:'current',name:name.slice(0,100),category,unit,length:Number(item.length)||(category==='estancia'?perimeter:line),width:Number(item.width)||0,height:Number(item.height)||0,quantity:1,result,area,perimeter,openingArea:Number(item.openingArea)||0,sill:Number(item.sill)||0,sourcePlan:String(sourceName||'Plano'),verifiedDimension:'Medición procedente del plano. Verificar cotas y geometría en obra antes de ejecutar.',reviewed:false,updatedAt:new Date().toISOString()};
  if([m.length,m.width,m.height,m.area,m.perimeter,m.openingArea,m.sill].some(v=>!Number.isFinite(v)||v<0))return null;
 return m;
}
function needsPlanReview(m){return !!m&&['changed','missing'].includes(m.planSyncStatus)}
function planReviewLabel(m){return m?.planSyncStatus==='missing'?'La pieza ya no figura en el plano. Revisa esta medición.':m?.planSyncStatus==='changed'?'El plano ha cambiado. Actualiza esta medición desde Planos.':''}
function planChangeStatus(m,rows,sourceName){const row=rows.get(m.elementId);if(!row)return 'missing';const next=planMeasurementFromItem(row,sourceName);return next&&equalPlanMeasurements(m,next)?'current':'changed'}
function measurementResult(unit,l,w,h,q){
 if(unit==='m²')return l*w*q;
 if(unit==='m³')return l*w*h*q;
 if(unit==='ml')return l*q;
 return q;
}

globalThis.LQDDMeasurementGeometry=Object.freeze({equalPlanMeasurements,planMeasurementFromItem,needsPlanReview,planReviewLabel,planChangeStatus,measurementResult});
})();
