const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const I=require('../src/modules/plans/plan-import.js');
const tokens=require('./fixtures/chale-plan-text.json');
const printed=I.printedScale(tokens,{transform:[1,0,0,-1,0,0]});
assert.equal(printed.denominator,50);
const ruler=I.scaleCandidates(tokens).find(c=>c.meters===3&&c.metricUnit);
assert(ruler);assert(Math.abs(ruler.ratio/printed.ratio-1)<.001);
// Synthetic ruler matching coordinates from the PDF; require a visible bar, not just numbers.
const w=1200,h=840,pixels=new Uint8ClampedArray(w*h*4).fill(255);
for(let x=Math.round(ruler.x1);x<=Math.round(ruler.x2);x++)for(let y=Math.round(ruler.y-22);y<=Math.round(ruler.y-8);y++){let j=4*(y*w+x);pixels[j]=pixels[j+1]=pixels[j+2]=25}
assert.equal(I.graphicalScale(tokens,new Uint8ClampedArray(w*h*4).fill(255),w,h),null);
const g=I.graphicalScale(tokens,pixels,w,h);assert(g?.metricUnit);
assert.equal(I.resolvePdfScale(printed,g).verified,true);
assert.equal(I.resolvePdfScale(printed,{...g,ratio:g.ratio*1.1}).verified,undefined);
assert.equal(I.resolvePdfScale(printed,null).verified,undefined);
assert.equal(I.resolvePdfScale(null,g).verified,undefined);
assert.equal(I.resolvePdfScale(printed,{...g,metricUnit:false}).verified,undefined);
const panel={innerHTML:''},root={querySelector:s=>s==='[data-pc-panel="review"]'?panel:null};
const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{}};
ctx.window=ctx;ctx.LQDDPlanImport=I;vm.createContext(ctx);
const src=fs.readFileSync(path.join(__dirname,'../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,'window.testReview=(target,plan)=>{root=target;current=plan;renderScanReview()};window.testScale={applyWrittenPlanScale,calibrated,enclosures,planMeasurements,pdfInteriorSides,normalizeOpenings};})();');
vm.runInContext(src,ctx);
const plan={id:'fixture',walls:[],openings:[],background:{scaleConfirmed:false,graphicalScale:true,scaleDenominator:50},scanReview:{pending:true,scanned:true,gaps:[]}};
ctx.testReview(root,plan);
assert.match(panel.innerHTML,/data-pc-confirm-scale>Usar escala detectada · 1:50/);
assert.match(panel.innerHTML,/data-pc-calibrate>Calibrar con una cota/);
assert.match(panel.innerHTML,/data-pc-scan-review disabled>Confirmar revisión/);
plan.background.scaleConfirmed=true;plan.background.graphicalScale=false;plan.background.scaleSource='Escala 1:50 comprobada con regla gráfica';
ctx.testReview(root,plan);assert(!panel.innerHTML.includes('data-pc-calibrate'));assert(!panel.innerHTML.includes('data-pc-confirm-scale'));assert.match(panel.innerHTML,/data-pc-scan-review >Confirmar revisión/);
console.log('PASS automatic scale only when paper and metric graphic agree, provisional review has direct actions, confirmed review hides redundant calibration.');
plan.background.scaleConfirmed=false;plan.background.graphicalScale=false;ctx.testReview(root,plan);
assert.match(panel.innerHTML,/data-pc-calibrate-wall>Calibrar con un muro/);
assert.match(panel.innerHTML,/Calibración por dos puntos/);
assert(src.includes("if(tool==='calibrate-wall')return calibrateWall(p)"));
assert(src.includes("return calibrateDistance(distance,'Longitud real del muro elegido"));
console.log('PASS simpler calibration: wall tap is offered, two-point fallback retained.');

// Regression: the reported 8.21 x 6.16 metre copy, with global original
// dimensions and a written thickness. No fixture name is used by the algorithm.
const rows=[{text:'Chalet de prueba: 12,00 x 9,00 m (cotas entre ejes)'},{text:'Muros y tabiques: 0,15 m; altura 2,50 m'}];
const makeWall=(id,x1,y1,x2,y2)=>({id,x1,y1,x2,y2,kind:'wall',height:2.5,thickness:.10});
const copy={id:'copy',walls:[makeWall('a',0,0,8.21,0),makeWall('b',8.21,0,8.21,6.16),makeWall('c',8.21,6.16,0,6.16),makeWall('d',0,6.16,0,0)],openings:[{id:'door',type:'door',wallId:'a',t:.5,width:.56,height:2.1},{id:'window',type:'window',wallId:'c',t:.5,width:.82,height:1.2}],elements:[],background:{width:10,height:9,scaleConfirmed:false},sourceRoomLabels:[]};
assert.equal(I.writtenThickness(rows),.15);
assert.equal(I.writtenThickness([{text:'Muros: 15 cm; tabiques: 10 cm'}]),null);
assert.equal(I.declaredAxes([{text:'Dormitorio 4 x 3 m'}]),null);
assert.equal(I.axesScale([{text:'12 x 8 m (cotas entre ejes)'}],copy.walls),null);
const ids=ctx.testScale.enclosures(copy.walls).map(r=>r.key);
assert.equal(ctx.testScale.planMeasurements(copy).length,0);
ctx.testScale.applyWrittenPlanScale(copy,{labels:rows,scaleConfirmed:false});
assert(ctx.testScale.calibrated(copy));
assert.equal((copy.walls[0].x2-copy.walls[0].x1).toFixed(2),'12.00');
assert.equal((copy.walls[1].y2-copy.walls[1].y1).toFixed(2),'9.00');
assert(copy.walls.every(w=>w.thickness===.15));
assert.deepEqual(ctx.testScale.enclosures(copy.walls).map(r=>r.key),ids);
assert.deepEqual(copy.openings.map(o=>[o.id,o.type,o.wallId,o.t]),[['door','door','a',.5],['window','window','c',.5]]);
assert.equal(ctx.testScale.pdfInteriorSides({inner:{points:[{x:0,y:0},{x:2,y:0},{x:5,y:0},{x:5,y:3},{x:2,y:3},{x:0,y:3}]}}),'5,00 / 3,00 / 5,00 / 3,00');
assert.equal(ctx.testScale.pdfInteriorSides({inner:{points:[{x:2,y:0},{x:5,y:0},{x:5,y:3},{x:0,y:3},{x:0,y:0}]}}),'3,00 / 5,00 / 3,00 / 5,00');
console.log('PASS written global scale, horizontal/vertical agreement, declared thickness, unchanged opening identity and collinear side presentation.');
