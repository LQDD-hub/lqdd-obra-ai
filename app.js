const navItems = document.querySelectorAll('[data-view]');
const crumb = document.getElementById('crumb');
const pageTitle = document.getElementById('pageTitle');
const sidebar = document.getElementById('sidebar');
const titles = {inicio:['Inicio','Tu obra, bajo control.'],planos:['Planos','Planos y documentos'],mediciones:['Mediciones','Mediciones de obra'],materiales:['Materiales','Cálculo de materiales'],presupuestos:['Presupuestos','Presupuestos de obra']};
navItems.forEach(item=>item.addEventListener('click',()=>{
 const view=item.dataset.view;if(!titles[view])return;
 document.querySelectorAll('.nav-item').forEach(button=>button.classList.toggle('active',button.dataset.view===view));
 crumb.textContent=titles[view][0];pageTitle.textContent=titles[view][1];
 const messages={inicio:'Planos, mediciones y materiales organizados en un solo lugar.',planos:'Aquí prepararemos la carga y organización de planos PDF e imágenes.',mediciones:'Aquí construiremos las mediciones por partidas, unidades y dimensiones.',materiales:'Aquí calcularemos cantidades de materiales a partir de mediciones revisadas.',presupuestos:'Aquí prepararemos partidas, precios y resúmenes de presupuesto.'};
 document.querySelector('.subheading').textContent=messages[view];sidebar.classList.remove('open');
}));
document.getElementById('menuButton').addEventListener('click',()=>sidebar.classList.toggle('open'));
const dialog=document.getElementById('projectDialog');const form=document.getElementById('projectForm');
document.getElementById('newProject').addEventListener('click',()=>dialog.showModal());
document.getElementById('cancelProject').addEventListener('click',()=>dialog.close());
let projects=[];try{projects=JSON.parse(localStorage.getItem('lqdd-projects')||'[]')}catch{projects=[]}
function renderProjects(){document.getElementById('projectCount').textContent=projects.length}
form.addEventListener('submit',event=>{event.preventDefault();const name=document.getElementById('projectName').value.trim();const location=document.getElementById('projectLocation').value.trim();if(!name)return;projects.push({name,location,createdAt:new Date().toISOString()});try{localStorage.setItem('lqdd-projects',JSON.stringify(projects))}catch{}renderProjects();form.reset();dialog.close();document.querySelector('.subheading').textContent='Proyecto creado en este dispositivo. La sincronización en la nube se añadirá más adelante.'});
renderProjects();
let installPrompt=null;const installButton=document.getElementById('installButton');
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;installButton.hidden=false});
installButton.addEventListener('click',async()=>{if(!installPrompt){alert('En Chrome, abre el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio».');return}installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;installButton.hidden=true});
window.addEventListener('appinstalled',()=>{installButton.hidden=true;installPrompt=null});
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(error=>console.info('Service worker no disponible',error)))}


// Evita el menú contextual y la copia de contenido estático de la interfaz.
// Los campos editables mantienen su comportamiento normal.
const editableTarget = (target) => target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
document.addEventListener('contextmenu', (event) => {
  if (!editableTarget(event.target)) event.preventDefault();
});
document.addEventListener('copy', (event) => {
  if (!editableTarget(document.activeElement)) {
    const selection = window.getSelection?.();
    if (selection && selection.toString()) event.preventDefault();
  }
});
document.addEventListener('dragstart', (event) => {
  if (!editableTarget(event.target)) event.preventDefault();
});
