const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const DXF=require('../src/modules/plans/plan-dxf.js');
const dxf=arr=>arr.flatMap(x=>x).join('\n')+'\n';
const line=(layer,x1,y1,x2,y2)=>[[0,'LINE'],[8,layer],[10,x1],[20,y1],[11,x2],[21,y2]];
const base=(extra=[],unit=4)=>dxf([[0,'SECTION'],[2,'HEADER'],[9,'$INSUNITS'],[70,unit],[0,'ENDSEC'],
 [0,'SECTION'],[2,'BLOCKS'],[0,'BLOCK'],[2,'window'],[10,0],[20,0],...line('0',0,0,500,0),[0,'ENDBLK'],[0,'ENDSEC'],
 [0,'SECTION'],[2,'ENTITIES'],...line('EJE_MUROS',0,0,2000,0),...line('EJE_MUROS',2900,0,5000,0),...line('EJE_MUROS',0,0,2000,0),...line('MUEBLES',500,500,1200,500),
 [0,'INSERT'],[8,'VENTANAS'],[2,'window'],[10,500],[20,1000],[41,2],[42,1],[50,90],
 [0,'LWPOLYLINE'],[8,'EJE_MUROS'],[70,0],[10,5000],[20,0],[10,5000],[20,3000],
 [0,'ARC'],[8,'PUERTAS'],[10,2000],[20,0],[40,900],[50,0],[51,90],
 [0,'TEXT'],[8,'TEXTOS'],[10,1000],[20,1000],[1,'Salón'],...extra,[0,'ENDSEC'],[0,'EOF']]);
test('DXF ASCII conserva unidades, líneas, capas, bloque girado, texto y curvas de referencia',()=>{
 const doc=DXF.parse(base());assert.equal(doc.unit,4);assert.ok(doc.layers.some(l=>l.name==='EJE_MUROS'));assert.ok(DXF.axisName('EJE_MUROS'));
 const block=doc.paths.find(p=>p.layer==='VENTANAS');assert.equal(block.points[0].x,500);assert.equal(block.points[0].y,1000);assert.ok(Math.abs(block.points[1].y-2000)<1e-8);
 assert.ok(doc.paths.find(p=>p.layer==='PUERTAS').points.length>10);assert.equal(doc.labels[0].text,'Salón');
 const prepared=DXF.prepare(doc,4,['EJE_MUROS']);assert.equal(prepared.walls.length,3);assert.ok(Math.abs(Math.hypot(prepared.walls[0].x2-prepared.walls[0].x1,prepared.walls[0].y2-prepared.walls[0].y1)-2)<1e-8);
 assert.ok(Math.abs(Math.hypot(prepared.walls[2].x2-prepared.walls[2].x1,prepared.walls[2].y2-prepared.walls[2].y1)-3)<1e-8);
 assert.equal(DXF.prepare(doc,4,[]).walls.length,0);assert.ok(DXF.prepare(doc,4,['EJE_MUROS'],true).paths.every(p=>p.layer==='EJE_MUROS'));
 assert.throws(()=>DXF.prepare(doc,0,[]),/unidades/);assert.throws(()=>DXF.parse('AutoCAD Binary DXF\0'),/ASCII/);assert.throws(()=>DXF.parse('garbage'),/incompleto|válido/);
});
test('DXF detecta huecos en ejes sin decidir por el usuario si son puertas o ventanas',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'globalThis.api={dxfAxisGaps,mergeScan,scanOpeningGeometry,scanEntries};})();'),ctx);
 const walls=DXF.prepare(DXF.parse(base()),4,['EJE_MUROS']).walls.map((w,i)=>({...w,id:String(i),height:2.5,thickness:.15,kind:'wall'})),gaps=ctx.api.dxfAxisGaps(walls);
 assert.equal(gaps.length,1);assert.equal(gaps[0].type,null);assert.ok(Math.abs(gaps[0].width-.9)<1e-8);
 const plan={walls,openings:[]};ctx.api.mergeScan(plan,{walls:[],gaps});assert.equal(ctx.api.scanEntries(plan)[0].number,1);assert.ok(ctx.api.scanOpeningGeometry(plan,gaps[0],'door'));
});
test('DXF accesible en Planos, archivo local y módulos coherentes en PWA',()=>{
 const app=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 assert.match(app,/id="projectDxfFile"/);assert.match(html,/plan-dxf\.js\?v=225/);assert.match(sw,/plan-dxf\.js\?v=225/);
});
