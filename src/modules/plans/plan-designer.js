/* LQDD · Distribuciones locales, sin servicios externos ni cambios de estructura. */
((host)=>{
'use strict';
const kinds={livingKitchen:['Salón-cocina','#e5d7c0'],living:['Salón','#e6dac5'],kitchen:['Cocina','#d3e6de'],bathroom:['Cuarto de baño','#d6e8f4'],bedroom:['Dormitorio','#e3dcf4'],storage:['Trastero','#eadfd1'],laundry:['Lavadero','#d9e3df'],hall:['Pasillo / recibidor','#e8e8e3'],office:['Despacho','#dce9e7'],dining:['Comedor','#f0dfc8'],terrace:['Terraza / patio','#f1e4cb'],other:['Sin definir','#e8ebee']};
const styles=[{id:'comfort',name:'Cómoda',info:'Muebles principales y zona libre para circular.'},{id:'space',name:'Espaciosa',info:'Piezas más compactas y menos muebles.'},{id:'storage',name:'Más almacenamiento',info:'Prioriza armarios y almacenamiento si caben.'},{id:'family',name:'Familiar',info:'Zona de estar, comedor y equipamiento más completo cuando hay espacio.'}];
// Independent finish themes: the functional layout profiles remain unchanged.
const themes={
 modern:{name:'Moderno',floor:'oak',wet:'porcelainGrey',wall:'#f4f1ed',accent:'woodLight',accentColor:'#cfb48c',wood:'#b38b62',fabric:'#c1bcb3',extras:['nightstand','floorLamp','plant']},
 minimal:{name:'Minimalista',floor:'microcement',wet:'microcementGrey',wall:'#f7f6f2',accent:'matte',accentColor:'#d6d1c9',wood:'#c9b9a2',fabric:'#dedbd4',extras:['nightstand']},
 industrial:{name:'Industrial',floor:'microcementGrey',wet:'slate',wall:'#e3ded7',accent:'brick',accentColor:'#a96d56',wood:'#795d42',fabric:'#626971',extras:['floorLamp','nightstand','plant']},
 nordic:{name:'Nórdico',floor:'oakWhite',wet:'porcelainCream',wall:'#faf8f3',accent:'woodWhite',accentColor:'#dfd2bd',wood:'#d0b38b',fabric:'#c8c0b3',extras:['nightstand','floorLamp','plant']},
 luxury:{name:'Lujo contemporáneo',floor:'herringbone',wet:'marbleWhite',wall:'#ede5db',accent:'fabric',accentColor:'#a9957d',wood:'#77563e',fabric:'#b6a18b',extras:['nightstand','floorLamp','plant']}
};
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function parseRoomDimensions(text){
 const words={cero:0,uno:1,una:1,un:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
 let t=norm(text).replace(/(\d),(\d)/g,'$1.$2').replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,(_,a,b)=>String(words[a]+words[b]));
 t=t.replace(new RegExp('\\b('+Object.keys(words).join('|')+')\\b','g'),m=>String(words[m]));
 t=t.replace(/(\d+)\s*(?:metros?\s*)?y\s*(?:medio|media)\b/g,'$1.5').replace(/(\d+)\s*(?:metros?\s*)?y\s*(?:cuarto)\b/g,'$1.25')
 .replace(/(\d+)\s*(?:metros?\s*)?(?:coma|punto|con)\s*(\d+)\b/g,'$1.$2')
 .replace(/\b(\d+)\s+metros?\s+(?:y\s+)?(\d{1,2})(?:\s+centimetros?)?\b/g,(_,a,b)=>a+'.'+b.padStart(2,'0'))
 .replace(/\b(\d+)\s+centimetros?\b/g,(_,v)=>String(Number(v)/100));
 const labels=[['right','derecha|fondo|profundidad'],['left','izquierda'],['front','enfrente|frente|delantera|ancho|anchura|largo'],['back','atras|trasera'],['height','altura|alto']];
 const combined=new RegExp('\\b('+labels.map(x=>x[1]).join('|')+')\\b','g'),matches=[...t.matchAll(combined)],result={};
 // The standard spoken order is front width × side depth × height.
 // Do not guess missing positions from a fourth number or arbitrary text.
 const triple=t.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:m(?:etros?)?\s*)?(?:por|x|×)\s*(\d+(?:\.\d+)?)\s*(?:m(?:etros?)?\s*)?(?:por|x|×)\s*(\d+(?:\.\d+)?)(?:\s*m(?:etros?)?)?(?![\d.])(?:\s|$|[.,;])/);
 const pair=!triple&&t.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:m(?:etros?)?\s*)?(?:por|x|×)\s*(\d+(?:\.\d+)?)(?:\s*m(?:etros?)?)?(?![\d.])(?:\s|$|[.,;])/);
 if((!matches.length||triple&&matches.every(m=>/^(altura|alto)$/.test(m[0])))&&(triple||pair)){
  const chain=triple||pair, separators=(t.match(/\bpor\b|[×]|(?<=\d)\s*x\s*(?=\d)/g)||[]).length;
  if(separators!==(triple?2:1))return {};
  return {front:Number(chain[1]),back:Number(chain[1]),right:Number(chain[2]),left:Number(chain[2]),...(triple?{height:Number(chain[3])}:{})};
 }
 const numeric=/\b(\d+(?:\.\d+)?)\b/;
 for(let i=0;i<matches.length;i++){const m=matches[i],key=labels.find(x=>new RegExp('^('+x[1]+')$').test(m[0]))[0],end=matches[i+1]?.index??t.length;
  const after=t.slice(m.index+m[0].length,end).split(/[;,]/)[0],before=t.slice(i?matches[i-1].index+matches[i-1][0].length:0,m.index).split(/[;,.](?!\d)/).at(-1);
  const a=after.match(numeric),b=before.match(numeric);if(a||b)result[key]=Number((a||b)[1]);
 }
 if(result.front!=null&&result.back==null)result.back=result.front;if(result.back!=null&&result.front==null)result.front=result.back;
 if(result.right!=null&&result.left==null)result.left=result.right;if(result.left!=null&&result.right==null)result.right=result.left;
 return result;
}
function rectangularRoomSpec(input){
 const {right,left,front,back,height}=input,thickness=Number.isFinite(input.thickness)&&input.thickness>=.05&&input.thickness<=1?input.thickness:.15;
 if(![right,left,front,back].every(Number.isFinite)||[right,left,front,back].some(v=>v<.6||v>30))throw Error('Introduce las medidas de las cuatro paredes (0,60 a 30 m). Puedes dictar ancho por fondo por altura.');
 if(!Number.isFinite(height)||height<1.5||height>8)throw Error('Indica una altura de 1,50 a 8 m.');
 if(Math.abs(right-left)>.005||Math.abs(front-back)>.005)throw Error('Las paredes opuestas no coinciden. Para un recinto irregular usa el editor de trazado y comprueba sus ángulos.');
 const w=(front+back)/2,d=(right+left)/2,t=thickness,points=[[-t/2,-t/2],[w+t/2,-t/2],[w+t/2,d+t/2],[-t/2,d+t/2]];
 const walls=points.map((a,i)=>{const b=points[(i+1)%4];return {id:'room-wall-'+i,kind:'wall',x1:a[0],y1:a[1],x2:b[0],y2:b[1],thickness:t,height}});
 const sideIndex={front:0,right:1,back:2,left:3},openings=[];
 for(const raw of input.openings||[]){if(!raw.side)continue;const i=sideIndex[raw.side],wall=walls[i],length=i%2?d:w;
  const {type,width,height:oh,sill=0}=raw,offset=raw.offset==null?length/2:raw.offset;
  if(!wall||!['door','window'].includes(type)||![width,oh,sill,offset].every(Number.isFinite)||width<.3||oh<.3||sill<0||oh+sill>height+.00001||offset-width/2<.05||offset+width/2>length-.05)throw Error('Revisa la posición y medidas de '+(type==='door'?'la puerta':'la ventana')+'.');
  const o={wallId:wall.id,type,t:(offset+t/2)/(length+t),width,height:oh,sill:type==='door'?0:sill,right:false,outside:false,swingAngle:90};
  if(openings.some(q=>q.wallId===o.wallId&&Math.abs(q.t-o.t)*(length+t)<(q.width+width)/2+.05))throw Error('La puerta y la ventana se solapan.');
  openings.push(o);
 }
 return {walls,openings,width:w,depth:d,height,area:w*d};
}
function labelType(s){s=norm(s);const kitchen=/\b(cocina|kitchen)\b/.test(s),living=/\b(salon|estar|living|sala|comedor|dining)\b/.test(s);if(kitchen&&living)return 'livingKitchen';if(kitchen)return 'kitchen';if(/\b(bano|aseo|wc|bathroom|toilet)\b/.test(s))return 'bathroom';if(/\b(dormitorio|habitacion|bedroom|dorm\.?|hab\.?)\b/.test(s))return 'bedroom';if(/\b(salon|estar|living|sala)\b/.test(s))return 'living';if(/\b(lavadero|lavanderia|laundry)\b/.test(s))return 'laundry';if(/\b(trastero|almacen|despensa|vestidor|storage)\b/.test(s))return 'storage';if(/\b(pasillo|recibidor|hall|distribuidor|entrada|corredor)\b/.test(s))return 'hall';if(/\b(despacho|estudio|office)\b/.test(s))return 'office';if(/\b(comedor|dining)\b/.test(s))return 'dining';if(/\b(terraza|balcon|patio|terrace|balcony)\b/.test(s))return 'terrace';return null}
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
 const cleanLabel=t=>String(t||'').replace(/^(?:E|R)\s*0*\d{1,3}\s*[:·–—-]?\s*/i,'').trim();
 for(const l of candidates){const text=cleanLabel(l.text),k=norm(text).replace(/[\s/–—-]+/g,'');if(!k)continue;const old=normalized.get(k);if(!old||l.positionedRoom&&!old.positionedRoom)normalized.set(k,{...l,text})}
 const distinct=[...normalized.values()];
 if(distinct.length===1)return distinct[0];
 // A compound label may also appear as an OCR fragment in the same contour.
 const combined=distinct.filter(x=>labelType(x.text)==='livingKitchen');
 if(combined.length===1&&distinct.every(x=>combined.includes(x)||['living','kitchen','dining'].includes(labelType(x.text))))return combined[0];

 // A short recognized fragment and the full positioned name may overlap; never choose between separate competing names.
 const full=distinct.filter(x=>distinct.every(y=>x===y||(norm(x.text).startsWith(norm(y.text)+' ')&&Math.hypot(x.x-y.x,x.y-y.y)<.2)));
 return full.length===1?full[0]:null;
}
function recognize(plan,rooms){const ranked=[...rooms].sort((a,b)=>b.area-a.area);const proposals=rooms.map((r,i)=>{
 const saved=plan.roomUses?.[r.key],named=plan.roomNames?.[r.key],pdf=roomLabelAt(r,plan.sourceRoomLabels),items=(plan.elements||[]).filter(o=>!o.designerGenerated&&inside(o,r.points)).map(o=>o.type);
 const typedName=labelType(named),pdfType=labelType(pdf?.text),evidence=typedName||pdfType|| (items.some(t=>['toilet','shower','rectangularShower','bath','basin','vanity'].includes(t))?'bathroom':items.some(t=>['hob','fridge','counter','sink'].includes(t))?'kitchen':items.some(t=>['bed','singleBed'].includes(t))?'bedroom':items.includes('sofa')?'living':null);
 const b=bounds(r.points),narrow=Math.min(b.right-b.left,b.bottom-b.top)<1.55;
 const ambiguous=!pdf&&(plan.sourceRoomLabels||[]).some(l=>(l.pdfArea>0||labelType(l.text))&&inside(l,r.points));
 const override=plan.roomUseOverrides?.[r.key];
 // Positioned PDF names outrank stale automatically stored uses/names. A
 // deliberate manual edit remains authoritative. Never guess bedrooms in
 // unlabelled imported rooms if evidence is ambiguous.
 const type=kinds[override]?override:(pdfType==='livingKitchen'||!pdfType&&typedName==='livingKitchen')?'livingKitchen':pdfType||(ambiguous?'other':null)||typedName||(saved&&kinds[saved]?saved:null)||evidence|| (pdf||ambiguous||plan.background?'other':narrow?'hall':r.area>=15&&ranked[0]===r?'living':r.area<2.8?'storage':r.area<=6?'bathroom':r.area>=7?'bedroom':'other');
 return {...r,type,name:(pdfType&&pdfType===type&&!override?pdf.text:'')||(named&&!/^Estancia \d+$/i.test(named)&&(!typedName||typedName===type)?named:'')||pdf?.text||kinds[type][0],source:saved&&saved===type?'Confirmado':typedName?'Nombre de estancia':pdf?'Texto del PDF / anotación':evidence?'Mobiliario existente':'Sugerencia por forma y superficie',confirmed:!!(saved||evidence||pdf),index:i};
 });const bedrooms=proposals.filter(r=>r.type==='bedroom'),used=new Set(bedrooms.map(r=>/^dormitorio\s+(\d+)$/i.exec(r.name)?.[1]).filter(Boolean).map(Number));let counter=1;for(const r of bedrooms){if(!/^dormitorio$/i.test(r.name))continue;while(used.has(counter))counter++;r.name='Dormitorio '+counter;used.add(counter++)}return proposals}
const planName=(plan,r)=>plan.roomNames?.[r.key];
const recipes={
 livingKitchen:{comfort:['sofa','tv','fridge','sink','hob','counter','coffeeTable','table','chair','chair','plant'],space:['sofa','tv','fridge','sink','hob','counter','coffeeTable'],storage:['sofa','tv','fridge','sink','hob','counter','counter','coffeeTable','table','chair','chair'],family:['sofa','tv','fridge','sink','hob','counter','table','chair','chair','coffeeTable','chair','chair','plant']},
 living:{comfort:['sofa','tv','coffeeTable','armchair','plant'],space:['sofa','tv','coffeeTable'],storage:['sofa','tv','coffeeTable','armchair','plant'],family:['sofa','tv','coffeeTable','armchair','armchair','plant']},
 bedroom:{comfort:['bed','wardrobe','table','chair'],space:['bed','wardrobe'],storage:['bed','wardrobe','wardrobe'],family:['bed','wardrobe','table','chair','plant']},
 kitchen:{comfort:['fridge','sink','counter','hob','counter'],space:['fridge','sink','counter','hob'],storage:['fridge','sink','counter','hob','counter','washer'],family:['fridge','sink','counter','hob','counter','table','chair','chair']},
 bathroom:{comfort:['toilet','shower','vanity'],space:['toilet','shower','basin'],storage:['toilet','shower','vanity','wardrobe'],family:['toilet','rectangularShower','vanity','bidet']},
 dining:{comfort:['table','chair','chair','chair','chair'],space:['roundTable','chair','chair','chair'],storage:['table','chair','chair','chair','chair','plant'],family:['table','chair','chair','chair','chair','chair','chair']},
 laundry:{comfort:['washer','sink','counter'],space:['washer','sink'],storage:['washer','sink','counter','wardrobe'],family:['washer','sink','counter','wardrobe']},
 storage:{comfort:['wardrobe','wardrobe'],space:['wardrobe'],storage:['wardrobe','wardrobe','wardrobe'],family:['wardrobe','wardrobe','table']},
 office:{comfort:['table','chair','wardrobe'],space:['table','chair'],storage:['table','chair','wardrobe','wardrobe'],family:['table','chair','wardrobe','plant']},
 hall:{comfort:[],space:[],storage:[],family:[]},terrace:{comfort:['table','chair','chair','planter'],space:['roundTable','chair','chair'],storage:['bench','planter'],family:['table','chair','chair','chair','chair','planter']},other:{comfort:[],space:[],storage:[],family:[]}
};
const wallTypes=new Set(['sofa','tv','armchair','bed','singleBed','wardrobe','counter','sink','hob','fridge','washer','toilet','basin','vanity','shower','rectangularShower','bath','bidet','planter','bench']);
const kitchenTypes=['counter','sink','hob','fridge','washer'];
const frontOf=o=>{const a=(o.angle||0)*Math.PI/180;return{x:-Math.sin(a),y:Math.cos(a)}};
function facing(a,b){const d=Math.hypot(b.x-a.x,b.y-a.y)||1,f=frontOf(a);return (f.x*(b.x-a.x)+f.y*(b.y-a.y))/d}
function relationshipCost(o,items){
 const nearest=types=>items.filter(z=>types.includes(z.type)).sort((a,b)=>Math.hypot(a.x-o.x,a.y-o.y)-Math.hypot(b.x-o.x,b.y-o.y))[0],d=z=>Math.hypot(z.x-o.x,z.y-o.y);
 if(o.type==='tv'){const sofa=nearest(['sofa']);if(!sofa)return Infinity;if(sofa){const a=facing(sofa,o),b=facing(o,sofa);if(a<.68||b<.68)return Infinity;return Math.abs(d(sofa)-2.5)*.8+(2-a-b)*4}}
 if(o.type==='sofa'){const tv=nearest(['tv']);if(tv){const a=facing(o,tv),b=facing(tv,o);if(a<.68||b<.68)return Infinity;return Math.abs(d(tv)-2.5)*.8+(2-a-b)*4}}
 if(o.type==='armchair'){const tv=nearest(['tv']),sofa=nearest(['sofa']);if(tv&&facing(o,tv)<.50)return Infinity;if(sofa)return Math.abs(d(sofa)-1.65)*1.5+(tv?(1-facing(o,tv))*2:0)}
 if(o.type==='coffeeTable'){const sofa=nearest(['sofa']),tv=nearest(['tv']);if(!sofa)return Infinity;const face=facing(sofa,o);if(face<.75||tv&&d(tv)>Math.hypot(tv.x-sofa.x,tv.y-sofa.y))return Infinity;return Math.abs(d(sofa)-(sofa.depth/2+o.depth/2+.38))*5+(1-face)*3}
 if(o.type==='nightstand'){const bed=nearest(['bed','singleBed']);if(!bed)return Infinity;const a=(bed.angle||0)*Math.PI/180,dx=o.x-bed.x,dy=o.y-bed.y,x=dx*Math.cos(a)+dy*Math.sin(a),y=-dx*Math.sin(a)+dy*Math.cos(a);return Math.abs(Math.abs(x)-(bed.width+o.width)/2-.12)*8+Math.abs(y+bed.depth*.34)*6}
 if(o.type==='chair'){const table=nearest(['table','roundTable']);if(!table)return Infinity;const face=facing(o,table);if(face<.82)return Infinity;const a=(table.angle||0)*Math.PI/180,dx=o.x-table.x,dy=o.y-table.y,x=Math.abs(dx*Math.cos(a)+dy*Math.sin(a)),y=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));const gap=Math.hypot(Math.max(0,x-table.width/2),Math.max(0,y-table.depth/2));if(gap>o.depth/2+.40)return Infinity;return Math.abs(gap-(o.depth/2+.10))*7+(1-face)*3}
 if(kitchenTypes.includes(o.type)){const unit=nearest(kitchenTypes);if(unit){const a=frontOf(o),b=frontOf(unit),parallel=a.x*b.x+a.y*b.y;return Math.abs(d(unit)-(o.width+unit.width)/2-.06)*5+(parallel<.8?.6:0)}}
 return 0;
}
function candidatePositions(room,o,profile,index){
 const pts=room.points,b=bounds(pts),list=[],seen=new Set(),step=Math.max(.22,Math.sqrt(Math.max(.1,room.area)/650));
 const add=(x,y,angle,wall=0)=>{angle=(angle%360+360)%360;const key=[Math.round(x*100),Math.round(y*100),Math.round(angle)].join(':');if(!seen.has(key)){seen.add(key);list.push({...o,x,y,angle,wall})}};
 // Along interior faces, with directions derived from the actual walls, including angled/curved runs.
 for(let i=0;i<pts.length;i++){const a=pts[i],z=pts[(i+1)%pts.length],dx=z.x-a.x,dy=z.y-a.y,len=Math.hypot(dx,dy);if(len<.08)continue;const ux=dx/len,uy=dy/len,ang=Math.atan2(dy,dx)*180/Math.PI;
 for(const turn of [0,90]){const width=turn?o.depth:o.width,dep=turn?o.width:o.depth;if(len<width+.05)continue;for(let t=width/2+.03;t<=len-width/2-.02;t+=Math.max(.12,step*.8)){const x=a.x+ux*t,y=a.y+uy*t;for(const offset of [.10,.20,.32]){add(x-uy*(dep/2+offset),y+ux*(dep/2+offset),ang+turn,1);if(turn===0)add(x-uy*(dep/2+offset),y+ux*(dep/2+offset),ang+180,1)}}}}
 const angles=[0,90,180,270];if(pts.length>4){for(let i=0;i<pts.length&&angles.length<10;i++){const a=pts[i],z=pts[(i+1)%pts.length];const an=(Math.round(Math.atan2(z.y-a.y,z.x-a.x)*180/Math.PI/15)*15+360)%360;if(!angles.includes(an))angles.push(an)}}
 for(let y=b.top+step/2;y<b.bottom;y+=step)for(let x=b.left+step/2;x<b.right;x+=step)if(inside({x,y},pts))for(const angle of angles)add(x,y,angle);
 return list;
}
function makeProposal(plan,rooms,catalog,profile){const existing=(plan.elements||[]).filter(o=>!o.designerGenerated),wallObstacles=plan.walls.map(wallBox),doors=openingBoxes(plan),furniture=[],unplaced=[],count={};
 for(const room of rooms){const type=room.type,recipe=[...(recipes[type]?.[profile.id]||[])],b=bounds(room.points);const inRoom=existing.filter(o=>inside(o,room.points)&&!catalog[o.type]?.[6]);
 if(profile.theme&&themes[profile.theme]){
  const extras=themes[profile.theme].extras.filter(t=>t==='nightstand'?type==='bedroom':['bedroom','living','livingKitchen','dining','office'].includes(type));
  recipe.push(...extras.filter(t=>!recipe.includes(t)));
 }
 if(type==='living'&&/comedor|dining/.test(norm(room.name)))recipe.push('table','chair','chair',...(profile.id==='family'?['chair','chair']:[]));
 const nearby=o=>{const radius=Math.hypot(o.width,o.depth)/2+.2;return o.x+radius>=b.left&&o.x-radius<=b.right&&o.y+radius>=b.top&&o.y-radius<=b.bottom};
 const localWalls=wallObstacles.filter(nearby),localExisting=existing.filter(o=>!catalog[o.type]?.[6]&&nearby(o));
 const obstacles=[...localWalls,...doors.filter(nearby),...localExisting,...furniture.filter(nearby)];
 const placeRoom=(recipe,bias=0,compactMixed=false,zone=null)=>{
 const placed=[],reserved=[],missing=[];
 const seenExisting={};for(const o of inRoom)seenExisting[o.type]=(seenExisting[o.type]||0)+1;
 for(let j=0;j<recipe.length;j++){let type=recipe[j];if(type==='bed'&&(/individual|infantil|single/.test(norm(room.name))||room.area<8))type='singleBed';if(seenExisting[type]>0){seenExisting[type]--;continue}
  const equivalent={vanity:['basin'],basin:['vanity'],shower:['rectangularShower','bath'],rectangularShower:['shower','bath'],bed:['singleBed'],singleBed:['bed'],table:['roundTable'],roundTable:['table']};
  const already=(equivalent[type]||[]).find(t=>seenExisting[t]>0);if(already){seenExisting[already]--;continue}
  const alternatives={vanity:['basin'],rectangularShower:['shower'],bed:['singleBed']};
  const d=catalog[type];if(!d)continue;const base={type,width:d[2],depth:d[3],height:d[4],name:'',designerGenerated:true,designerRoom:room.key};
  const fixed=['sink','hob','fridge','washer','toilet','basin','vanity','shower','rectangularShower','bath','bidet'].includes(type),compact=profile.id==='space'&&!fixed&&(type==='table'||type==='sofa'||type==='wardrobe');if(compact||compactMixed&&!fixed&&['sofa','table','coffeeTable','wardrobe','tv'].includes(type)){base.width=Math.round(base.width*.82*100)/100;base.depth=Math.round(base.depth*.92*100)/100}
  let best=null,bestFront=null,score=Infinity;const pairChoices=[],findPair=type==='sofa'&&recipe.slice(j+1).includes('tv')&&catalog.tv&&![...inRoom,...placed].some(o=>o.type==='tv');const p=((profile.id==='comfort'?0:profile.id==='space'?1:profile.id==='storage'?2:3)+bias)%4,needWall=wallTypes.has(type);
  for(const cand of candidatePositions(room,base,profile,j)){
    if(!polygonFits(cand,room.points)||obstacles.some(z=>overlaps(cand,z,z.isOpening?.02:.025))||placed.some(z=>overlaps(cand,z,.09))||reserved.some(z=>overlaps(cand,z,.02)))continue;
    const kitchenPiece=kitchenTypes.includes(type);
    const direction=frontOf(cand),back={x:cand.x-direction.x*cand.depth/2,y:cand.y-direction.y*cand.depth/2};
    const backGap=Math.min(...room.points.map((a,i)=>dist(back,a,room.points[(i+1)%room.points.length])));
    // Appliances and base cabinets belong against a wall, not as floating islands.
    if(type==='wardrobe'&&backGap>.28)continue;
    if(kitchenPiece&&['kitchen','livingKitchen','laundry'].includes(room.type)){
     if(backGap>.31||!inside({x:back.x+direction.x*.12,y:back.y+direction.y*.12},room.points))continue;
    }
    let zoningCost=0;
    if(zone){
     const pos=zone.axis==='x'?(cand.x-b.left)/Math.max(.1,b.right-b.left):(cand.y-b.top)/Math.max(.1,b.bottom-b.top);
     const kitchenSide=zone.reverse?1-pos:pos;
     // Keep the kitchen at one end and the sofa/TV at the other; the dining
     // table may sit in between. Penalize the wrong side, rather than altering walls.
     const mismatch=kitchenPiece?Math.max(0,kitchenSide-.40):['sofa','tv','coffeeTable','armchair'].includes(type)?Math.max(0,.61-kitchenSide):0;
     zoningCost=mismatch*35;
     if(kitchenPiece){const sofa=[...inRoom,...placed].find(o=>o.type==='sofa'),tv=[...inRoom,...placed].find(o=>o.type==='tv');
      if(sofa&&tv&&dist(cand,sofa,tv)<Math.min(.70,Math.min(cand.width,cand.depth)/2+.34))continue;
     }else if(type==='tv'){const sofa=[...inRoom,...placed].find(o=>o.type==='sofa');if(sofa&&[...inRoom,...placed].some(o=>kitchenTypes.includes(o.type)&&dist(o,sofa,cand)<Math.min(.70,Math.min(o.width,o.depth)/2+.34)))continue}
    }
    let front=null;
    // Keep an explicit access zone in front of furniture that needs it.
    if(['wardrobe','toilet','basin','fridge','counter','sink','hob','shower','rectangularShower','vanity','bidet','bed','singleBed','sofa'].includes(type)){const a=cand.angle*Math.PI/180;front={...cand,x:cand.x-Math.sin(a)*(cand.depth/2+(type==='wardrobe'?.36:.26)),y:cand.y+Math.cos(a)*(cand.depth/2+(type==='wardrobe'?.36:.26)),depth:type==='wardrobe'?.70:.5,width:Math.min(cand.width,type==='wardrobe'?1.1:.75)};if(!polygonFits(front,room.points)||localWalls.some(z=>overlaps(front,z))||placed.some(z=>overlaps(front,z))||localExisting.some(z=>overlaps(front,z)))continue}
    const dx=(cand.x-b.left)/Math.max(.1,b.right-b.left),dy=(cand.y-b.top)/Math.max(.1,b.bottom-b.top),edge=Math.min(...room.points.map((a,i)=>dist(cand,a,room.points[(i+1)%room.points.length])));
    let cost=needWall?(cand.wall?0:1.6)+edge*.6:Math.hypot(dx-.5,dy-.5)*1.3;
    const relation=relationshipCost(cand,[...inRoom,...placed]);if(!Number.isFinite(relation))continue;cost+=relation+zoningCost+(kitchenPiece?backGap*4:0);
    cost+=(p===0?dx+dy:p===1?(1-dx)+dy:p===2?dx+(1-dy):(1-dx)+(1-dy))*.65+(Math.sin((cand.x*73.1+cand.y*94.3+j*3+p)*12.7)+1)*.025;
    if(findPair)pairChoices.push({cand,front,cost});
    if(cost<score){score=cost;best=cand;bestFront=front}
  }
  if(findPair&&best){
   // Solve the sofa and TV as one composition. A compact console is tried
   // before dropping the TV, and it must face the sofa, not the wall.
   const tv=catalog.tv, tvBase={type:'tv',width:tv[2],depth:tv[3],height:tv[4],name:'',designerGenerated:true,designerRoom:room.key};
   let pair=null;
   const sofaCandidates=pairChoices.sort((a,b)=>a.cost-b.cost);
   // Diverse positions rather than many near-identical options from one wall.
   const diverse=[],keys=new Set();for(const q of sofaCandidates){const k=[Math.round(q.cand.x/.55),Math.round(q.cand.y/.55),Math.round(q.cand.angle/15)].join(':');if(keys.has(k))continue;keys.add(k);diverse.push(q);if(diverse.length>=60)break}
   for(const factor of [1,.75]){
    const target={...tvBase,width:Math.max(.85,tvBase.width*factor),depth:Math.max(.28,tvBase.depth*factor)};
    const tvs=candidatePositions(room,target,profile,j+1).filter(t=>t.wall&&polygonFits(t,room.points)&&!obstacles.some(z=>overlaps(t,z,z.isOpening?.02:.025))&&!placed.some(z=>overlaps(t,z,.09))&&!reserved.some(z=>overlaps(t,z,.02)));
    for(const q of diverse)for(const t of tvs){
     const sofa=q.cand,relation=relationshipCost(t,[sofa]);if(!Number.isFinite(relation)||overlaps(t,sofa,.09)||q.front&&overlaps(t,q.front,.02))continue;
     const span=Math.hypot(t.x-sofa.x,t.y-sofa.y);if(span<1.12)continue;
     if([...inRoom,...placed].some(o=>kitchenTypes.includes(o.type)&&dist(o,sofa,t)<Math.min(.70,Math.min(o.width,o.depth)/2+.34)))continue;
     const c=q.cost+relation+Math.abs(span-2.6)*.6;if(!pair||c<pair.cost)pair={...q,t,cost:c};
    }
    if(pair)break;
   }
   if(pair){best=pair.cand;bestFront=pair.front;delete pair.t.wall;placed.push(pair.t);recipe.splice(recipe.indexOf('tv',j+1),1)}
  }
  if(best){delete best.wall;placed.push(best);if(bestFront)reserved.push(bestFront);}else if(alternatives[type]?.length&&catalog[alternatives[type][0]])recipe.splice(j+1,0,alternatives[type][0]);else missing.push({room:room.name,type});
 }
 return {placed,missing};
 };
 let chosen;
 if(type==='livingKitchen'){
  const essentials=['sofa','tv','fridge','sink','hob','counter'];
  const score=result=>{const all=[...inRoom,...result.placed],types=new Set(all.map(o=>o.type)),kitchen=all.filter(o=>kitchenTypes.includes(o.type));
   const span=kitchen.reduce((m,o)=>Math.max(m,...kitchen.map(q=>Math.hypot(o.x-q.x,o.y-q.y))),0);
   const sink=kitchen.find(o=>o.type==='sink'),hob=kitchen.find(o=>o.type==='hob'),gap=sink&&hob?Math.hypot(sink.x-hob.x,sink.y-hob.y):0;
   return essentials.filter(t=>types.has(t)).length*100+(['sofa','tv'].every(t=>types.has(t))?50:0)+result.placed.length-result.missing.length*.1-span*2-Math.max(0,gap-1.8)*5;
  };
  const kitchenFirst=[...recipe.filter(t=>t==='counter').slice(0,1),'sink','hob','fridge',...recipe.filter(t=>t==='counter').slice(1),...recipe.filter(t=>!['fridge','sink','hob','counter'].includes(t))];
  const axis=b.right-b.left>=b.bottom-b.top?'x':'y',other=axis==='x'?'y':'x';
  // Try both ends, then the perpendicular direction and a compact alternative.
  const options=[[axis,false,kitchenFirst,false],[axis,true,kitchenFirst,false],[other,false,kitchenFirst,false],[other,true,kitchenFirst,false],[axis,false,recipe,true],[axis,true,recipe,true]];
  for(let i=0;i<options.length;i++){const [axis,reverse,order,compact]=options[i],candidate=placeRoom([...order],i%4,compact,{axis,reverse});if(!chosen||score(candidate)>score(chosen))chosen=candidate;if(i>=1&&score(chosen)>=650&&chosen.missing.length<=1)break}
 }else {
  chosen=placeRoom([...recipe]);
  if(type==='living'&&['sofa','tv'].some(t=>chosen.missing.some(o=>o.type===t))){const alt=placeRoom([...recipe],1,true);const score=r=>r.placed.length+10*r.placed.filter(o=>['sofa','tv'].includes(o.type)).length;if(score(alt)>score(chosen))chosen=alt}
 }
 // Hang one picture in suitable furnished rooms. Only use free wall
 // sections after the functional layout is finished; skip if no wall is free.
 if(catalog.picture&&['living','livingKitchen','bedroom','dining','office'].includes(type)&&chosen.placed.length&&!inRoom.some(o=>o.type==='picture')){
  const d=catalog.picture,art={type:'picture',width:d[2],depth:d[3],height:d[4],name:'',designerGenerated:true,designerRoom:room.key};
  const candidates=candidatePositions(room,art,profile,0).filter(o=>o.wall&&polygonFits(o,room.points)&&!obstacles.some(z=>overlaps(o,z,.02))&&!chosen.placed.some(z=>overlaps(o,z,.02)));
  const valid=candidates.filter(o=>{const f=frontOf(o),back={x:o.x-f.x*o.depth/2,y:o.y-f.y*o.depth/2};return Math.min(...room.points.map((a,i)=>dist(back,a,room.points[(i+1)%room.points.length])))<=.21});
  if(valid.length){const q=valid.sort((a,b)=>Math.hypot(a.x-(b.left+b.right)/2,a.y-(b.top+b.bottom)/2)-Math.hypot(b.x-(b.left+b.right)/2,b.y-(b.top+b.bottom)/2))[0];delete q.wall;chosen.placed.push(q)}
 }
 if(chosen.placed.length)count[room.key]=(count[room.key]||0)+chosen.placed.length;
 furniture.push(...chosen.placed);unplaced.push(...chosen.missing);
 }
 return {...profile,items:furniture,unplaced,count,rooms};
}
function generate(plan,rooms,catalog){return styles.map(s=>makeProposal(plan,rooms,catalog,s))}
// A direct layout changes only the chosen rooms. Other generated furnishings
// are retained as obstacles, just like manually placed items.
function furnish(plan,rooms,catalog,styleId,roomKey='',theme=''){
 const base=styles.find(s=>s.id===styleId),profile=base&&{...base,theme:themes[theme]?theme:''};if(!profile)return null;
 const chosen=rooms.filter(r=>(!roomKey||r.key===roomKey)&&r.type!=='other'&&r.type!=='hall');
 const scoped=rooms.filter(r=>!roomKey||r.key===roomKey),keys=new Set(scoped.map(r=>r.key));
 const belongs=o=>scoped.some(r=>inside(o,r.points))||keys.has(o.designerRoom)&&!rooms.some(r=>!keys.has(r.key)&&inside(o,r.points));
 const kept=(plan.elements||[]).filter(o=>!o.designerGenerated||!belongs(o));
 const proposal=makeProposal({...plan,elements:kept.map(o=>({...o,designerGenerated:false}))},chosen,catalog,profile);
 // If a new layout cannot fit any item, retain that room's previous arrangement.
 for(const o of plan.elements||[])if(o.designerGenerated&&belongs(o)&&!kept.includes(o)&&!chosen.some(r=>proposal.count[r.key]&&(inside(o,r.points)||r.key===o.designerRoom))&&chosen.some(r=>(inside(o,r.points)||r.key===o.designerRoom)&&(recipes[r.type]?.[profile.id]||[]).includes(o.type)))kept.push(o);
 return {...proposal,kept,skippedRooms:rooms.filter(r=>(!roomKey||r.key===roomKey)&&r.type==='other')};
}
const api={kinds,styles,themes,parseRoomDimensions,rectangularRoomSpec,labelType,inside,roomLabelAt,identify:recognize,generate,furnish,overlaps,polygonFits,openingBoxes,getCorners};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else host.LQDDPlanDesigner=api;
})(typeof window!=='undefined'?window:{});
