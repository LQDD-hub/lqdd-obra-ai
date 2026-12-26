/* Metric Three.js renderer; editing uses the plan controller as the source of truth. */
import * as T from '../../../vendor/three/three.module.min.js';

const states = new WeakMap();
const radians = d => d * Math.PI / 180;
const wallDecorTypes=['picture','mirror','wallClock','wallArt','wallMirrorRound','wallShelf','wallSconce','wallPanel'];
const wallDecorObject=o=>wallDecorTypes.includes(o.type);
const surfacePatterns={wood:'wood',woodLight:'slats',woodDark:'slats',woodWhite:'slats',tile:'tile',subway:'subway',largeTile:'largeTile',stone:'stone',marble:'marble',slate:'slate',brick:'brick',concrete:'concrete',terrazzo:'terrazzo',hydraulic:'hydraulic',checker:'checker',herringbone:'herringbone',deck:'deck',wallpaper:'wallpaper',fabric:'fabric'};
const wallKinds=new Set(['matte','satin','wood','woodLight','woodDark','woodWhite','tile','subway','largeTile','stone','marble','slate','brick','concrete','terrazzo','wallpaper','fabric']);
const color = value => new T.Color(value || '#d8d1c6');
const inside = (p, points) => {
 let hit=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit}
 return hit;
};
const distanceToSegment = (p,a,b) => {const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;const t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)};
function bounds(data){
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,height=2.4;
 const include=p=>{if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)};
 for(const r of data.rooms)for(const p of r.points)include(p);
 for(const w of data.boxes){include(w.a);include(w.b);height=Math.max(height,w.z1)}
 for(const o of data.objects){height=Math.max(height,o.height||0);for(const f of o.faces)for(const p of f.points)include(p)}
 if(!Number.isFinite(minX))return {x:0,y:0,width:4,depth:4,height:2.5,size:4};
 const width=Math.max(1,maxX-minX),depth=Math.max(1,maxY-minY);
 return {x:(minX+maxX)/2,y:(minY+maxY)/2,width,depth,height,size:Math.max(width,depth,height)};
}
// Local procedural material maps: repeating metric plank/stone/cloth patterns.
// No network or paid textures; deterministic so the same project looks the same.
function mapTexture(kind){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const c=canvas.getContext('2d');c.scale?.(2,2);let seed=139;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296};
 c.fillStyle='#dedbd4';c.fillRect(0,0,256,256);
 if(kind==='wood'){
  for(let row=0;row<8;row++){
   const h=32,y=row*h,tone=198+Math.floor(random()*37);c.fillStyle=`rgb(${tone},${tone-12},${tone-28})`;c.fillRect(0,y,256,h);
   for(let j=0;j<33;j++){c.lineWidth=.35+random()*.55;c.strokeStyle=`rgba(99,64,35,${.035+random()*.11})`;c.beginPath();const off=random()*h;c.moveTo(0,y+off);c.bezierCurveTo(70,y+off+(random()-.5)*7,170,y+off+(random()-.5)*5,256,y+off);c.stroke()}
   c.fillStyle='rgba(68,45,24,.32)';c.fillRect(0,y,256,1.3);c.fillRect((row%3)*84,y,1,h);
  }
 }else if(kind==='slats'||kind==='deck'){
  c.fillStyle='#e7e2db';c.fillRect(0,0,256,256);
  const stripes=kind==='deck'?8:12,step=256/stripes;
  for(let i=0;i<stripes;i++){const x=i*step,tint=206+Math.floor(random()*36);c.fillStyle=`rgb(${tint},${tint-4},${tint-9})`;c.fillRect(x,0,step-2,256);c.fillStyle='#8c8478';c.fillRect(x+step-2,0,2,256);
   for(let j=0;j<20;j++){const pos=x+random()*(step-3);c.fillStyle=`rgba(86,74,60,${random()*.13})`;c.fillRect(pos,0,.7,256);}}
 }else if(kind==='herringbone'){
  c.fillStyle='#d5cec2';c.fillRect(0,0,256,256);
  for(let y=-64;y<320;y+=64)for(let x=-64;x<320;x+=64){
   const tone=194+Math.floor(random()*46);c.fillStyle=`rgb(${tone},${tone-5},${tone-12})`;
   c.save?.();c.translate?.(x+32,y+32);c.rotate?.(((x+y)/64%2===0?45:-45)*Math.PI/180);c.fillRect(-44,-11,88,22);c.strokeStyle='#8d8274';c.lineWidth=.85;c.strokeRect(-44,-11,88,22);
   for(let j=0;j<7;j++){c.fillStyle='rgba(95,81,62,.13)';c.fillRect(-43,-9+j*2.7,85,.5)}c.restore?.();
  }
 }else if(['subway','largeTile','brick','checker','hydraulic','slate'].includes(kind)){
  c.fillStyle='#f0efea';c.fillRect(0,0,256,256);
  const stepX=kind==='subway'?128:kind==='brick'?64:kind==='largeTile'?256:64;
  const stepY=kind==='subway'?48:kind==='brick'?32:kind==='largeTile'?256:64;
  for(let y=0;y<256;y+=stepY)for(let x=-stepX;x<256;x+=stepX){
   const off=['subway','brick'].includes(kind)&&Math.round(y/stepY)%2?stepX/2:0,xx=x+off;
   const shade=kind==='checker'?((x/stepX+y/stepY)%2===0?238:77):213+Math.floor(random()*30);
   c.fillStyle=`rgb(${shade},${shade},${shade-3})`;c.fillRect(xx+1,y+1,stepX-2,stepY-2);
   if(kind==='hydraulic'){
    c.fillStyle='rgba(65,92,89,.35)';for(let j=0;j<4;j++){const u=xx+stepX/2,v=y+stepY/2;c.beginPath();c.moveTo(u,v);c.lineTo(u+Math.cos(j*Math.PI/2)*stepX*.39,v+Math.sin(j*Math.PI/2)*stepY*.39);c.lineTo(u+Math.cos(j*Math.PI/2+.65)*stepX*.30,v+Math.sin(j*Math.PI/2+.65)*stepY*.30);c.closePath?.();c.fill?.()}}
   if(kind==='slate'){for(let j=0;j<18;j++){c.fillStyle='rgba(95,104,108,.14)';c.fillRect(xx+random()*stepX,y+random()*stepY,random()*24+1,1)}}
  }
 }else if(['marble','concrete','terrazzo','wallpaper'].includes(kind)){
  c.fillStyle=kind==='marble'?'#f4f2ee':'#e3dfd8';c.fillRect(0,0,256,256);
  for(let i=0;i<(kind==='terrazzo'?260:180);i++){const x=random()*256,y=random()*256;
   c.fillStyle=kind==='terrazzo'?['#8e928c','#b2a399','#c0bbb0','#a0a9a8','#d3c4b8'][i%5]:`rgba(105,103,97,${.025+random()*.08})`;
   c.fillRect(x,y,kind==='terrazzo'?1+random()*7:1+random()*12,kind==='terrazzo'?1+random()*5:1+random()*3)}
  if(kind==='marble'){for(let i=0;i<9;i++){const x=-70+i*48;c.strokeStyle=`rgba(103,110,115,${.12+random()*.20})`;c.lineWidth=.4+random()*2;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+95,65,x-45,185,x+80,256);c.stroke()}}
  if(kind==='wallpaper'){c.strokeStyle='rgba(113,101,83,.26)';c.lineWidth=1.2;for(let y=0;y<256;y+=32)for(let x=0;x<256;x+=32){c.beginPath();c.moveTo(x+16,y);c.lineTo(x+32,y+16);c.lineTo(x+16,y+32);c.lineTo(x,y+16);c.lineTo(x+16,y);c.stroke();}}
 }else if(kind==='tile'||kind==='stone'){
  c.fillStyle=kind==='tile'?'#f3f1ec':'#dadad6';c.fillRect(0,0,256,256);
  for(let i=0;i<75;i++){const x=random()*256,y=random()*256;c.fillStyle=`rgba(130,124,111,${random()*.08})`;c.fillRect(x,y,random()*30+1,random()*3+1)}
  if(kind==='stone'){for(let i=0;i<5;i++){const x=random()*256;c.strokeStyle='rgba(105,111,113,.12)';c.lineWidth=random()*2+.5;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+60,85,x-50,170,x+20,256);c.stroke()}}
  else{c.strokeStyle='#c1beb6';c.lineWidth=1.6;c.strokeRect(0,0,128,128);c.strokeRect(128,0,128,128);c.strokeRect(0,128,128,128);c.strokeRect(128,128,128,128)}
 }else if(kind==='fabric'){
  c.fillStyle='#e2e0d9';c.fillRect(0,0,256,256);for(let i=0;i<256;i+=4){c.fillStyle='#d3d0c8';c.fillRect(i,0,1,256);c.fillRect(0,i,256,1)}
 }
 const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function createSceneState(renderer=null){
 if(renderer){renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;}
 const scene=new T.Scene();scene.background=new T.Color('#e6ebef');
 const camera=new T.PerspectiveCamera(42,1,.04,300);
 const sky=new T.HemisphereLight('#fff9ec','#9c9b95',1.25);scene.add(sky);
 const sun=new T.DirectionalLight('#fff4e3',3.1);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.014;sun.shadow.bias=-.00010;sun.shadow.radius=2;scene.add(sun,sun.target);
 const fill=new T.DirectionalLight('#dce9ff',.50);scene.add(fill);
 const world=new T.Group();scene.add(world);
 let environment=null;
 if(renderer){
  // A small local reflection map gives glass, polished metal and ceramics
  // a soft studio/window reflection without external images.
  const cv=document.createElement('canvas');cv.width=256;cv.height=128;
  const c=cv.getContext('2d'),g=c.createLinearGradient(0,0,0,128);
  g.addColorStop(0,'#eef5ff');g.addColorStop(.48,'#d7e1e9');g.addColorStop(.55,'#a5a39d');g.addColorStop(1,'#716b61');c.fillStyle=g;c.fillRect(0,0,256,128);
  c.fillStyle='#fff9e8';c.fillRect(20,25,48,38);c.fillStyle='#a1b1c2';c.fillRect(155,35,34,32);
  environment=new T.CanvasTexture(cv);environment.mapping=T.EquirectangularReflectionMapping;environment.colorSpace=T.SRGBColorSpace;scene.environment=environment;scene.environmentIntensity=.45;
 }
 const state={renderer,scene,camera,world,sun,fill,materials:new Map(),textures:new Map(),key:null,walls:[],data:null,b:null,environment,ceilings:null,eyeAnchor:null,doorOverrides:new Map(),doorDefaults:new Map()};
 return state;
}
function makeState(canvas){const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});const state=createSceneState(renderer);states.set(canvas,state);return state}
function material(state,kind,tint,alpha=1){
 const id=[kind,tint,alpha].join('|');if(state.materials.has(id))return state.materials.get(id);
 const rough={wood:.65,woodLight:.68,woodDark:.68,woodWhite:.68,fabric:.96,stone:.52,tile:.46,largeTile:.32,subway:.35,marble:.28,satin:.40,ceramic:.24,metal:.34,screen:.23,glass:.12}[kind]??.84;
 const opts={color:color(tint),roughness:rough,metalness:kind==='metal'?.5:0,side:T.DoubleSide};
 if(surfacePatterns[kind]){
  const pattern=surfacePatterns[kind];if(!state.textures.has(pattern))state.textures.set(pattern,mapTexture(pattern));opts.map=state.textures.get(pattern);
  opts.bumpMap=opts.map;opts.bumpScale=kind==='fabric'?.003:kind==='wood'?.012:kind==='tile'?.006:.004;
 }
 if(alpha<1||kind==='glass'){opts.transparent=true;opts.opacity=alpha<1?alpha:.25;opts.depthWrite=false;opts.roughness=.12;opts.metalness=0}
 const m=new T.MeshStandardMaterial(opts);state.materials.set(id,m);return m;
}
function releaseWorld(state){
 clearSelection(state);state.world.traverse(o=>{if(o.geometry)o.geometry.dispose()});
 state.world.clear();for(const m of state.materials.values())m.dispose();state.materials.clear();
 for(const t of state.textures.values())t.dispose();state.textures.clear();state.walls=[];state.objectGroups=new Map();
}
const position=(p,b)=>[p.x-b.x,p.z||0,p.y-b.y];
function meshFaces(state,faces,parent){
 const batches=new Map(),b=state.b;
 for(const f of faces){
  if(!f.points||f.points.length<3)continue;
  const kind=f.material||'matte',key=[kind,f.color,f.alpha??1].join('|');
  let batch=batches.get(key);if(!batch){batch={vertices:[],uv:[],mat:material(state,kind,f.color,f.alpha??1)};batches.set(key,batch)}
  const pts=f.points.map(p=>position(p,b)),a=pts[0],q=pts[1],r=pts[2],u=q.map((v,i)=>v-a[i]),v=r.map((v,i)=>v-a[i]);
  const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]].map(Math.abs);
  const dominant=normal.indexOf(Math.max(...normal)),scale=kind==='fabric'?.32:['wood','deck'].includes(kind)?1.6:kind==='largeTile'?1.2:kind==='subway'?.60:kind==='brick'?.65:kind==='wallpaper'?.66:1.2;
  const uv=p=>dominant===1?[p[0]/scale,p[2]/scale]:dominant===0?[p[2]/scale,p[1]/scale]:[p[0]/scale,p[1]/scale];
  const triangles=f.triangles||Array.from({length:pts.length-2},(_,i)=>[0,i+1,i+2]);
  for(const tri of triangles)for(const i of tri){batch.vertices.push(...pts[i]);batch.uv.push(...uv(pts[i]))}
 }
 for(const batch of batches.values()){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(batch.vertices,3));g.setAttribute('uv',new T.Float32BufferAttribute(batch.uv,2));g.computeVertexNormals();
  const mesh=new T.Mesh(g,batch.mat);mesh.castShadow=!batch.mat.transparent;mesh.receiveShadow=true;parent.add(mesh);
 }
}
function addBox(state,parent,a,b,z0,z1,thickness,tint,kind='matte',alpha=1,faceStyles=null){
 const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);if(l<1e-5||z1-z0<1e-5)return;
 const g=new T.BoxGeometry(l,z1-z0,thickness);
 const styles=Array.from({length:6},(_,i)=>i===4&&faceStyles?faceStyles.positive:i===5&&faceStyles?faceStyles.negative:{kind,tint});
 const uv=g.attributes.uv,index=g.index;
 for(let face=0;face<g.groups.length;face++){
  const pattern=styles[face].kind;if(!surfacePatterns[pattern])continue;
  const scale=pattern==='subway'?.60:pattern==='brick'?.65:pattern==='wallpaper'?.66:pattern==='wood'?1.6:1.2;
  const grp=g.groups[face],seen=new Set(),u=(face<2?thickness:l)/scale,v=(face===2||face===3?thickness:z1-z0)/scale;
  for(let i=grp.start;i<grp.start+grp.count;i++){const j=index.getX(i);if(seen.has(j))continue;seen.add(j);uv.setXY(j,uv.getX(j)*u,uv.getY(j)*v)}
 }
 uv.needsUpdate=true;
 const mats=styles.map(q=>material(state,q.kind,q.tint,alpha));
 let chosen=mats[0];
 if(mats.some(m=>m!==chosen)){
  // First four groups are ends, top and bottom; merge them to avoid extra draw calls.
  g.clearGroups();g.addGroup(0,24,0);g.addGroup(24,6,1);g.addGroup(30,6,2);chosen=[mats[0],mats[4],mats[5]];
 }
 const m=new T.Mesh(g,chosen);
 m.position.set((a.x+b.x)/2-state.b.x,(z0+z1)/2,(a.y+b.y)/2-state.b.y);m.rotation.y=-Math.atan2(dy,dx);
 m.castShadow=alpha>=1;m.receiveShadow=true;parent.add(m);return m;
}
function wallGroups(state,data){
 const source=new Map();
 for(const b of data.boxes){const k=b.wallId||[b.a.x,b.a.y,b.b.x,b.b.y].join('|');if(!source.has(k))source.set(k,{boxes:[],panels:[]});source.get(k).boxes.push(b)}
 for(const p of data.panels){if(source.has(p.wallId))source.get(p.wallId).panels.push(p)}
 for(const w of source.values()){
  const full=new T.Group(),cut=new T.Group();state.world.add(full,cut);
  const longest=w.boxes.reduce((a,b)=>Math.hypot(b.b.x-b.a.x,b.b.y-b.a.y)>Math.hypot(a.b.x-a.a.x,a.b.y-a.a.y)?b:a);
  const mid={x:(longest.a.x+longest.b.x)/2,y:(longest.a.y+longest.b.y)/2};
  const dx=longest.b.x-longest.a.x,dy=longest.b.y-longest.a.y,len=Math.hypot(dx,dy)||1,off=longest.thickness/2+.03;
  const sides=[-1,1].map(s=>data.rooms.some(r=>inside({x:mid.x-dy/len*off*s,y:mid.y+dx/len*off*s},r.points)));
  const exterior=sides[0]!==sides[1];
  for(const [group,limit] of [[full,Infinity],[cut,.32]]){
   for(const box of w.boxes){
    const top=Math.min(box.z1,limit);if(top<=box.z0)continue;
    const style=decor=>({kind:wallKinds.has(decor?.material)?decor.material:'matte',tint:/^#[0-9a-f]{6}$/i.test(decor?.color||'')?decor.color:'#f3eee6'});
    const faceInfo=side=>box.wallFaces?.[side]||{key:JSON.stringify([box.wallId,side,null]),wallId:box.wallId,side,roomKey:null,decor:box.decor};
    const positive=faceInfo('positive'),negative=faceInfo('negative'),legacy=style(box.decor);
    const faces={positive,negative},styles={positive:style(positive.decor),negative:style(negative.decor)};
    const mesh=addBox(state,group,box.a,box.b,box.z0,top,box.thickness,legacy.tint,legacy.kind,1,styles);
    if(mesh){mesh.userData.wallId=box.wallId;mesh.userData.wallFaces=faces}
    if(box.z0===0&&top>.07){const base=addBox(state,group,box.a,box.b,0,.065,box.thickness+.008,'#d7cdbf');if(base){base.userData.wallId=box.wallId;base.userData.wallFaces=faces}}
   }
   for(const p of w.panels){
    if(p.kind==='door'){
     const leaf=new T.Group();leaf.userData.door=p;group.add(leaf);
     const end=Math.min(p.z1,limit);addBox(state,leaf,p.a,p.b,p.z0,end,.037,'#b68b65','wood');
     if(end>1.05){const h={x:p.a.x+(p.b.x-p.a.x)*.86,y:p.a.y+(p.b.y-p.a.y)*.86},j={x:p.a.x+(p.b.x-p.a.x)*.98,y:p.a.y+(p.b.y-p.a.y)*.98};addBox(state,leaf,h,j,.96,1.00,.075,'#9b9f9e','metal')}
     leaf.position.set(p.a.x-state.b.x,0,p.a.y-state.b.y);
     for(const m of leaf.children)m.position.sub(leaf.position);
     if(!state.doorMeshes.has(p))state.doorMeshes.set(p,[]);state.doorMeshes.get(p).push(leaf);
     continue}
    const z0=p.z0,z1=Math.min(p.z1,limit);if(z1-z0<.08)continue;
    const edge=.035,l=Math.hypot(p.b.x-p.a.x,p.b.y-p.a.y),t=Math.min(.15,edge/l),at=x=>({x:p.a.x+(p.b.x-p.a.x)*x,y:p.a.y+(p.b.y-p.a.y)*x});
    addBox(state,group,p.a,p.b,z0,z0+edge,.06,'#f0f3f0');addBox(state,group,p.a,p.b,z1-edge,z1,.06,'#f0f3f0');
    addBox(state,group,p.a,at(t),z0,z1,.06,'#f0f3f0');addBox(state,group,at(1-t),p.b,z0,z1,.06,'#f0f3f0');
    if(l>1.1)addBox(state,group,at(.5-t/2),at(.5+t/2),z0,z1,.048,'#f0f3f0');
    addBox(state,group,at(t),at(1-t),z0+edge,z1-edge,.014,'#b7d9e7','glass',.22);
   }
  }
  state.walls.push({full,cut,mid,exterior});
 }
}
function build(state,data,key){
 const geometryKey=JSON.stringify([data.rooms.map(({finish,color,name,...r})=>r),data.boxes.map(({decor,wallFaces,...b})=>b),data.panels]);
 const keep=state.geometryKey===geometryKey,anchor=keep?state.eyeAnchor:null;
 for(const p of data.panels.filter(p=>p.kind==='door')){const id=doorKey(p),initial=!!p.initiallyOpen;if(state.doorDefaults.has(id)&&state.doorDefaults.get(id)!==initial)state.doorOverrides.delete(id);state.doorDefaults.set(id,initial)}
 releaseWorld(state);state.b=bounds(data);state.data=data;state.key=key;state.geometryKey=geometryKey;state.openDoors=new Set(data.panels.filter(p=>p.kind==='door'&&(state.doorOverrides.get(doorKey(p))??!!p.initiallyOpen)));state.eyeAnchor=anchor&&walkClear(data,anchor.eye,state.openDoors)?anchor:null;state.doorMeshes=new Map();
 const floors=[],ceilings=[];
 for(const r of data.rooms){
  const pts=r.points.map(p=>({...p,z:0})),twod=pts.map(p=>new T.Vector2(p.x,p.y)),triangles=T.ShapeUtils.triangulateShape(twod,[]);
  floors.push({points:pts,triangles,color:r.color||'#e6ded1',material:r.finish||'wood'});
  ceilings.push({points:pts.map(p=>({...p,z:r.height||state.b.height})),triangles,color:'#f7f5ef',material:'matte'});
 }
 state.floors=new T.Group();meshFaces(state,floors,state.floors);state.world.add(state.floors);
 state.ceilings=new T.Group();meshFaces(state,ceilings,state.ceilings);state.ceilings.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false}});state.ceilings.visible=false;state.world.add(state.ceilings);
 wallGroups(state,data);
 for(const o of data.objects){const group=new T.Group();group.userData.objectId=o.id;meshFaces(state,o.faces,group);state.world.add(group);if(o.id)state.objectGroups.set(o.id,group)}
 // Matte ground catches shadows from the cutaway model; no invented room geometry.
 const ground=new T.Mesh(new T.PlaneGeometry(state.b.size*4,state.b.size*4),material(state,'matte','#e8e8e5'));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;state.world.add(ground);
 const s=state.b.size;state.sun.position.set(-s*.75,s*1.35,-s*.55);state.sun.target.position.set(0,0,0);state.fill.position.set(s*.8,s*.85,s*.65);
 Object.assign(state.sun.shadow.camera,{left:-s,right:s,top:s,bottom:-s,near:.1,far:s*5});state.sun.shadow.camera.updateProjectionMatrix();state.sun.shadow.needsUpdate=true;
}
const WALK_RADIUS=.18;
const solidObject=o=>o.height>.12&&!wallDecorObject(o);
function objectDistance(p,o){
 const t=radians(o.angle||0),cs=Math.cos(t),sn=Math.sin(t),dx=p.x-o.x,dy=p.y-o.y;
 return Math.hypot(Math.max(0,Math.abs(dx*cs+dy*sn)-o.width/2),Math.max(0,Math.abs(-dx*sn+dy*cs)-o.depth/2));
}
// Exact distance to the rectangular wall footprint, rather than a rounded oversized jamb.
function wallDistance(p,w){
 const dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.hypot(dx,dy);if(len<1e-8)return Math.hypot(p.x-w.a.x,p.y-w.a.y);
 const x=((p.x-w.a.x)*dx+(p.y-w.a.y)*dy)/len,y=((p.x-w.a.x)*dy-(p.y-w.a.y)*dx)/len;
 return Math.hypot(Math.max(0,-x,x-len),Math.max(0,Math.abs(y)-(w.thickness||.15)/2));
}
const doorKey=p=>p.openingId||JSON.stringify([p.wallId,p.jambA||p.a,p.jambB||p.b]);
function setDoorOpen(state,p,opened){state.doorOverrides.set(doorKey(p),opened);if(opened)state.openDoors.add(p);else state.openDoors.delete(p)}
function portal(p){
 if(p.kind!=='door'||!p.jambA||!p.jambB||p.z0>.08||p.z1<1.82)return null;
 const dx=p.jambB.x-p.jambA.x,dy=p.jambB.y-p.jambA.y,width=Math.hypot(dx,dy);
 if(width<2*WALK_RADIUS+.035)return null;
 return {p,width,ux:dx/width,uy:dy/width,c:{x:(p.jambA.x+p.jambB.x)/2,y:(p.jambA.y+p.jambB.y)/2}};
}
function portalCoordinates(p,d){const x=p.x-d.c.x,y=p.y-d.c.y;return {along:x*d.ux+y*d.uy,normal:-x*d.uy+y*d.ux}}
function closedDoorEnd(p){if(p.kind!=='door'||p.sliding||!p.jambA||!p.jambB)return p.b;return Math.hypot(p.a.x-p.jambA.x,p.a.y-p.jambA.y)<Math.hypot(p.a.x-p.jambB.x,p.a.y-p.jambB.y)?p.jambB:p.jambA}
function walkClear(data,p,opened=new Set()){
 const rooms=data.rooms.filter(r=>r.points.length>=3&&(!r.height||r.height>=1.82));
 // Room polygons may stop at opposite wall faces, or an exterior door may
 // lead outside the recognised floor. A real open doorway supplies a small
 // walkable threshold/landing, not permission to walk through other walls.
 const portals=[...opened].map(portal).filter(Boolean);
 const inPortal=q=>portals.some(d=>{const c=portalCoordinates(q,d);return Math.abs(c.along)<=d.width/2+1e-6&&Math.abs(c.normal)<=1.15});
 const room=rooms.find(r=>inside(p,r.points))||(inPortal(p)?{name:'Acceso'}:null);if(!room)return null;
 const onFloor=q=>rooms.some(r=>inside(q,r.points))||inPortal(q);
 for(let i=0;i<8;i++){const t=i*Math.PI/4,q={x:p.x+WALK_RADIUS*Math.cos(t),y:p.y+WALK_RADIUS*Math.sin(t)};if(!onFloor(q))return null}
 if(data.boxes.some(w=>w.z0<1.82&&w.z1>.02&&wallDistance(p,w)<WALK_RADIUS))return null;
 if((data.panels||[]).some(w=>w.z0<1.82&&w.z1>.02&&!opened.has(w)&&distanceToSegment(p,w.a,closedDoorEnd(w))<WALK_RADIUS+.02))return null;
 if(data.objects.some(o=>solidObject(o)&&objectDistance(p,o)<WALK_RADIUS))return null;
 return room;
}
function updateDoorMeshes(state,eye){
 for(const [p,meshes] of state.doorMeshes){
  const opened=state.openDoors.has(p);
  for(const m of meshes){
   m.visible=!(opened&&p.sliding);
   const leaf=opened&&p.tourLeaf?p.tourLeaf:closedDoorEnd(p);
   m.rotation.y=Math.atan2(p.b.y-p.a.y,p.b.x-p.a.x)-Math.atan2(leaf.y-p.a.y,leaf.x-p.a.x);
  }
 }
}
// Small metric steps, with gentle centring only when actively approaching a genuine door.
export function walkEye(state,view,forward,strafe,meters=.30){
 const anchor=state.eyeAnchor;
 if(!anchor||!view.eye||![forward,strafe,meters].every(Number.isFinite)||meters<=0)return {moved:false,blocked:true};
 const length=Math.hypot(forward,strafe);if(!length)return {moved:false,blocked:false};
 const heading=anchor.heading+radians(view.yaw||0)-anchor.yaw;
 const dx=(Math.sin(heading)*forward-Math.cos(heading)*strafe)/length,dy=(Math.cos(heading)*forward+Math.sin(heading)*strafe)/length;
 const count=Math.ceil(Math.min(meters,1)/.045),step=Math.min(meters,1)/count,doors=(state.data.panels||[]).map(portal).filter(Boolean);
 let moved=false,opened=false;
 for(let i=0;i<count;i++){
  const approach=doors.map(d=>({...d,...portalCoordinates(anchor.eye,d),velocity:-dx*d.uy+dy*d.ux})).filter(d=>Math.abs(d.normal)<.85&&Math.abs(d.along)<d.width/2+.16&&Math.abs(d.velocity)>.45&&(d.normal*d.velocity<.03)).sort((a,b)=>Math.hypot(a.normal,a.along)-Math.hypot(b.normal,b.along))[0];
  let p={x:anchor.eye.x+dx*step,y:anchor.eye.y+dy*step};
  if(approach){
   if(!state.openDoors.has(approach.p)){setDoorOpen(state,approach.p,true);opened=true}
   const coords=portalCoordinates(p,approach),correction=Math.max(-step*.85,Math.min(step*.85,-coords.along));
   if(Math.abs(coords.normal)<.65){p.x+=approach.ux*correction;p.y+=approach.uy*correction}
  }
  // A leaf approached from the side can obstruct the camera before it reaches
  // the jamb. Open genuine doors on contact as well as head-on approaches.
  for(const d of doors)if(!state.openDoors.has(d.p)&&distanceToSegment(p,d.p.a,closedDoorEnd(d.p))<WALK_RADIUS+.045&&distanceToSegment(p,d.p.a,closedDoorEnd(d.p))<distanceToSegment(anchor.eye,d.p.a,closedDoorEnd(d.p))){setDoorOpen(state,d.p,true);opened=true}
  let room=walkClear(state.data,p,state.openDoors);
  if(!room&&approach){
   // Try a small lateral step towards the centre of the jamb; never jump a wall.
   const correction=Math.max(-step,Math.min(step,-approach.along));
   const q={x:anchor.eye.x+approach.ux*correction,y:anchor.eye.y+approach.uy*correction};
   room=walkClear(state.data,q,state.openDoors);if(room&&Math.abs(correction)>.001)p=q;else room=null;
  }
  if(!room){
   // Slide along the free axis at a wall, jamb or furniture; do not jump obstacles.
   const candidates=[{x:anchor.eye.x+dx*step,y:anchor.eye.y},{x:anchor.eye.x,y:anchor.eye.y+dy*step}].sort((a,b)=>Math.hypot(b.x-anchor.eye.x,b.y-anchor.eye.y)-Math.hypot(a.x-anchor.eye.x,a.y-anchor.eye.y));
   for(const q of candidates){if(Math.hypot(q.x-anchor.eye.x,q.y-anchor.eye.y)<1e-5)continue;const free=walkClear(state.data,q,state.openDoors);if(free){p=q;room=free;break}}
  }
  if(!room)return {moved,blocked:true,opened};
  anchor.eye=p;anchor.roomName=room.name||'Estancia';moved=true;
 }
 return {moved,blocked:false,opened};
}
export function walk(canvas,view,forward,strafe,meters){const state=states.get(canvas);return state?walkEye(state,view,forward,strafe,meters):{moved:false,blocked:true}}
function eyePosition(data,b,yaw,roomKey,opened=new Set()){
 const rooms=[...data.rooms].sort((a,c)=>((c.key===roomKey?1:0)-(a.key===roomKey?1:0))||(c.area||0)-(a.area||0));
 const objects=data.objects.filter(o=>o.height>.16&&!wallDecorObject(o)).map(o=>({...o,cs:Math.cos(radians(o.angle||0)),sn:Math.sin(radians(o.angle||0))}));
 const distObject=(p,o)=>{const dx=p.x-o.x,dy=p.y-o.y;return Math.hypot(Math.max(0,Math.abs(dx*o.cs+dy*o.sn)-o.width/2),Math.max(0,Math.abs(-dx*o.sn+dy*o.cs)-o.depth/2))};
 const doors=(data.panels||[]).filter(p=>p.kind==='door'&&p.z1>1.55&&!(opened.has(p)&&p.sliding));
 const leafEnd=p=>opened.has(p)&&p.tourLeaf?p.tourLeaf:closedDoorEnd(p);
 const tall=objects.filter(o=>o.height>=1.38);
 for(const r of rooms){
  const pts=r.points;if(pts.length<3||r.height&&r.height<1.65)continue;
  const left=Math.min(...pts.map(p=>p.x)),right=Math.max(...pts.map(p=>p.x)),top=Math.min(...pts.map(p=>p.y)),bottom=Math.max(...pts.map(p=>p.y)),width=right-left,depth=bottom-top;
  const boundary=p=>Math.min(...pts.map((a,i)=>distanceToSegment(p,a,pts[(i+1)%pts.length])));
  const clearance=p=>Math.min(boundary(p),...objects.map(o=>distObject(p,o)),...doors.map(d=>distanceToSegment(p,d.a,leafEnd(d))));
  const candidates=[],step=Math.max(.16,Math.max(width,depth)/28);
  for(let y=top+step/2;y<bottom;y+=step)for(let x=left+step/2;x<right;x+=step){const p={x,y};if(!inside(p,pts))continue;const free=clearance(p);if(free>=.36&&walkClear(data,p,opened))candidates.push({p,free})}
  candidates.sort((a,b)=>b.free-a.free);
  const shortlist=[],cells=new Set();for(const q of candidates){const k=[Math.round(q.p.x/.45),Math.round(q.p.y/.45)].join(':');if(cells.has(k))continue;cells.add(k);shortlist.push(q);if(shortlist.length>=36)break}
  const ray=(p,angle)=>{for(let d=.12;d<=5.4;d+=.12){const q={x:p.x+Math.sin(angle)*d,y:p.y+Math.cos(angle)*d};if(!inside(q,pts)||boundary(q)<.075||tall.some(o=>distObject(q,o)<.045)||doors.some(o=>distanceToSegment(q,o.a,leafEnd(o))<.045))return d}return 5.4};
  let best=null,score=-Infinity;
  for(const {p,free} of shortlist)for(let i=0;i<24;i++){
   const h=i*Math.PI/12,distances=[-.4,-.2,0,.2,.4].map(d=>ray(p,h+d)),centre=distances[2],min=Math.min(...distances),avg=distances.reduce((a,b)=>a+b,0)/5;
   if(centre<1.15||min<.65)continue;
   const cost=Math.min(free,1.3)*2+avg*.65+min*1.35+centre*.15;
   if(cost>score){score=cost;best={eye:p,target:{x:p.x+Math.sin(h)*centre,y:p.y+Math.cos(h)*centre},roomName:r.name||'Estancia',yaw,heading:h}}
  }
  if(best)return best;
 }
 return null;
}
export function render(canvas,key,getData,view){
 let state=states.get(canvas);if(!state)state=makeState(canvas);
 if(state.planId!==view.planId){state.planId=view.planId;state.doorOverrides.clear();state.doorDefaults.clear();state.eyeAnchor=null;state.key=null}
 if(state.key!==key){if(state.lastRoomKey!==view.roomKey)state.eyeAnchor=null;build(state,getData(),key)}state.lastRoomKey=view.roomKey;
 const b=state.b,rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return {eye:false};
 // Retain the native high-DPI detail when possible, with a mobile-safe GPU pixel budget.
 const pixelRatio=Math.min(3,Math.max(1,window.devicePixelRatio||1),Math.sqrt(3200000/(rect.width*rect.height)));
 const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
 if(state.width!==width||state.height!==height||state.dpr!==pixelRatio){state.renderer.setPixelRatio(pixelRatio);state.renderer.setSize(width,height,false);state.width=width;state.height=height;state.dpr=pixelRatio}
 const result=updateView(state,view,width,height);setSelection(state,view.selectedId);state.renderer.render(state.scene,state.camera);return result;
}
// CPU-side scene tests and renderer share the same camera and geometry.
export function createSceneGraph(data){const state=createSceneState();build(state,data,'fixture');return state}
export function updateView(state,view,width,height){const b=state.b;
 const yaw=radians(view.yaw||0),pitch=radians(Math.max(22,Math.min(view.eye?78:89,view.pitch||52))),dx=Math.sin(yaw),dz=Math.cos(yaw);
 if(!view.eye)state.eyeAnchor=null;
 if(view.eye&&!state.eyeAnchor){const anchor=eyePosition(state.data,b,yaw,view.roomKey,state.openDoors);if(anchor)state.eyeAnchor={...anchor,pitch:view.pitch||52}}
 const eye=view.eye?state.eyeAnchor:null;
 if(eye){
  const heading=eye.heading+yaw-eye.yaw,tilt=radians(Math.max(-38,Math.min(38,(view.pitch||52)-eye.pitch)));
  const x=eye.eye.x-b.x,z=eye.eye.y-b.y;
  state.camera.position.set(x,1.58,z);state.camera.lookAt(x+Math.sin(heading)*2,1.58+Math.tan(tilt)*2,z+Math.cos(heading)*2);const aspect=Math.max(.35,width/height),zoom=Math.max(.40,Math.min(2.2,view.zoom||1));const horizontal=2*Math.atan(Math.tan(radians(108/2))/zoom);state.camera.fov=Math.min(145,2*Math.atan(Math.tan(Math.min(radians(136),horizontal)/2)/aspect)*180/Math.PI);state.camera.zoom=1;
 }else{
  // Fit every corner of the actual scene bounds in the portrait/landscape
  // camera frustum rather than estimating from an unprojected diagonal.
  // Fit about the model itself. Pan belongs to the screen plane rather
  // than the global X/Z axes, which rotate underneath the camera.
  const target=new T.Vector3(0,b.height*.5,0);
  const forward=new T.Vector3(dx*Math.cos(pitch),Math.sin(pitch),dz*Math.cos(pitch));
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),up=new T.Vector3(-dx*Math.sin(pitch),Math.cos(pitch),-dz*Math.sin(pitch));
  const tan=Math.tan(radians(21))*.88,aspect=Math.max(.1,width/height);let distance=0;
  for(const x of [-b.width/2-.16,b.width/2+.16])for(const y of [0,b.height])for(const z of [-b.depth/2-.16,b.depth/2+.16]){
   const p=new T.Vector3(x,y,z).sub(target),near=p.dot(forward);
   distance=Math.max(distance,near+Math.abs(p.dot(right))/(tan*aspect),near+Math.abs(p.dot(up))/tan);
  }
  state.camera.position.copy(target).addScaledVector(forward,Math.max(distance,1));state.camera.lookAt(target);state.camera.fov=42;state.camera.zoom=Math.max(.65,Math.min(5,view.zoom||1));
 }
 updateDoorMeshes(state,!!eye);
 if(state.ceilings)state.ceilings.visible=!!eye;
 state.camera.aspect=width/height;state.camera.far=Math.max(300,b.size*12);state.camera.near=Math.max(.025,b.size*.001);state.camera.updateProjectionMatrix();
 if(!eye){
  state.camera.updateMatrixWorld(true);
  // Center the projected bounding box (perspective makes its near side
  // larger), keeping its center fixed at any zoom.
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const x of [-b.width/2,b.width/2])for(const y of [0,b.height])for(const z of [-b.depth/2,b.depth/2]){
   const p=new T.Vector3(x,y,z).project(state.camera);left=Math.min(left,p.x);right=Math.max(right,p.x);bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);
  }
  const m=state.camera.projectionMatrix.elements;
  m[8]+=(left+right)/2-2*(view.x||0);
  m[9]+=(bottom+top)/2+2*(view.y||0);
  state.camera.projectionMatrixInverse.copy(state.camera.projectionMatrix).invert();
 }
 for(const w of state.walls){const rear=(w.mid.x-b.x)*dx+(w.mid.y-b.y)*dz<-.12;const full=!!eye||view.preset==='construction'||(view.preset!=='top'&&rear&&w.exterior);w.full.visible=full;w.cut.visible=!full}
 return {eye:!!eye,roomName:eye?.roomName||''};
}
function clearSelection(state){if(state.selection){state.scene.remove(state.selection);state.selection.geometry.dispose();state.selection.material.dispose();state.selection=null}state.selectedId=null}
function setSelection(state,id){if(state.selectedId===id)return;clearSelection(state);const group=state.objectGroups.get(id);if(!group)return;state.selection=new T.BoxHelper(group,0x24d4b0);state.selection.material.depthTest=false;state.selection.renderOrder=10;state.scene.add(state.selection);state.selectedId=id}
function visible(mesh){for(let o=mesh;o;o=o.parent)if(!o.visible)return false;return true}
function rayAt(state,canvas,x,y){const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return null;const ray=new T.Raycaster();state.scene.updateMatrixWorld(true);state.camera.updateMatrixWorld(true);ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,-((y-r.top)/r.height)*2+1),state.camera);return ray}
function hitsAt(state,canvas,x,y){const ray=rayAt(state,canvas,x,y);return ray?ray.intersectObject(state.world,true).filter(h=>h.object.isMesh&&visible(h.object)):[]}
function objectId(mesh){for(let o=mesh;o;o=o.parent)if(o.userData.objectId)return o.userData.objectId;return null}
function doorOf(mesh){for(let o=mesh;o;o=o.parent)if(o.userData.door)return o.userData.door;return null}
export function doorAt(state,canvas,x,y){const hits=hitsAt(state,canvas,x,y),first=hits[0],leaf=first&&doorOf(first.object);if(leaf)return leaf;const ray=rayAt(state,canvas,x,y);if(!ray)return null;
 // Open/sliding doors can be closed by tapping the visible opening itself.
 let best=null,nearest=first?.distance??Infinity;for(const p of state.openDoors){const a=p.jambA||p.a,b=p.jambB||p.b,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(!len)continue;const plane=new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(-dy/len,0,dx/len),new T.Vector3(a.x-state.b.x,0,a.y-state.b.y)),q=ray.ray.intersectPlane(plane,new T.Vector3());if(!q)continue;const along=((q.x+state.b.x-a.x)*dx+(q.z+state.b.y-a.y)*dy)/len,distance=q.distanceTo(ray.ray.origin);if(along>=0&&along<=len&&q.y>=.15&&q.y<=p.z1&&distance<nearest+.01){best=p;nearest=distance}}
 if(!state.eyeAnchor&&!best){
  const q=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.035),new T.Vector3());
  if(q){const p={x:q.x+state.b.x,y:q.z+state.b.y},d=q.distanceTo(ray.ray.origin);if(d<=nearest+.12)best=[...state.openDoors].find(o=>o.jambA&&o.jambB&&distanceToSegment(p,o.jambA,o.jambB)<.10)||null}
 }
 return best}
export function toggleDoorState(state,p){if(!p||p.kind!=='door')return null;const opening=!state.openDoors.has(p);if(!opening&&state.eyeAnchor&&distanceToSegment(state.eyeAnchor.eye,p.a,closedDoorEnd(p))<WALK_RADIUS+.05)return {blocked:true,opened:true};setDoorOpen(state,p,opening);updateDoorMeshes(state,!!state.eyeAnchor);return {blocked:false,opened:opening,openingId:p.openingId}}
export function toggleDoor(canvas,x,y){const state=states.get(canvas);return state?toggleDoorState(state,doorAt(state,canvas,x,y)):null}
export function pick(canvas,x,y){const state=states.get(canvas);if(!state)return null;const hit=hitsAt(state,canvas,x,y)[0];return hit?objectId(hit.object):null}
export function wallAt(state,canvas,x,y){const hit=hitsAt(state,canvas,x,y)[0];return hit?.object.userData.wallId||null}
export function pickWall(canvas,x,y){const state=states.get(canvas);return state?wallAt(state,canvas,x,y):null}
export function wallFaceAt(state,canvas,x,y){
 const hit=hitsAt(state,canvas,x,y)[0],normal=hit?.face?.normal,faces=hit?.object.userData.wallFaces;
 // BoxGeometry local +Z is the left side of the directed wall axis; -Z is the right.
 // The actual ray hit, not the camera room, decides which surface is painted.
 if(!normal||!faces||Math.abs(normal.z)<.5)return null;
 const face=normal.z>0?faces.positive:faces.negative;
 return face?{key:face.key,wallId:face.wallId,side:face.side,roomKey:face.roomKey}:null;
}
export function pickWallFace(canvas,x,y){const state=states.get(canvas);return state?wallFaceAt(state,canvas,x,y):null}
export function floorRoomAt(state,canvas,x,y){
 const hit=hitsAt(state,canvas,x,y).find(h=>!['rug','designerRug'].includes(state.data.objects.find(o=>o.id===objectId(h.object))?.type));
 if(!hit||hit.object.parent!==state.floors)return null;
 const p={x:hit.point.x+state.b.x,y:hit.point.z+state.b.y};
 return state.data.rooms.find(r=>inside(p,r.points))?.key||null;
}
export function pickFloor(canvas,x,y){const state=states.get(canvas);return state?floorRoomAt(state,canvas,x,y):null}
export function floorPoint(canvas,x,y,ignoreId){const state=states.get(canvas);if(!state)return null;const rugs=new Set(state.data.objects.filter(o=>['rug','designerRug'].includes(o.type)).map(o=>o.id));const hit=hitsAt(state,canvas,x,y).find(h=>{const id=objectId(h.object);return (!ignoreId||id!==ignoreId)&&!rugs.has(id)});if(!hit||hit.object.parent!==state.floors&&!hit.object.userData.wallId)return null;return {x:hit.point.x+state.b.x,y:hit.point.z+state.b.y}}
// Oriented rectangles and separating axes: actual metric footprints, not AABBs.
const rect=(x,y,w,d,angle=0)=>{const a=radians(angle),c=Math.cos(a),s=Math.sin(a);return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>({x:x+c*u-s*v,y:y+s*u+c*v}))};
function overlaps(a,b){for(const poly of [a,b])for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],len=Math.hypot(q.x-p.x,q.y-p.y);if(!len)continue;const nx=(q.y-p.y)/len,ny=(p.x-q.x)/len,project=r=>r.map(z=>z.x*nx+z.y*ny),u=project(a),v=project(b);if(Math.max(...u)<=Math.min(...v)+.002||Math.max(...v)<=Math.min(...u)+.002)return false}return true}
const footprint=o=>rect(o.x,o.y,o.width,o.depth,o.angle||0);
const segmentRect=(a,b,d)=>rect((a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(b.x-a.x,b.y-a.y),d,Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI);
const elevated=o=>wallDecorObject(o)||['upperCabinet','airConditioner','beam'].includes(o.type);
export function placementError(data,o,eye=null){
 if(!o||![o.x,o.y,o.width,o.depth,o.height].every(Number.isFinite)||o.width<=0||o.depth<=0)return 'Posición no válida.';
 const corners=footprint(o),samples=[o,...corners,...corners.map((p,i)=>({x:(p.x+corners[(i+1)%4].x)/2,y:(p.y+corners[(i+1)%4].y)/2}))];
 const room=data.rooms.find(r=>samples.every(p=>inside(p,r.points)));if(!room)return 'Coloca el mueble dentro de una estancia.';
 if(o.height>(room.height||2.5))return 'El mueble supera la altura de la estancia.';
 if(data.boxes.some(w=>w.z0<o.height&&w.z1>.005&&overlaps(corners,segmentRect(w.a,w.b,w.thickness||.15))))return 'El mueble invade un muro.';
 if(wallDecorObject(o)&&data.objects.some(p=>p.id!==o.id&&wallDecorObject(p)&&overlaps(corners,footprint(p))))return 'Ya hay una decoración en esa pared.';
 if(!elevated(o)&&!['rug','designerRug'].includes(o.type)&&data.panels.some(p=>p.kind==='door'&&overlaps(corners,segmentRect(p.jambA||p.a,p.jambB||p.b,.85))))return 'Deja libre el paso de la puerta.';
 if(!elevated(o)&&!['rug','designerRug'].includes(o.type)&&data.objects.some(p=>p.id!==o.id&&!elevated(p)&&!['rug','designerRug'].includes(p.type)&&overlaps(corners,footprint(p))))return 'El mueble choca con otra pieza.';
 if(eye&&solidObject(o)&&objectDistance(eye,o)<WALK_RADIUS+.02)return 'Deja espacio para caminar.';
 return '';
}
export function validatePlacement(canvas,data,o){return placementError(data,o,states.get(canvas)?.eyeAnchor?.eye)}
// Small swept steps prevent tunnelling. If the diagonal is obstructed, project
// the remaining movement onto wall tangents (including oblique walls) or a free axis.
export function slidePlacement(data,start,target,eye=null){
 const error=p=>placementError(data,p,eye),origin={...start},tx=target.x,ty=target.y;
 if(![tx,ty,origin.x,origin.y].every(Number.isFinite))return origin;
 if(error(origin)){const repaired=nearestPlacement(data,{...origin,x:tx,y:ty},eye,.55);return repaired||origin}
 let p=origin;const distance=Math.hypot(tx-p.x,ty-p.y),steps=Math.min(300,Math.ceil(distance/.045)*3),tangents=[[1,0],[0,1]];
 const addTangent=(x,y)=>{const l=Math.hypot(x,y);if(l>.01&&!tangents.some(([a,b])=>Math.abs(a*x/l+b*y/l)>.9999))tangents.push([x/l,y/l])};
 for(const w of data.boxes)addTangent(w.b.x-w.a.x,w.b.y-w.a.y);
 for(const o of data.objects){const a=radians(o.angle||0);addTangent(Math.cos(a),Math.sin(a));addTangent(-Math.sin(a),Math.cos(a))}
 for(let i=0;i<steps;i++){
  const dx=tx-p.x,dy=ty-p.y,len=Math.hypot(dx,dy);if(len<.002)break;
  const f=Math.min(1,.045/len),sx=dx*f,sy=dy*f,direct={...p,x:p.x+sx,y:p.y+sy};
  if(!error(direct)){p=direct;continue}
  let best=null,progress=0;
  for(const [ux,uy] of tangents){const dot=sx*ux+sy*uy;if(Math.abs(dot)<.0001)continue;const q={...p,x:p.x+dot*ux,y:p.y+dot*uy};const gain=len-Math.hypot(tx-q.x,ty-q.y);if(gain>progress&&!error(q)){progress=gain;best=q}}
  if(!best)break;p=best;
 }
 return p;
}
export function nearestPlacement(data,o,eye=null,limit=.65){
 if(!placementError(data,o,eye))return o;
 const room=data.rooms.find(r=>inside(o,r.points));if(!room)return null;
 // Never jump through walls or into a different room to fix a placement.
 const steps=Math.ceil(limit/.05);
 for(let i=1;i<=steps;i++){const radius=Math.min(limit,i*.05),count=Math.max(12,Math.ceil(radius*Math.PI*2/.065));for(let j=0;j<count;j++){const a=j*Math.PI*2/count,q={...o,x:o.x+Math.cos(a)*radius,y:o.y+Math.sin(a)*radius};if(inside(q,room.points)&&!placementError({...data,rooms:[room]},q,eye))return q}}
 return null;
}
export function resolvePlacement(canvas,data,o,limit){return nearestPlacement(data,o,states.get(canvas)?.eyeAnchor?.eye,limit)}
export function movePlacement(canvas,data,start,target){return slidePlacement(data,start,target,states.get(canvas)?.eyeAnchor?.eye)}
// A drag grabs the actual point on the mesh, rather than snapping the item's
// centre to the floor behind it. The grab plane stays fixed for the full gesture.
export function beginFurnitureDrag(canvas,x,y,id){
 const state=states.get(canvas);if(!state)return null;const hit=hitsAt(state,canvas,x,y)[0],o=state.data.objects.find(o=>o.id===id);
 if(!hit||!o||objectId(hit.object)!==id)return null;
 return {id,height:hit.point.y,offsetX:o.x-(hit.point.x+state.b.x),offsetY:o.y-(hit.point.z+state.b.y)};
}
export function furnitureDragTarget(canvas,grab,x,y){
 const state=states.get(canvas),ray=state&&rayAt(state,canvas,x,y);if(!ray||!grab)return null;
 const p=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-grab.height),new T.Vector3());
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return null;
 return {x:p.x+state.b.x+grab.offsetX,y:p.z+state.b.y+grab.offsetY};
}
export function dragPlacement(canvas,start,target){const state=states.get(canvas);return state?slidePlacement(state.data,start,target,state.eyeAnchor?.eye):start}
export function previewFurniture(canvas,id,p){
 const state=states.get(canvas),group=state?.objectGroups.get(id),o=state?.data.objects.find(o=>o.id===id);if(!group||!o)return;
 group.position.set(p.x-o.x,0,p.y-o.y);group.updateMatrixWorld(true);state.selection?.update();state.renderer.render(state.scene,state.camera);
}
export function clearFurniturePreview(canvas,id){
 const state=states.get(canvas),group=state?.objectGroups.get(id);if(!group)return;group.position.set(0,0,0);group.updateMatrixWorld(true);state.selection?.update();state.renderer.render(state.scene,state.camera);
}
export function capture(canvas){const state=states.get(canvas);if(!state)return null;if(state.selection)state.selection.visible=false;state.renderer.render(state.scene,state.camera);const url=canvas.toDataURL('image/png');if(state.selection)state.selection.visible=true;state.renderer.render(state.scene,state.camera);return url}
export function dispose(canvas){const state=states.get(canvas);if(!state)return;releaseWorld(state);state.sun.shadow.map?.dispose();state.environment?.dispose();state.renderer.dispose();states.delete(canvas)}
