/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {materialGroupKey}=globalThis.LQDDMaterialQuantities;
// Las zonas pertenecen a la obra. Los registros antiguos no se modifican al consultarlos.
const DEFAULT_ZONES=['Cocina','Baño','Salón','Dormitorios','Terraza'];
const zoneKey=value=>String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
function namedProjectZones(d){
 const removed=new Set((d?.removedZones||[]).map(zoneKey));
 const names=new Map(DEFAULT_ZONES.filter(z=>!removed.has(zoneKey(z))).map(z=>[zoneKey(z),z]));
 for(const z of [...(Array.isArray(d?.zones)?d.zones:[]),...(d?.measurements||[]).map(x=>x.zone),...(d?.materials||[]).map(x=>x.zone),...(d?.budget||[]).map(x=>x.zone)]){
  if(typeof z==='string'&&z.trim()&&!removed.has(zoneKey(z))&&!names.has(zoneKey(z)))names.set(zoneKey(z),zoneKey(z)==='varios'?'Varios':z.trim());
 }
 return [...names.values()];
}
function projectZones(d){
 const names=namedProjectZones(d);
 // Las mediciones antiguas sin estancia deben poder encontrarse en el selector.
 if(!names.some(z=>zoneKey(z)==='varios')&&(zoneKey(d?.activeZone)==='varios'||[...(d?.measurements||[]),...(d?.materials||[]),...(d?.budget||[])].some(x=>zoneFor(d,x)==='Varios')))names.push('Varios');
 return names.sort((a,b)=>a==='Varios'?1:b==='Varios'?-1:0);
}
function inferZone(d,name){
 const value=zoneKey(name),zones=namedProjectZones(d).filter(z=>z!=='Varios').sort((a,b)=>zoneKey(b).length-zoneKey(a).length);
 // Evita interpretar familias de productos (mobiliario de baño) como una estancia.
 if(/^(?:mobiliario de bano|muebles? de bano|accesorios? de bano|griferia de bano)(?:$|[ ·—:-])/.test(value))return '';
 for(const z of zones){
  const k=zoneKey(z),aliases=k==='dormitorios'?['dormitorios','dormitorio']:k==='bano'?['bano','banos']: [k];
  if(aliases.some(a=>(' '+value.replace(/[^a-z0-9]+/g,' ')+' ').includes(' '+a.replace(/[^a-z0-9]+/g,' ')+' ')))return z;
 }
 return '';
}
function zoneFor(d,row){
 if(!row)return 'Varios';
 const canonical=z=>namedProjectZones(d).find(x=>zoneKey(x)===zoneKey(z))||(z?'Varios':'');
 const m=(d.measurements||[]).find(x=>x.id===row.measurementId);
 if(m&&m!==row)return canonical(m.zone)||inferZone(d,m.name)||'Varios';
 if(row.source==='labour'){const job=(d.budget||[]).find(x=>x.type==='labor'&&x.id===row.sourceId);if(job&&job!==row)return zoneFor(d,job)}
 if(row.zone)return canonical(row.zone);
 const material=row.materialId?(d.materials||[]).find(x=>x.id===row.materialId):null;
 if(material&&material!==row)return zoneFor(d,material);
 const k=row.calculationGroupId||(row.source==='materials-calculation'?row.sourceId:null);
 if(k&&!row.calculationMode){const x=(d.materials||[]).find(x=>materialGroupKey(x)===k);if(x&&x!==row)return zoneFor(d,x)}
 return inferZone(d,row.calculationName||row.name)||'Varios';
}
function activeZone(d){return d?.activeZone?namedProjectZones(d).find(z=>zoneKey(z)===zoneKey(d.activeZone))||(zoneKey(d.activeZone)==='varios'?'Varios':''):''}
function zoneRecords(d,rows){const z=activeZone(d);return z?rows.filter(x=>zoneFor(d,x)===z):rows}
function entryZone(d,row,prior){return row?.measurementId?zoneFor(d,row):prior?zoneFor(d,prior):activeZone(d)||inferZone(d,row?.calculationName||row?.name)||'Varios'}

// Calcula la eliminación sobre los datos originales para conservar la identidad de todos los vínculos.
function zoneRemoval(d,zone){
 const key=zoneKey(zone);if(!key||!projectZones(d).some(z=>zoneKey(z)===key))return null;
 const belongs=x=>zoneKey(zoneFor(d,x))===key;
 const measurements=(d.measurements||[]).filter(belongs),materials=(d.materials||[]).filter(belongs);
 const mids=new Set(measurements.map(x=>x.id).filter(Boolean)),matids=new Set(materials.map(x=>x.id).filter(Boolean)),groups=new Set(materials.map(materialGroupKey));
 const budget=(d.budget||[]).filter(x=>belongs(x)||mids.has(x.measurementId)||matids.has(x.materialId)||groups.has(x.calculationGroupId)||x.source==='materials-calculation'&&groups.has(x.sourceId));
 const jobs=new Set(budget.filter(x=>x.type==='labor').map(x=>x.id).filter(Boolean));
 for(const x of d.budget||[])if(x.source==='labour'&&jobs.has(x.sourceId)&&!budget.includes(x))budget.push(x);
 const openings=(d.openings||[]).filter(x=>x.zone&&belongs(x)||mids.has(x.measurementId));
 const journal=(d.journal||[]).filter(x=>x.zone&&belongs(x));
 const omit=(list,removed)=>list.filter(x=>!removed.includes(x));
 const next={...d,zones:(d.zones||[]).filter(z=>zoneKey(z)!==key),removedZones:[...new Set([...(d.removedZones||[]).map(zoneKey),key])],activeZone:zoneKey(d.activeZone)===key?'':d.activeZone,measurements:omit(d.measurements||[],measurements),materials:omit(d.materials||[],materials),budget:omit(d.budget||[],budget),budgetQuoteReady:budget.length?false:d.budgetQuoteReady};
 if(d.openings)next.openings=omit(d.openings,openings);if(d.journal)next.journal=omit(d.journal,journal);
 if(d.zoneQuotes)next.zoneQuotes=Object.fromEntries(Object.entries(d.zoneQuotes).filter(([id])=>id!=='zone:'+key));
 if(d.inventory)next.inventory=Object.fromEntries(Object.entries(d.inventory).filter(([id])=>{try{const parts=JSON.parse(id);return !(Array.isArray(parts)&&parts.length===3&&parts[0]==='zona'&&zoneKey(parts[1])===key)}catch{return true}}));
 return {next,counts:{measurements:measurements.length,materials:groups.size,labour:jobs.size,budget:budget.filter(x=>x.type!=='labor').length,openings:openings.length,journal:journal.length}};
}
globalThis.LQDDProjectZones=Object.freeze({DEFAULT_ZONES,zoneKey,projectZones,inferZone,zoneFor,activeZone,zoneRecords,entryZone,zoneRemoval});
})();
