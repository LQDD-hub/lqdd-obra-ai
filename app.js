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
const dashboardParts = Array.from(document.querySelectorAll('.home-hero,.home-workflow,.welcome-row,.stats-grid,.section-heading,.tools-grid,.assistant-panel,footer'));
const MODULES = {
  inicio: ['Inicio','Tu obra, bajo control.'],
  proyectos: ['Proyectos','Todos tus proyectos en un solo lugar'],
  obra: ['Área de trabajo','Planos, mediciones, materiales y presupuesto'],
  'mano-obra': ['Mano de obra por metro','Rendimientos y precios de colocación'],
  informes: ['Informes','Resumen y documentación de obra'],
  asistente: ['Asistente','Asistente técnico de obra']
};
const STORAGE_PROJECTS='lqdd-projects';
const STORAGE_DATA='lqdd-project-data-v1';
const STORAGE_DELETED_PROJECTS='lqdd-deleted-projects-v1';
let projects=[], selectedProjectId=null, currentView='inicio', installPrompt=null, editingMeasurementId=null, viewingMeasurementId=null, scopedProjectView=false, measurementReviewReady=false, advancedMaterialDraft=null, pendingPlanMeasurement=null, activeWorkTab='resumen', laborDraft=null, labourEditingId=null;
const SUPABASE_URL='https://ddcwvzluxvznuxkgrsfi.supabase.co';
const SUPABASE_KEY='sb_publishable_gFNWxdWybRq3tjXmqBW3iA_IYcFpegJ';
let cloudClient=null,cloudUser=null,cloudSyncTimer=null,cloudSyncBusy=false;
let deletedProjectIds=[];
try{const queued=JSON.parse(localStorage.getItem(STORAGE_DELETED_PROJECTS)||'[]');deletedProjectIds=Array.isArray(queued)?queued.filter(x=>typeof x==='string'):[]}catch{}
function persistDeletionQueue(){try{localStorage.setItem(STORAGE_DELETED_PROJECTS,JSON.stringify([...new Set(deletedProjectIds)]));return true}catch{return false}}
async function flushCloudDeletions(){if(!cloudUser||!cloudClient||!deletedProjectIds.length)return;for(const id of [...deletedProjectIds]){const {error:tombstoneError}=await cloudClient.from('lqdd_project_tombstones').upsert({user_id:cloudUser.id,project_id:id,deleted_at:new Date().toISOString()},{onConflict:'user_id,project_id'});if(tombstoneError)throw tombstoneError;const {error:dataError}=await cloudClient.from('lqdd_project_data').delete().eq('project_id',id).eq('user_id',cloudUser.id);if(dataError)throw dataError;const {error:projectError}=await cloudClient.from('lqdd_projects').delete().eq('id',id).eq('user_id',cloudUser.id);if(projectError)throw projectError;deletedProjectIds=deletedProjectIds.filter(value=>value!==id);persistDeletionQueue()}}
function cloudStatus(message,kind='info'){
 const el=$('#cloudStatus');
 if(el)el.remove();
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
   if(submit.dataset.mode==='logout'){await cloudClient.auth.signOut();cloudUser=null;refreshProfileIdentity();cloudStatus('Conectar cuenta','info');dialog.close();return}
   const email=$('#cloudEmail').value.trim(),password=$('#cloudPassword').value;
   submit.disabled=true;$('#cloudMessage').textContent='Conectando…';
   try{
    const signup=submit.dataset.mode==='signup';
    const result=signup?await cloudClient.auth.signUp({email,password,options:{emailRedirectTo:'https://lqdd-hub.github.io/lqdd-obra-ai/'}}):await cloudClient.auth.signInWithPassword({email,password});
    if(result.error)throw result.error;
    if(signup&&!result.data.session){$('#cloudTitle').textContent='Confirma tu correo electrónico';$('#cloudMessage').textContent='¡Ya casi tienes tu cuenta LQDD! Hemos enviado un correo de confirmación a '+email+'. Revisa tu bandeja de entrada y la carpeta de spam. Abre el mensaje y pulsa el enlace para activar tu cuenta. Después vuelve aquí y pulsa «Ya tengo cuenta» para iniciar sesión.';$('#cloudSubmit').disabled=true;$('#cloudMode').hidden=true;return}
    cloudUser=result.data.user;refreshProfileIdentity();dialog.close();await syncCloudFromRemote();cloudStatus('Nube conectada','ok');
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

const PROFILE_STORAGE_KEY='lqdd-user-profile-v1';
function readUserProfile(){
 try{return JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY)||'{}')||{}}catch{return {}}
}
function currentProfile(){
 const local=readUserProfile(),meta=cloudUser?.user_metadata||{};
 return {fullName:meta.full_name||local.fullName||'',username:meta.username||local.username||'',company:meta.company||local.company||'',phone:meta.phone||local.phone||'',photoUrl:meta.avatar_url||local.photoUrl||''};
}
function refreshProfileIdentity(){
 const profile=currentProfile(),name=profile.fullName||profile.username||cloudUser?.email?.split('@')[0]||'Mi perfil';
 document.querySelectorAll('[data-profile-name]').forEach(el=>el.textContent=cloudUser?name:'Iniciar sesión');
 document.querySelectorAll('[data-profile-subtitle]').forEach(el=>el.textContent=cloudUser?.email||'Crea tu cuenta LQDD');
 document.querySelectorAll('[data-profile-avatar]').forEach(el=>{
  if(cloudUser&&profile.photoUrl){el.innerHTML='<img src="'+esc(profile.photoUrl)+'" alt="" referrerpolicy="no-referrer">';}
  else if(cloudUser)el.textContent=(name.trim()[0]||'?').toUpperCase();
  else el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c.7-4 3.2-6 7.5-6s6.8 2 7.5 6"/></svg>';
 });
 const avatar=document.querySelector('#profileTopButton');
 if(avatar)avatar.setAttribute('aria-label',cloudUser?'Menú de cuenta de '+name:'Iniciar sesión o crear cuenta');
 const dropdown=$('#accountDropdown');
 if(dropdown){
  const heading=$('#accountDropdownHeading');
  if(heading)heading.textContent=cloudUser?name:'Cuenta LQDD';
  dropdown.querySelector('[data-account-action="profile"]').hidden=!cloudUser;
  dropdown.querySelector('[data-account-action="login"]').hidden=!!cloudUser;
  dropdown.querySelector('[data-account-action="logout"]').hidden=!cloudUser;
 }
 window.dispatchEvent(new CustomEvent('lqdd:account-changed',{detail:{user:cloudUser}}));
}
function openAccountArea(){
 if(cloudUser)openProfileDialog();
 else openCloudDialog();
}
function openProfileDialog(){
 let dialog=$('#profileDialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='profileDialog';dialog.className='dialog profile-dialog';
  dialog.innerHTML='<form id="profileForm"><button type="button" class="dialog-close" id="profileClose" aria-label="Cerrar">×</button><p class="eyebrow">LQDD OBRA AI · CUENTA</p><h2>Mi perfil</h2><p class="field-help">Completa tus datos para identificar tus obras y documentos.</p><div class="profile-avatar-preview" id="profileAvatarPreview">L</div><label>Nombre y apellidos<input id="profileFullName" maxlength="100" autocomplete="name" placeholder="Tu nombre completo"></label><label>Nombre de usuario<input id="profileUsername" maxlength="40" autocomplete="nickname" placeholder="Ej. juan_obra"></label><label>Empresa o equipo<input id="profileCompany" maxlength="100" autocomplete="organization" placeholder="Nombre de empresa (opcional)"></label><label>Teléfono<input id="profilePhone" type="tel" maxlength="30" autocomplete="tel" placeholder="Teléfono (opcional)"></label><label>Foto de perfil (URL)<input id="profilePhotoUrl" type="url" maxlength="500" placeholder="https://..."></label><label>Correo de la cuenta<input id="profileEmail" type="email" readonly></label><p class="field-help" id="profileMessage" role="status"></p><div class="dialog-actions"><button type="button" class="secondary-button" id="profileCancel">Cancelar</button><button type="button" class="secondary-button" id="profileLogout">Cerrar sesión</button><button type="submit" class="primary-button" id="profileSave">Guardar perfil</button></div></form>';
  document.body.append(dialog);
  $('#profileClose').addEventListener('click',()=>dialog.close());
  $('#profileCancel').addEventListener('click',()=>dialog.close());
  $('#profileLogout').addEventListener('click',async()=>{
   const button=$('#profileLogout');button.disabled=true;button.textContent='Cerrando sesión…';
   try{const {error}=await cloudClient.auth.signOut();if(error)throw error;cloudUser=null;refreshProfileIdentity();dialog.close();closeAccountDropdown();cloudStatus('Conectar cuenta','info');}
   catch(error){$('#profileMessage').textContent='No se pudo cerrar la sesión. '+String(error.message||'');}
   finally{button.disabled=false;button.textContent='Cerrar sesión';}
  });
  $('#profilePhotoUrl').addEventListener('input',()=>{const url=$('#profilePhotoUrl').value.trim(),preview=$('#profileAvatarPreview');preview.textContent='L';if(url){const img=document.createElement('img');img.src=url;img.alt='Vista previa de perfil';img.onerror=()=>{preview.textContent='L'};img.onload=()=>{preview.innerHTML='';preview.append(img)};}});
  $('#profileForm').addEventListener('submit',async event=>{
   event.preventDefault();
   const save=$('#profileSave'),profile={fullName:$('#profileFullName').value.trim(),username:$('#profileUsername').value.trim(),company:$('#profileCompany').value.trim(),phone:$('#profilePhone').value.trim(),photoUrl:$('#profilePhotoUrl').value.trim()};
   if(profile.username&&!/^[a-zA-Z0-9._-]{3,40}$/.test(profile.username)){ $('#profileMessage').textContent='El nombre de usuario debe tener entre 3 y 40 caracteres y solo puede incluir letras, números, punto, guion o guion bajo.';return;}
   save.disabled=true;$('#profileMessage').textContent='Guardando perfil…';
   try{
    localStorage.setItem(PROFILE_STORAGE_KEY,JSON.stringify(profile));
    if(cloudUser&&cloudClient){
     const {data,error}=await cloudClient.auth.updateUser({data:{full_name:profile.fullName,username:profile.username,company:profile.company,phone:profile.phone,avatar_url:profile.photoUrl}});
     if(error)throw error;
     cloudUser=data.user||cloudUser;
    }
    refreshProfileIdentity();$('#profileMessage').textContent=cloudUser?'Perfil guardado en tu cuenta.':'Perfil guardado en este dispositivo. Inicia sesión para sincronizarlo con tu cuenta.'; 
    setTimeout(()=>{if(dialog.open)dialog.close()},700);
   }catch(error){$('#profileMessage').textContent='No se pudo sincronizar el perfil con la cuenta. Los datos quedan guardados en este dispositivo. '+String(error.message||'');}
   finally{save.disabled=false}
  });
 }
 const profile=currentProfile();
 $('#profileFullName').value=profile.fullName;$('#profileUsername').value=profile.username;$('#profileCompany').value=profile.company;$('#profilePhone').value=profile.phone;$('#profilePhotoUrl').value=profile.photoUrl;$('#profileEmail').value=cloudUser?.email||'Sin sesión iniciada';$('#profileMessage').textContent=cloudUser?'Los cambios se guardarán en tu cuenta LQDD.':'Los cambios se guardarán en este dispositivo.';
 const preview=$('#profileAvatarPreview');preview.textContent=(profile.fullName||profile.username||'L').trim()[0].toUpperCase();
 if(profile.photoUrl){const img=document.createElement('img');img.src=profile.photoUrl;img.alt='Foto de perfil';img.onerror=()=>{preview.textContent=(profile.fullName||profile.username||'L').trim()[0].toUpperCase()};img.onload=()=>{preview.innerHTML='';preview.append(img)}}
 dialog.showModal();
}

async function syncCloudFromRemote(){
 if(!cloudUser||!cloudClient)return;
 cloudStatus('Sincronizando…','busy');
 const {data:cloudTombstones,error:tombstoneError}=await cloudClient.from('lqdd_project_tombstones').select('project_id').eq('user_id',cloudUser.id);
 if(tombstoneError)throw tombstoneError;
 const tombstonedIds=new Set((cloudTombstones||[]).map(row=>row.project_id));
 if(tombstonedIds.size){projects=projects.filter(p=>!tombstonedIds.has(p.id));for(const id of tombstonedIds)delete projectData[id];deletedProjectIds=[...new Set([...deletedProjectIds,...tombstonedIds])];persistDeletionQueue();persistProjects();persistData();for(const id of tombstonedIds)deleteProjectFiles(id).catch(()=>{})}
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
 (remoteData||[]).forEach(d=>{projectData[d.project_id]={measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[]}});
 persistProjects();persistData();selectedProjectId=selectedProjectId&&projects.some(p=>p.id===selectedProjectId)?selectedProjectId:projects[0]?.id||null;
 for(const p of localOnly){const {error:insertError}=await cloudClient.from('lqdd_projects').upsert({id:p.id,user_id:cloudUser.id,name:p.name,location:p.location||'',created_at:p.createdAt||new Date().toISOString()});if(insertError)throw insertError}
 for(const p of localOnly){const d=projectData[p.id]||{measurements:[],materials:[],budget:[]};const {error:saveError}=await cloudClient.from('lqdd_project_data').upsert({project_id:p.id,user_id:cloudUser.id,measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[],updated_at:new Date().toISOString()});if(saveError)throw saveError}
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
   const d=projectData[p.id]||{measurements:[],materials:[],budget:[]};
   const {error:dataError}=await cloudClient.from('lqdd_project_data').upsert({project_id:p.id,user_id:cloudUser.id,measurements:d.measurements||[],materials:d.materials||[],budget:d.budget||[],updated_at:new Date().toISOString()});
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
  refreshProfileIdentity();
  cloudClient.auth.onAuthStateChange((event,session)=>{cloudUser=session?.user||null;refreshProfileIdentity();if(event==='SIGNED_OUT')cloudStatus('Conectar cuenta','info')});
  if(cloudUser)await syncCloudFromRemote();else cloudStatus('Conectar cuenta','info');
 }catch(err){cloudStatus('Nube no disponible','error');console.error('LQDD cloud init:',err)}
}
let projectData={};
try { const parsed=JSON.parse(localStorage.getItem(STORAGE_PROJECTS)||'[]'); projects=Array.isArray(parsed)?parsed:[]; } catch {}
try { const parsed=JSON.parse(localStorage.getItem(STORAGE_DATA)||'{}'); projectData=parsed&&typeof parsed==='object'?parsed:{}; } catch {}
projects=projects.map((p,i)=>({...p,id:p.id||('project-'+Date.now()+'-'+i)}));
function persistProjects(){try{localStorage.setItem(STORAGE_PROJECTS,JSON.stringify(projects));if(cloudUser)scheduleCloudSync();return true}catch{return false}}
function persistData(){try{localStorage.setItem(STORAGE_DATA,JSON.stringify(projectData));if(cloudUser)scheduleCloudSync();return true}catch{alert('El almacenamiento del dispositivo está lleno. Exporta o elimina datos antiguos.');return false}}
window.LQDDImportPlanMeasurements=(items,sourceName)=>{
 const d=dataFor();
 if(!d||!Array.isArray(items)||!items.length)return {ok:false,message:'Abre un proyecto y selecciona elementos del plano.'};
 const imported=[],skipped=[];
 const keyOf=m=>[String(m.sourcePlan||'').trim().toLowerCase(),String(m.category||'').trim().toLowerCase(),String(m.name||'').trim().toLowerCase(),String(m.unit||'').trim(),Number(m.length||0).toFixed(3),Number(m.width||0).toFixed(3),Number(m.height||0).toFixed(3),Number(m.result||0).toFixed(3)].join('|');
 const known=new Set(d.measurements.filter(m=>m.sourcePlan).map(keyOf));
 for(const item of items){
  const category=String(item.category||'estancia'),area=Number(item.area)||0,perimeter=Number(item.perimeter)||0,line=Number(item.length)||0;
  let unit=String(item.unit||'m²'),result=area,name=String(item.name||'Elemento del plano');
  if(category==='wall'||category==='dimension'){unit='ml';result=line;}
  else if(category==='door'||category==='window'){unit='ud';result=1;}
  else if(!(area>0)){continue;}
  if(!(result>0))continue;
  const m={id:uid(),name:name.slice(0,100),category,unit,length:Number(item.length)||(category==='estancia'?perimeter:line),width:Number(item.width)||0,height:Number(item.height)||0,quantity:1,result,area,perimeter,openingArea:Number(item.openingArea)||0,sourcePlan:String(sourceName||'Plano'),verifiedDimension:'Trazado manual o contorno revisado sobre el plano y escala calibrada. Verificar cotas y geometría antes de ejecutar.',reviewed:false,updatedAt:new Date().toISOString()};
  const key=keyOf(m);
  if(known.has(key)){skipped.push(m);continue}
  known.add(key);d.measurements.push(m);imported.push(m);
 }
 if(!imported.length)return {ok:false,count:0,skipped:skipped.length,message:skipped.length?'Estos elementos del plano ya estaban en Mediciones. No se han vuelto a duplicar.':'No hay elementos con dimensiones válidas para importar.'};
 const saved=persistData();if(saved)renderModule();
 return {ok:saved,count:imported.length,skipped:skipped.length,message:saved?imported.length+' elemento(s) añadidos'+(skipped.length?' · '+skipped.length+' repetido(s) omitidos':'')+'.':'No se pudieron guardar las mediciones.'};
};
window.LQDDPlanCreatorProjectId=()=>selectedProjectId;
function dataFor(id=selectedProjectId){if(!id)return null;if(!projectData[id])projectData[id]={measurements:[],materials:[],budget:[]};const d=projectData[id];d.measurements ||= [];d.materials ||= [];d.budget ||= [];return d}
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
  const previousView=currentView;
  if(view==='obra'&&previousView!=='obra')activeWorkTab='resumen';
  if((previousView==='obra'&&view!=='obra'&&activeWorkTab==='mediciones')||(previousView==='mediciones'&&view!=='mediciones')){editingMeasurementId=null;viewingMeasurementId=null;measurementReviewReady=false;}
  if((previousView==='obra'&&view!=='obra'&&activeWorkTab==='materiales')||(previousView==='materiales'&&view!=='materiales'))advancedMaterialDraft=null;
  if(previousView==='mano-obra'&&view!=='mano-obra'){laborDraft=null;labourEditingId=null;}
  currentView=view;
  if(['obra','mano-obra'].includes(view)){if(!selectedProjectId||!projects.some(p=>p.id===selectedProjectId))selectedProjectId=projects[0]?.id||null;scopedProjectView=true;}else scopedProjectView=false;
  if(!options.fromBack && view!==previousView){
    try{history.pushState({lqddApp:true,view},'',location.pathname+location.search+'#lqdd-'+view)}catch{}
  }
  if(view==='inicio'){showDashboard();setHeader(view);renderProjects();return}
  if(view==='proyectos'){dashboardParts.forEach(el=>el.hidden=true);$('#savedProjects')?.setAttribute('hidden','');workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);renderAllProjects();return}
  dashboardParts.forEach(el=>el.hidden=true);
  $('#savedProjects')?.setAttribute('hidden','');
  workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);
  renderModule();
  window.scrollTo(0,0);
}
// Navegación delegada para botones principales y pestañas creadas dinámicamente.
document.addEventListener('click',event=>{
 const homeTab=event.target.closest('[data-home-tab]');
 if(homeTab){
  event.preventDefault();
  const tab=homeTab.dataset.homeTab;
  const pid=selectedProjectId||projects[0]?.id;
  if(pid){selectedProjectId=pid;showView('obra');activeWorkTab=tab;renderModule();window.scrollTo(0,0)}else showView('proyectos');
  return;
 }
 const allProjects=event.target.closest('[data-action="view-all-projects"]');
 if(allProjects){event.preventDefault();showView('proyectos');return}
  const button=event.target.closest('[data-view]');
 if(!button)return;
 const view=button.dataset.view;
 if(!MODULES[view])return;
 event.preventDefault();
 try{showView(view)}catch(error){console.error('LQDD navigation error:',error);workspace.hidden=false;workspace.innerHTML='<section class="module-panel"><h3>No se pudo abrir este apartado</h3><p>Vuelve a intentarlo. Si continúa, recarga la aplicación.</p></section>'}
});

function keepAppHistory(){
 try{history.replaceState({lqddApp:true,view:'inicio'},'',location.pathname+location.search+'#lqdd-inicio')}catch{}
}
keepAppHistory();
window.addEventListener('popstate',event=>{
 sidebar.classList.remove('open');
 const previousView=event.state?.view;
 const target=event.state?.lqddApp&&MODULES[previousView]?previousView:'inicio';
 if(target==='obra'&&event.state?.workTab){currentView='obra';activeWorkTab=event.state.workTab;scopedProjectView=true;workspace.hidden=false;dashboardParts.forEach(el=>el.hidden=true);$('#savedProjects')?.setAttribute('hidden','');content.classList.add('project-detail-mode');setHeader('obra');renderModule();window.scrollTo(0,0);return}
 showView(target,{fromBack:true});
 // Mantiene una entrada raíz dentro de la app: el botón Atrás no debe cerrar la PWA.
 if(target==='inicio'){
  try{history.pushState({lqddApp:true,view:'inicio'},'',location.pathname+location.search+'#lqdd-inicio')}catch{}
 }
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
  projectForm.reset();dialog.close();activeWorkTab='resumen';showView('obra');
});
function renderProjects(){
  $('#projectCount').textContent=projects.length;
  const projectStat=$('#projectCount')?.closest('.stat-card');
  if(projectStat){
    projectStat.setAttribute('role','button');projectStat.setAttribute('tabindex','0');
    projectStat.setAttribute('aria-label','Ver todos los proyectos');
    projectStat.style.cursor='pointer';
    projectStat.querySelector('em').textContent='Ver todos los proyectos →';
    projectStat.onclick=()=>showView('proyectos');
    projectStat.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showView('proyectos')}};
  }
  const stats=$('.stat-card');
  if(stats[1])stats[1].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.measurements?.length||0),0),0);
  if(stats[1]){stats[1].querySelector('em').textContent='Registros de medición · Abrir';stats[1].setAttribute('role','button');stats[1].setAttribute('tabindex','0');stats[1].style.cursor='pointer';stats[1].onclick=()=>{if(projects.length)showProjectSection('mediciones',selectedProjectId||projects[0].id)}}
  if(stats[2])stats[2].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.materials?.length||0),0),0);
  if(stats[2])stats[2].querySelector('em').textContent='Cálculos guardados · Abrir';
  if(stats[2]){stats[2].setAttribute('role','button');stats[2].setAttribute('tabindex','0');stats[2].style.cursor='pointer';stats[2].onclick=()=>{if(projects.length)showProjectSection('materiales',selectedProjectId||projects[0].id)}}
  if(stats[3])stats[3].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.budget?.length||0),0),0);
  if(stats[3])stats[3].querySelector('em').textContent='Partidas de presupuesto · Abrir';
  if(stats[3]){stats[3].setAttribute('role','button');stats[3].setAttribute('tabindex','0');stats[3].style.cursor='pointer';stats[3].onclick=()=>{if(projects.length)showProjectSection('presupuestos',selectedProjectId||projects[0].id)}}
  let section=$('#savedProjects');
  if(!section){section=document.createElement('section');section.id='savedProjects';section.className='saved-projects';$('.stats-grid').after(section)}
  section.innerHTML='<div class="section-heading"><div><p class="eyebrow">TUS OBRAS</p><h2>Proyectos recientes</h2></div><button type="button" class="beta-tag" data-action="view-all-projects">'+projects.length+' PROYECTOS · VER TODOS →</button></div>';
  if(!projects.length){section.insertAdjacentHTML('beforeend','<p class="empty-projects">Todavía no tienes proyectos. Pulsa «Nuevo proyecto» para crear tu primera obra.</p>');return}
  const grid=document.createElement('div');grid.className='project-grid';
  projects.slice(0,5).forEach(p=>{
    const card=document.createElement('article');card.className='project-card';
    const title=document.createElement('strong');title.textContent=p.name;
    const loc=document.createElement('small');loc.textContent=p.location||'Ubicación no indicada';
    const date=document.createElement('small');date.textContent='Creado: '+new Date(p.createdAt||Date.now()).toLocaleDateString('es-ES');
    const copy=document.createElement('div');copy.className='project-card-copy';copy.append(title,loc,date);
    const icon=document.createElement('span');icon.className='project-card-icon';icon.textContent='▦';
    const open=document.createElement('button');open.type='button';open.className='project-open';open.textContent='Abrir proyecto →';open.addEventListener('click',()=>{selectedProjectId=p.id;activeWorkTab='resumen';showView('obra')});
    card.append(icon,copy,open);grid.append(card);
  });
  section.append(grid);
}
function renderAllProjects(){
 const cards=projects.map(p=>{
  const d=projectData[p.id]||{measurements:[],materials:[],budget:[]};
  const budgetLines=(d.budget||[]).filter(b=>b.type!=='labor'&&!b.materialId);const total=budgetLines.reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
  return '<article class="project-overview-card"><div class="project-overview-head"><div><small>PROYECTO</small><h3>'+esc(p.name)+'</h3><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="primary-button" data-action="open-project" data-project-id="'+esc(p.id)+'">Abrir proyecto</button></div><div class="project-overview-stats"><span><b>'+(d.measurements||[]).length+'</b> mediciones</span><span><b>'+(d.materials||[]).length+'</b> materiales</span><span><b>' +budgetLines.length+'</b> partidas</span><span><b>'+fmt(total)+' €</b> presupuesto</span></div></article>';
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
  return '<div class="project-context"><label for="activeProject">Obra activa</label><select id="activeProject">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div>';
}
function moduleTabs(){
 return '<nav class="module-tabs" aria-label="Apartados del proyecto">'+[['planos','Planos'],['mediciones','Mediciones'],['materiales','Materiales'],['presupuestos','Presupuesto']].map(([id,label])=>'<button type="button" data-view="'+id+'" class="'+(currentView===id?'active':'')+'">'+label+'</button>').join('')+'</nav>';
}
function showProjectSection(view,id){if(!MODULES[view])return;if(currentView==='materiales'&&view!=='materiales')advancedMaterialDraft=null;try{history.pushState({lqddApp:true,view},'',location.pathname+location.search+'#lqdd-'+view)}catch{}selectedProjectId=id;currentView=view;scopedProjectView=true;dashboardParts.forEach(el=>el.hidden=true);$('#savedProjects')?.setAttribute('hidden','');workspace.hidden=false;content.classList.add('project-detail-mode');setHeader(view);renderModule();window.scrollTo(0,0);}
function removeDuplicatePlanMeasurements(d){
 if(!d||!Array.isArray(d.measurements))return 0;
 const seen=new Set(),removedIds=new Set(),kept=[];
 const signature=m=>[String(m.name||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' '),String(m.unit||''),Number(m.result||0).toFixed(3)].join('|');
 for(const m of d.measurements){
  const planDerived=!!(m.sourcePlan||m.category==='estancia'||/plano|estancia|superficie detectada|superficie confirmada/i.test(String(m.verifiedDimension||'')));
  if(!planDerived){kept.push(m);continue}
  const key=signature(m);
  if(seen.has(key)){removedIds.add(m.id);continue}
  seen.add(key);kept.push(m);
 }
 if(!removedIds.size)return 0;
 d.measurements=kept;
 d.materials=(d.materials||[]).filter(m=>!removedIds.has(m.measurementId));
 d.budget=(d.budget||[]).filter(b=>!removedIds.has(b.measurementId));
 return removedIds.size;
}
function renderModule(){
  if(!scopedProjectView&&['mediciones','materiales','presupuestos'].includes(currentView)){
   workspace.innerHTML='<div class="workspace-top"><div><p class="eyebrow">VISTA GENERAL · TODAS LAS OBRAS</p><h2>'+esc(MODULES[currentView][1])+'</h2></div></div>'+globalModule(currentView);
   updateAdvancedSystemFields();$('#globalProjectSelect',workspace)?.addEventListener('change',e=>{selectedProjectId=e.target.value;renderModule()});
   return;
  }
  const focusedWorkSection=currentView==='obra'&&activeWorkTab!=='resumen';
  if(selectedProjectId&&projectData[selectedProjectId]){const removed=removeDuplicatePlanMeasurements(projectData[selectedProjectId]);if(removed)persistData()}
  let html=focusedWorkSection?'':'<div class="workspace-top"><div><p class="eyebrow">LQDD OBRA AI · GESTIÓN DE OBRA</p><h2>'+esc(MODULES[currentView][1])+'</h2><p class="field-help">Todo lo que añadas aquí queda vinculado al proyecto seleccionado.</p></div></div>'+projectSelect();
  if(!projects.length){workspace.innerHTML=html+'<section class="module-panel"><h3>Empieza creando tu primera obra</h3><p>Después podrás guardar sus planos, mediciones, materiales y presupuestos en el mismo proyecto.</p><button class="primary-button" id="emptyCreateProject">＋ Crear proyecto</button></section>';$('#emptyCreateProject')?.addEventListener('click',()=>$('#projectDialog').showModal());return;}
  if(projects.length){
    if(!selectedProjectId||!projects.some(p=>p.id===selectedProjectId))selectedProjectId=projects[0].id;
    const p=project();if(!focusedWorkSection)html+='<div class="active-project-title"><div><small>TRABAJANDO EN</small><strong>'+esc(p.name)+'</strong><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="small-button danger-button" data-action="delete-project">Eliminar proyecto</button></div>';
    if(currentView==='obra')html+=renderWorkArea();
    if(currentView==='mano-obra')html+=renderLabourArea();
    if(currentView==='informes')html+=renderReports();
    if(currentView==='asistente')html+=renderAssistant();
  }
  workspace.innerHTML=html;updateAdvancedSystemFields();
  if(projects.length){
    $('#activeProject',workspace)?.addEventListener('change',e=>{selectedProjectId=e.target.value;renderModule()});
    if(currentView==='obra'&&activeWorkTab==='planos')renderFiles();
  }
}
function renderWorkArea(){
 const d=dataFor(),budget=d.budget.filter(x=>x.type!=='labor'&&!x.materialId),total=budget.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice),0);
 const cards=[['planos','▧','Planos','Consultar planos y estancias'],['mediciones','↔','Mediciones','Medir y dictar dimensiones'],['materiales','▤','Calculadora de materiales','Ladrillo, Pladur, cemento y más'],['presupuestos','€','Presupuestos','Partidas y costes de la obra'],['informes','▤','Informes','Resumen y documentación']];
 if(activeWorkTab==='resumen')return '<section class="work-home"><div class="work-home-heading"><p class="eyebrow">TU OBRA · ÁREA DE TRABAJO</p><h2>¿Qué necesitas hacer?</h2><p class="field-help">Elige una sección. Todo queda organizado dentro de esta obra.</p></div><div class="work-shortcut-grid">'+cards.map(([id,icon,label,desc])=>'<button type="button" class="work-shortcut" data-action="workspace-tab" data-tab="'+id+'"><span class="work-shortcut-icon">'+icon+'</span><strong>'+label+'</strong><small>'+desc+'</small><b>Abrir →</b></button>').join('')+'</div><section class="work-overview"><h3>Resumen de esta obra</h3><div class="work-overview-stats"><div><strong>'+d.measurements.length+'</strong><span>Mediciones</span></div><div><strong>'+d.materials.length+'</strong><span>Cálculos de materiales</span></div><div><strong>'+budget.length+'</strong><span>Partidas de presupuesto</span></div><div><strong>'+fmt(total)+' €</strong><span>Total de presupuesto</span></div></div></section></section>';
 const labels={planos:'Planos',mediciones:'Mediciones',materiales:'Calculadora de materiales',presupuestos:'Presupuestos',informes:'Informes'};
 const body=activeWorkTab==='planos'?renderPlans():activeWorkTab==='mediciones'?renderMeasurements():activeWorkTab==='materiales'?renderMaterials():activeWorkTab==='presupuestos'?renderBudget():renderReports();
 return '<div class="work-section-heading"><button type="button" class="small-button" data-action="workspace-home">← Volver a secciones</button><div><p class="eyebrow">TU OBRA · '+labels[activeWorkTab].toUpperCase()+'</p><h2>'+labels[activeWorkTab]+'</h2></div></div>'+body;
}
const LABOUR_CATEGORIES=[
 ['alicatado','Colocación de azulejo / alicatado','m²'],
 ['solado','Colocación de solería / pavimento','m²'],
 ['rodapie','Colocación de rodapié','ml'],
 ['tabique','Levantado de tabique de ladrillo','m²'],
 ['bloque','Fábrica de bloque','m²'],
 ['enfoscado','Enfoscado / revoco','m²'],
 ['yeso','Guarnecido y enlucido de yeso','m²'],
 ['pladur','Tabique o trasdosado de Pladur','m²'],
 ['pintura','Pintura de paramentos','m²'],
 ['demolicion','Demolición / picado','m²'],
 ['rozas','Apertura y tapado de rozas','ml'],
 ['hormigon','Vertido y extendido de hormigón','m³'],
 ['impermeabilizacion','Impermeabilización','m²'],
 ['otro','Otro trabajo','m²']
];
const LABOUR_RATES={alicatado:22,solado:20,rodapie:7,tabique:22,bloque:20,enfoscado:12,yeso:10,pladur:20,pintura:5,demolicion:12,rozas:8,hormigon:18,impermeabilizacion:10,otro:20};
function labourUnitPrice(item){return Number(item.unitPrice)||0}
function renderLabourArea(){
 const d=dataFor(),measurements=d.measurements||[],saved=(d.budget||[]).filter(x=>x.type==='labor'),editing=saved.find(x=>x.id===labourEditingId)||null;
 const categoryValue=editing?.category||'alicatado',unitValue=editing?.unit||'m²',defaultRate=LABOUR_RATES[categoryValue]||20;
 const measurementOptions=measurements.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+'</option>').join('');
 const rows=saved.map(x=>'<tr><td><strong>'+esc(x.name)+'</strong><br><small>'+esc(x.categoryLabel||'Trabajo de mano de obra')+'</small></td><td>'+fmt(x.quantity)+' '+esc(x.unit)+'</td><td>'+fmt(x.unitPrice)+' €/'+esc(x.unit)+'</td><td><strong>'+fmt(x.quantity*x.unitPrice)+' €</strong></td><td>'+(x.sentToBudget?'<span class="labour-sent">En presupuesto</span>':'<button class="table-action" data-action="send-labour-budget" data-id="'+x.id+'">Pasar a presupuesto</button>')+' <button class="table-action" data-action="edit-labour" data-id="'+x.id+'">Editar</button> <button class="table-action danger-text" data-action="delete-labour" data-id="'+x.id+'">Borrar</button></td></tr>').join('');
 const draft=laborDraft?'<section class="labour-result-card"><div class="panel-heading"><div><p class="eyebrow">RESULTADO PROVISIONAL</p><h3>'+esc(laborDraft.name)+'</h3><p>'+fmt(laborDraft.quantity)+' '+esc(laborDraft.unit)+' × '+fmt(laborDraft.unitPrice)+' €/'+esc(laborDraft.unit)+'</p></div><strong class="budget-total">'+fmt(laborDraft.quantity*laborDraft.unitPrice)+' €</strong></div><p class="field-help">'+(laborDraft.measurementName?'Medición vinculada: '+esc(laborDraft.measurementName):'Cantidad introducida por voz o manualmente')+'</p><div class="form-actions"><button type="button" class="primary-button" data-action="save-labour-draft">Guardar cálculo</button><button type="button" class="small-button danger-button" data-action="clear-labour-draft">Borrar cálculo</button></div></section>':'';
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Calculadora de mano de obra</h3><p>Calcula el precio de ejecución por m², metro lineal, m³ o unidad. No se añade al presupuesto hasta que tú lo decidas.</p></div></div><form id="labourForm" class="data-form"><label>Dicta el trabajo completo<textarea name="voiceText" rows="3" placeholder="Ej. Colocación de azulejo porcelánico en baño, cuarenta y cinco metros cuadrados, a veintidós euros el metro"></textarea></label><div class="voice-actions"><button type="button" class="small-button" data-action="voice-labour">🎙 Dictar trabajo</button><button type="button" class="small-button" data-action="parse-labour">Interpretar dictado</button></div><div class="form-grid"><label>Tipo de trabajo<select name="category">'+LABOUR_CATEGORIES.map(c=>'<option value="'+c[0]+'" '+(categoryValue===c[0]?'selected':'')+'>'+c[1]+'</option>').join('')+'</select></label><label>Unidad<select name="unit"><option value="m²" '+(unitValue==='m²'?'selected':'')+'>m² · Metro cuadrado</option><option value="ml" '+(unitValue==='ml'?'selected':'')+'>ml · Metro lineal</option><option value="m³" '+(unitValue==='m³'?'selected':'')+'>m³ · Metro cúbico</option><option value="ud" '+(unitValue==='ud'?'selected':'')+'>ud · Unidad</option><option value="h" '+(unitValue==='h'?'selected':'')+'>h · Hora</option><option value="jornada" '+(unitValue==='jornada'?'selected':'')+'>jornada · Jornada</option></select></label></div><label>Descripción del trabajo<input name="name" maxlength="140" value="'+esc(editing?.name||'')+'" placeholder="Ej. Alicatado baño con porcelánico"></label><label>Medición de esta obra (opcional)<select name="measurementId"><option value="">Sin vincular · introducir cantidad</option>'+measurements.map(m=>'<option value="'+esc(m.id)+'" '+(editing?.measurementId===m.id?'selected':'')+'>'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+'</option>').join('')+'</select></label><div class="form-grid"><label>Cantidad<input name="quantity" type="number" min="0.001" step="0.001" value="'+(editing?esc(editing.quantity):'')+'" placeholder="45" required></label><label>Precio de mano de obra por unidad (€)<input name="unitPrice" type="number" min="0" step="0.01" value="'+(editing?esc(editing.unitPrice):defaultRate)+'" placeholder="'+defaultRate+'" required></label></div><div class="live-total" id="labourLiveTotal">Importe de mano de obra: 0,00 €</div><button type="button" class="primary-button" data-action="calculate-labour">'+(editing?'Actualizar cálculo':'Calcular precio')+'</button><p class="field-help">Tarifa orientativa inicial para España (referencia 2026), sin materiales ni IVA. En Málaga y Andalucía puede variar según obra, formato, preparación y dificultad. Puedes modificarla libremente.</p><p class="formula-note">Precio de mano de obra = cantidad × tarifa por unidad. La tarifa es editable y debe revisarse según soporte, formato, preparación, altura, dificultad y condiciones de la obra.</p></form></section>'+draft+'<section class="module-panel"><div class="panel-heading"><div><h3>Trabajos de mano de obra guardados</h3><p>'+saved.length+' cálculos guardados en esta obra</p></div></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Trabajo</th><th>Cantidad</th><th>Tarifa</th><th>Importe</th><th>Acciones</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Todavía no has guardado trabajos de mano de obra.</p>')+'</section>';
}
function applyLabourSpeech(){
 const form=$('#labourForm');if(!form)return;
 const raw=String(form.elements.namedItem('voiceText').value||'').trim();
 const normalized=normalizeConstructionSpeech(raw);
 const unitMatch=normalized.match(/(m2|m²|metros? cuadrados?|metro cuadrado|ml|metros? lineales?|metro lineal|m3|m³|metros? cubicos?|metro cubico|unidades?|uds?|horas?|jornadas?)/i);
 const priceMatch=normalized.match(/(?:a|por|precio(?: de)?|cada metro(?: cuadrado| lineal)? a)\s*(\d+(?:\.\d+)?)/i)||normalized.match(/(\d+(?:\.\d+)?)\s*(?:euros?|€)\s*(?:por|el)?\s*(?:metro|m2|m²|ml|m3|unidad)?/i);
 const qtyMatch=normalized.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|metros? cuadrados?|metro cuadrado|ml|metros? lineales?|metro lineal|m3|m³|metros? cubicos?|metro cubico|unidades?|uds?|horas?|jornadas?)/i);
 const unit=unitMatch?(/m2|m²|cuadrad/i.test(unitMatch[0])?'m²':/ml|lineal/i.test(unitMatch[0])?'ml':/m3|m³|cub/i.test(unitMatch[0])?'m³':/hora/i.test(unitMatch[0])?'h':/jornada/i.test(unitMatch[0])?'jornada':'ud'):'';
 const quantity=qtyMatch?Number(qtyMatch[1]):0,price=priceMatch?Number(priceMatch[1]):0;
 if(unit)form.elements.namedItem('unit').value=unit;
 if(quantity>0)form.elements.namedItem('quantity').value=quantity;
 if(price>=0&&priceMatch)form.elements.namedItem('unitPrice').value=price;
 const categoryRules=[[/alicat|azulejo|revestimiento/,'alicatado'],[/solad|soler|paviment/,'solado'],[/rodapie/,'rodapie'],[/tabique|ladrillo|pared|muro/,'tabique'],[/bloque/,'bloque'],[/enfosc|revoco/,'enfoscado'],[/yeso|guarnecido/,'yeso'],[/pladur|carton yeso/,'pladur'],[/pintur/,'pintura'],[/demol|picad/,'demolicion'],[/roza|canaleta/,'rozas'],[/hormigon|solera/,'hormigon'],[/impermeab/,'impermeabilizacion']];
 const categoryKey=categoryRules.find(([rx])=>rx.test(raw))?.[1];if(categoryKey){form.elements.namedItem('category').value=categoryKey;if(!priceMatch)form.elements.namedItem('unitPrice').value=LABOUR_RATES[categoryKey]||20;}
 let name=raw;
 if(qtyMatch)name=name.replace(qtyMatch[0],' ');
 if(priceMatch)name=name.replace(priceMatch[0],' ');
 name=name.replace(/\b(a|por|el|la|de|euros?|metro|metros|cuadrados?|lineales?)\b/gi,' ').replace(/\s+/g,' ').replace(/^[\s,.-]+|[\s,.-]+$/g,'');
 if(name.length>2)form.elements.namedItem('name').value=name.charAt(0).toUpperCase()+name.slice(1);
 const selected=measurementsForSelectedProject().find(m=>raw.toLowerCase().includes(m.name.toLowerCase()));
 if(selected){form.elements.namedItem('measurementId').value=selected.id;form.elements.namedItem('quantity').value=selected.result;form.elements.namedItem('unit').value=selected.unit}
 updateLabourTotal();
}
function measurementsForSelectedProject(){return dataFor()?.measurements||[]}
function updateLabourTotal(){const f=$('#labourForm');if(!f)return;const q=num(f.elements.namedItem('quantity').value),p=num(f.elements.namedItem('unitPrice').value),o=$('#labourLiveTotal');if(o)o.textContent='Importe de mano de obra: '+fmt(q*p)+' €'}
function renderPlans(){
 return '<section class="module-panel plan-workspace"><div class="panel-heading"><div><h3>Planos y documentos</h3><p>Visualiza el documento completo, corrige su geometría y revisa las mediciones.</p></div><span class="beta-tag">PDF · JPG · PNG</span></div><label class="upload-button" for="projectFiles">＋ Subir planos o fotografías</label><input id="projectFiles" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple hidden><p class="field-help">Máximo 20 MB por archivo. Los documentos se guardan en este dispositivo.</p><div id="projectFileList" class="file-list"><p class="empty-projects">Cargando documentos…</p></div><details class="plan-creator-panel" id="planCreatorPanel"><summary>Crear un plano desde cero</summary><div id="planCreatorMount"></div></details><section id="planViewer" class="plan-viewer" hidden aria-label="Visor de planos"><div class="plan-viewer-toolbar"><strong id="planViewerName">Plano</strong><div class="plan-viewer-controls"><button type="button" class="small-button" data-viewer="prev" aria-label="Página anterior">‹</button><span id="planViewerPage">Página 1</span><button type="button" class="small-button" data-viewer="next" aria-label="Página siguiente">›</button><button type="button" class="small-button" data-viewer="fit">Ajustar</button><button type="button" class="small-button" data-viewer="zoom-out" aria-label="Reducir">−</button><button type="button" class="small-button" data-viewer="zoom-in" aria-label="Ampliar">＋</button><button type="button" class="small-button" data-viewer="fullscreen">Pantalla completa</button><button type="button" class="primary-button" data-viewer="edit">Editar plano</button><button type="button" class="small-button" data-viewer="close">Cerrar</button></div></div><div id="planViewerStage" class="plan-viewer-stage"><p class="field-help">Cargando plano…</p></div><p class="field-help">«Ajustar» muestra la página completa. Amplía y desplázate para revisar detalles; el original permanece intacto.</p></section><div id="planAnalysis" class="plan-analysis" aria-live="polite"></div></section>';
}
function renderMeasurements(){
 const d=dataFor(),editing=d.measurements.find(m=>m.id===editingMeasurementId),viewing=d.measurements.find(m=>m.id===viewingMeasurementId);
 const rows=d.measurements.map(m=>'<tr><td><strong>'+esc(m.name)+'</strong><br><button class="table-action" data-action="view-measurement" data-id="'+m.id+'">Ver detalle</button></td><td>'+esc(m.unit)+'</td><td>'+fmt(m.quantity)+'</td><td>'+fmt(m.length)+' × '+fmt(m.width)+' × '+fmt(m.height)+'</td><td><strong>'+fmt(m.result)+' '+esc(m.unit)+'</strong></td><td><button class="table-action" data-action="edit-measurement" data-id="'+m.id+'">Editar</button> <button class="table-action" data-action="send-saved-measurement-materials" data-id="'+m.id+'">Enviar a materiales</button> <button class="table-action" data-action="import-measurement" data-id="'+m.id+'">Pasar a presupuesto</button> <button class="table-action danger-text" data-action="delete-measurement" data-id="'+m.id+'">Borrar</button></td></tr>').join('');
 const detail=viewing?'<section class="measurement-detail-card"><div class="panel-heading"><div><p class="eyebrow">FICHA DE MEDICIÓN</p><h3>'+esc(viewing.name)+'</h3></div><button class="small-button" data-action="close-measurement-detail">Cerrar</button></div><div class="measurement-detail-grid"><div><small>Resultado</small><strong>'+fmt(viewing.result)+' '+esc(viewing.unit)+'</strong></div><div><small>Tipo de elemento</small><strong>'+esc(viewing.category||'Medición manual')+'</strong></div><div><small>Longitud / perímetro</small><strong>'+fmt(viewing.length)+' m</strong></div><div><small>Superficie</small><strong>'+fmt(viewing.area??(viewing.unit==='m²'?viewing.result:0))+' m²</strong></div><div><small>Perímetro</small><strong>'+fmt(viewing.perimeter??0)+' m</strong></div><div><small>Anchura</small><strong>'+fmt(viewing.width)+' m</strong></div><div><small>Altura / espesor</small><strong>'+fmt(viewing.height)+' m</strong></div><div><small>Repeticiones</small><strong>'+fmt(viewing.quantity)+'</strong></div><div><small>Plano de origen</small><strong>'+esc(viewing.sourcePlan||'No indicado')+'</strong></div><div><small>Última actualización</small><strong>'+esc(viewing.updatedAt?new Date(viewing.updatedAt).toLocaleString('es-ES'):'No disponible')+'</strong></div></div><p class="field-help">'+esc(viewing.verifiedDimension||'Revisa las dimensiones y confirma las cotas antes de ejecutar la obra.')+'</p><div class="form-actions"><button class="primary-button" data-action="send-saved-measurement-materials" data-id="'+viewing.id+'">Enviar a materiales</button><button class="small-button" data-action="edit-measurement" data-id="'+viewing.id+'">Editar medición</button><button class="small-button danger-button" data-action="delete-measurement" data-id="'+viewing.id+'">Eliminar medición</button></div></section>':'';
 return '<section class="module-panel"><div class="panel-heading"><div><h3>'+(editing?'Editar medición':'Nueva medición')+'</h3><p>Escribe o dicta las dimensiones. LQDD calcula la superficie, el volumen o la longitud.</p></div></div><form id="measurementForm" class="data-form"><input type="hidden" name="id" value="'+esc(editing?.id||'')+'"><label>Dicta la medición<textarea name="voiceText" rows="2" placeholder="Ej. Tabique del salón, 3,20 m de largo por 2,50 m de alto"></textarea></label><div class="voice-actions"><button type="button" class="small-button" data-action="voice-measurement">🎙 Dictar medición</button><button type="button" class="small-button" data-action="parse-measurement">Interpretar y calcular</button></div><details class="measurement-adjustments" '+(editing||measurementReviewReady?'open':'')+'><summary>Revisar o corregir datos manualmente</summary><label>Descripción<input name="name" required maxlength="100" value="'+esc(editing?.name||'')+'" placeholder="Ej. Tabique salón"></label><label>Tipo de medición<select name="unit"><option value="m²" '+(editing?.unit==='m²'?'selected':'')+'>m² · Superficie</option><option value="m³" '+(editing?.unit==='m³'?'selected':'')+'>m³ · Volumen</option><option value="ml" '+(editing?.unit==='ml'?'selected':'')+'>ml · Longitud</option><option value="ud" '+(editing?.unit==='ud'?'selected':'')+'>ud · Unidades</option></select></label><div class="form-grid"><label>Longitud (m)<input name="length" type="number" min="0" step="0.001" value="'+(editing?.length??'')+'" placeholder="0"></label><label>Anchura / segunda dimensión (m)<input name="width" type="number" min="0" step="0.001" value="'+(editing?.width??'')+'" placeholder="0"></label><label>Altura / espesor (m)<input name="height" type="number" min="0" step="0.001" value="'+(editing?.height??'')+'" placeholder="0"></label><label>Repeticiones<input name="quantity" type="number" min="0.001" step="0.001" value="'+(editing?.quantity??1)+'" required></label></div><div class="measurement-openings"><strong>Huecos de puertas y ventanas (opcional)</strong><p class="field-help">Añade las medidas y cantidades. Se descontarán de la superficie neta.</p><div class="form-grid"><label>Puertas · cantidad<input name="doorCount" type="number" min="0" step="1" value="'+(editing?.openings?.doors?.count??0)+'"></label><label>Puertas · ancho (m)<input name="doorWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.width??0)+'"></label><label>Puertas · alto (m)<input name="doorHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.height??0)+'"></label><label>Ventanas · cantidad<input name="windowCount" type="number" min="0" step="1" value="'+(editing?.openings?.windows?.count??0)+'"></label><label>Ventanas · ancho (m)<input name="windowWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.width??0)+'"></label><label>Ventanas · alto (m)<input name="windowHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.height??0)+'"></label></div></div></details><div class="live-total" id="measurementLiveTotal">Resultado: pendiente de dimensiones</div><div id="measurementReview" class="measurement-review" hidden></div><p class="formula-note">Superficie = longitud × anchura × repeticiones. Para paredes, dicta «largo» y «alto». Volumen = largo × ancho × alto. Longitud = largo × repeticiones.</p><div class="form-actions"><button class="primary-button" type="'+(editing?'submit':'button')+'" '+(editing?'':'data-action="parse-measurement"')+'>'+(editing?'Guardar cambios':'Interpretar y revisar')+'</button>'+'<button class="small-button" type="button" data-action="clear-measurement-draft">Borrar</button>'+(editing?'<button class="small-button" type="button" data-action="cancel-edit">Cancelar</button>':'')+'</div></form></section>'+detail+'<section class="module-panel"><div class="panel-heading"><div><h3>Mediciones registradas</h3><p>'+d.measurements.length+' registros en este proyecto. Pulsa «Ver detalle» para consultar cada uno.</p></div><button class="small-button" data-action="export-measurements">Exportar CSV</button></div>'+(rows?'<div class="table-scroll"><table class="data-table"><thead><tr><th>Partida</th><th>Unidad</th><th>Repeticiones</th><th>Dimensiones</th><th>Resultado</th><th>Acciones</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-projects">Todavía no hay mediciones.</p>')+'</section>';
}
const measurementParser=globalThis.LQDDMeasurementParser;
function parseSpanishConstructionNumber(phrase){return measurementParser.parseSpanishConstructionNumber(phrase)}
function normalizeConstructionSpeech(value){return measurementParser.normalizeConstructionSpeech(value)}
function voiceDimension(text,labels,defaultUnit='m',takeLast=false){return measurementParser.voiceDimension(text,labels,defaultUnit,takeLast)}
function estimateMasonryMaterials(area,brick,jointCm=1,wastePct=5,mixSandParts=4){return measurementParser.estimateMasonryMaterials(area,brick,jointCm,wastePct,mixSandParts)}
function parseMeasurementSpeech(value){return measurementParser.parseMeasurementSpeech(value)}
function renderVoiceMaterialEstimate(p){
 const out=document.getElementById('voiceMaterialEstimate');if(!out)return;
 if(!p.brick){out.innerHTML='Dicta también el tipo de ladrillo y sus dimensiones para calcular materiales.';return}
 if(!p.estimate){out.innerHTML='<strong>'+esc(p.brick.type)+'</strong><p>Faltan las dimensiones completas del muro (largo y alto) o del ladrillo (largo y alto). No se inventarán cantidades.</p>';return}
 const e=p.estimate;
 out.innerHTML='<strong>Previsión automática de materiales · '+fmt(e.area)+' m² de muro</strong><ul><li>'+esc(p.brick.type)+': <b>'+e.brickCount+' unidades</b> (incluye '+e.wastePct+' % de merma)</li>'+(e.sandM3!==undefined?'<li>Mortero húmedo estimado: <b>'+fmt(e.mortarWetM3)+' m³</b></li><li>Cemento: <b>'+e.cementBags25+' sacos de 25 kg</b></li><li>Arena: <b>'+fmt(e.sandM3)+' m³</b></li>':'<li>Falta el ancho/espesor del ladrillo para calcular mortero, cemento y arena.</li>')+'</ul><small>Hipótesis usadas: junta de '+fmt(e.jointCm)+' cm, merma '+fmt(e.wastePct)+' %, mortero '+esc(e.mix)+' y factor seco '+fmt(e.dryFactor||1.33)+'. Revisa las hipótesis y la ficha del fabricante antes de comprar.</small>';
}
function spokenWorkName(value,fallback){
 const text=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.,;:]/g,' ').replace(/\s+/g,' ').trim();
 const roomPatterns=[
  /\b(cuarto\s+de\s+bano|cuarto\s+bano|bano|cocina|salon|comedor|dormitorio|habitacion|cuarto|pasillo|entrada|recibidor|terraza|patio|garaje|lavadero|trastero|escalera|despacho|oficina|fachada|azotea)\s*(?:numero\s*)?(uno|una|dos|tres|cuatro|cinco|[0-9]+)?\b/i
 ];
 const workPatterns=[
  /\b(tabique|muro|pared|cerramiento|trasdosado|falso techo|techo|suelo|solera|pavimento|alicatado|enfoscado|rodapie|zanja|pilar|columna)(?:\s+de\s+(?:pladur|carton yeso|yeso laminado|ladrillo(?:\s+(?:macizo|hueco|perforado))?|bloque(?:\s+(?:de\s+)?(?:hormigon|cemento))?|hormigon|piedra|rasilla)){0,2}/i,
  /\b(pladur|carton yeso|yeso laminado|ladrillo(?:\s+(?:macizo|hueco|perforado))?|bloque(?:\s+(?:de\s+)?(?:hormigon|cemento))?|mortero|hormigon|azulejo|baldosa)\b/i
 ];
 let work='';
 for(const pattern of workPatterns){const match=text.match(pattern);if(match){work=match[0].replace(/^(hacer|voy a|crear|levantar|ejecutar|construir|poner|colocar|montar|realizar)\s+/,'').replace(/^(un|una|el|la|de)\s+/,'').trim();if(work)break}}
 let room='';
 for(const pattern of roomPatterns){const match=text.match(pattern);if(match){room=match[0].trim();break}}
 const title=value=>value?value.replace(/\b[a-z]/g,char=>char.toUpperCase()):'';
 if(work&&room)return title(work)+' - '+title(room);
 if(work)return title(work);
 if(room)return title(room);
 return fallback;
}
function applyMeasurementSpeech(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const raw=form.elements.namedItem('voiceText').value;
 const p=parseMeasurementSpeech(raw);
 p.name=spokenWorkName(raw,p.name);
 const set=(field,value)=>{const input=form.elements.namedItem(field);if(input)input.value=Number.isFinite(Number(value))&&Number(value)>0?String(value):''};
 const name=form.elements.namedItem('name');if(name&&raw.trim()&&p.name)name.value=p.name;
 const unit=form.elements.namedItem('unit');if(unit&&p.unit)unit.value=p.unit;
 // Una interpretación nueva sustituye las dimensiones anteriores: nunca reutilizar
 // una anchura/altura que haya quedado de un dictado previo.
 set('length',p.length);
 set('width',p.width);
 set('height',p.height);
 const quantity=form.elements.namedItem('quantity');if(quantity)quantity.value=String(p.quantity>0?p.quantity:1);
 updateMeasurementTotal();
 const total=document.getElementById('measurementLiveTotal');
 if(total&&!(p.length>0&&(p.width>0||p.unit==='ml')))total.textContent='No he podido reconocer todas las dimensiones. Revisa el dictado o completa las casillas.';
}
function updateMeasurementTotal(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const unit=form.elements.namedItem('unit').value;
 const l=num(form.elements.namedItem('length').value),w=num(form.elements.namedItem('width').value);
 const h=num(form.elements.namedItem('height').value),q=num(form.elements.namedItem('quantity').value)||1;
 const valid=unit==='m²'?l>0&&w>0:unit==='m³'?l>0&&w>0&&h>0:unit==='ml'?l>0:q>0;
 const out=document.getElementById('measurementLiveTotal');
 if(out)out.textContent=valid?'Resultado calculado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Resultado: faltan dimensiones';
 if(measurementReviewReady)renderMeasurementReview();
}
function readMeasurementDraft(form){
 const fd=new FormData(form),unit=String(fd.get('unit')||''),length=num(fd.get('length')),width=num(fd.get('width')),height=num(fd.get('height')),quantity=num(fd.get('quantity'));
 const valid=quantity>0&&(['m²','m³','ml'].includes(unit)?length>0:true)&&(['m²','m³'].includes(unit)?width>0:true)&&(unit==='m³'?height>0:true)&&String(fd.get('name')||'').trim();
 const openings={doors:{count:Math.max(0,Math.floor(num(fd.get('doorCount')))),width:num(fd.get('doorWidth')),height:num(fd.get('doorHeight'))},windows:{count:Math.max(0,Math.floor(num(fd.get('windowCount')))),width:num(fd.get('windowWidth')),height:num(fd.get('windowHeight'))}};const grossResult=measurementResult(unit,length,width,height,quantity),openingArea=unit==='m²'?(openings.doors.count*openings.doors.width*openings.doors.height+openings.windows.count*openings.windows.width*openings.windows.height):0,result=unit==='m²'?Math.max(0,grossResult-openingArea):grossResult;return {id:String(fd.get('id')||uid()),name:String(fd.get('name')||'').trim(),unit,length,width,height,quantity,result,grossResult,openingArea,openings,valid:valid&&openingArea<=grossResult};
}
function renderMeasurementReview(){
 const form=document.getElementById('measurementForm'),out=document.getElementById('measurementReview');if(!form||!out)return;
 const m=readMeasurementDraft(form);
 if(!m.valid){out.hidden=false;out.innerHTML='<div class="assistant-explainer"><strong>Revisión pendiente.</strong> Completa la descripción y las dimensiones necesarias. No se guardará nada hasta que confirmes.</div>';return}
 out.hidden=false;
 out.innerHTML='<div class="measurement-review-card"><div><small>REVISA ANTES DE GUARDAR</small><h4>'+esc(m.name)+'</h4><strong class="measurement-review-result">'+fmt(m.result)+' '+esc(m.unit)+'</strong><p>Dimensiones: '+fmt(m.length)+' × '+fmt(m.width)+' × '+fmt(m.height)+' m · Repeticiones: '+fmt(m.quantity)+'</p><p class="field-help">Los datos manuales quedan abiertos para corregir nombre, unidad o dimensiones. El resultado se actualiza al cambiar cualquier campo.</p></div><div class="form-actions"><button type="button" class="primary-button" data-action="save-measurement">Guardar en proyecto</button><button type="button" class="secondary-button" data-action="save-and-send-materials">Guardar y enviar a materiales</button></div></div>';
}
function measurementResult(unit,l,w,h,q){
 if(unit==='m²')return l*w*q;
 if(unit==='m³')return l*w*h*q;
 if(unit==='ml')return l*q;
 return q;
}
function saveMeasurementToProject(d,m){
 const wasEditing=!!editingMeasurementId;
 const index=d.measurements.findIndex(x=>x.id===m.id);
 if(index>=0)d.measurements[index]=m;else d.measurements.push(m);
 d.materials.filter(x=>x.measurementId===m.id).forEach(x=>{x.quantity=m.result*x.consumption;x.calculated=x.quantity*(1+x.waste/100)});
 d.budget.filter(x=>x.measurementId===m.id).forEach(x=>{x.quantity=m.result;x.name=m.name;x.unit=m.unit});
 editingMeasurementId=null;viewingMeasurementId=wasEditing?m.id:null;measurementReviewReady=false;
 if(persistData())renderModule();
}
// OBRAMAT España, consulta 20-12-2026. Familia, largo, alto, espesor (cm), €/ud sin IVA, referencia.
// Las claves de texto conservan las estimaciones del catálogo anterior.
const masonryFormats = [
 ["Hueco sencillo",24,11.5,4,0.16,10455564],
 ["Hueco sencillo",24,11.5,5,0.17,"hueco5"],
 ["Hueco sencillo",24,11.5,7,0.21,"hueco7"],
 ["Hueco sencillo",24,11.5,6,0.16,10455585],
 ["Hueco sencillo",23,10,3.5,0.14,10421124],
 ["Hueco sencillo",23,10,5,0.16,10421131],
 ["Hueco sencillo",33,20,4,0.31,25030326],
 ["Hueco sencillo",40,20,4,0.37,10806012],
 ["Hueco sencillo",24,12,2,0.23,25030334],
 ["Hueco sencillo",24,12,3,0.27,10327191],
 ["Hueco sencillo",33,16.5,4,0.26,10497186],
 ["Hueco sencillo",33,16,4,0.29,10288320],
 ["Hueco doble",24,11.5,7,0.14,10568033],
 ["Hueco doble",24,11.5,8,0.15,10741423],
 ["Hueco doble",24,11,9,0.24,25133577],
 ["Hueco doble",23,10,7,0.16,10421145],
 ["Hueco doble",23,10,9,0.21,10421152],
 ["Hueco doble",40,20,7,0.53,25053167],
 ["Hueco doble",33,16,7,0.33,10288334],
 ["Hueco doble",33,20,7,0.4,25030325],
 ["Hueco doble",33,20,9,0.45,25030346],
 ["Hueco doble",24,11,8,0.21,25022572],
 ["Hueco triple",33,16,11,0.48,10288355],
 ["Hueco triple",33,20,11,0.55,25030327],
 ["Supermahón",50,20,4,0.41,10360266],
 ["Supermahón",50,20,7,0.52,10360252],
 ["Perforado",24,11,7,0.17,25021363],
 ["Perforado",23,10,10,0.25,10421040],
 ["Perforado",24,11.5,10,0.22,10741451],
 ["Perforado",24,10,11,0.21,10732225],
 ["Perforado",24,11.5,7,0.17,25115497],
 ["Perforado",30,19,11,0.47,25082456],
 ["Macizo perforado",24,10,12,0.28,10497172],
 ["Macizo perforado",23,9,10,0.18,10421180],
 ["Tosco",24,10,11,0.18,10850525],
 ["Tosco",24,7,11,0.12,25041348],
 ["Gero",27.5,9,12.5,0.21,10821986],
 ["Macizo",22.5,4,11,0.5,10921302],
 ["Rústico",22.5,4,10,0.45,25086941],
 ["Cara vista",24,5,11.5,0.45,25083346],
 ["Cara vista",28,5,13.5,0.57,25031587],
 ["Cara vista",24,5,12,0.72,10743334],
 ["Cara vista",24,4.8,11.4,0.36,10797171],
 ["Klinker",24,5,11.5,0.42,25066690],
 ["Klinker",23.6,5,11.4,0.47,10797185],
 ["Termoarcilla",30,19,14,0.62,10946971],
 ["Termoarcilla",30,19,19,0.8,10946985],
 ["Termoarcilla",30,19,24,1.01,10946992],
 ["Bloque gris",39,19,9,0.57,25095353],
 ["Bloque gris",39,19,14,0.64,10568292],
 ["Bloque gris",39,19,19,0.67,10568285],
 ["Bloque gris",40,20,10,0.64,10938466],
 ["Bloque gris",40,20,15,0.68,10845940],
 ["Bloque gris",40,20,20,0.7,10845954],
 ["Bloque gris",50,20,10,0.47,25022263],
 ["Bloque gris",50,20,12,0.63,25041177],
 ["Bloque gris",50,20,15,0.58,25053429],
 ["Bloque gris",50,20,20,1.4,10556826],
 ["Bloque gris",50,25,9,0.53,10625790],
 ["Bloque liso blanco",39,19,15,0.74,10756333],
 ["Bloque liso blanco",39,19,19,0.87,10756312],
 ["Bloque split blanco",39,19,19,1.28,25059532],
 ["Bloque split crema",39,19,19,1.45,25059541],
 ["Bloque split albero",39,19,19,1.45,25084152],
 ["Bloque hidrófugo",39,19,19,1.06,10521560],
 ["Bloque hidrófugo",40,20,15,1.07,25026881],
 ["Bloque ligero",39,19,19,0.52,25077481],
 ["Bloque tapado",39,19,19,0.57,25077468],
 ["Bloque ciego",40,20,20,0.59,10808952],
 ["Bloque semitapado",40,20,20,0.57,10808700],
 ["Hormigón celular",62.5,25,7,1.96,25045893],
 ["Refractario",22,3,11,0.63,10757110],
 ["Refractario",22,4,11,0.61,25030329],
 ["Refractario",22,5,11,0.87,10757124],
 ["Gran formato",70.5,51.5,7,2.22,10906875],
 ["Acústico",40,20,11.5,1.16,25035130],
 ["Rasillón",100,25,3.5,1.32,10188234],
 ["Rasillón",100,25,4,1.48,25034071],
 ["Rasillón",100,30,4,1.63,10756893],
 ["Rasillón",80,25,3,0.99,10756865],
 ["Rasillón",80,25,4,0.99,10756872],
 ["Rasillón",70,30,4,1.6,25115496],
 ["Hueco doble",24,11.5,9,0.29,"hueco9"],
 ["Perforado",24,9,11,0.38,"perforado9"],
];
const masonryProducts = {
 cement:['Cemento gris 32,5 N · 25 kg',3.14,10678003],
 small:['Arena de fábrica 0–2 mm · 25 kg',.86,10399991],
 big:['Arena fina 0–2 mm · 1.000 kg',25.58,10977050],
 bulk:['Arena a granel (estimación propia)',34,null],
 m5:['Mortero seco M5 · 25 kg',1.60,10734451,1.75,25],
 m75:['Mortero seco M7,5 · 25 kg',1.40,25029331,1.8,25],
 thin:['Mortero cola para hormigón celular · 25 kg',17.07,25045892,1.4,25],
 fire:['Mortero refractario · 25 kg',10.41,10300570,1.75,25],
 glue:['Pegamento de escayola · 18 kg',6.97,10658732,1,18]
};
const masonrySize=dims=>dims.map(x=>String(x).replace('.',',')).join('×')+' cm';
const masonryLabel=([family,l,h,t])=>family+' '+masonrySize([l,h,t]);
function masonryFields(){
 const groups=new Map();
 for(const row of masonryFormats){
  const key=row[0].startsWith('Bloque')?'Bloques de hormigón':row[0];
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push('<option value="'+row[5]+'">'+masonryLabel(row)+'</option>');
 }
 const options=[...groups].map(([key,list])=>'<optgroup label="'+key+'">'+list.join('')+'</optgroup>').join('');
 const field=(title,html,when='')=>'<label data-system-field="masonry" data-mason="'+when+'">'+title+html+'</label>';
 const input=(key,title,val,min,max,when='')=>field(title,'<input type="number" inputmode="decimal" step="any" name="advanced'+key+'" value="'+val+'" min="'+min+'" max="'+max+'">',when);
 const select=(key,title,html,when='')=>field(title,'<select name="advanced'+key+'">'+html+'</select>',when);
 return select('Format','Pieza · largo × alto × espesor','<option value="custom">Otra pieza a medida</option>'+options.replace('<option ','<option selected '))+
 field('Nombre de la pieza','<input name="advancedPieceName" maxlength="60" placeholder="Pieza a medida">','custom')+
 input('PieceL','Largo (cm)',39,1,500,'custom')+input('PieceH','Alto (cm)',19,1,300,'custom')+input('PieceT','Espesor (cm)',19,1,150,'custom')+
 select('Bond','Colocación','<option value="normal">Según medidas indicadas</option><option value="rotate">Intercambiar alto y espesor</option><option value="header">A tizón · intercambiar largo y espesor</option>')+
 select('Module','Medidas de la pieza','<option value="real">Reales · sumar juntas</option><option value="nominal">Modulares · ya incluyen juntas</option>')+
 input('JointH','Junta horizontal (mm)',10,0,50)+input('JointV','Junta vertical (mm)',10,0,50)+
 select('Binder','Material de agarre','<option value="mix">Cemento y arena</option>'+Object.entries(masonryProducts).filter(([,p])=>p.length>3).map(([k,p])=>'<option value="'+k+'">'+p[0]+'</option>').join('')+'<option value="none">Solo piezas</option>')+
 select('Mix','Dosificación cemento : arena (volumen)',[3,4,5,6].map(n=>'<option '+(n===4?'selected ':'')+'value="1:'+n+'">1 : '+n+'</option>').join(''),'mix')+
 select('Sand','Suministro de arena','<option value="small">Saco de 25 kg</option><option value="big">Saca de 1.000 kg</option><option value="bulk">Granel por m³</option>','mix')+
 field('Mortero según ficha (l/m², opcional)','<input name="advancedLitres" type="number" step="any" min="0" inputmode="decimal" placeholder="Automático según juntas">','mix')+
 input('SandDensity','Densidad arena (kg/m³)',1600,500,2500,'density')+
 input('BinderRate','Consumo del preparado (kg/l de mezcla)',1.75,.1,5,'ready')+
 field('Consumo real de agarre (kg/m², opcional)','<input name="advancedOverride" type="number" step="any" min="0" inputmode="decimal" placeholder="Automático según juntas">','ready')+
 '<small data-system-field="masonry" class="formula-note" id="masonryNote" style="grid-column:1/-1"></small>';
}
function syncMasonry(f){
 const el=k=>f.elements.namedItem('advanced'+k);
 if(!el('Binder'))return;
 const active=el('System').value==='masonry',code=el('Format').value;
 const row=masonryFormats.find(r=>String(r[5])===code),family=row?.[0];
 if(f.dataset.masonryCode!==code){
  f.dataset.masonryCode=code;
  el('Module').value=family?.startsWith('Bloque')&&[40,50].includes(row[1])?'nominal':'real';
  el('Bond').value='normal';el('Litres').value='';
  const customFormat=code==='custom';
  const recommended=({'Hormigón celular':'thin',Refractario:'fire','Gran formato':'glue',Rasillón:'none'})[family];
  const type=recommended||(!customFormat&&['mix','m5','m75','none'].includes(el('Binder').value)&&!f.dataset.specialBinder?el('Binder').value:'mix');
  f.dataset.specialBinder=recommended||'';
  el('Binder').value=type;
  el('JointH').value=({thin:2,fire:3,glue:3,none:0})[recommended]??10;
  el('JointV').value=family==='Termoarcilla'?0:el('JointH').value;
  el('Override').value='';
 }
 const type=el('Binder').value, mix=type==='mix',ready=!mix&&type!=='none';
 if(f.dataset.binder!==type){
  f.dataset.binder=type;el('Override').value='';
  if(ready)el('BinderRate').value=masonryProducts[type][3];
 }
 const show={custom:code==='custom',mix,ready,density:mix&&el('Sand').value!=='bulk'};
 f.querySelectorAll('[data-mason]').forEach(label=>{label.hidden=!active||!!label.dataset.mason&&!show[label.dataset.mason]});
 const direct=el('SurfaceMode').value==='net';
 el('SurfaceMode').querySelector('[value="net"]').hidden=!active;
 for(const k of ['WallLength','WallHeight','OpeningArea'])if(active)el(k).closest('label').hidden=direct;
 if(active)f.querySelector('#masonryNote').textContent=(row?masonryLabel(row)+' · '+(typeof row[5]==='number'?'OBRAMAT ref. '+row[5]:'Estimación propia'):'Pieza a medida · introduce su precio')+'. Precios orientativos sin IVA, editables. Referencias de diciembre de 2026. Pueden variar por almacén. Comprueba juntas y consumo en la ficha del fabricante.';
}
function purchaseQuantity(q,waste,unit){
 const factor=['ud','saco','saca'].includes(unit)?1:100;
 return q>0?Math.max(1,Math.ceil(q*(1+waste/100)*factor-1e-9))/factor:0;
}
function masonryBill(form,area,waste){
 const val=k=>form.elements.namedItem('advanced'+k)?.value;
 const code=val('Format'),custom=code==='custom',row=masonryFormats.find(r=>String(r[5])===code);
 if(!row&&!custom)return null;
 const n=k=>val(k)===''?NaN:Number(val(k));
 let [l,h,t]=custom?['PieceL','PieceH','PieceT'].map(n):row.slice(1,4);
 if(!(l>=1&&l<=500&&h>=1&&h<=300&&t>=1&&t<=150))return null;
 const product=custom?(val('PieceName')?.trim()||'Pieza a medida')+' '+masonrySize([l,h,t]):masonryLabel(row);
 if(val('Bond')==='rotate')[h,t]=[t,h];
 if(val('Bond')==='header')[l,t]=[t,l];
 const jh=n('JointH')/10,jv=n('JointV')/10,nominal=val('Module')==='nominal';
 if(!(jh>=0&&jv>=0&&jh<=5&&jv<=5))return null;
 const width=l+(nominal?0:jv),height=h+(nominal?0:jh);
 if(width<=jv||height<=jh)return null;
 const rate=10000/(width*height),specified=val('Binder')==='mix'&&val('Litres')!=='';
 const litres=specified?area*n('Litres'):area*rate*(width*jh+(height-jh)*jv)*t/1000;
 if(!Number.isFinite(litres)||litres<0)return null;
 const items=[];
 function add([name,referencePrice,ref],qty,materialUnit){
  if(qty>0)items.push({name,referencePrice,ref,quantity:qty,materialUnit,waste,calculated:purchaseQuantity(qty,waste,materialUnit)});
 }
 add([product,row?.[4]??0,typeof row?.[5]==='number'?row[5]:null],area*rate,'ud');
 const type=val('Binder');
 items[0].basis=masonrySize([l,h,t])+' · '+fmt(rate)+' ud/m² antes de merma';
 if(type==='none')return items;
 const override=val('Override')!=='';
 if(type==='mix'){
  const parts=Number(val('Mix').split(':')[1]),sand=val('Sand'),density=n('SandDensity');
  if(![3,4,5,6].includes(parts)||!['small','big','bulk'].includes(sand)||sand!=='bulk'&&!(density>=500&&density<=2500))return null;
  const cementVolume=litres/1000*1.33/(1+parts),sandVolume=cementVolume*parts;
  add(masonryProducts.cement,cementVolume*1440/25,'saco');
  add(masonryProducts[sand],sand==='bulk'?sandVolume:sandVolume*density/(sand==='big'?1000:25),sand==='bulk'?'m³':sand==='big'?'saca':'saco');
  items[0].basis+=' · Mezcla 1:'+parts+' (factor seco 1,33 y cemento 1.440 kg/m³)';
 }else{
  const pack=masonryProducts[type],kg=override?n('Override')*area:litres*n('BinderRate');
  if(!pack||!(kg>=0&&Number.isFinite(kg))||!override&&!(n('BinderRate')>=.1&&n('BinderRate')<=5))return null;
  add(pack,kg/pack[4],'saco');
  if(override){items[0].basis+=' · '+fmt(n('Override'))+' kg/m² de preparado';return items}
 }
 items[0].basis+=' · '+fmt(litres)+(specified?' l según ficha':' l de juntas completas')+' antes de merma';
 return items;
}

function getAdvancedWorkArea(form){
 const v=n=>num(form.elements.namedItem(n)?.value),mode=form.elements.namedItem('advancedSurfaceMode')?.value||'floor',id=String(form.elements.namedItem('advancedMeasurement')?.value||''),m=dataFor()?.measurements.find(x=>x.id===id)||(pendingPlanMeasurement?.id===id?pendingPlanMeasurement:null);
 if(!m)return 0;
 const system=form.elements.namedItem('advancedSystem')?.value;
 if(system==='tileWall'||system==='tileFloor')return Math.max(0,m.unit==='m²'?(Number(m.result)||0):v('advancedArea'));
 if(system==='masonry'){
  if(mode==='net')return m.unit==='m²'?Math.max(0,num(m.result)):0;
  if(mode==='singleWall'||mode==='roomWalls'){
   const length=v('advancedWallLength'),height=v('advancedWallHeight'),open=v('advancedOpeningArea');
   return length>0&&height>0&&open>=0?Math.max(0,length*height-open):0;
  }
 }
 const openings=Math.max(0,v('advancedOpeningArea')||Number(m.openingArea)||0);
 if(mode==='floor')return Math.max(0,m.unit==='m²'?(Number(m.result)||0):v('advancedArea'));
 const height=Math.max(0,Number(m.height)||v('advancedWallHeight'));
 let length=Math.max(0,v('advancedWallLength'));
 if(mode==='roomWalls'){
  if(Number(m.perimeter)>0)length=Number(m.perimeter);
  else if(Number(m.length)>0&&Number(m.width)>0)length=2*(Number(m.length)+Number(m.width));
  else if(Number(m.length)>0)length=Number(m.length);
 }else if(mode==='singleWall'){
  if(Number(m.length)>0)length=Number(m.length);
  else if(m.unit==='m²'&&Number(m.result)>0)return Math.max(0,Number(m.result)-openings);
 }
 const gross=length*height;
 return Math.max(0,gross-openings);
}
function advancedSurfaceLabel(form){const mode=form.elements.namedItem('advancedSurfaceMode')?.value||'floor';return mode==='net'?'Superficie neta de la medición':mode==='roomWalls'?'Paredes de estancia (perímetro × altura)':mode==='singleWall'?'Una pared (longitud × altura)':'Superficie de suelo / techo';}
function buildAdvancedMaterialBill(form){
 const v=n=>num(form.elements.namedItem(n)?.value),area=getAdvancedWorkArea(form),waste=v('advancedWaste'),th=v('advancedThickness')/100,system=form.elements.namedItem('advancedSystem')?.value,format=form.elements.namedItem('advancedFormat')?.value,items=[];
 if(!(area>0)||waste<0||waste>30)return null;
 const mode=form.elements.namedItem('advancedSurfaceMode')?.value||'floor';if(['masonry','drywall','gypsum','render'].includes(system)&&mode==='floor')return null;if(['tileWall','tileFloor','concrete'].includes(system)&&mode!=='floor')return null;
 const add=(name,qty,unit)=>{if(qty>0)items.push({name,quantity:qty,materialUnit:unit,waste,calculated:unit==='ud'||unit==='saco'?Math.ceil(qty*(1+waste/100)):Math.ceil(qty*(1+waste/100)*100)/100})};
 if(system==='masonry')return masonryBill(form,area,waste);
 else if(system==='drywall'){const boardFormat=form.elements.namedItem('advancedFormatBoard')?.value||'board250',boardArea=boardFormat==='board300'?3.6:boardFormat==='boardH'?2.4:3,spacing=Math.max(.3,Math.min(.8,v('advancedStud')/100)),height=Math.max(1,Number(form.elements.namedItem('advancedWallHeight')?.value)||2.5),wallLength=Math.max(0,Number(form.elements.namedItem('advancedWallLength')?.value)||area/height),sides=Math.max(1,Math.min(2,v('advancedBoardSides')||1)),faceArea=area*sides,profile=form.elements.namedItem('advancedProfile')?.value||'48',boardName=boardFormat==='boardH'?'Placa hidrófuga 200x120 13 mm':boardFormat==='boardF'?'Placa especial resistente al fuego (precio por confirmar)':boardFormat==='board15'?'Placa estándar 250x120 15 mm':boardFormat==='board300'?'Placa estándar 300x120 13 mm':'Placa estándar 250x120 13 mm';const addPack=(name,qty,unit,packSize)=>{if(qty>0)items.push({name,quantity:qty,materialUnit:unit,waste,calculated:Math.ceil(qty*(1+waste/100)/packSize)})};addPack(boardName,faceArea,'ud',boardArea);addPack('Montante '+profile+' mm · barra de 3 m',((wallLength/spacing)+1)*height,'ud',3);addPack('Canal '+profile+' mm · barra de 3 m',wallLength*2,'ud',3);add('Tornillos para placa 3,5×25',faceArea*20,'ud');add('Cinta de juntas 50 mm',faceArea*.8,'m');add('Pasta de juntas',faceArea*.35,'kg');add('Tornillos metal-metal',Math.ceil(wallLength/spacing)*2,'ud');addPack('Banda acústica · rollo de 10 m',wallLength*2,'ud',10);if(form.elements.namedItem('advancedInsulation')?.checked)add('Aislamiento lana mineral',area,'m²')}
 else if(system==='gypsum'){const kg=area*(v('advancedThickness')||1)/100*100*v('advancedGypsumRate');add('Sacos de yeso 17 kg',kg/17,'saco');items[items.length-1].theoreticalKg=kg}
 else if(system==='render'){const kg=area*(v('advancedThicknessRender')||1.5)/100*100*v('advancedMortarRate');add('Sacos de mortero de enfoscado / revoco 25 kg',kg/25,'saco');items[items.length-1].theoreticalKg=kg}
 else if(system==='tileWall'||system==='tileFloor'){const format=form.elements.namedItem('advancedTileFormat')?.value||'30x60',customW=v('advancedTileWidth'),customH=v('advancedTileHeight'),adhesiveType=form.elements.namedItem('advancedAdhesiveType')?.value||'C1',adhesiveRate=v('advancedAdhesiveRate'),adhesiveKg=area*adhesiveRate,dims=format==='custom'?[customW,customH]:format.split('x').map(Number),pieceArea=dims.length===2&&dims.every(n=>Number.isFinite(n)&&n>0)?dims[0]*dims[1]/10000:0,tileLabel=dims.length===2&&pieceArea>0?dims[0]+' × '+dims[1]+' cm':'formato sin definir';if(format==='custom'&&!(customW>0&&customH>0))return null;add((system==='tileWall'?'Azulejo':'Baldosa / losa')+' '+tileLabel,area,'m²');add('Adhesivo cementoso '+adhesiveType+' (sacos de 25 kg)',adhesiveKg/25,'saco');items[items.length-1].theoreticalKg=adhesiveKg;const groutKg=area*v('advancedGroutRate');add('Mortero de rejuntado (envases de 5 kg)',groutKg/5,'saco');items[items.length-1].theoreticalKg=groutKg}
 else if(system==='concrete'){const m3=area*(v('advancedThicknessConcrete')||10)/100;add('Hormigón preparado',m3,'m³');add('Sacos de cemento de 25 kg',m3*300/25,'saco');items[items.length-1].theoreticalKg=m3*300;add('Arena (estimación)',m3*.5,'m³');add('Grava (estimación)',m3*.8,'m³')}
 return items;
}
function materialReferencePrice(item){
 if(item.referencePrice!=null)return item.referencePrice;
 const catalog=window.LQDD_MATERIAL_CATALOG_ES?.materials||{},name=String(item.name||'').toLowerCase();
 const match=(key)=>catalog[key]?.price?.typical;
 const direct={
  'placa estándar 250x120 13 mm':7.70,
  'placa estándar 250x120 15 mm':17.17,
  'placa hidrófuga 200x120 13 mm':10.77,
  'placa estándar 300x120 13 mm':9.24,
  'montante 48 mm · barra de 3 m':2.40,
  'montante 70 mm · barra de 3 m':2.95,
  'canal 48 mm · barra de 3 m':2.18,
  'canal 70 mm · barra de 3 m':3.06,
  'tornillos para placa 3,5×25':0.0059,
  'cinta de juntas 50 mm':0.024,
  'pasta de juntas':0.598,
  'tornillos metal-metal':0.0064,
  'banda acústica · rollo de 10 m':8.50,
  'ladrillo de fábrica':match('ladrillo perforado 24x11x7'),
  'bloque de hormigón':match('bloque hormigon 39x19x19'),
  'placas de yeso laminado':match('placa yeso laminado 250x120 13mm'),
  'placa yeso laminado hidrófuga 250x120 13mm':match('placa yeso laminado hidrofuga 250x120 13mm'),
  'placa yeso laminado resistente al fuego 250x120 13mm':match('placa yeso laminado fuego 250x120 13mm'),
  'placa yeso laminado 250x120 15mm':match('placa yeso laminado 250x120 15mm'),
  'montantes metálicos 48 mm':match('montante galvanizado 48mm'),
  'montantes metálicos 70 mm':match('montante galvanizado 70mm'),
  'montantes metálicos 90 mm':match('montante galvanizado 90mm'),
  'canales superior e inferior 48 mm':match('canal galvanizado 48mm'),
  'canales superior e inferior 70 mm':match('canal galvanizado 70mm'),
  'canales superior e inferior 90 mm':match('canal galvanizado 90mm'),
  'tornillos para placas':match('tornillo placa'),
  'cinta de juntas':match('cinta juntas'),
  'pasta de juntas':match('pasta juntas'),
  'yeso de enlucido':match('yeso enlucido saco 17 kg')/17,
  'sacos de yeso 17 kg':match('yeso enlucido saco 17 kg'),
  'mortero de enfoscado / revoco':0,
  'sacos de mortero 25 kg':match('mortero enfoscado saco 25 kg'),
  'adhesivo cementoso':0,
  'sacos de adhesivo 25 kg':match('adhesivo cementoso saco 25 kg'),
  'mortero de rejuntado':match('rejuntado'),
  'hormigón preparado':match('hormigon preparado'),
  'cemento (sacos de 25 kg)':match('cemento saco 25 kg'),
  'arena de obra':match('arena obra')
 };
 if(name.startsWith('ladrillo hueco sencillo'))return Math.max(0,num(match('ladrillo '+name.replace('ladrillo ','').replaceAll(' ',' ').replace('hueco sencillo ','hueco sencillo '))));
 if(name.startsWith('ladrillo hueco doble'))return Math.max(0,num(match(name.replace('ladrillo ','ladrillo '))));
 if(name.startsWith('ladrillo perforado 24x11x9'))return Math.max(0,num(match('ladrillo perforado 24x11x9')));
 if(name==='bloque de hormigón')return Math.max(0,num(match('bloque hormigon 39x19x19')));
 if(Object.prototype.hasOwnProperty.call(direct,name))return Math.max(0,num(direct[name]));
 if(name==='cemento (estimación)')return num(match('cemento saco 25 kg'))/25;
 return 0;
}
function materialPriceKey(x){return (x.ref||x.name)+'|'+x.materialUnit}
function applyMaterialPrices(form,items){
 const d=dataFor();
 for(const x of items){
  const key=materialPriceKey(x),manual=form.priceEdits?.get(key);
  const saved=d.materialPriceDefaults?.[key]??d.materials?.findLast?.(m=>m.priceKey===key)?.unitPrice??d.materialPriceDefaults?.[x.name];
  x.manualUnitPrice=manual??x.manualUnitPrice??saved??materialReferencePrice(x);
 }
}
function editPreviewPrice(field){
 const form=field.form,items=buildAdvancedMaterialBill(form),i=Number(field.dataset.materialIndex);
 if(!items?.[i])return;
 const key=materialPriceKey(items[i]);
 form.priceEdits??=new Map();
 if(field.value==='')form.priceEdits.delete(key);
 else form.priceEdits.set(key,Math.max(0,num(field.value)));
 applyMaterialPrices(form,items);
 const cost=estimateMaterialCost(items[i]);
 field.closest('.advanced-price-item').querySelector('.advanced-price-total').textContent=fmt(cost.estimatedCost)+' €';
 const total=items.reduce((sum,x)=>sum+estimateMaterialCost(x).estimatedCost,0);
 form.querySelector('#calcSubtotal').textContent=fmt(total)+' €';
 form.querySelector('#costPerArea').textContent=fmt(total/num(form.elements.namedItem('advancedArea').value))+' €/m²';
}
function estimateMaterialCost(item){
 const price=Math.max(0,num(item.manualUnitPrice??materialReferencePrice(item)));
 return {unitPrice:price,estimatedCost:Number(item.calculated||0)*price,priced:price>0};
}
function updateAdvancedMaterialPreview(){const f=$('#materialForm'),out=$('#advancedCalcResult');if(!f||!out)return;syncMasonry(f);const area=getAdvancedWorkArea(f),areaField=f.elements.namedItem('advancedArea'),system=f.elements.namedItem('advancedSystem')?.value,shownArea=system==='drywall'?area*Math.max(1,Math.min(2,num(f.elements.namedItem('advancedBoardSides')?.value)||1)):area;if(areaField)areaField.value=shownArea?shownArea.toFixed(2):'';const items=buildAdvancedMaterialBill(f),mode=f.elements.namedItem('advancedSurfaceMode')?.value||'floor',needsWall=['masonry','drywall','gypsum','render'].includes(system),warning=needsWall&&mode==='floor'?'<p class="calc-warning">Este sistema trabaja sobre paredes. Selecciona el tipo de superficie y revisa sus datos.</p>':'';if(items){applyMaterialPrices(f,items);const priced=items.filter(x=>estimateMaterialCost(x).priced),subtotal=priced.reduce((sum,x)=>sum+estimateMaterialCost(x).estimatedCost,0);out.innerHTML='<strong>Superficie de cálculo: '+fmt(shownArea)+' m²</strong><p>'+(system==='drywall'?(num(f.elements.namedItem('advancedBoardSides')?.value)===2?'Dos caras':'Una cara'):esc(advancedSurfaceLabel(f)))+'</p>'+(items[0]?.basis?'<p class="formula-note">'+esc(items[0].basis)+'</p>':'')+'<strong>Materiales y precios:</strong><div class="advanced-price-list">'+items.map((x,i)=>{const p=estimateMaterialCost(x),unitLabel=x.materialUnit==='saco'?'saco':x.materialUnit==='m²'?'m²':x.materialUnit==='m³'?'m³':x.materialUnit==='ud'?'unidad':x.materialUnit;return '<div class="advanced-price-item"><div class="advanced-price-item-head"><strong>'+esc(x.name)+(x.ref?' · Ref. '+x.ref:'')+'</strong><span>'+formatMaterialQuantity(x.calculated,x.materialUnit)+(x.theoreticalKg?' · '+fmt(x.theoreticalKg)+' kg teóricos':'')+'</span></div><div class="advanced-price-item-controls"><label>Precio / '+esc(unitLabel)+'<input type="number" min="0" step="any" inputmode="decimal" name="advancedMaterialPrice" data-material-index="'+i+'" value="'+(p.unitPrice||f.priceEdits?.has(materialPriceKey(x))||Object.hasOwn(dataFor().materialPriceDefaults||{},materialPriceKey(x))?p.unitPrice:'')+'" placeholder="Introduce precio"></label><strong class="advanced-price-total">'+fmt(p.estimatedCost)+' €</strong></div></div>'}).join('')+'</div><strong>Subtotal '+(system==='masonry'?'sin IVA ':'')+'<span id="calcSubtotal">'+fmt(subtotal)+' €</span> · <span id="costPerArea">'+fmt(subtotal/shownArea)+' €/m²</span></strong><p class="formula-note">La superficie y los revestimientos se calculan en m². Los adhesivos y morteros se calculan por sacos o envases completos; introduce el precio por m² o por saco según corresponda.</p><p class="formula-note">Estimación de suministro. Comprueba el soporte, llana, formato, junta y ficha técnica del fabricante antes de comprar.</p>';return}out.innerHTML=warning+(system==='masonry'?'Elige una medición y revisa la superficie, los huecos y las juntas.':'Selecciona una medición y revisa los datos. Para formatos especiales introduce ancho y alto.')}
function updateAdvancedSystemFields(){
 const form=$('#materialForm');if(!form)return;
 const system=form.elements.namedItem('advancedSystem')?.value||'masonry',mode=form.elements.namedItem('advancedSurfaceMode');
 form.querySelectorAll('[data-system-field]').forEach(label=>{label.hidden=!label.dataset.systemField.split(' ').includes(system)});
 if(mode){
  if(mode.value==='net'&&system!=='masonry')mode.value='roomWalls';const tileSystem=['tileWall','tileFloor'].includes(system),wallOnly=['masonry','drywall','gypsum','render'].includes(system),floorOnly=['tileFloor','concrete'].includes(system);
  const surfaceLabel=mode.closest('label');if(surfaceLabel)surfaceLabel.hidden=tileSystem;
  ['advancedWallLength','advancedWallHeight','advancedOpeningArea'].forEach(name=>{const el=form.elements.namedItem(name),label=el?.closest('label');if(label)label.hidden=tileSystem||!label.dataset.systemField.split(' ').includes(system)});
  [...mode.options].forEach(option=>{option.hidden=(wallOnly&&option.value==='floor')||(floorOnly&&option.value!=='floor')});
  if(wallOnly&&mode.value==='floor')mode.value='roomWalls';
  if(floorOnly)mode.value='floor';
 }
 updateAdvancedMaterialPreview();
}
function renderMaterialCatalogSummary(){
 const catalog=window.LQDD_MATERIAL_CATALOG_ES;
 if(!catalog?.materials)return '';
 const entries=Object.entries(catalog.materials);
 const rows=entries.map(([name,item])=>'<tr><td>'+esc(name)+'</td><td>'+fmt(item.price.min)+'–'+fmt(item.price.max)+' € / '+esc(item.unit)+'</td><td>'+fmt(item.price.typical)+' €</td></tr>').join('');
 return '<section class="module-panel material-reference-panel"><div class="panel-heading"><div><h3>Precios orientativos de referencia</h3><p>Bandas de planificación; no son ofertas ni precios en tiempo real.</p></div><span class="field-help">España · '+esc(catalog.updated)+'</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Material</th><th>Rango orientativo</th><th>Referencia habitual</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="formula-note">'+esc(catalog.disclaimer)+'</p><p class="formula-note">Fuentes metodológicas: <a href="https://generadordeprecios.info/obra_nueva/index.html" target="_blank" rel="noopener">CYPE Generador de Precios</a> · <a href="https://www.placo.es/documents/catalogos-manuales-y-guias/manual-del-instalador-2026.pdf" target="_blank" rel="noopener">Manual Placo 2026</a>. Los rangos numéricos de esta primera versión son estimaciones propias, no datos extraídos de esas bases.</p></section>';
}
function formatMaterialQuantity(quantity,unit){const plural={'saca':'sacas','saco':'sacos','ud':'ud','kg':'kg','g':'g','m²':'m²','m³':'m³','ml':'ml','l':'l','rollo':'rollos','caja':'cajas'};const singular={'saco':'saco','ud':'ud','kg':'kg','g':'g','m²':'m²','m³':'m³','ml':'ml','l':'l','rollo':'rollo','caja':'caja'};return fmt(quantity)+' '+(Math.abs(Number(quantity)-1)<0.000001?(singular[unit]||unit):(plural[unit]||unit));}
function renderMaterials(){
 const d=dataFor(),measurements=d.measurements||[];
 const rows=d.materials.map(m=>{const qty=Number(m.calculated??m.quantity??0),unit=m.materialUnit||'ud',price=Number(m.unitPrice||0),waste=Number(m.waste||0),linked=measurements.find(x=>x.id===m.measurementId);return '<tr><td>'+esc(m.name)+'</td><td>'+formatMaterialQuantity(qty,unit)+'</td><td>'+fmt(waste)+' %</td><td>'+fmt(price)+' €</td><td><strong>'+fmt(qty*price)+' €</strong></td><td>'+(linked?'Vinculado a: '+esc(linked.name)+(m.workSurface?' · '+esc(m.workSurface)+' · '+fmt(m.workArea||0)+' m²':''):'Material libre')+'</td><td><button class="table-action" data-action="edit-material" data-id="'+m.id+'">Modificar</button> <button class="table-action danger-text" data-action="delete-material" data-id="'+m.id+'">Borrar</button></td></tr>'}).join('');
 const total=d.materials.reduce((sum,m)=>sum+Number(m.calculated??m.quantity??0)*Number(m.unitPrice||0),0);
 const optionMeasurements=pendingPlanMeasurement?[...measurements.filter(m=>m.id!==pendingPlanMeasurement.id),pendingPlanMeasurement]:measurements;const opts=optionMeasurements.map(m=>'<option value="'+esc(m.id)+'" '+(pendingPlanMeasurement?.id===m.id?'selected':'')+'>'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+(pendingPlanMeasurement?.id===m.id?' · desde plano, sin guardar':'')+'</option>').join('');
 const draftHtml=advancedMaterialDraft?'<section class="module-panel"><div class="panel-heading"><div><h3>Cálculo provisional · '+esc(advancedMaterialDraft.measurementName)+'</h3><p>'+esc(advancedMaterialDraft.systemLabel)+' · '+fmt(advancedMaterialDraft.area)+' '+esc(advancedMaterialDraft.measurementUnit)+'</p></div><strong class="budget-total">'+fmt(advancedMaterialDraft.items.reduce((s,x)=>s+estimateMaterialCost(x).estimatedCost,0))+' €</strong></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Material</th><th>Cantidad</th><th>Precio unitario</th><th>Coste orientativo</th></tr></thead><tbody>'+advancedMaterialDraft.items.map(x=>{const p=estimateMaterialCost(x);return '<tr><td>'+esc(x.name)+'</td><td>'+formatMaterialQuantity(x.calculated,x.materialUnit)+'</td><td>'+fmt(p.unitPrice)+' €</td><td>'+fmt(p.estimatedCost)+' €</td></tr>'}).join('')+'</tbody></table></div><div class="form-actions"><button type="button" class="primary-button" data-action="save-advanced-draft">Guardar cálculo en la obra</button><button type="button" class="small-button danger-button" data-action="clear-advanced-draft">Borrar cálculo provisional</button></div></section>':'';
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Calculadora de materiales</h3><p>Selecciona una medición guardada y calcula los materiales. El cálculo no se guarda hasta que pulses «Guardar».</p></div><strong class="budget-total">'+(advancedMaterialDraft?fmt(advancedMaterialDraft.items.reduce((sum,item)=>sum+estimateMaterialCost(item).estimatedCost,0))+' €':'—')+'</strong></div><form novalidate id="materialForm" class="data-form"><section class="material-quick-calc advanced-material-calc"><div class="form-grid"><label>Medición de obra<select name="advancedMeasurement" required><option value="">Elegir medición guardada</option>'+opts+'</select></label><label>Sistema constructivo<select name="advancedSystem"><option value="masonry">Fábrica de ladrillo / bloque</option><option value="drywall">Tabique de Pladur</option><option value="gypsum">Enlucido de yeso</option><option value="render">Enfoscado / revoco</option><option value="tileWall">Alicatado de paredes</option><option value="tileFloor">Solado de suelo</option><option value="concrete">Hormigón</option></select></label><label data-system-field="masonry drywall gypsum render">Qué superficie vas a ejecutar<select name="advancedSurfaceMode"><option value="floor">Suelo / techo (m² de la medición)</option><option value="net">m² netos de pared ya medidos</option><option value="roomWalls">Paredes de la estancia (perímetro × altura)</option><option value="singleWall">Un tabique o pared (longitud × altura)</option></select></label><label>Superficie de trabajo calculada (m²)<input name="advancedArea" type="number" min="0.01" step="0.01" value="0" readonly></label><label hidden data-system-field="masonry drywall gypsum render">Longitud de pared / perímetro (m)<input name="advancedWallLength" type="number" min="0.01" step="0.01" placeholder="Se obtiene del plano si hay dimensiones"></label><label hidden data-system-field="masonry drywall gypsum render">Altura de pared (m)<input name="advancedWallHeight" type="number" min="1" step="0.05" value="2.5"></label><label hidden data-system-field="masonry drywall gypsum render">Huecos de puertas y ventanas a descontar (m²)<input name="advancedOpeningArea" type="number" min="0" step="0.01" value="0"></label><label>Merma (%)<input name="advancedWaste" type="number" min="0" max="30" step="0.5" value="5"></label>' +masonryFields()+ '<label hidden data-system-field="drywall">Caras de Pladur<select name="advancedBoardSides"><option value="1" selected>Una cara</option><option value="2">Dos caras</option></select></label><label hidden data-system-field="drywall"><span>Aislamiento (opcional)</span><input type="checkbox" name="advancedInsulation"> Añadir lana mineral</label><label hidden data-system-field="drywall">Tipo y espesor de placa<select name="advancedFormatBoard"><option value="board250">Placa estándar 250×120×1,3 cm</option><option value="board300">Placa estándar 300×120×1,3 cm</option><option value="board15">Placa 250×120×1,5 cm</option><option value="boardH">Placa hidrófuga 250×120×1,3 cm</option><option value="boardF">Placa resistente al fuego 250×120×1,3 cm</option></select></label><label hidden data-system-field="drywall">Ancho de montante y canal<select name="advancedProfile"><option value="48">Perfil 48 mm</option><option value="70">Perfil 70 mm</option><option value="90">Perfil 90 mm</option></select></label><label hidden data-system-field="drywall">Separación montantes (cm)<select name="advancedStud"><option value="40">40 cm</option><option value="60">60 cm</option></select></label><label hidden data-system-field="gypsum">Espesor de yeso (cm)<input name="advancedThickness" type="number" min="0.1" step="0.1" value="1"></label><label hidden data-system-field="gypsum">Consumo yeso (kg/m²/cm)<input name="advancedGypsumRate" type="number" min="1" step="0.1" value="8.5"></label><label hidden data-system-field="render">Espesor de enfoscado (cm)<input name="advancedThicknessRender" type="number" min="0.1" step="0.1" value="1.5"></label><label hidden data-system-field="render">Consumo mortero (kg/m²/cm)<input name="advancedMortarRate" type="number" min="1" step="0.1" value="18"></label><label hidden data-system-field="tileWall tileFloor">Formato de pieza<select name="advancedTileFormat"><option value="30x60">30 × 60 cm (azulejo habitual)</option><option value="25x50">25 × 50 cm</option><option value="30x90">30 × 90 cm</option><option value="31.6x60">31,6 × 60 cm</option><option value="60x60">60 × 60 cm (gres / porcelánico)</option><option value="60x120">60 × 120 cm (gran formato)</option><option value="20x20">20 × 20 cm</option><option value="45x45">45 × 45 cm</option><option value="custom">Otro formato / medida especial</option></select></label><label hidden data-system-field="tileWall tileFloor">Ancho de pieza especial (cm)<input name="advancedTileWidth" type="number" min="1" step="0.1" value="30"></label><label hidden data-system-field="tileWall tileFloor">Alto de pieza especial (cm)<input name="advancedTileHeight" type="number" min="1" step="0.1" value="60"></label><label hidden data-system-field="tileWall tileFloor">Consumo adhesivo (kg/m²)<input name="advancedAdhesiveRate" type="number" min="1" step="0.1" value="4"></label><label hidden data-system-field="tileWall tileFloor">Consumo de rejuntado (kg/m²)<input name="advancedGroutRate" type="number" min="0" step="0.05" value="0.5"></label><label hidden data-system-field="tileWall tileFloor">Tipo de adhesivo<select name="advancedAdhesiveType"><option value="C1">Cementoso C1</option><option value="C2">Cementoso C2</option><option value="C2TE">C2 TE</option><option value="S1">Flexible C2 S1</option><option value="S2">Flexible C2 S2</option></select></label><label hidden data-system-field="concrete">Espesor de hormigón (cm)<input name="advancedThicknessConcrete" type="number" min="0.1" step="0.1" value="10"></label></div><div class="live-total" id="advancedCalcResult">Selecciona una medición para ver únicamente los materiales de ese sistema.</div><button type="button" class="primary-button" data-action="calculate-advanced-system">Calcular</button><p class="formula-note">Cantidades y precios orientativos. El cálculo queda provisional hasta que pulses «Guardar cálculo en la obra».</p></section></form></section>'+draftHtml+'<section class="module-panel"><div class="panel-heading"><div><h3>Materiales calculados para esta obra</h3><p>'+d.materials.length+' materiales guardados.</p></div></div>'+(d.materials.length?(()=>{const groups=new Map();d.materials.filter(m=>m.calculationMode==='advanced-system').forEach(m=>{const key=m.calculationGroupId||('legacy-'+m.measurementId+'-'+(m.system||m.calculationName||'materials'));if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m)});const summaries=[...groups.entries()].map(([key,items])=>{const cost=items.reduce((sum,m)=>sum+Number(m.calculated??m.quantity??0)*Number(m.unitPrice||0),0),first=items[0],linked=measurements.find(m=>m.id===first.measurementId);return '<details class="saved-material-group"><summary><span><strong>'+esc(first.calculationName||'Materiales calculados')+'</strong><small> · '+esc(linked?.name||'Medición')+' · '+fmt(first.workArea||0)+' m²</small></span><strong>'+fmt(cost)+' €</strong></summary><div class="table-scroll"><table class="data-table"><thead><tr><th>Material</th><th>Cantidad</th><th>Precio unitario</th><th>Coste</th><th>Merma</th><th>Acciones</th></tr></thead><tbody>'+items.map(m=>'<tr><td>'+esc(m.name)+'</td><td>'+formatMaterialQuantity(m.calculated??m.quantity,m.materialUnit||'ud')+'</td><td>'+fmt(m.unitPrice||0)+' €</td><td>'+fmt(Number(m.calculated??m.quantity??0)*Number(m.unitPrice||0))+' €</td><td>'+fmt(m.waste||0)+' %</td><td><button class="table-action" data-action="edit-material" data-id="'+m.id+'">Modificar</button> <button class="table-action danger-text" data-action="delete-material" data-id="'+m.id+'">Borrar</button></td></tr>').join('')+'</tbody></table></div><div class="form-actions"><button type="button" class="primary-button" data-action="send-material-group-budget" data-id="'+key+'">Pasar cálculo al presupuesto</button><button type="button" class="small-button danger-button" data-action="delete-material-group" data-id="'+key+'">Borrar cálculo completo</button></div></details>'}).join('');const otherRows=d.materials.filter(m=>m.calculationMode!=='advanced-system');const otherHtml=otherRows.length?'<h4>Otros materiales</h4><div class="table-scroll"><table class="data-table"><thead><tr><th>Material</th><th>Cantidad</th><th>Merma</th><th>Precio / unidad</th><th>Coste</th><th>Origen</th><th>Acciones</th></tr></thead><tbody>'+otherRows.map(m=>{const qty=Number(m.calculated??m.quantity??0),unit=m.materialUnit||'ud',price=Number(m.unitPrice||0),waste=Number(m.waste||0),linked=measurements.find(x=>x.id===m.measurementId);return '<tr><td>'+esc(m.name)+'</td><td>'+formatMaterialQuantity(qty,unit)+'</td><td>'+fmt(waste)+' %</td><td>'+fmt(price)+' €</td><td><strong>'+fmt(qty*price)+' €</strong></td><td>'+(linked?'Vinculado a: '+esc(linked.name):'Material libre')+'</td><td><button class="table-action danger-text" data-action="delete-material" data-id="'+m.id+'">Borrar</button></td></tr>'}).join('')+'</tbody></table></div>':'';return summaries+otherHtml})():'<p class="empty-projects">Todavía no hay materiales guardados. Selecciona una medición y calcula los materiales.</p>')+'</section>';
}
function defaultBudgetQuote(){
 const today=new Date(),date=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const meta=cloudUser?.user_metadata||{};
 return {number:'LQDD-'+today.getFullYear()+'-'+String(project()?.id||'OBRA').slice(-4).toUpperCase(),date,validity:'15',businessName:meta.company||meta.full_name||'LQDD OBRA AI',businessTaxId:'',businessAddress:'',businessPhone:meta.phone||'',businessEmail:cloudUser?.email||'',clientName:'',clientTaxId:'',clientAddress:'',clientPhone:'',clientEmail:'',workAddress:project()?.location||'',vatRate:'21',discountRate:'0',paymentTerms:'A convenir',notes:'',};
}
function renderProfessionalBudgetQuote(d,entries){
 const q=d.budgetQuote||(d.budgetQuote=defaultBudgetQuote());
 const subtotal=entries.reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
 const discountRate=Math.max(0,Math.min(100,num(q.discountRate))),discount=subtotal*discountRate/100;
 const base=Math.max(0,subtotal-discount),vatRate=Math.max(0,Math.min(100,num(q.vatRate))),vat=base*vatRate/100,total=base+vat;
 const field=(key,label,type='text',placeholder='')=>'<label class="quote-field"><span>'+label+'</span><input type="'+type+'" data-quote-field="'+key+'" value="'+esc(q[key]||'')+'" placeholder="'+esc(placeholder)+'"></label>';
 const items=entries.map((b,index)=>'<tr><td class="quote-line-number">'+(index+1)+'</td><td><strong>'+esc(b.name||'Partida')+'</strong></td><td>'+esc(b.unit||'ud')+'</td><td class="num">'+fmt(b.quantity)+'</td><td class="num">'+fmt(b.unitPrice)+' €</td><td class="num"><strong>'+fmt(num(b.quantity)*num(b.unitPrice))+' €</strong></td></tr>').join('');
 const notes=String(q.notes||'').trim();
 return '<section class="quote-builder no-print"><div class="quote-builder-heading"><div><p class="eyebrow">DOCUMENTO PROFESIONAL</p><h3>Preparar presupuesto</h3><p>Completa los datos del profesional y del cliente. Los importes se calculan automáticamente con las partidas guardadas.</p></div><div class="quote-builder-actions"><button type="button" class="primary-button" data-action="print-budget-quote">Imprimir / Guardar PDF</button><button type="button" class="secondary-button" data-action="close-budget-quote">Volver a partidas</button></div></div><div class="quote-editor-grid"><section><h4>Datos del profesional o empresa</h4>'+field('businessName','Nombre / empresa','text','Nombre comercial')+field('businessTaxId','NIF / CIF','text','NIF o CIF')+field('businessAddress','Dirección','text','Dirección fiscal')+field('businessPhone','Teléfono','tel','Teléfono de contacto')+field('businessEmail','Correo electrónico','email','correo@ejemplo.com')+'</section><section><h4>Datos del cliente</h4>'+field('clientName','Cliente / empresa','text','Nombre del cliente')+field('clientTaxId','NIF / CIF','text','NIF o CIF del cliente')+field('clientAddress','Dirección del cliente','text','Dirección')+field('clientPhone','Teléfono','tel','Teléfono')+field('clientEmail','Correo electrónico','email','correo@ejemplo.com')+'</section><section><h4>Datos de la obra y del presupuesto</h4>'+field('number','Número de presupuesto')+field('date','Fecha','date')+field('validity','Validez (días)','number')+field('workAddress','Dirección de la obra','text','Dirección de ejecución')+'</section><section><h4>Condiciones económicas</h4>'+field('discountRate','Descuento (%)','number')+field('vatRate','IVA (%)','number')+field('paymentTerms','Forma y condiciones de pago','text','A convenir')+'<label class="quote-field"><span>Observaciones</span><textarea data-quote-field="notes" rows="3" placeholder="Plazos, alcance, exclusiones u otras condiciones">'+esc(q.notes||'')+'</textarea></label></section></div><p class="quote-save-hint">Los cambios de estos datos se guardan en la obra automáticamente al salir de cada campo.</p></section><article class="quote-sheet" id="budgetQuoteSheet"><header class="quote-paper-header"><div><p class="quote-paper-brand">LQDD <span>OBRA AI</span></p><p class="quote-paper-subtitle">PRESUPUESTO DE EJECUCIÓN DE OBRA</p></div><div class="quote-paper-number"><span>PRESUPUESTO</span><strong>'+esc(q.number||'—')+'</strong><small>Fecha: '+esc(q.date||'—')+'</small><small>Validez: '+esc(q.validity||'0')+' días</small></div></header><div class="quote-parties"><section><h4>PROFESIONAL / EMPRESA</h4><strong>'+esc(q.businessName||'—')+'</strong><p>'+esc(q.businessTaxId||'')+'</p><p>'+esc(q.businessAddress||'')+'</p><p>'+esc(q.businessPhone||'')+'</p><p>'+esc(q.businessEmail||'')+'</p></section><section><h4>CLIENTE</h4><strong>'+esc(q.clientName||'Cliente no indicado')+'</strong><p>'+esc(q.clientTaxId||'')+'</p><p>'+esc(q.clientAddress||'')+'</p><p>'+esc(q.clientPhone||'')+'</p><p>'+esc(q.clientEmail||'')+'</p></section></div><section class="quote-work-info"><span>OBRA / PROYECTO</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong><p>'+esc(q.workAddress||project()?.location||'Dirección no indicada')+'</p></section><h3 class="quote-table-title">DESGLOSE DE TRABAJOS Y SUMINISTROS</h3><div class="quote-table-wrap"><table class="quote-table"><thead><tr><th>N.º</th><th>Descripción de la partida</th><th>Ud.</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>'+(items||'<tr><td colspan="6" class="quote-empty">No hay partidas incorporadas a este presupuesto.</td></tr>')+'</tbody></table></div><div class="quote-totals"><div><span>Subtotal</span><strong>'+fmt(subtotal)+' €</strong></div>'+(discount>0?'<div><span>Descuento ('+fmt(discountRate)+' %)</span><strong>− '+fmt(discount)+' €</strong></div>':'')+'<div><span>Base imponible</span><strong>'+fmt(base)+' €</strong></div><div><span>IVA ('+fmt(vatRate)+' %)</span><strong>'+fmt(vat)+' €</strong></div><div class="quote-grand-total-line"><span>TOTAL DEL PRESUPUESTO</span><strong>'+fmt(total)+' €</strong></div></div><section class="quote-conditions"><h4>CONDICIONES Y OBSERVACIONES</h4><p><strong>Forma de pago:</strong> '+esc(q.paymentTerms||'A convenir')+'</p>'+(notes?'<p>'+esc(notes).replace(/\n/g,'<br>')+'</p>':'<p>Los trabajos descritos se ejecutarán conforme a las partidas y cantidades indicadas en este documento. Cualquier trabajo no incluido requerirá valoración y aceptación previa.</p>')+'</section><footer class="quote-signatures"><div><span>Firma del profesional / empresa</span></div><div><span>Aceptación del cliente</span><small>Fecha y firma</small></div></footer><p class="quote-paper-footer">'+esc(q.businessName||'LQDD OBRA AI')+' · '+esc(q.businessPhone||'')+' · '+esc(q.businessEmail||'')+'</p></article>';
}
function renderBudget(){
 const d=dataFor(),entries=(d.budget||[]).filter(b=>b.type!=='labor');
 const groups=new Map();
 entries.forEach(b=>{
  const key=b.calculationGroupId||b.sourceId||b.id;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(b);
 });
 const cards=[...groups.entries()].map(([key,items],index)=>{
  const total=items.reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
  const first=items[0],isCalculation=!!(first.calculationGroupId||first.source==='materials-calculation');
  const title=isCalculation?(String(first.name||'Cálculo de materiales').split(' · ')[0]||'Cálculo de materiales'):first.name||'Partida';
  const detail=items.map(b=>'<tr><td><strong>'+esc(b.name)+'</strong></td><td>'+esc(b.unit||'ud')+'</td><td>'+fmt(b.quantity)+'</td><td>'+fmt(b.unitPrice)+' €</td><td><strong>'+fmt(num(b.quantity)*num(b.unitPrice))+' €</strong></td><td><button class="table-action" data-action="edit-budget" data-id="'+b.id+'">Modificar</button> <button class="table-action danger-text" data-action="delete-budget" data-id="'+b.id+'" data-source-id="'+(b.sourceId||'')+'">Borrar</button></td></tr>').join('');
  return '<details class="budget-document-card"><summary><span><strong>'+esc(title)+'</strong><small> · '+esc(project()?.name||'Obra')+' · '+items.length+' concepto(s)</small></span><strong class="budget-document-total">'+fmt(total)+' €</strong></summary><div class="table-scroll"><table class="data-table"><thead><tr><th>Producto / partida</th><th>Ud.</th><th>Cantidad</th><th>Precio unitario</th><th>Importe</th><th>Acciones</th></tr></thead><tbody>'+detail+'</tbody></table></div></details>';
 }).join('');
 const total=entries.reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
 const quote=d.budgetQuoteReady?renderProfessionalBudgetQuote(d,entries):'';
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Presupuestos de esta obra</h3><p>Cada cálculo y trabajo se conserva por separado. Abre cada apartado para consultar sus productos, mediciones, cantidades y precios.</p></div></div><div class="budget-project-heading"><span>Proyecto / obra</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong></div>'+(cards||'<p class="empty-projects">Todavía no hay trabajos en el presupuesto. Guarda un cálculo y pásalo aquí cuando quieras.</p>')+'<div class="budget-total-actions"><button type="button" class="primary-button" data-action="sum-budget-total">Sumar presupuesto total y preparar documento</button><div class="budget-grand-total"'+(d.budgetQuoteReady?'':' hidden')+'><span>Total de todos los trabajos</span><strong>'+fmt(total)+' €</strong><p>Incluye '+groups.size+' apartado(s) y '+entries.length+' concepto(s) incorporado(s).</p></div></div>'+(quote||'<p class="formula-note">Al sumar el presupuesto se generará un documento profesional listo para imprimir o guardar como PDF.</p>')+'</section>';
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
   if(finalText){field.value=finalText;if(formId==='measurementForm')applyMeasurementSpeech();else if(formId==='labourForm')applyLabourSpeech();else {applyQuickEntry(formId);if(formId==='materialForm'){const calc=form.querySelector('.material-calculator');if(calc){calc.open=true;calc.scrollIntoView({behavior:'smooth',block:'nearest'})}}}}
  };
  recognition.start();field.focus();
 }catch(error){activeVoiceRecognition=null;activeVoiceFormId=null;field.focus();alert('No se pudo iniciar el micrófono. Comprueba los permisos del navegador.')}
}

function applyQuickEntry(formId){
 const form=document.getElementById(formId);if(!form)return;const speech=String(form.elements.namedItem('voiceText').value||'').toLowerCase().replace(/,/g,'.'),parsed=parseQuickEntry(speech);
 const mapping=formId==='materialForm'?{name:parsed.name,quantity:parsed.quantity,materialUnit:parsed.unit,unitPrice:parsed.unitPrice}:{name:parsed.name,quantity:parsed.quantity,unit:parsed.unit,unitPrice:parsed.unitPrice};
 if(formId==='materialForm'){
  const spokenName=speech.match(/(?:necesito|usar|utilizar|poner|colocar|comprar|emplear)\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+)$/i);
  if(spokenName){let label=spokenName[1].replace(/\b(para|la obra|de obra)\b/gi,' ').replace(/\s+/g,' ').trim();if(label)mapping.name=label.charAt(0).toUpperCase()+label.slice(1)}
  if(['m²','m³','ml','m2','m3'].includes(String(parsed.unit).toLowerCase())){delete mapping.quantity;delete mapping.materialUnit}
 }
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
function updateCatalogMaterialPreview(){const f=$('#materialForm');if(!f)return;const amount=num(f.elements.namedItem('calcQuantity').value),rate=num(f.elements.namedItem('calcRate').value),waste=num(f.elements.namedItem('calcWaste').value),price=num(f.elements.namedItem('calcPrice').value),kind=f.elements.namedItem('calcKind').value,unit={area:'m²',volume:'m³',length:'ml',units:'ud'}[kind],parts=String(f.elements.namedItem('catalogMaterial').value).split('|'),materialUnit=parts[3]||parts[1]||'ud',effectivePrice=price>0?price:num(parts[4]),raw=amount*rate*(1+waste/100),total=materialUnit==='ud'?Math.ceil(raw):Math.ceil(raw*100)/100,out=$('#catalogCalcResult');if(out)out.textContent=amount>0&&rate>0?'Resultado estimado: '+fmt(total)+' '+materialUnit+' · Merma incluida: '+fmt(waste)+' %'+(effectivePrice>0?' · Coste orientativo: '+fmt(total*effectivePrice)+' €':''):'Introduce cantidad y consumo para ver el cálculo.'}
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
 const d=dataFor(),p=project(),budgetLines=d.budget.filter(b=>b.type!=='labor'&&!b.materialId),total=budgetLines.reduce((s,b)=>s+b.quantity*b.unitPrice,0);
 return '<section class="module-panel report-sheet" id="printReport"><div class="panel-heading report-heading"><div><p class="eyebrow">LQDD OBRA AI</p><h3>Informe del proyecto</h3><p>'+esc(p.name)+' · '+esc(p.location||'Ubicación no indicada')+'</p></div><button type="button" class="small-button" data-action="workspace-home">← Cerrar informe</button></div><div class="report-kpis"><div><small>Mediciones</small><strong>'+d.measurements.length+'</strong></div><div><small>Materiales</small><strong>'+d.materials.length+'</strong></div><div><small>Partidas</small><strong>'+d.budget.length+'</strong></div><div><small>Presupuesto</small><strong>'+fmt(total)+' €</strong></div></div><h4>Mediciones</h4>'+(d.measurements.length?'<ul>'+d.measurements.map(m=>'<li>'+esc(m.name)+': '+fmt(m.result)+' '+esc(m.unit)+'</li>').join('')+'</ul>':'<p>Sin mediciones registradas.</p>')+'<h4>Materiales</h4>'+(d.materials.length?'<ul>'+d.materials.map(m=>'<li>'+esc(m.name)+': '+fmt(m.calculated)+' '+esc(m.materialUnit)+'</li>').join('')+'</ul>':'<p>Sin cálculos de materiales.</p>')+'<h4>Presupuesto</h4>'+(budgetLines.length?'<ul>'+budgetLines.map(b=>'<li>'+esc(b.name)+': '+fmt(b.quantity*b.unitPrice)+' €</li>').join('')+'</ul>':'<p>Sin partidas de presupuesto.</p>')+'<p class="formula-note">Este informe refleja los datos introducidos por el usuario. Revisa las mediciones, rendimientos y precios antes de utilizarlo como documento contractual o de ejecución.</p><div class="form-actions no-print"><button class="primary-button" data-action="print-report">Imprimir / Guardar PDF</button><button class="small-button" data-action="export-project">Exportar datos CSV</button><button type="button" class="small-button" data-action="workspace-home">← Volver a los apartados</button></div></section>';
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
 const raw=String(text||'').replace(/\r/g,'\n');
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const lines=[...new Set(raw.split(/\n+/).map(v=>v.replace(/\s+/g,' ').trim()).filter(v=>v.length>2))];
 const rooms=[],roomMap=new Map(),openings=[],walls=[],notes=[];
 const roomRx=/\b(sal[oó]n(?:\s*[-–]\s*(?:cocina|comedor))?|comedor|cocina|dormitorio(?:\s*\d+)?|habitaci[oó]n(?:\s*\d+)?|ba[nñ]o|aseo|distribuidor|pasillo|lavadero|terraza|porche|garaje)\b/gi;
 const ignored=/\b(leyenda|cuadro de estancias|estancia dimensiones|superficie|proyecto:|plano:|escala grafica|unidades:|documento ficticio|codigo de tabique|pagina\s+\d+)\b/i;
 const addUnique=(target,value)=>{const v=String(value||'').replace(/\s+/g,' ').trim(),k=normalize(v);if(v&&k&&!target.some(x=>normalize(x)===k))target.push(v)};
 for(const line of lines){
  const matches=[...line.matchAll(roomRx)];
  for(let i=0;i<matches.length;i++){
   const m=matches[i],start=m.index+m[0].length,end=i+1<matches.length?matches[i+1].index:line.length;
   const segment=line.slice(start,end);
   const areaMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*m(?:²|2|\*)/i);
   const dimMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*m\b/i);
   const area=areaMatch?Number(areaMatch[1].replace(',','.')):null;
   const length=dimMatch?Number(dimMatch[1].replace(',','.')):null;
   const width=dimMatch?Number(dimMatch[2].replace(',','.')):null;
   const name=m[0].replace(/\s*[-–]\s*/g,'-').replace(/\s+/g,' ').trim();
   const key=normalize(name).replace(/[\s_-]+/g,'');
   const existing=roomMap.get(key);
   if(!existing){const room={name,area:area>0&&area<1000?area:null,length:length>0?length:null,width:width>0?width:null};roomMap.set(key,room);rooms.push(room)}
   else if((!existing.area||existing.area<=0)&&area>0&&area<1000){existing.area=area;existing.length=length>0?length:existing.length;existing.width=width>0?width:existing.width}
  }
  if(ignored.test(line))continue;
  if(/\b(escala|normativa|nota|observacion|cota|unidades)\b/i.test(line))addUnique(notes,line.slice(0,220));
  const clauses=line.split(/\s*[•·;]\s*/).map(v=>v.trim()).filter(Boolean);
  for(const clause of clauses){
   if(ignored.test(clause))continue;
   const countWords={uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
   const counts=[...clause.matchAll(/\b(\d+|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(puertas?|ventanas?|tabiques?)\b/gi)];
   let foundOpening=false,foundWall=false;
   for(const item of counts){
    const amount=countWords[item[1].toLowerCase()]||Number(item[1]),kind=item[2].toLowerCase();
    if(kind.startsWith('puerta')){addUnique(openings,amount+' '+(amount===1?'puerta':'puertas')+' mencionadas en el plano; ubicación pendiente de comprobar');foundOpening=true}
    else if(kind.startsWith('ventana')){addUnique(openings,amount+' '+(amount===1?'ventana':'ventanas')+' mencionadas en el plano; ubicación pendiente de comprobar');foundOpening=true}
    else{addUnique(walls,amount+' '+(amount===1?'tabique':'tabiques')+' mencionados en el plano; trazado pendiente de revisar');foundWall=true}
   }
   if(/\b(puerta|ventana)\b/i.test(clause)&&!foundOpening){const hit=clause.match(/\b(puerta|ventana)s?\b/i);if(hit){const kind=hit[1].toLowerCase();addUnique(openings,(kind==='puerta'?'Puerta':'Ventana')+' · mención OCR sin cantidad confirmada');}}
   if(/\b(tabique|muro|fachada|cerramiento)\b/i.test(clause)&&!foundWall&&clause.length<=150)addUnique(walls,clause);
  }
 }
 return {rooms:rooms.slice(0,40),openings:openings.slice(0,30),walls:walls.slice(0,30),notes:notes.slice(0,30),dimensions:extractDimensionCandidates(raw).slice(0,60)};
}

let analysisSource='';
window.addEventListener('lqdd:plan-geometry-updated',({detail})=>{
 const box=$('#planGeometrySummary');if(!box)return;
 box.innerHTML=detail.source===analysisSource?esc(detail.pageKey)+' · Editor: '+detail.doors+' puertas · '+detail.windows+' ventanas':'';
});
function renderPlanAnalysis(name,analysis){
 analysisSource=name;
 const {extracted='',pagesRead=0,usedOcr=false,ocrConfidence=null}=analysis,clean=String(extracted||'').trim(),parsed=classifyPlanText(clean),out=$('#planAnalysis');
 if(!out)return;
 const roomKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s–_-]+/g,'');
 const rooms=[],seen=new Set();
 for(const r of parsed.rooms){const k=roomKey(r.name);if(!seen.has(k)){seen.add(k);rooms.push({...r})}else{const old=rooms.find(x=>roomKey(x.name)===k);if(old&&(!old.area||old.area<=0)&&r.area>0)Object.assign(old,{area:r.area,length:r.length||old.length,width:r.width||old.width})}}
 const visual=analysis.visual||{};
 const kinds=['Puertas','Ventanas'];
 const labels=kinds.map((kind,i)=>{
  const count=i?visual.windows:visual.doors;
  const hints=parsed.openings.filter(x=>x.toLowerCase().includes(kind.toLowerCase().slice(0,-1))&&/^\d+ /.test(x));
  return count?kind+' · '+count+' posibles en el dibujo':kind+(hints.length?' · Texto: '+hints.join(' / '):' · Recuento manual');
 });
 const roomRows=rooms.map((r,i)=>{const checked=!!(r.area||(r.length&&r.width)),area=r.area||(r.length&&r.width?Number((r.length*r.width).toFixed(2)):'');return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="roomSelected" value="'+i+'" '+(checked?'checked':'')+'><span><strong>'+esc(r.name)+'</strong><small>'+(r.area?'Superficie detectada · confirmar':'Superficie pendiente de confirmar')+'</small></span></label><label>Superficie (m²)<input type="number" name="roomArea_'+i+'" min="0" step="0.01" value="'+area+'" placeholder="Introduce m²"></label><input type="hidden" name="roomLength_'+i+'" value="'+(r.length||'')+'"><input type="hidden" name="roomWidth_'+i+'" value="'+(r.width||'')+'"></div>'}).join('');
 const openingRow=(label,i)=>'<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="openingSelected" value="'+i+'"><span><strong>'+esc(label)+'</strong><small>Revisa la cantidad y marca para incluirla.</small></span></label><label>Unidades<input type="number" name="openingQty_'+i+'" min="0" step="1" value="'+((i?visual.windows:visual.doors)||0)+'"></label></div>';
 const accordion=(id,title,items,body,empty)=>'<details class="plan-accordion" id="'+id+'"><summary><span>'+title+'</span><small>'+items+'</small></summary><div class="plan-accordion-body">'+(body||'<p class="field-help">'+empty+'</p>')+'</div></details>';
 const dims=parsed.dimensions||[];
 const roomBody=roomRows;
 const wallsBody=parsed.walls.length?'<ul class="plan-detected-list">'+parsed.walls.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
 const techBody=(dims.length?'<h4>Cotas detectadas</h4><div class="dimension-chips">'+dims.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>':'<p class="field-help">No se han detectado cotas claras.</p>')+(parsed.notes.length?'<h4>Notas del documento</h4><ul class="plan-detected-list">'+parsed.notes.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+'<details class="plan-raw-text"><summary>Ver texto OCR original</summary><pre class="extracted-plan-text">'+(clean?esc(clean.slice(0,12000)):'No se ha podido extraer texto legible.')+'</pre></details>';
 out.innerHTML='<div class="panel-heading"><div><h3>Lectura del plano</h3><p>'+pagesRead+' página(s) · '+(usedOcr?'texto digital y OCR':'texto digital')+(ocrConfidence!==null?' · confianza OCR '+Math.round(ocrConfidence)+' %':'')+'</p></div><span class="beta-tag">LECTURA PRELIMINAR</span></div><div class="assistant-explainer"><strong>Revisa antes de medir.</strong> Busca arcos y hojas en naranja y líneas dobles azules. Un guion indica que falta revisar el dibujo. Confirma los huecos en sus apartados.</div><div class="plan-summary-strip"><span><b>'+rooms.length+'</b> estancias</span><span><b>'+(visual.doors||'—')+'</b> posibles puertas</span><span><b>'+(visual.windows||'—')+'</b> posibles ventanas</span><span><b>'+parsed.walls.length+'</b> referencias de tabiques</span></div><div id="planGeometrySummary" class="field-help"></div><p class="plan-opening-unit-totals">Unidades confirmadas tras revisar: Puertas <strong id="planDoorUnitCount">0</strong> · Ventanas <strong id="planWindowUnitCount">0</strong></p><form id="planReviewForm" class="data-form plan-review-accordion-form"><input type="hidden" name="sourcePlan" value="'+esc(name)+'">'+accordion('planRooms','Estancias',rooms.length,roomBody,'No se han identificado estancias. Puedes dibujarlas en el editor.')+accordion('planDoors','Puertas',visual.doors||'—',openingRow(labels[0],0),'')+accordion('planWindows','Ventanas',visual.windows||'—',openingRow(labels[1],1),'')+accordion('planWalls','Tabiques y muros',parsed.walls.length,wallsBody,'No se han detectado referencias claras. Puedes dibujar y medir los tabiques en el editor.')+accordion('planTechnical','Cotas y notas',dims.length+parsed.notes.length,techBody,'No hay datos técnicos adicionales.')+'<div class="plan-review-actions"><button class="primary-button" type="submit">Guardar selección revisada</button><button type="button" class="small-button" data-viewer="edit">Abrir editor del plano</button></div></form><p class="field-help">Cada apartado permanece cerrado hasta que quieras consultarlo. El texto original queda guardado dentro de «Cotas y notas». Las cantidades de puertas y ventanas se calculan sumando las unidades de las filas marcadas; si falta algún hueco, introdúcelo manualmente y el resumen se actualizará.</p>';
 const reviewForm=$('#planReviewForm');
 const updateOpeningTotals=()=>{
  let doorTotal=0,windowTotal=0;
  reviewForm?.querySelectorAll('input[name="openingSelected"]:checked').forEach(check=>{
   const index=Number(check.value),item=labels[index]||'',qty=Math.max(0,Math.floor(num(reviewForm.elements.namedItem('openingQty_'+index)?.value)));
   if(/\bventana/i.test(item))windowTotal+=qty;else if(/\bpuerta/i.test(item))doorTotal+=qty;
  });
  const doorCount=$('#planDoorUnitCount'),windowCount=$('#planWindowUnitCount');
  if(doorCount)doorCount.textContent=doorTotal;
  if(windowCount)windowCount.textContent=windowTotal;
 };
 reviewForm?.addEventListener('input',event=>{if(/^openingQty_/.test(event.target.name)){const index=event.target.name.replace('openingQty_',''),checkbox=reviewForm.querySelector('input[name="openingSelected"][value="'+index+'"]');if(checkbox)checkbox.checked=num(event.target.value)>0;updateOpeningTotals()}else if(event.target.name==='openingSelected')updateOpeningTotals()});
 reviewForm?.addEventListener('change',event=>{if(event.target.name==='openingSelected'||event.target.name.startsWith('openingQty_'))updateOpeningTotals()});
 updateOpeningTotals();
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
 if(file.analysis?.visualVersion===1){renderPlanAnalysis(name,file.analysis);return}
 if(blob.size>20*1024*1024){alert('El archivo supera el límite de 20 MB.');return}
 planAnalysisBusy=true;
 const showProgress=(message)=>{out.innerHTML='<div class="assistant-explainer">'+esc(message)+'</div>';};
 try{
  const visual={doors:0,windows:0};
  function scan(canvas){
   const ratio=Math.min(1,2300/Math.max(canvas.width,canvas.height));
   let work=canvas;
   if(ratio<1){work=document.createElement('canvas');work.width=Math.round(canvas.width*ratio);work.height=Math.round(canvas.height*ratio);work.getContext('2d').drawImage(canvas,0,0,work.width,work.height)}
   const hits=window.LQDDPlanEditor.detectOpeningColorCandidates(work.getContext('2d'),work.width,work.height);
   for(const hit of hits)visual[hit.type==='door'?'doors':'windows']++;
   if(work!==canvas)work.width=work.height=0;
  }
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
     scan(canvas);const result=await worker.recognize(canvas);const ocrText=String(result.data.text||'').trim();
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
     scan(canvas);const result=await worker.recognize(canvas);extracted=String(result.data.text||'');
     const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
     pagesRead=1;canvas.width=0;canvas.height=0;
    }finally{bitmap.close();}
   }finally{await worker.terminate();}
  }
  const averageConfidence=ocrConfidences.length?ocrConfidences.reduce((sum,value)=>sum+value,0)/ocrConfidences.length:null;
  const analysis={visualVersion:1,visual,extracted:extracted.trim(),pagesRead,usedOcr,ocrConfidence:averageConfidence,ocrPages:ocrConfidences.length,analyzedAt:new Date().toISOString()};
  await saveFileAnalysis(id,analysis);file.analysis=analysis;renderPlanAnalysis(name,analysis);
 }catch(error){out.innerHTML='<div class="check-list">No se pudo leer este archivo. Comprueba que el PDF no esté protegido y que tengas conexión para cargar las bibliotecas gratuitas de lectura. Detalle: '+esc(error.message||String(error))+'</div>'}
 finally{planAnalysisBusy=false}
}
let activePlanViewer=null;
async function openPlanViewer(file){
 const panel=$('#planViewer'),stage=$('#planViewerStage'),title=$('#planViewerName');if(!panel||!stage)return;
 if(activePlanViewer?.url)URL.revokeObjectURL(activePlanViewer.url);
 const url=URL.createObjectURL(file.blob);activePlanViewer={file,url,page:1,scale:1,pdf:null,pages:1};
 panel.hidden=false;title.textContent=file.name;
 const pageLabel=$('#planViewerPage');if(pageLabel)pageLabel.textContent='Página 1 de 1';
 const summary=$('#planGeometrySummary');if(summary)summary.innerHTML='';
 for(const control of panel.querySelectorAll('[data-viewer="prev"],[data-viewer="next"]'))control.disabled=true;stage.innerHTML='<p class="field-help">Preparando vista previa…</p>';
 panel.scrollIntoView({behavior:'smooth',block:'start'});
 try{
  if(file.blob.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   const api=await loadPdfJs();const pdf=await api.getDocument({data:await file.blob.arrayBuffer()}).promise;
   activePlanViewer.pdf=pdf;activePlanViewer.pages=pdf.numPages;await renderPlanViewerPage();
  }else{
   stage.innerHTML='<div class="plan-image-wrap"><img class="plan-viewer-image" src="'+url+'" alt="Vista previa del plano '+esc(file.name)+'"></div>';
  }
 }catch(error){stage.innerHTML='<p class="empty-projects">No se pudo mostrar este archivo. Puedes descargarlo o volver a intentarlo. '+esc(error.message||String(error))+'</p>'}
}
async function renderPlanViewerPage(){
 const state=activePlanViewer,stage=$('#planViewerStage');if(!state?.pdf||!stage)return;
 const ticket=state.ticket=(state.ticket||0)+1;
 const page=await state.pdf.getPage(state.page),base=page.getViewport({scale:1}),css=getComputedStyle(stage),
 fitWidth=Math.max(1,stage.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-1),
 fitHeight=Math.max(1,(stage.closest(".lqdd-cad-layout")?stage.clientHeight:Math.min(innerHeight*.32,parseFloat(css.maxHeight)||stage.clientHeight))-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)-2),
 fitScale=Math.min(fitWidth/base.width,fitHeight/base.height),displayScale=fitScale*state.scale;
 // Keep the PDF drawing coordinates stable across zoom levels.
 let scale=Math.min(2,2300/Math.max(base.width,base.height));
 try{
  const prior=JSON.parse(localStorage.getItem('lqdd-plan-editor-v3:'+state.file.name+'|Página '+state.page+' de '+state.pages)||'null');
  if(prior)scale=prior.pdfScale||Math.max(.2,Math.min(5,(Math.max(220,stage.clientWidth-22)/base.width)));
 }catch{}
 const viewport=page.getViewport({scale});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.className='plan-pdf-canvas';canvas.dataset.pdfScale=String(scale);canvas.style.width=Math.max(1,Math.floor(base.width*displayScale))+'px';canvas.setAttribute('aria-label','Página completa del plano');
 await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport}).promise;if(activePlanViewer!==state||state.ticket!==ticket)return;stage.replaceChildren(canvas);stage.scrollLeft=0;stage.scrollTop=0;
 const label=$('#planViewerPage');if(label)label.textContent='Página '+state.page+' de '+state.pages;
 const prev=$('[data-viewer="prev"]'),next=$('[data-viewer="next"]');if(prev)prev.disabled=state.page<=1;if(next)next.disabled=state.page>=state.pages;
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
   const view=document.createElement('button');view.type='button';view.className='file-open';view.textContent='Abrir plano';view.addEventListener('click',()=>openPlanViewer(file));
   const edit=document.createElement('button');edit.type='button';edit.className='file-open';edit.textContent='Editar y medir';edit.addEventListener('click',async()=>{await openPlanViewer(file);window.LQDDPlanEditor?.open?.()});
   const download=document.createElement('button');download.type='button';download.className='file-open';download.textContent='Descargar';download.addEventListener('click',()=>{const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)});
   const remove=document.createElement('button');remove.type='button';remove.className='file-delete';remove.textContent='Eliminar';remove.addEventListener('click',async()=>{if(confirm('¿Eliminar «'+file.name+'» de este proyecto?')){await deleteFile(file.id);renderFiles()}});
   actions.append(analyze,view,edit,download,remove);row.append(info,actions);list.append(row);
  });
 }catch(error){list.innerHTML='<p class="empty-projects">No se pudo acceder al almacenamiento de archivos de este navegador. Comprueba el espacio disponible.</p>'}
}
workspace.addEventListener('change',event=>{
 const field=event.target.closest('[data-quote-field]');if(!field)return;
 const d=dataFor();if(!d)return;
 d.budgetQuote=d.budgetQuote||defaultBudgetQuote();
 d.budgetQuote[field.dataset.quoteField]=field.value;
 if(persistData())renderModule();
});
workspace.addEventListener('click',async event=>{
 const control=event.target.closest('[data-viewer]');if(!control)return;const action=control.dataset.viewer,state=activePlanViewer;
 if(action==='close'){if(state?.url)URL.revokeObjectURL(state.url);activePlanViewer=null;const panel=$('#planViewer');if(panel)panel.hidden=true;const editor=$('#lqddPlanEditor');if(editor)editor.hidden=true;return}
 if(action==='edit'){window.LQDDPlanEditor?.open?.();return}
 if(action==='fullscreen'){const target=$('#planViewer');try{if(document.fullscreenElement){await document.exitFullscreen()}else if(target?.requestFullscreen){await target.requestFullscreen()}}catch(error){console.warn('No se pudo cambiar la pantalla completa:',error)}return}
 if(action==='fit'){state.scale=1;if(state.pdf)await renderPlanViewerPage();else{const image=$('.plan-viewer-image');if(image){image.dataset.zoom='1';image.style.width='100%';image.style.maxWidth='100%'}}return}
 if(!state)return;
 if(action==='prev')state.page=Math.max(1,state.page-1);
 if(action==='next')state.page=Math.min(state.pages,state.page+1);
 if(action==='zoom-in')state.scale=Math.min(5,state.scale+.25);
 if(action==='zoom-out')state.scale=Math.max(.2,state.scale-.25);
 if(state.pdf)await renderPlanViewerPage();
 else{const image=$('.plan-viewer-image');if(image){const current=Number(image.dataset.zoom||1),next=action==='zoom-in'?Math.min(5,current+.25):action==='zoom-out'?Math.max(.5,current-.25):1;image.dataset.zoom=String(next);image.style.width=(next*100)+'%';image.style.maxWidth='none'}}
});
workspace.addEventListener('click',event=>{const nav=event.target.closest('[data-view]');if(nav){showView(nav.dataset.view)}});
document.addEventListener('fullscreenchange',()=>{const button=$('[data-viewer="fullscreen"]');if(button)button.textContent=document.fullscreenElement?'Salir':'Pantalla completa';if(activePlanViewer?.pdf&&activePlanViewer.scale===1)requestAnimationFrame(renderPlanViewerPage)});
workspace.addEventListener('input',event=>{const pf=event.target.closest('#planReviewForm');if(pf&&['length','width','height','quantity','unit'].includes(event.target.name)){const unit=pf.elements.namedItem('unit').value,l=num(pf.elements.namedItem('length').value),w=num(pf.elements.namedItem('width').value),h=num(pf.elements.namedItem('height').value),q=num(pf.elements.namedItem('quantity').value)||1,valid=l>0&&((unit==='ml'||unit==='ud')||(unit==='m²'&&w>0)||(unit==='m³'&&w>0&&h>0));const out=$('#planReviewTotal');if(out)out.textContent=valid?'Resultado revisado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Completa las dimensiones necesarias.'}const mf=event.target.closest('#measurementForm');if(mf&&['length','width','height','quantity','unit','name'].includes(event.target.name)){updateMeasurementTotal();if(measurementReviewReady)renderMeasurementReview();}const form=event.target.closest('#materialForm');if(form&&['quantity','unitPrice','waste','consumption'].includes(event.target.name))updateMaterialLinkedTotal();const other=event.target.closest('#budgetForm');if(other&&['quantity','unitPrice'].includes(event.target.name))updateLiveTotal(other.id);const lf=event.target.closest('#labourForm');if(lf&&['quantity','unitPrice'].includes(event.target.name))updateLabourTotal()});
workspace.addEventListener('input',event=>{
 const field=event.target;
 if(!field.closest('#materialForm'))return;
 if(field.name==='advancedMaterialPrice'){editPreviewPrice(field);return}
 if(field.name?.startsWith('advanced'))updateAdvancedMaterialPreview();
});
workspace.addEventListener('change',event=>{
 const field=event.target;
 if(!field.closest('#materialForm'))return;
 if(field.name==='advancedMaterialPrice'){editPreviewPrice(field);if(field.value===''&&!field.validity.badInput)updateAdvancedMaterialPreview()}
 else if(field.name?.startsWith('advanced'))updateAdvancedMaterialPreview();
});
workspace.addEventListener('change',async event=>{if(event.target.closest('#labourForm')&&event.target.name==='category'){const rate=LABOUR_RATES[event.target.value]||20;event.target.form.elements.namedItem('unitPrice').value=rate;const unit=LABOUR_CATEGORIES.find(c=>c[0]===event.target.value)?.[2]||'m²';event.target.form.elements.namedItem('unit').value=unit;updateLabourTotal()}if(event.target.closest('#labourForm')&&event.target.name==='measurementId'){const m=dataFor()?.measurements.find(x=>x.id===event.target.value);if(m){event.target.form.elements.namedItem('quantity').value=m.result;event.target.form.elements.namedItem('unit').value=m.unit;updateLabourTotal()}}if(event.target.closest('#materialForm')&&event.target.name==='advancedMeasurement'){const form=event.target.form,m=dataFor()?.measurements.find(x=>x.id===event.target.value)||(pendingPlanMeasurement?.id===event.target.value?pendingPlanMeasurement:null);if(m){const area=form.elements.namedItem('advancedArea'),length=form.elements.namedItem('advancedWallLength'),height=form.elements.namedItem('advancedWallHeight'),openings=form.elements.namedItem('advancedOpeningArea'),mode=form.elements.namedItem('advancedSurfaceMode')?.value;if(area)area.value=m.unit==='m²'?(Number(m.result)||0):0;if(length){if(mode==='roomWalls')length.value=Number(m.perimeter)>0?Number(m.perimeter):m.length>0&&m.width>0?(2*(m.length+m.width)).toFixed(2):(m.length||'');else length.value=m.length>0?m.length:'';}if(height)height.value=Number(m.height)>0?m.height:(mode==='singleWall'&&Number(m.width)>0?m.width:height.value);if(openings)openings.value=Number(m.openingArea)||0;updateAdvancedMaterialPreview()}}if(event.target.closest('#materialForm')&&event.target.name==='advancedSystem')updateAdvancedSystemFields();if(event.target.closest('#materialForm')&&['advancedAdhesiveRate','advancedTileFormat','advancedAdhesiveType','advancedWallLength','advancedWallHeight','advancedOpeningArea','advancedWaste'].includes(event.target.name))updateAdvancedMaterialPreview();if(event.target.closest('#materialForm')&&['advancedTilePrice','advancedAdhesivePrice','advancedAdhesiveRate','advancedTileFormat','advancedAdhesiveType','advancedWallLength','advancedWallHeight','advancedOpeningArea','advancedWaste'].includes(event.target.name))updateAdvancedMaterialPreview();if(event.target.closest('#materialForm')&&event.target.name==='advancedMeasurement'){const form=event.target.form,m=dataFor()?.measurements.find(x=>x.id===event.target.value)||(pendingPlanMeasurement?.id===event.target.value?pendingPlanMeasurement:null),length=form.elements.namedItem('advancedWallLength'),mode=form.elements.namedItem('advancedSurfaceMode')?.value;if(length&&mode==='roomWalls'&&!m?.perimeter&&m?.length>0&&m?.width>0)length.value=(2*(m.length+m.width)).toFixed(2);if(length&&mode==='singleWall')length.value=m?.length||'';updateAdvancedMaterialPreview()}if(event.target.closest('#materialForm')&&event.target.name==='advancedSurfaceMode'){const form=event.target.form,mode=event.target.value,m=dataFor()?.measurements.find(x=>x.id===form.elements.namedItem('advancedMeasurement').value)||(pendingPlanMeasurement?.id===form.elements.namedItem('advancedMeasurement').value?pendingPlanMeasurement:null),length=form.elements.namedItem('advancedWallLength');if(length&&mode==='singleWall'){length.value=m?.length||'';length.placeholder='Introduce la longitud de este tabique'}else if(length&&mode==='roomWalls'){length.placeholder='Perímetro de la estancia';length.value=m?.perimeter>0?m.perimeter:m?.length>0&&m?.width>0?(2*(m.length+m.width)).toFixed(2):''}updateAdvancedMaterialPreview()}if(event.target.closest('#materialForm')&&event.target.name==='catalogMaterial'){const p=String(event.target.value).split('|');const rate=event.target.form.elements.namedItem('calcRate'),price=event.target.form.elements.namedItem('calcPrice');if(rate)rate.value=p[0]||1;if(price)price.value=p[4]||0;updateCatalogMaterialPreview()}if(event.target.closest('#materialForm')&&['calcQuantity','calcRate','calcWaste','calcPrice','calcKind'].includes(event.target.name))updateCatalogMaterialPreview();if(event.target.closest('#materialForm')&&event.target.name==='measurementId'){updateMaterialLinkedTotal();const form=event.target.form,m=dataFor()?.measurements.find(x=>x.id===event.target.value);if(m){form.elements.namedItem('calcQuantity').value=m.result;form.elements.namedItem('calcKind').value=m.unit==='m²'?'area':m.unit==='m³'?'volume':m.unit==='ml'?'length':'units';updateCatalogMaterialPreview()}}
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
  for(const checkbox of selectedRooms){const i=checkbox.value,area=num(fd.get('roomArea_'+i)),length=num(fd.get('roomLength_'+i)),width=num(fd.get('roomWidth_'+i)),finalArea=area>0?area:(length>0&&width>0?length*width:0);if(finalArea<=0){alert('Completa la superficie de '+checkbox.closest('.plan-review-row').querySelector('strong').textContent+'.');return}const roomName=checkbox.closest('.plan-review-row').querySelector('strong').textContent;pending.push({id:uid(),name:roomName,unit:'m²',length:length>0?length:finalArea,width:width>0?width:1,height:0,quantity:1,result:finalArea,sourcePlan,verifiedDimension:(length>0&&width>0?'Dimensiones extraídas: '+fmt(length)+' × '+fmt(width)+' m. ':'')+'Superficie confirmada por el usuario: '+fmt(finalArea)+' m²',reviewed:true,updatedAt:new Date().toISOString()})}
  for(const checkbox of selectedOpenings){const i=checkbox.value,row=checkbox.closest('.plan-review-row'),label=row.querySelector('strong').textContent,qty=num(fd.get('openingQty_'+i));if(qty<=0){alert('Revisa la cantidad de '+label+'.');return}const kind=/ventana/i.test(label)?'Ventanas':'Puertas';pending.push({id:uid(),name:kind+' · Recuento revisado',unit:'ud',length:1,width:1,height:0,quantity:qty,result:qty,sourcePlan,verifiedDimension:'Cantidad revisada en el plano',reviewed:true,updatedAt:new Date().toISOString()})}
  if(!pending.length){alert('Marca al menos una estancia o un hueco para guardar.');return}
  const pendingOpenings=pending.filter(x=>x.unit==='ud'&&/puertas|ventanas/i.test(x.name));const pendingMeasurements=pending.filter(x=>!pendingOpenings.includes(x));const keyOf=m=>[String(m.sourcePlan||'').trim().toLowerCase(),String(m.name||'').trim().toLowerCase(),String(m.unit||''),Number(m.length||0).toFixed(3),Number(m.width||0).toFixed(3),Number(m.height||0).toFixed(3),Number(m.result||0).toFixed(3)].join('|');const known=new Set(d.measurements.filter(m=>m.sourcePlan).map(keyOf));const uniqueMeasurements=pendingMeasurements.filter(m=>{const key=keyOf(m);if(known.has(key))return false;known.add(key);return true});d.measurements.push(...uniqueMeasurements);d.openings ||= [];const knownOpenings=new Set(d.openings.filter(o=>o.sourcePlan).map(o=>[String(o.sourcePlan).trim().toLowerCase(),String(o.name).trim().toLowerCase(),Number(o.quantity||0)].join('|')));const uniqueOpenings=pendingOpenings.filter(o=>{const key=[String(o.sourcePlan).trim().toLowerCase(),String(o.name).trim().toLowerCase(),Number(o.quantity||0)].join('|');if(knownOpenings.has(key))return false;knownOpenings.add(key);return true});d.openings.push(...uniqueOpenings.map(x=>({id:x.id,name:x.name,kind:/ventanas/i.test(x.name)?'Ventana':'Puerta',quantity:x.quantity,sourcePlan:x.sourcePlan,reviewed:true,createdAt:x.updatedAt})));if(persistData()){currentView=uniqueOpenings.length?'huecos':'mediciones';scopedProjectView=true;renderModule();alert(uniqueMeasurements.length+' mediciones nuevas y '+uniqueOpenings.length+' huecos nuevos guardados. '+(pendingMeasurements.length-uniqueMeasurements.length+pendingOpenings.length-uniqueOpenings.length)+' elementos repetidos omitidos.')}
  return;
 }
 if(form.id==='measurementForm'){
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={...draft,valid:undefined,updatedAt:new Date().toISOString()};
  delete m.valid;
  saveMeasurementToProject(d,m);
 }
 if(form.id==='materialForm'){
  if(form.elements.namedItem('advancedSystem')){form.querySelector('[data-action=calculate-advanced-system]').click();return}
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
});
function exportCsv(filename,rows){
 const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
workspace.addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button)return;if(button.dataset.projectId)selectedProjectId=button.dataset.projectId;const action=button.dataset.action,d=dataFor();
 if(action==='open-project'){activeWorkTab='resumen';editingMeasurementId=null;viewingMeasurementId=null;advancedMaterialDraft=null;laborDraft=null;scopedProjectView=true;showView('obra');window.scrollTo(0,0);return}
 if(action==='new-project'){dialog.showModal();return}
 if(action==='project-home'){activeWorkTab='resumen';showView('obra');return}
 if(action==='workspace-home'){if(activeWorkTab==='mediciones'){editingMeasurementId=null;viewingMeasurementId=null;measurementReviewReady=false}if(activeWorkTab==='materiales')advancedMaterialDraft=null;activeWorkTab='resumen';try{history.replaceState({lqddApp:true,view:'obra',workTab:'resumen'},'',location.pathname+location.search+'#lqdd-obra')}catch{}renderModule();window.scrollTo(0,0);return}
 if(action==='workspace-tab'){const next=button.dataset.tab||'resumen';if(activeWorkTab==='mediciones'&&next!=='mediciones'){editingMeasurementId=null;viewingMeasurementId=null;measurementReviewReady=false}if(activeWorkTab==='materiales'&&next!=='materiales')advancedMaterialDraft=null;activeWorkTab=next;try{history.replaceState({lqddApp:true,view:'obra',workTab:next},'',location.pathname+location.search+'#lqdd-obra-'+next)}catch{}renderModule();if(next==='planos')renderFiles();window.scrollTo(0,0);return}
 if(action==='voice-labour'){startVoiceEntry('labourForm');return}
 if(action==='parse-labour'){applyLabourSpeech();laborDraft=null;return}
 if(action==='calculate-labour'){
  const f=$('#labourForm');if(!f)return;const q=num(f.elements.namedItem('quantity').value),price=num(f.elements.namedItem('unitPrice').value),category=LABOUR_CATEGORIES.find(x=>x[0]===f.elements.namedItem('category').value),unit=f.elements.namedItem('unit').value,name=String(f.elements.namedItem('name').value||'').trim()||category?.[1]||'Trabajo de mano de obra';
  if(q<=0||price<0||!unit){alert('Indica una cantidad válida y el precio por unidad.');return}
  const measurementId=f.elements.namedItem('measurementId').value,measurement=dataFor()?.measurements.find(m=>m.id===measurementId);if(measurement&&(measurement.unit!==unit||Math.abs(measurement.result-q)>0.001)){if(!confirm('La cantidad o unidad no coincide con la medición seleccionada. ¿Quieres continuar con los valores que has introducido?'))return}
  laborDraft={name,category:category?.[0]||'otro',categoryLabel:category?.[1]||'Otro trabajo',unit,quantity:q,unitPrice:price,measurementId:measurement?.id||null,measurementName:measurement?.name||'',editingId:labourEditingId};renderModule();return;
 }
 if(action==='save-labour-draft'){
  if(!laborDraft)return;const d=dataFor(),draft={...laborDraft};if(draft.editingId){const item=d.budget.find(x=>x.id===draft.editingId&&x.type==='labor');if(!item){alert('El trabajo que intentas editar ya no existe.');laborDraft=null;labourEditingId=null;renderModule();return}Object.assign(item,{name:draft.name,category:draft.category,categoryLabel:draft.categoryLabel,unit:draft.unit,quantity:draft.quantity,unitPrice:draft.unitPrice,measurementId:draft.measurementId,measurementName:draft.measurementName,updatedAt:new Date().toISOString()});const budgetLine=d.budget.find(x=>x.sourceId===item.id);if(budgetLine)Object.assign(budgetLine,{name:item.name,unit:item.unit,quantity:item.quantity,unitPrice:item.unitPrice})}else d.budget.push({id:uid(),type:'labor',...draft,createdAt:new Date().toISOString(),sentToBudget:false});if(persistData()){laborDraft=null;labourEditingId=null;renderModule()}return;
 }
 if(action==='clear-labour-draft'){laborDraft=null;labourEditingId=null;renderModule();return}
 if(action==='edit-labour'){const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;labourEditingId=item.id;laborDraft=null;renderModule();return}
 if(action==='send-labour-budget'){
  const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(item.sentToBudget){alert('Este trabajo ya está en el presupuesto.');return}
  d.budget.push({id:uid(),source:'labour',sourceId:item.id,name:item.name,unit:item.unit,quantity:item.quantity,unitPrice:item.unitPrice});item.sentToBudget=true;if(persistData())renderModule();return;
 }
 if(action==='delete-labour'){
  const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(!confirm('¿Borrar este cálculo de mano de obra?'))return;d.budget=d.budget.filter(x=>x.id!==item.id&&x.sourceId!==item.id);if(labourEditingId===item.id){labourEditingId=null;laborDraft=null}persistData();renderModule();return;
 }
 if(action==='delete-project'){
  const p=project();if(!p||!confirm('¿Eliminar definitivamente el proyecto «'+p.name+'» del teléfono y de Supabase? Esta acción no se puede deshacer.'))return;
  deletedProjectIds=[...new Set([...deletedProjectIds,p.id])];persistDeletionQueue();projects=projects.filter(x=>x.id!==p.id);delete projectData[p.id];persistProjects();persistData();
  try{await deleteProjectFiles(p.id)}catch(error){console.warn('No se pudieron borrar todos los archivos locales del proyecto:',error)}
  selectedProjectId=projects[0]?.id||null;showView('inicio');
  if(cloudUser){try{await flushCloudDeletions();cloudStatus('Nube sincronizada','ok')}catch(error){cloudStatus('Error de sincronización','error');alert('El proyecto se ha quitado del teléfono, pero no se pudo confirmar su borrado en la nube. Se volverá a intentar al recuperar la conexión.')}}
  return;
 }
 if(action==='calculate-plan-room'){
  const area=num(button.dataset.area),length=num(button.dataset.length),width=num(button.dataset.width),name=button.dataset.name||'Estancia';if(!(area>0)){alert('Esta estancia no tiene una superficie válida. Revisa el plano y confirma sus medidas primero.');return}const id='plan-'+uid();pendingPlanMeasurement={id,name,unit:'m²',length:length||0,width:width||0,height:0,quantity:1,result:area,sourcePlan:'Plano analizado',verifiedDimension:'Superficie detectada en plano; revisar sobre el dibujo antes de ejecutar',reviewed:false,updatedAt:new Date().toISOString()};advancedMaterialDraft=null;activeWorkTab='materiales';currentView='obra';scopedProjectView=true;renderModule();const form=$('#materialForm');if(form){form.elements.namedItem('advancedMeasurement').value=id;form.elements.namedItem('advancedArea').value=area;form.elements.namedItem('advancedMeasurement').dispatchEvent(new Event('change',{bubbles:true}))}return;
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
 if(action==='calculate-advanced-system'){
  const form=$('#materialForm'),items=form&&buildAdvancedMaterialBill(form);if(!items?.length){alert('Selecciona una medición y define una superficie válida para el trabajo elegido. No uses los m² de suelo para calcular paredes.');return}applyMaterialPrices(form,items);
  if([...form.querySelectorAll('[name="advancedMaterialPrice"]')].some(field=>!field.validity.valid)){alert('Revisa los precios. Introduce importes positivos o cero.');return}
  if(form.elements.namedItem('advancedSystem').value==='masonry'&&items.some((x,i)=>!x.manualUnitPrice&&form.querySelector('[data-material-index="'+i+'"]').value==='')){alert('Indica el precio de cada material. Usa 0 si ya lo tienes.');return}
  const d=dataFor(),measurementId=String(form.elements.namedItem('advancedMeasurement').value||''),measurement=d.measurements.find(m=>m.id===measurementId)||(pendingPlanMeasurement?.id===measurementId?pendingPlanMeasurement:null);if(!measurement){alert('Selecciona una medición de obra antes de calcular.');return}
  advancedMaterialDraft={measurementId:measurement.id,measurementName:measurement.name,measurementUnit:'m²',area:getAdvancedWorkArea(form),surfaceLabel:advancedSurfaceLabel(form),measurementSnapshot:pendingPlanMeasurement?.id===measurement.id?{...pendingPlanMeasurement}:null,system:form.elements.namedItem('advancedSystem').value,systemLabel:form.elements.namedItem('advancedSystem').selectedOptions[0]?.textContent||'Sistema constructivo',waste:num(form.elements.namedItem('advancedWaste').value),items};renderModule();return;
 }
 if(action==='save-advanced-draft'){
  if(!advancedMaterialDraft){alert('No hay ningún cálculo provisional que guardar.');return}
  const d=dataFor(),draft=advancedMaterialDraft;let measurement=d.measurements.find(m=>m.id===draft.measurementId);if(!measurement&&draft.measurementSnapshot){measurement={...draft.measurementSnapshot};d.measurements.push(measurement)}if(!measurement){alert('La medición vinculada ya no existe. No se ha guardado el cálculo.');advancedMaterialDraft=null;renderModule();return}
  const calculationGroupId=uid();d.materialPriceDefaults=d.materialPriceDefaults||{};for(const item of draft.items){const pricing=estimateMaterialCost(item),material={id:uid(),calculationGroupId,calculationName:draft.systemLabel||'Cálculo de materiales',system:draft.system,priceKey:materialPriceKey(item),name:item.name,quantity:item.quantity,materialUnit:item.materialUnit,waste:draft.waste,unitPrice:pricing.unitPrice,calculated:item.calculated,measurementId:measurement.id,workArea:draft.area,workSurface:draft.surfaceLabel,consumption:0,calculationMode:'advanced-system',priceSource:pricing.priced?'user-or-catalog':'unpriced'};d.materials.push(material);d.materialPriceDefaults[material.priceKey]=pricing.unitPrice;}
  if(persistData()){advancedMaterialDraft=null;if(pendingPlanMeasurement?.id===measurement.id)pendingPlanMeasurement=null;renderModule()}return;
 }
 if(action==='clear-advanced-draft'){advancedMaterialDraft=null;pendingPlanMeasurement=null;renderModule();return}
 if(action==='calculate-catalog-material'){
  const form=$('#materialForm');if(!form)return;
  const kind=form.elements.namedItem('calcKind').value,amount=num(form.elements.namedItem('calcQuantity').value),rate=num(form.elements.namedItem('calcRate').value),waste=num(form.elements.namedItem('calcWaste').value),price=num(form.elements.namedItem('calcPrice').value);
  const parts=String(form.elements.namedItem('catalogMaterial').value).split('|'),unit=parts[1]||'ud',name=parts[2]||'Material',unitLabel=parts[3]||unit,listedPrice=num(parts[4]),effectivePrice=price>0?price:listedPrice;
  if(amount<=0||rate<=0||waste<0||waste>100){alert('Introduce una cantidad y un consumo mayores que cero y revisa la merma.');return}
  const unitName={area:'m²',volume:'m³',length:'ml',units:'ud'}[kind],result=amount*rate,raw=result*(1+waste/100),calculated=unitLabel==='ud'?Math.ceil(raw):Math.ceil(raw*100)/100;
  const sourceMeasurement=d.measurements.find(m=>m.id===String(form.elements.namedItem('measurementId').value||''));
  const material={id:uid(),name,quantity:result,materialUnit:unitLabel,waste,unitPrice:effectivePrice,calculated,measurementId:sourceMeasurement?.id||null,consumption:sourceMeasurement?rate:0,calculationMode:'catalog'};
  d.materials.push(material);
  form.elements.namedItem('measurementId').value=sourceMeasurement?.id||'';
  form.elements.namedItem('name').value=name;form.elements.namedItem('materialUnit').value=unitLabel;form.elements.namedItem('consumption').value=rate;form.elements.namedItem('quantity').value=calculated;form.elements.namedItem('unitPrice').value=effectivePrice;form.elements.namedItem('waste').value=waste;
  const out=$('#catalogCalcResult');if(out)out.textContent=fmt(amount)+' '+unitName+' × '+fmt(rate)+' '+unitLabel+'/'+unitName+' + '+fmt(waste)+' % = '+fmt(calculated)+' '+unitLabel+(effectivePrice>0?' · Coste estimado: '+fmt(calculated*effectivePrice)+' €':'')+'. '+(sourceMeasurement?'Material guardado y vinculado a «'+sourceMeasurement.name+'».':'Material guardado de forma independiente en esta obra.');
  persistData();renderModule();return;
 }
 if(action==='voice-measurement'){startVoiceEntry('measurementForm');return}
 if(action==='voice-material'){startVoiceEntry('materialForm');return}
 if(action==='parse-material'){applyQuickEntry('materialForm');const calc=$('#materialForm .material-calculator');if(calc){calc.open=true;calc.scrollIntoView({behavior:'smooth',block:'nearest'})}return}
 if(action==='parse-measurement'){applyMeasurementSpeech();measurementReviewReady=true;renderMeasurementReview();return}
 if(action==='save-measurement'||action==='send-measurement-to-materials'||action==='save-and-send-materials'){
  const form=$('#measurementForm');if(!form)return;
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={id:draft.id,name:draft.name,unit:draft.unit,length:draft.length,width:draft.width,height:draft.height,quantity:draft.quantity,result:draft.result,grossResult:draft.grossResult,openingArea:draft.openingArea,openings:draft.openings,updatedAt:new Date().toISOString()};
  const send=action==='send-measurement-to-materials'||action==='save-and-send-materials';
  saveMeasurementToProject(d,m);
  if(send){
   scopedProjectView=true;currentView='obra';activeWorkTab='materiales';renderModule();
   const select=$('#materialForm select[name="advancedMeasurement"]');
   if(select){select.value=m.id;select.dispatchEvent(new Event('change',{bubbles:true}));select.scrollIntoView({behavior:'smooth',block:'center'})}
   else alert('La medición se ha guardado en el proyecto. Abre Materiales para calcular sus materiales.');
  }else alert('Medición guardada en el proyecto.');
  return;
 }
 if(action==='clear-measurement-draft'){
  const form=$('#measurementForm');if(!form)return;
  form.reset();
  const id=form.elements.namedItem('id');if(id)id.value=editingMeasurementId||'';
  const quantity=form.elements.namedItem('quantity');if(quantity)quantity.value=1;
  const unit=form.elements.namedItem('unit');if(unit)unit.value='m²';
  measurementReviewReady=false;
  const review=$('#measurementReview');if(review){review.hidden=true;review.innerHTML=''}
  updateMeasurementTotal();
  return;
 }
 if(action==='cancel-edit'){editingMeasurementId=null;renderModule();return}
 if(action==='send-saved-measurement-materials'){const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;scopedProjectView=true;currentView='obra';activeWorkTab='materiales';renderModule();const form=$('#materialForm'),select=form?.elements.namedItem('advancedMeasurement');if(form&&select){select.value=m.id;const area=form.elements.namedItem('advancedArea'),length=form.elements.namedItem('advancedWallLength'),height=form.elements.namedItem('advancedWallHeight'),openings=form.elements.namedItem('advancedOpeningArea');if(area)area.value=m.unit==='m²'?Number(m.grossResult??m.result)||0:0;if(length)length.value=Number(m.length)>0?m.length:(Number(m.width)>0?m.width:'');if(height)height.value=Number(m.height)>0?m.height:(Number(m.unit==='m²'&&m.width)>0?m.width:height.value);if(openings)openings.value=Number(m.openingArea)||0;if(m.unit==='m²'&&!m.sourcePlan)form.elements.namedItem('advancedSurfaceMode').value='net';select.dispatchEvent(new Event('change',{bubbles:true}));select.scrollIntoView({behavior:'smooth',block:'center'})}return}
 if(action==='view-measurement'){viewingMeasurementId=button.dataset.id;renderModule();return}
 if(action==='close-measurement-detail'){viewingMeasurementId=null;renderModule();return}
 if(action==='edit-measurement'){event.preventDefault();event.stopPropagation();editingMeasurementId=button.dataset.id;viewingMeasurementId=null;renderModule();requestAnimationFrame(()=>{$('#measurementForm')?.scrollIntoView({behavior:'smooth',block:'start'});$('#measurementForm [name="name"]')?.focus({preventScroll:true})});return}
 if(action==='delete-measurement'){
  event.preventDefault();event.stopPropagation();
  if(!confirm('¿Eliminar definitivamente esta medición? Los materiales vinculados conservarán sus datos, pero dejarán de estar asociados a ella.'))return;
  d.measurements=d.measurements.filter(x=>x.id!==button.dataset.id);if(editingMeasurementId===button.dataset.id)editingMeasurementId=null;if(viewingMeasurementId===button.dataset.id)viewingMeasurementId=null;measurementReviewReady=false;if(persistData())renderModule();return;
 }
 if(action==='edit-material'){
  const item=d.materials.find(x=>x.id===button.dataset.id);if(!item)return;
  const quantity=prompt('Cantidad base de '+item.name, String(item.quantity??item.calculated??0));if(quantity===null)return;
  const price=prompt('Precio por unidad (€)',String(item.unitPrice??0));if(price===null)return;
  const waste=prompt('Merma (%)',String(item.waste??0));if(waste===null)return;
  const q=num(quantity),p=num(price),w=num(waste);if(!quantity.trim()||!price.trim()||!waste.trim()||[quantity,price,waste].some(v=>!Number.isFinite(Number(v.replace(',','.'))))||q<0||p<0||w<0||w>100){alert('Revisa cantidad, precio y merma.');return}
  const oldQuantity=num(item.quantity),oldWaste=num(item.waste);item.quantity=q;item.unitPrice=p;item.waste=w;if(item.system==='masonry')item.calculated=purchaseQuantity(q,w,item.materialUnit);
  else if(q!==oldQuantity||w!==oldWaste)item.calculated=q*(1+w/100);
  if(item.priceKey){d.materialPriceDefaults??={};d.materialPriceDefaults[item.priceKey]=p;}
  item.updatedAt=new Date().toISOString();
  if(persistData())renderModule();return;
 }
 if(action==='delete-material-group'){
  const groupId=button.dataset.id;if(!confirm('¿Borrar todos los materiales de este cálculo? Esta acción no se puede deshacer.'))return;
  const belongsToGroup=x=>(x.calculationGroupId||('legacy-'+x.measurementId+'-'+(x.system||x.calculationName||'materials')))===groupId;const removed=d.materials.filter(belongsToGroup);if(!removed.length){alert('No se encontraron materiales para borrar en este cálculo. Recarga la obra y vuelve a intentarlo.');return}const ids=new Set(removed.map(x=>x.id));d.materials=d.materials.filter(x=>!belongsToGroup(x));d.budget=d.budget.filter(x=>!ids.has(x.materialId));if(persistData()){renderModule();}else{alert('No se pudo guardar el borrado en este dispositivo. Comprueba el almacenamiento e inténtalo de nuevo.')}return;
 }
 if(action==='edit-budget'){
  const item=d.budget.find(x=>x.id===button.dataset.id);if(!item)return;
  const name=prompt('Concepto / partida',String(item.name||''));if(name===null)return;
  const quantity=prompt('Cantidad',String(item.quantity??0));if(quantity===null)return;
  const price=prompt('Precio unitario (€)',String(item.unitPrice??0));if(price===null)return;
  const q=num(quantity),p=num(price);if(!price.trim()||!Number.isFinite(Number(price.replace(',','.')))||!name.trim()||q<0||p<0){alert('Revisa el concepto, la cantidad y el precio.');return}
  Object.assign(item,{name:name.trim(),quantity:q,unitPrice:p,updatedAt:new Date().toISOString()});
  if(item.materialId){const material=d.materials.find(x=>x.id===item.materialId);if(material){material.unitPrice=p;material.quantity=q;material.calculated=q*(1+Number(material.waste||0)/100)}}
  if(persistData())renderModule();return;
 }
 if(action==='delete-material'){if(!confirm('¿Borrar este material guardado de la obra?'))return;const removed=d.materials.find(x=>x.id===button.dataset.id);d.materials=d.materials.filter(x=>x.id!==button.dataset.id);if(removed)d.budget=d.budget.filter(x=>x.materialId!==removed.id);persistData();renderModule();return}
 if(action==='send-material-group-budget'){
  const groupId=button.dataset.id,items=d.materials.filter(m=>m.calculationMode==='advanced-system'&&(m.calculationGroupId||('legacy-'+m.measurementId+'-'+(m.system||m.calculationName||'materials')) )===groupId);
  if(!items.length){alert('No se han encontrado los materiales de este cálculo.');return}
  if(d.budget.some(line=>line.source==='materials-calculation'&&line.sourceId===groupId)){alert('Este cálculo ya está incorporado al presupuesto de esta obra.');return}
  const groupName=items[0].calculationName||'Cálculo de materiales';
  items.forEach(m=>d.budget.push({id:uid(),source:'materials-calculation',sourceId:groupId,calculationGroupId:groupId,name:groupName+' · '+m.name,unit:m.materialUnit||'ud',quantity:num(m.calculated??m.quantity),unitPrice:num(m.unitPrice),createdAt:new Date().toISOString()}));
  if(persistData()){alert('Cálculo añadido al presupuesto de «'+(project()?.name||'esta obra')+'». Ya puedes abrirlo en Presupuestos.');activeWorkTab='presupuestos';renderModule()}
  return;
 }
 if(action==='import-material-budget'){const m=d.materials.find(x=>x.id===button.dataset.id);if(!m)return;if(d.budget.some(x=>x.materialId===m.id)){alert('Este material ya está incorporado al presupuesto.');return}d.budget.push({id:uid(),materialId:m.id,name:'Suministro de '+m.name,unit:m.materialUnit,quantity:m.calculated,unitPrice:m.unitPrice});persistData();renderModule();return}
 if(action==='sum-budget-total'){d.budgetQuoteReady=true;d.budgetQuote=d.budgetQuote||defaultBudgetQuote();if(!persistData())return;renderModule();$('#budgetQuoteSheet')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(action==='close-budget-quote'){d.budgetQuoteReady=false;persistData();renderModule();return}
 if(action==='print-budget-quote'){document.body.classList.add('printing-quote');window.onafterprint=()=>document.body.classList.remove('printing-quote');window.print();return}
 if(action==='delete-budget'){if(!confirm('¿Borrar esta partida del presupuesto?'))return;const sourceId=button.dataset.sourceId;d.budget=d.budget.filter(x=>x.id!==button.dataset.id);const labour=d.budget.find(x=>x.type==='labor'&&x.id===sourceId);if(labour)labour.sentToBudget=false;persistData();renderModule();return}
 if(action==='import-measurement'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;
  if(d.budget.some(x=>x.measurementId===m.id&&x.type!=='labor'&&!x.materialId)){alert('Esta medición ya está importada al presupuesto.');return}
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
  const registration=await navigator.serviceWorker.register('./sw.js?v=125',{updateViaCache:'none'});
  await registration.update();
  let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(reloaded)return;reloaded=true;
   if(sessionStorage.getItem('lqdd-sw-reloaded')!=='v83'){
    sessionStorage.setItem('lqdd-sw-reloaded','v83');
    window.location.reload();
   }
  });
 }catch(error){console.warn('No se pudo actualizar la aplicación:',error)}
});
window.LQDDAccountBridge={get client(){return cloudClient},get user(){return cloudUser},refresh:refreshProfileIdentity,openLogin:openCloudDialog};
function closeAccountDropdown(){
 const menu=$('#accountDropdown'),trigger=$('#profileTopButton');
 if(menu)menu.hidden=true;
 if(trigger)trigger.setAttribute('aria-expanded','false');
}
function toggleAccountDropdown(){
 const menu=$('#accountDropdown'),trigger=$('#profileTopButton');
 if(!menu||!trigger)return;
 const opening=menu.hidden;
 menu.hidden=!opening;trigger.setAttribute('aria-expanded',String(opening));
}
$('#profileTopButton')?.addEventListener('click',event=>{event.stopPropagation();toggleAccountDropdown()});
$('#accountDropdown')?.addEventListener('click',async event=>{
 const action=event.target.closest('[data-account-action]')?.dataset.accountAction;
 if(!action)return;
 closeAccountDropdown();
 if(action==='profile'&&cloudUser)openProfileDialog();
 else if(action==='login'&&!cloudUser)openCloudDialog();
 else if(action==='logout'&&cloudUser){
  const {error}=await cloudClient.auth.signOut();
  if(error){console.error('LQDD sign out:',error);return;}
  cloudUser=null;refreshProfileIdentity();cloudStatus('Conectar cuenta','info');
 }
});
document.addEventListener('click',event=>{if(!event.target.closest('.account-menu-wrap'))closeAccountDropdown()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeAccountDropdown()});
$('#profileSidebarButton')?.addEventListener('click',openAccountArea);
refreshProfileIdentity();
try{renderProjects()}catch(error){console.error('LQDD project startup:',error)}
cloudStatus('Conectar cuenta','info');
initCloud();
window.addEventListener('online',()=>{if(cloudUser)syncCloudFromRemote().catch(error=>{cloudStatus('Error de sincronización','error');console.error('LQDD cloud retry:',error)})});
document.addEventListener('copy',event=>event.preventDefault());
document.addEventListener('cut',event=>event.preventDefault());
document.addEventListener('contextmenu',event=>event.preventDefault());
document.addEventListener('dragstart',event=>{if(event.target instanceof HTMLImageElement)event.preventDefault()});
})();
