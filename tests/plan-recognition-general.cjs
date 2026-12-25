const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../src/modules/plans/plan-pdf-vector.js');
const l=(x1,y1,x2,y2,width)=>({a:{x:x1,y:y1},b:{x:x2,y:y2},width});
const box=(x,y,w,h,t)=>[l(x,y,x+w,y,t),l(x+w,y,x+w,y+h,t),l(x+w,y+h,x,y+h,t),l(x,y+h,x,y,t)];
function fixture(x,y,scale,pen){
 const map=(v,k)=>v*scale+k;
 const walls=[l(0,0,8,0,pen),l(8,0,8,6,pen),l(8,6,0,6,pen),l(0,6,0,0,pen),l(4,0,4,2,pen),l(4,2.9,4,6,pen)];
 const dim=[l(0,-.8,8,-.8,.005),l(0,-1.1,0,-.35,.005),l(8,-1.1,8,-.35,.005),l(-.8,0,-.8,6,.005),l(-1.1,0,-.35,0,.005),l(-1.1,6,-.35,6,.005)];
 const lines=[...walls,...dim].map(o=>l(map(o.a.x,x),map(o.a.y,y),map(o.b.x,x),map(o.b.y,y),o.width*scale));
 const labels=[{text:'8,00 m',x:map(4,x),y:map(-.96,y),height:.15*scale},{text:'6,00 m',x:map(-.96,x),y:map(3,y),height:.15*scale}];
 return {vector:{lines,curves:[],rectangles:[],polygons:[]},labels,ratio:1/scale};
}
for(const [x,y,scale,pen] of [[150,150,50,.035],[380,320,85,.045],[220,180,60,.13]]){
 const f=fixture(x,y,scale,pen),guess=V.dimensionScale(f.vector,f.labels);
 assert(guess&&Math.abs(guess.ratio/f.ratio-1)<.001);assert(!guess.verified);
 const p=V.detect(f.vector,{width:1400,height:1000,ratio:guess.ratio,labels:f.labels},[]);
 assert(p.walls.length>=6,JSON.stringify(p.walls));assert(p.walls.length<=6);
 assert.equal(V.dimensionScale(f.vector,[f.labels[0]]),null);
 assert.equal(V.dimensionScale(f.vector,[f.labels[0],{...f.labels[1],text:'2,00 m'}]),null);
}
const arc=Array.from({length:17},(_,i)=>({x:.9*Math.sin(i*Math.PI/32),y:.9*Math.cos(i*Math.PI/32)}));
const walls=[{x1:0,y1:0,x2:-2,y2:0,thickness:.12},{x1:.9,y1:-2,x2:.9,y2:2,thickness:.12}];
const gaps=V.symbolGaps(walls,{lines:[l(0,0,0,.9,.025)],curves:[arc]});
assert.equal(gaps.length,1);assert.equal(gaps[0].type,'door');
assert.equal(V.symbolGaps(walls,{lines:[],curves:[arc]}).length,0);
const src=fs.readFileSync(require.resolve('../src/modules/plans/controller.js'),'utf8');
assert(src.includes('12/Math.max(canvas.width,canvas.height)'));assert(src.includes('LQDDPlanRecognizePdf?.'));
assert(src.includes('visual.scaleConfirmed=scale.verified===true'));
console.log('PASS distinct page coordinate systems, thin/thick walls, two agreeing dimension marks, no scale fabrication, door arc with leaf, shared recognition');
