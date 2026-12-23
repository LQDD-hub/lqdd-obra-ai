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
 const names=new Map(Object.entries(OPS||{}).map(([k,v])=>[v,k])),lines=[],curves=[],polygons=[],stack=[];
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
    for(const s of p.segments){if(!within(s.a)||!within(s.b))continue;
     if(++count>LIMIT){limited=true;break}
     if(s.points)curves.push(s.points);else lines.push({...s,width:sw});
    }
   }
   if(fill&&state.fillDark&&state.fillAlpha>.1&&p.segments.length>=3&&p.segments.length<=4&&p.segments.every(s=>!s.points)){
    const points=[p.start,...p.segments.map(s=>s.b)];if(dist(points[0],points.at(-1))<.01)points.pop();
    if(points.length===4&&points.every(within)){if(++count>LIMIT){limited=true;break}polygons.push(points)}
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
 return {lines,curves,polygons,limited};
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
function detect(vector,geometry,raster=[]){
 const {width,height,ratio,sourceRegion}=geometry;if(!vector||!(ratio>0))return {walls:[],curves:[],lines:[]};
 const x=sourceRegion?.x||0,y=sourceRegion?.y||0,inside=p=>p.x>=x-.05&&p.y>=y-.05&&p.x<=x+width+.05&&p.y<=y+height+.05,
 metric=p=>({x:(p.x-x-width/2)*ratio,y:(p.y-y-height/2)*ratio});
 const strokes=vector.lines.filter(l=>inside(l.a)&&inside(l.b)).map(l=>({a:metric(l.a),b:metric(l.b),width:l.width*ratio}));
 const all=strokes.filter(l=>dist(l.a,l.b)>.045);
 const curves=vector.curves.filter(c=>c.every(inside)).map(c=>c.map(metric));
 const dimensions=tickDimensions(all);
 const hatch=!vector.limited&&sourceRegion&&hatchedPlan({lines:strokes,curves});
 if(hatch)return {...hatch,hatched:true,curves,lines:all,dimensions};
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
 return {walls:walls.slice(0,160),curves,lines:all,dimensions};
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
return {extract,detect,classify,overlap};
});
