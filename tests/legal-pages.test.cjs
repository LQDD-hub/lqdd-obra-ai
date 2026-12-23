const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const home=fs.readFileSync('index.html','utf8');
const sw=fs.readFileSync('sw.js','utf8');
test('Legal: privacy and terms are public and linked from the sign-in screen',()=>{
 const gate=home.slice(home.indexOf('id="authGate"'),home.indexOf('class="app-shell"'));
 for(const file of ['privacidad.html','condiciones.html']){
  const page=fs.readFileSync(file,'utf8');
  assert.ok(gate.includes('href="'+file+'"'));
  assert.doesNotMatch(page,/<script\b|id="authGate"|class="app-shell"/i);
  assert.match(page,/<main class="legal-doc">/);
  assert.match(page,/href="\.\/"/);
  assert.match(page,/href="mailto:cerniet@gmail\.com"/);
  assert.ok(sw.includes("'./"+file+"'"));
 }
});
test('Legal: new cache and shared stylesheet match app cache version and preserve auth controls',()=>{
 assert.match(sw,/lqdd-obra-ai-v208-reset-measurement-voice/);
 assert.ok(sw.includes("'./legal.css?v=1'"));
 for(const file of ['index.html','privacidad.html','condiciones.html'])assert.ok(fs.readFileSync(file,'utf8').includes('legal.css?v=1'));
 for(const id of ['authGoogle','authEmail','authPassword','authSubmit','authMode','authRecover'])assert.ok(home.includes('id="'+id+'"'));
 assert.match(home,/app\.js\?v=208/);
});
