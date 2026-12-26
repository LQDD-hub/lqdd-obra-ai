const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8');
const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{},getComputedStyle:()=>({paddingLeft:'4px',paddingRight:'4px'}),requestAnimationFrame:()=>1};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(source.replace(/\}\)\(\);\s*$/,`window.test={
init:plan=>{current=plan;scale=65;undoStack=[];selected=null;root=null;renderScanReview=()=>{};updatePiecePreview=()=>{};selectElement=(kind,id)=>{selected={kind,id}};status=()=>{}},
editOpeningAt,planPieceMeasurements,convertedOpening,bindControlZoom,openingGapFit,openingPhysicalFit,commitOpeningGap,rasterJambGap,explicitJambFit,
state:()=>({undo:undoStack.slice(),selected,scale,controlZoom,panX,panY})};})();`),ctx);
const api=ctx.test;
const plan={id:'fixture',walls:[{id:'h',x1:0,y1:0,x2:5,y2:0,height:2.5},{id:'v',x1:5,y1:0,x2:5,y2:4,height:2.5}],elements:[],
 openings:[{id:'d',type:'door',wallId:'h',t:.4,width:.86,height:2.08,sill:0,right:true,outside:true,swingAngle:75,doorMode:'swing',name:'Puerta · Hueco 1',scanGapId:'g1'},
 {id:'w',type:'window',wallId:'v',t:.65,width:1.15,height:1.05,sill:.95,name:'Ventana exterior'}],
 scanReview:{gaps:[{id:'g1',state:'accepted',type:'door'}]}};
const previous=JSON.stringify(plan),old=api.planPieceMeasurements(plan);
api.init(plan);
assert(api.editOpeningAt({x:2,y:0},'window'));
let o=plan.openings[0];assert.equal(o.type,'window');assert.equal(o.id,'d');assert.equal(o.wallId,'h');assert.equal(o.t,.4);assert.equal(o.width,.86);assert.equal(o.height,2.08);assert.equal(o.sill,0);assert(!('swingAngle' in o));assert.equal(o.name,'Ventana · Hueco 1');assert.equal(plan.scanReview.gaps[0].type,'window');assert.equal(plan.openings.length,2);
assert.equal(api.state().undo[0],previous);
assert(api.editOpeningAt({x:2,y:0},'window'));assert.equal(api.state().undo.length,1);assert.equal(plan.openings.length,2);
assert(api.editOpeningAt({x:5,y:2.6},'door'));o=plan.openings[1];assert.equal(o.type,'door');assert.equal(o.id,'w');assert.equal(o.t,.65);assert.equal(o.width,1.15);assert.equal(o.height,1.05);assert.equal(o.sill,0);assert.equal(o.swingAngle,90);assert.equal(plan.openings.length,2);
const updated=api.planPieceMeasurements(plan);assert.equal(old[0].elementId,updated[0].elementId);assert.equal(updated[0].category,'window');assert.equal(old[1].elementId,updated[1].elementId);assert.equal(updated[1].category,'door');assert.equal(updated[1].area,old[1].area);
assert(!api.editOpeningAt({x:3.8,y:0},'door'));assert.equal(api.state().undo.length,2);
assert.deepEqual(plan.walls,JSON.parse(previous).walls);
// Simulate pinch on the control dock: it changes only the dock zoom, not plan scale or pan.
const handlers={},css=new Map(),classes=new Set(),dock={clientWidth:360,scrollLeft:0,scrollTop:0,style:{setProperty:(k,v)=>css.set(k,v),removeProperty:k=>css.delete(k)},classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)},getBoundingClientRect:()=>({left:0,top:0}),addEventListener:(k,fn)=>handlers[k]=fn};
const event=(x1,x2)=>({touches:[{clientX:x1,clientY:100},{clientX:x2,clientY:100}],preventDefault(){}});
api.bindControlZoom(dock);
const before=api.state();handlers.touchstart(event(50,150));handlers.touchmove(event(0,200));
assert.equal(api.state().controlZoom,2);assert.equal(css.get('--pc-control-zoom'),'2');assert(classes.has('pc-controls-zoomed'));
assert.equal(api.state().scale,before.scale);assert.equal(api.state().panX,before.panX);assert.equal(api.state().panY,before.panY);
handlers.touchend({touches:[]});handlers.touchstart(event(0,200));handlers.touchmove(event(50,150));handlers.touchend({touches:[]});
assert.equal(api.state().controlZoom,1);assert(!classes.has('pc-controls-zoomed'));assert(!css.has('--pc-control-zoom'));assert.equal(plan.openings.length,2);
assert(source.includes("if((tool==='window'||tool==='door')&&editOpeningAt(p,tool))return;"));
console.log('PASS direct door/window conversion, same opening id/dimensions, review sync, no duplicate, independent keyboard pinch.');

// Magnetic width and centre on horizontal and vertical source jambs.
const gapPlan={walls:[{id:'h',x1:0,y1:0,x2:5,y2:0,height:2.5},{id:'v',x1:5,y1:0,x2:5,y2:4,height:2.5}],elements:[],openings:[{id:'a',wallId:'h',type:'door',t:.42,width:.72,height:2.1,sill:0},{id:'b',wallId:'v',type:'window',t:.56,width:.8,height:1.2,sill:.9}],scanReview:{gaps:[{id:'gh',x1:1.5,y1:0,x2:2.5,y2:0,width:1,state:'pending'},{id:'gv',x1:5,y1:1.6,x2:5,y2:2.6,width:1,state:'pending'}]}};
const untouched=JSON.stringify(gapPlan.walls);
for(const [id,p] of [['a',{x:2.1,y:0}],['b',{x:5,y:2.24}]]){
 const o=gapPlan.openings.find(z=>z.id===id),fit=api.openingGapFit(gapPlan,o,p,[],.45);assert(fit);api.commitOpeningGap(gapPlan,o,fit);assert.equal(o.width,1);assert.equal(o.scanGapId,id==='a'?'gh':'gv');assert(Math.abs(o.t-(id==='a'?.4:.525))<1e-10);
}
assert.equal(JSON.stringify(gapPlan.walls),untouched);assert.equal(gapPlan.openings.length,2);
assert.equal(api.openingGapFit(gapPlan,gapPlan.openings[0],{x:3.5,y:0},[],.45),null);
const extra={id:'extra',wallId:'h',type:'door',t:.43,width:.7,height:2.1,sill:0};
assert.equal(api.openingGapFit(gapPlan,extra,{x:2,y:0},[],.45),null);
gapPlan.scanReview.gaps[0].state='ignored';assert.equal(api.openingGapFit(gapPlan,gapPlan.openings[0],{x:2,y:0},[],.45),null);
console.log('PASS magnetic opening fit, horizontal and vertical jambs, no wall edits or duplicate openings.');

const split={walls:[{id:'one',x1:0,y1:0,x2:2,y2:0,height:2.5},{id:'two',x1:2.9,y1:0,x2:5,y2:0,height:2.5}],openings:[{id:'door',wallId:'one',type:'door',t:.75,width:.78,height:2.1,sill:0}]};
const physical=api.openingPhysicalFit(split,split.openings[0],{x:2.45,y:0},.3);assert(physical&&physical.wall);assert(Math.abs(physical.next.width-.9)<1e-8);
const originalWalls=JSON.stringify(split.walls);api.commitOpeningGap(split,split.openings[0],physical);assert.equal(split.walls.length,3);assert.equal(JSON.stringify(split.walls.slice(0,2)),originalWalls);assert.equal(split.openings[0].wallId,physical.wall.id);assert.equal(split.openings.length,1);
console.log('PASS existing opening moves into a true gap between unchanged wall segments.');

// A real opening can be bridged by thin black window strokes in a raster.
// Detect the ends of the dark wall mass, even without any scan-review gap.
for(const vertical of [false,true]){
 const pw=800,ph=800,ref={width:8,height:8},pixels=new Uint8ClampedArray(pw*ph*4).fill(255);
 for(let y=392;y<=407;y++)for(let x=50;x<750;x++)if(x<360||x>=440||y===399||y===402){const i=((vertical?x:y)*pw+(vertical?y:x))*4;pixels[i]=pixels[i+1]=pixels[i+2]=20;}
 const w={id:'w',x1:vertical?0:-3.5,y1:vertical?-3.5:0,x2:vertical?0:3.5,y2:vertical?3.5:0,thickness:.15,height:2.5};
 const gap=api.rasterJambGap({x:0,y:0},w,pixels,pw,ph,ref);
 assert(gap&&Math.abs(gap.width-.8)<.06);
 const o={id:'window',type:'window',wallId:'w',t:.5,width:1.2,height:1.2,sill:.9},p={walls:[w],openings:[o]};
 const fit=api.explicitJambFit(p,o,w,{x:gap.x1,y:gap.y1},{x:gap.x2,y:gap.y2});
 assert(fit&&Math.abs(fit.next.width-.8)<.06);assert.equal(fit.next.id,'window');
 assert(api.explicitJambFit(p,o,w,vertical?{x:0,y:-.3}:{x:-.3,y:0},vertical?{x:0,y:.3}:{x:.3,y:0}));
}
console.log('PASS original raster jambs and two-point manual fitting on both axes');
