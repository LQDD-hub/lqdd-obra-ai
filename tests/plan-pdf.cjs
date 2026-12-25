/* PDF regression fixture. Run: node tests/plan-pdf.cjs [output.pdf] [previous-plan-creator.js] */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.join(__dirname,'../src/modules/plans/plan-creator.js');
function load(file){
 const ctx={console,TextEncoder,document:{addEventListener(){}},MutationObserver:class{},addEventListener(){}};
 ctx.window=ctx;vm.createContext(ctx);
 const source=fs.readFileSync(file,'utf8').replace(/\}\)\(\);\s*$/,'globalThis.testPdf={buildTechnicalPlanPdf,enclosures,physicalPlan,pdfUsefulArea,pdfWallPoly,pdfWallJoins,pdfInnerContour, '+(file===src?'pdfRoomRows,pdfRoomWarnings,pdfInteriorSides,pdfElementGroups':'')+'};})();');
 vm.runInContext(source,ctx,{filename:file});return ctx.testPdf;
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
const output=process.argv[2];if(output)fs.writeFileSync(output,bytes);
console.log(JSON.stringify({rooms:rows.map(q=>({ref:q.ref,name:q.name,area:q.inner.area,sides:api.pdfInteriorSides(q)})),warnings:warn,groups},null,2));
console.log('PASS PDF: geometry unchanged, repeated sides preserved, warnings and exact furniture groups');
