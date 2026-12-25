const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../src/modules/plans/plan-pdf-vector.js');
const line=(a,b,width=.015)=>({a,b,width});
const gap=(x,y,angle,width,type=null)=>({x1:x,y1:y,x2:x+width*Math.cos(angle),y2:y+width*Math.sin(angle),width,type});
function swing(g,side=1,reverse=false,offset=.065,split=false){
 const a={x:g.x1,y:g.y1},b={x:g.x2,y:g.y2},w=g.width,ux=(b.x-a.x)/w,uy=(b.y-a.y)/w;
 const h=reverse?b:a,dir=reverse?-1:1;
 const hinge={x:h.x-uy*offset,y:h.y+ux*offset};
 const pts=Array.from({length:25},(_,i)=>{const t=i*Math.PI/48;return {x:hinge.x+w*(ux*dir*Math.cos(t)-uy*side*Math.sin(t)),y:hinge.y+w*(uy*dir*Math.cos(t)+ux*side*Math.sin(t))}});
 return {curves:split?[pts.slice(0,13),pts.slice(12)]:[pts],lines:[line(hinge,pts.at(-1))]};
}
const horizontal=gap(0,0,0,.9),vertical=gap(3,1,Math.PI/2,.8),diagonal=gap(5,5,Math.PI/4,1.05),window=gap(8,1,0,1.1,'window'),orphan=gap(12,1,0,.8),noLeaf=gap(14,1,0,.8),wrongRadius=gap(16,0,0,1.6);
const fixtures=[swing(horizontal,1,false,.095),swing(vertical,-1,true,.12,true),swing(diagonal,1,true,.14),swing(window),swing(orphan),swing(noLeaf),swing({...wrongRadius,width:.8,x2:16.8})];
const geometry={curves:fixtures.flatMap(f=>f.curves),lines:fixtures.filter((f,i)=>i!==5).flatMap(f=>f.lines)};
const gaps=[horizontal,vertical,diagonal,window,noLeaf,wrongRadius],unmatched=V.matchDoorArcs(gaps,geometry);
assert.deepEqual(gaps.map(g=>g.type),['door','door','door','window',null,null]);
assert.equal(gaps[1].right,true);assert.equal(gaps[0].confidence,'pdf-vector-arc-leaf');
assert(unmatched.some(a=>Math.abs(a.x-orphan.x1)<.2));
assert(unmatched.some(a=>Math.abs(a.x-noLeaf.x1)<.2&&!a.leaf));
assert(unmatched.some(a=>Math.abs(a.x-wrongRadius.x1)<.2));
assert.equal(gaps.length,6,'unmatched arcs do not create an opening');
assert.equal(gaps.filter(g=>g.type==='window').length,1);
// Polyline swing from a PDF constructPath (not a single Bezier).
const p=gap(0,0,0,.9),f=swing(p,1,false,0),px=100,offset=200;
const ops={moveTo:1,lineTo:2,constructPath:3,stroke:4,setLineWidth:5};
const poly=f.curves[0],args=[poly.map((_,i)=>i?2:1),poly.flatMap(q=>[q.x*px+offset,q.y*px+offset])];
const leaf=f.lines[0],oplist={fnArray:[5,3,4,3,4],argsArray:[[1],args,[],[[1,2],[leaf.a.x*px+offset,leaf.a.y*px+offset,leaf.b.x*px+offset,leaf.b.y*px+offset]],[]]};
const vector=V.extract(oplist,{transform:[1,0,0,1,0,0],width:400,height:400},ops);
assert(vector.doorPaths.length===1);
const result=V.detect(vector,{width:400,height:400,ratio:.01},[]);
assert.equal(V.matchDoorArcs([p],result).length,0);assert.equal(p.type,'door');
// Preliminary results do not turn orphan symbols into counted units.
const source=fs.readFileSync(require.resolve('../src/modules/plans/controller.js'),'utf8');
assert(source.includes('visual.unmatchedDoorArcs=(visual.unmatchedDoorArcs||0)'));
assert(source.includes('no se cuentan como puertas'));
console.log('PASS horizontal, vertical, diagonal, offset hinge, split arc, polyline, unmatched arc, mismatched radius, no leaf, existing window unchanged');
// Fixture extracted from a real vector PDF containing a horizontal and a vertical
// door, a double-line window and a detached quarter-circle with a leaf.
const actual=require('./fixtures/door-orientation-ops.json');
const extracted=V.extract(actual.list,{transform:[1,0,0,1,0,0],width:actual.width,height:actual.height},actual.ops);
const drawing=V.detect(extracted,{width:actual.width,height:actual.height,ratio:.01},[]);
const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{}};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,'window.testScanGaps=scanGaps;})();'),ctx);
const actualGaps=ctx.testScanGaps(drawing.walls);
for(const g of actualGaps)g.type=V.classify(g,drawing,g);
const actualUnmatched=V.matchDoorArcs(actualGaps,drawing);
assert.equal(actualGaps.filter(g=>g.type==='door').length,2);
assert.equal(actualGaps.filter(g=>g.type==='window').length,1);
assert.equal(actualUnmatched.length,1);
console.log('PASS real vector PDF fixture: 2 doors, 1 window, 1 unmatched arc (not an opening)');
