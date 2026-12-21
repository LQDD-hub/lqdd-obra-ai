/* LQDD OBRA AI · Creador de planos preciso */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE='lqdd-plan-creator-v1:';
let panX=0,panY=0,pinch=null;
let root=null,projectId='',plans=[],current=null,pending=null,tool='select',scale=64,drag=null,selected=null,undoStack=[],snapEnabled=true,snapStep=.1,recognition=null,doorSliderActive=false;
const uid=()=> 'pc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const fmt=v=>num(v).toFixed(2).replace('.',',');
function doorAngle(value){const n=Number(value);return value===null||value===undefined||value===''||!Number.isFinite(n)?90:Math.max(0,Math.min(180,n))}
function doorGeometry(px,py,ux,uy,half,o){
 const dir=o.right?-1:1,side=o.outside?-1:1,radius=half*2;
 const hinge={x:px-dir*ux*half,y:py-dir*uy*half},start=Math.atan2(dir*uy,dir*ux),sweep=dir*side*doorAngle(o.swingAngle)*Math.PI/180;
 return {hinge,radius,start,sweep,leaf:{x:hinge.x+radius*Math.cos(start+sweep),y:hinge.y+radius*Math.sin(start+sweep)}}
}
// Copia editable en metros. El fondo se guarda separado del historial de deshacer.
let underlay=null,underlayId='',traceStart=null,openingImport=false;
function backgroundFile(id,blob){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('lqdd-plan-fondos-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('images');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('images',blob?'readwrite':'readonly'),store=tx.objectStore('images');
   const op=blob?store.put(blob,id):store.get(id);
   tx.oncomplete=()=>{db.close();resolve(op.result)};
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
async function loadUnderlay(){
 const ref=current.background;
 if(underlayId===ref?.id&&underlay)return;
 underlay=null;underlayId=ref?.id||'';
 if(!ref)return;
 try{
  const blob=await backgroundFile(ref.id);
  if(!blob)throw Error('missing');
  const img=await createImageBitmap(blob);
  if(current?.background?.id!==ref.id||!root){img.close();return}
  underlay=img;draw()
 }catch{if(current?.background?.id===ref.id)status('Fondo no disponible en este dispositivo. El trazado se puede editar.',true)}
}
function translatePlan(data){
 const {width,height,ratio,rooms,objects}=data,plan=fresh(data.name);
 const metric=p=>({x:(p.x-width/2)*ratio,y:(p.y-height/2)*ratio});
 let skipped=0;
 function add(points,closed,high){
  const pts=points.map(metric);
  if(closed&&pts.length)pts.push(pts[0]);
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i];
   if(Math.hypot(a.x-b.x,a.y-b.y)<.05)continue;
   if(plan.walls.some(w=>distPointSegment(a,w).d<.015&&distPointSegment(b,w).d<.015))continue;
   plan.walls.push({id:uid(),kind:'wall',x1:a.x,y1:a.y,x2:b.x,y2:b.y,height:num(high)||2.5,thickness:.15})
  }
 }
 for(const r of rooms)add(r.points,true,r.height);
 for(const o of objects)if(o.type==='wall')add(o.points,false,o.height);
 for(const o of objects.filter(o=>['door','window'].includes(o.type))){
  if(o.points.length<2){skipped++;continue}
  const a=metric(o.points[0]),b=metric(o.points.at(-1)),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const width=num(o.width)||Math.hypot(b.x-a.x,b.y-a.y),height=num(o.height)||(o.type==='door'?2.1:1.2);
  const hits=plan.walls.map(w=>({w,...distPointSegment(mid,w)})).sort((u,v)=>u.d-v.d);
  const match=hits.find(({w,d,len,t})=>d<=.32&&height<=w.height&&Math.min(t,1-t)*len+1e-6>=width/2&&
    Math.abs((b.x-a.x)*(w.x2-w.x1)+(b.y-a.y)*(w.y2-w.y1))>=.8*Math.hypot(b.x-a.x,b.y-a.y)*len&&
    !plan.openings.some(z=>z.wallId===w.id&&Math.abs(z.t-t)*len+1e-6<(z.width+width)/2));
  if(!match||width<.05){skipped++;continue}
  const {w,t}=match,back=(b.x-a.x)*(w.x2-w.x1)+(b.y-a.y)*(w.y2-w.y1)<0;
  const right=!!o.reverse!==back;
  plan.openings.push({id:uid(),type:o.type,t,width,height,wallId:w.id,right,outside:!!o.flip!==right,sill:0,...(o.type==='door'?{swingAngle:doorAngle(o.swingAngle)}:{})})
 }
 return {plan,skipped}
}
async function importDrawing(data){
 if(openingImport)return;
 const target=$('#planCreatorPanel'),mountPoint=$('#planCreatorMount');
 if(!target||!mountPoint||!(data.ratio>0))throw Error('Abre Planos y calibra la escala primero.');
 openingImport=true;
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  target.open=true;mount();
  if(pending)throw Error('Termina la pieza que estás ajustando antes de abrir otra copia.');
  const id=projectId;
  const prev=plans.find(p=>p.background?.source===data.source);
  const reopen=prev&&confirm('Ya existe una copia editable de esta página. Aceptar abre esa copia. Cancelar crea otra independiente.');
  if(current.walls.length||current.background){
   const saved=JSON.parse(localStorage.getItem(STORE+id)||'[]').find(p=>p.id===current.id);
   if(JSON.stringify(saved)!==JSON.stringify(current)){
    if(!confirm('El plano abierto tiene cambios. ¿Guardarlos antes de continuar?')||!persist())return
   }
  }
  let next,skipped=0;
  if(reopen)next=prev;
  else{
   const result=translatePlan(data);next=result.plan;skipped=result.skipped;
   const canvas=document.createElement('canvas'),k=Math.min(1,2400/Math.max(data.width,data.height));
   canvas.width=Math.max(1,Math.round(data.width*k));canvas.height=Math.max(1,Math.round(data.height*k));
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(data.base,0,0,canvas.width,canvas.height);
   const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
   if(!blob)throw Error('No se pudo preparar el fondo.');
   const ref={id:uid(),width:data.width*data.ratio,height:data.height*data.ratio,opacity:.65,source:data.source};
   await backgroundFile(ref.id,blob);next.background=ref
  }
  if(root!==mountPoint||!root.isConnected||id!==projectId||id!==window.LQDDPlanCreatorProjectId?.())return;
  const prior=current;current=next;
  if(!reopen&&!persist()){current=prior;throw Error('Sin espacio para guardar la copia.')}
  selected=null;undoStack=[];tool='select';render();fitPlan();
  $('#planViewer').hidden=true;
  target.scrollIntoView({block:'start'});
  status((reopen?'Copia abierta. ':'Copia guardada. ')+current.walls.length+' muros y '+current.openings.length+' huecos. '+(skipped?skipped+' huecos sin encajar. Colócalos manualmente. ':'')+'Revisa el trazado, los espesores y las alturas.',!!skipped)
 }finally{openingImport=false}
}
window.LQDDImportDrawing=importDrawing;
function tracePoint(p){
 const r=Math.min(.3,16/scale);let nearest=null,best=r;
 for(const w of current.walls)for(const k of [1,2]){
  const d=Math.hypot(p.x-w['x'+k],p.y-w['y'+k]);
  if(d<best){best=d;nearest={x:w['x'+k],y:w['y'+k]}}
 }
 if(snapEnabled&&nearest)return nearest;
 if(!traceStart)return snapPoint(p);
 return magnet({x1:traceStart.x,y1:traceStart.y},2,p.x,p.y)
}
function trace(p){
 const end=tracePoint(p);
 if(!traceStart){traceStart=end;draw();status('Toca el segundo extremo del muro.');return}
 if(Math.hypot(end.x-traceStart.x,end.y-traceStart.y)<.05)return status('Separa los puntos al menos 5 cm.',true);
 snapshot();
 const w={id:uid(),kind:'wall',x1:traceStart.x,y1:traceStart.y,x2:end.x,y2:end.y,thickness:num($('#pcThickness',root).value)||.15,height:2.5};
 current.walls.push(w);traceStart=null;setTool('select');selectElement('wall',w.id);status('Muro añadido. Ajusta la medida o toca Calcar muro para continuar.')
}
function backgroundPanel(){
 const ref=current.background;if(!ref)return '';
 return `<div class="pc-underlay"><label>Fondo <input aria-label="Opacidad del plano original" type="range" min="0" max="100" value="${Math.round(100*ref.opacity)}" data-pc-opacity></label><button type="button" class="small-button" data-pc-trace>Calcar muro</button><button type="button" class="small-button" data-pc-detect>Proponer muros</button><small>El fondo es una referencia. Baja a cero para ver solo las piezas editables. Guarda los cambios al terminar.</small></div>`
}
// Tramos rectos oscuros. Exigir varias filas contiguas evita buena parte de las cotas finas.
function wallRuns(pixels,width,height,ref){
 const horizontal=[],vertical=[];
 for(const flip of [false,true]){
  const list=flip?vertical:horizontal,n=flip?height:width,m=flip?width:height,unit=(flip?ref.height:ref.width)/n;
  const min=Math.max(22,Math.ceil(.65/unit));
  for(let i=0;i<m;i++){
   let start=-1,last=-1;
   for(let j=0;j<=n;j++){
    const idx=4*(flip?j*width+i:i*width+j);
    if(j<n&&pixels[idx]+pixels[idx+1]+pixels[idx+2]<375){
     if(start===-1)start=j;last=j;continue
    }
    if(start===-1||(j<n&&j-last<=2))continue;
    if(last-start+1>=min){
     const similar=list.find(r=>i-r.bottom<=2&&Math.abs(start-r.start)<6&&Math.abs(last-r.last)<6);
     if(similar)similar.bottom=i;
     else list.unshift({start,last,top:i,bottom:i})
    }
    start=-1
   }
  }
 }
 const walls=[];
 for(const [list,flip] of [[horizontal,false],[vertical,true]]){
  const u=ref.width/width,v=ref.height/height;
  for(const r of list){
   const thickness=(r.bottom-r.top+1)*(flip?u:v);
   if(r.bottom<=r.top||thickness<.035||thickness>.65)continue;
   const mid=(r.top+r.bottom+1)/2;
   walls.push({x1:(flip?mid:r.start)*u-ref.width/2,x2:(flip?mid:r.last+1)*u-ref.width/2,y1:(flip?r.start:mid)*v-ref.height/2,y2:(flip?r.last+1:mid)*v-ref.height/2,thickness:Math.max(.05,thickness)})
  }
 }
 const sorted=walls.sort((a,b)=>Math.hypot(b.x2-b.x1,b.y2-b.y1)-Math.hypot(a.x2-a.x1,a.y2-a.y1)).slice(0,100);
 for(const a of sorted)for(const b of sorted){
  if(a.x1===a.x2||b.y1===b.y2)continue;
  const tol=Math.min(.25,(a.thickness+b.thickness)*.6);
  if(b.x1<a.x1-tol||b.x1>a.x2+tol||a.y1<b.y1-tol||a.y1>b.y2+tol)continue;
  for(const k of [1,2]){
   if(Math.abs(a['x'+k]-b.x1)<=tol)a['x'+k]=b.x1;
   if(Math.abs(b['y'+k]-a.y1)<=tol)b['y'+k]=a.y1
  }
 }
 return sorted
}
function propose(){
 if(!underlay)return status('Espera a que se cargue el fondo.',true);
 const c=document.createElement('canvas'),s=Math.min(1,1400/Math.max(underlay.width,underlay.height));
 c.width=Math.round(underlay.width*s);c.height=Math.round(underlay.height*s);
 const ctx=c.getContext('2d');ctx.drawImage(underlay,0,0,c.width,c.height);
 const proposals=wallRuns(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,current.background).filter(a=>!current.walls.some(b=>
  distPointSegment({x:a.x1,y:a.y1},b).d<.1&&distPointSegment({x:a.x2,y:a.y2},b).d<.1));
 if(!proposals.length)return status('Sin tramos nuevos claros. Usa Calcar muro y marca los dos extremos.',true);
 if(!confirm('Se proponen '+proposals.length+' trazos horizontales y verticales. Pueden incluir muebles o líneas de cota. ¿Añadirlos para revisarlos? Puedes deshacerlos juntos.'))return;
 snapshot();current.walls.push(...proposals.map(w=>({...w,id:uid(),kind:'wall',height:2.5})));
 selected=null;setTool('select');renderSelection();draw();status('Revisa los muros propuestos y elimina los trazos incorrectos antes de medir. Pulsa Guardar al terminar.')
}

function fresh(name='Plano nuevo'){return{id:uid(),name,walls:[],openings:[],updatedAt:new Date().toISOString()}}
function openingType(kind){return kind==='puerta'?'door':kind==='ventana'?'window':kind}
function normalizeOpenings(plan){for(const o of plan.openings||[])o.type=openingType(o.type);return plan}
function read(){try{const x=JSON.parse(localStorage.getItem(STORE+projectId)||'[]');plans=Array.isArray(x)?x.map(normalizeOpenings):[]}catch{plans=[]}current=plans[0]||fresh()}
function persist(){try{const i=plans.findIndex(p=>p.id===current.id);if(i<0)plans.unshift(current);else plans[i]=current;localStorage.setItem(STORE+projectId,JSON.stringify(plans));status('Plano guardado en este dispositivo.');renderSaved();return true}catch{status('No se pudo guardar. Comprueba el espacio disponible.',true);return false}}
function status(t,error=false){const n=$('#pcStatus',root);if(n){n.textContent=t;n.style.color=error?'#ff9b86':''}}
function snapshot(){undoStack.push(JSON.stringify(current));if(undoStack.length>40)undoStack.shift()}
function snap(v){return snapEnabled?Math.round(v/snapStep)*snapStep:v}
function snapPoint(p){return{x:snap(p.x),y:snap(p.y)}}
function setTool(next){
 traceStart=null;tool=next;
 $$('[data-pc-tool]',root).forEach(b=>{
  const active=b.dataset.pcTool===tool;
  b.classList.toggle('active',active);
  b.setAttribute('aria-pressed',String(active));
 });
 $('[data-pc-finish]',root).disabled=!pending;
 const text=({trace:'Toca los dos extremos del muro sobre el fondo.',wall:'Arrastra los puntos o mueve la barra. Pulsa Terminar.',partition:'Arrastra los puntos o mueve la barra. Pulsa Terminar.',window:'Toca un muro para colocar una ventana.',door:'Toca un muro para colocar una puerta.',select:'Toca una pieza para moverla o elige otra herramienta.',delete:'Toca la pieza que quieras eliminar.',addpoint:'Toca un muro para dividirlo en dos.'})[tool];
 $('.plan-creator-stage-hint',root).textContent=text;
 status(text);
}
function startPiece(kind){
 const width=$('#pcCanvas',root).getBoundingClientRect().width;
 const half=Math.min(1,width*.28/scale);
 snapshot();
 const wall={id:uid(),kind,x1:-half-panX/scale,y1:-panY/scale,x2:half-panX/scale,y2:-panY/scale,thickness:Number($('#pcThickness',root).value)||.15};
 current.walls.push(wall);
 pending=wall.id;
 selectElement('wall',wall.id);
 setTool(kind);
}
function finishPiece(){
 pending=null;drag=null;
 setTool('select');renderSelection();draw();
 status('Pieza terminada. Puedes seguir ajustándola o elegir otra.');
}
function grabWall(e,p,w){
 if(!w)return;
 const hit=distPointSegment(p,w);
 const da=Math.hypot(p.x-w.x1,p.y-w.y1),db=Math.hypot(p.x-w.x2,p.y-w.y2);
 const radius=Math.min(21/scale,hit.len*.3);
 if(hit.d*scale>Math.max(23,(w.thickness||.15)*scale/2+6))return;
 const kind=Math.min(da,db)<=radius?(da<db?'start':'end'):'move';
 selectElement('wall',w.id);
 drag={kind,id:w.id,screenFrom:{x:e.clientX,y:e.clientY},original:{...w},pointer:e.pointerId};
 e.currentTarget.setPointerCapture?.(e.pointerId);
}
function geometry(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect(),dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{canvas,c,w:r.width,h:r.height}}
function canvasSize(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect();return {canvas,w:r.width,h:r.height}}
function xy(p,g){return{x:g.w/2+panX+p.x*scale,y:g.h/2+panY+p.y*scale}}
function world(e,g){const r=g.canvas.getBoundingClientRect();return{x:(e.clientX-r.left-g.w/2-panX)/scale,y:(e.clientY-r.top-g.h/2-panY)/scale}}
function distPointSegment(p,w){const dx=w.x2-w.x1,dy=w.y2-w.y1,l2=dx*dx+dy*dy;if(!l2)return{d:Infinity,t:0};const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.y-w.y1)*dy)/l2)),x=w.x1+t*dx,y=w.y1+t*dy;return{d:Math.hypot(p.x-x,p.y-y),t,len:Math.sqrt(l2)}}
function nearestWall(p){let best=null;for(const w of current.walls){const h=distPointSegment(p,w);if(!best||h.d<best.d)best={w,...h}}return best}
// Hit-test the actual drawing, including door leaf and arc, in CSS pixels.
function findOpening(p,tolerance=20,type=null){
 let best=null;
 const segment=(a,b)=>distPointSegment(p,{x1:a.x,y1:a.y,x2:b.x,y2:b.y}).d;
 for(const o of current.openings){
  if(type&&o.type!==type)continue;
  const w=current.walls.find(x=>x.id===o.wallId);
  if(!w)continue;
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);
  if(!(len>0&&o.width>0))continue;
  const ux=dx/len,uy=dy/len,cx=w.x1+dx*o.t,cy=w.y1+dy*o.t,half=o.width/2;
  const a={x:cx-ux*half,y:cy-uy*half},b={x:cx+ux*half,y:cy+uy*half};
  let distance=segment(a,b);
  if(o.type==='door'){
   const {hinge,radius,start,sweep,leaf}=doorGeometry(cx,cy,ux,uy,half,o);
   distance=Math.min(distance,segment(hinge,leaf));
   const vx=p.x-hinge.x,vy=p.y-hinge.y,turn=Math.PI*2;
   const rel=((Math.atan2(vy,vx)-start)*(sweep<0?-1:1)%turn+turn)%turn;
   if(sweep&&rel<=Math.abs(sweep)+1e-8)distance=Math.min(distance,Math.abs(Math.hypot(vx,vy)-radius));
  }else{
   for(const side of [-1,1]){
    const nx=-uy*side*4/scale,ny=ux*side*4/scale;
    distance=Math.min(distance,segment({x:a.x+nx,y:a.y+ny},{x:b.x+nx,y:b.y+ny}));
   }
  }
  const d=distance*scale,center=Math.hypot(p.x-cx,p.y-cy);
  if(d<=tolerance&&(!best||d<best.d-1e-8||(Math.abs(d-best.d)<1e-8&&center<best.center)))best={o,w,d,len,center};
 }
 return best;
}
function grabOpening(e,o){
 selectElement('opening',o.id);
 drag={kind:'opening',id:o.id,pointer:e.pointerId,screenFrom:{x:e.clientX,y:e.clientY},originalT:o.t};
 e.currentTarget.setPointerCapture?.(e.pointerId);
}
function openingDragT(o,w,origin,dx,dy){
 const x=w.x2-w.x1,y=w.y2-w.y1,len=Math.hypot(x,y);
 if(!len)return o.t;
 const edge=Math.min(.5,o.width/(2*len));
 const offset=origin*len+(dx*x+dy*y)/len/scale;
 return Math.max(edge,Math.min(1-edge,Math.round(offset/.01)*.01/len));
}
// Planar graph of wall axes. Split T junctions and crossings before walking faces.
function enclosures(walls){
 const vertices=new Map(),seen=new Set(),rooms=[];
 function node(x,y){
  const key=Math.round(x*1000)+','+Math.round(y*1000);
  if(!vertices.has(key))vertices.set(key,{x,y,key,links:[]});
  return vertices.get(key)
 }
 for(const w of walls){
  const dx=w.x2-w.x1,dy=w.y2-w.y1,ts=[0,1];
  for(const z of walls){
   const u=z.x2-z.x1,v=z.y2-z.y1,den=dx*v-dy*u;
   if(Math.abs(den)<1e-9)continue;
   const a=z.x1-w.x1,b=z.y1-w.y1,t=(a*v-b*u)/den,s=(a*dy-b*dx)/den;
   if(t>0&&t<1&&s>=-1e-7&&s<=1.0000001)ts.push(t);
  }
  let prev;
  for(const t of ts.sort((a,b)=>a-b)){
   const n=node(w.x1+dx*t,w.y1+dy*t);
   if(prev&&prev!==n&&!prev.links.some(e=>e.to===n)){
    prev.links.push({to:n,id:w.id});n.links.push({to:prev,id:w.id})
   }
   prev=n
  }
 }
 for(const n of vertices.values())n.links.sort((a,b)=>Math.atan2(a.to.y-n.y,a.to.x-n.x)-Math.atan2(b.to.y-n.y,b.to.x-n.x));
 for(const origin of vertices.values())for(const first of origin.links){
  let a=origin,edge=first,sum=0,perimeter=0;
  const ids=[],points=[];
  while(!seen.has(edge)){
   seen.add(edge);
   const b=edge.to;
   points.push({x:a.x,y:a.y});ids.push(edge.id);
   sum+=a.x*b.y-b.x*a.y;perimeter+=Math.hypot(a.x-b.x,a.y-b.y);
   edge=b.links[(b.links.findIndex(e=>e.to===a)+b.links.length-1)%b.links.length];a=b;
  }
  if(sum>.002&&edge===first)rooms.push({area:sum/2,perimeter,points,key:ids.sort().join('_')})
 }
 return rooms
}
function magnet(w,k,x,y){
 if(!snapEnabled)return{x,y};
 const ax=w['x'+(3-k)],ay=w['y'+(3-k)],r=Math.min(.25,15/scale);
 let best=r,point;
 for(const z of current.walls)if(z!==w)for(const i of [1,2]){
  const d=Math.hypot(z['x'+i]-x,z['y'+i]-y);
  if(d<best){point={x:z['x'+i],y:z['y'+i]};best=d}
 }
 if(point)return point;
 for(const z of current.walls)if(z!==w){
  const {d,t}=distPointSegment({x,y},z);
  if(d<best){point={x:z.x1+t*(z.x2-z.x1),y:z.y1+t*(z.y2-z.y1)};best=d}
 }
 if(point)return point;
 const angle=Math.atan2(y-ay,x-ax),a=Math.round(angle*4/Math.PI)*Math.PI/4;
 if(Math.abs(a-angle)<Math.PI/36){
  const len=snap(Math.hypot(y-ay,x-ax));return{x:ax+len*Math.cos(a),y:ay+len*Math.sin(a)}
 }
 return {x:snap(x),y:snap(y)}
}
function planRooms(){
 const el=$('#pcAreas',root);if(!el)return;
 const rooms=enclosures(current.walls);
 el.textContent=rooms.length?rooms.length+' estancia(s) · '+fmt(rooms.reduce((s,r)=>s+r.area,0))+' m² entre ejes · '+rooms.map((r,i)=>'E'+(i+1)+' · '+fmt(r.area)+' m² / '+fmt(r.perimeter)+' m').join(' · '):'Cierra el contorno uniendo los extremos para medir el suelo.';
}
function printPlan(){
 if(!current.walls.length)return status('Añade muros antes de imprimir.',true);
 const page=window.open('','_blank');if(!page)return status('Permite ventanas emergentes para imprimir.',true);
 const old=[scale,panX,panY,selected];selected=null;fitPlan();
 const canvas=$('#pcCanvas',root),c=canvas.getContext('2d'),g=canvasSize();
 c.textAlign='center';c.font='bold 12px sans-serif';c.lineWidth=4;c.strokeStyle='#fff';c.fillStyle='#15364b';
 current.walls.forEach((w,i)=>{
  const p=xy({x:(w.x1+w.x2)/2,y:(w.y1+w.y2)/2},g);
  const label=(i+1)+' · '+fmt(Math.hypot(w.x2-w.x1,w.y2-w.y1))+' m';
  c.strokeText(label,p.x,p.y-9);c.fillText(label,p.x,p.y-9)
 });
 const src=canvas.toDataURL();[scale,panX,panY,selected]=old;draw();
 const doc=page.document;doc.title=current.name;
 doc.body.innerHTML='<style>body{font:14px system-ui;color:#12344b}img{width:100%;max-height:58vh;object-fit:contain}li{padding:4px}button{padding:12px}@media print{button{display:none}}</style><button>Imprimir / Guardar PDF</button><h1>'+safe(current.name)+'</h1><p>Cotas en metros entre ejes · Sin escala de impresión</p><img src="'+src+'"><ol>'+current.walls.map(w=>'<li>'+fmt(Math.hypot(w.x2-w.x1,w.y2-w.y1))+' m · Alto '+fmt(w.height||2.5)+' m · Espesor '+fmt(w.thickness||.15)+' m '+current.openings.filter(o=>o.wallId===w.id).map(o=>(o.type==='door'?'Puerta':'Ventana')+' '+fmt(o.width)+' × '+fmt(o.height||(o.type==='door'?2.1:1.2))).join(' · ')+'</li>').join('')+'</ol><p>'+safe($('#pcAreas',root).textContent)+'</p>';
 doc.querySelector('button').onclick=()=>page.print()
}
function draw(){
 if(!root||!$('#pcCanvas',root))return;if(!drag)planRooms();const g=geometry(),c=g.c;c.fillStyle='#f5f7fa';c.fillRect(0,0,g.w,g.h);
 c.strokeStyle='#e2e8f0';c.lineWidth=1;const step=scale;
 for(let x=(g.w/2+panX)%step;x<g.w;x+=step){c.beginPath();c.moveTo(x,0);c.lineTo(x,g.h);c.stroke()}
 for(let y=(g.h/2+panY)%step;y<g.h;y+=step){c.beginPath();c.moveTo(0,y);c.lineTo(g.w,y);c.stroke()}
 c.fillStyle='#64748b';c.font='10px sans-serif';c.fillText('Cuadrícula · '+(snapEnabled?fmt(snapStep)+' m de ajuste':'ajuste libre'),10,g.h-12);
 if(current.background&&underlay&&underlayId===current.background.id){
  const ref=current.background,p=xy({x:-ref.width/2,y:-ref.height/2},g);
  c.save();c.globalAlpha=ref.opacity;c.drawImage(underlay,p.x,p.y,ref.width*scale,ref.height*scale);c.restore()
 }
 if(traceStart){const p=xy(traceStart,g);c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.fillStyle='#ed6600';c.fill()}
 (current.walls||[]).forEach(w=>{
  const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const gaps=(current.openings||[]).filter(o=>o.wallId===w.id).map(o=>({a:Math.max(0,o.t-o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),b:Math.min(1,o.t+o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),o})).sort((x,y)=>x.a-y.a);
  c.lineCap='square';c.strokeStyle=selected?.id===w.id&&selected.kind==='wall'?'#d97706':'#334155';c.lineWidth=Math.max(5,(w.thickness||.15)*scale);
  let cursor=0;for(const gap of gaps){if(gap.a>cursor){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(a.x+dx*gap.a,a.y+dy*gap.a);c.stroke()}cursor=Math.max(cursor,gap.b)}
  if(cursor<1){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(b.x,b.y);c.stroke()}
  gaps.forEach(gap=>{const t=gap.o.t,px=a.x+dx*t,py=a.y+dy*t,nx=-uy,ny=ux,half=gap.o.width*scale/2;c.strokeStyle=selected?.id===gap.o.id?'#0c9d82':gap.o.type==='window'?'#0284c7':'#d97706';c.lineWidth=selected?.id===gap.o.id?4:2.5;
   if(gap.o.type==='window'){c.beginPath();c.moveTo(px+nx*4-ux*half,py+ny*4-uy*half);c.lineTo(px+nx*4+ux*half,py+ny*4+uy*half);c.moveTo(px-nx*4-ux*half,py-ny*4-uy*half);c.lineTo(px-nx*4+ux*half,py-ny*4+uy*half);c.stroke()}
   else{
    const {hinge,radius,start,sweep,leaf}=doorGeometry(px,py,ux,uy,half,gap.o);
    c.beginPath();c.moveTo(hinge.x,hinge.y);c.lineTo(leaf.x,leaf.y);c.stroke();
    if(radius>0&&sweep!==0){c.beginPath();c.arc(hinge.x,hinge.y,radius,start,start+sweep,sweep<0);c.stroke()}
   }
  });
 });
 if(selected?.kind==='wall'){const w=current.walls.find(x=>x.id===selected.id);if(w){const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g);[a,b].forEach(p=>{c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.fillStyle='#f59e0b';c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke()})}}
 updateDimensionStrip();
}
function selectedDimension(){
 if(!selected)return null;
 const o=current.openings.find(x=>x.id===selected.id),w=current.walls.find(x=>x.id===(o?.wallId||selected.id));
 if(!w)return null;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),t=o?.t??.5;
 const delta=drag?.original?len-Math.hypot(drag.original.x2-drag.original.x1,drag.original.y2-drag.original.y1):0;
 return {opening:o||null,door:o?.type==='door'?o:null,
  label:o?(o.type==='door'?'Puerta':'Ventana')+' · '+fmt(o.width)+' m · eje '+fmt(t*len)+' m':(w.kind==='partition'?'Tabique':'Muro')+' · '+fmt(len)+' m'+(Math.abs(delta)>.004?' ('+(delta>0?'+':'')+fmt(delta)+' m)':'')};
}
function pieceOptions(){
 const counts={door:0,window:0,wall:0,partition:0};
 return [...current.openings.map(o=>({value:'opening:'+o.id,label:(o.type==='door'?'Puerta ':'Ventana ')+(++counts[o.type])+' · '+fmt(o.width)+' m'})),...current.walls.map(w=>{
  const kind=w.kind==='partition'?'partition':'wall';return {value:'wall:'+w.id,label:(kind==='partition'?'Tabique ':'Muro ')+(++counts[kind])+' · '+fmt(Math.hypot(w.x2-w.x1,w.y2-w.y1))+' m'}
 })];
}
function choosePiece(value){
 const split=value.indexOf(':'),kind=value.slice(0,split),id=value.slice(split+1);
 if(!(kind==='opening'?current.openings:kind==='wall'?current.walls:[]).some(x=>x.id===id))return;
 pending=null;drag=null;setTool('select');selectElement(kind,id);
}
function updatePieceSelect(){
 const select=$('#pcElementSelect',root);if(!select)return;
 const options=pieceOptions(),key=JSON.stringify(options);
 if(select.dataset.options!==key){
  select.replaceChildren(new Option('Elegir puerta, ventana o muro…',''),...options.map(o=>new Option(o.label,o.value)));
  select.dataset.options=key;
 }
 select.value=selected?selected.kind+':'+selected.id:'';
}
function updateDimensionStrip(){
 const dim=selectedDimension(),label=$('#pcDimensionValue',root),quick=$('#pcDoorQuick',root);
 updatePieceSelect();
 if(label){label.textContent=dim?.label||'Toca una pieza o elígela en la lista';label.title=label.textContent}
 if(!quick)return;
 const o=dim?.opening,door=dim?.door;
 quick.hidden=!o;if(!o)return;
 const input=$('#pcQuickWidth',root),key=o.id+':'+o.width;
 if(input.dataset.piece!==key){input.value=o.width;input.dataset.piece=key;$('#pcQuickFeedback',root).hidden=true}
 $('#pcDoorControls',root).hidden=!door;
 if(!door)return;
 const angle=doorAngle(door.swingAngle);
 $('#pcQuickHinge',root).textContent=door.right?'Bisagra: derecha':'Bisagra: izquierda';
 $('#pcQuickSide',root).textContent=door.outside?'Apertura: exterior':'Apertura: interior';
 $('#pcQuickAngle',root).value=angle;$('#pcQuickDegrees',root).textContent=angle+'°';
}
function widthError(o,width){
 if(!Number.isFinite(width)||width<=0)return 'Introduce una anchura mayor que cero.';
 const w=current.walls.find(x=>x.id===o.wallId);
 if(!w||!fits({...o,width},Math.hypot(w.x2-w.x1,w.y2-w.y1)))return 'La anchura no cabe en este punto o se solapa con otro hueco. Mueve la pieza o reduce la anchura.';
 return '';
}
function applyQuickWidth(){
 const o=selectedDimension()?.opening;if(!o)return;
 const width=Number($('#pcQuickWidth',root).value),feedback=$('#pcQuickFeedback',root),error=widthError(o,width);
 if(error){feedback.textContent=error;feedback.hidden=false;return}
 if(width!==o.width){snapshot();o.width=width;renderSelection();draw()}
 feedback.hidden=true;status('Anchura actualizada. Pulsa Guardar.');
}
function toggleDoorQuick(key){
 const door=selectedDimension()?.door;if(!door)return;
 snapshot();door[key]=!door[key];renderSelection();draw();status('Puerta ajustada. Pulsa Guardar.')
}
function quickDoorAngle(value){
 const door=selectedDimension()?.door;if(!door)return;
 if(!doorSliderActive){snapshot();doorSliderActive=true}
 door.swingAngle=doorAngle(value);
 const field=$('#pcDoorAngle',root);if(field)field.value=door.swingAngle;
 draw()
}
function finishDoorAngle(){
 if(!doorSliderActive)return;doorSliderActive=false;renderSelection();draw();status('Apertura ajustada. Pulsa Guardar.')
}
function fits(o,len){
 return o.width>0&&Math.min(o.t,1-o.t)*len+1e-7>=o.width/2&&!current.openings.some(b=>b.wallId===o.wallId&&b.id!==o.id&&Math.abs(b.t-o.t)*len+1e-7<(b.width+o.width)/2)
}
function wallFits(w,len,height=w.height||2.5){
 return current.openings.filter(o=>o.wallId===w.id).every(o=>fits(o,len)&&(o.height||(o.type==='door'?2.1:1.2))+(o.sill||0)<=height+1e-7);
}
function selectElement(kind,id){selected={kind,id};renderSelection();draw()}
function renderSelection(){
 const box=$('#pcSelection',root);if(!box)return;
 if(!selected){box.innerHTML='<p class="field-help">Selecciona un muro, tabique, puerta o ventana para editar sus medidas y posición.</p>';return}
 if(selected.kind==='wall'){
  const w=current.walls.find(x=>x.id===selected.id);if(!w){selected=null;return renderSelection()}
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy),angle=((Math.atan2(dy,dx)*180/Math.PI)%360+360)%360;
  box.innerHTML='<div class="pc-selection-title"><strong>'+(w.kind==='partition'?'Tabique seleccionado':'Muro seleccionado')+'</strong><button type="button" data-pc-delete-selected>Eliminar</button></div><div class="pc-fields"><label>Longitud (m)<input id="pcLength" type="number" min=".05" step=".01" value="'+fmt(len).replace(',','.')+'"></label><label>Altura (m)<input id="pcWallHeight" type="number" step=".01" min=".01" value="'+(w.height||2.5)+'"></label><label>Grosor (m)<input id="pcSelectedThickness" type="number" min=".05" max="1" step=".01" value="'+num(w.thickness,.15)+'"></label><label>Ángulo (°)<input id="pcAngle" type="number" step="1" value="'+angle.toFixed(1)+'"></label><label>Posición X inicial (m)<input id="pcX1" type="number" step=".01" value="'+fmt(w.x1).replace(',','.')+'"></label><label>Posición Y inicial (m)<input id="pcY1" type="number" step=".01" value="'+fmt(w.y1).replace(',','.')+'"></label></div><button type="button" class="small-button" data-pc-apply-wall>Aplicar medidas</button><p class="field-help">También puedes arrastrar el muro entero o cualquiera de sus dos puntos naranjas.</p>';
 }else{
  const o=current.openings.find(x=>x.id===selected.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w){selected=null;return renderSelection()}
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);
  box.innerHTML='<div class="pc-selection-title"><strong>'+(o.type==='window'?'Ventana seleccionada':'Puerta seleccionada')+'</strong><button type="button" data-pc-delete-selected>Eliminar</button></div><div class="pc-fields"><label>Anchura (m)<input id="pcOpeningSelectedWidth" type="number" min=".01" step=".01" value="'+num(o.width,1.2)+'"></label><label>Altura (m)<input type="number" id="pcOH" step=".01" value="'+(o.height||(o.type==='door'?2.1:1.2))+'"></label>'+(o.type==='door'?'<label>Bisagra<select id="pcHinge"><option>Izquierda</option><option '+(o.right?'selected':'')+'>Derecha</option></select></label><label>Sentido de apertura<select id="pcSide"><option>Interior</option><option '+(o.outside?'selected':'')+'>Exterior</option></select></label><label>Ángulo de apertura (°)<input id="pcDoorAngle" type="number" min="0" max="180" step="1" value="'+doorAngle(o.swingAngle)+'"></label>':'<label>Alféizar (m)<input type="number" id="pcSill" step=".01" value="'+(o.sill||0)+'"></label>')+'<label>Eje desde inicio del muro (m)<input id="pcOpeningOffset" type="number" min="0" max="'+len.toFixed(2)+'" step=".01" value="'+(o.t*len).toFixed(2)+'"></label></div><button type="button" class="small-button" data-pc-apply-opening>Aplicar medidas</button><p class="field-help">Arrastra la puerta o ventana sobre el muro para cambiar su posición.</p>';
 }
}

function twoFingers(e){
 if(e.touches.length!==2){pinch=null;return}
 e.preventDefault();drag=null;
 const [a,b]=e.touches,r=e.currentTarget.getBoundingClientRect();
 const x=(a.clientX+b.clientX-r.left-r.right)/2,y=(a.clientY+b.clientY-r.top-r.bottom)/2;
 const distance=Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
 if(!pinch){pinch={x:(x-panX)/scale,y:(y-panY)/scale,ratio:scale/distance};return}
 scale=Math.min(300,Math.max(6,pinch.ratio*distance));
 panX=x-pinch.x*scale;panY=y-pinch.y*scale;draw();
}
function fitPlan(){
 const points=current.walls.flatMap(w=>[[w.x1,w.y1],[w.x2,w.y2]]);
 if(current.background){const {width,height}=current.background;points.push([-width/2,-height/2],[width/2,height/2])}
 if(!points.length){panX=panY=0;scale=64;draw();return}
 const {w,h}=canvasSize(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 scale=Math.max(1,Math.min(100,(w-54)/Math.max(.1,right-left),(h-80)/Math.max(.1,bottom-top)));
 panX=-(left+right)*scale/2;panY=-(top+bottom)*scale/2;draw()
}
function onDown(e){
 if(drag||e.isPrimary===false||(e.button!==undefined&&e.button!==0))return;
 const p=world(e,canvasSize());
 if(pending){
  const opening=findOpening(p);
  if(opening){
   if(opening.o.id!==pending)finishPiece();
   grabOpening(e,opening.o);return;
  }
  if(selected?.kind==='wall')grabWall(e,p,current.walls.find(w=>w.id===pending));
  return;
 }
 if(tool==='trace')return trace(p);
 if(tool==='addpoint'){const hit=nearestWall(p);if(!hit||hit.d>.32){status('Toca cerca de un muro para añadir un punto.',true);return}const w=hit.w,t=hit.t,len=hit.len; if(t<.08||t>.92){status('El punto debe quedar dentro del muro, no en sus extremos.',true);return}const blocked=(current.openings||[]).some(o=>o.wallId===w.id&&Math.abs(o.t-t)*len<(o.width/2+.08));if(blocked){status('No se puede añadir un punto encima de una puerta o ventana.',true);return}snapshot();const oldId=w.id,second={...w,id:uid(),x1:w.x1+(w.x2-w.x1)*t,y1:w.y1+(w.y2-w.y1)*t,x2:w.x2,y2:w.y2};w.x2=second.x1;w.y2=second.y1;current.walls.push(second);(current.openings||[]).filter(o=>o.wallId===oldId).forEach(o=>{if(o.t>t){o.wallId=second.id;o.t=(o.t-t)/(1-t)}else{o.t=o.t/t}});selectElement('wall',w.id);setTool('select');status('Punto añadido. Ahora puedes arrastrar el nuevo extremo para cambiar la dirección del muro.');return}
 if(tool==='select'){
  const opening=findOpening(p);
  if(opening){grabOpening(e,opening.o);return}
  const hit=nearestWall(p);
  if(hit&&hit.d*scale<=Math.max(23,(hit.w.thickness||.15)*scale/2+6)){grabWall(e,p,hit.w);return}





  selected=null;renderSelection();draw();status('Toca un muro, puerta o ventana para seleccionarlo.');return
 }
 if(tool==='window'||tool==='door'){const existing=findOpening(p,10,tool);if(existing){setTool('select');grabOpening(e,existing.o);return}}
 const hit=nearestWall(p);
 if(!hit||hit.d>.28){status('Toca directamente sobre un muro para colocar el hueco.',true);return}
 if(tool==='window'||tool==='door'){
  if(hit.len<.25){status('El muro es demasiado corto.',true);return}
  const width=Math.min(Number($('#pcOpeningWidth',root).value)||(tool==='door'?.82:1.2),hit.len),edge=width/(2*hit.len);
  snapshot();const o={id:uid(),type:tool,wallId:hit.w.id,t:Math.max(edge,Math.min(1-edge,hit.t)),width,...(tool==='door'?{swingAngle:90}:{})};
  if(!fits(o,hit.len)||(hit.w.height||2.5)<(tool==='door'?2.1:1.2)){undoStack.pop();status('El hueco no cabe o se solapa con otro.',true);return}
  current.openings.push(o);pending=o.id;selectElement('opening',o.id);setTool(tool);
  $('.plan-creator-stage-hint',root).textContent='Desliza el hueco por el muro y pulsa Terminar.';return
 }
 if(tool==='delete'){
  const opening=findOpening(p,10);if(opening){snapshot();current.openings=current.openings.filter(o=>o.id!==opening.o.id);selected=null;renderSelection();draw();status('Hueco eliminado. Pulsa Guardar.');return}
  if(hit&&hit.d<.3){snapshot();current.walls=current.walls.filter(w=>w.id!==hit.w.id);current.openings=current.openings.filter(o=>o.wallId!==hit.w.id);selected=null;renderSelection();draw();status('Muro eliminado. Pulsa Guardar.')}
 }
}
function onMove(e){
 if(!drag||drag.pointer!==e.pointerId)return;
 const sx=e.clientX-drag.screenFrom.x,sy=e.clientY-drag.screenFrom.y;
 if(drag.kind==='opening'){
  const o=current.openings.find(x=>x.id===drag.id),w=o&&current.walls.find(x=>x.id===o.wallId);
  if(!w)return;
  if(!drag.moved&&Math.hypot(sx,sy)<2)return;
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),t=openingDragT(o,w,drag.originalT,sx,sy);
  if(t===o.t||!fits({...o,t},len))return;
  if(!drag.moved){if(!pending)snapshot();drag.moved=true}
  o.t=t;draw();return;
 }
 const w=current.walls.find(x=>x.id===drag.id);if(!w)return;
 const dx=sx/scale,dy=sy/scale,a=drag.original;
 if(!drag.moved){
  if(Math.hypot(dx,dy)*scale<2)return;
  if(!pending)snapshot();
  drag.moved=true;
 }
 if(drag.kind==='move'){
  const x=snap(dx),y=snap(dy);
  Object.assign(w,{x1:a.x1+x,y1:a.y1+y,x2:a.x2+x,y2:a.y2+y});
 }else{
  const k=drag.kind==='start'?1:2;
  const {x,y}=magnet(w,k,a['x'+k]+dx,a['y'+k]+dy);
  if(Math.hypot(x-w['x'+(3-k)],y-w['y'+(3-k)])<.05)return;
  if(!wallFits(w,Math.hypot(x-w['x'+(3-k)],y-w['y'+(3-k)])))return;w['x'+k]=x;w['y'+k]=y;
 }
 draw();
}
function onUp(e){
 if(!drag||drag.pointer!==e.pointerId)return;
 drag=null;renderSelection();draw();
 status(pending?'Ajusta la misma pieza o pulsa Terminar.':'Elemento actualizado. Pulsa Guardar para conservarlo.');
}














function applyWall(){
 const w=current.walls.find(x=>x.id===selected?.id);if(!w)return;
 const length=Math.max(.05,num($('#pcLength',root).value,.05)),thickness=Math.max(.05,num($('#pcSelectedThickness',root).value,.15)),angle=num($('#pcAngle',root).value,0)*Math.PI/180,x1=num($('#pcX1',root).value,w.x1),y1=num($('#pcY1',root).value,w.y1);
 const height=num($('#pcWallHeight',root).value);
 if(height<=0||!wallFits(w,length,height)){status('Revisa el alto y el espacio para los huecos.',true);return}
 snapshot();w.height=height;w.x1=x1;w.y1=y1;w.x2=x1+Math.cos(angle)*length;w.y2=y1+Math.sin(angle)*length;w.thickness=thickness;renderSelection();draw();status('Medidas exactas aplicadas. Pulsa Guardar.')
}
function applyOpening(){
 const o=current.openings.find(x=>x.id===selected?.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w)return;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),value=id=>num($('#pc'+id,root)?.value);
 const next={...o,width:value('OpeningSelectedWidth'),height:value('OH'),sill:value('Sill'),t:value('OpeningOffset')/len,right:$('#pcHinge',root)?.selectedIndex===1,outside:$('#pcSide',root)?.selectedIndex===1};
 if(o.type==='door'){const field=$('#pcDoorAngle',root);if(!field||field.value===''||!field.checkValidity())return status('Elige un ángulo de apertura entre 0° y 180°.',true);next.swingAngle=doorAngle(field.value)}
 if(!fits(next,len)||next.height<=0||next.sill<0||next.sill+next.height>(w.height||2.5)+1e-7){status('El hueco no cabe. Revisa las medidas, el eje o los otros huecos.',true);return}
 snapshot();Object.assign(o,next);renderSelection();draw();status('Medidas aplicadas. Pulsa Guardar.')
}
function voiceStatus(message,error=false){
 status(message,error);const n=$('#pcVoiceResult',root);if(n){n.textContent=message;n.hidden=false;n.style.color=error?'#ffb19a':''}
}
function applyVoiceCommands(){
 const input=$('#pcVoiceText',root),result=window.LQDDPlanVoice?.parse(input?.value||'');
 if(!result){voiceStatus('No se ha cargado el intérprete de voz. Recarga la aplicación.',true);return}
 if(result.errors.length){voiceStatus(result.errors[0],true);return}
 if(result.commands.some(command=>command.type==='rectangle')&&current.walls.length){voiceStatus('El rectángulo inicial se dibuja en un plano vacío. Guarda o crea un plano nuevo antes de empezar otro rectángulo.',true);return}
 if(result.commands.some(command=>command.type==='opening')&&!current.walls.length&&!result.commands.some(command=>command.type==='rectangle'||command.type==='segment')){voiceStatus('He reconocido la puerta o ventana, pero falta la longitud del muro donde quieres colocarla. Dicta primero el muro y después el hueco.',true);return}
 const first=!current.walls.length&&!current.background;
 snapshot();let x=0,y=0,heading=0,lastWall=null,created=0,skipped=0;
 if(current.walls.length){const last=current.walls[current.walls.length-1];x=last.x2;y=last.y2;heading=Math.atan2(last.y2-last.y1,last.x2-last.x1)*180/Math.PI;lastWall=last}
 for(const command of result.commands){
  if(command.type==='rectangle'){
   const w=command.width,h=command.height,thickness=num($('#pcThickness',root)?.value,.15);
   const coords=[[0,0,w,0],[w,0,w,h],[w,h,0,h],[0,h,0,0]];
   coords.forEach(([x1,y1,x2,y2])=>{const wall={id:uid(),kind:'wall',x1,y1,x2,y2,thickness};current.walls.push(wall);lastWall=wall;selected={kind:'wall',id:wall.id};created++});
   x=0;y=0;heading=-90;
  }else if(command.type==='segment'){
   if(!(command.length>0)){skipped++;continue}
   const angle=(command.angle===null?heading:command.angle)*Math.PI/180;
   const wall={id:uid(),kind:command.kind,x1:x,y1:y,x2:x+Math.cos(angle)*command.length,y2:y+Math.sin(angle)*command.length,thickness:num($('#pcThickness',root)?.value,.15)};
   current.walls.push(wall);lastWall=wall;selected={kind:'wall',id:wall.id};x=wall.x2;y=wall.y2;heading=command.angle===null?heading:command.angle;created++;
  }else if(command.type==='opening'){
   if(!lastWall){skipped++;continue}
   const length=Math.hypot(lastWall.x2-lastWall.x1,lastWall.y2-lastWall.y1),width=command.width;
   if(!(width>0&&width<=length)){skipped++;continue}
   const offset=command.offset===null?length/2:command.offset;
   const type=openingType(command.kind),opening={id:uid(),type,wallId:lastWall.id,t:offset/length,width,...(type==='door'?{swingAngle:90}:{})};
   if(!fits(opening,length)){skipped++;continue}current.openings.push(opening);selected={kind:'opening',id:opening.id};created++;
  }
 }
 if(!created){undoStack.pop();voiceStatus('No se ha podido crear ningún elemento. Revisa las medidas.',true);return}
 pending=null;drag=null;setTool('select');renderSelection();if(first)fitPlan();else draw();voiceStatus('Dictado aplicado: '+created+' elemento(s) creado(s). '+(skipped?skipped+' elemento(s) no cabían o tenían medidas no válidas. Revisa las dimensiones. ':'')+'Pulsa Guardar.',!!skipped);
}
function startVoice(){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){status('El dictado por voz no está disponible en este navegador. Usa Chrome actualizado o escribe las instrucciones.',true);return}
 if(recognition){recognition.stop();recognition=null}
 recognition=new Speech();recognition.lang='es-ES';recognition.continuous=true;recognition.interimResults=true;
 const input=$('#pcVoiceText',root);let finalText=input.value.trim();
 recognition.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const transcript=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=(finalText?' ':'')+transcript;else interim+=transcript}input.value=(finalText+(interim?' '+interim:'')).trim()};
 recognition.onerror=e=>status('No se ha podido escuchar: '+(e.error||'error de micrófono')+'. Comprueba el permiso del micrófono.',true);
 recognition.onend=()=>{if(root)status('Dictado terminado. Revisa el texto y pulsa «Dibujar lo dictado».')};
 try{recognition.start();status('Te escucho. Dicta las medidas en español. Pulsa «Parar» al terminar.')}catch{status('No se ha podido iniciar el micrófono. Comprueba sus permisos.',true)}
}
async function addPhotos(files){
 const chosen=[...files].filter(f=>f.type.startsWith('image/')).slice(0,Math.max(0,2-(current.photos||[]).length));
 if(!chosen.length){status('Puedes guardar un máximo de dos fotos de referencia por plano.',true);return}
 for(const file of chosen){
  try{
   const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
   const data=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{const ratio=Math.min(1,1100/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*ratio);canvas.height=Math.round(image.height*ratio);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.58))};image.onerror=reject;image.src=url});
   current.photos=current.photos||[];current.photos.push({id:uid(),name:file.name.slice(0,70),data:data});
  }catch{status('No se ha podido cargar una de las fotografías.',true)}
 }
 renderPhotos();persist();status('Fotografía guardada como referencia del plano. Las medidas deben confirmarse en obra.');
}
function renderPhotos(){
 const box=$('#pcPhotos',root);if(!box)return;
 const photos=current.photos||[];
 box.innerHTML=photos.length?photos.map(p=>'<figure class="pc-photo-card"><img src="'+p.data+'" alt="'+safe(p.name)+'"><figcaption>'+safe(p.name)+'</figcaption><button type="button" data-pc-photo-delete="'+p.id+'">Quitar</button></figure>').join(''):'<p class="field-help">Todavía no hay fotografías adjuntas.</p>';
}
function renderSaved(){const el=$('#pcSaved',root);if(!el)return;el.innerHTML=plans.length?plans.map(p=>'<div class="plan-creator-saved-item"><span>'+safe(p.name)+'<small>'+p.walls.length+' muros · '+p.openings.length+' huecos</small></span><button type="button" data-pc-open="'+p.id+'">Abrir</button><button type="button" data-pc-delete="'+p.id+'">Borrar</button></div>').join(''):'<p class="field-help">Todavía no hay planos guardados.</p>'}
function render(){
 if(!root)return;
 normalizeOpenings(current);
 root.innerHTML='<div class="plan-creator pc-mobile-workspace"><div class="pc-plan-head"><label>Plano<input id="pcName" maxlength="70" value="'+safe(current.name)+'" placeholder="Nombre del plano"></label><button type="button" class="small-button" data-pc-save>Guardar</button></div>'+backgroundPanel()+'<div class="plan-dimension-strip" id="pcDimensionBar"><label for="pcElementSelect">Pieza</label><select id="pcElementSelect" aria-label="Seleccionar pieza editable"></select><span>Cota</span><strong id="pcDimensionValue">Selecciona una pieza</strong></div><div id="pcDoorQuick" class="plan-door-quick" hidden><div class="pc-quick-width"><label for="pcQuickWidth">Anchura (m)</label><input id="pcQuickWidth" type="number" step=".01" min=".01" inputmode="decimal"><button type="button" class="small-button" id="pcApplyQuickWidth">Aplicar</button></div><p id="pcQuickFeedback" role="status" hidden></p><div id="pcDoorControls"><div class="plan-door-buttons"><button type="button" class="small-button" id="pcQuickHinge">Bisagra: izquierda</button><button type="button" class="small-button" id="pcQuickSide">Apertura: interior</button></div><label class="plan-angle-control">Apertura <input type="range" id="pcQuickAngle" min="0" max="180" step="1" value="90" aria-label="Ángulo de apertura"><output id="pcQuickDegrees">90°</output></label></div></div><div class="plan-creator-stage pc-plan-stage"><canvas id="pcCanvas" class="plan-creator-canvas" aria-label="Lienzo para dibujar y editar el plano"></canvas><span class="plan-creator-stage-hint">Dibuja con el dedo · Selecciona para mover y ajustar</span></div><div class="pc-tool-dock"><div class="pc-main-tools"><button type="button" class="plan-creator-tool" data-pc-tool="wall"><span>━</span>Muro</button><button type="button" class="plan-creator-tool" data-pc-tool="partition"><span>┄</span>Tabique</button><button type="button" class="plan-creator-tool" data-pc-tool="window"><span>▥</span>Ventana</button><button type="button" class="plan-creator-tool" data-pc-tool="door"><span>◩</span>Puerta</button><button type="button" class="plan-creator-tool" data-pc-tool="select"><span>⌖</span>Mover</button><button type="button" class="plan-creator-tool" data-pc-tool="delete"><span>⌫</span>Borrar</button></div><div class="pc-view-tools"><button type="button" class="small-button" data-pc-undo>↶ Deshacer</button><button type="button" class="small-button" data-pc-fit>Ajustar</button><button type="button" class="small-button" data-pc-full>Pantalla completa</button><button type="button" class="small-button" data-pc-zoom="in">＋ Ampliar</button><button type="button" class="small-button" data-pc-zoom="out">− Reducir</button></div><div class="pc-session-tools"><button type="button" class="small-button" data-pc-tool="addpoint">＋ Añadir punto</button><button type="button" class="small-button pc-finish-drawing" data-pc-finish>✓ Terminar</button></div></div><details class="pc-settings pc-extra-panel"><summary>🎙 Dibujar por voz</summary><section class="pc-voice-panel"><div class="pc-panel-heading"><strong>Dicta medidas y elementos</strong><span>Español</span></div><textarea id="pcVoiceText" rows="3" placeholder="Ejemplo: rectángulo de cinco por cuatro metros. Tabique interior de tres metros. Puerta de ochenta centímetros en el último muro a un metro del inicio."></textarea><div class="pc-voice-actions"><button type="button" class="small-button" data-pc-listen>🎙 Escuchar</button><button type="button" class="small-button" data-pc-stop>Parar</button><button type="button" class="primary-button" data-pc-apply-voice>Dibujar lo dictado</button></div><p class="field-help">También puedes escribir las órdenes. Si no dices la unidad, se interpreta en metros (ej.: muro de 2,50).</p><p id="pcVoiceResult" class="field-help" role="status" hidden></p></section></details><details class="pc-settings pc-extra-panel"><summary>📷 Fotografías de la obra</summary><section class="pc-photo-panel"><div class="pc-panel-heading"><strong>Fotos de referencia</strong><span>Máximo dos fotos por plano</span></div><label class="pc-photo-upload">＋ Añadir fotografías<input id="pcPhotosInput" type="file" accept="image/*" capture="environment" multiple></label><div id="pcPhotos" class="pc-photos"></div><p class="field-help">Las fotos quedan adjuntas al plano para consultarlas. La detección automática de medidas y huecos a partir de imágenes se incorporará en una siguiente fase; no se inventan dimensiones.</p></section></details><details class="pc-settings"><summary>Ajustes de dibujo y cuadrícula</summary><div class="plan-creator-controls"><label>Grosor al dibujar (m)<input id="pcThickness" type="number" min=".05" max="1" step=".01" value=".15"></label><label>Ancho inicial puerta / ventana (m)<input id="pcOpeningWidth" type="number" min=".01" step=".01" value="1.2"></label></div><label class="pc-snap-toggle"><input id="pcSnap" type="checkbox" checked> Ajustar a cuadrícula cada <select id="pcSnapStep"><option value=".05">5 cm</option><option value=".1" selected>10 cm</option><option value=".25">25 cm</option><option value=".5">50 cm</option><option value="1">1 metro</option></select></label></details><p id="pcStatus" class="plan-creator-status" role="status">Selecciona Muro o Tabique y arrastra sobre el plano.</p><section class="pc-selection" id="pcSelection"><p class="field-help">Selecciona un muro, tabique, puerta o ventana para editar sus medidas y posición.</p></section><div class="plan-creator-actions"><button type="button" class="small-button" data-pc-new>＋ Plano nuevo</button><button type="button" class="small-button" data-pc-save>Guardar plano</button><button type="button" class="small-button" data-pc-copy>Guardar en proyecto</button><button type="button" class="small-button" data-pc-measure>Medir muros</button><button type="button" class="small-button" data-pc-floors>Medir suelos</button><button type="button" class="small-button" data-pc-paper>Plano PDF</button><p id="pcAreas" class="field-help"></p></div><div><h4>Planos guardados</h4><div id="pcSaved" class="plan-creator-saved"></div></div></div>';
 const canvas=$('#pcCanvas',root);canvas.style.touchAction='none';
 for(const name of ['touchstart','touchmove','touchend','touchcancel'])canvas.addEventListener(name,twoFingers,{passive:false});
 canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
 loadUnderlay();
 root.oninput=e=>{if(e.target.id==='pcQuickAngle'){quickDoorAngle(e.target.value);return}if(e.target.hasAttribute('data-pc-opacity')&&current.background){current.background.opacity=num(e.target.value)/100;draw()}};
 root.onclick=onClick;root.onchange=onChange;$('#pcQuickWidth',root).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyQuickWidth()}};$('#pcQuickAngle',root).onblur=finishDoorAngle;$('#pcName',root).addEventListener('input',e=>{current.name=e.target.value});drag=null;pending=null;setTool('select');renderSelection();draw();renderSaved();renderPhotos();
}
function onChange(e){if(e.target.id==='pcElementSelect'){choosePiece(e.target.value);return}if(e.target.id==='pcQuickAngle'){finishDoorAngle();return}if(e.target.id==='pcPhotosInput'){addPhotos(e.target.files);e.target.value=''}if(e.target.id==='pcSnap'){snapEnabled=e.target.checked;draw()}if(e.target.id==='pcSnapStep'){snapStep=num(e.target.value,.1);draw()}}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='pcApplyQuickWidth'){applyQuickWidth();return}
 if(b.id==='pcQuickHinge'){toggleDoorQuick('right');return}
 if(b.id==='pcQuickSide'){toggleDoorQuick('outside');return}
 if(b.matches('[data-pc-trace],[data-pc-detect]')){
  if(pending)return status('Pulsa Terminar antes de continuar.',true);
  if(b.hasAttribute('data-pc-detect'))return propose();
  selected=null;setTool('trace');renderSelection();draw();return
 }
 if(b.hasAttribute('data-pc-finish')){if(pending)finishPiece();return}
 if(pending&&b.dataset.pcTool)finishPiece();
 if(pending&&(b.hasAttribute('data-pc-apply-voice')||b.hasAttribute('data-pc-listen')||b.hasAttribute('data-pc-new')||b.dataset.pcOpen||b.dataset.pcDelete)){
  status('Pulsa Terminar antes de elegir otra pieza.',true);
  $('.plan-creator-stage-hint',root).textContent='Pulsa Terminar para elegir otra pieza.';return;
 }
 if(b.dataset.pcTool){const next=b.dataset.pcTool;if(next==='wall'||next==='partition')startPiece(next);else setTool(next);return}

 if(b.hasAttribute('data-pc-listen')){startVoice();return}
 if(b.hasAttribute('data-pc-stop')){if(recognition){recognition.stop();recognition=null}return}
 if(b.hasAttribute('data-pc-apply-voice')){applyVoiceCommands();return}
 if(b.dataset.pcPhotoDelete){current.photos=(current.photos||[]).filter(p=>p.id!==b.dataset.pcPhotoDelete);renderPhotos();persist();return}
 if(b.hasAttribute('data-pc-copy')){
  window.LQDDChooseProject(p=>{
   if(p.id===projectId)return persist();
   try{
    const key=STORE+p.id,other=JSON.parse(localStorage.getItem(key)||'[]');
    if(other.some(x=>x.id===current.id)&&!confirm('¿Actualizar el plano de destino?'))return false;
    localStorage.setItem(key,JSON.stringify([current,...other.filter(x=>x.id!==current.id)]));
    status('Plano guardado en '+p.name);
   }catch{status('No se pudo guardar el plano.',true);return false}
  });return
 }
 if(b.matches('[data-pc-paper],[data-pc-floors],[data-pc-measure]')&&pending)return status('Pulsa Terminar primero.',true);
 if(b.hasAttribute('data-pc-paper'))return printPlan();
 if(b.hasAttribute('data-pc-floors')){
  const items=enclosures(current.walls).map((r,i)=>({area:r.area,perimeter:r.perimeter,elementId:current.id+'-floor-'+r.key,name:'Solería E'+(i+1)+' entre ejes',category:'estancia'}));
  if(!items.length)return status('Primero cierra una estancia.',true);
  if(persist()&&confirm('Se medirán los suelos entre ejes, sin restar espesores. Comprueba las medidas interiores antes de comprar.'))alert(window.LQDDImportPlanMeasurements(items,current.name).message);
  return
 }
 if(b.hasAttribute('data-pc-measure')){
  if(!current.walls.length||!persist())return;
  const items=current.walls.map((w,i)=>{
   const length=Math.hypot(w.x2-w.x1,w.y2-w.y1),height=w.height||2.5;
   const openingArea=current.openings.filter(o=>o.wallId===w.id).reduce((a,o)=>a+o.width*(o.height||(o.type==='door'?2.1:1.2)),0);
   return {elementId:current.id+'-'+w.id,category:'wall',name:(w.kind==='partition'?'Tabique ':'Muro ')+(i+1),length,height,width:height,openingArea,area:length*height-openingArea}
  });
  const result=window.LQDDImportPlanMeasurements(items,current.name);alert(result.message);return
 }
 if(b.hasAttribute('data-pc-save')){if(pending)finishPiece();current.name=$('#pcName',root).value.trim()||'Plano sin título';current.updatedAt=new Date().toISOString();persist();return}
 if(b.hasAttribute('data-pc-apply-wall')){applyWall();return}
 if(b.hasAttribute('data-pc-apply-opening')){applyOpening();return}
 if(b.hasAttribute('data-pc-delete-selected')){pending=null;setTool('select');snapshot();if(selected?.kind==='wall'){current.walls=current.walls.filter(w=>w.id!==selected.id);current.openings=current.openings.filter(o=>o.wallId!==selected.id)}else if(selected?.kind==='opening')current.openings=current.openings.filter(o=>o.id!==selected.id);selected=null;renderSelection();draw();status('Elemento eliminado. Pulsa Guardar.');return}
 if(b.hasAttribute('data-pc-new')){current=fresh('Plano nuevo');selected=null;undoStack=[];render();fitPlan();return}
 if(b.dataset.pcOpen){current=plans.find(p=>p.id===b.dataset.pcOpen);selected=null;undoStack=[];render();fitPlan();return}
 if(b.dataset.pcDelete){if(!confirm('¿Borrar este plano guardado?'))return;plans=plans.filter(p=>p.id!==b.dataset.pcDelete);if(current.id===b.dataset.pcDelete)current=plans[0]||fresh();persist();render();return}
 if(b.hasAttribute('data-pc-undo')){const previous=undoStack.pop();if(previous){current=JSON.parse(previous);selected=null;render()}else status('No hay más acciones que deshacer.');return}
 if(b.hasAttribute('data-pc-fit')){fitPlan();return}
 if(b.hasAttribute('data-pc-full')){
  root.classList.toggle('pc-expanded');b.textContent=root.classList.contains('pc-expanded')?'Salir':'Pantalla completa';requestAnimationFrame(fitPlan);return
 }
 if(b.dataset.pcZoom){const next=Math.max(1,Math.min(300,scale*(b.dataset.pcZoom==='in'?1.25:.8)));panX*=next/scale;panY*=next/scale;scale=next;draw();return}
}
function mount(){const target=$('#planCreatorMount');if(!target?.closest('details')?.open)return;const id=window.LQDDPlanCreatorProjectId?.();if(!id)return;if(root===target&&projectId===id)return;root=target;panX=panY=0;scale=64;projectId=id;tool='select';selected=null;undoStack=[];read();render();if(current.background)fitPlan()}
document.addEventListener('toggle',event=>{
 if(event.target.id!=='planCreatorPanel')return;
 if(event.target.open){mount();if(current?.background)fitPlan();else draw()}else drag=null;
},true);
const observer=new MutationObserver(()=>{const target=$('#planCreatorMount');if(target&&window.LQDDPlanCreatorProjectId?.())mount();else if(!target)root=null});
document.addEventListener('DOMContentLoaded',()=>{observer.observe(document.body,{childList:true,subtree:true});mount()});
window.addEventListener('resize',()=>{if(root)draw()});
})();