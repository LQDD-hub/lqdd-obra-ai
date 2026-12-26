/* PDF.js 4.x · geometría de paths pintados, en las mismas coordenadas del visor. */
(function(host,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else host.LQDDPlanPdfVector=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const LIMIT=24000;
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const pt=(m,x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const dot=(a,b)=>a.x*b.x+a.y*b.y,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
function darkness(args){
 const first=args?.[0];if(typeof first==='string'&&/^#[a-f0-9]{6}$/i.test(first))return Math.min(parseInt(first.slice(1,3),16),parseInt(first.slice(3,5),16),parseInt(first.slice(5,7),16))<185;
 const values=Array.from(args||[]).filter(Number.isFinite);if(!values.length)return true;
 return Math.min(...values)<(Math.max(...values)<=1?.73:185)
}
function extract(list,viewport,OPS){
 const names=new Map(Object.entries(OPS||{}).map(([k,v])=>[v,k])),lines=[],curves=[],doorPaths=[],polygons=[],rectangles=[],stack=[];
 let state={m:Array.from(viewport.transform),width:1,strokeDark:true,fillDark:true,strokeAlpha:1,fillAlpha:1,dashed:false},paths=[],path=null,clipping=false,annotation=0,limited=false,count=0;
 const save=()=>stack.push({...state,m:[...state.m]});
 const restore=()=>{if(stack.length)state=stack.pop()};
 const clear=()=>{paths=[];path=null;clipping=false};
 const addPath=p=>{path={start:p,end:p,segments:[],closed:false};paths.push(path)};
 const addLine=p=>{if(!finite(p))return;if(!path){addPath(p);return}if(dist(path.end,p)>.001){path.segments.push({a:path.end,b:p});path.end=p}};
 const close=()=>{if(path){addLine(path.start);path.closed=true}};
 const curve=(p1,p2,b)=>{
  if(!path||![p1,p2,b].every(finite))return;
  const a=path.end,points=[a];for(let i=1;i<=16;i++){const t=i/16,q=1-t;points.push({x:q*q*q*a.x+3*q*q*t*p1.x+3*q*t*t*p2.x+t*t*t*b.x,y:q*q*q*a.y+3*q*q*t*p1.y+3*q*t*t*p2.y+t*t*t*b.y})}
  path.segments.push({a,b,points});path.end=b;
 };
 const op=(name,args)=>{
  const p=(x,y)=>pt(state.m,x,y);
  if(name==='moveTo')addPath(p(args[0],args[1]));
  else if(name==='lineTo')addLine(p(args[0],args[1]));
  else if(name==='curveTo')curve(p(args[0],args[1]),p(args[2],args[3]),p(args[4],args[5]));
  else if(name==='curveTo2')curve(path?.end,p(args[0],args[1]),p(args[2],args[3]));
  else if(name==='curveTo3'){const end=p(args[2],args[3]);curve(p(args[0],args[1]),end,end)}
  else if(name==='closePath')close();
  else if(name==='rectangle'){
   const [x,y,w,h]=args;addPath(p(x,y));addLine(p(x+w,y));addLine(p(x+w,y+h));addLine(p(x,y+h));close();
  }
 };
 const widths={moveTo:2,lineTo:2,curveTo:6,curveTo2:4,curveTo3:4,closePath:0,rectangle:4};
 const within=p=>finite(p)&&p.x>=-2&&p.y>=-2&&p.x<=viewport.width+2&&p.y<=viewport.height+2;
 function paint(stroke,fill){
  if(annotation||clipping){clear();return}
  const sw=Math.abs(state.width)*Math.sqrt(Math.abs(state.m[0]*state.m[3]-state.m[1]*state.m[2]));
  for(const p of paths){
   if(stroke&&state.strokeDark&&state.strokeAlpha>.1&&!state.dashed){
    if(p.segments.length&&doorPaths.length<1500&&(p.segments.some(s=>s.points)||p.segments.length>=5)){
     const points=[p.start,...p.segments.flatMap(s=>s.points?s.points.slice(1):[s.b])];
     if(points.length>=5&&points.length<=600&&points.every(within))doorPaths.push(points);
    }
    for(const s of p.segments){if(!within(s.a)||!within(s.b))continue;
     if(++count>LIMIT){limited=true;break}
     if(s.points)curves.push(s.points);else lines.push({...s,width:sw});
    }
   }
   if(fill&&state.fillAlpha>.9&&p.segments.length>=3&&p.segments.length<=4&&p.segments.every(s=>!s.points)){
    const points=[p.start,...p.segments.map(s=>s.b)];if(dist(points[0],points.at(-1))<.01)points.pop();
    if(points.length===4&&points.every(within)){if(++count>LIMIT){limited=true;break}rectangles.push({points,dark:state.fillDark});if(state.fillDark)polygons.push(points)}
   }
  }
  clear();
 }
 for(let i=0;i<list.fnArray.length&&!limited;i++){
  const name=names.get(list.fnArray[i]),a=list.argsArray[i]||[];
  if(name==='beginAnnotation'){annotation++;clear();continue}
  if(name==='endAnnotation'){annotation=Math.max(0,annotation-1);clear();continue}
  if(annotation)continue;
  if(name==='save'){save();continue}
  if(name==='restore'){restore();continue}
  if(name==='paintFormXObjectBegin'){save();if(a[0]?.length===6)state.m=mul(state.m,a[0]);continue}
  if(name==='paintFormXObjectEnd'){restore();continue}
  if(name==='beginGroup'){save();continue}if(name==='endGroup'){restore();continue}
  if(name==='transform'&&a.length===6){state.m=mul(state.m,a);continue}
  if(name==='setLineWidth'){state.width=+a[0]||0;continue}
  if(name==='setDash'){state.dashed=!!a[0]?.some(v=>v>0);continue}
  if(name==='setStrokeRGBColor'||name==='setStrokeGray'){state.strokeDark=darkness(a);continue}
  if(name==='setFillRGBColor'||name==='setFillGray'){state.fillDark=darkness(a);continue}
  if(name==='setStrokeTransparent'){state.strokeAlpha=0;continue}if(name==='setFillTransparent'){state.fillAlpha=0;continue}
  if(name==='setGState'){for(const [k,v] of a[0]||[]){if(k==='CA')state.strokeAlpha=v;if(k==='ca')state.fillAlpha=v;if(k==='LW')state.width=v;if(k==='D')state.dashed=!!v?.[0]?.some(z=>z>0)}continue}
  if(name==='constructPath'){
   const ops=a[0],values=a[1];if(!ops||!values)continue;
   let j=0;for(const code of ops){const k=names.get(code),n=widths[k];if(n===undefined)break;op(k,Array.from(values.slice(j,j+n)));j+=n}
  }else if(Object.hasOwn(widths,name))op(name,a);
  else if(name==='clip'||name==='eoClip')clipping=true;
  else if(name==='endPath')clear();
  else if(['stroke','closeStroke','fill','eoFill','fillStroke','eoFillStroke','closeFillStroke','closeEOFillStroke'].includes(name)){
   if(name.startsWith('close'))close();paint(/stroke/i.test(name),/fill/i.test(name))
  }
 }
 return {lines,curves,doorPaths,polygons,rectangles,limited};
}
function distanceTo(p,w){
 const a={x:w.x1,y:w.y1},b={x:w.x2,y:w.y2},v=sub(b,a),len=dot(v,v);if(!len)return dist(p,a);
 const t=Math.max(0,Math.min(1,dot(sub(p,a),v)/len));return dist(p,{x:a.x+t*v.x,y:a.y+t*v.y})
}
function wall(a,b,thickness,source='pdf-vector'){return {x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness,vectorSource:source}}
function overlap(a,b){
 const p={x:a.x1,y:a.y1},q={x:a.x2,y:a.y2},v=sub(q,p),l=dist(p,q),r={x:b.x1,y:b.y1},s={x:b.x2,y:b.y2},k=dist(r,s);if(!l||!k)return false;
 const u={x:v.x/l,y:v.y/l},n={x:-u.y,y:u.x},ar=sub(r,p),as=sub(s,p),pr=dot(ar,u),ps=dot(as,u);
 return Math.max(Math.abs(dot(ar,n)),Math.abs(dot(as,n)))<Math.max(.05,Math.min(.2,(a.thickness+b.thickness)*.50))&&Math.min(l,Math.max(pr,ps))-Math.max(0,Math.min(pr,ps))>.6*Math.min(l,k)
}
// A white rectangle painted over a solid wall is an opening, not empty sheet.
// Use its actual PDF path and a nearby measured label; preserve both repeated labels and coordinates.
function openingLabels(labels){
 const result=[],used=new Set();
 const read=t=>String(t.text||'').trim().match(/^(P(?:UERTA)?|V(?:ENTANA)?)\s*(?:[:=]\s*)?(\d{1,2}[.,]\d{1,3})\s*(?:m)?$/i);
 for(const t of labels||[]){const m=read(t);if(m){const width=Number(m[2].replace(',','.'));if(width>=.35&&width<=5)result.push({...t,type:m[1][0].toUpperCase()==='P'?'door':'window',width});used.add(t)}}
 for(const t of labels||[]){if(used.has(t)||!/^[PV]$/i.test(t.text.trim()))continue;const q=(labels||[]).filter(q=>!used.has(q)&&/^\d{1,2}[.,]\d{1,3}$/.test(q.text.trim())&&q.x>t.x&&Math.abs(q.y-t.y)<Math.max(t.height,q.height)*.6&&q.x-t.x<Math.max(t.height,q.height)*4).sort((a,b)=>a.x-b.x)[0];if(q){const width=Number(q.text.replace(',','.'));if(width>=.35&&width<=5){result.push({...t,x:(t.x+q.x)/2,type:t.text.toUpperCase()==='P'?'door':'window',width});used.add(q)}}}
 return result;
}
function filledMaskPlan(vector,geometry,metric,inside,curves,lines){
 if(vector.limited||!geometry.labels?.length||!vector.rectangles?.length)return null;
 const box=p=>({left:Math.min(...p.map(q=>q.x)),right:Math.max(...p.map(q=>q.x)),top:Math.min(...p.map(q=>q.y)),bottom:Math.max(...p.map(q=>q.y))});
 const rects=vector.rectangles.filter(r=>r.points.every(inside)).map(r=>{const points=r.points.map(metric),b=box(points);return {...b,dark:r.dark,w:b.right-b.left,h:b.bottom-b.top,axis:points.every(p=>(Math.abs(p.x-b.left)<.003||Math.abs(p.x-b.right)<.003)&&(Math.abs(p.y-b.top)<.003||Math.abs(p.y-b.bottom)<.003))}}).filter(r=>r.axis);
 const frames=[];
 for(let i=0;i<rects.length;i++){const a=rects[i];if(!a.dark||a.w<2||a.h<2)continue;for(let j=i+1;j<rects.length;j++){const b=rects[j];if(b.dark)continue;const t=[b.left-a.left,a.right-b.right,b.top-a.top,a.bottom-b.bottom],h=t.reduce((s,n)=>s+n,0)/4;if(h>=.075&&h<=.55&&t.every(n=>Math.abs(n-h)<.025)){frames.push({a,b,h,i,j});break}}}
 if(frames.length!==1)return null;
 const {a,b,h,j}=frames[0],x=a.left+h/2,X=a.right-h/2,y=a.top+h/2,Y=a.bottom-h/2;
 const walls=[wall({x,y},{x:X,y},h),wall({x:X,y},{x:X,y:Y},h),wall({x,y:Y},{x:X,y:Y},h),wall({x,y},{x,y:Y},h)];
 for(const r of rects.slice(j+1)){if(!r.dark||r.left<b.left-.03||r.right>b.right+.03||r.top<b.top-.03||r.bottom>b.bottom+.03)continue;const v=r.h>r.w,t=Math.min(r.w,r.h),l=Math.max(r.w,r.h);if(t<.07||t>.5||l<.55||l<3*t)continue;const c=v?(r.left+r.right)/2:(r.top+r.bottom)/2;walls.push(v?wall({x:c,y:r.top},{x:c,y:r.bottom},t):wall({x:r.left,y:c},{x:r.right,y:c},t))}
 // Connect partition ends to adjacent centre lines; no coordinate changes beyond half wall thickness.
 for(const w of walls.slice(4))for(const e of [1,2]){const v=Math.abs(w.x2-w.x1)<.01,p={x:w['x'+e],y:w['y'+e]};const target=walls.filter(z=>z!==w&&(Math.abs(z.x2-z.x1)<.01)!==v).map(z=>({z,d:distanceTo(p,z)})).filter(q=>q.d<=q.z.thickness/2+.025).sort((a,b)=>a.d-b.d)[0];if(target){if(v)w['y'+e]=target.z.y1;else w['x'+e]=target.z.x1}}
 const labels=openingLabels(geometry.labels).map(t=>({...t,x:(t.x-geometry.width/2)*geometry.ratio,y:(t.y-geometry.height/2)*geometry.ratio})),candidates=[];
 for(const r of rects.slice(j+1)){if(r.dark)continue;const vertical=r.h>r.w,width=Math.max(r.w,r.h),thickness=Math.min(r.w,r.h);if(width<.35||width>5||thickness<.065||thickness>.55)continue;const center={x:(r.left+r.right)/2,y:(r.top+r.bottom)/2};const host=walls.find(w=>(Math.abs(w.x1-w.x2)<.01)===vertical&&distanceTo(center,w)<.025&&Math.abs(w.thickness-thickness)<.04);if(!host)continue;
 const g=vertical?{x1:center.x,y1:r.top,x2:center.x,y2:r.bottom}:{x1:r.left,y1:center.y,x2:r.right,y2:center.y};
 const near=labels.filter(t=>Math.abs(width-t.width)<Math.max(.055,t.width*.05)&&dist(t,center)<1.15).map(t=>({t,d:dist(t,center)})).sort((a,b)=>a.d-b.d);if(!near.length)continue;
 candidates.push({g:{...g,width,thickness,state:'pending',confidence:'pdf-vector-text'},center,near});
 }
 const gaps=[],used=new Set();for(const c of candidates.sort((a,b)=>a.near[0].d-b.near[0].d)){const hit=c.near.find(n=>!used.has(n.t));if(!hit)continue;used.add(hit.t);const g=c.g;g.width=hit.t.width;g.type=hit.t.type;
 // Recover the hinge from the actual curved path and leaf, allowing half wall thickness offset.
 if(g.type==='door'){const A={x:g.x1,y:g.y1},B={x:g.x2,y:g.y2},vertical=Math.abs(A.x-B.x)<.01;let best=null;for(const hinge of [A,B])for(const l of lines){const len=dist(l.a,l.b);if(Math.abs(len-g.width)>.05||Math.abs(vertical?l.a.y-l.b.y:l.a.x-l.b.x)>.02)continue;const near=dist(l.a,hinge)<dist(l.b,hinge)?l.a:l.b,far=near===l.a?l.b:l.a;if(dist(near,hinge)>g.thickness/2+.07)continue;const arc=curves.some(c=>dist(c[0],far)<.08||dist(c.at(-1),far)<.08);if(!arc)continue;const d=dist(near,hinge);if(!best||d<best.d)best={hinge,far,d}}if(best){g.right=best.hinge===B;g.outside=vertical?best.far.x>best.hinge.x:best.far.y<best.hinge.y}}
 gaps.push(g)}
 // Only take over the entire vector plan when all labelled openings are accounted for.
 if(!gaps.length||used.size!==labels.length)return null;
 return {walls,gaps,masked:true};
}
// Printed dimensions can provide a provisional scale even with no scale legend.
// Require a centred dimension label and graphical end marks at both ends.
function dimensionScale(vector,labels){
 const segments=(vector?.lines||[]).filter(l=>dist(l.a,l.b)>1),hits=[];
 if(segments.length>6000)return null;
 for(const t of (labels||[]).slice(0,2500)){
  const m=String(t.text).trim().match(/^(\d{1,3}(?:[.,]\d{1,3})?)\s*(m)?(?:\s*\(ejes\))?$/i);
  if(!m||(!m[2]&&!/[.,]/.test(m[1])))continue;
  const meters=Number(m[1].replace(',','.')),h=Math.max(2,t.height||6);if(meters<.35||meters>100)continue;
  const candidates=[];
  for(const l of segments){
   const len=dist(l.a,l.b);if(len<3*h||l.width>h*.25)continue;
   const horizontal=Math.abs(l.a.y-l.b.y)<h*.18,vertical=Math.abs(l.a.x-l.b.x)<h*.18;
   if(!horizontal&&!vertical)continue;
   const center=mid(l.a,l.b),along=Math.abs(horizontal?t.x-center.x:t.y-center.y),offset=Math.abs(horizontal?t.y-center.y:t.x-center.x);
   if(along>Math.max(h*.7,len*.045)||offset>h*1.9)continue;
   const u={x:(l.b.x-l.a.x)/len,y:(l.b.y-l.a.y)/len};
   const endMark=p=>segments.some(q=>q!==l&&dist(q.a,q.b)>h*.24&&dist(q.a,q.b)<len*2.5&&Math.abs(dot(sub(q.b,q.a),u))/dist(q.a,q.b)<.85&&distanceTo(p,{x1:q.a.x,y1:q.a.y,x2:q.b.x,y2:q.b.y})<h*.38);
   if(!endMark(l.a)||!endMark(l.b))continue;
   const ratio=meters/len;if(ratio<.00005||ratio>.2)continue;
   candidates.push({ratio,score:along+offset*.3,len,vertical,explicit:!!m[2],point:center});
  }
  candidates.sort((a,b)=>a.score-b.score);
  if(candidates.length&&(!candidates[1]||Math.abs(candidates[1].ratio/candidates[0].ratio-1)<.035||candidates[1].score>candidates[0].score+h*.3))hits.push(candidates[0]);
 }
 const clusters=hits.map(a=>hits.filter(b=>Math.abs(a.ratio/b.ratio-1)<.035));
 clusters.sort((a,b)=>b.length-a.length);
 const best=clusters[0];if(!best||best.length<2||new Set(best.map(b=>Math.round(b.point.x)+':'+Math.round(b.point.y))).size<2)return null;
 if(hits.some(a=>!best.includes(a)&&hits.filter(b=>Math.abs(a.ratio/b.ratio-1)<.035).length>=best.length))return null;
 const ratio=best.map(b=>b.ratio).sort((a,b)=>a-b)[Math.floor(best.length/2)];
 const horizontal=best.filter(d=>!d.vertical),vertical=best.filter(d=>d.vertical);
 // A conflicting dimension on either axis cannot be silently ignored.
 const verified=horizontal.length>0&&vertical.length>0&&hits.every(d=>Math.abs(d.ratio/ratio-1)<=.025);
 return {ratio,verified,source:(verified?'Escala comprobada por cotas horizontal y vertical':'Escala propuesta por cotas coincidentes')+' ('+best.length+')',dimensionCount:best.length};
}
// Single-stroke schematic walls: require a distinct pen weight and a connected
// network of perpendicular axes, not a document-specific count or room name.
function singleStrokeWalls(all,geometry){
 const candidates=all.filter(l=>l.width>=.009&&l.width<.075&&dist(l.a,l.b)>.65&&(Math.abs(l.a.x-l.b.x)<.035||Math.abs(l.a.y-l.b.y)<.035));
 if(candidates.length<4||candidates.length>1200)return [];
 const widths=all.filter(l=>l.width>0&&l.width<.075&&dist(l.a,l.b)>.18).map(l=>l.width).sort((a,b)=>a-b),thin=widths[Math.floor(widths.length*.2)];
 const heavy=candidates.filter(l=>l.width>=Math.max(.018,thin*1.85));
 if(heavy.length<4)return [];
 const walls=heavy.map(l=>wall(l.a,l.b,.12,'pdf-schematic-axis'));
 const linked=(a,b)=>a!==b&&Math.abs((a.x2-a.x1)*(b.y2-b.y1)-(a.y2-a.y1)*(b.x2-b.x1))>.04&&[{x:a.x1,y:a.y1},{x:a.x2,y:a.y2}].some(p=>distanceTo(p,b)<.16);
 const kept=walls.filter(a=>walls.some(b=>linked(a,b)||linked(b,a))||walls.some(b=>b!==a&&[{x:a.x1,y:a.y1},{x:a.x2,y:a.y2}].some(p=>[{x:b.x1,y:b.y1},{x:b.x2,y:b.y2}].some(q=>dist(p,q)<1.9&&Math.abs((a.x2-a.x1)*(b.y2-b.y1)-(a.y2-a.y1)*(b.x2-b.x1))<.035))));
 return kept.length>=4&&kept.some(a=>kept.some(b=>linked(a,b)))?kept:[];
}
function detect(vector,geometry,raster=[],maskedOnly=false){
 const {width,height,ratio,sourceRegion}=geometry;if(maskedOnly&&(!vector?.rectangles?.length||!geometry.labels?.length))return null;if(!vector||!(ratio>0))return {walls:[],curves:[],lines:[]};
 const x=sourceRegion?.x||0,y=sourceRegion?.y||0,inside=p=>p.x>=x-.05&&p.y>=y-.05&&p.x<=x+width+.05&&p.y<=y+height+.05,
 metric=p=>({x:(p.x-x-width/2)*ratio,y:(p.y-y-height/2)*ratio});
 const strokes=vector.lines.filter(l=>inside(l.a)&&inside(l.b)).map(l=>({a:metric(l.a),b:metric(l.b),width:l.width*ratio}));
 const all=strokes.filter(l=>dist(l.a,l.b)>.045);
 const curves=vector.curves.filter(c=>c.every(inside)).map(c=>c.map(metric));
 const doorPaths=(vector.doorPaths||[]).filter(c=>c.every(inside)).map(c=>c.map(metric));
 const masked=filledMaskPlan(vector,geometry,metric,inside,curves,all);if(masked)return {...masked,curves,doorPaths,lines:all,dimensions:tickDimensions(all)};
 if(maskedOnly)return null;
 const dimensions=tickDimensions(all);
 const hatch=!vector.limited&&sourceRegion&&hatchedPlan({lines:strokes,curves});
 if(hatch)return {...hatch,hatched:true,curves,doorPaths,lines:all,dimensions};
 if(typeof raster==='function')raster=raster();
 const walls=[],pairs=[],add=w=>{if(!walls.some(z=>overlap(w,z)))walls.push(w)};
 // Solid narrow polygons and unusually thick strokes are wall candidates, not confirmed measurements.
 for(const path of vector.polygons){
  if(!path.every(inside))continue;const p=path.map(metric),edges=p.map((q,i)=>dist(q,p[(i+1)%4])),long=Math.max(...edges),short=Math.min(...edges),i=edges.indexOf(short);
  if(short<.075||short>.50||long<.55||long<short*3||Math.abs(edges[(i+2)%4]-short)>.035||Math.abs(edges[(i+1)%4]-edges[(i+3)%4])>.06)continue;
  const a=mid(p[i],p[(i+1)%4]),b=mid(p[(i+2)%4],p[(i+3)%4]);if(dist(a,b)>.5)add(wall(a,b,short))
 }
 for(const l of all)if(l.width>=.075&&l.width<=.50&&dist(l.a,l.b)>.55)add(wall(l.a,l.b,l.width));
 const lines=all.filter(l=>l.width<.07&&dist(l.a,l.b)>.55).sort((a,b)=>dist(b.a,b.b)-dist(a.a,a.b)).slice(0,1400),used=new Set();
 for(let i=0;i<lines.length;i++){
  if(used.has(i))continue;const a=lines[i],v=sub(a.b,a.a),len=dist(a.a,a.b),u={x:v.x/len,y:v.y/len},n={x:-u.y,y:u.x};let best=null;
  for(let j=i+1;j<lines.length;j++){
   if(used.has(j))continue;const b=lines[j],b0=sub(b.a,a.a),b1=sub(b.b,a.a),n0=dot(b0,n),n1=dot(b1,n),thickness=Math.abs((n0+n1)/2);
   if(thickness<.075||thickness>.48||Math.abs(n1-n0)>.035||n0*n1<=0)continue;
   const lo=Math.min(dot(b0,u),dot(b1,u)),hi=Math.max(dot(b0,u),dot(b1,u)),common=Math.min(len,hi)-Math.max(0,lo),mismatch=Math.abs(lo)+Math.abs(hi-len);
   if(common<.55||common<.84*len||mismatch>Math.max(.20,len*.16))continue;
   const score=mismatch+thickness*.25;if(best&&best.score<=score)continue;
   const offset=(n0+n1)/4,start=Math.max(0,lo),end=Math.min(len,hi),point=t=>({x:a.a.x+u.x*t+n.x*offset,y:a.a.y+u.y*t+n.y*offset});
   best={j,score,w:wall(point(start),point(end),thickness,'pdf-paired')}
  }
  if(best){used.add(i);used.add(best.j);pairs.push(best.w)}
 }
 // Isolated outlines could be furniture or dimension symbols. Require a raster match or a junction.
 const joined=(a,b)=>a!==b&&Math.abs((a.x2-a.x1)*(b.y2-b.y1)-(a.y2-a.y1)*(b.x2-b.x1))>.04&&[{x:a.x1,y:a.y1},{x:a.x2,y:a.y2}].some(p=>distanceTo(p,b)<.25);
 for(const p of pairs)if(raster.some(r=>overlap(p,r))||[...pairs,...walls].some(w=>joined(p,w)||joined(w,p)))add(p);
 if(walls.length<4)for(const w of singleStrokeWalls(all,geometry))add(w);
 return {walls:walls.slice(0,160),curves,doorPaths,lines:all,dimensions};
}
// Some plotters export a solid wall as a pack of closely spaced parallel
// strokes. Treat the whole band as one axis, never pair its individual stripes.
function hatchBands(lines,vertical){
 const strokes=[];
 for(const {a,b,width} of lines){
  const [u,v,s,t]=vertical?[a.y,b.y,a.x,b.x]:[a.x,b.x,a.y,b.y];
  if(width>.025||Math.abs(u-v)<.10||Math.abs(s-t)>.015*Math.abs(u-v)+.003)continue;
  strokes.push({lo:Math.min(u,v),hi:Math.max(u,v),c:(s+t)/2,width});
 }
 if(strokes.length>4500)return [];
 const bands=[],active=[];
 for(const q of strokes.sort((a,b)=>a.c-b.c)){
  let best=null,score=Infinity;
  for(let i=active.length-1;i>=0;i--){
   const r=active[i],step=q.c-r.last;
   if(step>.045){active.splice(i,1);continue}
   if(step<.004||Math.abs(q.width-r.width)>.001||Math.abs(q.lo-r.lo)>.085||Math.abs(q.hi-r.hi)>.085)continue;
   if(r.n>1&&Math.abs(step-(r.last-r.first)/(r.n-1))>.007)continue;
   const d=Math.abs(q.lo-r.lo)+Math.abs(q.hi-r.hi);
   if(d<score){score=d;best=r}
  }
  if(best){best.last=q.c;best.lo=q.lo;best.hi=q.hi;best.n++;best.min=Math.min(q.lo,best.min);best.max=Math.max(q.hi,best.max)}
  else{const r={...q,first:q.c,last:q.c,n:1,min:q.lo,max:q.hi};active.push(r);bands.push(r)}
 }
 const out=[];
 for(const b of bands){
  if(b.n<4)continue;
  const step=(b.last-b.first)/(b.n-1),thickness=b.last-b.first+step;
  if(thickness<.07||thickness>.55)continue;
  const c=(b.last+b.first)/2;
  out.push({vertical,c,lo:b.min,hi:b.max,thickness});
 }
 return out;
}
// CAD dimensions with slash ticks at both ends and two equal leader halves.
// These values are measured between ticks, not OCR of the printed digits.
function tickDimensions(lines){
 const ticks=lines.filter(({a,b})=>{
  const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
  return dx>.032&&dx<.14&&Math.abs(dx-dy)<.012;
 }).map(l=>mid(l.a,l.b));
 if(ticks.length>600)return [];
 const result=[];
 for(const vertical of [false,true]){
  const u=p=>vertical?p.y:p.x,v=p=>vertical?p.x:p.y;
  const parts=lines.filter(l=>Math.abs(v(l.a)-v(l.b))<.003&&Math.abs(u(l.a)-u(l.b))>.18)
   .map(l=>({lo:Math.min(u(l.a),u(l.b)),hi:Math.max(u(l.a),u(l.b)),c:v(l.a)})).sort((a,b)=>a.c-b.c);
  if(parts.length>3000)continue;
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
   if(parts[j].c-parts[i].c>.003)break;
   const [a,b]=parts[i].lo<parts[j].lo?[parts[i],parts[j]]:[parts[j],parts[i]];
   const gap=b.lo-a.hi;
   if(gap<.055||gap>.52||Math.abs(a.hi-a.lo-b.hi+b.lo)>.02)continue;
   const tick=x=>ticks.find(p=>Math.abs(v(p)-a.c)<.007&&Math.abs(u(p)-x)<.085);
   const p=tick(a.lo),q=tick(b.hi);
   if(!p||!q||result.some(r=>dist(r.p,p)<.01&&dist(r.q,q)<.01))continue;
   result.push({p,q,vertical,meters:Math.round(dist(p,q)*100)/100});
   if(result.length>=80)return result;
  }
 }
 return result;
}
function hatchedPlan(geometry){
 const {lines,curves}=geometry;
 if(lines.length>5500||curves.length>1800)return null;
 const bands=[...hatchBands(lines,false),...hatchBands(lines,true)];
 if(bands.length<6||bands.length>160||[true,false].some(v=>bands.filter(b=>b.vertical===v&&b.hi-b.lo>.6).length<2))return null;
 const axes=[],gaps=[];
 const at=(a,t)=>a.vertical?{x:a.c,y:t}:{x:t,y:a.c};
 function opening(a,lo,hi){
  const width=hi-lo;
  if(width<.45||width>2.65)return null;
  const g={...wall(at(a,lo),at(a,hi),a.thickness),width,state:'pending',confidence:'pdf-vector-symbol'};
  g.type=classify(g,geometry,g);
  if(!g.type){
   // A plan may omit the swing arc. Require the two sides of an open leaf
   // of the right length, starting at a jamb, not just a break in the wall.
   const leaves=lines.filter(l=>Math.abs(dist(l.a,l.b)-width)<.215&&
    Math.abs(a.vertical?l.a.y-l.b.y:l.a.x-l.b.x)<.015);
   for(const t of [lo,hi]){
    const p=at(a,t),near=leaves.map(l=>dist(p,l.a)<dist(p,l.b)?l:{a:l.b,b:l.a})
     .filter(l=>dist(p,l.a)<.21);
    if(width<1.35&&near.length<=32&&near.some((l,i)=>near.slice(i+1).some(r=>{
     const span=dist(l.a,r.a);
     if(span<.018||span>.06||Math.abs(span-dist(l.b,r.b))>.012)return false;
     const cap=lines.some(z=>(dist(z.a,l.b)<.008&&dist(z.b,r.b)<.008)||(dist(z.a,r.b)<.008&&dist(z.b,l.b)<.008));
     const blocked=lines.some(z=>dist(z.a,z.b)>.25&&Math.abs(a.vertical?z.a.x-z.b.x:z.a.y-z.b.y)<.01&&
      distanceTo(l.b,wall(z.a,z.b,0))<.012);
     if(!cap||blocked)return false;
     g.right=t===hi;
     g.outside=a.vertical?l.b.x>a.c:l.b.y<a.c;
     return true;
    }))){g.type='door';break}
   }
  }
  return g.type?g:null;
 }
 // Join neighbouring stripes interrupted by columns, or by a verified symbol.
 for(const b of bands.sort((a,b)=>a.lo-b.lo)){
  const axis=axes.find(a=>a.vertical===b.vertical&&Math.abs(a.c-b.c)<.065&&b.lo-a.hi<2.66);
  if(axis){
   const gap=opening(axis,axis.hi,b.lo);
   if(b.lo-axis.hi<=.33||gap){
    if(gap)gaps.push(gap);
    axis.hi=Math.max(b.hi,axis.hi);axis.thickness=Math.max(b.thickness,axis.thickness);
    continue;
   }
  }
  axes.push({...b});
 }
 // Bring adjacent ends to the same axis. A door can terminate directly at
 // a perpendicular partition, with no further parallel stripe beyond it.
 let joins=0;
 for(const a of axes)for(const end of ['lo','hi']){
  const cross=axes.filter(b=>b.vertical!==a.vertical&&b.lo-.26<=a.c&&b.hi+.26>=a.c)
   .sort((b,c)=>Math.abs(a[end]-b.c)-Math.abs(a[end]-c.c))[0];
  if(!cross)continue;
  const delta=(cross.c-a[end])*(end==='lo'?-1:1);
  if(Math.abs(delta)<.26){a[end]=cross.c;joins++}
  else if(delta>.45&&delta<1.35){
   const face=cross.c+(end==='lo'?1:-1)*cross.thickness/2;
   const gap=opening(a,Math.min(a[end],face),Math.max(a[end],face));
   if(gap?.type==='door'){a[end]=cross.c;gaps.push(gap)}
  }
 }
 if(joins<5||!gaps.length)return null;
 const walls=axes.filter(a=>a.hi-a.lo>.2).map(a=>wall(at(a,a.lo),at(a,a.hi),a.thickness,'pdf-hatch'));
 return {walls,gaps};
}
function symbolGaps(walls,geometry){
 const out=[],lines=geometry.lines||[];
 const atWall=p=>walls.some(w=>distanceTo(p,w)<.17);
 const nearEnd=p=>walls.some(w=>dist(p,{x:w.x1,y:w.y1})<.19||dist(p,{x:w.x2,y:w.y2})<.19);
 for(const c of geometry.curves||[]){
  if(c.length<5)continue;const a=c[0],b=c.at(-1),v=sub(b,a);
  if(Math.abs(v.x)<.35||Math.abs(v.y)<.35||Math.abs(Math.abs(v.x)-Math.abs(v.y))>.10)continue;
  for(const hinge of [{x:a.x,y:b.y},{x:b.x,y:a.y}]){
   const width=dist(a,hinge);if(width<.52||width>1.8||!nearEnd(hinge)&&!atWall(hinge))continue;
   if(c.filter(p=>Math.abs(dist(p,hinge)-width)<.075).length<c.length*.8)continue;
   for(const [leaf,other] of [[a,b],[b,a]]){
    if(!atWall(other)||!lines.some(l=>(dist(l.a,hinge)<.14&&dist(l.b,leaf)<.14)||(dist(l.b,hinge)<.14&&dist(l.a,leaf)<.14)))continue;
    const midpoint=mid(hinge,other);
    if(walls.some(w=>distanceTo(midpoint,w)<.07))continue;
    if(out.some(g=>dist(midpoint,{x:(g.x1+g.x2)/2,y:(g.y1+g.y2)/2})<.15))continue;
    out.push({x1:hinge.x,y1:hinge.y,x2:other.x,y2:other.y,width,type:'door',confidence:'pdf-vector-symbol',state:'pending'});
   }
  }
 }
 return out.slice(0,35);
}
// Fit the actual centre of a swing arc rather than assuming it is exactly
// on the wall axis. This accommodates door frames, offset hinges and CAD pens.
function fitDoorArc(points){
 if(points.length<5)return null;
 const a=points[0],b=points[Math.floor(points.length/2)],c=points.at(-1),u=sub(b,a),v=sub(c,a);
 const d=2*(u.x*v.y-u.y*v.x);if(Math.abs(d)<1e-8)return null;
 const center={x:a.x+(dot(u,u)*v.y-dot(v,v)*u.y)/d,y:a.y+(u.x*dot(v,v)-v.x*dot(u,u))/d};
 const radius=dist(a,center);if(radius<.42||radius>2.65)return null;
 const angle=p=>Math.atan2(p.y-center.y,p.x-center.x);
 let sweep=0,previous=angle(a),bad=0;
 for(const p of points.slice(1)){const next=angle(p),step=Math.atan2(Math.sin(next-previous),Math.cos(next-previous));sweep+=step;previous=next;if(Math.abs(dist(center,p)-radius)>Math.max(.035,radius*.075))bad++}
 if(bad>points.length*.12||Math.abs(sweep)<Math.PI*65/180||Math.abs(sweep)>Math.PI*115/180)return null;
 return {center,radius,a,c};
}
function doorArcs(geometry){
 const paths=[...(geometry.doorPaths||[]),...(geometry.curves||[])].filter(p=>Array.isArray(p)&&p.length>=5).slice(0,1800);
 const arcs=[],add=arc=>{if(arc&&!arcs.some(q=>dist(q.center,arc.center)<.075&&Math.abs(q.radius-arc.radius)<.075&&Math.min(dist(q.a,arc.a)+dist(q.c,arc.c),dist(q.c,arc.a)+dist(q.a,arc.c))<.24))arcs.push(arc)};
 for(const p of paths)add(fitDoorArc(p));
 // Some exporters paint consecutive Béziers separately. Pair connected pieces;
 // the circle and sweep tests below reject corners and unrelated joined paths.
 const fragments=paths.filter(p=>p.length<=90).slice(0,600);
 for(let i=0;i<fragments.length;i++)for(let j=i+1;j<fragments.length;j++){
  const p=fragments[i],q=fragments[j];
  if(dist(p.at(-1),q[0])<.025)add(fitDoorArc([...p,...q.slice(1)]));
  else if(dist(p.at(-1),q.at(-1))<.025)add(fitDoorArc([...p,...q.slice(0,-1).reverse()]));
  else if(dist(p[0],q[0])<.025)add(fitDoorArc([...p].reverse().concat(q.slice(1))));
  else if(dist(p[0],q.at(-1))<.025)add(fitDoorArc([...q,...p.slice(1)]));
 }

 return arcs;
}
function matchDoorArcs(gaps,geometry){
 const arcs=doorArcs(geometry),lines=geometry.lines||[],used=new Set();
 const leafFor=(arc,tip)=>{
  const tolerance=Math.max(.08,Math.min(.20,arc.radius*.16));
  return lines.some(l=>Math.abs(dist(l.a,l.b)-arc.radius)<=tolerance&&((dist(l.a,arc.center)<=tolerance&&dist(l.b,tip)<=tolerance)||(dist(l.b,arc.center)<=tolerance&&dist(l.a,tip)<=tolerance)));
 };
 const candidates=[];
 for(const [ai,arc] of arcs.entries())for(const [tip,jamb] of [[arc.a,arc.c],[arc.c,arc.a]]){
  if(!leafFor(arc,tip))continue;
  for(const [gi,g] of gaps.entries()){
   if(g.type==='window')continue;
   const a={x:g.x1,y:g.y1},b={x:g.x2,y:g.y2},w=dist(a,b);if(w<.42||w>2.65)continue;
   const tolerance=Math.max(.12,Math.min(.27,w*.22)),radiusError=Math.abs(arc.radius-w);
   if(radiusError>Math.max(.10,w*.18))continue;
   for(const [hinge,other,right] of [[a,b,false],[b,a,true]]){
    const dh=dist(hinge,arc.center),dj=dist(other,jamb);if(dh>tolerance||dj>tolerance)continue;
    const axis=sub(other,hinge),leaf=sub(tip,arc.center);
    if(Math.abs(dot(axis,leaf))/(w*arc.radius)>.42)continue;
    const n={x:-(b.y-a.y)/w,y:(b.x-a.x)/w};
    candidates.push({ai,gi,right,outside:dot(leaf,n)<0,score:dh+dj+radiusError});
   }
  }
 }
 const matched=new Set();
 for(const hit of candidates.sort((a,b)=>a.score-b.score)){
  if(used.has(hit.ai)||matched.has(hit.gi))continue;
  const g=gaps[hit.gi];if(!g.type){g.type='door';g.confidence='pdf-vector-arc-leaf';g.right=hit.right;g.outside=hit.outside}
  used.add(hit.ai);matched.add(hit.gi);
 }
 // Store unmatched swing symbols separately: no opening is invented or counted.
 return arcs.filter((a,i)=>!used.has(i)).map(a=>({x:a.center.x,y:a.center.y,radius:a.radius,leaf:leafFor(a,a.a)||leafFor(a,a.c)})).slice(0,40);
}
function classify(g,geometry,orientation){
 const a={x:g.x1,y:g.y1},b={x:g.x2,y:g.y2},w=g.width;if(!(w>.4))return null;
 const u={x:(b.x-a.x)/w,y:(b.y-a.y)/w},n={x:-u.y,y:u.x};
 // A door arc must follow a quarter-circle about a gap endpoint and meet a perpendicular leaf.
 for(const hinge of [a,b])for(const side of [-1,1]){
  const other=hinge===a?b:a,leaf={x:hinge.x+n.x*w*side,y:hinge.y+n.y*w*side};
  const arc=geometry.curves.some(c=>{const hits=c.filter(p=>Math.abs(dist(p,hinge)-w)<.11);return hits.length>=Math.max(5,c.length*.75)&&((dist(c[0],other)<.19&&dist(c.at(-1),leaf)<.19)||(dist(c.at(-1),other)<.19&&dist(c[0],leaf)<.19))});
  const line=geometry.lines.some(l=>(dist(l.a,hinge)<.14&&dist(l.b,leaf)<.19)||(dist(l.b,hinge)<.14&&dist(l.a,leaf)<.19));
  const door=()=>{if(orientation){orientation.right=hinge===b;orientation.outside=side<0}return 'door'};
  if(line&&arc)return door();
  if(line&&geometry.curves.length>=3){
   // Quarter circles can consist of multiple short Bézier paths.
   const hits=new Set();
   for(const c of geometry.curves)for(const p of [c[0],c.at(-1)]){
    const q=sub(p,hinge),x=dot(q,u)*(hinge===a?1:-1),y=dot(q,n)*side;
    if(x>=-.04&&y>=-.04&&Math.abs(dist(p,hinge)-w)<.105)hits.add(Math.round(Math.atan2(y,x)*4/Math.PI));
   }
   if([0,1,2,3,4].every(n=>hits.has(n)))return door();
  }
 }
 const offsets=[];
 for(const l of geometry.lines){const p=sub(l.a,a),q=sub(l.b,a),p0=dot(p,u),p1=dot(q,u),v0=dot(p,n),v1=dot(q,n);
  if(Math.abs(v0-v1)<.035&&Math.abs((v0+v1)/2)<.23&&Math.min(p0,p1)<.22&&Math.max(p0,p1)>w-.22&&Math.abs(p1-p0)<w+.30)offsets.push((v0+v1)/2)
 }
 if(offsets.some((v,i)=>offsets.slice(i+1).some(q=>Math.abs(q-v)>.03&&Math.abs(q-v)<.24)))return 'window';
 return null;
}
return {extract,detect,classify,overlap,openingLabels,dimensionScale,symbolGaps,matchDoorArcs};
});
