/* Local reading of area schedules. No fabricated dimensions or geometry. */
(function(host){
'use strict';
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const roomPattern=/\b(sal[oó]n(?:\s*[-–—/]?\s*(?:comedor|cocina))?|comedor|cocina|dormitorio(?:\s*\d+(?![\d.,]))?|habitaci[oó]n(?:\s*\d+(?![\d.,]))?|ba[nñ]o(?:\s*\d+(?![\d.,]))?|aseo(?:\s*\d+(?![\d.,]))?|distribuidor|pasillo|recibidor|entrada|lavadero|terraza(?:\s*\d+(?![\d.,]))?|balc[oó]n|patio|porche|garaje|trastero|despacho|vestidor|despensa)\b/gi;
const areaPattern=/(?:^|[^\d.,])(\d{1,4}(?:\s*[.,]\s*\d{1,3})?)\s*m\s*(?:²|2|\^\s*2)(?!\d)/gi;
const totalPattern=/\b(?:superficie\s+(?:util|constr|construida|total)|total\s+(?:vivienda|superficie)|suma\s+de\s+superficies)\b/i;
const key=name=>normalize(name).replace(/[\s\-–—/]+/g,'');
function names(text){return [...String(text||'').matchAll(roomPattern)].map(m=>({name:m[0].replace(/\s*[-–—/]\s*/g,'-').replace(/\s+/g,' ').trim(),index:m.index,end:m.index+m[0].length}));}
function areaValues(text){return [...String(text||'').matchAll(areaPattern)].map(m=>({value:Number(m[1].replace(/\s/g,'').replace(',','.')),index:m.index,end:m.index+m[0].length})).filter(m=>m.value>0&&m.value<10000);}
function groupRows(tokens){
 const good=(tokens||[]).filter(t=>t&&typeof t.text==='string'&&t.text.trim()&&Number.isFinite(t.x)&&Number.isFinite(t.y)&&t.height>0).slice(0,10000).sort((a,b)=>a.y-b.y||a.x-b.x);
 const rows=[];
 for(const token of good){
  const row=rows.slice(-10).reverse().find(r=>Math.abs(r.y-token.y)<=Math.max(1.5,Math.min(r.height,token.height)*.53));
  if(row){const n=row.tokens.length;row.y=(row.y*n+token.y)/(n+1);row.height=(row.height*n+token.height)/(n+1);row.tokens.push(token)}
  else rows.push({y:token.y,height:token.height,tokens:[token]});
 }
 return rows.sort((a,b)=>a.y-b.y).map(r=>({...r,text:r.tokens.sort((a,b)=>a.x-b.x).map(t=>t.text.trim()).join(' ')}));
}
function pdfTokens(items,viewport){
 return (items||[]).filter(i=>typeof i.str==='string'&&i.str.trim()&&i.transform?.length===6).map(i=>{
  const [a,b,c,d,e,f]=i.transform,xn=Math.hypot(a,b)||1,yn=Math.hypot(c,d)||1;
  const height=Math.abs(Number(i.height)||Math.hypot(c,d)||1),width=Math.abs(Number(i.width)||0);
  const base=viewport.convertToViewportPoint(e,f),top=viewport.convertToViewportPoint(e+c/yn*height,f+d/yn*height);
  const [x,y]=viewport.convertToViewportPoint(e+a/xn*width/2+c/yn*height*.45,f+b/xn*width/2+d/yn*height*.45);
  return {text:i.str,x,y,height:Math.hypot(top[0]-base[0],top[1]-base[1])||height};
 });
}
function ocrTokens(data){
 const words=Array.isArray(data?.words)&&data.words.length?data.words:(data?.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).flatMap(l=>l.words||[])));
 return words.filter(w=>w?.bbox&&w.text?.trim()).map(w=>({text:w.text,x:(w.bbox.x0+w.bbox.x1)/2,y:(w.bbox.y0+w.bbox.y1)/2,height:w.bbox.y1-w.bbox.y0}));
}
function readRows(rows,source){
 const out=[];
 for(const row of rows){
  const line=String(row.text||row||'').trim();
  if(totalPattern.test(normalize(line))||/\bcuadro\s+de\s+superficies\b/i.test(normalize(line)))continue;
  const labels=names(line),areas=areaValues(line);
  // Accept one name and one explicit m² value on the same visual row.
  // Never pair labels and unrelated values by ordinal position.
  if(labels.length!==1||areas.length!==1)continue;
  let name=labels[0].name;const area=areas[0].value;
  if(areas[0].index<labels[0].end-1){
   // An unnumbered room followed by an integer area is ambiguous in a flat
   // row. The explicit m² suffix identifies the digit as area, not room ID.
   const before=names(line.slice(0,areas[0].index+1));
   if(before.length!==1||before[0].index!==labels[0].index)continue;
   name=before[0].name;
  }
  out.push({name,area,source});
 }
 return out;
}
function mergeSurfaces(...lists){
 const result=new Map(),rank={'PDF':3,'OCR posicionado':2,'Texto OCR':1};
 for(const list of lists)for(const r of list||[]){
  if(!r?.name||!(r.area>0))continue;
  const k=key(r.name),old=result.get(k);
  if(!old){result.set(k,{...r});continue}
  const different=Math.abs(old.area-r.area)>.05;
  if((rank[r.source]||0)>(rank[old.source]||0))result.set(k,{...r,conflict:old.conflict||different});
  else if(different)old.conflict=true;
 }
 return [...result.values()].slice(0,80);
}
function combineRooms(surfaces,fallback){
 const result=new Map();
 for(const r of mergeSurfaces(surfaces))result.set(key(r.name),{...r,length:null,width:null});
 for(const r of fallback||[]){
  const k=key(r.name);if(!result.has(k))result.set(k,{...r});
  else if(!result.get(k).source&&r.area>0&&!result.get(k).area)Object.assign(result.get(k),r);
 }
 // If a schedule already specifies numbered rooms, unnumbered mentions from the
 // drawing are not extra dwellings. Keep other named rooms pending.
 for(const [k,r] of result)if(!r.source&&!/\d$/.test(k)&&[...result.keys()].some(x=>/^\d+$/.test(x.slice(k.length))&&x.startsWith(k)))result.delete(k);
 for(const [k,r] of result)if(!r.source&&['salon','comedor'].includes(k)&&result.has('saloncomedor'))result.delete(k);
 return [...result.values()].slice(0,80);
}
const api={groupRows,pdfTokens,ocrTokens,readRows,mergeSurfaces,combineRooms,areaValues,names,key};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else host.LQDDPlanSurfaces=api;
})(typeof window!=='undefined'?window:{});
