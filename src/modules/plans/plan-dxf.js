/* Importación DXF ASCII 2D local. No interpreta líneas de cotas como muros. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.LQDDPlanDXF=api;api.mount()}})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const units={1:['Pulgadas',.0254],2:['Pies',.3048],4:['Milímetros',.001],5:['Centímetros',.01],6:['Metros',1],7:['Kilómetros',1000],10:['Yardas',.9144],13:['Micrómetros',.000001],14:['Decímetros',.1]};
const MAX=30000, WALL_MAX=500;
const first=(r,k,d='')=>r.find(p=>p[0]===k)?.[1]??d;
const n=(r,k,d=0)=>Number(first(r,k,d));
const point=(r,x=10,y=20)=>({x:n(r,x,NaN),y:n(r,y,NaN)});
const valid=p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e12&&Math.abs(p.y)<1e12;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const wallName=s=>/(^|[^a-z])(wall|walls|muro|muros|pared|paredes|tabique|tabiques|particion|partition)([^a-z]|$)/i.test(s);
const axisName=s=>wallName(s)&&/(eje|axis|center|centre)/i.test(s);
function parse(text){
 if(typeof text!=='string'||text.startsWith('AutoCAD Binary DXF')||text.includes('\0'))throw Error('Exporta el plano como DXF ASCII (texto), no DXF binario.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);while(lines.length&&lines.at(-1)==='')lines.pop();
 if(lines.length%2)throw Error('El DXF está incompleto.');
 const pairs=[];for(let i=0;i<lines.length;i+=2){const c=lines[i].trim();if(!/^\d+$/.test(c))throw Error('El archivo no es un DXF ASCII válido.');pairs.push([Number(c),lines[i+1].trim()])}
 let section='',unit=0,records=[],blocks=new Map(),layers=new Map(),block=null,unknown=0,hasEntities=false;
 for(let i=0;i<pairs.length;){
  const [code,value]=pairs[i++];
  if(code===0&&value==='SECTION'){section=pairs[i]?.[0]===2?pairs[i++][1]:'';if(section==='ENTITIES')hasEntities=true;continue}
  if(code===0&&value==='ENDSEC'){section='';block=null;continue}
  if(section==='HEADER'&&code===9&&value==='$INSUNITS'){if(pairs[i]?.[0]===70)unit=Number(pairs[i++][1]);continue}
  if(code!==0)continue;
  const r=[];while(i<pairs.length&&pairs[i][0]!==0)r.push(pairs[i++]);
  if(section==='TABLES'&&value==='LAYER'){layers.set(first(r,2),{hidden:n(r,62,7)<0||!!(n(r,70)&1)});continue}
  if(section==='BLOCKS'&&value==='BLOCK'){block={name:first(r,2),base:point(r),records:[]};if(!valid(block.base))block.base={x:0,y:0};blocks.set(block.name,block);continue}
  if(section==='BLOCKS'&&value==='ENDBLK'){block=null;continue}
  if(section==='ENTITIES'||section==='BLOCKS'&&block){const list=section==='ENTITIES'?records:block.records;list.push({type:value,r})}
 }
 if(!hasEntities)throw Error('No se encontró la sección ENTITIES del DXF.');
 const paths=[],labels=[];let segments=0,limited=false;
 const identity=p=>p;
 function add(points,layer,straight,closed=false){
  if(points.length<2||points.some(p=>!valid(p)))return;
  if(closed&&distance(points[0],points.at(-1))>1e-8)points=[...points,points[0]];
  if(segments+points.length-1>MAX){limited=true;return}
  paths.push({points,layer,straight});segments+=points.length-1;
 }
 function arc(center,radius,start,end){if(!valid(center)||!(radius>0&&Number.isFinite(radius)))return [];
  if(!Number.isFinite(start)||!Number.isFinite(end))return [];let sweep=end-start;if(sweep<0)sweep=((sweep%(Math.PI*2))+Math.PI*2)%(Math.PI*2);if(sweep>Math.PI*2)sweep=Math.PI*2;
  const count=Math.max(2,Math.ceil(sweep/(Math.PI/36)));return Array.from({length:count+1},(_,i)=>({x:center.x+radius*Math.cos(start+sweep*i/count),y:center.y+radius*Math.sin(start+sweep*i/count)}))
 }
 function bulgeSegment(a,b,g){
  if(!g||Math.abs(g)<1e-8)return [a,b];
  const d=distance(a,b);if(d<1e-9)return [a,b];
  const q=d*(1-g*g)/(4*g),center={x:(a.x+b.x)/2-(b.y-a.y)/d*q,y:(a.y+b.y)/2+(b.x-a.x)/d*q},angle=Math.atan2(a.y-center.y,a.x-center.x),sweep=4*Math.atan(g),radius=distance(a,center),count=Math.min(120,Math.max(3,Math.ceil(Math.abs(sweep)/(Math.PI/36))));
  return Array.from({length:count+1},(_,i)=>i===0?a:i===count?b:{x:center.x+radius*Math.cos(angle+sweep*i/count),y:center.y+radius*Math.sin(angle+sweep*i/count)})
 }
 function polyVertices(vertices,closed,layer,transform){
  for(let i=0;i<vertices.length-(closed?0:1);i++){const a=vertices[i],b=vertices[(i+1)%vertices.length];add(bulgeSegment(a,b,a.bulge).map(transform),layer,!a.bulge)}
 }
 let visits=0;
 function expand(list,transform=identity,inherited='0',depth=0,stack=new Set()){
  if(depth>8||limited){unknown++;return}
  for(let i=0;i<list.length;i++){
   if(++visits>MAX*3){limited=true;return}
   const {type,r}=list[i];if(n(r,67)===1||first(r,410,'Model')!=='Model'&&first(r,410,'Model')!=='model')continue;
   const named=first(r,8,'0'),layer=named==='0'?inherited:named;if(layers.get(layer)?.hidden||n(r,60)===1)continue;
   const xy=point(r);
   if(type==='LINE'){add([xy,point(r,11,21)].map(transform),layer,true)}
   else if(type==='LWPOLYLINE'){
    const vs=[];let v;for(const [c,s] of r){if(c===10){v={x:Number(s),y:NaN,bulge:0};vs.push(v)}else if(c===20&&v)v.y=Number(s);else if(c===42&&v)v.bulge=Number(s)}
    if(vs.every(valid))polyVertices(vs,!!(n(r,70)&1),layer,transform)
   }else if(type==='POLYLINE'){
    const vs=[];while(list[i+1]?.type==='VERTEX'){const v=list[++i].r;vs.push({...point(v),bulge:n(v,42)})}if(list[i+1]?.type==='SEQEND')i++;
    if(n(r,70)&(8|16|64)){unknown++;continue}if(vs.every(valid))polyVertices(vs,!!(n(r,70)&1),layer,transform)
   }else if(type==='ARC'||type==='CIRCLE'){add(arc(xy,n(r,40),type==='CIRCLE'?0:n(r,50)*Math.PI/180,type==='CIRCLE'?2*Math.PI:n(r,51)*Math.PI/180).map(transform),layer,false)}
   else if(type==='TEXT'||type==='MTEXT'){const p=transform(xy),label=r.filter(x=>x[0]===1||x[0]===3).map(x=>x[1]).join('').replace(/\\P/g,' ').slice(0,100);if(valid(p)&&label&&labels.length<1500)labels.push({...p,text:label,layer})}
   else if(type==='INSERT'){
    const name=first(r,2),b=blocks.get(name);if(!b||stack.has(name)||!valid(xy)){unknown++;continue}
    const sx=n(r,41,1),sy=n(r,42,1),rad=n(r,50)*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);
    const cols=Math.max(1,Math.min(30,n(r,70,1))),rows=Math.max(1,Math.min(30,n(r,71,1)));
    const next=new Set(stack);next.add(name);
    for(let j=0;j<rows&&!limited;j++)for(let k=0;k<cols&&!limited;k++)expand(b.records,p=>{const x=(p.x-b.base.x)*sx+k*n(r,44),y=(p.y-b.base.y)*sy+j*n(r,45);return transform({x:xy.x+x*cs-y*sn,y:xy.y+x*sn+y*cs})},layer,depth+1,next)
   }else if(!['SEQEND','VERTEX','ATTRIB','ATTDEF'].includes(type))unknown++;
  }
 }
 expand(records);
 if(!paths.length)throw Error('No se encontraron líneas 2D compatibles en el espacio modelo.');
 if(limited)throw Error('El dibujo supera el límite de geometría. Exporta únicamente la planta que necesitas.');
 const counts=new Map();for(const p of paths){const v=counts.get(p.layer)||{name:p.layer,segments:0,straight:0};v.segments+=p.points.length-1;if(p.straight)v.straight+=p.points.length-1;counts.set(p.layer,v)}
 return {unit,paths,labels,layers:[...counts.values()].sort((a,b)=>Number(axisName(b.name))-Number(axisName(a.name))||Number(wallName(b.name))-Number(wallName(a.name))||a.name.localeCompare(b.name)),unknown};
}
function bounds(paths){
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
 for(const {points} of paths)for(const p of points){left=Math.min(left,p.x);right=Math.max(right,p.x);bottom=Math.min(bottom,p.y);top=Math.max(top,p.y)}
 if(!Number.isFinite(left))throw Error('No hay geometría visible.');
 const pad=Math.max(right-left,top-bottom,1)*.025;return {left:left-pad,right:right+pad,bottom:bottom-pad,top:top+pad}
}
function prepare(doc,unit,selected=[],onlySelected=false){
 const ratioUnit=units[unit]?.[1];if(!ratioUnit)throw Error('Selecciona las unidades reales del archivo DXF.');
 const chosen=new Set(selected),paths=onlySelected?doc.paths.filter(p=>chosen.has(p.layer)):doc.paths,box=bounds(paths),w=box.right-box.left,h=box.top-box.bottom;
 if(Math.max(w,h)*ratioUnit>2000)throw Error('La planta supera 2 km. Comprueba las unidades o exporta una planta por separado.');
 const density=2200/Math.max(w,h),width=Math.max(1,Math.ceil(w*density)),height=Math.max(1,Math.ceil(h*density)),ratio=ratioUnit/density;
 const cx=(box.left+box.right)/2,cy=(box.bottom+box.top)/2;
 const pixel=p=>({x:(p.x-cx)*density+width/2,y:(cy-p.y)*density+height/2});
 const metric=p=>({x:(p.x-cx)*ratioUnit,y:(cy-p.y)*ratioUnit});
 const walls=[],seen=new Set();
 for(const path of paths)if(path.straight&&chosen.has(path.layer))for(let i=1;i<path.points.length;i++){
  const a=metric(path.points[i-1]),b=metric(path.points[i]);if(distance(a,b)<.05)continue;
  const key=[a,b].map(p=>Math.round(p.x*10000)+','+Math.round(p.y*10000)).sort().join(':');if(seen.has(key))continue;seen.add(key);
  walls.push({x1:a.x,y1:a.y,x2:b.x,y2:b.y,layer:path.layer});
 }
 if(walls.length>WALL_MAX)throw Error('Hay demasiadas líneas seleccionadas para editar como muros (máximo '+WALL_MAX+'). Selecciona solo capas de ejes o usa fondo de referencia.');
 const labels=doc.labels.filter(l=>!onlySelected||chosen.has(l.layer)).map(l=>({...pixel(l),text:l.text}));
 return {width,height,ratio,pixel,paths,walls,labels};
}
function preview(canvas,prepared,chosen=[]){
 canvas.width=prepared.width;canvas.height=prepared.height;const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.lineJoin='round';c.lineCap='round';
 const selected=new Set(chosen);
 for(const p of prepared.paths){c.strokeStyle=selected.has(p.layer)?'#185d85':'#334155';c.lineWidth=selected.has(p.layer)?2.4:1.55;c.beginPath();p.points.forEach((v,i)=>{const a=prepared.pixel(v);if(i)c.lineTo(a.x,a.y);else c.moveTo(a.x,a.y)});c.stroke()}
 c.font='13px sans-serif';c.fillStyle='#475569';for(const l of prepared.labels)c.fillText(l.text,l.x,l.y);
 return canvas;
}
function mount(){
 if(typeof document==='undefined')return;
 document.addEventListener('change',async e=>{
  if(e.target.id!=='projectDxfFile')return;
  const file=e.target.files?.[0],project=window.LQDDPlanCreatorProjectId?.();e.target.value='';if(!file||!project)return;
  const panel=document.querySelector('#dxfImportPanel');if(!panel)return;
  panel.hidden=false;panel.textContent='Leyendo DXF…';
  try{
   if(!/\.dxf$/i.test(file.name)||file.size>20*1024*1024)throw Error('Selecciona un DXF de hasta 20 MB.');
   const bytes=await file.arrayBuffer();if(!panel.isConnected||window.LQDDPlanCreatorProjectId?.()!==project)return;
   const doc=parse(new TextDecoder().decode(bytes));
   const digest=await crypto.subtle.digest('SHA-256',bytes),hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   if(!panel.isConnected||window.LQDDPlanCreatorProjectId?.()!==project)return;
   panel.innerHTML='<div class="dxf-heading"><strong>Importar DXF</strong><button type="button" class="small-button" data-dxf-close>Cerrar</button></div><label>Unidades del dibujo<select data-dxf-units><option value="">Selecciona las unidades</option></select></label><p class="field-help">Selecciona únicamente capas de <strong>ejes de muros</strong>. Si el dibujo contiene las dos caras de cada muro, déjalas como referencia para evitar duplicar paredes.</p><div class="dxf-layers"></div><label class="pc-snap-toggle"><input type="checkbox" data-dxf-only> Mostrar solo las capas seleccionadas (si hay varias plantas, cajetines o detalles)</label><canvas class="dxf-preview" aria-label="Vista previa del DXF"></canvas><p class="field-help" data-dxf-info></p><button type="button" class="primary-button" data-dxf-import>Crear copia editable</button><p class="field-help">El original permanece en tu dispositivo. Se guarda la copia editable en el proyecto; las alturas y espesores requieren revisión.</p>';
   const select=panel.querySelector('[data-dxf-units]');for(const [code,[label]] of Object.entries(units)){const option=document.createElement('option');option.value=code;option.textContent=label;select.append(option)}select.value=units[doc.unit]?String(doc.unit):'';
   const list=panel.querySelector('.dxf-layers');
   for(const layer of doc.layers.slice(0,300)){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=layer.name;input.checked=axisName(layer.name)&&layer.straight>0;input.disabled=!layer.straight;label.append(input,document.createTextNode(layer.name+' · '+layer.straight+' tramos rectos'));list.append(label)}
   const only=panel.querySelector('[data-dxf-only]'),canvas=panel.querySelector('canvas'),info=panel.querySelector('[data-dxf-info]'),button=panel.querySelector('[data-dxf-import]');
   let prepared=null;const chosen=()=>[...list.querySelectorAll('input:checked')].map(x=>x.value);
   function update(){
    try{
     const layers=chosen();
     // Preview uses meters as a provisional display scale until the actual units are selected.
     prepared=prepare(doc,Number(select.value)||4,layers,only.checked);preview(canvas,prepared,layers);
     info.textContent=prepared.walls.length+' tramos de eje editables'+(!prepared.walls.length?' · fondo de referencia para reconocer o calcar':'')+(doc.unknown?' · '+doc.unknown+' entidades de tipo no compatible omitidas':'')+(doc.layers.length>300?' · solo se muestran las primeras 300 capas':'');
     button.disabled=!select.value;
    }catch(error){prepared=null;button.disabled=true;info.textContent=error.message}
   }
   panel.onchange=update;panel.querySelector('[data-dxf-close]').onclick=()=>{panel.hidden=true;panel.innerHTML='';panel.onchange=null};
   button.onclick=async()=>{
    if(!prepared||!select.value||window.LQDDPlanCreatorProjectId?.()!==project)return;
    const geometry=prepared;button.disabled=true;info.textContent='Creando copia editable…';
    try{
     const ok=await window.LQDDImportDrawing({base:preview(document.createElement('canvas'),geometry),width:geometry.width,height:geometry.height,ratio:geometry.ratio,scaleConfirmed:true,source:'dxf:'+hash,name:file.name.replace(/\.dxf$/i,''),rooms:[],objects:[],labels:geometry.labels,dxfWalls:geometry.walls,dxf:true});
     if(ok&&panel.isConnected){panel.hidden=true;panel.innerHTML='';panel.onchange=null}else if(panel.isConnected){button.disabled=false;update()}
    }catch(error){if(panel.isConnected){info.textContent=error.message;button.disabled=false}}
   };
   update();
  }catch(error){panel.textContent=error.message}
 });
}
return {parse,prepare,preview,units,mount,axisName};
});
