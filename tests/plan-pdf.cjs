/* PDF regression fixture. Run: node tests/plan-pdf.cjs [output.pdf] [previous-plan-creator.js] */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.join(__dirname,'../src/modules/plans/plan-creator.js');
function load(file){
 const data=new Map();let owner='account-test';const ctx={console,TextEncoder,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},LQDDCustomElementsKey:()=>owner,document:{addEventListener(){}},MutationObserver:class{},addEventListener(){}};
 ctx.window=ctx;vm.createContext(ctx);
 const source=fs.readFileSync(file,'utf8').replace(/\}\)\(\);\s*$/,'globalThis.testPdf={buildTechnicalPlanPdf,enclosures,physicalPlan,pdfUsefulArea,pdfWallPoly,pdfWallJoins,pdfInnerContour, '+(file===src?'pdfRoomRows,pdfRoomWarnings,pdfInteriorSides,pdfElementGroups,modelGeometry,modelRoomGeometry,planDiagnostics,diagnosticRows,setRoomFinish,visualElementFaces,elementParts,doorGeometry,validElement,validCustomImage,customLibrary,saveCustomLibrary,newElement,setCustomTemplate:v=>{customTemplate=v}':'')+'};})();');
 vm.runInContext(source,ctx,{filename:file});return Object.assign(ctx.testPdf,{switchAccount:k=>{owner=k}});
}
const api=load(src),walls=[];
const wall=(x1,y1,x2,y2,thickness=.2)=>{const id='w'+(walls.length+1);walls.push({id,x1,y1,x2,y2,thickness,height:2.5,kind:'wall'});return id};
const rect=(x,y,w,h,t=.2)=>[wall(x,y,x+w,y,t),wall(x+w,y,x+w,y+h,t),wall(x+w,y+h,x,y+h,t),wall(x,y+h,x,y,t)];
// Three adjoining rooms: corridor/large living area, store, office. The office is intentionally crowded.
const bottom=wall(0,0,10.35,0),right=wall(10.35,0,10.35,6.2),top=wall(10.35,6.2,0,6.2),left=wall(0,6.2,0,0);
const separator=wall(6.8,0,6.8,6.2),division=wall(6.8,3.0,10.35,3.0);
const plan={id:'fixture',name:'Plano de prueba',walls,openings:[{id:'door1',wallId:separator,type:'door',t:.23,width:.8,height:2.1,sill:0},{id:'door2',wallId:separator,type:'door',t:.75,width:.8,height:2.1,sill:0},{id:'window1',wallId:bottom,type:'window',t:.28,width:1.6,height:1.2,sill:.95}],elements:[],roomNames:{},roomFinishes:{}};
const rooms=api.enclosures(walls);assert.equal(rooms.length,3);
for(const r of rooms){const avg=r.points.reduce((s,p)=>s+p.x,0)/r.points.length,y=r.points.reduce((s,p)=>s+p.y,0)/r.points.length;plan.roomNames[r.key]=avg<6?'Salón':y>3.0?'Despacho':'Trastero';if(plan.roomNames[r.key]!=='Trastero')plan.roomFinishes[r.key]='ceramic'}
function element(type,x,y,width,depth,height,name=''){plan.elements.push({id:'f'+(plan.elements.length+1),type,x,y:x>6.8?6.2-y:y,width,depth,height,name,angle:0})}
element('sofa',2,1.1,2.1,.9,.85);
element('wardrobe',7.45,.55,.9,.65,2.1);
element('table',8.4,1.45,1.7,1.2,.75);
element('chair',8.1,2.35,.55,.52,.9);
element('wardrobe',8.55,.55,.9,.65,2.1);
element('wardrobe',9.65,.55,.9,.65,2.1);
element('wardrobe',7.45,2.72,.9,.65,2.1);
element('rug',3.7,3.5,2.5,1.8,.02);
element('chair',9.6,2.35,.55,.52,.9);
element('wardrobe',8.55,2.72,.9,.65,2.1);
element('wardrobe',9.65,2.72,.9,.65,2.1);
const before=JSON.stringify(plan),rows=api.pdfRoomRows(plan),warn=api.pdfRoomWarnings(plan),groups=api.pdfElementGroups(plan.elements);
const office=rows.find(q=>q.name==='Despacho'),store=rows.find(q=>q.name==='Trastero');
assert.equal(office.ref,'E03');assert.equal(office.inner.area.toFixed(2),'10.05');assert.equal(api.pdfInteriorSides(store).split(' / ').length,4);assert(new Set(api.pdfInteriorSides(store).split(' / ')).size<4);
assert(warn.some(w=>w.includes('Trastero')&&w.includes('pavimento sin definir')));assert(warn.some(w=>w.includes('Salón')&&w.includes('dividirla')));
assert(groups.some(g=>g[0]==='2, 5, 6, 7, 10, 11'&&g[3]==='6'));
const refs=groups.flatMap(g=>g[0].split(', ').map(Number));assert.deepEqual([...refs].sort((a,b)=>a-b),plan.elements.map((_,i)=>i+1));
const bytes=api.buildTechnicalPlanPdf(plan,{projectName:'Vivienda de prueba · LQDD',address:'Ejemplo de comprobación',client:'No corresponde a una obra real',author:'LQDD OBRA AI',northAngle:0,date:'25/12/2026'});
assert.equal(JSON.stringify(plan),before);
const firstPage=Buffer.from(bytes).toString('ascii').split('endstream')[0];
assert(firstPage.includes('Despacho')&&firstPage.includes('10,05')&&firstPage.includes('Trastero')&&firstPage.includes('Sal'));
const crowded=JSON.parse(before);crowded.elements.push({id:'cover',type:'rug',x:8.575,y:4.6,width:3.34,depth:2.99,height:.02,angle:0});
const occupiedBytes=api.buildTechnicalPlanPdf(crowded,{projectName:'Prueba de llamada'});
const occupiedFirstPage=Buffer.from(occupiedBytes).toString('ascii').split('endstream')[0];
assert(occupiedFirstPage.includes('Despacho')&&occupiedFirstPage.includes('10,05'));
const distinct=api.pdfElementGroups([...plan.elements,{...plan.elements[1],width:1.2}]);
assert(distinct.some(g=>g[0]==='12'&&g[3]==='1'&&g[1]==='Armario'));

if(process.argv[3]){const old=load(process.argv[3]),physical=old.physicalPlan(plan),footprints=[...physical.walls.map(w=>old.pdfWallPoly(w)),...old.pdfWallJoins(physical.walls)];for(const q of rows){const r=old.enclosures(plan.walls).find(r=>r.key===q.r.key);assert.equal(q.inner.area,old.pdfUsefulArea(r,footprints));assert.equal(JSON.stringify(q.inner.points),JSON.stringify(old.pdfInnerContour(r,plan.walls)))}}

const scene=api.modelGeometry(plan);
const isolated=api.modelRoomGeometry(scene,office.r);
assert.equal(isolated.rooms.length,1);assert.equal(isolated.rooms[0].key,office.r.key);
assert(isolated.boxes.length>0&&isolated.boxes.length<scene.boxes.length);
assert.equal(JSON.stringify(plan),before);
const check=JSON.parse(before);check.openings=check.openings.filter(o=>o.type!=='door');check.elements.push({id:'collision',type:'table',x:0,y:2,width:1,depth:1,height:.75,angle:0});check.walls.push({id:'loose',x1:20,y1:20,x2:22,y2:20,height:2.5,thickness:.15});
const found=api.planDiagnostics(check);
assert(found.some(f=>f.code==='wall-object'&&f.id==='collision'));
assert(found.some(f=>f.code==='access'));assert(found.some(f=>f.code==='floor'));assert(found.some(f=>f.code==='open-wall'&&f.id==='loose'));
// Review assigns the same finish used by the room table, PDF and 3D.
const floorWarning=found.find(f=>f.code==='floor'&&f.roomKey===store.r.key);
assert(floorWarning);const rowsHtml=api.diagnosticRows(found);
assert(rowsHtml.includes('data-pc-room-finish="'+floorWarning.roomKey+'"'));
assert(rowsHtml.includes('data-pc-check-room='));
const geometryBefore=JSON.stringify(check.walls),oldCount=found.length;
assert(!api.setRoomFinish(check,'nonexistent','wood'));assert(!api.setRoomFinish(check,floorWarning.roomKey,'invalid'));
assert(api.setRoomFinish(check,floorWarning.roomKey,'wood'));
assert(!api.setRoomFinish(check,floorWarning.roomKey,'wood'));
assert.equal(check.roomFinishes[floorWarning.roomKey],'wood');
const revised=api.planDiagnostics(check);
assert.equal(revised.length,oldCount-1);
assert(!revised.some(f=>f.code==='floor'&&f.roomKey===floorWarning.roomKey));
assert(revised.some(f=>f.code==='access'&&f.roomKey===floorWarning.roomKey));
assert(!api.pdfRoomWarnings(check).some(w=>w.includes('Trastero')&&w.includes('pavimento sin definir')));
assert.equal(JSON.stringify(check.walls),geometryBefore);
console.log('PASS review: per-room finish selector resolves only that warning without geometry changes');

const slide=api.doorGeometry(3,4,1,0,.4,{doorMode:'sliding'});
assert.equal(slide.sweep,0);assert(Math.abs(Math.hypot(slide.leaf.x-slide.hinge.x,slide.leaf.y-slide.hinge.y)-.8)<1e-8);
const saved={libraryId:'testdesk',name:'Estudio',width:1.8,depth:.8,height:1.25,customShape:'desk',customImage:'data:image/jpeg;base64,AAAA'};
assert(api.validCustomImage(saved.customImage));assert(!api.validCustomImage('data:image/svg+xml;base64,AAAA'));
assert(api.saveCustomLibrary([saved]));assert.equal(api.customLibrary().length,1);api.switchAccount('second');assert.equal(api.customLibrary().length,0);api.switchAccount('account-test');assert.equal(api.customLibrary()[0].name,'Estudio');
api.setCustomTemplate(saved);
const desk=api.newElement('custom',{x:2,y:3}),desk2=api.newElement('custom',{x:4,y:3});
assert(api.validElement(desk));assert.equal(desk.width,1.8);assert.notEqual(desk.id,desk2.id);
for(const [shape,w,d,h] of [['desk',1.8,.8,1.25],['pool',8,4,1.4],['round',1,1,.75],['box',2,1,1]]){const object={...desk,customShape:shape,width:w,depth:d,height:h};const faces=api.visualElementFaces(object);assert(faces.length>=5);assert(faces.every(f=>f.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z))));assert(Math.max(...faces.flatMap(f=>f.points.map(p=>p.z)))<=h+.00001)}
const extended=JSON.parse(before);extended.elements.push(desk);assert(Buffer.from(api.buildTechnicalPlanPdf(extended,{})).toString('ascii').includes('Estudio'));
console.log('PASS 3D: selected room, sliding door, diagnostics, private custom library and metric forms');

const output=process.argv[2];if(output)fs.writeFileSync(output,bytes);
console.log(JSON.stringify({rooms:rows.map(q=>({ref:q.ref,name:q.name,area:q.inner.area,sides:api.pdfInteriorSides(q)})),warnings:warn,groups},null,2));
console.log('PASS PDF: geometry unchanged, repeated sides preserved, warnings and exact furniture groups');
