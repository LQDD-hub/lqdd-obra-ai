const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../src/modules/plans/controller.js'),'utf8').replace('return {renderPlans,classifyPlanText,','return {originalNames,renderPlans,classifyPlanText,');
let d={measurements:[],openings:[]},projectData={p:d},nav=[],alerts=[],persistOk=true,serial=0,form=null;
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:''});return nodes.get(id)};
const $=id=>id==='#planReviewForm'?form:node(id);
const ctx={console,window:{addEventListener(){}},alert:x=>alerts.push(x)};vm.createContext(ctx);vm.runInContext(source,ctx);
const controller=ctx.LQDDPlansController.createPlansController({$,projectData,selectedProjectId:'p',cloudUser:{id:'u'},authEpoch:1,sameAccount:(u,e)=>u==='u'&&e===1,isProjectActive:id=>id==='p',num:v=>Number(v)||0,fmt:v=>String(v),esc:v=>String(v),uid:()=>String(++serial),persistData:()=>persistOk,openSection:(section,id)=>nav.push([section,id])});
const file={projectId:'p',id:10,cloudId:'file-a',name:'casa.pdf',size:1200},analysis={extracted:'Salón 10 m2',pagesRead:1,visual:{doors:2,windows:4}},key=JSON.stringify(['cloud:file-a',1]);
controller.originalNames.set(JSON.stringify(['p','casa.pdf']),1);
function build(html){
 const checks=[],inputs={},events={};
 for(const match of html.matchAll(/<input\b([^>]+)>/g)){
  const attrs=match[1],name=attrs.match(/name="([^"]+)"/)?.[1],value=attrs.match(/value="([^"]*)"/)?.[1]||'';
  if(!name)continue;const checkbox=/type="checkbox"/.test(attrs);
  if(checkbox){const label=name==='openingSelected'?(value==='0'?'Puertas':'Ventanas'):'Salón';checks.push({name,value,checked:/\bchecked\b/.test(attrs),closest:()=>({querySelector:()=>({textContent:label})})})}
  else inputs[name]={name,value};
 }
 return {id:'planReviewForm',checks,inputs,events,elements:{namedItem:n=>inputs[n]},
 querySelectorAll:sel=>checks.filter(c=>sel.includes('name="'+c.name+'"')),
 querySelector:sel=>checks.find(c=>sel.includes('name="'+c.name+'"')&&sel.includes('value="'+c.value+'"'))||null,
 addEventListener:(type,fn)=>events[type]=fn};
}
Object.defineProperty(node('#planAnalysis'),'innerHTML',{set(html){this.html=html;form=build(html)},get(){return this.html}});
function render(f=file,page=1,a=analysis){controller.renderPlanAnalysis(f.name,a,f,page);return form}
function qty(f,index,n){const input=f.inputs['openingQty_'+index];input.value=String(n);f.events.input({target:input})}
function submit(f,send=false){controller.submitPlanReview(f,d,{get:n=>f.inputs[n]?.value},send)}
let f=render();assert.equal(f.inputs.openingQty_1.value,'4');
assert(node('#planAnalysis').html.includes('Guardar revisión'));assert(node('#planAnalysis').html.includes('Enviar a Mediciones'));
qty(f,1,6);f.inputs.roomArea_0.value='12';assert.equal(node('#planWindowSummary').innerHTML,'<b>6</b> ventanas revisadas');
submit(f);assert.equal(d.planReviews[key].openings.Ventanas.quantity,6);assert.equal(d.planReviews[key].rooms['salón'].area,12);assert.equal(nav.length,0);assert.equal(d.openings.length,0);assert.equal(d.measurements.length,0);
f=render(file,1,{...analysis,visual:{doors:2,windows:3}});assert.equal(f.inputs.openingQty_1.value,'6');assert.equal(f.inputs.roomArea_0.value,'12');assert.equal(f.checks.find(c=>c.name==='openingSelected'&&c.value==='1').checked,true);
assert.equal(node('#planWindowUnitCount').textContent,6);submit(f,true);assert.equal(d.openings.length,1);assert.equal(d.openings[0].quantity,6);assert.equal(nav.length,1);const id=d.openings[0].id;
f=render();qty(f,1,7);submit(f,true);assert.equal(d.openings.length,1);assert.equal(d.openings[0].quantity,7);assert.equal(d.openings[0].id,id);assert.equal(d.measurements.length,1);
f=render();qty(f,1,0);submit(f,true);assert.equal(d.openings.length,0);
f=render();assert.equal(f.inputs.openingQty_1.value,'0');assert.equal(node('#planWindowSummary').innerHTML,'<b>0</b> ventanas revisadas');
assert.equal(render(file,2).inputs.openingQty_1.value,'4');assert.equal(render({...file,id:11,cloudId:'file-b'},1).inputs.openingQty_1.value,'4');
f=render();qty(f,1,9);persistOk=false;submit(f);assert.equal(d.planReviews[key].openings.Ventanas.quantity,0);persistOk=true;
const legacy={...file,id:12,cloudId:'legacy',name:'viejo.pdf'};controller.originalNames.set(JSON.stringify(['p',legacy.name]),1);
d.openings.push({id:'old4',sourcePlan:'viejo.pdf · Página 1',name:'Ventanas · Recuento revisado',quantity:4,reviewed:true},{id:'old6',sourcePlan:'viejo.pdf · Página 1',name:'Ventanas · Recuento revisado',quantity:6,reviewed:true});
f=render(legacy);assert.equal(f.inputs.openingQty_1.value,'6');qty(f,1,8);submit(f,true);assert.equal(d.openings.length,1);assert.equal(d.openings[0].id,'old6');assert.equal(d.openings[0].quantity,8);
console.log('PASS review save without navigation, reopening/re-analysis, separate send, idempotent updates, zero count, page/file isolation, rollback, legacy recovery.');
