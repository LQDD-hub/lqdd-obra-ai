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
