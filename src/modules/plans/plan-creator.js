/* LQDD OBRA AI · Creador de planos preciso */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE='lqdd-plan-creator-v1:';
let root=null,projectId='',plans=[],current=null,tool='wall',scale=64,drag=null,selected=null,undoStack=[],snapEnabled=true,snapStep=.1,recognition=null,chainStart=null,chainKind=null,chainWallId=null;
const uid=()=> 'pc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const fmt=v=>num(v).toFixed(2).replace('.',',');
function fresh(name='Plano nuevo'){return{id:uid(),name,walls:[],openings:[],updatedAt:new Date().toISOString()}}
function read(){try{const x=JSON.parse(localStorage.getItem(STORE+projectId)||'[]');plans=Array.isArray(x)?x:[]}catch{plans=[]}current=plans[0]||fresh()}
function persist(){try{const i=plans.findIndex(p=>p.id===current.id);if(i<0)plans.unshift(current);else plans[i]=current;localStorage.setItem(STORE+projectId,JSON.stringify(plans));status('Plano guardado en este dispositivo.');renderSaved();return true}catch{status('No se pudo guardar. Comprueba el espacio disponible.',true);return false}}
function status(t,error=false){const n=$('#pcStatus',root);if(n){n.textContent=t;n.style.color=error?'#ff9b86':''}}
function snapshot(){undoStack.push(JSON.stringify(current));if(undoStack.length>40)undoStack.shift()}
function snap(v){return snapEnabled?Math.round(v/snapStep)*snapStep:v}
function snapPoint(p){return{x:snap(p.x),y:snap(p.y)}}
function setTool(next){tool=next;if(next==='wall'||next==='partition')chainKind=next;$$('[data-pc-tool]',root).forEach(b=>b.classList.toggle('active',b.dataset.pcTool===tool));status(({wall:'Arrastra para dibujar un muro.',partition:'Arrastra para dibujar un tabique.',window:'Toca un muro para colocar una ventana.',door:'Toca un muro para colocar una puerta.',select:'Toca un elemento para seleccionarlo; arrastra para moverlo o ajustar sus extremos.',delete:'Toca un muro, puerta o ventana para eliminarlo.',addpoint:'Toca un muro para insertar un punto nuevo en su trazado.'})[tool])}
function geometry(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect(),dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{canvas,c,w:r.width,h:r.height}}
function xy(p,g){return{x:g.w/2+p.x*scale,y:g.h/2+p.y*scale}}
function world(e,g){const r=g.canvas.getBoundingClientRect();return{x:(e.clientX-r.left-g.w/2)/scale,y:(e.clientY-r.top-g.h/2)/scale}}
function distPointSegment(p,w){const dx=w.x2-w.x1,dy=w.y2-w.y1,l2=dx*dx+dy*dy;if(!l2)return{d:Infinity,t:0};const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.y-w.y1)*dy)/l2)),x=w.x1+t*dx,y=w.y1+t*dy;return{d:Math.hypot(p.x-x,p.y-y),t,len:Math.sqrt(l2)}}
function nearestWall(p){let best=null;for(const w of current.walls){const h=distPointSegment(p,w);if(!best||h.d<best.d)best={w,...h}}return best}
function findOpening(p){let best=null;for(const o of current.openings){const w=current.walls.find(x=>x.id===o.wallId);if(!w)continue;const h=distPointSegment(p,w),along=Math.abs(h.t-o.t)*h.len,normal=h.d;if(along<=Math.max(.18,o.width/2+.12)&&normal<.32&&(!best||normal<best.d))best={o,w,t:h.t,d:normal,len:h.len}}return best}
function draw(){
 if(!root||!$('#pcCanvas',root))return;const g=geometry(),c=g.c;c.fillStyle='#f5f7fa';c.fillRect(0,0,g.w,g.h);
 c.strokeStyle='#e2e8f0';c.lineWidth=1;const step=scale;
 for(let x=(g.w/2)%step;x<g.w;x+=step){c.beginPath();c.moveTo(x,0);c.lineTo(x,g.h);c.stroke()}
 for(let y=(g.h/2)%step;y<g.h;y+=step){c.beginPath();c.moveTo(0,y);c.lineTo(g.w,y);c.stroke()}
 c.fillStyle='#64748b';c.font='10px sans-serif';c.fillText('Cuadrícula · '+(snapEnabled?fmt(snapStep)+' m de ajuste':'ajuste libre'),10,g.h-12);
 (current.walls||[]).forEach(w=>{
  const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const gaps=(current.openings||[]).filter(o=>o.wallId===w.id).map(o=>({a:Math.max(0,o.t-o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),b:Math.min(1,o.t+o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),o})).sort((x,y)=>x.a-y.a);
  c.lineCap='square';c.strokeStyle=selected?.id===w.id&&selected.kind==='wall'?'#d97706':'#334155';c.lineWidth=Math.max(5,(w.thickness||.15)*scale);
  let cursor=0;for(const gap of gaps){if(gap.a>cursor){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(a.x+dx*gap.a,a.y+dy*gap.a);c.stroke()}cursor=Math.max(cursor,gap.b)}
  if(cursor<1){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(b.x,b.y);c.stroke()}
  gaps.forEach(gap=>{const t=gap.o.t,px=a.x+dx*t,py=a.y+dy*t,nx=-uy,ny=ux,half=gap.o.width*scale/2;c.strokeStyle=selected?.id===gap.o.id?'#d97706':gap.o.type==='window'?'#0284c7':'#d97706';c.lineWidth=2.5;
   if(gap.o.type==='window'){c.beginPath();c.moveTo(px+nx*4-ux*half,py+ny*4-uy*half);c.lineTo(px+nx*4+ux*half,py+ny*4+uy*half);c.moveTo(px-nx*4-ux*half,py-ny*4-uy*half);c.lineTo(px-nx*4+ux*half,py-ny*4+uy*half);c.stroke()}
   else{const ex=px-ux*half,ey=py-uy*half;c.beginPath();c.moveTo(ex,ey);c.lineTo(ex+nx*half*2,ey+ny*half*2);c.stroke();c.beginPath();c.arc(ex,ey,half,Math.atan2(ny,nx),Math.atan2(ny,nx)+Math.PI/2);c.stroke()}
  });
 });
 if(selected?.kind==='wall'){const w=current.walls.find(x=>x.id===selected.id);if(w){const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g);[a,b].forEach(p=>{c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.fillStyle='#f59e0b';c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke()})}}
 if(drag?.kind==='draw'){const a=xy(drag.a,g),b=xy(drag.b,g);c.strokeStyle='#f59e0b';c.lineWidth=5;c.setLineDash([6,4]);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.setLineDash([])}
}
function selectElement(kind,id){selected={kind,id};renderSelection();draw()}
function renderSelection(){
 const box=$('#pcSelection',root);if(!box)return;
 if(!selected){box.innerHTML='<p class="field-help">Selecciona un muro, tabique, puerta o ventana para editar sus medidas y posición.</p>';return}
 if(selected.kind==='wall'){
  const w=current.walls.find(x=>x.id===selected.id);if(!w){selected=null;return renderSelection()}
  const dx=w.x2-w.x1,dy=w.y2-w.y1,len=Math.hypot(dx,dy),angle=((Math.atan2(dy,dx)*180/Math.PI)%360+360)%360;
  box.innerHTML='<div class="pc-selection-title"><strong>'+(w.kind==='partition'?'Tabique seleccionado':'Muro seleccionado')+'</strong><button type="button" data-pc-delete-selected>Eliminar</button></div><div class="pc-fields"><label>Longitud (m)<input id="pcLength" type="number" min=".05" step=".01" value="'+fmt(len).replace(',','.')+'"></label><label>Grosor (m)<input id="pcSelectedThickness" type="number" min=".05" max="1" step=".01" value="'+num(w.thickness,.15)+'"></label><label>Ángulo (°)<input id="pcAngle" type="number" step="1" value="'+angle.toFixed(1)+'"></label><label>Posición X inicial (m)<input id="pcX1" type="number" step=".01" value="'+fmt(w.x1).replace(',','.')+'"></label><label>Posición Y inicial (m)<input id="pcY1" type="number" step=".01" value="'+fmt(w.y1).replace(',','.')+'"></label></div><button type="button" class="small-button" data-pc-apply-wall>Aplicar medidas</button><p class="field-help">También puedes arrastrar el muro entero o cualquiera de sus dos puntos naranjas.</p>';
 }else{
  const o=current.openings.find(x=>x.id===selected.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w){selected=null;return renderSelection()}
  const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);
  box.innerHTML='<div class="pc-selection-title"><strong>'+(o.type==='window'?'Ventana seleccionada':'Puerta seleccionada')+'</strong><button type="button" data-pc-delete-selected>Eliminar</button></div><div class="pc-fields"><label>Anchura (m)<input id="pcOpeningSelectedWidth" type="number" min=".4" max="3" step=".05" value="'+num(o.width,1.2)+'"></label><label>Distancia desde inicio del muro (m)<input id="pcOpeningOffset" type="number" min="0" max="'+len.toFixed(2)+'" step=".01" value="'+(o.t*len).toFixed(2)+'"></label></div><button type="button" class="small-button" data-pc-apply-opening>Aplicar medidas</button><p class="field-help">Arrastra la puerta o ventana sobre el muro para cambiar su posición.</p>';
 }
}
function beginDraw(e,p){snapshot();const start=chainStart||snapPoint(p);drag={kind:'draw',a:{...start},b:snapPoint(p)};$('#pcCanvas',root).setPointerCapture?.(e.pointerId);draw()}
function onDown(e){
 if(e.button!==undefined&&e.button!==0)return;const g=geometry(),p=world(e,g);
 if(tool==='wall'||tool==='partition'){beginDraw(e,p);return}
 if(tool==='addpoint'){const hit=nearestWall(p);if(!hit||hit.d>.32){status('Toca cerca de un muro para añadir un punto.',true);return}const w=hit.w,t=hit.t,len=hit.len; if(t<.08||t>.92){status('El punto debe quedar dentro del muro, no en sus extremos.',true);return}const blocked=(current.openings||[]).some(o=>o.wallId===w.id&&Math.abs(o.t-t)*len<(o.width/2+.08));if(blocked){status('No se puede añadir un punto encima de una puerta o ventana.',true);return}snapshot();const oldId=w.id,second={...w,id:uid(),x1:w.x1+(w.x2-w.x1)*t,y1:w.y1+(w.y2-w.y1)*t,x2:w.x2,y2:w.y2};w.x2=second.x1;w.y2=second.y1;current.walls.push(second);if(chainWallId===oldId)chainWallId=second.id;(current.openings||[]).filter(o=>o.wallId===oldId).forEach(o=>{if(o.t>t){o.wallId=second.id;o.t=(o.t-t)/(1-t)}else{o.t=o.t/t}});selectElement('wall',w.id);setTool('select');status('Punto añadido. Ahora puedes arrastrar el nuevo extremo para cambiar la dirección del muro.');return}
 if(tool==='select'){
  const opening=findOpening(p);
  if(opening){selectElement('opening',opening.o.id);snapshot();drag={kind:'opening',id:opening.o.id};$('#pcCanvas',root).setPointerCapture?.(e.pointerId);return}
  const hit=nearestWall(p);
  if(hit&&hit.d<.38){
   const w=hit.w,da=Math.hypot(p.x-w.x1,p.y-w.y1),db=Math.hypot(p.x-w.x2,p.y-w.y2);
   selectElement('wall',w.id);snapshot();
   drag={kind:Math.min(da,db)<.35?(da<db?'start':'end'):'move',id:w.id,last:p};
   $('#pcCanvas',root).setPointerCapture?.(e.pointerId);return
  }
  selected=null;renderSelection();draw();status('Toca un muro, puerta o ventana para seleccionarlo.');return
 }
 const hit=nearestWall(p);
 if(!hit||hit.d>.28){status('Toca directamente sobre un muro para colocar el hueco.',true);return}
 if(tool==='window'||tool==='door'){
  const width=Math.min(Number($('#pcOpeningWidth',root).value)||(tool==='door'?.82:1.2),Math.max(.25,hit.len-.1));
  snapshot();const o={id:uid(),type:tool,wallId:hit.w.id,t:Math.max(.05,Math.min(.95,hit.t)),width};current.openings.push(o);selectElement('opening',o.id);status((tool==='window'?'Ventana':'Puerta')+' colocada. Puedes seleccionarla y moverla por el muro.');return
 }
 if(tool==='delete'){
  const opening=findOpening(p);if(opening){snapshot();current.openings=current.openings.filter(o=>o.id!==opening.o.id);selected=null;renderSelection();draw();status('Hueco eliminado. Pulsa Guardar.');return}
  if(hit&&hit.d<.3){snapshot();current.walls=current.walls.filter(w=>w.id!==hit.w.id);current.openings=current.openings.filter(o=>o.wallId!==hit.w.id);selected=null;renderSelection();draw();status('Muro eliminado. Pulsa Guardar.')}
 }
}
function onMove(e){
 if(!drag)return;const g=geometry(),p=world(e,g);
 if(drag.kind==='draw'){drag.b=snapPoint(p);draw();return}
 if(drag.kind==='opening'){const o=current.openings.find(x=>x.id===drag.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w)return;const h=distPointSegment(p,w);o.t=Math.max(0,Math.min(1,Math.round((h.t*h.len)/.05)*.05/Math.max(.01,h.len)));renderSelection();draw();return}
 const w=current.walls.find(x=>x.id===drag.id);if(!w)return;const q=snapPoint(p);
 if(drag.kind==='start'){w.x1=q.x;w.y1=q.y}
 else if(drag.kind==='end'){w.x2=q.x;w.y2=q.y;if(drag.id===chainWallId)chainStart={x:q.x,y:q.y}}
 else if(drag.kind==='move'){const dx=q.x-drag.last.x,dy=q.y-drag.last.y;w.x1+=dx;w.y1+=dy;w.x2+=dx;w.y2+=dy;drag.last=q}
 renderSelection();draw()
}
function onUp(){
 if(!drag)return;const d=drag;drag=null;
 if(d.kind==='draw'){const a=d.a,b=d.b,len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.15){undoStack.pop();draw();status('Arrastra un poco más para dibujar el muro.',true);return}const kind=tool==='partition'?'partition':'wall';const w={id:uid(),kind,x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:Number($('#pcThickness',root).value)||.15};current.walls.push(w);chainStart={x:b.x,y:b.y};chainKind=kind;chainWallId=w.id;selectElement('wall',w.id);status((w.kind==='partition'?'Tabique':'Muro')+' creado · '+fmt(len)+' m. Sigue arrastrando desde el último punto o pulsa «Terminar trazado».')}
 else{renderSelection();draw();status('Elemento actualizado. Pulsa Guardar para conservar los cambios.')}
}
function applyWall(){
 const w=current.walls.find(x=>x.id===selected?.id);if(!w)return;
 const length=Math.max(.05,num($('#pcLength',root).value,.05)),thickness=Math.max(.05,num($('#pcSelectedThickness',root).value,.15)),angle=num($('#pcAngle',root).value,0)*Math.PI/180,x1=num($('#pcX1',root).value,w.x1),y1=num($('#pcY1',root).value,w.y1);
 snapshot();w.x1=x1;w.y1=y1;w.x2=x1+Math.cos(angle)*length;w.y2=y1+Math.sin(angle)*length;w.thickness=thickness;renderSelection();draw();status('Medidas exactas aplicadas. Pulsa Guardar.')
}
function applyOpening(){
 const o=current.openings.find(x=>x.id===selected?.id),w=o&&current.walls.find(x=>x.id===o.wallId);if(!o||!w)return;
 snapshot();const len=Math.hypot(w.x2-w.x1,w.y2-w.y1);o.width=Math.max(.4,Math.min(3,num($('#pcOpeningSelectedWidth',root).value,o.width)));o.t=Math.max(0,Math.min(1,num($('#pcOpeningOffset',root).value,0)/Math.max(.01,len)));renderSelection();draw();status('Medidas y posición aplicadas. Pulsa Guardar.')
}
function applyVoiceCommands(){
 const input=$('#pcVoiceText',root),result=window.LQDDPlanVoice?.parse(input?.value||'');
 if(!result){status('No se ha cargado el intérprete de voz. Recarga la aplicación.',true);return}
 if(result.errors.length){status(result.errors[0],true);return}
 if(result.commands.some(command=>command.type==='rectangle')&&current.walls.length){status('El rectángulo inicial se dibuja en un plano vacío. Guarda o crea un plano nuevo antes de empezar otro rectángulo.',true);return}
 if(result.commands.some(command=>command.type==='opening')&&!current.walls.length&&!result.commands.some(command=>command.type==='rectangle'||command.type==='segment')){status('He reconocido la puerta o ventana, pero falta la longitud del muro donde quieres colocarla. Dicta primero el muro y después el hueco.',true);return}
 snapshot();let x=0,y=0,heading=0,lastWall=null,created=0;
 if(current.walls.length){const last=current.walls[current.walls.length-1];x=last.x2;y=last.y2;heading=Math.atan2(last.y2-last.y1,last.x2-last.x1)*180/Math.PI;lastWall=last}
 for(const command of result.commands){
  if(command.type==='rectangle'){
   const w=command.width,h=command.height,thickness=num($('#pcThickness',root)?.value,.15);
   const coords=[[0,0,w,0],[w,0,w,h],[w,h,0,h],[0,h,0,0]];
   coords.forEach(([x1,y1,x2,y2])=>{const wall={id:uid(),kind:'wall',x1,y1,x2,y2,thickness};current.walls.push(wall);lastWall=wall;created++});
   x=0;y=0;heading=-90;
  }else if(command.type==='segment'){
   if(!(command.length>0))continue;
   const angle=(command.angle===null?heading:command.angle)*Math.PI/180;
   const wall={id:uid(),kind:command.kind,x1:x,y1:y,x2:x+Math.cos(angle)*command.length,y2:y+Math.sin(angle)*command.length,thickness:num($('#pcThickness',root)?.value,.15)};
   current.walls.push(wall);lastWall=wall;x=wall.x2;y=wall.y2;heading=command.angle===null?heading:command.angle;created++;
  }else if(command.type==='opening'){
   if(!lastWall){status('He reconocido la puerta o ventana, pero primero dibuja o dicta la longitud del muro donde irá colocada.',true);continue}
   const length=Math.hypot(lastWall.x2-lastWall.x1,lastWall.y2-lastWall.y1),width=Math.min(command.width,Math.max(.25,length-.05));
   const offset=command.offset===null?length/2:command.offset;
   const opening={id:uid(),type:command.kind,wallId:lastWall.id,t:Math.max(width/(2*length),Math.min(1-width/(2*length),offset/length)),width};
   current.openings.push(opening);selected={kind:'opening',id:opening.id};created++;
  }
 }
 if(!created){undoStack.pop();status('No se ha podido crear ningún elemento. Revisa las medidas.',true);return}
 renderSelection();draw();status('Dictado aplicado: '+created+' elementos creados. Revisa el plano y pulsa Guardar.');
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
 root.innerHTML='<div class="plan-creator pc-mobile-workspace"><div class="pc-plan-head"><label>Plano<input id="pcName" maxlength="70" value="'+safe(current.name)+'" placeholder="Nombre del plano"></label><button type="button" class="small-button" data-pc-save>Guardar</button></div><div class="plan-creator-stage pc-plan-stage"><canvas id="pcCanvas" class="plan-creator-canvas" aria-label="Lienzo para dibujar y editar el plano"></canvas><span class="plan-creator-stage-hint">Dibuja con el dedo · Selecciona para mover y ajustar</span></div><div class="pc-tool-dock"><div class="pc-main-tools"><button type="button" class="plan-creator-tool" data-pc-tool="wall"><span>━</span>Muro</button><button type="button" class="plan-creator-tool" data-pc-tool="partition"><span>┄</span>Tabique</button><button type="button" class="plan-creator-tool" data-pc-tool="window"><span>▥</span>Ventana</button><button type="button" class="plan-creator-tool" data-pc-tool="door"><span>◩</span>Puerta</button><button type="button" class="plan-creator-tool" data-pc-tool="select"><span>⌖</span>Seleccionar</button><button type="button" class="plan-creator-tool" data-pc-tool="delete"><span>⌫</span>Borrar</button></div><div class="pc-view-tools"><button type="button" class="small-button" data-pc-undo>↶ Deshacer</button><button type="button" class="small-button" data-pc-zoom="in">＋ Ampliar</button><button type="button" class="small-button" data-pc-zoom="out">− Reducir</button></div><div class="pc-session-tools"><button type="button" class="small-button" data-pc-tool="addpoint">＋ Añadir punto</button><button type="button" class="small-button pc-finish-drawing" data-pc-finish>✓ Terminar trazado</button></div></div><details class="pc-settings pc-extra-panel"><summary>🎙 Dibujar por voz</summary><section class="pc-voice-panel"><div class="pc-panel-heading"><strong>Dicta medidas y elementos</strong><span>Español</span></div><textarea id="pcVoiceText" rows="3" placeholder="Ejemplo: rectángulo de cinco por cuatro metros. Tabique interior de tres metros. Puerta de ochenta centímetros en el último muro a un metro del inicio."></textarea><div class="pc-voice-actions"><button type="button" class="small-button" data-pc-listen>🎙 Escuchar</button><button type="button" class="small-button" data-pc-stop>Parar</button><button type="button" class="primary-button" data-pc-apply-voice>Dibujar lo dictado</button></div><p class="field-help">También puedes escribir las órdenes. Revisa siempre el dibujo antes de guardarlo.</p></section></details><details class="pc-settings pc-extra-panel"><summary>📷 Fotografías de la obra</summary><section class="pc-photo-panel"><div class="pc-panel-heading"><strong>Fotos de referencia</strong><span>Máximo dos fotos por plano</span></div><label class="pc-photo-upload">＋ Añadir fotografías<input id="pcPhotosInput" type="file" accept="image/*" capture="environment" multiple></label><div id="pcPhotos" class="pc-photos"></div><p class="field-help">Las fotos quedan adjuntas al plano para consultarlas. La detección automática de medidas y huecos a partir de imágenes se incorporará en una siguiente fase; no se inventan dimensiones.</p></section></details><details class="pc-settings"><summary>Ajustes de dibujo y cuadrícula</summary><div class="plan-creator-controls"><label>Grosor al dibujar (m)<input id="pcThickness" type="number" min=".05" max="1" step=".01" value=".15"></label><label>Ancho inicial puerta / ventana (m)<input id="pcOpeningWidth" type="number" min=".4" max="3" step=".05" value="1.2"></label></div><label class="pc-snap-toggle"><input id="pcSnap" type="checkbox" checked> Ajustar a cuadrícula cada <select id="pcSnapStep"><option value=".05">5 cm</option><option value=".1" selected>10 cm</option><option value=".25">25 cm</option><option value=".5">50 cm</option><option value="1">1 metro</option></select></label></details><p id="pcStatus" class="plan-creator-status" role="status">Selecciona Muro o Tabique y arrastra sobre el plano.</p><section class="pc-selection" id="pcSelection"><p class="field-help">Selecciona un muro, tabique, puerta o ventana para editar sus medidas y posición.</p></section><div class="plan-creator-actions"><button type="button" class="small-button" data-pc-new>＋ Plano nuevo</button><button type="button" class="small-button" data-pc-save>Guardar plano</button></div><div><h4>Planos guardados</h4><div id="pcSaved" class="plan-creator-saved"></div></div></div>';
 const canvas=$('#pcCanvas',root);canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
 root.onclick=onClick;root.onchange=onChange;$('#pcName',root).addEventListener('input',e=>{current.name=e.target.value});setTool('wall');renderSelection();draw();renderSaved();renderPhotos();
}
function onChange(e){if(e.target.id==='pcPhotosInput'){addPhotos(e.target.files);e.target.value=''}if(e.target.id==='pcSnap'){snapEnabled=e.target.checked;draw()}if(e.target.id==='pcSnapStep'){snapStep=num(e.target.value,.1);draw()}}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.pcTool){setTool(b.dataset.pcTool);return}
 if(b.hasAttribute('data-pc-finish')){chainStart=null;chainKind=null;chainWallId=null;status('Trazado terminado. Selecciona Muro o Tabique para empezar otro independiente.');return}
 if(b.hasAttribute('data-pc-listen')){startVoice();return}
 if(b.hasAttribute('data-pc-stop')){if(recognition){recognition.stop();recognition=null}return}
 if(b.hasAttribute('data-pc-apply-voice')){applyVoiceCommands();return}
 if(b.dataset.pcPhotoDelete){current.photos=(current.photos||[]).filter(p=>p.id!==b.dataset.pcPhotoDelete);renderPhotos();persist();return}
 if(b.hasAttribute('data-pc-save')){current.name=$('#pcName',root).value.trim()||'Plano sin título';current.updatedAt=new Date().toISOString();persist();return}
 if(b.hasAttribute('data-pc-apply-wall')){applyWall();return}
 if(b.hasAttribute('data-pc-apply-opening')){applyOpening();return}
 if(b.hasAttribute('data-pc-delete-selected')){snapshot();if(selected?.kind==='wall'){current.walls=current.walls.filter(w=>w.id!==selected.id);current.openings=current.openings.filter(o=>o.wallId!==selected.id)}else if(selected?.kind==='opening')current.openings=current.openings.filter(o=>o.id!==selected.id);selected=null;renderSelection();draw();status('Elemento eliminado. Pulsa Guardar.');return}
 if(b.hasAttribute('data-pc-new')){chainStart=null;chainKind=null;chainWallId=null;current=fresh('Plano nuevo');selected=null;undoStack=[];render();return}
 if(b.dataset.pcOpen){chainStart=null;chainKind=null;chainWallId=null;current=plans.find(p=>p.id===b.dataset.pcOpen);selected=null;undoStack=[];render();return}
 if(b.dataset.pcDelete){if(!confirm('¿Borrar este plano guardado?'))return;plans=plans.filter(p=>p.id!==b.dataset.pcDelete);if(current.id===b.dataset.pcDelete)current=plans[0]||fresh();persist();render();return}
 if(b.hasAttribute('data-pc-undo')){const previous=undoStack.pop();if(previous){current=JSON.parse(previous);selected=null;render()}else status('No hay más acciones que deshacer.');return}
 if(b.dataset.pcZoom){scale=Math.max(28,Math.min(180,scale+(b.dataset.pcZoom==='in'?12:-12)));draw();return}
}
function mount(){const target=$('#planCreatorMount');if(!target)return;const id=window.LQDDPlanCreatorProjectId?.();if(!id)return;if(root===target&&projectId===id)return;root=target;projectId=id;read();render()}
const observer=new MutationObserver(()=>{const target=$('#planCreatorMount');if(target&&window.LQDDPlanCreatorProjectId?.())mount();else if(!target)root=null});
document.addEventListener('DOMContentLoaded',()=>{observer.observe(document.body,{childList:true,subtree:true});mount()});
window.addEventListener('resize',()=>{if(root)draw()});
})();