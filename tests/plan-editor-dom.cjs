// Scope-aware DOM fixture: reproduce the JS failure caused by moving the 3D canvas
// into an unattached drawer and then querying the former parent.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
class Node{
 constructor(selector=''){this.selector=selector;this.children=[];this.parent=null;this.id=selector[0]==='#'?selector.slice(1):'';this.html='';this.textContent=selector;this.attributes={};this.dataset={};this.classList={contains:()=>false};}
 append(...nodes){for(const node of nodes){assert(node,'Missing DOM node');node.remove();node.parent=this;this.children.push(node)}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null}}
 before(n){const p=this.parent;assert(p);n.remove();p.children.splice(p.children.indexOf(this),0,n);n.parent=p}
 querySelector(s){for(const n of this.children){if(n.selector===s)return n;const child=n.querySelector(s);if(child)return child}return null}
 querySelectorAll(s){return this.children.flatMap(n=>[...(n.selector===s?[n]:[]),...n.querySelectorAll(s)])}
 matches(s){return s.split(',').includes(this.selector)}
 closest(s){return s==='label'?this.parent:null}
 setAttribute(k,v){this.attributes[k]=v}
 insertAdjacentHTML(where,html){this.html+=html}
 set innerHTML(html){this.html=html;for(const m of html.matchAll(/<section data-pc-panel="([^"]+)"/g))this.append(new Node('[data-pc-panel="'+m[1]+'"]'))}
 get innerHTML(){return this.html}
}
const root=new Node('#planCreatorMount'),workspace=new Node('.pc-mobile-workspace');root.append(workspace);
const add=(parent,s)=>{const n=new Node(s);parent.append(n);return n};
const dock=add(workspace,'.pc-tool-dock'),head=add(workspace,'.pc-plan-head');
for(const s of ['[data-pc-undo]','[data-pc-redo]','[data-pc-fit]','[data-pc-zoom="in"]','[data-pc-zoom="out"]','[data-pc-tool="pan"]','[data-pc-full]'])add(dock,s);
for(const s of ['label[for="pcElementSelect"]','#pcElementSelect','.pc-pick-bar','.pc-precision-tools','.pc-session-tools','.pc-catalog-bar','#pcDoorQuick','#pcInspector','#pcObjectQuick','#pcWallQuick','#pcGroupQuick','[data-pc-group-old]','.pc-underlay','.pc-background-quick','details.pc-settings','.plan-creator-actions','.pc-measure-actions','.pc-piece-measure','.pc-room-settings','.pc-copy-actions','#pcCanvas'])add(workspace,s);
add(add(workspace,'.pc-template-strip'),'.pc-template-strip>div');
const model=add(workspace,'#pcModelPanel'),cutawayLabel=add(model,'label');add(cutawayLabel,'#pcModelCutaway');const canvas=add(model,'#pcModelCanvas');
const context={console,document:{createElement:()=>new Node(),addEventListener(){}},addEventListener(){},MutationObserver:class{}};
context.window=context;vm.createContext(context);
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,'../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,'window.testOrganize=(target)=>{root=target;current=fresh();organizeWorkspace()};})();');
vm.runInContext(source,context);context.testOrganize(root);
assert.equal(root.querySelector('#pcModelCanvas'),canvas);
assert.equal(root.querySelector('#pcModelCutaway'),null);
assert(canvas.html.includes('data-pc-model-mode="top"'));
assert(canvas.html.includes('id="pcModelRoom"'));
assert(canvas.html.includes('data-pc-model-mode="realistic"'));
assert(canvas.html.includes('id="pcRealisticCanvas"'));
assert(canvas.html.includes('Vista humana · 1,58 m'));
assert(canvas.html.includes('id="pcEyeWalk" hidden'));
for(const direction of ['left','forward','back','right'])assert(canvas.html.includes('data-pc-walk="'+direction+'"'));
assert(dock.html.includes('data-pc-drawer="model"'));
assert.equal(root.querySelector('[data-pc-undo]').textContent,'↶');
assert.equal(root.querySelector('[data-pc-full]').textContent,'⛶');
assert.equal(root.querySelector('.pc-underlay').parent.className,'pc-settings pc-advanced-settings');
assert.equal(root.querySelector('.pc-piece-measure').parent.selector,'.pc-measure-actions');
assert.equal(root.querySelector('.plan-creator-actions').parent.selector,'[data-pc-panel="more"]');
assert.equal(root.querySelector('.pc-background-quick').parent,workspace);
assert(source.includes('backgroundPanel()+backgroundQuickBar()'));
assert(source.includes('aria-label="Opacidad del plano original"'));
assert(source.includes('Solo original'));
assert(source.includes('c.globalAlpha=backgroundOpacity(ref)'));
console.log('PASS editor organization: moved canvas correctly queried in detached drawer; compact toolbar and background controls preserved.');

// Files are managed on the main plans screen, not duplicated in the editor.
// Legacy photos remain accessible only when they exist.
assert(!source.includes('<h4>Planos editables guardados</h4>'));
assert(!source.includes('Dibujar por voz</summary>'));
assert(!source.includes('data-pc-save>Guardar plano'));
assert(source.includes('Fotografías adjuntas'));
assert(source.includes('data-pc-check-room='));
assert(source.includes('Plano y exportación'));
assert(!source.includes('>Calcar muro</button>'));
assert(!source.includes('>Revisar detección</button>'));
assert(source.includes('>Ajustes avanzados</summary>'));
console.log('PASS simplified editor menu and actionable room diagnostics.');
