/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {num,fmt,cents}=globalThis.LQDDValues;
function labourUnitPrice(item){return Number(item.unitPrice)||0}
// La tarifa de venta nunca es por sí sola un coste de personal.
function parseLabourCost(value){const raw=String(value??'').trim();if(!raw)return null;const n=Number(raw.replace(',','.'));return Number.isFinite(n)&&n>=0&&n<=1e10?n:null}
// El precio de venta por unidad no interviene en la previsión de personal por jornada.
function dailyLabourCost(days,rate){
 const costDays=parseLabourCost(days),costDailyRate=parseLabourCost(rate);
 if(costDays===null||costDailyRate===null||!Number.isInteger(costDays)||costDays*costDailyRate>1e10||(!costDays&&costDailyRate))return null;
 return {costDays,costDailyRate};
}
function labourCostConfirmed(job){return job.costBasis==='day'?!!dailyLabourCost(job.costDays,job.costDailyRate):parseLabourCost(job.costUnitPrice)!==null}
function labourCostAmount(job){
 if(job.costBasis==='day'){const plan=dailyLabourCost(job.costDays,job.costDailyRate);return plan?cents(plan.costDays*plan.costDailyRate):0}
 // Mantener los importes anteriores sin reinterpretar euros por unidad como euros por día.
 return cents(Math.max(0,num(job.quantity))*(parseLabourCost(job.costUnitPrice)??0));
}
function dailyPlanFields(job){
 if(job.costBasis==='day')return {days:job.costDays??'',rate:job.costDailyRate??'',legacy:''};
 const previous=labourCostAmount(job);
 return {days:previous?'':0,rate:previous?'':0,legacy:previous?'Previsión anterior: '+fmt(previous)+' €. Se conserva hasta que registres el coste por jornadas.':''};
}

globalThis.LQDDLabourCosts=Object.freeze({labourUnitPrice,parseLabourCost,dailyLabourCost,labourCostConfirmed,labourCostAmount,dailyPlanFields});
})();
