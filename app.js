const navItems=document.querySelectorAll('[data-view]');
const crumb=document.getElementById('crumb');
const pageTitle=document.getElementById('pageTitle');
const sidebar=document.getElementById('sidebar');
const content=document.querySelector('.content');
const workspace=document.getElementById('projectWorkspace');
const dashboardParts=[...document.querySelectorAll('.welcome-row,.stats-grid,.section-heading,.tools-grid,.assistant-panel,footer')];
const titles={inicio:['Inicio','Tu obra, bajo control.'],planos:['Planos','Planos y documentos'],mediciones:['Mediciones','Mediciones de obra'],materiales:['Materiales','Cálculo de materiales'],presupuestos:['Presupuestos','Presupuestos de obra']};
const messages={inicio:'Planos, mediciones y materiales organizados en un solo lugar.',planos:'Aquí puedes organizar los archivos PDF e imágenes de tus proyectos.',mediciones:'Aquí construiremos las mediciones por partidas, unidades y dimensiones.',materiales:'Aquí calcularemos cantidades de materiales a partir de mediciones revisadas.',presupuestos:'Aquí prepararemos partidas, precios y resúmenes de presupuesto.'};
let projects=[];
try{projects=JSON.parse(localStorage.getItem('lqdd-projects')||'[]')}catch{projects=[]}
if(!Array.isArray(projects))projects=[];
projects=projects.map((p,i)=>({...p,id:p.id||('project-'+Date.now()+'-'+i)}));
function saveProjects(){localStorage.setItem('lqdd-projects',JSON.stringify(projects))}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function showDashboard(){workspace.hidden=true;dashboardParts.forEach(el=>el.hidden=false);document.getElementById('savedProjects')?.removeAttribute('hidden');content.classList.remove('project-detail-mode')}
function showView(view){if(!titles[view])return;showDashboard();document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));crumb.textContent=titles[view][0];pageTitle.textContent=titles[view][1];document.querySelector('.subheading').textContent=messages[view];sidebar.classList.remove('open')}
navItems.forEach(item=>item.addEventListener('click',()=>showView(item.dataset.view)));
document.getElementById('menuButton').addEventListener('click',()=>sidebar.classList.toggle('open'));
const dialog=document.getElementById('projectDialog');
const form=document.getElementById('projectForm');
document.getElementById('newProject').addEventListener('click',()=>dialog.showModal());
document.getElementById('cancelProject').addEventListener('click',()=>dialog.close());
function renderProjects(){
 document.getElementById('projectCount').textContent=projects.length;
 let section=document.getElementById('savedProjects');
 if(!section){section=document.createElement('section');section.id='savedProjects';section.className='saved-projects';const heading=document.createElement('div');heading.className='section-heading';heading.innerHTML='<div><p class="eyebrow">TUS OBRAS</p><h2>Proyectos recientes</h2></div>';section.append(heading);document.querySelector('.stats-grid').after(section)}
 const old=section.querySelector('.project-grid');if(old)old.remove();
 const grid=document.createElement('div');grid.className='project-grid';
 if(!projects.length){const empty=document.createElement('p');empty.className='empty-projects';empty.textContent='Todavía no tienes proyectos. Pulsa «Nuevo proyecto» para crear tu primera obra.';grid.append(empty)}
 projects.forEach(project=>{const card=document.createElement('button');card.type='button';card.className='project-card';card.dataset.openProject=project.id;card.innerHTML='<span class="project-card-icon">▦</span><span class="project-card-copy"><strong>'+escapeHtml(project.name)+'</strong><small>'+escapeHtml(project.location||'Ubicación no indicada')+'</small><small>Creado: '+new Date(project.createdAt||Date.now()).toLocaleDateString('es-ES')+'</small></span><span class="project-arrow">Abrir proyecto →</span>';grid.append(card)});
 section.append(grid);
}
function openProject(id){
 const project=projects.find(p=>p.id===id);if(!project)return;
 dashboardParts.forEach(el=>el.hidden=true);
 document.getElementById('savedProjects')?.setAttribute('hidden','');
 workspace.hidden=false;content.classList.add('project-detail-mode');
 crumb.textContent='Proyectos';pageTitle.textContent=project.name;
 workspace.innerHTML='<button type="button" class="back-project" id="backProjects">← Volver a proyectos</button><div class="project-detail-heading"><div><p class="eyebrow">ESPACIO DE TRABAJO</p><h2>'+escapeHtml(project.name)+'</h2><p>'+escapeHtml(project.location||'Ubicación no indicada')+'</p></div><span class="beta-tag">PROYECTO LOCAL</span></div><section class="upload-panel"><div class="upload-icon">⇧</div><h3>Planos y documentos</h3><p>Sube planos en PDF, PNG o JPG para guardarlos dentro de este proyecto.</p><label class="upload-button" for="projectFiles">＋ Seleccionar archivos</label><input id="projectFiles" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple hidden><small class="upload-help">Los archivos se guardan en este dispositivo. Tamaño máximo: 20 MB por archivo.</small></section><section class="file-section"><h3>Archivos del proyecto</h3><div id="projectFileList" class="file-list"><p class="empty-projects">Cargando archivos…</p></div></section>';
 document.getElementById('backProjects').addEventListener('click',()=>{showDashboard();document.getElementById('savedProjects')?.removeAttribute('hidden');crumb.textContent='Inicio';pageTitle.textContent='Tu obra, bajo control.';renderProjects()});
 document.getElementById('projectFiles').addEventListener('change',async event=>{const files=[...event.target.files];for(const file of files){if(file.size>20*1024*1024){alert(file.name+' supera el límite de 20 MB.');continue}if(!/^(application\/pdf|image\/(png|jpeg))$/.test(file.type)){alert('Formato no admitido: '+file.name);continue}try{await saveProjectFile(id,file)}catch(error){alert('No se pudo guardar '+file.name+'. Comprueba el espacio disponible del dispositivo.')}}event.target.value='';renderProjectFiles(id)});
 renderProjectFiles(id);
}
document.addEventListener('click',event=>{const card=event.target.closest('[data-open-project]');if(card)openProject(card.dataset.openProject)});
form.addEventListener('submit',event=>{event.preventDefault();const name=document.getElementById('projectName').value.trim();const location=document.getElementById('projectLocation').value.trim();if(!name)return;const project={id:'project-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),name,location,createdAt:new Date().toISOString()};projects.unshift(project);try{saveProjects()}catch(error){alert('No se pudo guardar el proyecto en este dispositivo.');projects.shift();return}renderProjects();form.reset();dialog.close();openProject(project.id)});
function openDb(){return new Promise((resolve,reject)=>{const request=indexedDB.open('lqdd-obra-ai-db',1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('files')){const store=db.createObjectStore('files',{keyPath:'id',autoIncrement:true});store.createIndex('projectId','projectId',{unique:false})}};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
async function saveProjectFile(projectId,file){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').add({projectId,name:file.name,type:file.type,size:file.size,addedAt:new Date().toISOString(),blob:file});tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
async function getProjectFiles(projectId){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readonly');const request=tx.objectStore('files').index('projectId').getAll(projectId);request.onsuccess=()=>{db.close();resolve(request.result||[])};request.onerror=()=>{db.close();reject(request.error)}})}
async function deleteProjectFile(fileId,projectId){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(Number(fileId));tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}}).then(()=>renderProjectFiles(projectId))}
async function renderProjectFiles(projectId){const list=document.getElementById('projectFileList');if(!list)return;try{const files=await getProjectFiles(projectId);list.innerHTML='';if(!files.length){list.innerHTML='<p class="empty-projects">Todavía no has subido ningún plano o documento.</p>';return}files.forEach(file=>{const row=document.createElement('div');row.className='file-row';const info=document.createElement('div');info.className='file-info';const icon=document.createElement('span');icon.className='file-type-icon';icon.textContent=file.type==='application/pdf'?'PDF':'IMG';const name=document.createElement('strong');name.textContent=file.name;const meta=document.createElement('small');meta.textContent=(file.size/1024/1024).toFixed(2)+' MB · '+new Date(file.addedAt).toLocaleDateString('es-ES');info.append(icon,name,meta);const actions=document.createElement('div');actions.className='file-actions';const open=document.createElement('button');open.type='button';open.className='file-open';open.textContent='Ver';open.addEventListener('click',()=>{const url=URL.createObjectURL(file.blob);window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000)});const remove=document.createElement('button');remove.type='button';remove.className='file-delete';remove.textContent='Eliminar';remove.addEventListener('click',()=>{if(confirm('¿Eliminar '+file.name+' de este proyecto?'))deleteProjectFile(file.id,projectId)});actions.append(open,remove);row.append(info,actions);list.append(row)})}catch(error){list.innerHTML='<p class="empty-projects">No se pudo acceder al almacenamiento de archivos de este navegador.</p>'}}
renderProjects();
let installPrompt=null;const installButton=document.getElementById('installButton');
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;installButton.hidden=false});
installButton.addEventListener('click',async()=>{if(!installPrompt){alert('En Chrome, abre el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio».');return}installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;installButton.hidden=true});
window.addEventListener('appinstalled',()=>{installButton.hidden=true;installPrompt=null});
if('serviceWorker'in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(error=>console.info('Service worker no disponible',error)))}
const editableTarget=target=>target instanceof Element&&Boolean(target.closest('input,textarea,select,[contenteditable="true"]'));
document.addEventListener('contextmenu',event=>{if(!editableTarget(event.target))event.preventDefault()});
document.addEventListener('copy',event=>{if(!editableTarget(document.activeElement)){const selection=window.getSelection?.();if(selection&&selection.toString())event.preventDefault()}});
document.addEventListener('dragstart',event=>{if(!editableTarget(event.target))event.preventDefault()});
