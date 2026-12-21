const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../src/modules/plans/plan-designer.js');
function api(){const c={window:{addEventListener(){},LQDDPlanDesigner:D},document:{addEventListener(){}},MutationObserver:class{}};vm.runInNewContext(fs.readFileSync('src/modules/plans/plan-creator.js','utf8').replace(/\}\)\(\);\s*$/,'globalThis.api={templateSegments,enclosures,elementCatalog,translatePlan,groupBounds};})();'),c);return c.api}
const C=api();
const plan=(kind='rect',width=6,height=4)=>({id:'test',walls:C.templateSegments(kind,{x:0,y:0},{x:width,y:height}).map((w,i)=>({...w,id:'w'+i,thickness:.15,height:2.5})),elements:[],openings:[]});
function wallBox(w){return {x:(w.x1+w.x2)/2,y:(w.y1+w.y2)/2,width:Math.hypot(w.x2-w.x1,w.y2-w.y1)+.01,depth:w.thickness,angle:Math.atan2(w.y2-w.y1,w.x2-w.x1)*180/Math.PI}}
test('Nombres del PDF y anotaciones se vinculan a la estancia correcta, sin inventar confirmaciones de fotos',()=>{
 const p=plan('split',8,5);const rooms=C.enclosures(p.walls);p.sourceRoomLabels=[{x:2,y:2,text:'COCINA'},{x:6,y:2,text:'Dormitorio 2'},{x:100,y:100,text:'Baño'}];
 const r=D.identify(p,rooms);assert.deepEqual([...r.map(x=>x.type)].sort(),['bedroom','kitchen']);assert.ok(r.every(x=>x.confirmed));assert.ok(r.some(x=>x.name==='Dormitorio 2'));
 p.sourceRoomLabels=[];assert.ok(D.identify(p,rooms).every(x=>!x.confirmed));p.roomUses={[rooms[0].key]:'bathroom'};assert.equal(D.identify(p,rooms)[0].type,'bathroom');
 const source=C.translatePlan({width:1000,height:500,ratio:.01,rooms:[],objects:[],labels:[{text:'SALÓN',x:750,y:250}]}).plan.sourceRoomLabels;
 assert.equal(source[0].x,2.5);assert.equal(source[0].y,0);
});
test('Tres propuestas diferentes conservan geometría y mobiliario manual, sin invadir puertas ni paredes',()=>{
 const p=plan();p.roomNames={[C.enclosures(p.walls)[0].key]:'Salón'};p.openings=[{id:'door',wallId:'w0',type:'door',width:.9,t:.5}];p.elements=[{id:'pillar',type:'pillar',x:3,y:2,width:.3,depth:.3,height:2.5,angle:0}];const before=JSON.stringify(p);
 const rooms=D.identify(p,C.enclosures(p.walls)),proposals=D.generate(p,rooms,C.elementCatalog);
 assert.equal(JSON.stringify(p),before);assert.equal(proposals.length,3);assert.ok(proposals.every(x=>x.items.length>0));assert.equal(new Set(proposals.map(x=>JSON.stringify(x.items))).size,3);
 const obstacles=[...p.walls.map(wallBox),...D.openingBoxes(p),...p.elements];
 for(const a of proposals)for(const [i,o] of a.items.entries()){assert.ok(D.polygonFits(o,rooms[0].points));assert.ok(!obstacles.some(z=>D.overlaps(o,z)));assert.ok(!a.items.slice(i+1).some(z=>D.overlaps(o,z)));}
});
test('En una L no se colocan piezas fuera del polígono o atravesando la esquina entrante',()=>{
 const p=plan('l',6,6),rooms=C.enclosures(p.walls);p.roomNames={[rooms[0].key]:'Dormitorio'};const r=D.identify(p,rooms);
 for(const a of D.generate(p,r,C.elementCatalog)){assert.ok(a.items.length);assert.ok(a.items.every(o=>D.polygonFits(o,r[0].points)));}
 const crossing={x:3,y:3,width:2,depth:2,angle:0};assert.equal(D.polygonFits(crossing,r[0].points),false);
});
test('Círculo y óvalo cerrados con área aproximada, semicurva abierta y sin segmentos degenerados',()=>{
 const p=plan('circle',6,6),q=plan('ellipse',6,4),arc=plan('arc',6,3);const cr=C.enclosures(p.walls),er=C.enclosures(q.walls);
 assert.equal(cr.length,1);assert.equal(er.length,1);assert.ok(Math.abs(cr[0].area-Math.PI*9)/(Math.PI*9)<.02);assert.ok(Math.abs(er[0].area-Math.PI*6)/(Math.PI*6)<.02);assert.equal(C.enclosures(arc.walls).length,0);
 for(const shape of [p,q,arc])assert.ok(shape.walls.every(w=>Math.hypot(w.x2-w.x1,w.y2-w.y1)>.05));
 p.roomNames={[cr[0].key]:'Salón'};const r=D.identify(p,cr);for(const a of D.generate(p,r,C.elementCatalog))assert.ok(a.items.every(o=>D.polygonFits(o,r[0].points)));
});
test('Si no cabe mobiliario, la propuesta lo omite en vez de reducir sanitarios arbitrariamente',()=>{
 const p=plan('rect',.8,.8),r=C.enclosures(p.walls);p.roomUses={[r[0].key]:'bathroom'};
 for(const a of D.generate(p,D.identify(p,r),C.elementCatalog)){assert.equal(a.items.length,0);assert.ok(a.unplaced.length>=3)}
});
test('La plantilla se busca en el cajón aún separado del DOM después de moverla, no en la raíz',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 assert.ok(source.includes("const templateGrid=$('.pc-template-strip>div',panel('templates'))"));
});
