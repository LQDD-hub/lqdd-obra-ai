/* LQDD OBRA AI · Creador de planos preciso */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE='lqdd-plan-creator-v1:';
let panX=0,panY=0,pinch=null,toolTap=null;
let roomOverlay=false;
let controlZoom=1;
let scanPlanId='',scanActiveId='',scanZoom=false;
let modelViewPlanId='',modelView={zoom:1,x:0,y:0},modelMode='interior',modelPreset='interior',modelRoomKey='',modelFurnishStyle='comfort',modelTheme='';
let root=null,projectId='',plans=[],current=null,pending=null,tool='select',scale=64,drag=null,selected=null,undoStack=[],redoStack=[],snapEnabled=true,snapStep=.1,recognition=null,doorSliderActive=false;
const uid=()=> 'pc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const fmt=v=>num(v).toFixed(2).replace('.',',');
function doorAngle(value){const n=Number(value);return value===null||value===undefined||value===''||!Number.isFinite(n)?90:Math.max(0,Math.min(180,n))}
function doorGeometry(px,py,ux,uy,half,o){
 const dir=o.right?-1:1,side=o.outside?-1:1,radius=half*2;
 if(o.doorMode==='sliding'){const shift=half*.10*side,hinge={x:px-dir*ux*half-uy*shift,y:py-dir*uy*half+ux*shift};return {hinge,leaf:{x:hinge.x+dir*ux*radius,y:hinge.y+dir*uy*radius},radius:0,start:0,sweep:0}}
 const hinge={x:px-dir*ux*half,y:py-dir*uy*half},start=Math.atan2(dir*uy,dir*ux),sweep=dir*side*doorAngle(o.swingAngle)*Math.PI/180;
 return {hinge,radius,start,sweep,leaf:{x:hinge.x+radius*Math.cos(start+sweep),y:hinge.y+radius*Math.sin(start+sweep)}}
}
// Copia editable en metros. El fondo se guarda separado del historial de deshacer.
let underlay=null,underlayId='',referenceOnly=false,opacityFrame=0,traceStart=null,openingImport=false,traceKind='wall',modelYaw=45,modelPitch=43,modelGesture=null,templateKind='rect',templateStart=null,templatePreview=null,joinGuide=null,rasterWallCache=null,calibrationStart=null;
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
 underlay?.close?.();underlay=null;underlayId=ref?.id||'';rasterWallCache=null;
 if(!ref)return;
 try{
  let blob;try{blob=await backgroundFile(ref.id)}catch{}
  if(!blob&&window.LQDDRestorePlanBackground){blob=await window.LQDDRestorePlanBackground(ref);if(blob)try{await backgroundFile(ref.id,blob)}catch{}}
  if(!blob)throw Error('missing');
  const img=await createImageBitmap(blob);
  if(current?.background?.id!==ref.id||!root){img.close();return}
  underlay=img;refreshBackgroundControls();draw()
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
 plan.sourceRoomLabels=[...(data.labels||[]).filter(l=>typeof l.text==='string'&&(l.pdfArea>0||!window.LQDDPlanDesigner||window.LQDDPlanDesigner.labelType(l.text))&&Number.isFinite(l.x)&&Number.isFinite(l.y)).map(l=>({...metric(l),text:l.text.slice(0,100),...(l.pdfArea>0?{pdfArea:l.pdfArea}:{}),...(l.positionedRoom?{positionedRoom:true}:{})})),...rooms.filter(r=>r.name&&r.points?.length).map(r=>({...metric(roomCenter(r.points)),text:r.name}))];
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
function recoverSourceRoomLabels(plan,data){
 if(!plan.background||!data.labels?.length)return;
 const b=plan.background,c=b.crop||{x:0,y:0,width:data.width,height:data.height};
 // Old copies may have been imported at a different render resolution; scale crop coordinates accordingly.
 const sx=b.originalWidth?data.width/b.originalWidth:1,sy=b.originalHeight?data.height/b.originalHeight:1;
 const x=c.x*sx,y=c.y*sy,w=c.width*sx,h=c.height*sy;
 if(!(w>0&&h>0&&b.width>0&&b.height>0))return;
 const incoming=data.labels.filter(l=>typeof l.text==='string'&&(l.pdfArea>0||window.LQDDPlanDesigner?.labelType(l.text))&&l.x>=x&&l.x<=x+w&&l.y>=y&&l.y<=y+h).map(l=>({text:l.text.slice(0,100),x:(l.x-x-w/2)*b.width/w,y:(l.y-y-h/2)*b.height/h,...(l.pdfArea>0?{pdfArea:l.pdfArea}:{}),...(l.positionedRoom?{positionedRoom:true}:{})}));
 const merged=[...(plan.sourceRoomLabels||[])];
 const name=l=>String(l.text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/^(?:e|r)\s*0*\d{1,3}\s*[:·–—-]?\s*/,'').replace(/[^a-z0-9]/g,'');
 for(const l of incoming){const i=merged.findIndex(old=>Math.hypot(old.x-l.x,old.y-l.y)<.2&&name(old)===name(l));
  if(i<0)merged.push(l);else if(l.positionedRoom||l.pdfArea>0&&!merged[i].pdfArea)merged[i]=l}
 plan.sourceRoomLabels=merged;
}
function applyWrittenPlanScale(plan,data,existing=false){
 const I=window.LQDDPlanImport,ref=plan.background;if(!I||!ref||data.dxf)return false;
 if(existing&&ref.scaleSource==='Escala calibrada con una cota real')return false;
 if(existing&&ref.writtenScaleVersion===1)return false;
 const labels=data.labels||[],axes=I.axesScale(labels,plan.walls),thickness=I.writtenThickness(labels);
 const c=ref.crop,originalWidth=ref.originalWidth||data.width,sourceWidth=c?c.width*data.width/originalWidth:data.width,expected=existing?sourceWidth*data.ratio/ref.width:1;
 const conflict=axes&&data.scaleConfirmed&&Number.isFinite(expected)&&Math.abs(axes.factor/expected-1)>.025;
 if(data.scaleSource==='Escala calibrada con una cota real'&&!existing){/* preserve manual calibration */}
 else if(conflict){ref.scaleConfirmed=false;ref.graphicalScale=false;ref.scaleSource=undefined}
 else if(axes){
  rescaleImportedPlan(plan,axes.factor);ref.scaleSource=axes.source;
 }else if(existing&&data.scaleConfirmed&&data.scaleSource){
  const factor=expected;
  if(factor>0&&Number.isFinite(factor)){rescaleImportedPlan(plan,factor);ref.scaleSource=data.scaleSource}
 }else if(!data.scaleConfirmed||existing&&ref.scaleSource!=='Escala calibrada con una cota real'){
  ref.scaleConfirmed=false;ref.graphicalScale=false;ref.scaleSource=undefined;
 }
 if(thickness){for(const w of plan.walls)w.thickness=thickness;ref.writtenThickness=thickness;plan.drawingSettings??={};plan.drawingSettings.pcThickness=thickness}
 ref.writtenScaleVersion=1;
 return true;
}
async function importDrawing(data){
 if(openingImport)return;
 const target=$('#planCreatorPanel'),mountPoint=$('#planCreatorMount');
 if(!target||!mountPoint||!(data.ratio>0))throw Error('Abre Planos y calibra la escala primero.');
 openingImport=true;
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  target.open=true;mount();
  if(pending)finishPiece();
  const id=projectId;
  const prev=plans.find(p=>p.background?.source===data.source);
  // One editor and one primary editable copy for each document page.
  if(current.background?.source===data.source){
   recoverSourceRoomLabels(current,data);
   if(applyWrittenPlanScale(current,data,true))persist();
   $('#planViewer').hidden=true;root.classList.add('pc-expanded');updateFullscreenButton();render();fitPlan();return true;
  }
  const reopen=!!prev;
  if(current.walls.length||elements(current).length||current.background){
   const saved=plans.find(p=>p.id===current.id);
   if(JSON.stringify(saved)!==JSON.stringify(current)){
    if(!confirm('El plano abierto tiene cambios. ¿Guardarlos antes de continuar?')||!persist())return false
   }
  }
  let next,skipped=0,corrected=false;
  if(reopen){next=structuredCopy(prev);recoverSourceRoomLabels(next,data);corrected=applyWrittenPlanScale(next,data,true)}
  else{
   const original=data,region=window.LQDDPlanImport?.croppedGeometry(data,data.crop);if(region)data=region;
   const result=translatePlan(data);next=result.plan;skipped=result.skipped;
   if(data.dxf&&data.dxfWalls?.length){next.walls=data.dxfWalls.map(w=>({...w,id:uid(),kind:'wall',height:2.5,thickness:.15,source:'dxf-axis'}));}

   const canvas=document.createElement('canvas'),k=Math.min(1,3200/Math.max(data.width,data.height),Math.sqrt(6000000/(data.width*data.height)));
   canvas.width=Math.max(1,Math.round(data.width*k));canvas.height=Math.max(1,Math.round(data.height*k));
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
   if(region){const r=region.sourceRegion;ctx.drawImage(original.base,r.x,r.y,r.width,r.height,0,0,canvas.width,canvas.height)}else ctx.drawImage(data.base,0,0,canvas.width,canvas.height);
   const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
   if(!blob)throw Error('No se pudo preparar el fondo.');
   const ref={id:uid(),width:data.width*data.ratio,height:data.height*data.ratio,opacity:.78,source:data.source,scaleConfirmed:data.scaleConfirmed!==false,graphicalScale:!!data.graphicalScale,scaleDenominator:data.scaleDenominator,scaleSource:data.scaleSource,...(data.dxf&&data.dxfWalls?.length?{dxfAxes:true}:{}),...(data.sourceRegion?{crop:data.sourceRegion,originalWidth:data.originalWidth,originalHeight:data.originalHeight}:{})};
   await backgroundFile(ref.id,blob);next.background=ref;
   try{
    let detected=data.dxf&&data.dxfWalls?.length?{walls:[],gaps:dxfAxisGaps(next.walls)}:null;
    if(!detected)detected=recognizePdfCanvas(canvas,ref,data.pdfVectors,data);
    if(detected.vectorWalls)ref.pdfVectorWalls=detected.vectorWalls;
    mergeScan(next,detected||analyzeRasterCanvas(canvas,ref));
    applyWrittenPlanScale(next,original);
    if(data.dxf&&data.dxfWalls?.length){next.scanReview.pending=true;next.scanReview.walls=next.walls.length;}
    if(next.scanReview?.walls)ref.opacity=.78;
    if(window.LQDDPlanDesigner){
     const found=window.LQDDPlanDesigner.identify(next,enclosures(next.walls));
     next.roomNames??={};
     for(const r of found)if(r.source==='Texto del PDF / anotación'){
      next.roomNames[r.key]=r.name;
      const labels=next.sourceRoomLabels.filter(l=>l.pdfArea>0&&l.text===r.name);
      if(labels.length===1){next.pdfAreas??={};next.pdfAreas[r.key]=labels[0].pdfArea}
     }
    }
   }catch{next.scanReview={pending:true,walls:0,gaps:[],error:'No se pudo analizar esta imagen; el fondo sigue disponible para calcar.'}}
  }
  if(root!==mountPoint||!root.isConnected||id!==projectId||id!==window.LQDDPlanCreatorProjectId?.())return;
  const prior=current;current=next;
  if((!reopen||corrected)&&!persist()){current=prior;throw Error('Sin espacio para guardar la copia.')}
  root.classList.add('pc-expanded');
  selected=null;roomOverlay=false;undoStack=[];redoStack=[];tool='select';pickFilter='all';render();fitPlan();
  $('#planViewer').hidden=true;
  updateFullscreenButton();if(!root.classList.contains('pc-expanded'))target.scrollIntoView({block:'start'});
  if(current.scanReview?.pending)showScanReview();
  status((reopen?'Copia abierta. ':'Copia editable creada. ')+(current.background?.scaleConfirmed===false?'Calibra la escala antes de medir. ':'')+(current.scanReview?.pending?'Pulsa Revisar para comprobar el reconocimiento. ':'')+(skipped?skipped+' huecos de las anotaciones no encajaron.':''),!!skipped);return true
 }finally{openingImport=false}
}
window.LQDDImportDrawing=importDrawing;
function calibrated(plan=current){return plan.background?.scaleConfirmed!==false}
function rescaleImportedPlan(plan,factor){
 if(!plan.background||!Number.isFinite(factor)||factor<=0)return false;
 const xy=(o,keys)=>{for(const k of keys)if(Number.isFinite(o[k]))o[k]*=factor};
 plan.walls.forEach(w=>{xy(w,['x1','y1','x2','y2','thickness']);if(plan.background.writtenThickness)w.thickness=plan.background.writtenThickness});
 plan.openings.forEach(o=>xy(o,['width']));
 elements(plan).forEach(o=>xy(o,['x','y','width','depth']));
 (plan.sourceRoomLabels||[]).forEach(o=>xy(o,['x','y']));
 (plan.scanReview?.gaps||[]).forEach(o=>{xy(o,['x1','y1','x2','y2','width','thickness']);o.key=scanGapKey(o)});
 (plan.scanReview?.unmatchedDoorArcs||[]).forEach(o=>xy(o,['x','y','radius']));
 xy(plan.background,['width','height']);
 plan.background.scaleConfirmed=true;plan.background.graphicalScale=false;plan.background.scaleSource='Escala calibrada con una cota real';
 return true;
}
let calibrationReviewPlan=null;
function returnToCalibrationReview(){if(calibrationReviewPlan!==current?.id)return;calibrationReviewPlan=null;showScanReview()}
function startCalibration(wall=false){
 if(!current.background)return;
 const drawer=$('#pcEditorDrawer',root);calibrationReviewPlan=drawer&&!drawer.hidden&&drawer.dataset.panel==='review'?current.id:null;
 closeEditorDrawer();selected=null;setTool(wall?'calibrate-wall':'calibrate');renderSelection();draw();status(wall?'Toca un muro cuya longitud real conozcas.':'Marca el primer extremo de una distancia conocida en el plano.');
}
function calibrationTap(p){
 if(!calibrationStart){calibrationStart=p;draw();return status('Marca el segundo extremo de esa misma distancia.')}
 const distance=Math.hypot(p.x-calibrationStart.x,p.y-calibrationStart.y);
 if(distance<.03)return status('Separa los puntos para calibrar con precisión.',true);
 return calibrateDistance(distance,'Distancia real entre los dos puntos, en metros. Ejemplo: 4,25');
}
function calibrateWall(p){
 const hits=physicalPlan(current).walls.map(w=>({w,d:distPointSegment(p,w).d})).filter(x=>x.d<=Math.max(.15,14/scale)).sort((a,b)=>a.d-b.d);
 if(!hits.length)return status('Toca directamente un muro dibujado.',true);
 const w=hits[0].w,distance=Math.hypot(w.x2-w.x1,w.y2-w.y1);
 if(distance<.03)return status('Elige un muro más largo.',true);
 return calibrateDistance(distance,'Longitud real del muro elegido, de extremo a extremo (m). Comprueba que coincide con la cota.');
}
function calibrateDistance(distance,message){
 const raw=prompt(message,calibrated()?fmt(distance):'');
 if(raw===null){setTool('select');draw();returnToCalibrationReview();return status('Calibración cancelada.')}
 const value=Number(raw.trim().replace(',','.')),factor=value/distance;
 if(!(Number.isFinite(factor)&&factor>.01&&factor<100))return status('Introduce una longitud real positiva y vuelve a intentarlo.',true);
 snapshot();rescaleImportedPlan(current,factor);selected=null;render();fitPlan();returnToCalibrationReview();status('Escala calibrada. Revisa las alturas, los grosores y los huecos antes de medir.');
}
function ensureCalibrated(){
 if(calibrated())return true;
 status('Calibra la escala del plano para obtener medidas reales.',true);return false;
}
function tracePoint(p){
 if(!traceStart)return snapEnabled?(joinPoint(p,current.walls,null,joinRadius())||snapPoint(p)):p;
 return magnet({x1:traceStart.x,y1:traceStart.y},2,p.x,p.y)
}
function trace(p){
 const end=tracePoint(p);
 if(!traceStart){traceStart=end;draw();status('Toca el segundo extremo del '+(traceKind==='partition'?'tabique':'muro')+'.');return}
 if(Math.hypot(end.x-traceStart.x,end.y-traceStart.y)<.05)return status('Separa los puntos al menos 5 cm.',true);
 const w={id:uid(),kind:traceKind,x1:traceStart.x,y1:traceStart.y,x2:end.x,y2:end.y,thickness:num($('#pcThickness',root).value)||.15,height:defaultWallHeight()};
 if(duplicateSegment(w,current.walls)){traceStart=null;draw();return status('Este tramo ya existe. Marca otros dos puntos.',true)}
 snapshot();current.walls.push(w);pickFilter='all';$('#pcPickFilter',root).value='all';traceStart=null;selectElement('wall',w.id);
 status('Tramo añadido. Toca otros dos puntos para dibujar otro o pulsa Mover para editar.')
}
function backgroundOpacity(ref){return Math.max(0,Math.min(1,Number.isFinite(ref?.opacity)?ref.opacity:.78))}
// The imported image is a reference, not editable geometry. Hide it only
// while erasing so a removed wall cannot appear to remain in the drawing.
function editableBackgroundOpacity(ref){return tool==='delete'?0:backgroundOpacity(ref)}
function backgroundQuickBar(){
 const ref=current.background;if(!ref)return '';
 const percent=Math.round(backgroundOpacity(ref)*100);
 return '<div class="pc-background-quick"><label for="pcBackgroundOpacity">Fondo original <output id="pcBackgroundPercent">'+percent+'%</output></label><input id="pcBackgroundOpacity" aria-label="Opacidad del plano original" type="range" min="0" max="100" step="1" value="'+percent+'" data-pc-opacity><button type="button" class="small-button" data-pc-background-toggle aria-pressed="false">Solo original</button></div>';
}
function refreshBackgroundControls(){
 if(!root||!current?.background)return;
 const slider=$('[data-pc-opacity]',root),output=$('#pcBackgroundPercent',root),b=$('[data-pc-background-toggle]',root);
 const erasing=tool==='delete',value=Math.round(editableBackgroundOpacity(current.background)*100);
 if(slider){slider.value=value;slider.disabled=referenceOnly||erasing}
 if(output)output.textContent=erasing?'Oculto al borrar':value+'%';
 if(b){b.textContent=referenceOnly?'Volver a editar':'Solo original';b.setAttribute('aria-pressed',String(referenceOnly));b.disabled=!underlay||underlayId!==current.background.id}
}
function toggleOriginalReference(){
 if(!current.background||!underlay||underlayId!==current.background.id)return status('El fondo original no está disponible todavía.',true);
 referenceOnly=!referenceOnly;selected=null;setTool(referenceOnly?'pan':'select');renderSelection();refreshBackgroundControls();draw();
 status(referenceOnly?'Vista del original. Puedes ampliar o desplazar; no modifica el dibujo.':'Edición activa. Ajusta la opacidad del fondo con el deslizador.');
}
function backgroundPanel(){
 const ref=current.background;if(!ref)return '';
 return calibrated()?'<div class="pc-underlay"><button type="button" class="small-button" data-pc-calibrate-wall>Recalibrar escala</button><button type="button" class="small-button" data-pc-calibrate>Calibrar entre dos puntos</button></div>':'';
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
// Reconocimiento local: bandas oscuras, pares de líneas y discontinuidades alineadas.
// La imagen de origen nunca se modifica. Las dimensiones verticales son provisionales.
function scanInk(pixels,w,h){
 const gray=new Uint8Array(w*h),hist=new Uint32Array(256);
 for(let i=0;i<gray.length;i++){const j=i*4,a=pixels[j+3]/255;const v=Math.round((pixels[j]*.299+pixels[j+1]*.587+pixels[j+2]*.114)*a+255*(1-a));gray[i]=v;hist[v]++}
 let background=255,acc=0;
 for(let i=0;i<256;i++){acc+=hist[i];if(acc>=gray.length*.8){background=i;break}}
 const threshold=Math.max(55,Math.min(190,background-49)),rgba=new Uint8ClampedArray(gray.length*4);
 for(let i=0;i<gray.length;i++){const v=gray[i]<threshold?0:255;rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=v;rgba[i*4+3]=255}
 return rgba;
}
function pairedLineWalls(pixels,w,h,ref){
 const found=[];
 for(const flip of [false,true]){
  const n=flip?h:w,m=flip?w:h,unit=flip?ref.height/h:ref.width/w,cross=flip?ref.width/w:ref.height/h;
  const min=Math.max(22,Math.ceil(.68/unit)),stripes=[];
  const dark=(u,v)=>pixels[4*(flip?u*w+v:v*w+u)]<128;
  for(let y=0;y<m;y++){
   let x=0;
   while(x<n){
    if(!dark(x,y)){x++;continue}
    const start=x++;while(x<n&&dark(x,y))x++;
    if(x-start<min)continue;
    const end=x,previous=stripes.slice(-32).reverse().find(a=>a.y1===y-1&&Math.abs(a.start-start)<=3&&Math.abs(a.end-end)<=3);
    if(previous){previous.y1=y;previous.start=Math.max(previous.start,start);previous.end=Math.min(previous.end,end)}
    else if(stripes.length<2500)stripes.push({start,end,y0:y,y1:y});
   }
  }
  const lines=stripes.filter(r=>(r.y1-r.y0+1)*cross<=.065);
  const used=new Set();
  for(let i=0;i<lines.length;i++){
   const a=lines[i];if(used.has(a))continue;
   let best=null,score=Infinity;
   for(let j=i+1;j<lines.length;j++){
    const b=lines[j];if(used.has(b))continue;
    const gap=((b.y0+b.y1-a.y0-a.y1)/2)*cross;if(gap>.48)break;if(gap<.085)continue;
    const lo=Math.max(a.start,b.start),hi=Math.min(a.end,b.end),common=hi-lo,long=Math.max(a.end-a.start,b.end-b.start);
    if(common<min||common<long*.80)continue;
    // A real outlined wall has similar endpoints; avoid pairing unrelated dimension text.
    if(Math.abs(a.start-b.start)>Math.max(4,long*.12)||Math.abs(a.end-b.end)>Math.max(4,long*.12))continue;
    const rank=gap+Math.abs(a.start-b.start)*unit+Math.abs(a.end-b.end)*unit;
    if(rank<score){score=rank;best={b,lo,hi,gap}}
   }
   if(!best)continue;used.add(a);used.add(best.b);
   const mid=(a.y0+a.y1+best.b.y0+best.b.y1+2)/4,u=ref.width/w,v=ref.height/h;
   found.push({x1:(flip?mid:best.lo)*u-ref.width/2,x2:(flip?mid:best.hi)*u-ref.width/2,y1:(flip?best.lo:mid)*v-ref.height/2,y2:(flip?best.hi:mid)*v-ref.height/2,thickness:best.gap,paired:true});
  }
 }
 // Keep paired outlines only when they join another wall (a single isolated pair is ambiguous).
 const joined=(a,b)=>a!==b&&Math.abs((a.x2-a.x1)*(b.y2-b.y1)-(a.y2-a.y1)*(b.x2-b.x1))>.01&&[1,2].some(k=>distPointSegment({x:a['x'+k],y:a['y'+k]},b).d<=.24||distPointSegment({x:b['x'+k],y:b['y'+k]},a).d<=.24);
 return found.filter(a=>found.some(b=>joined(a,b)));
}
function scanWallOverlap(a,b){
 const dx=a.x2-a.x1,dy=a.y2-a.y1,len=Math.hypot(dx,dy),blen=Math.hypot(b.x2-b.x1,b.y2-b.y1);if(!len||!blen)return false;
 const ux=dx/len,uy=dy/len,x=b.x1-a.x1,y=b.y1-a.y1,z=b.x2-a.x1,t=b.y2-a.y1;
 if(Math.max(Math.abs(x*uy-y*ux),Math.abs(z*uy-t*ux))>Math.max(.055,Math.min(.18,((a.thickness||.15)+(b.thickness||.15))*.60)))return false;
 const p=x*ux+y*uy,q=z*ux+t*uy;return Math.min(len,Math.max(p,q))-Math.max(0,Math.min(p,q))>Math.min(len,blen)*.45;
}
function joinScannedWalls(walls){
 const result=walls.map(w=>({...w}));
 for(const a of result)for(const b of result){
  if(a.x1===a.x2||b.y1===b.y2)continue;
  const x=b.x1,y=a.y1,tol=Math.min(.29,Math.max(.065,((a.thickness||.15)+(b.thickness||.15))*.75));
  if(x<Math.min(a.x1,a.x2)-tol||x>Math.max(a.x1,a.x2)+tol||y<Math.min(b.y1,b.y2)-tol||y>Math.max(b.y1,b.y2)+tol)continue;
  for(const k of [1,2]){if(Math.abs(a['x'+k]-x)<=tol)a['x'+k]=x;if(Math.abs(b['y'+k]-y)<=tol)b['y'+k]=y}
 }
 return result.filter(w=>Math.hypot(w.x2-w.x1,w.y2-w.y1)>=.3);
}
function scanGapKey(g){const a=[Math.round(g.x1*25),Math.round(g.y1*25)],b=[Math.round(g.x2*25),Math.round(g.y2*25)];return [a.join(','),b.join(',')].sort().join(':')}
function scanGaps(walls){
 const found=[];
 for(let i=0;i<walls.length;i++)for(let j=i+1;j<walls.length;j++){
  const a=walls[i],b=walls[j],ax=a.x2-a.x1,ay=a.y2-a.y1,bx=b.x2-b.x1,by=b.y2-b.y1,al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);
  if(al<.35||bl<.35||Math.abs(ax*by-ay*bx)>al*bl*.035)continue;
  for(const k of [1,2])for(const l of [1,2]){
   const x1=a['x'+k],y1=a['y'+k],x2=b['x'+l],y2=b['y'+l],dx=x2-x1,dy=y2-y1,width=Math.hypot(dx,dy);
   if(width<.52||width>2.5||Math.abs(dx*ay-dy*ax)/al>.08)continue;
   if((a['x'+(3-k)]-x1)*dx+(a['y'+(3-k)]-y1)*dy>=0||(b['x'+(3-l)]-x2)*dx+(b['y'+(3-l)]-y2)*dy<=0)continue;
   if(walls.some(z=>distPointSegment({x:(x1+x2)/2,y:(y1+y2)/2},z).d<.07))continue;
   const candidate={x1,y1,x2,y2,width,type:null,confidence:'gap',state:'pending'};
   if(!found.some(g=>scanGapKey(g)===scanGapKey(candidate)))found.push(candidate);
  }
 }
 return found.slice(0,30);
}
// Black-and-white drawings: only suggest a type if the symbol has supporting strokes.
function classifyScanGap(ink,w,h,ref,g){
 const dx=(g.x2-g.x1)/g.width,dy=(g.y2-g.y1)/g.width,nx=-dy,ny=dx;
 const pixel=(x,y,r=1)=>{const a=Math.round((x+ref.width/2)/ref.width*w-.5),b=Math.round((y+ref.height/2)/ref.height*h-.5);
  for(let j=b-r;j<=b+r;j++)for(let i=a-r;i<=a+r;i++)if(i>=0&&j>=0&&i<w&&j<h&&ink[4*(j*w+i)]<128)return true;return false};
 const step=Math.max(.005,Math.min(ref.width/w,ref.height/h));
 const bands=[];let start=null;
 for(let offset=-.22;offset<=.22+1e-8;offset+=step){
  let hits=0;for(let i=1;i<=19;i++){const t=.12+.76*i/20;hits+=pixel(g.x1+dx*g.width*t+nx*offset,g.y1+dy*g.width*t+ny*offset,0)?1:0}
  if(hits>=14){if(start===null)start=offset}
  else if(start!==null){bands.push({a:start,b:offset-step});start=null}
 }
 if(start!==null)bands.push({a:start,b:.22});
 const narrow=bands.filter(b=>b.b-b.a<=.065);
 if(narrow.some((a,i)=>narrow.slice(i+1).some(b=>b.a-a.b>=.035&&b.a-a.b<=.25)))return 'window';
 for(const hinge of [0,1])for(const side of [-1,1]){
  const hx=hinge?g.x2:g.x1,hy=hinge?g.y2:g.y1,ux=hinge?-dx:dx,uy=hinge?-dy:dy;
  let leaf=0,arc=0;
  for(let i=1;i<=18;i++){
   const t=.1+.8*i/19,angle=t*Math.PI/2,r=g.width;
   leaf+=pixel(hx+nx*side*r*t,hy+ny*side*r*t)?1:0;
   arc+=pixel(hx+r*(ux*Math.cos(angle)+nx*side*Math.sin(angle)),hy+r*(uy*Math.cos(angle)+ny*side*Math.sin(angle)))?1:0;
  }
  if(leaf>=12&&arc>=10)return 'door';
 }
 return null;
}
function recognizeRaster(pixels,width,height,ref,colors=[]){
 const ink=scanInk(pixels,width,height),solid=wallRuns(ink,width,height,ref),pairs=pairedLineWalls(ink,width,height,ref);
 let walls=solid.slice();
 for(const w of pairs)if(!walls.some(z=>scanWallOverlap(w,z)))walls.push(w);
 walls=joinScannedWalls(walls.slice(0,120));
 const gaps=scanGaps(walls);
 for(const g of gaps){const type=classifyScanGap(ink,width,height,ref,g);if(type){g.type=type;g.confidence='symbol-gap'}}
 // Existing colour detector gives hypotheses; a coloured stroke must line up with a real wall or break.
 for(const c of colors){
  if(!['door','window'].includes(c.type)||c.points?.length<2)continue;
  const p=c.points[0],q=c.points.at(-1),a={x:p.x/width*ref.width-ref.width/2,y:p.y/height*ref.height-ref.height/2},b={x:q.x/width*ref.width-ref.width/2,y:q.y/height*ref.height-ref.height/2};
  const widthM=Math.hypot(b.x-a.x,b.y-a.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  if(widthM<.45||widthM>2.6)continue;
  const gap=gaps.find(g=>Math.hypot((g.x1+g.x2)/2-mid.x,(g.y1+g.y2)/2-mid.y)<Math.max(.2,g.width*.35)&&Math.abs(g.width-widthM)<.35);
  if(gap){gap.type=c.type;gap.confidence='color-gap';continue}
  const wall=walls.find(w=>{const hit=distPointSegment(mid,w),dot=Math.abs((w.x2-w.x1)*(b.x-a.x)+(w.y2-w.y1)*(b.y-a.y));return hit.d<.16&&dot>=.90*hit.len*widthM&&Math.min(hit.t,1-hit.t)*hit.len>=widthM/2-.02});
  if(!wall)continue;
  const hit=distPointSegment(mid,wall),ux=(wall.x2-wall.x1)/hit.len,uy=(wall.y2-wall.y1)/hit.len,cx=wall.x1+(wall.x2-wall.x1)*hit.t,cy=wall.y1+(wall.y2-wall.y1)*hit.t;
  const candidate={x1:cx-ux*widthM/2,y1:cy-uy*widthM/2,x2:cx+ux*widthM/2,y2:cy+uy*widthM/2,width:widthM,type:c.type,confidence:'color-wall',state:'pending'};
  if(!gaps.some(g=>Math.hypot((g.x1+g.x2)/2-cx,(g.y1+g.y2)/2-cy)<.28))gaps.push(candidate);
 }
 return {walls,gaps:gaps.slice(0,35)};
}
function analyzeRasterCanvas(source,ref){
 const c=document.createElement('canvas'),s=Math.min(1,1500/Math.max(source.width,source.height));
 c.width=Math.max(1,Math.round(source.width*s));c.height=Math.max(1,Math.round(source.height*s));
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);
 let colors=[];try{colors=window.LQDDPlanEditor?.detectOpeningColorCandidates(ctx,c.width,c.height)||[]}catch{}
 return recognizeRaster(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,ref,colors);
}
// Shared recognition path for preliminary analysis and the editable drawing.
function recognizePdfCanvas(canvas,ref,vectors,geometry){
 let raster=null;const readRaster=()=>raster??=analyzeRasterCanvas(canvas,ref);
 if(!vectors||!window.LQDDPlanPdfVector)return readRaster();
 const V=window.LQDDPlanPdfVector;
 try{
  const result=V.detect(vectors,geometry,()=>readRaster().walls);
  if(result.hatched||result.masked)return {walls:result.walls,gaps:result.gaps,vectorWalls:result.walls.length,unmatchedDoorArcs:V.matchDoorArcs(result.gaps,result)};
  const base=readRaster(),schematic=result.walls.some(w=>w.vectorSource==='pdf-schematic-axis');
  const walls=result.walls.length?(schematic?result.walls:[...result.walls,...base.walls.filter(w=>!result.walls.some(v=>scanWallOverlap(v,w)))]):base.walls;
  const gaps=scanGaps(walls);
  for(const gap of base.gaps){
   if(schematic&&!walls.some(w=>distPointSegment({x:gap.x1,y:gap.y1},w).d<.22)&&!walls.some(w=>distPointSegment({x:gap.x2,y:gap.y2},w).d<.22))continue;
   const match=gaps.find(g=>Math.hypot((g.x1+g.x2-gap.x1-gap.x2)/2,(g.y1+g.y2-gap.y1-gap.y2)/2)<.25);
   if(match){if(gap.type)match.type=gap.type}else gaps.push(gap)
  }
  for(const g of gaps){const type=V.classify(g,result,g);if(type&&!(g.type==='window'&&type==='door')){g.type=type;g.confidence='pdf-vector-symbol'}}
  const unmatchedDoorArcs=V.matchDoorArcs(gaps,result);
  return {walls,gaps,vectorWalls:result.walls.length,dimensions:result.dimensions,unmatchedDoorArcs};
 }catch(error){console.warn('Se conserva el reconocimiento visual del PDF.',error);return readRaster()}
}
window.LQDDPlanRecognizePdf=recognizePdfCanvas;
window.LQDDPlanScanCanvas=analyzeRasterCanvas;
function mergeScan(plan,detected){
 const newer=[];
 for(const w of detected.walls){
  if(plan.walls.some(z=>scanWallOverlap(w,z)))continue;
  const candidate={...w,...(plan.background?.writtenThickness?{thickness:plan.background.writtenThickness}:{}),id:uid(),kind:'wall',height:2.5,source:'scan-suggestion'};delete candidate.paired;plan.walls.push(candidate);newer.push(candidate)
 }
 const prev=plan.scanReview||{walls:0,gaps:[]},gaps=[...(prev.gaps||[])];
 for(const g of detected.gaps){
  const key=scanGapKey(g);
  if(gaps.some(z=>z.key===key)||plan.openings.some(o=>{const w=plan.walls.find(w=>w.id===o.wallId);if(!w)return false;const dx=w.x1+(w.x2-w.x1)*o.t-(g.x1+g.x2)/2,dy=w.y1+(w.y2-w.y1)*o.t-(g.y1+g.y2)/2;return Math.hypot(dx,dy)<Math.max(.15,o.width*.25)}))continue;
  gaps.push({...g,id:uid(),key,state:'pending'});
 }
 const addedGaps=gaps.length-(prev.gaps||[]).length;
 const unmatchedDoorArcs=detected.unmatchedDoorArcs??prev.unmatchedDoorArcs??[];
 plan.scanReview={pending:!!(newer.length||addedGaps||unmatchedDoorArcs.length||prev.pending),walls:(prev.walls||0)+newer.length,gaps,unmatchedDoorArcs,scanned:true};
 return {walls:newer.length,gaps:addedGaps};
}
// Las interrupciones entre ejes alineados se mantienen como huecos sin clasificar.
function dxfAxisGaps(walls){
 const result=[],keys=new Set();
 for(let i=0;i<walls.length;i++)for(let j=i+1;j<walls.length;j++){
  const a=walls[i],b=walls[j],ax=a.x2-a.x1,ay=a.y2-a.y1,bx=b.x2-b.x1,by=b.y2-b.y1,al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);
  if(al<.3||bl<.3||Math.abs(ax*by-ay*bx)>al*bl*.04)continue;
  for(const k of [1,2])for(const l of [1,2]){
   const x1=a['x'+k],y1=a['y'+k],x2=b['x'+l],y2=b['y'+l],dx=x2-x1,dy=y2-y1,width=Math.hypot(dx,dy);
   if(width<.5||width>2.6||Math.abs(dx*ay-dy*ax)/al>.035)continue;
   if((a['x'+(3-k)]-x1)*dx+(a['y'+(3-k)]-y1)*dy>=0||(b['x'+(3-l)]-x2)*dx+(b['y'+(3-l)]-y2)*dy<=0)continue;
   const g={x1,y1,x2,y2,width,type:null},key=scanGapKey(g),p={x:(x1+x2)/2,y:(y1+y2)/2};
   if(keys.has(key)||walls.some(w=>distPointSegment(p,w).d<.08))continue;
   keys.add(key);result.push(g);
  }
  if(result.length>=100)return result.slice(0,100);
 }
 return result;
}
function scanOpeningGeometry(plan,g,type){
 if(!g||!['door','window'].includes(type))return null;
 const p={x:(g.x1+g.x2)/2,y:(g.y1+g.y2)/2},door=type==='door',height=door?2.1:1.2,sill=door?0:.9;
 const sameAxis=w=>Math.abs((w.x2-w.x1)*(g.y2-g.y1)-(w.y2-w.y1)*(g.x2-g.x1))<=Math.hypot(w.x2-w.x1,w.y2-w.y1)*g.width*.1;
 const wall=plan.walls.map(w=>({w,...distPointSegment(p,w)})).filter(h=>h.d<.13&&sameAxis(h.w)&&Math.min(h.t,1-h.t)*h.len>=g.width/2-.001&&height+sill<=(h.w.height||2.5)+1e-6).sort((a,b)=>a.d-b.d)[0];
 const base={id:uid(),type,width:g.width,height,sill,source:'scan-suggestion',...(door?{swingAngle:90}:{})};
 if(wall){
  if(plan.openings.some(o=>o.wallId===wall.w.id&&Math.abs(o.t-wall.t)*wall.len<(o.width+base.width)/2-.001))return null;
  if(door&&g.right!==undefined){
   const reversed=(wall.w.x2-wall.w.x1)*(g.x2-g.x1)+(wall.w.y2-wall.w.y1)*(g.y2-g.y1)<0;
   base.right=!!g.right!==reversed;base.outside=!!g.outside!==reversed;
  }
  return {opening:{...base,t:wall.t,wallId:wall.w.id}};
 }
 const gap=gapAtPoint(p,plan.walls,.15);
 if(!gap||Math.abs(gap.width-g.width)>.18||height+sill>gap.height+1e-6)return null;
 const {width,...segment}=gap,w={...segment,id:uid(),source:'scan-suggestion'};
 return {wall:w,opening:{...base,width,t:.5,wallId:w.id}};
}
function referenceWalls(){
 if(!underlay||!current.background||underlayId!==current.background.id)return [];
 if(rasterWallCache)return rasterWallCache;
 const c=document.createElement('canvas'),s=Math.min(1,1400/Math.max(underlay.width,underlay.height));
 c.width=Math.max(1,Math.round(underlay.width*s));c.height=Math.max(1,Math.round(underlay.height*s));
 try{const ctx=c.getContext('2d');ctx.drawImage(underlay,0,0,c.width,c.height);return rasterWallCache=recognizeRaster(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,current.background).walls}catch{return []}
}
function propose(){
 if(!underlay)return status('Espera a que se cargue el fondo.',true);
 let detected;try{detected=current.background?.dxfAxes?{walls:[],gaps:dxfAxisGaps(current.walls)}:analyzeRasterCanvas(underlay,current.background)}catch{return status('No se pudo analizar el fondo. Puedes seguir calcando.',true)}
 if(!detected.walls.length&&!detected.gaps.length)return status('Sin trazos claros. En Construcción, elige Trazar muro y marca los extremos.',true);
 const before=structuredCopy(current),result=mergeScan(before,detected);
 if(!result.walls&&!result.gaps)return status('No se encontraron elementos nuevos. Puedes revisar los actuales.',true);
 snapshot();current=before;selected=null;setTool('select');renderSelection();renderScanReview();draw();showScanReview();status(result.walls+' muros y '+result.gaps+' huecos nuevos propuestos. Revisa antes de medir.')
}

// Biblioteca de elementos en unidades reales. Las instalaciones son símbolos, no un proyecto de redes.
const elementCatalog={
 wallClock:['Reloj de pared','Decoración de pared',.48,.055,.48,'#a78e6a'],
 wallArt:['Tríptico abstracto','Decoración de pared',1.25,.04,.65,'#c7aa91'],
 wallMirrorRound:['Espejo redondo','Decoración de pared',.72,.05,.72,'#afc7cc'],
 wallShelf:['Balda decorada','Decoración de pared',.90,.20,.38,'#b18c65'],
 wallSconce:['Aplique de pared','Decoración de pared',.26,.15,.45,'#c1ad85'],
 wallPanel:['Panel decorativo de listones','Decoración de pared',.90,.06,1.65,'#b28b60'],
 readingChair:['Butaca de lectura','Salón moderno',.85,.94,.98,'#8a9b91'],
 glassTable:['Mesa de centro de cristal','Salón moderno',1.05,.65,.43,'#a7c3c4'],
 mediaUnit:['Mueble bajo multimedia','Salón moderno',1.85,.43,.46,'#aa8c70'],
 displayCabinet:['Vitrina de cristal','Salón moderno',.86,.42,1.85,'#ae906d'],
 shoeCabinet:['Zapatero de recibidor','Recibidor',.94,.27,1.08,'#b5a48c'],
 coatStand:['Perchero de pie','Recibidor',.48,.48,1.75,'#8c775f'],
 wardrobeWhite:['Armario blanco lacado','Dormitorio y despacho',1.80,.60,2.14,'#ebe6df'],
 vanityDesk:['Tocador con espejo','Dormitorio y despacho',1.12,.47,1.43,'#c2a789'],
 crib:['Cuna infantil','Dormitorio y despacho',.76,1.38,.95,'#dcd3bd'],
 laundryTower:['Torre lavadora y secadora','Lavadero',.65,.68,1.76,'#e1e6e5'],
 dishwasher:['Lavavajillas','Cocina',.60,.60,.85,'#bac5c7'],
 ovenTower:['Columna de horno','Cocina',.60,.62,2.12,'#bca98e'],
 kitchenCart:['Carrito auxiliar de cocina','Cocina',.76,.45,.90,'#ac9476'],
 bathCabinet:['Columna de baño','Baño',.38,.34,1.68,'#b6b3a5'],
 towelRack:['Toallero independiente','Baño',.52,.33,.94,'#9bacae'],
 freestandingTub:['Bañera exenta','Baño',.80,1.65,.60,'#f3f0e9'],
 outdoorSet:['Sofá de exterior','Terraza y jardín',1.95,.83,.80,'#b6a48b'],
 patioTable:['Mesa de jardín','Terraza y jardín',1.18,1.18,.75,'#ac916c'],
 tallPlanter:['Macetero alto','Terraza y jardín',.46,.46,1.22,'#85916d'],
 custom:['Elemento propio','Personalizado',1,1,.75,'#9bafb4'],
 pillar:['Pilar','Construcción',.30,.30,2.50,'#64748b'],
 beam:['Viga (representación en planta)','Construcción',2.50,.25,.30,'#64748b'],
 stairs:['Escalera','Construcción',.95,2.80,2.50,'#a8a29e'],
 picture:['Cuadro decorativo','Decoración y jardín',.80,.045,.58,'#b49772'],
 mirror:['Espejo de pared','Decoración y jardín',.55,.045,.80,'#b4c7cd'],
 plant:['Planta interior','Decoración y jardín',.55,.55,1.15,'#426f44'],
 planter:['Jardinera','Decoración y jardín',1.20,.42,.65,'#527851'],
 tree:['Árbol decorativo','Decoración y jardín',1.30,1.30,2.50,'#38643d'],
 coffeeTable:['Mesa de centro','Decoración y jardín',1.10,.60,.45,'#ad8359'],
 bench:['Banco de terraza','Decoración y jardín',1.45,.50,.85,'#ad8359'],
 chaise:['Sofá chaise longue','Salón moderno',2.75,1.55,.86,'#c7b9a2'],
 sectional:['Sofá modular en L','Salón moderno',3.10,1.90,.82,'#a4a89d'],
 bouclé:['Sillón bouclé','Salón moderno',.88,.82,.83,'#e1d7c6'],
 ottoman:['Puf tapizado','Salón moderno',.64,.64,.44,'#ab8c75'],
 nestingTable:['Mesas de centro nido','Salón moderno',1.18,.66,.48,'#c3a382'],
 sideboard:['Aparador de roble','Salón moderno',1.60,.45,.82,'#b89975'],
 bookcase:['Estantería abierta','Salón moderno',.90,.35,1.85,'#a68b70'],
 console:['Consola recibidor','Salón moderno',1.10,.36,.83,'#ad8d6a'],
 fireplace:['Chimenea eléctrica','Salón moderno',1.35,.32,.88,'#545653'],
 floorLamp:['Lámpara de pie','Decoración y jardín',.44,.44,1.63,'#d7c5a6'],
 oliveTree:['Olivo decorativo','Decoración y jardín',.80,.80,1.80,'#78835e'],
 vase:['Jarrón escultórico','Decoración y jardín',.34,.34,.65,'#c4b29b'],
 designerRug:['Alfombra de diseño','Decoración y jardín',2.00,2.80,.025,'#afaa99'],
 desk:['Escritorio moderno','Dormitorio y despacho',1.35,.65,.76,'#b59d7c'],
 officeChair:['Silla de oficina','Dormitorio y despacho',.62,.65,1.08,'#495351'],
 nightstand:['Mesilla de noche','Dormitorio y despacho',.48,.42,.52,'#ae906d'],
 dresser:['Cómoda','Dormitorio y despacho',1.20,.47,.86,'#b89c7e'],
 upholsteredBed:['Cama tapizada king size','Dormitorio y despacho',1.85,2.15,1.10,'#c6b8a5'],
 diningOval:['Mesa comedor ovalada','Comedor',1.85,.99,.76,'#ad8e6e'],
 diningChair:['Silla de comedor tapizada','Comedor',.51,.56,.88,'#acaa99'],
 barStool:['Taburete de isla','Comedor',.43,.45,.95,'#b89873'],
 outdoorChair:['Butaca de terraza','Decoración y jardín',.78,.80,.85,'#b1a38f'],
 outdoorLounger:['Tumbona moderna','Decoración y jardín',.74,1.92,.68,'#b0a38e'],
 rug:['Alfombra','Mobiliario',1.50,2.00,.025,'#b3a995'],
 tv:['Televisor con mueble','Mobiliario',1.45,.42,1.30,'#38444b'],
 sofa:['Sofá','Mobiliario',2.10,.85,.85,'#647e92'],
 armchair:['Sillón','Mobiliario',.90,.85,.90,'#647e92'],
 bed:['Cama doble','Mobiliario',1.50,2.00,.55,'#8fa6b6'],
 singleBed:['Cama individual','Mobiliario',.90,1.90,.55,'#8fa6b6'],
 table:['Mesa','Mobiliario',1.40,.80,.75,'#ad8359'],
 roundTable:['Mesa redonda','Mobiliario',1.10,1.10,.75,'#ad8359'],
 chair:['Silla','Mobiliario',.45,.45,.85,'#b59a79'],
 wardrobe:['Armario','Mobiliario',1.50,.60,2.10,'#bda98f'],
 counter:['Encimera / mueble cocina','Cocina',1.80,.60,.90,'#99a99f'],
 island:['Isla de cocina','Cocina',1.80,.90,.90,'#99a99f'],
 upperCabinet:['Mueble alto de cocina','Cocina',.80,.35,.72,'#b8c5bd'],
 sink:['Fregadero','Cocina',.80,.60,.90,'#98a9af'],
 hob:['Placa de cocina','Cocina',.60,.60,.90,'#6d7781'],
 fridge:['Frigorífico','Cocina',.60,.65,1.85,'#bac7cf'],
 washer:['Lavadora','Cocina',.60,.60,.85,'#c7d2dc'],
 toilet:['Inodoro','Baño',.38,.68,.78,'#dbe5e8'],
 basin:['Lavabo','Baño',.60,.48,.85,'#dbe5e8'],
 vanity:['Mueble de lavabo','Baño',.90,.48,.85,'#a2b9b1'],
 bidet:['Bidé','Baño',.38,.58,.40,'#dbe5e8'],
 showerColumn:['Columna de ducha','Baño',.24,.32,2.10,'#899fa9'],
 showerScreen:['Mampara de cristal','Baño',.90,.06,1.95,'#b9dbe0'],
 shower:['Plato de ducha','Baño',.90,.90,.10,'#abc8d1'],
 rectangularShower:['Plato de ducha rectangular','Baño',1.20,.80,.10,'#abc8d1'],
 bath:['Bañera','Baño',.75,1.70,.52,'#dbe5e8'],
 radiator:['Radiador','Instalaciones',.80,.12,.60,'#a1a1aa'],
 airConditioner:['Aire acondicionado','Instalaciones',.90,.23,.30,'#dbe5e8'],
 outlet:['Enchufe','Instalaciones',.16,.16,0,'#a16207','E'],
 switch:['Interruptor','Instalaciones',.16,.16,0,'#a16207','I'],
 light:['Punto de luz','Instalaciones',.22,.22,0,'#a16207','L'],
 water:['Toma de agua','Instalaciones',.18,.18,0,'#0369a1','A'],
 drain:['Desagüe','Instalaciones',.20,.20,0,'#0369a1','D']
};
let catalogKind='sofa',pickFilter='all',linkedWallGroup='',customTemplate=null;
const customImageCache=new Map();
const elements=plan=>plan?.elements||[];
const elementInfo=o=>elementCatalog[o.type]||['Elemento','Mobiliario',.5,.5,.5,'#8fa6b6'];
const elementName=o=>o.name||elementInfo(o)[0];
const layerOf=o=>elementInfo(o)[1]==='Instalaciones'?'installations':'objects';
const elementVisible=(o,plan=current)=>plan?.layers?.[layerOf(o)]!==false;
function elementPoint(o,x,y){
 const angle=(o.angle||0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 return {x:o.x+x*cs-y*sn,y:o.y+x*sn+y*cs};
}
function elementCorners(o,w=o.width,d=o.depth,cx=0,cy=0){
 return [[cx-w/2,cy-d/2],[cx+w/2,cy-d/2],[cx+w/2,cy+d/2],[cx-w/2,cy+d/2]].map(([x,y])=>elementPoint(o,x,y));
}
function elementLocal(o,p){
 const a=-(o.angle||0)*Math.PI/180,dx=p.x-o.x,dy=p.y-o.y;
 return {x:dx*Math.cos(a)-dy*Math.sin(a),y:dx*Math.sin(a)+dy*Math.cos(a)};
}
function newElement(type,p){
 const d=elementCatalog[type];if(!d)return null;
 if(type==='custom')return customTemplate?{...customTemplate,id:uid(),type,x:p.x,y:p.y,angle:0}:null;
 return {id:uid(),type,x:p.x,y:p.y,width:d[2],depth:d[3],height:d[4],angle:0,name:''};
}
function validElement(o){
 const info=elementCatalog[o.type];return !!info&&[o.x,o.y,o.width,o.depth,o.height,o.angle].every(Number.isFinite)&&
  Math.abs(o.x)<=10000&&Math.abs(o.y)<=10000&&o.width>=.02&&o.width<=100&&o.depth>=.02&&o.depth<=100&&o.height>=0&&o.height<=100&&
  (info[6]?o.height===0:o.height>=.01)&&o.angle>=0&&o.angle<=360;
}
function findElement(p,tolerance=7,filter='all'){
 let best=null;
 for(const o of elements(current)){
  if(!elementVisible(o)||filter!=='all'&&layerOf(o)!==filter)continue;
  const local=elementLocal(o,p),dx=Math.max(0,Math.abs(local.x)-o.width/2),dy=Math.max(0,Math.abs(local.y)-o.depth/2),d=Math.hypot(dx,dy)*scale;
  const center=Math.hypot(local.x,local.y)*scale;
  if(d<=tolerance&&(!best||d<best.d-1e-8||Math.abs(d-best.d)<1e-8&&center<best.center))best={o,d,center};
 }
 return best;
}
function pickPiece(p,filter=pickFilter,individual=false){
 // A full group must not swallow a direct hit on an individual opening or
 // object in normal Move mode. Explicit group selection remains available.
 if(!individual&&current.fullGroupId&&filter==='groups'){const group=pickGroup(p),obj=findElement(p,7);if(group?.id===current.fullGroupId||obj?.o.groupId===current.fullGroupId)return {kind:'group',id:current.fullGroupId};}
 const wallAllowed=['all','walls','partition','wall'].includes(filter),openAllowed=['all','openings'].includes(filter);
 const objectAllowed=['all','objects','installations'].includes(filter);
 const hits=wallAllowed?current.walls.filter(w=>filter!=='partition'&&filter!=='wall'||(w.kind||'wall')===filter).map(w=>({w,...distPointSegment(p,w)})).filter(h=>h.d*scale<=Math.max(9,(h.w.thickness||.15)*scale/2+3)).sort((a,b)=>a.d-b.d):[];
 const wall=hits[0],opening=openAllowed?findOpening(p,10):null,object=objectAllowed?findElement(p,7,filter==='all'?'all':filter):null;
 if(object&&(!wall||wall.d*scale>3)&&(!opening||opening.d>3))return {kind:'element',id:object.o.id};
 if(opening&&(!wall||opening.d<=wall.d*scale+.5))return {kind:'opening',id:opening.o.id};
 if(wall)return !individual&&filter==='all'&&wall.w.groupId?{kind:'group',id:wall.w.groupId}:{kind:'wall',id:wall.w.id};
 if(object)return {kind:'element',id:object.o.id};if(opening)return {kind:'opening',id:opening.o.id};
 if(!individual&&(filter==='all'||filter==='groups'))return pickGroup(p);
 return null;
}
function catalogOptions(){
 return [...new Set(Object.values(elementCatalog).map(x=>x[1]))].map(group=>'<optgroup label="'+safe(group)+'">'+Object.entries(elementCatalog).filter(([key,d])=>d[1]===group&&(key!=='custom'||customTemplate)).map(([k,d])=>'<option value="'+k+'" '+(k===catalogKind?'selected':'')+'>'+safe(d[0])+'</option>').join('')+'</optgroup>').join('');
}
function drawElement(c,g,o,showLabel){
 const pos=xy(o,g),d=elementInfo(o),w=o.width*scale,h=o.depth*scale,selectedHere=selected?.kind==='element'&&selected.id===o.id;
 c.save();c.translate(pos.x,pos.y);c.rotate((o.angle||0)*Math.PI/180);c.lineCap='round';c.lineJoin='round';
 c.strokeStyle=selectedHere?'#d97706':'#496174';c.lineWidth=selectedHere?2.5:1.25;c.fillStyle=d[5];
 const rect=(x,y,rw,rh,color=d[5])=>{if(rw<=0||rh<=0)return;c.fillStyle=color;c.fillRect(x,y,rw,rh);c.strokeRect(x,y,rw,rh)};
 const oval=(x,y,rx,ry,color='#eef5f8')=>{c.beginPath();c.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),0,0,Math.PI*2);c.fillStyle=color;c.fill();c.stroke()};
 if(d[6]){
  const r=Math.max(8,Math.min(14,Math.max(w,h)/2));oval(0,0,r,r,'#fff');c.fillStyle=d[5];c.font='bold '+Math.max(10,r)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(d[6],0,0);
 }else{
  if(!['plant','planter','tree','roundTable'].includes(o.type)&&!(o.type==='custom'&&o.customShape==='round'))rect(-w/2,-h/2,w,h,d[5]);
  switch(o.type){
   case 'custom':{if(o.customShape==='round')oval(0,0,w/2,h/2,'#b3c2c6');else if(o.customShape==='pool'){rect(-w/2,-h/2,w,h,'#e1e9e9');rect(-w*.45,-h*.45,w*.9,h*.9,'#83cbdc')}if(validCustomImage(o.customImage)){let img=customImageCache.get(o.customImage);if(!img){img=new Image();customImageCache.set(o.customImage,img);if(customImageCache.size>30)customImageCache.delete(customImageCache.keys().next().value);img.onload=()=>{if(root&&current&&!drag)draw()};img.src=o.customImage}if(img.complete&&img.naturalWidth)c.drawImage(img,-w/2,-h/2,w,h)}break}
   case 'plant':case 'planter':case 'tree':{if(o.type==='planter')rect(-w*.48,-h*.46,w*.96,h*.92,'#a69179');else oval(0,0,w*.29,h*.29,'#b49a7f');for(let i=0;i<8;i++){const a=i*Math.PI/4;oval(Math.cos(a)*w*.23,Math.sin(a)*h*.23,w*.19,h*.18,i%2?'#79a05f':'#48784c')}oval(0,0,w*.19,h*.19,'#638e52');break}
    case 'coffeeTable':rect(-w*.46,-h*.46,w*.92,h*.92,'#d7ba92');break;
    case 'bench':rect(-w*.46,-h*.43,w*.92,h*.20,'#9b795a');break;
    case 'pillar':c.beginPath();c.moveTo(-w/2,-h/2);c.lineTo(w/2,h/2);c.moveTo(w/2,-h/2);c.lineTo(-w/2,h/2);c.stroke();break;
   case 'stairs':{const count=Math.max(3,Math.min(20,Math.round(o.height/.18)));for(let i=1;i<count;i++){const y=-h/2+i*h/count;c.beginPath();c.moveTo(-w/2,y);c.lineTo(w/2,y);c.stroke()}c.beginPath();c.moveTo(0,h*.36);c.lineTo(0,-h*.35);c.lineTo(-w*.16,-h*.23);c.moveTo(0,-h*.35);c.lineTo(w*.16,-h*.23);c.stroke();break}
   case 'chaise':case 'sectional':case 'bouclé':case 'outdoorChair':case 'armchair':case 'sofa':rect(-w*.44,-h*.4,w*.88,h*.24,'#526e83');rect(-w*.46,-h*.15,w*.13,h*.56,'#526e83');rect(w*.33,-h*.15,w*.13,h*.56,'#526e83');c.beginPath();c.moveTo(0,-h*.15);c.lineTo(0,h*.42);c.stroke();break;
   case 'bed':case 'singleBed':rect(-w*.45,-h*.43,w*.9,h*.88,'#e1e9ed');rect(-w*.37,-h*.37,w*.32,h*.16,'#fff');if(o.type==='bed')rect(w*.05,-h*.37,w*.32,h*.16,'#fff');rect(-w*.43,-h*.12,w*.86,h*.52,'#afc1cb');break;
   case 'roundTable':oval(0,0,w*.48,h*.48,'#c6a579');break;case 'table':rect(-w*.46,-h*.46,w*.92,h*.92,'#c6a579');break;
   case 'chair':rect(-w*.43,-h*.43,w*.86,h*.20,'#9b795a');break;
   case 'wardrobe':case 'counter':case 'island':case 'upperCabinet':for(let i=1;i<3;i++){c.beginPath();c.moveTo(-w/2+i*w/3,-h/2);c.lineTo(-w/2+i*w/3,h/2);c.stroke()}break;
   case 'sink':case 'basin':case 'vanity':case 'bidet':oval(0,0,w*.34,h*.32,'#e9f2f4');oval(0,0,Math.max(1,w*.04),Math.max(1,h*.04),'#64748b');break;
   case 'hob':for(const x of [-.23,.23])for(const y of [-.23,.23])oval(x*w,y*h,w*.17,h*.17,'#384350');break;
   case 'toilet':rect(-w*.43,-h*.45,w*.86,h*.27,'#f8fafc');oval(0,h*.10,w*.34,h*.31,'#f8fafc');oval(0,h*.10,w*.19,h*.18,'#d2dee4');break;
   case 'bath':oval(0,0,w*.37,h*.42,'#f8fafc');break;
   case 'rectangularShower':case 'shower':c.beginPath();c.moveTo(-w/2,-h/2);c.lineTo(w/2,h/2);c.moveTo(w/2,-h/2);c.lineTo(-w/2,h/2);c.stroke();oval(0,0,Math.max(1,w*.06),Math.max(1,h*.06));break;
   case 'rug':rect(-w*.45,-h*.45,w*.9,h*.9,'#d7cbbc');break;
   case 'showerColumn':oval(0,0,w*.35,h*.23,'#bccdd1');break;
   case 'tv':rect(-w*.45,-h*.08,w*.9,h*.16,'#202e37');break;
   case 'showerScreen':rect(-w*.47,-h*.25,w*.94,h*.5,'#c7e4eb');break;
   case 'washer':oval(0,0,w*.35,h*.35,'#f8fafc');oval(0,0,w*.23,h*.23,'#94a3b8');break;
   case 'fridge':c.beginPath();c.moveTo(-w/2,-h*.12);c.lineTo(w/2,-h*.12);c.stroke();break;
   case 'radiator':for(let i=1;i<6;i++){c.beginPath();c.moveTo(-w/2+w*i/6,-h/2);c.lineTo(-w/2+w*i/6,h/2);c.stroke()}break;
  }
 }
 if(selectedHere&&!d[6]){c.setLineDash([4,3]);c.strokeStyle='#d97706';c.strokeRect(-w/2-3,-h/2-3,w+6,h+6)}
 c.restore();
 if(showLabel&&!d[6]){c.save();c.font='10px sans-serif';c.textAlign='center';c.textBaseline='top';c.fillStyle='#15364b';c.strokeStyle='#fff';c.lineWidth=3;const text=elementName(o);c.strokeText(text,pos.x,pos.y+Math.max(w,h)/2+4);c.fillText(text,pos.x,pos.y+Math.max(w,h)/2+4);c.restore()}
}
// Subpiezas sencillas a escala para que la maqueta muestre mobiliario, no solo el perímetro.
function elementParts(o){
 if(elementInfo(o)[6])return [];
 const base=modernBase[o.type];if(base)return elementParts({...o,type:base});
 if(o.type==='custom'&&o.customShape==='pool')return [{corners:elementCorners(o),z0:0,z1:o.height,color:'#cdd8dd'},{corners:elementCorners(o,o.width*.90,o.depth*.90),z0:o.height,z1:o.height+.005,color:'#83cbdc'}];
 if(o.type==='custom'&&o.customShape==='desk')return elementParts({...o,type:'table'});
 if(o.type==='custom'&&o.customShape==='round')return [{corners:Array.from({length:24},(_,i)=>elementPoint(o,o.width/2*Math.cos(i*Math.PI/12),o.depth/2*Math.sin(i*Math.PI/12))),z0:0,z1:o.height,color:elementInfo(o)[5]}];
 if(isWallDecor(o.type))return [{corners:elementCorners(o),z0:1.55-o.height/2,z1:1.55+o.height/2,color:elementInfo(o)[5],elementId:o.id}];
 if(o.type==='upperCabinet'||o.type==='airConditioner'||o.type==='beam'){const z=o.type==='beam'?2.15:o.type==='upperCabinet'?1.45:2.05;return [{corners:elementCorners(o),z0:z,z1:z+o.height,color:elementInfo(o)[5],elementId:o.id}]}
 if(o.type==='roundTable'){const parts=[];const ring=Array.from({length:24},(_,i)=>elementPoint(o,o.width/2*Math.cos(i*Math.PI/12),o.depth/2*Math.sin(i*Math.PI/12)));parts.push({corners:elementCorners(o,o.width*.15,o.depth*.15),z0:0,z1:o.height*.9,color:'#715745'},{corners:ring,z0:o.height*.9,z1:o.height,color:elementInfo(o)[5]});return parts}
 if(o.type==='bidet')return elementParts({...o,type:'basin'});
 if(o.type==='island'||o.type==='vanity'||o.type==='rectangularShower')return elementParts({...o,type:({island:'counter',vanity:'basin',rectangularShower:'shower'})[o.type]});
 const w=o.width,d=o.depth,h=o.height,color=elementInfo(o)[5],parts=[];
 const box=(cx,cy,width,depth,z0,z1,tone=color)=>{if(width>0&&depth>0&&z1>z0)parts.push({corners:elementCorners(o,width,depth,cx,cy),z0,z1,color:tone,elementId:o.id})};
 const legs=(top,tone='#715745')=>{for(const x of [-.40,.40])for(const y of [-.40,.40])box(w*x,d*y,w*.085,d*.085,0,top,tone)};
 const fronts=(count,z0,z1,tone='#d5bc98')=>{for(let i=0;i<count;i++){const x=w*((i+.5)/count-.5);box(x,d*.465,w/count*.95,d*.065,z0,z1,tone);box(x+w/count*.26,d*.492,w/count*.07,d*.016,z1-(z1-z0)*.20,z1-(z1-z0)*.09,'#635b53')}};
 const top=(tone='#efeee7')=>box(0,0,w,d,h*.94,h,tone);
 if(o.type==='stairs'){const steps=Math.max(3,Math.min(20,Math.round(h/.18)));for(let i=0;i<steps;i++)box(0,d/2-d*(i+.5)/steps,w,d/steps,0,h*(i+1)/steps,'#b7b0a7');}
 else if(o.type==='table'||o.type==='coffeeTable'){legs(h*.88);box(0,0,w,d,h*.88,h,'#caab83');}
 else if(o.type==='chair'||o.type==='bench'){legs(h*.52);box(0,0,w,d,h*.50,h*.60,'#d3b58f');box(0,-d*.42,w,d*.15,h*.58,h,'#b08d69');}
 else if(['sofa','armchair'].includes(o.type)){
  legs(h*.11,'#514138');box(0,0,w,d,h*.10,h*.45,'#607e89');
  box(0,-d*.405,w,d*.19,h*.43,h,'#55727f');
  for(const x of [-.44,.44])box(w*x,d*.045,w*.12,d*.90,h*.43,h*.80,'#688692');
  const n=o.type==='sofa'?3:1;
  for(let i=0;i<n;i++){const x=w*.75*((i+.5)/n-.5);box(x,d*.07,w*.73/n,d*.69,h*.44,h*.57,'#9cb6bd');box(x,-d*.31,w*.72/n,d*.13,h*.57,h*.94,'#89a5af');}
 }
 else if(['bed','singleBed'].includes(o.type)){
  legs(h*.13);box(0,0,w,d,h*.10,h*.49,'#b69c7e');box(0,0,w*.97,d*.96,h*.49,h*.78,'#f3eee6');
  box(0,-d*.46,w,d*.08,h*.27,h,'#a8876a');
  box(0,d*.09,w*.91,d*.72,h*.78,h*.87,'#a5bac6');
  box(0,d*.34,w*.91,d*.16,h*.87,h*.90,'#69899c');
  const n=o.type==='bed'?2:1;
  for(let i=0;i<n;i++)box(w*.78*((i+.5)/n-.5),-d*.29,w*.72/n,d*.185,h*.78,h*.97,'#fffdf7');
 }
 else if(o.type==='wardrobe'){
  box(0,-d*.05,w,d*.90,0,h,'#b79b7b');fronts(Math.max(2,Math.min(5,Math.round(w/.48))),h*.06,h*.97,'#dec6a6');
 }
 else if(['counter','sink','hob'].includes(o.type)){
  box(0,-d*.05,w,d*.90,0,h*.94,'#77948b');fronts(Math.max(1,Math.min(5,Math.round(w/.50))),h*.08,h*.87,'#a8bfb4');box(0,0,w,d,h*.94,o.type==='counter'?h:h*.96,o.type==='hob'?'#d7ded9':'#f4f0e7');
  if(o.type==='sink'){box(0,0,w*.62,d*.62,h*.96,h*.985,'#83979e');box(0,0,w*.50,d*.47,h*.985,h,'#b3c1c5')}
  if(o.type==='hob')for(const x of [-.24,.24])for(const y of [-.23,.23])box(w*x,d*y,w*.33,d*.33,h*.965,h,'#374650');
 }
 else if(o.type==='fridge'||o.type==='washer'){
  box(0,-d*.05,w,d*.90,0,h,'#c6d1d6');box(0,d*.475,w*.94,d*.05,h*.04,h*.97,'#e5e9e9');box(w*.32,d*.493,w*.055,d*.014,h*.46,h*.76,'#7c9098');
  if(o.type==='fridge')box(0,d*.493,w*.93,d*.013,h*.31,h*.34,'#8e9ba3');
  else{box(0,d*.493,w*.57,d*.014,h*.24,h*.75,'#879da7');box(0,d*.493,w*.45,d*.014,h*.29,h*.70,'#627b89')}
 }
 else if(o.type==='toilet'){box(0,d*.08,w*.65,d*.55,0,h*.52,'#dce4e4');box(0,-d*.30,w,d*.34,0,h,'#f5f5ee');box(0,d*.08,w*.94,d*.61,h*.46,h*.60,'#faf9f2');box(0,d*.08,w*.68,d*.43,h*.58,h*.60,'#aebfbe')}
 else if(o.type==='basin'){box(0,-d*.04,w*.83,d*.80,0,h*.83,'#a2b9b1');box(0,0,w,d,h*.83,h*.965,'#f5f5ed');box(0,0,w*.64,d*.58,h*.965,h,'#b4c7c8')}
 else if(o.type==='tv'){box(0,0,w,d,0,h*.36,'#b18b67');box(0,0,w*.95,d*.13,h*.445,h,'#293943');box(0,0,w*.085,d*.18,h*.36,h*.46,'#343b3c')}
 else if(o.type==='showerScreen'){box(0,0,w,d,0,h,'#b9dbe0')}
 else if(o.type==='bath'||o.type==='shower'){box(0,0,w,d,0,h*.86,'#e1e9e7');box(0,0,w,d,h*.86,h*.965,'#f7f8f2');box(0,0,w*.73,d*.78,h*.965,h,'#a5c5c6')}
 else box(0,0,w,d,0,h);
 return parts;
}
// Mallas de presentación en coordenadas reales. No alteran las piezas técnicas ni sus mediciones.
const wallDecorTypes=['picture','mirror','wallClock','wallArt','wallMirrorRound','wallShelf','wallSconce','wallPanel'];
const isWallDecor=type=>wallDecorTypes.includes(type);
const modernBase={readingChair:'armchair',glassTable:'coffeeTable',mediaUnit:'wardrobe',displayCabinet:'wardrobe',shoeCabinet:'wardrobe',coatStand:'plant',wardrobeWhite:'wardrobe',vanityDesk:'table',crib:'bed',laundryTower:'washer',dishwasher:'washer',ovenTower:'wardrobe',kitchenCart:'table',bathCabinet:'wardrobe',towelRack:'chair',freestandingTub:'bath',outdoorSet:'sofa',patioTable:'roundTable',tallPlanter:'plant',chaise:'sofa',sectional:'sofa',bouclé:'armchair',ottoman:'armchair',nestingTable:'coffeeTable',sideboard:'wardrobe',bookcase:'wardrobe',console:'table',fireplace:'tv',floorLamp:'plant',oliveTree:'tree',vase:'plant',designerRug:'rug',desk:'table',officeChair:'chair',nightstand:'wardrobe',dresser:'wardrobe',upholsteredBed:'bed',diningOval:'roundTable',diningChair:'chair',barStool:'chair',outdoorChair:'armchair',outdoorLounger:'bench'};
function visualElementFaces(o,detail=true){
 if(elementInfo(o)[6])return [];
 if(['island','vanity','rectangularShower','bidet'].includes(o.type))return visualElementFaces({...o,type:({island:'counter',vanity:'basin',rectangularShower:'shower',bidet:'basin'})[o.type]},detail);
 const w=o.width,d=o.depth,h=o.height,out=[],N=detail?20:12;
 const v=(x,y,z)=>({...elementPoint(o,x,y),z});
 const theme=window.LQDDPlanDesigner?.themes?.[o.designTheme];
 const face=(points,color,material='matte',alpha=1)=>{
  const tone=theme?.[material];if(tone&&/^#[a-f0-9]{6}$/i.test(color)&&['wood','fabric'].includes(material)){
   const n=parseInt(color.slice(1),16),l=.2126*(n>>16)+.7152*((n>>8)&255)+.0722*(n&255);
   if(l<235&&l>65){const base=parseInt(tone.slice(1),16),factor=Math.max(.56,Math.min(1.34,l/165));color='#'+[base>>16,(base>>8)&255,base&255].map(v=>Math.min(255,Math.round(v*factor)).toString(16).padStart(2,'0')).join('')}
  }
  out.push({points,color,material,alpha});
 };
 // Aro con esquinas redondeadas, con el mismo número de vértices que una elipse.
 function ring(cx,cy,width,depth,z,round=1){
  const pts=[],n=N/4,r=Math.min(width,depth)*Math.max(0,Math.min(1,round))/2;
  if(round===1){for(let i=0;i<N;i++){const a=i*2*Math.PI/N;pts.push(v(cx+width/2*Math.cos(a),cy+depth/2*Math.sin(a),z))}return pts}
  for(let q=0;q<4;q++){const a0=q*Math.PI/2,px=(q===0||q===3?1:-1)*(width/2-r),py=(q<2?1:-1)*(depth/2-r);for(let i=0;i<n;i++){const a=a0+i*Math.PI/2/(n-1);pts.push(v(cx+px+r*Math.cos(a),cy+py+r*Math.sin(a),z))}}
  return pts;
 }
 function connect(a,b,color,material){for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],color,material)}}
 function profile(cx,cy,layers,color,material='matte',round=1,cap=true){
  const rings=layers.map(([ww,dd,z])=>ring(cx,cy,ww,dd,z,round));
  for(let i=1;i<rings.length;i++)connect(rings[i-1],rings[i],color,material);
  if(cap)face(rings.at(-1),color,material);
  return rings;
 }
 function rounded(cx,cy,ww,dd,z0,z1,color,material='matte',round=.22){
  if(!(ww>0&&dd>0&&z1>z0))return;
  const b=Math.min(ww,dd,(z1-z0)*2)*.12;
  profile(cx,cy,[[ww-b,dd-b,z0],[ww,dd,z0+b*.5],[ww,dd,z1-b*.5],[ww-b,dd-b,z1]],color,material,round);
 }
 function box(cx,cy,ww,dd,z0,z1,color,material='matte'){
  const p=elementCorners(o,ww,dd,cx,cy),a=p.map(p=>({...p,z:z0})),b=p.map(p=>({...p,z:z1}));face(b,color,material);connect(a,b,color,material);
 }
 function bowl(cx,cy,outerW,outerD,z0,z1,innerW,innerD,floor,color='#f4f4ef',round=1){
  const a=profile(cx,cy,[[outerW*.78,outerD*.78,z0],[outerW,outerD,z0+(z1-z0)*.46],[outerW,outerD,z1-(z1-z0)*.07],[outerW*.95,outerD*.95,z1]],color,'ceramic',round,false).at(-1);
  const b=ring(cx,cy,innerW,innerD,z1,round),lip=ring(cx,cy,innerW*.95,innerD*.95,z1-(z1-z0)*.10,round),bottom=ring(cx,cy,innerW*.48,innerD*.48,floor,round);
  connect(a,b,color,'ceramic');connect(b,lip,'#e1e9e9','ceramic');connect(lip,bottom,'#aebfc2','ceramic');face(bottom,'#b8cbd0','ceramic');
 }
 function tap(cx,cy,z0,z1,size){
  profile(cx,cy,[[size*1.6,size*1.6,z0],[size*1.25,size*1.25,z0+.025*(z1-z0)],[size,size,z1]],'#9aaeb5','metal');
  rounded(cx,cy+size*.7,size,size*2.7,z1-(z1-z0)*.28,z1,'#b2c5ca','metal',.55);
 }
 const porcelain='#f6f7f3',metal='#9eafb5',wood='#b18b67',dark='#343b3c';
 switch(o.type){
  case 'wallClock':case 'wallMirrorRound':{
   const z=1.55,front=d*.5;
   const disk=(rad,tone,offset)=>face(Array.from({length:28},(_,i)=>v(w*rad*Math.cos(i*Math.PI/14),front+offset,z+h*rad*Math.sin(i*Math.PI/14))),tone,o.type==='wallMirrorRound'?'screen':'matte');
   disk(.5,'#836c50',0);disk(.45,o.type==='wallClock'?'#f0eadc':'#bad0d4',.002);
   if(o.type==='wallClock'){for(let i=0;i<12;i++){const a=i*Math.PI/6,x=w*.38*Math.cos(a),q=z+h*.38*Math.sin(a);face([v(x-w*.012,front+.004,q-h*.012),v(x+w*.012,front+.004,q-h*.012),v(x+w*.012,front+.004,q+h*.012),v(x-w*.012,front+.004,q+h*.012)],dark)}
    face([v(-w*.015,front+.005,z),v(w*.015,front+.005,z),v(w*.015,front+.005,z+h*.26),v(-w*.015,front+.005,z+h*.26)],dark);
    face([v(0,front+.006,z-h*.015),v(w*.26,front+.006,z-h*.09),v(w*.27,front+.006,z-h*.06),v(0,front+.006,z+h*.015)],dark);}
   break;
  }
  case 'wallArt':{
   for(let i=0;i<3;i++){const x=w*((i+.5)/3-.5),z=1.55-h/2;box(x,0,w*.30,d,z,z+h,'#8b745c','wood');
    face([v(x-w*.135,d*.51,z+h*.04),v(x+w*.135,d*.51,z+h*.04),v(x+w*.135,d*.51,z+h*.96),v(x-w*.135,d*.51,z+h*.96)],['#d8cbb7','#e8d8c6','#b6c0b4'][i]);
    face([v(x-w*.135,d*.52,z+h*.12),v(x+w*.135,d*.52,z+h*.72),v(x+w*.135,d*.52,z+h*.12)],['#797f69','#9e6754','#667f84'][i]);}break;
  }
  case 'wallShelf':{
   const z=1.55-h/2;box(0,0,w,d,z,z+.045,'#c2a17a','wood');
   for(let i=0;i<4;i++){const x=w*(-.36+i*.13);box(x,-d*.05,w*.085,d*.68,z+.045,z+h*(.62+i%2*.18),['#788b83','#d6c3a2','#778287','#b58c78'][i]);}
   profile(w*.30,0,[[w*.16,d*.66,z+.045],[w*.20,d*.82,z+h*.38],[w*.12,d*.55,z+h*.72]],'#e3d8c5','ceramic');break;
  }
  case 'wallSconce':{
   const z=1.55-h/2;box(0,-d*.35,w*.32,d*.25,z+h*.15,z+h*.85,'#75664e','metal');
   profile(0,d*.12,[[w*.62,d*.63,z+h*.06],[w*.94,d*.87,z+h*.28],[w*.80,d*.78,z+h*.92]],'#f6e5c4','fabric');break;
  }
  case 'wallPanel':{
   const z=Math.max(.08,1.35-h/2);box(0,-d*.22,w,d*.52,z,z+h,'#53504a');for(let i=0;i<18;i++)box(w*((i+.5)/18-.5),d*.20,w*.035,d*.55,z,z+h,'#b99268','wood');break;
  }
  case 'readingChair':out.push(...visualElementFaces({...o,type:'bouclé'},detail));break;
  case 'outdoorSet':out.push(...visualElementFaces({...o,type:'sofa'},detail));break;
  case 'patioTable':out.push(...visualElementFaces({...o,type:'roundTable'},detail));break;
  case 'tallPlanter':out.push(...visualElementFaces({...o,type:'plant'},detail));break;
  case 'glassTable':{
   for(const x of [-.40,.40])for(const y of [-.35,.35])box(w*x,d*y,w*.04,d*.06,0,h*.93,'#494c4a','metal');
   const a=ring(0,0,w,d,h,.25);face(a,'#b6d2d3','glass',.53);break;}
  case 'mediaUnit':case 'shoeCabinet':case 'bathCabinet':case 'wardrobeWhite':case 'ovenTower':{
   const tint=o.type==='wardrobeWhite'?'#e4e0d9':o.type==='mediaUnit'?'#9b7756':'#b89f80',mat=o.type==='wardrobeWhite'?'matte':'wood';
   rounded(0,0,w,d,0,h,tint,mat,.08);const n=o.type==='mediaUnit'?3:o.type==='wardrobeWhite'?3:1;
   for(let i=0;i<n;i++){const x=w*((i+.5)/n-.5);box(x,d*.48,w*.94/n,d*.035,h*.035,h*.97,tint,mat);box(x+w*.26/n,d*.50,w*.035,d*.024,h*.44,h*.61,'#777773','metal');}
   if(o.type==='shoeCabinet'||o.type==='bathCabinet')for(const z of [.33,.66])box(0,d*.504,w*.95,d*.008,h*z,h*(z+.012),'#6b6258');
   if(o.type==='ovenTower'){box(0,d*.505,w*.90,d*.012,h*.43,h*.69,'#292f34','screen');box(0,d*.51,w*.68,d*.014,h*.65,h*.68,'#b0b2ad','metal');}break;
  }
  case 'displayCabinet':{
   box(0,-d*.44,w,d*.08,0,h,'#987752','wood');for(const x of [-.46,.46])box(w*x,0,w*.08,d,0,h,'#987752','wood');
   for(let i=0;i<5;i++){const z=h*i*.245;box(0,0,w,d,z,z+h*.02,'#c6a987','wood');}
   face([v(-w*.45,d*.49,h*.04),v(w*.45,d*.49,h*.04),v(w*.45,d*.49,h*.96),v(-w*.45,d*.49,h*.96)],'#c6dde0','glass',.3);break;
  }
  case 'coatStand':{
   profile(0,0,[[w*.92,d*.92,0],[w*.92,d*.92,.045]],'#54544c','metal');
   profile(0,0,[[w*.12,d*.12,.04],[w*.12,d*.12,h]],'#b39670','wood');
   for(let i=0;i<4;i++)box(i%2?w*.25:0,i%2?0:d*.25,w*(i%2?.44:.09),d*(i%2?.09:.44),h*(.72+i*.06),h*(.75+i*.06),'#9d805e','wood');break;
  }
  case 'vanityDesk':{
   out.push(...visualElementFaces({...o,type:'desk',height:.77},detail));const z=.8;
   box(0,-d*.39,w*.65,d*.09,z,h,'#a28463','wood');face([v(-w*.30,-d*.33,z+.03),v(w*.30,-d*.33,z+.03),v(w*.30,-d*.33,h-.03),v(-w*.30,-d*.33,h-.03)],'#b9cdd0','screen');break;
  }
  case 'crib':{
   rounded(0,0,w*.88,d*.9,h*.20,h*.39,'#eee8df','fabric',.12);
   for(const x of [-.46,.46]){box(w*x,0,w*.07,d,h*.92,h,'#bca585','wood');for(let i=0;i<12;i++)box(w*x,d*((i+.5)/12-.5),w*.045,d*.028,h*.19,h*.93,'#d6c5a6','wood');}
   for(const y of [-.46,.46])box(0,d*y,w,d*.085,0,h,'#c0aa8a','wood');break;
  }
  case 'laundryTower':{
   for(let i=0;i<2;i++){const z=h*i/2;for(const f of visualElementFaces({...o,type:'washer',height:h/2},detail))out.push({...f,points:f.points.map(p=>({...p,z:p.z+z}))});}break;
  }
  case 'dishwasher':{
   rounded(0,0,w,d,0,h,'#c6caca','metal',.09);box(0,d*.49,w*.92,d*.02,h*.10,h*.91,'#b9bfc1','metal');box(0,d*.51,w*.56,d*.025,h*.82,h*.86,dark,'metal');break;
  }
  case 'kitchenCart':{
   for(const x of [-.42,.42])for(const y of [-.38,.38]){box(w*x,d*y,w*.06,d*.08,0,h,'#6d665c','metal');profile(w*x,d*y,[[w*.11,d*.14,0],[w*.11,d*.14,.065]],dark,'metal');}
   for(const z of [.2,.55,.95])box(0,0,w,d,h*z,h*(z+.04),'#c4a781','wood');break;
  }
  case 'towelRack':{
   for(const x of [-.43,.43])box(w*x,0,w*.055,d,0,h,'#9daead','metal');
   for(const z of [.46,.72,.95])box(0,0,w,d*.12,h*z,h*(z+.035),'#a6b5b5','metal');box(w*.12,0,w*.48,d*.11,h*.31,h*.91,'#dcd8cb','fabric');break;
  }
  case 'freestandingTub':bowl(0,0,w,d,0,h,w*.85,d*.86,h*.20,porcelain,.80);break;
  case 'chaise':case 'sectional':{
   const mainDepth=Math.min(.91,d*.58),main={...o,type:'sofa',depth:mainDepth,...elementPoint(o,0,-(d-mainDepth)/2)};
   out.push(...visualElementFaces(main,detail));
   const width=w*(o.type==='sectional'?.39:.35),x=w/2-width/2,y=mainDepth/2;
   rounded(x,y,width,d-mainDepth,0,h*.12,'#52483d','wood',.25);
   rounded(x,y,width,d-mainDepth,h*.12,h*.43,'#a99d8d','fabric',.35);
   rounded(x,y,width*.95,(d-mainDepth)*.94,h*.43,h*.59,'#d9cdb9','fabric',.45);break;
  }
  case 'bouclé':case 'outdoorChair':{
   const tint=o.type==='bouclé'?'#e7ded0':'#b8a991',frame=o.type==='bouclé'?'#aa9479':'#8c6b4d';
   for(const x of [-.35,.35])for(const y of [-.34,.34])rounded(w*x,d*y,w*.075,d*.075,0,h*.18,frame,'wood');
   rounded(0,0,w*.92,d*.9,h*.16,h*.48,tint,'fabric',.75);
   rounded(0,-d*.33,w*.93,d*.32,h*.43,h,tint,'fabric',.80);
   for(const x of [-.38,.38])rounded(w*x,0,w*.23,d*.69,h*.40,h*.76,tint,'fabric',.85);
   rounded(0,d*.06,w*.65,d*.57,h*.46,h*.58,'#f1e7db','fabric',.75);break;
  }
  case 'ottoman':profile(0,0,[[w*.65,d*.65,0],[w*.92,d*.92,h*.08],[w,d,h*.22],[w,d,h*.85],[w*.87,d*.87,h]],'#b99b87','fabric');break;
  case 'nestingTable':{
   for(const [x,y,a,z] of [[-.18,-.05,.63,1],[.28,.12,.43,.72]]){
    profile(w*x,d*y,[[w*a*.12,d*a*.12,0],[w*a*.12,d*a*.12,h*z*.87]],'#60574a','metal');
    profile(w*x,d*y,[[w*a,d*a,h*z*.87],[w*a,d*a,h*z]],z===1?'#e2d9c7':'#b18c65',z===1?'stone':'wood');
   }break;
  }
  case 'sideboard':case 'nightstand':case 'dresser':{
   for(const x of [-.42,.42])for(const y of [-.36,.36])rounded(w*x,d*y,w*.055,d*.07,0,h*.17,'#4e4c44','metal');
   rounded(0,0,w,d,h*.15,h*.96,'#ab8964','wood',.12);
   const count=o.type==='sideboard'?3:1,rows=o.type==='sideboard'?1:o.type==='dresser'?3:2;
   for(let i=0;i<count;i++)for(let j=0;j<rows;j++){const x=w*((i+.5)/count-.5),z=h*(.19+j*.72/rows);
    rounded(x,d*.467,w*.94/count,d*.064,z,z+h*.67/rows,'#d3b792','wood',.12);
    rounded(x,d*.50,w*.24/count,d*.032,z+h*.57/rows,z+h*.61/rows,'#5e5749','metal');
   }box(0,0,w,d,h*.96,h,'#e5dacc','stone');break;
  }
  case 'bookcase':
   for(const x of [-.47,.47])box(w*x,0,w*.055,d,0,h,'#56564e','metal');
   for(let j=0;j<5;j++){const z=h*(.05+j*.23);box(0,0,w,d,z,z+h*.025,'#c39d74','wood');
    if(j<4)for(let k=0;k<4;k++){const x=w*(-.39+k*.085);box(x,-d*.05,w*.07,d*.56,z+h*.025,z+h*(.12+(k%3)*.035),['#8e9b91','#ddd2bd','#9b765b','#737c79'][k],'matte')}
   }break;
  case 'console':case 'desk':
   for(const x of [-.42,.42])for(const y of [-.39,.39])box(w*x,d*y,w*.045,d*.065,0,h*.93,'#4c504c','metal');
   rounded(0,0,w,d,h*.91,h,'#cbab80','wood',.11);
   if(o.type==='desk'){box(w*.30,-d*.04,w*.30,d*.84,h*.59,h*.91,'#b29a7a','wood');for(let i=0;i<2;i++)box(w*.30,d*.4,w*.25,d*.03,h*(.65+i*.12),h*(.67+i*.12),'#62594e','metal')}break;
  case 'fireplace':
   rounded(0,0,w,d,0,h,'#4d4d47','stone',.08);box(0,d*.493,w*.82,d*.015,h*.15,h*.70,'#232a2d','screen');
   for(let i=0;i<8;i++){const x=w*(-.32+i*.09),z=h*(.23+(i%3)*.045);face([v(x-w*.045,d*.505,h*.18),v(x+w*.045,d*.505,h*.18),v(x,d*.505,z+h*.14)],i%2?'#e6a358':'#b36a3b','matte')}break;
  case 'floorLamp':
   profile(0,0,[[w*.72,d*.72,0],[w*.72,d*.72,h*.026]],'#55564e','metal');
   profile(0,0,[[w*.085,d*.085,h*.026],[w*.085,d*.085,h*.84]],'#766a51','metal');
   profile(0,0,[[w*.94,d*.94,h*.77],[w*.66,d*.66,h]],'#eee0c8','fabric');break;
  case 'vase':profile(0,0,[[w*.54,d*.54,0],[w*.85,d*.85,h*.20],[w,d,h*.46],[w*.52,d*.52,h*.79],[w*.48,d*.48,h]],'#d5c7b5','ceramic');break;
  case 'oliveTree':out.push(...visualElementFaces({...o,type:'tree'},detail));break;
  case 'designerRug':
   rounded(0,0,w,d,0,h*.82,'#c6baa5','fabric',.09);
   for(let i=0;i<7;i++)box(w*(-.42+i*.14),0,w*.06,d*.88,h*.82,h,i%2?'#9b927f':'#e5dac8','fabric');break;
  case 'officeChair':case 'diningChair':case 'barStool':{
   const seat=o.type==='barStool'?.73:.51,metallic=o.type==='officeChair';
   if(metallic){profile(0,0,[[w*.16,d*.16,.04],[w*.16,d*.16,h*seat]],dark,'metal');for(let i=0;i<5;i++){const a=i*2*Math.PI/5;profile(Math.cos(a)*w*.36,Math.sin(a)*d*.36,[[w*.17,d*.17,0],[w*.17,d*.17,.08]],dark,'metal');box(Math.cos(a)*w*.18,Math.sin(a)*d*.18,w*.29,d*.12,.07,.12,dark,'metal')}}
   else for(const x of [-.37,.37])for(const y of [-.36,.36])rounded(w*x,d*y,w*.065,d*.065,0,h*seat,'#80684d','wood');
   rounded(0,0,w,d,h*seat,h*(seat+.10),metallic?'#565e5b':'#bdb3a2','fabric',.45);
   rounded(0,-d*.37,w*.91,d*.22,h*(seat+.12),h,metallic?'#454e4c':'#d0c3af','fabric',.65);
   if(o.type==='barStool')box(0,d*.32,w*.75,d*.055,h*.30,h*.34,'#735e47','wood');break;
  }
  case 'upholsteredBed':{
   out.push(...visualElementFaces({...o,type:'bed',height:Math.min(.62,h)},detail));
   rounded(0,-d*.455,w,d*.09,.30,h,'#c4b29e','fabric',.35);
   for(const x of [-.25,0,.25])box(w*x,-d*.407,w*.012,d*.009,.45,h*.91,'#aa9680','fabric');break;
  }
  case 'diningOval':
   for(const x of [-.26,.26])profile(w*x,0,[[w*.13,d*.32,0],[w*.11,d*.28,h*.92]],'#8f755b','wood',.20);
   profile(0,0,[[w,d,h*.92],[w,d,h]],'#d5b68f','wood');break;
  case 'outdoorLounger':
   for(const x of [-.42,.42])box(w*x,0,w*.06,d*.92,0,h*.33,'#777c70','metal');
   rounded(0,d*.16,w,d*.66,h*.32,h*.45,'#cbbca5','fabric',.20);
   for(let i=0;i<7;i++){const y=-d*(.43-i*.045),z=h*(.89-i*.062);rounded(0,y,w,d*.055,z-.05,z,'#d5c6ae','fabric',.20)}break;
  case 'custom':if(o.customShape==='round')profile(0,0,[[w,d,0],[w,d,h]],'#9bafb4','matte');else if(o.customShape==='pool'){
   box(0,0,w,d,0,h*.88,'#cdd8dd');for(const x of [-.475,.475])box(w*x,0,w*.05,d,h*.88,h,'#f1f0e9');for(const y of [-.475,.475])box(0,d*y,w*.90,d*.05,h*.88,h,'#f1f0e9');
   box(0,0,w*.90,d*.90,h*.88,h*.92,'#68bacd','glass');for(let i=0;i<3;i++)box(-w*.32,d*(-.35+i*.10),w*.22,d*.10,h*.88,h*(.89+i*.018),'#c4e0df','ceramic');
  }else if(o.customShape==='desk'){
   for(const x of [-.41,.41])for(const y of [-.39,.39])box(w*x,d*y,w*.06,d*.08,0,h*.61,'#45545a','metal');box(0,0,w,d,h*.61,h*.68,'#bda17a','wood');
   box(0,-d*.32,w*.92,d*.26,h*.68,h*.76,'#bda17a','wood');for(const x of [-.34,.34]){box(w*x,-d*.32,w*.19,d*.20,h*.76,h,'#343c42');for(const z of [.81,.93])box(w*x,-d*.21,w*.095,d*.012,h*z,h*(z+.035),'#64767e','metal')}
   box(0,-d*.30,w*.40,d*.07,h*.80,h*.97,'#26343a');box(0,-d*.30,w*.09,d*.10,h*.76,h*.80,'#3b454b');box(0,d*.12,w*.48,d*.32,h*.68,h*.72,'#3f5056');
  }else box(0,0,w,d,0,h,'#9bafb4');break;
  case 'picture':case 'mirror':{
   const z=1.55-h/2,front=d*.51;
   box(0,0,w,d,z,z+h,'#77624c','wood');
   face([v(-w*.45,front,z+h*.075),v(w*.45,front,z+h*.075),v(w*.45,front,z+h*.925),v(-w*.45,front,z+h*.925)],o.type==='mirror'?'#b8cbd1':'#ded4c0',o.type==='mirror'?'screen':'matte');
   if(o.type==='picture'){
    face([v(-w*.44,front+.001,z+h*.08),v(-w*.44,front+.001,z+h*.5),v(-w*.10,front+.001,z+h*.72),v(w*.30,front+.001,z+h*.08)],'#718779');
    face([v(-w*.15,front+.002,z+h*.08),v(w*.19,front+.002,z+h*.60),v(w*.44,front+.002,z+h*.32),v(w*.44,front+.002,z+h*.08)],'#b78b6e');
    face(Array.from({length:16},(_,i)=>v(w*.23+Math.cos(i*Math.PI/8)*w*.09,front+.003,z+h*.73+Math.sin(i*Math.PI/8)*h*.11)),'#d7ad64');
   }break;
  }
  case 'roundTable':profile(0,0,[[w*.15,d*.15,0],[w*.15,d*.15,h*.9]],wood,'wood');profile(0,0,[[w,d,h*.9],[w,d,h]],'#caab83','wood');break;
  case 'plant':case 'planter':case 'tree':{const pot=o.type==='tree'?.19:.29;profile(0,0,[[w*.43,d*.43,0],[w*.58,d*.58,h*pot]],'#b49a7c','stone',o.type==='planter'?.18:1);profile(0,0,[[w*.055,d*.055,h*pot],[w*.045,d*.045,h*.85]],'#705c3c','wood');for(let i=0;i<7;i++){const a=i*2*Math.PI/7,cx=Math.cos(a)*w*.25,cy=Math.sin(a)*d*.25,z=h*.45+(i%3)*h*.07;profile(cx,cy,[[w*.12,d*.12,z],[w*.43,d*.43,z+h*.11],[w*.23,d*.23,z+h*.25],[w*.04,d*.04,z+h*.30]],i%2?'#638e4e':'#467749','matte')}profile(0,0,[[w*.20,d*.20,h*.61],[w*.55,d*.55,h*.82],[w*.12,d*.12,h]],'#56854e','matte');break;}
  case 'toilet':
   profile(0,d*.08,[[w*.55,d*.43,0],[w*.66,d*.45,h*.13],[w*.57,d*.40,h*.31],[w*.80,d*.57,h*.46]],porcelain,'ceramic');
   rounded(0,-d*.31,w*.98,d*.35,0,h*.95,porcelain,'ceramic',.38);
   rounded(0,-d*.31,w*.98,d*.35,h*.95,h,porcelain,'ceramic',.42);
   profile(0,-d*.31,[[w*.20,w*.20,h*.992],[w*.18,w*.18,h]],metal,'metal');
   bowl(0,d*.12,w*.98,d*.73,h*.29,h*.60,w*.66,d*.48,h*.38,porcelain);
   // Seat: continuous oval rim, intentionally not a solid lid.
   connect(ring(0,d*.12,w*.96,d*.70,h*.61),ring(0,d*.12,w*.67,d*.48,h*.61),porcelain,'ceramic');
   break;
  case 'basin':
   rounded(0,-d*.02,w*.94,d*.91,0,h*.76,'#b18c69','wood',.10);
   for(const z of [.23,.52]){box(0,d*.441,w*.88,d*.025,h*z,h*(z+.23),'#c4a07c','wood');rounded(0,d*.475,w*.25,d*.05,h*(z+.18),h*(z+.205),dark,'metal')}
   bowl(0,0,w,d,h*.74,h*.90,w*.71,d*.66,h*.78,porcelain,.47);
   profile(0,d*.02,[[w*.065,w*.065,h*.7805],[w*.065,w*.065,h*.785]],metal,'metal');
   tap(0,-d*.34,h*.87,h,Math.min(w,d)*.075);break;
  case 'shower':
   rounded(0,0,w,d,0,h*.82,'#e0e2dc','stone',.08);
   // Low-profile stone-resin tray with a raised perimeter, linear grate and drainage.
   connect(ring(0,0,w,d,h*.97,.08),ring(0,0,w*.91,d*.91,h*.80,.08),'#f2f1e9','stone');
   face(ring(0,0,w*.91,d*.91,h*.801,.08),'#d7dcd7','stone');
   box(0,-d*.32,w*.68,d*.065,h*.802,h*.84,'#88999c','metal');
   for(let i=0;i<8;i++)box(w*.62*((i+.5)/8-.5),-d*.32,w*.032,d*.053,h*.841,h*.848,'#3f5055','metal');
   break;
  case 'bath':
   bowl(0,0,w,d,0,h*.94,w*.77,d*.82,h*.10,porcelain,.90);
   tap(0,-d*.42,h*.87,h,Math.min(w,d)*.09);break;
  case 'showerColumn':{
   const pipe=Math.min(w,d)*.11;
   profile(0,-d*.32,[[pipe,pipe,h*.39],[pipe,pipe,h*.91]],metal,'metal');
   rounded(0,-d*.12,w*.15,d*.48,h*.88,h*.91,'#b7c8cb','metal',.34);
   profile(0,d*.12,[[w*.85,d*.56,h*.86],[w*.93,d*.62,h*.88],[w*.85,d*.56,h*.92]],'#8ea0a6','metal');
   rounded(0,-d*.22,w*.72,d*.20,h*.39,h*.44,'#bcc8cb','metal',.45);
   for(const x of [-.24,.24])profile(w*x,-d*.10,[[w*.14,w*.14,h*.395],[w*.15,w*.15,h*.43]],metal,'metal');
   break;
  }
  case 'rug':
   rounded(0,0,w,d,0,h*.72,'#b1aa98','fabric',.09);
   rounded(0,0,w*.94,d*.94,h*.72,h*.93,'#e0d9c8','fabric',.07);
   face(ring(0,0,w*.80,d*.80,h,.06),'#c9bba5','fabric');
   break;
  case 'showerScreen':
   // Separate physical element: actual glass height is editable, never inferred from the tray.
   face([v(-w*.47,0,h*.025),v(w*.47,0,h*.025),v(w*.47,0,h*.985),v(-w*.47,0,h*.985)],'#b9dbe0','glass',.21);
   for(const x of [-.48,.48])box(w*x,0,w*.035,d,0,h,'#65777b','metal');
   for(const z of [0,.987])box(0,0,w,d,z*h,Math.min(h,(z+.013)*h),'#65777b','metal');
   rounded(w*.29,d*.32,w*.028,d*.30,h*.43,h*.58,'#6b7b7f','metal',.60);break;
  case 'tv':
   rounded(0,0,w,d,0,h*.36,'#9b7955','wood',.10);
   for(const x of [-.32,0,.32])box(w*x,d*.46,w*.30,d*.06,h*.06,h*.32,'#be9b72','wood');
   rounded(0,0,w*.28,d*.48,h*.36,h*.40,dark,'metal',.15);
   rounded(0,0,w*.085,d*.18,h*.40,h*.46,dark,'metal',.18);
   rounded(0,0,w*.95,d*.13,h*.445,h,'#222b32','metal',.13);
   const front=d*.071;
   face([v(-w*.445,front,h*.48),v(w*.445,front,h*.48),v(w*.445,front,h*.968),v(-w*.445,front,h*.968)],'#233f4d','screen');
   face([v(-w*.445,front+.0004,h*.968),v(w*.125,front+.0004,h*.968),v(-w*.30,front+.0004,h*.48),v(-w*.445,front+.0004,h*.48)],'#425e68','screen');
   break;
  case 'sofa':case 'armchair':{
   const n=o.type==='sofa'?3:1;
   for(const x of [-.40,.40])for(const y of [-.36,.36])rounded(w*x,d*y,w*.054,d*.076,0,h*.13,'#53463f','wood');
   rounded(0,0,w,d,h*.12,h*.43,'#887d70','fabric',.35);
   rounded(0,-d*.39,w,d*.21,h*.40,h,'#aa9c88','fabric',.56);
   for(const x of [-.43,.43])rounded(w*x,d*.02,w*.14,d*.92,h*.41,h*.77,'#b6a894','fabric',.65);
   for(let i=0;i<n;i++){const x=w*.72*((i+.5)/n-.5);rounded(x,d*.08,w*.70/n,d*.67,h*.43,h*.58,'#d7cdbb','fabric',.56);rounded(x,-d*.28,w*.70/n,d*.22,h*.57,h*.96,'#c5b7a3','fabric',.60)}
   if(o.type==='sofa'){for(const [x,color] of [[-.27,'#607e76'],[.27,'#bc896d']])rounded(w*x,-d*.14,w*.15,d*.18,h*.61,h*.92,color,'fabric',.55)}
   break;
  }
  case 'bed':case 'singleBed':{
   const n=o.type==='bed'?2:1,base=Math.min(.25,h*.43),m=Math.min(.22,h*.37);
   for(const x of [-.42,.42])for(const y of [-.41,.41])rounded(w*x,d*y,w*.06,d*.045,0,base*.45,'#59493b','wood');
   rounded(0,0,w,d,base*.4,base,'#a78d72','fabric',.17);
   rounded(0,-d*.455,w,d*.09,base*.35,h,'#8e7965','fabric',.27);
   rounded(0,d*.015,w*.96,d*.92,base,base+m,'#f0ebe3','fabric',.30);
   rounded(0,d*.14,w*.96,d*.69,base+m*.91,Math.min(h,base+m+.055),'#aab9bd','fabric',.45);
   rounded(0,d*.31,w*.95,d*.20,base+m+.035,Math.min(h,base+m+.075),'#637e86','fabric',.28);
   for(let i=0;i<n;i++)rounded(w*.78*((i+.5)/n-.5),-d*.29,w*.72/n,d*.20,base+m*.90,Math.min(h,base+m+.09),'#fffaf1','fabric',.60);
   break;
  }
  case 'fridge':{
   rounded(0,-d*.015,w,d*.94,0,h,'#aab2b8','metal',.12);
   for(const [a,b] of [[.035,.33],[.345,.98]]){rounded(0,d*.46,w*.96,d*.08,h*a,h*b,'#c7cdd0','metal',.16);rounded(w*.32,d*.497,w*.065,d*.035,h*(a+.06),h*(Math.min(b-.03,a+.24)),'#657780','metal',.35)}
   box(-w*.18,d*.503,w*.21,d*.004,h*.85,h*.89,'#283f4a','screen');
   break;
  }
  case 'wardrobe':{
   rounded(0,-d*.035,w,d*.91,0,h,'#9b7959','wood',.08);
   const n=Math.max(2,Math.min(5,Math.round(w/.48)));
   for(let i=0;i<n;i++){const x=w*((i+.5)/n-.5);rounded(x,d*.455,w*.95/n,d*.09,h*.035,h*.985,'#c6a987','wood',.08);rounded(x+w*.28/n,d*.499,w*.035/n,d*.028,h*.42,h*.58,'#6d7476','metal',.40)}
   break;
  }
  case 'coffeeTable':
   for(const x of [-.40,.40])for(const y of [-.35,.35])rounded(w*x,d*y,w*.052,d*.075,0,h*.89,'#514b43','metal');
   rounded(0,0,w,d,h*.88,h*.96,'#bc9771','wood',.18);
   box(-w*.19,-d*.07,w*.23,d*.27,h*.96,h*.985,'#6f827a','matte');box(-w*.17,-d*.07,w*.19,d*.24,h*.985,h,'#e4ded2','matte');
   break;
  case 'counter':
   rounded(0,0,w,d,h*.06,h*.94,'#9b9f91','matte',.08);box(0,-d*.05,w*.92,d*.80,0,h*.08,'#534f48');
   for(let i=0,n=Math.max(2,Math.round(w/.60));i<n;i++){const x=w*((i+.5)/n-.5);box(x,d*.465,w*.94/n,d*.065,h*.09,h*.89,'#dedcd0','matte');rounded(x,d*.484,w*.32/n,d*.026,h*.79,h*.825,'#64655e','metal')}
   rounded(0,0,w,d,h*.93,h,'#eee8df','stone',.08);
   break;
  case 'sink':
   rounded(0,0,w,d,0,h*.72,'#a8a99a','matte',.08);
   for(const x of [-.24,.24]){box(w*x,d*.465,w*.46,d*.065,h*.09,h*.69,'#dedcd0','matte');rounded(w*x,d*.484,w*.16,d*.026,h*.61,h*.645,'#64655e','metal')}
   bowl(0,0,w,d,h*.72,h*.91,w*.76,d*.73,h*.76,'#a5b5ba',.30);tap(0,-d*.35,h*.89,h,Math.min(w,d)*.075);break;
  case 'hob':
   rounded(0,0,w,d,0,h*.95,'#a8a99a','matte',.08);for(const z of [.12,.42,.71]){box(0,d*.465,w*.94,d*.065,h*z,h*(z+.24),'#dedcd0','matte');rounded(0,d*.484,w*.34,d*.026,h*(z+.17),h*(z+.195),'#64655e','metal')}rounded(0,0,w,d,h*.95,h,'#252d34','screen',.08);
   for(const x of [-.23,.23])for(const y of [-.23,.23]){const r=Math.min(w,d)*.32;connect(ring(x*w,y*d,r,r,h),ring(x*w,y*d,r*.85,r*.85,h),'#8e9b9e','metal')}
   break;
  default:
   // Existing metric parts: softened edges and material-dependent lighting.
   for(const part of elementParts(o)){
    const c=part.corners,center={x:c.reduce((s,p)=>s+p.x,0)/c.length,y:c.reduce((s,p)=>s+p.y,0)/c.length},p=elementLocal(o,center),ww=Math.hypot(c[1].x-c[0].x,c[1].y-c[0].y),dd=Math.hypot(c[2].x-c[1].x,c[2].y-c[1].y);
    const material=['bed','singleBed'].includes(o.type)?'fabric':['fridge','washer','radiator'].includes(o.type)?'metal':['table','chair','wardrobe','counter'].includes(o.type)?'wood':'matte';
    if(['stairs','pillar'].includes(o.type))box(p.x,p.y,ww,dd,part.z0,part.z1,part.color,material);else rounded(p.x,p.y,ww,dd,part.z0,part.z1,part.color,material,.22);
   }
 }
 return out;
}
function litModelColor(points,color,material,view){
 const a=points[0],b=points[1],c=points[2],u=[b.x-a.x,b.y-a.y,b.z-a.z],v=[c.x-a.x,c.y-a.y,c.z-a.z];
 let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n);if(length<1e-10)return color;n=n.map(x=>x/length);
 const l=[-.48,-.58,.66],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),half=l.map((x,i)=>x+view[i]),hl=Math.hypot(...half)||1;
 // A two-sided glass sheet gets a gentle highlight. Other meshes have true outward normals.
 if(material==='glass')return shadeColor(color,.96);
 const diffuse=Math.max(0,dot(n,l)),fill=Math.max(0,n[2]),gloss={ceramic:.23,metal:.40,screen:.15,fabric:.015,wood:.07,stone:.035}[material]||.03;
 const spec=gloss*Math.pow(Math.max(0,dot(n,half.map(x=>x/hl))),material==='metal'?18:28);
 const light=.63+.32*diffuse+.10*fill;
 const rgb=parseInt(color.slice(1),16);if(!/^#[0-9a-f]{6}$/i.test(color))return color;
 return '#'+[rgb>>16,(rgb>>8)&255,rgb&255].map(c=>Math.round(Math.min(255,c*light+255*spec)).toString(16).padStart(2,'0')).join('');
}

function fresh(name='Plano nuevo'){return{id:uid(),name,walls:[],openings:[],elements:[],modelCutaway:true,updatedAt:new Date().toISOString()}}
function openingType(kind){return kind==='puerta'?'door':kind==='ventana'?'window':kind}
function normalizeOpenings(plan){for(const o of plan.openings||[])o.type=openingType(o.type);if(!Array.isArray(plan.elements))plan.elements=[];const ref=plan.background;if(ref?.source?.startsWith('lqdd-plan-editor-v4:')&&!ref.writtenScaleVersion&&ref.scaleSource!=='Escala calibrada con una cota real'){ref.scaleConfirmed=false;ref.graphicalScale=false}return plan}
// Borrador por obra: separado de los planos guardados de forma explícita.
const DRAFT_STORE='lqdd-plan-creator-draft-v1:';
let lastCheckpoint='',restoredDraft=false,restoredView=false;
function planHasContent(p){return !!(p?.walls?.length||p?.openings?.length||elements(p).length||p?.background||p?.photos?.length||p?.name&&p.name!=='Plano nuevo')}
function validPlan(p){return !!(p&&typeof p.id==='string'&&Array.isArray(p.walls)&&Array.isArray(p.openings))}
function selectValid(p,v){if(!v)return null;if(v.kind==='group')return p.walls.some(w=>w.groupId===v.id)?v:null;return (v.kind==='wall'?p.walls:v.kind==='opening'?p.openings:v.kind==='element'?elements(p):[]).some(o=>o.id===v.id)?v:null}
function draftRecord(p,saved,view){
 const dirty=!saved||JSON.stringify(p)!==JSON.stringify(saved);
 return {id:p.id,base:saved?(saved.updatedAt||'legacy'):null,plan:dirty?structuredCopy(p):null,view};
}
function restoreDraft(available,record){
 if(!record||typeof record.id!=='string')return null;
 const saved=available.find(p=>p.id===record.id);
 // No recuperes un borrador de una revisión anterior ni resucites un plano borrado.
 if(record.base&&(!saved||(saved.updatedAt||'legacy')!==record.base))return saved?{plan:structuredCopy(saved),dirty:false,view:null}:null;
 if(record.plan&&validPlan(record.plan)&&record.plan.id===record.id&&(!saved||record.base===(saved.updatedAt||'legacy')))return {plan:structuredCopy(record.plan),dirty:true,view:record.view};
 return saved?{plan:structuredCopy(saved),dirty:false,view:record.view}:null;
}
function checkpoint(force=false){
 if(!current||!projectId||(!force&&(drag||root?.isConnected===false)))return false;
 const badge=root&&$('#pcDraftState',root);if(!badge&&!force)return false;
 const saved=plans.find(p=>p.id===current.id),record=draftRecord(current,saved,{scale,panX,panY,selected:selectValid(current,selected),pickFilter});
 const key=DRAFT_STORE+projectId;let encoded;
 try{encoded=JSON.stringify(record);if(encoded!==lastCheckpoint){const old=JSON.parse(localStorage.getItem(key)||'null');localStorage.setItem(key,encoded);lastCheckpoint=encoded;if(JSON.stringify(old?.plan||null)!==JSON.stringify(record.plan||null))window.LQDDDraftChanged?.(projectId);}
  if(badge&&!badge.dataset.calibration){const label=record.plan&&planHasContent(current)?'Borrador protegido · pulsa Guardar para actualizar el plano':saved?'Plano guardado':'Plano nuevo';if(badge.textContent!==label)badge.textContent=label;badge.dataset.error='false'}return true;
 }catch{if(badge&&!badge.dataset.calibration){badge.textContent='Borrador sin guardar · comprueba el espacio y pulsa Guardar';badge.dataset.error='true'}return false}
}
function read(){
 try{const x=JSON.parse(localStorage.getItem(STORE+projectId)||'[]');plans=Array.isArray(x)?x.filter(validPlan).map(normalizeOpenings):[]}catch{plans=[]}
 current=plans[0]?structuredCopy(plans[0]):fresh();lastCheckpoint='';restoredDraft=restoredView=false;
 let restored=null;try{restored=restoreDraft(plans,JSON.parse(localStorage.getItem(DRAFT_STORE+projectId)||'null'))}catch{}
 if(restored){current=normalizeOpenings(restored.plan);restoredDraft=restored.dirty;const v=restored.view;
  if(v&&Number.isFinite(v.scale)&&v.scale>=1&&v.scale<=300&&Number.isFinite(v.panX)&&Number.isFinite(v.panY)){scale=v.scale;panX=v.panX;panY=v.panY;restoredView=true;}
  selected=selectValid(current,v?.selected);if(['all','groups','walls','partition','wall','openings','objects','installations'].includes(v?.pickFilter))pickFilter=v.pickFilter;
 }
}
const structuredCopy=p=>JSON.parse(JSON.stringify(p));
function planLintelRows(plan){
 const L=window.LQDDLintels,rows=[],counts={};let invalid=0;if(!L)return {rows,invalid};
 for(const o of plan.openings){const i=counts[o.type]=(counts[o.type]||0)+1;if(!o.lintel)continue;const selection=L.openingSelection(o,plan.walls.find(w=>w.id===o.wallId));if(!selection){invalid++;continue}rows.push({openingId:o.id,name:o.name||(o.type==='door'?'Puerta ':'Ventana ')+i,selection})}
 return {rows,invalid};
}
function persist(){
 const previous=current.updatedAt;current.updatedAt=new Date().toISOString();
 try{const next=[...plans],i=next.findIndex(p=>p.id===current.id);if(i<0)next.unshift(structuredCopy(current));else next[i]=structuredCopy(current);localStorage.setItem(STORE+projectId,JSON.stringify(next));plans=next}catch{current.updatedAt=previous;status('No se pudo guardar. Comprueba el espacio disponible.',true);return false}
 window.LQDDPlanSavedInProject?.(projectId);checkpoint(true);renderSaved();const review=window.LQDDMarkPlanChanges?.(projectId,current.id,calibrated(current)?planMeasurements(current):null,current.name);
 const lintels=calibrated(current)?planLintelRows(current):null,linked=lintels?window.LQDDSyncPlanLintels?.(projectId,current.id,lintels.rows):null;
 status(review?.error||linked?.error?'Plano guardado, pero hay cambios vinculados pendientes. Comprueba el espacio y vuelve a guardar.':lintels?.invalid?'Plano guardado · '+lintels.invalid+' dintel(es) sin presupuesto por medidas no válidas. Revísalos en Propiedades.':review?.count?'Plano guardado · '+review.count+' medición(es) pendientes de revisar.':'Plano guardado. Se enviará a tu cuenta cuando haya conexión.',!!(review?.error||linked?.error||lintels?.invalid));return !linked?.error;
}
function keepBeforeSwitch(){
 const saved=plans.find(p=>p.id===current.id);
 if(!saved&&!planHasContent(current))return true;
 if(saved&&JSON.stringify(saved)===JSON.stringify(current))return true;
 if(!confirm('El plano tiene cambios pendientes. ¿Guardarlos y continuar? Cancelar mantiene este plano abierto.'))return false;
 current.updatedAt=new Date().toISOString();return persist();
}
function status(t,error=false){const n=$('#pcStatus',root);if(n){n.textContent=t;n.style.color=error?'#ff9b86':''}const d=$('#pcDrawerStatus',root);if(d){d.textContent=t;d.style.color=error?'#ff9b86':''}}
function snapshot(){undoStack.push(JSON.stringify(current));if(undoStack.length>40)undoStack.shift();redoStack=[];updateHistoryButtons()}
function updateHistoryButtons(){if(!root)return;const u=$('[data-pc-undo]',root),r=$('[data-pc-redo]',root);if(u)u.disabled=!undoStack.length;if(r)r.disabled=!redoStack.length}
function historyStep(redo=false){
 const from=redo?redoStack:undoStack,to=redo?undoStack:redoStack,previous=from.pop();
 if(!previous)return status(redo?'No hay más acciones que rehacer.':'No hay más acciones que deshacer.');
 to.push(JSON.stringify(current));current=JSON.parse(previous);selected=null;pending=null;drag=null;render({preserveTool:true});
 status(redo?'Cambio recuperado.':'Último cambio deshecho.');
}
function snap(v){return snapEnabled?Math.round(v/snapStep)*snapStep:v}
function snapPoint(p){return{x:snap(p.x),y:snap(p.y)}}
function setTool(next){
 const erasing=tool==='delete'||next==='delete';
 if(referenceOnly&&next!=='pan'){referenceOnly=false;refreshBackgroundControls()}
 traceStart=null;templateStart=null;templatePreview=null;joinGuide=null;calibrationStart=null;jambStart=null;toolTap=null;tool=next;if(erasing)refreshBackgroundControls();if(next==='wall'||next==='partition')traceKind=next;
 $$('[data-pc-tool]',root).forEach(b=>{
  const active=b.dataset.pcTool===tool;
  b.classList.toggle('active',active);
  b.setAttribute('aria-pressed',String(active));
 });
 $$('[data-pc-trace-kind]',root).forEach(b=>{const active=tool==='trace'&&b.dataset.pcTraceKind===traceKind;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 const calcar=$('[data-pc-trace]',root);if(calcar){const active=tool==='trace'&&traceKind==='wall';calcar.classList.toggle('active',active);calcar.setAttribute('aria-pressed',String(active))}
 const place=$('[data-pc-place-element]',root);if(place){place.classList.toggle('active',tool==='element');place.setAttribute('aria-pressed',String(tool==='element'))}
 $$('[data-pc-drawer="furniture"],[data-pc-drawer="templates"]',root).forEach(b=>b.classList.toggle('active',b.dataset.pcDrawer==='furniture'?tool==='element':tool==='template'));
 $$('[data-pc-template]',root).forEach(b=>{const active=tool==='template'&&b.dataset.pcTemplate===templateKind;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 const text=({'calibrate-wall':'Toca un muro y escribe su longitud real.',calibrate:'Toca dos puntos de una distancia conocida.','jamb-fit':'Marca los dos extremos del hueco original.',template:'Toca una esquina y después la esquina opuesta del perímetro.',element:'Toca el plano para colocar '+(elementCatalog[catalogKind]?.[0]||'el elemento')+'.',trace:'Toca el inicio y el final del tramo.',pan:'Arrastra con un dedo para desplazar la vista, sin mover piezas.',wall:'Toca el inicio y el final de cada muro. Pulsa Muro de nuevo para desactivar.',partition:'Toca el inicio y el final de cada tabique. Pulsa Tabique de nuevo para desactivar.',window:'Toca un muro para añadir una ventana o una puerta para sustituirla. Pulsa Ventana de nuevo para desactivar.',door:'Toca un muro para añadir una puerta o una ventana para sustituirla. Pulsa Puerta de nuevo para desactivar.',select:'Toca o arrastra una pieza. Usa los extremos para recortar o alargar.',delete:'Borrado activo. Toca cada tramo o pieza. El fondo original se oculta temporalmente; pulsa Borrar de nuevo para salir.',addpoint:'Toca un muro para dividirlo en dos.'})[tool];
 $('.plan-creator-stage-hint',root).textContent=text;
 status(text);
}
function defaultWallHeight(){const h=Number($('#pcDefaultHeight',root)?.value);return Number.isFinite(h)&&h>0?h:2.5}
function toggleDrawingTool(next){
 const disable=tool===next&&next!=='select';
 // Pressing Erase with a selected piece deletes that piece immediately.
 // Never infer that a whole group should be erased from a wall selection.
 const target=next==='delete'&&!disable&&selected?.kind!=='group'?selectValid(current,selected):null;
 const keepOpening=next==='select'&&selected?.kind==='opening'?selectValid(current,selected):null;
 pending=null;drag=null;toolTap=null;selected=target||keepOpening;
 if(['wall','partition','door','window','addpoint','delete'].includes(next)||next==='select'&&pickFilter!=='all'){linkedWallGroup='';pickFilter='all';$('#pcPickFilter',root).value='all'}
 setTool(disable?'select':next);if(target){removeSelected();if(selected){renderSelection();draw()}return tool}renderSelection();draw();return tool;
}
function startPiece(kind){return toggleDrawingTool(kind)}
function finishPiece(){
 pending=null;drag=null;
 setTool('select');renderSelection();draw();
 status('Puedes ajustar la pieza o elegir otra.');
}
function grabWall(e,p,w){
 if(!w)return;
 const hit=distPointSegment(p,w);
 const da=Math.hypot(p.x-w.x1,p.y-w.y1),db=Math.hypot(p.x-w.x2,p.y-w.y2);
 const radius=Math.min(21/scale,hit.len*.3);
 if(hit.d*scale>Math.max(23,(w.thickness||.15)*scale/2+6))return;
 const kind=Math.min(da,db)<=radius?(da<db?'start':'end'):'move';
 selectElement('wall',w.id);
 drag={kind,id:w.id,screenFrom:{x:e.clientX,y:e.clientY},original:{...w},originalGroup:linkedWallEdit(w)?groupedWalls(w.groupId).map(z=>({...z})):null,pointer:e.pointerId};
 e.currentTarget.setPointerCapture?.(e.pointerId);
}
function geometry(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect(),dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{canvas,c,w:r.width,h:r.height}}
function canvasSize(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect();return {canvas,w:r.width,h:r.height}}
function xy(p,g){return{x:g.w/2+panX+p.x*scale,y:g.h/2+panY+p.y*scale}}
function world(e,g){const r=g.canvas.getBoundingClientRect();return{x:(e.clientX-r.left-g.w/2-panX)/scale,y:(e.clientY-r.top-g.h/2-panY)/scale}}
function distPointSegment(p,w){const dx=w.x2-w.x1,dy=w.y2-w.y1,l2=dx*dx+dy*dy;if(!l2)return{d:Infinity,t:0};const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.y-w.y1)*dy)/l2)),x=w.x1+t*dx,y=w.y1+t*dy;return{d:Math.hypot(p.x-x,p.y-y),t,len:Math.sqrt(l2)}}
function nearestWall(p){let best=null;for(const w of current.walls){const h=distPointSegment(p,w);if(!best||h.d<best.d)best={w,...h}}return best}
// Hit-test the actual drawing, including door leaf and arc, in CSS pixels.
function findOpening(p,tolerance=20,type=null,id=null){
 let best=null;
 const segment=(a,b)=>distPointSegment(p,{x1:a.x,y1:a.y,x2:b.x,y2:b.y}).d;
 for(const o of current.openings){
  if(type&&o.type!==type||id&&o.id!==id)continue;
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
 const host=current.walls.find(w=>w.id===o.wallId);
 drag={kind:'opening',id:o.id,pointer:e.pointerId,screenFrom:{x:e.clientX,y:e.clientY},originalT:o.t,originalWidth:o.width,original:{...o},host,manual:tool==='select',refs:tool!=='select'&&snapEnabled&&current.background&&underlay?referenceWalls():[]};
 e.currentTarget.setPointerCapture?.(e.pointerId);
}
function openingDragT(o,w,origin,dx,dy){
 const x=w.x2-w.x1,y=w.y2-w.y1,len=Math.hypot(x,y);
 if(!len)return o.t;
 const edge=Math.min(.5,o.width/(2*len));
 const offset=origin*len+(dx*x+dy*y)/len/scale;
 return Math.max(edge,Math.min(1-edge,Math.round(offset/.01)*.01/len));
}
// A scanned drawing can store the opening on a support segment which is
// exactly as wide as the opening. Move along the continuous axis, including its
// adjacent collinear segments, instead of clamping forever to that tiny host.
function manualOpeningTarget(plan,original,host,dx,dy){
 if(!host)return null;
 const hx=host.x2-host.x1,hy=host.y2-host.y1,len=Math.hypot(hx,hy);if(!len)return null;
 const ux=hx/len,uy=hy/len,along=(x,y)=>(x-host.x1)*ux+(y-host.y1)*uy;
 const wanted=original.t*len+(dx*ux+dy*uy)/scale;
 const sameAxis=plan.walls.flatMap(w=>{
  const wx=w.x2-w.x1,wy=w.y2-w.y1,l=Math.hypot(wx,wy);if(l<.001||Math.abs(wx*uy-wy*ux)/l>.025)return [];
  if([1,2].some(k=>Math.abs((w['x'+k]-host.x1)*uy-(w['y'+k]-host.y1)*ux)>.075))return [];
  const a=along(w.x1,w.y1),b=along(w.x2,w.y2);return [{w,l,a,b,lo:Math.min(a,b),hi:Math.max(a,b)}];
 });
 let lo=0,hi=len,changed=true;
 while(changed){changed=false;for(const z of sameAxis)if(z.lo<=hi+.04&&z.hi>=lo-.04){const a=Math.min(lo,z.lo),b=Math.max(hi,z.hi);if(a!==lo||b!==hi){lo=a;hi=b;changed=true}}}
 let best=null,score=Infinity;
 for(const z of sameAxis){
  if(z.lo<lo-1e-7||z.hi>hi+1e-7||z.l+1e-7<original.width||(original.height||(original.type==='door'?2.1:1.2))+(original.sill||0)>(z.w.height||2.5)+1e-7)continue;
  const edge=original.width/(2*z.l),local=(wanted-z.a)/(z.b-z.a)*z.l,t=Math.max(edge,Math.min(1-edge,Math.round(local/.01)*.01/z.l));
  const next={...original,wallId:z.w.id,t};
  // Keep the visual swing side when the imported segment is directed backwards.
  if(z.b<z.a&&original.type==='door'){next.right=!original.right;next.outside=!original.outside}
  const free=nearestOpeningT(next,z.w,plan.openings);if(free===null)continue;next.t=free;
  if(openingCollision(next,plan.walls,plan.openings))continue;
  const distance=Math.abs(z.a+(z.b-z.a)*next.t-wanted);
  if(distance<score-1e-7||Math.abs(distance-score)<1e-7&&z.w.id===host.id){score=distance;best=next}
 }
 return best;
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
   if(Math.abs(den)<1e-9){
    const l2=dx*dx+dy*dy;if(l2&&Math.abs((z.x1-w.x1)*dy-(z.y1-w.y1)*dx)/Math.sqrt(l2)<.002)
     for(const k of [1,2]){const t=((z['x'+k]-w.x1)*dx+(z['y'+k]-w.y1)*dy)/l2;if(t>1e-7&&t<1-1e-7)ts.push(t)}
    continue;
   }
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
  if(sum>=.02&&edge===first)rooms.push({area:sum/2,perimeter,points,edgeIds:ids.slice(),key:ids.sort().join('_')})
 }
 return rooms
}
// Empalmes exactos por ejes: primero puntas, luego proyección a otro tramo.
function joinRadius(){return Math.min(.45,22/scale)}
function joinPoint(p,walls,exclude,r,anchor=null){
 let best=null,dist=r;
 const set=(x,y)=>{const d=Math.hypot(x-p.x,y-p.y);if(d<=dist&&(!anchor||Math.hypot(x-anchor.x,y-anchor.y)>=.05)){dist=d;best={x,y}}};
 for(const w of walls)if(w!==exclude&&(exclude?.id==null||w.id!==exclude.id))for(const k of [1,2])set(w['x'+k],w['y'+k]);
 if(best)return best;
 for(const w of walls)if(w!==exclude&&(exclude?.id==null||w.id!==exclude.id)){
  const dx=w.x2-w.x1,dy=w.y2-w.y1;
  if(anchor){
   // Mantener la dirección del tramo cuando su eje prolongado corta al otro muro.
   const ax=p.x-anchor.x,ay=p.y-anchor.y,angle=Math.atan2(ay,ax),aligned=Math.round(angle/(Math.PI/4))*Math.PI/4;
   const ux=Math.cos(Math.abs(angle-aligned)<Math.PI/24?aligned:angle),uy=Math.sin(Math.abs(angle-aligned)<Math.PI/24?aligned:angle);
   const den=ux*dy-uy*dx;
   if(Math.abs(den)>1e-8){
    const qx=w.x1-anchor.x,qy=w.y1-anchor.y,t=(qx*dy-qy*dx)/den,u=(qx*uy-qy*ux)/den;
    if(t>=.05&&u>=-1e-8&&u<=1+1e-8)set(anchor.x+ux*t,anchor.y+uy*t);
   }
  }
 }
 if(best)return best;
 for(const w of walls)if(w!==exclude&&(exclude?.id==null||w.id!==exclude.id)){
  const hit=distPointSegment(p,w);
  if(hit.len)set(w.x1+(w.x2-w.x1)*hit.t,w.y1+(w.y2-w.y1)*hit.t);
 }
 return best;
}
function magnet(w,k,x,y){
 if(!snapEnabled)return{x,y};
 const anchor={x:w['x'+(3-k)],y:w['y'+(3-k)]};
 const point=joinPoint({x,y},current.walls,w,joinRadius(),anchor);
 if(point)return point;
 const angle=Math.atan2(y-anchor.y,x-anchor.x),a=Math.round(angle*4/Math.PI)*Math.PI/4;
 if(Math.abs(a-angle)<Math.PI/36){
  const len=snap(Math.hypot(y-anchor.y,x-anchor.x));return{x:anchor.x+len*Math.cos(a),y:anchor.y+len*Math.sin(a)}
 }
 return {x:snap(x),y:snap(y)}
}
function joinTranslation(w,dx,dy,walls,r){
 let best=null,dist=Infinity;
 for(const k of [1,2]){
  const p={x:w['x'+k]+dx,y:w['y'+k]+dy},q=joinPoint(p,walls,w,r);
  if(!q)continue;
  const d=Math.hypot(q.x-p.x,q.y-p.y);
  if(d<dist){dist=d;best={x:dx+q.x-p.x,y:dy+q.y-p.y,guide:q}}
 }
 // Snap overlapping parallel sides by their normal distance, preserving longitudinal freedom.
 const wx=w.x2-w.x1,wy=w.y2-w.y1,wl=Math.hypot(wx,wy);
 if(wl)for(const z of walls){
  if(z.id===w.id)continue;
  const zx=z.x2-z.x1,zy=z.y2-z.y1,zl=Math.hypot(zx,zy);if(!zl||Math.abs(wx*zy-wy*zx)/(wl*zl)>.003)continue;
  const nx=-wy/wl,ny=wx/wl,d=(z.x1-w.x1-dx)*nx+(z.y1-w.y1-dy)*ny;
  if(Math.abs(d)>r||Math.abs(d)>=dist)continue;
  const moved={...w,x1:w.x1+dx+d*nx,y1:w.y1+dy+d*ny,x2:w.x2+dx+d*nx,y2:w.y2+dy+d*ny};
  if(collinearOverlap(moved,z)){dist=Math.abs(d);best={x:dx+d*nx,y:dy+d*ny,guide:{x:moved.x1,y:moved.y1}}}
 }
 return best;
}
function templateSegments(kind,a,b){
 let dx=b.x-a.x,dy=b.y-a.y;
 if(kind==='square'){const side=Math.min(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx)*side;dy=Math.sign(dy)*side}
 if(Math.abs(dx)<.3||Math.abs(dy)<.3)return [];
 const pt=(x,y)=>({x:a.x+dx*x,y:a.y+dy*y});
 if(['circle','ellipse','arc'].includes(kind)){
  if(kind==='circle'){const d=Math.min(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx)*d;dy=Math.sign(dy)*d}
  if(Math.min(Math.abs(dx),Math.abs(dy))<.6)return [];
  const radius=Math.max(Math.abs(dx),Math.abs(dy))/2,sweep=kind==='arc'?Math.PI:2*Math.PI,n=Math.max(8,Math.min(96,4*Math.ceil(sweep/Math.acos(Math.max(-1,1-.005/radius))/8)));
  const points=Array.from({length:kind==='arc'?n+1:n},(_,i)=>{const a=i*sweep/n;return pt(.5+.5*Math.cos(a),kind==='arc'?Math.sin(a):.5+.5*Math.sin(a))});
  return points.slice(0,n).map((u,i)=>{const v=points[(i+1)%points.length];return{x1:u.x,y1:u.y,x2:v.x,y2:v.y,kind:'wall'}});
 }
 const points=kind==='l'?[[0,0],[1,0],[1,.5],[.5,.5],[.5,1],[0,1]]:[[0,0],[1,0],[1,1],[0,1]];
 const lines=points.map((v,i)=>{const q=points[(i+1)%points.length],u=pt(...v),z=pt(...q);return{x1:u.x,y1:u.y,x2:z.x,y2:z.y,kind:'wall'}});
 if(kind==='split'){const u=pt(.5,0),z=pt(.5,1);lines.push({x1:u.x,y1:u.y,x2:z.x,y2:z.y,kind:'partition'})}
 return lines;
}
function duplicateSegment(w,walls){
 return walls.some(z=>distPointSegment({x:w.x1,y:w.y1},z).d<.025&&distPointSegment({x:w.x2,y:w.y2},z).d<.025)
}
const groupNames={rect:'Rectángulo',square:'Cuadrado',l:'Forma L',split:'Dos estancias',circle:'Circular',ellipse:'Ovalado',arc:'Semicurva',custom:'Conjunto'};
function groupedElements(id,plan=current){return elements(plan).filter(o=>o.groupId===id)}
function isFullGroup(id,plan=current){return !!id&&plan.fullGroupId===id&&plan.walls.length>0&&plan.walls.every(w=>w.groupId===id)}
function assignFullGroup(plan,id){plan.fullGroupId=id;for(const w of plan.walls){w.groupId=id;w.groupKind='custom';w.groupName='Plano completo'}for(const o of elements(plan))o.groupId=id;return id}
function groupContents(id,plan=current){return {objects:groupedElements(id,plan).map(o=>({...o})),labels:isFullGroup(id,plan)?(plan.sourceRoomLabels||[]).map(o=>({...o})):null,gaps:isFullGroup(id,plan)?(plan.scanReview?.gaps||[]).map(o=>({...o})):null}}
function moveGroupContents(contents,point,angle=0,plan=current){for(const o of contents.objects){const target=elements(plan).find(e=>e.id===o.id);if(target)Object.assign(target,point(o.x,o.y),{angle:((o.angle||0)+angle+360)%360})}if(contents.labels){plan.sourceRoomLabels=contents.labels.map(o=>({...o,...point(o.x,o.y)}));if(plan.scanReview&&contents.gaps)plan.scanReview.gaps=contents.gaps.map(o=>{const a=point(o.x1,o.y1),b=point(o.x2,o.y2);return {...o,x1:a.x,y1:a.y,x2:b.x,y2:b.y,width:Math.hypot(b.x-a.x,b.y-a.y)}});if(plan.background)plan.background.opacity=0}}
function groupedWalls(id,plan=current){return (plan.walls||[]).filter(w=>w.groupId===id)}
function groupsIn(plan=current){return [...new Set((plan.walls||[]).map(w=>w.groupId).filter(Boolean))]}
function groupBounds(walls){
 if(!walls.length)return null;
 const xs=walls.flatMap(w=>[w.x1,w.x2]),ys=walls.flatMap(w=>[w.y1,w.y2]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 return {left,right,top,bottom,width:right-left,height:bottom-top,x:(left+right)/2,y:(top+bottom)/2};
}
function groupLabel(walls){return walls[0]?.groupName||groupNames[walls[0]?.groupKind]||'Conjunto'}
function containsPoint(p,pts){
 let inside=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside}
 return inside;
}
function pickGroup(p){
 let best=null,area=Infinity;
 for(const id of groupsIn()){
  const ws=groupedWalls(id),b=groupBounds(ws);if(!b)continue;
  const near=ws.some(w=>distPointSegment(p,w).d*scale<=Math.max(11,(w.thickness||.15)*scale/2+3));
  if(!near&&(p.x<b.left||p.x>b.right||p.y<b.top||p.y>b.bottom||!enclosures(ws).some(r=>containsPoint(p,r.points))))continue;
  if(b.width*b.height<area){area=b.width*b.height;best={kind:'group',id}}
 }
 return best;
}
function groupHandles(b){return [{x:b.left,y:b.top,k:'nw'},{x:b.right,y:b.top,k:'ne'},{x:b.right,y:b.bottom,k:'se'},{x:b.left,y:b.bottom,k:'sw'}]}
function groupHandle(p,b){
 if(!b)return null;
 const tolerance=Math.min(19/scale,Math.max(.05,Math.min(b.width,b.height)*.32));
 return groupHandles(b).map(h=>({...h,d:Math.hypot(p.x-h.x,p.y-h.y)})).filter(h=>h.d<=tolerance).sort((a,b)=>a.d-b.d)[0]||null;
}
function transformGroup(walls,point){
 return walls.map(w=>{const a=point(w.x1,w.y1),b=point(w.x2,w.y2);return {...w,x1:a.x,y1:a.y,x2:b.x,y2:b.y}})
}
function groupResize(walls,b,k,dx,dy,square=false){
 const left=k.includes('w'),top=k.includes('n'),ax=left?b.right:b.left,ay=top?b.bottom:b.top;
 let width=Math.max(.3,b.width+(left?-dx:dx)),height=Math.max(.3,b.height+(top?-dy:dy));
 if(square){const d=Math.abs(width-b.width)>=Math.abs(height-b.height)?width:height;width=height=d}
 if(snapEnabled){width=Math.max(.3,snap(width));height=Math.max(.3,snap(height))}
 return transformGroup(walls,(x,y)=>({x:ax+(x-ax)*width/b.width,y:ay+(y-ay)*height/b.height}));
}
function groupTranslation(walls,dx,dy,other,r){
 const fallback={x:snap(dx),y:snap(dy),guide:null};if(!snapEnabled)return fallback;
 const candidates=[];
 for(const w of walls){
  const q=joinTranslation(w,dx,dy,other,r);if(q)candidates.push(q);
  for(const k of [1,2]){
   const p={x:w['x'+k]+dx,y:w['y'+k]+dy},hit=joinPoint(p,other,w,r);
   if(hit)candidates.push({x:dx+hit.x-p.x,y:dy+hit.y-p.y,guide:hit});
  }
 }
 if(!candidates.length)return fallback;
 const score=q=>{
  let shared=0;
  for(const w of walls){
   const m={...w,x1:w.x1+q.x,y1:w.y1+q.y,x2:w.x2+q.x,y2:w.y2+q.y};
   for(const z of other)if(collinearOverlap(m,z)){
    const len=Math.hypot(m.x2-m.x1,m.y2-m.y1),ux=(m.x2-m.x1)/len,uy=(m.y2-m.y1)/len;
    const a=(z.x1-m.x1)*ux+(z.y1-m.y1)*uy,b=(z.x2-m.x1)*ux+(z.y2-m.y1)*uy;
    shared+=Math.max(0,Math.min(len,Math.max(a,b))-Math.max(0,Math.min(a,b)));
   }
  }
  return shared*2-Math.hypot(q.x-dx,q.y-dy);
 };
 return candidates.map(q=>({q,score:score(q)})).sort((a,b)=>b.score-a.score)[0].q;
}
function collinearOverlap(w,z){
 const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(len<.001)return false;
 const ux=dx/len,uy=dy/len;
 const points=[[z.x1-w.x1,z.y1-w.y1],[z.x2-w.x1,z.y2-w.y1]];
 if(points.some(([x,y])=>Math.abs(x*uy-y*ux)>.002))return false;
 const [a,b]=points.map(([x,y])=>x*ux+y*uy);
 return Math.min(len,Math.max(a,b))-Math.max(0,Math.min(a,b))>.018;
}
function groupConflict(w,other){return other.some(z=>collinearOverlap(w,z))}
function openingProjection(o,w,z){
 const dx=z.x2-z.x1,dy=z.y2-z.y1,l2=dx*dx+dy*dy;if(!l2)return null;
 const x=w.x1+(w.x2-w.x1)*o.t,y=w.y1+(w.y2-w.y1)*o.t;
 const t=((x-z.x1)*dx+(y-z.y1)*dy)/l2,back=(w.x2-w.x1)*dx+(w.y2-w.y1)*dy<0;
 return {...o,wallId:z.id,t,right:back?!o.right:o.right,outside:back?!o.outside:o.outside};
}
// Keep independent editable contours; derive the single physical wall wherever axes overlap.
// The first existing wall defines the common axis and its construction properties.
function physicalPlan(plan){
 const walls=[],owners=new Map(),rank=new Map(plan.walls.map((w,i)=>[w.id,i]));
 for(const raw of plan.walls){
  let w={...raw,memberIds:[raw.id]},changed=true;
  while(changed){
   changed=false;
   for(let i=0;i<walls.length;i++){
    const prior=walls[i];if(!collinearOverlap(w,prior))continue;
    const z=rank.get(prior.id)<=rank.get(w.id)?prior:w,other=z===prior?w:prior;
    const dx=z.x2-z.x1,dy=z.y2-z.y1,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
    const a=(other.x1-z.x1)*ux+(other.y1-z.y1)*uy,b=(other.x2-z.x1)*ux+(other.y2-z.y1)*uy,lo=Math.min(0,a,b),hi=Math.max(len,a,b);
    w={...z,x1:z.x1+lo*ux,y1:z.y1+lo*uy,x2:z.x1+hi*ux,y2:z.y1+hi*uy,memberIds:[...z.memberIds,...other.memberIds]};
    walls.splice(i,1);changed=true;break;
   }
  }
  walls.push(w);
 }
 if(walls.length===plan.walls.length)return plan;
 walls.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
 for(const w of walls)for(const id of w.memberIds)owners.set(id,w);
 const source=new Map(plan.walls.map(w=>[w.id,w]));
 const openings=plan.openings.flatMap(o=>{const z=owners.get(o.wallId),w=source.get(o.wallId);return z&&w?[openingProjection(o,w,z)]:[]});
 return {...plan,walls,openings};
}
function openingCollision(o,walls,openings){
 const w=walls.find(w=>w.id===o.wallId);if(!w)return false;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);
 return openings.some(b=>{
  if(b.id===o.id)return false;
  const z=walls.find(w=>w.id===b.wallId);
  if(!z||z.id!==w.id&&!collinearOverlap(w,z))return false;
  const projected=openingProjection(b,z,w);
  return projected&&Math.abs(projected.t-o.t)*len+1e-7<(o.width+b.width)/2;
 });
}
function groupGeometryValid(lines,other){
 const walls=[...other,...lines];
 return lines.every((w,i)=>{const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);return len>=.05&&[w.x1,w.y1,w.x2,w.y2].every(Number.isFinite)&&wallFits(w,len)&&!groupConflict(w,lines.slice(i+1))})&&
 current.openings.every(o=>!openingCollision(o,walls,current.openings))&&
 physicalOpeningHeightsValid({walls,openings:current.openings});
}
function physicalOpeningHeightsValid(plan){
 const p=physicalPlan(plan);return p.openings.every(o=>{const z=p.walls.find(w=>w.id===o.wallId);return !z||(o.height||(o.type==='door'?2.1:1.2))+(o.sill||0)<=(z.height||2.5)+1e-7});
}
function sharedWallAt(w,plan=current){return plan.walls.some(z=>z.id!==w.id&&collinearOverlap(w,z))}

// Adjust touching corners and T-junctions of the same group when editing one wall.
function connectedGroupEdit(original,changed){
 const base=original.find(w=>w.id===changed.id);if(!base)return [];
 return original.map(w=>{
  if(w.id===changed.id)return {...changed,groupKind:'custom',groupName:w.groupName||groupLabel(original)};
  const result={...w,groupKind:'custom',groupName:w.groupName||groupLabel(original)};
  for(const k of [1,2]){
   const p={x:w['x'+k],y:w['y'+k]},hit=distPointSegment(p,base);
   if(hit.d<.002){result['x'+k]=changed.x1+(changed.x2-changed.x1)*hit.t;result['y'+k]=changed.y1+(changed.y2-changed.y1)*hit.t}
  }
  return result;
 });
}
// Editar un tramo no altera sus vecinos. La propagación requiere activar Uniones.
function linkedWallEdit(w){return !!w?.groupId&&linkedWallGroup===w.groupId}
function independentGroupShape(w,next){
 if(!w.groupId||!['x1','y1','x2','y2'].some(k=>Math.abs(w[k]-next[k])>1e-8))return;
 const members=groupedWalls(w.groupId),label=groupLabel(members);
 for(const member of members){member.groupKind='custom';member.groupName=member.groupName||label}
}
function toggleWallLinks(){
 const w=selected?.kind==='wall'&&current.walls.find(z=>z.id===selected.id);if(!w?.groupId)return;
 linkedWallGroup=linkedWallEdit(w)?'':w.groupId;drag=null;draw();
 status(linkedWallEdit(w)?'Uniones activadas: al editar el tramo, se ajustan sus extremos conectados.':'Uniones desactivadas: solo se modifica el tramo seleccionado.');
}
function assignGroupGeometry(lines){for(const line of lines){const w=current.walls.find(z=>z.id===line.id);if(w)Object.assign(w,line)}}
function createTemplateGroup(kind,lines){
 if(!lines.length)return false;
 const id=uid(),thickness=Number($('#pcThickness',root).value)||.15,height=defaultWallHeight();
 // Never silently discard a side: otherwise a perimeter would no longer be a single valid shape.
 if(lines.every(w=>duplicateSegment(w,current.walls))){status('Ya existe una figura idéntica en esa posición.',true);return false}
 snapshot();current.walls.push(...lines.map(w=>({...w,id:uid(),height,thickness:w.kind==='partition'?Math.min(thickness,.10):thickness,groupId:id,groupKind:kind})));
 pickFilter='all';$('#pcPickFilter',root).value='all';templateStart=null;templatePreview=null;setTool('select');selectElement('group',id);
 status('Plantilla colocada. Arrastra para moverla, ajusta las esquinas o pulsa Grosor.');return true;
}
function startTemplate(kind){
 const same=tool==='template'&&templateKind===kind;templateKind=kind;
 if(same)return toggleDrawingTool('template');
 selected=null;setTool('template');renderSelection();draw();return true;
}
function grabGroup(e,p,id,handle=null){
 const original=groupedWalls(id).map(w=>({...w})),bounds=groupBounds(original);if(!bounds)return;
 selectElement('group',id);
 drag={kind:handle?'group-resize':'group-move',id,original,bounds,contents:groupContents(id),handle:handle?.k,screenFrom:{x:e.clientX,y:e.clientY},pointer:e.pointerId};
 e.currentTarget.setPointerCapture?.(e.pointerId);
}
function rotateGroup(degrees){
 const ws=groupedWalls(selected?.id),b=groupBounds(ws);if(!b)return;
 const a=degrees*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
 const point=(x,y)=>({x:b.x+(x-b.x)*cos-(y-b.y)*sin,y:b.y+(x-b.x)*sin+(y-b.y)*cos}),lines=transformGroup(ws,point);
 if(!isFullGroup(selected.id)&&!groupGeometryValid(lines,current.walls.filter(w=>w.groupId!==selected.id)))return status('El giro haría coincidir dos huecos o impediría conservar alguno.',true);
 snapshot();moveGroupContents(groupContents(selected.id),point,degrees);assignGroupGeometry(lines);renderSelection();draw();status('Conjunto girado. Se conservan las puertas y ventanas.');
}
function duplicateGroup(){
 const ws=groupedWalls(selected?.id),b=groupBounds(ws);if(!b)return;
 const id=uid(),ids=new Map(),dx=b.width+.3;
 const lines=transformGroup(ws,(x,y)=>({x:x+dx,y:y})).map(w=>{const next=uid();ids.set(w.id,next);return {...w,id:next,groupId:id}});
 if(lines.every(z=>duplicateSegment(z,current.walls)))return status('Ya existe un conjunto idéntico en esa posición.',true);
 snapshot();current.walls.push(...lines);current.openings.push(...current.openings.filter(o=>ids.has(o.wallId)).map(o=>({...o,id:uid(),wallId:ids.get(o.wallId)})));(current.elements??=[]).push(...groupedElements(selected.id).map(o=>({...o,id:uid(),groupId:id,x:o.x+dx})));
 selectElement('group',id);fitPlan();status('Conjunto duplicado. Arrástralo a su nueva posición.');
}
function editGroupWalls(){
 linkedWallGroup='';pickFilter='walls';$('#pcPickFilter',root).value=pickFilter;
 selected=null;setTool('select');renderSelection();draw();status('Edición independiente · toca un muro. Los demás no se moverán. Pulsa Conjunto entero para moverlos juntos.');
}
function selectGroupMode(){
 linkedWallGroup='';pickFilter='groups';$('#pcPickFilter',root).value=pickFilter;
 const w=current.walls.find(w=>w.id===selected?.id);
 if(w?.groupId){setTool('select');selectElement('group',w.groupId)}
 else{selected=null;setTool('select');renderSelection();draw()}
 status('Toca el interior de una plantilla para seleccionarla entera.');
}
function connectedContour(wall,walls){
 const component=[wall],seen=new Set([wall.id]);
 for(let i=0;i<component.length;i++)for(const w of walls){
  if(seen.has(w.id))continue;
  const a=component[i],near=[1,2].some(k=>distPointSegment({x:a['x'+k],y:a['y'+k]},w).d<.012||distPointSegment({x:w['x'+k],y:w['y'+k]},a).d<.012);
  if(near){seen.add(w.id);component.push(w)}
 }
 return component;
}
function groupOldContour(){
 if(!current.walls.length)return status('Añade muros antes de agrupar el plano.',true);
 const id=isFullGroup(current.fullGroupId)?current.fullGroupId:uid();
 if(!isFullGroup(id)||elements(current).some(o=>o.groupId!==id)){
  if(!confirm('¿Agrupar todo el plano, incluidos tabiques, puertas, ventanas, mobiliario e instalaciones? Puedes editar cada tramo o pieza por separado después.'))return;
  snapshot();assignFullGroup(current,id);
 }
 pickFilter='groups';$('#pcPickFilter',root).value=pickFilter;setTool('select');selectElement('group',id);status('Plano completo agrupado. Arrastra para moverlo; usa Editar tramos o Piezas para editar por separado.');
}
function applyGroup(){
 const ws=groupedWalls(selected?.id),b=groupBounds(ws);if(!b)return;
 const width=readMeasure('pcGroupWidth'),height=readMeasure('pcGroupHeight'),x=readMeasure('pcGroupX'),y=readMeasure('pcGroupY');
 if(![width,height,x,y].every(Number.isFinite)||width<.3||height<.3||b.width<.01||b.height<.01)return inspectorStatus('Introduce dimensiones mayores o iguales a 30 cm y una posición válida.',true);
 if(['square','circle'].includes(ws[0].groupKind)&&Math.abs(width-height)>.001)return inspectorStatus('El cuadrado o círculo debe conservar el mismo ancho y alto. Modifica ambos valores.',true);
 const name=$('#pcElementName',root).value.trim(),point=(a,c)=>({x:x+(a-b.left)*width/b.width,y:y+(c-b.top)*height/b.height}),lines=transformGroup(ws,point).map(w=>({...w,groupName:name}));
 if(!(isFullGroup(selected.id)&&Math.abs(width-b.width)<1e-6&&Math.abs(height-b.height)<1e-6)&&!groupGeometryValid(lines,current.walls.filter(w=>w.groupId!==selected.id)))return inspectorStatus('Las nuevas medidas no permiten conservar algún hueco.',true);
 snapshot();moveGroupContents(groupContents(selected.id),point);assignGroupGeometry(lines);renderSelection();draw();inspectorStatus('Medidas del conjunto aplicadas. Pulsa Guardar.');
}
// Modify only thickness, not the wall axes, opening dimensions or grouping.
function thicknessUpdates(plan,ids,values){
 const changes=[],selectedIds=new Set(ids);
 for(const w of plan.walls){
  if(!selectedIds.has(w.id))continue;
  const kind=w.kind==='partition'?'partition':'wall',value=values[kind];
  if(value==null)continue;
  if(!Number.isFinite(value)||value<.05||value>1)throw Error('Introduce un grosor entre 5 y 100 cm.');
  if(Math.abs((w.thickness||.15)-value)>1e-8)changes.push({...w,thickness:value});
 }
 return changes;
}
function selectedThicknessWalls(){
 if(selected?.kind==='group')return groupedWalls(selected.id);
 if(selected?.kind==='wall')return current.walls.filter(w=>w.id===selected.id);
 return [];
}
function renderThicknessPanel(){
 const panel=$('[data-pc-panel="thickness"]',root),walls=selectedThicknessWalls();if(!panel)return;
 const field=(kind,label)=>{const group=walls.filter(w=>(w.kind==='partition'?'partition':'wall')===kind);if(!group.length)return '';
  const values=[...new Set(group.map(w=>Math.round((w.thickness||.15)*1000)/10))],uniform=values.length===1;
  return '<label>'+label+' · '+group.length+' tramo(s)<div class="pc-thickness-field"><input type="number" step=".1" min="5" max="100" inputmode="decimal" id="pcThickness-'+kind+'" value="'+(uniform?safe(values[0]):'')+'" placeholder="'+(uniform?'':'Varios · sin cambiar')+'"><span>cm</span></div></label>';
 };
 panel.innerHTML='<div class="pc-thickness-panel">'+(walls.length?field('wall','Muros')+field('partition','Tabiques')+'<p class="field-help">Se mantienen los ejes, las puertas y las ventanas. La superficie interior puede variar. Deja vacío un campo para no cambiar ese tipo.</p><button class="primary-button" type="button" data-pc-apply-thickness>Aplicar grosor</button>':'<p>Selecciona un muro, tabique o conjunto.</p>')+'</div>';
}
function applySelectedThickness(){
 if(!ensureCalibrated())return;
 const ids=selectedThicknessWalls().map(w=>w.id),values={};
 for(const k of ['wall','partition']){const field=$('#pcThickness-'+k,root);if(field&&field.value.trim()!=='')values[k]=Number(field.value.replace(',','.'))/100}
 let changes;try{changes=thicknessUpdates(current,ids,values)}catch(e){return status(e.message,true)}
 if(!changes.length){closeEditorDrawer();return status('Se conserva el grosor actual.')}
 snapshot();assignGroupGeometry(changes);closeEditorDrawer();renderSelection();draw();status('Grosor actualizado en '+changes.length+' tramo(s). Pulsa Guardar.');
}
function templateTap(p){
 const point=tracePoint(p);
 if(!templateStart){templateStart=point;templatePreview=null;draw();return status('Marca la esquina opuesta para definir el perímetro.')}
 const lines=templateSegments(templateKind,templateStart,point);
 if(!lines.length)return status('Marca una esquina más alejada (mínimo 30 cm por lado).',true);
 if(!createTemplateGroup(templateKind,lines)){templateStart=null;templatePreview=null;draw()}
}
function alignWallEnds(){
 const w=current.walls.find(x=>x.id===selected?.id);if(!w)return;
 const next={...w},guides=[];
 for(const k of [1,2]){
  const q=joinPoint({x:next['x'+k],y:next['y'+k]},current.walls,w,joinRadius(),{x:next['x'+(3-k)],y:next['y'+(3-k)]});
  if(q){next['x'+k]=q.x;next['y'+k]=q.y;guides.push(q)}
 }
 const len=Math.hypot(next.x2-next.x1,next.y2-next.y1);
 if(!guides.length||['x1','y1','x2','y2'].every(k=>Math.abs(next[k]-w[k])<1e-8))return status('No hay extremos cercanos pendientes de encajar.');
 if(!groupGeometryValid([next],current.walls.filter(z=>z.id!==w.id)))return status('El ajuste haría coincidir dos huecos.',true);
 if(len<.05||!wallFits(w,len))return status('No se puede acortar este muro sin afectar sus huecos.',true);
 if(linkedWallEdit(w)){const lines=connectedGroupEdit(groupedWalls(w.groupId),next);if(!groupGeometryValid(lines,current.walls.filter(z=>z.groupId!==w.groupId)))return status('No se puede ajustar sin afectar a los otros tramos o huecos.',true);snapshot();assignGroupGeometry(lines)}
 else{snapshot();independentGroupShape(w,next);Object.assign(w,{x1:next.x1,y1:next.y1,x2:next.x2,y2:next.y2})}
 renderSelection();draw();status('Extremos encajados. Revisa las cotas y guarda el plano.');
}
// Encajar el contorno del mueble con la cara de una pared, no su centro con el eje.
// No se encaja sobre un hueco existente, ni se cambian las dimensiones.
function furnitureFit(o,walls,openings,r,align=false){
 if(elementInfo(o)[6])return null;
 let best=null,bestDistance=r;
 for(const w of walls){
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(len<.05)continue;
  const ux=dx/len,uy=dy/len,nx=-uy,ny=ux,along=(o.x-w.x1)*ux+(o.y-w.y1)*uy,signed=(o.x-w.x1)*nx+(o.y-w.y1)*ny;
  if(Math.abs(signed)<.001)continue;
  const wallAngle=Math.atan2(dy,dx)*180/Math.PI;
  const angle=align?((wallAngle+(signed<0?180:0))%360+360)%360:o.angle||0;
  const a=(angle-wallAngle)*Math.PI/180,extent=(Math.abs(Math.cos(a))*o.width+Math.abs(Math.sin(a))*o.depth)/2,depth=(Math.abs(Math.sin(a))*o.width+Math.abs(Math.cos(a))*o.depth)/2;
  if(along-extent<-.01||along+extent>len+.01)continue;
  if(openings.some(g=>g.wallId===w.id&&Math.abs(g.t*len-along)<extent+g.width/2+.02))continue;
  const offset=Math.sign(signed)*(depth+(w.thickness||.15)/2+.01)-signed,d=Math.abs(offset);
  if(d>bestDistance)continue;
  const candidate={x:o.x+nx*offset,y:o.y+ny*offset,angle};
  // Evitar mover la pieza al interior de otra pared adyacente.
  const overlaps=walls.some(z=>{
   if(z===w)return false;
   const zx=z.x2-z.x1,zy=z.y2-z.y1,zl=Math.hypot(zx,zy);if(zl<.05)return false;
   const b=(angle-Math.atan2(zy,zx)*180/Math.PI)*Math.PI/180;
   const ex=(Math.abs(Math.cos(b))*o.width+Math.abs(Math.sin(b))*o.depth)/2,ez=(Math.abs(Math.sin(b))*o.width+Math.abs(Math.cos(b))*o.depth)/2;
   const vx=candidate.x-z.x1,vy=candidate.y-z.y1,along2=(vx*zx+vy*zy)/zl,side2=Math.abs((-vx*zy+vy*zx)/zl);
   return along2+ex>0&&along2-ex<zl&&side2+1e-7<ez+(z.thickness||.15)/2;
  });
  if(overlaps)continue;
  bestDistance=d;best={...candidate,guide:{x:w.x1+ux*along,y:w.y1+uy*along}};
 }
 return best;
}
function rotateFurniture(delta){
 const o=elements(current).find(x=>x.id===selected?.id);if(!o||!Number.isFinite(delta))return;
 snapshot();o.angle=((o.angle||0)+delta+360)%360;renderSelection();draw();status('Giro aplicado: '+fmt(o.angle)+'°. Puedes mover la pieza o encajarla a una pared.');
}
function alignFurniture(){
 const o=elements(current).find(x=>x.id===selected?.id);if(!o)return;
 const fitted=furnitureFit(o,current.walls,current.openings,.6,true);
 if(!fitted)return status('Acerca el mueble a una pared libre de huecos y vuelve a pulsar Encajar.',true);
 snapshot();o.x=fitted.x;o.y=fitted.y;o.angle=fitted.angle;renderSelection();draw();status('Mueble encajado a la cara del muro. Pulsa Guardar.');
}
// Centros libres para un hueco: conserva la anchura y busca la posición más próxima.
function nearestOpeningT(o,w,openings,limit=Infinity){
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),half=o.width/2;
 if(!(half>0&&len>=o.width))return null;
 const blocked=openings.filter(b=>b.wallId===w.id&&b.id!==o.id).map(b=>[b.t*len-b.width/2,b.t*len+b.width/2]).sort((a,b)=>a[0]-b[0]);
 const intervals=[];let start=0;
 for(const [a,b] of blocked){if(a-start>=o.width-1e-7)intervals.push([start+half,a-half]);start=Math.max(start,b)}
 if(len-start>=o.width-1e-7)intervals.push([start+half,len-half]);
 const wanted=o.t*len;let best=null,distance=limit+1e-7;
 for(const [a,b] of intervals){const x=Math.max(a,Math.min(b,wanted)),d=Math.abs(x-wanted);if(d<distance){best=x/len;distance=d}}
 return best;
}
// Posibles huecos entre tramos colineales. Solo se convierten en puerta/ventana
// con confirmación del usuario: un espacio gráfico no prueba que exista un hueco real.
function gapAtPoint(p,walls,r){
 let best=null,dist=r;
 for(let i=0;i<walls.length;i++)for(let j=i+1;j<walls.length;j++){
  const a=walls[i],b=walls[j],ax=a.x2-a.x1,ay=a.y2-a.y1,bx=b.x2-b.x1,by=b.y2-b.y1,al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);
  if(al<.3||bl<.3||Math.abs(ax*by-ay*bx)>al*bl*.04)continue;
  for(const k of [1,2])for(const l of [1,2]){
   const x1=a['x'+k],y1=a['y'+k],x2=b['x'+l],y2=b['y'+l],dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy);
   if(len<.5||len>2.6||Math.abs(dx*ay-dy*ax)/al>.075)continue;
   if((a['x'+(3-k)]-x1)*dx+(a['y'+(3-k)]-y1)*dy>=0||(b['x'+(3-l)]-x2)*dx+(b['y'+(3-l)]-y2)*dy<=0)continue;
   const segment={x1,y1,x2,y2},hit=distPointSegment(p,segment);
   if(hit.d>=dist||hit.t<.15||hit.t>.85||walls.some(z=>distPointSegment({x:(x1+x2)/2,y:(y1+y2)/2},z).d<.08))continue;
   dist=hit.d;best={...segment,width:len,kind:a.kind===b.kind?a.kind:'wall',thickness:Math.min(a.thickness||.15,b.thickness||.15),height:Math.min(a.height||2.5,b.height||2.5)};
  }
 }
 return best;
}
function suggestOpeningOnWall(gap,w,o,openings){
 if(!gap||!w)return null;
 const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy),gx=gap.x2-gap.x1,gy=gap.y2-gap.y1;
 if(!len||Math.abs(dx*gy-dy*gx)>len*gap.width*.12)return null;
 const hit=distPointSegment({x:(gap.x1+gap.x2)/2,y:(gap.y1+gap.y2)/2},w);
 if(hit.d>.25)return null;
 const next={...o,width:gap.width,t:hit.t};
 if(next.t*len-next.width/2<-.001||(1-next.t)*len-next.width/2<-.001)return null;
 if(openings.some(g=>g.id!==next.id&&g.wallId===w.id&&Math.abs(g.t-next.t)*len<(g.width+next.width)/2-.001))return null;
 return next;
}
// Magnetic fit to measured jambs, never to an arbitrary grid point. A source
// proposal must lie on the hosting axis and be free of other openings.
function openingGapFit(plan,o,p,refs=[],radius=.45){
 const w=plan.walls.find(z=>z.id===o.wallId);if(!w)return null;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);if(!len)return null;
 const candidates=(plan.scanReview?.gaps||[]).filter(g=>g.state!=='ignored'&&!plan.openings.some(z=>z.id!==o.id&&z.scanGapId===g.id));
 const raster=gapAtPoint(p,refs,radius);if(raster)candidates.push(raster);
 let best=null,score=Infinity;
 for(const g of candidates){
  if(!(g.width>0))continue;
  const center={x:(g.x1+g.x2)/2,y:(g.y1+g.y2)/2};
  const distance=Math.hypot(p.x-center.x,p.y-center.y);
  if(distance>radius||distance>=score)continue;
  // Both jambs must actually be on this axis (not just intersect its centre).
  if([1,2].some(k=>distPointSegment({x:g['x'+k],y:g['y'+k]},w).d>.13))continue;
  const next=suggestOpeningOnWall(g,w,o,plan.openings);
  if(!next||next.height+(next.sill||0)>(w.height||2.5)+1e-7||openingCollision(next,plan.walls,plan.openings))continue;
  // A corner or crossing wall must not run through the opening.
  const dx=(w.x2-w.x1)/len,dy=(w.y2-w.y1)/len,c={x:w.x1+(w.x2-w.x1)*next.t,y:w.y1+(w.y2-w.y1)*next.t};
  if(plan.walls.some(z=>z.id!==w.id&&!collinearOverlap(w,z)&&[-.32,0,.32].some(t=>distPointSegment({x:c.x+dx*next.width*t,y:c.y+dy*next.width*t},z).d<.075)))continue;
  score=distance;best={next,gap:g,guide:c};
 }
 return best;
}
function openingCenter(o,w){return {x:w.x1+(w.x2-w.x1)*o.t,y:w.y1+(w.y2-w.y1)*o.t}}
function commitOpeningGap(plan,o,fit){
 if(fit.wall)plan.walls.push(fit.wall);
 Object.assign(o,fit.next);
 if((fit.wall||fit.manualJamb)&&!fit.gap.id&&o.scanGapId){const old=plan.scanReview?.gaps?.find(g=>g.id===o.scanGapId);if(old&&old.state==='accepted'){old.state='pending';plan.scanReview.pending=true}delete o.scanGapId;delete o.scanGapNumber}
 if(fit.gap.id){
  if(o.scanGapId&&o.scanGapId!==fit.gap.id){const old=plan.scanReview?.gaps?.find(g=>g.id===o.scanGapId);if(old&&old.state==='accepted'){old.state='pending';plan.scanReview.pending=true}}
  o.scanGapId=fit.gap.id;o.scanGapNumber=plan.scanReview.gaps.indexOf(fit.gap)+1;fit.gap.state='accepted';fit.gap.type=o.type;
 }
}
// A genuine interruption can require a support segment spanning the jambs.
// The segment is completely occupied by the opening, not a new solid wall.
function openingPhysicalFit(plan,o,p,radius=.45){
 const host=plan.walls.find(w=>w.id===o.wallId),g=gapAtPoint(p,plan.walls,radius);if(!host||!g)return null;
 const dx=host.x2-host.x1,dy=host.y2-host.y1,len=Math.hypot(dx,dy);if(!len||Math.abs(dx*(g.y2-g.y1)-dy*(g.x2-g.x1))>len*g.width*.04)return null;
 if(Math.abs(dx*(g.y1-host.y1)-dy*(g.x1-host.x1))/len>.10||o.height+(o.sill||0)>g.height+1e-7)return null;
 const {width,...segment}=g;
 const w={...segment,id:uid()},next={...o,wallId:w.id,t:.5,width};
 if(openingCollision(next,[...plan.walls,w],plan.openings))return null;
 const guide=openingCenter(next,w);
 const source=(plan.scanReview?.gaps||[]).find(q=>q.state!=='ignored'&&Math.abs(q.width-width)<.10&&Math.hypot((q.x1+q.x2)/2-guide.x,(q.y1+q.y2)/2-guide.y)<.12&&!plan.openings.some(z=>z.id!==o.id&&z.scanGapId===q.id));
 return {next,gap:source||g,guide,wall:w};
}
// A window can have thin strokes across the gap, so sample the dark wall
// mass on several parallel lines, not merely a break in the centreline.
function rasterJambGap(p,w,pixels,pw,ph,ref,radius=.8){
 const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(!len||!pw||!ph)return null;
 const ux=dx/len,uy=dy/len,nx=-uy,ny=ux,at=distPointSegment(p,w).t*len;
 const pixelSize=Math.max(ref.width/pw,ref.height/ph),step=Math.max(.012,pixelSize*.8);
 const begin=Math.max(0,at-radius-1.6),end=Math.min(len,at+radius+1.6);
 const ink=(x,y)=>{const a=Math.round((x/ref.width+.5)*pw-.5),b=Math.round((y/ref.height+.5)*ph-.5);if(a<0||b<0||a>=pw||b>=ph)return false;const i=(b*pw+a)*4;return pixels[i+3]>100&&pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114<115};
 let best=null,score=Infinity;
 for(const offset of [0,-.045,.045,-.09,.09]){
  const values=[],band=Math.min(.09,Math.max(.035,(w.thickness||.15)*.38));
  for(let t=begin;t<=end;t+=step){let count=0;for(let i=-3;i<=3;i++){const o=offset+i*band/3;if(ink(w.x1+ux*t+nx*o,w.y1+uy*t+ny*o))count++}values.push({t,v:count/7})}
  const smooth=values.map((q,i)=>(q.v+(values[i-1]?.v??q.v)+(values[i+1]?.v??q.v))/3);
  const strong=.65,weak=.40;let a=-1;
  for(let i=0;i<=values.length;i++){
   if(i<values.length&&smooth[i]<weak){if(a<0)a=i;continue}
   if(a<0)continue;const b=i-1,left=values[a].t-step/2,right=values[b].t+step/2,width=right-left,mid=(left+right)/2;
   const n=Math.max(2,Math.round(.13/step)),before=smooth.slice(Math.max(0,a-n),a),after=smooth.slice(i,i+n);
   if(width>=.40&&width<=2.6&&Math.abs(mid-at)<=radius&&left>=0&&right<=len&&before.length===n&&after.length===n&&before.every(v=>v>=strong)&&after.every(v=>v>=strong)){
    const c=Math.abs(mid-at)+Math.abs(offset)*.35;
    if(c<score){score=c;best={x1:w.x1+ux*left,y1:w.y1+uy*left,x2:w.x1+ux*right,y2:w.y1+uy*right,width,confidence:'raster-jambs'}}
   }a=-1;
  }
 }
 return best;
}
function originalJambFit(o,w,p){
 if(!underlay||!current.background||underlayId!==current.background.id)return null;
 try{const c=document.createElement('canvas'),s=Math.min(1,1800/Math.max(underlay.width,underlay.height));c.width=Math.max(1,Math.round(underlay.width*s));c.height=Math.max(1,Math.round(underlay.height*s));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(underlay,0,0,c.width,c.height);
  const gap=rasterJambGap(p,w,ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,current.background);
  if(!gap)return null;
  return explicitJambFit(current,o,w,{x:gap.x1,y:gap.y1},{x:gap.x2,y:gap.y2},.16);
 }catch{return null}
}
function explicitJambFit(plan,o,w,a,b,tolerance=.28){
 const u=distPointSegment(a,w),v=distPointSegment(b,w),len=u.len;
 if(!len||u.d>tolerance||v.d>tolerance)return null;
 const width=Math.abs(u.t-v.t)*len,t=(u.t+v.t)/2;
 if(width<.30||width>4||o.height+(o.sill||0)>(w.height||2.5)+1e-7)return null;
 const next={...o,width,t};
 if(openingCollision(next,plan.walls,plan.openings))return null;
 const dx=(w.x2-w.x1)/len,dy=(w.y2-w.y1)/len,guide=openingCenter(next,w);
 if(plan.walls.some(z=>z.id!==w.id&&!collinearOverlap(w,z)&&[-.32,0,.32].some(k=>distPointSegment({x:guide.x+dx*width*k,y:guide.y+dy*width*k},z).d<.075)))return null;
 const gap=(plan.scanReview?.gaps||[]).find(q=>q.state!=='ignored'&&Math.abs(q.width-width)<.14&&Math.hypot((q.x1+q.x2)/2-guide.x,(q.y1+q.y2)/2-guide.y)<.15&&!plan.openings.some(z=>z.id!==o.id&&z.scanGapId===q.id))||{width};
 return {next,gap,guide,manualJamb:true};
}
let jambStart=null;
function manualJambTap(p){
 const o=selectedDimension()?.opening,w=o&&current.walls.find(z=>z.id===o.wallId);
 if(!w){setTool('select');return status('Selecciona primero una puerta o ventana.',true)}
 if(distPointSegment(p,w).d>.28)return status('Marca el extremo del hueco sobre el muro seleccionado.',true);
 if(!jambStart){jambStart=p;draw();return status('Marca el otro extremo del hueco.')}
 const fit=explicitJambFit(current,o,w,jambStart,p);
 if(!fit){jambStart=null;draw();return status('No encaja o coincide con otro elemento. Marca de nuevo los dos extremos.',true)}
 snapshot();commitOpeningGap(current,o,fit);setTool('select');renderScanReview();renderSelection();draw();status('Hueco ajustado · '+fmt(o.width)+' m. Pulsa Guardar.');
}
function snapSelectedOpening(){
 const o=selectedDimension()?.opening,w=o&&current.walls.find(z=>z.id===o.wallId);if(!w)return;
 const center=openingCenter(o,w),fit=originalJambFit(o,w,center)||openingGapFit(current,o,center,referenceWalls(),.65)||openingPhysicalFit(current,o,center,.65);
 if(!fit){setTool('jamb-fit');draw();return status('Marca los dos extremos del hueco original. La pieza se ajustará exactamente a ellos.')} 
 snapshot();commitOpeningGap(current,o,fit);renderScanReview();renderSelection();draw();status('Encajado en el hueco · '+fmt(o.width)+' m. Pulsa Guardar.');
}
// Interior entre caras de muros para recintos convexos. No se inventan áreas cuando el contorno
// tiene entrantes, aristas degeneradas, pilares o espesores incompatibles en cruces.
function roomInterior(room,walls){
 const pts=room.points,n=pts.length;if(n<3||room.edgeIds?.length!==n)return null;
 const lines=[];
 for(let i=0;i<n;i++){
  const a=pts[i],b=pts[(i+1)%n],c=pts[(i+2)%n],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(len<.001||dx*(c.y-b.y)-dy*(c.x-b.x)<-1e-8)return null;
  const wall=walls.find(w=>w.id===room.edgeIds[i]);if(!wall)return null;
  const nx=-dy/len,ny=dx/len,half=(wall.thickness||.15)/2;
  lines.push({nx,ny,c:nx*a.x+ny*a.y+half});
 }
 const inner=[];
 for(let i=0;i<n;i++){
  const a=lines[(i+n-1)%n],b=lines[i],det=a.nx*b.ny-a.ny*b.nx;
  if(Math.abs(det)<1e-8){if(Math.abs(a.c-b.c)>1e-7||a.nx*b.nx+a.ny*b.ny<0)return null;const p=pts[i],offset=b.c-b.nx*p.x-b.ny*p.y;inner.push({x:p.x+b.nx*offset,y:p.y+b.ny*offset});continue}
  inner.push({x:(a.c*b.ny-a.ny*b.c)/det,y:(a.nx*b.c-a.c*b.nx)/det});
 }
 if(inner.some(p=>lines.some(l=>l.nx*p.x+l.ny*p.y<l.c-1e-6)))return null;
 let area=0,perimeter=0;
 for(let i=0;i<n;i++){const a=inner[i],b=inner[(i+1)%n];area+=a.x*b.y-b.x*a.y;perimeter+=Math.hypot(a.x-b.x,a.y-b.y)}
 area/=2;if(area<=.001||area>room.area+1e-6||!Number.isFinite(perimeter))return null;
 return {area,perimeter,points:inner};
}
const floorFinishes={none:['Sin definir','#d7c6ab','matte'],ceramic:['Cerámica clara','#e5e3d9','tile'],wood:['Madera','#b98b58','wood'],stone:['Piedra','#aab0b3','stone'],concrete:['Hormigón','#b8bec3','concrete'],dark:['Pavimento oscuro','#687580','stone'],
 oak:['Roble natural','#d2aa78','wood'],oakWhite:['Roble blanqueado','#e1d3bd','wood'],walnut:['Nogal oscuro','#8d6245','wood'],ash:['Fresno gris','#b6b2a7','wood'],herringbone:['Parqué espiga','#bd976c','herringbone'],woodPorcelain:['Porcelánico efecto madera','#bc9a79','wood'],
 marbleWhite:['Mármol blanco veteado','#f2f1e9','marble'],marbleBlack:['Mármol negro','#55565c','marble'],travertine:['Travertino beige','#d7c5a8','stone'],slate:['Pizarra antracita','#627078','slate'],porcelainGrey:['Porcelánico gran formato gris','#a6afb1','largeTile'],porcelainCream:['Porcelánico gran formato crema','#e7d8bd','largeTile'],terracotta:['Barro cocido','#bd8264','tile'],checker:['Baldosa damero','#e1dbd0','checker'],terrazzo:['Terrazo','#e4d9c8','terrazzo'],hydraulic:['Baldosa hidráulica','#c4c8bd','hydraulic'],microcement:['Microcemento cálido','#b9ac9c','concrete'],microcementGrey:['Microcemento gris','#a2a9ab','concrete'],carpet:['Moqueta beige','#bfae98','fabric'],carpetGrey:['Moqueta gris','#a3a6a7','fabric'],deck:['Tarima exterior','#9d7956','deck']};
const floorFinish=r=>floorFinishes[current.roomFinishes?.[r.key]]||floorFinishes.none;
function floorFinishOptions(value='none'){
 return Object.entries(floorFinishes).map(([k,f])=>'<option value="'+k+'" '+(value===k?'selected':'')+'>'+safe(f[0])+'</option>').join('');
}
function setRoomFinish(plan,key,value){
 if(!Object.hasOwn(floorFinishes,value)||!enclosures(plan.walls).some(r=>r.key===key)|| (plan.roomFinishes?.[key]||'none')===value)return false;
 plan.roomFinishes??={};plan.roomFinishes[key]=value;return true;
}

function originalRoomLabel(plan,r){return window.LQDDPlanDesigner?.roomLabelAt?.(r,plan.sourceRoomLabels)||null}
function roomNameFor(plan,r,i){return plan.roomNames?.[r.key]||originalRoomLabel(plan,r)?.text||'Estancia '+(i+1)}
function originalRoomArea(plan,r){return originalRoomLabel(plan,r)?.pdfArea||plan.pdfAreas?.[r.key]||null}
function roomName(r,i){return roomNameFor(current,r,i)}
function planRooms(){
 const el=$('#pcAreas',root),list=$('#pcRoomList',root);if(!el)return;
 const rooms=enclosures(current.walls),inside=rooms.map(r=>roomInterior(r,current.walls));
 el.textContent=!calibrated()?'Calibra la escala para mostrar superficies.':rooms.length?rooms.length+' estancia(s) · '+fmt(rooms.reduce((s,r)=>s+r.area,0))+' m² entre ejes'+(inside.every(Boolean)?' · '+fmt(inside.reduce((s,r)=>s+r.area,0))+' m² interiores estimados':''):'Cierra el contorno uniendo los extremos para medir el suelo.';
 if(!list)return;
 const signature=JSON.stringify([calibrated(),rooms.map((r,i)=>[r.key,fmt(r.area),fmt(r.perimeter),roomName(r,i),inside[i]?.area,inside[i]?.perimeter,current.roomFinishes?.[r.key],originalRoomArea(current,r)])]);
 if(list.dataset.signature===signature)return;
 if(!calibrated()){list.dataset.signature=signature;list.innerHTML='<p class="field-help">Calibra una cota real para ver las mediciones de las estancias.</p>';return}
 list.dataset.signature=signature;
 list.innerHTML=rooms.length?rooms.map((r,i)=>'<div class="pc-room-row"><label>Estancia '+(i+1)+'<input type="text" data-pc-room-name="'+safe(r.key)+'" maxlength="60" value="'+safe(roomName(r,i))+'"></label><strong>'+fmt(r.area)+' m²</strong><small>Entre ejes · Perímetro '+fmt(r.perimeter)+' m</small>'+(originalRoomArea(current,r)?'<small>Original · '+fmt(originalRoomArea(current,r))+' m²</small>':'')+'<small>'+ (inside[i]?'Interior estimado: '+fmt(inside[i].area)+' m² · '+fmt(inside[i].perimeter)+' m de perímetro':'Interior no calculable con seguridad: revisa el contorno y mide manualmente.')+'</small><label class="pc-room-finish">Pavimento (vista 3D)<select data-pc-room-finish="'+safe(r.key)+'">'+floorFinishOptions(current.roomFinishes?.[r.key]||'none')+'</select></label></div>').join(''):'<p class="field-help">Une los muros para detectar estancias y calcular su superficie entre ejes.</p>';
}
function roomCenter(points){return {x:points.reduce((s,p)=>s+p.x,0)/points.length,y:points.reduce((s,p)=>s+p.y,0)/points.length}}
function roomLabelPlacement(r,width,height,items,plan=current){
 const api=window.LQDDPlanDesigner,pts=r.points;
 const b={left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))};
 const center=roomCenter(pts),near=items.filter(o=>containsPoint(o,pts));
 let best=null,score=Infinity;
 const points=[center];for(let y=1;y<=7;y++)for(let x=1;x<=7;x++)points.push({x:b.left+(b.right-b.left)*x/8,y:b.top+(b.bottom-b.top)*y/8});
 for(const p of points){
  const box={...p,width,depth:height,angle:0};
  if(api?!api.polygonFits(box,pts):!elementCorners(box).every(q=>containsPoint(q,pts)))continue;
  const overlaps=near.filter(o=>api?api.overlaps(box,o,.035):false).length;
  const cost=overlaps*100+Math.hypot(p.x-center.x,p.y-center.y);
  if(cost<score){score=cost;best={...p,overlaps}}
 }
 return best;
}
function drawRoomLabels(c,g){
 const rooms=enclosures(current.walls),items=elements(current).filter(o=>elementVisible(o)&&!elementInfo(o)[6]);
 c.save();c.textAlign='center';c.textBaseline='middle';
 rooms.forEach((r,i)=>{
  if(r.area<.45)return;
  const name=roomName(r,i),original=originalRoomArea(current,r),line=!calibrated()?'Escala pendiente':original?fmt(original)+' m² · orig.':fmt(r.area)+' m² · ejes';let found=null;
  for(const size of [14,12,11,10,9]){
   c.font='600 '+size+'px sans-serif';
   const width=Math.max(c.measureText(name).width,c.measureText(line).width)+6,height=size*2+5;
   const candidate=roomLabelPlacement(r,width/scale,height/scale,items);
   if(candidate){const entry={...candidate,width,height,size};if(!found||entry.overlaps<found.overlaps)found=entry;if(!candidate.overlaps)break}
  }
  if(!found)return;
  const p=xy(found,g),{width,height,size,overlaps}=found;
  c.font='600 '+size+'px sans-serif';
  if(!overlaps){c.fillStyle='rgba(255,255,255,.82)';c.fillRect(p.x-width/2,p.y-height/2,width,height)}
  else{c.strokeStyle='rgba(255,255,255,.94)';c.lineWidth=2.5;c.strokeText(name,p.x,p.y-size*.57);c.strokeText(line,p.x,p.y+size*.57)}
  c.fillStyle='#15364b';c.fillText(name,p.x,p.y-size*.57);c.fillText(line,p.x,p.y+size*.57);
 });
 c.restore();
}
// Modelo axonométrico editable: se deriva de las mismas coordenadas y cotas 2D.
function modelGeometry(plan){
 const boxes=[],panels=[],rooms=enclosures(plan.walls);plan=physicalPlan(plan);
 for(const wall of plan.walls){
  const dx=wall.x2-wall.x1,dy=wall.y2-wall.y1,len=Math.hypot(dx,dy),height=wall.height||2.5;
  if(!(len>0&&height>0))continue;
  const ux=dx/len,uy=dy/len,thickness=Math.max(.02,wall.thickness||.15);
  const position=t=>({x:wall.x1+ux*t,y:wall.y1+uy*t});
  const box=(a,b,z0,z1)=>{if(b-a>1e-6&&z1-z0>1e-6)boxes.push({a:position(a),b:position(b),z0,z1,thickness,kind:wall.kind,wallId:wall.id})};
  const holes=plan.openings.filter(o=>o.wallId===wall.id&&o.width>0).map(o=>({o,a:Math.max(0,o.t*len-o.width/2),b:Math.min(len,o.t*len+o.width/2)})).sort((a,b)=>a.a-b.a);
  let cursor=0;
  for(const {o,a,b} of holes){
   if(b<=cursor||b<=a)continue;
   const start=Math.max(cursor,a);box(cursor,start,0,height);
   const sill=Math.min(height,Math.max(0,o.sill||0)),top=Math.min(height,sill+(o.height||(o.type==='door'?2.1:1.2)));
   box(start,b,0,sill);box(start,b,top,height);
   if(top>sill){
    if(o.type==='window')panels.push({a:position(start),b:position(b),z0:sill,z1:top,kind:'window',center:position((start+b)/2),wallId:wall.id});
    else{const mid=position((start+b)/2),g=doorGeometry(mid.x,mid.y,ux,uy,(b-start)/2,o),opened=doorGeometry(mid.x,mid.y,ux,uy,(b-start)/2,{...o,swingAngle:90});panels.push({a:g.hinge,b:g.leaf,z0:sill,z1:top,kind:'door',center:mid,wallId:wall.id,jambA:position(start),jambB:position(b),tourLeaf:opened.leaf,openingId:o.id,initiallyOpen:typeof o.viewOpen==='boolean'?o.viewOpen:o.doorMode!=='sliding'&&doorAngle(o.swingAngle)>1,sliding:o.doorMode==='sliding',thickness})}
   }
   cursor=b;
  }
  box(cursor,len,0,height);
 }
 return {boxes,panels,rooms,objects:elements(plan).flatMap(elementParts)};
}
function modelRoomGeometry(geometry,room){
 if(!room)return geometry;
 const boundary=room.points.map((a,i)=>({a,b:room.points[(i+1)%room.points.length]}));
 const wallPieces=[];
 for(const box of geometry.boxes){
  const dx=box.b.x-box.a.x,dy=box.b.y-box.a.y,len=Math.hypot(dx,dy);if(len<.001)continue;
  const cross=p=>Math.abs((p.x-box.a.x)*dy-(p.y-box.a.y)*dx)/len,project=p=>((p.x-box.a.x)*dx+(p.y-box.a.y)*dy)/(len*len),at=t=>({x:box.a.x+dx*t,y:box.a.y+dy*t});
  for(const e of boundary){if(cross(e.a)>.003||cross(e.b)>.003)continue;const a=project(e.a),b=project(e.b),lo=Math.max(0,Math.min(a,b)),hi=Math.min(1,Math.max(a,b));if(hi-lo>1e-6)wallPieces.push({...box,a:at(lo),b:at(hi)})}
 }
 const panels=geometry.panels.filter(p=>boundary.some(e=>distPointSegment(p.center,{x1:e.a.x,y1:e.a.y,x2:e.b.x,y2:e.b.y}).d<.005));
 return {...geometry,rooms:[room],boxes:wallPieces,panels};
}
function initialModelMode(plan){return elements(plan).some(o=>!elementInfo(o)[6]&&elementInfo(o)[1]!=='Construcción')?'interior':plan.modelCutaway===false?'construction':'interior'}
function refreshModelControls(){
 if(!root||!current)return;
 const rooms=enclosures(current.walls),select=$('#pcModelRoom',root);
 if(modelViewPlanId!==current.id){realisticOverviewEdit=false;overviewCamera=null;realisticEye=false;modelViewPlanId=current.id;modelView={zoom:1,x:0,y:0};modelRoomKey='';modelFurnishStyle='comfort';modelTheme=current.roomThemes?.['']||'';modelPreset=initialModelMode(current);modelMode='realistic';modelYaw=45;modelPitch=52}
 if(!rooms.some(r=>r.key===modelRoomKey))modelRoomKey='';
 if(select){select.innerHTML='<option value="">Toda la planta</option>'+rooms.map((r,i)=>'<option value="'+safe(r.key)+'">'+safe(roomName(r,i))+'</option>').join('');select.value=modelRoomKey;select.disabled=!rooms.length}
 const style=$('#pcModelFurnishStyle',root);if(style){style.value=current.roomFurnishStyles?.[modelRoomKey]||modelFurnishStyle;modelFurnishStyle=style.value||'comfort'}
 const theme=$('#pcModelTheme',root);if(theme){theme.value=modelTheme;modelTheme=theme.value}
 const action=$('[data-pc-model-furnish]',root);if(action){action.disabled=!rooms.length;action.textContent=modelRoomKey?'Amueblar estancia':'Amueblar toda la planta'}
 for(const b of $$('[data-pc-model-mode]',root))b.setAttribute('aria-pressed',String(b.dataset.pcModelMode===(modelMode==='realistic'?modelPreset:modelMode)));
}
function modelFloorColor(r,plan=current){
 const finish=plan.roomFinishes?.[r.key];
 if(finish&&finish!=='none'&&floorFinishes[finish])return floorFinishes[finish][1];
 if(plan.designColors){
  const api=window.LQDDPlanDesigner,type=plan.roomUses?.[r.key]||api?.labelType(roomNameFor(plan,r,0));
  if(type&&api?.kinds[type])return api.kinds[type][1];
 }
 return '#dfd4c2';
}
function shadeColor(color,factor){
 if(!/^#[0-9a-f]{6}$/i.test(color))return color;
 const n=Number.parseInt(color.slice(1),16);return '#'+[n>>16,(n>>8)&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*factor))).toString(16).padStart(2,'0')).join('');
}
// Orthographic depth buffer: each pixel has its actual projected depth. No average-face
// sorting, which can incorrectly cover a table with its legs or draw walls through sofas.
function paintDepthFaces(ctx,faces,ox,oy,zoom,dpr,pixelWidth,pixelHeight,ambient=false){
 const image=ctx.getImageData(0,0,pixelWidth,pixelHeight),data=image.data,zbuf=new Float32Array(pixelWidth*pixelHeight);zbuf.fill(-Infinity);
 const rgba=hex=>{
  if(/^#[a-f0-9]{6}$/i.test(hex)){const n=parseInt(hex.slice(1),16);return [n>>16,(n>>8)&255,n&255]}
  // Glazing uses a softly tinted solid material to keep the depth test deterministic.
  return [155,204,218];
 };
 const pt=p=>({x:(p.x*zoom+ox)*dpr,y:(p.y*zoom+oy)*dpr,z:p.depth});
 const pixel=(i,depth,color,epsilon=0,alpha=1)=>{
  if(depth<zbuf[i]-epsilon)return;
  const j=i*4;
  if(alpha===-1){zbuf[i]=Math.max(zbuf[i],depth);return}
  if(alpha<1){for(let k=0;k<3;k++)data[j+k]=Math.round(data[j+k]*(1-alpha)+color[k]*alpha);return}
  zbuf[i]=Math.max(zbuf[i],depth);data[j]=color[0];data[j+1]=color[1];data[j+2]=color[2];data[j+3]=255;
 };
 function triangle(a,b,c,color,alpha=1){
  const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);if(Math.abs(area)<1e-8)return;
  const left=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),right=Math.min(pixelWidth-1,Math.ceil(Math.max(a.x,b.x,c.x))),top=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),bottom=Math.min(pixelHeight-1,Math.ceil(Math.max(a.y,b.y,c.y)));
  const ux=(c.y-a.y)/area,uy=(a.x-c.x)/area,vx=(a.y-b.y)/area,vy=(b.x-a.x)/area;
  for(let y=top;y<=bottom;y++){
   let u=(left+.5-a.x)*ux+(y+.5-a.y)*uy,v=(left+.5-a.x)*vx+(y+.5-a.y)*vy,i=y*pixelWidth+left;
   for(let x=left;x<=right;x++,i++,u+=ux,v+=vx){if(u<-.00001||v<-.00001||u+v>1.00001)continue;const depth=a.z+(b.z-a.z)*u+(c.z-a.z)*v;if(depth>=zbuf[i]-1e-5)pixel(i,depth,color,1e-5,alpha)}
  }
 }
 const projected=faces.map(f=>({...f,points:f.points.map(pt),rgb:rgba(f.color)}));
 const raster=f=>{const p=f.points;for(let i=1;i<p.length-1;i++)triangle(p[0],p[i],p[i+1],f.rgb,f.depthOnly?-1:(f.alpha??1))};
 for(const f of projected)if((f.alpha??1)===1)raster(f);
 // Screen-space contact shading with a bounded kernel. Disabled while rotating.
 if(ambient){
  const stride=Math.max(2,Math.min(10,Math.round(zoom*dpr*.045))),dy=stride*pixelWidth,threshold=.035;
  const sample=(delta)=>delta>threshold?Math.min(1,(delta-threshold)*5):0;
  for(let y=stride;y<pixelHeight-stride;y++)for(let x=stride,i=y*pixelWidth+x;x<pixelWidth-stride;x++,i++){
   const z=zbuf[i];if(z===-Infinity)continue;
   const dl=z-zbuf[i-1],dr=zbuf[i+1]-z,du=z-zbuf[i-pixelWidth],dd=zbuf[i+pixelWidth]-z;
   const gx=Number.isFinite(dl)&&Number.isFinite(dr)?(Math.abs(dl)<Math.abs(dr)?dl:dr):0,gy=Number.isFinite(du)&&Number.isFinite(dd)?(Math.abs(du)<Math.abs(dd)?du:dd):0;
   const occ=sample(zbuf[i-stride]-z+gx*stride)+sample(zbuf[i+stride]-z-gx*stride)+sample(zbuf[i-dy]-z+gy*stride)+sample(zbuf[i+dy]-z-gy*stride);
   if(occ){const factor=1-.075*occ,at=i*4;data[at]*=factor;data[at+1]*=factor;data[at+2]*=factor}
  }
 }
 for(const f of projected.filter(f=>(f.alpha??1)<1).sort((a,b)=>(a.depth??0)-(b.depth??0)))raster(f);
 // Only edges visible in the depth buffer; hidden edges never show through.
 for(const f of projected){
  if(!f.edge||f.depthOnly)continue;const color=rgba(f.edge),p=f.points;
  for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y))),eps=1.5/(zoom*dpr);
   for(let k=0;k<=n;k++){const t=k/n,x=Math.floor(a.x+(b.x-a.x)*t),y=Math.floor(a.y+(b.y-a.y)*t);if(x<0||x>=pixelWidth||y<0||y>=pixelHeight)continue;const z=a.z+(b.z-a.z)*t,j=y*pixelWidth+x;
    if(z>=zbuf[j]-eps){const q=j*4;data[q]=Math.round(data[q]*.58+color[0]*.42);data[q+1]=Math.round(data[q+1]*.58+color[1]*.42);data[q+2]=Math.round(data[q+2]*.58+color[2]*.42)}
   }
  }
 }
 ctx.putImageData(image,0,0);
}
// Optional WebGL view, backed by the same metric plan. Loaded only on demand.
let realisticModule=null,realisticLoad=null,realisticRequest=0,realisticEye=false,realisticOverviewEdit=false,overviewCamera=null,realisticSelected='',realisticWall='',realisticEdit='',realisticEditMessage='',realisticCameraOpen=false,realisticPaintReady=false;
const overviewEditing=()=>modelMode==='realistic'&&realisticOverviewEdit&&!realisticEye;
function releaseRealistic(){realisticOverviewEdit=false;overviewCamera=null;realisticCameraOpen=false;realisticPaintReady=false;realisticSelected='';realisticWall='';realisticEdit='';realisticEditMessage='';stopEyeWalk();realisticRequest++;const canvas=root&&$('#pcRealisticCanvas',root);if(canvas&&realisticModule)realisticModule.dispose(canvas)}
// Interior finishes belong to a room-facing surface, not the structural wall.
function wallFaceKey(wallId,side,roomKey){return JSON.stringify([wallId,side,roomKey||null])}
function realisticWallPieces(boxes,rooms,plan){
 const edges=rooms.flatMap(r=>r.points.map((a,i)=>({a,b:r.points[(i+1)%r.points.length]})));
 return boxes.flatMap(box=>{
  const dx=box.b.x-box.a.x,dy=box.b.y-box.a.y,len=Math.hypot(dx,dy);if(len<.00001)return [];
  const cross=p=>Math.abs((p.x-box.a.x)*dy-(p.y-box.a.y)*dx)/len,project=p=>((p.x-box.a.x)*dx+(p.y-box.a.y)*dy)/(len*len),at=t=>({x:box.a.x+dx*t,y:box.a.y+dy*t});
  const stops=[0,1];
  for(const e of edges){if(cross(e.a)>.006||cross(e.b)>.006)continue;for(const p of [e.a,e.b]){const t=project(p);if(t>1e-6&&t<1-1e-6)stops.push(t)}}
  const cuts=stops.sort((a,b)=>a-b).filter((t,i,v)=>!i||t-v[i-1]>1e-6),result=[];
  for(let i=1;i<cuts.length;i++){
   const a=at(cuts[i-1]),b=at(cuts[i]),mid=at((cuts[i-1]+cuts[i])/2),normal={x:-dy/len,y:dx/len};
   const face=side=>{
    const sign=side==='positive'?1:-1,point={x:mid.x+normal.x*.015*sign,y:mid.y+normal.y*.015*sign};
    const room=rooms.find(r=>containsPoint(point,r.points)),roomKey=room?.key||null,key=wallFaceKey(box.wallId,side,roomKey);
    return {key,wallId:box.wallId,side,roomKey,decor:plan.wallDecorFaces?.[key]||plan.wallDecor?.[box.wallId]};
   };
   result.push({...box,a,b,decor:plan.wallDecor?.[box.wallId],wallFaces:{positive:face('positive'),negative:face('negative')}});
  }
  return result;
 });
}
function realisticData(plan,room){
 const {boxes,panels,rooms}=modelRoomGeometry(modelGeometry(plan),room),allRooms=enclosures(plan.walls);
 const objects=elements(plan).filter(o=>elementVisible(o,plan)&&!elementInfo(o)[6]&&(!room||containsPoint(o,room.points)));
 const textured=rooms.map(r=>{
  const use=plan.roomUses?.[r.key]||window.LQDDPlanDesigner?.labelType(roomNameFor(plan,r,0)),finish=plan.roomFinishes?.[r.key];
  const type=finish&&finish!=='none'?(floorFinishes[finish]?.[2]||'matte'):['kitchen','bathroom','terrace'].includes(use)?'tile':'wood';
  const tone=finish&&finish!=='none'?floorFinishes[finish]?.[1]:type==='wood'?'#d4ae83':'#e6e2d9';
  const heights=plan.walls.filter(w=>r.points.some((a,i)=>{const b=r.points[(i+1)%r.points.length],edge={x1:a.x,y1:a.y,x2:b.x,y2:b.y};return distPointSegment({x:(w.x1+w.x2)/2,y:(w.y1+w.y2)/2},edge).d<.025})).map(w=>w.height||2.5);
  const height=heights.length?Math.max(...heights):2.5;
  return {key:r.key,name:roomNameFor(plan,r,allRooms.findIndex(q=>q.key===r.key)),area:r.area,points:r.points,finish:type,color:tone,height};
 });
 return {boxes:realisticWallPieces(boxes,allRooms,plan),panels,rooms:textured,objects:objects.map(o=>({id:o.id,x:o.x,y:o.y,width:o.width,depth:o.depth,height:o.height,type:o.type,angle:o.angle||0,faces:visualElementFaces(o,objects.length<=35)}))};
}
const realisticEditable=o=>o&&elementInfo(o)[1]!=='Construcción'&&elementInfo(o)[1]!=='Instalaciones'&&o.type!=='upperCabinet';
// Presentation-only groups: the stored catalog IDs and object geometry do not change.
function realisticCatalogGroups(){
 const groups=['Salón','Cocina','Comedor','Dormitorio y despacho','Baño','Recibidor','Lavadero','Terraza y jardín','Decoración de pared','Decoración interior'];
 const overrides={tv:'Salón',sofa:'Salón',armchair:'Salón',coffeeTable:'Salón',bed:'Dormitorio y despacho',singleBed:'Dormitorio y despacho',wardrobe:'Dormitorio y despacho',table:'Comedor',roundTable:'Comedor',chair:'Comedor',console:'Recibidor',washer:'Lavadero',bench:'Terraza y jardín',tree:'Terraza y jardín',planter:'Terraza y jardín',outdoorChair:'Terraza y jardín',outdoorLounger:'Terraza y jardín',picture:'Decoración de pared',mirror:'Decoración de pared',rug:'Decoración interior'};
 const entries=Object.entries(elementCatalog).filter(([type])=>type!=='custom'&&realisticEditable({type})&&!['showerColumn','showerScreen'].includes(type));
 const byGroup=new Map(groups.map(name=>[name,[]]));
 for(const [type,data] of entries){const name=overrides[type]||(data[1]==='Salón moderno'?'Salón':data[1]==='Decoración y jardín'?'Decoración interior':data[1]);if(!byGroup.has(name))byGroup.set(name,[]);byGroup.get(name).push([type,data[0]])}
 return [...byGroup].filter(([,items])=>items.length);
}
function realisticCatalogOptions(){
 return realisticCatalogGroups().map(([group,items])=>'<div class="pc-real-catalog-group"><button type="button" class="pc-real-catalog-heading" data-pc-catalog-group aria-expanded="false">'+safe(group)+'</button><div class="pc-real-catalog-items" hidden>'+items.map(([type,name])=>'<button type="button" class="pc-real-catalog-item" data-pc-real-catalog="'+safe(type)+'" aria-pressed="false">'+safe(name)+'</button>').join('')+'</div></div>').join('');
}
function setCatalogOpen(open){const menu=$('#pcRealisticCatalogMenu',root),body=$('#pcRealisticCatalogGroups',root),button=$('[data-pc-catalog-menu]',root);if(menu)menu.dataset.expanded=String(open);if(body)body.hidden=!open;if(button)button.setAttribute('aria-expanded',String(open))}
function chooseRealisticCatalog(type){
 if(realisticEdit!=='add'||!overviewEditing()||!realisticCatalogGroups().some(([,items])=>items.some(([id])=>id===type)))return;
 const value=$('#pcRealisticCatalog',root),menu=$('#pcRealisticCatalogMenu',root),label=$('#pcRealisticCatalogLabel',root);
 if(!value||!menu||!label)return;
 value.value=type;label.textContent=elementCatalog[type][0];setCatalogOpen(false);
 for(const button of menu.querySelectorAll?.('[data-pc-real-catalog]')||[])button.setAttribute('aria-pressed',String(button.dataset.pcRealCatalog===type));
 realisticEditMessage='Toca el suelo libre o la pared para colocar '+elementCatalog[type][0].toLowerCase()+'.';realisticEditControls();drawModel();
}
// Preset palette: 12 hues × 7 tones, plus warm/cool neutrals. Exact custom
// colours are supported through the native picker and a six-digit HEX field.
const wallPalette=(()=>{
 const neutral=['#ffffff','#f3eee6','#e8dccb','#d3c4af','#beb8ae','#a49b8f','#858b8a','#646967','#424745','#282c2d','#111111','#f7f4ed'];
 const hues=['Rojo','Naranja','Ámbar','Amarillo','Verde lima','Verde','Turquesa','Cian','Azul','Índigo','Violeta','Rosa'];
 const hsl=(h,s,l)=>{s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')};return '#'+f(0)+f(8)+f(4)};
 return [...neutral.map(color=>({color,name:'Neutro '+color})),...[[24,94],[35,85],[39,74],[49,62],[54,48],[58,35],[35,23]].flatMap(([s,l])=>hues.map((name,i)=>({color:hsl(i*30,s,l),name:name+' '+l+'%'})))];
})();
function wallPaletteHTML(){return wallPalette.map(({color,name})=>'<button type="button" class="pc-wall-swatch" data-pc-wall-color="'+color+'" style="--swatch:'+color+'" aria-label="'+safe(name)+'" title="'+safe(name)+'" aria-pressed="false"></button>').join('')}
const wallMaterials={matte:['Pintura mate',null],satin:['Pintura satinada',null],wood:['Madera natural','#c7a576'],woodLight:['Listones roble claro','#d6bd94'],woodDark:['Listones nogal','#896647'],woodWhite:['Madera blanqueada','#e0d8c9'],tile:['Azulejo cuadrado','#e6e7dc'],subway:['Azulejo metro','#e8e9df'],largeTile:['Porcelánico gran formato','#d4d0c7'],marble:['Mármol veteado','#eee9e1'],stone:['Piedra natural','#d0bfa5'],slate:['Pizarra','#6d7980'],brick:['Ladrillo visto','#b77b64'],concrete:['Microcemento','#afaaa1'],terrazzo:['Terrazo','#e1d6c5'],wallpaper:['Papel pintado geométrico','#d3c7b5'],fabric:['Panel textil','#bcae9c']};
function wallFinishOptions(){return Object.entries(wallMaterials).map(([k,[name]])=>'<option value="'+k+'">'+safe(name)+'</option>').join('')}
function setWallBrush(color,material){
 const picker=$('#pcWallPaint',root),hex=$('#pcWallHex',root),finish=$('#pcWallFinish',root);
 if(/^#[0-9a-f]{6}$/i.test(color)){picker.value=color.toLowerCase();hex.value=picker.value}
 if(material)finish.value=material;
}
function applyWallBrush(){
 const color=$('#pcWallPaint',root).value.toLowerCase(),material=$('#pcWallFinish',root).value;
 if(!/^#[0-9a-f]{6}$/i.test(color)||!Object.hasOwn(wallMaterials,material))return;
 realisticPaintReady=true;
 if(!realisticWall){realisticEditMessage='Color elegido. Toca una pared para pintarla.';return realisticEditControls()}
 const prev=current.wallDecorFaces?.[realisticWall.key]||current.wallDecor?.[realisticWall.wallId];if(prev?.color===color&&prev?.material===material){realisticEditMessage='Acabado aplicado en esta cara. Toca otra pared o cambia el color.';return realisticEditControls()}
 snapshot();(current.wallDecorFaces??={})[realisticWall.key]={color,material};realisticCommit('Cara de la pared pintada y guardada.');
}
function realisticEditControls(active=true){
 const panel=root&&$('#pcRealisticEdit',root);if(!panel)return;
 const o=elements(current).find(x=>x.id===realisticSelected);
 if(!realisticEditable(o)){realisticSelected='';if(realisticEdit==='move')realisticEdit=''}
 panel.hidden=!active||!overviewEditing();
 $('#pcRealisticCatalogWrap',panel).hidden=realisticEdit!=='add';
 $('#pcRealisticActions',panel).hidden=!realisticSelected;
 $('#pcRealisticWallActions',panel).hidden=realisticEdit!=='paint';
 const floorPanel=$('#pcRealisticFloorActions',panel);if(floorPanel)floorPanel.hidden=realisticEdit!=='floor';
 const brush=$('#pcWallPaint',panel)?.value;for(const swatch of panel.querySelectorAll?.('[data-pc-wall-color]')||[])swatch.setAttribute('aria-pressed',String(swatch.dataset.pcWallColor===brush));
 $('#pcRealisticSelected',panel).textContent=realisticSelected?elementName(o)+' · '+Math.round(o.angle||0)+'°':'';
 const size=$('#pcRealisticSize',panel);if(size)size.textContent=realisticSelected?[o.width,o.depth,o.height].map(n=>Number(n).toFixed(2).replace('.',',')).join(' × ')+' m':'';
 const camera=$('[data-pc-real-edit="camera"]',panel);if(camera){camera.setAttribute('aria-expanded',String(realisticCameraOpen));camera.textContent=realisticCameraOpen?'Vista −':'Vista +'}
 const cameraPanel=$('#pcRealisticCameraPanel',panel);if(cameraPanel)cameraPanel.hidden=!realisticCameraOpen;
 const cameraZoom=$('#pcRealisticZoomLevel',panel);if(cameraZoom)cameraZoom.textContent=Math.round(modelView.zoom*100)+'%';
 for(const key of ['add','move','paint','floor','door'])$('[data-pc-real-edit="'+key+'"]',panel).setAttribute('aria-pressed',String(realisticEdit===key));
 $('[data-pc-real-edit="move"]',panel).textContent=realisticEdit==='move'?'Mover ✓':'Mover';
 $('[data-pc-real-edit="cancel"]',panel).hidden=!realisticEdit&&!realisticSelected&&!realisticWall;
 $('[data-pc-real-edit="undo"]',panel).disabled=!undoStack.length;
 $('[data-pc-real-edit="left"]',panel).disabled=isWallDecor(o?.type);
 $('[data-pc-real-edit="right"]',panel).disabled=isWallDecor(o?.type);
 $('#pcRealisticEditStatus',panel).textContent=realisticEditMessage||(realisticEdit==='add'?'Elige una pieza para añadirla o toca un mueble existente para editarlo.':realisticEdit==='move'?'Toca o arrastra hasta la nueva posición.':realisticEdit==='paint'?'Elige un color y toca una pared, o toca la pared primero.':realisticEdit==='floor'?'Elige un pavimento y toca el suelo de la estancia.':realisticEdit==='door'?'Toca una puerta para abrirla o cerrarla.':'Toca un mueble para editarlo o una puerta para abrirla/cerrarla.');
}
function realisticCommit(message){
 // Moving is a latched tool: successful moves, rotations and undo keep it active.
 const keepMove=realisticEdit==='move'&&realisticEditable(elements(current).find(o=>o.id===realisticSelected));
 realisticEdit=keepMove?'move':['paint','floor','door'].includes(realisticEdit)?realisticEdit:'';realisticEditMessage=message+(keepMove?' · Mover activo.':'');selected=realisticSelected?{kind:'element',id:realisticSelected}:null;
 renderSelection();draw();const saved=persist();if(!saved)realisticEditMessage='Cambio en borrador. Pulsa Guardar para conservarlo.';realisticEditControls();
}
function realisticPlace(o,canvas,limit=.65){
 if(isWallDecor(o.type)){
  const fit=furnitureFit(o,current.walls,current.openings,.7,true);if(!fit)return 'Toca una pared libre de puertas y ventanas.';
  Object.assign(o,{x:fit.x,y:fit.y,angle:fit.angle});
 }
 const data=realisticData({...current,layers:{...current.layers,objects:true}},null),error=realisticModule.validatePlacement(canvas,data,o);
 const scope=overviewEditing()&&modelRoomKey?enclosures(current.walls).find(r=>r.key===modelRoomKey):null;
 if(error&&!isWallDecor(o.type)&&realisticModule.resolvePlacement){const fit=realisticModule.resolvePlacement(canvas,data,o,limit);if(fit){Object.assign(o,fit);return scope&&!containsPoint(o,scope.points)?'Coloca el mueble dentro de la estancia seleccionada.':''}}
 return error||(scope&&!isWallDecor(o.type)&&!containsPoint(o,scope.points)?'Coloca el mueble dentro de la estancia seleccionada.':'');
}
function commitOverviewDoor(door){
 if(!door)return false;
 realisticSelected='';realisticWall='';const opening=current.openings.find(o=>o.id===door.openingId);
 const message=door.opened?'Puerta abierta.':'Puerta cerrada.';
 if(opening&&opening.viewOpen!==door.opened&&!door.blocked){snapshot();opening.viewOpen=door.opened;realisticCommit(message);return true}
 realisticEditMessage=message;realisticEditControls();drawModel();return true;
}
function realisticTap(canvas,x,y,dragTarget=null){
 if(!realisticModule||modelMode!=='realistic')return;
 if(realisticEye){
  const door=realisticModule.toggleDoor?.(canvas,x,y);if(door){const notice=$('#pcEyeWalkStatus',root);if(notice)notice.textContent=door.blocked?'Aléjate un poco para cerrar la puerta.':door.opened?'Puerta abierta.':'Puerta cerrada.';drawModel()}return;
 }
 if(!overviewEditing())return;
 if(realisticEdit==='door'){
  const door=realisticModule.toggleDoor?.(canvas,x,y);if(commitOverviewDoor(door))return;realisticEditMessage='Toca la hoja de una puerta o su hueco.';realisticEditControls();return;
 }
 if(realisticEdit==='floor'){
  const key=realisticModule.pickFloor?.(canvas,x,y),value=$('#pcFloorFinish3D',root).value;
  if(!key||(modelRoomKey&&key!==modelRoomKey)){realisticEditMessage='Toca directamente el suelo de la estancia.';return realisticEditControls()}
  if(!Object.hasOwn(floorFinishes,value)||!enclosures(current.walls).some(r=>r.key===key))return;
  if((current.roomFinishes?.[key]||'none')===value){realisticEditMessage='Este suelo ya tiene ese acabado.';return realisticEditControls()}
  snapshot();setRoomFinish(current,key,value);return realisticCommit('Pavimento actualizado y guardado.');
 }
 if(realisticEdit==='paint'){
  const face=realisticModule.pickWallFace(canvas,x,y);if(!face?.roomKey||(modelRoomKey&&face.roomKey!==modelRoomKey)){realisticEditMessage='Gira la maqueta y toca la cara interior de una pared.';return realisticEditControls()}
  realisticWall=face;realisticSelected='';if(realisticPaintReady)return applyWallBrush();const decor=current.wallDecorFaces?.[face.key]||current.wallDecor?.[face.wallId];setWallBrush(decor?.color||'#f3eee6',decor?.material||'matte');realisticEditMessage='Cara seleccionada. Elige un color para pintarla.';return realisticEditControls();
 }
 // A tap on an existing piece always selects it in normal/add mode.
 // Adding is reserved for a free surface; it must not block editing.
 if(!realisticEdit||realisticEdit==='add'){
  const picked=elements(current).find(o=>o.id===realisticModule.pick(canvas,x,y));
  if(realisticEditable(picked)){
   realisticEdit='';realisticSelected=picked.id;realisticWall='';realisticEditMessage='';setCatalogOpen(false);
   realisticEditControls();drawModel();return;
  }
 }
 if(realisticEdit){
  if(!ensureCalibrated()){realisticEditMessage='Calibra la escala antes de colocar mobiliario.';return realisticEditControls()}
  const existing=elements(current).find(o=>o.id===realisticSelected);
  if(realisticEdit==='add'&&!$('#pcRealisticCatalog',root).value){realisticEditMessage='Elige una pieza del catálogo o toca un mueble existente para editarlo.';return realisticEditControls()}
  if(realisticEdit==='add'&&elements(current).length>=300){realisticEditMessage='Límite de 300 piezas en la vista realista móvil.';return realisticEditControls()}
  const point=dragTarget||realisticModule.floorPoint(canvas,x,y,realisticEdit==='move'?existing?.id:undefined);
  if(!point){realisticEditMessage='Toca una zona visible y libre del suelo.';return realisticEditControls()}
  const moving=realisticEdit==='move'&&existing,type=$('#pcRealisticCatalog',root).value,p=moving||isWallDecor(type)?point:snapPoint(point);
  const item=realisticEdit==='move'&&existing?{...existing,...p}:realisticEdit==='add'&&type?newElement(type,p):null;
  if(!item){realisticEditMessage='Elige una pieza del catálogo.';return realisticEditControls()}
  if(moving&&realisticModule.movePlacement&&!isWallDecor(existing.type)){
   const data=realisticData({...current,layers:{...current.layers,objects:true}},null),next=dragTarget?item:realisticModule.movePlacement(canvas,data,existing,item);Object.assign(item,next);
   if(Math.hypot(item.x-existing.x,item.y-existing.y)<.002){realisticEditMessage='Mueble junto al obstáculo. Deslízalo hacia otro lado.';return realisticEditControls()}
  }
  const error=realisticPlace(item,canvas,moving?0:.65);if(error){realisticEditMessage=error;return realisticEditControls()}
  snapshot();
  if(realisticEdit==='add'){(current.elements??=[]).push(item);current.layers??={};current.layers.objects=true;const layer=$('#pcLayerObjects',root);if(layer)layer.checked=true}
  else Object.assign(existing,item);
  realisticSelected=item.id;realisticCommit(realisticEdit==='move'?'Mueble movido y guardado.':'Mueble añadido y guardado.');return;
 }
 const door=realisticModule.toggleDoor?.(canvas,x,y);if(commitOverviewDoor(door))return;
 realisticSelected='';realisticWall='';realisticEditMessage='';realisticEditControls();drawModel();
}
function clearPaintTargetForView(){
 // Keeping the brush active is useful; keeping an invisible previous target is not.
 if(overviewEditing()&&realisticEdit==='paint'&&realisticWall){realisticWall='';realisticEditMessage='Toca la pared que quieras pintar.'}
}
const humanPlacementMode=mode=>mode==='move';
// Back from a human walkthrough is a local 3D navigation step, not a drawer close.
function returnToModelOverview(){
 if(!realisticEye||modelMode!=='realistic')return false;
 stopEyeWalk();modelGesture=null;realisticCameraOpen=false;realisticSelected='';realisticWall='';realisticEdit='';realisticEditMessage='';realisticPaintReady=false;realisticEye=false;if(overviewCamera){({mode:modelMode,preset:modelPreset,yaw:modelYaw,pitch:modelPitch,view:modelView}=overviewCamera);overviewCamera=null}else modelView={zoom:1,x:0,y:0};
 refreshModelControls();drawModel();const body=$('#pcEditorDrawer .pc-drawer-body',root);if(body)body.scrollTop=0;return true;
}

function realisticAction(action){
 const o=elements(current).find(x=>x.id===realisticSelected),canvas=$('#pcRealisticCanvas',root);
 if(!overviewEditing()||!realisticModule||!canvas)return;
 // Camera movement must never deselect the paint / floor / furniture tool.
 if(action==='camera'){realisticCameraOpen=!realisticCameraOpen;$('#pcModelPanel',root)?.classList.toggle('pc-human-camera-open',realisticCameraOpen);realisticEditControls();drawModel();return}
 if(['camera-left','camera-right','camera-in','camera-out','camera-reset'].includes(action)){
  if(action==='camera-left'||action==='camera-right')modelYaw=(modelYaw+(action==='camera-left'?-15:15)+360)%360;
  else modelView=action==='camera-reset'?{zoom:1,x:0,y:0}:modelZoomAt({zoom:modelView.zoom,x:0,y:0},modelView.zoom*(action==='camera-in'?1.3:1/1.3));
  clearPaintTargetForView();realisticEditControls();drawModel();return;
 }
 stopEyeWalk();realisticEditMessage='';
 if(action==='camera-exit')return returnToModelOverview();
 if(action==='add'||action==='paint'||action==='floor'||action==='door'){realisticEdit=realisticEdit===action?'':action;realisticPaintReady=false;realisticSelected='';realisticWall='';if(realisticEdit==='add'){const menu=$('#pcRealisticCatalogMenu',root);const value=$('#pcRealisticCatalog',root),label=$('#pcRealisticCatalogLabel',root);if(value)value.value='';if(label)label.textContent='Elige un mueble';if(menu){setCatalogOpen(true);for(const button of menu.querySelectorAll?.('[data-pc-real-catalog]')||[])button.setAttribute('aria-pressed','false');for(const group of menu.querySelectorAll?.('.pc-real-catalog-group')||[]){const heading=group.querySelector('[data-pc-catalog-group]'),items=group.querySelector('.pc-real-catalog-items');if(heading)heading.setAttribute('aria-expanded','false');if(items)items.hidden=true}}}realisticEditControls();drawModel();return}
 if(action==='cancel'){realisticPaintReady=false;realisticEdit='';realisticSelected='';realisticWall='';realisticEditControls();drawModel();return}
 if(action==='undo'){
  const previous=undoStack.pop();if(!previous)return;
  redoStack.push(JSON.stringify(current));current=JSON.parse(previous);if(!realisticEditable(elements(current).find(p=>p.id===realisticSelected)))realisticSelected='';realisticWall='';realisticPaintReady=false;realisticCommit('Último cambio deshecho.');return;
 }
 if(action==='wall-apply')return applyWallBrush();
 if(!realisticEditable(o))return;
 if(action==='move'){realisticEdit=realisticEdit==='move'?'':'move';return realisticEditControls()}
 if(action==='delete'){if(!confirm('¿Eliminar '+elementName(o)+' del plano?'))return;snapshot();current.elements=current.elements.filter(x=>x.id!==o.id);realisticSelected='';return realisticCommit('Mueble eliminado.')}
 if(action==='size-down'||action==='size-up'){
  if(!ensureCalibrated())return;
  const factor=action==='size-up'?1.1:1/1.1,round=n=>Math.round(n*1000)/1000;
  const next={...o,width:round(o.width*factor),depth:round(o.depth*factor),height:round(o.height*factor)};
  if(!validElement(next)||[next.width,next.depth,next.height].every((v,i)=>v===[o.width,o.depth,o.height][i])){realisticEditMessage='Límite de tamaño alcanzado.';return realisticEditControls()}
  const error=realisticPlace(next,canvas,0);if(error){realisticEditMessage=error+' Reduce el tamaño o mueve el mueble.';return realisticEditControls()}
  snapshot();Object.assign(o,next);return realisticCommit('Tamaño actualizado y guardado.');
 }
 if(action==='left'||action==='right'){
  if(!ensureCalibrated())return;const next={...o,angle:((o.angle||0)+(action==='left'?-15:15)+360)%360};
  const error=realisticPlace(next,canvas,.45);if(error){realisticEditMessage=error;return realisticEditControls()}
  snapshot();Object.assign(o,next);realisticCommit('Giro aplicado y guardado.');
 }
}
function toggleOverviewEdit(){
 if(realisticEye)return;
 realisticOverviewEdit=!overviewEditing();realisticSelected='';realisticWall='';realisticEdit='';realisticEditMessage='';realisticPaintReady=false;realisticCameraOpen=false;
 if(realisticOverviewEdit&&modelMode!=='realistic'){modelMode='realistic';modelView={zoom:1,x:0,y:0}}
 refreshModelControls();drawModel();
}
function syncRealisticControls(active){
 if(!root)return;
 const normal=$('#pcModelCanvas',root),canvas=$('#pcRealisticCanvas',root),eye=$('[data-pc-realistic-eye]',root),hint=$('#pcRealisticNotice',root);
 if(!canvas)return;
 const model=$('#pcModelPanel',root);model?.classList.toggle('pc-human-tour',active&&realisticEye);if(!active||!overviewEditing())realisticCameraOpen=false;model?.classList.toggle('pc-overview-edit',active&&overviewEditing());model?.classList.toggle('pc-human-camera-open',active&&overviewEditing()&&realisticCameraOpen);
 normal.hidden=active;canvas.hidden=!active;
 const close=$('[data-pc-drawer-close]',root),drawer=$('#pcEditorDrawer',root);if(close&&drawer?.dataset?.panel==='model'){close.textContent=active&&realisticEye?'← Atrás':'Cerrar ×';close.setAttribute('aria-label',active&&realisticEye?'Volver a la maqueta 3D':'Cerrar vista 3D')}
 const edit=$('[data-pc-overview-edit]',root);if(edit){edit.hidden=realisticEye;edit.setAttribute('aria-pressed',String(overviewEditing()));edit.textContent=overviewEditing()?'Terminar edición':modelRoomKey?'Editar estancia':'Editar interiorismo'}
 if(eye){eye.hidden=realisticEye;eye.setAttribute('aria-pressed',String(realisticEye));eye.textContent=realisticEye?'Volver a maqueta':'Vista humana · 1,58 m'}
 const walk=$('#pcEyeWalk',root);if(walk&&(!active||!realisticEye)){walk.hidden=true;stopEyeWalk()}
 if(hint&&!active)hint.textContent='';realisticEditControls(active);
}
async function drawRealisticModel(){
 const plan=current,canvas=root&&$('#pcRealisticCanvas',root);if(!plan||!canvas)return;
 syncRealisticControls(true);const token=++realisticRequest;
 const notice=$('#pcRealisticNotice',root),summary=$('#pcModelSummary',root),room=enclosures(plan.walls).find(r=>r.key===modelRoomKey);
 const eye=realisticEye;
 if(!realisticModule&&notice)notice.textContent='Preparando vista realista…';
 try{
  if(!realisticModule){realisticLoad??=import('./plan-realistic.mjs?v=298');realisticModule=await realisticLoad}
  if(token!==realisticRequest||current!==plan||modelMode!=='realistic'||!canvas.isConnected||canvas.hidden)return;
  if(plan.walls.length>1000||elements(plan).length>300)throw new Error('Plano demasiado grande para vista realista en móvil');
  const key=JSON.stringify([plan.id,plan.walls,plan.openings,elements(plan),plan.roomFinishes,plan.roomUses,plan.roomNames,plan.layers,plan.wallDecor,plan.wallDecorFaces,modelRoomKey,eye]);
  const result=realisticModule.render(canvas,key,()=>realisticData(plan,eye?null:room),{yaw:modelYaw,pitch:modelPitch,zoom:modelView.zoom,x:modelView.x,y:modelView.y,eye,planId:plan.id,preset:modelPreset,roomKey:modelRoomKey,selectedId:realisticSelected});
  if(summary)summary.textContent=(result.eye&&result.roomName?result.roomName:room?roomNameFor(plan,room,enclosures(plan.walls).findIndex(r=>r.key===room.key)):'Toda la planta')+' · '+(result.eye?'Vista humana':({top:'Vista superior',interior:'Vista amueblada',construction:'Muros y mobiliario',realistic:'Vista realista'}[modelPreset]||'Vista realista'));
  const walk=$('#pcEyeWalk',root);if(walk)walk.hidden=!result.eye;$('#pcModelPanel',root)?.classList.toggle('pc-human-tour',!!result.eye);realisticEditControls(!result.eye&&overviewEditing());
  if(notice)notice.textContent=eye&&!result.eye?'No se ha encontrado un espacio libre para la cámara. Selecciona otra estancia.':result.eye?'Izquierda: caminar. Derecha: mirar. Toca una puerta para abrirla o cerrarla.':'';
  const zoom=$('#pcModelZoomLevel',root);if(zoom)zoom.textContent=Math.round(modelView.zoom*100)+'%';
 }catch(error){
  if(token!==realisticRequest||modelMode!=='realistic')return;
  console.warn('Vista realista no disponible',error);realisticLoad=null;realisticEye=false;realisticOverviewEdit=false;overviewCamera=null;modelMode='interior';
  syncRealisticControls(false);refreshModelControls();drawModel();furnishNotice('Este dispositivo no pudo abrir el visor realista. Se conserva la vista amueblada.',true);
 }
}
function drawModel(target=null,options={}){
 const plan=options.plan||current;if(!plan)return;
 const preview=!!options.preview,detail=options.detail!==false&&!modelGesture;
 if(!preview&&modelViewPlanId!==plan.id&&root)refreshModelControls();
 if(!preview&&!target&&modelMode==='realistic')return drawRealisticModel();
 if(!preview&&!target)syncRealisticControls(false);
 const mode=preview?null:modelMode,cutaway=mode?mode!=='construction':plan.modelCutaway,selectedRoom=preview?null:enclosures(plan.walls).find(r=>r.key===modelRoomKey);
 if(!preview&&modelViewPlanId!==plan.id){modelViewPlanId=plan.id;modelView={zoom:1,x:0,y:0}}
 const view=options.view||(!target?modelView:{zoom:1,x:0,y:0});
 const canvas=target||$('#pcModelCanvas',root);if(!canvas)return;
 const dims=target&&!preview?{width:1600,height:1200}:canvas.getBoundingClientRect();if(!dims.width)return;
 const width=dims.width,height=dims.height||340,dpr=target&&!preview?1:Math.min(detail?1.8:1,detail?Math.max(1.45,window.devicePixelRatio||1):(window.devicePixelRatio||1),Math.sqrt((detail?950000:400000)/(width*height)));
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
 const background=c.createLinearGradient(0,0,width,height);background.addColorStop(0,'#f7f8fa');background.addColorStop(.55,'#e8edf0');background.addColorStop(1,'#becbd2');c.fillStyle=background;c.fillRect(0,0,width,height);
 const summary=preview?null:$('#pcModelSummary',root);if(summary)summary.textContent=(selectedRoom?(roomNameFor(plan,selectedRoom,enclosures(plan.walls).findIndex(r=>r.key===selectedRoom.key))):'Toda la planta')+' · '+(mode==='construction'?'Muros y huecos · muebles ocultos':mode==='top'?'Vista superior':'Vista amueblada');
 if(!plan.walls.length&&!elements(plan).some(o=>!elementInfo(o)[6])){c.fillStyle='#53667a';c.font='14px sans-serif';c.textAlign='center';c.fillText('Dibuja los muros para generar la maqueta.',width/2,height/2);return}
 const {boxes,panels,rooms}=modelRoomGeometry(modelGeometry(plan),selectedRoom),faces=[],floors=[],baseFaces=[],maxWall=cutaway ? .38 : Infinity;
 const theta=(options.yaw??modelYaw)*Math.PI/180,cs=Math.cos(theta),sn=Math.sin(theta),pitch=(options.pitch??(mode==='top'?90:modelPitch))*Math.PI/180,sp=Math.sin(pitch),cp=Math.cos(pitch);
 const project=p=>{const d=p.x*sn+p.y*cs;return{x:p.x*cs-p.y*sn,y:d*sp-p.z*cp,depth:d*cp+p.z*sp}};
 const vertex=(p,z)=>({x:p.x,y:p.y,z});
 const add=(pts,color,edge,list=faces,extra={})=>{const pp=pts.map(project);list.push({points:pp,color,edge,depth:pp.reduce((s,p)=>s+p.depth,0)/pp.length,...extra})};
 const prism=(corners,z0,z1,color,edge,list=faces,top=color)=>{
  const high=corners.map(p=>vertex(p,z1)),low=corners.map(p=>vertex(p,z0));add(high,top,edge,list);
  for(let i=0;i<corners.length;i++){const j=(i+1)%corners.length,dx=corners[j].x-corners[i].x,dy=corners[j].y-corners[i].y,len=Math.hypot(dx,dy)||1;
   if(dy*sn-dx*cs>1e-8){const light=.79+.15*Math.max(0,(dy*.60-dx*.80)/len);add([low[i],low[j],high[j],high[i]],shadeColor(color,light),edge,list)}
  }
 };
 for(const r of rooms){
  const color=modelFloorColor(r,plan);
  add(r.points.map(p=>vertex(p,0)),color,'#b5b5ac',floors,{room:r});
  // A thin plinth makes the model read as a physical miniature, not floating geometry.
  for(let i=0;i<r.points.length;i++){const a=r.points[i],b=r.points[(i+1)%r.points.length],dx=b.x-a.x,dy=b.y-a.y;if(dy*sn-dx*cs>1e-8)add([vertex(a,-.10),vertex(b,-.10),vertex(b,0),vertex(a,0)],'#a4a8a2','#969e99',baseFaces)}
 }
 const sceneBounds=selectedRoom?groupBounds(selectedRoom.points.map((p,i)=>({x1:p.x,y1:p.y,x2:selectedRoom.points[(i+1)%selectedRoom.points.length].x,y2:selectedRoom.points[(i+1)%selectedRoom.points.length].y}))):plan.walls.length?groupBounds(plan.walls):null,sceneCenter=sceneBounds?{x:(sceneBounds.left+sceneBounds.right)/2,y:(sceneBounds.top+sceneBounds.bottom)/2}:null;
 // In the furnished view, preserve rear exterior walls for windows and depth;
 // interior partitions and foreground walls remain cut low to show every room.
 const rearWallIds=new Set();
 if((mode==='interior'||options.studio)&&sceneCenter&&cutaway)for(const w of plan.walls){
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(!len)continue;
  const mid={x:(w.x1+w.x2)/2,y:(w.y1+w.y2)/2},offset=(w.thickness||.15)/2+.025;
  const adjacent=[-1,1].map(side=>rooms.some(r=>containsPoint({x:mid.x-dy/len*offset*side,y:mid.y+dx/len*offset*side},r.points)));
  if(adjacent[0]!==adjacent[1]&&(mid.x-sceneCenter.x)*sn+(mid.y-sceneCenter.y)*cs<-.15)rearWallIds.add(w.id);
 }
 for(const base of boxes){
  const midpoint={x:(base.a.x+base.b.x)/2,y:(base.a.y+base.b.y)/2};
  const rear=rearWallIds.has(base.wallId);
  const b={...base,z1:Math.min(base.z1,rear?2.10:maxWall)};if(b.z1<=b.z0)continue;
  const len=Math.hypot(b.b.x-b.a.x,b.b.y-b.a.y);if(!len)continue;
  const nx=-(b.b.y-b.a.y)/len*b.thickness/2,ny=(b.b.x-b.a.x)/len*b.thickness/2;
  const corners=[{x:b.a.x-nx,y:b.a.y-ny},{x:b.b.x-nx,y:b.b.y-ny},{x:b.b.x+nx,y:b.b.y+ny},{x:b.a.x+nx,y:b.a.y+ny}];
  prism(corners,b.z0,b.z1,b.kind==='partition'?'#e3ded4':'#e9e8e2','#9b9f9e',faces,'#f8f6ef');
  for(const side of [-1,1]){
   const point={x:midpoint.x+nx*side*1.1,y:midpoint.y+ny*side*1.1},room=rooms.find(r=>window.LQDDPlanDesigner?.inside(point,r.points));
   const type=room&&(plan.roomUses?.[room.key]||window.LQDDPlanDesigner?.labelType(roomNameFor(plan,room,0)));
   if(type!=='bathroom')continue;
   const x0=b.a.x+nx*side*1.006,y0=b.a.y+ny*side*1.006,dx=(b.b.x-b.a.x)/len,dy=(b.b.y-b.a.y)/len;
   // Avoid excessive subdivision on long imported walls.
   const step=Math.max(.60,len/40),mz=Math.min(b.z1,2.5),at=(x,z)=>({x:x0+dx*x,y:y0+dy*x,z});
   if(b.z0>=mz)continue;
   for(let z=b.z0,row=0;z<mz-1e-5;z+=.53,row++)for(let x=0,col=0;x<len-1e-5;x+=step,col++){
    const a=x+.003,c=Math.min(x+step-.003,len),lo=z+.003,hi=Math.min(z+.527,mz);if(c<=a||hi<=lo)continue;
    const palette=['#e6e5de','#dedfd9','#e9e8e2','#e1e3df'],color=palette[(row*7+col*13)%palette.length];
    const tile=[at(a,lo),at(c,lo),at(c,hi),at(a,hi)];if(side===1)tile.reverse();
    add(tile,shadeColor(color,side===1?.92:.87),null);
   }
  }
  if(b.z0===0&&b.z1>.07){const skirting=corners.map((p,i)=>({x:p.x+(i===0||i===3?-1:1)*(b.b.x-b.a.x)/len*.002,y:p.y+(i===0||i===3?-1:1)*(b.b.y-b.a.y)/len*.002}));prism(skirting,0,.065,'#c7c1b6',null,faces,'#d7cfc2')}
 }
 const visible=new Map(elements(plan).filter(o=>elementVisible(o,plan)&&(!selectedRoom||containsPoint(o,selectedRoom.points))&&(mode!=='construction'||elementInfo(o)[1]==='Construcción')).map(o=>[o.id,o]));
 const lightingView=[sn*cp,cs*cp,sp],highDetail=detail&&visible.size<=30;
 for(const o of visible.values()){
  if(visible.size>40&&!detail){for(const p of elementParts(o))prism(p.corners,p.z0,p.z1,p.color,null);continue}
  for(const f of visualElementFaces(o,highDetail))add(f.points,litModelColor(f.points,f.color,f.material,lightingView),null,faces,{alpha:f.alpha});
 }
 for(const source of panels){
  const rear=rearWallIds.has(source.wallId);
  const p={...source,z1:rear?Math.min(source.z1,2.10):cutaway?Math.min(source.z1,source.kind==='window'?source.z0+.25:.58):source.z1};if(p.z1<=p.z0)continue;
  const z0=!rear&&cutaway&&source.kind==='window'?Math.min(p.z0,.30):p.z0,z1=!rear&&cutaway&&source.kind==='window'?z0+.23:p.z1;
  if(p.kind==='window'){
   const len=Math.hypot(p.b.x-p.a.x,p.b.y-p.a.y),frame=Math.min(.045,len*.12,(z1-z0)*.20);
   const at=(t,z)=>vertex({x:p.a.x+(p.b.x-p.a.x)*t,y:p.a.y+(p.b.y-p.a.y)*t},z);
   const strip=(a,b,lo,hi,color,alpha=1)=>add([at(a,lo),at(b,lo),at(b,hi),at(a,hi)],color,null,faces,{alpha});
   const f=frame/Math.max(.001,len);strip(f,1-f,z0+frame,z1-frame,'#afd6e0',.26);
   strip(0,1,z0,z0+frame,'#ecefeb');strip(0,1,z1-frame,z1,'#ecefeb');
   strip(0,f,z0+frame,z1-frame,'#ecefeb');strip(1-f,1,z0+frame,z1-frame,'#ecefeb');
   if(len>1.10)strip(.5-f/2,.5+f/2,z0+frame,z1-frame,'#d7e0df');
  }else add([vertex(p.a,z0),vertex(p.b,z0),vertex(p.b,z1),vertex(p.a,z1)],'#b9916d','#8a6c51');
 }
 const pts=[...floors,...faces,...baseFaces].flatMap(f=>f.points);if(!pts.length)return;
 const {left,right,top,bottom}=pts.reduce((b,p)=>({left:Math.min(b.left,p.x),right:Math.max(b.right,p.x),top:Math.min(b.top,p.y),bottom:Math.max(b.bottom,p.y)}),{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity});
 const margin=Math.max(10,Math.min(width,height)*.035),zoom=Math.min((width-2*margin)/Math.max(.1,right-left),(height-2*margin)/Math.max(.1,bottom-top))*view.zoom;
 const ox=width/2-(left+right)*zoom/2+view.x*width,oy=height/2-(top+bottom)*zoom/2+view.y*height;
 const indicator=!target?$('#pcModelZoomLevel',root):null;if(indicator)indicator.textContent=Math.round(view.zoom*100)+'%';
 const path=ps=>{c.beginPath();ps.forEach((p,i)=>{const x=p.x*zoom+ox,y=p.y*zoom+oy;i?c.lineTo(x,y):c.moveTo(x,y)});c.closePath()};
 const paint=f=>{c.save();c.globalAlpha=f.alpha??1;path(f.points);c.fillStyle=f.color;c.fill();if(f.edge){c.strokeStyle=f.edge;c.lineWidth=Math.max(.42,Math.min(1.15,width/900));c.stroke()}c.restore()};
 // Soft ambient contact shadow below the model; all other dimensions remain metric.
 c.save();c.shadowColor='rgba(35,53,60,.23)';c.shadowBlur=margin*.65;c.shadowOffsetY=margin*.35;
 for(const f of floors){path(f.points);c.fillStyle='#b8c2c1';c.fill()}
 c.restore();
 baseFaces.sort((a,b)=>a.depth-b.depth).forEach(paint);floors.sort((a,b)=>a.depth-b.depth).forEach(f=>{
  paint(f);const r=f.room;if(!r)return;
  // Fine floor joints with different patterns for warm wood-like and tiled zones.
  const type=plan.roomUses?.[r.key]||window.LQDDPlanDesigner?.labelType(roomNameFor(plan,r,0)),finish=plan.roomFinishes?.[r.key],tile=finish&&finish!=='none'?['ceramic','stone','dark'].includes(finish):['kitchen','bathroom','terrace'].includes(type),wood=finish&&finish!=='none'?finish==='wood':['living','livingKitchen','bedroom','office','dining'].includes(type);
  if(!tile&&!wood)return;
  const b=groupBounds(r.points.map((p,i)=>({x1:p.x,y1:p.y,x2:r.points[(i+1)%r.points.length].x,y2:r.points[(i+1)%r.points.length].y})));
  if(!b||b.width*b.height>5000)return;
  c.save();path(f.points);c.clip();c.lineWidth=.55;c.strokeStyle=wood?'rgba(75,61,44,.12)':'rgba(70,95,96,.15)';
  const step=Math.max(tile?.6:.24,Math.max(b.width,b.height)/140),line=(a,z)=>{const p=project(vertex(a,.001)),q=project(vertex(z,.001));c.beginPath();c.moveTo(ox+p.x*zoom,oy+p.y*zoom);c.lineTo(ox+q.x*zoom,oy+q.y*zoom);c.stroke()};
  for(let y=b.top+step,row=0;y<b.bottom;y+=step,row++){
   if(wood){const stripe=[{x:b.left,y:y-step},{x:b.right,y:y-step},{x:b.right,y},{x:b.left,y}].map(p=>project(vertex(p,.001)));path(stripe);c.fillStyle=row%3===0?'rgba(75,41,20,.055)':row%3===1?'rgba(255,244,218,.08)':'rgba(0,0,0,0)';c.fill();
    for(let x=b.left+(row%3)*.52+.55;x<b.right;x+=1.55)line({x,y:y-step},{x,y});
    if(detail){c.strokeStyle='rgba(110,72,37,.055)';for(let j=1;j<=3;j++)line({x:b.left,y:y-step*j/4},{x:b.right,y:y-step*j/4});c.strokeStyle='rgba(75,61,44,.12)'}
   }line({x:b.left,y},{x:b.right,y});
  }
  if(tile)for(let x=b.left+step;x<b.right;x+=step)line({x,y:b.top},{x,y:b.bottom});c.restore();
 });
 // A shadow at each furniture footprint anchors its legs and volumes to the floor.
 c.save();c.fillStyle='rgba(53,63,61,.10)';c.shadowColor='rgba(46,45,38,.29)';c.shadowBlur=Math.max(2,Math.min(14,zoom*.065));c.shadowOffsetY=Math.min(5,zoom*.025);
 for(const o of visible.values())if(!elementInfo(o)[6]&&o.type!=='showerScreen'){path(elementCorners(o).map(p=>project(vertex(p,.002))));c.fill()}
 c.restore();
 try{c.setTransform(1,0,0,1,0,0);paintDepthFaces(c,[...floors.map(f=>({...f,depthOnly:true})),...faces],ox,oy,zoom,dpr,canvas.width,canvas.height,detail)}catch{c.setTransform(dpr,0,0,dpr,0,0);faces.sort((a,b)=>a.depth-b.depth).forEach(paint)}
}
// Muestra aislada: no abre, guarda ni modifica ninguna obra. Usa el mismo visor que Planos.
function modelPreviewPlan(kind='bathroom'){
 const plan=fresh(kind==='living'?'Salón de muestra':'Baño de muestra'),living=kind==='living',width=living?4.8:3.2,depth=living?3.7:2.65;
 const pts=[[0,0],[width,0],[width,depth],[0,depth]];
 plan.walls=pts.map((p,i)=>{const q=pts[(i+1)%4];return {id:'sample-wall-'+i,kind:'wall',x1:p[0],y1:p[1],x2:q[0],y2:q[1],height:2.5,thickness:.15}});
 plan.openings=[{id:'sample-door',wallId:'sample-wall-2',type:'door',t:.23,width:.80,height:2.1,sill:0,right:false,outside:false,swingAngle:0},{id:'sample-window',wallId:'sample-wall-0',type:'window',t:.50,width:living?1.8:1.0,height:1.10,sill:1.0}];
 const add=(type,x,y,angle=0,overrides={})=>{plan.elements.push({...newElement(type,{x,y}),angle,...overrides})};
 if(living){
  add('sofa',2.30,.64);add('tv',.63,2.66,270);add('rug',2.29,1.85,90,{width:1.95,depth:2.20});add('table',2.30,1.79,0,{width:1.05,depth:.60,height:.42});add('armchair',4.02,1.55,90);add('wardrobe',.43,1.10,90,{width:.70,depth:.48,height:1.18});
 }else{
  add('shower',.73,.72,0,{width:1.15,depth:1.10,height:.10});add('showerScreen',1.30,.72,90,{width:1.10,depth:.055,height:1.95});add('showerColumn',.70,.29);add('toilet',2.65,.55);add('basin',2.65,1.52,270,{width:.78,depth:.48});
 }
 for(const r of enclosures(plan.walls)){plan.roomUses??={};plan.roomFinishes??={};plan.roomNames??={};plan.roomUses[r.key]=living?'living':'bathroom';plan.roomFinishes[r.key]=living?'wood':'ceramic';plan.roomNames[r.key]=living?'Salón':'Baño'}
 return plan;
}
window.LQDDModelPreview={create:modelPreviewPlan,draw:(canvas,plan,options={})=>drawModel(canvas,{...options,plan,preview:true})};

function modelZoomAt(base,zoom,anchor={x:0,y:0},at=anchor){
 const z=Math.max(realisticEye&&modelMode==='realistic'?.40:.65,Math.min(realisticEye&&modelMode==='realistic'?2.2:5,zoom)),limit=Math.max(.15,z*.36);
 const clamp=v=>Math.max(-limit,Math.min(limit,v));
 return {zoom:z,x:clamp(base.x+at.x-anchor.x),y:clamp(base.y+at.y-anchor.y)}
}
// A radial, proportional control. The dead zone prevents accidental movement;
 // distance is based on elapsed time, not the device's refresh rate.
function joystickVector(dx,dy,radius){
 const length=Math.hypot(dx,dy),ratio=radius>0?Math.min(1,length/radius):0;
 if(ratio<=.12)return {x:0,y:0,forward:0,strafe:0,speed:0};
 return {x:dx/length*ratio,y:dy/length*ratio,forward:-dy/length,strafe:dx/length,speed:(ratio-.12)/.88};
}
let eyeJoystick=null,eyeLookJoystick=null;
function eyeStick(kind){return kind==='look'?eyeLookJoystick:eyeJoystick}
function setEyeStick(kind,value){if(kind==='look')eyeLookJoystick=value;else eyeJoystick=value}
function stopEyeStick(kind){
 const session=eyeStick(kind);if(!session)return;setEyeStick(kind,null);
 cancelAnimationFrame(session.frame);session.pad.style.removeProperty('--joy-x');session.pad.style.removeProperty('--joy-y');session.pad.classList.remove('pc-joystick-active');
 if(session.pad.hasPointerCapture?.(session.pointer))session.pad.releasePointerCapture(session.pointer);

}
function stopEyeWalk(){stopEyeStick('walk');stopEyeStick('look')}
function eyeWalkContext(){
 const canvas=root&&$('#pcRealisticCanvas',root),controls=root&&$('#pcEyeWalk',root),drawer=root&&$('#pcEditorDrawer',root);
 return realisticEye&&modelMode==='realistic'&&canvas?.isConnected&&controls&&!controls.hidden&&!drawer?.hidden&&drawer?.dataset.panel==='model'&&realisticModule?{canvas,controls}:null;
}
function walkHuman(forward,strafe,distance=.30){
 const context=eyeWalkContext();if(!context){stopEyeWalk();return}
 const {canvas}=context,result=realisticModule.walk(canvas,{eye:true,yaw:modelYaw},forward,strafe,distance);
 const notice=$('#pcEyeWalkStatus',root);if(notice)notice.textContent=result.blocked?'Paso bloqueado.':'';
 if(result.moved||result.opened){clearPaintTargetForView();drawModel()}
 return result;
}
function joystickLookAt(yaw,pitch,v,elapsed){
 const dt=Math.min(.075,Math.max(0,elapsed/1000))*v.speed;
 // The eye camera faces +Z at heading zero, so screen-right is -X.
 // Decreasing heading turns to the viewer's right (same as walk strafe).
 return {yaw:(yaw-v.strafe*110*dt+360)%360,pitch:Math.max(22,Math.min(78,pitch+v.forward*65*dt))};
}
function lookHuman(v,elapsed){
 if(!eyeWalkContext())return;const next=joystickLookAt(modelYaw,modelPitch,v,elapsed);
 if(next.yaw!==modelYaw||next.pitch!==modelPitch){modelYaw=next.yaw;modelPitch=next.pitch;drawModel()}
}
function bindEyeWalk(){
 const controls=$('#pcEyeWalk',root);
 for(const [kind,id] of [['walk','#pcEyeJoystick'],['look','#pcEyeLookJoystick']]){
 const pad=controls?.querySelector(id);if(!pad)continue;

 const update=(s,e)=>{const box=pad.getBoundingClientRect();s.vector=joystickVector(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2,Math.min(box.width,box.height)*.32);
  pad.style.setProperty('--joy-x',(s.vector.x*32)+'%');pad.style.setProperty('--joy-y',(s.vector.y*32)+'%')};
 const tick=(s,now)=>{
  if(eyeStick(kind)!==s)return;
  if(!eyeWalkContext()||document.hidden||s.plan!==current){stopEyeWalk();return}
  const elapsed=now-s.last;
  if(elapsed>=30){s.last=now;const v=s.vector,distance=Math.min(.075,elapsed/1000)*1.55*v.speed;
   if(distance>0){if(kind==='look')lookHuman(v,elapsed);else walkHuman(v.forward,v.strafe,distance)}
  }
  if(eyeStick(kind)===s)s.frame=requestAnimationFrame(t=>tick(s,t));
 };
 pad.addEventListener('pointerdown',e=>{
  if(e.button!==0||eyeStick(kind))return;const context=eyeWalkContext();if(!context)return; e.preventDefault();
  const s={pad,pointer:e.pointerId,plan:current,last:performance.now(),frame:0};
  setEyeStick(kind,s);pad.setPointerCapture?.(e.pointerId);pad.classList.add('pc-joystick-active');update(s,e);s.frame=requestAnimationFrame(t=>tick(s,t));
 });
 pad.addEventListener('pointermove',e=>{if(eyeStick(kind)?.pointer===e.pointerId)update(eyeStick(kind),e)});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,e=>{if(eyeStick(kind)?.pointer===e.pointerId)stopEyeStick(kind)});
 pad.addEventListener('keydown',e=>{const vector={ArrowUp:[1,0],ArrowDown:[-1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];if(!vector)return;e.preventDefault();
  if(kind==='look')lookHuman({forward:vector[0],strafe:vector[1],speed:1},75);else walkHuman(...vector,.18);
 });
 pad.addEventListener('contextmenu',e=>e.preventDefault());
 }
}
function bindModelGesture(){
 bindEyeWalk();
 for(const cv of [$('#pcModelCanvas',root),$('#pcRealisticCanvas',root)].filter(Boolean))bindModelCanvasGesture(cv);
}
function bindModelCanvasGesture(cv){
 if(cv.id==='pcRealisticCanvas')cv.addEventListener('webglcontextlost',e=>{if(modelMode!=='realistic'||!cv.isConnected)return;e.preventDefault();releaseRealistic();modelMode='interior';realisticEye=false;refreshModelControls();drawModel();furnishNotice('El dispositivo ha perdido la aceleración gráfica. Se conserva la vista amueblada.',true)});
 modelGesture=null;const pointers=new Map();let frame=0,dragPreviewFrame=0;
 function clearLiveDrag(g){if(dragPreviewFrame){cancelAnimationFrame(dragPreviewFrame);dragPreviewFrame=0}if(g?.grab)realisticModule?.clearFurniturePreview?.(cv,g.grab.id)}
 function liveDrag(g,p){const target=realisticModule?.furnitureDragTarget?.(cv,g.grab,p.x,p.y);if(!target)return;g.preview=realisticModule.dragPlacement(cv,g.preview,target);realisticModule.previewFurniture(cv,g.grab.id,g.preview)}
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(cv.isConnected)drawModel()})};
 const pair=()=>[...pointers.values()].slice(0,2);
 const position=(a,b)=>{const rect=cv.getBoundingClientRect();return {x:((a.x+b.x)/2-rect.left)/rect.width-.5,y:((a.y+b.y)/2-rect.top)/rect.height-.5}};
 function restart(){
  if(!pointers.size){modelGesture=null;return}
  const [a,b]=pair();
  const wasMulti=!!modelGesture&&(modelGesture.kind==='pinch'||modelGesture.multitouch);modelGesture=b?{kind:'pinch',distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),center:position(a,b),view:{...modelView}}:{kind:cv.id==='pcRealisticCanvas'&&overviewEditing()&&humanPlacementMode(realisticEdit)&&!eyeJoystick&&!eyeLookJoystick&&!wasMulti?'placement':'orbit',x:a.x,y:a.y,yaw:modelYaw,pitch:modelPitch,multitouch:wasMulti||!!eyeJoystick||!!eyeLookJoystick};
 }
 cv.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0||pointers.size>=2)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});cv.setPointerCapture?.(e.pointerId);if(pointers.size>1)clearLiveDrag(modelGesture);restart();if(pointers.size===1&&modelGesture?.kind==='placement'&&realisticEdit==='move'){const o=elements(current).find(o=>o.id===realisticSelected);if(o&&!isWallDecor(o.type)){modelGesture.grab=realisticModule?.beginFurnitureDrag?.(cv,e.clientX,e.clientY,o.id);if(modelGesture.grab)modelGesture.preview={...o}}if(!modelGesture.grab)modelGesture.kind='orbit'}});
 cv.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)||!modelGesture)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const [a,b]=pair(),g=modelGesture;
  if(g.kind==='pinch'&&b){clearPaintTargetForView();modelView=modelZoomAt(g.view,g.view.zoom*Math.hypot(b.x-a.x,b.y-a.y)/g.distance,g.center,position(a,b))}
  else if(g.kind==='placement'){if(g.grab&&Math.hypot(a.x-g.x,a.y-g.y)>5){g.moved=true;if(!dragPreviewFrame)dragPreviewFrame=requestAnimationFrame(()=>{dragPreviewFrame=0;if(modelGesture===g&&pointers.size===1)liveDrag(g,pair()[0])})}return;}
   else if(g.kind==='orbit'){if(!g.moved&&Math.hypot(a.x-g.x,a.y-g.y)<8)return;g.moved=true;clearPaintTargetForView();modelYaw=(g.yaw+(a.x-g.x)*.55*(realisticEye?-1:1)+3600)%360;modelPitch=Math.max(22,Math.min(realisticEye?78:89,g.pitch+(a.y-g.y)*.20*(realisticEye?-1:1)))}
  schedule()
 });
 const end=e=>{if(!pointers.delete(e.pointerId))return;const g=modelGesture;const tap=e.type==='pointerup'&&pointers.size===0&&g&&!g.multitouch&&g.kind==='orbit'&&!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<8;const placement=e.type==='pointerup'&&pointers.size===0&&g?.kind==='placement';let dragTarget=null;if(g?.grab){if(placement&&g.moved){liveDrag(g,{x:e.clientX,y:e.clientY});dragTarget=g.preview}clearLiveDrag(g)}restart();if(!pointers.size&&cv.isConnected){if(cv.id==='pcRealisticCanvas'&&(realisticEye||overviewEditing())&&(tap||placement)&&!eyeJoystick&&!eyeLookJoystick&&!(g?.grab&&!g.moved))realisticTap(cv,e.clientX,e.clientY,dragTarget);else drawModel()}};
 cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);cv.addEventListener('lostpointercapture',end);
 cv.addEventListener('wheel',e=>{e.preventDefault();const p=position({x:e.clientX,y:e.clientY},{x:e.clientX,y:e.clientY});clearPaintTargetForView();modelView=modelZoomAt(modelView,modelView.zoom*Math.exp(-e.deltaY*.002),p);schedule()},{passive:false});
}
// Alzados del tramo y cortes verticales a partir de la geometría métrica del plano.
let techPlanId='',techMode='elevation',techWall='',techAxis='x',techOffset=null;
function wallLabel(w,i){return 'M'+(i+1)+' · '+(w.name||(w.kind==='partition'?'Tabique':'Muro'))}
function wallElevation(plan,id){
 plan=physicalPlan(plan);const index=plan.walls.findIndex(w=>w.id===id||w.memberIds?.includes(id)),w=plan.walls[index];if(!w)return null;
 const length=Math.hypot(w.x2-w.x1,w.y2-w.y1),height=w.height||2.5;if(!(length>0&&height>0))return null;
 const openings=plan.openings.filter(o=>o.wallId===w.id).map((o,i)=>{
  const width=Number(o.width),h=Number(o.height)||(o.type==='door'?2.1:1.2),sill=o.type==='door'?0:Number(o.sill)||0,center=o.t*length;
  return {id:o.id,type:o.type,name:o.name||(o.type==='door'?'Puerta':'Ventana')+' '+(i+1),width,height:h,sill,center,a:center-width/2,b:center+width/2,z0:sill,z1:sill+h};
 }).filter(o=>o.width>0&&o.height>0&&o.a>=-1e-6&&o.b<=length+1e-6&&o.z0>=0&&o.z1<=height+1e-6).sort((a,b)=>a.a-b.a);
 return {id,label:wallLabel(w,index),length,height,thickness:w.thickness||.15,openings,net:Math.max(0,length*height-openings.reduce((n,o)=>n+o.width*o.height,0))};
}
function wallPolygon(box){
 const dx=box.b.x-box.a.x,dy=box.b.y-box.a.y,len=Math.hypot(dx,dy);if(!len)return [];
 const x=-dy/len*box.thickness/2,y=dx/len*box.thickness/2;
 return [{x:box.a.x+x,y:box.a.y+y},{x:box.b.x+x,y:box.b.y+y},{x:box.b.x-x,y:box.b.y-y},{x:box.a.x-x,y:box.a.y-y}];
}
// Convex polygon x a constant transverse coordinate. Handles exact corners and parallel edges.
function sectionInterval(poly,axis,offset){
 const transverse=axis==='x'?'y':'x',values=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],u=a[transverse]-offset,v=b[transverse]-offset;
  if(Math.abs(u)<1e-8)values.push(a[axis]);
  if(u*v<0)values.push(a[axis]+(b[axis]-a[axis])*(-u)/(v-u));
 }
 if(values.length<2)return null;const a=Math.min(...values),b=Math.max(...values);return b-a>1e-7?{a,b}:null;
}
function sectionBounds(plan,axis){
 const pts=plan.walls.flatMap(w=>wallPolygon({a:{x:w.x1,y:w.y1},b:{x:w.x2,y:w.y2},thickness:w.thickness||.15}));
 for(const o of elements(plan))if(!elementInfo(o)[6])pts.push(...elementCorners(o));
 if(!pts.length)return null;const across=axis==='x'?'y':'x',along=pts.map(p=>p[axis]),cross=pts.map(p=>p[across]);
 return {min:Math.min(...cross),max:Math.max(...cross),start:Math.min(...along),end:Math.max(...along)};
}
function sectionGeometry(plan,axis,offset){
 if(!['x','y'].includes(axis)||!Number.isFinite(offset))return null;
 const bounds=sectionBounds(plan,axis);if(!bounds)return null;
 const g=modelGeometry(plan),parts=[];
 for(const b of g.boxes){const s=sectionInterval(wallPolygon(b),axis,offset);if(s)parts.push({...s,z0:b.z0,z1:b.z1,id:b.wallId,kind:'wall',color:'#cbd5e1'})}
 // Glass and leaves are shown only where the actual thin panel crosses the cut.
 for(const b of g.panels){const s=sectionInterval(wallPolygon({...b,thickness:b.kind==='door'?.04:.02}),axis,offset);if(s)parts.push({...s,z0:b.z0,z1:b.z1,kind:b.kind,color:b.kind==='door'?'#bc916b':'#9ed0e4'})}
 for(const b of g.objects){const o=elements(plan).find(x=>x.id===b.elementId);if(!o||!elementVisible(o,plan))continue;const s=sectionInterval(b.corners,axis,offset);if(s)parts.push({...s,z0:b.z0,z1:b.z1,id:b.elementId,kind:'object',color:b.color})}
 const height=Math.max(.1,...plan.walls.map(w=>w.height||2.5),...parts.map(p=>p.z1));
 return {...bounds,axis,offset,height,parts};
}
function technicalPanel(){return `<details class="pc-settings pc-technical" id="pcTechnical"><summary>Alzados y secciones</summary><div class="pc-tech-mode"><label>Vista<select id="pcTechMode"><option value="elevation">Alzado de un muro</option><option value="section">Sección vertical A–A</option></select></label><label id="pcTechWallLabel">Muro o tabique<select id="pcTechWall"></select></label><div id="pcTechCut" hidden><label>Dirección del corte<select id="pcTechAxis"><option value="x">Horizontal (X)</option><option value="y">Vertical (Y)</option></select></label><label>Posición del corte (m)<input id="pcTechOffset" type="number" step="0.01" inputmode="decimal"></label><input id="pcTechSlider" type="range" step="any" aria-label="Desplazar línea de sección"><canvas id="pcTechMap" aria-label="Vista de planta con la línea de corte A–A. Toca para colocarla."></canvas><small>Toca la planta o mueve el deslizador para situar el corte.</small></div></div><canvas id="pcTechCanvas" aria-label="Dibujo técnico a escala relativa"></canvas><div id="pcTechDetails" class="pc-tech-readout" aria-live="polite"></div><div class="pc-tech-actions"><button type="button" class="small-button" data-pc-tech-image>Guardar imagen</button><button type="button" class="small-button" data-pc-tech-print>Imprimir / PDF</button></div><p class="field-help">Alzado por tramo desde su inicio hasta el final. El corte A–A muestra únicamente lo que atraviesa la línea del plano, no lo que queda detrás. Nivel 0 es la referencia; no incluye forjados ni cubierta.</p></details>`}
function currentTechnical(){if(!calibrated())return null;return techMode==='elevation'?wallElevation(current,techWall):sectionGeometry(current,techAxis,techOffset)}
function refreshTechnicalControls(){
 const ws=$('#pcTechWall',root),mode=$('#pcTechMode',root);if(!ws||!mode)return;
 mode.value=techMode;$('#pcTechAxis',root).value=techAxis;
 const options=current.walls.map((w,i)=>[w.id,wallLabel(w,i)]),sig=JSON.stringify(options);
 if(ws.dataset.signature!==sig){ws.innerHTML=options.map(([id,label])=>'<option value="'+safe(id)+'">'+safe(label)+'</option>').join('');ws.dataset.signature=sig}
 if(!current.walls.some(w=>w.id===techWall))techWall=current.walls.find(w=>w.id===selected?.id)?.id||current.walls[0]?.id||'';
 ws.value=techWall;$('#pcTechWallLabel',root).hidden=techMode!=='elevation';$('#pcTechCut',root).hidden=techMode!=='section';
 const b=sectionBounds(current,techAxis),input=$('#pcTechOffset',root),slider=$('#pcTechSlider',root);
 input.disabled=slider.disabled=!b;
 if(b){if(!Number.isFinite(techOffset))techOffset=(b.min+b.max)/2;techOffset=Math.max(b.min,Math.min(b.max,techOffset));input.min=slider.min=b.min;input.max=slider.max=b.max;if(document.activeElement!==input)input.value=Number(techOffset.toFixed(3));slider.value=techOffset;}
}
function technicalHTML(m){
 if(!m)return '<p class="field-help">Dibuja un muro o añade piezas para generar la vista.</p>';
 if(techMode==='section'){
  const ids=new Set(m.parts.filter(p=>p.kind==='wall').map(p=>p.id)),obj=new Set(m.parts.filter(p=>p.kind==='object').map(p=>p.id));
  return '<strong>Sección A–A · '+(m.axis==='x'?'Y':'X')+' = '+fmt(m.offset)+' m</strong><small>'+ids.size+' muro(s) · '+obj.size+' pieza(s) atravesada(s) · Altura de referencia '+fmt(m.height)+' m</small>'+(!m.parts.length?'<p>No hay elementos en esta posición. Desplaza el corte.</p>':'');
 }
 return '<strong>'+safe(m.label)+'</strong><div class="pc-tech-stats"><span>Largo <b>'+fmt(m.length)+' m</b></span><span>Alto <b>'+fmt(m.height)+' m</b></span><span>Grosor <b>'+fmt(m.thickness)+' m</b></span><span>Neto 1 cara <b>'+fmt(m.net)+' m²</b></span></div>'+m.openings.map((o,i)=>'<div class="pc-tech-hole"><b>H'+(i+1)+' · '+safe(o.name)+'</b><span>'+fmt(o.width)+' × '+fmt(o.height)+' m</span><small>Desde inicio: '+fmt(o.a)+' m · Eje: '+fmt(o.center)+' m · Alféizar: '+fmt(o.sill)+' m</small></div>').join('');
}
function paintTechnical(canvas,m,mode,exporting=false){
 if(!canvas)return;
 const rect=canvas.getBoundingClientRect(),width=exporting?1000:rect.width,height=exporting?650:rect.height;if(!(width>0&&height>0))return;
 const dpr=exporting?1:Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#f8fafc';c.fillRect(0,0,width,height);c.fillStyle='#25394f';c.font='600 13px sans-serif';c.textAlign='left';
 if(!m){c.fillText('No hay geometría disponible.',12,height/2);return}
 const isWall=mode==='elevation',start=isWall?0:m.start,end=isWall?m.length:m.end,span=Math.max(.1,end-start);
 const margin=width<400?37:53,zoom=Math.min((width-2*margin)/span,(height-100)/m.height),left=(width-span*zoom)/2,base=(height+m.height*zoom)/2-5;
 const X=v=>left+(v-start)*zoom,Y=v=>base-v*zoom;
 const rectPart=(a,b,z0,z1,color,edge='#526477')=>{c.fillStyle=color;c.fillRect(X(a),Y(z1),(b-a)*zoom,(z1-z0)*zoom);c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(X(a),Y(z1),(b-a)*zoom,(z1-z0)*zoom)};
 c.fillStyle='#25394f';c.font='600 12px sans-serif';c.fillText(isWall?m.label.slice(0,47):'SECCIÓN A–A · '+(m.axis==='x'?'Y':'X')+' = '+fmt(m.offset)+' m',10,20,Math.max(10,width-20));
 if(isWall){
  rectPart(0,m.length,0,m.height,'#cbd5e1');
  m.openings.forEach((o,i)=>{rectPart(o.a,o.b,o.z0,o.z1,o.type==='door'?'#f8fafc':'#bae0ef');if(o.type==='window'){c.beginPath();c.moveTo(X(o.center),Y(o.z0));c.lineTo(X(o.center),Y(o.z1));c.stroke()}c.font='10px sans-serif';c.fillStyle='#28445d';c.textAlign='center';if((o.b-o.a)*zoom>28)c.fillText('H'+(i+1),X(o.center),Y((o.z0+o.z1)/2)+3);});
 }else for(const p of m.parts)rectPart(p.a,p.b,p.z0,p.z1,p.color);
 c.strokeStyle='#334155';c.lineWidth=1.5;c.beginPath();c.moveTo(X(start)-8,base);c.lineTo(X(end)+8,base);c.stroke();
 c.font='11px sans-serif';c.textAlign='center';c.fillStyle='#334155';c.strokeStyle='#64748b';c.lineWidth=1;
 function horizontal(a,b,z,label){const y=Y(z);c.beginPath();c.moveTo(X(a),y-4);c.lineTo(X(a),y+4);c.moveTo(X(b),y-4);c.lineTo(X(b),y+4);c.moveTo(X(a),y);c.lineTo(X(b),y);c.stroke();c.fillText(label,(X(a)+X(b))/2,y+15);}
 horizontal(start,end,-17/zoom,fmt(end-start)+' m');
 const dx=X(start)-15;c.beginPath();c.moveTo(dx-4,Y(0));c.lineTo(dx+4,Y(0));c.moveTo(dx-4,Y(m.height));c.lineTo(dx+4,Y(m.height));c.moveTo(dx,Y(0));c.lineTo(dx,Y(m.height));c.stroke();c.save();c.translate(dx-7,(Y(0)+Y(m.height))/2);c.rotate(-Math.PI/2);c.fillText(fmt(m.height)+' m',0,0);c.restore();
 c.textAlign='right';c.fillText('0,00 m',width-6,base+13);
}
function techMapTransform(canvas){
 if(!canvas)return null;const rect=canvas.getBoundingClientRect(),bx=sectionBounds(current,'x');if(!bx||rect.width<=0||rect.height<=0)return null;
 const z=Math.min((rect.width-28)/Math.max(.1,bx.end-bx.start),(rect.height-28)/Math.max(.1,bx.max-bx.min));
 return {rect,z,ox:rect.width/2-(bx.start+bx.end)*z/2,oy:rect.height/2-(bx.min+bx.max)*z/2,bx};
}
function drawTechMap(){
 const canvas=$('#pcTechMap',root),g=techMapTransform(canvas);if(!g)return;
 const {rect,z,ox,oy,bx}=g,dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#f8fafc';c.fillRect(0,0,rect.width,rect.height);
 const path=(a,b)=>{c.beginPath();c.moveTo(ox+a.x*z,oy+a.y*z);c.lineTo(ox+b.x*z,oy+b.y*z);c.stroke()};
 for(const w of current.walls){c.strokeStyle='#405367';c.lineWidth=Math.max(1,(w.thickness||.15)*z);path({x:w.x1,y:w.y1},{x:w.x2,y:w.y2});}
 for(const o of elements(current))if(elementVisible(o)&&!elementInfo(o)[6]){const p=elementCorners(o);c.beginPath();p.forEach((v,i)=>{i?c.lineTo(ox+v.x*z,oy+v.y*z):c.moveTo(ox+v.x*z,oy+v.y*z)});c.closePath();c.strokeStyle='#a5b1bf';c.lineWidth=1;c.stroke()}
 if(!Number.isFinite(techOffset))return;
 const a=techAxis==='x'?{x:bx.start,y:techOffset}:{x:techOffset,y:bx.min},b=techAxis==='x'?{x:bx.end,y:techOffset}:{x:techOffset,y:bx.max};
 c.strokeStyle='#b91c1c';c.lineWidth=2;c.setLineDash([6,3]);path(a,b);c.setLineDash([]);c.fillStyle='#b91c1c';c.font='bold 11px sans-serif';c.textAlign='center';c.fillText('A',ox+a.x*z,oy+a.y*z-5);c.fillText('A',ox+b.x*z,oy+b.y*z-5);
}
function moveTechMap(e){const g=techMapTransform(e.currentTarget);if(!g)return;techOffset=techAxis==='x'?(e.clientY-g.rect.top-g.oy)/g.z:(e.clientX-g.rect.left-g.ox)/g.z;refreshTechnicalControls();draw()}
function drawTechnical(){const panel=$('#pcTechnical',root);if(!panel?.open||!panel.getBoundingClientRect().width)return;refreshTechnicalControls();if(techMode==='section')drawTechMap();const m=currentTechnical();paintTechnical($('#pcTechCanvas',root),m,techMode);const details=$('#pcTechDetails',root),html=technicalHTML(m);if(details.innerHTML!==html)details.innerHTML=html;}
function drawSectionLine(c,g){
 if(techMode!=='section'||!$('#pcTechnical',root)?.open||!Number.isFinite(techOffset))return;
 const b=sectionBounds(current,techAxis);if(!b)return;
 const a=xy(techAxis==='x'?{x:b.start,y:techOffset}:{x:techOffset,y:b.start},g),z=xy(techAxis==='x'?{x:b.end,y:techOffset}:{x:techOffset,y:b.end},g);
 c.save();c.strokeStyle='#b91c1c';c.fillStyle='#b91c1c';c.lineWidth=2;c.setLineDash([6,4]);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(z.x,z.y);c.stroke();c.setLineDash([]);c.font='bold 12px sans-serif';c.textAlign='center';c.fillText('A',a.x,a.y-7);c.fillText('A',z.x,z.y-7);c.restore();
}
function exportTechnical(print=false){
 if(!ensureCalibrated())return;
 const m=currentTechnical();if(!m)return status('Dibuja alguna pieza antes de exportar.',true);
 const canvas=document.createElement('canvas');paintTechnical(canvas,m,techMode,true);const src=canvas.toDataURL('image/png');
 if(!print){const a=document.createElement('a');a.href=src;a.download=current.name+(techMode==='elevation'?'_alzado':'_seccion')+'.png';a.click();return}
 const page=window.open('','_blank');if(!page)return status('Permite ventanas emergentes para imprimir.',true);
 page.document.title=current.name;page.document.body.innerHTML='<style>@page{size:A4 landscape;margin:12mm}body{font:13px system-ui;color:#203449}h1{font-size:20px}img{width:100%;max-height:105mm;object-fit:contain;display:block}small{display:block}.pc-tech-stats,.pc-tech-hole{display:flex;flex-wrap:wrap;gap:12px;padding:5px;border-bottom:1px solid #d5dee7;break-inside:avoid}@media print{button{display:none}}</style><button>Imprimir / Guardar PDF</button><h1>'+safe(current.name)+' · '+(techMode==='elevation'?'Alzado':'Sección A–A')+'</h1><img src="'+src+'" alt="Dibujo técnico">'+technicalHTML(m)+'<p>Cotas en metros. Sin escala fija de impresión. Corte geométrico orientativo sin forjados, cubierta ni cálculo estructural.</p>';page.document.querySelector('button').onclick=()=>page.print();
}
function planPieceMeasurements(plan,scope='all'){
 const rows=[],counts={};
 if(scope==='all'||scope==='openings')for(const o of plan.openings){const w=plan.walls.find(w=>w.id===o.wallId);if(!w)continue;const label=o.type==='door'?'Puerta':'Ventana',i=counts[o.type]=(counts[o.type]||0)+1;rows.push({elementId:plan.id+'-piece-'+o.id,planId:plan.id,category:o.type,unit:'ud',name:o.name||label+' '+i,length:o.width,height:o.height||(o.type==='door'?2.1:1.2),sill:o.sill||0,area:o.width*(o.height||(o.type==='door'?2.1:1.2))});}
 if(scope!=='openings')for(const o of elements(plan)){if(scope==='installations'&&layerOf(o)!=='installations')continue;const i=counts[o.type]=(counts[o.type]||0)+1;rows.push({elementId:plan.id+'-piece-'+o.id,planId:plan.id,category:'element',elementType:o.type,unit:'ud',name:o.name||elementInfo(o)[0]+' '+i,length:o.width,width:o.depth,height:o.height,area:o.width*o.depth});}
 return rows;
}
function wallMeasurements(plan){plan=physicalPlan(plan);return plan.walls.map((w,i)=>{const length=Math.hypot(w.x2-w.x1,w.y2-w.y1),height=w.height||2.5,openingArea=plan.openings.filter(o=>o.wallId===w.id).reduce((a,o)=>a+o.width*(o.height||(o.type==='door'?2.1:1.2)),0);return {planId:plan.id,elementId:plan.id+'-'+w.id,category:'wall',name:w.name||((w.kind==='partition'?'Tabique ':'Muro ')+(i+1)),length,height,width:height,openingArea,area:length*height-openingArea}}).filter(x=>x.area>0)}
function floorMeasurements(plan){const rooms=enclosures(plan.walls);return rooms.flatMap((r,i)=>{const m=plan.floorInside?roomInterior(r,plan.walls):r;return m?[{planId:plan.id,elementId:plan.id+'-floor-'+r.key,category:'estancia',area:m.area,perimeter:m.perimeter,name:'Solería '+(roomNameFor(plan,r,i))+(plan.floorInside?' interior estimado':' entre ejes')}]:[]})}
function planMeasurements(plan){if(!calibrated(plan))return [];return [...wallMeasurements(plan),...floorMeasurements(plan),...planPieceMeasurements(plan)]}
function pieceMeasurementPanel(){return '<details class="pc-settings pc-piece-measure"><summary>Mediciones de puertas, ventanas y elementos</summary><div class="pc-tech-mode"><label>Incluir<select id="pcMeasureScope"><option value="all">Todas las piezas (incluidas las ocultas)</option><option value="openings">Solo puertas y ventanas</option><option value="objects">Componentes y mobiliario</option><option value="installations">Solo instalaciones</option></select></label></div><div id="pcPiecePreview" class="pc-tech-readout"></div><button type="button" class="small-button" data-pc-piece-measure>Enviar a Mediciones</button><p class="field-help">Se guarda una unidad por pieza con sus medidas. Repite el envío para actualizar las piezas existentes; no se eliminan registros automáticamente.</p></details>'}
function updatePiecePreview(){const select=$('#pcMeasureScope',root),el=$('#pcPiecePreview',root);if(!select||!el)return;const items=planPieceMeasurements(current,select.value);const counts={};for(const item of items){const key=item.category==='door'?'Puertas':item.category==='window'?'Ventanas':elementCatalog[item.elementType]?.[1]||'Otros';counts[key]=(counts[key]||0)+1;}const html='<strong>'+items.length+' unidades</strong>'+Object.entries(counts).map(([k,n])=>'<small>'+safe(k)+' · '+n+' ud</small>').join('');if(el.innerHTML!==html)el.innerHTML=html;}

// Vector print sheet: geometry and labels remain sharp independently of phone resolution.
function technicalPlanSvg(plan){
 const physical=physicalPlan(plan),items=elements(plan).filter(o=>elementVisible(o,plan)),pts=[...physical.walls.flatMap(w=>[{x:w.x1,y:w.y1},{x:w.x2,y:w.y2}]),...items.flatMap(o=>elementCorners(o))];
 if(!pts.length)return '';
 const W=1100,H=680,pad=75,left=Math.min(...pts.map(p=>p.x)),right=Math.max(...pts.map(p=>p.x)),top=Math.min(...pts.map(p=>p.y)),bottom=Math.max(...pts.map(p=>p.y)),k=Math.min((W-2*pad)/Math.max(.5,right-left),(H-2*pad)/Math.max(.5,bottom-top));
 const P=(x,y)=>({x:W/2+(x-(left+right)/2)*k,y:H/2+(y-(top+bottom)/2)*k}),n=x=>Number(x.toFixed(2)),xy=p=>n(p.x)+','+n(p.y),out=[];
 const line=(a,b,color,width,dash='')=>out.push('<line x1="'+n(a.x)+'" y1="'+n(a.y)+'" x2="'+n(b.x)+'" y2="'+n(b.y)+'" stroke="'+color+'" stroke-width="'+n(width)+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>');
 const label=(p,t,size=15)=>out.push('<text x="'+n(p.x)+'" y="'+n(p.y)+'" text-anchor="middle" dominant-baseline="middle" font-size="'+size+'" fill="#172f43" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">'+safe(t)+'</text>');
 const rooms=enclosures(plan.walls);
 for(const room of rooms){const fill=floorFinishes[plan.roomFinishes?.[room.key]]?.[1]||'#f2f4f3';out.push('<polygon points="'+room.points.map(p=>xy(P(p.x,p.y))).join(' ')+'" fill="'+fill+'" fill-opacity=".26"/>')}
 for(const o of items){
  const pp=P(o.x,o.y),info=elementInfo(o),w=o.width*k,d=o.depth*k;
  out.push('<g transform="translate('+xy(pp)+') rotate('+n(o.angle||0)+')">');
  if(['plant','planter','tree'].includes(o.type)){for(let i=0;i<8;i++){const a=i*Math.PI/4;out.push('<ellipse cx="'+n(Math.cos(a)*w*.23)+'" cy="'+n(Math.sin(a)*d*.23)+'" rx="'+n(w*.2)+'" ry="'+n(d*.2)+'" fill="'+(i%2?'#729b60':'#467749')+'" stroke="#436440" stroke-width="1"/>')}}
  else if(info[6])out.push('<circle r="8" fill="#fff" stroke="'+info[5]+'"/><text y="4" text-anchor="middle" font-size="12">'+safe(info[6])+'</text>');
  else out.push('<rect x="'+n(-w/2)+'" y="'+n(-d/2)+'" width="'+n(w)+'" height="'+n(d)+'" rx="3" fill="'+info[5]+'" fill-opacity=".43" stroke="#607580" stroke-width="1.3"/>');
  out.push('</g>');
 }
 const dimensionLabels=[];
 physical.walls.forEach((w,i)=>{
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);if(len<.001)return;
  const ux=(w.x2-w.x1)/len,uy=(w.y2-w.y1)/len,at=t=>P(w.x1+(w.x2-w.x1)*t,w.y1+(w.y2-w.y1)*t),gaps=physical.openings.filter(o=>o.wallId===w.id).map(o=>({o,a:Math.max(0,o.t-o.width/(2*len)),b:Math.min(1,o.t+o.width/(2*len))})).sort((a,b)=>a.a-b.a);
  let cursor=0;for(const h of gaps){if(h.a>cursor)line(at(cursor),at(h.a),'#25313d',Math.max(2,(w.thickness||.15)*k));cursor=Math.max(cursor,h.b)}if(cursor<1)line(at(cursor),at(1),'#25313d',Math.max(2,(w.thickness||.15)*k));
  for(const {o,a,b} of gaps){const A=at(a),B=at(b),mid=at(o.t),off=Math.max(2,(w.thickness||.15)*k*.26);
   if(o.type==='window'){for(const sign of [-1,1])line({x:A.x-uy*off*sign,y:A.y+ux*off*sign},{x:B.x-uy*off*sign,y:B.y+ux*off*sign},'#237c9b',2)}
   else {const g=doorGeometry(mid.x,mid.y,ux,uy,o.width*k/2,o);line(g.hinge,g.leaf,'#996a36',2);if(g.radius>0&&g.sweep){const from={x:g.hinge.x+g.radius*Math.cos(g.start),y:g.hinge.y+g.radius*Math.sin(g.start)};out.push('<path d="M '+xy(from)+' A '+n(g.radius)+' '+n(g.radius)+' 0 '+(Math.abs(g.sweep)>Math.PI?1:0)+' '+(g.sweep>0?1:0)+' '+xy(g.leaf)+'" fill="none" stroke="#996a36" stroke-width="1.5"/>')}}
  }
  const mid=at(.5),offset=Math.max(14,(w.thickness||.15)*k/2+12),pos={x:mid.x-uy*offset,y:mid.y+ux*offset};
  dimensionLabels.push({pos,text:len*k>80?'M'+(i+1)+' · '+fmt(len)+' m':'M'+(i+1)});
 });
 rooms.forEach((room,i)=>{const name=roomNameFor(plan,room,i),area=fmt(room.area)+' m²',p=roomLabelPlacement(room,Math.max(name.length*8,area.length*7)/k,37/k,items,plan)||roomCenter(room.points),v=P(p.x,p.y);label({x:v.x,y:v.y-9},name,17);label({x:v.x,y:v.y+10},area,15)});
 // Keep dense wall references readable; all lengths remain in the wall schedule.
 const occupied=[];for(const d of dimensionLabels){const width=d.text.length*7.7;let pos=d.pos;for(let i=0;i<4&&occupied.some(o=>Math.abs(o.x-pos.x)<(o.w+width)/2&&Math.abs(o.y-pos.y)<17);i++)pos={x:pos.x,y:pos.y+18};if(pos.y<H-8){label(pos,d.text,14);occupied.push({...pos,w:width})}}
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Planta acotada vectorial" font-family="Arial, sans-serif"><rect width="'+W+'" height="'+H+'" fill="#fff"/>'+out.join('')+'</svg>';
}
// Native PDF vector primitives (millimetres, top-left origin). No raster image, CDN or print dialog.
function planPdfPage(W=420,H=297){
 const K=72/25.4,ops=['q',`${K} 0 0 ${-K} 0 ${H*K} cm`,'0 J 0 j'];
 const f=v=>Number(Number(v).toFixed(4)),pt=p=>`${f(p.x)} ${f(p.y)}`;
 const color=(c,fill)=>{const a=c.replace('#','');return [0,2,4].map(i=>f(parseInt(a.slice(i,i+2),16)/255)).join(' ')+(fill?' rg':' RG')};
 const enc=s=>String(s??'').replace(/[–—]/g,'-').replace(/×/g,'x').replace(/[^\x20-\x7e\xa0-\xff]/g,'?').replace(/[\\()\x80-\xff]/g,c=>c.charCodeAt(0)>127?'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'):'\\'+c);
 const tw=(s,size)=>Array.from(String(s)).reduce((sum,c)=>sum+(/[ilI1.,: ]/.test(c)?.30:/[MW@]/.test(c)?.86:.54),0)*size;
 const path=(p,stroke='#26323d',width=.22,fill=null,close=false)=>{if(!p.length)return;ops.push(color(stroke,false),`${f(width)} w`,...(fill?[color(fill,true)]:[]),`${pt(p[0])} m`,...p.slice(1).map(a=>`${pt(a)} l`),...(close?['h']:[]),fill?'B':'S')};
 const box=(x,y,w,h,stroke='#26323d',width=.22,fill=null)=>path([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],stroke,width,fill,true);
 const ellipse=(x,y,rx,ry,stroke='#52616b',fill=null)=>{const p=Array.from({length:32},(_,i)=>({x:x+rx*Math.cos(i*Math.PI/16),y:y+ry*Math.sin(i*Math.PI/16)}));path(p,stroke,.18,fill,true)};
 const text=(x,y,s,size=3.4,{bold=false,align='left',angle=0,ink='#26323d',white=false}={})=>{s=String(s??'');const w=tw(s,size),a=angle*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a),off=align==='center'?-w/2:align==='right'?-w:0;
  if(white&&angle===0)box(x+off-.6,y-size*.82,w+1.2,size*1.12,'#ffffff',0,'#ffffff');
  ops.push(color(ink,true),'BT',`/${bold?'F2':'F1'} ${f(size)} Tf`,`${f(cs)} ${f(sn)} ${f(sn)} ${f(-cs)} ${f(x+off*cs)} ${f(y+off*sn)} Tm`, `(${enc(s)}) Tj`,'ET')};
 const solidUnion=(polys,fill)=>{ops.push(color(fill,true));for(const p of polys){if(p.length<3)continue;const a=p.reduce((sum,v,i)=>{const w=p[(i+1)%p.length];return sum+v.x*w.y-v.y*w.x},0),q=a>0?[...p].reverse():p;ops.push(`${pt(q[0])} m`,...q.slice(1).map(v=>`${pt(v)} l`),'h')}ops.push('f')};
 return {W,H,ops,path,box,ellipse,text,tw,solidUnion,finish:()=>ops.join('\n')+'\nQ\n'};
}
function planPdfBytes(pages){
 const K=72/25.4,objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const ids=[];for(const p of pages){const id=objects.length+1,stream=p.finish();ids.push(id);objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(p.W*K).toFixed(3)} ${(p.H*K).toFixed(3)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id+1} 0 R >>`,`<< /Length ${stream.length} >>\nstream\n${stream}endstream`)}
 objects[1]=`<< /Type /Pages /Count ${ids.length} /Kids [${ids.map(id=>id+' 0 R').join(' ')}] >>`;
 let pdf='%PDF-1.4\n',offset=[0];for(let i=0;i<objects.length;i++){offset.push(pdf.length);pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`}
 const pos=pdf.length;pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offset.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
 return new TextEncoder().encode(pdf);
}
// PDF-only construction footprint. The source walls, their lengths and scale stay untouched.
function pdfWallPoly(w,a=0,b=1){const dx=w.x2-w.x1,dy=w.y2-w.y1,l=Math.hypot(dx,dy)||1,t=(w.thickness||.15)/2,nx=-dy/l*t,ny=dx/l*t;return [{x:w.x1+dx*a+nx,y:w.y1+dy*a+ny},{x:w.x1+dx*b+nx,y:w.y1+dy*b+ny},{x:w.x1+dx*b-nx,y:w.y1+dy*b-ny},{x:w.x1+dx*a-nx,y:w.y1+dy*a-ny}]}
function pdfPolygonBounds(pts){return {left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))}}
function pdfWallJoins(walls,openings=[]){
 const ends=[],out=[],cross=(a,b)=>a.x*b.y-a.y*b.x;
 for(const w of walls){const l=Math.hypot(w.x2-w.x1,w.y2-w.y1);if(l<.001)continue;for(const end of [0,1]){if(openings.some(o=>o.wallId===w.id&&(end?(1-o.t)*l:o.t*l)<o.width/2+.001))continue;const p={x:end?w.x2:w.x1,y:end?w.y2:w.y1},u={x:(w.x2-w.x1)/l*(end?-1:1),y:(w.y2-w.y1)/l*(end?-1:1)};ends.push({p,u,h:(w.thickness||.15)/2,id:w.id})}}
 for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++){const a=ends[i],b=ends[j];if(a.id===b.id||Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y)>.012)continue;const d=cross(a.u,b.u);if(Math.abs(d)<.12)continue;const p={x:(a.p.x+b.p.x)/2,y:(a.p.y+b.p.y)/2},n={x:-a.u.y,y:a.u.x},m={x:-b.u.y,y:b.u.x};const points=[p];
  for(const s of [-1,1]){const A={x:p.x+s*n.x*a.h,y:p.y+s*n.y*a.h},B={x:p.x+s*m.x*b.h,y:p.y+s*m.y*b.h};points.push(A,B);for(const t of [-1,1]){const C={x:p.x+t*m.x*b.h,y:p.y+t*m.y*b.h},f=cross({x:C.x-A.x,y:C.y-A.y},b.u)/d,q={x:A.x+f*a.u.x,y:A.y+f*a.u.y};if(Math.hypot(q.x-p.x,q.y-p.y)<=3*Math.max(a.h,b.h))points.push(q)}}
  points.sort((a,b)=>a.x-b.x||a.y-b.y);const chain=arr=>{const h=[];for(const q of arr){while(h.length>1&&cross({x:h.at(-1).x-h.at(-2).x,y:h.at(-1).y-h.at(-2).y},{x:q.x-h.at(-1).x,y:q.y-h.at(-1).y})<=1e-10)h.pop();h.push(q)}return h};const hull=chain(points).slice(0,-1).concat(chain([...points].reverse()).slice(0,-1));if(hull.length>=3)out.push(hull.reverse());
 }
 return out;
}
// Exact slab integration for simple polygonal rooms: subtract the union of wall footprints,
// including nonconvex rooms and interior wall projections. No double-counting at junctions.
function pdfUsefulArea(room,footprints){
 const r=room.points,b=pdfPolygonBounds(r),overlaps=q=>q.left<b.right&&q.right>b.left&&q.top<b.bottom&&q.bottom>b.top;
 const walls=footprints.filter(p=>overlaps(pdfPolygonBounds(p))),polys=[r,...walls],edges=polys.flatMap(p=>p.map((a,i)=>({a,b:p[(i+1)%p.length]}))),xs=[...polys.flatMap(p=>p.map(q=>q.x)).filter(x=>x>=b.left&&x<=b.right),b.left,b.right];
 for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){const {a,b:c}=edges[i],{a:u,b:v}=edges[j];if(Math.max(a.x,c.x)<Math.min(u.x,v.x)||Math.max(u.x,v.x)<Math.min(a.x,c.x)||Math.max(a.y,c.y)<Math.min(u.y,v.y)||Math.max(u.y,v.y)<Math.min(a.y,c.y))continue;const dx=c.x-a.x,dy=c.y-a.y,ex=v.x-u.x,ey=v.y-u.y,d=dx*ey-dy*ex;if(Math.abs(d)<1e-10)continue;const t=((u.x-a.x)*ey-(u.y-a.y)*ex)/d,s=((u.x-a.x)*dy-(u.y-a.y)*dx)/d;if(t>0&&t<1&&s>0&&s<1){const x=a.x+t*dx;if(x>b.left&&x<b.right)xs.push(x)}}
 xs.sort((a,b)=>a-b);const sections=(p,x)=>{const ys=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if((a.x>x)!==(b.x>x))ys.push(a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x))}ys.sort((a,b)=>a-b);const intervals=[];for(let i=0;i+1<ys.length;i+=2)intervals.push([ys[i],ys[i+1]]);return intervals};let area=0;
 for(let i=1;i<xs.length;i++){const dx=xs[i]-xs[i-1];if(dx<1e-9)continue;const x=(xs[i]+xs[i-1])/2,roomSpans=sections(r,x),spans=walls.flatMap(p=>sections(p,x)).sort((a,b)=>a[0]-b[0]),merged=[];for(const s of spans){const p=merged.at(-1);if(p&&s[0]<=p[1]+1e-9)p[1]=Math.max(p[1],s[1]);else merged.push([...s])}for(const [a,b] of roomSpans){let length=b-a;for(const [c,d] of merged)length-=Math.max(0,Math.min(b,d)-Math.max(a,c));area+=Math.max(0,length)*dx}}
 return Math.max(0,Math.min(room.area,area));
}
function pdfInnerContour(room,walls){
 const pts=room.points,n=pts.length;if(n<3||room.edgeIds?.length!==n)return null;const lines=[];
 for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n],l=Math.hypot(b.x-a.x,b.y-a.y),w=walls.find(w=>w.id===room.edgeIds[i]);if(l<.001||!w)return null;const nx=-(b.y-a.y)/l,ny=(b.x-a.x)/l;lines.push({nx,ny,c:nx*a.x+ny*a.y+(w.thickness||.15)/2})}
 const inner=[];for(let i=0;i<n;i++){const a=lines[(i+n-1)%n],b=lines[i],det=a.nx*b.ny-a.ny*b.nx;if(Math.abs(det)<1e-9){if(Math.abs(a.c-b.c)>.001)return null;const p=pts[i],d=b.c-b.nx*p.x-b.ny*p.y;inner.push({x:p.x+b.nx*d,y:p.y+b.ny*d})}else inner.push({x:(a.c*b.ny-a.ny*b.c)/det,y:(a.nx*b.c-a.c*b.nx)/det})}
 if(inner.some((a,i)=>{const b=inner[(i+1)%n],o=pts[i],z=pts[(i+1)%n];return (b.x-a.x)*(z.x-o.x)+(b.y-a.y)*(z.y-o.y)<0||!containsPoint({x:(a.x+b.x)/2,y:(a.y+b.y)/2},pts)}))return null;
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){if(i===0&&j===n-1)continue;const a=inner[i],b=inner[(i+1)%n],c=inner[j],d=inner[(j+1)%n];if(cross(a,b,c)*cross(a,b,d)<-1e-10&&cross(c,d,a)*cross(c,d,b)<-1e-10)return null}return inner;
}
// Presentation only: remove redundant collinear vertices, never alter the measured contour.
function pdfDimensionContour(points){
 const pts=points.slice();let changed=true;
 while(changed&&pts.length>3){changed=false;for(let i=0;i<pts.length;i++){
  const a=pts[(i+pts.length-1)%pts.length],b=pts[i],c=pts[(i+1)%pts.length],dx=b.x-a.x,dy=b.y-a.y,ex=c.x-b.x,ey=c.y-b.y;
  if(dx*ex+dy*ey>0&&Math.abs(dx*ey-dy*ex)<=1e-7*Math.hypot(dx,dy)*Math.hypot(ex,ey)){pts.splice(i,1);changed=true;break}
 }}
 return pts;
}
function pdfCorridorSize(name,pts){
 if(!/\b(pasillo|corredor|distribuidor|circulaci[oó]n)\b/i.test(name)||pts.length!==4)return null;
 const edges=pts.map((a,i)=>({x:pts[(i+1)%4].x-a.x,y:pts[(i+1)%4].y-a.y})),lengths=edges.map(e=>Math.hypot(e.x,e.y));
 if(lengths.some(l=>l<.001)||edges.some((a,i)=>{const j=(i+1)%4,b=edges[j];return Math.abs(a.x*b.x+a.y*b.y)>1e-6*lengths[i]*lengths[j]})||Math.abs(lengths[0]-lengths[2])>.001||Math.abs(lengths[1]-lengths[3])>.001)return null;
 return [Math.max(lengths[0],lengths[1]),Math.min(lengths[0],lengths[1])].map(fmt).join(' x ');
}
// PDF-only helpers. Preserve each room's actual contour, area and source geometry.
function pdfRoomRows(plan,physical=physicalPlan(plan),footprints=[...physical.walls.map(w=>pdfWallPoly(w)),...pdfWallJoins(physical.walls)]){
 return enclosures(plan.walls).map((r,i)=>({r,ref:'E'+String(i+1).padStart(2,'0'),name:roomNameFor(plan,r,i),inner:{area:pdfUsefulArea(r,footprints),points:pdfInnerContour(r,plan.walls)}}));
}
function pdfRoomWarnings(plan,rows=pdfRoomRows(plan)){
 const total=rows.reduce((s,q)=>s+q.inner.area,0),warnings=[];
 for(const q of rows){
  const finish=plan.roomFinishes?.[q.r.key],reasons=[];
  if(!finish||finish==='none'||!floorFinishes[finish])reasons.push('pavimento sin definir');
  if(total>0&&q.inner.area>total/2)reasons.push('ocupa el '+fmt(100*q.inner.area/total)+' % de la superficie útil (revisa si falta dividirla)');
  if(!q.inner.points)reasons.push('contorno interior no disponible para listar sus lados');
  if(reasons.length)warnings.push(q.ref+' · '+q.name+': '+reasons.join('; '));
 }
 return warnings;
}
function pdfInteriorSides(q){
 const pts=q.inner.points;if(!pts)return 'Ver dibujo';
 const corners=pts.map((b,i)=>{const a=pts[(i+pts.length-1)%pts.length],c=pts[(i+1)%pts.length],ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y,len=Math.hypot(ux,uy)*Math.hypot(vx,vy);return len>0&&(ux*vx+uy*vy<=0||Math.abs(ux*vy-uy*vx)/len>.001)?b:null}).filter(Boolean);
 const contour=corners.length>=3?corners:pts;
 return contour.map((a,i)=>{const b=contour[(i+1)%contour.length];return fmt(Math.hypot(b.x-a.x,b.y-a.y))}).join(' / ');
}
function pdfElementGroups(items){
 const groups=new Map();
 items.forEach((o,i)=>{
  const info=elementInfo(o),height=info[6]?null:o.height,key=JSON.stringify([o.type,elementName(o),info[1],o.width,o.depth,height]);
  if(!groups.has(key))groups.set(key,{refs:[],name:elementName(o),category:info[1],width:o.width,depth:o.depth,height});
  groups.get(key).refs.push(i+1);
 });
 return [...groups.values()].map(g=>[g.refs.join(', '),g.name,g.category,String(g.refs.length),fmt(g.width),fmt(g.depth),g.height===null?'-':fmt(g.height)]);
}
function pdfWrap(p,value,width,size){
 const lines=[];let line='';
 for(const word of String(value??'').trim().split(/\s+/)){
  if(!word)continue;
  const fits=v=>p.tw(v,size)*1.10<=width;
  if(line&&fits(line+' '+word)){line+=' '+word;continue}
  if(line){lines.push(line);line=''}
  for(const char of word){if(line&&!fits(line+char)){lines.push(line);line=''}line+=char}
 }
 if(line||!lines.length)lines.push(line);return lines;
}
function buildTechnicalPlanPdf(plan,{projectName='',address='',client='',author='',northAngle=null,sheetNumber='01',date=new Date().toLocaleDateString('es-ES')}={}){
 const physical=physicalPlan(plan),items=elements(plan).filter(o=>elementVisible(o,plan)),ink='#202b33',dimInk='#52616b',thin='#74828b',pages=[];
 const wallPoly=pdfWallPoly,footprints=[...physical.walls.map(w=>wallPoly(w)),...pdfWallJoins(physical.walls)];
 const roomRows=pdfRoomRows(plan,physical,footprints);
 const counts={P:0,V:0};const openingRows=physical.openings.map(o=>{const prefix=o.type==='door'?'P':'V';return {o,ref:prefix+String(++counts[prefix]).padStart(2,'0')}});
 for(const q of roomRows){q.dimensionPoints=q.inner.points?pdfDimensionContour(q.inner.points):null;q.corridorSize=q.dimensionPoints?pdfCorridorSize(q.name,q.dimensionPoints):null}
 const all=physical.walls.flatMap(w=>wallPoly(w)),points=[...all,...items.flatMap(o=>elementCorners(o))];if(!points.length)throw Error('El plano está vacío.');
 const bounds=pts=>({left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))});
 const B=bounds(points),axes=physical.walls.length?bounds(physical.walls.flatMap(w=>[{x:w.x1,y:w.y1},{x:w.x2,y:w.y2}])):B;
 const wallBounds=footprints.length?bounds(footprints.flat()):B;
 const req=Math.max((B.right-B.left)*1000/325,(B.bottom-B.top)*1000/190,1),den=[5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,400,500,750,1000,2000,5000].find(x=>x>=req)||Math.ceil(req/1000)*1000,k=1000/den;
 const P=(x,y)=>({x:210+(x-(B.left+B.right)/2)*k,y:139+(y-(B.top+B.bottom)/2)*k}),map=p=>P(p.x,p.y);
 const clipText=(p,s,w,size)=>{s=String(s??'');while(p.tw(s,size)>w&&s.length>1)s=s.slice(0,-1);return s};
 const page=(heading,sc,subtitle)=>{const p=planPdfPage();pages.push(p);p.box(8,8,404,281,ink,.35);p.text(15,17,heading,5.5,{bold:true});p.text(15,23,subtitle,3.3,{ink:dimInk});p.path([{x:12,y:27},{x:408,y:27}],thin,.2);
  p.path([{x:12,y:257},{x:408,y:257}],ink,.35);p.text(16,263,'LQDD OBRA AI',4.2,{bold:true});p.text(16,270,clipText(p,'CLIENTE: '+(client||'Sin indicar'),123,3.2),3.2);p.text(16,276,clipText(p,'AUTOR: '+(author||'Sin indicar'),123,3.2),3.2);p.text(16,283,'Verificar en obra. No sustituye un proyecto visado.',2.8,{ink:dimInk});
  p.path([{x:145,y:257},{x:145,y:289}],thin,.25);p.text(151,262,'PROYECTO',2.8,{ink:dimInk});p.text(151,267,clipText(p,projectName||plan.projectName||plan.name||'Proyecto',160,4.0),4,{bold:true});p.text(151,274,clipText(p,'DIRECCIÓN: '+(address||'Sin indicar'),160,3.2),3.2);p.text(151,282,'PLANO: '+heading.charAt(0)+heading.slice(1).toLowerCase(),3.4,{bold:true});
  p.path([{x:320,y:257},{x:320,y:289}],ink,.25);p.text(326,264,'ESCALA '+sc,3.7,{bold:true});p.text(326,271,'A3 | 420 x 297 mm',3.3);p.text(326,278,'Fecha: '+date,3.3);return p};
 const dimension=(p,a,b,offset,label,exterior=false)=>{const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<.1)return;const ux=dx/len,uy=dy/len,nx=-uy,ny=ux,A={x:a.x+nx*offset,y:a.y+ny*offset},Z={x:b.x+nx*offset,y:b.y+ny*offset},sgn=Math.sign(offset)||1;
  for(const [x,z] of [[a,A],[b,Z]])p.path([{x:x.x+nx*sgn*.7,y:x.y+ny*sgn*.7},{x:z.x+nx*sgn*1.8,y:z.y+ny*sgn*1.8}],thin,.15);
  p.path([A,Z],dimInk,.19);for(const q of [A,Z])p.path([{x:q.x-ux-nx,y:q.y-uy-ny},{x:q.x+ux+nx,y:q.y+uy+ny}],dimInk,.35);
  let angle=Math.atan2(dy,dx)*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;const d=offset>=0?2.3:-2.3;if(exterior&&Math.abs(angle)===90)angle=-90;
  p.text((A.x+Z.x)/2+nx*d,(A.y+Z.y)/2+ny*d,label,3.2,{align:'center',angle,ink:dimInk,white:Math.abs(angle)<.1})};
 const scaleBar=p=>{const step=[.1,.2,.5,1,2,5,10,20,50,100].find(x=>x*k>=12)||100,L=step*k;for(let i=0;i<4;i++)p.box(20+i*L,248,L,2,ink,.15,i%2?'#ffffff':ink);for(let i=0;i<=4;i++)p.text(20+i*L,246,String(Number((i*step).toFixed(2))).replace('.',','),2.8,{align:'center'});p.text(22+4*L,250,'m',3);p.text(390,249,'Imprimir al 100 %',3.2,{align:'right',ink:dimInk})};
 const symbol=(p,o)=>{const info=elementInfo(o),w=o.width*k,h=o.depth*k,center=P(o.x,o.y),a=(o.angle||0)*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a),tr=(x,y)=>({x:center.x+x*cs-y*sn,y:center.y+x*sn+y*cs}),rect=(x,y,ww,hh,fill='#f0f3f4')=>p.path([tr(x,y),tr(x+ww,y),tr(x+ww,y+hh),tr(x,y+hh)],'#819099',.17,fill,true),oval=(x,y,rx,ry,fill='#ffffff')=>p.path(Array.from({length:24},(_,i)=>tr(x+rx*Math.cos(i*Math.PI/12),y+ry*Math.sin(i*Math.PI/12))),'#819099',.17,fill,true);
  if(info[6]){p.ellipse(center.x,center.y,1.8,1.8,thin,'#ffffff');p.text(center.x,center.y+1,info[6],2.7,{align:'center'});return}
  if(['plant','planter','tree'].includes(o.type)){oval(0,0,w*.35,h*.35,'#e6efdf');for(let i=0;i<8;i++){const a=i*Math.PI/4;oval(Math.cos(a)*w*.25,Math.sin(a)*h*.25,w*.20,h*.20,'#d7e7d2')}return}
  if(o.type==='toilet'){rect(-w/2,-h/2,w,h*.32,'#ffffff');oval(0,h*.12,w*.42,h*.36);oval(0,h*.12,w*.28,h*.25);return}
  if(o.type==='roundTable'||o.type==='custom'&&o.customShape==='round'){oval(0,0,w/2,h/2,'#f0f3f4');return}
  if(o.type==='custom'&&o.customShape==='pool'){rect(-w/2,-h/2,w,h,'#e1e9e9');rect(-w*.45,-h*.45,w*.9,h*.9,'#c7e5ec');return}
  rect(-w/2,-h/2,w,h);
  if(['bed','singleBed'].includes(o.type)){rect(-w*.44,-h*.43,w*.88,h*.27,'#ffffff');if(o.type==='bed')p.path([tr(0,-h*.43),tr(0,-h*.16)],thin,.18);rect(-w*.44,-h*.10,w*.88,h*.55,'#e4e9ec')}
  else if(['sofa','armchair','bench'].includes(o.type)){rect(-w*.47,-h*.45,w*.94,h*.25,'#dfe5e7');rect(-w*.47,-h*.18,w*.16,h*.60);rect(w*.31,-h*.18,w*.16,h*.60);rect(-w*.29,-h*.18,w*.58,h*.60,'#ffffff')}
  else if(['sink','basin','vanity','bidet','bath','shower','rectangularShower'].includes(o.type)){oval(0,0,w*.38,h*.38);oval(w*.23,0,Math.min(w,h)*.045,Math.min(w,h)*.045,'#c7cfd2')}
  else if(o.type==='hob'){for(const x of [-.24,.24])for(const y of [-.24,.24])oval(x*w,y*h,w*.17,h*.17)}
  else if(o.type==='stairs'){for(let i=1;i<10;i++)p.path([tr(-w/2,-h/2+h*i/10),tr(w/2,-h/2+h*i/10)],thin,.15)}
  else if(o.type==='chair')rect(-w*.42,-h*.44,w*.84,h*.18,'#dfe5e7');
  else if(o.type==='washer')oval(0,0,w*.33,h*.33);
  else if(['table','coffeeTable'].includes(o.type)){rect(-w*.44,-h*.42,w*.88,h*.84,'#ffffff');for(const x of [-.38,.38])for(const y of [-.35,.35])oval(x*w,y*h,Math.min(w,h)*.05,Math.min(w,h)*.05,'#c7cfd2')}
  else if(o.type==='tv'){rect(-w*.45,-h*.40,w*.90,h*.18,'#62717a');rect(-w*.43,-h*.15,w*.86,h*.52,'#ffffff');for(const x of [-.15,.15])p.path([tr(w*x,-h*.15),tr(w*x,h*.37)],thin,.15)}
  else if(o.type==='fridge'){rect(-w*.44,-h*.44,w*.88,h*.88,'#ffffff');p.path([tr(-w*.44,h*.12),tr(w*.44,h*.12)],thin,.22);p.path([tr(w*.30,-h*.28),tr(w*.30,-h*.06)],thin,.3);p.path([tr(w*.30,h*.23),tr(w*.30,h*.37)],thin,.3)}
  else if(['counter','island','upperCabinet'].includes(o.type)){rect(-w*.44,-h*.40,w*.88,h*.8,'#ffffff');for(let x=-w*.25;x<w*.4;x+=w*.25)p.path([tr(x,-h*.4),tr(x,h*.4)],thin,.18);p.path([tr(-w*.44,h*.30),tr(w*.44,h*.30)],thin,.2)}
 };
 const draw=(p,detailed)=>{
  const tags=[],corridorLabels=new Set(),openingBoxes=[],wallsDraw=[],wallRefs=[],labels=[],dimLines=[],dimLabels=[],placedNumbers=[],leaderLines=[];
  const rectBox=(x,y,w,h)=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2}),intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  const lineBox=(a,b,c=.4)=>({left:Math.min(a.x,b.x)-c,right:Math.max(a.x,b.x)+c,top:Math.min(a.y,b.y)-c,bottom:Math.max(a.y,b.y)+c});
  const hits=(a,b,r)=>{if(!intersects(lineBox(a,b,0.01),r))return false;let lo=0,hi=1;for(const [v,d,l,h] of [[a.x,b.x-a.x,r.left,r.right],[a.y,b.y-a.y,r.top,r.bottom]]){if(Math.abs(d)<1e-8){if(v<l||v>h)return false;continue}const x=(l-v)/d,y=(h-v)/d;lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));if(lo>hi)return false}return true};
  const insidePage=b=>b.left>13&&b.right<390&&b.top>30&&b.bottom<241;
  if(!detailed){for(const o of items.filter(o=>o.type==='rug'))symbol(p,o);for(const o of items.filter(o=>o.type!=='rug'))symbol(p,o)}
  const wallsAndOpenings=physical.walls.map((w,i)=>{const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(len<.001)return null;const ux=dx/len,uy=dy/len,at=t=>P(w.x1+dx*t,w.y1+dy*t),gaps=openingRows.filter(q=>q.o.wallId===w.id).map(q=>({...q,a:Math.max(0,q.o.t-q.o.width/(2*len)),b:Math.min(1,q.o.t+q.o.width/(2*len))})).sort((a,b)=>a.a-b.a);let cursor=0;const solid=[];
   for(const g of gaps){if(g.a>cursor){wallsDraw.push(wallPoly(w,cursor,g.a).map(map));solid.push([cursor,g.a])}cursor=Math.max(cursor,g.b)}if(cursor<1){wallsDraw.push(wallPoly(w,cursor,1).map(map));solid.push([cursor,1])}
   if(detailed&&(w.thickness||.15)*k>2.6){solid.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));if(solid[0]&&(solid[0][1]-solid[0][0])*len*k>14){const q=at((solid[0][0]+solid[0][1])/2);let angle=Math.atan2(uy,ux)*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;wallRefs.push({q,angle,label:'M'+(i+1)})}}
   return {w,i,len,ux,uy,at,gaps};
  }).filter(Boolean);
  wallsDraw.push(...pdfWallJoins(physical.walls,physical.openings).map(z=>z.map(map)));p.solidUnion(wallsDraw,'#37434a');
  const wallBoxes=wallsDraw.map(pdfPolygonBounds);
  for(const {w,ux,uy,at,gaps} of wallsAndOpenings)for(const {o,ref,a,b} of gaps){const A=at(a),Z=at(b),mid=at(o.t),th=(w.thickness||.15)*k/2;let obs;
   if(o.type==='window'){for(const sign of [-1,0,1])p.path([{x:A.x-uy*th*sign,y:A.y+ux*th*sign},{x:Z.x-uy*th*sign,y:Z.y+ux*th*sign}],'#617f91',.23);for(const q of [A,Z])p.path([{x:q.x-uy*th,y:q.y+ux*th},{x:q.x+uy*th,y:q.y-ux*th}],'#617f91',.25);obs=lineBox(A,Z,th+.7)}
   else{const g=doorGeometry(mid.x,mid.y,ux,uy,o.width*k/2,o),arc=Array.from({length:25},(_,i)=>({x:g.hinge.x+g.radius*Math.cos(g.start+g.sweep*i/24),y:g.hinge.y+g.radius*Math.sin(g.start+g.sweep*i/24)}));p.path([g.hinge,g.leaf],ink,.27);p.path(arc,thin,.18);obs=pdfPolygonBounds([g.hinge,g.leaf,...arc]);obs={left:obs.left-.8,right:obs.right+.8,top:obs.top-.8,bottom:obs.bottom+.8}}
   openingBoxes.push(obs);if(detailed)tags.push({mid,ux,uy,th,type:o.type,ref,label:ref+' '+fmt(o.width)});
  }
  for(const {q,angle,label} of wallRefs)p.text(q.x,q.y+.7,label,2.6,{align:'center',angle,ink:'#ffffff',bold:true});
  // Windows face the interior, independent of the direction in which a wall was drawn.
  // Reserve their labels before any room dimensions. Keep a fixed gap from the wall face,
  // and shift only parallel to the wall if a neighbouring annotation is in the way.
  if(detailed)for(const tag of tags.filter(t=>t.type==='window')){
   const {mid,ux,uy,th}=tag,n={x:-uy,y:ux},center=P((axes.left+axes.right)/2,(axes.top+axes.bottom)/2);
   const dot=(center.x-mid.x)*n.x+(center.y-mid.y)*n.y,sign=Math.abs(dot)>1e-6?Math.sign(dot):(n.y>0||n.y===0&&n.x>0?1:-1);
   let angle=Math.atan2(uy,ux)*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;
   for(const label of [tag.label,tag.ref]){const lw=p.tw(label,3.2)+2,lh=4.8,dist=th+5.5;
    let pos;for(const shift of [0,-5,5,-10,10,-15,15]){const v={x:mid.x+n.x*sign*dist+ux*shift,y:mid.y+n.y*sign*dist+uy*shift},b=rectBox(v.x,v.y,Math.abs(ux)*lw+Math.abs(uy)*lh,Math.abs(uy)*lw+Math.abs(ux)*lh);
     if(insidePage(b)&&!openingBoxes.concat(wallBoxes,labels).some(z=>intersects(b,z))){pos={v,b};break}}
    if(pos){const a=angle*Math.PI/180;p.text(pos.v.x-Math.sin(a),pos.v.y+Math.cos(a),label,3.2,{align:'center',angle,bold:true,white:angle===0});labels.push(pos.b);break}
   }
  }
  // Room names and useful areas must never degrade to a bare reference.
  // Search clear interior space at graduated text sizes; use a referenced callout when needed.
  const itemBoxes=detailed?[]:items.map(o=>pdfPolygonBounds(elementCorners(o).map(map))),outer=pdfPolygonBounds(points.map(map));
  const pendingLabels=[];
  const fromPage=v=>({x:(v.x-210)/k+(B.left+B.right)/2,y:(v.y-139)/k+(B.top+B.bottom)/2});
  const labelLayout=(q,size,width)=>{const title=q.ref+' · '+q.name+(detailed&&q.corridorSize?' · '+q.corridorSize+' m':''),area=fmt(q.inner.area)+' m² útiles',small=Math.max(2.5,size-.35),lines=pdfWrap(p,title,width,size),w=Math.max(...lines.map(t=>p.tw(t,size)*1.10),p.tw(area,small)*1.10)+3,h=lines.length*(size+1)+small+3;return {lines,area,size,small,w,h}};
  const labelClear=box=>insidePage(box)&&!openingBoxes.concat(wallBoxes,labels).some(z=>intersects(box,z))&&!leaderLines.some(([a,b])=>hits(a,b,box));
  const paintLabel=(pos,layout,anchor=null)=>{
   const {w,h,lines,size,small,area}=layout,box=rectBox(pos.x,pos.y,w,h);
   if(anchor){const dx=pos.x-anchor.x,dy=pos.y-anchor.y,t=1/Math.max(Math.abs(dx)/(w/2),Math.abs(dy)/(h/2),1),tip={x:pos.x-dx*t,y:pos.y-dy*t};p.path([anchor,tip],dimInk,.19);p.ellipse(anchor.x,anchor.y,.65,.65,dimInk,'#ffffff');leaderLines.push([anchor,tip]);p.box(box.left,box.top,w,h,thin,.15,'#ffffff')}
   else p.box(box.left,box.top,w,h,'#ffffff',0,'#ffffff');
   let y=box.top+size+1;for(const line of lines){p.text(pos.x,y,line,size,{align:'center',bold:true});y+=size+1}
   p.text(pos.x,y+small*.1,area,small,{align:'center'});labels.push(box);
  };
  for(const q of roomRows){
   const r=q.r,b=pdfPolygonBounds(r.points),c=roomCenter(r.points),proposals=[c];
   for(let i=1;i<16;i++)for(let j=1;j<16;j++)proposals.push({x:b.left+(b.right-b.left)*i/16,y:b.top+(b.bottom-b.top)*j/16});
   const center=map(c),pp=proposals.map(map).filter(v=>containsPoint(fromPage(v),r.points)).sort((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)-Math.hypot(b.x-center.x,b.y-center.y));
   const candidates=[...new Set([52,40,30,23,17])];
   let chosen;
   const valid=(v,l,avoidFurniture=true)=>{const box=rectBox(v.x,v.y,l.w,l.h);return labelClear(box)&&(!avoidFurniture||!itemBoxes.some(z=>intersects(box,z)))&&[{x:box.left,y:box.top},{x:box.right,y:box.top},{x:box.right,y:box.bottom},{x:box.left,y:box.bottom}].every(t=>containsPoint(fromPage(t),r.points))};
   for(const size of [3.6,3.2,2.9,2.65]){for(const width of candidates){const l=labelLayout(q,size,width),v=pp.find(v=>valid(v,l));if(v){chosen={v,l};break}}if(chosen)break}
   if(chosen){paintLabel(chosen.v,chosen.l);if(detailed&&q.corridorSize)corridorLabels.add(q)}
   else pendingLabels.push({q,pp,center,valid});
  }
  for(const {q,pp,center,valid} of pendingLabels){
   const anchor=pp[0]||center,space=detailed?22:5;let chosen;
   // Right and bottom of the plotted footprint stay free of the general top/left dimensions.
   for(const size of [3.3,3,2.65]){for(const width of [46,32,23]){
    const l=labelLayout(q,size,width),spots=[];
    for(let x=15+l.w/2;x<390-l.w/2;x+=4)for(let y=31+l.h/2;y<240-l.h/2;y+=4){const box=rectBox(x,y,l.w,l.h);if(box.left>=outer.right+space||box.top>=outer.bottom+space)spots.push({x,y})}
    spots.sort((a,b)=>Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y));
    const v=spots.find(v=>{const box=rectBox(v.x,v.y,l.w,l.h);return labelClear(box)&&!itemBoxes.some(z=>intersects(box,z))&&!labels.some(z=>hits(anchor,v,z))});
    if(v){chosen={v,l,leader:true};break}
   }if(chosen)break}
   // If the sheet has no margin, a white-backed label over furniture is safer than omitting the name.
   if(!chosen)for(const size of [3.2,2.9,2.65]){for(const width of [40,30,23,17]){const l=labelLayout(q,size,width),v=pp.find(v=>valid(v,l,false));if(v){chosen={v,l};break}}if(chosen)break}
   if(!chosen){
    const l=labelLayout(q,2.65,33),spots=[];for(let x=15+l.w/2;x<390-l.w/2;x+=4)for(let y=31+l.h/2;y<240-l.h/2;y+=4)spots.push({x,y});
    spots.sort((a,b)=>Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y));
    const v=spots.find(v=>{const box=rectBox(v.x,v.y,l.w,l.h);return labelClear(box)&&box.left>outer.left-2&&box.top>outer.top-2&&!labels.some(z=>hits(anchor,v,z))});
    if(v)chosen={v,l,leader:true};
   }
   if(!chosen)throw Error('No hay espacio legible para '+q.ref+' · '+q.name+'. Revisa la distribución de la hoja.');
   paintLabel(chosen.v,chosen.l,chosen.leader?anchor:null);if(detailed&&q.corridorSize)corridorLabels.add(q);
  }
  // Furniture is keyed with the SAME order as the schedule; use a clear numbered circle.
  if(!detailed)items.forEach((o,i)=>{const v=P(o.x,o.y),label=String(i+1),radius=Math.max(2.6,p.tw(label,2.8)/2+.7),r=radius*2+.6;let pos;for(const offset of [0,5,9,13,17,22]){const candidates=offset===0?[v]:Array.from({length:8},(_,j)=>({x:v.x+offset*Math.cos(j*Math.PI/4),y:v.y+offset*Math.sin(j*Math.PI/4)}));pos=candidates.find(a=>{const b=rectBox(a.x,a.y,r,r);return insidePage(b)&&!labels.concat(placedNumbers,openingBoxes,wallBoxes).some(z=>intersects(b,z))&&!leaderLines.some(([a,c])=>hits(a,c,b))});if(pos)break}if(pos){if(Math.hypot(pos.x-v.x,pos.y-v.y)>3)p.path([v,pos],thin,.15);p.ellipse(pos.x,pos.y,radius,radius,ink,'#ffffff');p.text(pos.x,pos.y+.95,label,2.8,{align:'center',bold:true});placedNumbers.push(rectBox(pos.x,pos.y,r,r))}});
  // Interior dimensions use actual inner contour. Reject any placement crossing a swing,
  // another label or wall; try alternate offsets and the opposite room edge instead.
  if(detailed)for(const q of roomRows){if(!q.dimensionPoints||corridorLabels.has(q))continue;const pts=q.dimensionPoints.map(map),done=[];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<12)continue;const ux=(b.x-a.x)/l,uy=(b.y-a.y)/l,nx=-uy,ny=ux;if(done.some(z=>Math.abs(z.l-l)<.2&&Math.abs(z.ux*ux+z.uy*uy)>.999))continue;const label=fmt(l/k),lw=p.tw(label,3.2)+1.2;
   for(const off of [4,7,10,14,18,23,29,36]){const A={x:a.x+nx*off,y:a.y+ny*off},Z={x:b.x+nx*off,y:b.y+ny*off},t={x:(A.x+Z.x)/2+nx*2.3,y:(A.y+Z.y)/2+ny*2.3},box=rectBox(t.x,t.y,Math.abs(ux)*lw+Math.abs(nx)*4,Math.abs(uy)*lw+Math.abs(ny)*4);const obstacles=labels.concat(openingBoxes,dimLabels);const segs=[[A,Z],[a,A],[b,Z]];
    if(!insidePage(box)||obstacles.some(z=>intersects(box,z)||segs.some(([u,v])=>hits(u,v,z))))continue;
    // Avoid placing a long dimension on the other side of a concave room.
    if(![.12,.3,.5,.7,.88].every(t=>containsPoint({x:(A.x+(Z.x-A.x)*t-210)/k+(B.left+B.right)/2,y:(A.y+(Z.y-A.y)*t-139)/k+(B.top+B.bottom)/2},q.r.points)))continue;
    const u={x:A.x+ux*.8,y:A.y+uy*.8},v={x:Z.x-ux*.8,y:Z.y-uy*.8};if(wallBoxes.some(z=>hits(u,v,z))||dimLines.concat(leaderLines).some(([x,y])=>hits(x,y,box)))continue;dimension(p,a,b,off,label);done.push({l,ux,uy});dimLabels.push(box);dimLines.push(...segs);break;
   }
  }}
  // Exterior chains anchor every outside opening jamb and partition end to the overall axis.
  const outsideGap=(horizontal,side)=>{const key=horizontal?(side<0?'top':'bottom'):(side<0?'left':'right'),face=Math.max(0,side*(wallBounds[key]-axes[key])*k),origin=horizontal?P(0,axes[key]).y:P(axes[key],0).x;
   // If a door swings outdoors, leave its arc inside the annotation chains when space permits.
   const swing=Math.max(face,...openingBoxes.map(b=>side*(b[key]-origin)));
   const available=horizontal?(side<0?origin-32.5:241-origin):(side<0?origin-18:390-origin);
   return Math.max(face,Math.min(swing,available-(side<0?13:9)));
  };
  const chain=(horizontal,side)=>{const vertical=!horizontal,axis=horizontal?(side<0?axes.top:axes.bottom):(side<0?axes.left:axes.right),lo=horizontal?axes.left:axes.top,hi=horizontal?axes.right:axes.bottom,vals=[lo,hi],along=(x,y)=>horizontal?x:y,across=(x,y)=>horizontal?y:x;
   for(const {w,gaps} of wallsAndOpenings){const a=across(w.x1,w.y1),b=across(w.x2,w.y2),a0=along(w.x1,w.y1),b0=along(w.x2,w.y2);if(Math.abs(a-axis)<.018)vals.push(a0);if(Math.abs(b-axis)<.018)vals.push(b0);if(Math.abs(a-axis)<.018&&Math.abs(b-axis)<.018)for(const g of gaps)vals.push(a0+(b0-a0)*g.a,a0+(b0-a0)*g.b)}
   const list=vals.filter(v=>v>=lo-.001&&v<=hi+.001).sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>.005);if(list.length<3)return;const at=v=>horizontal?P(v,axis):P(axis,v),gap=outsideGap(horizontal,side)+5,off=(horizontal?side:-side)*gap;
   const first=at(list[0]),last=at(list.at(-1)),n=horizontal?{x:0,y:1}:{x:-1,y:0};const chainA={x:first.x+n.x*off,y:first.y+n.y*off},chainB={x:last.x+n.x*off,y:last.y+n.y*off};p.path([chainA,chainB],dimInk,.19);dimLines.push([chainA,chainB]);
   for(const v of list){const a=at(v),b={x:a.x+n.x*off,y:a.y+n.y*off};const tip={x:b.x+n.x*Math.sign(off)*1.1,y:b.y+n.y*Math.sign(off)*1.1};const start={x:a.x+n.x*Math.sign(off)*(gap-4),y:a.y+n.y*Math.sign(off)*(gap-4)};p.path([start,tip],thin,.14);dimLines.push([start,tip]);p.path([{x:b.x-.9,y:b.y-.9},{x:b.x+.9,y:b.y+.9}],dimInk,.3)}
   for(let i=1;i<list.length;i++){const a=at(list[i-1]),b=at(list[i]),label=fmt(list[i]-list[i-1]),w=p.tw(label,2.9)+1;if((list[i]-list[i-1])*k<w)continue;const pos={x:(a.x+b.x)/2+n.x*off,y:(a.y+b.y)/2+n.y*off};const tx=pos.x+(vertical?side*1.3:0),ty=pos.y+(horizontal?(side<0?-1.2:3.6):0);p.text(tx,ty,label,2.9,{align:'center',angle:horizontal?0:side*90,ink:dimInk,white:horizontal});dimLabels.push(rectBox(tx+(vertical?side:0),ty,horizontal?w:4,horizontal?4:w))}
  };
  if(physical.walls.length){
   const a=P(axes.left,axes.top),b=P(axes.right,axes.top),c=P(axes.left,axes.bottom);
   if(detailed){chain(true,-1);chain(true,1);chain(false,-1);chain(false,1)}
   const general=(horizontal,A,Z,length)=>{if(length<=.001)return;
    const face=outsideGap(horizontal,-1),off=face+(detailed?(horizontal?Math.max(11,Math.min(13,a.y-face-32.5)):13):7),n=horizontal?{x:0,y:-1}:{x:-1,y:0};
    // Start extension lines outside the footprint but keep the original axis distance.
    const start=v=>({x:v.x+n.x*(face+.8),y:v.y+n.y*(face+.8)}),label=fmt(length)+' m (ejes)';
    dimension(p,start(A),start(Z),(horizontal?-1:1)*(off-face-.8),label,true);
    const line=v=>({x:v.x+n.x*off,y:v.y+n.y*off}),u=line(A),v=line(Z);
    dimLines.push([u,v]);dimLabels.push(rectBox((u.x+v.x)/2+n.x*3.5,(u.y+v.y)/2+n.y*3.5,horizontal?p.tw(label,3.2)+2:5,horizontal?5:p.tw(label,3.2)+2));
   };
   general(true,a,b,axes.right-axes.left);general(false,a,c,axes.bottom-axes.top);
  }
  // Opening labels are placed LAST, choosing the nearest unoccupied location beside the opening.
  // Exact dimensions always remain in the schedule even when a tiny plan has no safe label spot.
  if(detailed)for(const {mid,ux,uy,th,label} of tags.filter(t=>t.type!=='window')){const lw=p.tw(label,3.2)+2,lh=4.8;let pos;const obstacles=labels.concat(openingBoxes,wallBoxes,dimLabels);for(const dist of [th+4,th+7,th+10,th+14,th+18,th+24,th+31]){const candidates=[];for(const s of [-1,1])for(const shift of [0,-5,5,-10,10])candidates.push({x:mid.x-uy*dist*s+ux*shift,y:mid.y+ux*dist*s+uy*shift});pos=candidates.find(v=>{const b=rectBox(v.x,v.y,lw,lh);return insidePage(b)&&!obstacles.some(z=>intersects(b,z))&&!dimLines.some(([a,c])=>hits(a,c,b))});if(pos)break}if(pos){p.text(pos.x,pos.y+1,label,3.2,{align:'center',bold:true,white:true});labels.push(rectBox(pos.x,pos.y,lw,lh))}}
  const a=Number(northAngle),known=northAngle!==null&&northAngle!==''&&Number.isFinite(a),angle=(known?a:0)*Math.PI/180,n={x:398,y:40},tip={x:n.x+Math.sin(angle)*7,y:n.y-Math.cos(angle)*7},tail={x:n.x-Math.sin(angle)*5,y:n.y+Math.cos(angle)*5};p.path([tail,tip],ink,.35);p.path([tip,{x:tip.x-Math.sin(angle)*3-Math.cos(angle)*1.8,y:tip.y+Math.cos(angle)*3-Math.sin(angle)*1.8},{x:tip.x-Math.sin(angle)*3+Math.cos(angle)*1.8,y:tip.y+Math.cos(angle)*3+Math.sin(angle)*1.8}],ink,.2,ink,true);p.text(n.x,51,known?'N':'N sin orientar',2.8,{align:'center',bold:true});
  scaleBar(p);
 };
 draw(page('PLANTA DE DISTRIBUCIÓN','1:'+den,'Muros, huecos, superficie útil interior y mobiliario numerado. Cotas generales entre ejes.'),false);
 draw(page('PLANTA ACOTADA','1:'+den,'Cotas interiores y cadenas exteriores en metros. P = puerta; V = ventana.'),true);
 const totalUseful=roomRows.reduce((sum,q)=>sum+q.inner.area,0),insideSides=pdfInteriorSides;
 const schedules=[['ESTANCIAS',['Ref.','Nombre','Útil interior (m²)','Perímetro ejes (m)','Pavimento','Lados interiores (m)'],[...roomRows.map(q=>[q.ref,q.name,fmt(q.inner.area),fmt(q.r.perimeter),floorFinishes[plan.roomFinishes?.[q.r.key]]?.[0]||'Sin definir',insideSides(q)]),['','TOTAL ÚTIL',fmt(totalUseful),'','','']],[20,90,54,55,60,109]],['MUROS Y TABIQUES',['Ref.','Elemento','Longitud (m)','Altura (m)','Grosor (m)','Neto (m²)'],physical.walls.map((w,i)=>{const l=Math.hypot(w.x2-w.x1,w.y2-w.y1),h=w.height||2.5,net=l*h-physical.openings.filter(o=>o.wallId===w.id).reduce((a,o)=>a+o.width*(o.height||(o.type==='door'?2.1:1.2)),0);return ['M'+(i+1),w.name||(w.kind==='partition'?'Tabique':'Muro'),fmt(l),fmt(h),fmt(w.thickness||.15),fmt(Math.max(0,net))]})],['CARPINTERÍAS',['Ref.','Elemento','Muro','Ancho (m)','Alto (m)','Alféizar (m)','Inicio desde eje (m)'],openingRows.map(({o,ref})=>{const w=physical.walls.find(w=>w.id===o.wallId),len=w?Math.hypot(w.x2-w.x1,w.y2-w.y1):0;return [ref,o.name||(o.type==='door'?(o.doorMode==='sliding'?'Puerta corredera':'Puerta'):'Ventana'),'M'+(physical.walls.findIndex(w=>w.id===o.wallId)+1),fmt(o.width),fmt(o.height||(o.type==='door'?2.1:1.2)),fmt(o.sill||0),fmt(Math.max(0,o.t*len-o.width/2))]}),[20,91,36,55,53,54,79]],['ELEMENTOS',['Referencias','Elemento','Categoría','Cantidad','Ancho (m)','Fondo (m)','Alto (m)'],pdfElementGroups(items),[83,88,60,37,40,40,40]]];
 let p=null,y=34;const defaults=[24,120,67,61,61,55];const tablePage=()=>{p=page('CUADROS DE MEDICIONES','S/E','Útil interior: superficie del recinto descontando huellas de muros. Huecos: inicio medido desde el origen del muro.');y=34};
 const head=(title,headers,widths)=>{p.text(15,y+4,title,4.3,{bold:true});y+=9;let x=15;for(let i=0;i<widths.length;i++){p.box(x,y,widths[i],7,thin,.15,'#e9edf0');p.text(x+2,y+4.8,headers[i],3.2,{bold:true});x+=widths[i]}y+=7};
 // Wrap all cell content, especially repeated sides and grouped furniture references.
 for(const [title,headers,rows,widths=defaults] of schedules){
  if(!rows.length)continue;
  const measurePage=p||planPdfPage(),wrapped=rows.map(row=>row.map((v,j)=>pdfWrap(measurePage,v,widths[j]-4,3.2)));
  const rowHeight=lines=>Math.max(6.2,Math.max(...lines.map(cell=>cell.length))*4.2+2);
  if(!p||y+16+Math.min(190,rowHeight(wrapped[0]))>252||(rows.length<=8&&y+16+wrapped.reduce((sum,row)=>sum+rowHeight(row),0)>252))tablePage();
  head(title,headers,widths);
  for(let i=0;i<rows.length;i++){
   const total=rows[i][1]==='TOTAL ÚTIL',lines=wrapped[i],length=Math.max(...lines.map(cell=>cell.length));let offset=0;
   while(offset<length){
    const remaining=length-offset,whole=Math.max(6.2,remaining*4.2+2);if(y+whole>252&&y>65){tablePage();head(title+' (continuación)',headers,widths)}
    const count=Math.max(1,Math.min(remaining,Math.floor((252-y-2)/4.2))),height=Math.max(6.2,count*4.2+2);let x=15;
    lines.forEach((cell,j)=>{p.box(x,y,widths[j],height,'#c5ced4',.12,total?'#e2edf0':i%2?'#f7f9fa':'#ffffff');cell.slice(offset,offset+count).forEach((v,n)=>p.text(x+2,y+4.3+n*4.2,v,3.2,{bold:total}));x+=widths[j]});
    y+=height;offset+=count;if(offset<length){tablePage();head(title+' (continuación)',headers,widths)}
   }
  }y+=7;
 }
 const count=String(pages.length).padStart(2,'0');pages.forEach((p,i)=>p.text(326,284,'Hoja '+String(i+1).padStart(2,'0')+'/'+count,3.5,{bold:true}));
 return planPdfBytes(pages);
}
function printPlan(){
 if(!ensureCalibrated())return;if(!current.walls.length&&!elements(current).length)return status('Añade elementos antes de descargar el PDF.',true);
 const key='lqdd-plan-pdf-meta:'+projectId,project=window.LQDDPlanCreatorProjectData?.()||{};let prior={};try{prior=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
 const download=meta=>{try{const warnings=pdfRoomWarnings(current);if(warnings.length&&!confirm('Revisa estas estancias antes de exportar:\n\n'+warnings.join('\n')+'\n\n¿Descargar igualmente el PDF?')){status('Exportación cancelada. Revisa las estancias indicadas.');return}const bytes=buildTechnicalPlanPdf(current,{projectName:project.name||window.LQDDPlanCreatorProjectName?.()||'',...meta});const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=(current.name||'Plano').replace(/[\\/:*?"<>|]/g,'-')+'_tecnico.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status('Plano PDF vectorial descargado. Imprime al 100 % para conservar la escala.')}catch(err){console.error('Exportación PDF',err);status('No se pudo generar el PDF técnico. '+err.message,true)}};
 const meta={address:prior.address??project.address??'',client:prior.client||'',author:prior.author||'',northAngle:prior.northAngle??null};
 const d=document.createElement('dialog');d.className='dialog';d.style.maxWidth='min(440px,95vw)';d.innerHTML='<form method="dialog"><h3>Datos del PDF técnico</h3><label>Dirección<input name="address" maxlength="120" value="'+safe(meta.address)+'"></label><label>Cliente<input name="client" maxlength="80" value="'+safe(meta.client)+'"></label><label>Autor<input name="author" maxlength="80" value="'+safe(meta.author)+'"></label><label>Norte (grados desde arriba, sentido horario)<input name="northAngle" type="number" min="0" max="360" step="1" placeholder="Sin orientar" value="'+safe(meta.northAngle??'')+'"></label><p class="field-help">Datos opcionales. Si no conoces el norte real, déjalo sin orientar.</p><div class="dialog-actions"><button type="button" class="secondary-button" data-cancel>Cancelar</button><button type="submit" class="primary-button">Descargar PDF</button></div></form>';
 document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.querySelector('[data-cancel]').onclick=()=>d.close();d.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.currentTarget),a=String(f.get('northAngle')||'');const data={address:String(f.get('address')||''),client:String(f.get('client')||''),author:String(f.get('author')||''),northAngle:a===''?null:Number(a)%360};try{localStorage.setItem(key,JSON.stringify(data))}catch{}d.close();download(data)};
 if(typeof d.showModal==='function')d.showModal();else{d.remove();download(meta)}
}
function draw(options={}){
 const clean=!!options.clean;
 if(!root||!$('#pcCanvas',root))return;if(!drag)planRooms();const g=geometry(),c=g.c;c.fillStyle=clean?'#fff':'#f5f7fa';c.fillRect(0,0,g.w,g.h);
 c.lineWidth=1;
 const grid=(step,color)=>{if(step<7)return;c.strokeStyle=color;for(let x=(g.w/2+panX)%step;x<g.w;x+=step){c.beginPath();c.moveTo(x,0);c.lineTo(x,g.h);c.stroke()}for(let y=(g.h/2+panY)%step;y<g.h;y+=step){c.beginPath();c.moveTo(0,y);c.lineTo(g.w,y);c.stroke()}};
 if(!clean){
 if(snapEnabled&&snapStep<1)grid(scale*snapStep,'#e9edf2');
 grid(scale,'#d7e0e9');
 c.fillStyle='#64748b';c.font='10px sans-serif';c.fillText(!calibrated()?'Escala pendiente':'Cuadrícula · '+(snapEnabled?fmt(snapStep)+' m de ajuste':'ajuste libre'),10,g.h-12);
 const ruler=[.1,.25,.5,1,2,5,10,20,50].find(v=>v*scale>=40&&v*scale<=Math.max(45,g.w*.25));
 if(ruler&&calibrated()){const x=g.w-12-ruler*scale,y=g.h-19;c.strokeStyle='#475569';c.lineWidth=2;c.beginPath();c.moveTo(x,y-3);c.lineTo(x,y+3);c.moveTo(x,y);c.lineTo(g.w-12,y);c.lineTo(g.w-12,y+3);c.stroke();c.fillText(fmt(ruler)+' m',x,y-6)}
 }
 if(!clean&&current.background&&editableBackgroundOpacity(current.background)>0&&underlay&&underlayId===current.background.id){
  const ref=current.background,p=xy({x:-ref.width/2,y:-ref.height/2},g);
  c.save();c.globalAlpha=editableBackgroundOpacity(ref);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(underlay,p.x,p.y,ref.width*scale,ref.height*scale);c.restore()
 }
 if(!clean&&templateStart){const points=templatePreview?templateSegments(templateKind,templateStart,templatePreview):[];c.save();c.strokeStyle='#0d9488';c.lineWidth=3;c.setLineDash([6,4]);for(const w of points){const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()}c.setLineDash([]);const p=xy(templateStart,g);c.beginPath();c.arc(p.x,p.y,6,0,Math.PI*2);c.fillStyle='#0d9488';c.fill();c.restore()}
 if(!clean&&calibrationStart){const p=xy(calibrationStart,g);c.beginPath();c.arc(p.x,p.y,8,0,Math.PI*2);c.fillStyle='#0d9488';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke()}
 if(!clean&&traceStart){const p=xy(traceStart,g);c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.fillStyle='#ed6600';c.fill()}
 if(current.designColors&&window.LQDDPlanDesigner)for(const r of designerRooms()){const type=r.type;if(!type)continue;c.save();c.globalAlpha=!clean&&current.background&&backgroundOpacity(current.background)>0?.16:.58;c.fillStyle=window.LQDDPlanDesigner.kinds[type]?.[1]||'#e8ebee';c.beginPath();r.points.forEach((p,i)=>{const a=xy(p,g);i?c.lineTo(a.x,a.y):c.moveTo(a.x,a.y)});c.closePath();c.fill();c.restore()}
 for(const o of elements(current))if(elementVisible(o)&&layerOf(o)!=='installations')drawElement(c,g,o,current.showElementLabels&&!drag);
 const physical=physicalPlan(current),byId=new Map(current.walls.map(w=>[w.id,w]));
 (physical.walls||[]).forEach(w=>{
  const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const gaps=(physical.openings||[]).filter(o=>o.wallId===w.id).map(o=>({a:Math.max(0,o.t-o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),b:Math.min(1,o.t+o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),o})).sort((x,y)=>x.a-y.a);
  c.lineCap='square';c.strokeStyle=(!clean&&((selected?.kind==='wall'&&(w.memberIds||[w.id]).includes(selected.id))||(selected?.kind==='group'&&(w.memberIds||[w.id]).some(id=>byId.get(id)?.groupId===selected.id))))?'#d97706':'#202a36';c.lineWidth=Math.max(5,(w.thickness||.15)*scale);
  let cursor=0;c.lineCap='butt';const extension=c.lineWidth/2;
  const openingAtEnd=(x,y)=>physical.openings.some(o=>{
   if(o.wallId===w.id)return false;const z=physical.walls.find(z=>z.id===o.wallId);if(!z)return false;
   const length=Math.hypot(z.x2-z.x1,z.y2-z.y1);if(!length)return false;
   return (o.t*length-o.width/2<.01&&Math.hypot(z.x1-x,z.y1-y)<.015)||((1-o.t)*length-o.width/2<.01&&Math.hypot(z.x2-x,z.y2-y)<.015);
  });
  const ext1=openingAtEnd(w.x1,w.y1)?0:extension,ext2=openingAtEnd(w.x2,w.y2)?0:extension;
  const strokePart=(from,to)=>{c.beginPath();c.moveTo(a.x+dx*from-(from===0?ux*ext1:0),a.y+dy*from-(from===0?uy*ext1:0));c.lineTo(a.x+dx*to+(to===1?ux*ext2:0),a.y+dy*to+(to===1?uy*ext2:0));c.stroke()};
  for(const gap of gaps){if(gap.a>cursor)strokePart(cursor,gap.a);cursor=Math.max(cursor,gap.b)}
  if(cursor<1)strokePart(cursor,1);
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
 for(const o of elements(current))if(elementVisible(o)&&layerOf(o)==='installations')drawElement(c,g,o,current.showElementLabels&&!drag);
 if((roomOverlay||clean)&&!drag&&selected?.kind!=='group')drawRoomLabels(c,g);
 if(clean&&!calibrated()){c.save();c.font='bold 12px sans-serif';c.fillStyle='#9a4f07';c.fillText('Escala provisional · medidas no verificadas',10,18);c.restore()}
 if(!clean&&selected?.kind==='group'){
  const b=groupBounds(groupedWalls(selected.id));if(b){
   const a=xy({x:b.left,y:b.top},g),z=xy({x:b.right,y:b.bottom},g);
   c.save();c.strokeStyle='#d97706';c.fillStyle='#f59e0b';c.lineWidth=1.5;c.setLineDash([5,4]);c.strokeRect(a.x,a.y,z.x-a.x,z.y-a.y);c.setLineDash([]);
   groupHandles(b).forEach(h=>{const p=xy(h,g);c.fillStyle='#f59e0b';c.fillRect(p.x-6,p.y-6,12,12);c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(p.x-6,p.y-6,12,12)});
   c.font='600 11px sans-serif';c.textAlign='center';c.fillStyle='#9a4f07';c.fillText(calibrated()?fmt(b.width)+' m':'', (a.x+z.x)/2,a.y-10);c.save();c.translate(z.x+12,(a.y+z.y)/2);c.rotate(Math.PI/2);c.fillText(calibrated()?fmt(b.height)+' m':'',0,0);c.restore();c.restore();
  }
 }
 if(!clean&&current.scanReview?.pending&&!drag){paintScanMarkers(c,scanMarkers(current,p=>xy(p,g),g.w,g.h,scanActiveId),scanActiveId);paintUnmatchedDoorArcs(c,current,p=>xy(p,g))}
 if(!clean&&joinGuide){const p=xy(joinGuide,g);c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.fillStyle='#10b981';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke()}
 if(!clean){updateDimensionStrip();updateHistoryButtons();if(!drag){drawTechnical();updatePiecePreview();}drawSectionLine(c,g);
 if((referenceOnly||tool==='jamb-fit')&&current.background&&underlay&&underlayId===current.background.id){const ref=current.background,p=xy({x:-ref.width/2,y:-ref.height/2},g);c.save();c.globalAlpha=1;c.fillStyle='#f5f7fa';c.fillRect(0,0,g.w,g.h);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(underlay,p.x,p.y,ref.width*scale,ref.height*scale);c.restore()}
 if(tool==='jamb-fit'&&jambStart){const q=xy(jambStart,g);c.beginPath();c.arc(q.x,q.y,6,0,2*Math.PI);c.fillStyle='#0d9488';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke()}
 if(!drag&&$('#pcModelPanel',root)?.open&&$('#pcEditorDrawer',root)?.dataset.panel==='model'&&!$('#pcEditorDrawer',root)?.hidden)drawModel();if(!drag){drawScanPreview();checkpoint();}}
}
function selectedDimension(){
 if(!selected)return null;
 if(selected.kind==='group'){const ws=groupedWalls(selected.id),b=groupBounds(ws);return b?{label:groupLabel(ws)+' · '+fmt(b.width)+' × '+fmt(b.height)+' m · '+ws.length+' tramos'}:null}
 if(selected.kind==='element'){const o=elements(current).find(x=>x.id===selected.id);return o?{label:elementName(o)+' · '+fmt(o.width)+' × '+fmt(o.depth)+' m · '+fmt(o.angle||0)+'°'}:null}
 const o=current.openings.find(x=>x.id===selected.id),w=current.walls.find(x=>x.id===(o?.wallId||selected.id));
 if(!w)return null;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),t=o?.t??.5;
 const delta=drag?.original?len-Math.hypot(drag.original.x2-drag.original.x1,drag.original.y2-drag.original.y1):0;
 return {opening:o||null,door:o?.type==='door'?o:null,
  label:o?(o.name||((o.type==='door'?'Puerta':'Ventana')+' '+String(current.openings.filter(x=>x.type===o.type).findIndex(x=>x.id===o.id)+1).padStart(2,'0')))+' · '+fmt(o.width)+' m · eje '+fmt(t*len)+' m':(w.name||((w.kind==='partition'?'Tabique':'Muro')+' '+String(current.walls.filter(x=>(x.kind==='partition')===(w.kind==='partition')).findIndex(x=>x.id===w.id)+1).padStart(2,'0')))+' · '+fmt(len)+' m'+(Math.abs(delta)>.004?' ('+(delta>0?'+':'')+fmt(delta)+' m)':'')};
}
function rawPieceOptions(){
 const counts={door:0,window:0,wall:0,partition:0};
 return [...(['all','groups'].includes(pickFilter)?groupsIn().map(id=>{const ws=groupedWalls(id),b=groupBounds(ws);return {value:'group:'+id,label:groupLabel(ws)+' · '+fmt(b.width)+' × '+fmt(b.height)+' m'}}):[]),...current.openings.filter(()=>['all','openings'].includes(pickFilter)).map(o=>{const type=o.type==='door'?'door':'window',number=++counts[type];return {value:'opening:'+o.id,label:(o.name||((type==='door'?'Puerta ':'Ventana ')+number))+' · '+fmt(o.width)+' m'}}),...current.walls.filter(w=>['all','walls'].includes(pickFilter)||pickFilter===(w.kind||'wall')).map(w=>{
  const kind=w.kind==='partition'?'partition':'wall';const number=++counts[kind];return {value:'wall:'+w.id,label:(w.name||((kind==='partition'?'Tabique ':'Muro ')+number))+' · '+fmt(Math.hypot(w.x2-w.x1,w.y2-w.y1))+' m'}
 }),...elements(current).filter(o=>elementVisible(o)&&(pickFilter==='all'||pickFilter===layerOf(o))).map((o,i)=>({value:'element:'+o.id,label:elementName(o)+' · '+fmt(o.width)+' × '+fmt(o.depth)+' m ('+(i+1)+')'}))];
}
function pieceOptions(){const options=rawPieceOptions();return calibrated()?options:options.map(o=>({...o,label:o.label.split(' · ')[0]}))}
function choosePiece(value){
 const split=value.indexOf(':'),kind=value.slice(0,split),id=value.slice(split+1);
 if(!selectValid(current,{kind,id}))return;
 pending=null;drag=null;linkedWallGroup='';if(kind==='wall'&&current.walls.some(w=>w.id===id&&w.groupId)){pickFilter='walls';$('#pcPickFilter',root).value=pickFilter}else if(kind==='group'){pickFilter='groups';$('#pcPickFilter',root).value=pickFilter}else if(pickFilter==='groups'){pickFilter='all';$('#pcPickFilter',root).value=pickFilter}setTool('select');selectElement(kind,id);
}
function updatePieceSelect(){
 const select=$('#pcElementSelect',root);if(!select)return;
 const options=pieceOptions(),key=JSON.stringify(options);
 if(select.dataset.options!==key){
  select.replaceChildren(new Option('Elegir pieza del plano…',''),...options.map(o=>new Option(o.label,o.value)));
  select.dataset.options=key;
 }
 select.value=selected?selected.kind+':'+selected.id:'';
}
function updateDimensionStrip(){
 const dim=selectedDimension(),label=$('#pcDimensionValue',root),quick=$('#pcDoorQuick',root);
 updatePieceSelect();
 const objectQuick=$('#pcObjectQuick',root),wallQuick=$('#pcWallQuick',root),contextHint=$('#pcContextHint',root);
 const groupQuick=$('#pcGroupQuick',root),oldGroupButton=$('[data-pc-group-old]',root),wholeButton=$('[data-pc-select-group]',root);
 if(groupQuick)groupQuick.hidden=selected?.kind!=='group';
 const wall=selected?.kind==='wall'?current.walls.find(w=>w.id===selected.id):null;
 if(oldGroupButton)oldGroupButton.hidden=!current.walls.length||!!dim?.opening||selected?.kind==='group';
 const snapQuick=$('[data-pc-opening-snap]',root);if(snapQuick)snapQuick.hidden=!dim?.opening;
 if(wholeButton)wholeButton.hidden=!wall?.groupId;
 const linkButton=$('[data-pc-wall-links]',root);if(linkButton){linkButton.hidden=!wall?.groupId;const active=linkedWallEdit(wall);linkButton.setAttribute('aria-pressed',String(active));linkButton.textContent=active?'Uniones: sí':'Uniones: no';linkButton.title=active?'Desactivar movimiento de tramos conectados':'Activar movimiento de tramos conectados'}
 const scanQuick=$('#pcScanQuick',root);if(scanQuick)scanQuick.hidden=['element','wall','group','opening'].includes(selected?.kind)||!current.background;
 if(contextHint)contextHint.hidden=!!selected||!!current.background;
 if(objectQuick)objectQuick.hidden=selected?.kind!=='element';
 if(wallQuick)wallQuick.hidden=selected?.kind!=='wall';
 if(label){label.textContent=!calibrated()?'Escala pendiente · calibra una cota':dim?.label||'Toca una pieza o elígela en la lista';label.title=label.textContent;const piece=wall||dim?.opening;if(piece){const button=document.createElement('button');button.type='button';button.className='small-button';button.textContent='Nombre';button.onclick=()=>{const name=prompt('Nombre de la pieza',piece.name||'');if(name===null||name.trim()===String(piece.name||''))return;snapshot();piece.name=name.trim().slice(0,60);renderSelection();draw();status('Nombre actualizado. Pulsa Guardar.')};label.append(' ',button)}}
 if(!quick)return;
 const o=dim?.opening,door=dim?.door;
 quick.hidden=!o||!calibrated();const contextDoor=$('#pcDoorPresetQuick',root);if(contextDoor)contextDoor.hidden=!door;if(!o)return;
 const input=$('#pcQuickWidth',root),key=o.id+':'+o.width;
 if(input.dataset.piece!==key){input.value=o.width;input.dataset.piece=key;$('#pcQuickFeedback',root).hidden=true}
 $('#pcDoorControls',root).hidden=!door;
 if(!door)return;
 const angle=doorAngle(door.swingAngle);
 for(const b of $$('[data-pc-door-preset]',root)){
  // Hinge and swing side are independent (relative to the directed wall).
  const [right,outside]=b.dataset.pcDoorPreset.split(':').map(Number),active=!!door.right===!!right&&!!door.outside===!!outside;
  b.setAttribute('aria-pressed',String(active));b.classList.toggle('active',active);
 }

 $('#pcQuickAngle',root).value=angle;$('#pcQuickAngle',root).disabled=door.doorMode==='sliding';$('#pcQuickDegrees',root).textContent=door.doorMode==='sliding'?'Corredera':angle+'°';
}
function widthError(o,width){
 if(!Number.isFinite(width)||width<=0)return 'Introduce una anchura mayor que cero.';
 const w=current.walls.find(x=>x.id===o.wallId);
 if(!w||!fits({...o,width},Math.hypot(w.x2-w.x1,w.y2-w.y1)))return 'La anchura no cabe en este punto o se solapa con otro hueco. Mueve la pieza o reduce la anchura.';
 return '';
}
function applyQuickWidth(){
 const o=selectedDimension()?.opening;if(!o)return;
 const width=Number($('#pcQuickWidth',root).value),feedback=$('#pcQuickFeedback',root);
 if(Number.isFinite(width)&&Math.abs(width-o.width)<1e-7){feedback.hidden=true;return status('Se conserva la anchura actual.')}
 const error=widthError(o,width),w=current.walls.find(x=>x.id===o.wallId);
 const t=error&&w&&snapEnabled?nearestOpeningT({...o,width},w,current.openings,.35):o.t;
 if(error&&(!w||t===null||!fits({...o,width,t},Math.hypot(w.x2-w.x1,w.y2-w.y1)))){feedback.textContent=error;feedback.hidden=false;return}
 if(width!==o.width){snapshot();o.width=width;o.t=t;renderSelection();draw()}
 feedback.hidden=true;status('Anchura actualizada. Pulsa Guardar.');
}
function doorPresetButtons(){return [['0:0','Izq. · dentro'],['1:0','Der. · dentro'],['0:1','Izq. · fuera'],['1:1','Der. · fuera']].map(([value,label])=>'<button type="button" class="small-button" data-pc-door-preset="'+value+'" aria-pressed="false">'+label+'</button>').join('')}
function applyDoorPreset(value){
 const door=selectedDimension()?.door;if(!door)return;
 const [right,outside]=value.split(':').map(Number);
 if(!!door.right===!!right&&!!door.outside===!!outside)return;
 snapshot();door.right=!!right;door.outside=!!outside;renderSelection();draw();status('Sentido de apertura actualizado.');
}
function toggleDoorQuick(key){
 const door=selectedDimension()?.door;if(!door)return;
 snapshot();door[key]=!door[key];renderSelection();draw();status('Puerta ajustada. Pulsa Guardar.')
}
function quickDoorAngle(value){
 const door=selectedDimension()?.door;if(!door)return;
 if(door.doorMode==='sliding')return;
 if(!doorSliderActive){snapshot();doorSliderActive=true}
 door.swingAngle=doorAngle(value);
 const field=$('#pcDoorAngle',root);if(field)field.value=door.swingAngle;
 draw()
}
function finishDoorAngle(){
 if(!doorSliderActive)return;doorSliderActive=false;renderSelection();draw();status('Apertura ajustada. Pulsa Guardar.')
}
function fits(o,len){
 return o.width>0&&Math.min(o.t,1-o.t)*len+1e-7>=o.width/2&&!current.openings.some(b=>b.wallId===o.wallId&&b.id!==o.id&&Math.abs(b.t-o.t)*len+1e-7<(b.width+o.width)/2)&&!openingCollision(o,current.walls||[],current.openings.filter(b=>b.wallId!==o.wallId))
}
function wallFits(w,len,height=w.height||2.5){
 return current.openings.filter(o=>o.wallId===w.id).every(o=>fits(o,len)&&(o.height||(o.type==='door'?2.1:1.2))+(o.sill||0)<=height+1e-7);
}
function selectElement(kind,id){if(kind==='group'||kind==='wall'&&current.walls.find(w=>w.id===id)?.groupId!==linkedWallGroup)linkedWallGroup='';selected={kind,id};renderSelection();draw()}
function lintelPanel(o,w){
 const L=window.LQDDLintels;if(!L)return '';
 const saved=o.lintel,ref=saved?.ref||'',required=o.width+2*(Number.isFinite(L.decimal(saved?.support))?L.decimal(saved.support):0);
 const option=(value,label,disabled=false)=>'<option value="'+safe(value)+'" '+(value===ref?'selected':'')+(disabled&&value!==ref?' disabled':'')+'>'+safe(label)+'</option>';
 const price=p=>p.gross.toFixed(2).replace('.',',')+' € IVA';
 const products=L.catalog.map(p=>option(p.ref,L.label(p)+' · '+price(p)+(p.length+1e-8<required?' · corto':''),p.length+1e-8<required)).join('');
 const custom=ref==='custom',p=L.find(ref);
 return '<details class="pc-lintel" '+(saved?'open':'')+'><summary>'+(saved?'Dintel incluido · '+fmt(saved.count)+' ud':'Añadir dintel / viga (opcional)')+'</summary><div class="pc-fields"><label class="pc-field-wide">Viga o cargadero<select id="pcLintelRef">'+option('','Sin dintel')+products+option('custom','Otro perfil / cargadero · a medida')+'</select></label><div id="pcLintelFields" class="pc-field-wide" '+(!ref?'hidden':'')+'><div class="pc-fields"><label>Apoyo por cada lado (m)<input id="pcLintelSupport" type="number" inputmode="decimal" min="0" step=".01" placeholder="Según proyecto" value="'+safe(saved?.support??'')+'"></label><label>Unidades<input id="pcLintelCount" type="number" inputmode="numeric" min="1" max="999" step="1" value="'+safe(saved?.count??1)+'"></label></div><div id="pcLintelCustom" class="pc-fields" '+(!custom?'hidden':'')+'><label>Nombre<input id="pcLintelName" maxlength="120" value="'+safe(custom?saved?.name||'':'')+'"></label><label>Longitud total (m)<input id="pcLintelLength" type="number" inputmode="decimal" min=".01" step=".01" value="'+safe(custom?saved?.length||'':'')+'"></label></div><label>Precio por unidad (€ IVA incl.)<input id="pcLintelGross" type="number" inputmode="decimal" min="0" step=".01" value="'+safe(saved?.gross??'')+'"></label><small id="pcLintelHint" class="field-help"></small><a id="pcLintelSource" '+(p?'href="'+safe(p.url)+'"':'hidden')+' target="_blank" rel="noopener noreferrer">Ficha de Obramat · precio orientativo '+L.checked+'</a><button type="button" class="small-button" data-pc-lintel-save>Guardar dintel y presupuesto</button></div></div>'+(saved?'<button type="button" class="small-button" data-pc-lintel-remove>Quitar dintel</button>':'')+'<p class="field-help">'+safe(L.warning)+'</p>'+(saved&&!L.openingSelection(o,w)?'<p class="field-help">Revisa la longitud y los apoyos: este hueco ha cambiado.</p>':'')+'</details>';
}
function updateLintelFields(changeProduct=false){
 const L=window.LQDDLintels,o=current?.openings.find(x=>x.id===selected?.id),ref=$('#pcLintelRef',root);if(!L||!o||!ref)return;
 const p=L.find(ref.value),custom=ref.value==='custom',support=L.decimal($('#pcLintelSupport',root).value),required=o.width+2*(Number.isFinite(support)?support:0);
 $('#pcLintelFields',root).hidden=!ref.value;$('#pcLintelCustom',root).hidden=!custom;
 if(changeProduct){$('#pcLintelGross',root).value=p?p.gross:''}
 const source=$('#pcLintelSource',root);source.hidden=!p;if(p)source.href=p.url;else source.removeAttribute('href');
 for(const opt of ref.options){const item=L.find(opt.value);if(item){opt.disabled=item.length+1e-8<required&&opt.value!==ref.value;opt.textContent=L.label(item)+' · '+item.gross.toFixed(2).replace('.',',')+' € IVA'+(item.length+1e-8<required?' · corto':'')}}
 const length=p?.length||(custom?L.decimal($('#pcLintelLength',root).value):0);
 $('#pcLintelHint',root).textContent=Number.isFinite(support)?'Longitud total indicada: '+fmt(required)+' m'+(length&&length<required?' · La pieza es corta.':''):'Introduce el apoyo previsto en el proyecto para filtrar por longitud.';
}
function applyLintel(remove=false){
 const L=window.LQDDLintels,o=current?.openings.find(x=>x.id===selected?.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!L||!o||!w||!ensureCalibrated())return;
 if(remove){if(!o.lintel||!confirm('¿Quitar este dintel y las partidas vinculadas en Materiales y Presupuesto?'))return;snapshot();delete o.lintel;}
 else{
  const ref=$('#pcLintelRef',root).value;if(!ref)return o.lintel?applyLintel(true):inspectorStatus('Elige una viga o cargadero.',true);
  const input={ref,name:$('#pcLintelName',root).value,length:$('#pcLintelLength',root).value,support:$('#pcLintelSupport',root).value,count:$('#pcLintelCount',root).value,gross:$('#pcLintelGross',root).value,revision:uid()};
  const fit=L.openingSelection({...o,lintel:input},w);
  if(!fit)return inspectorStatus('Revisa la longitud total, apoyos indicados, unidades y precio. La pieza debe caber geométricamente en el tramo.',true);
  snapshot();o.lintel={...input,...fit};
 }
 renderSelection();draw();const ok=persist();if(ok)inspectorStatus(remove?'Dintel retirado del plano y presupuesto.':'Dintel guardado en Materiales y Presupuesto. Verifica su idoneidad técnica.');
}
function renderSelection(){
 const box=$('#pcSelection',root),inspector=$('#pcInspector',root);if(!box)return;
 if(inspector)inspector.hidden=!selected;
 const feedback=$('#pcInspectorStatus',root);if(feedback)feedback.hidden=true;
 if(selected&&!calibrated()){box.innerHTML='<p class="field-help">Calibra la escala antes de modificar las medidas.</p>';return}
 if(!selected){box.innerHTML='';if(inspector)inspector.open=false;if($('#pcEditorDrawer',root)?.dataset.panel==='properties')closeEditorDrawer();return}
 const input=(id,label,value,min='',max='',step='.001')=>'<label>'+label+'<input id="'+id+'" type="number" inputmode="decimal" step="'+step+'" '+(min!==''?'min="'+min+'" ':'')+(max!==''?'max="'+max+'" ':'')+'value="'+safe(value)+'"></label>';
 const nameField=value=>'<label class="pc-field-wide">Nombre (opcional)<input id="pcElementName" type="text" maxlength="60" value="'+safe(value||'')+'" placeholder="Ej.: muro del salón"></label>';
 const header=name=>'<div class="pc-selection-title"><strong>'+name+'</strong><button type="button" data-pc-delete-selected>Eliminar</button></div>';
 const metric=v=>Number((Number(v)||0).toFixed(3));
 if(selected.kind==='group'){
  const ws=groupedWalls(selected.id),b=groupBounds(ws);if(!b){selected=null;return renderSelection()}
  box.innerHTML=header(safe(groupLabel(ws)))+'<div class="pc-fields">'+nameField(ws[0].groupName)+input('pcGroupWidth','Anchura (m)',metric(b.width),.3)+input('pcGroupHeight','Fondo (m)',metric(b.height),.3)+input('pcGroupX','Esquina X (m)',metric(b.left))+input('pcGroupY','Esquina Y (m)',metric(b.top))+'</div><p class="field-help">Se mantienen las anchuras de las puertas y ventanas. Las posiciones relativas de los huecos se adaptan al tramo.</p><button type="button" class="small-button" data-pc-apply-group>Aplicar medidas</button>';
 }else if(selected.kind==='element'){
  const o=elements(current).find(x=>x.id===selected.id);if(!o){selected=null;return renderSelection()}
  const info=elementInfo(o);
  box.innerHTML=header(safe(info[0]))+'<div class="pc-fields">'+nameField(o.name)+input('pcObjectWidth','Anchura (m)',metric(o.width),.02)+input('pcObjectDepth','Fondo (m)',metric(o.depth),.02)+(info[6]?'':input('pcObjectHeight','Altura (m)',metric(o.height),.01))+input('pcObjectAngle','Giro (°)',metric(o.angle||0),0,360,'.01')+input('pcObjectX','Centro X (m)',metric(o.x))+input('pcObjectY','Centro Y (m)',metric(o.y))+'</div><div class="pc-object-actions"><button type="button" class="small-button" data-pc-apply-element>Aplicar medidas</button><button type="button" class="small-button" data-pc-rotate-element="90">Girar 90°</button><button type="button" class="small-button" data-pc-duplicate-element>Duplicar</button></div>';
 }else if(selected.kind==='wall'){
  const w=current.walls.find(x=>x.id===selected.id);if(!w){selected=null;return renderSelection()}
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy),angle=((Math.atan2(dy,dx)*180/Math.PI)%360+360)%360;
  box.innerHTML=header(w.kind==='partition'?'Tabique':'Muro')+'<div class="pc-fields">'+nameField(w.name)+input('pcLength','Longitud (m)',metric(len),.05)+input('pcWallHeight','Altura (m)',w.height||2.5,.01)+input('pcSelectedThickness','Grosor (m)',num(w.thickness,.15),.05,1)+input('pcAngle','Ángulo (°)',Number(angle.toFixed(2)),0,360,'.01')+input('pcX1','Inicio X (m)',metric(w.x1))+input('pcY1','Inicio Y (m)',metric(w.y1))+'</div><button type="button" class="small-button" data-pc-apply-wall>Aplicar medidas</button>';
 }else{
  const o=current.openings.find(x=>x.id===selected.id),w=o&&current.walls.find(x=>x.id===o.wallId);
  if(!o||!w){selected=null;return renderSelection()}
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),door=o.type==='door';
  const doorFields=door?'<label>Tipo de puerta<select id="pcDoorMode"><option value="swing">Abatible</option><option value="sliding" '+(o.doorMode==='sliding'?'selected':'')+'>Corredera</option></select></label><label>Bisagra<select id="pcHinge"><option>Izquierda</option><option '+(o.right?'selected':'')+'>Derecha</option></select></label><label>Sentido de apertura<select id="pcSide"><option>Interior</option><option '+(o.outside?'selected':'')+'>Exterior</option></select></label>'+input('pcDoorAngle','Apertura (°)',doorAngle(o.swingAngle),0,180,'1'):input('pcSill','Alféizar (m)',o.sill||0,0);
  box.innerHTML=header(door?'Puerta':'Ventana')+'<div class="pc-fields">'+nameField(o.name)+input('pcOpeningSelectedWidth','Anchura (m)',num(o.width,1.2),.01)+input('pcOH','Altura (m)',o.height||(door?2.1:1.2),.01)+doorFields+input('pcOpeningOffset','Eje desde el inicio (m)',metric(o.t*len),0,metric(len))+'</div><p class="field-help">Muro: '+safe(w.name||'sin nombre')+' · '+fmt(len)+' m de longitud · '+fmt(w.height||2.5)+' m de altura</p><button type="button" class="small-button" data-pc-apply-opening>Aplicar medidas</button>'+lintelPanel(o,w);updateLintelFields();
 }
}
function inspectorStatus(message,error=false){status(message,error);const n=$('#pcInspectorStatus',root);if(n){n.textContent=message;n.hidden=false;n.dataset.error=String(error)}}
function readMeasure(id){const field=$('#'+id,root);if(!field||field.value.trim()==='')return NaN;const n=Number(String(field.value).replace(',','.'));return Number.isFinite(n)?n:NaN}

function twoFingers(e){
 if(e.touches.length!==2){pinch=null;return}
 e.preventDefault();toolTap=null;drag=null;joinGuide=null;
 const [a,b]=e.touches,r=e.currentTarget.getBoundingClientRect();
 const x=(a.clientX+b.clientX-r.left-r.right)/2,y=(a.clientY+b.clientY-r.top-r.bottom)/2;
 const distance=Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
 if(!pinch){pinch={x:(x-panX)/scale,y:(y-panY)/scale,ratio:scale/distance};return}
 scale=Math.min(300,Math.max(6,pinch.ratio*distance));
 panX=x-pinch.x*scale;panY=y-pinch.y*scale;draw();
}
function fitPlan(includeBackground=true){
 const points=current.walls.flatMap(w=>[[w.x1,w.y1],[w.x2,w.y2]]);for(const o of elements(current))if(elementVisible(o))points.push(...elementCorners(o).map(p=>[p.x,p.y]));
 if(includeBackground&&current.background){const {width,height}=current.background;points.push([-width/2,-height/2],[width/2,height/2])}
 if(!points.length){panX=panY=0;scale=64;draw();return}
 const {w,h}=canvasSize(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 scale=Math.max(1,Math.min(100,(w-54)/Math.max(.1,right-left),(h-80)/Math.max(.1,bottom-top)));
 panX=-(left+right)*scale/2;panY=-(top+bottom)*scale/2;draw()
}
// Replace the kind of an already-drawn opening in place. Its persistent id,
 // wall axis, width and height stay unchanged, including linked measurements.
function convertedOpening(o,type){
 if(!o||!['door','window'].includes(type)||o.type===type||!['door','window'].includes(o.type))return null;
 const height=Number(o.height)||(o.type==='door'?2.1:1.2);
 if(!(Number(o.width)>0&&height>0&&Number.isFinite(o.t)))return null;
 const next={...o,type,height,sill:type==='door'?0:Math.max(0,Number(o.sill)||0)};
 if(typeof next.name==='string')next.name=next.name.replace(/^(puerta|ventana)\b/i,type==='door'?'Puerta':'Ventana');
 if(type==='door'){next.sill=0;next.doorMode='swing';next.swingAngle=90;next.right=false;next.outside=false}
 else for(const key of ['doorMode','swingAngle','right','outside'])delete next[key];
 return next;
}
function replaceOpeningType(plan,id,type){
 const index=plan.openings.findIndex(o=>o.id===id);if(index<0)return null;
 const previous=plan.openings[index],next=convertedOpening(previous,type);if(!next)return null;
 plan.openings[index]=next;
 const gap=next.scanGapId&&plan.scanReview?.gaps?.find(g=>g.id===next.scanGapId);
 if(gap)gap.type=type;
 return next;
}
function editOpeningAt(p,type){
 const hit=findOpening(p,12);if(!hit)return false;
 const label=type==='door'?'puerta':'ventana';
 if(hit.o.type===type){const fit=snapEnabled&&(originalJambFit(hit.o,hit.w,openingCenter(hit.o,hit.w))||openingGapFit(current,hit.o,openingCenter(hit.o,hit.w),(current.background&&underlay)?referenceWalls():[],joinRadius()));if(fit&&(Math.abs(fit.next.width-hit.o.width)>1e-6||Math.abs(fit.next.t-hit.o.t)>1e-6)){snapshot();commitOpeningGap(current,hit.o,fit);renderScanReview();selectElement('opening',hit.o.id);status('Hueco encajado · '+fmt(hit.o.width)+' m.');return true}selectElement('opening',hit.o.id);status('Este hueco ya es '+(type==='door'?'una puerta':'una ventana')+'. Arrástralo para moverlo o toca otro muro.');return true}
 if(!convertedOpening(hit.o,type)){status('Comprueba primero las medidas del hueco.',true);return true}
 snapshot();const next=replaceOpeningType(current,hit.o.id,type);const fit=snapEnabled&&(originalJambFit(next,hit.w,openingCenter(next,hit.w))||openingGapFit(current,next,openingCenter(next,hit.w),(current.background&&underlay)?referenceWalls():[],joinRadius()));if(fit)commitOpeningGap(current,next,fit);renderScanReview();updatePiecePreview();selectElement('opening',next.id);
 status('Cambiado a '+label+' · '+fmt(next.width)+' × '+fmt(next.height)+' m. Toca otro hueco o pulsa Guardar.');return true;
}
function onDown(e,committedTap=false){
 if(e.isPrimary===false){toolTap=null;return}
 if(drag||(e.button!==undefined&&e.button!==0))return;
 if(!committedTap){
  const openingTool=tool==='door'||tool==='window',opening=openingTool?findOpening(world(e,canvasSize()),12,tool):null;
  if(opening||e.pointerType==='touch'&&['wall','partition','trace','template','element','window','door','delete','addpoint','calibrate','calibrate-wall','jamb-fit'].includes(tool)){
   if(pinch)return;toolTap={id:e.pointerId,x:e.clientX,y:e.clientY,tool,openingId:opening?.o.id};e.currentTarget.setPointerCapture?.(e.pointerId);return
  }
 }
 if(tool==='pan'&&(referenceOnly||!pending)){drag={kind:'pan',pointer:e.pointerId,screenFrom:{x:e.clientX,y:e.clientY},startPan:{x:panX,y:panY}};e.currentTarget.setPointerCapture?.(e.pointerId);return}
 closeEditorDrawer();
 const p=world(e,canvasSize());
 pending=null;
 if(tool==='select'&&current.scanReview?.pending&&!(['all','openings'].includes(pickFilter)&&findOpening(p,5))){
  const g=canvasSize(),r=g.canvas.getBoundingClientRect(),at={x:e.clientX-r.left,y:e.clientY-r.top};
  const hit=hitScanMarker(scanMarkers(current,p=>xy(p,g),g.w,g.h,scanActiveId),at,!selected);
  if(hit){selected=null;renderSelection();selectScanGap(hit.gap.id);showScanReview();draw();return}
 }
 if(tool==='jamb-fit')return manualJambTap(p);
 if(tool==='calibrate')return calibrationTap(p);
 if(tool==='calibrate-wall')return calibrateWall(p);
 if(['trace','wall','partition'].includes(tool))return trace(p);
 if(tool==='template')return templateTap(p);
 if(tool==='element'){
  const o=newElement(catalogKind,snapPoint(p));if(!o)return;
  const hanging=isWallDecor(o.type),fit=(hanging||snapEnabled)&&!(o.type==='custom'&&o.customShape==='pool')&&furnitureFit(o,current.walls,current.openings,hanging?.7:joinRadius(),hanging);if(hanging&&!fit)return status('Toca cerca de la cara de un muro libre de puertas y ventanas.',true);if(fit){o.x=fit.x;o.y=fit.y;o.angle=fit.angle;}
  snapshot();current.elements??=[];current.elements.push(o);current.layers??={};current.layers[layerOf(o)]=true;pickFilter='all';$('#pcPickFilter',root).value='all';$('#pcLayerObjects',root).checked=current.layers.objects!==false;$('#pcLayerInstallations',root).checked=current.layers.installations!==false;selectElement('element',o.id);status('Elemento colocado. Toca otra posición para añadir otro o pulsa Mover para ajustarlo.');return
 }
 if(tool==='addpoint'){const hit=nearestWall(p);if(!hit||hit.d>.32){status('Toca cerca de un muro para añadir un punto.',true);return}const w=hit.w,t=hit.t,len=hit.len; if(t<.08||t>.92){status('El punto debe quedar dentro del muro, no en sus extremos.',true);return}const blocked=(current.openings||[]).some(o=>o.wallId===w.id&&Math.abs(o.t-t)*len<(o.width/2+.08));if(blocked){status('No se puede añadir un punto encima de una puerta o ventana.',true);return}snapshot();const oldId=w.id,second={...w,id:uid(),x1:w.x1+(w.x2-w.x1)*t,y1:w.y1+(w.y2-w.y1)*t,x2:w.x2,y2:w.y2};w.x2=second.x1;w.y2=second.y1;current.walls.push(second);(current.openings||[]).filter(o=>o.wallId===oldId).forEach(o=>{if(o.t>t){o.wallId=second.id;o.t=(o.t-t)/(1-t)}else{o.t=o.t/t}});selectElement('wall',w.id);status('Punto añadido. Toca otro muro para dividirlo o pulsa Mover para ajustar.');return}
 if(tool==='select'){
  const activeWall=selected?.kind==='wall'&&current.walls.find(w=>w.id===selected.id&&(['all','walls'].includes(pickFilter)||pickFilter===(w.kind||'wall')));
  const activeHandle=activeWall&&[1,2].some(k=>Math.hypot(p.x-activeWall['x'+k],p.y-activeWall['y'+k])*scale<=10);
  const handle=selected?.kind==='group'&&['all','groups'].includes(pickFilter)?groupHandle(p,groupBounds(groupedWalls(selected.id))):null;
  const openingHit=pickFilter==='all'&&findOpening(p,14,null,selected?.kind==='opening'?selected.id:null);
  const picked=openingHit&&(openingHit.d<=5||selected?.id===openingHit.o.id)?{kind:'opening',id:openingHit.o.id}:pickPiece(p),direct=pickFilter==='all'&&['opening','element'].includes(picked?.kind);
  if(handle&&!direct)return grabGroup(e,p,selected.id,handle);
  const hit=activeHandle&&!direct?{kind:'wall',id:activeWall.id}:picked;
  if(hit){
    if(hit.kind==='group')return grabGroup(e,p,hit.id);
    if(hit.kind==='element'){const o=elements(current).find(x=>x.id===hit.id);selectElement('element',hit.id);drag={kind:'element',id:o.id,original:{...o},pointer:e.pointerId,screenFrom:{x:e.clientX,y:e.clientY}};e.currentTarget.setPointerCapture?.(e.pointerId)}
    else if(hit.kind==='opening')grabOpening(e,current.openings.find(x=>x.id===hit.id));
    else grabWall(e,p,current.walls.find(x=>x.id===hit.id));
   return
  }
  selected=null;renderSelection();draw();status('Toca una pieza para seleccionarla o elígela en la lista.');return
 }
 if(tool==='delete'){
  const hit=pickPiece(p,'all',true);if(!hit)return status('Toca un tramo o una pieza editable. El fondo original no se borra.',true);
  selected=hit;removeSelected();return
 }
 if((tool==='window'||tool==='door')&&editOpeningAt(p,tool))return;
 const detected=(tool==='window'||tool==='door')&&snapEnabled?gapAtPoint(p,current.walls,Math.min(.25,14/scale)):null;
 if(detected){
  const door=tool==='door',height=Number($(door?'#pcDefaultDoorHeight':'#pcDefaultWindowHeight',root).value),sill=door?0:Number($('#pcDefaultSill',root).value);
  if(!(height>0&&sill>=0&&height+sill<=detected.height+1e-7))return status('Revisa la altura del hueco en Ajustes de dibujo.',true);
  const {width,...segment}=detected,w={...segment,id:uid()},o={id:uid(),type:tool,wallId:w.id,t:.5,width,height,sill,...(door?{swingAngle:90}:{})};
  if(openingCollision(o,[...current.walls,w],current.openings))return status('Este hueco ya está ocupado.',true);
  snapshot();current.walls.push(w);current.openings.push(o);
  const related=openingGapFit(current,o,openingCenter(o,w),[],.16);if(related){commitOpeningGap(current,o,related);renderScanReview()}
  pending=null;selectElement('opening',o.id);return status('Hueco encajado. Toca otro muro para colocar otro o pulsa Mover para ajustarlo.');
 }
 const hit=nearestWall(p);
 if(!hit||hit.d*scale>Math.max(18,(hit.w.thickness||.15)*scale/2+6)){status('Toca directamente sobre un muro para colocar el hueco.',true);return}
 if(tool==='window'||tool==='door'){
  if(hit.len<.25){status('El muro es demasiado corto.',true);return}
  const door=tool==='door',width=Number($(door?'#pcDoorWidth':'#pcOpeningWidth',root).value),height=Number($(door?'#pcDefaultDoorHeight':'#pcDefaultWindowHeight',root).value),sill=door?0:Number($('#pcDefaultSill',root).value),edge=width/(2*hit.len);
  let o={id:uid(),type:tool,wallId:hit.w.id,t:Math.max(edge,Math.min(1-edge,hit.t)),width,height,sill,...(door?{swingAngle:90}:{})};
  const fit=snapEnabled&&(originalJambFit(o,hit.w,p)||openingGapFit(current,o,p,current.background&&underlay?referenceWalls():[],joinRadius()));
  if(fit)o=fit.next;
  else if(snapEnabled){const t=nearestOpeningT(o,hit.w,current.openings,.35);if(t!==null)o.t=t}
  if(!(o.width>0&&height>0&&sill>=0)||!fits(o,hit.len)||height+sill>(hit.w.height||2.5)+1e-7){status('El hueco no cabe o se solapa. Revisa las medidas iniciales en Ajustes de dibujo.',true);return}
  snapshot();
  current.openings.push(o);if(fit){commitOpeningGap(current,o,fit);renderScanReview()}pending=null;selectElement('opening',o.id);
  status(fit?'Hueco encajado · '+fmt(o.width)+' m.':'Hueco colocado. Puedes añadir un dintel opcional en Propiedades.');return
 }

}
function onMove(e){
 if(toolTap?.id===e.pointerId){
  const tap=toolTap;if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<= (tap.openingId?4:10))return;
  toolTap=null;
  const opening=tap.tool===tool&&tap.openingId&&current.openings.find(o=>o.id===tap.openingId);
  if(!opening||pinch)return;
  closeEditorDrawer();pending=null;grabOpening({clientX:tap.x,clientY:tap.y,pointerId:e.pointerId,currentTarget:e.currentTarget},opening);
 }
 if(!drag&&tool==='template'&&templateStart){templatePreview=tracePoint(world(e,canvasSize()));draw();return}
 if(!drag||drag.pointer!==e.pointerId)return;
 const sx=e.clientX-drag.screenFrom.x,sy=e.clientY-drag.screenFrom.y;
 if(drag.kind==='pan'){panX=drag.startPan.x+sx;panY=drag.startPan.y+sy;draw();return}
 if(drag.kind==='group-move'||drag.kind==='group-resize'){
  if(!drag.moved&&Math.hypot(sx,sy)<3)return;
  const other=current.walls.filter(w=>w.groupId!==drag.id),dx=sx/scale,dy=sy/scale;
  let lines,guide=null,point;
  if(drag.kind==='group-move'){const d=groupTranslation(drag.original,dx,dy,other,joinRadius());guide=d.guide;point=(x,y)=>({x:x+d.x,y:y+d.y});lines=transformGroup(drag.original,point);}
  else {if(drag.bounds.width<.01||drag.bounds.height<.01)return;lines=groupResize(drag.original,drag.bounds,drag.handle,dx,dy,['square','circle'].includes(drag.original[0].groupKind))}
  if(!point){const a=drag.bounds,b=groupBounds(lines);point=(x,y)=>({x:b.left+(x-a.left)*b.width/a.width,y:b.top+(y-a.top)*b.height/a.height})}
  if(!(drag.kind==='group-move'&&isFullGroup(drag.id))&&!groupGeometryValid(lines,other)){drag.blocked=true;status('Límite: no se pueden solapar dos huecos ni reducir un hueco que ya existe.',true);return}
  drag.blocked=false;
  if(!drag.moved){snapshot();drag.moved=true}
  joinGuide=guide;moveGroupContents(drag.contents,point);assignGroupGeometry(lines);draw();return
 }
 if(drag.kind==='element'){
  const o=elements(current).find(x=>x.id===drag.id);if(!o)return;
  if(!drag.moved&&Math.hypot(sx,sy)<3)return;
  if(!drag.moved){snapshot();drag.moved=true}
  const next={...o,x:snap(drag.original.x+sx/scale),y:snap(drag.original.y+sy/scale)};
  const hanging=isWallDecor(o.type),fitted=(hanging||snapEnabled)&&furnitureFit(next,current.walls,current.openings,hanging?.7:joinRadius(),hanging);if(hanging&&!fitted)return;o.x=fitted?fitted.x:next.x;o.y=fitted?fitted.y:next.y;if(hanging&&fitted)o.angle=fitted.angle;joinGuide=fitted?.guide||null;draw();return
 }
 if(drag.kind==='opening'){
  const o=current.openings.find(x=>x.id===drag.id),w=o&&current.walls.find(x=>x.id===o.wallId);
  if(!w)return;
  if(!drag.moved&&Math.hypot(sx,sy)<2)return;
  // Move is explicit free positioning. The original drawing and magnetic
  // jamb fitting are still available through Encajar hueco / placement tools.
  if(drag.manual){
   const next=manualOpeningTarget(current,drag.original,drag.host,sx,sy);
   if(!next||next.wallId===o.wallId&&Math.abs(next.t-o.t)<1e-8)return;
   if(!drag.moved){snapshot();drag.moved=true}
   Object.assign(o,next);joinGuide=null;draw();return;
  }
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),base={...o,width:drag.originalWidth},t=openingDragT(base,w,drag.originalT,sx,sy);
  const raw={x:w.x1+(w.x2-w.x1)*drag.originalT+sx/scale,y:w.y1+(w.y2-w.y1)*drag.originalT+sy/scale};
  const physical=snapEnabled&&openingPhysicalFit(current,base,raw,joinRadius());
  if(physical){if(!drag.moved){snapshot();drag.moved=true}drag.gapFit=physical;joinGuide=physical.guide;draw();return}
  drag.gapFit=null;
  const fit=snapEnabled&&openingGapFit(current,{...base,t},openingCenter({...base,t},w),drag.refs,joinRadius()),next=fit?fit.next:{...base,t};
  if(!fits(next,len))return;
  if(next.t===o.t&&next.width===o.width){drag.gapFit=fit||null;joinGuide=fit?.guide||null;draw();return;}
  if(!drag.moved){snapshot();drag.moved=true}
  drag.gapFit=fit||null;joinGuide=fit?.guide||null;Object.assign(o,{t:next.t,width:next.width});draw();return;
 }
 const w=current.walls.find(x=>x.id===drag.id);if(!w)return;
 const dx=sx/scale,dy=sy/scale,a=drag.original;
 if(drag.originalGroup){
  if(!drag.moved&&Math.hypot(sx,sy)<3)return;
  const external=current.walls.filter(z=>z.groupId!==a.groupId);
  let next={...a};
  if(drag.kind==='move'){
   const q=snapEnabled&&joinTranslation(a,dx,dy,external,joinRadius()),x=q?q.x:snap(dx),y=q?q.y:snap(dy);
   next={...next,x1:a.x1+x,y1:a.y1+y,x2:a.x2+x,y2:a.y2+y};joinGuide=q?.guide||null;
  }else{
   const k=drag.kind==='start'?1:2,p={x:a['x'+k]+dx,y:a['y'+k]+dy},anchor={x:a['x'+(3-k)],y:a['y'+(3-k)]};
   const q=snapEnabled&&joinPoint(p,external,null,joinRadius(),anchor);
   next['x'+k]=q?q.x:snap(p.x);next['y'+k]=q?q.y:snap(p.y);joinGuide=q||null;
  }
  const lines=connectedGroupEdit(drag.originalGroup,next);
  if(!groupGeometryValid(lines,external))return status('Este ajuste rompería un tramo o no dejaría espacio para un hueco.',true);
  if(!drag.moved){snapshot();drag.moved=true}
  assignGroupGeometry(lines);draw();return
 }
 if(!drag.moved){
  if(Math.hypot(dx,dy)*scale<2)return;
  snapshot();
  drag.moved=true;
 }
 if(drag.kind==='move'){
  const joined=snapEnabled&&joinTranslation(a,dx,dy,current.walls,joinRadius());
  const x=joined?joined.x:snap(dx),y=joined?joined.y:snap(dy);joinGuide=joined?.guide||null;
  const next={x1:a.x1+x,y1:a.y1+y,x2:a.x2+x,y2:a.y2+y};
  if(!groupGeometryValid([{...w,...next}],current.walls.filter(z=>z.id!==w.id)))return;
  independentGroupShape(w,{...w,...next});Object.assign(w,next);
 }else{
  const k=drag.kind==='start'?1:2;
  const raw={x:a['x'+k]+dx,y:a['y'+k]+dy};
  const {x,y}=magnet(w,k,raw.x,raw.y);
  joinGuide=snapEnabled?joinPoint(raw,current.walls,w,joinRadius(),{x:w['x'+(3-k)],y:w['y'+(3-k)]}):null;
  if(Math.hypot(x-w['x'+(3-k)],y-w['y'+(3-k)])<.05)return;
  if(!wallFits(w,Math.hypot(x-w['x'+(3-k)],y-w['y'+(3-k)])))return;
  const next={...w,['x'+k]:x,['y'+k]:y};if(!groupGeometryValid([next],current.walls.filter(z=>z.id!==w.id)))return;independentGroupShape(w,next);Object.assign(w,next);
 }
 draw();
}
function onUp(e){
 if(toolTap?.id===e.pointerId){const tap=toolTap;toolTap=null;if(e.type!=='pointercancel'&&!pinch&&tap.tool===tool&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=10)onDown(e,true);return}
 if(!drag||drag.pointer!==e.pointerId)return;
 const {kind,moved,blocked,gapFit,id}=drag;drag=null;joinGuide=null;if(kind==='opening'&&moved&&gapFit){const o=current.openings.find(z=>z.id===id);if(o){commitOpeningGap(current,o,gapFit);renderScanReview()}}renderSelection();draw();if(kind==='opening'&&moved&&gapFit)return status('Hueco encajado · '+fmt(gapFit.next.width)+' m. Pulsa Guardar.');
 if(kind==='pan')return status('Vista desplazada. Las piezas no han cambiado.');
 if((kind==='group-move'||kind==='group-resize')&&blocked)return status('Se conserva la última posición válida para proteger muros y huecos.',true);
 if(kind==='group-move'||kind==='group-resize')return status(moved?(groupedWalls(selected?.id).some(w=>sharedWallAt(w))?'Muro compartido · se mide una sola vez. Toca fuera para fijar.':'Conjunto actualizado. Toca fuera para dejarlo colocado.'):'Arrastra el conjunto o una esquina para cambiar su tamaño.');
 status(moved?'Elemento actualizado. Pulsa Guardar para conservarlo.':'Pieza seleccionada. Arrastra para mover o ajustar.');
}














function applyElement(){
 const o=elements(current).find(x=>x.id===selected?.id);if(!o)return;
 const next={...o,name:$('#pcElementName',root).value.trim(),width:readMeasure('pcObjectWidth'),depth:readMeasure('pcObjectDepth'),height:elementInfo(o)[6]?0:readMeasure('pcObjectHeight'),angle:readMeasure('pcObjectAngle'),x:readMeasure('pcObjectX'),y:readMeasure('pcObjectY')};
 if(!validElement(next))return inspectorStatus('Completa las dimensiones, coordenadas y giro con valores válidos.',true);
 next.angle%=360;snapshot();Object.assign(o,next);renderSelection();draw();inspectorStatus('Medidas exactas aplicadas. Pulsa Guardar.');
}
function removeWalls(ids){
 const remaining=current.walls.filter(w=>!ids.has(w.id)),before=current.walls;
 current.openings=current.openings.flatMap(o=>{
  if(!ids.has(o.wallId))return [o];
  const w=before.find(w=>w.id===o.wallId);
  if(!w)return [];
  for(const z of remaining){
   if(!collinearOverlap(w,z))continue;
   const projected=openingProjection(o,w,z),len=Math.hypot(z.x2-z.x1,z.y2-z.y1);
   if(Math.min(projected.t,1-projected.t)*len+1e-7>=o.width/2&&(o.height||2.1)+(o.sill||0)<=(z.height||2.5)+1e-7&&!openingCollision(projected,remaining,current.openings))return [projected];
  }
  return [];
 });
 current.walls=remaining;
}
function removeSelected(){
 if(!selected)return;
 if(selected.kind==='group'&&!confirm('¿Eliminar este conjunto y sus elementos agrupados? Se conservan las paredes y los huecos que comparta con otras figuras. Puedes deshacerlo.'))return;
 if(selected.kind==='wall'&&current.openings.some(o=>o.wallId===selected.id)&&!confirm('¿Eliminar este muro? Se conservan los huecos que tengan otra pared compartida.'))return;
 const removedWall=selected.kind==='wall'&&current.walls.find(w=>w.id===selected.id);
 pending=null;if(tool!=='delete')setTool('select');snapshot();
 if(selected.kind==='group'){removeWalls(new Set(groupedWalls(selected.id).map(w=>w.id)));current.elements=elements(current).filter(o=>o.groupId!==selected.id);if(current.fullGroupId===selected.id)delete current.fullGroupId}
 else if(selected.kind==='wall')removeWalls(new Set([selected.id]))
 else if(selected.kind==='opening')current.openings=current.openings.filter(o=>o.id!==selected.id);
 else if(selected.kind==='element')current.elements=elements(current).filter(o=>o.id!==selected.id);
 const shared=removedWall&&current.walls.some(w=>collinearOverlap(removedWall,w));
 const message=shared?'Tramo eliminado; queda otro tramo superpuesto.':removedWall?'Tramo eliminado.':'Elemento eliminado.';
 selected=null;renderSelection();draw();status(message+(tool==='delete'?' Borrado activo: toca otro o pulsa Borrar para desactivar.':' Pulsa Guardar.'));
}
function duplicateElement(){
 const o=elements(current).find(x=>x.id===selected?.id);if(!o)return;
 const next={...o,id:uid(),x:snap(o.x+Math.max(.2,o.width*.25)),y:snap(o.y+Math.max(.2,o.depth*.25))};
 snapshot();current.elements.push(next);setTool('select');selectElement('element',next.id);status('Copia creada. Arrástrala o ajusta su posición.');
}
function applyWall(){
 const w=current.walls.find(x=>x.id===selected?.id);if(!w)return;
 const length=readMeasure('pcLength'),thickness=readMeasure('pcSelectedThickness'),degrees=readMeasure('pcAngle'),x1=readMeasure('pcX1'),y1=readMeasure('pcY1'),height=readMeasure('pcWallHeight'),angle=degrees*Math.PI/180;
 if(![length,thickness,degrees,x1,y1,height].every(Number.isFinite)||length<.05||thickness<.05||thickness>1||height<=0||degrees<0||degrees>360)return inspectorStatus('Completa todas las medidas con valores válidos.',true);
 if(!wallFits(w,length,height))return inspectorStatus('El muro no puede reducirse: alguna puerta o ventana dejaría de caber.',true);
 const next={...w,name:$('#pcElementName',root).value.trim(),height,x1,y1,x2:x1+Math.cos(angle)*length,y2:y1+Math.sin(angle)*length,thickness};
 if(linkedWallEdit(w)){const lines=connectedGroupEdit(groupedWalls(w.groupId),next);if(!groupGeometryValid(lines,current.walls.filter(z=>z.groupId!==w.groupId)))return inspectorStatus('El ajuste afecta a otro tramo o hueco del conjunto.',true);snapshot();assignGroupGeometry(lines)}
 else{if(!groupGeometryValid([next],current.walls.filter(z=>z.id!==w.id)))return inspectorStatus('El ajuste haría coincidir dos huecos.',true);snapshot();independentGroupShape(w,next);Object.assign(w,{...next,groupKind:w.groupKind,groupName:w.groupName})}
 renderSelection();draw();inspectorStatus('Medidas exactas aplicadas. Pulsa Guardar.')
}
function applyOpening(){
 const o=current.openings.find(x=>x.id===selected?.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w)return;
 const len=Math.hypot(w.x2-w.x1,w.y2-w.y1),door=o.type==='door';
 const next={...o,name:$('#pcElementName',root).value.trim(),width:readMeasure('pcOpeningSelectedWidth'),height:readMeasure('pcOH'),sill:door?0:readMeasure('pcSill'),t:readMeasure('pcOpeningOffset')/len,right:$('#pcHinge',root)?.selectedIndex===1,outside:$('#pcSide',root)?.selectedIndex===1};
 if(door){const angle=readMeasure('pcDoorAngle');if(!Number.isFinite(angle)||angle<0||angle>180)return inspectorStatus('Elige un ángulo de apertura entre 0° y 180°.',true);next.swingAngle=angle;next.doorMode=$('#pcDoorMode',root)?.value==='sliding'?'sliding':'swing'}
 if(![next.width,next.height,next.sill,next.t].every(Number.isFinite)||!fits(next,len)||next.height<=0||next.sill<0||next.sill+next.height>(w.height||2.5)+1e-7)return inspectorStatus('El hueco no cabe. Revisa la anchura, la altura, el alféizar y el eje.',true);
 snapshot();Object.assign(o,next);renderSelection();draw();inspectorStatus('Medidas aplicadas. Pulsa Guardar.');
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
   coords.forEach(([x1,y1,x2,y2])=>{const wall={id:uid(),kind:'wall',x1,y1,x2,y2,thickness,height:defaultWallHeight()};current.walls.push(wall);lastWall=wall;selected={kind:'wall',id:wall.id};created++});
   x=0;y=0;heading=-90;
  }else if(command.type==='segment'){
   if(!(command.length>0)){skipped++;continue}
   const angle=(command.angle===null?heading:command.angle)*Math.PI/180;
   const wall={id:uid(),kind:command.kind,x1:x,y1:y,x2:x+Math.cos(angle)*command.length,y2:y+Math.sin(angle)*command.length,thickness:num($('#pcThickness',root)?.value,.15),height:defaultWallHeight()};
   current.walls.push(wall);lastWall=wall;selected={kind:'wall',id:wall.id};x=wall.x2;y=wall.y2;heading=command.angle===null?heading:command.angle;created++;
  }else if(command.type==='opening'){
   if(!lastWall){skipped++;continue}
   const length=Math.hypot(lastWall.x2-lastWall.x1,lastWall.y2-lastWall.y1),width=command.width;
   if(!(width>0&&width<=length)){skipped++;continue}
   const offset=command.offset===null?length/2:command.offset;
   const type=openingType(command.kind),door=type==='door',height=num($(door?'#pcDefaultDoorHeight':'#pcDefaultWindowHeight',root)?.value,door?2.1:1.2),sill=door?0:num($('#pcDefaultSill',root)?.value,.9),opening={id:uid(),type,wallId:lastWall.id,t:offset/length,width,height,sill,...(door?{swingAngle:90}:{})};
   if(!fits(opening,length)||height<=0||sill<0||height+sill>(lastWall.height||2.5)+1e-7){skipped++;continue}current.openings.push(opening);selected={kind:'opening',id:opening.id};created++;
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
function storedPlanRecords(id){
 try{const x=JSON.parse(localStorage.getItem(STORE+id)||'[]');return Array.isArray(x)?x:null}catch{return null}
}
function storedPlans(id){const all=storedPlanRecords(id);return all&&all.filter(validPlan)}
function savedRows(list,overview=false){
 return list.length?list.map(p=>'<div class="plan-creator-saved-item"><span><strong>'+safe(p.name||'Plano sin título')+'</strong><small>'+p.walls.length+' muros · '+p.openings.length+' huecos'+(p.scanReview?.pending?' · Pendiente de revisión':'')+'</small></span><button type="button" class="small-button" '+(overview?'data-pc-list-open':'data-pc-open')+'="'+safe(p.id)+'">Abrir</button><button type="button" class="small-button pc-delete-plan" '+(overview?'data-pc-list-delete':'data-pc-delete')+'="'+safe(p.id)+'">Eliminar copia</button></div>').join(''):'<p class="field-help">Todavía no hay planos editables guardados.</p>';
}
function renderSavedOverview(){
 const el=$('#pcSavedOverview');if(!el)return;
 const id=window.LQDDPlanCreatorProjectId?.(),list=id&&storedPlans(id);
 el.innerHTML=list?savedRows(list,true):'<p class="field-help">No se pudo leer el almacenamiento de planos.</p>';
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.pcListOpen)openSavedPlan(b.dataset.pcListOpen);
  if(b.dataset.pcListDelete)deleteSavedPlan(id,b.dataset.pcListDelete);
 };
}
window.LQDDRenderSavedPlans=renderSavedOverview;
function renderSaved(){
 const el=root&&$('#pcSaved',root);if(el)el.innerHTML=savedRows(plans);
 renderSavedOverview();
}
function openSavedPlan(id){
 const target=$('#planCreatorPanel');if(!target)return false;
 target.open=true;mount();const next=plans.find(p=>p.id===id);if(!next||!root)return false;
 if(current.id!==id){if(!keepBeforeSwitch())return false;current=structuredCopy(next);roomOverlay=false;selected=null;undoStack=[];redoStack=[];pickFilter='all';render();fitPlan()}
 closeEditorDrawer();
 if(window.matchMedia?.('(max-width: 720px)').matches&&!root.classList.contains('pc-expanded'))setEditorExpanded(true);
 else if(!root.classList.contains('pc-expanded'))target.scrollIntoView({block:'start'});
 return true;
}
async function deleteSavedPlan(id,planId){
 const existing=storedPlanRecords(id);if(!existing)return false;
 const item=existing.find(p=>validPlan(p)&&p.id===planId);if(!item)return false;
 const active=projectId===id&&current?.id===planId;
 const extra=active&&JSON.stringify(item)!==JSON.stringify(current)?' También se perderán los cambios pendientes de este plano.':'';
 const next=existing.filter(p=>!validPlan(p)||p.id!==planId);
 const source=item.background?.source||'',pageKey=s=>String(s||'').split('|lectura-vectorial-')[0],isImported=source.startsWith('lqdd-plan-editor-v4:');
 const shared=isImported&&[...next,...(!active&&projectId===id&&current?[current]:[])].some(p=>validPlan(p)&&p.id!==planId&&pageKey(p.background?.source)===pageKey(source));
 if(!confirm('¿Eliminar la copia editable «'+(item.name||'Plano sin título')+'»?'+extra+(isImported?' El documento original se conserva.':'')+' Se borrarán sus mediciones y cálculos vinculados; los demás planos y trabajos se conservan.'))return false;
 try{localStorage.setItem(STORE+id,JSON.stringify(next))}catch{if(root)status('No se pudo eliminar el plano.',true);else alert('No se pudo eliminar el plano.');return false}
 if(window.LQDDDeletePlanMeasurements&&!window.LQDDDeletePlanMeasurements(id,planId)){
  try{localStorage.setItem(STORE+id,JSON.stringify(existing))}catch{alert('No se pudo restaurar la lista de planos. Comprueba el almacenamiento.')}
  return false;
 }
 window.LQDDPlanSavedInProject?.(id);
 // Remove only the draft belonging to this copy; leave other drawings and shared source files untouched.
 try{const rec=JSON.parse(localStorage.getItem(DRAFT_STORE+id)||'null');if(rec?.id===planId)localStorage.removeItem(DRAFT_STORE+id)}catch{}
 if(projectId===id){
  plans=next.filter(validPlan);
  if(active){
   selected=null;pending=null;drag=null;undoStack=[];redoStack=[];pickFilter='all';roomOverlay=false;lastCheckpoint='';
   const oldRoot=root,editor=oldRoot?.closest('details');
   root=null;current=null;projectId='';referenceOnly=false;underlay?.close?.();underlay=null;underlayId='';rasterWallCache=null;
   if(oldRoot?.isConnected){oldRoot.classList.remove('pc-expanded');oldRoot.replaceChildren();if(editor)editor.open=false;$('#pcSavedOverview')?.scrollIntoView?.({block:'start'})}
  }
 }
 if(root&&projectId===id)renderSaved();else renderSavedOverview();
 let removed=true;
 try{if(isImported)removed=await window.LQDDCloseEditableSource?.(source,!shared)!==false}catch{removed=false}
 if(!removed)alert('La copia se ha eliminado. No se pudo cerrar el visor del original, que se conserva.');
 return true;
}
const drawingDefaults={pcThickness:.15,pcDefaultHeight:2.5,pcDoorWidth:.82,pcDefaultDoorHeight:2.1,pcOpeningWidth:1.2,pcDefaultWindowHeight:1.2,pcDefaultSill:.9};
function loadDrawingSettings(){
 const settings=current.drawingSettings||{};
 for(const [id,value] of Object.entries(drawingDefaults)){const el=$('#'+id,root);if(el)el.value=settings[id]??value}
 snapEnabled=settings.snapEnabled!==false;snapStep=[.01,.05,.1,.25,.5,1].includes(settings.snapStep)?settings.snapStep:.1;
 $('#pcSnap',root).checked=snapEnabled;$('#pcSmartSnap',root).checked=snapEnabled;$('#pcSnapStep',root).value=String(snapStep).replace(/^0(?=\.)/,'');
}
// La superficie de trabajo permanece visible. Los controles secundarios se abren a demanda.
let designProposals=[],designSignature='';
function designerRooms(){return window.LQDDPlanDesigner?.identify(current,enclosures(current.walls).filter(r=>r.area>=1))||[]}
function roomsWithoutAccess(rooms,plan){
 return rooms.filter(r=>!plan.openings.some(o=>{
  if(o.type!=='door')return false;
  const w=plan.walls.find(w=>w.id===o.wallId);if(!w)return false;
  const p={x:w.x1+(w.x2-w.x1)*o.t,y:w.y1+(w.y2-w.y1)*o.t};
  return r.points.some((a,i)=>{const b=r.points[(i+1)%r.points.length];return distPointSegment(p,{x1:a.x,y1:a.y,x2:b.x,y2:b.y}).d<.035});
 }));
}
function designerKey(){return JSON.stringify([current.id,current.walls,current.openings,elements(current),current.roomUses,current.roomUseOverrides,current.roomNames,current.sourceRoomLabels])}
function renderDesigner(){
 const p=$('[data-pc-panel="design"]',root),api=window.LQDDPlanDesigner;if(!p||!api)return;
 if(designSignature!==designerKey())designProposals=[];
 const rooms=designerRooms();
 if(!rooms.length){p.innerHTML='<p class="field-help">Cierra los contornos de los muros y tabiques para detectar las estancias. Si hay huecos del reconocimiento pendientes, confírmalos primero.</p>';return}
 const options=r=>Object.entries(api.kinds).map(([k,v])=>'<option value="'+k+'" '+(r.type===k?'selected':'')+'>'+safe(v[0])+'</option>').join('');
 const inaccessible=roomsWithoutAccess(rooms,current);
 p.innerHTML=(inaccessible.length?'<p class="pc-design-warning">'+inaccessible.length+' estancia(s) sin puerta dibujada. Añade los accesos para comprobar la circulación; las propuestas no crean huecos automáticamente.</p>':'')+'<p class="field-help">'+rooms.length+' estancias detectadas. Los nombres del texto del PDF y del mobiliario son pistas; las demás son sugerencias por geometría. Confirma o cambia el uso antes de amueblar.</p><div class="pc-design-rooms">'+rooms.map(r=>'<div class="pc-design-room"><span class="pc-design-color" style="background:'+api.kinds[r.type][1]+'"></span><div><label>Nombre<input data-pc-design-name="'+safe(r.key)+'" maxlength="60" value="'+safe(r.name)+'"></label><label>Uso<select data-pc-design-type="'+safe(r.key)+'">'+options(r)+'</select></label><small>'+fmt(r.area)+' m² entre ejes · '+safe(r.source)+'</small></div></div>').join('')+'</div><button type="button" class="primary-button pc-design-generate" data-pc-design-generate>Generar 4 modelos amueblados</button><button type="button" class="small-button" data-pc-design-colors>'+ (current.designColors?'Ocultar colores':'Mostrar colores del plano')+'</button><p class="field-help">No se mueven muros ni instalaciones. Se respetan los huecos conocidos y el tamaño de las piezas; verifica los pasos y la posición real de agua y electricidad.</p><div id="pcDesignResults" class="pc-design-results"></div>';
 const results=$('#pcDesignResults',root);
 if(!designProposals.length)return;
 results.innerHTML=designProposals.map(a=>'<article class="pc-design-card"><strong>'+safe(a.name)+'</strong><small>'+safe(a.info)+'</small><canvas data-design-preview="'+a.id+'" aria-label="Vista de la distribución '+safe(a.name)+'"></canvas><span>'+a.items.length+' muebles nuevos · '+a.unplaced.length+' que no caben</span>'+(a.unplaced.length?'<small>'+safe(a.unplaced.slice(0,4).map(x=>elementCatalog[x.type]?.[0]+' ('+x.room+')').join(' · '))+(a.unplaced.length>4?' y otros':'')+'</small>':'')+'<div><button type="button" class="primary-button" data-pc-design-copy="'+a.id+'" '+(!a.items.length?'disabled':'')+'>Guardar como copia</button><button type="button" class="small-button" data-pc-design-apply="'+a.id+'" '+(!a.items.length?'disabled':'')+'>Usar aquí</button></div></article>').join('');
 for(const a of designProposals){
  const canvas=$('[data-design-preview="'+a.id+'"]',root);
  const plan={...current,modelCutaway:true,designColors:true,layers:{...current.layers,objects:true},elements:[...elements(current).filter(o=>!o.designerGenerated),...a.items.map((o,i)=>({...o,id:"design-preview-"+a.id+"-"+i}))]};
  if(canvas?.getBoundingClientRect().width)drawModel(canvas,{plan,preview:true,detail:false,studio:true,yaw:45,pitch:52});else paintDesignPreview(canvas,a);
 }
}
function paintDesignPreview(canvas,proposal){
 if(!canvas)return;canvas.width=560;canvas.height=360;const c=canvas.getContext('2d'),b=groupBounds(current.walls);if(!b)return;
 const z=Math.min(510/Math.max(.1,b.width),312/Math.max(.1,b.height)),X=x=>280+(x-b.x)*z,Y=y=>180+(y-b.y)*z;
 const polygon=(points,fill)=>{c.fillStyle=fill;c.beginPath();points.forEach((p,i)=>i?c.lineTo(X(p.x),Y(p.y)):c.moveTo(X(p.x),Y(p.y)));c.closePath();c.fill()};
 c.fillStyle='#f9fafb';c.fillRect(0,0,560,360);const api=window.LQDDPlanDesigner;
 for(const r of proposal.rooms)polygon(r.points,api.kinds[r.type][1]);
 const physical=physicalPlan(current);
 for(const w of physical.walls){c.strokeStyle='#25384b';c.lineWidth=Math.max(2,(w.thickness||.15)*z);c.beginPath();c.moveTo(X(w.x1),Y(w.y1));c.lineTo(X(w.x2),Y(w.y2));c.stroke()}
 for(const o of physical.openings){const w=physical.walls.find(w=>w.id===o.wallId);if(!w)continue;const l=Math.hypot(w.x2-w.x1,w.y2-w.y1)||1,ux=(w.x2-w.x1)/l,uy=(w.y2-w.y1)/l,x=w.x1+(w.x2-w.x1)*o.t,y=w.y1+(w.y2-w.y1)*o.t;c.strokeStyle=o.type==='window'?'#0284c7':'#f9fafb';c.lineWidth=Math.max(2,(w.thickness||.15)*z+1);c.beginPath();c.moveTo(X(x-ux*o.width/2),Y(y-uy*o.width/2));c.lineTo(X(x+ux*o.width/2),Y(y+uy*o.width/2));c.stroke()}
 const visible=[...elements(current).filter(o=>!o.designerGenerated&&!elementInfo(o)[6]),...proposal.items];
 for(const o of visible){const pts=api.getCorners(o);polygon(pts,elementInfo(o)[5]);c.strokeStyle='#435565';c.lineWidth=1.2;c.stroke();if(o.width*z>45&&o.depth*z>24){c.fillStyle='#10283b';c.font='11px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(elementName(o).split(' / ')[0],X(o.x),Y(o.y),Math.max(o.width,o.depth)*z-3)}}
 for(const r of proposal.rooms){const p=roomCenter(r.points);if(!api.inside(p,r.points))continue;c.fillStyle='#163246';c.font='bold 11px sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#fff';c.lineWidth=3;c.strokeText(r.name,X(p.x),Y(p.y));c.fillText(r.name,X(p.x),Y(p.y))}
}
function generateDesigner(){
 if(!ensureCalibrated())return;
 if(pending)finishPiece();const api=window.LQDDPlanDesigner,rooms=designerRooms();if(!api||!rooms.length)return status('Cierra al menos una estancia.',true);
 if(current.scanReview?.pending)return status('Revisa primero el reconocimiento de muros y huecos. Abre Revisar, confirma las medidas y vuelve al Diseñador.',true);
 if(rooms.length>35||current.walls.length>1000)return status('Este plano es demasiado grande para calcularlo en el móvil. Divide el trabajo por zonas.',true);
 if(rooms.some(r=>!r.confirmed)&&!confirm('Hay estancias cuyo uso solo es una sugerencia. ¿Generar propuestas con esas sugerencias? Puedes corregir los nombres y los usos antes de aplicar.'))return;
 const button=$('[data-pc-design-generate]',root),signature=designerKey(),plan=structuredCopy(physicalPlan(current));button.disabled=true;button.textContent='Calculando…';
 setTimeout(()=>{if(!root?.isConnected)return;if(signature!==designerKey()){renderDesigner();return}try{designProposals=api.generate(plan,rooms,elementCatalog);designSignature=signature;renderDesigner();status('Cuatro modelos amueblados calculados. Elige el que más te guste.')}catch{button.disabled=false;button.textContent='Generar 4 modelos amueblados';status('No se pudieron calcular las propuestas. Revisa las estancias.',true)}},20);
}
function applyRoomTheme(plan,rooms,themeId){
 const theme=window.LQDDPlanDesigner?.themes?.[themeId];if(!theme)return;
 const chosen=new Set(rooms.map(r=>r.key)),all=enclosures(plan.walls),wallPieces=realisticWallPieces(modelGeometry(plan).boxes,all,plan);
 plan.roomThemes??={};plan.roomFinishes??={};plan.wallDecorFaces??={};
 for(const room of rooms){
  if(!chosen.has(room.key)||!all.some(r=>r.key===room.key))continue;
  const wet=['kitchen','bathroom','laundry'].includes(room.type),faces=wallPieces.flatMap(box=>Object.values(box.wallFaces||{}).filter(f=>f.roomKey===room.key).map(f=>({...f,length:Math.hypot(box.b.x-box.a.x,box.b.y-box.a.y)})));
  const lengths=new Map();for(const f of faces)lengths.set(f.wallId,(lengths.get(f.wallId)||0)+f.length);
  const accent=[...lengths].sort((a,b)=>b[1]-a[1])[0]?.[0];
  plan.roomThemes[room.key]=themeId;plan.roomFinishes[room.key]=room.type==='terrace'?'deck':wet?theme.wet:theme.floor;
  for(const f of faces)plan.wallDecorFaces[f.key]={color:f.wallId===accent?theme.accentColor:theme.wall,material:wet?'largeTile':f.wallId===accent?theme.accent:'matte'};
 }
}
function createMetricRoom(input){
 const api=window.LQDDPlanDesigner,spec=api.rectangularRoomSpec(input),type=api.kinds[input.type]?input.type:'other';
 const plan=fresh(String(input.name||api.kinds[type][0]).trim().slice(0,70)||'Estancia');
 plan.walls=spec.walls.map(w=>({...w,id:uid()}));plan.openings=spec.openings.map(o=>({...o,id:uid(),wallId:plan.walls[spec.walls.findIndex(w=>w.id===o.wallId)].id}));
 const r=enclosures(plan.walls)[0],inner=r&&roomInterior(r,plan.walls);if(!inner||Math.abs(inner.area-spec.area)>.001)throw Error('No se pudo comprobar la superficie interior. Revisa las medidas.');
 plan.floorInside=true;plan.roomNames={[r.key]:plan.name};plan.roomUses={[r.key]:type};plan.roomUseOverrides={[r.key]:type};plan.layers={objects:true};
 plan.drawingSettings={pcThickness:spec.walls[0].thickness,pcDefaultHeight:input.height};plan.roomFurnishStyles={[r.key]:'comfort','':'comfort'};
 let omitted=[];
 if(input.furnish&&type!=='other'&&type!=='hall'){
  const rooms=api.identify(plan,[r]),catalog={...elementCatalog};
  // Keep the automatically fitted wardrobe below the actual ceiling.
  for(const key of ['wardrobe','wardrobeWhite','bookcase'])if(catalog[key]&&catalog[key][4]>spec.height-.05){catalog[key]=[...catalog[key]];catalog[key][4]=Math.floor((spec.height-.05)*100)/100}
  const proposal=api.furnish(physicalPlan(plan),rooms,catalog,'comfort',r.key,input.theme);
  if(proposal){plan.elements=proposal.items.map(o=>({...o,id:uid(),designTheme:input.theme||''}));omitted=proposal.unplaced}
 }
 if(input.theme&&api.themes[input.theme]){applyRoomTheme(plan,[{...r,type}],input.theme);plan.roomThemes['']=input.theme}
 return {plan,area:inner.area,omitted};
}
function roomBuilderPanel(){
 const api=window.LQDDPlanDesigner;if(!api?.themes)return '<p>Actualiza la aplicación para utilizar el creador de estancias.</p>';
 const sides='<option value="">Sin hueco</option><option value="front">Enfrente</option><option value="right">Derecha</option><option value="back">Atrás</option><option value="left">Izquierda</option>';
 const measurement=(id,label,placeholder)=>'<label>'+label+' (m)<input id="'+id+'" type="number" step=".01" min=".05" inputmode="decimal" placeholder="'+placeholder+'"></label>';
 const opening=(key,label,width,h,sill)=>'<details class="pc-room-opening"><summary>'+label+'</summary><label>Pared<select id="pcRoom'+key+'Side">'+sides+'</select></label><div class="pc-room-measures"><label>Ancho (m)<input id="pcRoom'+key+'Width" type="number" step=".01" value="'+width+'"></label><label>Alto (m)<input id="pcRoom'+key+'Height" type="number" step=".01" value="'+h+'"></label><label>Centro del hueco desde esquina inicial (m)<input id="pcRoom'+key+'Offset" type="number" step=".01" placeholder="Centrado"></label>'+(sill!==null?'<label>Alféizar (m)<input id="pcRoom'+key+'Sill" type="number" step=".01" value="'+sill+'"></label>':'')+'</div></details>';
 return '<section class="pc-room-builder"><label>Nombre de la estancia<input id="pcRoomBuildName" placeholder="Mi dormitorio" maxlength="70"></label><label>Uso<select id="pcRoomBuildType">'+Object.entries(api.kinds).map(([k,v])=>'<option value="'+k+'" '+(k==='bedroom'?'selected':'')+'>'+safe(v[0])+'</option>').join('')+'</select></label><label>Dicta o escribe las medidas<textarea id="pcRoomBuildText" rows="3" placeholder="Tres con cincuenta por dos con cincuenta por dos"></textarea></label><div class="pc-menu-pair"><button type="button" class="small-button" data-pc-room-voice>🎙 Dictar</button><button type="button" class="small-button" data-pc-room-parse>Leer medidas</button></div><p class="field-help">Ancho × fondo × altura. Ej.: 3,50 por 2,50 por 2. También puedes dictar cada pared.</p><p id="pcRoomParseStatus" role="status"></p><div class="pc-room-measures">'+measurement('pcRoomRight','Derecha','2,50')+measurement('pcRoomFront','Enfrente','3,50')+measurement('pcRoomLeft','Izquierda','2,50')+measurement('pcRoomBack','Atrás','3,50')+measurement('pcRoomHeight','Altura','2,50')+'</div><small class="field-help">El grosor se ajusta después al seleccionar el muro o conjunto. Huecos opcionales; mide el centro desde la esquina siguiendo el sentido enfrente → derecha → atrás → izquierda.</small>'+opening('Door','Puerta',.82,2.1,null)+opening('Window','Ventana',1.2,1.1,.9)+'<label>Estilo<select id="pcRoomBuildTheme"><option value="">Sin decoración automática</option>'+Object.entries(api.themes).map(([k,t])=>'<option value="'+k+'" '+(k==='modern'?'selected':'')+'>'+safe(t.name)+'</option>').join('')+'</select></label><label class="pc-snap-toggle"><input id="pcRoomBuildFurnish" type="checkbox" checked> Amueblar automáticamente</label><p class="field-help">Se crea un plano independiente y editable. Puedes añadir más huecos, materiales y muebles después.</p><button type="button" class="primary-button" data-pc-room-create>Crear estancia y ver 3D</button><p id="pcRoomBuildStatus" role="status"></p></section>';
}
function roomBuildMessage(t,error=false){const n=$('#pcRoomBuildStatus',root);if(n){n.textContent=t;n.style.color=error?'#ff9b86':''}}
function readRoomBuildText(onlyMissing=false){
 const api=window.LQDDPlanDesigner,v=api.parseRoomDimensions($('#pcRoomBuildText',root).value),fields={right:'Right',front:'Front',left:'Left',back:'Back',height:'Height'};
 for(const [k,id] of Object.entries(fields)){const field=$('#pcRoom'+id,root);if(Number.isFinite(v[k])&&(!onlyMissing||!field.value.trim()))field.value=v[k]}
 const message=Object.keys(v).length?'Medidas leídas: '+Object.keys(v).length+' de 5. Confirma los campos.':'No se encontraron medidas claras. Prueba «3,50 por 2,50 por 2».',status=$('#pcRoomParseStatus',root);
 if(status){status.textContent=message;status.style.color=Object.keys(v).length?'#76edc7':'#ff9b86'}
 return v;
}
function startRoomVoice(button){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech)return roomBuildMessage('Dictado no disponible. Escribe las medidas o rellena los campos.',true);
 if(recognition){recognition.stop();recognition=null;if(button.textContent==='Parar'){button.textContent='🎙 Dictar';return}}
 const input=$('#pcRoomBuildText',root),r=new Speech();recognition=r;r.lang='es-ES';r.continuous=true;r.interimResults=true;let final='';
 r.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const text=e.results[i][0].transcript;if(e.results[i].isFinal)final+=' '+text;else interim+=text}input.value=(final+' '+interim).trim();if(final.trim()&&!interim.trim())readRoomBuildText()};
 r.onerror=e=>roomBuildMessage('Micrófono: '+(e.error||'no disponible')+'. Puedes escribir las medidas.',true);
 r.onend=()=>{if(recognition===r)recognition=null;if(button.isConnected){button.textContent='🎙 Dictar';if(input.value.trim())readRoomBuildText(true)}};
 try{r.start();button.textContent='Parar';roomBuildMessage('Te escucho. Dicta ancho por fondo por altura.')}catch{recognition=null;roomBuildMessage('No se pudo abrir el micrófono.',true)}
}
function submitRoomBuilder(button){
 if(recognition){recognition.stop();recognition=null}
 if($('#pcRoomBuildText',root).value.trim())readRoomBuildText(true);
 const n=id=>{const value=$('#pcRoom'+id,root).value.trim();return value===''?NaN:Number(value)},value=id=>$('#pcRoom'+id,root).value;
 const opening=(key,type)=>({type,side:value(key+'Side'),width:n(key+'Width'),height:n(key+'Height'),offset:value(key+'Offset')===''?null:n(key+'Offset'),sill:type==='door'?0:n(key+'Sill')});
 const input={name:value('BuildName'),type:value('BuildType'),theme:value('BuildTheme'),furnish:$('#pcRoomBuildFurnish',root).checked,right:n('Right'),left:n('Left'),front:n('Front'),back:n('Back'),height:n('Height'),thickness:Number(current.drawingSettings?.pcThickness)||.15,openings:[opening('Door','door'),opening('Window','window')]};
 try{window.LQDDPlanDesigner.rectangularRoomSpec(input)}catch(e){return roomBuildMessage(e.message,true)}
 if(!keepBeforeSwitch())return;
 const initial=current,project=projectId;button.disabled=true;roomBuildMessage('Creando estancia y comprobando encaje…');
 setTimeout(()=>{
  if(!button.isConnected||current!==initial||projectId!==project)return;
  try{
   const result=createMetricRoom(input);current=result.plan;
   if(!persist()){current=initial;return roomBuildMessage('No se pudo guardar la estancia.',true)}
   undoStack=[];redoStack=[];selected=null;roomOverlay=true;pickFilter='all';render();fitPlan();refreshModelControls();modelMode='realistic';openEditorDrawer('model');
   furnishNotice('Estancia guardada · '+fmt(result.area)+' m² útiles · '+current.elements.length+' elementos.'+(result.omitted.length?' '+result.omitted.length+' piezas no cabían y se omitieron.':''));
  }catch(e){current=initial;roomBuildMessage(e.message||'No se pudo crear la estancia.',true)}
  finally{if(button.isConnected)button.disabled=false}
 },25);
}
function furnishNotice(message,error=false){const n=$('#pcModelFurnishStatus',root);if(n){n.textContent=message;n.style.color=error?'#ff9b86':''}status(message,error)}
function furnishModel(button){
 if(!ensureCalibrated()){showScanReview();return}
 if(pending)finishPiece();
 const api=window.LQDDPlanDesigner,rooms=designerRooms(),scope=modelRoomKey,style=modelFurnishStyle,theme=modelTheme;
 if(!api?.furnish||!rooms.length)return furnishNotice('Cierra al menos una estancia.',true);
 if(current.scanReview?.pending){showScanReview();return furnishNotice('Confirma primero los muros y huecos del reconocimiento.',true)}
 if(rooms.length>35||current.walls.length>1000)return furnishNotice('Plano grande: divide el trabajo por zonas.',true);
 const chosen=rooms.filter(r=>!scope||r.key===scope);
 if(!chosen.some(r=>r.type!=='other'&&r.type!=='hall'))return furnishNotice('No hay una estancia amueblable identificada. Revisa su uso en Elementos → Diseñar y amueblar.',true);
 const signature=designerKey(),active=current.id,project=projectId,label=button.textContent;
 button.disabled=true;button.textContent='Amueblando…';furnishNotice('Colocando los muebles de '+(scope?chosen[0].name:'toda la planta')+'…');
 setTimeout(()=>{
  try{
   if(!root?.isConnected||current?.id!==active||projectId!==project||designerKey()!==signature||scope!==modelRoomKey||style!==modelFurnishStyle||theme!==modelTheme)return;
   const proposal=api.furnish(physicalPlan(current),rooms,elementCatalog,style,scope,theme);
   if(!proposal||(!proposal.items.length&&!theme))return furnishNotice('No se han encontrado muebles nuevos que encajen. Se conserva lo que ya hay.',true);
   const previous=current,previousUndo=undoStack.slice(),previousRedo=redoStack.slice();
   snapshot();current=structuredCopy(previous);
   current.elements=proposal.items.length?[...proposal.kept,...proposal.items.map(o=>({...o,id:uid(),designTheme:theme||''}))]:elements(previous);
   if(theme){applyRoomTheme(current,chosen.filter(r=>!['other','hall'].includes(r.type)),theme);if(!scope)current.roomThemes['']=theme}
   current.roomNames??={};current.roomUses??={};current.roomFurnishStyles??={};
   for(const r of proposal.rooms){if(r.confirmed){current.roomNames[r.key]=r.name;current.roomUses[r.key]=r.type}current.roomFurnishStyles[r.key]=style}
   if(!scope)current.roomFurnishStyles['']=style;
   current.designColors=true;current.layers??={};current.layers.objects=true;current.modelCutaway=true;
   selected=null;designProposals=[];
   if(!persist()){current=previous;undoStack=previousUndo;redoStack=previousRedo;updateHistoryButtons();return}
   const keepRealistic=!!theme||modelMode==='realistic';modelPreset='interior';modelMode='interior';modelYaw=45;modelPitch=52;if(keepRealistic)modelMode='realistic';modelView={zoom:1,x:0,y:0};
   refreshModelControls();renderSelection();draw();
   const omitted=proposal.unplaced.length,unknown=proposal.skippedRooms.length;
   furnishNotice('Amueblado y guardado · '+proposal.items.length+' muebles.'+(omitted?' Sin colocar: '+[...new Set(proposal.unplaced.map(o=>elementCatalog[o.type]?.[0]||o.type))].slice(0,5).join(', ')+(omitted>5?'…':'.'):'')+(unknown?' '+unknown+' estancias sin uso identificado.':'')+(chosen.some(r=>!r.confirmed&&r.type!=='other'&&r.type!=='hall')?' Revisa los usos sugeridos.':''));
  }catch(e){console.warn('No se pudo amueblar',e);furnishNotice('No se pudo amueblar la estancia. Revisa el plano.',true)}
  finally{if(button.isConnected){button.disabled=false;button.textContent=label;refreshModelControls()}}
 },25);
}
function applyDesigner(id,copy){
 if(designSignature!==designerKey())return status('El plano ha cambiado. Genera nuevas propuestas.',true);
 const proposal=designProposals.find(p=>p.id===id);if(!proposal?.items.length)return;
 if(!copy&&elements(current).some(o=>o.designerGenerated)&&!confirm('Se sustituirán los muebles de la propuesta anterior. Los muebles añadidos manualmente se conservan. Puedes deshacerlo. ¿Continuar?'))return;
 const next=structuredCopy(current);next.elements=elements(next).filter(o=>!o.designerGenerated).concat(proposal.items.map(o=>({...o,id:uid()})));
 next.roomNames??={};next.roomUses??={};for(const r of proposal.rooms){next.roomNames[r.key]=r.name;next.roomUses[r.key]=r.type}next.designColors=true;
 next.layers??={};next.layers.objects=true;
 if(copy){if(!keepBeforeSwitch())return;const old=current;next.id=uid();next.name=(old.name||'Plano')+' · '+proposal.name;current=next;if(!persist()){current=old;return}undoStack=[];redoStack=[]}
 else{snapshot();current=next}
 selected=null;designProposals=[];render();fitPlan();status((copy?'Copia independiente guardada. ':'Propuesta aplicada. Puedes deshacer y guardar. ')+proposal.unplaced.length+' muebles no cabían y se omitieron. Revisa los pasos y las instalaciones.');
}

// Diagnostic only. Touching edges are allowed; these are possible drawing issues, not compliance checks.
function planPolygonsOverlap(a,b,tolerance=.025){
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],dx=q.x-p.x,dy=q.y-p.y,l=Math.hypot(dx,dy);if(l<1e-8)continue;
  const span=points=>{const values=points.map(v=>(v.x*(-dy)+v.y*dx)/l);return [Math.min(...values),Math.max(...values)]},A=span(a),B=span(b);
  if(Math.min(A[1],B[1])-Math.max(A[0],B[0])<=tolerance)return false;
 }return true
}
function planDiagnostics(plan){
 const findings=[],geometry=modelGeometry(plan),rooms=geometry.rooms,physical=physicalPlan(plan);
 const add=(code,message,kind=null,id=null,roomKey=null)=>findings.push({code,message,kind,id,roomKey});
 const objects=elements(plan).filter(o=>!elementInfo(o)[6]&&!['pillar','beam','stairs','upperCabinet','airConditioner'].includes(o.type));
 const objectPolys=objects.map(o=>({o,poly:elementCorners(o)}));
 const solid=geometry.boxes.filter(b=>b.z0<.03&&b.z1>.1).map(b=>({b,poly:pdfWallPoly({x1:b.a.x,y1:b.a.y,x2:b.b.x,y2:b.b.y,thickness:b.thickness})}));
 for(const {o,poly} of objectPolys)if(solid.some(w=>planPolygonsOverlap(poly,w.poly)))add('wall-object',elementName(o)+' invade un muro.','element',o.id);
 for(const o of physical.openings.filter(o=>o.type==='door'&&o.doorMode!=='sliding')){
  const w=physical.walls.find(w=>w.id===o.wallId);if(!w)continue;
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy);if(!len)continue;
  const g=doorGeometry(w.x1+dx*o.t,w.y1+dy*o.t,dx/len,dy/len,o.width/2,o);if(!g.sweep)continue;
  const sector=[g.hinge,...Array.from({length:25},(_,i)=>({x:g.hinge.x+g.radius*Math.cos(g.start+g.sweep*i/24),y:g.hinge.y+g.radius*Math.sin(g.start+g.sweep*i/24)}))];
  const hit=objectPolys.find(({o,poly})=>o.type!=='rug'&&!(o.type==='custom'&&o.customShape==='pool')&&planPolygonsOverlap(poly,sector,.015));
  if(hit)add('door-object',(o.name||'Puerta')+' puede chocar con '+elementName(hit.o)+' durante la apertura.','opening',o.id);
 }
 for(const [i,r] of rooms.entries()){
  const name=roomNameFor(plan,r,i),finish=plan.roomFinishes?.[r.key];
  if(!finish||finish==='none'||!floorFinishes[finish])add('floor',name+': pavimento sin definir.',null,null,r.key);
  const hasDoor=physical.openings.some(o=>{if(o.type!=='door')return false;const w=physical.walls.find(w=>w.id===o.wallId);if(!w)return false;const p={x:w.x1+(w.x2-w.x1)*o.t,y:w.y1+(w.y2-w.y1)*o.t};return r.points.some((a,i)=>{const b=r.points[(i+1)%r.points.length];return distPointSegment(p,{x1:a.x,y1:a.y,x2:b.x,y2:b.y}).d<.008})});
  if(!hasDoor)add('access',name+': no se ha dibujado ninguna puerta de acceso.',null,null,r.key);
 }
 for(const w of plan.walls){
  const count=[{x:w.x1,y:w.y1},{x:w.x2,y:w.y2}].filter(p=>!plan.walls.some(z=>z.id!==w.id&&distPointSegment(p,z).d<.012)).length;
  if(count)add('open-wall',(w.name||((w.kind==='partition'?'Tabique':'Muro')+' '+(plan.walls.indexOf(w)+1)))+': '+count+' extremo(s) sin unir; puede ser intencionado.','wall',w.id);
 }
 return findings;
}
function validCustomImage(value){return typeof value==='string'&&value.length<=48000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)}
function customLibrary(){
 const key=window.LQDDCustomElementsKey?.();if(!key)return [];
 try{const items=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(items)?items.filter(x=>x.libraryId&&x.name&&x.width>0&&x.width<=100&&x.depth>0&&x.depth<=100&&x.height>0&&x.height<=100):[]}catch{return []}
}
function saveCustomLibrary(items){const key=window.LQDDCustomElementsKey?.();if(!key)return false;try{localStorage.setItem(key,JSON.stringify(items));return true}catch{return false}}
function renderCustomLibrary(){
 const list=$('#pcCustomList',root);if(!list)return;
 const items=customLibrary();list.innerHTML=items.map(o=>'<div class="pc-custom-row"><span><strong>'+safe(o.name)+'</strong><small>'+fmt(o.width)+' × '+fmt(o.depth)+' × '+fmt(o.height)+' m</small></span><button type="button" class="small-button" data-pc-custom-use="'+safe(o.libraryId)+'">Colocar</button><button type="button" class="small-button" data-pc-custom-delete="'+safe(o.libraryId)+'" aria-label="Eliminar de mi biblioteca">×</button></div>').join('')||'<small>Aún no hay elementos propios.</small>';
}
async function customImage(file){
 if(!file?.size)return '';if(file.size>15*1024*1024)throw Error('La imagen supera 15 MB.');
 const img=await createImageBitmap(file);try{const canvas=document.createElement('canvas'),ratio=Math.min(1,280/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,0,0,canvas.width,canvas.height);let data=canvas.toDataURL('image/jpeg',.65);if(!validCustomImage(data))data=canvas.toDataURL('image/jpeg',.38);if(!validCustomImage(data))throw Error('Prueba una imagen más sencilla.');return data}finally{img.close()}
}
function useCustomTemplate(template){
 customTemplate={name:template.name,width:template.width,depth:template.depth,height:template.height,customShape:template.customShape,customImage:validCustomImage(template.customImage)?template.customImage:''};catalogKind='custom';const select=$('#pcCatalog',root);if(select){select.innerHTML=catalogOptions();select.value='custom'}closeEditorDrawer();if(pending)finishPiece();setTool('element');status('Toca el plano para colocar '+template.name+'.');
}
function customPrompt(){
 const name=$('#pcCustomName',root)?.value.trim()||'[elemento]',w=$('#pcCustomW',root)?.value||'[ancho]',d=$('#pcCustomD',root)?.value||'[fondo]',h=$('#pcCustomH',root)?.value||'[alto]';
 return 'Crea una imagen original de '+name+' para LQDD OBRA AI, con dimensiones '+w+' m de ancho, '+d+' m de fondo y '+h+' m de alto. Vista cenital ortogonal exacta, sin perspectiva, objeto aislado sobre fondo blanco, sin texto ni personas, proporciones correctas, estilo plano técnico limpio. Entrega PNG o JPG.';
}
async function createCustomElement(button){
 const active=current,owner=window.LQDDCustomElementsKey?.(),name=$('#pcCustomName',root).value.trim(),width=readMeasure('pcCustomW'),depth=readMeasure('pcCustomD'),height=readMeasure('pcCustomH'),shape=$('#pcCustomShape',root).value;
 if(!name||![width,depth,height].every(x=>Number.isFinite(x)&&x>=.02&&x<=100))return status('Introduce nombre y tres medidas válidas en metros.',true);
 if(customLibrary().length>=30)return status('Elimina algún elemento de tu biblioteca antes de añadir otro (máximo 30).',true);
 button.disabled=true;try{const image=await customImage($('#pcCustomImage',root).files?.[0]);if(!owner||current!==active||owner!==window.LQDDCustomElementsKey?.())return;const item={libraryId:uid(),name:name.slice(0,60),width,depth,height,customShape:shape,customImage:image};if(!saveCustomLibrary([...customLibrary(),item]))return status('No se pudo guardar la biblioteca en este dispositivo.',true);renderCustomLibrary();useCustomTemplate(item)}catch(e){status(e.message||'No se pudo importar la imagen.',true)}finally{button.disabled=false}
}
function customLibraryPanel(){
 return '<details class="pc-settings pc-custom-library"><summary>Mis elementos</summary><div id="pcCustomList"></div><details><summary>Crear elemento propio</summary><div class="pc-fields"><label>Nombre<input id="pcCustomName" maxlength="60" placeholder="Ej. Mesa de estudio"></label><label>Ancho (m)<input id="pcCustomW" type="number" step=".01" min=".02" max="100" value="1.50"></label><label>Fondo (m)<input id="pcCustomD" type="number" step=".01" min=".02" max="100" value=".70"></label><label>Alto (m)<input id="pcCustomH" type="number" step=".01" min=".02" max="100" value=".75"></label><label>Forma 3D<select id="pcCustomShape"><option value="box">Rectangular</option><option value="round">Redonda</option><option value="desk">Mesa de estudio / música</option><option value="pool">Piscina esquemática</option></select></label><label>Imagen cenital (opcional)<input id="pcCustomImage" type="file" accept="image/*"></label></div><small>La imagen se usa en 2D; el 3D y PDF usan la forma elegida a escala, no un modelo creado desde la foto. Descarga la imagen de ChatGPT al móvil y selecciónala aquí. La biblioteca personal se conserva en este navegador; las piezas colocadas se guardan en la obra.</small><button type="button" class="small-button" data-pc-custom-prompt>Copiar petición para ChatGPT</button><textarea id="pcCustomPrompt" rows="4" readonly hidden></textarea><button type="button" class="primary-button" data-pc-custom-create>Guardar elemento y colocar</button></details></details>';
}
function diagnosticRows(results){
 return results.slice(0,80).map(x=>{
  if(x.code==='floor'&&x.roomKey)return '<li class="pc-check-floor"><label><span>'+safe(x.message)+'</span><select data-pc-room-finish="'+safe(x.roomKey)+'" aria-label="'+safe(x.message)+'">'+floorFinishOptions()+'</select></label></li>';
  const action=x.id?'<button type="button" class="small-button" data-pc-check-id="'+safe(x.id)+'" data-pc-check-kind="'+safe(x.kind)+'">Ver</button>':x.code==='access'&&x.roomKey?'<button type="button" class="small-button" data-pc-check-room="'+safe(x.roomKey)+'">Ver estancia</button>':'';
  return '<li><span>'+safe(x.message)+'</span>'+action+'</li>';
 }).join('');
}
function renderPlanDiagnostics(){
 const target=$('#pcPlanChecks',root);if(!target)return;
 const results=planDiagnostics(current);
 target.innerHTML=(current.background?'<button type="button" class="small-button pc-recognition-link" data-pc-drawer="review">Revisar reconocimiento'+(scanEntries(current).length?' · '+scanEntries(current).length+' pendientes':'')+'</button>':'')+'<p class="field-help">Comprobación orientativa del dibujo. No corrige ni certifica la obra.</p>'+(results.length?'<strong role="status">'+results.length+' aviso(s) para revisar</strong><ul class="pc-check-list">'+diagnosticRows(results)+'</ul>'+(results.length>80?'<small>Se muestran los primeros 80 avisos. Repite la revisión después de corregirlos.</small>':''):'<p>No se han detectado problemas en estas comprobaciones.</p>');
}
function locateDiagnosticRoom(key){
 const room=enclosures(current.walls).find(r=>r.key===key);if(!room)return status('La estancia ya no está disponible. Revisa de nuevo el plano.',true);
 closeEditorDrawer();selected=null;setTool('select');
 const xs=room.points.map(p=>p.x),ys=room.points.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys),g=canvasSize();
 scale=Math.max(1,Math.min(150,(g.w-60)/Math.max(.15,right-left),(g.h-60)/Math.max(.15,bottom-top)));
 panX=-(left+right)*scale/2;panY=-(top+bottom)*scale/2;renderSelection();setRoomOverlay(true);status('Estancia localizada. Si falta una puerta, elige Puerta y toca su hueco.');
}
const drawerNames={checks:'Revisar plano',model:'Vista 3D · interiorismo',design:'Diseñador inteligente',review:'Revisar reconocimiento',templates:'Plantillas y trazado',roomBuilder:'Crear estancia por medidas',thickness:'Grosor de muros y tabiques',furniture:'Mobiliario y elementos',pieces:'Seleccionar pieza',properties:'Medidas y propiedades',more:'Plano y exportación'};
function updateFullscreenButton(){
 const b=$('[data-pc-full]',root);if(!b)return;
 const expanded=root.classList.contains('pc-expanded');
 b.textContent=expanded?'Salir':'⛶';b.title=expanded?'Salir de pantalla completa':'Pantalla completa';b.setAttribute('aria-label',b.title);
}
function setEditorExpanded(on){
 closeEditorDrawer();root.classList.toggle('pc-expanded',on);updateFullscreenButton();
 requestAnimationFrame(()=>{if(root?.isConnected&&current)fitPlan()});
}
function closeEditorDrawer(){
 releaseRealistic();realisticEye=false;
 const drawer=$('#pcEditorDrawer',root);if(!drawer)return;
 if(drawer.dataset.panel==='roomBuilder'&&recognition){recognition.stop();recognition=null}
 drawer.hidden=true;$$('[data-pc-drawer]',root).forEach(b=>b.setAttribute('aria-expanded','false'));
}
function openEditorDrawer(kind){
 const drawer=$('#pcEditorDrawer',root);if(!drawer||!drawerNames[kind])return;
 if(kind==='thickness'&&(!calibrated()||!selectedThicknessWalls().length)){status('Selecciona un muro, tabique o conjunto con escala confirmada.',true);return}
 if(kind==='properties'&&!selected){status('Selecciona una pieza para ver sus medidas.');return}
 if(!drawer.hidden&&drawer.dataset.panel===kind){closeEditorDrawer();return}
 if(drawer.dataset.panel==='roomBuilder'&&recognition){recognition.stop();recognition=null}
 drawer.dataset.panel=kind;drawer.hidden=false;
 const close=$('[data-pc-drawer-close]',drawer);if(close){close.textContent='Cerrar ×';close.setAttribute('aria-label','Cerrar panel')}
 $('#pcDrawerTitle',root).textContent=drawerNames[kind];
 $$('[data-pc-panel]',drawer).forEach(p=>p.hidden=p.dataset.pcPanel!==kind);
 $$('[data-pc-drawer]',root).forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.pcDrawer===kind)));
 if(kind==='properties')$('#pcInspector',root).open=true;
 if(kind==='thickness')renderThicknessPanel();
 if(kind==='design')renderDesigner();
 if(kind==='furniture')renderCustomLibrary();
 if(kind==='review')renderScanReview();
 if(kind==='checks')renderPlanDiagnostics();
 if(kind==='model'){const model=$('#pcModelPanel',root);model.open=true;refreshModelControls();if(initialModelMode(current)==='interior'&&modelMode==='construction'){modelMode='interior';modelYaw=45;modelPitch=52;modelView={zoom:1,x:0,y:0};refreshModelControls()}drawModel();}
 $('.pc-drawer-body',drawer).scrollTop=0;
 const body=$('.pc-drawer-body',drawer);body.querySelectorAll('details[open]').forEach(d=>{if(kind==='model'&&d.id==='pcModelPanel')drawModel();if(kind==='more'&&d.id==='pcTechnical')drawTechnical()});
}
// Atrás cierra únicamente el panel superior; conserva el plano, la selección y el borrador.
window.LQDDPlanBack=()=>{
 const panel=$('#planCreatorPanel');
 if(!root?.isConnected||!current||!panel?.open||projectId!==window.LQDDPlanCreatorProjectId?.())return false;
 const drawer=$('#pcEditorDrawer',root);
 if(drawer&&!drawer.hidden){if(drawer.dataset.panel==='model'&&returnToModelOverview())return true;modelGesture=null;closeEditorDrawer();draw();return true}
 if(!checkpoint(true)){status('No se pudo proteger el borrador. Guarda el plano antes de salir.',true);return true}
 drag=null;pending=null;modelGesture=null;setTool('select');
 root.classList.remove('pc-expanded');updateFullscreenButton();panel.open=false;
 const list=$('#pcSavedOverview');(list||panel).scrollIntoView?.({block:'start'});return true;
};
function setRoomOverlay(on){
 roomOverlay=!!on;
 const checkbox=$('#pcRoomLabels',root),button=$('[data-pc-room-overlay]',root);
 if(checkbox)checkbox.checked=roomOverlay;
 if(button)button.setAttribute('aria-pressed',String(roomOverlay));
 draw();status(roomOverlay?'Etiquetas: superficie original si se ha leído; si no, entre ejes. Comprueba el trazado.':'Etiquetas de estancias ocultas.');
}
// Los números pertenecen al orden original del reconocimiento, no a la lista filtrada.
function scanEntries(plan){return (plan.scanReview?.gaps||[]).map((gap,i)=>({gap,number:i+1})).filter(e=>e.gap.state==='pending')}
function activeScanEntry(plan){
 if(scanPlanId!==plan.id){scanPlanId=plan.id;scanActiveId='';scanZoom=false}
 const items=scanEntries(plan),entry=items.find(e=>e.gap.id===scanActiveId)||items[0];
 scanActiveId=entry?.gap.id||'';return entry;
}
function scanMarkers(plan,project,w,h,activeId){
 const markers=[],entries=scanEntries(plan).sort((a,b)=>Number(b.gap.id===activeId)-Number(a.gap.id===activeId));
 for(const entry of entries){
  const {gap}=entry,a=project({x:gap.x1,y:gap.y1}),b=project({x:gap.x2,y:gap.y2}),center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  if(center.x<0||center.y<0||center.x>w||center.y>h)continue;
  const radius=14,offsets=[[0,-23],[0,23],[25,0],[-25,0],[25,-23],[-25,-23],[25,23],[-25,23],[0,-50],[0,50],[55,0],[-55,0]];
  const candidates=offsets.map(([dx,dy])=>({x:Math.max(radius+2,Math.min(w-radius-2,center.x+dx)),y:Math.max(radius+2,Math.min(h-radius-2,center.y+dy))}));
  const label=candidates.find(p=>markers.every(m=>Math.hypot(m.label.x-p.x,m.label.y-p.y)>radius*2+3))||candidates[0];
  markers.push({...entry,a,b,center,label,radius});
 }
 return markers;
}
function hitScanMarker(markers,p,segments=true){
 const hit=markers.map(m=>({m,d:Math.hypot(m.label.x-p.x,m.label.y-p.y)})).filter(x=>x.d<=x.m.radius+4).sort((a,b)=>a.d-b.d)[0];
 if(hit)return hit.m;
 if(!segments)return null;
 return markers.map(m=>({m,d:distPointSegment(p,{x1:m.a.x,y1:m.a.y,x2:m.b.x,y2:m.b.y}).d})).filter(x=>x.d<=12).sort((a,b)=>a.d-b.d)[0]?.m||null;
}
function paintScanMarkers(c,markers,activeId){
 c.save();c.lineCap='round';
 for(const m of [...markers].reverse()){
  const active=m.gap.id===activeId,color=active?'#e65316':'#155b82';
  c.strokeStyle='#fff';c.lineWidth=active?10:6;c.beginPath();c.moveTo(m.a.x,m.a.y);c.lineTo(m.b.x,m.b.y);c.stroke();
  c.strokeStyle=color;c.lineWidth=active?6:3;c.stroke();
  c.lineWidth=2;c.beginPath();c.moveTo(m.center.x,m.center.y);c.lineTo(m.label.x,m.label.y);c.stroke();
  c.beginPath();c.arc(m.label.x,m.label.y,m.radius,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
  c.fillStyle='#fff';c.font='bold 14px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(m.number),m.label.x,m.label.y+.5);
 }
 c.restore();
}
// The PDF stores unmatched swing arcs at their hinge, not at the middle
// of the gap. Reconcile them with live editable openings, including manual
// placement and the opposite hinge. Keep the source arcs for undo/move/delete.
function unresolvedDoorArcs(plan){
 const arcs=plan.scanReview?.unmatchedDoorArcs||[],candidates=[];
 if(!arcs.length)return arcs;
 for(const o of plan.openings||[]){
  if(!['door','window'].includes(o.type)||!(o.width>0))continue;
  const w=plan.walls.find(w=>w.id===o.wallId);if(!w)continue;
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);if(!(len>0))continue;
  const mid=openingCenter(o,w),dx=(w.x2-w.x1)/len*o.width/2,dy=(w.y2-w.y1)/len*o.width/2;
  for(const [i,a] of arcs.entries()){
   if(!Number.isFinite(a.x)||!Number.isFinite(a.y)||!(a.radius>0))continue;
   const widthError=Math.abs(a.radius-o.width),distance=Math.min(Math.hypot(a.x-mid.x+dx,a.y-mid.y+dy),Math.hypot(a.x-mid.x-dx,a.y-mid.y-dy));
   // Imported hinge may sit on a wall face rather than its center line.
   const tolerance=Math.max(.15,Math.min(.30,o.width*.25+(w.thickness||.15)/2));
   if(widthError<=Math.max(.15,o.width*.24)&&distance<=tolerance)candidates.push({i,id:o.id,score:distance+widthError});
  }
 }
 const resolved=new Set(),used=new Set();
 for(const hit of candidates.sort((a,b)=>a.score-b.score)){if(resolved.has(hit.i)||used.has(hit.id))continue;resolved.add(hit.i);used.add(hit.id)}
 return arcs.filter((_,i)=>!resolved.has(i));
}
function paintUnmatchedDoorArcs(c,plan,project){
 if(!plan.scanReview?.pending)return;
 c.save();for(const arc of unresolvedDoorArcs(plan)){const p=project(arc);c.beginPath();c.arc(p.x,p.y,11,0,Math.PI*2);c.fillStyle='#b77919';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.fillStyle='#fff';c.font='bold 14px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('?',p.x,p.y)}c.restore();
}
function scanPreviewProjection(plan,entry,w,h,zoom){
 let cx=0,cy=0,ww=plan.background?.width||1,hh=plan.background?.height||1;
 if(zoom&&entry){const g=entry.gap;cx=(g.x1+g.x2)/2;cy=(g.y1+g.y2)/2;ww=hh=Math.max(2.4,g.width*3.1)}
 else if(!plan.background||plan.walls.length>=4){
  const points=[...plan.walls,...(plan.scanReview?.gaps||[])],xs=points.flatMap(g=>[g.x1,g.x2]),ys=points.flatMap(g=>[g.y1,g.y2]);
  if(xs.length){cx=(Math.min(...xs)+Math.max(...xs))/2;cy=(Math.min(...ys)+Math.max(...ys))/2;ww=Math.max(.1,Math.max(...xs)-Math.min(...xs))+.8;hh=Math.max(.1,Math.max(...ys)-Math.min(...ys))+.8}
 }
 const k=Math.max(.1,Math.min((w-30)/Math.max(.1,ww),(h-30)/Math.max(.1,hh)));
 return {project:p=>({x:w/2+(p.x-cx)*k,y:h/2+(p.y-cy)*k}),k};
}
function drawScanPreview(){
 const canvas=$('#pcScanPreview',root);if(!canvas||$('#pcEditorDrawer',root)?.hidden)return;
 const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;if(w<10||h<10)return;
 const dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#fff';c.fillRect(0,0,w,h);
 const entry=activeScanEntry(current),{project,k}=scanPreviewProjection(current,entry,w,h,scanZoom),ref=current.background;
 if(ref&&underlay&&underlayId===ref.id){const p=project({x:-ref.width/2,y:-ref.height/2});c.drawImage(underlay,p.x,p.y,ref.width*k,ref.height*k)}
 else{
  c.strokeStyle='#475569';c.lineCap='round';
  for(const z of current.walls){const a=project({x:z.x1,y:z.y1}),b=project({x:z.x2,y:z.y2});c.lineWidth=Math.max(1,(z.thickness||.15)*k);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()}
 }
 const markers=scanMarkers(current,project,w,h,scanActiveId);paintScanMarkers(c,markers,scanActiveId);paintUnmatchedDoorArcs(c,current,project);
 canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),hit=hitScanMarker(markers,{x:e.clientX-r.left,y:e.clientY-r.top});if(hit){selectScanGap(hit.gap.id);draw()}};
 const legend=$('#pcScanLegend',root);if(legend)legend.textContent=ref&&underlay&&underlayId===ref.id?'Plano original · naranja: hueco seleccionado':'Trazado detectado · naranja: hueco seleccionado';
}
function selectScanGap(id){activeScanEntry(current);scanActiveId=id;renderScanReview()}
function showScanReview(){
 const drawer=$('#pcEditorDrawer',root);if(!drawer)return;
 if(drawer.hidden||drawer.dataset.panel!=='review')openEditorDrawer('review');else renderScanReview();
 drawScanPreview();
}
function nextScanGap(number){
 const items=scanEntries(current);scanActiveId=(items.find(e=>e.number>number)||items[0])?.gap.id||'';
}
function moveScanGap(delta){
 const items=scanEntries(current),entry=activeScanEntry(current),index=items.findIndex(e=>e.gap.id===entry?.gap.id),next=items[index+delta];
 if(next){selectScanGap(next.gap.id);draw()}
}
function locateScanGap(){
 const entry=activeScanEntry(current);if(!entry)return;
 const {gap}=entry,{w,h}=canvasSize();closeEditorDrawer();selected=null;setTool('select');renderSelection();
 scale=Math.max(1,Math.min(300,(Math.min(w,h)-45)/Math.max(2.4,gap.width*3.1)));panX=-(gap.x1+gap.x2)/2*scale;panY=-(gap.y1+gap.y2)/2*scale;draw();status('Hueco '+entry.number+' destacado. Toca su número para continuar la revisión.');
}
function renderScanReview(){
 const panel=$('[data-pc-panel="review"]',root);if(!panel)return;
 const review=current.scanReview,items=scanEntries(current),entry=activeScanEntry(current),total=review?.gaps?.length||0;
 const summary=review?.error||(!review?.scanned?'Puedes analizar el fondo para proponer muros y huecos.':(total-items.length)+' de '+total+' huecos revisados · '+items.length+' pendientes');
 let content='<p class="pc-scan-summary">'+safe(summary)+'</p>'+(current.background?.pdfVectorWalls?'<p class="field-help">'+current.background.pdfVectorWalls+' trazos de muro obtenidos de las líneas vectoriales del PDF. Comprueba la escala y el trazado.</p>':'');
 if(entry){
  const {gap:g,number}=entry,i=items.findIndex(e=>e.gap.id===g.id),id=safe(g.id),hint=g.type==='door'?'Posible puerta':g.type==='window'?'Posible ventana':'Sin clasificar';
  content+='<div class="pc-scan-nav"><button type="button" class="small-button" data-pc-scan-prev '+(i===0?'disabled':'')+' aria-label="Hueco anterior">‹</button><select id="pcScanSelect" aria-label="Elegir hueco">'+items.map(e=>'<option value="'+safe(e.gap.id)+'" '+(e.gap.id===g.id?'selected':'')+'>Hueco '+e.number+'</option>').join('')+'</select><button type="button" class="small-button" data-pc-scan-next '+(i===items.length-1?'disabled':'')+' aria-label="Hueco siguiente">›</button></div><div class="pc-scan-preview"><canvas id="pcScanPreview" aria-label="Plano con huecos numerados"></canvas><div class="pc-scan-view"><button type="button" class="small-button" data-pc-scan-view="overview" aria-pressed="'+!scanZoom+'">Plano completo</button><button type="button" class="small-button" data-pc-scan-view="zoom" aria-pressed="'+scanZoom+'">Acercar hueco</button></div><small id="pcScanLegend"></small></div><div class="pc-scan-row"><strong>Hueco '+number+(calibrated(current)?' · '+fmt(g.width)+' m':' · Escala pendiente')+' · '+hint+'</strong><div><button type="button" class="primary-button" data-pc-scan-door="'+id+'">Puerta</button><button type="button" class="primary-button" data-pc-scan-window="'+id+'">Ventana</button><button type="button" class="small-button" data-pc-scan-ignore="'+id+'">Descartar</button></div><button type="button" class="small-button" data-pc-scan-locate>Ver hueco en el editor</button></div>';
 }else if(review?.pending)content+='<p class="field-help">No quedan huecos pendientes. Revisa los muros, la escala y las alturas antes de confirmar.</p>';
 const unresolved=unresolvedDoorArcs(current);if(review?.pending&&unresolved.length)content+='<p class="field-help">'+unresolved.length+' arco(s) sin hueco asociado, marcados con ? en el plano. Revisa el original: no se cuentan como puertas.</p>';
 if(!calibrated(current)){
  const ref=current.background,den=Number(ref.scaleDenominator),detected=ref.graphicalScale;
  content+='<p class="field-help">Escala '+(detected?'detectada, pendiente de confirmar'+(den>0?' · 1:'+den:''):'sin calibrar')+'. Comprueba una cota real antes de terminar.</p>'+(detected?'<button type="button" class="primary-button" data-pc-confirm-scale>Usar escala detectada'+(den>0?' · 1:'+den:'')+'</button>':'')+'<button type="button" class="small-button" data-pc-calibrate-wall>Calibrar con un muro</button><details><summary>Calibración por dos puntos</summary><button type="button" class="small-button" data-pc-calibrate>Calibrar con una cota</button></details>';
 }else if(current.background?.scaleSource)content+='<p class="field-help">'+safe(current.background.scaleSource)+'</p>';
 content+=(current.background?'<button type="button" class="small-button" data-pc-detect>'+(review?.scanned?'Volver a detectar':'Detectar muros y huecos')+'</button>':'')+(review?.pending?'<button type="button" class="primary-button" data-pc-scan-review '+(items.length||!calibrated(current)?'disabled':'')+'>Confirmar revisión</button>':'');
 panel.innerHTML=content;
 const button=$('#pcScanQuick [data-pc-drawer="review"]',root);if(button){button.textContent=review?.pending?'Huecos · '+items.length:'Reconocer';button.hidden=!current.background}
 drawScanPreview();
}
function acceptScanGap(id,type){
 const entry=scanEntries(current).find(e=>e.gap.id===id);if(!entry)return;
 const {gap:g,number}=entry,result=scanOpeningGeometry(current,g,type);
 if(!result)return status('El hueco '+number+' no encaja en el trazado. Usa Ver hueco en el editor y ajusta el muro o coloca la pieza manualmente.',true);
 snapshot();if(result.wall)current.walls.push(result.wall);
 current.openings.push({...result.opening,name:(type==='door'?'Puerta':'Ventana')+' · Hueco '+number,scanGapId:g.id,scanGapNumber:number});g.state='accepted';g.type=type;
 selected=null;renderSelection();nextScanGap(number);renderScanReview();draw();
 status('Hueco '+number+' marcado como '+(type==='door'?'puerta':'ventana')+'. Comprueba la altura y apertura en el editor.');
}
function ignoreScanGap(id){
 const entry=scanEntries(current).find(e=>e.gap.id===id);if(!entry)return;
 snapshot();entry.gap.state='ignored';nextScanGap(entry.number);renderScanReview();draw();status('Hueco '+entry.number+' descartado.');
}
function reviewScan(){
 if(scanEntries(current).length){showScanReview();status('Revisa cada hueco antes de confirmar. No se descartan sugerencias automáticamente.',true);return false}
 if(!calibrated()){showScanReview();status('Confirma la escala detectada o calibra con una cota antes de terminar.',true);return false}
 if(!current.scanReview?.pending)return true;
 if(!confirm('¿Has revisado las medidas reales, los muros y los huecos?'+(unresolvedDoorArcs(current).length?' Comprueba también los arcos marcados con ?, que no se cuentan como puertas.':'')+' Las alturas y espesores sugeridos deben verificarse en obra.'))return false;
 snapshot();current.scanReview.pending=false;renderScanReview();closeEditorDrawer();draw();status('Revisión confirmada. Pulsa Guardar para conservarla.');return true;
}
// Pinch zoom affects only the existing control grids, never the plan or page.
function controlZoomValue(value){return Math.max(1,Math.min(2.5,Number(value)||1))}
function applyControlZoom(dock,value){
 if(!dock)return;
 controlZoom=controlZoomValue(value);const zoomed=controlZoom>1.01;
 if(zoomed){
  const style=getComputedStyle(dock),width=dock.clientWidth-parseFloat(style.paddingLeft||0)-parseFloat(style.paddingRight||0);
  dock.style.setProperty('--pc-control-width',Math.max(1,width)+'px');dock.style.setProperty('--pc-control-zoom',String(controlZoom));
 }
 dock.classList.toggle('pc-controls-zoomed',zoomed);
 if(!zoomed){dock.scrollLeft=0;dock.scrollTop=0;dock.style.removeProperty('--pc-control-width');dock.style.removeProperty('--pc-control-zoom')}
}
function bindControlZoom(dock){
 if(!dock)return;let gesture=null,suppressUntil=0,frame=0;
 const metrics=touches=>{const [a,b]=touches,r=dock.getBoundingClientRect();return {distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top}};
 const redraw=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(root?.isConnected)draw()})};
 const begin=e=>{if(e.touches.length!==2)return;const m=metrics(e.touches);gesture={...m,zoom:controlZoom,left:dock.scrollLeft,top:dock.scrollTop};suppressUntil=Date.now()+500;e.preventDefault()};
 const move=e=>{if(e.touches.length!==2)return;if(!gesture){begin(e);return}e.preventDefault();suppressUntil=Date.now()+500;
  const m=metrics(e.touches),zoom=controlZoomValue(gesture.zoom*m.distance/gesture.distance),ratio=zoom/gesture.zoom;
  applyControlZoom(dock,zoom);
  if(zoom>1.01){dock.scrollLeft=(gesture.left+gesture.x)*ratio-m.x;dock.scrollTop=(gesture.top+gesture.y)*ratio-m.y}
  redraw();
 };
 const end=e=>{if(gesture&&e.touches.length<2){gesture=null;suppressUntil=Date.now()+400;redraw()}};
 dock.addEventListener('touchstart',begin,{passive:false});dock.addEventListener('touchmove',move,{passive:false});dock.addEventListener('touchend',end);dock.addEventListener('touchcancel',end);
 dock.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
 if(controlZoom>1.01)applyControlZoom(dock,controlZoom);
}
function organizeWorkspace(){
 const workspace=$('.pc-mobile-workspace',root),dock=$('.pc-tool-dock',root),head=$('.pc-plan-head',root);
 const initial=[...workspace.children];
 const drawer=document.createElement('aside');drawer.id='pcEditorDrawer';drawer.className='pc-editor-drawer';drawer.hidden=true;
 drawer.innerHTML='<header><strong id="pcDrawerTitle"></strong><button type="button" class="small-button" data-pc-drawer-close>Cerrar ×</button></header><div class="pc-drawer-body">'+Object.keys(drawerNames).map(key=>'<section data-pc-panel="'+key+'" hidden></section>').join('')+'<p id="pcDrawerStatus" role="status"></p></div>';
 const panel=key=>$('[data-pc-panel="'+key+'"]',drawer);
 const move=(key,selector)=>{const n=$(selector,root);if(n)panel(key).append(n)};
 const picker=document.createElement('div');picker.className='pc-piece-picker';
 picker.append($('label[for="pcElementSelect"]',root),$('#pcElementSelect',root));panel('pieces').append(picker);
 move('pieces','.pc-pick-bar');
 move('templates','.pc-template-strip');panel('templates').insertAdjacentHTML('afterbegin','<button type="button" class="primary-button" data-pc-drawer="roomBuilder">Crear estancia por medidas o voz</button>');panel('roomBuilder').innerHTML=roomBuilderPanel();
 const templateGrid=$('.pc-template-strip>div',panel('templates'));templateGrid.insertAdjacentHTML('afterend','<details class="pc-template-curves"><summary>Curvas (opcional)</summary><div><button type="button" class="small-button" data-pc-template="circle"><span>○</span>Círculo</button><button type="button" class="small-button" data-pc-template="ellipse"><span>⬭</span>Óvalo</button><button type="button" class="small-button" data-pc-template="arc"><span>◠</span>Semicurva</button></div><small class="field-help">Curvas aproximadas mediante tramos cortos. Ajusta el tamaño en Medidas.</small></details>');move('templates','.pc-precision-tools');move('templates','.pc-session-tools');
 move('furniture','.pc-catalog-bar');panel('furniture').insertAdjacentHTML('beforeend','<button type="button" class="small-button" data-pc-drawer="design">Diseñar y amueblar</button>');panel('checks').innerHTML='<div id="pcPlanChecks"></div>';panel('furniture').insertAdjacentHTML('beforeend',customLibraryPanel());
 move('properties','#pcDoorQuick');move('properties','#pcInspector');move('model','#pcModelPanel');
 const modelPanel=panel('model');
 const oldCutaway=$('#pcModelCutaway',modelPanel);oldCutaway?.closest('label')?.remove();
 $('#pcModelCanvas',modelPanel).insertAdjacentHTML('beforebegin','<div class="pc-model-modes" role="group" aria-label="Tipo de vista"><button type="button" class="small-button" data-pc-model-mode="top">Superior</button><button type="button" class="small-button" data-pc-model-mode="interior">Amueblada</button><button type="button" class="small-button" data-pc-model-mode="construction">Muros</button><button type="button" class="small-button" data-pc-model-mode="realistic">Realista</button></div><label class="pc-model-room">Ver<select id="pcModelRoom"><option value="">Toda la planta</option></select></label><div class="pc-model-furnishing"><label>Modelo<select id="pcModelFurnishStyle">'+(window.LQDDPlanDesigner?.styles||[]).map(s=>'<option value="'+safe(s.id)+'">'+safe(s.name)+'</option>').join('')+'</select></label><label>Estilo decorativo<select id="pcModelTheme"><option value="">Conservar acabados</option>'+Object.entries(window.LQDDPlanDesigner?.themes||{}).map(([k,t])=>'<option value="'+safe(k)+'">'+safe(t.name)+'</option>').join('')+'</select></label><button type="button" class="primary-button" data-pc-model-furnish>Amueblar toda la planta</button><small id="pcModelFurnishStatus" class="field-help" role="status"></small><button type="button" class="small-button pc-model-measure-all" data-pc-model-measure-all>Enviar mediciones del plano</button></div>');
 $('#pcModelCanvas',modelPanel).insertAdjacentHTML('beforebegin','<button type="button" class="small-button pc-overview-edit-toggle" data-pc-overview-edit aria-pressed="false">Editar interiorismo</button><button type="button" class="small-button pc-realistic-eye" data-pc-realistic-eye hidden aria-pressed="false">Vista humana · 1,58 m</button><small id="pcRealisticNotice" class="field-help" role="status"></small>');
 $('#pcModelCanvas',modelPanel).insertAdjacentHTML('afterend','<div id="pcRealisticStage"><canvas id="pcRealisticCanvas" class="pc-realistic-canvas" hidden aria-label="Vista arquitectónica realista"></canvas><div id="pcEyeWalk" hidden><div class="pc-joystick-wrap"><button type="button" id="pcEyeJoystick" aria-label="Joystick de movimiento; también funciona con las teclas de flecha"><span class="pc-joy-arrow pc-joy-up" aria-hidden="true">▲</span><span class="pc-joy-arrow pc-joy-left" aria-hidden="true">◀</span><span class="pc-joy-arrow pc-joy-right" aria-hidden="true">▶</span><span class="pc-joy-arrow pc-joy-down" aria-hidden="true">▼</span><span class="pc-joystick-knob" aria-hidden="true"></span></button><span id="pcEyeJoystickLabel">Caminar</span></div><div class="pc-joystick-wrap"><button type="button" id="pcEyeLookJoystick" aria-label="Joystick para mirar y girar; también funciona con las teclas de flecha"><span class="pc-joy-arrow pc-joy-up" aria-hidden="true">▲</span><span class="pc-joy-arrow pc-joy-left" aria-hidden="true">◀</span><span class="pc-joy-arrow pc-joy-right" aria-hidden="true">▶</span><span class="pc-joy-arrow pc-joy-down" aria-hidden="true">▼</span><span class="pc-joystick-knob" aria-hidden="true"></span></button><span id="pcEyeLookLabel">Mirar</span></div><small id="pcEyeWalkStatus" class="field-help" role="status"></small></div></div>');
 $('#pcRealisticStage',modelPanel).insertAdjacentHTML('afterend','<section id="pcRealisticEdit" hidden aria-label="Edición de interiorismo"><div class="pc-real-edit-top"><button type="button" class="primary-button" data-pc-real-edit="add" aria-pressed="false">+ Mueble</button><button type="button" class="small-button" data-pc-real-edit="paint" aria-pressed="false">Pared</button><button type="button" class="small-button" data-pc-real-edit="floor" aria-pressed="false">Suelo</button><button type="button" class="small-button" data-pc-real-edit="door" aria-pressed="false">Puertas</button><button type="button" class="small-button" data-pc-real-edit="undo" aria-label="Deshacer último cambio">Deshacer</button><button type="button" class="small-button" data-pc-real-edit="camera" aria-expanded="false">Vista +</button><button type="button" class="small-button" data-pc-real-edit="cancel" aria-label="Deseleccionar" title="Deseleccionar" hidden>×</button></div><div class="pc-human-camera-basic" role="group" aria-label="Girar y ampliar vista 360 grados"><button type="button" class="small-button" data-pc-real-edit="camera-left" aria-label="Girar vista a la izquierda">↶</button><button type="button" class="small-button" data-pc-real-edit="camera-out" aria-label="Alejar vista">−</button><button type="button" class="small-button" data-pc-real-edit="camera-reset" aria-label="Ajustar vista"><span id="pcRealisticZoomLevel">100%</span></button><button type="button" class="small-button" data-pc-real-edit="camera-in" aria-label="Acercar vista">+</button><button type="button" class="small-button" data-pc-real-edit="camera-right" aria-label="Girar vista a la derecha">↷</button></div><div id="pcRealisticCatalogWrap" hidden><input type="hidden" id="pcRealisticCatalog" value=""><div id="pcRealisticCatalogMenu" data-expanded="false"><button type="button" class="pc-real-catalog-toggle" data-pc-catalog-menu aria-expanded="false"><span id="pcRealisticCatalogLabel">Elige un mueble</span></button><div id="pcRealisticCatalogGroups" class="pc-real-catalog-scroll" hidden>'+realisticCatalogOptions()+'</div></div></div><div id="pcRealisticActions" hidden><strong id="pcRealisticSelected"></strong><div class="pc-real-edit-actions"><button type="button" class="small-button" data-pc-real-edit="move" aria-pressed="false">Mover</button><button type="button" class="small-button" data-pc-real-edit="left" aria-label="Girar 15 grados a la izquierda">↶ 15°</button><button type="button" class="small-button" data-pc-real-edit="right" aria-label="Girar 15 grados a la derecha">↷ 15°</button><button type="button" class="small-button" data-pc-real-edit="delete">Eliminar</button></div><div class="pc-real-edit-size"><button type="button" class="small-button" data-pc-real-edit="size-down" aria-label="Reducir tamaño del mueble">− Tamaño</button><small id="pcRealisticSize" aria-label="Ancho, fondo y alto en metros"></small><button type="button" class="small-button" data-pc-real-edit="size-up" aria-label="Ampliar tamaño del mueble">+ Tamaño</button></div></div><div id="pcRealisticWallActions" hidden><div class="pc-wall-palette" role="group" aria-label="Paleta de colores">'+wallPaletteHTML()+'</div><div class="pc-real-edit-wall"><label>Color libre<input type="color" id="pcWallPaint" value="#f3eee6"></label><label>HEX<input type="text" id="pcWallHex" value="#f3eee6" maxlength="7" spellcheck="false"></label><label>Acabado<select id="pcWallFinish">'+wallFinishOptions()+'</select></label><button type="button" class="small-button" data-pc-real-edit="wall-apply">Aplicar</button></div></div><div id="pcRealisticFloorActions" hidden><label>Pavimento de la estancia<select id="pcFloorFinish3D">'+floorFinishOptions('oak')+'</select></label><small class="field-help">Elige un acabado y toca el suelo.</small></div><div id="pcRealisticCameraPanel" hidden aria-label="Más opciones de vista"><button type="button" class="small-button" data-pc-model-image>Guardar imagen</button><button type="button" class="small-button pc-camera-exit" data-pc-real-edit="camera-exit">Volver a maqueta</button></div><small id="pcRealisticEditStatus" class="field-help" role="status"></small></section>');

 const more=panel('more'),handled=new Set();
 const place=(selector,parent=more)=>{const el=initial.find(n=>n.matches(selector));if(el){parent.append(el);handled.add(el)}return el};
 place('.plan-creator-actions');
 const measurements=place('.pc-measure-actions');if(measurements)place('.pc-piece-measure',measurements);
 place('.pc-room-settings');place('.pc-copy-actions');
 const advanced=document.createElement('details');advanced.className='pc-settings pc-advanced-settings';advanced.innerHTML='<summary>Ajustes avanzados</summary>';
 for(const el of initial){if(el.id==='pcModelPanel'||handled.has(el))continue;if(el.matches('.pc-underlay,details.pc-settings'))advanced.append(el)}
 if(advanced.children.length>0)more.append(advanced);
 const contextTools=document.createElement('div');contextTools.className='pc-context-tools';
 const first=$('#pcObjectQuick',root);first.before(contextTools);contextTools.append(first,$('#pcWallQuick',root),$('#pcGroupQuick',root),$('[data-pc-group-old]',root));contextTools.insertAdjacentHTML('beforeend','<button type="button" class="small-button" data-pc-opening-snap hidden title="Ajustar posición y anchura a las jambas">Encajar hueco</button><div id="pcDoorPresetQuick" class="pc-door-presets" hidden>'+doorPresetButtons()+'</div><div id="pcScanQuick" class="pc-smart-tools" hidden><button type="button" class="small-button" data-pc-drawer="review" aria-expanded="false">Revisar</button></div><span id="pcContextHint">Toca una pieza para ajustarla</span>');
 if(!calibrated()){
  const badge=document.createElement('div');badge.className='pc-draft-state pc-calibration-banner';
  badge.innerHTML='<span>Escala sin calibrar</span><button type="button" class="small-button" data-pc-calibrate-wall>Calibrar con muro</button>'+(current.background.graphicalScale?'<button type="button" class="small-button" data-pc-confirm-scale>Usar escala detectada</button>':'');
  $('#pcDraftState',root).replaceWith(badge);badge.id='pcDraftState';badge.dataset.calibration='true';
 }
 head.append($('[data-pc-full]',root));head.insertAdjacentHTML('beforeend','<small class="pc-version" title="Versión del editor">v299</small>');
 const labels={'[data-pc-undo]':'↶','[data-pc-redo]':'↷','[data-pc-fit]':'Ajustar','[data-pc-zoom="in"]':'+','[data-pc-zoom="out"]':'−','[data-pc-tool="pan"]':'✋'};
 for(const [selector,label] of Object.entries(labels)){const b=$(selector,root);if(b){const name=b.textContent.trim();b.title=name;b.setAttribute('aria-label',name);b.textContent=label}}
 dock.insertAdjacentHTML('beforeend','<div class="pc-quick-menu"><button type="button" class="small-button" data-pc-drawer="templates" aria-expanded="false">Construcción</button><button type="button" class="small-button" data-pc-drawer="furniture" aria-expanded="false">Elementos</button><button type="button" class="small-button pc-designer-btn" data-pc-drawer="checks" aria-expanded="false">Revisar</button><button type="button" class="small-button" data-pc-drawer="pieces" aria-expanded="false">Piezas</button><button type="button" class="small-button" data-pc-drawer="properties" aria-expanded="false">Medidas</button><button type="button" class="small-button" data-pc-room-overlay aria-pressed="'+roomOverlay+'" title="Mostrar u ocultar superficies">m²</button><button type="button" class="small-button pc-designer-btn" data-pc-drawer="model" aria-expanded="false">3D</button><button type="button" class="small-button" data-pc-drawer="more" aria-expanded="false">Más</button></div>');
 workspace.append(drawer);updateFullscreenButton();
}
function render({preserveTool=false}={}){
 releaseRealistic();
 if(!root)return;const previousTool=tool;referenceOnly=false;if(!preserveTool)linkedWallGroup='';
 if(techPlanId!==current.id){techPlanId=current.id;techWall='';techOffset=null;techAxis='x';techMode='elevation'}
 normalizeOpenings(current);
 root.innerHTML='<div class="plan-creator pc-mobile-workspace"><div class="pc-plan-head"><label>Plano<input id="pcName" maxlength="70" value="'+safe(current.name)+'" placeholder="Nombre del plano"></label><button type="button" class="small-button" data-pc-save>Guardar</button></div><p id="pcDraftState" class="pc-draft-state" role="status"></p>'+backgroundPanel()+backgroundQuickBar()+'<div class="plan-dimension-strip" id="pcDimensionBar"><label for="pcElementSelect">Pieza</label><select id="pcElementSelect" aria-label="Seleccionar pieza editable"></select><span>Cota</span><strong id="pcDimensionValue">Selecciona una pieza</strong></div><div id="pcDoorQuick" class="plan-door-quick" hidden><div class="pc-quick-width"><label for="pcQuickWidth">Anchura (m)</label><input id="pcQuickWidth" type="number" step=".01" min=".01" inputmode="decimal"><button type="button" class="small-button" id="pcApplyQuickWidth">Aplicar</button></div><p id="pcQuickFeedback" role="status" hidden></p><div id="pcDoorControls"><div class="plan-door-buttons">'+doorPresetButtons()+'</div><label class="plan-angle-control">Apertura <input type="range" id="pcQuickAngle" min="0" max="180" step="1" value="90" aria-label="Ángulo de apertura"><output id="pcQuickDegrees">90°</output></label></div></div><details class="pc-inspector" id="pcInspector" hidden><summary>Medidas y propiedades de la pieza</summary><section class="pc-selection" id="pcSelection"></section><p id="pcInspectorStatus" role="status" hidden></p></details><div class="pc-pick-bar"><label for="pcPickFilter">Seleccionar</label><select id="pcPickFilter" aria-label="Filtrar selección"><option value="all">Todo · plantillas completas</option><option value="groups">Plantillas completas</option><option value="walls">Tramos individuales</option><option value="partition">Solo tabiques</option><option value="wall">Solo muros</option><option value="openings">Puertas y ventanas</option><option value="objects">Mobiliario y otros</option><option value="installations">Instalaciones</option></select></div><div class="pc-template-strip" aria-label="Perímetros prediseñados"><strong>Plantillas de muros</strong><div><button type="button" class="small-button" data-pc-template="rect" aria-pressed="false"><span aria-hidden="true">▭</span>Rectángulo</button><button type="button" class="small-button" data-pc-template="square" aria-pressed="false"><span aria-hidden="true">□</span>Cuadrado</button><button type="button" class="small-button" data-pc-template="l" aria-pressed="false"><span aria-hidden="true">⌞</span>Forma L</button><button type="button" class="small-button" data-pc-template="split" aria-pressed="false"><span aria-hidden="true">◫</span>2 estancias</button></div><label class="pc-snap-toggle"><input id="pcSmartSnap" type="checkbox" checked> Encaje magnético</label></div><div class="plan-creator-stage pc-plan-stage"><canvas id="pcCanvas" class="plan-creator-canvas" aria-label="Lienzo para dibujar y editar el plano"></canvas><span class="plan-creator-stage-hint">Dibuja con el dedo · Selecciona para mover y ajustar</span></div><div id="pcObjectQuick" class="pc-smart-tools" hidden><button type="button" class="small-button" data-pc-rotate-element="-90">↶ 90°</button><button type="button" class="small-button" data-pc-rotate-element="90">90° ↷</button><button type="button" class="small-button" data-pc-rotate-element="180">180°</button><button type="button" class="small-button" data-pc-align-element>Encajar a pared</button></div><div id="pcWallQuick" class="pc-smart-tools" hidden><button type="button" class="small-button" data-pc-drawer="thickness">Grosor</button><button type="button" class="small-button" data-pc-align-wall>Encajar</button><button type="button" class="small-button" data-pc-group-old hidden>Agrupar todo</button><button type="button" class="small-button" data-pc-select-group hidden>Conjunto entero</button><button type="button" class="small-button" data-pc-wall-links aria-pressed="false" hidden>Uniones: no</button></div><div id="pcGroupQuick" class="pc-smart-tools" hidden><button type="button" class="small-button" data-pc-rotate-group="-90">↶ 90°</button><button type="button" class="small-button" data-pc-rotate-group="90">90° ↷</button><button type="button" class="small-button" data-pc-duplicate-group>Duplicar</button><button type="button" class="small-button" data-pc-group-edit-walls>Tramos</button><button type="button" class="small-button" data-pc-drawer="thickness">Grosor</button></div><p id="pcStatus" class="plan-creator-status" role="status">Selecciona Muro o Tabique y arrastra sobre el plano.</p><div class="pc-tool-dock"><div class="pc-main-tools"><button type="button" class="plan-creator-tool" data-pc-tool="wall"><span>━</span>Muro</button><button type="button" class="plan-creator-tool" data-pc-tool="partition"><span>┄</span>Tabique</button><button type="button" class="plan-creator-tool" data-pc-tool="window"><span>▥</span>Ventana</button><button type="button" class="plan-creator-tool" data-pc-tool="door"><span>◩</span>Puerta</button><button type="button" class="plan-creator-tool" data-pc-tool="select"><span>⌖</span>Mover</button><button type="button" class="plan-creator-tool" data-pc-tool="delete"><span>⌫</span>Borrar</button></div><div class="pc-view-tools"><button type="button" class="small-button" data-pc-undo>↶ Deshacer</button><button type="button" class="small-button" data-pc-redo>↷ Rehacer</button><button type="button" class="small-button" data-pc-fit>Ajustar</button><button type="button" class="small-button" data-pc-full>Pantalla completa</button><button type="button" class="small-button" data-pc-zoom="in">＋ Ampliar</button><button type="button" class="small-button" data-pc-zoom="out">− Reducir</button><button type="button" class="small-button" data-pc-tool="pan">✋ Desplazar</button></div><details class="pc-precision-tools"><summary>Trazado por dos puntos</summary><div><button type="button" class="small-button" data-pc-trace-kind="wall">Trazar muro</button><button type="button" class="small-button" data-pc-trace-kind="partition">Trazar tabique</button></div></details><div class="pc-catalog-bar"><select id="pcCatalog" aria-label="Tipo de elemento">'+catalogOptions()+'</select><button type="button" class="small-button" data-pc-place-element>＋ Colocar</button></div><div class="pc-session-tools"><button type="button" class="small-button" data-pc-tool="addpoint">＋ Añadir punto</button></div></div><details class="pc-settings pc-model-panel" id="pcModelPanel"><summary>Vista 3D del plano</summary><canvas id="pcModelCanvas" aria-label="Maqueta tridimensional del plano. Arrastra para girar e inclinar."></canvas><p class="pc-model-summary" id="pcModelSummary"></p><div class="pc-model-zoom"><button type="button" class="small-button" data-pc-model-zoom="out" aria-label="Alejar modelo">−</button><button type="button" class="small-button" data-pc-model-zoom="reset" title="Ajustar modelo completo"><span id="pcModelZoomLevel">100%</span> · Ajustar</button><button type="button" class="small-button" data-pc-model-zoom="in" aria-label="Ampliar modelo">＋</button></div><div class="pc-model-controls"><button type="button" class="small-button" data-pc-model-turn="-30">↶ Girar</button><button type="button" class="small-button" data-pc-model-turn="30">Girar ↷</button><button type="button" class="small-button" data-pc-model-image>Guardar imagen</button></div><label class="pc-snap-toggle"><input id="pcModelCutaway" type="checkbox" '+(current.modelCutaway?'checked':'')+'> Vista interior · muros bajos</label><p class="field-help pc-model-help">Separa dos dedos para acercar, júntalos para alejar y desplázalos juntos para mover la vista. Con un dedo gira e inclina. Pulsa Ajustar para volver al modelo completo. Las medidas no cambian.</p></details>'+technicalPanel()+pieceMeasurementPanel()+'<details class="pc-settings"><summary>Capas y selección precisa</summary><div class="pc-layer-options"><label class="pc-snap-toggle"><input id="pcLayerObjects" type="checkbox" '+(current.layers?.objects!==false?'checked':'')+'> Mobiliario, construcción y sanitarios</label><label class="pc-snap-toggle"><input id="pcLayerInstallations" type="checkbox" '+(current.layers?.installations!==false?'checked':'')+'> Instalaciones y símbolos</label><label class="pc-snap-toggle"><input id="pcElementLabels" type="checkbox" '+(current.showElementLabels?'checked':'')+'> Nombres del mobiliario</label></div><p class="field-help">Símbolos: E enchufe · I interruptor · L luz · A toma de agua · D desagüe. El filtro no altera el plano.</p></details><details class="pc-settings pc-room-settings"><summary>Estancias y superficies</summary><div id="pcRoomList"></div><label class="pc-snap-toggle"><input id="pcRoomLabels" type="checkbox" '+(roomOverlay?'checked':'')+'> Mostrar nombres y m² sobre el plano</label><label class="pc-snap-toggle"><input id="pcFloorInside" type="checkbox" '+(current.floorInside?'checked':'')+'> Usar interior estimado al medir suelos</label><p class="field-help">El interior descuenta medio grosor de cada muro en recintos convexos. No descuenta pilares ni huecos en el suelo. Comprueba en obra.</p></details>'+((current.photos||[]).length?'<details class="pc-settings pc-extra-panel"><summary>Fotografías adjuntas</summary><div id="pcPhotos" class="pc-photos"></div></details>':'')+'<details class="pc-settings"><summary>Ajustes de dibujo y cuadrícula</summary><div class="plan-creator-controls"><label>Grosor al dibujar (m)<input id="pcThickness" type="number" min=".05" max="1" step=".01" value=".15"></label><label>Altura de muros (m)<input id="pcDefaultHeight" type="number" min=".01" step=".01" value="2.5"></label><label>Ancho puerta (m)<input id="pcDoorWidth" type="number" min=".01" step=".01" value=".82"></label><label>Alto puerta (m)<input id="pcDefaultDoorHeight" type="number" min=".01" step=".01" value="2.1"></label><label>Ancho ventana (m)<input id="pcOpeningWidth" type="number" min=".01" step=".01" value="1.2"></label><label>Alto ventana (m)<input id="pcDefaultWindowHeight" type="number" min=".01" step=".01" value="1.2"></label><label>Alféizar ventana (m)<input id="pcDefaultSill" type="number" min="0" step=".01" value=".9"></label></div><label class="pc-snap-toggle"><input id="pcSnap" type="checkbox" checked> Encaje automático y cuadrícula cada <select id="pcSnapStep"><option value=".01">1 cm</option><option value=".05">5 cm</option><option value=".1" selected>10 cm</option><option value=".25">25 cm</option><option value=".5">50 cm</option><option value="1">1 metro</option></select></label></details><div class="plan-creator-actions pc-export-main"><button type="button" class="primary-button" data-pc-paper>Descargar PDF técnico</button><p id="pcAreas" class="field-help"></p></div><details class="pc-settings pc-measure-actions"><summary>Enviar a mediciones</summary><div class="pc-menu-pair"><button type="button" class="small-button" data-pc-measure>Medir muros</button><button type="button" class="small-button" data-pc-floors>Medir suelos</button></div></details><details class="pc-settings pc-copy-actions"><summary>Archivos y copias</summary><div class="pc-menu-pair"><button type="button" class="small-button" data-pc-new>＋ Plano nuevo</button><button type="button" class="small-button" data-pc-copy>Copiar a otra obra</button></div><button type="button" class="small-button" data-pc-image>Guardar imagen 2D</button></details></div>';
 organizeWorkspace();bindControlZoom($('.pc-tool-dock',root));bindModelGesture();renderScanReview();loadDrawingSettings();$('#pcPickFilter',root).value=pickFilter;refreshTechnicalControls();updatePiecePreview();$('#pcTechMap',root).addEventListener('pointerdown',moveTechMap);$('#pcTechnical',root).ontoggle=()=>{if($('#pcTechnical',root).open){if(selected?.kind==='wall')techWall=selected.id;refreshTechnicalControls()}draw()};
 const canvas=$('#pcCanvas',root);canvas.style.touchAction='none';
 for(const name of ['touchstart','touchmove','touchend','touchcancel'])canvas.addEventListener(name,twoFingers,{passive:false});
 canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
 refreshBackgroundControls();loadUnderlay();
 root.oninput=e=>{if(e.target.id==='pcTechSlider'){techOffset=Number(e.target.value);draw();return}if(e.target.id==='pcQuickAngle'){quickDoorAngle(e.target.value);return}if(e.target.hasAttribute('data-pc-opacity')&&current.background){current.background.opacity=Math.max(0,Math.min(1,num(e.target.value)/100));refreshBackgroundControls();if(!opacityFrame){const id=current.id;opacityFrame=requestAnimationFrame(()=>{opacityFrame=0;if(root?.isConnected&&current?.id===id)draw()})}}};
 root.onclick=e=>{onClick(e);if(current&&root?.isConnected)checkpoint()};root.onchange=e=>{onChange(e);checkpoint()};$('#pcModelPanel',root).ontoggle=()=>{if($('#pcModelPanel',root).open)drawModel()};$('#pcQuickWidth',root).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyQuickWidth()}};$('#pcQuickAngle',root).onblur=finishDoorAngle;$('#pcName',root).addEventListener('input',e=>{current.name=e.target.value;checkpoint()});drag=null;pending=null;setTool(preserveTool?previousTool:'select');renderSelection();draw();renderSaved();renderPhotos();
}
function onChange(e){
 const id=e.target.id;
 if(['pcWallPaint','pcWallHex','pcWallFinish'].includes(id)&&realisticEdit==='paint'){
  const color=id==='pcWallHex'?e.target.value.trim():id==='pcWallFinish'?(wallMaterials[e.target.value]?.[1]||$('#pcWallPaint',root).value):$('#pcWallPaint',root).value;
  const hex=color.startsWith('#')?color:'#'+color;if(!/^#[0-9a-f]{6}$/i.test(hex)){realisticEditMessage='Introduce un color HEX de seis caracteres.';return realisticEditControls()}
  setWallBrush(hex);return applyWallBrush();
 }
 if(['pcLintelRef','pcLintelSupport','pcLintelLength'].includes(id)){updateLintelFields(id==='pcLintelRef');return}
 if(id==='pcFloorFinish3D'){realisticEditMessage='Toca el suelo que quieras cambiar.';return realisticEditControls()}
 if(id==='pcRealisticCatalog'){realisticEditMessage='';realisticEditControls();return}
  if(id==='pcModelRoom'){realisticPaintReady=false;realisticSelected='';realisticWall='';realisticEdit='';realisticEditMessage='';stopEyeWalk();if(modelMode!=='realistic')realisticEye=false;const notice=$('#pcModelFurnishStatus',root);if(notice)notice.textContent='';modelRoomKey=e.target.value;modelTheme=current.roomThemes?.[modelRoomKey]||'';modelView={zoom:1,x:0,y:0};refreshModelControls();drawModel();return}
 if(id==='pcModelFurnishStyle'){modelFurnishStyle=e.target.value;return}
 if(id==='pcModelTheme'){modelTheme=e.target.value;return}
 if(id==='pcScanSelect'){selectScanGap(e.target.value);draw();return}
 if(e.target.dataset.pcDesignType){const r=e.target.dataset.pcDesignType;const kind=e.target.value;if(!window.LQDDPlanDesigner?.kinds[kind])return;snapshot();current.roomUses??={};current.roomUses[r]=kind;current.roomUseOverrides??={};current.roomUseOverrides[r]=kind;current.roomNames??={};current.roomNames[r]=window.LQDDPlanDesigner.kinds[kind][0];designProposals=[];renderDesigner();draw();return}
 if(e.target.dataset.pcDesignName){const r=e.target.dataset.pcDesignName;snapshot();current.roomNames??={};current.roomNames[r]=e.target.value.trim();current.roomUseOverrides??={};const use=window.LQDDPlanDesigner?.labelType(current.roomNames[r]);if(use)current.roomUseOverrides[r]=use;else delete current.roomUseOverrides[r];designProposals=[];renderDesigner();draw();return}
 if(id==='pcTechMode'){techMode=e.target.value;draw();return}
 if(id==='pcTechWall'){techWall=e.target.value;drawTechnical();return}
 if(id==='pcTechAxis'){techAxis=e.target.value;techOffset=null;refreshTechnicalControls();draw();return}
 if(id==='pcTechOffset'){const n=Number(e.target.value);if(e.target.value.trim()&&Number.isFinite(n))techOffset=n;refreshTechnicalControls();e.target.value=Number(techOffset.toFixed(3));draw();return}
 if(id==='pcMeasureScope'){updatePiecePreview();return}
 if(id==='pcFloorInside'){snapshot();current.floorInside=e.target.checked;status('Método de medición de suelos actualizado. Pulsa Guardar.');return}
 if(e.target.hasAttribute?.('data-pc-room-finish')){
  const key=e.target.dataset.pcRoomFinish,value=e.target.value;
  if(!Object.hasOwn(floorFinishes,value)||!enclosures(current.walls).some(r=>r.key===key)||(current.roomFinishes?.[key]||'none')===value)return;
  snapshot();setRoomFinish(current,key,value);draw();
  const drawer=$('#pcEditorDrawer',root);if(drawer&&!drawer.hidden&&drawer.dataset.panel==='checks')renderPlanDiagnostics();
  status('Pavimento actualizado en el plano y la maqueta. Pulsa Guardar.');return
 }
 if(id==='pcCatalog'){catalogKind=e.target.value;if(tool==='element')setTool('element');return}
 if(id==='pcPickFilter'){linkedWallGroup='';pickFilter=e.target.value;if(pending)finishPiece();selected=null;setTool('select');renderSelection();draw();status('Filtro de selección aplicado.');return}
 if(['pcLayerObjects','pcLayerInstallations','pcElementLabels','pcModelCutaway'].includes(id)){
  snapshot();if(id==='pcLayerObjects'||id==='pcLayerInstallations'){current.layers??={};current.layers[id==='pcLayerObjects'?'objects':'installations']=e.target.checked;if(selected?.kind==='element'&&!elementVisible(elements(current).find(o=>o.id===selected.id)||{})){selected=null;renderSelection()}}
  else if(id==='pcElementLabels')current.showElementLabels=e.target.checked;else current.modelCutaway=e.target.checked;
  draw();status('Vista actualizada. Pulsa Guardar para conservar los ajustes.');return
 }
 if(Object.hasOwn(drawingDefaults,e.target.id)){const n=Number(e.target.value);if(Number.isFinite(n)&&n>=0){current.drawingSettings=current.drawingSettings||{};current.drawingSettings[e.target.id]=n;status('Ajuste guardado con el plano al pulsar Guardar.')}return}if(e.target.hasAttribute?.('data-pc-room-name')){const key=e.target.dataset.pcRoomName;snapshot();current.roomNames=current.roomNames||{};current.roomNames[key]=e.target.value.trim();current.roomUseOverrides??={};const use=window.LQDDPlanDesigner?.labelType(current.roomNames[key]);if(use)current.roomUseOverrides[key]=use;else delete current.roomUseOverrides[key];draw();status('Nombre de estancia actualizado. Pulsa Guardar.');return}if(e.target.id==='pcRoomLabels'){setRoomOverlay(e.target.checked);return}if(e.target.id==='pcElementSelect'){choosePiece(e.target.value);closeEditorDrawer();return}if(e.target.id==='pcQuickAngle'){finishDoorAngle();return}if(e.target.id==='pcPhotosInput'){addPhotos(e.target.files);e.target.value=''}if(e.target.id==='pcSnap'||e.target.id==='pcSmartSnap'){snapEnabled=e.target.checked;$('#pcSnap',root).checked=snapEnabled;$('#pcSmartSnap',root).checked=snapEnabled;current.drawingSettings=current.drawingSettings||{};current.drawingSettings.snapEnabled=snapEnabled;draw()}if(e.target.id==='pcSnapStep'){snapStep=num(e.target.value,.1);current.drawingSettings=current.drawingSettings||{};current.drawingSettings.snapStep=snapStep;draw()}}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-pc-calibrate-wall'))return startCalibration(true);
 if(b.hasAttribute('data-pc-calibrate'))return startCalibration();
 if(b.hasAttribute('data-pc-confirm-scale')){
  if(!current.background?.graphicalScale)return;
  const drawer=$('#pcEditorDrawer',root),fromReview=drawer&&!drawer.hidden&&drawer.dataset.panel==='review';
  snapshot();current.background.scaleConfirmed=true;current.background.graphicalScale=false;render();draw();if(fromReview)showScanReview();status('Escala confirmada. Revisa las medidas en obra.');return;
 }
 if(b.hasAttribute('data-pc-custom-create'))return createCustomElement(b);
 if(b.hasAttribute('data-pc-custom-prompt')){const field=$('#pcCustomPrompt',root);field.value=customPrompt();field.hidden=false;field.select();navigator.clipboard?.writeText(field.value)?.catch(()=>{});return}
 if(b.dataset.pcCustomUse){const item=customLibrary().find(x=>x.libraryId===b.dataset.pcCustomUse);if(item)useCustomTemplate(item);return}
 if(b.dataset.pcCustomDelete){if(confirm('¿Eliminar este elemento de tu biblioteca? No se borrarán las piezas ya colocadas en planos.')&&saveCustomLibrary(customLibrary().filter(x=>x.libraryId!==b.dataset.pcCustomDelete)))renderCustomLibrary();return}
 if(b.dataset.pcCheckRoom)return locateDiagnosticRoom(b.dataset.pcCheckRoom);
 if(b.dataset.pcCheckId){closeEditorDrawer();selectElement(b.dataset.pcCheckKind,b.dataset.pcCheckId);return}
 if(b.dataset.pcDrawer)return openEditorDrawer(b.dataset.pcDrawer);
 if(b.hasAttribute('data-pc-room-parse'))return readRoomBuildText();
 if(b.hasAttribute('data-pc-room-voice'))return startRoomVoice(b);
 if(b.hasAttribute('data-pc-room-create'))return submitRoomBuilder(b);
 if(b.hasAttribute('data-pc-model-measure-all')){
  if(!reviewScan()||!ensureCalibrated()||!current.walls.length)return;
  const items=planMeasurements(current);if(!items.length)return;
  if(confirm('Enviar muros, suelos, huecos y muebles de todo el plano a Mediciones. Revisa las cantidades y añade los precios en los módulos de materiales y presupuesto. ¿Continuar?')&&persist())alert(window.LQDDImportPlanMeasurements(items,current.name).message);return;
 }
 if(b.hasAttribute('data-pc-model-furnish'))return furnishModel(b);
 if(b.hasAttribute('data-pc-design-generate'))return generateDesigner();
 if(b.dataset.pcDesignApply)return applyDesigner(b.dataset.pcDesignApply,false);
 if(b.dataset.pcDesignCopy)return applyDesigner(b.dataset.pcDesignCopy,true);
 if(b.hasAttribute('data-pc-design-colors')){snapshot();current.designColors=!current.designColors;draw();renderDesigner();return}
 if(b.hasAttribute('data-pc-scan-prev'))return moveScanGap(-1);
 if(b.hasAttribute('data-pc-scan-next'))return moveScanGap(1);
 if(b.dataset.pcScanView){scanZoom=b.dataset.pcScanView==='zoom';renderScanReview();draw();return}
 if(b.hasAttribute('data-pc-scan-locate'))return locateScanGap();
 if(b.dataset.pcScanDoor)return acceptScanGap(b.dataset.pcScanDoor,'door');
 if(b.dataset.pcScanWindow)return acceptScanGap(b.dataset.pcScanWindow,'window');
 if(b.dataset.pcScanIgnore)return ignoreScanGap(b.dataset.pcScanIgnore);
 if(b.hasAttribute('data-pc-scan-review'))return reviewScan();
 if(b.hasAttribute('data-pc-background-toggle'))return toggleOriginalReference();

 if(b.hasAttribute('data-pc-drawer-close')){if($('#pcEditorDrawer',root)?.dataset?.panel==='model'&&returnToModelOverview())return;return closeEditorDrawer()}
 if(b.hasAttribute('data-pc-room-overlay'))return setRoomOverlay(!roomOverlay);
 if(b.matches('[data-pc-template],[data-pc-place-element],[data-pc-trace-kind],[data-pc-trace],[data-pc-detect],[data-pc-tool]'))closeEditorDrawer();
 if(b.hasAttribute('data-pc-tech-image')||b.hasAttribute('data-pc-tech-print')){return exportTechnical(b.hasAttribute('data-pc-tech-print'))}
 if(b.hasAttribute('data-pc-piece-measure')){if(!reviewScan())return;const items=planPieceMeasurements(current,$('#pcMeasureScope',root).value);if(!items.length)return status('No hay piezas de este tipo.',true);if(persist())alert(window.LQDDImportPlanMeasurements(items,current.name).message);return}
 if(b.dataset.pcTemplate){if(pending)finishPiece();return startTemplate(b.dataset.pcTemplate)}
 if(b.hasAttribute('data-pc-group-edit-walls'))return editGroupWalls();
 if(b.hasAttribute('data-pc-select-group'))return selectGroupMode();
 if(b.hasAttribute('data-pc-group-old'))return groupOldContour();
 if(b.hasAttribute('data-pc-duplicate-group'))return duplicateGroup();
 if(b.hasAttribute('data-pc-rotate-group'))return rotateGroup(Number(b.dataset.pcRotateGroup));
 if(b.hasAttribute('data-pc-apply-thickness'))return applySelectedThickness();
 if(b.hasAttribute('data-pc-apply-group'))return applyGroup();
 if(b.hasAttribute('data-pc-align-wall'))return alignWallEnds();
 if(b.hasAttribute('data-pc-wall-links'))return toggleWallLinks();
 if(b.hasAttribute('data-pc-align-element'))return alignFurniture();
 if(b.hasAttribute('data-pc-place-element')){if(pending)finishPiece();catalogKind=$('#pcCatalog',root).value;return toggleDrawingTool('element')}
 if(b.hasAttribute('data-pc-lintel-save'))return applyLintel();
  if(b.hasAttribute('data-pc-lintel-remove'))return applyLintel(true);
  if(b.hasAttribute('data-pc-apply-element')){applyElement();return}
 if(b.hasAttribute('data-pc-duplicate-element')){duplicateElement();return}
 if(b.hasAttribute('data-pc-rotate-element'))return rotateFurniture(Number(b.dataset.pcRotateElement)||90);
 if(b.hasAttribute('data-pc-image')){if(!ensureCalibrated())return;if(!current.walls.length&&!elements(current).length)return status('Añade piezas antes de exportar.',true);if(pending)finishPiece();const old=[scale,panX,panY,selected];selected=null;fitPlan(false);draw({clean:true});const a=document.createElement('a');a.href=$('#pcCanvas',root).toDataURL('image/png');a.download=current.name+'_2D.png';a.click();[scale,panX,panY,selected]=old;draw();return}
 if(b.id==='pcApplyQuickWidth'){applyQuickWidth();return}
 if(b.hasAttribute('data-pc-catalog-menu')){setCatalogOpen(b.getAttribute('aria-expanded')!=='true');drawModel();return}
 if(b.hasAttribute('data-pc-catalog-group')){const group=b.closest('.pc-real-catalog-group'),items=group?.querySelector('.pc-real-catalog-items');if(items){const open=items.hidden;items.hidden=!open;b.setAttribute('aria-expanded',String(open));}return;}
 if(b.dataset.pcRealCatalog)return chooseRealisticCatalog(b.dataset.pcRealCatalog);
 if(b.dataset.pcWallColor&&realisticEdit==='paint'){setWallBrush(b.dataset.pcWallColor);return applyWallBrush()}
  if(b.dataset.pcRealEdit)return realisticAction(b.dataset.pcRealEdit);
  if(b.hasAttribute('data-pc-overview-edit')){toggleOverviewEdit();return}
 if(b.hasAttribute('data-pc-realistic-eye')){if(returnToModelOverview())return;stopEyeWalk();overviewCamera={mode:modelMode,preset:modelPreset,yaw:modelYaw,pitch:modelPitch,view:{...modelView}};realisticSelected='';realisticWall='';realisticEdit='';realisticEditMessage='';realisticPaintReady=false;realisticCameraOpen=false;modelMode='realistic';realisticEye=true;modelYaw=45;modelPitch=52;modelView={zoom:1,x:0,y:0};drawModel();return}
 if(b.dataset.pcModelMode){if(realisticEye)return;clearPaintTargetForView();modelPreset=b.dataset.pcModelMode;modelMode='realistic';modelView={zoom:1,x:0,y:0};modelYaw=modelPreset==='top'?0:45;modelPitch=modelPreset==='top'?88:modelPreset==='construction'?72:52;refreshModelControls();drawModel();return}
 if(b.dataset.pcModelZoom){const action=b.dataset.pcModelZoom;modelView=action==='reset'?{zoom:1,x:0,y:0}:modelZoomAt({zoom:modelView.zoom,x:0,y:0},modelView.zoom*(action==='in'?1.3:1/1.3));drawModel();return}
 if(b.dataset.pcModelTurn!==undefined){modelYaw=(modelYaw+Number(b.dataset.pcModelTurn)+360)%360;drawModel();return}
 if(b.hasAttribute('data-pc-model-image')){if(!ensureCalibrated())return;if(!current.walls.length&&!elements(current).some(o=>!elementInfo(o)[6]))return status('Añade piezas antes de guardar una imagen.',true);if(modelMode==='realistic'){const url=realisticModule?.capture($('#pcRealisticCanvas',root));if(!url)return status('Espera a que termine de cargar la vista realista.',true);const link=document.createElement('a');link.href=url;link.download=current.name+'_realista.png';link.click();return}const exportCanvas=document.createElement('canvas');drawModel(exportCanvas);const a=document.createElement('a');a.href=exportCanvas.toDataURL('image/png');a.download=current.name+'_3D.png';a.click();return}
 if(b.dataset.pcTraceKind){if(pending)finishPiece();const kind=b.dataset.pcTraceKind;if(tool==='trace'&&traceKind!==kind){traceKind=kind;setTool('trace');draw();return}traceKind=kind;return toggleDrawingTool('trace')}
 if(b.hasAttribute('data-pc-opening-snap'))return snapSelectedOpening();
 if(b.dataset.pcDoorPreset)return applyDoorPreset(b.dataset.pcDoorPreset);
 
 if(b.matches('[data-pc-trace],[data-pc-detect]')){
  if(b.hasAttribute('data-pc-detect'))return propose();
  if(tool==='trace'&&traceKind!=='wall'){traceKind='wall';setTool('trace');draw();return}traceKind='wall';return toggleDrawingTool('trace')
 }
 if(pending&&b.dataset.pcTool)finishPiece();
 if(b.dataset.pcTool){return toggleDrawingTool(b.dataset.pcTool)}

 if(b.hasAttribute('data-pc-listen')){startVoice();return}
 if(b.hasAttribute('data-pc-stop')){if(recognition){recognition.stop();recognition=null}return}
 if(b.hasAttribute('data-pc-apply-voice')){applyVoiceCommands();return}
 if(b.dataset.pcPhotoDelete){current.photos=(current.photos||[]).filter(p=>p.id!==b.dataset.pcPhotoDelete);renderPhotos();if(persist()&&!current.photos.length)$('#pcPhotos',root)?.closest('details')?.remove();return}
 if(b.hasAttribute('data-pc-copy')){
  setEditorExpanded(false);
  window.LQDDChooseProject(p=>{
   if(p.id===projectId)return persist();
   try{
    const key=STORE+p.id,other=JSON.parse(localStorage.getItem(key)||'[]');
    if(other.some(x=>x.id===current.id)&&!confirm('¿Actualizar el plano de destino?'))return false;
    localStorage.setItem(key,JSON.stringify([current,...other.filter(x=>x.id!==current.id)]));window.LQDDPlanSavedInProject?.(p.id);
    status('Plano guardado en '+p.name);
   }catch{status('No se pudo guardar el plano.',true);return false}
  });return
 }
 if(b.hasAttribute('data-pc-paper'))return printPlan();
 if(b.hasAttribute('data-pc-floors')){
  if(!reviewScan())return;
  const rooms=enclosures(current.walls),inside=rooms.map(r=>roomInterior(r,current.walls));
  if(!rooms.length)return status('Primero cierra una estancia.',true);
  if(current.floorInside&&inside.some(r=>!r))return status('Hay estancias cuyo interior no se puede estimar con seguridad. Revisa los contornos o desmarca el método interior en Estancias y superficies.',true);
  const items=floorMeasurements(current);
  const question=current.floorInside?'Se medirán los interiores estimados descontando el grosor de los muros, sin descontar pilares ni irregularidades. Comprueba las medidas en obra. ¿Continuar?':'Se medirán los suelos entre ejes, sin restar espesores. Comprueba las medidas interiores antes de comprar.';
  if(confirm(question)&&persist())alert(window.LQDDImportPlanMeasurements(items,current.name).message);
  return
 }
 if(b.hasAttribute('data-pc-measure')){
  if(!reviewScan()||!current.walls.length||!persist())return;
  const items=wallMeasurements(current);
  const result=window.LQDDImportPlanMeasurements(items,current.name);alert(result.message);return
 }
 if(b.hasAttribute('data-pc-save')){if(pending)finishPiece();current.name=$('#pcName',root).value.trim()||'Plano sin título';current.updatedAt=new Date().toISOString();persist();return}
 if(b.hasAttribute('data-pc-apply-wall')){applyWall();return}
 if(b.hasAttribute('data-pc-apply-opening')){applyOpening();return}
 if(b.hasAttribute('data-pc-delete-selected')){removeSelected();return}
 if(b.hasAttribute('data-pc-new')){if(!keepBeforeSwitch())return;current=fresh('Plano nuevo');roomOverlay=false;selected=null;undoStack=[];redoStack=[];pickFilter='all';render();fitPlan();return}
 if(b.dataset.pcOpen)return openSavedPlan(b.dataset.pcOpen);
 if(b.dataset.pcDelete)return deleteSavedPlan(projectId,b.dataset.pcDelete);
 if(b.hasAttribute('data-pc-undo'))return historyStep(false);
 if(b.hasAttribute('data-pc-redo'))return historyStep(true);
 if(b.hasAttribute('data-pc-fit')){fitPlan();return}
 if(b.hasAttribute('data-pc-full')){setEditorExpanded(!root.classList.contains('pc-expanded'));return}
 if(b.dataset.pcZoom){const next=Math.max(1,Math.min(300,scale*(b.dataset.pcZoom==='in'?1.25:.8)));panX*=next/scale;panY*=next/scale;scale=next;draw();return}
}
function mount(){const target=$('#planCreatorMount');if(!target?.closest('details')?.open)return;const id=window.LQDDPlanCreatorProjectId?.();if(!id)return;if(root===target&&projectId===id)return;if(root&&current&&projectId)checkpoint(true);root=target;roomOverlay=false;root.classList.toggle('pc-expanded',!!window.matchMedia?.('(max-width: 720px)').matches);panX=panY=0;scale=64;projectId=id;tool='select';selected=null;pickFilter='all';undoStack=[];redoStack=[];read();render();if(!restoredView)fitPlan();if(restoredDraft&&planHasContent(current))status('Borrador recuperado. Pulsa Guardar cuando termines.');}
window.LQDDOpenPlanMeasurement=(planId,elementId)=>{
 const panel=$('#planCreatorPanel');if(!panel)return false;
 panel.open=true;mount();const next=plans.find(p=>p.id===planId);if(!next)return false;
 if(current.id!==planId){if(!keepBeforeSwitch())return false;current=structuredCopy(next);undoStack=[];redoStack=[];pickFilter='all';selected=null;render()}
 if(pending)finishPiece();fitPlan();
 const piecePrefix=planId+'-piece-',wallPrefix=planId+'-';let piece=null;
 if(String(elementId).startsWith(piecePrefix)){const id=elementId.slice(piecePrefix.length);piece=current.openings.some(o=>o.id===id)?{kind:'opening',id}:elements(current).some(o=>o.id===id)?{kind:'element',id}:null}
 else if(String(elementId).startsWith(wallPrefix)){const id=elementId.slice(wallPrefix.length);if(current.walls.some(w=>w.id===id))piece={kind:'wall',id}}
 if(piece){pickFilter='all';$('#pcPickFilter',root).value='all';if(piece.kind==='element'&&!elementVisible(elements(current).find(o=>o.id===piece.id))){snapshot();current.layers??={};current.layers[layerOf(elements(current).find(o=>o.id===piece.id))]=true;render()}
  if(piece.kind==='wall'&&current.walls.some(w=>w.id===piece.id&&w.groupId)){pickFilter='walls';$('#pcPickFilter',root).value='walls';linkedWallGroup=''}setTool('select');selectElement(piece.kind,piece.id);openEditorDrawer('properties');status('Pieza vinculada · ajusta las medidas y vuelve a enviarla a Mediciones.');}
 else status('Plano de origen abierto. Selecciona la estancia o pieza y vuelve a enviar sus medidas.');
 if(!root.classList.contains('pc-expanded'))panel.scrollIntoView({block:'start'});return true;
};
document.addEventListener('toggle',event=>{
 if(event.target.id!=='planCreatorPanel')return;
 if(event.target.open){mount();if(root&&window.matchMedia?.('(max-width: 720px)').matches&&!root.classList.contains('pc-expanded'))setEditorExpanded(true);draw()}else{drag=null;checkpoint(true);root?.classList.remove('pc-expanded')}
},true);
window.LQDDPlanCheckpoint=()=>{if(root?.isConnected&&current)checkpoint(true)};
window.LQDDPlanSuspend=()=>{releaseRealistic();customTemplate=null;catalogKind='sofa';customImageCache.clear();root=null;current=null;plans=[];projectId='';lastCheckpoint='';selected=null;pending=null;drag=null;};
window.LQDDPlanForgetDraft=id=>{if(projectId===id){releaseRealistic();root=null;current=null;projectId='';lastCheckpoint=''}try{localStorage.removeItem(DRAFT_STORE+id)}catch{}};
const observer=new MutationObserver(()=>{const target=$('#planCreatorMount');if(root&&root!==target){checkpoint(true);releaseRealistic();root=null;}if(target&&window.LQDDPlanCreatorProjectId?.())mount()});
window.addEventListener('pagehide',()=>{if(root&&current)checkpoint(true)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&root&&current)checkpoint(true)});
document.addEventListener('DOMContentLoaded',()=>{observer.observe(document.body,{childList:true,subtree:true});renderSavedOverview();mount()});
window.addEventListener('resize',()=>{if(root){if(controlZoom>1.01)applyControlZoom($('.pc-tool-dock',root),controlZoom);draw()}});
})();
