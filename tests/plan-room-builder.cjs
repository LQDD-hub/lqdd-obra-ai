const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../src/modules/plans/plan-designer.js');
const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{}};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-designer.js'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,"window.roomTest={createMetricRoom,enclosures,roomInterior,planMeasurements,realisticData,applyRoomTheme,visualElementFaces,floorFinishes,wallMaterials,elementCatalog};})();"),ctx);
const T=ctx.roomTest;
const dimensions={right:2.5,left:2.5,front:3.5,back:3.5,height:2.5,thickness:.15};
assert.deepEqual(D.parseRoomDimensions('Derecha dos y medio, enfrente tres y medio, izquierda dos y medio, atrás tres y medio, altura dos y medio'),{right:2.5,front:3.5,left:2.5,back:3.5,height:2.5});
assert.deepEqual(D.parseRoomDimensions('derecha 2,50; enfrente 3,50; izquierda 2,50; atrás 3,50; alto 2,50'),{right:2.5,front:3.5,left:2.5,back:3.5,height:2.5});
assert.throws(()=>D.rectangularRoomSpec({...dimensions,left:2.7}),/opuestas/);
assert.throws(()=>D.rectangularRoomSpec({...dimensions,height:1.9,openings:[{side:'front',type:'door',width:.8,height:2.1}]}),/puerta/);
assert.throws(()=>D.rectangularRoomSpec({...dimensions,openings:[{side:'front',type:'door',width:.8,height:2.1},{side:'front',type:'window',width:1,height:1,sill:1}]}),/solapan/);
const input={...dimensions,name:'Mi dormitorio',type:'bedroom',furnish:true,theme:'modern',openings:[{side:'back',type:'door',width:.82,height:2.1,offset:.60},{side:'front',type:'window',width:1.2,height:1.1,sill:.9}]};
const {plan,area}=T.createMetricRoom(input);assert(Math.abs(area-8.75)<1e-8);
const [room]=T.enclosures(plan.walls);assert.equal(plan.roomUses[room.key],'bedroom');assert.equal(plan.roomFinishes[room.key],'oak');assert.equal(plan.openings.length,2);
assert(plan.elements.some(o=>['bed','singleBed'].includes(o.type)));
assert(plan.elements.every(o=>D.polygonFits(o,room.points)&&D.openingBoxes(plan).every(box=>!D.overlaps(o,box,.02))));
assert(plan.elements.every(o=>o.designTheme==='modern'));
const measurements=T.planMeasurements(plan);assert(Math.abs(measurements.find(m=>m.category==='estancia').area-8.75)<1e-8);assert(measurements.some(m=>m.category==='element'));assert(measurements.some(m=>m.category==='door'));
assert.equal(Object.keys(plan.wallDecorFaces).length,4);assert(Object.keys(plan.wallDecorFaces).every(k=>JSON.parse(k)[2]===room.key));
for(const [theme,t] of Object.entries(D.themes)){
 const result=T.createMetricRoom({...input,theme,furnish:false});const r=T.enclosures(result.plan.walls)[0];
 assert.equal(result.plan.roomFinishes[r.key],t.floor);assert(T.floorFinishes[t.floor]);assert(T.wallMaterials[t.accent]);
 assert.equal(result.plan.elements.length,0);
 const themed=T.visualElementFaces({...plan.elements[0],designTheme:theme});assert(themed.length);
}
assert.notDeepEqual(JSON.stringify(T.visualElementFaces({...plan.elements[0],designTheme:'modern'})),JSON.stringify(T.visualElementFaces({...plan.elements[0],designTheme:'industrial'})));
console.log('PASS metric room: 8.75 m² true interior, spoken decimals, opposite walls, door/window fit, scoped themes, furnished objects, measurement export.');
