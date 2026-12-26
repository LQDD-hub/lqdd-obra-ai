const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../src/modules/plans/plan-designer.js');
const src=fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8');
const catalog=vm.runInNewContext('('+src.match(/const elementCatalog=(\{[\s\S]*?\n\});/)[1]+')');
const makeRoom=(key,name,type,x,y,w,h)=>({key,name,type,area:w*h,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
const rooms=[makeRoom('l','Salón comedor','living',0,0,6.5,5.2),makeRoom('k','Cocina','kitchen',9,0,4.8,4),makeRoom('b','Baño','bathroom',0,8,3.2,3.2),makeRoom('d','Dormitorio','bedroom',9,8,4,4)];
const walls=rooms.flatMap(r=>r.points.map((a,i)=>{const b=r.points[(i+1)%4];return {id:r.key+i,x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:.15}}));
const plan={walls,openings:rooms.map(r=>({wallId:r.key+'0',t:.82,width:.8,type:'door'})),elements:[]},before=JSON.stringify(plan);
const proposals=D.generate(plan,rooms,catalog);
assert.equal(proposals.length,4);assert.equal(new Set(proposals.map(p=>p.id)).size,4);
const facing=(a,b)=>{const rad=a.angle*Math.PI/180;return (-Math.sin(rad)*(b.x-a.x)+Math.cos(rad)*(b.y-a.y))/Math.hypot(b.x-a.x,b.y-a.y)};
for(const p of proposals){
 const forRoom=k=>p.items.filter(o=>o.designerRoom===k), types=k=>forRoom(k).map(o=>o.type);
 console.log(p.name, rooms.map(r=>[r.key,types(r.key)]), p.unplaced);
 for(const t of ['sofa','tv','coffeeTable'])assert(types('l').includes(t),p.name+' '+t);
 const sofa=forRoom('l').find(o=>o.type==='sofa'),tv=forRoom('l').find(o=>o.type==='tv');
 assert(facing(sofa,tv)>=.68&&facing(tv,sofa)>=.68);
 for(const t of ['sink','hob','fridge','counter'])assert(types('k').includes(t),p.name+' '+t);
 assert(types('b').includes('toilet'));assert(types('b').some(t=>['shower','rectangularShower'].includes(t)));assert(types('b').some(t=>['basin','vanity'].includes(t)));
 assert(types('d').includes('bed')&&types('d').includes('wardrobe'));
 for(const o of p.items){
 const room=rooms.find(r=>r.key===o.designerRoom);assert(D.polygonFits(o,room.points));assert(D.openingBoxes(plan).every(box=>!D.overlaps(o,box,.02)));
 assert(p.items.every(z=>z===o||!D.overlaps(o,z)));
 }
}
assert.equal(JSON.stringify(plan),before);
assert(src.includes('Generar 4 modelos amueblados')&&src.includes('id:"design-preview-"+a.id+"-"+i'));
console.log('PASS four furnished proposals: room-specific equipment, sofa-TV orientation, clear openings, no furniture overlap or plan mutation.');
const stored=proposals[0].items.map((o,i)=>({...o,id:'old-'+i}));
const manual={id:'manual',type:'plant',x:10,y:11,width:.3,depth:.3,height:1,angle:0};
const previous={...plan,elements:[...stored,manual]};
const oldJSON=JSON.stringify(previous);
const single=D.furnish(previous,rooms,catalog,'space','l');
assert(single.items.length>0&&single.items.every(o=>o.designerRoom==='l'));
assert(single.kept.includes(manual));
assert(stored.filter(o=>o.designerRoom!=='l').every(o=>single.kept.includes(o)));
assert(stored.filter(o=>o.designerRoom==='l').every(o=>!single.kept.includes(o)));
const next={...previous,elements:[...single.kept,...single.items.map((o,i)=>({...o,id:'new-'+i}))]};
const bedroom=D.furnish(next,rooms,catalog,'family','d');
assert(bedroom.items.length>0&&bedroom.items.every(o=>o.designerRoom==='d'));
assert(next.elements.filter(o=>o.designerRoom==='l').every(o=>bedroom.kept.includes(o)));
assert.equal(JSON.stringify(previous),oldJSON);
assert(src.includes('data-pc-model-furnish')&&src.includes('if(!persist()){current=previous')&&src.includes("modelMode='interior';modelYaw=45"));
console.log('PASS direct furnishing: selected room only, manually added objects and other automatic layouts preserved, subsequent room keeps prior furnishings.');
const labels=rooms.map(r=>({text:r.name,x:(r.points[0].x+r.points[2].x)/2,y:(r.points[0].y+r.points[2].y)/2,pdfArea:r.area,positionedRoom:true}));
const annotated={...plan,sourceRoomLabels:[...labels,{...labels[0],text:'E01 · Salón comedor',positionedRoom:false}]};
const detected=D.identify(annotated,rooms.map(({type,name,...r})=>r));
assert.deepEqual(detected.map(r=>r.type),['living','kitchen','bathroom','bedroom']);
assert(detected.every(r=>r.confirmed));
assert.equal(detected[0].name,'Salón comedor');
assert.equal(D.labelType('Lavadero'),'laundry');
const automatic=D.furnish(annotated,detected,catalog,'comfort');
assert(automatic.items.some(o=>o.designerRoom==='k'&&o.type==='hob'));
assert(automatic.items.some(o=>o.designerRoom==='b'&&o.type==='toilet'));
assert(automatic.items.some(o=>o.designerRoom==='d'&&o.type==='bed'));
console.log('PASS automatic placement from positioned PDF names, no manual room assignments.');

// A compound room must contain the equipment of both uses, even for an old
// plan where the reader had saved the room simply as a kitchen.
for(const text of ['Salón-cocina','Cocina - salón','Salón comedor cocina','Living / kitchen'])assert.equal(D.labelType(text),'livingKitchen',text);
assert.equal(D.labelType('Cocina'),'kitchen');assert.equal(D.labelType('Salón-comedor'),'living');
for(const [w,h] of [[4.8,6],[6,4.8]]){
 const room=makeRoom('mixed','Salón-cocina','livingKitchen',0,0,w,h);
 const walls=room.points.map((a,i)=>{const b=room.points[(i+1)%4];return {id:'m'+i,x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:.15}});
 const mixed={walls,openings:[{wallId:'m0',t:.2,width:.9,type:'door'},{wallId:'m2',t:.5,width:1.2,type:'window'}],roomNames:{mixed:'Salón-cocina'},roomUses:{mixed:'kitchen'},elements:[]};
 const before=JSON.stringify(mixed),identified=D.identify(mixed,[room]);
 assert.equal(identified[0].type,'livingKitchen');
 for(const profile of D.styles){
  const result=D.furnish(mixed,identified,catalog,profile.id),types=result.items.map(o=>o.type);
  for(const t of ['sofa','tv','fridge','sink','hob','counter'])assert(types.includes(t),profile.id+' '+t);
  const sofa=result.items.find(o=>o.type==='sofa'),tv=result.items.find(o=>o.type==='tv');
  assert(facing(sofa,tv)>=.68&&facing(tv,sofa)>=.68);
  for(const o of result.items){
   assert(D.polygonFits(o,room.points));assert(D.openingBoxes(mixed).every(box=>!D.overlaps(o,box,.02)));
   assert(result.items.every(z=>z===o||!D.overlaps(o,z)));
   if(['fridge','sink','hob','counter'].includes(o.type)){
    const a=o.angle*Math.PI/180,bx=o.x+Math.sin(a)*o.depth/2,by=o.y-Math.cos(a)*o.depth/2;
    assert(Math.min(bx,by,w-bx,h-by)<=.311,'Kitchen equipment must be against a wall');
   }
  }
 }
 assert.equal(JSON.stringify(mixed),before);
}
console.log('PASS mixed living/kitchen: four styles, orthogonal layouts, legacy classification, door clearance, sofa-TV orientation and kitchen wall placement.');
// Compact combined room: reserve a functional sofa/TV composition before
// optional furniture, including with a door and a window on opposite walls.
const compactRoom=makeRoom('compact','Salón-cocina','livingKitchen',0,0,5.2,3.8);
const compactPlan={walls:compactRoom.points.map((a,i)=>{const b=compactRoom.points[(i+1)%4];return {id:'c'+i,x1:a.x,y1:a.y,x2:b.x,y2:b.y,thickness:.15}}),openings:[{wallId:'c0',t:.23,width:.8,type:'door'},{wallId:'c2',t:.65,width:1,type:'window'}],elements:[]};
const compactLayout=D.furnish(compactPlan,[compactRoom],catalog,'comfort');
const compactSofa=compactLayout.items.find(o=>o.type==='sofa'),compactTV=compactLayout.items.find(o=>o.type==='tv');
assert(compactSofa&&compactTV);assert(facing(compactSofa,compactTV)>=.68&&facing(compactTV,compactSofa)>=.68);
for(const t of ['fridge','sink','hob','counter'])assert(compactLayout.items.some(o=>o.type===t),t);
assert(compactLayout.items.every(o=>D.openingBoxes(compactPlan).every(z=>!D.overlaps(o,z,.02))));
console.log('PASS compact living/kitchen with paired sofa/TV and basic appliances.');

// Old automatically saved bedroom use must not overrule an original Salón label.
const stale={...plan,roomUses:{l:'bedroom'},roomNames:{l:'Dormitorio 9'},sourceRoomLabels:labels};
const correct=D.identify(stale,rooms.map(({type,name,...r})=>r));
assert.equal(correct[0].type,'living');assert.equal(correct[0].name,'Salón comedor');
for(const style of D.styles){
 const result=D.furnish(stale,correct,catalog,style.id);
 const living=result.items.filter(o=>o.designerRoom==='l');
 assert(!living.some(o=>['wardrobe','bed','singleBed'].includes(o.type)));
 assert(living.some(o=>o.type==='sofa')&&living.some(o=>o.type==='tv'));
 assert(result.items.some(o=>o.designerRoom==='d'&&['bed','singleBed'].includes(o.type)));
}
assert.equal(D.identify({...stale,roomUseOverrides:{l:'office'}},rooms)[0].type,'office');
assert(compactLayout.items.some(o=>o.type==='picture')||proposals.some(p=>p.items.some(o=>o.type==='picture')));
console.log('PASS original room identification overrides stale auto use; no bedroom furniture in living room and optional artwork.');
