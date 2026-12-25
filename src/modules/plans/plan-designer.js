/* LQDD · Distribuciones locales, sin servicios externos ni cambios de estructura. */
((host)=>{
'use strict';
const kinds={living:['Salón','#e6dac5'],kitchen:['Cocina','#d3e6de'],bathroom:['Cuarto de baño','#d6e8f4'],bedroom:['Dormitorio','#e3dcf4'],storage:['Trastero','#eadfd1'],hall:['Pasillo / recibidor','#e8e8e3'],office:['Despacho','#dce9e7'],dining:['Comedor','#f0dfc8'],terrace:['Terraza / patio','#f1e4cb'],other:['Sin definir','#e8ebee']};
const styles=[{id:'comfort',name:'Cómoda',info:'Muebles principales y zona libre para circular.'},{id:'space',name:'Espaciosa',info:'Piezas más compactas y menos muebles.'},{id:'storage',name:'Más almacenamiento',info:'Prioriza armarios y almacenamiento si caben.'}];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function labelType(s){s=norm(s);if(/\b(cocina|kitchen)\b/.test(s))return 'kitchen';if(/\b(bano|aseo|wc|bathroom|toilet)\b/.test(s))return 'bathroom';if(/\b(dormitorio|habitacion|bedroom|dorm\.?|hab\.?)\b/.test(s))return 'bedroom';if(/\b(salon|estar|living|sala)\b/.test(s))return 'living';if(/\b(trastero|almacen|despensa|storage|lavadero)\b/.test(s))return 'storage';if(/\b(pasillo|recibidor|hall|distribuidor|entrada|corredor)\b/.test(s))return 'hall';if(/\b(despacho|estudio|office)\b/.test(s))return 'office';if(/\b(comedor|dining)\b/.test(s))return 'dining';if(/\b(terraza|balcon|patio|terrace|balcony)\b/.test(s))return 'terrace';return null}
function inside(p,pts){let hit=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit}return hit}
function bounds(pts){const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);return{left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)}}
function dist(p,a,b){const x=b.x-a.x,y=b.y-a.y,l=x*x+y*y,t=l?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/l)):0;return Math.hypot(p.x-a.x-x*t,p.y-a.y-y*t)}
function getCorners(o,pad=0){const a=(o.angle||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),w=o.width/2+pad,d=o.depth/2+pad;return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y])=>({x:o.x+x*c-y*s,y:o.y+x*s+y*c}))}
function overlaps(a,b,pad=0){if(Math.hypot(a.x-b.x,a.y-b.y)>Math.hypot(a.width/2+pad,a.depth/2+pad)+Math.hypot(b.width/2,b.depth/2)+1e-8)return false;const aa=getCorners(a,pad),bb=getCorners(b);for(const q of [aa,bb])for(let i=0;i<2;i++){const dx=q[i+1].x-q[i].x,dy=q[i+1].y-q[i].y,len=Math.hypot(dx,dy);if(!len)continue;const nx=-dy/len,ny=dx/len,P=aa.map(p=>p.x*nx+p.y*ny),Q=bb.map(p=>p.x*nx+p.y*ny);if(Math.max(...P)<=Math.min(...Q)+1e-7||Math.max(...Q)<=Math.min(...P)+1e-7)return false}return true}
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function intersects(a,b,c,d){return cross(a,b,c)*cross(a,b,d)<-1e-10&&cross(c,d,a)*cross(c,d,b)<-1e-10}
function polygonFits(o,pts){const p=getCorners(o,.015);return p.every(x=>inside(x,pts))&&p.every((a,i)=>!pts.some((b,j)=>intersects(a,p[(i+1)%p.length],b,pts[(j+1)%pts.length])))}
function wallBox(w){const dx=w.x2-w.x1,dy=w.y2-w.y1;return{x:(w.x1+w.x2)/2,y:(w.y1+w.y2)/2,width:Math.hypot(dx,dy)+.01,depth:w.thickness||.15,angle:Math.atan2(dy,dx)*180/Math.PI}}
function openingBoxes(plan){return (plan.openings||[]).flatMap(o=>{const w=plan.walls.find(w=>w.id===o.wallId);if(!w)return[];const x=w.x1+(w.x2-w.x1)*o.t,y=w.y1+(w.y2-w.y1)*o.t,angle=Math.atan2(w.y2-w.y1,w.x2-w.x1)*180/Math.PI;const free=o.type==='door'?Math.max(.70,o.width)+.25:.25;return[{x,y,width:o.width+.30,depth:2*free+(w.thickness||.15),angle,isOpening:true}]})}
function roomLabelAt(room,labels){
 const hits=(labels||[]).filter(l=>typeof l.text==='string'&&(l.pdfArea>0||labelType(l.text))&&inside(l,room.points));
 const measured=hits.filter(l=>l.pdfArea>0),candidates=measured.length?measured:hits;
 const normalized=new Map();
 for(const l of candidates){const k=norm(l.text).replace(/[\s/–—-]+/g,'');const old=normalized.get(k);if(!old||l.positionedRoom&&!old.positionedRoom)normalized.set(k,l)}
 const distinct=[...normalized.values()];
 if(distinct.length===1)return distinct[0];
 // A short recognized fragment and the full positioned name may overlap; never choose between separate competing names.
 const full=distinct.filter(x=>distinct.every(y=>x===y||(norm(x.text).startsWith(norm(y.text)+' ')&&Math.hypot(x.x-y.x,x.y-y.y)<.2)));
 return full.length===1?full[0]:null;
}
function recognize(plan,rooms){const ranked=[...rooms].sort((a,b)=>b.area-a.area);const proposals=rooms.map((r,i)=>{
 const saved=plan.roomUses?.[r.key],named=plan.roomNames?.[r.key],pdf=roomLabelAt(r,plan.sourceRoomLabels),items=(plan.elements||[]).filter(o=>!o.designerGenerated&&inside(o,r.points)).map(o=>o.type);
 const typedName=labelType(named),pdfType=labelType(pdf?.text),evidence=typedName||pdfType|| (items.some(t=>['toilet','shower','bath'].includes(t))?'bathroom':items.some(t=>['hob','fridge','counter','sink'].includes(t))?'kitchen':items.some(t=>['bed','singleBed'].includes(t))?'bedroom':items.includes('sofa')?'living':null);
 const b=bounds(r.points),narrow=Math.min(b.right-b.left,b.bottom-b.top)<1.55;
 const type=saved&&kinds[saved]?saved:evidence|| (pdf?'other':narrow?'hall':r.area>=15&&ranked[0]===r?'living':r.area<2.8?'storage':r.area<=6?'bathroom':r.area>=7?'bedroom':'other');
 return {...r,type,name:(named&&!/^Estancia \d+$/i.test(named)?named:'')||pdf?.text||kinds[type][0],source:saved?'Confirmado':typedName?'Nombre de estancia':pdf?'Texto del PDF / anotación':evidence?'Mobiliario existente':'Sugerencia por forma y superficie',confirmed:!!(saved||evidence||pdf),index:i};
 });const bedrooms=proposals.filter(r=>r.type==='bedroom'),used=new Set(bedrooms.map(r=>/^dormitorio\s+(\d+)$/i.exec(r.name)?.[1]).filter(Boolean).map(Number));let counter=1;for(const r of bedrooms){if(!/^dormitorio$/i.test(r.name))continue;while(used.has(counter))counter++;r.name='Dormitorio '+counter;used.add(counter++)}return proposals}
const planName=(plan,r)=>plan.roomNames?.[r.key];
const recipes={
 living:{comfort:['sofa','table','armchair','chair','chair'],space:['sofa','table'],storage:['sofa','wardrobe','table','chair']},
 bedroom:{comfort:['bed','wardrobe','chair'],space:['singleBed','wardrobe'],storage:['bed','wardrobe','wardrobe']},
 kitchen:{comfort:['counter','sink','hob','fridge','table'],space:['sink','hob','fridge','counter'],storage:['sink','hob','fridge','counter','counter','washer']},
 bathroom:{comfort:['shower','toilet','basin'],space:['shower','toilet','basin'],storage:['shower','toilet','basin','washer']},
 dining:{comfort:['table','chair','chair','chair','chair'],space:['table','chair','chair'],storage:['table','wardrobe','chair','chair']},
 storage:{comfort:['wardrobe','wardrobe'],space:['wardrobe'],storage:['wardrobe','wardrobe','wardrobe']},
 office:{comfort:['table','chair','wardrobe'],space:['table','chair'],storage:['table','chair','wardrobe','wardrobe']},hall:{comfort:[],space:[],storage:[]},terrace:{comfort:['table','chair','chair'],space:['chair'],storage:['table','chair']},other:{comfort:[],space:[],storage:[]}
};
const wallTypes=new Set(['sofa','armchair','bed','singleBed','wardrobe','counter','sink','hob','fridge','washer','toilet','basin','shower','bath']);
function candidatePositions(room,o,profile,index){
 const pts=room.points,b=bounds(pts),list=[],seen=new Set(),step=Math.max(.22,Math.sqrt(Math.max(.1,room.area)/650));
 const add=(x,y,angle,wall=0)=>{angle=(angle%360+360)%360;const key=[Math.round(x*100),Math.round(y*100),Math.round(angle)].join(':');if(!seen.has(key)){seen.add(key);list.push({...o,x,y,angle,wall})}};
 // Along interior faces, with directions derived from the actual walls, including angled/curved runs.
 for(let i=0;i<pts.length;i++){const a=pts[i],z=pts[(i+1)%pts.length],dx=z.x-a.x,dy=z.y-a.y,len=Math.hypot(dx,dy);if(len<.08)continue;const ux=dx/len,uy=dy/len,ang=Math.atan2(dy,dx)*180/Math.PI;
 for(const turn of [0,90]){const width=turn?o.depth:o.width,dep=turn?o.width:o.depth;if(len<width+.05)continue;for(let t=width/2+.03;t<=len-width/2-.02;t+=Math.max(.12,step*.8)){const x=a.x+ux*t,y=a.y+uy*t;for(const offset of [.10,.20,.32])add(x-uy*(dep/2+offset),y+ux*(dep/2+offset),ang+turn,1)}}}
 const angles=[0,90,180,270];if(pts.length>4){for(let i=0;i<pts.length&&angles.length<10;i++){const a=pts[i],z=pts[(i+1)%pts.length];const an=(Math.round(Math.atan2(z.y-a.y,z.x-a.x)*180/Math.PI/15)*15+360)%360;if(!angles.includes(an))angles.push(an)}}
 for(let y=b.top+step/2;y<b.bottom;y+=step)for(let x=b.left+step/2;x<b.right;x+=step)if(inside({x,y},pts))for(const angle of angles)add(x,y,angle);
 return list;
}
function makeProposal(plan,rooms,catalog,profile){const existing=(plan.elements||[]).filter(o=>!o.designerGenerated),wallObstacles=plan.walls.map(wallBox),doors=openingBoxes(plan),furniture=[],unplaced=[],count={};
 for(const room of rooms){const type=room.type,recipe=recipes[type]?.[profile.id]||[],placed=[],b=bounds(room.points);const inRoom=existing.filter(o=>inside(o,room.points)&&!catalog[o.type]?.[6]);
 const nearby=o=>{const radius=Math.hypot(o.width,o.depth)/2+.2;return o.x+radius>=b.left&&o.x-radius<=b.right&&o.y+radius>=b.top&&o.y-radius<=b.bottom};
 const localWalls=wallObstacles.filter(nearby),localExisting=existing.filter(o=>!catalog[o.type]?.[6]&&nearby(o));
 const obstacles=[...localWalls,...doors.filter(nearby),...localExisting,...furniture.filter(nearby)],reserved=[];
 const seenExisting={};for(const o of inRoom)seenExisting[o.type]=(seenExisting[o.type]||0)+1;
 for(let j=0;j<recipe.length;j++){let type=recipe[j];if(seenExisting[type]>0){seenExisting[type]--;continue}
  const d=catalog[type];if(!d)continue;const base={type,width:d[2],depth:d[3],height:d[4],name:'',designerGenerated:true,designerRoom:room.key};
  const fixed=['sink','hob','fridge','washer','toilet','basin','shower','bath'].includes(type),compact=profile.id==='space'&&!fixed&&(type==='table'||type==='sofa'||type==='wardrobe');if(compact){base.width=Math.round(base.width*.82*100)/100;base.depth=Math.round(base.depth*.92*100)/100}
  let best=null,bestFront=null,score=Infinity;const p=profile.id==='comfort'?0:profile.id==='space'?1:2,needWall=wallTypes.has(type);
  for(const cand of candidatePositions(room,base,profile,j)){
    if(!polygonFits(cand,room.points)||obstacles.some(z=>overlaps(cand,z,z.isOpening?.02:.025))||placed.some(z=>overlaps(cand,z,.09))||reserved.some(z=>overlaps(cand,z,.02)))continue;
    let front=null;
    // Keep an explicit access zone in front of furniture that needs it.
    if(['wardrobe','toilet','basin','fridge','counter','sink','hob','shower','bed','singleBed'].includes(type)){const a=cand.angle*Math.PI/180;front={...cand,x:cand.x-Math.sin(a)*(cand.depth/2+.26),y:cand.y+Math.cos(a)*(cand.depth/2+.26),depth:.5,width:Math.min(cand.width,.75)};if(!polygonFits(front,room.points)||localWalls.some(z=>overlaps(front,z))||placed.some(z=>overlaps(front,z))||localExisting.some(z=>overlaps(front,z)))continue}
    const dx=(cand.x-b.left)/Math.max(.1,b.right-b.left),dy=(cand.y-b.top)/Math.max(.1,b.bottom-b.top),edge=Math.min(...room.points.map((a,i)=>dist(cand,a,room.points[(i+1)%room.points.length])));
    let cost=needWall?(cand.wall?0:1.6)+edge*.6:Math.hypot(dx-.5,dy-.5)*1.3;
    if(type==='chair'&&placed.some(z=>z.type==='table'))cost+=Math.min(...placed.filter(z=>z.type==='table').map(z=>Math.abs(Math.hypot(z.x-cand.x,z.y-cand.y)-.9)))*3;
    cost+=(p===0?dx+dy:p===1?(1-dx)+dy:dx+(1-dy))*.65+(Math.sin((cand.x*73.1+cand.y*94.3+j*3+p)*12.7)+1)*.025;
    if(cost<score){score=cost;best=cand;bestFront=front}
  }
  if(best){delete best.wall;placed.push(best);if(bestFront)reserved.push(bestFront);count[room.key]=(count[room.key]||0)+1;}else unplaced.push({room:room.name,type});
 }
 furniture.push(...placed);
 }
 return {...profile,items:furniture,unplaced,count,rooms};
}
function generate(plan,rooms,catalog){return styles.map(s=>makeProposal(plan,rooms,catalog,s))}
const api={kinds,styles,labelType,inside,roomLabelAt,identify:recognize,generate,overlaps,polygonFits,openingBoxes,getCorners};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else host.LQDDPlanDesigner=api;
})(typeof window!=='undefined'?window:{});
