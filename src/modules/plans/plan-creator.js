/* LQDD OBRA AI · Creador sencillo de planos */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE='lqdd-plan-creator-v1:';
let root=null,projectId='',plans=[],current=null,tool='wall',scale=64,drag=null,selectedWall=null,undoStack=[];
const uid=()=> 'pc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fresh(name='Plano nuevo'){return{id:uid(),name,walls:[],openings:[],updatedAt:new Date().toISOString()}}
function read(){try{const x=JSON.parse(localStorage.getItem(STORE+projectId)||'[]');plans=Array.isArray(x)?x:[]}catch{plans=[]}current=plans[0]||fresh()}
function persist(){try{localStorage.setItem(STORE+projectId,JSON.stringify(plans));status('Plano guardado en este dispositivo.');renderSaved();return true}catch{status('No se pudo guardar. Comprueba el espacio disponible.',true);return false}}
function status(t,error=false){const n=$('#pcStatus',root);if(n){n.textContent=t;n.style.color=error?'#ff9b86':''}}
function snapshot(){undoStack.push(JSON.stringify(current));if(undoStack.length>40)undoStack.shift()}
function setTool(next){tool=next;$$('[data-pc-tool]',root).forEach(b=>b.classList.toggle('active',b.dataset.pcTool===tool));status(({wall:'Arrastra sobre el plano para dibujar un muro.',partition:'Arrastra para dibujar un tabique.',window:'Toca un muro para colocar una ventana.',door:'Toca un muro para colocar una puerta.',select:'Selecciona un elemento para borrarlo.'})[tool])}
function geometry(){const canvas=$('#pcCanvas',root),r=canvas.getBoundingClientRect(),dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{canvas,c,w:r.width,h:r.height}}
function xy(p,g){return{x:g.w/2+p.x*scale,y:g.h/2+p.y*scale}}
function world(e,g){const r=g.canvas.getBoundingClientRect();return{x:(e.clientX-r.left-g.w/2)/scale,y:(e.clientY-r.top-g.h/2)/scale}}
function draw(){
 if(!root||!$('#pcCanvas',root))return;const g=geometry(),c=g.c;c.fillStyle='#f5f7fa';c.fillRect(0,0,g.w,g.h);
 const step=scale; c.strokeStyle='#e2e8f0';c.lineWidth=1;
 for(let x=(g.w/2)%step;x<g.w;x+=step){c.beginPath();c.moveTo(x,0);c.lineTo(x,g.h);c.stroke()}
 for(let y=(g.h/2)%step;y<g.h;y+=step){c.beginPath();c.moveTo(0,y);c.lineTo(g.w,y);c.stroke()}
 c.fillStyle='#64748b';c.font='10px sans-serif';c.fillText('Cuadrícula · 1 m',10,g.h-12);
 (current.walls||[]).forEach(w=>{
  const a=xy({x:w.x1,y:w.y1},g),b=xy({x:w.x2,y:w.y2},g),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const gaps=(current.openings||[]).filter(o=>o.wallId===w.id).map(o=>({a:Math.max(0,o.t-o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),b:Math.min(1,o.t+o.width/(2*(Math.hypot(w.x2-w.x1,w.y2-w.y1)||1))),o})).sort((x,y)=>x.a-y.a);
  const thickness=Math.max(5,(w.thickness||.15)*scale);
  c.lineCap='square';c.strokeStyle='#334155';c.lineWidth=thickness;
  let cursor=0;for(const gap of gaps){if(gap.a>cursor){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(a.x+dx*gap.a,a.y+dy*gap.a);c.stroke()}cursor=Math.max(cursor,gap.b)}
  if(cursor<1){c.beginPath();c.moveTo(a.x+dx*cursor,a.y+dy*cursor);c.lineTo(b.x,b.y);c.stroke()}
  gaps.forEach(gap=>{const t=gap.o.t,px=a.x+dx*t,py=a.y+dy*t,nx=-uy,ny=ux,half=gap.o.width*scale/2;c.strokeStyle=gap.o.type==='window'?'#0284c7':'#d97706';c.lineWidth=2.5;
   if(gap.o.type==='window'){c.beginPath();c.moveTo(px+nx*4-ux*half,py+ny*4-uy*half);c.lineTo(px+nx*4+ux*half,py+ny*4+uy*half);c.moveTo(px-nx*4-ux*half,py-ny*4-uy*half);c.lineTo(px-nx*4+ux*half,py-ny*4+uy*half);c.stroke()}
   else{const ex=px-ux*half,ey=py-uy*half;c.beginPath();c.moveTo(ex,ey);c.lineTo(ex+nx*half*2,ey+ny*half*2);c.stroke();c.beginPath();c.arc(ex,ey,half,Math.atan2(ny,nx),Math.atan2(ny,nx)+Math.PI/2);c.stroke()}
  });
 });
 if(drag){const a=xy(drag.a,g),b=xy(drag.b,g);c.strokeStyle='#f59e0b';c.lineWidth=5;c.setLineDash([6,4]);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.setLineDash([])}
}
function nearestWall(p){let best=null;for(const w of current.walls){const dx=w.x2-w.x1,dy=w.y2-w.y1,l2=dx*dx+dy*dy;if(!l2)continue;const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.y-w.y1)*dy)/l2)),x=w.x1+t*dx,y=w.y1+t*dy,d=Math.hypot(p.x-x,p.y-y);if(!best||d<best.d)best={w,t,d,len:Math.sqrt(l2)}}return best}
function onDown(e){if(e.button!==undefined&&e.button!==0)return;const g=geometry(),p=world(e,g);
 if(tool==='wall'||tool==='partition'){snapshot();drag={a:p,b:p};$('#pcCanvas',root).setPointerCapture?.(e.pointerId);draw();return}
 const hit=nearestWall(p);if(!hit||hit.d>.22){status('Toca directamente sobre un muro para colocar el hueco.',true);return}
 if(tool==='window'||tool==='door'){const width=Math.min(Number($('#pcOpeningWidth',root).value)|| (tool==='door'?.82:1.2),Math.max(.25,hit.len-.1));snapshot();current.openings.push({id:uid(),type:tool,wallId:hit.w.id,t:hit.t,width});draw();status((tool==='window'?'Ventana':'Puerta')+' colocada. Puedes cambiar su anchura y volver a colocar otra.');return}
 if(tool==='select'){const opening=current.openings.find(o=>o.wallId===hit.w.id&&Math.abs(o.t-hit.t)*hit.len<.25);if(opening){snapshot();current.openings=current.openings.filter(o=>o.id!==opening.id);draw();status('Hueco eliminado. Pulsa Guardar para conservar el cambio.')}else{snapshot();current.walls=current.walls.filter(w=>w.id!==hit.w.id);current.openings=current.openings.filter(o=>o.wallId!==hit.w.id);draw();status('Muro eliminado. Pulsa Guardar para conservar el cambio.')}return}
}
function onMove(e){if(!drag)return;const g=geometry();drag.b=world(e,g);draw()}
function onUp(){if(!drag)return;const a=drag.a,b=drag.b,kind=tool;drag=null;const len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.15){undoStack.pop();draw();status('Arrastra un poco más para dibujar el muro.',true);return}current.walls.push({id:uid(),kind,x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:Number($('#pcThickness',root).value)||.15});draw();status((kind==='partition'?'Tabique':'Muro')+' creado · '+len.toFixed(2).replace('.',',')+' m. Pulsa Guardar.')}
function renderSaved(){const el=$('#pcSaved',root);if(!el)return;el.innerHTML=plans.length?plans.map(p=>'<div class="plan-creator-saved-item"><span>'+safe(p.name)+'<small>'+p.walls.length+' muros · '+p.openings.length+' huecos</small></span><button type="button" data-pc-open="'+p.id+'">Abrir</button><button type="button" data-pc-delete="'+p.id+'">Borrar</button></div>').join(''):'<p class="field-help">Todavía no hay planos guardados.</p>'}
function render(){if(!root)return;root.innerHTML='<div class="plan-creator"><div class="plan-creator-top"><label>Nombre del plano<input id="pcName" maxlength="70" value="'+safe(current.name)+'" placeholder="Ej. Vivienda planta baja"></label><button type="button" class="primary-button" data-pc-save>Guardar plano</button></div><div class="plan-creator-tools"><button type="button" class="plan-creator-tool" data-pc-tool="wall"><span>━</span>Muro</button><button type="button" class="plan-creator-tool" data-pc-tool="partition"><span>┄</span>Tabique</button><button type="button" class="plan-creator-tool" data-pc-tool="window"><span>▥</span>Ventana</button><button type="button" class="plan-creator-tool" data-pc-tool="door"><span>◩</span>Puerta</button><button type="button" class="plan-creator-tool" data-pc-tool="select"><span>⌫</span>Borrar</button><button type="button" class="plan-creator-tool" data-pc-undo><span>↶</span>Deshacer</button><button type="button" class="plan-creator-tool" data-pc-zoom="in"><span>＋</span>Ampliar</button><button type="button" class="plan-creator-tool" data-pc-zoom="out"><span>−</span>Reducir</button></div><div class="plan-creator-controls"><label>Grosor del muro / tabique (m)<input id="pcThickness" type="number" min=".05" max="1" step=".01" value=".15"></label><label>Ancho de puerta / ventana (m)<input id="pcOpeningWidth" type="number" min=".4" max="3" step=".05" value="1.2"></label></div><div class="plan-creator-stage"><canvas id="pcCanvas" class="plan-creator-canvas" aria-label="Lienzo para dibujar el plano"></canvas><span class="plan-creator-stage-hint">Arrastra para dibujar · Toca el muro para abrir huecos</span></div><p id="pcStatus" class="plan-creator-status" role="status">Selecciona Muro o Tabique y arrastra sobre el plano.</p><div class="plan-creator-actions"><button type="button" class="small-button" data-pc-new>＋ Plano nuevo</button><button type="button" class="small-button" data-pc-save>Guardar</button></div><div><h4>Planos guardados</h4><div id="pcSaved" class="plan-creator-saved"></div></div></div>';
 const canvas=$('#pcCanvas',root);canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);
 root.addEventListener('click',onClick);$('#pcName',root).addEventListener('input',e=>{current.name=e.target.value});setTool('wall');draw();renderSaved();
}
function onClick(e){const b=e.target.closest('button');if(!b)return;
 if(b.dataset.pcTool){setTool(b.dataset.pcTool);return}
 if(b.hasAttribute('data-pc-save')){current.name=$('#pcName',root).value.trim()||'Plano sin título';current.updatedAt=new Date().toISOString();const i=plans.findIndex(p=>p.id===current.id);if(i<0)plans.unshift(current);else plans[i]=current;persist();return}
 if(b.hasAttribute('data-pc-new')){current=fresh('Plano nuevo');undoStack=[];render();return}
 if(b.dataset.pcOpen){current=plans.find(p=>p.id===b.dataset.pcOpen);undoStack=[];render();return}
 if(b.dataset.pcDelete){if(!confirm('¿Borrar este plano guardado?'))return;plans=plans.filter(p=>p.id!==b.dataset.pcDelete);if(current.id===b.dataset.pcDelete)current=plans[0]||fresh();persist();render();return}
 if(b.hasAttribute('data-pc-undo')){const previous=undoStack.pop();if(previous){current=JSON.parse(previous);render()}else status('No hay más acciones que deshacer.');return}
 if(b.dataset.pcZoom){scale=Math.max(28,Math.min(150,scale+(b.dataset.pcZoom==='in'?12:-12)));draw();return}
}
function mount(){const target=$('#planCreatorMount');if(!target)return;const id=window.LQDDPlanCreatorProjectId?.();if(!id)return;if(root===target&&projectId===id)return;root=target;projectId=id;read();render()}
const observer=new MutationObserver(()=>{const target=$('#planCreatorMount');if(target&&window.LQDDPlanCreatorProjectId?.())mount();else if(!target)root=null});
document.addEventListener('DOMContentLoaded',()=>{observer.observe(document.body,{childList:true,subtree:true});mount()});
window.addEventListener('resize',()=>{if(root)draw()});
})();