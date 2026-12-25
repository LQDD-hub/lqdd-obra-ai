/* Metric, presentation-only Three.js renderer. No changes to the saved plan. */
import * as T from '../../../vendor/three/three.module.min.js';

const states = new WeakMap();
const radians = d => d * Math.PI / 180;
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
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const c=canvas.getContext('2d');let seed=139;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296};
 c.fillStyle='#dedbd4';c.fillRect(0,0,256,256);
 if(kind==='wood'){
  for(let row=0;row<8;row++){
   const h=32,y=row*h,tone=205+Math.floor(random()*30);c.fillStyle=`rgb(${tone},${tone-12},${tone-28})`;c.fillRect(0,y,256,h);
   for(let j=0;j<20;j++){c.strokeStyle=`rgba(99,64,35,${.025+random()*.075})`;c.beginPath();const off=random()*h;c.moveTo(0,y+off);c.bezierCurveTo(70,y+off+(random()-.5)*7,170,y+off+(random()-.5)*5,256,y+off);c.stroke()}
   c.fillStyle='rgba(68,45,24,.24)';c.fillRect(0,y,256,.9);c.fillRect((row%3)*84,y,1,h);
  }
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
 if(renderer){renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;}
 const scene=new T.Scene();scene.background=new T.Color('#e6ebef');
 const camera=new T.PerspectiveCamera(42,1,.04,300);
 const sky=new T.HemisphereLight('#fff8eb','#9b9b9b',2.0);scene.add(sky);
 const sun=new T.DirectionalLight('#fff3dc',3.3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;sun.shadow.radius=3;scene.add(sun,sun.target);
 const fill=new T.DirectionalLight('#d4e5ff',.65);scene.add(fill);
 const world=new T.Group();scene.add(world);
 const state={renderer,scene,camera,world,sun,fill,materials:new Map(),textures:new Map(),key:null,walls:[],data:null,b:null};
 return state;
}
function makeState(canvas){const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});const state=createSceneState(renderer);states.set(canvas,state);return state}
function material(state,kind,tint,alpha=1){
 const id=[kind,tint,alpha].join('|');if(state.materials.has(id))return state.materials.get(id);
 const rough={wood:.65,fabric:.96,stone:.52,tile:.46,ceramic:.24,metal:.34,screen:.23,glass:.12}[kind]??.84;
 const opts={color:color(tint),roughness:rough,metalness:kind==='metal'?.5:0,side:T.DoubleSide};
 if(['wood','fabric','tile','stone'].includes(kind)){
  if(!state.textures.has(kind))state.textures.set(kind,mapTexture(kind));opts.map=state.textures.get(kind);
  if(kind==='fabric'){opts.bumpMap=opts.map;opts.bumpScale=.003}
 }
 if(alpha<1||kind==='glass'){opts.transparent=true;opts.opacity=alpha<1?alpha:.25;opts.depthWrite=false;opts.roughness=.12;opts.metalness=0}
 const m=new T.MeshStandardMaterial(opts);state.materials.set(id,m);return m;
}
function releaseWorld(state){
 state.world.traverse(o=>{if(o.geometry)o.geometry.dispose()});
 state.world.clear();for(const m of state.materials.values())m.dispose();state.materials.clear();
 for(const t of state.textures.values())t.dispose();state.textures.clear();state.walls=[];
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
  const dominant=normal.indexOf(Math.max(...normal)),scale=kind==='fabric'?.32:kind==='wood'?1.6:1.2;
  const uv=p=>dominant===1?[p[0]/scale,p[2]/scale]:dominant===0?[p[2]/scale,p[1]/scale]:[p[0]/scale,p[1]/scale];
  const triangles=f.triangles||Array.from({length:pts.length-2},(_,i)=>[0,i+1,i+2]);
  for(const tri of triangles)for(const i of tri){batch.vertices.push(...pts[i]);batch.uv.push(...uv(pts[i]))}
 }
 for(const batch of batches.values()){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(batch.vertices,3));g.setAttribute('uv',new T.Float32BufferAttribute(batch.uv,2));g.computeVertexNormals();
  const mesh=new T.Mesh(g,batch.mat);mesh.castShadow=!batch.mat.transparent;mesh.receiveShadow=true;parent.add(mesh);
 }
}
function addBox(state,parent,a,b,z0,z1,thickness,tint,kind='matte',alpha=1){
 const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);if(l<1e-5||z1-z0<1e-5)return;
 const m=new T.Mesh(new T.BoxGeometry(l,z1-z0,thickness),material(state,kind,tint,alpha));
 m.position.set((a.x+b.x)/2-state.b.x,(z0+z1)/2,(a.y+b.y)/2-state.b.y);m.rotation.y=-Math.atan2(dy,dx);
 m.castShadow=alpha>=1;m.receiveShadow=true;parent.add(m);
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
   for(const box of w.boxes){const top=Math.min(box.z1,limit);addBox(state,group,box.a,box.b,box.z0,top,box.thickness,'#f3eee6');if(box.z0===0&&top>.07)addBox(state,group,box.a,box.b,0,.065,box.thickness+.008,'#d7cdbf')}
   for(const p of w.panels){
    if(p.kind==='door'){addBox(state,group,p.a,p.b,p.z0,Math.min(p.z1,limit),.037,'#b68b65','wood');continue}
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
 releaseWorld(state);state.b=bounds(data);state.data=data;state.key=key;
 const floors=[];
 for(const r of data.rooms){
  const pts=r.points.map(p=>({...p,z:0})),twod=pts.map(p=>new T.Vector2(p.x,p.y)),triangles=T.ShapeUtils.triangulateShape(twod,[]);
  floors.push({points:pts,triangles,color:r.color||'#e6ded1',material:r.finish||'wood'});
 }
 meshFaces(state,floors,state.world);
 wallGroups(state,data);
 meshFaces(state,data.objects.flatMap(o=>o.faces),state.world);
 // Matte ground catches shadows from the cutaway model; no invented room geometry.
 const ground=new T.Mesh(new T.PlaneGeometry(state.b.size*4,state.b.size*4),material(state,'matte','#e8e8e5'));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;state.world.add(ground);
 const s=state.b.size;state.sun.position.set(-s*.75,s*1.35,-s*.55);state.sun.target.position.set(0,0,0);state.fill.position.set(s*.8,s*.85,s*.65);
 Object.assign(state.sun.shadow.camera,{left:-s,right:s,top:s,bottom:-s,near:.1,far:s*5});state.sun.shadow.camera.updateProjectionMatrix();state.sun.shadow.needsUpdate=true;
}
function eyePosition(data,b,yaw){
 const r=data.rooms[0];if(!r?.points?.length||data.rooms.length!==1)return null;
 const direction={x:Math.sin(yaw),y:Math.cos(yaw)},pts=r.points;
 const clearance=p=>Math.min(...pts.map((a,i)=>distanceToSegment(p,a,pts[(i+1)%pts.length])));
 // Sample within the actual contour and avoid known furniture footprints.
 const occupied=p=>data.objects.some(o=>o.height>.60&&Math.hypot(p.x-o.x,p.y-o.y)<Math.min(.8,Math.hypot(o.width,o.depth)/2+.12));
 const candidates=[],step=Math.max(.22,b.size/28);
 for(let y=b.y-b.depth/2+step/2;y<b.y+b.depth/2;y+=step)for(let x=b.x-b.width/2+step/2;x<b.x+b.width/2;x+=step){const p={x,y};if(inside(p,pts)&&clearance(p)>.28&&!occupied(p))candidates.push(p)}
 if(!candidates.length)return null;
 const projection=p=>(p.x-b.x)*direction.x+(p.y-b.y)*direction.y;
 candidates.sort((a,c)=>projection(c)-projection(a));
 const eye=candidates[0],targets=candidates.filter(p=>Math.hypot(p.x-eye.x,p.y-eye.y)>.75).sort((a,c)=>projection(a)-projection(c));
 return targets.length?{eye,target:targets[0]}:null;
}
export function render(canvas,key,getData,view){
 let state=states.get(canvas);if(!state)state=makeState(canvas);
 if(state.key!==key)build(state,getData(),key);
 const b=state.b,rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return {eye:false};
 const pixelRatio=Math.min(1.7,Math.max(1,window.devicePixelRatio||1),Math.sqrt(1000000/(rect.width*rect.height)));
 const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
 if(state.width!==width||state.height!==height||state.dpr!==pixelRatio){state.renderer.setPixelRatio(pixelRatio);state.renderer.setSize(width,height,false);state.width=width;state.height=height;state.dpr=pixelRatio}
 const result=updateView(state,view,width,height);state.renderer.render(state.scene,state.camera);return result;
}
// CPU-side scene tests and renderer share the same camera and geometry.
export function createSceneGraph(data){const state=createSceneState();build(state,data,'fixture');return state}
export function updateView(state,view,width,height){const b=state.b;
 const yaw=radians(view.yaw||0),pitch=radians(Math.max(22,Math.min(78,view.pitch||52))),dx=Math.sin(yaw),dz=Math.cos(yaw);
 const eye=view.eye?eyePosition(state.data,b,yaw):null;
 if(eye){
  state.camera.position.set(eye.eye.x-b.x,1.58,eye.eye.y-b.y);state.camera.lookAt(eye.target.x-b.x,1.22,eye.target.y-b.y);state.camera.fov=65;state.camera.zoom=Math.min(1.55,Math.max(.85,view.zoom||1));
 }else{
  const fit=Math.hypot(b.width,b.depth,b.height*.76),distance=fit/(2*Math.tan(radians(21)))*Math.max(1,1/(width/height))*.98;
  const target=new T.Vector3((view.x||0)*b.size*.5,.35+(b.height*.10),(view.y||0)*b.size*.5);
  state.camera.position.set(target.x+dx*Math.cos(pitch)*distance,target.y+Math.sin(pitch)*distance,target.z+dz*Math.cos(pitch)*distance);
  state.camera.lookAt(target);state.camera.fov=42;state.camera.zoom=Math.max(.65,Math.min(5,view.zoom||1));
 }
 state.camera.aspect=width/height;state.camera.far=Math.max(300,b.size*12);state.camera.near=Math.max(.025,b.size*.001);state.camera.updateProjectionMatrix();
 for(const w of state.walls){const rear=(w.mid.x-b.x)*dx+(w.mid.y-b.y)*dz<-.12;const full=!!eye||(rear&&w.exterior);w.full.visible=full;w.cut.visible=!full}
 return {eye:!!eye};
}
export function capture(canvas){const state=states.get(canvas);if(!state)return null;state.renderer.render(state.scene,state.camera);return canvas.toDataURL('image/png')}
export function dispose(canvas){const state=states.get(canvas);if(!state)return;releaseWorld(state);state.sun.shadow.map?.dispose();state.renderer.dispose();states.delete(canvas)}
