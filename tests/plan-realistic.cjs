const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 // A tiny CanvasTexture test double: actual Three scene, geometry/materials,
 // no hardware WebGL dependency in the normal test suite.
 const ctx2d={fillRect(){},strokeRect(){},beginPath(){},moveTo(){},bezierCurveTo(){},stroke(){}};
 global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx2d})};
 const renderer=await import('../src/modules/plans/plan-realistic.mjs');
 const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{}};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-designer.js'),'utf8'),ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,'window.test3d={enclosures,elementCatalog,realisticData};})();'),ctx);
 const plan=ctx.LQDDModelPreview.create('living'),[room]=ctx.test3d.enclosures(plan.walls);
 plan.elements=[];plan.roomUses[room.key]='livingKitchen';plan.roomNames[room.key]='Salón-cocina';
 const rooms=ctx.LQDDPlanDesigner.identify(plan,[room]);
 const layout=ctx.LQDDPlanDesigner.furnish(plan,rooms,ctx.test3d.elementCatalog,'comfort');
 plan.elements=layout.items.map((o,i)=>({...o,id:'placed'+i}));
 const before=JSON.stringify(plan),data=ctx.test3d.realisticData(plan,room),state=renderer.createSceneGraph(data);
 assert.equal(JSON.stringify(plan),before);assert.equal(data.rooms.length,1);
 for(const type of ['sofa','tv','fridge','sink','hob'])assert(plan.elements.some(o=>o.type===type),type);
 assert(state.walls.length>=4);assert(state.materials.size>8);assert(state.textures.size>=2);
 let count=0;state.world.traverse(o=>{if(!o.isMesh)return;count++;const a=o.geometry.attributes.position.array;assert(a.length>0&&a.every(Number.isFinite));});
 assert(count>12);assert.equal(renderer.updateView(state,{yaw:45,pitch:52,zoom:1,eye:false},390,480).eye,false);
 assert(state.walls.some(w=>w.full.visible)&&state.walls.some(w=>w.cut.visible));
 assert.equal(renderer.updateView(state,{yaw:45,pitch:52,zoom:1,eye:true},390,480).eye,true);
 assert(state.walls.every(w=>w.full.visible));assert(Math.abs(state.camera.position.y-1.58)<1e-6);
 assert.equal(JSON.stringify(plan),before);
 console.log('PASS Three.js scene: read-only geometry, physical materials, mixed furniture, cutaway and eye-height camera.');
})().catch(err=>{console.error(err);process.exit(1)});
