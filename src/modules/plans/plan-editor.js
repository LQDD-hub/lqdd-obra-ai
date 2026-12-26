/* LQDD OBRA AI · Editor geométrico de planos */
(()=>{'use strict';
const $=s=>document.querySelector(s);
let stage=null,base=null,layer=null,ctx=null,rooms=[],objects=[],draft=[],scale=null,mode='idle',drag=null,source='',pageKey='',cvLoading=null,candidates=[],history=[],future=[],mountedBase=null,loadedKey='',touchPointers=new Set(),touchPinching=false,touchStartDraftLength=0,lastDrawMode='room',awaitingPoint=false,openingCandidates=[],focusMeasure='',doorSliderActive=false;
const key=()=> 'lqdd-plan-editor-v4:'+stage.dataset.fileKey+'|'+pageKey;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t,error=false){const n=$('#lqddEditorStatus');if(n){n.textContent=t;n.dataset.kind=error?'error':'ok'}}
function area(p){let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=p[j].x*p[i].y-p[i].x*p[j].y;return Math.abs(a/2)}
function length(p){let n=0;for(let i=1;i<p.length;i++)n+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);return n}
function closedLength(p){return length([...p,p[0]])}
function center(p){return{x:p.reduce((s,v)=>s+v.x,0)/p.length,y:p.reduce((s,v)=>s+v.y,0)/p.length}}
function pointOnSegment(p,a,b,tol=3){const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return Math.hypot(p.x-a.x,p.y-a.y)<=tol;const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l2));return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy))<=tol}
function pointInRoom(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i];if(pointOnSegment(p,a,b,4))return true;if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside}
function openingBelongsToRoom(o,r){return o.roomName===r.name&&o.points?.length>=2&&o.points.every(p=>pointInRoom(p,r.points))}
function mpx(){return scale||0}
function roomMetrics(r){const floor=area(r.points)*mpx()**2,perimeter=closedLength(r.points)*mpx(),height=Number(r.height)>0?Number(r.height):null,openings=objects.filter(o=>(o.type==='door'||o.type==='window')&&openingBelongsToRoom(o,r)&&Number(o.width)>0&&Number(o.height)>0),openingArea=openings.reduce((n,o)=>n+Number(o.width)*Number(o.height),0),gross=height===null?null:perimeter*height;return{area:floor,perimeter,height,wallGross:gross,openingArea,wallNet:gross===null?null:Math.max(0,gross-openingArea)}}
function snapshot(){return JSON.stringify({rooms,objects,scale})}
function remember(){history.push(snapshot());if(history.length>80)history.shift();future=[]}
function restore(v){try{const d=JSON.parse(v);rooms=d.rooms||[];objects=d.objects||[];scale=d.scale||null;paint();list()}catch{}}
function undo(){if(!history.length)return;future.push(snapshot());restore(history.pop());save(false);msg('Cambio deshecho.')}
function redo(){if(!future.length)return;history.push(snapshot());restore(future.pop());save(false);msg('Cambio recuperado.')}
function save(notify=true){try{const id=window.LQDDPlanCreatorProjectId?.();if(!id||!stage||JSON.parse(stage.dataset.fileKey)[0]!==id)return false;localStorage.setItem(key(),JSON.stringify({rooms,objects,scale,pdfScale:Number(base?.dataset?.pdfScale)||undefined,updatedAt:new Date().toISOString()}));if(notify)msg('Copia editable guardada en este dispositivo.')}catch{msg('No se pudo guardar en este dispositivo.',true)}}
function load(){try{const d=JSON.parse(localStorage.getItem(key())||'{}');rooms=Array.isArray(d.rooms)?d.rooms:[];objects=Array.isArray(d.objects)?d.objects:[];scale=Number(d.scale)>0?Number(d.scale):null}catch{rooms=[];objects=[];scale=null}candidates=[];openingCandidates=[];history=[];future=[]}
function baseElement(){return stage?.querySelector('canvas.plan-pdf-canvas, img.plan-viewer-image')||null}
function fit(){if(!base||!layer)return;const r=base.getBoundingClientRect(),s=stage.getBoundingClientRect();layer.style.left=(r.left-s.left+stage.scrollLeft)+'px';layer.style.top=(r.top-s.top+stage.scrollTop)+'px';layer.width=base instanceof HTMLCanvasElement?base.width:(base.naturalWidth||r.width);layer.height=base instanceof HTMLCanvasElement?base.height:(base.naturalHeight||r.height);layer.style.width=r.width+'px';layer.style.height=r.height+'px';paint()}
function drawPath(p,color,fill,closed=false,highlight=false){if(!p?.length)return;ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));if(closed)ctx.closePath();ctx.strokeStyle=color;ctx.fillStyle=fill;ctx.lineWidth=Math.max(2,layer.width/1000*2)*(highlight?1.8:1);if(closed)ctx.fill();ctx.stroke();p.forEach((v,i)=>{const displayScale=layer.width/Math.max(1,layer.getBoundingClientRect().width);ctx.beginPath();ctx.arc(v.x,v.y,Math.max(i===0?4.5:3.5,(i===0?6:4.5)*displayScale),0,Math.PI*2);ctx.fillStyle=i===0?'#62e6bd':'#ffbf4a';ctx.fill();ctx.lineWidth=Math.max(1.2,layer.width/1800);ctx.strokeStyle='#17283b';ctx.stroke()})}
function resizePath(pts,meters,factor){
 const total=length(pts)*factor;
 if(!(meters>0&&total>0&&Number.isFinite(meters)))return null;
 const a=pts[0],ratio=meters/total;
 return pts.map(p=>({x:a.x+(p.x-a.x)*ratio,y:a.y+(p.y-a.y)*ratio}));
}
function doorAngle(value){const n=Number(value);return value===null||value===undefined||value===''||!Number.isFinite(n)?90:Math.max(0,Math.min(180,n))}
function doorGeometry(a,b,door){
 const pivot=door.reverse?b:a,end=door.reverse?a:b,radius=Math.hypot(end.x-pivot.x,end.y-pivot.y),start=Math.atan2(end.y-pivot.y,end.x-pivot.x),sweep=(door.flip?-1:1)*doorAngle(door.swingAngle)*Math.PI/180;
 return {pivot,end,radius,start,sweep,leaf:{x:pivot.x+radius*Math.cos(start+sweep),y:pivot.y+radius*Math.sin(start+sweep)}}
}
function editShape(o){
 if(!o)return;
 const hole=['door','window'].includes(o.type),door=o.type==='door';
 const d=document.createElement('dialog');
 d.className='dialog save-target';
 const label=door?'Puerta':hole?'Ventana':o.type==='wall'?'Tabique':'Cota';
 const size=hole&&o.width?o.width:scale?+(length(o.points)*scale).toFixed(3):'';
 d.innerHTML='<form><h2>'+label+'</h2><label>Estancia<select name="room"><option value="">Sin asignar</option></select></label>'+
 (scale||hole?'<label>'+(hole?'Ancho':'Longitud total')+' (m)<input name="meters" type="number" step="any" min="0.001" required></label>':'')+
 (!scale?'<small>Calibra la escala para ajustar el dibujo en metros.</small>':'')+
 (hole?'<label>Alto (m)<input name="high" type="number" step="any" min="0.001" required></label>':'')+
 (door?'<label>Bisagra<select name="hinge"><option>Izquierda · inicio del trazo</option><option>Derecha · final del trazo</option></select></label><label>Sentido de apertura<select name="swing"><option>Horario</option><option>Antihorario</option></select></label><label>Ángulo de apertura (0° cerrada – 180° abierta)<input name="swingAngle" type="number" step="1" min="0" max="180" required></label>':'')+
 '<p role="status"></p><div class="form-actions"><button type="button" class="secondary-button">Cancelar</button><button class="primary-button">Guardar</button></div></form>';
 const f=d.querySelector('form'),v=f.elements;
 for(const name of new Set([...rooms.map(r=>r.name),o.roomName].filter(Boolean)))v.room.add(new Option(name,name));
 v.room.value=o.roomName||'';
 if(v.meters)v.meters.value=size;
 if(hole)v.high.value=o.height||(door?2.1:1.2);
 if(door){v.hinge.selectedIndex=+!!o.reverse;v.swing.selectedIndex=+!!o.flip;v.swingAngle.value=doorAngle(o.swingAngle)}
 f.querySelector('button').onclick=()=>d.close();
 d.onclose=()=>d.remove();
 f.onsubmit=e=>{
  e.preventDefault();
  const meters=v.meters?.valueAsNumber;
  const pts=scale&&(meters!==size||hole)?resizePath(o.points,meters,scale):o.points;
  if(!pts||pts.some(p=>p.x<0||p.y<0||p.x>layer.width||p.y>layer.height)){
   d.querySelector('p').textContent='El trazo no cabe en el plano. Mueve el punto inicial o cambia la medida.';return
  }
  remember();o.roomName=v.room.value;o.points=pts;
  if(hole){o.width=meters;o.height=v.high.valueAsNumber}
  if(door){o.reverse=!!v.hinge.selectedIndex;o.flip=!!v.swing.selectedIndex;o.swingAngle=doorAngle(v.swingAngle.valueAsNumber)}
  save();list();d.close();msg('Elemento actualizado.');
 };
 (document.fullscreenElement||document.body).append(d);d.showModal();
}
function dimensionText(pts,initial,manual){
 if(!pts||pts.length<2)return 'Marca otro punto';
 const n=length(pts)*(scale||1),delta=n-initial;
 const fmt=v=>v.toFixed(scale?2:0).replace('.',',');
 return (scale?fmt(n)+' m':manual?String(manual).replace('.',',')+' m':fmt(n)+' px')+
 (Math.abs(delta)>=(scale ? 0.005:1)?' ('+(delta>0?'+':'')+fmt(delta)+(scale?' m':' px')+')':'');
}
function dimensionTag(pts,initial,manual){
 if(!pts||pts.length<2)return;
 const a=pts[pts.length-2],b=pts[pts.length-1],k=layer.width/Math.max(1,layer.getBoundingClientRect().width),text=dimensionText(pts,initial,manual);
 ctx.save();ctx.font='bold '+13*k+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 const w=ctx.measureText(text).width+14*k,x=Math.max(w/2,Math.min(layer.width-w/2,(a.x+b.x)/2)),y=Math.max(13*k,Math.min(layer.height-13*k,(a.y+b.y)/2-22*k));
 ctx.fillStyle='#10283e';ctx.fillRect(x-w/2,y-11*k,w,22*k);ctx.fillStyle='#fff';ctx.fillText(text,x,y);ctx.restore();
}
const dimensionName=type=>({room:'Estancia',wall:'Muro',door:'Puerta',window:'Ventana',dimension:'Cota',calibrate:'Escala'}[type]||'Elemento');
function dimensionEntries(){
 const counts={};
 const rows=rooms.map((r,i)=>({key:'r:'+i,label:(r.name||'Estancia '+(i+1))+' · '+(scale?roomMetrics(r).area.toFixed(2).replace('.',',')+' m²':'sin escala')}));
 objects.forEach((o,i)=>{
  counts[o.type]=(counts[o.type]||0)+1;
  rows.push({key:'o:'+i,label:dimensionName(o.type)+' '+counts[o.type]+' · '+dimensionText(o.points,drag?.kind==='object'&&drag.oi===i?drag.start:undefined,o.width)})
 });
 if(draft.length)rows.push({key:'draft',label:dimensionName(mode)+' · '+dimensionText(draft,drag?.kind==='draft'?drag.start:undefined)});
 return rows;
}
function currentDimension(){
 if(drag?.kind==='object')return 'o:'+drag.oi;
 if(drag?.kind==='room')return 'r:'+drag.ri;
 if(draft.length)return 'draft';
 return focusMeasure;
}
function focusedDoor(){const key=currentDimension();return key?.startsWith('o:')&&objects[Number(key.slice(2))]?.type==='door'?objects[Number(key.slice(2))]:null}
function suggestedRegion(ratio=scale||base?.lqddGraphicalScale?.ratio){
 const reader=window.LQDDPlanImport,designer=window.LQDDPlanDesigner;if(!base||!reader||!designer||!ratio)return null;
 return base.lqddAreaRegion||reader.dwellingRegion(base.lqddRoomLabels||[],ratio,base.naturalWidth||base.width,base.naturalHeight||base.height,designer.labelType);
}
function advancedOpen(){return !!$('#lqddAdvanced')?.open}
function syncViewerControls(){
 const advanced=advancedOpen(),calibrating=mode==='calibrate';
 const bar=$('#lqddDimensionBar');if(bar)bar.hidden=!advanced;
 layer?.classList?.toggle('is-reference',!advanced&&!calibrating);
 const badge=$('#lqddScaleState'),proposal=base?.lqddGraphicalScale;if(badge)badge.textContent=scale?'Escala calibrada · lista para editar':proposal?proposal.source+(proposal.verified?'':' · confirmar'):'Escala sin calibrar';
 const hint=$('#lqddImportScope');if(hint){const r=suggestedRegion();hint.hidden=!r;if(r)$('#lqddScopeLabel').textContent='Usar solo la zona de vivienda ('+r.labels+' rótulos detectados)'}
 const cancel=$('#lqddCalibrationCancel');if(cancel)cancel.hidden=!(calibrating||!$('#lqddScaleForm')?.hidden);
}
function updateDoorQuick(){
 const bar=$('#lqddDoorQuick');if(!bar)return;
 const door=focusedDoor();bar.hidden=!door||!!$('#lqddDimensionBar')?.hidden;if(!door)return;
 $('#lqddDoorHinge').textContent=door.reverse?'Bisagra: derecha':'Bisagra: izquierda';
 $('#lqddDoorSide').textContent=door.flip?'Giro: antihorario':'Giro: horario';
 const angle=doorAngle(door.swingAngle);$('#lqddDoorAngle').value=angle;$('#lqddDoorDegrees').textContent=angle+'°';
}
function updateDimensionStrip(){
 const select=$('#lqddDimensionSelect');if(!select)return;
 const rows=dimensionEntries(),wanted=currentDimension();
 let active=rows.find(x=>x.key===wanted)||rows.at(-1);
 if(active&&active.key!=='draft')focusMeasure=active.key;
 const items=rows.length?rows:[{key:'',label:'Sin cotas · selecciona o dibuja'}];
 // Only rebuild options when their identities change. During a drag, update the active text in place.
 if(select.options.length!==items.length||items.some((item,i)=>select.options[i]?.value!==item.key)){
  select.replaceChildren(...items.map(item=>new Option(item.label,item.key)));
 }else items.forEach((item,i)=>{if(select.options[i].text!==item.label)select.options[i].text=item.label});
 select.value=active?.key||'';select.title=active?.label||'';select.disabled=!rows.length;
 updateDoorQuick();
}
function paint(exportLabels=false){
 if(!ctx||!layer)return;
 ctx.clearRect(0,0,layer.width,layer.height);
 if(!exportLabels){
  syncViewerControls();
  if(!advancedOpen()){
   if(mode==='calibrate')drawPath(draft,'#e99b22','rgba(233,155,34,.10)',false);
   updateDimensionStrip();return;
  }
 }
 const active=currentDimension();
 rooms.forEach((r,i)=>{
  drawPath(r.points,'#00a879','rgba(0,190,130,.18)',true,!exportLabels&&active==='r:'+i);
  if(exportLabels){const c=center(r.points),m=roomMetrics(r);ctx.fillStyle='#075c46';ctx.font='bold '+Math.max(14,layer.width/65)+'px sans-serif';ctx.textAlign='center';ctx.fillText(r.name,c.x,c.y);if(scale)ctx.fillText(m.area.toFixed(2)+' m²',c.x,c.y+Math.max(18,layer.width/55))}
 });
 objects.forEach((o,i)=>{
  const col=o.type==='wall'?'#ff9b35':o.type==='door'?'#168fe5':o.type==='window'?'#a77cff':'#ffe36a',pts=o.points||[];
  if((o.type==='door'||o.type==='window')&&pts.length>=2){
   const a=pts[0],b=pts[pts.length-1],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
   ctx.save();ctx.lineCap='square';ctx.lineWidth=Math.max(9,layer.width/150);ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
   if(o.type==='window'){
    ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,layer.width/650);ctx.beginPath();
    ctx.moveTo(a.x+nx*4,a.y+ny*4);ctx.lineTo(b.x+nx*4,b.y+ny*4);ctx.moveTo(a.x-nx*4,a.y-ny*4);ctx.lineTo(b.x-nx*4,b.y-ny*4);ctx.stroke();ctx.restore()
   }else{
    const {pivot,end,radius,start,sweep,leaf}=doorGeometry(a,b,o);
    ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,layer.width/700);ctx.beginPath();
    ctx.moveTo(pivot.x,pivot.y);ctx.lineTo(leaf.x,leaf.y);
    if(radius>0&&sweep!==0){ctx.moveTo(end.x,end.y);ctx.arc(pivot.x,pivot.y,radius,start,start+sweep,sweep<0)}
    ctx.stroke();ctx.restore()
   }
  }
  drawPath(pts,col,'rgba(0,0,0,0)',false,!exportLabels&&active==='o:'+i);
  if(exportLabels&&(o.type==='door'||o.type==='window')&&pts.length){const c=pts[Math.floor(pts.length/2)];ctx.fillStyle=col;ctx.font='bold 16px sans-serif';ctx.fillText(o.type==='door'?'P':'V',c.x,c.y-8)}
 });
 drawPath(draft,'#e99b22','rgba(233,155,34,.10)',false);
 openingCandidates.forEach(o=>{drawPath(o.points,o.type==='window'?'#38bdf8':'#fb923c','rgba(0,0,0,0)',false);if(exportLabels){const c=center(o.points);ctx.fillStyle=o.type==='window'?'#087eaa':'#a34b12';ctx.font='bold 14px sans-serif';ctx.fillText(o.type==='window'?'VENTANA?':'PUERTA?',c.x,c.y-10)}});
 candidates.forEach((p,i)=>{drawPath(p,'#2688ff','rgba(38,136,255,.09)',true);if(exportLabels){const c=center(p);ctx.fillStyle='#0753a1';ctx.font='bold 14px sans-serif';ctx.fillText('Detectada '+(i+1),c.x,c.y)}});
 if(exportLabels){
  objects.forEach((o,i)=>dimensionTag(o.points,drag?.oi===i?drag.start:undefined,o.width));
  if(mode!=='calibrate')dimensionTag(draft,drag?.start)
 }else updateDimensionStrip()
}
function mountDimensionControls(layout,viewerStage){
 const bar=document.createElement('div');bar.className='plan-dimension-strip';bar.id='lqddDimensionBar';
 bar.innerHTML='<label for="lqddDimensionSelect">Cotas</label><select id="lqddDimensionSelect" aria-label="Cotas del plano"><option value="">Sin cotas · selecciona o dibuja</option></select>';
 layout.insertBefore(bar,viewerStage);
 const quick=document.createElement('div');quick.id='lqddDoorQuick';quick.className='plan-door-quick';quick.hidden=true;
 quick.innerHTML='<div class="plan-door-buttons"><button type="button" class="small-button" id="lqddDoorHinge">Bisagra: izquierda</button><button type="button" class="small-button" id="lqddDoorSide">Giro: horario</button></div><label class="plan-angle-control">Apertura <input id="lqddDoorAngle" type="range" min="0" max="180" step="1" value="90" aria-label="Ángulo de apertura"><output id="lqddDoorDegrees">90°</output></label>';
 viewerStage.after(quick);
 $('#lqddDimensionSelect').onchange=e=>{focusMeasure=e.target.value;paint()};
 const toggle=key=>{const door=focusedDoor();if(!door)return;remember();door[key]=!door[key];save(false);list()};
 $('#lqddDoorHinge').onclick=()=>toggle('reverse');$('#lqddDoorSide').onclick=()=>toggle('flip');
 $('#lqddDoorAngle').oninput=e=>{const door=focusedDoor();if(!door)return;if(!doorSliderActive){remember();doorSliderActive=true}door.swingAngle=doorAngle(e.target.value);paint()};
 const commit=()=>{if(!doorSliderActive)return;doorSliderActive=false;save(false);list()};
 $('#lqddDoorAngle').onchange=commit;$('#lqddDoorAngle').onblur=commit;
}
function point(e){const r=layer.getBoundingClientRect();return{x:(e.clientX-r.left)*layer.width/r.width,y:(e.clientY-r.top)*layer.height/r.height}}
function section(title,items,empty){return '<details class="lqdd-editor-group"><summary>'+title+' <small>'+items.length+'</small></summary><div class="lqdd-editor-group-body">'+(items.join('')||'<p class="field-help">'+empty+'</p>')+'</div></details>'}
function list(){const el=$('#lqddEditorRooms');if(!el)return;
const row=(title,detail,buttons='')=>'<article class="lqdd-editor-row"><div><b>'+esc(title)+'</b><small>'+esc(detail)+'</small></div><div class="lqdd-editor-actions">'+buttons+'</div></article>';
const roomRows=rooms.map((r,i)=>{const m=roomMetrics(r),assigned=objects.filter(o=>o.roomName===r.name),doors=assigned.filter(o=>o.type==='door').length,windows=assigned.filter(o=>o.type==='window').length,walls=assigned.filter(o=>o.type==='wall').length;const measure=scale?m.area.toFixed(2)+' m² de suelo · perímetro '+m.perimeter.toFixed(2)+' m':'Superficie pendiente: calibra la escala';return row(r.name,measure+' · '+walls+' tabiques/paredes · '+doors+' puertas · '+windows+' ventanas','<button type="button" data-room-edit="'+i+'">Editar estancia</button><button type="button" data-room-del="'+i+'">Eliminar</button>')});
const groups=[['Estancias',roomRows,'Aún no has delimitado estancias.'],['Tabiques y paredes',objects.map((o,i)=>({o,i})).filter(x=>x.o.type==='wall').map(({o,i})=>row(o.roomName?'En '+o.roomName:'Pared sin estancia asignada',scale?(length(o.points)*scale).toFixed(2)+' m lineales':'Longitud pendiente de calibrar','<button type="button" data-obj-edit="'+i+'">Editar</button><button type="button" data-obj-del="'+i+'">Eliminar</button>')),'No hay tabiques o paredes dibujados.'],['Puertas',objects.map((o,i)=>({o,i})).filter(x=>x.o.type==='door').map(({o,i})=>row(o.roomName?'Puerta · '+o.roomName:'Puerta sin estancia asignada',(o.width&&o.height?o.width+' × '+o.height+' m · ':'')+(scale?(length(o.points)*scale).toFixed(2)+' m de trazo':'Dimensiones pendientes'),'<button type="button" data-obj-edit="'+i+'">Editar</button><button type="button" data-obj-del="'+i+'">Eliminar</button>')),'No hay puertas registradas.'],['Ventanas',objects.map((o,i)=>({o,i})).filter(x=>x.o.type==='window').map(({o,i})=>row(o.roomName?'Ventana · '+o.roomName:'Ventana sin estancia asignada',(o.width&&o.height?o.width+' × '+o.height+' m · ':'')+(scale?(length(o.points)*scale).toFixed(2)+' m de trazo':'Dimensiones pendientes'),'<button type="button" data-obj-edit="'+i+'">Editar</button><button type="button" data-obj-del="'+i+'">Eliminar</button>')),'No hay ventanas registradas.'],['Cotas',objects.map((o,i)=>({o,i})).filter(x=>x.o.type==='dimension').map(({o,i})=>row('Cota '+(i+1),scale?(length(o.points)*scale).toFixed(2)+' m':'Pendiente de calibrar','<button type="button" data-obj-edit="'+i+'">Editar</button><button type="button" data-obj-del="'+i+'">Eliminar</button>')),'No hay cotas dibujadas.']];
el.innerHTML=groups.map(g=>section(g[0],g[1],g[2])).join('');paint();window.dispatchEvent(new CustomEvent('lqdd:plan-geometry-updated',{detail:{source,pageKey,fileKey:stage?.dataset?.fileKey,rooms:rooms.length,walls:objects.filter(o=>o.type==='wall').length,doors:objects.filter(o=>o.type==='door').length,windows:objects.filter(o=>o.type==='window').length,dimensions:objects.filter(o=>o.type==='dimension').length}}))}
let afterScale=false,watchedStage=null,stageObserver=null,sizeObserver=null;
async function sendToCreator(freshVector=false){
 if(!base||!layer||!base.isConnected||base!==baseElement())return msg('Espera a que se cargue la página.',true);
 if(mode!=='idle'&&draft.length){if(!confirm('Hay un trazo sin terminar. ¿Cancelarlo para convertir el plano?'))return;cancelDraft()}
 // The original viewer never opens the old drawing tools. The unified editor
 // can import before scale confirmation; the provisional scale is clearly marked.
 const guess=base.lqddGraphicalScale,manualScale=Number.isFinite(scale)&&scale>0,scaleConfirmed=manualScale||guess?.verified===true;
 const ratio=manualScale?scale:guess?.ratio||12/Math.max(base.naturalWidth||base.width,base.naturalHeight||base.height);

 const button=$('#lqddConvert'),reread=$('#lqddVectorReread');
 if(!button||button.disabled)return;
 if(freshVector===true&&!confirm('¿Crear una nueva copia con la lectura mejorada del PDF? Tu copia anterior no se modificará.'))return;
 button.disabled=true;if(reread)reread.disabled=true;const originalLabel=button.textContent;button.textContent='Convirtiendo…';msg('Preparando una copia editable y reconociendo muros y posibles huecos…');
 try{
  const original=base,origin=key();
  if(original instanceof HTMLImageElement)await original.decode();
  if(original!==base||origin!==key()||!original.isConnected)return;
  const width=base.naturalWidth||base.width,height=base.naturalHeight||base.height;
  if(!(width&&height&&Number.isFinite(ratio)&&ratio>0))throw Error('Revisa la imagen y la escala.');
  if(!window.LQDDImportDrawing)throw Error('Actualiza la aplicación para abrir el creador.');
  let pdfVectors=null;
  if(original.lqddReadVectors){msg('Leyendo líneas vectoriales del PDF…');try{pdfVectors=await original.lqddReadVectors()}catch(err){console.warn('Geometría vectorial no disponible; se usa reconocimiento visual.',err)}}
  if(original!==base||origin!==key()||!original.isConnected)return;
  if(original instanceof HTMLCanvasElement&&window.LQDDReadPlanLabels){msg('Completando lectura de letras y superficies…');await window.LQDDReadPlanLabels(original)}
  else if(original instanceof HTMLImageElement&&window.LQDDReadPlanLabels&&!original.lqddRoomLabels){
   msg('Leyendo los nombres y superficies de la imagen…');
   const work=document.createElement('canvas'),k=Math.min(1,3000/Math.max(width,height));work.width=Math.max(1,Math.round(width*k));work.height=Math.max(1,Math.round(height*k));
   try{const c=work.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,work.width,work.height);c.drawImage(original,0,0,work.width,work.height);await window.LQDDReadPlanLabels(work);const sx=width/work.width,sy=height/work.height;original.lqddRoomLabels=(work.lqddRoomLabels||[]).map(l=>({...l,x:l.x*sx,y:l.y*sy,width:(l.width||0)*sx,height:(l.height||0)*sy}))}
   finally{work.width=work.height=0}
  }
  if(original!==base||origin!==key()||!original.isConnected)return;
  save(false);
  const completeVector=pdfVectors&&window.LQDDPlanPdfVector?.detect(pdfVectors,{width,height,ratio,labels:original.lqddRoomLabels||[]},[],true)?.masked;
  const imported=await window.LQDDImportDrawing({base,width,height,ratio,scaleConfirmed,scaleSource:manualScale?'Escala calibrada con una cota real':guess?.verified?guess.source:undefined,pdfVectors,scaleDenominator:guess?.denominator,graphicalScale:false,source:origin+(freshVector===true?'|lectura-vectorial-v262':''),name:(stage.dataset.sheetTitle?stage.dataset.sheetTitle+' · ':'')+source+' · '+pageKey+(freshVector===true?' · Nueva lectura':''),rooms:structuredClone(rooms),objects:structuredClone(objects),labels:original.lqddRoomLabels||[],crop:!completeVector&&$('#lqddUseRegion')?.checked&&(scaleConfirmed||guess?.ratio)?suggestedRegion(ratio):null});if(imported===false)msg('Conversión cancelada. El original y tu copia anterior se conservan.')
 }catch(err){msg('No se pudo abrir la copia. '+err.message,true)}
 finally{button.disabled=false;if(reread)reread.disabled=false;button.textContent=originalLabel}
}
async function startCopy(){
 open();
 if(!base||!layer)return;
 return sendToCreator()
}

function panel(){if($('#lqddPlanEditor'))return;const p=document.createElement('section');p.id='lqddPlanEditor';p.className='lqdd-editor';p.innerHTML='<div class="pc-copybar viewer-main-actions"><button id="lqddConvert" type="button" class="primary-button">Editar plano</button><button id="lqddVectorReread" type="button" class="small-button" hidden>Nueva lectura PDF</button><button id="lqddScale" class="small-button" type="button" hidden>Calibrar escala</button><small id="lqddScaleState">Escala sin calibrar</small><label id="lqddImportScope" class="pc-snap-toggle" hidden><input type="checkbox" id="lqddUseRegion" checked><span id="lqddScopeLabel">Usar zona de vivienda</span></label><form id="lqddScaleForm" hidden><label>Distancia real (m)<input id="lqddScaleMeters" type="text" inputmode="decimal" placeholder="Ej. 5,20" autocomplete="off" required></label><button type="submit" class="small-button">Marcar distancia</button></form><button id="lqddCalibrationCancel" class="small-button" type="button" hidden>Cancelar calibración</button><p id="lqddEditorStatus" class="field-help" role="status">Abre el editor para dibujar sobre una copia. El original permanece intacto.</p></div><details id="lqddAdvanced" class="lqdd-advanced" hidden><summary>Herramientas avanzadas y anotaciones anteriores</summary><div class="lqdd-editor-tools"><div class="lqdd-editor-primary-tools"><button id="toolRoom" class="primary-button" type="button">Estancia</button><button id="toolWall" class="small-button" type="button">Pared</button><button id="toolDoor" class="small-button" type="button">Puerta</button><button id="toolWindow" class="small-button" type="button">Ventana</button><button id="toolDimension" class="small-button" type="button">Cota</button><button id="lqddAddPoint" class="small-button" type="button" disabled>Añadir punto</button><button id="lqddFinish" class="primary-button" type="button" disabled>Terminar</button><button id="lqddCancel" class="small-button" type="button" disabled>Cancelar</button><button id="lqddUndo" class="small-button" type="button">Deshacer</button><button id="lqddRedo" class="small-button" type="button">Rehacer</button></div><div class="lqdd-editor-extra-tools"><div><button id="lqddMove" class="small-button" type="button" title="Activa y arrastra los puntos amarillos">Mover puntos</button><button id="lqddDeleteLast" class="small-button" type="button" title="Quitar el último punto o elemento">Borrar</button><button id="lqddClear" class="small-button" type="button">Borrar todo</button><button id="lqddDetect" class="small-button" type="button">Detectar huecos</button><button id="lqddAccept" class="small-button" type="button" disabled>Añadir detectados</button><button id="lqddProps" class="small-button" type="button">Alturas / huecos</button><button id="lqddImport" class="small-button" type="button">A mediciones</button><button id="lqddExport" class="small-button" type="button">PNG</button><button id="lqddDxf" class="small-button" type="button">DXF</button><button id="lqddSave" class="small-button" type="button">Guardar anotaciones</button></div></div></div><div id="lqddEditorRooms" class="lqdd-editor-list"></div><p class="field-help">Las anotaciones anteriores se conservan. La detección automática propone contornos que debes verificar.</p></details>';const viewer=$('#planViewer'),viewerStage=$('#planViewerStage');if(viewer&&viewerStage){const layout=document.createElement('div');layout.className='lqdd-cad-layout';viewerStage.parentNode.insertBefore(layout,viewerStage);layout.append(viewerStage,p);mountDimensionControls(layout,viewerStage);}
$('#lqddConvert').onclick=()=>sendToCreator();
$('#lqddVectorReread').onclick=()=>sendToCreator(true);
$('#lqddScaleForm').onsubmit=e=>{e.preventDefault();beginCalibration($('#lqddScaleMeters').value)};
$('#lqddCalibrationCancel').onclick=()=>{cancelDraft();$('#lqddScaleForm').hidden=true;syncViewerControls();msg('Calibración cancelada. La escala anterior no cambia.')};
$('#lqddAdvanced').ontoggle=()=>{
 if(!advancedOpen()&&mode!=='idle'&&mode!=='calibrate'&&draft.length){$('#lqddAdvanced').open=true;msg('Termina o cancela el trazo antes de cerrar las herramientas.',true);return}
 if(!advancedOpen()&&mode==='move'){mode='idle';drag=null;layer?.classList.remove('is-editing');$('#lqddMove').classList.remove('is-active')}
 if(!advancedOpen()&&mode!=='idle'&&mode!=='calibrate')cancelDraft();
 paint();
};
$('#toolRoom').onclick=()=>start('room');$('#toolWall').onclick=()=>start('wall');$('#toolDoor').onclick=()=>start('door');$('#toolWindow').onclick=()=>start('window');$('#toolDimension').onclick=()=>start('dimension');$('#lqddFinish').onclick=finish;$('#lqddAddPoint').onclick=()=>{if(mode==='idle'&&lastDrawMode){mode=lastDrawMode;if(layer){layer.style.touchAction='none';layer.classList.add('is-editing')}$('#lqddFinish').disabled=false;$('#lqddCancel').disabled=false}if(!['room','wall','door','window','dimension'].includes(mode)){msg('Selecciona primero el tipo de elemento que quieres dibujar.',true);return}awaitingPoint=true;msg(draft.length?'Añadir punto activado: toca el plano donde quieras colocar el siguiente vértice. También puedes tocar un punto existente y arrastrarlo.':'Primer punto activado: toca el plano y arrastra el punto hasta su posición exacta.');};$('#lqddCancel').onclick=cancelDraft;$('#lqddDeleteLast').onclick=deleteLast;$('#lqddClear').onclick=clearAll;$('#lqddUndo').onclick=undo;$('#lqddRedo').onclick=redo;$('#lqddMove').onclick=()=>{mode=mode==='move'?'idle':'move';if(layer){layer.style.touchAction=mode==='move'?'none':'pan-x pan-y pinch-zoom';layer.classList.toggle('is-editing',mode==='move')}$('#lqddMove').classList.toggle('is-active',mode==='move');msg(mode==='move'?'Mover puntos activado: toca un punto amarillo, mantén pulsado y arrástralo. Pulsa de nuevo para salir.':'Movimiento desactivado. Ya puedes ampliar el plano con dos dedos.')};$('#lqddScale').onclick=()=>askScale(false);$('#lqddDetect').onclick=detect;$('#lqddAccept').onclick=accept;$('#lqddSave').onclick=()=>save();$('#lqddImport').onclick=importMeasurements;$('#lqddExport').onclick=exportPng;$('#lqddDxf').onclick=exportDxf;$('#lqddProps').onclick=editProperties;p.addEventListener('click',e=>{const re=e.target.closest('[data-room-edit]'),rd=e.target.closest('[data-room-del]'),oe=e.target.closest('[data-obj-edit]'),od=e.target.closest('[data-obj-del]');if(re){const i=+re.dataset.roomEdit,r=rooms[i];if(!r)return;const n=prompt('Nombre de la estancia:',r.name||'');if(n===null)return;const h=prompt('Altura libre real de esta estancia en metros (deja vacío si no está confirmada):',r.height||'');if(h===null)return;const height=String(h).trim()?Number(String(h).replace(',','.')):null;if(height!==null&&(!(height>0&&height<10))){msg('La altura debe ser una medida real entre 0 y 10 m.',true);return}remember();r.name=n.trim()||r.name;r.height=height;save();list();msg('Estancia actualizada.')}if(rd){remember();rooms.splice(+rd.dataset.roomDel,1);save();list()}if(oe)editShape(objects[+oe.dataset.objEdit]);if(od){remember();objects.splice(+od.dataset.objDel,1);save();list()}})}
function start(t){if(mode==='calibrate')return msg('Termina o cancela la calibración antes de dibujar.',true);mode=t;lastDrawMode=t;draft=[];awaitingPoint=true;if(layer){layer.style.touchAction='none';layer.classList.add('is-editing')}$('#lqddMove').classList.remove('is-active');$('#lqddFinish').disabled=false;$('#lqddCancel').disabled=false;$('#lqddAddPoint').disabled=false;const names={room:'estancia',wall:'tabique o pared',door:'puerta',window:'ventana',dimension:'cota'};msg('Vas a dibujar: '+(names[t]||t)+'. Toca el plano para marcar los puntos y pulsa Finalizar. Si te equivocas, pulsa Cancelar trazo.');paint()}
function cancelDraft(){afterScale=false;draft=[];mode='idle';drag=null;awaitingPoint=false;if(layer){layer.style.touchAction='pan-x pan-y pinch-zoom';layer.classList.remove('is-editing')}$('#lqddMove')?.classList.remove('is-active');const f=$('#lqddFinish'),c=$('#lqddCancel'),a=$('#lqddAddPoint');if(f)f.disabled=true;if(c)c.disabled=true;if(a)a.disabled=true;paint();msg('Dibujo cancelado. No se ha guardado ningún cambio.')}
function deleteLast(){if(draft.length){draft.pop();paint();msg('Se ha quitado el último punto del dibujo.');return}if(!rooms.length&&!objects.length){msg('No hay elementos que borrar.',true);return}if(!confirm('¿Borrar el último elemento guardado?'))return;remember();if(objects.length)objects.pop();else rooms.pop();save();list();msg('Último elemento eliminado.')}
function clearAll(){if(!rooms.length&&!objects.length&&!draft.length){msg('La edición ya está vacía.');return}if(!confirm('¿Borrar todas las estancias, paredes, puertas, ventanas y cotas de esta copia editable? El PDF original no se modifica.'))return;remember();rooms=[];objects=[];draft=[];candidates=[];openingCandidates=[];mode='idle';if(layer){layer.style.touchAction='pan-x pan-y pinch-zoom';layer.classList.remove('is-editing')}$('#lqddMove')?.classList.remove('is-active');save();list();const f=$('#lqddFinish'),c=$('#lqddCancel'),a=$('#lqddAddPoint');if(f)f.disabled=true;if(c)c.disabled=true;if(a)a.disabled=true;msg('Edición borrada. El plano original sigue intacto.')}
function roomForPoints(points){if(!points||points.length<2)return '';const mid={x:(points[0].x+points[points.length-1].x)/2,y:(points[0].y+points[points.length-1].y)/2};const found=rooms.find(r=>pointInRoom(mid,r.points));return found?.name||''}
function finish(){
 if(mode==='room'){
  if(draft.length<3){msg('Una estancia necesita al menos tres puntos.');return}
  const name=prompt('Nombre de la estancia:','Estancia '+(rooms.length+1));
  if(name===null)return;
  remember();rooms.push({name:name.trim()||'Estancia '+(rooms.length+1),points:draft.map(v=>({...v}))});focusMeasure='r:'+(rooms.length-1);
 }else if(['wall','door','window','dimension'].includes(mode)){
  if(draft.length<2){msg('Marca al menos dos puntos para terminar el elemento.');return}
  remember();
  const points=draft.map(v=>({...v}));
  const roomName=roomForPoints(points);
  objects.push({type:mode,roomName,points,width:null,height:null,...(mode==='door'?{swingAngle:90}:{})});focusMeasure='o:'+(objects.length-1);
 }else{msg('Selecciona primero qué elemento quieres dibujar.',true);return}
 draft=[];mode='idle';drag=null;awaitingPoint=false;
 const finishButton=$('#lqddFinish'),cancelButton=$('#lqddCancel'),addPointButton=$('#lqddAddPoint');
 if(finishButton)finishButton.disabled=true;if(cancelButton)cancelButton.disabled=true;if(addPointButton)addPointButton.disabled=true;
 if(layer){layer.style.touchAction='pan-x pan-y pinch-zoom';layer.classList.remove('is-editing')}$('#lqddMove')?.classList.remove('is-active');
 save();list();
 msg('Elemento guardado. Puedes dibujar otro, deshacerlo o cerrar el editor.');
}
function askScale(forCopy=false){
 if(!base||!layer)return msg('Espera a que se cargue el plano.',true);
 if(mode!=='idle'&&mode!=='calibrate'&&draft.length&&!confirm('Hay un trazo sin terminar. ¿Cancelarlo para calibrar la escala?'))return;
 afterScale=forCopy;mode='idle';drag=null;draft=[];if($('#lqddAdvanced'))$('#lqddAdvanced').open=false;
 layer.classList.remove('is-editing');layer.style.touchAction='pan-x pan-y pinch-zoom';
 $('#lqddMove')?.classList.remove('is-active');
 for(const id of ['#lqddFinish','#lqddCancel','#lqddAddPoint']){const el=$(id);if(el)el.disabled=true}
 $('#lqddScaleForm').hidden=false;$('#lqddScaleMeters').value=base?.lqddGraphicalScale?.meters?String(base.lqddGraphicalScale.meters):'';
 paint();msg(forCopy?'Para convertir el plano original a piezas editables, introduce una distancia real conocida. Después detectaremos los muros y posibles huecos.':'Introduce la distancia real de una cota visible.');
 $('#lqddScaleForm').scrollIntoView({block:'nearest'});
}
function beginCalibration(raw){
 const m=Number(String(raw||'').trim().replace(',','.'));
 if(!(m>0&&Number.isFinite(m)))return msg('Introduce una distancia mayor que cero (por ejemplo 5,20).',true);
 if(!layer||!stage)return;
 mode='calibrate';draft=[];drag=null;layer.classList.add('is-editing');layer.style.touchAction='none';layer.dataset.realMeters=String(m);stage.dataset.realMeters=String(m);
 $('#lqddScaleForm').hidden=true;paint();
 msg('Toca los dos extremos exactos de esa distancia en el plano.');
 stage.scrollIntoView({block:'center'});
}
async function loadCv(){if(window.cv?.Mat)return window.cv;if(cvLoading)return cvLoading;cvLoading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://docs.opencv.org/4.x/opencv.js';s.async=true;s.onload=()=>{const started=Date.now();const wait=()=>{if(window.cv?.Mat)resolve(window.cv);else if(Date.now()-started>15000)reject(new Error('El motor de detección ha tardado demasiado. Puedes seguir editando manualmente.'));else setTimeout(wait,100)};wait()};s.onerror=()=>reject(new Error('No se pudo cargar OpenCV. Puedes seguir editando manualmente.'));document.head.append(s)});return cvLoading}
async function detect(){
 if(mode!=='idle')cancelDraft();
 if(!base){msg('No hay plano visible.',true);return}
 const button=$('#lqddDetect');if(button?.disabled)return;
 if(button){button.disabled=true;button.textContent='Analizando…'}
 let src=null,gray=null,bin=null,closed=null,contours=null,hier=null,kernel=null;
 try{
  msg('Preparando una copia reducida del plano para detectar contornos…');
  await new Promise(resolve=>setTimeout(resolve,0));
  const cv=await loadCv();
  const sourceWidth=base instanceof HTMLCanvasElement?base.width:(base.naturalWidth||base.width);
  const sourceHeight=base instanceof HTMLCanvasElement?base.height:(base.naturalHeight||base.height);
  if(!sourceWidth||!sourceHeight)throw new Error('El plano todavía no está listo. Espera un momento y vuelve a intentarlo.');
  const factor=Math.min(1,1000/Math.max(sourceWidth,sourceHeight));
  const work=document.createElement('canvas');
  work.width=Math.max(1,Math.round(sourceWidth*factor));work.height=Math.max(1,Math.round(sourceHeight*factor));
  const workCtx=work.getContext('2d',{willReadFrequently:true});
  if(!workCtx)throw new Error('No se pudo preparar la imagen del plano.');
  workCtx.drawImage(base,0,0,work.width,work.height);
  src=cv.imread(work);gray=new cv.Mat();bin=new cv.Mat();closed=new cv.Mat();contours=new cv.MatVector();hier=new cv.Mat();
  cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);
  cv.adaptiveThreshold(gray,bin,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY_INV,31,9);
  kernel=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(3,3));
  cv.morphologyEx(bin,closed,cv.MORPH_CLOSE,kernel);
  cv.findContours(closed,contours,hier,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  const min=src.cols*src.rows*.0025,max=src.cols*src.rows*.42,found=[];
  const contourLimit=Math.min(contours.size(),350);
  for(let i=0;i<contourLimit;i++){
   const contour=contours.get(i);
   try{
    const a=cv.contourArea(contour);if(a<min||a>max)continue;
    const peri=cv.arcLength(contour,true),poly=new cv.Mat();
    try{
     cv.approxPolyDP(contour,poly,.018*peri,true);
     if(poly.rows>=4&&poly.rows<=12){
      const pts=[];for(let j=0;j<poly.rows;j++)pts.push({x:Math.round(cvReadInt(poly,j,0)/factor),y:Math.round(cvReadInt(poly,j,1)/factor)});
      if(pts.length>=4)found.push({pts,a});
     }
    }finally{poly.delete()}
   }finally{contour.delete()}
  }
  found.sort((a,b)=>b.a-a.a);
  const filtered=[];
  for(const item of found){
   const itemArea=area(item.pts);
   const duplicate=filtered.some(other=>Math.abs(itemArea-area(other.pts))<Math.max(100, itemArea*.12));
   if(!duplicate)filtered.push(item);
   if(filtered.length>=18)break;
  }
  candidates=filtered.map(item=>item.pts);
  openingCandidates=detectOpeningColorCandidates(workCtx,work.width,work.height,1/factor);
  const acceptButton=$('#lqddAccept');if(acceptButton)acceptButton.disabled=!(candidates.length||openingCandidates.length);
  paint();
  const summary=[];if(candidates.length)summary.push(candidates.length+' contornos');if(openingCandidates.length)summary.push(openingCandidates.filter(x=>x.type==='door').length+' posibles puertas y '+openingCandidates.filter(x=>x.type==='window').length+' posibles ventanas');
  msg(summary.length?'Sugerencias visuales: '+summary.join(' · ')+'. Revisa cada marca azul/naranja antes de añadirla; no son elementos confirmados.':'No se han encontrado contornos o huecos suficientemente claros. Puedes seguir dibujando manualmente.',!summary.length);
 }catch(error){
  cvLoading=null;candidates=[];const acceptButton=$('#lqddAccept');if(acceptButton)acceptButton.disabled=true;
  msg('La detección se ha detenido de forma segura: '+(error.message||error)+'. El editor sigue disponible y el plano original no se ha modificado.',true);
 }finally{
  [src,gray,bin,closed,contours,hier,kernel].forEach(item=>{try{item?.delete()}catch{}});
  if(button){button.disabled=false;button.textContent='Detectar huecos'}
 }
}
function cvReadInt(mat,row,column){return mat.data32S[row*2+column]}
// Detect paired blue strokes and ochre door leaves with a nearby swing arc.
function detectOpeningColorCandidates(ctx,w,h,sourceScale=1){
 const pixels=ctx.getImageData(0,0,w,h).data, mask=new Uint8Array(w*h), found=[];
 for(let i=0;i<mask.length;i++){
  const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
  if(b-r>60 && g-r>37 && b-g>16 && b>125)mask[i]=1;
  else if(r-g>25 && g-b>32 && r>138)mask[i]=2;
 }
 for(const vertical of [false,true]){
  const n=vertical?h:w,m=vertical?w:h,lines=[];
  const at=(x,y)=>mask[vertical?x*w+y:y*w+x];
  for(let y=0;y<m;y++)for(let x=0;x<n;){
   const color=at(x,y),start=x++;
   if(!color)continue;
   while(x<n&&at(x,y)===color)x++;
   const len=x-start;
   if(len<Math.max(10,Math.min(w,h)*.022)||len>Math.max(w,h)*.35)continue;
   const prev=lines.slice(-12).find(l=>l.color===color&&y-l.end<=2&&Math.abs(l.x-start)<4&&Math.abs(l.len-len)<5);
   if(prev)prev.end=y;
   else if(lines.length<1200)lines.push({x:start,y,end:y,color,len});
  }
  for(const a of lines){
   if(a.used||a.end-a.y>a.len*.13)continue;
   const {x,len}=a;
   let y=(a.y+a.end)/2;
   if(a.color===1){
    const pair=lines.find(b=>!b.used&&b.color===1&&b.y-y>len*.045&&b.y-y<len*.35&&Math.abs(b.x-x)<len*.08&&Math.abs(b.len-len)<len*.1);
    if(!pair)continue;
    pair.used=true;y=(y+(pair.y+pair.end)/2)/2;
   }else{
    // Require a curved stroke spanning both axes near the leaf.
    let arc=false;
    for(const dir of [-1,1]){
     let rows=0,lo=Infinity,hi=-1;
     for(let j=Math.ceil(len*.18);j<=len*1.1;j++){
      const v=Math.round(y)+dir*j;if(v<0||v>=m)continue;
      let hits=0,first;
      for(let u=x;u<x+len;u++)if(at(u,v)===2){hits++;first=u}
      if(hits&&hits<len*.24){rows++;lo=Math.min(lo,first);hi=Math.max(hi,first)}
     }
     if(rows>len*.22&&hi-lo>len*.18)arc=true;
    }
    if(!arc)continue;
   }
   const point=u=>({x:(vertical?y:u)*sourceScale,y:(vertical?u:y)*sourceScale});
   found.push({type:a.color===1?'window':'door',points:[point(x),point(x+len-1)]});
  }
 }
 return found;
}
function accept(){if(!candidates.length&&!openingCandidates.length)return;remember();candidates.forEach(p=>rooms.push({name:'Zona por revisar '+(rooms.length+1),points:p.map(v=>({...v}))}));openingCandidates.forEach(o=>objects.push({type:o.type,roomName:roomForPoints(o.points),points:o.points.map(v=>({...v})),width:null,height:null,source:'visual-suggestion',reviewed:false}));const roomsAdded=candidates.length,doorsAdded=openingCandidates.filter(o=>o.type==='door').length,windowsAdded=openingCandidates.filter(o=>o.type==='window').length;candidates=[];openingCandidates=[];$('#lqddAccept').disabled=true;save();list();msg('Añadidos para revisar: '+roomsAdded+' contornos, '+doorsAdded+' posibles puertas y '+windowsAdded+' posibles ventanas. Confirma su ubicación y medidas en cada apartado.')}
function importMeasurements(){if(!scale){msg('Calibra primero la escala con una dimensión conocida.',true);return}const items=[...rooms.flatMap(r=>{const m=roomMetrics(r),base=[{name:r.name+' · Suelo',category:'estancia',unit:'m²',area:m.area,perimeter:m.perimeter,length:m.perimeter,height:m.height||0},{name:r.name+' · Techo',category:'techo',unit:'m²',area:m.area,perimeter:m.perimeter,length:m.perimeter,height:0}];if(m.wallNet!==null)base.push({name:r.name+' · Paredes netas',category:'paredes',unit:'m²',area:m.wallNet,perimeter:m.perimeter,length:m.perimeter,height:m.height,openingArea:m.openingArea});return base}),...objects.map((o,i)=>({name:({wall:'Pared',door:'Puerta',window:'Ventana',dimension:'Cota'}[o.type]||'Elemento')+' '+(i+1),category:o.type,unit:o.type==='door'||o.type==='window'?'ud':'ml',length:length(o.points)*scale,width:Number(o.width)||0,height:Number(o.height)||0,area:0,perimeter:0}))];if(!items.length){msg('No hay elementos dibujados para importar.',true);return}const result=window.LQDDImportPlanMeasurements?.(items,source);msg(result?.message||'No se pudo conectar con Mediciones.',!result?.ok)}
function editProperties(){const choice=prompt('Escribe ALTURA para fijar la altura general de las estancias o HUECO para definir el último hueco dibujado.');if(!choice)return;if(choice.toLowerCase().startsWith('a')){const v=Number(String(prompt('Altura libre real en metros (no se aplicará ninguna altura por defecto):',rooms[0]?.height||'')||'').replace(',','.'));if(!(v>0&&v<10)){msg('Altura no válida.',true);return}remember();rooms=rooms.map(r=>({...r,height:v}));save();list();msg('Altura real guardada; superficies de pared recalculadas.')}else if(choice.toLowerCase().startsWith('h')){const o=[...objects].reverse().find(x=>x.type==='door'||x.type==='window');if(!o){msg('Dibuja primero una puerta o ventana.',true);return}editShape(o)}}
function exportDxf(){if(!scale){msg('Calibra la escala antes de exportar DXF.',true);return}const out=['0','SECTION','2','HEADER','9','$INSUNITS','70','6','0','ENDSEC','0','SECTION','2','ENTITIES'];const poly=(pts,layerName,closed)=>{if(!pts||pts.length<2)return;out.push('0','LWPOLYLINE','8',layerName,'90',String(pts.length),'70',closed?'1':'0');pts.forEach(p=>out.push('10',String(p.x*scale),'20',String(-p.y*scale)))};rooms.forEach(r=>{poly(r.points,'ESTANCIAS',true);const c=center(r.points);out.push('0','TEXT','8','TEXTOS','10',String(c.x*scale),'20',String(-c.y*scale),'30','0','40','0.18','1',r.name.replace(/[\r\n]/g,' '))});objects.forEach(o=>poly(o.points,({wall:'PAREDES',door:'PUERTAS',window:'VENTANAS',dimension:'COTAS'}[o.type]||'ELEMENTOS'),false));out.push('0','ENDSEC','0','EOF');const blob=new Blob([out.join('\n')],{type:'application/dxf'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(source.replace(/[^\w.-]+/g,'_')||'plano')+'_geometria.dxf';a.click();URL.revokeObjectURL(url);msg('DXF geométrico exportado. Revisa capas y geometría en tu programa CAD.')}
function exportPng(){if(!scale)return msg('Calibra la escala antes de exportar.',true);if(!base||!layer)return;const c=document.createElement('canvas');c.width=layer.width;c.height=layer.height;const x=c.getContext('2d');x.drawImage(base,0,0,c.width,c.height);paint(true);try{x.drawImage(layer,0,0)}finally{paint()}const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=(source.replace(/[^\w.-]+/g,'_')||'plano')+'_copia_editada.png';a.click()}
function down(e){if(!layer)return;const p=point(e);if(mode==='room'||['wall','door','window','dimension'].includes(mode)){e.preventDefault?.();const rect=layer.getBoundingClientRect(),hitRadius=Math.max(16,42*layer.width/Math.max(1,rect.width));if(!awaitingPoint&&draft.length){let nearest=-1,distance=Infinity;draft.forEach((v,i)=>{const d=Math.hypot(v.x-p.x,v.y-p.y);if(d<distance){distance=d;nearest=i}});if(nearest>=0&&distance<=hitRadius){drag={kind:'draft',vi:nearest,start:length(draft)*(scale||1)};layer.setPointerCapture?.(e.pointerId);msg('Primer punto seleccionado. Arrástralo con el dedo hasta la posición exacta.');return}msg('Para colocar otro vértice, pulsa «Añadir punto». Para mover uno, toca el punto amarillo y arrástralo.',true);return}if(!awaitingPoint){msg('Pulsa «Añadir punto» para continuar el trazado.');return}draft.push(p);drag={kind:'draft',vi:draft.length-1};awaitingPoint=false;if(e.pointerId!==undefined)layer.setPointerCapture?.(e.pointerId);paint();msg(draft.length===1?'Primer punto colocado. Puedes arrastrarlo ahora o pulsar «Añadir punto» para continuar.':'Punto colocado. Puedes moverlo o pulsar «Añadir punto» para crear el siguiente.');return}if(mode==='calibrate'){draft.push(p);paint();if(draft.length===2){const px=Math.hypot(draft[1].x-draft[0].x,draft[1].y-draft[0].y),m=Number(stage.dataset.realMeters);if(px<2){draft=[];paint();msg('Los extremos deben estar separados. Marca los dos puntos de nuevo.',true);return}if(px>0){remember();scale=m/px;save();msg('Escala calibrada. Revisa las medidas con una cota conocida.')}draft=[];mode='idle';layer.style.touchAction='pan-x pan-y pinch-zoom';layer.classList.remove('is-editing');list();if(afterScale){afterScale=false;sendToCreator()}}return}if(mode==='move'){let best=null,d=Infinity;rooms.forEach((r,ri)=>r.points.forEach((v,vi)=>{const z=Math.hypot(v.x-p.x,v.y-p.y);if(z<d){d=z;best={kind:'room',ri,vi}}}));objects.forEach((o,oi)=>o.points.forEach((v,vi)=>{const z=Math.hypot(v.x-p.x,v.y-p.y);if(z<d){d=z;best={kind:'object',oi,vi}}}));const rect=layer.getBoundingClientRect(),hitRadius=Math.max(14,34*layer.width/Math.max(1,rect.width));if(d>hitRadius){
 const selected=[...objects].reverse().find(o=>o.points.some((v,i)=>i&&pointOnSegment(p,o.points[i-1],v,hitRadius/2)));
 if(selected){focusMeasure='o:'+objects.indexOf(selected);paint();editShape(selected);return}
}
if(best&&d<=hitRadius){remember();drag=best;focusMeasure=best.kind==='object'?'o:'+best.oi:'r:'+best.ri;if(best.kind==='object')drag.start=length(objects[best.oi].points)*(scale||1);paint();layer.setPointerCapture?.(e.pointerId);msg('Punto seleccionado. Arrástralo con el dedo y suéltalo en la nueva posición.')}else msg('Acerca el dedo a un punto amarillo para moverlo.',true)}}
function move(e){if(!drag)return;e.preventDefault?.();if(drag.kind==='draft')draft[drag.vi]=point(e);else if(drag.kind==='room')rooms[drag.ri].points[drag.vi]=point(e);else {
 const o=objects[drag.oi];o.points[drag.vi]=point(e);
 if(scale&&['door','window'].includes(o.type))o.width=+(length(o.points)*scale).toFixed(4)
}paint()}
function up(){if(drag){const wasDraft=drag.kind==='draft';drag=null;if(wasDraft){paint();msg('Punto colocado. Para crear el siguiente, pulsa «Añadir punto». Puedes volver a seleccionar y mover este punto.')}else{save();list();msg('Vértice colocado y cambios guardados.')}}}
function mount(){
 stage=$('#planViewerStage');base=baseElement();if(!stage||!base)return;
 if(stage!==watchedStage){
  stageObserver?.disconnect();watchedStage=stage;
  stageObserver=new MutationObserver(()=>{
   if(!stage?.isConnected||$('#lqddPlanEditor')?.hidden)return;
   const next=baseElement();if(next&&next!==mountedBase)mount()
  });
  stageObserver.observe(stage,{childList:true,subtree:true})
 }
 sizeObserver?.disconnect();
 if(typeof ResizeObserver!=='undefined'){
  sizeObserver=new ResizeObserver(()=>{if(stage?.isConnected&&base===baseElement()&&layer?.isConnected)fit()});
  sizeObserver.observe(base)
 }
 panel();source=$('#planViewerName')?.textContent||'Plano';pageKey=$('#planViewerPage')?.textContent||'1';
 const nextKey=key(),newDocument=base!==mountedBase||nextKey!==loadedKey;
 if(newDocument){
  if(loadedKey!==nextKey){resetViewer();focusMeasure='';doorSliderActive=false;touchPointers.clear();touchPinching=false}
  if(loadedKey!==nextKey)load();loadedKey=nextKey;mountedBase=base}
 layer=stage.querySelector('#lqddPlanOverlay');
 if(!layer){layer=document.createElement('canvas');layer.id='lqddPlanOverlay';stage.append(layer);layer.style.touchAction='pan-x pan-y pinch-zoom';layer.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){if(touchPointers.size===0)touchStartDraftLength=draft.length;touchPointers.add(e.pointerId);if(touchPointers.size>1){touchPinching=true;drag=null;if(draft.length>touchStartDraftLength)draft.splice(touchStartDraftLength);paint();return}if(mode!=='idle')down(e);return}down(e)});layer.addEventListener('pointermove',e=>{if(e.pointerType==='touch'){if(mode!=='idle'&&!touchPinching&&touchPointers.size===1&&drag)move(e);return}move(e)});layer.addEventListener('pointerup',e=>{if(e.pointerType==='touch'){if(!touchPinching&&mode!=='idle'&&touchPointers.size===1)up(e);touchPointers.delete(e.pointerId);if(!touchPointers.size)touchPinching=false;return}up(e)});layer.addEventListener('pointercancel',e=>{up(e);if(e.pointerType==='touch'){touchPointers.delete(e.pointerId);if(!touchPointers.size)touchPinching=false}})}
 if(base instanceof HTMLImageElement&&!base.complete)base.addEventListener('load',()=>{if(base===baseElement())fit()},{once:true});
 layer.classList.toggle('is-editing',mode!=='idle');layer.style.touchAction=mode!=='idle'?'none':'pan-x pan-y pinch-zoom';
 ctx=layer.getContext('2d');fit();$('#lqddPlanEditor').hidden=false;const reread=$('#lqddVectorReread');if(reread){let saved=false;try{const id=window.LQDDPlanCreatorProjectId?.(),origin=key(),plans=JSON.parse(localStorage.getItem('lqdd-plan-creator-v1:'+id)||'[]');saved=plans.some(p=>p.background?.source===origin||String(p.background?.source||'').startsWith(origin+'|lectura-vectorial-'))}catch{}reread.hidden=!base.lqddReadVectors||!saved}list();
 if(newDocument){$('#lqddUseRegion').checked=true;msg(scale?'Escala guardada. Puedes abrir el editor profesional.':base.lqddGraphicalScale?base.lqddGraphicalScale.source+(base.lqddGraphicalScale.verified?'. Puedes abrir el editor.':'. Confírmala dentro del editor.'):'Abre el editor único. Allí puedes calibrar una distancia conocida.')}
}

function open(){
 stage=$('#planViewerStage');base=baseElement();
 if(!stage||!base){msg('Abre primero un plano para activar el editor.',true);return}
 panel();const p=$('#lqddPlanEditor');if(p)p.hidden=false;
 mount();
}

function resetViewer(){
 afterScale=false;mode='idle';drag=null;draft=[];awaitingPoint=false;focusMeasure='';
 const advanced=$('#lqddAdvanced');if(advanced)advanced.open=false;
 const form=$('#lqddScaleForm');if(form)form.hidden=true;
 if(layer)layer.classList.remove('is-editing');
 for(const id of ['#lqddFinish','#lqddCancel','#lqddAddPoint']){const el=$(id);if(el)el.disabled=true}
 $('#lqddMove')?.classList.remove('is-active');
 syncViewerControls();
}
function watch(){
 window.addEventListener('resize',()=>{if(stage?.isConnected&&baseElement()===base)fit()});
 document.addEventListener('fullscreenchange',()=>{if(stage?.isConnected&&baseElement()===base)requestAnimationFrame(fit)});
}

window.LQDDPlanEditor={open,mount,startCopy,resetViewer,detectOpeningColorCandidates};document.addEventListener('DOMContentLoaded',watch);
})();

