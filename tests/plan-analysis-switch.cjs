const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const S=require('../src/modules/plans/plan-surfaces.js');
const ctx={console,window:null,addEventListener(){},alert(){},URL:{createObjectURL:f=>'blob:'+f.name,revokeObjectURL(){}},LQDDPlanSurfaces:S,LQDDPlanEditor:{resetViewer(){},open(){}}};ctx.window=ctx;vm.createContext(ctx);
const code=fs.readFileSync(require.resolve('../src/modules/plans/controller.js'),'utf8');
vm.runInContext(code,ctx);
const nodes=new Map();
const $=s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',hidden:true,isConnected:true,dataset:{},scrollIntoView(){},replaceChildren(){this.innerHTML=''},querySelector:x=>x==='img'?{decode:async()=>{}}:null,querySelectorAll:()=>[],addEventListener(){}});return nodes.get(s)};
let releaseSlow,calls=[];
const slow=new Promise(resolve=>releaseSlow=resolve);
const a={id:1,projectId:'p',name:'primero.png',size:10,type:'image/png',blob:{name:'primero',type:'image/png',size:10},analysis:{visualVersion:10,extracted:'Cocina 12 m²',pagesRead:1,visual:{doors:2}}};
const b={...a,id:2,name:'segundo.png',blob:{...a.blob,name:'segundo'},analysis:{visualVersion:10,extracted:'Baño 6 m²',pagesRead:1,visual:{doors:9}}};
const state={$,
 cloudUser:{id:'u'},authEpoch:1,selectedProjectId:'p',projectData:{p:{}},activePlanViewer:null,sameAccount:()=>true,isProjectActive:id=>id==='p',esc:String,fmt:String,num:Number,
 ensureFileBlob:async f=>{calls.push(f.id);if(f.id===1)await slow;return f}
};
const api=ctx.LQDDPlansController.createPlansController(state);
(async()=>{
 const taskA=api.analyzePlanFile(a);
 assert.match($('#planAnalysis').innerHTML,/primero.png/);
 const taskB=api.analyzePlanFile(b);
 assert.match($('#planAnalysis').innerHTML,/segundo.png/);assert.doesNotMatch($('#planAnalysis').innerHTML,/primero.png/);
 await taskB;
 assert.equal(state.activePlanViewer.file.id,2);assert.equal($('#planViewerName').textContent,'segundo.png');
 assert.match($('#planAnalysis').innerHTML,/segundo.png/);assert.match($('#planAnalysis').innerHTML,/<b>9<\/b>/);
 releaseSlow();await taskA;
 assert.equal(state.activePlanViewer.file.id,2);assert.match($('#planAnalysis').innerHTML,/segundo.png/);assert.doesNotMatch($('#planAnalysis').innerHTML,/primero.png/);
 assert.deepEqual(calls,[1,2],'analysis and viewer share the same download');
 assert(!code.includes("view.textContent='Abrir plano'"));assert(!code.includes("retry.textContent='Volver a analizar'"));
 console.log('PASS new analysis opens correct original, slow previous download cannot overwrite it, one download per document, redundant buttons removed');
})().catch(err=>{console.error(err);process.exitCode=1});
