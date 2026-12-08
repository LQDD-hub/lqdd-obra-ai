/* LQDD OBRA AI — gestión local de proyectos, planos, mediciones, materiales e informes */
(() => {
'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const workspace = $('#projectWorkspace');
const content = $('.content');
const sidebar = $('#sidebar');
const crumb = $('#crumb');
const pageTitle = $('#pageTitle');
const installButton = $('#installButton');
const dashboardParts = $$('.welcome-row,.stats-grid,.section-heading,.tools-grid,.assistant-panel,footer');
const MODULES = {
  inicio: ['Inicio','Tu obra, bajo control.'],
  proyectos: ['Proyectos','Todos tus proyectos en un solo lugar'],
  planos: ['Planos','Planos y documentos de obra'],
  mediciones: ['Mediciones','Mediciones de obra'],
  materiales: ['Materiales','Cálculo de materiales'],
  presupuestos: ['Presupuestos','Presupuestos de obra'],
  informes: ['Informes','Resumen y documentación de obra'],
  huecos: ['Huecos','Puertas y ventanas de la obra'],
  asistente: ['Asistente','Asistente técnico de obra']
};
const STORAGE_PROJECTS='lqdd-projects';
const STORAGE_DATA='lqdd-project-data-v1';
const STORAGE_DELETED_PROJECTS='lqdd-deleted-projects-v1';
let projects=[], selectedProjectId=null, currentView='inicio', installPrompt=null, editingMeasurementId=null, scopedProjectView=false;
const SUPABASE_URL='https://ddcwvzluxvznuxkgrsfi.supabase.co';
const SUPABASE_KEY='sb_publishable_gFNWxdWybRq3tjXmqBW3iA_IYcFpegJ';
let cloudClient=null,cloudUser=null,cloudSyncTimer=null,cloudSyncBusy=false;
let deletedProjectIds=[];
try{const queued=JSON.parse(localStorage.getItem(STORAGE_DELETED_PROJECTS)||'[]');deletedProjectIds=Array.isArray(queued)?queued.filter(x=>typeof x==='string'):[]}catch{}
function persistDeletionQueue(){try{localStorage.setItem(STORAGE_DELETED_PROJECTS,JSON.stringify([...new Set(deletedProjectIds)]));return true}catch{return false}}
async function flushCloudDeletions(){if(!cloudUser||!cloudClient||!deletedProjectIds.length)return;for(const id of [...deletedProjectIds]){const {error:tombstoneError}=await cloudClient.from('lqdd_project_tombstones').upsert({user_id:cloudUser.id,project_id:id,deleted_at:new Date().toISOString()},{onConflict:'user_id,project_id'});if(tombstoneError)throw tombstoneError;const {error:dataError}=await cloudClient.from('lqdd_project_data').delete().eq('project_id',id).eq('user_id',cloudUser.id);if(dataError)throw dataError;const {error:projectError}=await cloudClient.from('lqdd_projects').delete().eq('id',id).eq('user_id',cloudUser.id);if(projectError)throw projectError;deletedProjectIds=deletedProjectIds.filter(value=>value!==id);persistDeletionQueue()}}
function cloudStatus(message,kind='info'){
 let el=$('#cloudStatus');if(!el){el=document.createElement('button');el.id='cloudStatus';el.type='button';el.className='cloud-status';document.body.append(el);el.addEventListener('click',openCloudDialog)}
 const labels={'Conectar cuenta':'Inicio de sesión','Nube no disponible':'Inicio de sesión','Sincronizando…':'Sincronizando…','Nube conectada':'Nube conectada','Nube sincronizada':'Nube sincronizada','Error de sincronización':'Error de sincronización'};
 el.textContent=labels[message]||message;el.dataset.kind=kind;
}
function openCloudDialog(){
 let dialog=$('#cloudDialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='cloudDialog';dialog.className='dialog cloud-dialog';
  dialog.innerHTML='<form id="cloudForm"><button type="button" class="dialog-close" id="cloudClose" aria-label="Cerrar">×</button><p class="eyebrow">LQDD OBRA AI · NUBE</p><h2 id="cloudTitle">Tu cuenta LQDD</h2><p class="field-help">Inicia sesión o crea una cuenta para guardar tus proyectos en la nube y acceder desde otros dispositivos.</p><label>Correo electrónico<input id="cloudEmail" type="email" autocomplete="email" required></label><label>Contraseña<input id="cloudPassword" type="password" minlength="8" autocomplete="current-password" required></label><p id="cloudMessage" class="field-help" role="status"></p><div class="dialog-actions"><button type="button" class="secondary-button" id="cloudMode">Crear cuenta</button><button type="submit" class="primary-button" id="cloudSubmit">Entrar</button></div></form>';
  document.body.append(dialog);
  $('#cloudClose').addEventListener('click',()=>dialog.close());
  $('#cloudMode').addEventListener('click',()=>{
   const signup=$('#cloudSubmit').dataset.mode!=='signup';
   $('#cloudSubmit').dataset.mode=signup?'signup':'login';
   $('#cloudSubmit').textContent=signup?'Crear cuenta':'Entrar';
   $('#cloudMode').textContent=signup?'Ya tengo cuenta':'Crear cuenta';
   $('#cloudTitle').textContent=signup?'Crear cuenta LQDD':'Tu cuenta LQDD';
   $('#cloudPassword').autocomplete=signup?'new-password':'current-password';
   $('#cloudMessage').textContent='';
  });
  $('#cloudForm').addEventListener('submit',async e=>{
   e.preventDefault();const submit=$('#cloudSubmit');
   if(submit.dataset.mode==='logout'){await cloudClient.auth.signOut();cloudUser=null;cloudStatus('Conectar cuenta','info');dialog.close();return}
   const email=$('#cloudEmail').value.trim(),password=$('#cloudPassword').value;
   submit.disabled=true;$('#cloudMessage').textContent='Conectando…';
   try{
    const signup=submit.dataset.mode==='signup';
    const result=signup?await cloudClient.auth.signUp({email,password,options:{emailRedirectTo:'https://lqdd-hub.github.io/lqdd-obra-ai/'}}):await cloudClient.auth.signInWithPassword({email,password});
    if(result.error)throw result.error;
    if(signup&&!result.data.session){$('#cloudTitle').textContent='Confirma tu correo electrónico';$('#cloudMessage').textContent='¡Ya casi tienes tu cuenta LQDD! Hemos enviado un correo de confirmación a '+email+'. Revisa tu bandeja de entrada y la carpeta de spam. Abre el mensaje y pulsa el enlace para activar tu cuenta. Después vuelve aquí y pulsa «Ya tengo cuenta» para iniciar sesión.';$('#cloudSubmit').disabled=true;$('#cloudMode').hidden=true;return}
    cloudUser=result.data.user;dialog.close();await syncCloudFromRemote();cloudStatus('Nube conectada','ok');
   }catch(err){const message=String(err.message||'');if(/For security purposes|after \d+ seconds|rate limit/i.test(message)){$('#cloudMessage').textContent='Por seguridad, espera unos segundos antes de volver a intentarlo. No pulses el botón repetidamente. Si ya solicitaste el registro, revisa también tu correo y la carpeta de spam.';}else if(/already registered|user already exists/i.test(message)){$('#cloudMessage').textContent='Este correo ya tiene una cuenta LQDD. Pulsa «Ya tengo cuenta» e inicia sesión.';}else if(/invalid login credentials/i.test(message)){$('#cloudMessage').textContent='El correo o la contraseña no son correctos. Comprueba los datos o crea una cuenta si todavía no tienes una.';}else{$('#cloudMessage').textContent='No se pudo completar la operación. '+message;}}
   finally{submit.disabled=false}
  });
 }
 if(cloudUser){
  $('#cloudTitle').textContent='Cuenta conectada';
  $('#cloudMessage').textContent='Sesión activa: '+(cloudUser.email||'cuenta LQDD');
  $('#cloudSubmit').textContent='Cerrar sesión';$('#cloudSubmit').dataset.mode='logout';
  $('#cloudMode').hidden=true;
  $('#cloudSubmit').dataset.mode='logout';
 }else{
  $('#cloudTitle').textContent='Tu cuenta LQDD';$('#cloudMessage').textContent='';
  $('#cloudSubmit').textContent='Entrar';$('#cloudSubmit').dataset.mode='login';$('#cloudMode').hidden=false;
  $('#cloudSubmit').dataset.mode='login';
 }
 dialog.showModal();
}
async function syncCloudFromRemote(){
 if(!cloudUser||!cloudClient)return;
 cloudStatus('Sincronizando…','busy');
 const {data:cloudTombstones,error:tombstoneError}=await cloudClient.from('lqdd_project_tombstones').select('project_id').eq('user_id',cloudUser.id);
 if(tombstoneError)throw tombstoneError;
 const tombstonedIds=new Set((cloudTombstones||[]).map(row=>row.project_id));
 if(tombstonedIds.size){projects=projects.filter(p=>!tombstonedIds.has(p.id));for(const id of tombstonedIds)delete projectData[id];persistProjects();persistData();for(const id of tombstonedIds)deleteProjectFiles(id).catch(()=>{})}
 await flushCloudDeletions();
 const {data:remoteProjects,error}=await cloudClient.from('lqdd_projects').select('*').order('created_at',{ascending:false});
 if(error)throw error;
 const remoteIds=new Set((remoteProjects||[]).map(p=>p.id));
 const deletedSet=new Set(deletedProjectIds);
 const localOnly=projects.filter(p=>!remoteIds.has(p.id)&&!deletedSet.has(p.id));
 const merged=[...(remoteProjects||[]).map(p=>({id:p.id,name:p.name,location:p.location||'',createdAt:p.created_at})),...localOnly];
 projects=merged;
 const {data:remoteData,error:dataError}=await cloudClient.from('lqdd_project_data').select('*');
 if(dataError)throw dataError;
 (remoteData||[]).forEach(d=>{projectData[d.project_id]={measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[],openings:d.openings||[]}});
 persistProjects();persistData();selectedProjectId=selectedProjectId&&projects.some(p=>p.id===selectedProjectId)?selectedProjectId:projects[0]?.id||null;
 for(const p of localOnly){const {error:insertError}=await cloudClient.from('lqdd_projects').upsert({id:p.id,user_id:cloudUser.id,name:p.name,location:p.location||'',created_at:p.createdAt||new Date().toISOString()});if(insertError)throw insertError}
 for(const p of localOnly){const d=projectData[p.id]||{measurements:[],materials:[],budget:[],openings:[]};const {error:saveError}=await cloudClient.from('lqdd_project_data').upsert({project_id:p.id,user_id:cloudUser.id,measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[],openings:d.openings||[],updated_at:new Date().toISOString()});if(saveError)throw saveError}
 renderProjects();if(currentView!=='inicio')renderModule();cloudStatus('Nube conectada','ok');
}
async function syncCloudToRemote(){
 if(!cloudUser||!cloudClient||cloudSyncBusy)return;
 cloudSyncBusy=true;
 try{
  await flushCloudDeletions();
  for(const p of projects){
   const {error}=await cloudClient.from('lqdd_projects').upsert({id:p.id,user_id:cloudUser.id,name:p.name,location:p.location||'',created_at:p.createdAt||new Date().toISOString(),updated_at:new Date().toISOString()});
   if(error)throw error;
   const d=projectData[p.id]||{measurements:[],materials:[],budget:[],openings:[]};
   const {error:dataError}=await cloudClient.from('lqdd_project_data').upsert({project_id:p.id,user_id:cloudUser.id,measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[],openings:d.openings||[],updated_at:new Date().toISOString()});
   if(dataError)throw dataError;
  }
  cloudStatus('Nube sincronizada','ok');
 }catch(err){cloudStatus('Error de sincronización','error');console.error('LQDD cloud sync:',err)}
 finally{cloudSyncBusy=false}
}
function scheduleCloudSync(){clearTimeout(cloudSyncTimer);cloudSyncTimer=setTimeout(syncCloudToRemote,900)}
async function initCloud(){
 try{
  if(!window.supabase?.createClient){cloudStatus('Nube no disponible','error');return}
  cloudClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const {data,error}=await cloudClient.auth.getSession();if(error)throw error;
  cloudUser=data.session?.user||null;
  cloudClient.auth.onAuthStateChange((event,session)=>{cloudUser=session?.user||null;if(event==='SIGNED_OUT')cloudStatus('Conectar cuenta','info')});
  if(cloudUser)await syncCloudFromRemote();else cloudStatus('Conectar cuenta','info');
 }catch(err){cloudStatus('Nube no disponible','error');console.error('LQDD cloud init:',err)}
}
let projectData={};
try { const parsed=JSON.parse(localStorage.getItem(STORAGE_PROJECTS)||'[]'); projects=Array.isArray(parsed)?parsed:[]; } catch {}
try { const parsed=JSON.parse(localStorage.getItem(STORAGE_DATA)||'{}'); projectData=parsed&&typeof parsed==='object'?parsed:{}; } catch {}
projects=projects.map((p,i)=>({...p,id:p.id||('project-'+Date.now()+'-'+i)}));
function persistProjects(){try{localStorage.setItem(STORAGE_PROJECTS,JSON.stringify(projects));if(cloudUser)scheduleCloudSync();return true}catch{return false}}
function persistData(){try{localStorage.setItem(STORAGE_DATA,JSON.stringify(projectData));if(cloudUser)scheduleCloudSync();return true}catch{alert('El almacenamiento del dispositivo está lleno. Exporta o elimina datos antiguos.');return false}}
function dataFor(id=selectedProjectId){if(!id)return null;if(!projectData[id])projectData[id]={measurements:[],materials:[],budget:[],openings:[]};const d=projectData[id];d.measurements ||= [];d.materials ||= [];d.budget ||= [];d.openings ||= [];return d}
function project(){return projects.find(p=>p.id===selectedProjectId)||null}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function num(value){const n=Number(String(value??'').replace(',','.'));return Number.isFinite(n)?n:0}
function fmt(value,digits=2){return num(value).toLocaleString('es-ES',{minimumFractionDigits:0,maximumFractionDigits:digits})}
function uid(){return 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function showDashboard(){
  workspace.hidden=true;dashboardParts.forEach(el=>el.hidden=false);
  $('#savedProjects')?.removeAttribute('hidden');content.classList.remove('project-detail-mode');
}
function setHeader(view){
  const item=MODULES[view]||MODULES.inicio;crumb.textContent=item[0];pageTitle.textContent=item[1];
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  sidebar.classList.remove('open');
}
function showView(view,options={}){
  if(!MODULES[view])return;
  currentView=view;scopedProjectView=['mediciones','materiales','presupuestos','huecos'].includes(view);
  if(!options.fromBack && view!=='inicio'){
    try{history.pushState({lqddApp:true,view},'',location.pathname+location.search+'#lqdd-'+view)}catch{}
  }
  if(view==='inicio'){showDashboard();setHeader(view);renderProjects();return}
  if(view==='proyectos'){dashboardParts.forEach(el=>el.hidden=true);$('#savedProjects')?.setAttribute('hidden','');workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);renderAllProjects();return}
  dashboardParts.forEach(el=>el.hidden=true);
  $('#savedProjects')?.setAttribute('hidden','');
  workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);
  renderModule();
}
$$('[data-view]').forEach(button=>button.addEventListener('click',()=>showView(button.dataset.view)));
function keepAppHistory(){
 try{history.replaceState({lqddHome:true},'',location.pathname+location.search+'#lqdd-inicio')}catch{}
}
keepAppHistory();
window.addEventListener('popstate',()=>{
 sidebar.classList.remove('open');
 showView('inicio',{fromBack:true});
 keepAppHistory();
});
window.addEventListener('keydown',event=>{
  if(event.key==='Escape' && sidebar.classList.contains('open')){
    sidebar.classList.remove('open');
    event.preventDefault();
  }
});
$('#menuButton')?.addEventListener('click',()=>sidebar.classList.toggle('open'));
$('.brand')?.addEventListener('click',event=>{event.preventDefault();showView('inicio')});
const dialog=$('#projectDialog'), projectForm=$('#projectForm');
$('#newProject')?.addEventListener('click',()=>dialog.showModal());
$('#cancelProject')?.addEventListener('click',()=>dialog.close());
function createProject(name,location){
  const p={id:uid(),name:name.trim(),location:location.trim(),createdAt:new Date().toISOString()};
  projects.unshift(p);
  if(!persistProjects()){projects.shift();alert('No se pudo guardar el proyecto. Revisa el espacio disponible.');return}
  selectedProjectId=p.id;renderProjects();return p;
}
projectForm?.addEventListener('submit',event=>{
  event.preventDefault();const name=$('#projectName').value.trim(),location=$('#projectLocation').value.trim();
  if(!name){alert('Escribe el nombre del proyecto.');return}
  const p=createProject(name,location);if(!p)return;
  projectForm.reset();dialog.close();showView('planos');
});
function renderProjects(){
  $('#projectCount').textContent=projects.length;
  const stats=$$('.stat-card');
  if(stats[1])stats[1].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.measurements?.length||0),0),0);
  if(stats[1])stats[1].querySelector('em').textContent='Registros de medición';
  if(stats[2])stats[2].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.materials?.length||0),0),0);
  if(stats[2])stats[2].querySelector('em').textContent='Cálculos guardados';
  if(stats[3])stats[3].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.budget?.length||0),0),0);
  if(stats[3])stats[3].querySelector('em').textContent='Partidas de presupuesto';
  let section=$('#savedProjects');
  if(!section){section=document.createElement('section');section.id='savedProjects';section.className='saved-projects';$('.stats-grid').after(section)}
  section.innerHTML='<div class="section-heading"><div><p class="eyebrow">TUS OBRAS</p><h2>Proyectos recientes</h2></div><span class="beta-tag">'+projects.length+' PROYECTOS</span></div>';
  if(!projects.length){section.insertAdjacentHTML('beforeend','<p class="empty-projects">Todavía no tienes proyectos. Pulsa «Nuevo proyecto» para crear tu primera obra.</p>');return}
  const grid=document.createElement('div');grid.className='project-grid';
  projects.forEach(p=>{
    const card=document.createElement('article');card.className='project-card';
    const title=document.createElement('strong');title.textContent=p.name;
    const loc=document.createElement('small');loc.textContent=p.location||'Ubicación no indicada';
    const date=document.createElement('small');date.textContent='Creado: '+new Date(p.createdAt||Date.now()).toLocaleDateString('es-ES');
    const copy=document.createElement('div');copy.className='project-card-copy';copy.append(title,loc,date);
    const icon=document.createElement('span');icon.className='project-card-icon';icon.textContent='▦';
    const open=document.createElement('button');open.type='button';open.className='project-open';open.textContent='Abrir proyecto →';open.addEventListener('click',()=>{selectedProjectId=p.id;showView('planos')});
    card.append(icon,copy,open);grid.append(card);
  });
  section.append(grid);
}
function renderAllProjects(){
 const cards=projects.map(p=>{
  const d=projectData[p.id]||{measurements:[],materials:[],budget:[]};
  const total=(d.budget||[]).reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
  return '<article class="project-overview-card"><div class="project-overview-head"><div><small>PROYECTO</small><h3>'+esc(p.name)+'</h3><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="primary-button" data-action="open-project" data-project-id="'+esc(p.id)+'">Abrir proyecto</button></div><div class="project-overview-stats"><span><b>'+(d.measurements||[]).length+'</b> mediciones</span><span><b>'+(d.materials||[]).length+'</b> materiales</span><span><b>'+(d.budget||[]).length+'</b> partidas</span><span><b>'+fmt(total)+' €</b> presupuesto</span></div></article>';
 }).join('');
 workspace.innerHTML='<div class="workspace-top"><div><p class="eyebrow">CARTERA DE OBRAS</p><h2>Todos tus proyectos</h2></div><button class="primary-button" data-action="new-project">＋ Nuevo proyecto</button></div>'+(cards?'<div class="all-projects-list">'+cards+'</div>':'<div class="no-project"><h3>Aún no tienes proyectos</h3><p>Crea tu primera obra para empezar a guardar planos, mediciones, materiales y presupuestos.</p><button class="primary-button" data-action="new-project">＋ Crear proyecto</button></div>');
}
function allProjectRows(type){
 const rows=[];
 projects.forEach(p=>{
  const d=projectData[p.id]||{};
  (d[type]||[]).forEach(item=>rows.push({project:p,item}));
 });
 return rows;
}
function globalModule(view){
 const rows=allProjectRows(view==='mediciones'?'measurements':view==='materiales'?'materials':'budget');
 const projectPicker='<section class="module-panel"><label>Guardar en el proyecto<select id="globalProjectSelect">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><p class="field-help">Elige la obra donde quieres guardar el nuevo registro. El formulario permite escribir o dictar con el micrófono.</p></section>';
 if(view==='mediciones'){
  return projectPicker+renderMeasurements()+'<section class="module-panel"><h3>Registros de todas las obras</h3>'+globalRowsTable(rows,'mediciones')+'</section>';
 }
 if(view==='materiales'){
  return projectPicker+renderMaterials()+'<section class="module-panel"><h3>Registros de todas las obras</h3>'+globalRowsTable(rows,'materiales')+'</section>';
 }
 return projectPicker+renderBudget()+'<section class="module-panel"><h3>Registros de todas las obras</h3>'+globalRowsTable(rows,'presupuestos')+'</section>';
}
function globalRowsTable(rows,kind){
 const body=rows.map(({project:p,item})=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(item.name)+'</td><td>'+esc(item.unit||item.materialUnit||'')+'</td><td>'+fmt(item.result??item.calculated??item.quantity??0)+'</td></tr>').join('');
 return body?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Proyecto</th><th>Concepto</th><th>Unidad</th><th>Cantidad</th></tr></thead><tbody>'+body+'</tbody></table></div>':'<p class="empty-projects">Todavía no hay registros.</p>';
}
function projectSelect(){
  if(!projects.length)return '<div class="no-project"><h3>Primero crea tu proyecto</h3><p>Los planos, mediciones, materiales y presupuestos quedarán organizados dentro de cada obra.</p><button class="primary-button" data-action="new-project">＋ Crear proyecto</button></div>';
  return '<div class="project-context"><label for="activeProject">Proyecto activo</label><select id="activeProject">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><button class="small-button" data-action="project-home">Resumen del proyecto</button></div>';
}
function moduleTabs(){
 return '<nav class="module-tabs" aria-label="Apartados del proyecto">'+[['planos','Planos'],['huecos','Huecos'],['mediciones','Mediciones'],['materiales','Materiales'],['presupuestos','Presupuestos'],['informes','Informes'],['asistente','Asistente']].map(([id,label])=>'<button type="button" data-view="'+id+'" class="'+(currentView===id?'active':'')+'">'+label+'</button>').join('')+'</nav>';
}
function showProjectSection(view,id){selectedProjectId=id;currentView=view;scopedProjectView=true;dashboardParts.forEach(el=>el.hidden=true);$('#savedProjects')?.setAttribute('hidden','');workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);renderModule();}
function renderModule(){
  if(!scopedProjectView&&['mediciones','materiales','presupuestos'].includes(currentView)){
   workspace.innerHTML='<div class="workspace-top"><div><p class="eyebrow">VISTA GENERAL · TODAS LAS OBRAS</p><h2>'+esc(MODULES[currentView][1])+'</h2></div></div>'+globalModule(currentView);
   $('#globalProjectSelect',workspace)?.addEventListener('change',e=>{selectedProjectId=e.target.value;renderModule()});
   return;
  }
  let html='<div class="workspace-top"><div><p class="eyebrow">LQDD OBRA AI · GESTIÓN DE OBRA</p><h2>'+esc(MODULES[currentView][1])+'</h2><p class="field-help">Todo lo que añadas aquí queda vinculado al proyecto seleccionado.</p></div></div>'+projectSelect();
  if(!projects.length){workspace.innerHTML=html+'<section class="module-panel"><h3>Empieza creando tu primera obra</h3><p>Después podrás guardar sus planos, mediciones, materiales y presupuestos en el mismo proyecto.</p><button class="primary-button" id="emptyCreateProject">＋ Crear proyecto</button></section>';$('#emptyCreateProject')?.addEventListener('click',()=>$('#projectDialog').showModal());return;}
  if(projects.length){
    if(!selectedProjectId||!projects.some(p=>p.id===selectedProjectId))selectedProjectId=projects[0].id;
    const p=project();html+='<div class="active-project-title"><div><small>TRABAJANDO EN</small><strong>'+esc(p.name)+'</strong><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="small-button danger-button" data-action="delete-project">Eliminar proyecto</button></div>'+moduleTabs();
    if(currentView==='planos')html+=renderPlans();
    if(currentView==='huecos')html+=renderOpenings();
    if(currentView==='mediciones')html+=renderMeasurements();
    if(currentView==='materiales')html+=renderMaterials();
    if(currentView==='presupuestos')html+=renderBudget();
    if(currentView==='informes')html+=renderReports();
    if(currentView==='asistente')html+=renderAssistant();
  }
  workspace.innerHTML=html;
  if(projects.length){
    $('#activeProject',workspace)?.addEventListener('change',e=>{selectedProjectId=e.target.value;renderModule()});
    if(currentView==='planos')renderFiles();
  }
}
function renderPlans(){
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Planos y documentos</h3><p>Sube un plano y extrae automáticamente cotas y texto legible.</p></div><span class="beta-tag">PDF · JPG · PNG</span></div><label class="upload-button" for="projectFiles">＋ Subir planos o fotografías</label><input id="projectFiles" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple hidden><p class="field-help">Máximo 20 MB por archivo. El análisis se realiza en tu dispositivo; no se envía el plano a ningún servidor.</p><div id="projectFileList" class="file-list"><p class="empty-projects">Cargando documentos…</p></div><div id="planAnalysis" class="plan-analysis" aria-live="polite"></div></section>';
}
function renderOpenings(){
 const d=dataFor(),rows=d.openings.map(o=>'<tr><td>'+esc(o.name)+'</td><td>'+esc(o.kind||'Hueco')+'</td><td>'+fmt(o.quantity||1)+'</td><td>'+esc(o.sourcePlan||'Introducido manualmente')+'</td><td><button class="table-action danger-text" data-action="delete-opening" data-id="'+esc(o.id)+'">Borrar</button></td></tr>').join('');
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Puertas y ventanas</h3><p>Los huecos confirmados desde los planos se guardan aquí, separados de las mediciones de obra.</p></div></div><form id="openingForm" class="data-form"><div class="form-grid"><label>Tipo<select name="kind"><option>Puerta</option><option>Ventana</option><option>Hueco de paso</option><option>Otro</option></select></label><label>Descripción<input name="name" required placeholder="Ej. Puerta salón"></label><label>Unidades<input name="quantity" type="number" min="1" step="1" value="1" required></label></div><button class="primary-button" type="submit">＋ Guardar hueco</button></form></section><section class="module-panel"><div class="panel-heading"><div><h3>Huecos guardados</h3><p>'+d.openings.length+' elementos en este proyecto.</p></div></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Elemento</th><th>Tipo</th><th>Unidades</th><th>Origen</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Todavía no hay puertas ni ventanas guardadas. Al confirmar huecos desde un plano aparecerán aquí.</p>')+'</section>';
}
function renderMeasurements(){
 const d=dataFor();const editing=d.measurements.find(m=>m.id===editingMeasurementId);
 const rows=d.measurements.map(m=>'<tr><td>'+esc(m.name)+'</td><td>'+esc(m.unit)+'</td><td>'+fmt(m.quantity)+'</td><td>'+fmt(m.length)+' × '+fmt(m.width)+' × '+fmt(m.height)+'</td><td><strong>'+fmt(m.result)+'</strong></td><td><button class="table-action" data-action="edit-measurement" data-id="'+m.id+'">Editar</button> <button class="table-action danger-text" data-action="delete-measurement" data-id="'+m.id+'">Borrar</button></td></tr>').join('');
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Nueva medición</h3><p>Escribe o dicta las dimensiones. LQDD calcula la superficie, el volumen o la longitud.</p></div></div><form id="measurementForm" class="data-form"><input type="hidden" name="id" value="'+esc(editing?.id||'')+'"><label>Dicta la medición<textarea name="voiceText" rows="2" placeholder="Ej. Tabique: 3,20 m de largo por 2,50 m de alto"></textarea></label><div class="voice-actions"><button type="button" class="small-button" data-action="voice-measurement">🎙 Dictar medición</button><button type="button" class="small-button" data-action="parse-measurement">Rellenar medidas</button></div><label>Trabajo a realizar<select name="workType"><option value="tabique" '+(editing?.workType==='tabique'?'selected':'')+'>Tabique / muro</option><option value="suelo" '+(editing?.workType==='suelo'?'selected':'')+'>Suelo / solera</option><option value="alicatado" '+(editing?.workType==='alicatado'?'selected':'')+'>Alicatado / revestimiento</option><option value="pladur" '+(editing?.workType==='pladur'?'selected':'')+'>Tabique de pladur</option><option value="zanja" '+(editing?.workType==='zanja'?'selected':'')+'>Zanja / excavación</option><option value="pilar" '+(editing?.workType==='pilar'?'selected':'')+'>Pilar</option><option value="rodapie" '+(editing?.workType==='rodapie'?'selected':'')+'>Rodapié</option><option value="otro" '+(!editing?.workType||editing?.workType==='otro'?'selected':'')+'>Otro trabajo</option></select></label><label>Descripción<input name="name" required maxlength="100" value="'+esc(editing?.name||'')+'" placeholder="Ej. Tabique salón"></label><label>Tipo de medición<select name="unit"><option value="m²" '+(editing?.unit==='m²'?'selected':'')+'>m² · Superficie</option><option value="m³" '+(editing?.unit==='m³'?'selected':'')+'>m³ · Volumen</option><option value="ml" '+(editing?.unit==='ml'?'selected':'')+'>ml · Longitud</option><option value="ud" '+(editing?.unit==='ud'?'selected':'')+'>ud · Unidades</option></select></label><div class="form-grid"><label>Longitud (m)<input name="length" type="number" min="0" step="0.001" value="'+(editing?.length??'')+'" placeholder="0"></label><label>Altura / anchura (m)<input name="width" type="number" min="0" step="0.001" value="'+(editing?.width??'')+'" placeholder="0"></label><label>Altura / espesor (m)<input name="height" type="number" min="0" step="0.001" value="'+(editing?.height??'')+'" placeholder="0"></label><label>Repeticiones<input name="quantity" type="number" min="0.001" step="0.001" value="'+(editing?.quantity??1)+'" required></label></div><div class="live-total" id="measurementLiveTotal">Resultado: pendiente de dimensiones</div><p class="formula-note">Superficie = longitud × anchura × repeticiones. Para paredes, dicta «largo» y «alto». Volumen = largo × ancho × alto. Longitud = largo × repeticiones.</p><div class="form-actions"><button class="primary-button" type="submit">'+(editing?'Guardar cambios':'＋ Calcular y guardar medición')+'</button>'+(editing?'<button class="small-button" type="button" data-action="cancel-edit">Cancelar</button>':'')+'</div></form></section><section class="module-panel"><div class="panel-heading"><div><h3>Mediciones registradas</h3><p>'+d.measurements.length+' registros en este proyecto.</p></div><button class="small-button" data-action="export-measurements">Exportar CSV</button></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Partida</th><th>Unidad</th><th>Repeticiones</th><th>Dimensiones</th><th>Resultado</th><th>Acciones</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Todavía no hay mediciones.</p>')+'</section>';
}
function parseMeasurementSpeech(value){
 const original=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[;:]/g,' ').replace(/\s+/g,' ').trim().replace(/\bmetros?\s+(?=(?:con|coma)\b)/g,'');
 const words={
  cero:0,un:1,uno:1,una:1,unos:1,unas:1,primer:1,primero:1,primera:1,
  dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,
  once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,
  veinte:20,veintiuno:21,veintiun:21,veintiuna:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,
  treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,
  cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900
 };
 const wordList=[...Object.keys(words),'mil'].join('|');
 const parseIntegerWords=text=>{
  const tokens=text.trim().replace(/\s+y\s+/g,' ').split(/\s+/).filter(Boolean);
  if(!tokens.length)return NaN;
  let total=0,current=0,seen=false;
  for(const token of tokens){
   if(words[token]!==undefined){current+=words[token];seen=true;continue}
   if(token==='mil'){total+=(current||1)*1000;current=0;seen=true;continue}
   return NaN;
  }
  return seen?total+current:NaN;
 };
 const numberValue=raw=>{
  let s=String(raw||'').trim().replace(/^(?:de|unos?|unas?)\s+/,'').replace(/\s+(?:metros?|metro|m)$/,'').trim();
  if(!s)return NaN;
  const numeric=s.match(/^\d+(?:[.,]\d+)?$/);
  if(numeric)return Number(s.replace(',','.'));
  const decimal=s.match(/^(.+?)\s+(con|coma)\s+(.+)$/);
  if(decimal){
   const whole=numberValue(decimal[1]),right=decimal[3].trim();
   if(!Number.isFinite(whole))return NaN;
   let fractionText=right;
   if(/^\d+$/.test(fractionText))return Number(String(whole)+'.'+fractionText);
   const fraction=parseIntegerWords(fractionText);
   if(!Number.isFinite(fraction))return NaN;
   const digits=decimal[2]==='coma'?String(fraction):String(Math.trunc(fraction)).padStart(2,'0');
   return Number(String(whole)+'.'+digits);
  }
  const compact=s.match(/^([a-z]+)\s+([a-z]+)$/);
  if(compact&&words[compact[1]]!==undefined&&words[compact[2]]!==undefined&&words[compact[1]]>=1&&words[compact[1]]<10&&words[compact[2]]>=20)return Number(String(words[compact[1]])+'.'+String(words[compact[2]]).padStart(2,'0'));
  return parseIntegerWords(s);
 };
 const numberExpr='(?:\\d+(?:[.,]\\d+)?(?:\\s+(?:con|coma)\\s+(?:\\d+|'+wordList+'(?:\\s+y\\s+'+wordList+')?))?|(?:'+wordList+')(?:\\s+(?:(?:y\\s+)?(?:'+wordList+')|(?:con|coma)\\s+(?:\\d+|'+wordList+'(?:\\s+y\\s+'+wordList+')?)))*)';
 const read=(patterns)=>{
  for(const pattern of patterns){
   const m=original.match(pattern);
   if(m){const n=numberValue(m[1]);if(Number.isFinite(n))return n}
  }
  return 0;
 };
 const length=read([
  new RegExp('('+numberExpr+')\\s*(?:metros?\\s*)?(?:de\\s*)?(?:largo|longitud)\\b'),
  new RegExp('(?:largo|longitud)\\s*(?:es\\s*)?(?:de\\s*)?('+numberExpr+')\\b')
 ]);
 const height=read([
  new RegExp('('+numberExpr+')\\s*(?:metros?\\s*)?(?:de\\s*)?(?:alto|altura)\\b'),
  new RegExp('(?:alto|altura)\\s*(?:es\\s*)?(?:de\\s*)?('+numberExpr+')\\b')
 ]);
 let width=read([
  new RegExp('('+numberExpr+')\\s*(?:metros?\\s*)?(?:de\\s*)?(?:ancho|anchura)\\b'),
  new RegExp('(?:ancho|anchura)\\s*(?:es\\s*)?(?:de\\s*)?('+numberExpr+')\\b')
 ]);
 const depth=read([
  new RegExp('('+numberExpr+')\\s*(?:metros?\\s*)?(?:de\\s*)?(?:espesor|profundidad|fondo)\\b'),
  new RegExp('(?:espesor|profundidad|fondo)\\s*(?:es\\s*)?(?:de\\s*)?('+numberExpr+')\\b')
 ]);
 // Si solo se dicta una medida, conserva también ese primer valor en longitud.
 if(!length&&!height){const first=original.match(new RegExp('(?:^|\\bde\\s+)('+numberExpr+')'));if(first){const n=numberValue(first[1]);if(Number.isFinite(n))length=n}}
 // Si no se nombran los ejes, interpreta las dos cantidades separadas por «por».
 if(!length||!height){
  const pair=original.match(new RegExp('('+numberExpr+')\\s*(?:metros?\\s*)?por\\s*('+numberExpr+')'));
  if(pair){if(!length) {const n=numberValue(pair[1]);if(Number.isFinite(n))length=n}if(!height){const n=numberValue(pair[2]);if(Number.isFinite(n))height=n}}
 }
 const workType=/pladur|carton yeso|placa de yeso/.test(original)?'pladur':/tabique|pared|muro/.test(original)?'tabique':/suelo|solera|pavimento/.test(original)?'suelo':/alicatado|enfoscado|yeso|revestimiento/.test(original)?'alicatado':/zanja|excavacion/.test(original)?'zanja':/pilar|columna/.test(original)?'pilar':/rodapie|lineal/.test(original)?'rodapie':'otro';
 if(workType==='suelo')width=width||height;
 if(['tabique','pladur','alicatado'].includes(workType))width=height||width;
 const unit=workType==='zanja'||workType==='pilar'?'m³':workType==='rodapie'?'ml':'m²';
 const labels={tabique:'Tabique / muro',pladur:'Tabique de pladur',suelo:'Suelo / solera',alicatado:'Alicatado / revestimiento',zanja:'Zanja',pilar:'Pilar',rodapie:'Rodapié',otro:'Medición'};
 return {name:labels[workType],workType,length,width,height:depth,quantity:1,unit};
}
function applyMeasurementSpeech(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const p=parseMeasurementSpeech(form.elements.namedItem('voiceText').value);
 for(const [key,value] of Object.entries(p)){const input=form.elements.namedItem(key);if(input&&value!==''&&value!==0)input.value=value}
 if(p.length>0&&p.width>0&&p.unit==='m²'){form.elements.namedItem('unit').value='m²';form.elements.namedItem('height').value='';}
 updateMeasurementTotal();
}
function updateMeasurementTotal(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const unit=form.elements.namedItem('unit').value,l=num(form.elements.namedItem('length').value),w=num(form.elements.namedItem('width').value),h=num(form.elements.namedItem('height').value),q=num(form.elements.namedItem('quantity').value)||1;
 const valid=unit==='m²'?l>0&&w>0:unit==='m³'?l>0&&w>0&&h>0:unit==='ml'?l>0:q>0;
 const out=document.getElementById('measurementLiveTotal');if(out)out.textContent=valid?'Resultado calculado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Resultado: faltan dimensiones';
}
function measurementResult(unit,l,w,h,q){
 if(unit==='m²')return l*w*q;
 if(unit==='m³')return l*w*h*q;
 if(unit==='ml')return l*q;
 return q;
}
function renderMaterials(){
 const d=dataFor(),measurements=d.measurements||[];
 const rows=d.materials.map(m=>{const qty=Number(m.calculated??m.quantity??0),unit=m.materialUnit||'ud',price=Number(m.unitPrice||0),waste=Number(m.waste||0),linked=measurements.find(x=>x.id===m.measurementId);return '<tr><td>'+esc(m.name)+'</td><td>'+fmt(qty)+' '+esc(unit)+'</td><td>'+fmt(waste)+' %</td><td>'+fmt(price)+' €</td><td><strong>'+fmt(qty*price)+' €</strong></td><td>'+ (linked?'Vinculado a: '+esc(linked.name):'Material libre')+'</td><td><button class="table-action" data-action="import-material-budget" data-id="'+m.id+'">Al presupuesto</button> <button class="table-action danger-text" data-action="delete-material" data-id="'+m.id+'">Borrar</button></td></tr>'}).join('');
 const total=d.materials.reduce((sum,m)=>sum+Number(m.calculated??m.quantity??0)*Number(m.unitPrice||0),0);
 const opts=measurements.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+'</option>').join('');
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Calculadora de materiales</h3><p>Elige el material, indica la cantidad de obra y LQDD estima lo necesario. Puedes ajustar el rendimiento.</p></div><strong class="budget-total">'+fmt(total)+' €</strong></div><form id="materialForm" class="data-form"><section class="material-quick-calc"><h4>Calcula cualquier material</h4><p>Selecciona una familia y un producto. Los consumos son orientativos: comprueba siempre la ficha técnica del fabricante y las condiciones de obra.</p><div class="form-grid"><label>Medición guardada (opcional)<select name="catalogMeasurement"><option value="">Introducir cantidad manual</option>'+opts+'</select></label><label>Qué vas a medir<select name="calcKind"><option value="area">Superficie (m²)</option><option value="volume">Volumen (m³)</option><option value="length">Longitud (ml)</option><option value="units">Unidades (ud)</option></select></label><label>Material<select name="catalogMaterial"><optgroup label="Fábrica y albañilería"><option value="33|ud|Ladrillo hueco doble|ladrillos">Ladrillo hueco doble · 33 ladrillos/m²</option><option value="33|ud|Ladrillo hueco sencillo|ladrillos">Ladrillo hueco sencillo · 33 ladrillos/m²</option><option value="16|ud|Ladrillo perforado cara vista|ladrillos">Ladrillo cara vista · 16 ladrillos/m²</option><option value="12.5|ud|Bloque de hormigón 40×20|bloques">Bloque 40×20 · 12,5 bloques/m²</option><option value="10|ud|Bloque de hormigón 50×20|bloques">Bloque 50×20 · 10 bloques/m²</option><option value="1.05|m²|Placa de yeso laminado|m² de placa">Placa de yeso laminado · 1,05 m²/m²</option><option value="1.05|m²|Panel aislante|m² de panel">Panel aislante · 1,05 m²/m²</option></optgroup><optgroup label="Alicatados y pavimentos"><option value="1.05|m²|Baldosa cerámica|m² de baldosa">Azulejo / baldosa · 1,05 m²/m²</option><option value="4|kg|Adhesivo cementoso|kg">Adhesivo cementoso · 4 kg/m²</option><option value="0.35|kg|Lechada para juntas|kg">Lechada de juntas · 0,35 kg/m²</option><option value="1.05|m²|Rodapié|m² de rodapié">Rodapié (cambia a ml si procede) · 1,05</option></optgroup><optgroup label="Morteros, cemento y hormigón"><option value="25|kg|Mortero de albañilería|kg">Mortero de albañilería · 25 kg/m² (estimación)</option><option value="18|kg|Mortero de enfoscado|kg">Mortero de enfoscado · 18 kg/m²</option><option value="8|kg|Mortero autonivelante|kg">Mortero autonivelante · 8 kg/m² por cm de espesor (ajustar)</option><option value="0.15|sacos|Cemento 25 kg|sacos">Cemento 25 kg · 0,15 sacos/m² (orientativo)</option><option value="0.02|m³|Arena|m³">Arena · 0,02 m³/m² (orientativo)</option><option value="1.05|m³|Hormigón preparado|m³">Hormigón · 1,05 m³/m³</option></optgroup><optgroup label="Acabados y pintura"><option value="0.12|L|Pintura plástica (una mano)|litros">Pintura · 0,12 L/m² por mano</option><option value="1.1|kg|Yeso de guarnecido|kg">Yeso · 1,1 kg/m² por mm (ajustar)</option><option value="1.05|m²|Malla de fibra de vidrio|m²">Malla fibra vidrio · 1,05 m²/m²</option></optgroup></select></label><label>Medición / cantidad<input name="calcQuantity" type="number" min="0.001" step="0.001" placeholder="15" required></label><label>Consumo por unidad de obra<input name="calcRate" type="number" min="0.0001" step="0.001" value="33" required></label><label>Merma (%)<input name="calcWaste" type="number" min="0" max="100" step="0.1" value="5"></label><label>Precio por unidad (€), opcional<input name="calcPrice" type="number" min="0" step="0.01" value="0" placeholder="0"></label></div><div class="live-total" id="catalogCalcResult">Selecciona un material e introduce la cantidad para calcular.</div><button type="button" class="primary-button" data-action="calculate-catalog-material">Calcular y guardar en la obra</button><p class="formula-note">Fórmula: cantidad de obra × consumo × (1 + merma/100). Para productos vendidos en sacos, cajas o palés, revisa el formato comercial antes de comprar.</p></section><label>Medición de origen (opcional)<select name="measurementId"><option value="">Material independiente, sin medición</option>'+opts+'</select></label><label>Dicta el material<textarea name="voiceText" rows="2" placeholder="Ej. Para 15 metros cuadrados de tabique necesito ladrillo hueco doble"></textarea></label><div class="voice-actions"><button type="button" class="small-button" data-action="voice-material">🎙 Dictar con voz</button><button type="button" class="small-button" data-action="parse-material">Rellenar campos</button></div><div class="form-grid"><label>Material<input name="name" required maxlength="100" placeholder="Ej. Mortero de cemento"></label><label>Unidad del material<input name="materialUnit" required maxlength="20" placeholder="kg, sacos, ud, m²..."></label><label>Consumo por unidad de medición<input name="consumption" type="number" min="0" step="0.001" value="1"></label><label>Cantidad manual<input name="quantity" type="number" min="0" step="0.001" placeholder="30"></label><label>Precio por unidad (€)<input name="unitPrice" type="number" min="0" step="0.01" value="0"></label><label>Merma (%)<input name="waste" type="number" min="0" max="100" step="0.1" value="5"></label></div><div class="live-total" id="materialLiveTotal">Selecciona una medición o introduce una cantidad.</div><button class="primary-button" type="submit">＋ Guardar material manual</button></form></section><section class="module-panel"><div class="panel-heading"><div><h3>Materiales de esta obra</h3><p>'+d.materials.length+' materiales guardados.</p></div></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Material</th><th>Cantidad necesaria</th><th>Merma</th><th>€/ud</th><th>Coste</th><th>Origen</th><th>Acciones</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Todavía no has añadido materiales. Usa la calculadora o introduce un material manualmente.</p>')+'</section>';
}
function renderBudget(){
 const d=dataFor(),rows=d.budget.map(b=>'<tr><td>'+esc(b.name)+'</td><td>'+esc(b.unit)+'</td><td>'+fmt(b.quantity)+'</td><td>'+fmt(b.unitPrice)+' €</td><td><strong>'+fmt(b.quantity*b.unitPrice)+' €</strong></td><td><button class="table-action danger-text" data-action="delete-budget" data-id="'+b.id+'">Borrar</button></td></tr>').join('');
 const total=d.budget.reduce((sum,b)=>sum+b.quantity*b.unitPrice,0);
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Presupuesto de obra</h3><p>Introduce cualquier partida a mano o dicta su descripción, cantidad y precio.</p></div><strong class="budget-total">'+fmt(total)+' €</strong></div><form id="budgetForm" class="data-form"><label>Dictado o descripción rápida<textarea name="voiceText" rows="2" placeholder="Ej. Colocación de azulejo, 45 metros cuadrados, a 22 euros"></textarea></label><div class="voice-actions"><button type="button" class="small-button" data-action="voice-budget">🎙 Dictar con voz</button><button type="button" class="small-button" data-action="parse-budget">Rellenar campos</button></div><label>Descripción de la partida<input name="name" required maxlength="120" placeholder="Ej. Colocación de pavimento"></label><div class="form-grid"><label>Unidad<input name="unit" required maxlength="15" placeholder="m², m³, ml, ud, saco..."></label><label>Cantidad<input name="quantity" type="number" min="0" step="0.001" required placeholder="45"></label><label>Precio unitario (€)<input name="unitPrice" type="number" min="0" step="0.01" required placeholder="22,00"></label></div><div class="live-total" id="budgetLiveTotal">Importe de la partida: 0,00 €</div><button class="primary-button" type="submit">＋ Añadir partida y calcular</button></form></section><section class="module-panel"><div class="panel-heading"><div><h3>Resumen económico</h3><p>'+d.budget.length+' partidas</p></div><strong class="budget-total">'+fmt(total)+' €</strong></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Partida</th><th>Ud.</th><th>Cantidad</th><th>Precio unitario</th><th>Importe</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Añade partidas para calcular el presupuesto.</p>')+'<p class="formula-note">Importe = cantidad × precio unitario. No se aplica IVA, gastos generales ni beneficio industrial automáticamente.</p></section>';
}
function parseQuickEntry(value){
 const text=String(value||'').toLowerCase().replace(/(\d+)\s*euros?\s+con\s+(\d{1,2})/g,(_,a,b)=>a+'.'+b);
 const q=text.match(/(\d+(?:[.,]\d+)?)\s*(sacos?|uds?|unidades?|kg|kilos?|g|gramos?|toneladas?|m²|m2|metros? cuadrados?|m³|m3|metros? cúbicos?|ml|metros? lineales?|litros?|l|cajas?|palets?|rollos?|botes?|latas?|horas?|jornadas?)/i);
 let p=text.match(/(?:a|por|precio(?: unitario)?(?: de)?|cada uno a|cada una a)\s*(\d+(?:[.,]\d+)?)/i);
 if(!p)p=text.match(/(\d+(?:[.,]\d+)?)\s*(?:euros?|€)/i);
 let name=text;if(q)name=name.replace(q[0],' ');if(p)name=name.replace(p[0],' ');
 name=name.replace(/\b(cada|uno|una|el|la|por|a|precio|unitario|euros?)\b/g,' ').replace(/\s+/g,' ').replace(/^[\s,.-]+|[\s,.-]+$/g,'');
 return {name,quantity:q?q[1].replace(',','.'): '',unit:q?q[2]:'',unitPrice:p?p[1].replace(',','.'):''};
}
let activeVoiceRecognition=null;
let activeVoiceFormId=null;
let voiceFinalText='';
function startVoiceEntry(formId){
 const form=document.getElementById(formId),field=form?.elements.namedItem('voiceText');if(!field)return;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){field.focus();alert('El dictado integrado no está disponible. Pulsa el micrófono del teclado Android para dictar en este campo.');return}
 if(activeVoiceRecognition){if(activeVoiceFormId===formId){activeVoiceRecognition.stop();return}activeVoiceRecognition.stop()}
 try{
  const recognition=new Speech();activeVoiceRecognition=recognition;activeVoiceFormId=formId;voiceFinalText=field.value.trim();
  recognition.lang='es-ES';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
  const button=form.querySelector('[data-action^="voice-"]');
  const stopButton=form.querySelector('[data-action^="voice-"]');
  if(button){button.textContent='■ Parar y rellenar';button.disabled=false;button.classList.add('recording')}
  field.placeholder='Escuchando… habla con calma. Pulsa «Parar y rellenar» cuando termines.';
  field.dataset.voiceInterim='';
  recognition.onresult=event=>{
   let interim='';
   for(let i=event.resultIndex;i<event.results.length;i++){
    const transcript=event.results[i][0].transcript;
    if(event.results[i].isFinal)voiceFinalText+=(voiceFinalText?' ':'')+transcript;
    else interim+=transcript;
   }
   field.value=(voiceFinalText+(interim?' '+interim:'')).trim();
   field.dataset.voiceInterim=interim;
  };
  recognition.onerror=event=>{
   if(event.error==='not-allowed'||event.error==='service-not-allowed')alert('No hay permiso para usar el micrófono. Revisa los permisos del navegador.');
   else if(event.error!=='no-speech'&&event.error!=='aborted')alert('Problema con el reconocimiento de voz: '+event.error);
  };
  recognition.onend=()=>{
   if(activeVoiceRecognition!==recognition)return;
   const finalText=field.value.trim();activeVoiceRecognition=null;activeVoiceFormId=null;
   if(button){button.textContent='🎙 Dictar con voz';button.classList.remove('recording')}
   field.placeholder='Puedes dictar una descripción completa y después revisar los campos.';
   if(finalText){field.value=finalText;if(formId==='measurementForm')applyMeasurementSpeech();else applyQuickEntry(formId)}
  };
  recognition.start();field.focus();
 }catch(error){activeVoiceRecognition=null;activeVoiceFormId=null;field.focus();alert('No se pudo iniciar el micrófono. Comprueba los permisos del navegador.')}
}

function applyQuickEntry(formId){
 const form=document.getElementById(formId);if(!form)return;const speech=String(form.elements.namedItem('voiceText').value||'').toLowerCase().replace(/,/g,'.'),parsed=parseQuickEntry(speech);
 const mapping=formId==='materialForm'?{name:parsed.name,quantity:parsed.quantity,materialUnit:parsed.unit,unitPrice:parsed.unitPrice}:{name:parsed.name,quantity:parsed.quantity,unit:parsed.unit,unitPrice:parsed.unitPrice};
 Object.entries(mapping).forEach(([key,value])=>{const input=form.elements.namedItem(key);if(input&&value)input.value=value});
 if(formId==='materialForm'){
  const rate=speech.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|g|gramos?|sacos?|litros?|l|uds?|unidades?)\s*(?:por|\/|cada)\s*(?:cada\s*)?(?:m²|m2|metro cuadrado|metro cuadrada|m³|m3|metro cubico|metro cúbico|ml|metro lineal)/i);
  if(rate){const c=form.elements.namedItem('consumption');if(c)c.value=rate[1];const unit=form.elements.namedItem('materialUnit');if(unit)unit.value=rate[2]}
  const select=form.elements.namedItem('measurementId'),measurements=dataFor()?.measurements||[];
  const match=measurements.find(m=>speech.includes(String(m.name).toLowerCase()))||(measurements.length===1?measurements[0]:null);
  if(select&&match)select.value=match.id;
  updateMaterialLinkedTotal();
 }else updateLiveTotal(formId);
}
function updateCatalogMaterialPreview(){const f=$('#materialForm');if(!f)return;const amount=num(f.elements.namedItem('calcQuantity').value),rate=num(f.elements.namedItem('calcRate').value),waste=num(f.elements.namedItem('calcWaste').value),price=num(f.elements.namedItem('calcPrice').value),kind=f.elements.namedItem('calcKind').value,unit={area:'m²',volume:'m³',length:'ml',units:'ud'}[kind],parts=String(f.elements.namedItem('catalogMaterial').value).split('|'),materialUnit=parts[3]||parts[1]||'ud',total=Math.ceil(amount*rate*(1+waste/100)*100)/100,out=$('#catalogCalcResult');if(out)out.textContent=amount>0&&rate>0?'Resultado estimado: '+fmt(total)+' '+materialUnit+' · Merma incluida: '+fmt(waste)+' %'+(price>0?' · Coste: '+fmt(total*price)+' €':''):'Introduce cantidad y consumo para ver el cálculo.'}
function updateMaterialLinkedTotal(){
 const form=document.getElementById('materialForm');if(!form)return;
 const d=dataFor(),measurement=d?.measurements.find(m=>m.id===form.elements.namedItem('measurementId').value),cons=num(form.elements.namedItem('consumption').value),manual=num(form.elements.namedItem('quantity').value),waste=num(form.elements.namedItem('waste').value),price=num(form.elements.namedItem('unitPrice').value);
 const base=measurement?measurement.result*cons:manual,total=base*(1+waste/100),out=document.getElementById('materialLiveTotal');
 if(out)out.textContent=(measurement?'Necesitas '+fmt(total)+' '+(form.elements.namedItem('materialUnit').value||'unidades')+' para «'+measurement.name+'» · ':'Cantidad estimada: ')+fmt(total)+' · Coste: '+fmt(total*price)+' €';
}
function updateLiveTotal(formId){
 const form=document.getElementById(formId);if(!form)return;
 const q=num(form.elements.namedItem('quantity')?.value),p=num(form.elements.namedItem('unitPrice')?.value),w=num(form.elements.namedItem('waste')?.value),total=q*(formId==='materialForm'?1+w/100:1)*p;
 const out=document.getElementById(formId==='materialForm'?'materialLiveTotal':'budgetLiveTotal');if(out)out.textContent=(formId==='materialForm'?'Coste estimado: ':'Importe de la partida: ')+fmt(total)+' €';
}

function renderReports(){
 const d=dataFor(),p=project(),total=d.budget.reduce((s,b)=>s+b.quantity*b.unitPrice,0);
 return '<section class="module-panel report-sheet" id="printReport"><div class="panel-heading"><div><p class="eyebrow">LQDD OBRA AI</p><h3>Informe del proyecto</h3><p>'+esc(p.name)+' · '+esc(p.location||'Ubicación no indicada')+'</p></div><span class="beta-tag">RESUMEN ACTUAL</span></div><div class="report-kpis"><div><small>Mediciones</small><strong>'+d.measurements.length+'</strong></div><div><small>Materiales</small><strong>'+d.materials.length+'</strong></div><div><small>Partidas</small><strong>'+d.budget.length+'</strong></div><div><small>Presupuesto</small><strong>'+fmt(total)+' €</strong></div></div><h4>Mediciones</h4>'+(d.measurements.length?'<ul>'+d.measurements.map(m=>'<li>'+esc(m.name)+': '+fmt(m.result)+' '+esc(m.unit)+'</li>').join('')+'</ul>':'<p>Sin mediciones registradas.</p>')+'<h4>Materiales</h4>'+(d.materials.length?'<ul>'+d.materials.map(m=>'<li>'+esc(m.name)+': '+fmt(m.calculated)+' '+esc(m.materialUnit)+'</li>').join('')+'</ul>':'<p>Sin cálculos de materiales.</p>')+'<h4>Presupuesto</h4>'+(d.budget.length?'<ul>'+d.budget.map(b=>'<li>'+esc(b.name)+': '+fmt(b.quantity*b.unitPrice)+' €</li>').join('')+'</ul>':'<p>Sin partidas de presupuesto.</p>')+'<p class="formula-note">Este informe refleja los datos introducidos por el usuario. Revisa las mediciones, rendimientos y precios antes de utilizarlo como documento contractual o de ejecución.</p><div class="form-actions no-print"><button class="primary-button" data-action="print-report">Imprimir / Guardar PDF</button><button class="small-button" data-action="export-project">Exportar datos CSV</button></div></section>';
}
function renderAssistant(){
 const d=dataFor();
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Analizador de planos LQDD</h3><p>Prepara el flujo de análisis automático de planos.</p></div><span class="beta-tag">PRUEBAS GRATUITAS</span></div><div class="assistant-explainer"><strong>Modo de pruebas:</strong> esta versión no llama a ninguna API ni genera costes. La IA real todavía no está conectada. El ejemplo que puedes abrir es ficticio y no procede de tu plano.</div><div class="data-form"><label>Selecciona un plano para preparar la prueba<input id="demoPlanFile" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"></label><p id="demoPlanName" class="field-help">No se envía ni se analiza ningún archivo.</p><div class="form-actions"><button type="button" class="primary-button" data-action="show-analysis-demo">Ver ejemplo de resultado</button><button type="button" class="small-button" data-action="run-checks">Revisar datos del proyecto</button></div></div><div id="analysisDemo" class="assistant-results"></div><div id="assistantResults" class="assistant-results">'+assistantChecks(d)+'</div></section>';
}
function assistantChecks(d){
 const issues=[];
 if(!d.measurements.length)issues.push('No hay mediciones registradas.');
 d.measurements.forEach(m=>{if(m.result<=0)issues.push('La medición «'+m.name+'» da cero o un valor no válido. Comprueba sus dimensiones.');if(m.unit==='m³'&&(!m.height||m.height<=0))issues.push('La medición «'+m.name+'» necesita altura o espesor para calcular volumen.')});
 d.materials.forEach(m=>{if(!d.measurements.some(x=>x.id===m.measurementId))issues.push('El material «'+m.name+'» está vinculado a una medición eliminada.')});
 if(!issues.length)return '<p class="check-ok">No se han detectado incoherencias básicas en los datos guardados. Esto no sustituye una revisión técnica.</p>';
 return '<ul class="check-list">'+issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
}
async function openDb(){
 return new Promise((resolve,reject)=>{
  if(!('indexedDB'in window)){reject(new Error('IndexedDB no disponible'));return}
  const request=indexedDB.open('lqdd-obra-ai-db',2);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('files')){const store=db.createObjectStore('files',{keyPath:'id',autoIncrement:true});store.createIndex('projectId','projectId',{unique:false})}};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
async function saveFile(projectId,file){
 const db=await openDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite');tx.objectStore('files').add({projectId,name:file.name,type:file.type,size:file.size,addedAt:new Date().toISOString(),blob:file});
  tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};
 });
}
async function deleteProjectFiles(projectId){const files=await getFiles(projectId);for(const file of files)await deleteFile(file.id)}
async function getFiles(projectId){
 const db=await openDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readonly'),request=tx.objectStore('files').index('projectId').getAll(projectId);
  request.onsuccess=()=>{db.close();resolve(request.result||[])};request.onerror=()=>{db.close();reject(request.error)};
 });
}
async function deleteFile(id){
 const db=await openDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(Number(id));
  tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};
 });
}
let planAnalysisBusy=false;
function classifyPlanText(text){
 const clean=String(text||'').replace(/\r/g,'\n');
 const lines=clean.split(/\n+/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
 const flat=clean.replace(/[\n\t]+/g,' ').replace(/\s+/g,' ').trim();
 const rooms=[],roomKeys=new Set(),openings=[],walls=[],notes=[];
 const roomRx=/\b(sal[oó]n(?:\s*[-–]\s*(?:cocina|comedor))?|comedor|cocina|dormitorio(?:\s*\d+)?|habitaci[oó]n(?:\s*\d+)?|ba[nñ]o|aseo|distribuidor|pasillo|lavadero|terraza|porche|garaje)\b/gi;
 const roomMatches=[...flat.matchAll(roomRx)];
 for(let i=0;i<roomMatches.length;i++){
  const match=roomMatches[i],start=match.index+match[0].length,end=i+1<roomMatches.length?roomMatches[i+1].index:Math.min(flat.length,start+180);
  const segment=flat.slice(start,end);
  const areaMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*m(?:²|2|\*)/i);
  const dimMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*m\b/i);
  const area=areaMatch?Number(areaMatch[1].replace(',','.')):null;
  const length=dimMatch?Number(dimMatch[1].replace(',','.')):null;
  const width=dimMatch?Number(dimMatch[2].replace(',','.')):null;
  const name=match[0].replace(/\s*[-–]\s*/g,'-').replace(/\s+/g,' ').trim();
  const roomKey=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s–-]+/g,'');
  if(!roomKeys.has(roomKey)){
   roomKeys.add(roomKey);rooms.push({name,area:area>0&&area<1000?area:null,length:length>0?length:null,width:width>0?width:null,source:(match[0]+' '+segment).trim()});
  }else if(area>0&&area<1000){
   const existing=rooms.find(room=>room.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s–-]+/g,'')===roomKey);if(existing&&!existing.area){existing.area=area;existing.length=length>0?length:existing.length;existing.width=width>0?width:existing.width;existing.source=(match[0]+' '+segment).trim()}
  }
 }
 const addUnique=(target,value)=>{const v=String(value||'').trim(),key=v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[“”«»"']/g,'').replace(/[^a-z0-9]+/g,' ').trim();if(v&&!target.some(item=>String(item).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[“”«»"']/g,'').replace(/[^a-z0-9]+/g,' ').trim()===key))target.push(v)};
 for(const line of lines){
  if(/\b(escala|normativa|nota|observaci[oó]n|cota)\b/i.test(line))addUnique(notes,line.slice(0,180));
 }
 const clauses=flat.split(/\s*[•·]\s*|(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean);
 const countWords={uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
 for(const clause of clauses){
  const counts=[...clause.matchAll(/\b(\d+|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(puertas?|ventanas?|tabiques?)\b/gi)];
  let hasDoor=false,hasWindow=false,hasWall=false;
  for(const item of counts){
   const amount=countWords[item[1].toLowerCase()]||Number(item[1]),kind=item[2].toLowerCase();
   if(kind.startsWith('puerta')){addUnique(openings,amount+' '+(amount===1?'puerta':'puertas'));hasDoor=true}
   else if(kind.startsWith('ventana')){addUnique(openings,amount+' '+(amount===1?'ventana':'ventanas'));hasWindow=true}
   else{addUnique(walls,amount+' '+(amount===1?'tabique':'tabiques'));hasWall=true}
  }
  if(/\bpuerta\b/i.test(clause)&&!hasDoor)addUnique(openings,'Puerta · revisar tipo, posición y sentido de apertura en el dibujo');
  if(/\bventana\b/i.test(clause)&&!hasWindow)addUnique(openings,'Ventana · revisar tipo, posición y dimensiones en el dibujo');
  if(/\bmuro exterior\b/i.test(clause))addUnique(walls,'Muro exterior · línea de cerramiento exterior');
  if(/\btabique interior\b/i.test(clause))addUnique(walls,'Tabique interior · distribución interior');
  if(/\btabique\b/i.test(clause)&&!hasWall&&!/tabique interior/i.test(clause))addUnique(walls,'Tabique · espesor y trazado por comprobar');
  if(/\b(fachada|cerramiento|pilar|columna)\b/i.test(clause))addUnique(walls,clause.match(/\b(fachada|cerramiento|pilar|columna)\b/i)[0]+' · revisar geometría en el dibujo');
 }
 return {rooms:rooms.slice(0,40),openings:openings.slice(0,30),walls:walls.slice(0,30),notes:notes.slice(0,30),dimensions:extractDimensionCandidates(text)};
}
function renderPlanAnalysis(name,analysis,file=null){
 const {extracted='',pagesRead=0,usedOcr=false,ocrConfidence=null}=analysis,clean=extracted.trim(),parsed=classifyPlanText(clean),out=$('#planAnalysis');
 if(!out)return;
 if(file)window.__lqddCurrentPlanFile=file;
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s–_-]+/g,' ').trim();
 const unique=(items,keyFn)=>{const seen=new Set();return items.filter(item=>{const key=keyFn(item);if(!key||seen.has(key))return false;seen.add(key);return true})};
 const rooms=unique(parsed.rooms.map(r=>({...r,name:String(r.name||'').trim()})).filter(r=>r.name),r=>normalize(r.name));
 const openings=unique(parsed.openings.map(v=>String(v).replace(/\s+/g,' ').trim()).filter(Boolean),v=>normalize(v));
 const walls=unique(parsed.walls.map(v=>String(v).replace(/\s+/g,' ').trim()).filter(Boolean),v=>normalize(v));
 const roomRows=rooms.map((r,i)=>{
  const area=r.area||(r.length&&r.width?Number((r.length*r.width).toFixed(2)):'');
  const checked=!!(r.area||(r.length&&r.width));
  return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="roomSelected" value="'+i+'" '+(checked?'checked':'')+'><span><strong>'+esc(r.name)+'</strong><small>'+(r.area?'Superficie detectada':'Superficie pendiente de revisar')+'</small></span></label><div class="plan-room-fields"><label>Largo (m)<input type="number" name="roomLength_'+i+'" min="0" step="0.01" value="'+(r.length||'')+'" placeholder="—"></label><label>Ancho (m)<input type="number" name="roomWidth_'+i+'" min="0" step="0.01" value="'+(r.width||'')+'" placeholder="—"></label><label>Superficie (m²)<input type="number" name="roomArea_'+i+'" min="0" step="0.01" value="'+area+'" placeholder="—"></label></div></div>';
 }).join('');
 const doorItems=openings.filter(v=>/puerta/i.test(v)),windowItems=openings.filter(v=>/ventana/i.test(v)),otherOpenings=openings.filter(v=>!/puerta|ventana/i.test(v));
 const openingRowsFor=(items,kind)=>items.map((item,i)=>{
  const match=item.match(/(\d+)\s+(puertas?|ventanas?)/i),qty=match?Number(match[1]):1;
  return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="openingSelected" value="'+kind+'-'+i+'" checked><span><strong>'+esc(kind)+'</strong><small>'+esc(item)+' · ubicación por confirmar sobre el dibujo</small></span></label><label>Unidades<input type="number" name="openingQty_'+kind+'_'+i+'" min="1" step="1" value="'+qty+'"></label></div>';
 }).join('');
 const doorRows=openingRowsFor(doorItems,'Puerta'),windowRows=openingRowsFor(windowItems,'Ventana'),otherRows=openingRowsFor(otherOpenings,'Hueco');
 const wallRows=walls.map((item,i)=>'<div class="plan-review-row plan-text-row"><div><strong>Elemento constructivo '+(i+1)+'</strong><small>'+esc(item)+'</small></div><span class="plan-review-status">Referencia textual · medir en editor</span></div>').join('');
 const details=(id,title,count,body)=>'<details class="plan-accordion" id="'+id+'"><summary><span>'+title+'</span><b>'+count+'</b></summary><div class="plan-accordion-body">'+body+'</div></details>';
 const dims=parsed.dimensions.slice(0,40);
 out.innerHTML='<div class="plan-result-header"><div><h3>Resultado de lectura</h3><p>'+esc(name)+' · '+pagesRead+' página(s) · '+(usedOcr?'OCR y texto digital':'texto digital')+(ocrConfidence!==null?' · confianza OCR '+Math.round(ocrConfidence)+' %':'')+'</p></div><span class="beta-tag">REVISABLE</span></div><div class="plan-result-note">Datos agrupados por tipo. Abre únicamente el apartado que quieras revisar. Las referencias extraídas del texto no se consideran ubicaciones confirmadas hasta comprobarlas en el dibujo.</div><div class="plan-editor-launch"><button type="button" class="primary-button" data-action="open-plan-editor">✎ Abrir editor gráfico del plano</button><small>Añade y corrige tabiques, puertas y ventanas sobre el dibujo.</small></div><form id="planReviewForm" class="data-form"><input type="hidden" name="sourcePlan" value="'+esc(name)+'">'+details('plan-rooms','Estancias',rooms.length,roomRows?'<p class="field-help">Corrige largo, ancho o superficie. Solo se guardarán las estancias marcadas.</p><div class="plan-review-list">'+roomRows+'</div>':'<p class="empty-projects">No se han identificado estancias con suficiente claridad.</p>')+details('plan-doors','Puertas',doorItems.length,doorRows?'<p class="field-help">Revisa unidades, posición y sentido de apertura en el editor.</p><div class="plan-review-list">'+doorRows+'</div>':'<p class="empty-projects">No se han detectado puertas en el texto.</p>')+details('plan-windows','Ventanas',windowItems.length,windowRows?'<p class="field-help">Revisa unidades y posición en el editor gráfico.</p><div class="plan-review-list">'+windowRows+'</div>':'<p class="empty-projects">No se han detectado ventanas en el texto.</p>')+details('plan-other-openings','Otros huecos',otherOpenings.length,otherRows?'<div class="plan-review-list">'+otherRows+'</div>':'<p class="empty-projects">Sin otros huecos detectados.</p>')+details('plan-walls','Tabiques, muros y elementos',walls.length,wallRows?'<p class="field-help">Estas son referencias encontradas en el texto, no mediciones gráficas. Corrige o dibuja su trazado en el editor.</p><div class="plan-review-list">'+wallRows+'</div>':'<p class="empty-projects">No se han detectado descripciones de tabiques o muros.</p>')+details('plan-dimensions','Cotas y dimensiones',dims.length,dims.length?'<div class="dimension-chips">'+dims.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>':'<p class="empty-projects">No se encontraron cotas claras.</p>')+details('plan-original','Texto original del documento','i',clean?'<pre class="extracted-plan-text">'+esc(clean.slice(0,14000))+'</pre>':'<p class="empty-projects">No se ha podido extraer texto legible.</p>')+'<div class="live-total" id="planReviewTotal">Revisa los datos y guarda solo lo que necesites.</div><button class="primary-button" type="submit">Guardar datos seleccionados</button></form>';
 out.scrollIntoView({behavior:'smooth',block:'start'});
}
async function openPlanEditor(file){
 if(!file?.blob){alert('No se encuentra el archivo original del plano. Vuelve a abrirlo desde la lista de documentos.');return}
 let editor=$('#planGraphicEditor');
 if(editor){editor.scrollIntoView({behavior:'smooth',block:'center'});return}
 editor=document.createElement('section');editor.id='planGraphicEditor';editor.className='module-panel plan-graphic-editor';
 editor.innerHTML='<div class="panel-heading"><div><h3>Editor gráfico del plano</h3><p>Marca correcciones directamente sobre el dibujo. El PDF original se conserva intacto.</p></div><button type="button" class="small-button" data-editor-close>Cerrar</button></div><div class="plan-editor-toolbar"><button type="button" class="active" data-editor-tool="select">Seleccionar / mover</button><button type="button" data-editor-tool="wall">＋ Tabique</button><button type="button" data-editor-tool="door">＋ Puerta</button><button type="button" data-editor-tool="window">＋ Ventana</button><button type="button" class="danger-button" data-editor-delete>Eliminar seleccionado</button><button type="button" class="primary-button" data-editor-save>Guardar cambios</button></div><p class="field-help">Selecciona un elemento para moverlo. Para dibujar un tabique, arrastra sobre el plano. Para añadir puertas o ventanas, toca su ubicación.</p><div class="plan-editor-stage"><canvas class="plan-editor-canvas"></canvas><svg class="plan-editor-overlay" viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label="Capa editable de elementos del plano"></svg></div><p class="plan-editor-feedback" aria-live="polite">Cargando dibujo…</p><p class="field-help">Las marcas se guardan como una capa editable asociada al documento; no modifican los píxeles ni las líneas originales del PDF.</p>';
 $('#planAnalysis')?.append(editor);
 const canvas=editor.querySelector('canvas'),ctx=canvas.getContext('2d'),svg=editor.querySelector('svg');
 let elements=Array.isArray(file.analysis?.editorElements)?file.analysis.editorElements.map(x=>({...x})):[],tool='select',selected=null,drawing=null,moving=null,renderWidth=1000,renderHeight=1000;
 const feedback=message=>{const el=editor.querySelector('.plan-editor-feedback');if(el)el.textContent=message};
 const point=e=>{const r=svg.getBoundingClientRect();return{x:Math.max(0,Math.min(1000,(e.clientX-r.left)/r.width*1000)),y:Math.max(0,Math.min(1000,(e.clientY-r.top)/r.height*1000))}};
 const drawElements=()=>{
  svg.innerHTML=elements.map(item=>{
   const active=item.id===selected,stroke=active?'#ffb84d':'#39d6bb';
   if(item.type==='wall')return '<line data-id="'+esc(item.id)+'" x1="'+item.x1+'" y1="'+item.y1+'" x2="'+item.x2+'" y2="'+item.y2+'" stroke="'+stroke+'" stroke-width="'+(active?9:6)+'" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
   if(item.type==='door')return '<g data-id="'+esc(item.id)+'"><circle cx="'+item.x1+'" cy="'+item.y1+'" r="13" fill="#ffb84d" fill-opacity=".2" stroke="'+stroke+'" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="M '+(item.x1-10)+' '+(item.y1+10)+' L '+(item.x1+10)+' '+(item.y1-10)+'" stroke="'+stroke+'" stroke-width="4" vector-effect="non-scaling-stroke"/></g>';
   return '<g data-id="'+esc(item.id)+'"><rect x="'+(item.x1-12)+'" y="'+(item.y1-12)+'" width="24" height="24" fill="#39a9ff" fill-opacity=".22" stroke="'+stroke+'" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="M '+(item.x1-12)+' '+item.y1+' H '+(item.x1+12)+'" stroke="'+stroke+'" stroke-width="3" vector-effect="non-scaling-stroke"/></g>';
  }).join('');
 };
 const setTool=next=>{tool=next;editor.querySelectorAll('[data-editor-tool]').forEach(b=>b.classList.toggle('active',b.dataset.editorTool===tool));feedback(({select:'Selecciona una marca para moverla.',wall:'Arrastra sobre el dibujo para trazar un tabique.',door:'Toca el dibujo donde está la puerta.',window:'Toca el dibujo donde está la ventana.'})[tool])};
 try{
  if(file.blob.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   const pdfjs=await loadPdfJs(),pdf=await pdfjs.getDocument({data:await file.blob.arrayBuffer()}).promise,page=await pdf.getPage(1),viewport=page.getViewport({scale:1.6});
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);renderWidth=canvas.width;renderHeight=canvas.height;
   await page.render({canvasContext:ctx,viewport}).promise;page.cleanup?.();await pdf.destroy?.();
  }else{
   const bitmap=await createImageBitmap(file.blob);renderWidth=bitmap.width;renderHeight=bitmap.height;canvas.width=renderWidth;canvas.height=renderHeight;ctx.drawImage(bitmap,0,0);bitmap.close();
  }
  editor.querySelector('.plan-editor-stage').style.aspectRatio=renderWidth+'/'+renderHeight;
  drawElements();setTool('select');feedback('Plano cargado. Añade o corrige elementos y pulsa «Guardar cambios».');
 }catch(error){feedback('No se pudo representar el plano: '+(error.message||error));return}
 editor.querySelectorAll('[data-editor-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.editorTool)));
 editor.querySelector('[data-editor-close]').addEventListener('click',()=>editor.remove());
 editor.querySelector('[data-editor-delete]').addEventListener('click',()=>{if(!selected){feedback('Selecciona primero un elemento.');return}elements=elements.filter(x=>x.id!==selected);selected=null;drawElements();feedback('Elemento eliminado de la capa de edición.');});
 editor.querySelector('[data-editor-save]').addEventListener('click',async()=>{
  try{file.analysis={...(file.analysis||{}),editorElements:elements,editorUpdatedAt:new Date().toISOString()};await saveFileAnalysis(file.id,file.analysis);feedback('Cambios guardados en este documento. El plano original permanece intacto.');}
  catch(error){feedback('No se pudieron guardar los cambios: '+(error.message||error));}
 });
 svg.addEventListener('pointerdown',e=>{
  e.preventDefault();const p=point(e),target=e.target.closest('[data-id]');
  if(tool==='select'){
   selected=target?.dataset.id||null;
   if(selected){const item=elements.find(x=>x.id===selected);moving={id:selected,start:p,original:{...item}};svg.setPointerCapture?.(e.pointerId);}
   drawElements();return;
  }
  if(tool==='door'||tool==='window'){
   const item={id:uid(),type:tool,x1:p.x,y1:p.y,x2:p.x,y2:p.y};elements.push(item);selected=item.id;drawElements();return;
  }
  if(tool==='wall'){const item={id:uid(),type:'wall',x1:p.x,y1:p.y,x2:p.x,y2:p.y};elements.push(item);selected=item.id;drawing=item;svg.setPointerCapture?.(e.pointerId);drawElements();}
 });
 svg.addEventListener('pointermove',e=>{
  const p=point(e);
  if(drawing){drawing.x2=p.x;drawing.y2=p.y;drawElements();return}
  if(moving){const item=elements.find(x=>x.id===moving.id);if(!item)return;const dx=p.x-moving.start.x,dy=p.y-moving.start.y;item.x1=moving.original.x1+dx;item.y1=moving.original.y1+dy;if(item.type==='wall'){item.x2=moving.original.x2+dx;item.y2=moving.original.y2+dy}drawElements();}
 });
 const finish=()=>{if(drawing){if(Math.hypot(drawing.x2-drawing.x1,drawing.y2-drawing.y1)<4)elements=elements.filter(x=>x.id!==drawing.id);drawing=null;}moving=null;drawElements()};
 svg.addEventListener('pointerup',finish);svg.addEventListener('pointercancel',finish);
 editor.scrollIntoView({behavior:'smooth',block:'center'});
}
async function saveFileAnalysis(id,analysis){
 const db=await openDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),request=store.get(Number(id));
  request.onsuccess=()=>{if(request.result){request.result.analysis=analysis;store.put(request.result)}};
  tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};
 });
}
function extractDimensionCandidates(text){
 const matches=[...text.matchAll(/\b\d{1,4}(?:[.,]\d{1,3})?\s*(?:mm|cm|m)\b|\b\d{1,4}(?:[.,]\d{1,3})?\s*[x×]\s*\d{1,4}(?:[.,]\d{1,3})?\s*(?:mm|cm|m)?/gi)].map(m=>m[0].replace(/\s+/g,' ').trim());
 return [...new Set(matches)].slice(0,100);
}
async function loadPdfJs(){
 const mod=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs');
 mod.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
 return mod;
}
async function loadOcr(){
 if(window.Tesseract?.createWorker)return window.Tesseract;
 if(window.__lqddOcrLoading)return window.__lqddOcrLoading;
 window.__lqddOcrLoading=new Promise((resolve,reject)=>{
  const existing=document.querySelector('script[data-lqdd-tesseract]');
  if(existing){existing.addEventListener('load',()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(new Error('Tesseract se cargó sin la función createWorker.')),{once:true});existing.addEventListener('error',()=>reject(new Error('No se pudo descargar el motor OCR. Comprueba la conexión.')),{once:true});return}
  const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.async=true;script.dataset.lqddTesseract='true';
  script.onload=()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(new Error('El motor OCR no ha expuesto createWorker. Recarga la aplicación y vuelve a intentarlo.'));
  script.onerror=()=>reject(new Error('No se pudo descargar el motor OCR. Comprueba la conexión.'));
  document.head.append(script);
 });
 try{return await window.__lqddOcrLoading}finally{window.__lqddOcrLoading=null}
}
async function createSpanishOcrWorker(){
 const api=await loadOcr();
 return api.createWorker('spa',1,{
  workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
  langPath:'https://tessdata.projectnaptha.com/4.0.0',
  corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'
 });
}
async function analyzePlanFile(file){
 const {id,name,blob}=file,out=$('#planAnalysis');if(!out||planAnalysisBusy)return;
 if(file.analysis){renderPlanAnalysis(name,file.analysis,file);return}
 if(blob.size>20*1024*1024){alert('El archivo supera el límite de 20 MB.');return}
 planAnalysisBusy=true;
 const showProgress=(message)=>{out.innerHTML='<div class="assistant-explainer">'+esc(message)+'</div>';};
 try{
  let extracted='',pagesRead=0,usedOcr=false;const ocrConfidences=[];
  if(blob.type==='application/pdf'||/\.pdf$/i.test(name)){
   const pdfjs=await loadPdfJs();const pdf=await pdfjs.getDocument({data:await blob.arrayBuffer()}).promise;
   const worker=await createSpanishOcrWorker();usedOcr=true;
   try{
    for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
     showProgress('Leyendo página '+pageNo+' de '+pdf.numPages+' de «'+name+'». Se combina el texto digital con OCR para incluir anotaciones escaneadas.');
     await new Promise(resolve=>setTimeout(resolve,0));
     const page=await pdf.getPage(pageNo);const textContent=await page.getTextContent();
     const digitalText=textContent.items.map(item=>item.str||'').join(' ').trim();
     const viewport=page.getViewport({scale:1.9});const canvas=document.createElement('canvas');
     canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     await page.render({canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport}).promise;
     const result=await worker.recognize(canvas);const ocrText=String(result.data.text||'').trim();
     const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
     extracted+='\n[PÁGINA '+pageNo+' · TEXTO DIGITAL]\n'+digitalText+'\n[PÁGINA '+pageNo+' · OCR]\n'+ocrText;
     pagesRead++;canvas.width=0;canvas.height=0;page.cleanup?.();
    }
   }finally{await worker.terminate();}
   await pdf.destroy?.();
  }else{
   usedOcr=true;showProgress('Preparando la imagen «'+name+'» para reconocer textos, números y cotas…');
   const worker=await createSpanishOcrWorker();
   try{
    const bitmap=await createImageBitmap(blob);
    try{
     const canvas=document.createElement('canvas');const scale=Math.min(3.5,Math.max(2.2,2800/Math.max(bitmap.width,bitmap.height)));
     canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     showProgress('Reconociendo el contenido de la imagen…');await new Promise(resolve=>setTimeout(resolve,0));
     const result=await worker.recognize(canvas);extracted=String(result.data.text||'');
     const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
     pagesRead=1;canvas.width=0;canvas.height=0;
    }finally{bitmap.close();}
   }finally{await worker.terminate();}
  }
  const averageConfidence=ocrConfidences.length?ocrConfidences.reduce((sum,value)=>sum+value,0)/ocrConfidences.length:null;
  const analysis={extracted:extracted.trim(),pagesRead,usedOcr,ocrConfidence:averageConfidence,ocrPages:ocrConfidences.length,analyzedAt:new Date().toISOString()};
  await saveFileAnalysis(id,analysis);file.analysis=analysis;renderPlanAnalysis(name,analysis,file);
 }catch(error){out.innerHTML='<div class="check-list">No se pudo leer este archivo. Comprueba que el PDF no esté protegido y que tengas conexión para cargar las bibliotecas gratuitas de lectura. Detalle: '+esc(error.message||String(error))+'</div>'}
 finally{planAnalysisBusy=false}
}
async function renderFiles(){
 const list=$('#projectFileList');if(!list||!selectedProjectId)return;
 try{
  const files=await getFiles(selectedProjectId);list.innerHTML='';
  if(!files.length){list.innerHTML='<p class="empty-projects">Todavía no has subido ningún plano o documento.</p>';return}
  files.forEach(file=>{
   const row=document.createElement('div');row.className='file-row';
   const info=document.createElement('div');info.className='file-info';
   const icon=document.createElement('span');icon.className='file-type-icon';icon.textContent=file.type==='application/pdf'?'PDF':'IMG';
   const name=document.createElement('strong');name.textContent=file.name;
   const meta=document.createElement('small');meta.textContent=fmt(file.size/1024/1024)+' MB · '+new Date(file.addedAt).toLocaleDateString('es-ES');
   info.append(icon,name,meta);
   const actions=document.createElement('div');actions.className='file-actions';
    const analyze=document.createElement('button');analyze.type='button';analyze.className='file-open';analyze.textContent='Analizar';analyze.addEventListener('click',()=>analyzePlanFile(file));
   const view=document.createElement('button');view.type='button';view.className='file-open';view.textContent='Ver';view.addEventListener('click',()=>{const url=URL.createObjectURL(file.blob);const opened=window.open(url,'_blank');if(!opened){const a=document.createElement('a');a.href=url;a.download=file.name;a.click()}setTimeout(()=>URL.revokeObjectURL(url),120000)});
   const download=document.createElement('button');download.type='button';download.className='file-open';download.textContent='Descargar';download.addEventListener('click',()=>{const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)});
   const remove=document.createElement('button');remove.type='button';remove.className='file-delete';remove.textContent='Eliminar';remove.addEventListener('click',async()=>{if(confirm('¿Eliminar «'+file.name+'» de este proyecto?')){await deleteFile(file.id);renderFiles()}});
   actions.append(analyze,view,download,remove);row.append(info,actions);list.append(row);
  });
 }catch(error){list.innerHTML='<p class="empty-projects">No se pudo acceder al almacenamiento de archivos de este navegador. Comprueba el espacio disponible.</p>'}
}
workspace.addEventListener('click',event=>{const nav=event.target.closest('[data-view]');if(nav){showView(nav.dataset.view)}});
workspace.addEventListener('input',event=>{const pf=event.target.closest('#planReviewForm');if(pf&&['length','width','height','quantity','unit'].includes(event.target.name)){const unit=pf.elements.namedItem('unit').value,l=num(pf.elements.namedItem('length').value),w=num(pf.elements.namedItem('width').value),h=num(pf.elements.namedItem('height').value),q=num(pf.elements.namedItem('quantity').value)||1,valid=l>0&&((unit==='ml'||unit==='ud')||(unit==='m²'&&w>0)||(unit==='m³'&&w>0&&h>0));const out=$('#planReviewTotal');if(out)out.textContent=valid?'Resultado revisado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Completa las dimensiones necesarias.'}const mf=event.target.closest('#measurementForm');if(mf&&['length','width','height','quantity','unit'].includes(event.target.name))updateMeasurementTotal();const form=event.target.closest('#materialForm');if(form&&['quantity','unitPrice','waste','consumption'].includes(event.target.name))updateMaterialLinkedTotal();const other=event.target.closest('#budgetForm');if(other&&['quantity','unitPrice'].includes(event.target.name))updateLiveTotal(other.id)});
workspace.addEventListener('change',async event=>{if(event.target.closest('#materialForm')&&event.target.name==='catalogMaterial'){const p=String(event.target.value).split('|');const rate=event.target.form.elements.namedItem('calcRate');if(rate)rate.value=p[0]||1;updateCatalogMaterialPreview()}if(event.target.closest('#materialForm')&&event.target.name==='catalogMeasurement'){const form=event.target.form,m=dataFor()?.measurements.find(x=>x.id===event.target.value);if(m){form.elements.namedItem('calcQuantity').value=m.result;form.elements.namedItem('calcKind').value=({'m²':'area','m³':'volume','ml':'length','ud':'units'})[m.unit]||'area';form.elements.namedItem('measurementId').value=m.id}else{form.elements.namedItem('measurementId').value=''}updateCatalogMaterialPreview()}if(event.target.closest('#materialForm')&&['calcQuantity','calcRate','calcWaste','calcPrice','calcKind'].includes(event.target.name))updateCatalogMaterialPreview();if(event.target.closest('#materialForm')&&event.target.name==='measurementId')updateMaterialLinkedTotal();
 if(event.target.id==='demoPlanFile'){const file=event.target.files?.[0];const label=$('#demoPlanName');if(label)label.textContent=file?file.name+' · '+fmt(file.size/1024/1024)+' MB · Solo seleccionado en este dispositivo':'No se envía ni se analiza ningún archivo.';}
 if(event.target.id==='projectFiles'){
  const files=[...event.target.files];for(const file of files){
   if(file.size>20*1024*1024){alert(file.name+' supera el límite de 20 MB.');continue}
   if(!['application/pdf','image/png','image/jpeg'].includes(file.type)){alert('Formato no admitido: '+file.name);continue}
   try{await saveFile(selectedProjectId,file)}catch{alert('No se pudo guardar '+file.name+'. Comprueba el almacenamiento del dispositivo.')}
  }event.target.value='';renderFiles();
 }
});
workspace.addEventListener('submit',event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
 const d=dataFor();if(!d)return;const fd=new FormData(form);
 if(form.id==='planReviewForm'){
  const sourcePlan=String(fd.get('sourcePlan')||''),selectedRooms=[...form.querySelectorAll('input[name="roomSelected"]:checked')],selectedOpenings=[...form.querySelectorAll('input[name="openingSelected"]:checked')],pending=[];
  for(const checkbox of selectedRooms){const i=checkbox.value,area=num(fd.get('roomArea_'+i)),length=num(fd.get('roomLength_'+i)),width=num(fd.get('roomWidth_'+i)),finalArea=length>0&&width>0?Number((length*width).toFixed(2)):(area>0?area:0);if(finalArea<=0){alert('Completa la superficie de '+checkbox.closest('.plan-review-row').querySelector('strong').textContent+'.');return}const roomName=checkbox.closest('.plan-review-row').querySelector('strong').textContent;pending.push({id:uid(),name:roomName,unit:'m²',length:length>0?length:finalArea,width:width>0?width:1,height:0,quantity:1,result:finalArea,sourcePlan,verifiedDimension:(length>0&&width>0?'Dimensiones extraídas: '+fmt(length)+' × '+fmt(width)+' m. ':'')+'Superficie confirmada por el usuario: '+fmt(finalArea)+' m²',reviewed:true,updatedAt:new Date().toISOString()})}
  for(const checkbox of selectedOpenings){const i=checkbox.value.split('-'),kind=i[0],index=i[1],row=checkbox.closest('.plan-review-row'),label=row.querySelector('strong').textContent,qty=num(fd.get('openingQty_'+kind+'_'+index));if(qty<=0){alert('Revisa la cantidad de '+label+'.');return}const openingKind=kind==='Ventana'?'Ventanas':kind==='Puerta'?'Puertas':'Huecos';pending.push({id:uid(),name:openingKind+' · '+label,unit:'ud',length:1,width:1,height:0,quantity:qty,result:qty,sourcePlan,verifiedDimension:'Cantidad detectada en texto; ubicación pendiente de comprobación gráfica',reviewed:true,updatedAt:new Date().toISOString()})}
  if(!pending.length){alert('Marca al menos una estancia para guardar.');return}
  const pendingOpenings=pending.filter(x=>x.unit==='ud'&&/puertas|ventanas|huecos/i.test(x.name));
  d.measurements.push(...pending.filter(x=>!pendingOpenings.includes(x)));
  d.openings.push(...pendingOpenings.map(x=>({id:x.id,name:x.name,kind:/ventanas/i.test(x.name)?'Ventana':/puertas/i.test(x.name)?'Puerta':'Otro',quantity:x.quantity,sourcePlan:x.sourcePlan,reviewed:true,createdAt:x.updatedAt})));if(persistData()){currentView=pendingOpenings.length?'huecos':'mediciones';scopedProjectView=true;renderModule();alert((pending.length-pendingOpenings.length)+' mediciones y '+pendingOpenings.length+' huecos confirmados y guardados en este proyecto.')}
  return;
 }
 if(form.id==='measurementForm'){
  const unit=String(fd.get('unit')),l=num(fd.get('length')),w=num(fd.get('width')),h=num(fd.get('height')),q=num(fd.get('quantity'));
  if(q<=0||(['m²','m³','ml'].includes(unit)&&l<=0)||(['m²','m³'].includes(unit)&&w<=0)||(unit==='m³'&&h<=0)){alert('Introduce dimensiones mayores que cero para la unidad elegida.');return}
  const m={id:fd.get('id')||uid(),name:String(fd.get('name')).trim(),workType:String(fd.get('workType')||'otro'),unit,length:l,width:w,height:h,quantity:q,result:measurementResult(unit,l,w,h,q),updatedAt:new Date().toISOString()};
  const index=d.measurements.findIndex(x=>x.id===m.id);if(index>=0)d.measurements[index]=m;else d.measurements.push(m);
  d.materials.filter(x=>x.measurementId===m.id).forEach(x=>{x.quantity=m.result*x.consumption;x.calculated=x.quantity*(1+x.waste/100)});
  d.budget.filter(x=>x.measurementId===m.id).forEach(x=>{x.quantity=m.result;x.name=m.name;x.unit=m.unit});
  editingMeasurementId=null;if(persistData())renderModule();
 }
 if(form.id==='openingForm'){
  const name=String(fd.get('name')||'').trim(),quantity=num(fd.get('quantity'));if(!name||quantity<1){alert('Indica el nombre y una cantidad válida.');return}
  d.openings.push({id:uid(),name,kind:String(fd.get('kind')||'Otro'),quantity,sourcePlan:'Introducido manualmente',createdAt:new Date().toISOString()});if(persistData())renderModule();
 }
 if(form.id==='materialForm'){
  const quantity=num(fd.get('quantity')),waste=num(fd.get('waste')),unitPrice=num(fd.get('unitPrice'));
  const measurementId=String(fd.get('measurementId')||''),measurement=d.measurements.find(m=>m.id===measurementId),consumption=num(fd.get('consumption'));
  if(!String(fd.get('name')||'').trim()||!String(fd.get('materialUnit')||'').trim()||(!measurementId&&quantity<=0)||waste<0||waste>100||unitPrice<0){alert('Revisa el material, la cantidad manual si procede, la unidad, la merma y el precio.');return}
  if(measurementId&&!measurement){alert('La medición seleccionada ya no existe.');return}
  if(measurementId&&consumption<=0){alert('Indica el consumo de material por cada unidad de medición.');return}
  if(!measurementId&&quantity<=0){alert('Sin medición vinculada, introduce una cantidad manual mayor que cero.');return}
  const baseQuantity=measurement?measurement.result*consumption:quantity,calculated=baseQuantity*(1+waste/100);
  d.materials.push({id:uid(),name:String(fd.get('name')).trim(),quantity:baseQuantity,materialUnit:String(fd.get('materialUnit')).trim(),waste,unitPrice,calculated,measurementId:measurementId||null,consumption:measurement?consumption:0,calculationMode:measurement?'linked':'manual'});
  if(persistData())renderModule();
 }
 if(form.id==='budgetForm'){
  const quantity=num(fd.get('quantity')),unitPrice=num(fd.get('unitPrice'));
  if(!String(fd.get('name')||'').trim()||!String(fd.get('unit')||'').trim()||quantity<=0||unitPrice<0){alert('Revisa la descripción, unidad, cantidad y precio.');return}
  d.budget.push({id:uid(),name:String(fd.get('name')).trim(),unit:String(fd.get('unit')).trim(),quantity,unitPrice});
  if(persistData())renderModule();
 }
});
function exportCsv(filename,rows){
 const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
workspace.addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button)return;if(button.dataset.projectId)selectedProjectId=button.dataset.projectId;const action=button.dataset.action,d=dataFor();
 if(action==='open-plan-editor'){await openPlanEditor(window.__lqddCurrentPlanFile);return}
 if(action==='new-project'){dialog.showModal();return}
 if(action==='project-home'){showView('inicio');return}
 if(action==='delete-project'){
  const p=project();if(!p||!confirm('¿Eliminar definitivamente el proyecto «'+p.name+'» del teléfono y de Supabase? Esta acción no se puede deshacer.'))return;
  deletedProjectIds=[...new Set([...deletedProjectIds,p.id])];persistDeletionQueue();projects=projects.filter(x=>x.id!==p.id);delete projectData[p.id];persistProjects();persistData();
  try{await deleteProjectFiles(p.id)}catch(error){console.warn('No se pudieron borrar todos los archivos locales del proyecto:',error)}
  selectedProjectId=projects[0]?.id||null;showView('inicio');
  if(cloudUser){try{await flushCloudDeletions();cloudStatus('Nube sincronizada','ok')}catch(error){cloudStatus('Error de sincronización','error');alert('El proyecto se ha quitado del teléfono, pero no se pudo confirmar su borrado en la nube. Se volverá a intentar al recuperar la conexión.')}}
  return;
 }
 if(action==='use-plan-room'){
  const form=$('#planReviewForm');if(!form)return;const area=num(button.dataset.area),length=num(button.dataset.length),width=num(button.dataset.width),name=button.dataset.name||'Estancia';
  form.elements.namedItem('name').value=name;form.elements.namedItem('unit').value='m²';form.elements.namedItem('length').value=length||area;form.elements.namedItem('width').value=width||1;form.elements.namedItem('height').value='';form.elements.namedItem('quantity').value=1;form.elements.namedItem('verifiedDimension').value=(length&&width?'Dimensiones extraídas del texto: '+fmt(length)+' × '+fmt(width)+' m; superficie indicada: ':'Superficie detectada por OCR: ')+area+' m² · comprobar en plano';
  const total=$('#planReviewTotal');if(total)total.textContent='Superficie preliminar: '+fmt(length&&width?length*width:area)+' m² · pendiente de revisión';
  form.scrollIntoView({behavior:'smooth',block:'center'});return;
 }
 if(action==='use-plan-dimension'){
  const form=$('#planReviewForm');if(!form)return;const value=button.dataset.value||'',match=value.match(/(\d+(?:[.,]\d+)?)/);
  if(match){const n=Number(match[1].replace(',','.'));const target=form.elements.namedItem('length');if(target&&!target.value)target.value=n;else{const width=form.elements.namedItem('width');if(width&&!width.value)width.value=n;else{const height=form.elements.namedItem('height');if(height&&!height.value)height.value=n}}}
  form.elements.namedItem('verifiedDimension').value=value;form.scrollIntoView({behavior:'smooth',block:'center'});return;
 }
 if(action==='calculate-catalog-material'){
  const form=$('#materialForm');if(!form)return;
  const kind=form.elements.namedItem('calcKind').value,selectedMeasurementId=String(form.elements.namedItem('catalogMeasurement')?.value||''),selectedMeasurement=d.measurements.find(m=>m.id===selectedMeasurementId),amount=selectedMeasurement?num(selectedMeasurement.result):num(form.elements.namedItem('calcQuantity').value),rate=num(form.elements.namedItem('calcRate').value),waste=num(form.elements.namedItem('calcWaste').value),price=num(form.elements.namedItem('calcPrice').value);
  const parts=String(form.elements.namedItem('catalogMaterial').value).split('|'),unit=parts[1]||'ud',name=parts[2]||'Material',unitLabel=parts[3]||unit;
  if(amount<=0||rate<=0||waste<0||waste>100){alert('Introduce una cantidad y un consumo mayores que cero y revisa la merma.');return}
  const unitName=selectedMeasurement?.unit||({area:'m²',volume:'m³',length:'ml',units:'ud'}[kind]),result=amount*rate,calculated=Math.ceil(result*(1+waste/100)*100)/100;
  const measurement=selectedMeasurement;
  const material={id:uid(),name,quantity:result,materialUnit:unitLabel,waste,unitPrice:price,calculated,measurementId:measurement?.id||null,consumption:rate,calculationMode:'catalog'};
  d.materials.push(material);
  if(price>0)d.budget.push({id:uid(),materialId:material.id,name:'Suministro de '+name,unit:unitLabel,quantity:calculated,unitPrice:price});
  form.elements.namedItem('measurementId').value=measurement?.id||'';
  form.elements.namedItem('name').value=name;form.elements.namedItem('materialUnit').value=unitLabel;form.elements.namedItem('consumption').value=rate;form.elements.namedItem('quantity').value=calculated;form.elements.namedItem('unitPrice').value=price;form.elements.namedItem('waste').value=waste;
  const out=$('#catalogCalcResult');if(out)out.textContent=fmt(amount)+' '+unitName+' × '+fmt(rate)+' '+unitLabel+'/'+unitName+' + '+fmt(waste)+' % = '+fmt(calculated)+' '+unitLabel+(price>0?' · Coste estimado: '+fmt(calculated*price)+' €':'')+'. Material guardado'+(measurement?' y vinculado a la medición seleccionada':' sin crear una medición nueva')+'.';
  persistData();renderModule();return;
 }
 if(action==='voice-measurement'){startVoiceEntry('measurementForm');return}
 if(action==='parse-measurement'){applyMeasurementSpeech();return}
 if(action==='cancel-edit'){editingMeasurementId=null;renderModule();return}
 if(action==='edit-measurement'){editingMeasurementId=button.dataset.id;renderModule();return}
 if(action==='delete-measurement'){
  if(!confirm('¿Borrar esta medición? Los materiales vinculados conservarán sus datos, pero aparecerán como medición eliminada.'))return;
  d.measurements=d.measurements.filter(x=>x.id!==button.dataset.id);persistData();renderModule();return;
 }
 if(action==='delete-opening'){d.openings=d.openings.filter(x=>x.id!==button.dataset.id);persistData();renderModule();return}
 if(action==='delete-material'){d.materials=d.materials.filter(x=>x.id!==button.dataset.id);persistData();renderModule();return}
 if(action==='import-material-budget'){const m=d.materials.find(x=>x.id===button.dataset.id);if(!m)return;if(d.budget.some(x=>x.materialId===m.id)){alert('Este material ya está incorporado al presupuesto.');return}d.budget.push({id:uid(),materialId:m.id,name:'Suministro de '+m.name,unit:m.materialUnit,quantity:m.calculated,unitPrice:m.unitPrice});persistData();renderModule();return}
 if(action==='delete-budget'){d.budget=d.budget.filter(x=>x.id!==button.dataset.id);persistData();renderModule();return}
 if(action==='import-measurement'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;
  if(d.budget.some(x=>x.measurementId===m.id)){alert('Esta medición ya está importada al presupuesto.');return}
  d.budget.push({id:uid(),measurementId:m.id,name:m.name,unit:m.unit,quantity:m.result,unitPrice:0});persistData();renderModule();return;
 }
 if(action==='export-measurements'){exportCsv('LQDD-mediciones.csv',[['Partida','Unidad','Longitud m','Anchura m','Altura m','Repeticiones','Resultado'],...d.measurements.map(m=>[m.name,m.unit,m.length,m.width,m.height,m.quantity,m.result])]);return}
 if(action==='print-report'){window.print();return}
 if(action==='export-project'){
  exportCsv('LQDD-resumen-proyecto.csv',[['Tipo','Descripción','Unidad','Cantidad','Precio unitario','Importe'],...d.measurements.map(m=>['Medición',m.name,m.unit,m.result,'','']),...d.materials.map(m=>['Material',m.name,m.materialUnit,m.calculated,m.unitPrice,m.calculated*m.unitPrice]),...d.budget.map(b=>['Presupuesto',b.name,b.unit,b.quantity,b.unitPrice,b.quantity*b.unitPrice])]);return;
 }
 if(action==='run-checks'){$('#assistantResults').innerHTML=assistantChecks(d);return}
 if(action==='show-analysis-demo'){const file=$('#demoPlanFile')?.files?.[0];if(!file){alert('Selecciona primero un plano PDF o una imagen.');return}if(file.size>20*1024*1024){alert('El archivo supera el límite de 20 MB.');return}const out=$('#analysisDemo');out.innerHTML='<div class="assistant-explainer"><strong>Ejemplo ilustrativo — NO es el análisis de tu archivo.</strong><br>El archivo «'+esc(file.name)+'» no se ha enviado ni interpretado. Estas cifras son inventadas para probar cómo se presentarán los resultados cuando conectemos la IA.</div><div class="analysis-demo-grid"><div><small>Superficie de ejemplo</small><strong>42,50 m²</strong></div><div><small>Longitud de ejemplo</small><strong>18,20 ml</strong></div><div><small>Volumen de ejemplo</small><strong>3,40 m³</strong></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Elemento ficticio</th><th>Unidad</th><th>Cantidad</th><th>Confianza</th></tr></thead><tbody><tr><td>Tabique interior</td><td>m²</td><td>24,00</td><td>Ejemplo</td></tr><tr><td>Hueco de puerta</td><td>ud</td><td>2</td><td>Ejemplo</td></tr><tr><td>Solera</td><td>m³</td><td>3,40</td><td>Ejemplo</td></tr></tbody></table></div><p class="formula-note">En el análisis real se mostrarán las cotas detectadas, su ubicación, las fórmulas, el nivel de confianza y las dudas que haya que confirmar. No se aprobarán mediciones automáticamente.</p>';out.scrollIntoView({behavior:'smooth',block:'nearest'});return}
});
$('#installButton')?.addEventListener('click',async()=>{
 if(!installPrompt){alert('En Chrome, abre el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio».');return}
 await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;installButton.hidden=true;
});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;installButton.hidden=false});
window.addEventListener('appinstalled',()=>{installButton.hidden=true;installPrompt=null});
if('serviceWorker'in navigator)window.addEventListener('load',async()=>{
 try{
  const registration=await navigator.serviceWorker.register('./sw.js?v=51',{updateViaCache:'none'});
  await registration.update();
  let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(reloaded)return;reloaded=true;
   if(sessionStorage.getItem('lqdd-sw-reloaded')!=='v51'){
    sessionStorage.setItem('lqdd-sw-reloaded','v51');
    window.location.reload();
   }
  });
 }catch(error){console.warn('No se pudo actualizar la aplicación:',error)}
});
renderProjects();
initCloud();
window.addEventListener('online',()=>{if(cloudUser)syncCloudFromRemote().catch(error=>{cloudStatus('Error de sincronización','error');console.error('LQDD cloud retry:',error)})});
document.addEventListener('copy',event=>event.preventDefault());
document.addEventListener('cut',event=>event.preventDefault());
document.addEventListener('contextmenu',event=>event.preventDefault());
document.addEventListener('dragstart',event=>{if(event.target instanceof HTMLImageElement)event.preventDefault()});
})();
