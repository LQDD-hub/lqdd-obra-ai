const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const canvas={getBoundingClientRect:()=>({left:0,top:0,width:600,height:500}),setPointerCapture(){}};
const nodes=new Map();
const root={querySelector:s=>s==='#pcCanvas'?canvas:nodes.get(s)||null,querySelectorAll:()=>[]};
for(const id of ['#pcPickFilter','.plan-creator-stage-hint','#pcStatus'])nodes.set(id,{style:{}});
let allowDelete=true,confirmations=0;
const ctx={console,confirm:()=>{confirmations++;return allowDelete},document:{addEventListener(){}},addEventListener(){},MutationObserver:class{},testRoot:root};ctx.window=ctx;vm.createContext(ctx);
let source=fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8');
source=source.replace(/\}\)\(\);\s*$/,`draw=()=>{};render=()=>{};renderSelection=()=>{};closeEditorDrawer=()=>{};renderScanReview=()=>{};
window.T={unresolvedDoorArcs,paintUnmatchedDoorArcs,set:(p,mode='select',filter='all')=>{root=window.testRoot;current=p;tool=mode;pickFilter=filter;scale=64;panX=panY=0;selected=null;drag=null;toolTap=null;undoStack=[];redoStack=[];pinch=null;},onDown,onMove,onUp,pickPiece,toggleDrawingTool,assignFullGroup,groupContents,moveGroupContents,editableBackgroundOpacity,historyStep,get:()=>({tool,pickFilter,selected,drag,undoStack,plan:current})};})();`);
vm.runInContext(source,ctx);const T=ctx.T;
const walls=[{id:'a',x1:-3,y1:-2,x2:3,y2:-2},{id:'b',x1:3,y1:-2,x2:3,y2:2},{id:'c',x1:3,y1:2,x2:-3,y2:2},{id:'d',x1:-3,y1:2,x2:-3,y2:-2}].map(w=>({...w,kind:'wall',height:2.5,thickness:.15}));
const make=()=>{const p={walls:JSON.parse(JSON.stringify(walls)),openings:[{id:'door',type:'door',wallId:'b',t:.35,width:.82,height:2.1,sill:0,swingAngle:90},{id:'window',type:'window',wallId:'a',t:.5,width:1,height:1.2,sill:.9}],elements:[{id:'bed',type:'bed',x:-1.6,y:0,width:1.5,depth:2,height:.55,angle:0}],layers:{objects:true}};T.assignFullGroup(p,'g');return p};
const event=(x,y,type='pointerdown',pointerType='touch')=>({type,pointerType,pointerId:1,isPrimary:true,button:0,currentTarget:canvas,clientX:300+x*64,clientY:250+y*64});
function gesture(x,y,dx,dy,pointerType='touch'){T.onDown(event(x,y,'pointerdown',pointerType));T.onMove(event(x+dx,y+dy,'pointermove',pointerType));T.onUp(event(x+dx,y+dy,'pointerup',pointerType))}
for(const mode of ['select','door'])for(const pointerType of ['touch','mouse']){
 const p=make(),before=JSON.stringify([p.walls,p.elements,p.openings[1]]);T.set(p,mode);
 assert.equal(T.pickPiece({x:3,y:-.6}).id,'door');
 gesture(3,-.6,0,.8,pointerType);assert.equal(p.openings[0].t,.55);assert.equal(p.openings[0].width,.82);
 gesture(3,.2,0,-.8,pointerType);assert(Math.abs(p.openings[0].t-.35)<1e-8);
 assert.equal(JSON.stringify([p.walls,p.elements,p.openings[1]]),before);assert.equal(T.get().undoStack.length,2);
 assert.equal(p.fullGroupId,'g');assert.equal(T.get().tool,mode);
}
for(const mode of ['select','window']){
 const p=make(),before=JSON.stringify([p.walls,p.elements,p.openings[0]]);T.set(p,mode);
 gesture(0,-2,.6,0);assert(Math.abs(p.openings[1].t-.6)<1e-8);assert.equal(p.openings[1].width,1);
 assert.equal(JSON.stringify([p.walls,p.elements,p.openings[0]]),before);
}
// An explicit group mode still moves the complete plan, including furniture.
const p=make();T.set(p,'select','groups');assert.equal(T.pickPiece({x:0,y:0}).kind,'group');
gesture(0,0,.5,.5);assert.equal(p.walls[0].x1,-2.5);assert.equal(p.elements[0].x,-1.1);assert(Math.abs(p.openings[0].t-.35)<1e-8);
T.toggleDrawingTool('select');assert.equal(T.get().pickFilter,'all');
gesture(3.5,-.1,0,.4);assert(Math.abs(p.openings[0].t-.45)<1e-8);assert.equal(p.walls[0].x1,-2.5);
// No duplicate when tapping an existing opening in the creation tool.
const q=make();T.set(q,'door');T.onDown(event(3,-.6));T.onUp(event(3,-.6,'pointerup'));assert.equal(q.openings.length,2);assert.equal(T.get().selected.id,'door');
// Direct hit on grouped furniture in ordinary Move mode, without moving walls.
T.set(q);const unchanged=JSON.stringify(q.walls);gesture(-1.6,0,.4,0);assert(Math.abs(q.elements[0].x+1.2)<1e-8);assert.equal(JSON.stringify(q.walls),unchanged);
console.log('PASS grouped plan: individual door/window dragging, both directions, touch/mouse, preserved furniture/walls, explicit full group, tap and undo snapshots.');

// Erase one visible piece at a time even when the last selection was a complete group.
// Keep the original file and its configured opacity; the eraser hides only its display.
for(const grouped of [false,true])for(const pointerType of ['touch','mouse']){
 const p=make();if(!grouped){delete p.fullGroupId;for(const w of p.walls)delete w.groupId;for(const o of p.elements)delete o.groupId}
 p.background={id:'original',opacity:.78,width:8,height:6};
 const before=JSON.stringify(p),other=JSON.stringify([p.elements,p.openings,p.background]);
 T.set(p,'select',grouped?'groups':'all');
 T.toggleDrawingTool('delete');assert.equal(T.get().tool,'delete');assert.equal(T.get().pickFilter,'all');
 assert.equal(T.editableBackgroundOpacity(p.background),0);
 const confirmBefore=confirmations;
 gesture(0,0,0,0,pointerType);assert.equal(p.walls.length,4);assert.equal(confirmations,confirmBefore);
 gesture(0,2,0,0,pointerType);assert.equal(p.walls.length,3);assert(!p.walls.some(w=>w.id==='c'));assert.equal(confirmations,confirmBefore);
 gesture(-3,0,0,0,pointerType);assert.equal(p.walls.length,2);assert(!p.walls.some(w=>w.id==='d'));assert.equal(T.get().tool,'delete');
 assert.equal(JSON.stringify([p.elements,p.openings,p.background]),other);
 assert.equal(T.get().undoStack.length,2);
 T.historyStep();T.historyStep();assert.equal(JSON.stringify(T.get().plan),before);
 T.toggleDrawingTool('delete');assert.equal(T.get().tool,'select');assert.equal(T.editableBackgroundOpacity(T.get().plan.background),.78);
}
// Wall with a hosted opening still asks confirmation and leaves other pieces untouched.
const hosted=make();T.set(hosted);T.toggleDrawingTool('delete');const beforeHosted=JSON.stringify(hosted);
allowDelete=false;gesture(3,1.4,0,0);assert.equal(JSON.stringify(hosted),beforeHosted);assert.equal(T.get().undoStack.length,0);
allowDelete=true;gesture(3,1.4,0,0);assert.equal(hosted.walls.length,3);assert(!hosted.openings.some(o=>o.id==='door'));assert(hosted.openings.some(o=>o.id==='window'));assert.equal(hosted.elements.length,1);
// An opening itself can be erased without removing its host.
const hole=make();T.set(hole);T.toggleDrawingTool('delete');gesture(3,-.6,0,0);assert.equal(hole.walls.length,4);assert.equal(hole.openings.length,1);assert.equal(hole.openings[0].id,'window');
console.log('PASS individual tracked deletion, grouped/ungrouped, touch/mouse, persistent eraser, original opacity restoration, hosted openings and undo.');
// Select a piece first, then press Borrar: immediate removal and latched mode.
for(const [x,y,kind,id] of [[0,2,'wall','c'],[3,-.6,'opening','door'],[-1.6,0,'element','bed']]){
 const p=make();delete p.fullGroupId;for(const w of p.walls)delete w.groupId;for(const o of p.elements)delete o.groupId;
 T.set(p);gesture(x,y,0,0);assert.equal(T.get().selected.kind,kind);assert.equal(T.get().selected.id,id);
 T.toggleDrawingTool('delete');const list=kind==='wall'?p.walls:kind==='opening'?p.openings:p.elements;
 assert(!list.some(o=>o.id===id));assert.equal(T.get().tool,'delete');assert.equal(T.get().undoStack.length,1);
}
const full=make();T.set(full,'select','groups');gesture(0,0,0,0);assert.equal(T.get().selected.kind,'group');
T.toggleDrawingTool('delete');assert.equal(full.walls.length,4);gesture(0,2,0,0);assert.equal(full.walls.length,3);
// The shared touch dispatcher must not throw for any non-opening tool.
for(const mode of ['wall','partition','trace','template','element','delete','addpoint','calibrate','calibrate-wall','jamb-fit']){
 const p=make(),old=JSON.stringify(p);T.set(p,mode);
 T.onDown(event(0,0));T.onUp(event(0,0,'pointercancel'));assert.equal(JSON.stringify(p),old,mode);
}
console.log('PASS select-then-erase, no implicit group destruction, shared touch dispatcher safe across drawing tools.');
// Scanned plans may have short, opening-width support segments between walls.
// They must allow drag into either adjacent segment, without modifying walls.
for(const type of ['door','window'])for(const vertical of [false,true]){
 const point=(a,b)=>vertical?{x:b,y:a}:{x:a,y:b},segment=(id,a,b)=>({id,x1:point(a,0).x,y1:point(a,0).y,x2:point(b,0).x,y2:point(b,0).y,kind:'wall',height:2.5,thickness:.15});
 const p={walls:[segment('left',-3,-.41),segment('support',-.41,.41),segment('right',3,.41)],openings:[{id:'slot',type,wallId:'support',t:.5,width:.82,height:type==='door'?2.1:1,sill:type==='door'?0:.9,right:false,outside:false,swingAngle:90,scanGapId:'detected'}],elements:[],background:{id:'original',opacity:.78},scanReview:{pending:false,gaps:[{id:'detected',state:'accepted',width:.82,x1:point(-.41,0).x,y1:point(-.41,0).y,x2:point(.41,0).x,y2:point(.41,0).y}]}};
 T.assignFullGroup(p,'scan');const before=JSON.stringify([p.walls,p.elements,p.background,p.scanReview]);
 // Mover must work even after filtering individual walls.
 T.set(p,'select','walls');T.toggleDrawingTool('select');assert.equal(T.get().pickFilter,'all');
 const orig=p.openings[0];gesture(0,0,point(1.4,0).x,point(1.4,0).y);
 assert.equal(orig.wallId,'right');assert(Math.abs(orig.t-(3-1.4)/(3-.41))<.005);assert.equal(orig.width,.82);
 if(type==='door'){assert.equal(orig.right,true);assert.equal(orig.outside,true)}
 gesture(point(1.4,0).x,point(1.4,0).y,point(-2.8,0).x,point(-2.8,0).y);
 assert.equal(orig.wallId,'left');assert.equal(orig.width,.82);
 if(type==='door'){assert.equal(orig.right,false);assert.equal(orig.outside,false)}
 assert.equal(JSON.stringify([p.walls,p.elements,p.background,p.scanReview]),before);
 assert.equal(T.get().undoStack.length,2);
}
// An accepted source gap must not magnetically drag the opening back in Move mode.
const sourcePlan=make();sourcePlan.scanReview={pending:false,gaps:[{id:'g1',state:'accepted',width:.82,x1:3,y1:-1.01,x2:3,y2:-.19}]};sourcePlan.openings[0].scanGapId='g1';
T.set(sourcePlan,'select');gesture(3,-.6,0,.2);assert(Math.abs(sourcePlan.openings[0].t-.4)<1e-8);assert.equal(sourcePlan.openings[0].width,.82);
// Retain an existing selected opening on pressing Mover; no duplicate.
T.set(sourcePlan,'door');gesture(3,-.4,0,0);assert.equal(T.get().selected.id,'door');T.toggleDrawingTool('select');assert.equal(T.get().selected.id,'door');
console.log('PASS imported support segments, both axes, reversed wall orientation, fixed opening size, manual move independent of source snap and selection retained.');
// Pending recognition overlay must not intercept a direct hit on an actual installed opening.
const pendingPlan=make();pendingPlan.scanReview={pending:true,gaps:[{id:'pending',state:'pending',width:.82,x1:3,y1:-1.01,x2:3,y2:-.19}]};
T.set(pendingPlan);gesture(3,-.6,0,.4);assert(Math.abs(pendingPlan.openings[0].t-.45)<1e-8);
assert.equal(pendingPlan.scanReview.gaps[0].state,'pending');
console.log('PASS pending scan overlay does not swallow a real opening drag.');

// Imported question marks follow the actual geometry, not stale scan metadata.
{
 const p=make(),o=p.openings[0];o.t=.5;o.width=.82;
 const a={x:3,y:-.41,radius:.82,leaf:true},b={x:3,y:1.55,radius:.82,leaf:true};
 p.scanReview={pending:true,gaps:[],unmatchedDoorArcs:[a,b]};
 const count=()=>T.unresolvedDoorArcs(p).length;
 assert.equal(count(),1);assert.equal(T.unresolvedDoorArcs(p)[0],b);
 const marks=[];const paint={save(){},restore(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(t){marks.push(t)}};
 T.paintUnmatchedDoorArcs(paint,p,q=>q);assert.deepEqual(marks,['?']);
 // Moving away and deleting restore the suggestion; opposite hinge and
 // small face offsets still match, a different nearby piece cannot mask it.
 o.t=.15;assert.equal(count(),2);
 o.t=.5;a.x=3.12;a.y=.41;assert.equal(count(),1);
 o.width=.45;assert.equal(count(),2);o.width=.82;
 o.type='window';assert.equal(count(),1);
 p.openings.shift();assert.equal(count(),2);
 p.openings.unshift(o);assert.equal(count(),1);
 assert.equal(p.scanReview.unmatchedDoorArcs.length,2);
 console.log('PASS resolved PDF arc markers hide on real manual opening, persist source for undo/move/delete, keep unrelated warnings.');
}
