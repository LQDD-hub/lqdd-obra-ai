/* PDF original: escala gráfica comprobable y zona de vivienda sugerida. */
((host)=>{
'use strict';
function textPositions(items,viewport){
 return (items||[]).filter(i=>typeof i.str==='string'&&i.str.trim()&&Array.isArray(i.transform)&&i.transform.length===6).slice(0,2500).map(i=>{
  const [a,b,c,d,e,f]=i.transform,xn=Math.hypot(a,b)||1,yn=Math.hypot(c,d)||1;
  const [x,y]=viewport.convertToViewportPoint(e+a/xn*(i.width||0)/2+c/yn*(i.height||0)*.45,f+b/xn*(i.width||0)/2+d/yn*(i.height||0)*.45);
  return {text:i.str.trim().slice(0,100),x,y,height:Math.hypot(...viewport.convertToViewportPoint(e+c/yn*(i.height||0),f+d/yn*(i.height||0)).map((v,j)=>v-viewport.convertToViewportPoint(e,f)[j]))}
 }).filter(i=>Number.isFinite(i.x)&&Number.isFinite(i.y));
}
function scaleCandidates(labels){
 const bins=Array.from({length:7},(_,i)=>labels.filter(t=>t.text===String(i)).slice(0,60)),out=[];
 // Retain legacy 0–4 support; other rulers must explicitly say metres.
 const endpoints=[...bins[4].map(t=>({...t,meters:4,metricUnit:false}))];
 // Text extractors may split the terminal number and its unit into two items.
 for(let n=2;n<=6;n++)for(const t of bins[n]){
  const right=t.x+(t.width||t.height*.55)/2;
  if(labels.some(u=>/^m$/i.test(u.text.trim())&&Math.abs(u.y-t.y)<t.height*.6&&u.x-(u.width||u.height*.55)/2>=right-t.height*.2&&u.x-(u.width||u.height*.55)/2<=right+t.height*1.1))
   endpoints.push({...t,meters:n,metricUnit:true});
 }
 for(const t of labels){
  const m=String(t.text).trim().match(/^([2-6])\s*m$/i);if(!m)continue;
  const n=Number(m[1]),digitWidth=bins[n-1][0]?.width||t.height*.55;
  endpoints.push({...t,x:t.x-(t.width||digitWidth)/2+digitWidth/2,meters:n,metricUnit:true});
 }
 for(const a of bins[0])for(const b of endpoints.slice(0,100)){
  const meters=b.meters,len=Math.hypot(b.x-a.x,b.y-a.y),step=len/meters;if(step<14||step>500||Math.abs(b.y-a.y)>Math.max(3,step*.05))continue;
  const dx=(b.x-a.x)/meters,dy=(b.y-a.y)/meters;if(dx<=0)continue;
  const ticks=[a];let ok=true;
  for(let i=1;i<meters;i++){
   const x=a.x+dx*i,y=a.y+dy*i,t=bins[i].find(t=>Math.hypot(t.x-x,t.y-y)<Math.max(3,step*.055));
   if(!t){ok=false;break}ticks.push(t);
  }
  if(ok){ticks.push(b);out.push({ratio:meters/len,meters,metricUnit:b.metricUnit,ticks,step,x1:a.x,x2:b.x,y:(a.y+b.y)/2})}
 }
 return out;
}
function graphicalScale(labels,pixels,w,h){
 const found=[];
 for(const c of scaleCandidates(labels)){
  // A row of 0..4 alone might be a table. Require fine ruler strokes outside the labels.
  const pad=Math.max(2,Math.round(c.step*.06)),bar=Math.max(5,Math.min(45,Math.round(c.step*.38)));
  function ink(x,y){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=w||y>=h)return false;const n=(y*w+x)*4;return Math.min(pixels[n],pixels[n+1],pixels[n+2])<233}
  let supported=false;
  for(const sign of [-1,1]){
   const y0=c.y+sign*(Math.max(4,c.ticks[0].height*.65)+2),y1=y0+sign*bar;
   let horizontal=0,tickHits=0;
   for(let i=0;i<80;i++){const x=c.x1+(c.x2-c.x1)*(i+.5)/80;let hit=false;for(let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)if(ink(x,y)){hit=true;break}horizontal+=hit?1:0}
   for(const t of c.ticks){let best=0;for(let x=t.x-pad;x<=t.x+pad;x++){let n=0;for(let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)if(ink(x,y))n++;best=Math.max(best,n)}if(best>=Math.max(2,bar*.16))tickHits++}
   if(horizontal>=52&&tickHits>=Math.min(4,c.ticks.length))supported=true;
  }
  if(supported)found.push(c);
 }
 if(!found.length)return null;
 if(found.some(c=>Math.abs(c.ratio-found[0].ratio)/found[0].ratio>.025))return null;
 const best=found.find(c=>c.metricUnit)||found[0];return {...best,source:'Escala gráfica 0–'+best.meters+' m'};
}
// A printed paper scale is only a proposal. Resized sheets must be calibrated.
function printedScale(labels,viewport){
 const denominators=new Set();
 for(const l of labels){
  const explicit=[...String(l.text).matchAll(/\b(?:escala|esc|e)\.?\s*[:=]?\s*1\s*[:/]\s*(\d{2,3})(?!\d)/gi)],bare=String(l.text).match(/^\s*1\s*[:/]\s*(\d{2,3})\s*$/i);
  for(const found of explicit)denominators.add(Number(found[1]));if(bare)denominators.add(Number(bare[1]));
 }
 if(denominators.size!==1)return null;
 const n=[...denominators][0],m=viewport?.transform,zoom=m&&Math.hypot(m[0],m[1]);
 if(n<10||n>500||!(zoom>0))return null;
 return {ratio:.0254*n/(72*zoom),denominator:n,source:'Escala impresa 1:'+n};
}
function resolvePdfScale(printed,graphical){
 if(printed&&graphical?.metricUnit&&Math.abs(printed.ratio-graphical.ratio)/printed.ratio<=.02)
  return {...printed,verified:true,source:'Escala 1:'+printed.denominator+' comprobada con regla gráfica'};
 return graphical||printed||null;
}
// Read only explicitly global, between-axis dimensions; room sizes are not totals.
function labelLines(labels){
 const original=(labels||[]).map(t=>String(t.text||'')),rows=[];
 const positioned=(labels||[]).filter(t=>[t.x,t.y,t.height].every(Number.isFinite)&&t.height>0).slice(0,2500).sort((a,b)=>a.y-b.y||a.x-b.x);
 for(const t of positioned){const r=rows.slice(-10).find(r=>Math.abs(r.y-t.y)<Math.max(1,Math.min(r.h,t.height)*.5));if(r)r.items.push(t);else rows.push({y:t.y,h:t.height,items:[t]})}
 for(const r of rows){
  r.items.sort((a,b)=>a.x-b.x);let group=[],end=-Infinity;
  for(const t of r.items){const left=t.x-(t.width||0)/2;if(left-end>Math.max(4,t.height*2)&&group.length){original.push(group.join(' '));group=[]}group.push(t.text);end=t.x+(t.width||0)/2}
  if(group.length>1)original.push(group.join(' '));
 }
 return original;
}
function declaredAxes(labels){
 const lines=labelLines(labels);
 const found=[];
 for(const text of lines){
  const m=text.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*(?:m\s*)?[x×]\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*m\b[^\n]{0,40}\b(?:entre\s+ejes|cotas?\s+generales|dimensiones?\s+totales)\b/i);
  if(m){const x=Number(m[1].replace(',','.')),y=Number(m[2].replace(',','.'));if(x>=1&&y>=1)found.push({x,y})}
 }
 if(!found.length||found.some(p=>Math.abs(p.x-found[0].x)>.01||Math.abs(p.y-found[0].y)>.01))return null;
 return found[0];
}
function writtenThickness(labels){
 const values=[];
 for(const text of labelLines(labels)){
  // A single declared thickness for all walls/partitions, not a local wall schedule.
  for(const m of text.matchAll(/\b(?:muros?\s*(?:y\s*tabiques?)?|tabiques?|(?:grosor|espesor)\s*(?:de\s*(?:los\s*)?muros?)?)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)\b/gi)){
   const v=Number(m[1].replace(',','.'))/({cm:100,mm:1000,m:1}[m[2].toLowerCase()]);
   if(v>=.04&&v<=1)values.push(v);
  }
 }
 return values.length&&values.every(v=>Math.abs(v-values[0])<.001)?values[0]:null;
}
function axesScale(labels,walls){
 const declared=declaredAxes(labels);if(!declared||walls.length<4)return null;
 const x=walls.flatMap(w=>[w.x1,w.x2]),y=walls.flatMap(w=>[w.y1,w.y2]);
 const width=Math.max(...x)-Math.min(...x),height=Math.max(...y)-Math.min(...y);
 if(!(width>0&&height>0))return null;
 const sx=declared.x/width,sy=declared.y/height;
 if(Math.abs(sx/sy-1)>.02)return null;
 // Require outer walls supporting all four sides, not stray dimension lines.
 const supported=(axis,edge,span)=>walls.filter(w=>Math.abs(w[axis+'1']-edge)<span*.012&&Math.abs(w[axis+'2']-edge)<span*.012).length>0;
 if(!supported('x',Math.min(...x),width)||!supported('x',Math.max(...x),width)||!supported('y',Math.min(...y),height)||!supported('y',Math.max(...y),height))return null;
 return {factor:(sx+sy)/2,verified:true,source:'Escala comprobada por cotas generales horizontal y vertical',declared};
}
// Expand a group of labelled areas up to the blank gutters around its drawing.
// A second distribution view and the small site plans are outside these gutters.
function areaRegion(areas,ratio,pixels,w,h){
 if(!pixels||!(ratio>0)||areas.length<3||areas.length>100)return null;
 const xs=areas.map(a=>a.x),ys=areas.map(a=>a.y);
 let x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys)),right=Math.ceil(Math.max(...xs)),bottom=Math.ceil(Math.max(...ys));
 if(x<0||y<0||right>=w||bottom>=h||(right-x)*ratio<1.1||(bottom-y)*ratio<.8)return null;
 const connected=new Set([areas[0]]);
 for(const a of connected)for(const b of areas)if(Math.hypot(a.x-b.x,a.y-b.y)*ratio<6.5)connected.add(b);
 if(connected.size!==areas.length)return null;
 const margin=Math.max(2,Math.round(.13/ratio));
 function edge(start,step,limit,horizontal,from,to){
  let blank=0;
  for(let i=start;i>=0&&i<limit;i+=step){
   let ink=false;
   for(let j=from;j<=to;j++){
    const k=4*(horizontal?j*w+i:i*w+j);
    if(pixels[k+3]>100&&pixels[k]+pixels[k+1]+pixels[k+2]<660){ink=true;break}
   }
   blank=ink?0:blank+1;
   if(blank>=margin)return i;
  }
  return step>0?limit-1:0;
 }
 const topBand=Math.max(0,y-Math.round(2.6/ratio)),lowerBand=Math.min(h-1,bottom+Math.round(2.6/ratio));
 x=edge(x,-1,w,true,topBand,lowerBand);right=edge(right,1,w,true,topBand,lowerBand);
 y=edge(y,-1,h,false,x,right);bottom=edge(bottom,1,h,false,x,right);
 if((right-x)*ratio<2||(bottom-y)*ratio<2||(right-x)*(bottom-y)>.94*w*h)return null;
 return {x,y,width:right-x+1,height:bottom-y+1,labels:areas.length};
}
function dwellingRegion(labels,ratio,w,h,labelType){
 if(!(ratio>0)||typeof labelType!=='function')return null;
 const named=labels.filter(l=>labelType(l.text)&&l.x>=0&&l.y>=0&&l.x<=w&&l.y<=h).slice(0,150);
 const pending=new Set(named),clusters=[];
 while(pending.size){
  const first=pending.values().next().value,items=[first];pending.delete(first);
  for(let i=0;i<items.length;i++)for(const p of [...pending])if(Math.hypot(items[i].x-p.x,items[i].y-p.y)*ratio<=4.2){items.push(p);pending.delete(p)}
  const xs=items.map(p=>p.x),ys=items.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  // A surface schedule is typically a narrow text column, not a 2D cluster of room labels.
  if(items.length>=4&&(right-left)*ratio>=1.2&&(bottom-top)*ratio>=1.2&&new Set(items.map(l=>labelType(l.text))).size>=3)clusters.push({items,left,right,top,bottom});
 }
 if(clusters.length!==1)return null;
 const c=clusters[0],pad=2.6/ratio,x=Math.max(0,Math.floor(c.left-pad)),y=Math.max(0,Math.floor(c.top-pad)),right=Math.min(w,Math.ceil(c.right+pad)),bottom=Math.min(h,Math.ceil(c.bottom+pad));
 if((right-x)*(bottom-y)>w*h*.88)return null;
 return {x,y,width:right-x,height:bottom-y,labels:c.items.length};
}
function validCrop(c,w,h){return c&&[c.x,c.y,c.width,c.height].every(Number.isFinite)&&c.x>=0&&c.y>=0&&c.width>1&&c.height>1&&c.x+c.width<=w+.01&&c.y+c.height<=h+.01}
function croppedGeometry(data,crop){
 if(!validCrop(crop,data.width,data.height))return null;
 const rows=[...(data.rooms||[]),...(data.objects||[])];
 const inCrop=p=>p.x>=crop.x&&p.x<=crop.x+crop.width&&p.y>=crop.y&&p.y<=crop.y+crop.height;
 if(rows.some(r=>r.points?.some(p=>!inCrop(p))))return null;
 const point=p=>({...p,x:p.x-crop.x,y:p.y-crop.y}),map=r=>({...r,points:r.points.map(point)});
 return {...data,width:crop.width,height:crop.height,labels:(data.labels||[]).filter(inCrop).map(point),rooms:(data.rooms||[]).map(map),objects:(data.objects||[]).map(map),sourceRegion:crop,originalWidth:data.width,originalHeight:data.height};
}
const api={declaredAxes,writtenThickness,axesScale,resolvePdfScale,printedScale,areaRegion,textPositions,scaleCandidates,graphicalScale,dwellingRegion,croppedGeometry};if(typeof module!=='undefined'&&module.exports)module.exports=api;else host.LQDDPlanImport=api;
})(typeof window!=='undefined'?window:{});
