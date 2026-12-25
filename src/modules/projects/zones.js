/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';
const {materialGroupKey}=globalThis.LQDDMaterialQuantities;
// Las zonas pertenecen a la obra. Los registros antiguos no se modifican al consultarlos.
const DEFAULT_ZONES=['Cocina','Baño','Salón','Dormitorios','Terraza'];
const zoneKey=value=>String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
function projectZones(d){
 const names=new Map(DEFAULT_ZONES.map(z=>[zoneKey(z),z]));
 for(const z of [...(Array.isArray(d?.zones)?d.zones:[]),...(d?.measurements||[]).map(x=>x.zone),...(d?.materials||[]).map(x=>x.zone),...(d?.budget||[]).map(x=>x.zone)]){
  if(typeof z==='string'&&z.trim()&&!names.has(zoneKey(z)))names.set(zoneKey(z),z.trim());
 }
 if(d?.activeZone==='Varios'&&!names.has('varios'))names.set('varios','Varios');
 return [...names.values()].sort((a,b)=>a==='Varios'?1:b==='Varios'?-1:0);
}
function inferZone(d,name){
 const value=zoneKey(name),zones=projectZones(d).filter(z=>z!=='Varios').sort((a,b)=>zoneKey(b).length-zoneKey(a).length);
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
 const canonical=z=>projectZones(d).find(x=>zoneKey(x)===zoneKey(z))||String(z||'').trim();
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
function activeZone(d){return d?.activeZone&&projectZones(d).includes(d.activeZone)?d.activeZone:''}
function zoneRecords(d,rows){const z=activeZone(d);return z?rows.filter(x=>zoneFor(d,x)===z):rows}
function entryZone(d,row,prior){return row?.measurementId?zoneFor(d,row):prior?zoneFor(d,prior):activeZone(d)||inferZone(d,row?.calculationName||row?.name)||'Varios'}

globalThis.LQDDProjectZones=Object.freeze({DEFAULT_ZONES,zoneKey,projectZones,inferZone,zoneFor,activeZone,zoneRecords,entryZone});
})();
