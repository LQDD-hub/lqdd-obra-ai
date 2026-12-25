const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../app.js'),'utf8');
const code=source.slice(source.indexOf('function setSidebarOpen('),source.indexOf("$('.brand')?.addEventListener"));
let isOpen=false;const inside={},menu={},outside={},routes=[];
const sidebar={classList:{contains:()=>isOpen,toggle:(key,on)=>{isOpen=on}},contains:n=>n===inside};
const attrs={};const button={contains:n=>n===menu,setAttribute:(k,v)=>attrs[k]=v,addEventListener:(type,fn)=>routes.push(fn)};
let capture;const ctx={sidebar,$:()=>button,document:{addEventListener:(type,fn,phase)=>{assert.equal(type,'click');assert.equal(phase,true);capture=fn}}};
vm.createContext(ctx);vm.runInContext(code,ctx);
function event(target){const result={target,prevented:false,stopped:false,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}};capture(result);return result}
routes[0]();assert(isOpen);assert.equal(attrs['aria-expanded'],'true');
assert(!event(inside).stopped&&isOpen);assert(!event(menu).stopped&&isOpen);
const e=event(outside);assert(e.stopped&&e.prevented&&!isOpen);assert.equal(attrs['aria-expanded'],'false');
assert(!event(outside).stopped);routes[0]();routes[0]();assert(!isOpen);
console.log('PASS menú lateral: tocar fuera cierra sin navegación; toque interior y botón funcionan; segundo toque no se bloquea.');
