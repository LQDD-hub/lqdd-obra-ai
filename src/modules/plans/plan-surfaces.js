/* Local reading of area schedules. No fabricated dimensions or geometry. */
(function(host){
'use strict';
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const roomPattern=/\b(sal[oó]n(?:\s*[-–—/]?\s*(?:comedor|cocina))?|comedor|cocina|dormitorio(?:\s+(?:principal|doble|individual)|\s*\d+(?![\d.,]))?|habitaci[oó]n(?:\s*\d+(?![\d.,]))?|ba[nñ]o(?:\s*\d+(?![\d.,]))?|aseo(?:\s*\d+(?![\d.,]))?|distribuidor|pasillo|recibidor|entrada|lavadero|terraza(?:\s*[/–—-]\s*porche|\s*\d+(?![\d.,]))?|balc[oó]n|patio|porche(?:\s*[/–—-]\s*terraza)?|garaje|trastero|despacho|vestidor|despensa)\b/gi;
const areaPattern=/(?:^|[^\d.,])(\d{1,4}(?:\s*[.,]\s*\d{1,3})?)\s*m\s*(?:²|2|\^\s*2)(?!\d)/gi;
const totalPattern=/\b(?:superficie\s+(?:util|constr|construida|total)|total\s+(?:vivienda|superficie)|suma\s+de\s+superficies)\b/i;
const key=name=>{const k=normalize(name).replace(/[\s\-–—/]+/g,'');return k==='terrazaporche'?'porcheterraza':k};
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
  const end=viewport.convertToViewportPoint(e+a/xn*width,f+b/xn*width);
  return {text:i.str,x,y,width:Math.hypot(end[0]-base[0],end[1]-base[1]),height:Math.hypot(top[0]-base[0],top[1]-base[1])||height};
 });
}
function ocrTokens(data){
 const words=Array.isArray(data?.words)&&data.words.length?data.words:(data?.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).flatMap(l=>l.words||[])));
 return words.filter(w=>w?.bbox&&w.text?.trim()).map(w=>({text:w.text,width:w.bbox.x1-w.bbox.x0,x:(w.bbox.x0+w.bbox.x1)/2,y:(w.bbox.y0+w.bbox.y1)/2,height:w.bbox.y1-w.bbox.y0}));
}
// Some CAD exports place the area on its own line under the room name.
// Keep nearby words together, but never join separate labels across the sheet.
function roomLabelText(text){
 const raw=String(text||'').trim().replace(/^(?:E|R)\s*0*\d{1,3}\s*[:·–—-]?\s*/i,'').trim();
 if(raw.length<2||raw.length>70||!/[\p{L}]{2}/u.test(raw)||/[^\p{L}\p{N}\s/()'’.,&–—-]/u.test(raw)||/\b(?:escala|superficie|total|cuadro|cotas?|plano|proyecto|nota|referencia|muros?|tabiques?|secci[oó]n|alzado|altura|formato|hoja|pavimento|mobiliario)\b/i.test(raw)||/^(?:p|v|e|r)\s*\d+$/i.test(raw))return '';
 return raw.replace(/\s+/g,' ');
}
function stackedAreas(tokens,source,positioned=false){
 const labels=[],values=[],inline=[];
 for(const row of groupRows(tokens)){
  const chunks=[];
  for(const t of row.tokens){
   const half=(t.width||t.text.length*t.height*.5)/2,last=chunks.at(-1);
   if(last&&t.x-half-last.right<Math.max(t.height,row.height)*.85){
    last.text+=' '+t.text.trim();last.right=t.x+half;
   }else chunks.push({text:t.text.trim(),left:t.x-half,right:t.x+half,y:row.y,height:t.height});
  }
  for(const c of chunks){
   c.x=(c.left+c.right)/2;
   const rooms=names(c.text),areas=areaValues(c.text);
   const label=positioned?roomLabelText(c.text):'';
   if(!areas.length&&!totalPattern.test(normalize(c.text))&&(rooms.length===1||positioned&&label))labels.push({...c,name:label||rooms[0].name,known:rooms.length===1});
   if(positioned&&areas.length===1){const name=roomLabelText(c.text.slice(0,areas[0].index+1).replace(/[:·–—-]\s*$/,''));if(name)inline.push({name,area:areas[0].value,source,x:c.x,y:c.y,width:c.right-c.left,height:c.height})}
   if(!rooms.length&&areas.length===1&&/^\s*(?:E\s*0*\d+\s*[·:–—-]\s*)?(?:S(?:up)?\.?\s*[:=]?\s*)?\d[\d.,\s]*m\s*(?:²|\^?\s*2)(?:\s+(?:[uú]tiles?|util(?:es)?|interiores?|construid[oa]s?))?\s*$/i.test(c.text))values.push({...c,area:areas[0].value,explicit:/^\s*E\s*0*\d+\s*[·:–—-]/i.test(c.text)});
  }
 }
 const pairs=[],used=new Set();
 if(labels.length*values.length>200000)return [];
 for(const a of values){
  const candidates=labels.filter(l=>{
   const h=Math.max(a.height,l.height),dy=a.y-l.y;
   return Math.min(a.height,l.height)>=.58*h&&dy>.55*h&&dy<2.8*h&&
    (Math.abs(l.x-a.x)<1.25*h||Math.abs(l.left-a.left)<.55*h);
  });
  if(!candidates.length)continue;
  const rank=l=>Math.abs(a.y-l.y)/Math.max(l.height,a.height)+Math.min(Math.abs(a.x-l.x),Math.abs(a.left-l.left))/Math.max(l.height,a.height);
  candidates.sort((x,y)=>rank(x)-rank(y));
  if(candidates.length>1&&rank(candidates[1])-rank(candidates[0])<.65)continue;
  const l=candidates[0];
  if(used.has(l)){l.ambiguous=true;continue}
  used.add(l);pairs.push({label:l,area:a.area});
 }
 return [...inline,...pairs.filter(p=>!p.label.ambiguous).map(({label:l,area})=>({name:l.name,area,source,x:l.x,y:l.y,width:l.right-l.left,height:l.height}))];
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
 for(const [k,r] of result)if(!r.source&&!r.area&&['porche','terraza'].includes(k)&&result.get('porcheterraza')?.area)result.delete(k);
 return [...result.values()].slice(0,80);
}
// Explicit P/V identifiers are evidence of labelled openings, not verified geometry.
// Do not use the highest ID as the count: require an unbroken sequence and de-duplicate repeated labels.
function openingReferences(text){
 const refs={door:new Set(),window:new Set()};
 for(const hit of String(text||'').matchAll(/(?:^|[^\p{L}\p{N}])([PV])\s*[-.]?\s*(0*\d{1,3})(?![\p{L}\p{N}]|[.,]\d)/giu)){
  const n=Number(hit[2]);if(n>0&&n<=250)refs[hit[1].toUpperCase()==='P'?'door':'window'].add(n)
 }
 const sequence=values=>{const ids=[...values].sort((a,b)=>a-b);return ids.length>=2&&ids.every((n,i)=>n===i+1)?ids:[]};
 return {doors:sequence(refs.door),windows:sequence(refs.window)};
}
// Read sheet titles from the title block / header, never from arbitrary room names.
function sheetTitle(tokens,width,height,bookmark='',pageLabel=''){
 const clean=t=>String(t||'').replace(/\s+/g,' ').replace(/^[\s·:–—-]+|[\s·:–—-]+$/g,'').trim().slice(0,100);
 const known=t=>/^(?:planta(?:s)?\b|alzado(?:s)?\b|secci[oó]n(?:es)?\b|corte(?:s)?\b|cubierta\b|fachada(?:s)?\b|cimentaci[oó]n\b|estructura\b|instalaci[oó]n(?:es)?\b|electricidad\b|fontaner[ií]a\b|saneamiento\b|distribuci[oó]n\b|demolici[oó]n\b|estado (?:actual|reformado|previo)\b|emplazamiento\b|situaci[oó]n\b|detalles? (?:constructivos?|de )|cuadro de (?:estancias|superficies|carpinter[ií]a|elementos|mobiliario)|memoria\b)/i.test(t);
 const good=t=>t.length>=4&&t.length<=100&&!/^\d+$/.test(t)&&!/(?:^|\s)(?:m²|mm²|1:\d+)(?:$|\s)/i.test(t);
 const candidates=[];
 for(const row of groupRows(tokens)){
  if(row.y>height*.26&&row.y<height*.72)continue;
  const chunks=[];
  for(const t of row.tokens){const half=(t.width||t.text.length*t.height*.5)/2,last=chunks.at(-1),left=t.x-half,right=t.x+half;
   if(last&&left-last.right<Math.max(t.height,row.height)*1.5){last.text+=' '+t.text.trim();last.right=right;last.height=Math.max(last.height,t.height)}
   else chunks.push({text:t.text.trim(),left,right,height:t.height});
  }
  for(const c of chunks){let title=clean(c.text),explicit=/^(?:plano|t[ií]tulo|denominaci[oó]n|hoja)\s*[:·–—-]\s*/i.test(title);
   if(explicit)title=clean(title.replace(/^(?:plano|t[ií]tulo|denominaci[oó]n|hoja)\s*[:·–—-]\s*/i,''));
   if(!good(title)||(!explicit&&!known(title)))continue;
   if(/^(?:planta|plano|hoja|t[ií]tulo|secci[oó]n|alzado)$/i.test(title))continue;
   candidates.push({title,score:(explicit?100:0)+(row.y<=height*.26?35:12)+Math.min(30,c.height/Math.max(1,height)*1000)});
  }
 }
 const mark=clean(bookmark);if(good(mark)&&known(mark))candidates.push({title:mark,score:105});
 candidates.sort((a,b)=>b.score-a.score);
 if(candidates.length)return candidates[0].title;
 if(good(mark)&&!/^p[aá]gina\s*\d+$/i.test(mark))return mark;
 const label=clean(pageLabel);return good(label)&&!/^p[aá]gina\s*\d+$/i.test(label)?label:'';
}
const api={sheetTitle,roomLabelText,openingReferences,stackedAreas,groupRows,pdfTokens,ocrTokens,readRows,mergeSurfaces,combineRooms,areaValues,names,key};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else host.LQDDPlanSurfaces=api;
})(typeof window!=='undefined'?window:{});
