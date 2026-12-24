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
// Editor de planos reactivado; conserva los proyectos y planos existentes.
const PLANOS_ENABLED=true;
const MODULES = {
  inicio: ['Inicio','Tu obra, bajo control.'],
  proyectos: ['Proyectos','Todos tus proyectos en un solo lugar'],
  obra: ['Área de trabajo','Planos, mediciones, materiales y presupuesto'],
  'mano-obra': ['Mano de obra por metro','Rendimientos y precios de colocación'],
  asistente: ['Asistente','Asistente técnico de obra']
};
const STORAGE_PROJECTS='lqdd-projects';
const STORAGE_DATA='lqdd-project-data-v1';
const STORAGE_DELETED_PROJECTS='lqdd-deleted-projects-v1';
const STORAGE_TOMBSTONES='lqdd-project-tombstones-local-v1';
const STORAGE_DIRTY='lqdd-project-dirty-v1';
const STORAGE_CLOUD_BASE='lqdd-project-cloud-base-v1';
const LEGACY_LOCAL_ID='local-borradores';
let projects=[], selectedProjectId=null, currentView='inicio', installPrompt=null, editingMeasurementId=null, viewingMeasurementId=null, scopedProjectView=false, measurementReviewReady=false, advancedMaterialDraft=null, pendingPlanMeasurement=null, activeWorkTab='resumen', laborDraft=null, labourEditingId=null, labourNotice='', labourNextDefaults=null;
const SUPABASE_URL='https://ddcwvzluxvznuxkgrsfi.supabase.co';
const SUPABASE_KEY='sb_publishable_gFNWxdWybRq3tjXmqBW3iA_IYcFpegJ';
const APP_URL='https://lqdd-hub.github.io/lqdd-obra-ai/';
let cloudClient=null,cloudUser=null,cloudSyncTimer=null,cloudSyncBusy=false,accountReady=false,authEpoch=0,recoveryMode=false,cloudReadReady=false;
let deletedProjectIds=[],knownDeletedProjects=new Set(),dirtyProjects=new Set(),cloudBases={},conflictProjectId=null;
function hasAccount(){return !!cloudUser?.id&&accountReady&&!recoveryMode}
function accountKey(key,id=cloudUser?.id){return key+':account:'+id}
function cacheRead(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
function persistTombstones(){if(!hasAccount())return false;try{localStorage.setItem(accountKey(STORAGE_TOMBSTONES),JSON.stringify([...knownDeletedProjects]));return true}catch{return false}}
function isProjectActive(id){return hasAccount()&&!!id&&id!==LEGACY_LOCAL_ID&&!knownDeletedProjects.has(id)&&projects.some(p=>p.id===id)}
function persistDeletionQueue(){if(!hasAccount())return false;try{localStorage.setItem(accountKey(STORAGE_DELETED_PROJECTS),JSON.stringify([...new Set(deletedProjectIds)]));return true}catch{return false}}
function sameAccount(owner,epoch){return hasAccount()&&cloudUser.id===owner&&authEpoch===epoch}
async function flushCloudDeletions(owner=cloudUser?.id,epoch=authEpoch){
 if(!sameAccount(owner,epoch)||!cloudClient)return;
 for(const id of [...deletedProjectIds]){
  if(!sameAccount(owner,epoch))return;
  const {error:tombstoneError}=await cloudClient.from('lqdd_project_tombstones').upsert({user_id:owner,project_id:id,deleted_at:new Date().toISOString()},{onConflict:'user_id,project_id'});if(tombstoneError)throw tombstoneError;
  if(!sameAccount(owner,epoch))return;
  const fileTask=fileSyncTasks.get(owner+'/'+id);if(fileTask)try{await fileTask}catch{}
  if(!sameAccount(owner,epoch))return;
  if(cloudClient.storage&&window.LQDDCloudFiles)await window.LQDDCloudFiles.purgeProject(cloudClient,owner,id,()=>sameAccount(owner,epoch));
  if(!sameAccount(owner,epoch))return;
  const {error:dataError}=await cloudClient.from('lqdd_project_data').delete().eq('project_id',id).eq('user_id',owner);if(dataError)throw dataError;
  if(!sameAccount(owner,epoch))return;
  const {error:projectError}=await cloudClient.from('lqdd_projects').delete().eq('id',id).eq('user_id',owner);if(projectError)throw projectError;
  if(!sameAccount(owner,epoch))return;
  knownDeletedProjects.add(id);if(persistTombstones()){deletedProjectIds=deletedProjectIds.filter(value=>value!==id);persistDeletionQueue()}
 }
}
function cloudStatus(message,kind='info'){
 const el=$('#cloudStatus');
 if(el){el.hidden=kind!=='error';el.textContent=kind==='error'?message:'';}
 const button=$('#cloudConflictCopy');if(button)button.hidden=kind!=='error'||!conflictProjectId;
}
let authMode='login',authBusy=false,authBound=false,authSubscribed=false,authEventSequence=0,restoreTask=null,restoreScreenActive=false,restoreRetry=false,restoreTimer=null;
function gateMessage(message='',error=false){const node=$('#authMessage');if(node){node.textContent=message;node.dataset.kind=error?'error':'info'}}
function updateAuthForm(mode='login'){
 authMode=mode;
 const recovery=mode==='recovery',reset=mode==='reset',signup=mode==='signup';
 $('#authTitle').textContent=recovery?'Crea una nueva contraseña':reset?'Recupera tu contraseña':signup?'Crea tu cuenta':'Bienvenido';
 $('#authIntro').textContent=recovery?'Elige una contraseña nueva para tu cuenta.':reset?'Te enviaremos un enlace a tu correo.':signup?'Regístrate para empezar a organizar tus obras.':'Inicia sesión para acceder a tus proyectos.';
 $('#authEmailLabel').hidden=recovery;$('#authEmail').required=!recovery;
 $('#authPasswordLabel').hidden=reset;$('#authPassword').required=!reset;$('#authPassword').minLength=signup||recovery?12:1;$('#authPassword').autocomplete=signup||recovery?'new-password':'current-password';
 $('#authPassword').value='';const help=$('#authPasswordHelp');if(help)help.hidden=!(signup||recovery);
 $('#authSubmit').textContent=recovery?'Guardar contraseña':reset?'Enviar enlace':signup?'Crear cuenta':'Iniciar sesión';
 $('#authGoogle').hidden=recovery||reset;$('#authDivider').hidden=recovery||reset;
 $('#authMode').hidden=recovery;$('#authMode').textContent=signup||reset?'Volver a iniciar sesión':'Crear cuenta';
 $('#authRecover').hidden=signup||recovery||reset;
 $('#authCancelRecovery').hidden=!recovery;
}
function setAuthBusy(busy){authBusy=busy;for(const id of ['authSubmit','authGoogle','authMode','authRecover','authCancelRecovery']){const el=$('#'+id);if(el)el.disabled=busy}}
function hideSessionScreen(){
 clearTimeout(restoreTimer);restoreScreenActive=false;restoreRetry=false;
 const restore=$('#authRestore');if(restore){restore.hidden=true;restore.inert=true}
}
function showSessionScreen(message='Recuperando tu sesión…',retry=false){
 clearTimeout(restoreTimer);restoreScreenActive=true;restoreRetry=retry;
 const shell=$('.app-shell'),gate=$('#authGate'),restore=$('#authRestore');
 if(shell){shell.hidden=true;shell.inert=true}if(gate){gate.hidden=true;gate.inert=true}
 if(restore){restore.hidden=false;restore.inert=false}
 $('#authRestoreMessage').textContent=message;$('#authRetry').hidden=!retry;
 if(!retry)restoreTimer=setTimeout(()=>{
  if(!restoreScreenActive||restoreRetry)return;
  $('#authRestoreMessage').textContent='La conexión está tardando más de lo normal. Puedes volver a intentarlo sin borrar tu sesión.';
  $('#authRetry').hidden=false;
 },12000);
}
function showAuthGate(message='',error=false){
 // Navigation without a verified account must not flash the login form during restoration.
 if(restoreScreenActive)return;
 const shell=$('.app-shell'),gate=$('#authGate');if(shell){shell.hidden=true;shell.inert=true}if(gate){gate.hidden=false;gate.inert=false}
 if(message)gateMessage(message,error);
}
function openCloudDialog(){if(hasAccount())return openProfileDialog();showAuthGate();$('#authEmail')?.focus?.()}
async function ensureCloud(){if(cloudClient)return true;if(!window.supabase?.createClient){gateMessage('No se pudo conectar. Comprueba tu conexión y recarga.',true);return false}cloudClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});return true}
function sessionInvalid(error){
 return error?.name==='AuthSessionMissingError'||[401,403].includes(error?.status)||['session_not_found','session_expired','refresh_token_not_found','refresh_token_already_used','user_not_found','bad_jwt'].includes(error?.code);
}
function sessionRestoreError(error){
 if(sessionInvalid(error)){lockAccount('Tu sesión ya no es válida. Inicia sesión de nuevo.',true);return}
 showSessionScreen('No hemos podido comprobar tu sesión. Comprueba la conexión y vuelve a intentarlo.',true);
}
async function startGoogleLogin(){
 if(authBusy||!(await ensureCloud()))return;
 setAuthBusy(true);gateMessage('Abriendo Google…');
 try{
  // Check the public enabled-provider settings before redirecting, to avoid a dead-end
  // OAuth error screen when the administrator has not yet enabled Google.
  if(typeof fetch==='function'){
   const settings=await fetch(SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:SUPABASE_KEY},cache:'no-store'});
   if(settings.ok){const data=await settings.json();if(data.external?.google===false)throw Error('provider is not enabled')}
  }
  const {error}=await cloudClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:APP_URL,queryParams:{prompt:'select_account'}}});if(error)throw error}
 catch(error){gateMessage(/provider.*(disabled|not enabled|unsupported)/i.test(String(error.message))?'El acceso con Google aún no está activado. Puedes entrar con tu correo.':'No se pudo abrir Google. Prueba otra vez o entra con tu correo.',true);setAuthBusy(false)}
}
function strongNewPassword(value){return typeof value==='string'&&value.length>=12&&new TextEncoder().encode(value).length<=72&&!/^(.)\1+$/.test(value)&&!['password1234','contraseña123','123456789012','1234567890123456','qwertyuiop12','administrador123','password123456'].includes(value.toLowerCase())}
async function submitAuth(event){
 event.preventDefault();if(authBusy||!(await ensureCloud()))return;
 const mode=authMode,email=$('#authEmail').value.trim(),password=$('#authPassword').value;
 if((mode==='signup'||mode==='recovery')&&!strongNewPassword(password)){gateMessage('Usa entre 12 caracteres y 72 bytes, evita las más comunes y usa una frase larga o el gestor de contraseñas.',true);return}
 setAuthBusy(true);gateMessage('Conectando…');
 try{
  if(mode==='reset'){const {error}=await cloudClient.auth.resetPasswordForEmail(email,{redirectTo:APP_URL});if(error)throw error;updateAuthForm('login');gateMessage('Si el correo está registrado, recibirás un enlace para recuperar la contraseña.');return}
  if(mode==='recovery'){
   if(!recoveryMode)throw Error('Enlace de recuperación no válido');
   const {error}=await cloudClient.auth.updateUser({password});if(error)throw error;
   recoveryMode=false;const {error:logoutError}=await cloudClient.auth.signOut({scope:'global'});if(logoutError){await cloudClient.auth.signOut({scope:'local'});lockAccount('Contraseña actualizada. No se pudo confirmar el cierre de las demás sesiones.');return}lockAccount('Contraseña actualizada. Inicia sesión con la nueva contraseña.');return;
  }
  const result=mode==='signup'?await cloudClient.auth.signUp({email,password,options:{emailRedirectTo:APP_URL}}):await cloudClient.auth.signInWithPassword({email,password});
  if(result.error)throw result.error;
  if(!result.data.session){updateAuthForm('login');gateMessage('Revisa tu correo y confirma la cuenta antes de iniciar sesión. Mira también en correo no deseado.');return}
  await verifySession(result.data.session);
 }catch(error){
  const message=String(error.message||'');gateMessage(/invalid login credentials/i.test(message)?'El correo o la contraseña no son correctos.':/email not confirmed/i.test(message)?'Confirma tu correo antes de iniciar sesión.':/rate limit|after \d+ seconds|too many requests/i.test(message)?'Espera unos minutos antes de volver a intentarlo.':'No se pudo completar el acceso. Comprueba los datos y la conexión.',true);
 }finally{setAuthBusy(false)}
}
function bindAuthForm(){
 if(authBound)return;authBound=true;
 $('#authRetry')?.addEventListener('click',()=>{
  if(restoreTask||verifying||hasAccount()||(!window.supabase?.createClient&&!cloudClient)){window.location.reload();return}
  initCloud();
 });
 $('#authForm')?.addEventListener('submit',submitAuth);
 $('#authGoogle')?.addEventListener('click',startGoogleLogin);
 $('#authMode')?.addEventListener('click',()=>{updateAuthForm(authMode==='login'?'signup':'login');gateMessage()});
 $('#authRecover')?.addEventListener('click',()=>{updateAuthForm('reset');gateMessage()});
 $('#authCancelRecovery')?.addEventListener('click',async()=>{recoveryMode=false;await cloudClient.auth.signOut({scope:'local'});lockAccount()});
}
function lockAccount(message='',error=false){
 if(accountReady)window.LQDDPlanCheckpoint?.();
 window.LQDDPlanSuspend?.();window.LQDDPlanEditor?.resetViewer?.();
 if(activePlanViewer?.url)URL.revokeObjectURL(activePlanViewer.url);activePlanViewer=null;
 if(activeVoiceRecognition){const recognition=activeVoiceRecognition;activeVoiceRecognition=null;try{recognition.stop()}catch{}}
 accountReady=false;cloudUser=null;authEpoch++;clearTimeout(cloudSyncTimer);cloudSyncBusy=false;cloudReadReady=false;
 projects=[];projectData={};deletedProjectIds=[];knownDeletedProjects=new Set();dirtyProjects=new Set();cloudBases={};conflictProjectId=null;cloudStatus('');selectedProjectId=null;
 routeUI.clear();routeScroll.clear();editingMeasurementId=null;viewingMeasurementId=null;measurementReviewReady=false;advancedMaterialDraft=null;pendingPlanMeasurement=null;laborDraft=null;labourEditingId=null;labourNotice='';labourNextDefaults=null;activeRoute=null;currentView='inicio';activeWorkTab='resumen';workspace.innerHTML='';workspace.hidden=true;
 for(const d of $$('dialog[open]'))d.close();
 closeAccountDropdown();refreshProfileIdentity();hideSessionScreen();gateMessage();showAuthGate(message,error);
 updateAuthForm(recoveryMode?'recovery':'login');setAuthBusy(false);window.scrollTo(0,0);
}
function loadAccount(user){
 cloudUser=user;accountReady=true;cloudReadReady=false;
 const arr=cacheRead(accountKey(STORAGE_PROJECTS),[]);projects=Array.isArray(arr)?arr.filter(p=>p?.id&&p.id!==LEGACY_LOCAL_ID):[];
 const data=cacheRead(accountKey(STORAGE_DATA),{});projectData=data&&typeof data==='object'&&!Array.isArray(data)?data:{};
 const queue=cacheRead(accountKey(STORAGE_DELETED_PROJECTS),[]),tombs=cacheRead(accountKey(STORAGE_TOMBSTONES),[]);
 deletedProjectIds=Array.isArray(queue)?queue.filter(x=>typeof x==='string'):[];knownDeletedProjects=new Set([...deletedProjectIds,...(Array.isArray(tombs)?tombs.filter(x=>typeof x==='string'):[])]);
 projects=projects.filter(p=>!knownDeletedProjects.has(p.id));
 cloudBases=cacheRead(accountKey(STORAGE_CLOUD_BASE),{})||{};
 const dirty=cacheRead(accountKey(STORAGE_DIRTY),[]);dirtyProjects=new Set(Array.isArray(dirty)?dirty.filter(id=>typeof id==='string'&&projects.some(p=>p.id===id)):[]);
}
let verifying=null;
async function verifySession(session){
 if(recoveryMode)return false;
 if(!session?.user?.id){lockAccount();return false}
 const id=session.user.id;
 if(verifying?.id===id&&verifying.epoch===authEpoch)return verifying.promise;
 if(hasAccount()&&cloudUser.id===id)return true;
 if(accountReady||verifying&&verifying.epoch===authEpoch)lockAccount();
 const epoch=authEpoch;
 const promise=(async()=>{
  showSessionScreen('Verificando tu cuenta…');
  let result;
  try{result=await cloudClient.auth.getUser()}catch(error){if(epoch===authEpoch&&!recoveryMode)sessionRestoreError(error);return false}
  if(epoch!==authEpoch||recoveryMode)return false;
  const {data,error}=result;
  if(error){sessionRestoreError(error);return false}
  if(data?.user?.id!==id||data.user.is_anonymous){lockAccount('No se pudo verificar tu sesión. Inicia sesión de nuevo.',true);return false}
  loadAccount(data.user);
  // Only restore cached projects after the server verifies the account.
  const owner=cloudUser.id,currentEpoch=authEpoch;
  showSessionScreen('Cargando tus proyectos…');
  try{await syncCloudFromRemote()}catch(error){console.warn('No se pudo sincronizar al iniciar sesión',error)}
  if(!sameAccount(owner,currentEpoch))return false;
  try{purgeOrphanedActiveData();Promise.all([cleanupOrphanedFiles(),cleanupHistory()]).catch(console.warn)}catch(error){console.warn('Limpieza de datos pendiente',error)}
  refreshProfileIdentity();keepAppHistory();showView('inicio',{replace:true,force:true});
  const shell=$('.app-shell');shell.hidden=false;shell.inert=false;hideSessionScreen();$('#authGate').hidden=true;$('#authGate').inert=true;gateMessage();return true;
 })();
 verifying={id,epoch,promise};try{return await promise}finally{if(verifying?.promise===promise)verifying=null}
}
async function signOutAccount(){
 if(!cloudClient){lockAccount();return true}
 if(hasAccount()&&!cloudSyncBusy)await syncCloudToRemote();
 const {error}=await cloudClient.auth.signOut({scope:'local'});if(error)throw error;
 recoveryMode=false;lockAccount();return true;
}
const PROFILE_STORAGE_KEY='lqdd-user-profile-v1';
function readUserProfile(){
 try{return JSON.parse(localStorage.getItem(accountKey(PROFILE_STORAGE_KEY))||'{}')||{}}catch{return {}}
}
function currentProfile(){
 const local=hasAccount()?readUserProfile():{},meta=cloudUser?.user_metadata||{};
 return {fullName:meta.full_name||local.fullName||'',username:meta.username||local.username||'',company:meta.company||local.company||'',phone:meta.phone||local.phone||'',photoUrl:meta.avatar_url??local.photoUrl??''};
}
// Reduce el archivo para la cuenta sin recortar los bordes ni deformar el original.
function prepareProfilePhoto(img,canvas=document.createElement('canvas')){
 const w=img.naturalWidth,h=img.naturalHeight;
 if(!(Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0))throw new Error('Imagen sin dimensiones válidas');
 const scale=Math.min(1,192/Math.max(w,h));
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#0d1b2a';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(img,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',0.78);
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
 if(hasAccount())openProfileDialog();
 else openCloudDialog();
}
function openProfileDialog(){
 if(!hasAccount())return openCloudDialog();
 let dialog=$('#profileDialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='profileDialog';dialog.className='dialog profile-dialog';
  dialog.innerHTML='<form id="profileForm"><button type="button" class="dialog-close" id="profileClose" aria-label="Cerrar">×</button><p class="eyebrow">LQDD OBRA AI · CUENTA</p><h2>Mi perfil</h2><p class="field-help">Completa tus datos para identificar tus obras y documentos.</p><div class="profile-avatar-preview" id="profileAvatarPreview">L</div><label>Nombre y apellidos<input id="profileFullName" maxlength="100" autocomplete="name" placeholder="Tu nombre completo"></label><label>Nombre de usuario<input id="profileUsername" maxlength="40" autocomplete="nickname" placeholder="Ej. juan_obra"></label><label>Empresa o equipo<input id="profileCompany" maxlength="100" autocomplete="organization" placeholder="Nombre de empresa (opcional)"></label><label>Teléfono<input id="profilePhone" type="tel" maxlength="30" autocomplete="tel" placeholder="Teléfono (opcional)"></label><label>Foto de perfil<input id="profilePhotoFile" type="file" accept="image/*"></label><input id="profilePhotoUrl" type="hidden"><button type="button" class="secondary-button" id="profilePhotoRemove">Eliminar foto</button><label>Correo de la cuenta<input id="profileEmail" type="email" readonly></label><p class="field-help" id="profileMessage" role="status"></p><div class="dialog-actions"><button type="button" class="secondary-button" id="profileCancel">Cancelar</button><button type="button" class="secondary-button" id="profileLogout">Cerrar sesión</button><button type="submit" class="primary-button" id="profileSave">Guardar perfil</button></div></form>';
  document.body.append(dialog);
  $('#profileClose').addEventListener('click',()=>dialog.close());
  $('#profileCancel').addEventListener('click',()=>dialog.close());
  $('#profileLogout').addEventListener('click',async()=>{
   const button=$('#profileLogout');button.disabled=true;button.textContent='Cerrando sesión…';
   try{await signOutAccount();if(dialog.open)dialog.close();}
   catch(error){$('#profileMessage').textContent='No se pudo cerrar la sesión. '+String(error.message||'');}
   finally{button.disabled=false;button.textContent='Cerrar sesión';}
  });
  $('#profilePhotoUrl').addEventListener('input',()=>{const url=$('#profilePhotoUrl').value.trim(),preview=$('#profileAvatarPreview');preview.textContent='L';if(url){const img=document.createElement('img');img.src=url;img.alt='Vista previa de perfil';img.onerror=()=>{preview.textContent='L'};img.onload=()=>{preview.innerHTML='';preview.append(img)};}});
  $('#profilePhotoFile').addEventListener('change',async()=>{
   const file=$('#profilePhotoFile').files[0];if(!file)return;
   const save=$('#profileSave');save.disabled=true;
   const url=URL.createObjectURL(file);
   try{
    const img=new Image();img.src=url;await img.decode();
    const field=$('#profilePhotoUrl');field.value=prepareProfilePhoto(img);field.dispatchEvent(new Event('input'));
    $('#profileMessage').textContent='Foto preparada. Pulsa Guardar perfil.';
   }catch(error){$('#profileMessage').textContent='No se pudo abrir la imagen. Prueba con JPG o PNG.';}
   finally{URL.revokeObjectURL(url);save.disabled=false;}
  });
  $('#profilePhotoRemove').addEventListener('click',()=>{const field=$('#profilePhotoUrl');field.value='';$('#profilePhotoFile').value='';field.dispatchEvent(new Event('input'));});
  $('#profileForm').addEventListener('submit',async event=>{
   event.preventDefault();
   const owner=cloudUser?.id,epoch=authEpoch,save=$('#profileSave'),profile={fullName:$('#profileFullName').value.trim(),username:$('#profileUsername').value.trim(),company:$('#profileCompany').value.trim(),phone:$('#profilePhone').value.trim(),photoUrl:$('#profilePhotoUrl').value.trim()};
   if(profile.username&&!/^[a-zA-Z0-9._-]{3,40}$/.test(profile.username)){ $('#profileMessage').textContent='El nombre de usuario debe tener entre 3 y 40 caracteres y solo puede incluir letras, números, punto, guion o guion bajo.';return;}
   save.disabled=true;$('#profileMessage').textContent='Guardando perfil…';
   try{
    if(!sameAccount(owner,epoch))return;localStorage.setItem(accountKey(PROFILE_STORAGE_KEY),JSON.stringify(profile));
    if(cloudUser&&cloudClient){
     const {data,error}=await cloudClient.auth.updateUser({data:{full_name:profile.fullName,username:profile.username,company:profile.company,phone:profile.phone,avatar_url:profile.photoUrl}});
     if(error)throw error;
     if(!sameAccount(owner,epoch))return;cloudUser=data.user||cloudUser;
    }
    refreshProfileIdentity();$('#profileMessage').textContent=cloudUser?'Perfil guardado en tu cuenta.':'Perfil guardado en este dispositivo. Inicia sesión para sincronizarlo con tu cuenta.'; 
    setTimeout(()=>{if(dialog.open)dialog.close()},700);
   }catch(error){$('#profileMessage').textContent='No se pudo sincronizar el perfil con la cuenta. Los datos quedan guardados en este dispositivo. '+String(error.message||'');}
   finally{save.disabled=false}
  });
 }
 const profile=currentProfile();
 $('#profileFullName').value=profile.fullName;$('#profileUsername').value=profile.username;$('#profileCompany').value=profile.company;$('#profilePhone').value=profile.phone;$('#profilePhotoFile').value='';$('#profilePhotoUrl').value=profile.photoUrl;$('#profileEmail').value=cloudUser?.email||'Sin sesión iniciada';$('#profileMessage').textContent=cloudUser?'Los cambios se guardarán en tu cuenta LQDD.':'Los cambios se guardarán en este dispositivo.';
 const preview=$('#profileAvatarPreview');preview.textContent=(profile.fullName||profile.username||'L').trim()[0].toUpperCase();
 if(profile.photoUrl){const img=document.createElement('img');img.src=profile.photoUrl;img.alt='Foto de perfil';img.onerror=()=>{preview.textContent=(profile.fullName||profile.username||'L').trim()[0].toUpperCase()};img.onload=()=>{preview.innerHTML='';preview.append(img)}}
 dialog.showModal();
}

// v184 used one shared cache on the device. Only adopt legacy records whose ownership
// can be matched against the authenticated account's server-side project IDs.
function migrateLegacyForAccount(ownedIds){
 const ids=new Set(ownedIds),legacy=cacheRead(STORAGE_PROJECTS,[]),oldData=cacheRead(STORAGE_DATA,{}),oldQueue=cacheRead(STORAGE_DELETED_PROJECTS,[]),oldTombs=cacheRead(STORAGE_TOMBSTONES,[]);
 if(!Array.isArray(legacy)||!oldData||typeof oldData!=='object')return;
 const matched=new Set([...ids].filter(id=>legacy.some(p=>p.id===id)||Object.hasOwn(oldData,id)||(Array.isArray(oldQueue)&&oldQueue.includes(id))||(Array.isArray(oldTombs)&&oldTombs.includes(id))));
 if(Object.hasOwn(oldData,LEGACY_LOCAL_ID)){delete oldData[LEGACY_LOCAL_ID];localStorage.setItem(STORAGE_DATA,JSON.stringify(oldData))}
 if(!matched.size)return;
 for(const p of legacy)if(matched.has(p.id)&&!projects.some(x=>x.id===p.id)&&!knownDeletedProjects.has(p.id))projects.push(p);
 for(const id of matched)if(oldData[id]&&!projectData[id])projectData[id]=oldData[id];
 if(Array.isArray(oldTombs))for(const id of oldTombs)if(matched.has(id))knownDeletedProjects.add(id);
 if(Array.isArray(oldQueue))for(const id of oldQueue)if(matched.has(id)){knownDeletedProjects.add(id);if(!deletedProjectIds.includes(id))deletedProjectIds.push(id)}
 projects=projects.filter(p=>!knownDeletedProjects.has(p.id));
 if(!persistDeletionQueue()||!persistTombstones()||!persistProjects(false)||!persistData(false))return;
 // Do not remove any unmatched older work; it may belong to another account.
 for(const id of matched)delete oldData[id];
 localStorage.setItem(STORAGE_PROJECTS,JSON.stringify(legacy.filter(p=>!matched.has(p.id))));
 localStorage.setItem(STORAGE_DATA,JSON.stringify(oldData));
 localStorage.setItem(STORAGE_DELETED_PROJECTS,JSON.stringify(Array.isArray(oldQueue)?oldQueue.filter(id=>!matched.has(id)):[]));
 localStorage.setItem(STORAGE_TOMBSTONES,JSON.stringify(Array.isArray(oldTombs)?oldTombs.filter(id=>!matched.has(id)):[]));
}
async function readCloudTombstones(owner,epoch){
 const {data,error}=await cloudClient.from('lqdd_project_tombstones').select('project_id').eq('user_id',owner);if(error)throw error;
 if(!sameAccount(owner,epoch))return new Set();
 const ids=new Set((data||[]).map(row=>row.project_id).filter(Boolean));let changed=false;
 for(const id of ids){
  knownDeletedProjects.add(id);
  if(projects.some(p=>p.id===id)||Object.hasOwn(projectData,id)){changed=true;projects=projects.filter(p=>p.id!==id);delete projectData[id];purgeProjectStorage(id);cleanupProjectFilesAndHistory(id).catch(console.warn)}
 }
 persistTombstones();if(changed){persistProjects(false);persistData(false);repairProjectRoute()}
 return ids;
}
function repairProjectRoute(){
 if(!hasAccount())return;
 if(!isProjectActive(selectedProjectId))selectedProjectId=null;
 renderProjects();if(currentView==='inicio')return;
 if(currentView==='proyectos'){renderAllProjects();return}
 if(!isProjectActive(activeRoute?.projectId)){showView('proyectos',{replace:true,force:true});return}
 renderModule();
}
const planStorageKey=id=>'lqdd-plan-creator-v1:'+id;
function savedCloudPlans(id){
 const raw=localStorage.getItem(planStorageKey(id));
 if(raw===null)return [];
 const plans=JSON.parse(raw);
 if(!Array.isArray(plans))throw Error('No se pudieron leer los planos locales');
 return plans;
}
function draftRecords(id){
 const result={},prefix='lqdd-draft:'+id+':';for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;const section=key.slice(prefix.length);if(/^(measurement|materials)(?:@.+)?$/.test(section)){const raw=localStorage.getItem(key);if(raw!==null)result[section]=JSON.parse(raw)}}
 const plan=JSON.parse(localStorage.getItem('lqdd-plan-creator-draft-v1:'+id)||'null');if(plan?.plan)result.plan={id:plan.id,base:plan.base??null,plan:plan.plan};
 return result;
}
function applyDraftRecords(id,value){
 const prefix='lqdd-draft:'+id+':',sections=new Set(['measurement','materials',...Object.keys(value||{}).filter(k=>/^(measurement|materials)(?:@.+)?$/.test(k))]);for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(prefix)&&/^(measurement|materials)(?:@.+)?$/.test(key.slice(prefix.length)))sections.add(key.slice(prefix.length))}for(const section of sections){const key=prefix+section;if(value?.[section]!=null)localStorage.setItem(key,JSON.stringify(value[section]));else localStorage.removeItem(key)}
 const key='lqdd-plan-creator-draft-v1:'+id,raw=localStorage.getItem(key);if(value?.plan?.plan)localStorage.setItem(key,JSON.stringify(value.plan));else if(raw&&JSON.parse(raw)?.plan)localStorage.removeItem(key);
}
window.LQDDDraftChanged=id=>{if(isProjectActive(id)){dirtyProjects.add(id);persistDirty();scheduleCloudSync()}};
function workspacePayload(id){
 const d=projectData[id]||{};
 const {measurements=[],materials=[],budget=[],openings=[],...workspace_data}=d;
 return {measurements,materials,budget,openings,workspace_data,saved_plans:savedCloudPlans(id),draft_state:draftRecords(id)};
}
function persistCloudBases(){
 if(!hasAccount())return;
 for(const id of Object.keys(cloudBases))if(!isProjectActive(id))delete cloudBases[id];
 localStorage.setItem(accountKey(STORAGE_CLOUD_BASE),JSON.stringify(cloudBases));
}
window.LQDDPlanSavedInProject=id=>{
 if(!isProjectActive(id))return;
 dirtyProjects.add(id);persistDirty();scheduleCloudSync();
};
async function syncCloudFromRemote(){
 if(!hasAccount()||!cloudClient||cloudSyncBusy)return;
 const owner=cloudUser.id,epoch=authEpoch;cloudSyncBusy=true;
 try{
  const tombs=await readCloudTombstones(owner,epoch);if(!sameAccount(owner,epoch))return;
  const {data:remoteProjects,error}=await cloudClient.from('lqdd_projects').select('*').eq('user_id',owner).order('created_at',{ascending:false});if(error)throw error;
  if(!sameAccount(owner,epoch))return;
  const {data:remoteData,error:dataError}=await cloudClient.from('lqdd_project_data').select('*').eq('user_id',owner);if(dataError)throw dataError;
  if(!sameAccount(owner,epoch))return;
  migrateLegacyForAccount([...tombs,...(remoteProjects||[]).map(p=>p.id)]);
  await flushCloudDeletions(owner,epoch);if(!sameAccount(owner,epoch))return;
  const allowed=p=>p.id!==LEGACY_LOCAL_ID&&!knownDeletedProjects.has(p.id);
  const remote=(remoteProjects||[]).filter(allowed),remoteIds=new Set(remote.map(p=>p.id));
  const localOnly=projects.filter(p=>allowed(p)&&!remoteIds.has(p.id));
  projects=[...remote.map(p=>dirtyProjects.has(p.id)&&projects.find(x=>x.id===p.id)||({id:p.id,name:p.name,location:p.location||'',createdAt:p.created_at})),...localOnly];
  const dataIds=new Set();
  for(const row of remoteData||[]){
   const id=row.project_id;if(!isProjectActive(id))continue;
   dataIds.add(id);
   if(dirtyProjects.has(id)){
    // Never replace an unconfirmed local edit or move its conflict baseline.
    if(!cloudBases[id]&&row.updated_at)cloudBases[id]=row.updated_at;
    continue;
   }
   const local=workspacePayload(id);
   const legacyExtra=row.workspace_data==null,legacyPlans=row.saved_plans==null,legacyDrafts=row.draft_state==null;
   const extra=legacyExtra?local.workspace_data:row.workspace_data;
   projectData[id]={...extra,measurements:row.measurements||[],materials:row.materials||[],budget:row.budget||[],openings:row.openings||[]};
   if(!legacyPlans){
    if(!Array.isArray(row.saved_plans))throw Error('Planos de nube no válidos');
    localStorage.setItem(planStorageKey(id),JSON.stringify(row.saved_plans));
   }
   if(!legacyDrafts)applyDraftRecords(id,row.draft_state);
   if((legacyExtra&&Object.keys(local.workspace_data).length)||(legacyPlans&&local.saved_plans.length)||(legacyDrafts&&Object.keys(local.draft_state).length))dirtyProjects.add(id);
   if(row.updated_at)cloudBases[id]=row.updated_at;
  }
  for(const p of projects)if(!dataIds.has(p.id)){dirtyProjects.add(p.id);delete cloudBases[p.id]}
  if(!persistProjects(false)||!persistData(false))throw Error('No se pudo guardar la copia local');
  persistCloudBases();repairProjectRoute();
  await flushCloudDeletions(owner,epoch);if(sameAccount(owner,epoch)){cloudReadReady=true;if(!conflictProjectId)cloudStatus('Nube conectada','ok')}
 }catch(err){if(sameAccount(owner,epoch)){cloudReadReady=false;cloudStatus('No se pudo recuperar la nube. Tus cambios locales se conservan; revisa la conexión.','error')}throw err}
 finally{if(sameAccount(owner,epoch)){cloudSyncBusy=false;if(cloudReadReady&&(dirtyProjects.size||deletedProjectIds.length||typeof indexedDB!=='undefined'))scheduleCloudSync()}}
}
async function syncCloudToRemote(){
 if(!hasAccount()||!cloudClient||cloudSyncBusy)return;
 if(!cloudReadReady){try{await syncCloudFromRemote()}catch{}return;}
 const owner=cloudUser.id,epoch=authEpoch;cloudSyncBusy=true;
 try{
  await readCloudTombstones(owner,epoch);if(!sameAccount(owner,epoch))return;await flushCloudDeletions(owner,epoch);
  for(const p of [...projects]){
   if(!sameAccount(owner,epoch))return;if(!isProjectActive(p.id)||!dirtyProjects.has(p.id))continue;
   const payload=workspacePayload(p.id),snapshot=JSON.stringify([p,payload]),stamp=new Date().toISOString();
   const row={...payload,project_id:p.id,user_id:owner,updated_at:stamp};
   const base=cloudBases[p.id];
   // A compare-and-set protects the saved workspace from a stale device.
   if(base){
    const {data,error}=await cloudClient.from('lqdd_project_data').update(row).eq('project_id',p.id).eq('user_id',owner).eq('updated_at',base).select('updated_at');
    if(error)throw error;
    if(!data?.length){conflictProjectId=p.id;throw Error('LQDD_CONFLICT')}
   }else{
    const {error}=await cloudClient.from('lqdd_projects').upsert({id:p.id,user_id:owner,name:p.name,location:p.location||'',created_at:p.createdAt||stamp,updated_at:stamp},{ignoreDuplicates:true});if(error)throw error;
    if(!sameAccount(owner,epoch)||!isProjectActive(p.id))return;
    const {error:dataError}=await cloudClient.from('lqdd_project_data').insert(row);if(dataError)throw dataError;
   }
   if(!sameAccount(owner,epoch)||!isProjectActive(p.id))return;
   cloudBases[p.id]=stamp;persistCloudBases();
   if(base){
    const {error}=await cloudClient.from('lqdd_projects').update({name:p.name,location:p.location||'',updated_at:stamp}).eq('id',p.id).eq('user_id',owner);if(error)throw error;
   }
   if(sameAccount(owner,epoch)&&snapshot===JSON.stringify([projects.find(x=>x.id===p.id),workspacePayload(p.id)])){dirtyProjects.delete(p.id);persistDirty()}
  }
  await flushCloudDeletions(owner,epoch);
  let filesPending=false;for(const p of [...projects]){if(!sameAccount(owner,epoch))return;if(isProjectActive(p.id)&&cloudBases[p.id])try{await syncProjectFiles(p.id)}catch(error){filesPending=true;console.warn('Archivos pendientes',error)}}
  if(sameAccount(owner,epoch))cloudStatus(filesPending?'Hay documentos pendientes de enviar. Se conservan en este dispositivo.':'Nube sincronizada',filesPending?'error':'ok');
 }catch(err){if(sameAccount(owner,epoch))cloudStatus(err.message==='LQDD_CONFLICT'?'Esta obra cambió en otro dispositivo. Se conserva tu copia local; no se ha sobrescrito la versión de nube.':'No se pudo guardar en la nube. Tus cambios locales siguen pendientes.','error');console.error('LQDD cloud sync:',err)}
 finally{if(sameAccount(owner,epoch))cloudSyncBusy=false}
}
async function preserveConflictCopy(){
 const id=conflictProjectId;
 if(!isProjectActive(id)||cloudSyncBusy)return false;
 const p=projects.find(x=>x.id===id);
 if(!confirm('Se creará una obra nueva con tus mediciones, presupuesto, datos y planos editables guardados. La obra original recuperará la versión de nube. Los documentos originales seguirán en la obra original. ¿Continuar?'))return false;
 const owner=cloudUser.id,epoch=authEpoch,copy={...p,id:uid(),name:p.name+' (copia local)',createdAt:new Date().toISOString()};
 try{
  const plans=savedCloudPlans(id);projectData[copy.id]=structuredClone(projectData[id]||{});
  localStorage.setItem(planStorageKey(copy.id),JSON.stringify(plans));applyDraftRecords(copy.id,draftRecords(id));projects.unshift(copy);
  if(!persistProjects()||!persistData())throw Error('No se pudo guardar la copia');
 }catch(err){
  projects=projects.filter(x=>x.id!==copy.id);delete projectData[copy.id];dirtyProjects.delete(copy.id);
  try{purgeProjectStorage(copy.id);persistProjects(false);persistData(false)}catch{}
  cloudStatus('No se pudo crear la copia local. Se conserva tu obra sin cambios.','error');return false;
 }
 dirtyProjects.delete(id);persistDirty();conflictProjectId=null;
 try{await syncCloudFromRemote()}catch{}
 if(!sameAccount(owner,epoch))return false;
 renderProjects();if(currentView==='proyectos')renderAllProjects();return true;
}
$('#cloudConflictCopy')?.addEventListener('click',()=>preserveConflictCopy());
function scheduleCloudSync(){if(!hasAccount()||!cloudClient)return;const epoch=authEpoch;clearTimeout(cloudSyncTimer);cloudSyncTimer=setTimeout(()=>{if(epoch!==authEpoch||!hasAccount())return;if(cloudSyncBusy){scheduleCloudSync();return}syncCloudToRemote()},900)}
async function initCloud(){
 bindAuthForm();
 if(recoveryMode||hasAccount())return;
 if(restoreTask)return restoreTask;
 updateAuthForm('login');setAuthBusy(true);showSessionScreen();
 const epoch=authEpoch;
 const task=(async()=>{
  try{
   if(!(await ensureCloud())){showSessionScreen('No se pudo cargar la conexión. Comprueba Internet y vuelve a intentarlo.',true);return false}
   if(!authSubscribed){
    cloudClient.auth.onAuthStateChange((event,session)=>{
     if(event==='PASSWORD_RECOVERY'){recoveryMode=true;lockAccount('Introduce tu nueva contraseña.');return}
     if(event==='SIGNED_OUT'){recoveryMode=false;lockAccount();return}
     // getSession below handles INITIAL_SESSION. Never await Supabase methods inside this callback.
     if((event==='SIGNED_IN'||event==='TOKEN_REFRESHED')&&session&&!recoveryMode){
      const eventEpoch=authEpoch,sequence=++authEventSequence;
      setTimeout(()=>{if(sequence===authEventSequence&&eventEpoch===authEpoch&&!recoveryMode)verifySession(session).catch(error=>{if(eventEpoch===authEpoch&&!recoveryMode)sessionRestoreError(error)})},0);
     }
    });
    authSubscribed=true;
   }
   const sequence=authEventSequence;
   const {data,error}=await cloudClient.auth.getSession();
   if(sequence!==authEventSequence||epoch!==authEpoch||recoveryMode)return false;
   if(error){sessionRestoreError(error);return false}
   if(data?.session)return await verifySession(data.session);
   if(!hasAccount()&&!verifying){hideSessionScreen();showAuthGate();gateMessage()}
   return false;
  }catch(error){if(epoch===authEpoch&&!recoveryMode)sessionRestoreError(error);return false}
  finally{setAuthBusy(false)}
 })();
 restoreTask=task;try{return await task}finally{if(restoreTask===task)restoreTask=null}
}
let projectData={};
function persistDirty(){if(!hasAccount())return;try{for(const id of dirtyProjects)if(!isProjectActive(id))dirtyProjects.delete(id);localStorage.setItem(accountKey(STORAGE_DIRTY),JSON.stringify([...dirtyProjects]))}catch{}}
function persistProjects(track=true){if(!hasAccount())return false;try{
 const key=accountKey(STORAGE_PROJECTS),before=cacheRead(key,[]);
 localStorage.setItem(key,JSON.stringify(projects));
 if(track)for(const p of projects)if(JSON.stringify(p)!==JSON.stringify(Array.isArray(before)?before.find(x=>x.id===p.id):null))dirtyProjects.add(p.id);
 persistDirty();if(track)scheduleCloudSync();return true
 }catch{return false}}
function persistData(track=true){if(!hasAccount())return false;try{
 for(const id of Object.keys(projectData))if(!isProjectActive(id))delete projectData[id];
 const key=accountKey(STORAGE_DATA),before=cacheRead(key,{});localStorage.setItem(key,JSON.stringify(projectData));
 if(track){for(const [id,d] of Object.entries(projectData))if(JSON.stringify(d)!==JSON.stringify(before[id]))dirtyProjects.add(id);try{trackVersions(before,projectData)}catch{}}
 persistDirty();if(track)scheduleCloudSync();return true
 }catch{alert('El almacenamiento del dispositivo está lleno. Exporta o elimina datos antiguos.');return false}}
const equalPlanMeasurements=(a,b)=>['category','unit','name','sourcePlan','planId','elementType','length','width','height','result','area','perimeter','openingArea','sill'].every(k=>{const x=a[k]??(typeof b[k]==='number'?0:''),y=b[k]??(typeof a[k]==='number'?0:'');return typeof x==='number'&&typeof y==='number'?Math.abs(x-y)<1e-8:x===y});
function planMeasurementFromItem(item,sourceName){
  const category=String(item.category||'estancia'),area=Number(item.area)||0,perimeter=Number(item.perimeter)||0,line=Number(item.length)||0;
  let unit=String(item.unit||'m²'),result=area,name=String(item.name||'Elemento del plano');
  if(category==='wall'&&item.elementId){unit='m²';result=area}
  else if(category==='wall'||category==='dimension'){unit='ml';result=line;}
  else if(category==='door'||category==='window'||(category==='element'&&item.elementId&&unit==='ud')){unit='ud';result=1;}
  else if(!(area>0)){return null;}
  if(!(result>0&&Number.isFinite(result)))return null;
  const m={elementId:item.elementId,planId:item.planId,elementType:item.elementType,id:uid(),planSyncStatus:'current',name:name.slice(0,100),category,unit,length:Number(item.length)||(category==='estancia'?perimeter:line),width:Number(item.width)||0,height:Number(item.height)||0,quantity:1,result,area,perimeter,openingArea:Number(item.openingArea)||0,sill:Number(item.sill)||0,sourcePlan:String(sourceName||'Plano'),verifiedDimension:'Medición procedente del plano. Verificar cotas y geometría en obra antes de ejecutar.',reviewed:false,updatedAt:new Date().toISOString()};
  if([m.length,m.width,m.height,m.area,m.perimeter,m.openingArea,m.sill].some(v=>!Number.isFinite(v)||v<0))return null;
 return m;
}
function needsPlanReview(m){return !!m&&['changed','missing'].includes(m.planSyncStatus)}
function planReviewLabel(m){return m?.planSyncStatus==='missing'?'La pieza ya no figura en el plano. Revisa esta medición.':m?.planSyncStatus==='changed'?'El plano ha cambiado. Actualiza esta medición desde Planos.':''}
function planChangeStatus(m,rows,sourceName){const row=rows.get(m.elementId);if(!row)return 'missing';const next=planMeasurementFromItem(row,sourceName);return next&&equalPlanMeasurements(m,next)?'current':'changed'}
window.LQDDMarkPlanChanges=(projectId,planId,items,sourceName)=>{
 const d=dataFor(projectId);if(!d)return {count:0};const rows=new Map(items.map(item=>[item.elementId,item])),before=[];let count=0;
 for(const m of d.measurements){if(!m.elementId||!m.sourcePlan||!(m.planId===planId||(!m.planId&&m.elementId.startsWith(planId+'-'))))continue;
  const state=planChangeStatus({...m,planId},rows,sourceName||m.sourcePlan);if(state!=='current')count++;
  if(m.planSyncStatus!==state||m.planId!==planId){before.push([m,m.planSyncStatus,m.planId]);m.planSyncStatus=state;m.planId=planId}
 }
 if(before.length&&!persistData()){for(const [m,status,id] of before){if(status===undefined)delete m.planSyncStatus;else m.planSyncStatus=status;if(id===undefined)delete m.planId;else m.planId=id}return {count,error:true}}
 return {count};
};
// A ceramic piece is entered in the explicitly selected unit; calculations use cm.
function ceramicDimensions(s){
 const parse=v=>/^\d+(?:[.,]\d+)?$/.test(String(v??'').trim())?Number(String(v).replace(',','.')):NaN;
 const factor=s.tileDimensionUnit==='m'?100:1;
 return [parse(s.tw)*factor,parse(s.th)*factor].map(v=>Number(v.toFixed(8)));
}
function validCeramicDimensions(s){return ceramicDimensions(s).every(v=>Number.isFinite(v)&&v>=2&&v<=500)}
function invalidSavedCeramic(s){return !!s&&['tileFloor','tileWall'].includes(s.job)&&(!s.tileProduct||s.tileProduct==='manual')&&s.texture==='custom'&&!validCeramicDimensions(s)}
function materialPurchaseUnit(x){return x.tileBoxArea?'caja':x.insulationPackArea?'paquete':[10482612,10482626,10482654,10922814,10922821,25100809].includes(Number(x.ref))&&/bolsa/i.test(x.name||'')?'bolsa':x.materialUnit||'ud'}
function materialQuantityUnit(x,n){const u=materialPurchaseUnit(x);return n===1?u:({ud:'ud',saco:'sacos',saca:'sacas',caja:'cajas',bolsa:'bolsas',paquete:'paquetes'})[u]||u}
function materialNeedsReview(d,x){return invalidSavedCeramic(x.mcConfig)||(!!x.calculationGroupId&&d.materials.some(m=>m.calculationGroupId===x.calculationGroupId&&invalidSavedCeramic(m.mcConfig)))||!!x.stale||(!!x.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===x.measurementId)))}
function budgetNeedsReview(d,lines=d.budget){return lines.some(b=>b.needsMaterialReview||(!!b.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===b.measurementId)))||d.materials.some(m=>materialNeedsReview(d,m)&&(b.materialId&&b.materialId===m.id||b.calculationGroupId&&b.calculationGroupId===m.calculationGroupId||b.source==='materials-calculation'&&b.sourceId&&b.sourceId===m.calculationGroupId)))}
function reviewNotice(text){return '<p class="lq-review-warning" role="status">⚠ '+esc(text)+'</p>'}
window.LQDDImportPlanMeasurements=(items,sourceName)=>{
 const d=dataFor();
 if(!d||!Array.isArray(items)||!items.length)return {ok:false,message:'Abre un proyecto y selecciona elementos del plano.'};
 const keyOf=m=>m.elementId||[String(m.sourcePlan||'').trim().toLowerCase(),String(m.category||'').trim().toLowerCase(),String(m.name||'').trim().toLowerCase(),String(m.unit||'').trim(),Number(m.length||0).toFixed(3),Number(m.width||0).toFixed(3),Number(m.height||0).toFixed(3),Number(m.result||0).toFixed(3)].join('|');
 const known=new Map(d.measurements.filter(m=>m.sourcePlan).map(m=>[keyOf(m),m]));
 const added=[],updates=[],skipped=[];
 for(const item of items){
  const m=planMeasurementFromItem(item,sourceName);if(!m)continue;
  const key=keyOf(m),existing=known.get(key);
  m.zone=existing?.zone||inferZone(d,m.name)||activeZone(d)||'Varios';
  if(existing){if(m.elementId&&d.measurements.includes(existing)&&(!equalPlanMeasurements(existing,m)||needsPlanReview(existing))&&!updates.some(u=>u.old.id===existing.id))updates.push({old:existing,next:{...m,id:existing.id}});else skipped.push(m);continue}
  known.set(key,m);added.push(m);
 }
 if(!added.length&&!updates.length)return {ok:false,count:0,skipped:skipped.length,message:skipped.length?'Estos elementos del plano ya estaban en Mediciones. No se han vuelto a duplicar.':'No hay elementos con dimensiones válidas para importar.'};
 if(updates.length&&!confirm('Se actualizarán '+updates.length+' mediciones vinculadas y se marcarán los cálculos afectados para revisión. '+(added.length?'Se añadirán '+added.length+' nuevas. ':'')+'¿Continuar?'))return {ok:false,count:0,message:'Envío cancelado. No se ha modificado ninguna medición.'};
 const before=structuredClone(d);
 for(const {old,next} of updates){const i=d.measurements.indexOf(old);d.measurements[i]={...old,...next};updateMeasurementLinks(d,old,next);}
 d.measurements.push(...added);
 if(!persistData()){Object.assign(d,before);return {ok:false,count:0,message:'No se pudieron guardar las mediciones.'}}
 openSection('mediciones',selectedProjectId);
 return {ok:true,count:added.length+updates.length,skipped:skipped.length,message:added.length+' nueva(s) · '+updates.length+' actualizada(s) · '+skipped.length+' sin cambios. Revisa los cálculos de materiales vinculados.'};
};
window.LQDDPlanCreatorProjectId=()=>isProjectActive(selectedProjectId)?selectedProjectId:null;
window.LQDDPlanCreatorProjectName=()=>project()?.name||'';
window.LQDDPlanCreatorProjectData=()=>{const p=project();return {name:p?.name||'',address:p?.location||''}};
function draftKey(section){const z=activeZone(dataFor());return 'lqdd-draft:'+selectedProjectId+':'+section+(z?'@'+encodeURIComponent(z):'')}
function saveDraft(key,value){
 try{const id=key.match(/^lqdd-draft:([^:]+):/)?.[1];if(!isProjectActive(id))return;const next=value==null?null:JSON.stringify(value);if(localStorage.getItem(key)===next)return;if(next===null)localStorage.removeItem(key);else localStorage.setItem(key,next);window.LQDDDraftChanged(id)}
 catch{console.warn('No se pudo guardar el borrador local')}
}
function getDraft(key){const id=storageProjectId(key);if(!isProjectActive(id))return null;try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function storeMeasurement(f){
 if(!editingMeasurementId)saveDraft(draftKey('measurement'),Object.fromEntries(new FormData(f)));
}
function restoreMeasurement(){
 const f=$('#measurementForm'),draft=getDraft(draftKey('measurement'));
 if(!draft||!f||editingMeasurementId)return;
 if(draft.voiceText){f.dataset.order=JSON.stringify(workOrder(draft.voiceText))}
 for(const [k,v] of Object.entries(draft)){const field=f.elements.namedItem(k);if(field)field.value=v}
 const direct=f.querySelector('[data-measurement-direct]');if(direct)direct.hidden=!num(f.elements.namedItem('directTotal')?.value);
 f.querySelector('details').open=true;updateMeasurementTotal();
}
function parseBatch(raw){
 const lines=raw.split(/(?:[;\n]+|\botra medici[oó]n\b|\bsiguiente medici[oó]n\b)/i).map(x=>x.trim()).filter(Boolean);
 if(lines.length<2)return [];
 return lines.map((line,i)=>{
  const p=parseMeasurementSpeech(line);
  const result=p.directTotal||measurementResult(p.unit,p.length,p.width,p.height,p.quantity);
  return {id:uid(),name:spokenWorkName(line,p.name+' '+(i+1)),length:p.length,width:p.width,height:p.height,quantity:p.quantity,unit:p.unit,result,...(p.directTotal?{directTotal:p.directTotal}:{}),...(p.calculation?{calculation:p.calculation}:{}),...(p.calculationError?{calculationError:p.calculationError}:{}),updatedAt:new Date().toISOString()};
 });
}
function reviewBatch(f,rows){
 const box=$('#measurementReview');
 box.hidden=false;
 const valid=rows.every(m=>m.result>0&&Number.isFinite(m.result));
 box.innerHTML='<div class="measurement-review-card"><h4>Revisar mediciones</h4>'+rows.map(m=>'<p>'+esc(m.name)+' · '+(m.result>0?fmt(m.result,4)+' '+m.unit:esc(m.calculationError||'Revisa las medidas'))+'</p>').join('')+(valid?'<button type="button" class="primary-button" data-action="save-batch">Guardar aquí</button><button type="button" class="small-button" data-action="project-batch">Guardar en proyecto</button>':'Corrige el texto y vuelve a interpretar.')+'</div>';
 f.dataset.batch=f.elements.voiceText.value;
}
function openSection(tab,id=isProjectActive(selectedProjectId)?selectedProjectId:undefined,options={}){
 return showView(tab==='mano-obra'?'mano-obra':'obra',{...options,tab,projectId:id});
}
function chooseProject(callback){
 if(!hasAccount()){openCloudDialog();return}
 const dialog=document.createElement('dialog');
 dialog.className='dialog save-target';
 dialog.innerHTML='<form><h2>Guardar en proyecto</h2><label>Destino<select name="target"></select></label><label>Nombre del proyecto<input maxlength="85" name="title"></label><p role="status"></p><div class="form-actions"><button type="button" class="secondary-button">Cancelar</button><button class="primary-button">Guardar</button></div></form>';
 const f=dialog.querySelector('form'),sel=f.elements.namedItem("target"),field=f.elements.namedItem("title");
 for(const p of projects)sel.add(new Option(p.name+(p.location?' · '+p.location:''),p.id));
 sel.add(new Option('＋ Crear proyecto',''));
 if(projects.some(p=>p.id===selectedProjectId))sel.value=selectedProjectId;
 sel.onchange=()=>{field.parentElement.hidden=!!sel.value;field.required=!sel.value};
 sel.onchange();
 f.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 f.onsubmit=e=>{
  e.preventDefault();
  const prior=selectedProjectId;
  let p=projects.find(x=>x.id===sel.value);
  if(!sel.value&&field.value.trim())p=createProject(field.value.trim(),'');
  selectedProjectId=prior;
  if(!p){f.querySelector('p').textContent='Elige una obra o escribe su nombre.';return}
  if(callback(p)===false)return;
  dialog.close();
 };
 document.body.append(dialog);dialog.showModal();
}
window.LQDDChooseProject=chooseProject;
function copyWork(source,kind,key){
 chooseProject(p=>{
  const dest=dataFor(p.id);
  if(!dest||!Object.values(projectData).includes(source))return false;
  if(dest===source){alert('Ya está guardado en esta obra.');return}
  const before=JSON.stringify(dest);
  const added=new Set();
  function add(list,row){
   if(!row||dest[list].some(x=>x.id===row.id))return;
   dest[list].push(structuredClone({...row,zone:zoneFor(source,row)}));added.add(row.id);
  }
  const measurement=id=>add('measurements',source.measurements.find(m=>m.id===id));
  const materials=id=>{
   if(dest.materials.some(x=>x.calculationGroupId===id))return;
   for(const x of source.materials.filter(x=>(x.calculationGroupId||'single-'+x.id)===id)){
    measurement(x.measurementId);add('materials',x);
   }
  };
  if(kind==='measurement')measurement(key);
  if(kind==='materials')materials(key);
  if(kind==='labour'){
   const row=source.budget.find(x=>x.id===key&&x.type==='labor');
   if(row){measurement(row.measurementId);add('budget',{...row,sentToBudget:false})}
  }
  if(kind==='budget'){
   if(dest.budget.some(x=>x.type!=='labor')&&!confirm('¿Añadir las partidas nuevas al presupuesto existente conservando sus condiciones?'))return false;
   if(!dest.budget.some(x=>x.type!=='labor')&&source.budgetQuote)dest.budgetQuote={...source.budgetQuote,number:nextQuoteNumber(new Date().getFullYear())};
   for(const row of source.budget.filter(x=>x.type!=='labor')){
    measurement(budgetMeasurementId(source,row));
    if(row.calculationGroupId)materials(row.calculationGroupId);
    if(row.materialId)materials('single-'+row.materialId);
    if(row.source==='labour'){
     const job=source.budget.find(x=>x.id===row.sourceId);
     if(job){measurement(job.measurementId);add('budget',job);dest.budget.find(x=>x.id===job.id).sentToBudget=true}
    }
    if(dest.budget.some(x=>x.type!=='labor'&&((row.calculationGroupId&&x.calculationGroupId===row.calculationGroupId&&!added.has(x.id))||(isMeasurementBudgetLine(row)&&row.measurementId&&isMeasurementBudgetLine(x)&&x.measurementId===row.measurementId)||(row.source==='labour'&&x.sourceId===row.sourceId))))continue;
    add('budget',row);
   }
  }
  if(!added.size){projectData[p.id]=JSON.parse(before);alert('No hay registros nuevos para copiar.');return}
  if(!persistData()){projectData[p.id]=JSON.parse(before);return false}
  renderProjects();alert('Copia guardada en «'+p.name+'». Se conserva el original.');
 });
}
const PROJECT_SECTIONS=[['resumen','Resumen de obra'],['mediciones','Mediciones'],['materiales','Materiales'],['mano-obra','Mano de obra'],['presupuestos','Presupuesto'],['control','Control de obra'],['planos','Planos']].filter(([id])=>PLANOS_ENABLED||id!=='planos');
function contextBar(){
 const section=currentView==='mano-obra'?'mano-obra':activeWorkTab;
 const sections=PROJECT_SECTIONS;
 return '<div class="work-context no-print"><label class="work-context-project">Obra<select id="workContext">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+zonePicker(dataFor())+'<label class="work-context-section">Ir a<select id="workSection" aria-label="Cambiar apartado de la misma obra">'+sections.map(([id,label])=>'<option value="'+id+'" '+(section===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div>';
}
workspace.addEventListener('change',e=>{
 if(e.target.id==='workZone'){const d=dataFor();if(currentView==='mano-obra'&&(laborDraft||labourEditingId||$('#labourForm')?.elements?.namedItem('name')?.value)&&!confirm('¿Cambiar de zona? Guarda primero el trabajo si quieres conservarlo.')){e.target.value=activeZone(d);return}if(setProjectZone(d,e.target.value)){editingMeasurementId=viewingMeasurementId=labourEditingId=null;laborDraft=labourNextDefaults=null;measurementReviewReady=false;updateRoute({measurementId:null});renderModule()}return}
 if(e.target.id==='workContext')openSection(currentView==='mano-obra'?'mano-obra':activeWorkTab,e.target.value);
 if(e.target.id==='workSection'&&PROJECT_SECTIONS.some(([id])=>id===e.target.value))openSection(e.target.value,selectedProjectId);
});
function openBudgetReview(){
 if(currentView==='obra'&&activeWorkTab==='presupuestos'&&!activeRoute?.quoteOpen){renderModule();return}
 openSection('presupuestos',selectedProjectId,{quoteOpen:false});
}

function dataFor(id=selectedProjectId){if(!isProjectActive(id))return null;if(!projectData[id])projectData[id]={measurements:[],materials:[],budget:[]};const d=projectData[id];d.measurements ||= [];d.materials ||= [];d.budget ||= [];return d}
// Las zonas pertenecen a la obra. Los registros antiguos no se modifican al consultarlos.
const DEFAULT_ZONES=['Cocina','Baño','Salón','Dormitorios','Terraza'];
const zoneKey=value=>String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
function projectZones(d){
 const names=new Map(DEFAULT_ZONES.map(z=>[zoneKey(z),z]));
 for(const z of [...(Array.isArray(d?.zones)?d.zones:[]),...(d?.measurements||[]).map(x=>x.zone),...(d?.materials||[]).map(x=>x.zone),...(d?.budget||[]).map(x=>x.zone)]){
  if(typeof z==='string'&&z.trim()&&!names.has(zoneKey(z)))names.set(zoneKey(z),z.trim());
 }
 if(d?.activeZone==='Varios'&&!names.has('varios'))names.set('varios','Varios');
 return [...names.values()].sort((a,b)=>a==='Varios'?1:b==='Varios'?-1:0);
}
function inferZone(d,name){
 const value=zoneKey(name),zones=projectZones(d).filter(z=>z!=='Varios').sort((a,b)=>zoneKey(b).length-zoneKey(a).length);
 // Evita interpretar familias de productos (mobiliario de baño) como una estancia.
 if(/^(?:mobiliario de bano|muebles? de bano|accesorios? de bano|griferia de bano)(?:$|[ ·—:-])/.test(value))return '';
 for(const z of zones){
  const k=zoneKey(z),aliases=k==='dormitorios'?['dormitorios','dormitorio']:k==='bano'?['bano','banos']: [k];
  if(aliases.some(a=>(' '+value.replace(/[^a-z0-9]+/g,' ')+' ').includes(' '+a.replace(/[^a-z0-9]+/g,' ')+' ')))return z;
 }
 return '';
}
function zoneFor(d,row){
 if(!row)return 'Varios';
 const canonical=z=>projectZones(d).find(x=>zoneKey(x)===zoneKey(z))||String(z||'').trim();
 const m=(d.measurements||[]).find(x=>x.id===row.measurementId);
 if(m&&m!==row)return canonical(m.zone)||inferZone(d,m.name)||'Varios';
 if(row.source==='labour'){const job=(d.budget||[]).find(x=>x.type==='labor'&&x.id===row.sourceId);if(job&&job!==row)return zoneFor(d,job)}
 if(row.zone)return canonical(row.zone);
 const material=row.materialId?(d.materials||[]).find(x=>x.id===row.materialId):null;
 if(material&&material!==row)return zoneFor(d,material);
 const k=row.calculationGroupId||(row.source==='materials-calculation'?row.sourceId:null);
 if(k&&!row.calculationMode){const x=(d.materials||[]).find(x=>materialGroupKey(x)===k);if(x&&x!==row)return zoneFor(d,x)}
 return inferZone(d,row.calculationName||row.name)||'Varios';
}
function activeZone(d){return d?.activeZone&&projectZones(d).includes(d.activeZone)?d.activeZone:''}
function zoneRecords(d,rows){const z=activeZone(d);return z?rows.filter(x=>zoneFor(d,x)===z):rows}
function entryZone(d,row,prior){return row?.measurementId?zoneFor(d,row):prior?zoneFor(d,prior):activeZone(d)||inferZone(d,row?.calculationName||row?.name)||'Varios'}
function setProjectZone(d,z){
 if(!d||z&&z!=='Varios'&&!projectZones(d).includes(z))return false;
 const old=d.activeZone;d.activeZone=z;
 if(!persistData()){d.activeZone=old;return false}return true;
}
function createProjectZone(d,name){
 const z=String(name||'').trim().replace(/\s+/g,' ');if(!z||z.length>65)return null;
 const existing=projectZones(d).find(x=>zoneKey(x)===zoneKey(z));if(existing)return existing;
 const prior=d.zones;d.zones=[...(prior||[]),z];
 if(!persistData()){d.zones=prior;return null}return z;
}
function zonePicker(d){
 const current=activeZone(d);
 const options=projectZones(d).map(z=>'<option value="'+esc(z)+'" '+(current===z?'selected':'')+'>'+esc(z==='Varios'&&!d.zones?.includes(z)?'Sin zona asignada':z)+'</option>').join('');
 return '<div class="project-zone-field no-print"><div class="project-zone-bar"><label for="workZone">Zona de trabajo<select id="workZone"><option value="">Todas las zonas</option>'+options+'</select></label><button type="button" class="small-button zone-add-button" data-action="create-zone">＋ Añadir zona nueva</button></div>'+(!current?'<p class="zone-context-help">Elige una zona para medir o calcular.</p>':'')+'</div>';
}
function project(){return isProjectActive(selectedProjectId)?projects.find(p=>p.id===selectedProjectId)||null:null}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function num(value){const n=Number(String(value??'').replace(',','.'));return Number.isFinite(n)?n:0}
function fmt(value,digits=2){return num(value).toLocaleString('es-ES',{minimumFractionDigits:0,maximumFractionDigits:digits})}
function uid(){return 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function showDashboard(){
  workspace.hidden=true;dashboardParts.forEach(el=>el.hidden=false);
  content.classList.remove('project-detail-mode');
}
function setHeader(view){
  const item=MODULES[view]||MODULES.inicio;crumb.textContent=view==='obra'&&activeWorkTab!=='resumen'?({control:'Control de obra',planos:'Planos',mediciones:'Mediciones',materiales:'Materiales',presupuestos:'Presupuestos'}[activeWorkTab]||item[0]):item[0];pageTitle.textContent=item[1];
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  sidebar.classList.remove('open');
}
// Una entrada de historial representa la sección, su obra y el detalle abierto.
const WORK_TABS=new Set(['resumen','control','planos','mediciones','materiales','presupuestos']);
const routeScroll=new Map(),routeUI=new Map();
let activeRoute=null;
function routeFor(view,options={}){
 const workTab=view==='obra'?(WORK_TABS.has(options.tab)?options.tab:'resumen'):view==='mano-obra'?'mano-obra':null;
 const requested=options.projectId!==undefined?options.projectId:selectedProjectId;
 const projectId=view==='inicio'||view==='proyectos'?null:isProjectActive(requested)?requested:options.projectId==null&&projects.length===1?projects[0].id:null;
 return {lqddApp:true,routeVersion:2,view,workTab,projectId,
  measurementId:view==='obra'&&workTab==='mediciones'&&options.measurementId?options.measurementId:null,
  quoteOpen:view==='obra'&&workTab==='presupuestos'?(options.quoteOpen??!!projectData[projectId]?.budgetQuoteReady):false};
}
function sameRoute(a,b){
 return !!a&&!!b&&['view','workTab','projectId','measurementId','quoteOpen'].every(k=>a[k]===b[k]);
}
function routeURL(r){
 return location.pathname+location.search+'#lqdd-'+r.view+(r.view==='obra'&&r.workTab!=='resumen'?'-'+r.workTab:'');
}
function writeRoute(route,replace=false){
 try{window.history[replace?'replaceState':'pushState'](route,'',routeURL(route))}catch{}
}
function updateRoute(patch){
 if(!activeRoute)return;
 activeRoute={...activeRoute,...patch};
 writeRoute(activeRoute,true);
}
function captureRouteUI(prior){
 if(!prior)return;
 if(prior.workTab==='planos'&&isProjectActive(prior.projectId))window.LQDDPlanCheckpoint?.();
 routeScroll.set(prior.key,window.scrollY||0);
 if(!window.history)return;
 const details=$$('details',workspace).map(el=>el.open);
 const calculator=prior.workTab==='materiales'?$('#mc')?.mc?.snapshot?.():null;
 routeUI.set(prior.key,{details,calculator,query:$('#projectSearch')?.value||'',pending:prior.workTab==='materiales'?pendingPlanMeasurement:null});
 if(routeUI.size>100){const oldest=routeUI.keys().next().value;routeUI.delete(oldest);routeScroll.delete(oldest)}
}
function closeRouteDetail(options={}){
 if(activeRoute?.nested&&activeRoute.depth>0){backToPrevious();return}
 openSection(activeWorkTab,selectedProjectId,{...options,replace:true,force:true});
}
// La navegación del teléfono y la flecha de la aplicación respetan el nivel abierto de Planos.
function backWithinPlans(){
 if(!activeRoute||!(activeRoute.workTab==='planos'||activeRoute.view==='planos'))return false;
 if(window.LQDDPlanBack?.())return true;
 const viewer=$('#planViewer');
 if(activePlanViewer&&viewer&&!viewer.hidden){closePlanViewer();return true}
 const dxf=$('#dxfImportPanel');
 if(dxf&&!dxf.hidden&&dxf.innerHTML){dxf.hidden=true;dxf.innerHTML='';dxf.onchange=null;return true}
 return false;
}
function backToPrevious(){
 if(backWithinPlans())return;
 if(activeRoute?.depth>0&&window.history){window.history.back();return}
 if(currentView==='obra'&&activeWorkTab!=='resumen'&&project()){openSection('resumen',selectedProjectId);return}
 showView('inicio');
}
function showView(view,options={}){
 if(!hasAccount()){showAuthGate();return}
 // Enlaces antiguos a Informes: abre Control de obra dentro de la misma obra.
 const legacyReport=view==='informes'||(view==='obra'&&options.tab==='informes');
 if(legacyReport){view='obra';options={...options,tab:'control',measurementId:null,quoteOpen:false};}
 const hiddenPlan=!PLANOS_ENABLED&&(view==='planos'||view==='obra'&&options.tab==='planos');
 if(hiddenPlan){view='obra';options={...options,tab:'resumen',measurementId:null,quoteOpen:false,nested:false};}
 if(!MODULES[view])return;
 const target=routeFor(view,options),prior=activeRoute;
 if(!['inicio','proyectos'].includes(view)&&!isProjectActive(target.projectId)){
  if(!isProjectActive(selectedProjectId))selectedProjectId=null;
  return showView('proyectos',{replace:!!options.fromBack||!!options.replace,force:true});
 }
 if(!options.fromBack&&sameRoute(prior,target)&&!options.force){sidebar.classList.remove('open');return;}
 captureRouteUI(prior);
 const nested=!!prior&&prior.view===target.view&&prior.workTab===target.workTab&&prior.projectId===target.projectId&&((!!target.measurementId&&!prior.measurementId)||(target.quoteOpen&&!prior.quoteOpen));
 const route=options.fromBack?{...target,key:options.key||uid(),depth:options.depth||0,nested:!!options.nested}:
  {...target,key:options.replace&&prior?prior.key:uid(),depth:options.replace?(prior?.depth||0):(prior?.depth??-1)+1,nested};
 const savedUI=options.fromBack?routeUI.get(route.key):null;
 const changedContext=!prior||prior.view!==view||prior.workTab!==target.workTab||prior.projectId!==target.projectId;
 if(changedContext){
  editingMeasurementId=null;viewingMeasurementId=null;measurementReviewReady=false;
  advancedMaterialDraft=null;laborDraft=null;labourEditingId=null;labourNotice='';labourNextDefaults=null;
  if(!options.keepPending)pendingPlanMeasurement=savedUI?.pending||null;
 }
 currentView=view;activeWorkTab=target.workTab||'resumen';
 // Mantén la última obra seleccionada en Inicio, pero conserva la obra exacta de cada ruta.
 if(view!=='inicio'&&view!=='proyectos')selectedProjectId=target.projectId;
 if(view==='obra'&&activeWorkTab==='mediciones'){
  viewingMeasurementId=target.measurementId&&dataFor()?.measurements.some(m=>m.id===target.measurementId)?target.measurementId:null;
  if(!viewingMeasurementId)route.measurementId=null;
 }
 if(view==='obra'&&activeWorkTab==='presupuestos'&&dataFor())dataFor().budgetQuoteReady=target.quoteOpen;
 scopedProjectView=['obra','mano-obra'].includes(view);
 activeRoute=route;
 if(!options.fromBack||legacyReport||hiddenPlan)writeRoute(route,!!options.replace||!!options.fromBack);
 const back=$('#appBackButton');if(back)back.hidden=view==='inicio';
 setHeader(view);
 if(view==='inicio'){showDashboard();renderProjects()}
 else{
  dashboardParts.forEach(el=>el.hidden=true);
  workspace.hidden=false;content.classList.add('project-detail-mode');
  if(view==='proyectos')renderAllProjects();else renderModule();
  if(savedUI){
   if(savedUI.calculator)$('#mc')?.mc?.restore?.(savedUI.calculator);
   const search=$('#projectSearch');if(search&&savedUI.query){search.value=savedUI.query;search.dispatchEvent(new Event('input',{bubbles:true}))}
   $$('details',workspace).forEach((el,i)=>{if(savedUI.details[i]!==undefined)el.open=savedUI.details[i]});
  }
 }
 const y=options.fromBack?(routeScroll.get(route.key)||0):0;
 window.scrollTo(0,y);
 if(options.fromBack&&typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{if(activeRoute===route)window.scrollTo(0,y)});
}
// Navegación delegada para botones principales y pestañas creadas dinámicamente.
document.addEventListener('click',event=>{
 const homeTab=event.target.closest('[data-home-tab]');
 if(homeTab){
  event.preventDefault();
  const tab=homeTab.dataset.homeTab;
  openSection(tab);
  return;
 }
  const button=event.target.closest('[data-view]');
 if(!button)return;
 const view=button.dataset.view;
 if(view==='mano-obra'&&currentView==='inicio'){event.preventDefault();openSection(view);return}
 if(!MODULES[view])return;
 event.preventDefault();
 try{showView(view)}catch(error){console.error('LQDD navigation error:',error);workspace.hidden=false;workspace.innerHTML='<section class="module-panel"><h3>No se pudo abrir este apartado</h3><p>Vuelve a intentarlo. Si continúa, recarga la aplicación.</p></section>'}
});

function keepAppHistory(){
 try{window.history.scrollRestoration='manual'}catch{}
 activeRoute={...routeFor('inicio'),key:uid(),depth:0};
 writeRoute(activeRoute,true);
}
// Do not rewrite the URL before Supabase reads OAuth and confirmation tokens.
window.addEventListener('popstate',event=>{
 sidebar.classList.remove('open');
 const state=event.state;
 // popstate ya ha retrocedido una entrada; si solo cerramos un panel,
 // recupera la misma ruta sin reconstruir el DOM ni perder el borrador.
 const backward=!state?.lqddApp||Number(state.depth)<Number(activeRoute?.depth);
 if(backward&&backWithinPlans()){writeRoute(activeRoute);return}
 if(state?.lqddApp&&state.routeVersion===2&&(MODULES[state.view]||state.view==='informes')){
  showView(state.view,{fromBack:true,tab:state.workTab,projectId:state.projectId,measurementId:state.measurementId,quoteOpen:state.quoteOpen,key:state.key,depth:state.depth,nested:state.nested});
 }else showView('inicio',{fromBack:true,key:uid(),depth:0});
});
$('#appBackButton')?.addEventListener('click',backToPrevious);
window.addEventListener('keydown',event=>{
  if(event.key==='Escape' && sidebar.classList.contains('open')){
    sidebar.classList.remove('open');
    event.preventDefault();
  }
});
$('#menuButton')?.addEventListener('click',()=>sidebar.classList.toggle('open'));
$('.brand')?.addEventListener('click',event=>{event.preventDefault();showView('inicio')});
const dialog=$('#projectDialog'), projectForm=$('#projectForm');
function openProjectCreation(){if(!hasAccount()){openCloudDialog();return}dialog.showModal()}
$('#newProject')?.addEventListener('click',openProjectCreation);
$('#cancelProject')?.addEventListener('click',()=>dialog.close());
function createProject(name,location){
  if(!hasAccount()){showAuthGate();return null}
  if(!String(name||'').trim())return null;
  const p={id:uid(),name:name.trim(),location:location.trim(),createdAt:new Date().toISOString()};
  projects.unshift(p);
  if(!persistProjects()){projects.shift();alert('No se pudo guardar el proyecto. Revisa el espacio disponible.');return}
  selectedProjectId=p.id;renderProjects();return p;
}
projectForm?.addEventListener('submit',event=>{
  event.preventDefault();const name=$('#projectName').value.trim(),location=$('#projectLocation').value.trim();
  if(!name){alert('Escribe el nombre del proyecto.');return}
  const p=createProject(name,location);if(!p)return;
  projectForm.reset();dialog.close();openSection('resumen',p.id);
});
function renderProjects(){
  const planShortcut=$('#plansHomeShortcut'),planNotice=$('#plansComingSoon');if(planShortcut)planShortcut.hidden=!PLANOS_ENABLED;if(planNotice)planNotice.hidden=PLANOS_ENABLED;
  if(currentView==='inicio'){const tools=$('.home-workflow');if(tools)tools.hidden=!projects.length;}
  const labour=$('.nav-item[data-view="mano-obra"]');if(labour)labour.hidden=!projects.length;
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
  const stats=$$('.stat-card');
  if(stats[1])stats[1].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.measurements?.length||0),0),0);
  if(stats[1]){stats[1].querySelector('em').textContent='Registros de medición · Abrir';stats[1].setAttribute('role','button');stats[1].setAttribute('tabindex','0');stats[1].style.cursor='pointer';stats[1].onclick=()=>{if(projects.length)showProjectSection('mediciones',selectedProjectId||projects[0].id)}}
  if(stats[2])stats[2].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.materials?.length||0),0),0);
  if(stats[2])stats[2].querySelector('em').textContent='Cálculos guardados · Abrir';
  if(stats[2]){stats[2].setAttribute('role','button');stats[2].setAttribute('tabindex','0');stats[2].style.cursor='pointer';stats[2].onclick=()=>{if(projects.length)showProjectSection('materiales',selectedProjectId||projects[0].id)}}
  if(stats[3])stats[3].querySelector('strong').textContent=fmt(projects.reduce((n,p)=>n+(projectData[p.id]?.budget?.length||0),0),0);
  if(stats[3])stats[3].querySelector('em').textContent='Partidas de presupuesto · Abrir';
  if(stats[3]){stats[3].setAttribute('role','button');stats[3].setAttribute('tabindex','0');stats[3].style.cursor='pointer';stats[3].onclick=()=>{if(projects.length)showProjectSection('presupuestos',selectedProjectId||projects[0].id)}}
}
function renderAllProjects(){
 const cards=projects.map(p=>{
  const d=projectData[p.id]||{measurements:[],materials:[],budget:[]};
  const budgetLines=(d.budget||[]).filter(b=>b.type!=='labor');const total=budgetLines.reduce((sum,b)=>sum+num(b.quantity)*num(b.unitPrice),0);
  return '<article class="project-overview-card" data-project-search="'+esc(p.name+' '+(p.location||''))+'"><div class="project-overview-head"><div><small>PROYECTO</small><h3>'+esc(p.name)+'</h3><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="primary-button" data-action="open-project" data-project-id="'+esc(p.id)+'">Abrir proyecto</button></div><div class="project-overview-stats"><span><b>'+(d.measurements||[]).length+'</b> mediciones</span><span><b>'+(d.materials||[]).length+'</b> materiales</span><span><b>' +budgetLines.length+'</b> partidas</span><span><b>'+fmt(total)+' €</b> presupuesto</span></div></article>';
 }).join('');
 workspace.innerHTML='<div class="workspace-top"><div><p class="eyebrow">CARTERA DE OBRAS</p><h2>Todos tus proyectos</h2></div><button class="primary-button" data-action="new-project">＋ Nuevo proyecto</button></div>'+(cards?'<label class="project-search no-print">Buscar obra<input type="search" id="projectSearch" placeholder="Nombre o ubicación" autocomplete="off"></label><p class="empty-projects" id="projectSearchEmpty" hidden>No hay obras que coincidan.</p><div class="all-projects-list">'+cards+'</div>':'<div class="no-project"><h3>Aún no tienes proyectos</h3><p>Crea tu primera obra para empezar a guardar planos, mediciones, materiales y presupuestos.</p><button class="primary-button" data-action="new-project">＋ Crear proyecto</button></div>');
 refreshLegacyTrashButton();
}
workspace.addEventListener('input',event=>{
 if(event.target.id!=='projectSearch')return;
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const query=normalize(event.target.value);let matches=0;
 for(const card of $$('.project-overview-card',workspace)){card.hidden=!normalize(card.dataset.projectSearch).includes(query);if(!card.hidden)matches++}
 const empty=$('#projectSearchEmpty');if(empty)empty.hidden=matches!==0;
});
function projectSelect(){
  if(!projects.length)return '<div class="no-project"><h3>Primero crea tu proyecto</h3><p>Los planos, mediciones, materiales y presupuestos quedarán organizados dentro de cada obra.</p><button class="primary-button" data-action="new-project">＋ Crear proyecto</button></div>';
  return '<div class="project-context project-context-compact"><label for="activeProject">Obra activa</label><select id="activeProject">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>'+(currentView==='obra'?zonePicker(dataFor()):'')+'</div>';
}
function moduleTabs(){
 return '<nav class="module-tabs" aria-label="Apartados del proyecto">'+[['mediciones','Mediciones'],['materiales','Materiales'],['presupuestos','Presupuesto'],['planos','Planos']].filter(([id])=>PLANOS_ENABLED||id!=='planos').map(([id,label])=>'<button type="button" data-view="'+id+'" class="'+(currentView===id?'active':'')+'">'+label+'</button>').join('')+'</nav>';
}
function showProjectSection(view,id){return WORK_TABS.has(view)?openSection(view,id):showView(view,{projectId:id})}
function renderModule(){
  if(!hasAccount()){showAuthGate();return}
  if(project())window.LQDDPlanCheckpoint?.();
  if(!project()){if(currentView!=='proyectos')showView('proyectos',{replace:true,force:true});else renderAllProjects();return}
  const focusedWorkSection=currentView==='obra'&&activeWorkTab!=='resumen';
  if(focusedWorkSection||currentView==='mano-obra'){
   workspace.innerHTML=contextBar()+(currentView==='mano-obra'?renderLabourArea():renderWorkArea());
   updateAdvancedSystemFields();
   if(currentView==='mano-obra')updateLabourTotal();else if(activeWorkTab==='mediciones')restoreMeasurement();
   if(currentView==='obra'&&activeWorkTab==='planos')renderFiles();
   return;
  }
  let html=currentView==='obra'?projectSelect():'<div class="workspace-top"><div><h2>'+esc(MODULES[currentView][1])+'</h2></div></div>'+projectSelect();
  if(!projects.length){workspace.innerHTML=html+'<section class="module-panel"><h3>Empieza creando tu primera obra</h3><p>Después podrás guardar sus planos, mediciones, materiales y presupuestos en el mismo proyecto.</p><button class="primary-button" id="emptyCreateProject">＋ Crear proyecto</button></section>';$('#emptyCreateProject')?.addEventListener('click',()=>$('#projectDialog').showModal());return;}
  if(projects.length){
    if(!project())selectedProjectId=projects[0].id;
    const p=project();if(currentView!=='obra')html+='<div class="active-project-title"><div><small>TRABAJANDO EN</small><strong>'+esc(p.name)+'</strong><span>'+esc(p.location||'Ubicación no indicada')+'</span></div><button class="small-button danger-button" data-action="delete-project">Eliminar proyecto</button></div>';
    if(currentView==='obra')html+=renderWorkArea();
    if(currentView==='mano-obra')html+=renderLabourArea();
    if(currentView==='asistente')html+=renderAssistant();
  }
  workspace.innerHTML=html;updateAdvancedSystemFields();
  if(projects.length){
    $('#activeProject',workspace)?.addEventListener('change',e=>showView(currentView,{tab:activeWorkTab,projectId:e.target.value}));
    if(currentView==='obra'&&activeWorkTab==='planos')renderFiles();
  }
}
function renderWorkArea(){
 const d=dataFor(),budget=d.budget.filter(x=>x.type!=='labor'),total=budget.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice),0);
 const cards=[['mediciones','↔','Mediciones','Medir y dictar dimensiones'],['materiales','▤','Calculadora de materiales','Ladrillo, Pladur, cemento y más'],['mano-obra','€/h','Mano de obra','Tarifas y rendimientos'],['presupuestos','€','Presupuestos','Partidas y costes de la obra'],['control','▥','Control de obra','Gastos, jornadas, cobros y fotos'],['planos','▧','Planos','Consultar planos y estancias']];
 if(activeWorkTab==='resumen')return '<section class="work-home"><div class="work-home-heading"><h2>¿Qué necesitas hacer?</h2></div><div class="work-shortcut-grid">'+cards.map(([id,icon,label,desc])=>id==='planos'&&!PLANOS_ENABLED?'<a class="work-shortcut plan-preview-link" href="vista-3d.html"><span class="work-shortcut-icon">▧</span><strong>Planos</strong><small>Próximamente</small><b>Probar vista 3D →</b></a>':'<button type="button" class="work-shortcut" data-action="workspace-tab" data-tab="'+id+'"><span class="work-shortcut-icon">'+icon+'</span><strong>'+label+'</strong><small>'+desc+'</small><b>Abrir →</b></button>').join('')+'</div><section class="work-overview"><h3>Resumen de esta obra</h3><div class="work-overview-stats"><div><strong>'+d.measurements.length+'</strong><span>Mediciones</span></div><div><strong>'+d.materials.length+'</strong><span>Cálculos de materiales</span></div><div><strong>'+budget.length+'</strong><span>Partidas de presupuesto</span></div><div><strong>'+fmt(total)+' €</strong><span>Total de presupuesto</span></div></div></section><div class="project-summary-actions no-print"><button type="button" class="small-button danger-button" data-action="delete-project">Eliminar proyecto</button></div></section>';
 const body=activeWorkTab==='control'?renderControl(d):activeWorkTab==='planos'?renderPlans():activeWorkTab==='mediciones'?renderMeasurements():activeWorkTab==='materiales'?renderMaterials():renderBudget();
 return body;
}
// Catálogo genérico: precios de compra estimados sin IVA (23/12/2026), no tarifas de proveedor.
// Secciones, diámetros y protecciones los elige el profesional; no se dimensiona la instalación.
const INSTALL_FAMILIES={
 electricity:{wire:'Conductores y cables',conduit:'Tubos y canaletas',box:'Cajas y conexiones',mechanism:'Enchufes y mecanismos',light:'Iluminación',panel:'Cuadros y protección'},
 plumbing:{multilayer:'Multicapa',pex:'PEX / polietileno',ppr:'PPR',copper:'Cobre',drain:'Evacuación PVC',pressure:'PVC presión',fitting:'Racores y accesorios',valve:'Llaves y conexiones'},
 bathroom:{sanitary:'Sanitarios',shower:'Platos de ducha y mamparas',taps:'Grifería',bathFurniture:'Muebles, espejos y complementos',bathDrain:'Desagües sanitarios'},
 miscellaneous:{custom:'Varios / otros materiales'}
};
const INSTALL_PRODUCTS={};
function installVariants(job,family,base,label,unit,values,photo,packs=[1]){
 for(const [suffix,format,price] of values){const id=base+'-'+suffix;INSTALL_PRODUCTS[id]={id,job,family,name:label+(format?' · '+format:''),unit,price:Math.round(price*100)/100,photo,packs};}
}
const electrical=(family,base,label,unit,values,photo,packs)=>installVariants('electricity',family,base,label,unit,values,photo,packs);
const plumbing=(family,base,label,unit,values,photo,packs)=>installVariants('plumbing',family,base,label,unit,values,photo,packs);
electrical('wire','wire','Conductor flexible unipolar','m',[[15,'1,5 mm²',.25],[25,'2,5 mm²',.39],[4,'4 mm²',.65],[6,'6 mm²',.98],[10,'10 mm²',1.65],[16,'16 mm²',2.55]],0,[1,25,50,100]);
electrical('wire','cable','Cable multipolar','m',[[315,'3 × 1,5 mm²',.95],[325,'3 × 2,5 mm²',1.45],[34,'3 × 4 mm²',2.35],[36,'3 × 6 mm²',3.35],[56,'5 × 6 mm²',5.90]],1,[1,25,50,100]);
electrical('wire','data','Cable de datos','m',[[6,'Cat 6',.55],['coax','Coaxial TV',.65]],2,[1,25,50,100]);
electrical('conduit','corr','Tubo corrugado','m',[[16,'Ø 16 mm',.21],[20,'Ø 20 mm',.28],[25,'Ø 25 mm',.36],[32,'Ø 32 mm',.58],[40,'Ø 40 mm',.85]],3,[1,25,50,100]);
electrical('conduit','rigid','Tubo rígido','m',[[16,'Ø 16 mm',.75],[20,'Ø 20 mm',1],[25,'Ø 25 mm',1.35],[32,'Ø 32 mm',1.85]],4,[1,2,3]);
electrical('conduit','trunk','Canaleta blanca','m',[[16,'16 × 16 mm',1.30],[25,'25 × 16 mm',1.90],[40,'40 × 25 mm',3.30],[60,'60 × 40 mm',5.50]],5,[1,2,3]);
electrical('box','flush','Caja de mecanismo empotrada','ud',[[1,'simple',.40],[2,'doble',1.20],[3,'triple',2]],6);
electrical('box','junction','Caja de registro','ud',[[100,'100 × 100 mm',2.30],[150,'150 × 150 mm',4.80],[200,'200 × 200 mm',7.50]],7);
electrical('box','connector','Conector eléctrico','ud',[[2,'2 polos',.45],[3,'3 polos',.65],[5,'5 polos',1.15]],7);
electrical('mechanism','socket','Base de enchufe','ud',[[1,'con toma de tierra',5.50],[2,'doble',10.50],['ip','estanca',9.50],['usb','con USB',19]],8);
electrical('mechanism','switch','Mecanismo','ud',[['simple','interruptor',5],['two','conmutador',6.5],['cross','cruzamiento',9.5],['push','pulsador',6.50]],9);
electrical('mechanism','frame','Marco / embellecedor','ud',[[1,'1 elemento',1.70],[2,'2 elementos',3.20],[3,'3 elementos',5]],10);
electrical('light','led','Luminaria LED','ud',[[6,'downlight 6 W',7.50],[12,'downlight 12 W',10],[18,'downlight 18 W',13.50],[24,'plafón 24 W',19],['strip','tira 5 m',17]],11);
electrical('panel','cabinet','Cuadro eléctrico vacío','ud',[[8,'8 módulos',15],[12,'12 módulos',22],[24,'24 módulos',37],[36,'36 módulos',52]],12);
electrical('panel','mcb','Magnetotérmico bipolar','ud',[[10,'10 A',8],[16,'16 A',8.5],[20,'20 A',9],[25,'25 A',10],[32,'32 A',12],[40,'40 A',14]],13);
electrical('panel','rcd','Interruptor diferencial','ud',[[25,'25 A · 30 mA',28],[40,'40 A · 30 mA',34],[63,'63 A · 30 mA',48]],14);
electrical('panel','surge','Protector de sobretensiones','ud',[[1,'monofásico',55]],14);
plumbing('multilayer','multi','Tubo multicapa','m',[[16,'Ø 16 mm',.55],[20,'Ø 20 mm',.70],[25,'Ø 25 mm',1.20],[32,'Ø 32 mm',2.10]],15,[1,25,50,100]);
plumbing('pex','pex','Tubo PEX','m',[[16,'Ø 16 mm',.65],[20,'Ø 20 mm',.95],[25,'Ø 25 mm',1.55]],16,[1,25,50,100]);
plumbing('pex','pe','Tubo polietileno','m',[[20,'Ø 20 mm',.70],[25,'Ø 25 mm',1],[32,'Ø 32 mm',1.55]],16,[1,25,50,100]);
plumbing('ppr','ppr','Tubo PPR','m',[[20,'Ø 20 mm',.95],[25,'Ø 25 mm',1.40],[32,'Ø 32 mm',2.10],[40,'Ø 40 mm',3.10]],17,[1,3,4]);
plumbing('copper','copper','Tubo de cobre','m',[[12,'Ø 12 mm',4.50],[15,'Ø 15 mm',5.80],[18,'Ø 18 mm',7.20],[22,'Ø 22 mm',9.50],[28,'Ø 28 mm',12.50]],18,[1,3,5]);
plumbing('drain','drain','Tubo PVC de evacuación','m',[[32,'Ø 32 mm',.80],[40,'Ø 40 mm',1],[50,'Ø 50 mm',1.25],[75,'Ø 75 mm',1.70],[90,'Ø 90 mm',2],[110,'Ø 110 mm',2.30],[125,'Ø 125 mm',3.30],[160,'Ø 160 mm',5.50]],19,[1,3,4,5]);
plumbing('pressure','pvc','Tubo PVC presión','m',[[20,'Ø 20 mm',1.20],[25,'Ø 25 mm',1.65],[32,'Ø 32 mm',2.35],[40,'Ø 40 mm',3.10],[50,'Ø 50 mm',4.20],[63,'Ø 63 mm',5.80]],20,[1,3,4,5]);
for(const [size,price] of [[16,2.50],[20,3.30],[25,4.90],[32,7.50]]){
 plumbing('fitting','press'+size,'Racor multicapa','ud',[['elbow','codo Ø '+size+' mm',price],['coupler','manguito Ø '+size+' mm',price*.85],['tee','te Ø '+size+' mm',price*1.55],['thread','terminal roscado Ø '+size+' mm',price*1.2]],21);
}
for(const [size,price] of [[20,.65],[25,.85],[32,1.30],[40,2.20]]){
 plumbing('ppr','pprfit'+size,'Accesorio PPR','ud',[['elbow','codo Ø '+size+' mm',price],['coupler','manguito Ø '+size+' mm',price*.8],['tee','te Ø '+size+' mm',price*1.5]],22);
}
for(const [size,price] of [[32,1],[40,1.25],[50,1.65],[75,2.70],[90,3.50],[110,4.50],[125,6],[160,9]]){
 plumbing('drain','drainfit'+size,'Accesorio PVC evacuación','ud',[['elbow45','codo 45° Ø '+size+' mm',price],['elbow87','codo 87° Ø '+size+' mm',price*1.15],['coupler','manguito Ø '+size+' mm',price*.85],['tee','derivación Ø '+size+' mm',price*1.7]],23);
}
plumbing('fitting','copperfit','Accesorio de cobre','ud',[['elbow15','codo 15 mm',1.10],['coupler15','manguito 15 mm',.95],['tee15','te 15 mm',1.95],['elbow22','codo 22 mm',2.20],['tee22','te 22 mm',3.70]],21);
plumbing('fitting','misc','Accesorio de conexión','ud',[['clamp','abrazadera de tubo',.55],['glue','adhesivo PVC 250 ml',6],['seal','cinta PTFE',1.20],['reducer','reducción PVC',2.5]],23);
plumbing('valve','valve','Llave de paso','ud',[['angle','escuadra 1/2 × 3/8',4.5],['ball12','esfera 1/2',6.5],['ball34','esfera 3/4',9],['ball1','esfera 1 pulgada',14],['washer','toma lavadora',7.5]],24);
plumbing('valve','hose','Latiguillo flexible','ud',[[30,'30 cm',3.50],[40,'40 cm',4],[50,'50 cm',4.80]],25);
plumbing('fixture','trap','Desagüe sanitario','ud',[['basin','sifón lavabo',5.5],['sink','sifón fregadero',9],['shower','válvula plato ducha',15],['waste','válvula lavabo',8]],26);
plumbing('fixture','tap','Grifería monomando','ud',[['basin','lavabo',32],['sink','fregadero',45],['shower','ducha',55],['bath','bañera',65]],27);
plumbing('fixture','wc','Inodoro','ud',[['complete','completo con cisterna',115],['wall','suspendido',145],['mechanism','mecanismo de cisterna',18]],28);
plumbing('fixture','basin','Lavabo / bidé','ud',[['basin','lavabo cerámico',45],['bidet','bidé cerámico',80],['sink','fregadero de acero',65]],29);
plumbing('fixture','basin','Plato de ducha','ud',[['tray','',155]],null);
plumbing('fixture','basin','Mampara','ud',[['screen','',180]],null);
Object.assign(INSTALL_PRODUCTS['basin-tray'],{dimensions:[120,80],showerPhoto:0});
Object.assign(INSTALL_PRODUCTS['basin-screen'],{dimensions:[120,195],showerPhoto:1});
// Los sanitarios son un catálogo independiente. Los IDs no cambian: las listas mixtas
// de fontanería guardadas en v209 siguen siendo legibles, editables y presupuestables.
for(const p of Object.values(INSTALL_PRODUCTS).filter(p=>p.family==='fixture')){
 p.job='bathroom';p.legacyPlumbing=true;
 p.family=p.showerPhoto!=null?'shower':p.id.startsWith('tap-')?'taps':p.id.startsWith('trap-')?'bathDrain':'sanitary';
}
const bath=(family,base,label,values,photo=null)=>installVariants('bathroom',family,base,label,'ud',values,photo);
bath('bathFurniture','mirror','Espejo',[['simple','',40],['light','con iluminación',85]]);
bath('bathFurniture','vanity','Mueble de lavabo',[['base','',130],['column','columna / auxiliar',95],['cabinet','armario',70]]);
bath('bathFurniture','bathacc','Accesorio de baño',[['towel','toallero',18],['paper','portarrollos',12],['hooks','percha',8],['shelf','estante',20],['soap','jabonera',10],['seat','asiento de inodoro',22]]);
bath('sanitary','bath','Bañera',[['standard','',180]]);
for(const [id,unit,label] of [['ud','ud','Por unidad'],['m','m','Por metro lineal'],['area','m²','Por metro cuadrado'],['volume','m³','Por metro cúbico'],['kg','kg','Por kilo'],['l','l','Por litro'],['pack','paquete','Por paquete']]){
 installVariants('miscellaneous','custom','misc-custom','Otro material',unit,[[id,label,0]],null);
 INSTALL_PRODUCTS['misc-custom-'+id].freeEntry=true;
}
for(const id of ['data-coax','connector-2','connector-3','connector-5','frame-1','frame-2','frame-3','led-strip','surge-1','misc-clamp','misc-glue','misc-seal','wc-mechanism','basin-sink'])INSTALL_PRODUCTS[id].photo=null;
// Precios de venta de mano de obra, sin materiales, desplazamiento ni IVA. Estimados
// a partir de 35 €/h fontanería y 45 €/h electricidad y tiempos orientativos; no son presupuestos cerrados.
const INSTALL_LABOUR=[
 ['el-tube','Electricidad · Colocación de tubo/canaleta','ml',5],
 ['el-wire','Electricidad · Tendido de conductor','ml',1.8],
 ['el-light-point','Electricidad · Punto de luz','ud',40],
 ['el-socket','Electricidad · Punto de enchufe','ud',40],
 ['el-switch','Electricidad · Punto de interruptor/conmutador','ud',35],
 ['el-mechanism','Electricidad · Sustituir mecanismo existente','ud',22],
 ['el-lamp','Electricidad · Montar luminaria','ud',30],
 ['el-box','Electricidad · Montar caja de mecanismo o registro','ud',20],
 ['el-board','Electricidad · Montar cuadro eléctrico','ud',160],
 ['el-protection','Electricidad · Sustituir protección','ud',45],
 ['el-data','Electricidad · Punto TV/datos','ud',40],
 ['el-test','Electricidad · Comprobaciones de instalación','ud',65],
 ['pl-pipe','Fontanería · Colocación de tubería de agua','ml',10],
 ['pl-drain','Fontanería · Colocación de tubería de desagüe','ml',12],
 ['pl-water-point','Fontanería · Punto de agua','ud',70],
 ['pl-drain-point','Fontanería · Punto de desagüe','ud',55],
 ['pl-tap','Fontanería · Montar grifo en toma existente','ud',60],
 ['pl-basin','Mobiliario de baño · Montar lavabo','ud',70],
 ['pl-wc','Mobiliario de baño · Montar inodoro','ud',85],
 ['pl-bidet','Mobiliario de baño · Montar bidé','ud',60],
 ['pl-tray','Mobiliario de baño · Montar plato de ducha (sin albañilería)','ud',140],
 ['pl-screen','Mobiliario de baño · Montar mampara','ud',90],
 ['pl-valve','Fontanería · Montar llave de paso','ud',35],
 ['pl-cistern','Mobiliario de baño · Cambiar mecanismo de cisterna','ud',45],
 ['pl-trap','Mobiliario de baño · Montar sifón','ud',30],
 ['pl-appliance','Fontanería · Toma de lavadora/lavavajillas','ud',50],
 ['pl-sink','Mobiliario de baño · Montar fregadero','ud',75],
 ['pl-stack','Fontanería · Colocación de bajante','ml',18],
 ['pl-test','Fontanería · Prueba de estanqueidad','ud',55],
 ['pl-mirror','Mobiliario de baño · Colocar espejo','ud',35],
 ['pl-furniture','Mobiliario de baño · Montar mueble de baño','ud',75],
 ['pl-accessory','Mobiliario de baño · Colocar accesorio','ud',20],
 ['pl-seat','Mobiliario de baño · Colocar asiento de inodoro','ud',20],
 ['pl-bath','Mobiliario de baño · Montar bañera (sin albañilería)','ud',140]
];
const installationJob=job=>Object.hasOwn(INSTALL_FAMILIES,job);
function installationProducts(job,family){return Object.values(INSTALL_PRODUCTS).filter(p=>p.job===job&&(!family||p.family===family))}
function installationLegacyBathroom(s){return s.job==='plumbing'&&Array.isArray(s.installRows)&&s.installRows.some(r=>INSTALL_PRODUCTS[r.product]?.legacyPlumbing)}
function installationFamilies(s){return installationLegacyBathroom(s)?{...INSTALL_FAMILIES.plumbing,...INSTALL_FAMILIES.bathroom}:INSTALL_FAMILIES[s.job]}
function installationStateProducts(s,family){return Object.values(INSTALL_PRODUCTS).filter(p=>(p.job===s.job||installationLegacyBathroom(s)&&p.legacyPlumbing)&&(!family||p.family===family))}
function installationAllowed(s,p){return p&& (p.job===s.job||s.job==='plumbing'&&p.legacyPlumbing)}

function installationMeasurementUnit(m){return ['m','ml'].includes(m?.unit)?'m':m?.unit==='ud'?'ud':null}
function installationJobFor(name){
 const n=String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return /electric|enchufe|interruptor|punto de luz|cable|corrugado|luminaria|cuadro de luz/.test(n)?'electricity':/plato de ducha|mampara|mueble de bano|espejo|inodoro|lavabo|bide|sanitario|griferia|grifo|banera/.test(n)?'bathroom':/fontaner|tuberia|desag[uü]e|toma de agua|punto de agua|bajante|multicapa|sifon|fregadero/.test(n)?'plumbing':null;
}

function installationProductForRecord(x){
 return INSTALL_PRODUCTS[x.installProductId]||(String(x.ref||'').startsWith('install-')?Object.values(INSTALL_PRODUCTS).find(p=>String(x.ref).startsWith('install-'+p.id+'-')):null);
}
function installationTask(p){
 const id=p.id,f=p.family;
 // [category, countable]: fittings and spare components guide selection but do not count as another installation.
 if(p.job==='electricity'){
  if(f==='wire')return id.startsWith('data-')?['el-data',false]:['el-wire',true];
  if(f==='conduit')return ['el-tube',true];
  if(f==='box')return ['el-box',!id.startsWith('connector-')];
  if(f==='mechanism')return id.startsWith('socket-')?['el-socket',true]:id.startsWith('switch-')?['el-switch',true]:['el-mechanism',false];
  if(f==='light')return ['el-lamp',true];
  if(f==='panel')return id.startsWith('cabinet-')?['el-board',true]:['el-protection',true];
 }else if(p.job==='plumbing'){
  if(['multilayer','pex','ppr','copper','pressure'].includes(f))return ['pl-pipe',p.unit==='m'];
  if(f==='drain')return ['pl-drain',p.unit==='m'];
  if(f==='fitting')return ['pl-pipe',false];
  if(f==='valve')return id.startsWith('hose-')?['pl-tap',false]:id==='valve-washer'?['pl-appliance',true]:['pl-valve',true];
 }else if(p.job==='bathroom'){
   if(id.startsWith('trap-'))return id==='trap-shower'?['pl-drain-point',false]:['pl-trap',id==='trap-basin'||id==='trap-sink'];
   if(id.startsWith('tap-'))return ['pl-tap',true];
   if(id.startsWith('wc-'))return [id==='wc-mechanism'?'pl-cistern':'pl-wc',true];
   if(id.startsWith('mirror-'))return ['pl-mirror',true];
   if(id.startsWith('vanity-'))return ['pl-furniture',true];
   if(id.startsWith('bathacc-'))return [id==='bathacc-seat'?'pl-seat':'pl-accessory',true];
   if(id.startsWith('bath-'))return ['pl-bath',true];
   return [({'basin-basin':'pl-basin','basin-bidet':'pl-bidet','basin-sink':'pl-sink','basin-tray':'pl-tray','basin-screen':'pl-screen'})[id],true];
 }
 return null;
}
function installationLabourSuggestions(d){
 const out=new Map();
 for(const x of zoneRecords(d,d.materials||[])){
  const p=installationProductForRecord(x),task=p&&installationTask(p);if(!task?.[0])continue;
  const [category,countable]=task,service=INSTALL_LABOUR.find(r=>r[0]===category);if(!service)continue;
  const zone=zoneFor(d,x),key=category+'|'+zone;
  const row=out.get(key)||{category,zone,label:service[1],unit:service[2],rate:service[3],quantity:0,materials:[],review:false,accessories:false};
  const needReview=materialNeedsReview(d,x);row.review||=needReview;row.accessories||=!countable;
  // v209 records store the required, unrounded quantity divided by the purchase format.
  // Never count purchased excess, waste or accessory pieces as installation length.
  const legacyPack=Number(String(x.ref||'').slice(('install-'+p.id+'-').length).split('-')[0]);
  const pack=p.packs.includes(Number(x.installPack))?Number(x.installPack):p.packs.includes(legacyPack)?legacyPack:1;
  const net=x.installNet!=null?Number(x.installNet):Number(x.quantity)*pack;
  if(countable&&!needReview&&Number.isFinite(net)&&net>0)row.quantity+=net;
  row.materials.push(x.name||p.name);out.set(key,row);
 }
 return [...out.values()].map(row=>({...row,quantity:row.review?'':row.quantity>0?Number(row.quantity.toFixed(3)):'',existing:(d.budget||[]).filter(x=>x.type==='labor'&&x.category===row.category&&zoneFor(d,x)===row.zone).length}));
}
function installationLabourCards(d){
 const suggestions=installationLabourSuggestions(d);if(!suggestions.length)return '';
 const groups=['Electricidad','Fontanería','Mobiliario de baño'];
 return '<details class="labour-install-suggestions" open><summary>Trabajos de los materiales de esta obra</summary><p class="field-help">Selecciona un trabajo para revisar su cantidad y tarifa. No se guarda ningún trabajo automáticamente. Los accesorios y las tareas incluidas en otra partida no deben cobrarse dos veces.</p>'+groups.map(label=>{
  const rows=suggestions.filter(x=>x.label.startsWith(label+' · '));if(!rows.length)return '';
  return '<h4>'+label+'</h4>'+rows.map(x=>'<div class="labour-install-card"><button type="button" class="small-button labour-install-choice" data-action="select-installation-labour" data-id="'+esc(x.category)+'" data-zone="'+esc(x.zone)+'"><span><strong>'+esc(x.label.split(' · ')[1])+'</strong><small>'+(!activeZone(d)?esc(x.zone)+' · ':'')+(x.review?'Revisar medición':x.quantity?fmt(x.quantity,3)+' '+esc(x.unit)+' estimados':'Indica cantidad')+(x.existing?' · '+x.existing+' guardado(s)':'')+'</small></span><b>'+fmt(x.rate)+' €/'+esc(x.unit)+'</b></button><details><summary>Materiales relacionados</summary><ul>'+[...new Set(x.materials)].map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>'+(x.accessories?'<small>Los accesorios no suman unidades de ejecución.</small>':'')+'</details></div>').join('');
 }).join('')+'</details>';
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
 ['fontanero','Fontanería','h'],['electricista','Electricidad','h'],['otro','Otro trabajo','m²'],...INSTALL_LABOUR.map(([key,label,unit])=>[key,label,unit])
];
const LABOUR_RATES={...Object.fromEntries(INSTALL_LABOUR.map(([key,,,rate])=>[key,rate])),fontanero:25,electricista:30,alicatado:25,solado:25,rodapie:7,tabique:22,bloque:20,enfoscado:12,yeso:10,pladur:20,pintura:5,demolicion:12,rozas:8,hormigon:18,impermeabilizacion:10,otro:20};
function labourOptions(value){
 const option=([key,label])=>'<option value="'+key+'" '+(value===key?'selected':'')+'>'+esc(label)+'</option>';
 return LABOUR_CATEGORIES.filter(c=>!c[0].startsWith('el-')&&!c[0].startsWith('pl-')).map(option).join('')+
  '<optgroup label="Electricidad">'+INSTALL_LABOUR.filter(c=>c[0].startsWith('el-')).map(option).join('')+'</optgroup>'+
  '<optgroup label="Fontanería">'+INSTALL_LABOUR.filter(c=>c[1].startsWith('Fontanería ·')).map(option).join('')+'</optgroup>'+
  '<optgroup label="Mobiliario de baño">'+INSTALL_LABOUR.filter(c=>c[1].startsWith('Mobiliario de baño ·')).map(option).join('')+'</optgroup>';
}
function labourUnitPrice(item){return Number(item.unitPrice)||0}
// La tarifa de venta nunca es por sí sola un coste de personal.
function parseLabourCost(value){const raw=String(value??'').trim();if(!raw)return null;const n=Number(raw.replace(',','.'));return Number.isFinite(n)&&n>=0&&n<=1e10?n:null}
// El precio de venta por unidad no interviene en la previsión de personal por jornada.
function dailyLabourCost(days,rate){
 const costDays=parseLabourCost(days),costDailyRate=parseLabourCost(rate);
 if(costDays===null||costDailyRate===null||!Number.isInteger(costDays)||costDays*costDailyRate>1e10||(!costDays&&costDailyRate))return null;
 return {costDays,costDailyRate};
}
function labourCostConfirmed(job){return job.costBasis==='day'?!!dailyLabourCost(job.costDays,job.costDailyRate):parseLabourCost(job.costUnitPrice)!==null}
function labourCostAmount(job){
 if(job.costBasis==='day'){const plan=dailyLabourCost(job.costDays,job.costDailyRate);return plan?cents(plan.costDays*plan.costDailyRate):0}
 // Mantener los importes anteriores sin reinterpretar euros por unidad como euros por día.
 return cents(Math.max(0,num(job.quantity))*(parseLabourCost(job.costUnitPrice)??0));
}
function dailyPlanFields(job){
 if(job.costBasis==='day')return {days:job.costDays??'',rate:job.costDailyRate??'',legacy:''};
 const previous=labourCostAmount(job);
 return {days:previous?'':0,rate:previous?'':0,legacy:previous?'Previsión anterior: '+fmt(previous)+' €. Se conserva hasta que registres el coste por jornadas.':''};
}
function readLabourForm(form,d,editingId=null){
 if(!form||!d||!form.reportValidity())return null;
 const field=name=>String(form.elements.namedItem(name)?.value??'').trim();
 const quantity=Number(field('quantity').replace(',','.')),unitPrice=Number(field('unitPrice').replace(',','.')),unit=field('unit');
 const prior=editingId?d.budget.find(x=>x.type==='labor'&&x.id===editingId):null;
 let personnel;
 if(form.elements.namedItem('costDays')?.value!==undefined){
  const days=field('costDays'),rate=field('costDailyRate');
  const plan=dailyLabourCost(days,rate);
  if(!days&&!rate&&prior&&prior.costBasis!=='day')personnel={costUnitPrice:prior.costUnitPrice??null};
  else if(plan)personnel={costBasis:'day',...plan,costUnitPrice:null};
  else{alert('Indica las jornadas previstas (días completos) y el coste diario del equipo, o 0 y 0 si no hay personal contratado.');return null}
 }else{
  // Compatibilidad con formularios antiguos; los nuevos siempre usan jornadas.
  const raw=field('costUnitPrice'),costUnitPrice=raw?parseLabourCost(raw):0;
  if(costUnitPrice===null){alert('Indica un coste de personal válido.');return null}
  personnel={costUnitPrice};
 }
 if(!field('quantity')||!field('unitPrice')||!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(unitPrice)||unitPrice<0||!['m²','ml','m³','ud','h','jornada'].includes(unit)){alert('Indica una cantidad válida y el precio por unidad.');return null}
 const category=LABOUR_CATEGORIES.find(x=>x[0]===field('category')),measurement=d.measurements?.find(m=>m.id===field('measurementId'));
 if(measurement&&needsPlanReview(measurement)){alert('Actualiza primero la medición desde el plano de origen.');return null}
 if(measurement&&(measurement.unit!==unit||Math.abs(measurement.result-quantity)>.001)&&!confirm('La cantidad o unidad no coincide con la medición seleccionada. ¿Quieres continuar con los valores que has introducido?'))return null;
 return {zone:entryZone(d,{name:field('name'),measurementId:measurement?.id},prior),linkConfirmation:prior?.measurementId===measurement?.id&&prior?.category===category?.[0]?prior?.linkConfirmation||null:null,name:field('name')||category?.[1]||'Trabajo de mano de obra',category:category?.[0]||'otro',categoryLabel:category?.[1]||'Otro trabajo',unit,quantity,unitPrice,...personnel,measurementId:measurement?.id||null,measurementName:measurement?.name||'',editingId};
}
function labourSaleLine(d,job){
 return d.budget.find(x=>x.type!=='labor'&&x.source==='labour'&&x.sourceId===job.id);
}
function labourMeasurementState(d,id){
 const jobs=id?d.budget.filter(x=>x.type==='labor'&&x.measurementId===id):[];
 const m=d.measurements.find(x=>x.id===id),review=jobs.filter(job=>labourLinkIssue(job,m)).length;
 const sent=jobs.filter(job=>labourSaleLine(d,job)).length,pending=jobs.length-sent;
 return {sent,pending,review,label:review?'⚠ Revisar vinculación':sent&&pending?'✓ '+sent+' en presupuesto · '+pending+' guardado(s)':sent?'✓ En presupuesto':pending?'✓ Guardado':''};
}
function labourOption(d,m,selected){
 const status=labourMeasurementState(d,m.id);
 return '<option value="'+esc(m.id)+'" '+(selected===m.id?'selected ':'')+(status.review?'class="labour-review-option" ':status.label?'class="labour-done-option" ':'')+'>'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+(status.label?' · '+esc(status.label):'')+'</option>';
}
function labourMeasurementOptions(d,measurements,selected){
 const pending=measurements.filter(m=>!labourMeasurementState(d,m.id).label),done=measurements.filter(m=>labourMeasurementState(d,m.id).label);
 return (pending.length?'<optgroup label="Pendientes">'+pending.map(m=>labourOption(d,m,selected)).join('')+'</optgroup>':'')+(done.length?'<optgroup label="Ya añadidas">'+done.map(m=>labourOption(d,m,selected)).join('')+'</optgroup>':'');
}
function selectLabourMeasurement(form,d,m){
 if(!form||!m)return;
 const field=name=>form.elements.namedItem(name);
 field('quantity').value=m.result;field('unit').value=m.unit;
 if(!labourEditingId){
  field('name').value=m.name;
  const category=explicitLabourCategory(m.name)||'otro';
  if(category!==field('category').value){field('category').value=category;field('unitPrice').value=LABOUR_RATES[category]||20}
 }
}
function updateLabourMeasurementStatus(form,d){
 const status=$('#labourMeasurementStatus');if(!status||!form||!d)return;
 const id=form.elements.namedItem('measurementId')?.value,state=labourMeasurementState(d,id),m=d.measurements.find(x=>x.id===id);
 const prior=d.budget.find(x=>x.type==='labor'&&x.id===labourEditingId);
 const issue=labourLinkIssue({category:form.elements.namedItem('category')?.value,name:form.elements.namedItem('name')?.value,linkConfirmation:prior?.linkConfirmation},m);
 status.classList.toggle('labour-link-warning',!!issue||!!state.review);status.hidden=!state.label&&!issue;status.textContent=[state.label,issue?'⚠ '+issue.message:''].filter(Boolean).join(' · ');
}
function sameLabourDescription(a,b){
 const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
 return key(a)===key(b);
}
function labourBudgetLink(d,job,send){
 // The job holds a sale tariff and an independent optional personnel cost; the quote line only holds its sale entry.
 let line=labourSaleLine(d,job);
 if(!line&&send){line={id:uid(),source:'labour',sourceId:job.id};d.budget.push(line)}
 if(line)Object.assign(line,{zone:zoneFor(d,job),name:job.name,unit:job.unit,quantity:job.quantity,unitPrice:job.unitPrice,measurementId:job.measurementId||null});
 job.sentToBudget=!!line;
 return line;
}
function storeLabourJob(d,draft,send=false){
 const {editingId,...values}=draft;
 let job=editingId?d.budget.find(x=>x.type==='labor'&&x.id===editingId):null;
 if(editingId&&!job)return null;
 if(!job){job={id:uid(),type:'labor',createdAt:new Date().toISOString(),sentToBudget:false};d.budget.push(job)}
 Object.assign(job,values,{zone:values.zone||entryZone(d,values,editingId?job:null),updatedAt:new Date().toISOString()});
 labourBudgetLink(d,job,send);
 return job;
}
function saveLabourForm(d,draft,send){
 if(!d||!draft)return false;
 if(!draft.editingId&&draft.measurementId){
  const matches=d.budget.filter(x=>x.type==='labor'&&x.measurementId===draft.measurementId&&x.category===draft.category);
  const existing=matches.find(x=>sameLabourDescription(x.name,draft.name));
  if(existing){if(!confirm('Este trabajo ya está guardado. ¿Actualizarlo en lugar de duplicarlo?'))return false;draft={...draft,editingId:existing.id};}
  else if(matches.length&&!confirm('Ya hay un trabajo de este tipo para esta medición. ¿Añadir un trabajo distinto?'))return false;
 }
 if(!confirmLabourLink(d,draft))return false;
 const previous=d.budget;d.budget=previous.map(x=>({...x}));
 const job=storeLabourJob(d,draft,send);
 if(!job){d.budget=previous;alert('El trabajo que intentas editar ya no existe.');return false}
 if(!persistData()){d.budget=previous;return false}
 labourNextDefaults={category:job.category,unit:job.unit,unitPrice:job.unitPrice};
 labourNotice='✓ '+(labourSaleLine(d,job)?'En presupuesto':'Guardado, pendiente de enviar')+' · '+job.name+' · '+fmt(job.quantity*job.unitPrice)+' €';
 laborDraft=null;labourEditingId=null;
 renderModule();return true;
}
function labourResultHtml(draft){
 return draft?'<section class="labour-result-card"><div class="panel-heading"><div><p class="eyebrow">RESULTADO PROVISIONAL</p><h3>'+esc(draft.name)+'</h3><p>'+fmt(draft.quantity)+' '+esc(draft.unit)+' × '+fmt(draft.unitPrice)+' €/'+esc(draft.unit)+'</p></div><strong class="budget-total">'+fmt(draft.quantity*draft.unitPrice)+' €</strong></div><p class="field-help">Importe a cobrar: '+fmt(draft.quantity*draft.unitPrice)+' € · Coste de personal contratado: '+fmt(labourCostAmount(draft))+' €</p><p class="field-help">'+(draft.measurementName?'Medición vinculada: '+esc(draft.measurementName):'Cantidad introducida manualmente')+'</p><div class="form-actions"><button type="button" class="primary-button" data-action="save-labour-draft">Guardar solo cálculo</button><button type="button" class="small-button" data-action="clear-labour-draft">Borrar cálculo</button></div></section>':'';
}
function renderLabourArea(){
 const d=dataFor(),measurements=zoneRecords(d,d.measurements||[]),saved=zoneRecords(d,(d.budget||[]).filter(x=>x.type==='labor')),editing=saved.find(x=>x.id===labourEditingId)||null;
 const entry=laborDraft||editing||labourNextDefaults||{},categoryValue=entry.category||'alicatado',unitValue=entry.unit||'m²',defaultRate=LABOUR_RATES[categoryValue]||20;
 const pending=saved.filter(job=>!labourSaleLine(d,job));
 const rows=saved.map(x=>{
  const id=esc(x.id),sent=!!labourSaleLine(d,x),issue=labourLinkIssue(x,d.measurements.find(m=>m.id===x.measurementId));
  return '<details class="labour-saved-card"><summary><span class="labour-saved-name"><strong>'+esc(x.name)+'</strong>'+(!activeZone(d)?'<small>'+esc(zoneFor(d,x))+'</small>':'')+'<small>'+fmt(x.quantity)+' '+esc(x.unit)+' × '+fmt(x.unitPrice)+' €/'+esc(x.unit)+'</small><small class="'+(issue?'labour-pending':sent?'labour-sent':'labour-pending')+'">'+(issue?'⚠ Revisar vinculación':sent?'✓ En presupuesto':'✓ Guardado · pendiente de enviar')+'</small></span><strong class="labour-saved-amount">'+fmt(x.quantity*x.unitPrice)+' €</strong></summary><div class="labour-saved-actions">'+(sent?'':'<button type="button" class="table-action" data-action="send-labour-budget" data-id="'+id+'">Enviar a presupuesto</button>')+'<button type="button" class="table-action" data-action="edit-labour" data-id="'+id+'">Editar</button><button type="button" class="table-action" data-action="copy-labour" data-id="'+id+'">Guardar en proyecto</button><button type="button" class="table-action danger-text" data-action="delete-labour" data-id="'+id+'">Borrar</button></div></details>';
 }).join('');
 const selectedStatus=labourMeasurementState(d,entry.measurementId);
 const draft=labourResultHtml(laborDraft),daily=dailyPlanFields(entry);
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Calculadora de mano de obra</h3><p>Calcula el precio de ejecución por m², metro lineal, m³ o unidad. No se añade al presupuesto hasta que tú lo decidas.</p></div></div>'+installationLabourCards(d)+'<form id="labourForm" '+(activeZone(d)||editing?'':'inert')+' class="data-form"><div class="form-grid"><label>Tipo de trabajo<select name="category">'+labourOptions(categoryValue)+'</select></label><label>Unidad<select name="unit"><option value="m²" '+(unitValue==='m²'?'selected':'')+'>m² · Metro cuadrado</option><option value="ml" '+(unitValue==='ml'?'selected':'')+'>ml · Metro lineal</option><option value="m³" '+(unitValue==='m³'?'selected':'')+'>m³ · Metro cúbico</option><option value="ud" '+(unitValue==='ud'?'selected':'')+'>ud · Unidad</option><option value="h" '+(unitValue==='h'?'selected':'')+'>h · Hora</option><option value="jornada" '+(unitValue==='jornada'?'selected':'')+'>jornada · Jornada</option></select></label></div><label>Descripción del trabajo<input name="name" maxlength="140" value="'+esc(entry.name||'')+'" placeholder="Ej. Alicatado baño con porcelánico"></label><label>Medición de esta obra (opcional)<select name="measurementId"><option value="">Sin vincular · introducir cantidad</option>'+labourMeasurementOptions(d,measurements,entry.measurementId)+'</select><small id="labourMeasurementStatus" class="labour-measurement-status'+(selectedStatus.review?' labour-link-warning':'')+'" '+(selectedStatus.label?'':'hidden')+'>'+esc(selectedStatus.label)+'</small></label><div class="form-grid"><label>Cantidad<input name="quantity" type="number" min="0.001" step="0.001" value="'+(entry.quantity!=null?esc(entry.quantity):'')+'" placeholder="45" required></label><label>Precio que cobras por unidad (€)<input name="unitPrice" type="number" min="0" step="0.01" value="'+(entry.unitPrice!=null?esc(entry.unitPrice):defaultRate)+'" placeholder="'+defaultRate+'" required></label></div><div class="form-grid"><label>Jornadas previstas<input name="costDays" type="number" min="0" max="10000000000" step="1" value="'+esc(daily.days)+'" inputmode="numeric"></label><label>Coste diario del equipo (€)<input name="costDailyRate" type="number" min="0" max="10000000000" step="0.01" value="'+esc(daily.rate)+'" inputmode="decimal"></label></div><p class="field-help">Coste interno del personal contratado: días × coste total del equipo por día. Si haces tú el trabajo, deja 0 en ambos campos. '+esc(daily.legacy)+'</p><div class="live-total" id="labourLiveTotal">Importe a cobrar: 0,00 € · Coste de personal: 0,00 €</div><div class="labour-primary-actions"><button type="button" class="primary-button" data-action="calculate-labour">Calcular</button><button type="button" class="small-button labour-send-button" data-action="send-labour-direct">Enviar a presupuesto</button><button type="button" class="small-button labour-go-button" data-action="go-labour-budget">Ir a presupuesto</button></div><p id="labourNotice" class="labour-notice" role="status" aria-live="polite" '+(labourNotice?'':'hidden')+'>'+esc(labourNotice)+'</p><p class="field-help">Tarifas editables de ejecución. Referencia de <a href="https://www.cronoshare.com/cuanto-cuesta/reformar-bano/malaga" target="_blank" rel="noopener">Cronoshare Málaga</a> (21/12/2026) para alicatado y solado 25–40 €/m², fontanería 25–45 €/h y electricidad 30–60 €/h. Las especialidades por trabajo son estimaciones editables basadas en tiempos orientativos y 35 €/h de fontanería o 45 €/h de electricidad (23/12/2026). No incluyen material, IVA, desplazamientos ni obra auxiliar. No sumes tareas parciales ya incluidas en un punto completo. Resto de tarifas estimadas. Confirma la base sin IVA. En Málaga y Andalucía puede variar según obra, formato, preparación y dificultad. Puedes modificarla libremente.</p><p class="formula-note">Importe a cobrar = cantidad × tarifa de venta. Coste de personal = jornadas previstas × coste diario del equipo. Las tarifas son editables y deben revisarse según soporte, formato, preparación, altura, dificultad y condiciones de la obra.</p></form></section><div id="labourResultSlot">'+draft+'</div><section class="module-panel"><div class="panel-heading"><div><h3>Trabajos de mano de obra guardados</h3><p>'+saved.length+' cálculos guardados en esta obra</p></div></div>'+(rows?'<div class="labour-saved-list">'+rows+'</div>'+(pending.length?'<button type="button" class="small-button labour-send-pending" data-action="send-labour-pending">Enviar '+pending.length+' pendiente(s) a presupuesto</button>':''):'<p class="empty-projects">Todavía no has guardado trabajos de mano de obra.</p>')+'</section>';
}
function explicitLabourCategory(raw){
 const text=String(raw||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const installationRules=[
  [/espejo/,'pl-mirror'],[/mueble de bano|mueble de lavabo/,'pl-furniture'],[/asiento de inodoro/,'pl-seat'],[/montar banera/,'pl-bath'],[/colocar accesorio|toallero|portarrollos/,'pl-accessory'],
  [/punto de luz/,'el-light-point'],[/punto de enchufe|instalar enchufe/,'el-socket'],[/punto de interruptor|punto de conmutador/,'el-switch'],[/tendido de (cable|conductor)/,'el-wire'],[/cuadro electrico/,'el-board'],[/punto (de )?(tv|datos)/,'el-data'],
  [/punto de agua|toma de agua/,'pl-water-point'],[/punto de desag[uü]e/,'pl-drain-point'],[/tuberia de desag[uü]e/,'pl-drain'],[/tuberia de agua/,'pl-pipe'],[/montar grifo|cambiar grifo/,'pl-tap'],[/montar lavabo|instalar lavabo/,'pl-basin'],[/montar inodoro|instalar inodoro/,'pl-wc'],[/montar bide/,'pl-bidet'],[/plato de ducha/,'pl-tray'],[/mampara/,'pl-screen'],[/montar llave de paso/,'pl-valve'],[/mecanismo de cisterna/,'pl-cistern'],[/montar sifon/,'pl-trap'],[/toma de (lavadora|lavavajillas)/,'pl-appliance'],[/montar fregadero/,'pl-sink'],[/colocacion de bajante/,'pl-stack']];
 const specific=installationRules.find(([rx])=>rx.test(text))?.[1];if(specific)return specific;
 const rules=[[/demol|picad/,'demolicion'],[/roza|canaleta/,'rozas'],[/impermeab/,'impermeabilizacion'],[/fontaner/,'fontanero'],[/electric/,'electricista'],[/alicat|azulejo|revestimiento ceram/,'alicatado'],[/rodapie/,'rodapie'],[/solado|soleria|paviment/,'solado'],[/pintur/,'pintura'],[/enfosc|revoco/,'enfoscado'],[/pladur|carton yeso|yeso laminado/,'pladur'],[/guarnecido|enlucido|yeso/,'yeso'],[/bloque/,'bloque'],[/ladrillo/,'tabique'],[/hormigon|solera/,'hormigon']];
 return rules.find(([rx])=>rx.test(text))?.[1];
}
function labourCategory(raw){return explicitLabourCategory(raw)||(/tabique|pared|muro/i.test(String(raw||''))?'tabique':undefined)}
function labourCategoryLabel(key){return LABOUR_CATEGORIES.find(c=>c[0]===key)?.[1]||'Otro trabajo'}
function labourLinkIssue(job,m){
 if(!job||!m)return null;
 const expected=explicitLabourCategory(m.name),description=explicitLabourCategory(job.name),selected=job.category&&job.category!=='otro'?job.category:description;
 const actual=selected&&selected!==expected?selected:description&&description!==expected?description:null;
 if(!expected||!actual)return null;
 const key=JSON.stringify([m.id,expected,actual,selected,description]);
 if(job.linkConfirmation===key)return null;
 return {key,expected,actual,message:'«'+m.name+'» parece corresponder a '+labourCategoryLabel(expected)+', pero el trabajo es '+labourCategoryLabel(actual)+'.'};
}
function confirmLabourLink(d,draft){
 const m=d.measurements.find(x=>x.id===draft.measurementId),issue=labourLinkIssue(draft,m);
 if(!issue)return true;
 if(!confirm(issue.message+' ¿Es intencionado utilizar esta medición para este trabajo distinto? Si no, cambia la medición o el tipo de trabajo.'))return false;
 draft.linkConfirmation=issue.key;return true;
}
function speechMeasurementMatch(raw,measurements){
 const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const text=' '+normalize(raw)+' ',matches=measurements.map(m=>({m,name:normalize(m.name)})).filter(x=>x.name&&text.includes(' '+x.name+' ')).sort((a,b)=>b.name.length-a.name.length);
 if(!matches.length||matches[1]?.name.length===matches[0].name.length)return null;
 return matches[0].m;
}
function clearLabourPreview(){laborDraft=null;labourNotice='';const slot=$('#labourResultSlot'),notice=$('#labourNotice');if(slot)slot.innerHTML='';if(notice){notice.hidden=true;notice.textContent=''}}
function updateLabourTotal(){
 const f=$('#labourForm');if(!f)return;
 const q=num(f.elements.namedItem('quantity').value),p=num(f.elements.namedItem('unitPrice').value),o=$('#labourLiveTotal');
 const days=f.elements.namedItem('costDays')?.value,rate=f.elements.namedItem('costDailyRate')?.value,plan=dailyLabourCost(days,rate),prior=dataFor()?.budget.find(x=>x.id===labourEditingId&&x.type==='labor');
 const cost=plan?plan.costDays*plan.costDailyRate:days===undefined?q*(parseLabourCost(f.elements.namedItem('costUnitPrice')?.value)??0):!days&&!rate&&prior?labourCostAmount(prior):null;
 if(o)o.textContent='Importe a cobrar: '+fmt(q*p)+' € · Coste de personal: '+(cost===null?'Completa las jornadas y el coste diario':fmt(cost)+' €');
 updateLabourMeasurementStatus(f,dataFor());
}
function renderPlans(){
 return '<section class="module-panel plan-workspace"><div class="panel-heading"><div><h3>Planos y documentos</h3><p>Visualiza el documento completo, corrige su geometría y revisa las mediciones.</p></div><span class="beta-tag">PDF · JPG · PNG · DXF</span></div><label class="upload-button" for="projectFiles">＋ Subir planos o fotografías</label><input id="projectFiles" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple hidden><label class="upload-button dxf-upload" for="projectDxfFile">＋ Importar DXF (AutoCAD)</label><input id="projectDxfFile" type="file" accept=".dxf,application/dxf,application/x-dxf" hidden><section id="dxfImportPanel" class="dxf-import-panel" hidden></section><p class="field-help">PDF e imágenes: máximo 20 MB por archivo. Los originales se guardan de forma privada en tu cuenta cuando hay conexión; sin conexión, quedan pendientes en este dispositivo.</p><section class="pc-saved-overview"><h4>Planos editables guardados</h4><div id="pcSavedOverview" class="plan-creator-saved"><p class="field-help">Cargando planos…</p></div></section><h4 class="pc-original-heading">Documentos originales</h4><div id="projectFileList" class="file-list"><p class="empty-projects">Cargando documentos…</p></div><details class="plan-creator-panel" id="planCreatorPanel"><summary>Crear plano o abrir copias editables</summary><div id="planCreatorMount"></div></details><section id="planViewer" class="plan-viewer" hidden aria-label="Visor de planos"><div class="plan-viewer-toolbar"><strong id="planViewerName">Plano</strong><div class="plan-viewer-controls"><button type="button" class="small-button" data-viewer="prev" aria-label="Página anterior">‹</button><span id="planViewerPage">Página 1</span><button type="button" class="small-button" data-viewer="next" aria-label="Página siguiente">›</button><button type="button" class="small-button" data-viewer="fit">Ajustar</button><button type="button" class="small-button" data-viewer="zoom-out" aria-label="Reducir">−</button><button type="button" class="small-button" data-viewer="zoom-in" aria-label="Ampliar">＋</button><button type="button" class="small-button" data-viewer="fullscreen">Pantalla completa</button><button type="button" class="small-button" data-viewer="download">Descargar original</button><button type="button" class="small-button" data-viewer="close">Cerrar</button></div></div><div id="planViewerStage" class="plan-viewer-stage"><p class="field-help">Cargando plano…</p></div><p class="field-help">«Ajustar» muestra la página completa. Amplía y desplázate para revisar detalles; el original permanece intacto.</p></section><div id="planAnalysis" class="plan-analysis" aria-live="polite"></div></section>';
}
function renderMeasurements(){
 const d=dataFor(),editing=d.measurements.find(m=>m.id===editingMeasurementId),viewing=d.measurements.find(m=>m.id===viewingMeasurementId);
 const rows=zoneRecords(d,d.measurements).map(m=>'<button type="button" class="measurement-record measurement-record-main" data-action="view-measurement" data-id="'+esc(m.id)+'"><span class="measurement-record-name"><strong>'+esc(m.name)+'</strong>'+(!activeZone(d)?'<small>'+esc(zoneFor(d,m))+'</small>':'')+(needsPlanReview(m)?'<small class="lq-review-label">'+(m.planSyncStatus==='missing'?'Pieza no encontrada':'Pendiente de actualizar')+'</small>':'')+'</span><strong class="measurement-record-result">'+fmt(m.result)+' '+esc(m.unit)+'</strong><span class="measurement-record-chevron" aria-hidden="true">›</span></button>').join('');
 const detail=viewing?'<section class="measurement-detail-card"><div class="panel-heading"><div><h3>'+esc(viewing.name)+'</h3></div><button class="small-button" data-action="close-measurement-detail">Volver a la lista</button></div>'+(needsPlanReview(viewing)?reviewNotice(planReviewLabel(viewing)):'')+'<div class="measurement-detail-grid"><div><small>Resultado</small><strong>'+fmt(viewing.result)+' '+esc(viewing.unit)+'</strong></div><div><small>Tipo de elemento</small><strong>'+esc(viewing.category||'Medición manual')+'</strong></div><div><small>Longitud / perímetro</small><strong>'+fmt(viewing.length)+' m</strong></div><div><small>Superficie</small><strong>'+fmt(viewing.area??(viewing.unit==='m²'?viewing.result:0))+' m²</strong></div><div><small>Perímetro</small><strong>'+fmt(viewing.perimeter??0)+' m</strong></div><div><small>Anchura</small><strong>'+fmt(viewing.width)+' m</strong></div><div><small>Altura / espesor</small><strong>'+fmt(viewing.height)+' m</strong></div><div><small>Repeticiones</small><strong>'+fmt(viewing.quantity)+'</strong></div><div><small>Plano de origen</small><strong>'+esc(viewing.sourcePlan||'No indicado')+'</strong></div><div><small>Última actualización</small><strong>'+esc(viewing.updatedAt?new Date(viewing.updatedAt).toLocaleString('es-ES'):'No disponible')+'</strong></div></div>'+(viewing.calculation?'<p class="field-help">Operación: '+esc(viewing.calculation)+'</p>':'')+(viewing.directTotal?'<p class="field-help">Total compuesto: no representa un único rectángulo.</p>':'')+'<p class="field-help">'+esc(viewing.verifiedDimension||'Revisa las dimensiones y confirma las cotas antes de ejecutar la obra.')+'</p><div class="form-actions">'+(viewing.unit==='ud'&&viewing.elementId&&viewing.sourcePlan?'':'<button class="primary-button" data-action="send-saved-measurement-materials" data-id="'+viewing.id+'">Enviar a materiales</button>')+'<button class="small-button" data-action="edit-measurement" data-id="'+viewing.id+'" '+(viewing.elementId&&viewing.sourcePlan&&!PLANOS_ENABLED?'disabled':'')+'>'+(viewing.elementId&&viewing.sourcePlan?(PLANOS_ENABLED?'Editar en plano':'Plano · Próximamente'):'Editar medición')+'</button><button class="small-button" data-action="change-measurement-zone" data-id="'+esc(viewing.id)+'">Cambiar zona</button><button class="small-button" data-action="import-measurement" data-id="'+viewing.id+'">Presupuestar</button><button class="small-button" data-action="measurement-labour" data-id="'+viewing.id+'">Mano de obra</button><button type="button" class="small-button" data-action="copy-measurement" data-id="'+esc(viewing.id)+'">Guardar en proyecto</button><button class="small-button danger-button" data-action="delete-measurement" data-id="'+viewing.id+'">Eliminar medición</button></div></section>':'';
 if(detail&&!editing)return detail;
 const entryOpen=!!(editing||measurementReviewReady||!zoneRecords(d,d.measurements).length||getDraft(draftKey('measurement')));
 const entry='<details class="module-panel measurement-entry" '+(entryOpen?'open':'')+'><summary><strong>'+(editing?'Editar medición':'Nueva medición')+'</strong></summary><form id="measurementForm" class="data-form"><input type="hidden" name="id" value="'+esc(editing?.id||'')+'"><label>Escribe o dicta las medidas<textarea name="voiceText" rows="2" placeholder="Ej. Rozas: 1,50 m más 50 cm más 2,86 m"></textarea></label><div class="voice-actions measurement-voice-actions"><button type="button" class="small-button" data-action="voice-measurement">🎙 Dictar medición</button><button type="button" class="small-button measurement-voice-reset" data-action="clear-measurement-draft">Borrar y empezar de nuevo</button><button type="button" class="small-button" data-action="parse-measurement">Interpretar y calcular</button></div><small class="field-help">Di «más» para sumar y «por» para multiplicar. Termina con «igual» o «total» para ver el resultado. Para multiplicar toda la suma, di «todo por».</small><details class="measurement-adjustments" '+(editing||measurementReviewReady?'open':'')+'><summary>Introducir medidas manualmente</summary><label>Descripción<input name="name" required maxlength="100" value="'+esc(editing?.name||'')+'" placeholder="Ej. Tabique salón"></label><label>Tipo de medición<select name="unit"><option value="m²" '+(editing?.unit==='m²'?'selected':'')+'>m² · Superficie</option><option value="m³" '+(editing?.unit==='m³'?'selected':'')+'>m³ · Volumen</option><option value="ml" '+(editing?.unit==='ml'?'selected':'')+'>ml · Longitud</option><option value="ud" '+(editing?.unit==='ud'?'selected':'')+'>ud · Unidades</option></select></label><label data-measurement-direct '+(editing?.directTotal?'':'hidden')+'>Total de varias superficies o volúmenes<input name="directTotal" type="number" min="0" step="any" value="'+(editing?.directTotal||'')+'"><small>Borra este total si quieres introducir un largo y un ancho únicos.</small></label><div class="form-grid"><label>Longitud (m)<input name="length" type="number" min="0" step="any" value="'+(editing?.length??'')+'" placeholder="0"></label><label>Anchura / segunda dimensión (m)<input name="width" type="number" min="0" step="any" value="'+(editing?.width??'')+'" placeholder="0"></label><label>Altura / espesor (m)<input name="height" type="number" min="0" step="any" value="'+(editing?.height??'')+'" placeholder="0"></label><label>Repeticiones<input name="quantity" type="number" min="0.001" step="0.001" value="'+(editing?.quantity??1)+'" required></label></div><div class="measurement-openings" '+(editing?.elementId?'hidden':'')+'><strong>'+(editing?.elementId?'Huecos vinculados · edítalos en el plano':'Huecos de puertas y ventanas (opcional)')+'</strong><p class="field-help">Añade las medidas y cantidades. Se descontarán de la superficie neta.</p><div class="form-grid"><label>Puertas · cantidad<input name="doorCount" type="number" min="0" step="1" value="'+(editing?.openings?.doors?.count??0)+'"></label><label>Puertas · ancho (m)<input name="doorWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.width??0)+'"></label><label>Puertas · alto (m)<input name="doorHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.height??0)+'"></label><label>Ventanas · cantidad<input name="windowCount" type="number" min="0" step="1" value="'+(editing?.openings?.windows?.count??0)+'"></label><label>Ventanas · ancho (m)<input name="windowWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.width??0)+'"></label><label>Ventanas · alto (m)<input name="windowHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.height??0)+'"></label></div></div></details><div class="live-total" id="measurementLiveTotal">Resultado: pendiente de dimensiones</div><div id="measurementReview" class="measurement-review" hidden></div><details class="measurement-form-help"><summary>Cómo se calcula</summary><p class="formula-note">Ej. «1,50 más 50 centímetros más 2,86 electricidad casa total» = 4,86 ml. «Suelo 2 por 3 más 4 por 5» = 26 m². «1,50 más 50 cm todo por 2,50» = 5 m². Superficie = largo × ancho × repeticiones. Para paredes, dicta «largo» y «alto». Volumen = largo × ancho × alto. Longitud = largo × repeticiones. Para varias mediciones, usa «otra medición» o un salto de línea.</p></details><div class="form-actions"><button class="primary-button" type="'+(editing?'submit':'button')+'" '+(editing?'':'data-action="parse-measurement"')+'>'+(editing?'Guardar cambios':'Interpretar y revisar')+'</button>'+'<button class="small-button" type="button" data-action="clear-measurement-draft">Borrar</button>'+(editing?'<button class="small-button" type="button" data-action="cancel-edit">Cancelar</button>':'')+'</div></form></details>';
 return (activeZone(d)||editing?entry:'<p class="zone-entry-hint">Selecciona una zona arriba para crear una medición.</p>'+entry.replace('id="measurementForm"','id="measurementForm" inert'))+'<section class="module-panel measurement-saved"><div class="panel-heading"><div><h3>Mediciones guardadas</h3></div></div>'+(d.measurements.some(needsPlanReview)?reviewNotice(d.measurements.filter(needsPlanReview).length+' medición(es) pendientes de verificar con el plano. Abre la partida para revisarla.'):'')+(rows?'<div class="measurement-record-header"><span>Partida</span><span>Resultado</span></div><div class="measurement-record-list">'+rows+'</div>':'<p class="empty-projects">Todavía no hay mediciones.</p>')+(rows?'<button type="button" class="measurement-export small-button" data-action="export-measurements">Exportar CSV</button>':'')+'</section>';
}
const measurementParser=globalThis.LQDDMeasurementParser;
function parseSpanishConstructionNumber(phrase){return measurementParser.parseSpanishConstructionNumber(phrase)}
function normalizeConstructionSpeech(value){return measurementParser.normalizeConstructionSpeech(value)}
function formatMeasurementTranscript(value){return measurementParser.formatMeasurementTranscript(value)}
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
function measurementDimensions(m){
 if(m.category==='estancia'&&m.elementId&&m.perimeter)return fmt(m.perimeter)+' m perímetro';
 const axes=m.unit==='m³'||m.unit==='ud'?[m.length,m.width,m.height]:m.unit==='m²'?[m.length,m.width||m.height]:[m.length];
 return axes.filter(n=>Number(n)>0).map(n=>fmt(n)).join(' × ')||'—';
}
function spokenWorkName(value,fallback){
 const text=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.,;:]/g,' ').replace(/\s+/g,' ').trim();
 const roomPatterns=[
  /\b(cuarto\s+de\s+bano|cuarto\s+bano|bano|cocina|salon|comedor|dormitorio|habitacion|cuarto|pasillo|entrada|recibidor|terraza|patio|garaje|lavadero|trastero|escalera|despacho|oficina|fachada|azotea|casa|vivienda)\s*(?:numero\s*)?(uno|una|dos|tres|cuatro|cinco|[0-9]+)?\b/i
 ];
 const workPatterns=[
  /\b(electricidad|instalacion electrica|cableado|fontaneria|tuberias?|instalacion de agua|desag[uü]es?)\b/i,
  /\b(tabique|muro|pared|cerramiento|trasdosado|falso techo|techo|suelo|solera|solado|soleria|pavimento|alicatado|enfoscado|rodapie|rozas?|rosas|canaletas?|zanja|pilar|columna)(?:\s+de\s+(?:pladur|carton yeso|yeso laminado|ladrillos?(?:\s+(?:macizo|hueco|perforado))?|bloques?(?:\s+(?:de\s+)?(?:hormigon|cemento))?|hormigon|piedra|rasilla)){0,2}/i,
  /\b(pladur|carton yeso|yeso laminado|ladrillos?(?:\s+(?:macizo|hueco|perforado))?|bloques?(?:\s+(?:de\s+)?(?:hormigon|cemento))?|mortero|hormigon|azulejo|baldosa)\b/i
 ];
 let work='';
 for(const pattern of workPatterns){const match=text.match(pattern);if(match){work=match[0].replace(/^(hacer|voy a|crear|levantar|ejecutar|construir|poner|colocar|montar|realizar)\s+/,'').replace(/^(un|una|el|la|de)\s+/,'').trim();if(work)break}}
 let room='';
 for(const pattern of roomPatterns){const match=text.match(pattern);if(match){room=match[0].trim();break}}
 const title=value=>{
  const accents={hormigon:'hormigón',bano:'baño',salon:'salón',habitacion:'habitación',soleria:'solería',rodapie:'rodapié',rosas:'rozas',carton:'cartón',fontaneria:'fontanería',tuberia:'tubería',tuberias:'tuberías',instalacion:'instalación',electrica:'eléctrica'};
  const name=value.replace(/\b[a-z]+\b/g,word=>accents[word]||word);
  return name.charAt(0).toUpperCase()+name.slice(1);
 };
 if(work&&room)return title(work)+' - '+title(room);
 if(work)return title(work);
 if(room)return title(room);
 return fallback;
}
function workOrder(raw){
 const t=normalizeConstructionSpeech(raw);
 const measure=raw.split(/(?:descuenta|descontar|resta\b|menos\b|con\s+(?:(?:una?|dos|tres|\d+)\s+)?(?:puerta|ventana)|mano de obra|calcula los materiales)/i)[0];
 const rate=num(t.match(/mano de obra\s*(?:a|de|por)?\s*(\d+(?:\.\d+)?)\s*(?:€|euros?)?(?![\d.])/i)?.[1]);
 const site=raw.match(/(?:en|para) (?:la obra|el proyecto) (?:de )?([^,.;]+?)(?:[,.;]|\s+(?:añade|crea|haz|calcula|un |una )|$)/i)?.[1]?.trim();
 const holes={};
 const meters=(v,u)=>u==='cm'||u?.startsWith('cent')||(!u&&num(v)>=10)?num(v)/100:num(v);
 const pattern=/(?:(\d+)\s+)?(puerta|ventana)s?\s*(?:de\s*)?(\d+(?:\.\d+)?)\s*(cm|centimetros?|metros?|m)?\s*(?:por|x|×)\s*(\d+(?:\.\d+)?)(?:\s+(\d{1,2})\b)?\s*(cm|centimetros?|metros?|m)?/g;
 for(const [,n,kind,w,u,h,dec,v] of t.matchAll(pattern)){
  const key=kind==='puerta'?'door':'window';
  holes[key]={count:num(n)||1,width:meters(w,u),height:meters(dec?h+'.'+dec.padStart(2,'0'):h,v)}
 }
 const unclear=(t.match(/\b(?:puertas?|ventanas?)\b/g)||[]).length!==Object.keys(holes).length;
 const p=parseMeasurementSpeech(measure);
 return {measure,holes,rate,site,unclear,...(p.calculation?{calculation:p.calculation,calculationResult:p.directTotal||measurementResult(p.unit,p.length,p.width,p.height,p.quantity)}:{}),...(p.calculationError?{calculationError:p.calculationError}:{})}
}

function applyMeasurementSpeech(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const field=form.elements.namedItem('voiceText'),raw=formatMeasurementTranscript(field.value);
 field.value=raw;form.dataset.interpreted=raw;
 const batch=parseBatch(raw);
 if(batch.length){measurementReviewReady=false;reviewBatch(form,batch);storeMeasurement(form);return}
 const order=workOrder(raw);
 const p=parseMeasurementSpeech(order.measure);
 p.name=spokenWorkName(order.measure,p.name);
 form.dataset.order=JSON.stringify(order);
 for(const key of ['door','window']){
  const hole=order.holes[key];
  if(!hole&&editingMeasurementId)continue;
  for(const field of ['Count','Width','Height']){
   const input=form.elements.namedItem(key+field);
   if(input&&(hole||field==='Count'))input.value=hole?.[field.toLowerCase()]??0;
  }
 }
 if(order.unclear)form.querySelector('details').open=true;
 const set=(field,value)=>{const input=form.elements.namedItem(field);if(input)input.value=Number.isFinite(Number(value))&&Number(value)>0?String(value):''};
 const name=form.elements.namedItem('name');if(name&&raw.trim()&&p.name)name.value=p.name;
 const unit=form.elements.namedItem('unit');if(unit&&p.unit)unit.value=p.unit;
 // Una interpretación nueva sustituye las dimensiones anteriores: nunca reutilizar
 // una anchura/altura que haya quedado de un dictado previo.
 set('length',p.length);
 set('width',p.width);
 set('height',p.height);
 set('directTotal',p.directTotal);const direct=form.querySelector('[data-measurement-direct]');if(direct)direct.hidden=!p.directTotal;
 const quantity=form.elements.namedItem('quantity');if(quantity)quantity.value=Number.isFinite(p.quantity)?String(p.quantity):'';
 storeMeasurement(form);updateMeasurementTotal();
 const total=document.getElementById('measurementLiveTotal');
 if(total&&p.calculationError)total.textContent=p.calculationError;
 else if(total&&!(p.directTotal>0||p.length>0&&(p.width>0||p.unit==='ml')))total.textContent='No he podido reconocer todas las dimensiones. Revisa el dictado o completa las casillas.';
}
function updateMeasurementTotal(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const m=readMeasurementDraft(form);
 const out=$('#measurementLiveTotal');
 if(out)out.textContent=m.result>0?'Neto · '+fmt(m.result,4)+' '+m.unit+(m.quantity>1?' · '+fmt(m.quantity)+' repeticiones de '+fmt(m.grossResult/m.quantity,4)+' '+m.unit:'')+(m.openingArea?' · Huecos −'+fmt(m.openingArea,4)+' m²':''):'Revisa las dimensiones y los huecos';
 if(measurementReviewReady)renderMeasurementReview();
}
function readMeasurementDraft(form){
 const fd=new FormData(form),unit=String(fd.get('unit')||''),length=num(fd.get('length')),width=num(fd.get('width'))||(unit==='m²'?num(fd.get('height')):0),height=num(fd.get('height')),quantity=num(fd.get('quantity'));
 const directTotal=num(fd.get('directTotal')),direct=directTotal>0;
 const valid=quantity>0&&String(fd.get('name')||'').trim()&&(direct?['m²','m³'].includes(unit)&&quantity===1&&!length&&!width&&!height:(!['m²','m³','ml'].includes(unit)||length>0)&&(!['m²','m³'].includes(unit)||width>0)&&(unit!=='m³'||height>0));
 const openings={doors:{count:Math.max(0,Math.floor(num(fd.get('doorCount')))),width:num(fd.get('doorWidth')),height:num(fd.get('doorHeight'))},windows:{count:Math.max(0,Math.floor(num(fd.get('windowCount')))),width:num(fd.get('windowWidth')),height:num(fd.get('windowHeight'))}};const prior=dataFor()?.measurements.find(x=>x.id===fd.get("id"));const grossResult=direct?directTotal:measurementResult(unit,length,width,height,quantity),openingArea=unit==='m²'?(prior?.elementId?prior.openingArea:openings.doors.count*openings.doors.width*openings.doors.height+openings.windows.count*openings.windows.width*openings.windows.height):0,result=unit==='m²'?Math.max(0,grossResult-openingArea):grossResult;return {id:String(fd.get('id')||uid()),name:String(fd.get('name')||'').trim(),unit,length,width,height,quantity,result,grossResult,openingArea,openings,directTotal,calculation:measurementCalculation(form,grossResult)||(!form.dataset?.order&&prior?.calculation&&prior.unit===unit&&Math.abs((prior.grossResult??prior.result)-grossResult)<1e-8&&num(prior.length)===length&&num(prior.width)===width&&num(prior.height)===height&&num(prior.quantity)===quantity?prior.calculation:''),valid:valid&&(!direct||!prior?.elementId)&&directTotal>=0&&Number.isFinite(result)&&result>0&&[...form.querySelectorAll('input[type=number]')].every(x=>x.validity.valid)&&(unit!=='m²'||Object.values(openings).every(o=>!o.count||o.width>0&&o.height>0))};
}
function measurementCalculation(form,grossResult){
 try{const order=JSON.parse(form.dataset?.order||'{}');return order.calculation&&Math.abs(order.calculationResult-grossResult)<1e-8?order.calculation:''}catch{return ''}
}
function renderMeasurementReview(){
 const form=document.getElementById('measurementForm'),out=document.getElementById('measurementReview');if(!form||!out)return;
 const m=readMeasurementDraft(form);
 if(!m.valid){out.hidden=false;const order=JSON.parse(form.dataset.order||'{}');out.innerHTML='<div class="assistant-explainer"><strong>Revisión pendiente.</strong> '+esc(order.calculationError||(m.directTotal?'Borra las dimensiones individuales o el total de varias superficies.':'Completa la descripción y las dimensiones necesarias.'))+' No se guardará nada hasta que confirmes.</div>';return}
 out.hidden=false;
 const order=JSON.parse(form.dataset.order||'{}');
 const site=order.site&&projects.find(p=>p.name.toLowerCase()===order.site.toLowerCase());
 const extra=(order.unclear?'<p role="alert">Revisa los huecos manualmente. No se reconocieron todas las medidas.</p>':'')+
 (order.site?'<p>Obra indicada · '+esc(order.site)+' · destino actual · '+esc(project().name)+'</p>':'')+
 (m.openingArea?'<p>'+Object.values(m.openings).map((o,i)=>o.count?o.count+(i?' ventana(s) ':' puerta(s) ')+fmt(o.width)+' × '+fmt(o.height)+' m':'').filter(Boolean).join(' · ')+'</p>':'')+
 (order.rate&&m.unit==='m²'?'<p>Mano de obra propuesta · '+fmt(order.rate)+' €/m² · '+fmt(cents(order.rate*m.result))+' €</p>':'');
 out.innerHTML='<div class="measurement-review-card"><div><small>REVISA ANTES DE GUARDAR</small>'+extra+'<h4>'+esc(m.name)+'</h4><strong class="measurement-review-result">'+fmt(m.result,4)+' '+esc(m.unit)+'</strong>'+(m.calculation?'<p>Operación: '+esc(m.calculation)+'</p>':'')+(m.directTotal?'<p>Suma de varias dimensiones · sin un largo y un ancho únicos.</p>':'<p>Dimensiones: '+measurementDimensions(m)+' m · Repeticiones: '+fmt(m.quantity)+'</p>')+'<p class="field-help">Para ajustar las medidas, abre «Introducir medidas manualmente».</p></div><div class="form-actions"><button type="button" class="primary-button" data-action="save-measurement">Guardar en proyecto</button><button type="button" class="secondary-button" data-action="save-local">Guardar aquí</button><button type="button" class="secondary-button" data-action="save-and-send-materials">Calcular materiales</button>'+(site&&site.id!==selectedProjectId?'<button type="button" class="primary-button" data-action="order-site" data-id="'+esc(site.id)+'">Calcular en '+esc(site.name)+'</button>':'')+'</div></div>';
}
function measurementResult(unit,l,w,h,q){
 if(unit==='m²')return l*w*q;
 if(unit==='m³')return l*w*h*q;
 if(unit==='ml')return l*q;
 return q;
}
function updateMeasurementLinks(d,old,m){
  for(const x of d.materials.filter(x=>x.measurementId===m.id)){
   if(x.calculationMode==='advanced-system'){x.stale=true;continue}
   if(Number.isFinite(x.consumption)&&old.unit===m.unit){
    x.quantity=m.result*x.consumption;x.calculated=materialsUI.purchaseQuantity(x.quantity,num(x.waste),x.materialUnit);
   }
  }
  for(const x of d.budget.filter(x=>x.measurementId===m.id)){
   if(x.type==='labor'){
    if(x.quantity===old.result&&x.unit===m.unit){
     x.quantity=m.result;x.measurementName=m.name;
     const line=d.budget.find(l=>l.sourceId===x.id);
     if(line&&line.quantity===old.result)line.quantity=m.result;
    }
   }else if(!x.materialId&&!x.calculationGroupId&&!x.sourceId){x.quantity=m.result;x.name=m.name;if(x.unit!==m.unit)x.unitPrice=0;x.unit=m.unit}
  }
  d.budgetQuoteReady=false;
}
function saveMeasurementToProject(d,m,clear=true){
 const before=structuredClone(d);
 const index=d.measurements.findIndex(x=>x.id===m.id),old=d.measurements[index];
 m={...m,zone:m.zone||entryZone(d,m,old)};
 if(old){
  d.measurements[index]={...old,...m};
  updateMeasurementLinks(d,old,m);
 }else d.measurements.push(m);
 if(!persistData()){Object.assign(d,before);return false}
 if(!clear)return true;
 if(!editingMeasurementId)saveDraft(draftKey('measurement'),null);
 editingMeasurementId=null;viewingMeasurementId=m.id;measurementReviewReady=false;
 if(currentView==='obra'&&activeWorkTab==='mediciones'&&activeRoute?.projectId===selectedProjectId)updateRoute({measurementId:m.id});
 renderModule();return true;
}
function createMaterialCalculator(pending){
// OBRAMAT España, consulta 20-12-2026. Familia, largo, alto, espesor (cm), €/ud sin IVA, referencia.
// Las claves de texto conservan las estimaciones del catálogo anterior.
// Catálogo consultado 23/12/2026. Cobertura por caja y precio neto publicados por Obramat.
// Las piezas son estimaciones derivadas del formato nominal y la cobertura; la compra usa la cobertura de caja.
// [referencia, familia, modelo, ancho cm, largo cm, piezas estimadas, m²/caja, €/caja sin IVA, ficha, acabados etiquetados]
const tileCatalogRows=[
 ["25073723","blanca","Esencia blanco",30,60,8,1.44,13.03,"",[]],
 ["25106481","blanca","Natural mate blanco",30,60,9,1.62,15.4,"",["liso","mate"]],
 ["25082974","blanca","Altea decor gris",30,90,4,1.08,15.13,"",["decorativo"]],
 ["25105996","blanca","Aveiro decor beige",30,90,4,1.08,12.45,"",["piedra","decorativo"]],
 ["25073503","blanca","Calpe nazca sand mate",30,90,4,1.08,12.45,"",["cemento","mate"]],
 ["25106482","blanca","Floral frio b",30,90,5,1.35,15.56,"",["decorativo"]],
 ["25106539","blanca","Furio ceniza",30,90,5,1.35,14.45,"",[]],
 ["25073469","blanca","Place concept perla",30,90,4,1.08,14.24,"",[]],
 ["25073588","blanca","Provence brillo",30,90,5,1.35,13.33,"",["mármol","brillo"]],
 ["25105380","blanca","Santuario white",30,90,4,1.08,13.79,"",["piedra"]],
 ["25105540","blanca","Teide arena",30,90,5,1.35,14.45,"",["piedra"]],
 ["25073700","blanca","Thunder gris",30,90,4,1.08,15.13,"",["piedra"]],
 ["25073573","blanca","Valva decor nacar",30,90,4,1.08,7.85,"",["liso","decorativo"]],
 ["25073569","blanca","Valva nacar",30,90,4,1.08,12.45,"",["liso"]],
 ["25073622","blanca","Vinci marfil",30,90,5,1.35,15.56,"",["mármol"]],
 ["25073501","gres","Sandalo taupe",19,57,10,1.08,6.65,"",["madera"]],
 ["25073605","gres","Nazari teja",33.3,33.3,13,1.45,7.13,"",[]],
 ["25073646","gres","Direct grafito",45,45,7,1.42,9.33,"",["cemento"]],
 ["25109128","gres","Domus mix",45,45,7,1.42,14.02,"",["piedra"]],
 ["25073613","gres","Mistral crema",45,45,7,1.42,6.81,"",["mármol"]],
 ["25073630","gresExt","Cotto antideslizante",33.3,33.3,9,1,6.57,"",["antideslizante"]],
 ["25074928","gresExt","Rayasthan ocre",33.3,33.3,9,1,6.57,"",["piedra"]],
 ["25073659","porcel","Foresta crema",20,120,5,1.2,15.82,"",["madera"]],
 ["25139423","porcel","Fremont cedro",20,120,6,1.44,10.65,"",["madera"]],
 ["25073479","porcel","Evenwood miel",23,120,4,1.09,12.57,"",["madera"]],
 ["25122851","porcel","Lenzie haya",23,120,4,1.085,8.93,"",["madera"]],
 ["25073460","porcel","Limewood roble",23,120,4,1.12,10.13,"",["madera"]],
 ["25106952","porcel","Rello roble",23,120,4,1.118,9.72,"",["madera"]],
 ["25073458","porcel","Texu deck gris",23,120,4,1.12,10.33,"",["madera"]],
 ["25109127","porcel","Arena mate",45,45,7,1.42,9.33,"",["piedra","mate"]],
 ["25073534","porcel","Benasal perla",45,45,7,1.42,8.16,"",["cemento"]],
 ["25130591","porcel","Brighton",45,45,8,1.62,13.32,"",["hidráulico"]],
 ["25106956","porcel","Fussion beige",45,45,7,1.42,9.26,"",["cemento"]],
 ["1555344","porcel","Garvet gris",45,45,7,1.42,12.85,"",[]],
 ["25073448","porcel","Indira grey",59.5,59.5,3,1.06,9.6,"",["cemento"]],
 ["25073604","porcel","Jasper oxido",59.5,120,2,1.43,20.02,"",["cemento"]],
 ["25085299","porcel","Atria marfil brillo",60,60,4,1.46,11.6,"",["mármol","brillo"]],
 ["25106948","porcel","Evian beige",60,60,3,1.08,8.88,"",["cemento"]],
 ["25073697","porcel","Evian gris",60,60,4,1.44,11.25,"",["cemento"]],
 ["25073625","porcel","Musical",60,60,3,1.08,11.56,"",["hidráulico"]],
 ["25073682","porcel","Vinci marfil",60,60,3,1.08,7.32,"",["mármol"]],
 ["25073596","porcel","Bristol gold brillo",60,120,2,1.44,17.8,"",["mármol","brillo"]],
 ["25105541","porcel","Corbera sand",60,120,2,1.44,20.17,"",["piedra"]],
 ["25137518","porcel","Corbera white",60,120,2,1.44,11.84,"",["piedra"]],
 ["25106951","porcel","Dayson soft pearl",60,120,2,1.428,14.83,"",["piedra"]],
 ["25105998","porcel","Galaxy grey",60,120,2,1.44,22.55,"",["piedra"]],
 ["25106543","porcel","Horizon marfil",60,120,2,1.44,17.67,"",["mármol"]],
 ["25073541","porcel","Lake gold brillo",60,120,2,1.44,17.79,"",["brillo"]],
 ["25085879","porcel","Paiva bone mate",60,120,2,1.43,15.31,"",["mármol","mate"]],
 ["25073662","porcel","Salamanca",60,120,2,1.44,13.22,"",["mármol"]],
 ["25125058","porcel","Urban natural",60,120,2,1.44,14.88,"",["cemento"]],
 ["25074936","porcel","Valdivia blue brillo",60,120,2,1.44,22.72,"",["mármol","brillo"]],
 ["25106542","porcel","Dakar arena",90,90,2,1.62,16.07,"",[]],
 ["25070783","porcel","Domus beige",90,90,2,1.62,13.32,"",[]],
 ["25143327","porcel","Halo ivory mate",100,100,2,1.98,19.55,"",["mate"]],
 ["25143329","porcel","Halo white mate",120,120,1,1.44,27.31,"",["piedra","mate"]],
 ["25073442","porcelExt","Terracina gris",32.5,32.5,13,1.37,10.13,"",[]],
 ["25073654","porcelExt","Burguillos miel antideslizante",33.3,33.3,14,1.55,8.9,"",["antideslizante"]],
 ["25085749","porcelExt","Gredos gris antideslizante",33.3,33.3,14,1.55,10.18,"",["antideslizante"]],
 ["25131540","porcelExt","Alhambra",45,45,8,1.62,15.99,"",["piedra"]],
 ["25073693","porcelExt","Salor natural",45,45,7,1.42,14.02,"",["piedra"]],
 ["25110784","porcelExt","Vilanova",45,45,7,1.42,12.36,"",[]],
 ["25073474","porcelExt","Vilanova cotto",45,45,7,1.42,11.68,"",["piedra"]],
 ["25073591","porcelExt","Amstel antracita",59.5,120,2,1.43,17.36,"",["piedra"]],
 ["25073583","porcelExt","Amstel cemento",59.5,120,2,1.43,18.85,"",["piedra"]],
 ["25106957","porcelExt","Austin ivory",60,60,2,0.708,9.92,"",["piedra"]],
 ["25107773","porcelExt","Croma greige",60,60,3,1.08,11.56,"",["piedra"]],
 ["25105519","porcelExt","Stone taupe",60.5,60.5,4,1.46,15.63,"",["piedra"]],
 ["25074935","roja","Metrotile negro",10,20,50,1,8.22,"",[]],
 ["25073587","roja","Blanco brillo",20,20,35,1.4,6.6,"",["liso","brillo"]],
 ["25082294","roja","Blanco mate",20,20,35,1.4,6.77,"",["liso","mate"]],
 ["25073419","roja","Blanco brillo",25,40,16,1.6,8.13,"",["liso","brillo"]],
 ["25073623","roja","Alange beige",25,50,12,1.5,9.86,"",["cemento"]],
 ["25073579","roja","Cional ivory",25,50,12,1.5,9.86,"",["mármol"]],
 ["25073423","roja","Cala grey decor",30,60,7,1.26,11.4,"",["piedra","decorativo"]],
 ["25073585","roja","Margot decor pearl",30,60,9,1.62,8.26,"",["decorativo"]],
 ["25073597","roja","Mita arena",30,60,7,1.26,10.36,"",["cemento"]],
 ["25073615","roja","Mita blanco",30,60,7,1.26,10.36,"",["cemento"]],
 ["25106541","roja","Milton siena",31.6,60,8,1.52,16.26,"",[]],
 ["25073658","roja","Saly bone",31.6,60,8,1.52,13.22,"",[]],
 ["25073664","roja","Saly ocean",31.6,60,8,1.52,12.5,"",[]],
 ["25074929","roja","Saly silver",31.6,60,8,1.52,16.26,"",[]],
 ["25073584","roja","Vanity green",31.6,60,8,1.52,15.01,"",[]]
];
const checkedPrices={
 ...Object.fromEntries(tileCatalogRows.map(([id,,,,,,,price,slug])=>[id,[price,'','23/12/2026']])),
 "10482612": [1.74,"","23/12/2026"],
 "10482626": [2.02,"","23/12/2026"],
 "10482654": [1.90,"","23/12/2026"],
 "10922814": [22.27,"","23/12/2026"],
 "10922821": [23.14,"","23/12/2026"],
 "25100809": [17.36,"","23/12/2026"],
 "25098271": [20.08,"","23/12/2026"],
 "25046668": [38.56,"","23/12/2026"],
 "25046669": [44.63,"","23/12/2026"],
 "10043054": [
  6.36,
  ""
 ],
 "10188234": [
  1.32,
  ""
 ],
 "10288320": [
  0.29,
  ""
 ],
 "10288334": [
  0.33,
  ""
 ],
 "10288355": [
  0.48,
  ""
 ],
 "10300570": [
  10.41,
  ""
 ],
 "10327191": [
  0.27,
  ""
 ],
 "10360252": [
  0.52,
  ""
 ],
 "10360266": [
  0.41,
  ""
 ],
 "10399991": [
  0.86,
  ""
 ],
 "10421040": [
  0.25,
  ""
 ],
 "10421124": [
  0.14,
  ""
 ],
 "10421131": [
  0.16,
  ""
 ],
 "10421145": [
  0.16,
  ""
 ],
 "10421152": [
  0.21,
  ""
 ],
 "10421180": [
  0.18,
  ""
 ],
 "10455564": [
  0.16,
  ""
 ],
 "10455585": [
  0.16,
  ""
 ],
 "10497172": [
  0.28,
  ""
 ],
 "10497186": [
  0.26,
  ""
 ],
 "10521560": [
  1.06,
  ""
 ],
 "10556826": [
  1.4,
  ""
 ],
 "10568033": [
  0.14,
  ""
 ],
 "10568285": [
  0.67,
  ""
 ],
 "10568292": [
  0.64,
  ""
 ],
 "10658732": [
  6.97,
  ""
 ],
 "10678003": [
  3.14,
  ""
 ],
 "10732225": [
  0.21,
  ""
 ],
 "10734451": [
  1.6,
  ""
 ],
 "10741423": [
  0.15,
  ""
 ],
 "10741451": [
  0.22,
  ""
 ],
 "10743334": [
  0.72,
  ""
 ],
 "10756312": [
  0.87,
  ""
 ],
 "10756333": [
  0.74,
  ""
 ],
 "10756865": [
  0.99,
  ""
 ],
 "10756872": [
  0.99,
  ""
 ],
 "10756893": [
  1.63,
  ""
 ],
 "10757110": [
  0.63,
  ""
 ],
 "10757124": [
  0.87,
  ""
 ],
 "10797171": [
  0.36,
  ""
 ],
 "10797185": [
  0.47,
  ""
 ],
 "10806012": [
  0.37,
  ""
 ],
 "10808700": [
  0.57,
  ""
 ],
 "10808952": [
  0.59,
  ""
 ],
 "10821986": [
  0.21,
  ""
 ],
 "10845940": [
  0.68,
  ""
 ],
 "10845954": [
  0.7,
  ""
 ],
 "10850525": [
  0.18,
  ""
 ],
 "10906875": [
  2.22,
  ""
 ],
 "10921302": [
  0.5,
  ""
 ],
 "10938466": [
  0.64,
  ""
 ],
 "10946971": [
  0.62,
  ""
 ],
 "10946985": [
  0.8,
  ""
 ],
 "10946992": [
  1.01,
  ""
 ],
 "10975314": [
  1.41,
  ""
 ],
 "10977050": [
  25.58,
  ""
 ],
 "25021363": [
  0.17,
  ""
 ],
 "25022572": [
  0.21,
  ""
 ],
 "25026881": [
  1.07,
  ""
 ],
 "25029331": [
  1.4,
  ""
 ],
 "25030325": [
  0.4,
  ""
 ],
 "25030326": [
  0.31,
  ""
 ],
 "25030327": [
  0.55,
  ""
 ],
 "25030329": [
  0.61,
  ""
 ],
 "25030334": [
  0.23,
  ""
 ],
 "25030346": [
  0.45,
  ""
 ],
 "25031587": [
  0.57,
  ""
 ],
 "25034071": [
  1.48,
  ""
 ],
 "25035130": [
  1.16,
  ""
 ],
 "25041177": [
  0.63,
  ""
 ],
 "25041348": [
  0.12,
  ""
 ],
 "25045892": [
  17.07,
  ""
 ],
 "25045893": [
  1.96,
  ""
 ],
 "25053167": [
  0.53,
  ""
 ],
 "25053429": [
  0.58,
  ""
 ],
 "25059532": [
  1.28,
  ""
 ],
 "25059541": [
  1.45,
  ""
 ],
 "25066690": [
  0.42,
  ""
 ],
 "25077468": [
  0.57,
  ""
 ],
 "25077481": [
  0.52,
  ""
 ],
 "25082456": [
  0.47,
  ""
 ],
 "25083346": [
  0.45,
  ""
 ],
 "25084152": [
  1.45,
  ""
 ],
 "25086941": [
  0.45,
  ""
 ],
 "25095353": [
  0.57,
  ""
 ],
 "25115496": [
  1.6,
  ""
 ],
 "25115497": [
  0.17,
  ""
 ],
 "25133577": [
  0.24,
  ""
 ]
}
;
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
 ["Bloque gris",39,19,29,1.60,"block30"],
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
function purchaseQuantity(q,waste,unit){
 const factor=['ud','saco','saca'].includes(unit)?1:100;
 return q>0?Math.max(1,Math.ceil(q*(1+waste/100)*factor-1e-9))/factor:0;
}
function nearestMaterialPrice(s,l,h,t){
 const distance=r=>Math.abs(Math.log(r[1]/l))+Math.abs(Math.log(r[2]/h))+Math.abs(Math.log(r[3]/t));
 return masonryFormats.filter(r=>block(r)===(s.job==='block')&&r[4]>0).sort((a,b)=>distance(a)-distance(b))[0]?.[4]??null;
}
function masonryBill(s,area,waste){
 const val=k=>s[k];
 const code=val('Format'),custom=code==='custom',row=masonryFormats.find(r=>String(r[5])===code);
 if(!row&&!custom)return null;
 const n=k=>val(k)===''?NaN:number(val(k));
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
 add([product,row?.[4]??nearestMaterialPrice(s,l,h,t),typeof row?.[5]==='number'?row[5]:null],area*rate,'ud');
 const type=val('Binder');
 items[0].basis=masonrySize([l,h,t])+' · '+fmt(rate)+' ud/m² antes de merma'+(custom?' · Precio inicial estimado por formato comparable.':'');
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
// Opciones genéricas de compra de mezclas, áridos y yesos. Los consumos son previsiones editables.
const wetJobs=['render','gypsum','concrete'];
const wetJob=s=>wetJobs.includes(s.job);
const aggregateFormats=[['small','Sacos de 25 kg'],['big','Sacas de 1.000 kg'],['bulk','A granel (m³)']];
const sandGrades={fine:'Arena fina 0–2 mm',coarse:'Arena 0–4 mm',legacy:'Arena (sin granulometría indicada)'};
const gravelGrades={small:'Grava 6–12 mm',medium:'Grava 12–20 mm',legacy:'Grava (sin granulometría indicada)'};
const mixedGrades={small:'Mezcla de arena y grava 0/4 + 6/12 mm',medium:'Mezcla de áridos 0–20 mm'};
const aggregatePrices={fine:[1.2,25.58,34],coarse:[1.1,29,34],small:[.95,29,25],medium:[1.1,31,28],mixedSmall:[.95,30,30],mixedMedium:[1.05,32,32]};
// Envases comerciales y densidad aparente: transformar m³ sueltos en kg solo si se compra por peso.
function aggregateBill(push,volume,kind,grade,format,density){
 const grades=kind==='sand'?sandGrades:kind==='gravel'?gravelGrades:mixedGrades;
 if(!Object.hasOwn(grades,grade)||!aggregateFormats.some(([k])=>k===format))throw new RangeError('aggregateFormat');
 const prices=aggregatePrices[kind==='mixed'?(grade==='small'?'mixedSmall':'mixedMedium'):grade==='legacy'?(kind==='sand'?'coarse':'small'):grade];
 const name=grades[grade];
 if(format==='bulk'){
  const legacy=grade==='legacy'&&(kind==='sand'?'Arena a granel (estimación propia)':'Grava a granel');
  push(legacy||name+' · granel',volume,'m³',prices[2]);
 }else{
  const size=format==='big'?1000:25;
  push(name+' · '+(format==='big'?'1.000':size)+' kg',volume*density/size,format==='big'?'saca':'saco',prices[format==='big'?1:0]);
 }
}
const renderProducts={standard:{name:'Mortero de enfoscado',price:4.8,depth:1.5,rate:18},hydro:{name:'Mortero de revoco hidrófugo',price:3.3,depth:1.5,rate:17},fine:{name:'Mortero de revoco fino',price:3.5,depth:.5,rate:17},lime:{name:'Mortero de cal preparado',price:8.5,depth:1.5,rate:16}};
const gypsumProducts={normal:{name:'Yeso normal / rápido',price:1.41,size:17,depth:1,rate:8.5},retarded:{name:'Yeso retardado / controlado',price:1.8,size:17,depth:1,rate:8.5},fine:{name:'Yeso fino de enlucido',price:2.26,size:17,depth:.2,rate:10},light:{name:'Yeso manual aligerado',price:3.5,size:17,depth:1,rate:8.5},projected:{name:'Yeso de proyección',price:4.5,size:25,depth:1,rate:9}};
const cementTypes={grey: ['Cemento gris 32,5 N',3.14],grey42:['Cemento gris 42,5',4.2],white:['Cemento blanco 42,5',6.9]};
function packedProduct(push,product,kg,size,ref=null){
 const normalSize=product.size||25;
 push(product.name+' · '+fmt(size)+' kg',kg/size,'saco',Number((product.price*size/normalSize).toFixed(2)),ref);
}
function cementBill(push,kg,type,size){
 if(!Object.hasOwn(cementTypes,type))throw new RangeError('cementType');
 const [name,price]=cementTypes[type];
 if(type==='grey'&&size===25)push(masonryProducts.cement[0],kg/25,'saco',masonryProducts.cement[1],masonryProducts.cement[2]);
 else packedProduct(push,{name,price},kg,size);
}
const jobs={brick:'Ladrillos',block:'Bloques',drywall:'Yeso laminado · tabique',ceiling:'Yeso laminado · techo',tileWall:'Alicatado',tileFloor:'Solería',render:'Enfoscado',gypsum:'Yeso',concrete:'Hormigón',electricity:'Electricidad',plumbing:'Fontanería',bathroom:'Mobiliario de baño',miscellaneous:'Varios / otros'};
const boards={
 normal:['Estándar 250×120×1,3',2.5,6.36],long:['Estándar 300×120×1,3',3,9.24],
 thick:['Estándar 250×120×1,5',2.5,17.17],wet:['Hidrófuga 250×120×1,3',2.5,13.63],
 short:['Hidrófuga 200×120×1,3',2,10.77],fire:['Resistente al fuego 250×120×1,3',2.5,18]
};
// Precio por paquete sin IVA. El rendimiento procede del contenido indicado por el proveedor.
const insulationPacks={
 ceiling:{name:'Lana mineral de vidrio · 50 mm · paquete 16,20 m²',area:16.2,ref:25098271},
 wall48:{name:'Lana mineral de roca · 40 mm · paquete 12,96 m²',area:12.96,ref:25046668},
 wall70:{name:'Lana mineral de roca · 60 mm · paquete 9,72 m²',area:9.72,ref:25046669}
};
function addInsulation(items,push,area,pack){
 push(pack.name,area/pack.area,'ud',checkedPrices[pack.ref][0],pack.ref);
 const row=items.at(-1);
 row.insulationPackArea=pack.area;
 row.insulationArea=area;
}
const glues={C1:2.19,C2:11,C2TE:11,C2TES1:6.98,C2TES2:18};
const block=r=>r[0].startsWith('Bloque')||r[0]==='Hormigón celular';
const family=r=>r[0]==='Bloque gris'?'Gris '+r[1]+' cm':r[0];
function pieceTitle(r){
 const [kind,l,h,t]=r;
 if(kind==='Bloque gris')return 'Bloque del '+(l===39?t+1:t)+' · '+masonrySize([l,h,t]);
 return masonryLabel(r);
}
const isMason=s=>['brick','block'].includes(s.job);
const floor=s=>['tileFloor','concrete','ceiling'].includes(s.job);
const tiles=s=>s.job==='tileFloor'||s.job==='tileWall';
// Las referencias cerámicas se venden por caja; el coste se calcula con su precio por caja, no con el precio por m².
const tileFamilies={blanca:'Azulejo · pasta blanca',roja:'Azulejo · pasta roja',gres:'Gres cerámico interior',gresExt:'Gres exterior espesorado',porcel:'Porcelánico interior',porcelExt:'Porcelánico exterior'};
const tileColors={grey:'gris',gray:'gris',white:'blanco',black:'negro',ivory:'marfil',bone:'hueso',pearl:'perla',silver:'plata',green:'verde',ocean:'azul',taupe:'topo',greige:'gris beige',beige:'beige',gris:'gris',blanco:'blanco',negro:'negro',arena:'arena',crema:'crema',grafito:'grafito',teja:'teja',ocre:'ocre',marfil:'marfil',perla:'perla',roble:'roble',cedro:'cedro',haya:'haya',miel:'miel',nacar:'nácar',siena:'siena',antracita:'antracita',marron:'marrón',natural:'natural',mix:'multicolor',cemento:'cemento'};
function genericTileName(family,model,w,h,tags){
 const color=model.toLowerCase().split(/\s+/).map(v=>tileColors[v]).filter(Boolean);
 const attributes=[...new Set([...color,...tags])];
 return tileFamilies[family]+(attributes.length?' · '+attributes.join(' · '):'')+' · '+String(w).replace('.',',')+'×'+String(h).replace('.',',')+' cm';
}
const tileCatalog=Object.fromEntries(tileCatalogRows.map(([id,family,model,w,h,pack,coverage,price,,tags])=>[id,{
 job:['blanca','roja'].includes(family)?'tileWall':'tileFloor',family,alias:model,tags,
 name:genericTileName(family,model,w,h,tags),w,h,pack,coverage,price
}]));
function genericMaterialName(value){
 let name=String(value||'');
 for(const p of Object.values(tileCatalog)){
  const old=p.alias+' · '+String(p.w).replace('.',',')+'×'+String(p.h).replace('.',',')+' cm';
  if(name.includes(old))name=name.replace(old,p.name);
 }
 return name.replace('Evian gris porcelánico · 60×60 cm',tileCatalog['25073697'].name)
 .replace(/Ultracoustic NEO P|Sonorock Eco/g,'').replace(/Placa Pladur N/g,'Placa de yeso laminado estándar').replace(/  +/g,' ');
}
const tileAvailableFor=(s,p)=>!!p&&(s.job==='tileWall'||p.job===s.job);
const tileProduct=s=>tileAvailableFor(s,tileCatalog[s.tileProduct])?tileCatalog[s.tileProduct]:null;
const tileFormats=[...new Set(['10x10','10x20','10x30','15x15','15x60','20x20','20x30','20x40','20x60','20x120','25x40','25x50','25x75','30x30','30x60','30x90','31.6x60','33.3x33.3','40x40','45x45','50x50','60x60','60x120','75x75','80x80','90x90','100x100','120x120',...tileCatalogRows.map(r=>r[3]+'x'+r[4])])].sort((a,b)=>{const [w,h]=a.split('x').map(Number),[u,v]=b.split('x').map(Number);return w-u||h-v}).concat('custom');
const tileFormat=p=>p.w+'x'+p.h;
const formatLabel=v=>v.replace('x',' × ').replace(/\./g,',');
const tileSearchText=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/,/g,'.').replace(/[×*]/g,'x').replace(/(\d)\s*x\s*(?=\d)/g,'$1x').trim();
const availableTiles=s=>Object.entries(tileCatalog).filter(([,p])=>tileAvailableFor(s,p));
function matchingTiles(s){
 const terms=tileSearchText(s.tileQuery).split(/\s+/).filter(Boolean);
 return availableTiles(s).filter(([id,p])=>(!s.tileFamilyFilter||s.tileFamilyFilter===p.family)&&(!s.tileFormatFilter||s.tileFormatFilter===tileFormat(p))&&(!s.tileFinishFilter||p.tags.includes(s.tileFinishFilter))&&terms.every(t=>tileSearchText([p.name,tileFamilies[p.family],tileFormat(p),p.tags.join(' ')].join(' ')).includes(t)))
  .sort((a,b)=>tileFamilies[a[1].family].localeCompare(tileFamilies[b[1].family],'es')||a[1].w-b[1].w||a[1].h-b[1].h||a[1].name.localeCompare(b[1].name,'es'));
}
function tileChoiceOptions(s){
 const found=matchingTiles(s);
 const selected=tileProduct(s);
 // Keep the current material selectable even when browsing another family.
 const list=selected&&!found.some(([id])=>id===s.tileProduct)?[[s.tileProduct,selected],...found]:found;
 return [['manual','Estimación por m² · envase opcional'],...list.map(([id,p])=>[id,p.name+' · caja '+fmt(p.coverage,4)+' m² · '+euros(p.price/p.coverage)+'/m²'])];
}
// Los selectores principales son los datos del cálculo; el catálogo solo ofrece envases compatibles.
const tileFormState=s=>({...s,tileFamilyFilter:s.tileManualFamily||'',tileFormatFilter:s.texture||''});
const newCeramicCalculation=job=>({...initial(),job,texture:'',tw:'',th:'',tileDimensionUnit:'cm'});
function syncTileSelection(s){
 if(!tiles(s))return;
 const selected=tileProduct(s);
 if(selected){s.tileManualFamily=selected.family;s.texture=tileFormat(selected);}
 if(s.tileManualFamily&&!availableTiles(s).some(([,p])=>p.family===s.tileManualFamily))s.tileManualFamily='';
}
const tileMetreSuggestion=s=>s.tileDimensionUnit!=='m'&&!validCeramicDimensions(s)&&validCeramicDimensions({...s,tileDimensionUnit:'m'});
function customTileHint(s){
 if(!validCeramicDimensions(s))return 'Revisa la unidad: cada lado debe medir entre 2 y 500 cm. Para mosaico, indica el formato de la malla.';
 const [w,h]=ceramicDimensions(s);
 return 'Formato real: '+fmt(w,4)+' × '+fmt(h,4)+' cm · '+fmt(w*h/10000,6)+' m² por pieza.';
}
function changeTileDimensionUnit(s,unit){
 if(!['m','cm'].includes(unit)||unit===s.tileDimensionUnit)return;
 const [w,h]=ceramicDimensions(s),factor=unit==='m'?100:1;
 for(const [k,v] of [['tw',w],['th',h]])if(Number.isFinite(v))s[k]=String(Number((v/factor).toFixed(8))).replace('.',',');
 s.tileDimensionUnit=unit;
}
const tileCountText=s=>matchingTiles(s).length+' de '+availableTiles(s).length+' opciones'+(tileProduct(s)&&!matchingTiles(s).some(([id])=>id===s.tileProduct)?' · se conserva tu selección':'');
const tilePlacement=[['none','Ya tengo separadores / sin compra'],['cross2','Crucetas 2 mm'],['cross3','Crucetas 3 mm'],['cross5','Crucetas 5 mm'],['level2','Calzos de nivelación 2 mm'],['level3','Calzos de nivelación 3 mm']];
const jointWidth=s=>s.tileSpacing==='none'?null:Number(s.tileSpacing.slice(-1));
const groutRate=(w,h,width,depth,density)=>(w*10+h*10)/(w*h*100)*width*depth*density;
// Previsión por aristas compartidas, 75 mm al borde y 250 mm entre calzos.
// No sustituye el replanteo: la colocación y los recortes pueden variar.
const clipsPerEdge=cm=>cm<=15?1:Math.max(2,1+ceil((cm-15)/25));
function restoreMaterialConfig(config){
 const state={...initial(),...(tiles(config||{})&&!Object.hasOwn(config,'tileSpacing')?{tileSpacing:'none',tileGroutMode:'manual'}:{}),...config};
 // Los históricos de yeso y hormigón mantienen la misma referencia, precio y fórmula de compra.
 if(config?.job==='gypsum'&&!Object.hasOwn(config,'gypsumType')){state.gypsumType='normal';state.gypsumLegacyName=true;}
 if(config?.job==='concrete'&&config.concreteType==='site'&&!Object.hasOwn(config,'concreteSandGrade')){state.concreteSandGrade=state.concreteGravelGrade='legacy';}
 // Antes, la cuña estaba activada por defecto aunque no se presupuestara fuera del sistema de calzos.
 // Al independizarla, no añadirla a un cálculo anterior que nunca la incluyó.
 if(config&&!config.tileWedgeChoiceVersion&&!String(config.tileSpacing||'').startsWith('level'))state.tileWedges=false;
 delete state.provider;delete state.supply;state.prices=neutralPrices(state.prices);syncTileSelection(state);if(installationJob(state.job))normalizeInstallation(state);
 return state;
}
const keyFor=x=>String(x.ref||genericMaterialName(x.name))+'|'+x.materialUnit;
function neutralPriceKey(k){
 try{const parsed=JSON.parse(k);if(Array.isArray(parsed)&&parsed.length===2)return genericMaterialName(parsed[1]);}catch{}
 return genericMaterialName(k);
}
function neutralPrices(prices){return Object.fromEntries(Object.entries(prices||{}).map(([k,v])=>[neutralPriceKey(k),v]));}
const qty=x=>num(x.calculated??x.quantity);
const quantityKey=(s,x)=>JSON.stringify([s.job,x.ref||'',x.name,materialPurchaseUnit(x)]);
function validPurchaseQuantity(x,value){
 const n=number(value);
 return Number.isFinite(n)&&n>=0&&n<=1e10&&(!['ud','saco','saca','caja','bolsa','paquete','rollo','bote','lata','palet'].includes(materialPurchaseUnit(x))||Number.isInteger(n));
}
function applyPurchaseQuantity(s,x){
 const suggested=x.recommendedQuantity??qty(x),key=quantityKey(s,x),override=s.quantityOverrides?.[key];
 x.recommendedQuantity=suggested;
 x.calculated=componentExcluded(s,x)?0:override!==undefined&&validPurchaseQuantity(x,override)?number(override):suggested;
 return x;
}
const cost=x=>qty(x)*num(x.unitPrice);
const sum=list=>list.reduce((v,x)=>v+cost(x),0);
const euros=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const ceil=n=>Math.ceil(n-1e-9);
const number=value=>/^\d+(?:[.,]\d+)?$/.test(String(value??'').trim())?num(value):NaN;
function initial(){
 return {job:'brick',mode:'direct',area:'',length:'',height:'',open:0,measurement:'',waste:5,title:'',installFamily:'',installProduct:'',installAmount:'',installRepeat:1,installPack:1,installWaste:5,installRows:[],installEditing:'',installFromMeasure:false,installName:null,installUnitPrice:null,installDimA:null,installDimB:null,
  JointH:10,JointV:10,Bond:'normal',Module:'real',Binder:'mix',Mix:'1:4',Sand:'small',SandDensity:1600,Override:'',Litres:'',BinderRate:1.75,
  Format:'10455564',family:'Hueco sencillo',PieceName:'',PieceL:24,PieceH:11.5,PieceT:4,query:'',
  sides:1,profile:48,profileLength:3,spacing:60,board:'normal',insulate:false,ceilingDrop:20,ceilingDirection:'length',ceilingInsulate:true,texture:'30x60',tw:30,th:60,tileDimensionUnit:'cm',pack:'',glue:'C2',glueRate:4,grout:.5,
  tileProduct:'manual',tileQuery:'',tileFamilyFilter:'',tileFormatFilter:'',tileFinishFilter:'',tileManualName:'',tileManualFamily:'',tileManualCoverage:'',tileSpacing:'cross2',tileCrossPerPiece:2,tileWedges:false,tileWedgeChoiceVersion:1,tileWorkArea:'',tilePliers:false,
  tileGroutMode:'auto',tileJointWidth:2,tileJointDepth:8,tileGroutFactor:1.6,tileDouble:false,tileBackRate:2,
  tileSkirtingLength:'',tileSkirtingPiece:60,tileSkirtingHeight:8,tileSkirtingPack:4,tileTrimLength:'',tileTrimBar:2.5,tileSealLength:'',tileSealYield:10,
  renderType:'standard',renderDepth:1.5,renderRate:18,renderPack:25,renderMix:'1:4',renderDryFactor:1.33,renderSandGrade:'fine',renderSandFormat:'small',renderSandDensity:1600,renderCementType:'grey',renderCementPack:25,renderCementDensity:1440,
  gypsumType:'retarded',gypsumDepth:1,gypsumRate:8.5,gypsumPack:17,gypsumLegacyName:false,gypsumFinish:false,gypsumFinishDepth:.2,gypsumFinishRate:10,gypsumFinishPack:17,
  concreteType:'plant',depth:10,cement:300,sand:.5,gravel:.8,concreteCementType:'grey',concreteCementPack:25,concreteSandGrade:'coarse',concreteSandFormat:'bulk',concreteSandDensity:1600,concreteGravelGrade:'small',concreteGravelFormat:'bulk',concreteGravelDensity:1500,concreteMixedGrade:'small',concreteMixedFormat:'bulk',concreteMixedDensity:1600,concreteMixedVolume:1.3,concreteDryPack:25,concreteDryRate:2200,prices:{},quantityOverrides:{}};
}
function normalizeInstallation(s){
 s.mode='install';
 const families=installationFamilies(s);
 if(!Object.hasOwn(families,s.installFamily))s.installFamily=Object.keys(families)[0];
 const products=installationStateProducts(s,s.installFamily);
 if(!products.some(p=>p.id===s.installProduct))s.installProduct=products[0].id;
 if(!INSTALL_PRODUCTS[s.installProduct].packs.includes(Number(s.installPack)))s.installPack=1;
 if(!Array.isArray(s.installRows))s.installRows=[];
 return s;
}
function installationPhoto(p){return p?.showerPhoto!=null?['shower',p.showerPhoto]:['installations',p?.photo]}
function installBaseRef(p,pack){return 'install-'+p.id+'-'+pack}
function installRowRef(p,r){return installBaseRef(p,r.pack)+(r.variant?'-'+r.id:'')}
function installRowName(p,r){
 const name=r.customName??p.name,dim=r.dimensions||p.dimensions;
 if(p.id==='basin-screen'&&!r.dimensions)return name+' · 120 cm de ancho'; // v209 no guardaba la altura.
 return dim?name+' · '+fmt(dim[0],3)+' × '+fmt(dim[1],3)+' cm':name;
}
function installRefPrice(s,d,p,r=null){
 const pack=Number(r?.pack??s.installPack)||1,ref=r?installRowRef(p,r):installBaseRef(p,pack),unit=pack>1?'ud':p.unit,key=ref+'|'+unit;
 return s.prices[key]??d?.materialPriceDefaults?.[key]??r?.customPrice??cents(p.price*pack);
}
function clearInstallEntry(s){s.installName=s.installUnitPrice=s.installDimA=s.installDimB=null}
function installationRow(s,d){
 const p=INSTALL_PRODUCTS[s.installProduct],amount=number(s.installAmount),repeat=number(s.installRepeat),pack=Number(s.installPack),waste=p?.unit==='m'?number(s.installWaste):0;
 if(!installationAllowed(s,p)||!(amount>0)||amount>1e6||!Number.isInteger(repeat)||repeat<1||repeat>10000||amount*repeat>1e6||['ud','paquete'].includes(p.unit)&&!Number.isInteger(amount)||!p.packs.includes(pack)||!(waste>=0&&waste<=30))throw new RangeError('installQuantity');
 const customName=String(s.installName??(p.freeEntry?'':p.name)).trim();
 const customPrice=number(s.installUnitPrice??(p.freeEntry?'':installRefPrice(s,d,p)));
 if(!customName||customName.length>120||!Number.isFinite(customPrice)||customPrice<0||customPrice>1e8)throw new RangeError('installCustom');
 const dimensions=p.dimensions?[number(s.installDimA??p.dimensions[0]),number(s.installDimB??p.dimensions[1])]:null;
 if(dimensions&&dimensions.some(n=>!Number.isFinite(n)||n<=0||n>1000))throw new RangeError('installCustom');
 const prior=s.installRows.find(r=>r.id===s.installEditing),variant=!!(p.freeEntry||p.dimensions||customName!==p.name||s.installUnitPrice!=null||prior?.variant);
 return {id:s.installEditing||uid(),product:p.id,amount,repeat,pack,waste,measured:!!s.installFromMeasure,...(variant?{variant,customName,customPrice:cents(customPrice)}:{}),...(dimensions?{dimensions}: {})};
}
function computeInstallation(s){
 if(!s.installRows.length)throw new RangeError('installEmpty');
 const grouped=new Map();
 for(const r of s.installRows){
  const p=INSTALL_PRODUCTS[r.product];
  if(!installationAllowed(s,p)||!p.packs.includes(Number(r.pack))||!(r.amount>0)||!Number.isInteger(r.repeat)||r.repeat<1||r.amount*r.repeat>1e6||!(r.waste>=0&&r.waste<=30)||(['ud','paquete'].includes(p.unit)&&!Number.isInteger(r.amount)||p.unit!=='m'&&r.waste!==0))throw new RangeError('installQuantity');
  if(r.variant&&(!String(r.customName||'').trim()||String(r.customName).length>120||!Number.isFinite(Number(r.customPrice))||Number(r.customPrice)<0)||r.dimensions&&(!Array.isArray(r.dimensions)||r.dimensions.length!==2||r.dimensions.some(n=>!Number.isFinite(Number(n))||Number(n)<=0||Number(n)>1000)))throw new RangeError('installCustom');
  const pack=Number(r.pack),ref=installRowRef(p,r),net=r.amount*r.repeat;
  const x=grouped.get(ref)||{p,r,pack,ref,net:0,gross:0};x.net+=net;x.gross+=net*(1+r.waste/100);grouped.set(ref,x);
 }
 const items=[...grouped.values()].map(({p,r,pack,ref,net,gross})=>{
  const packed=pack>1,unit=packed?'ud':p.unit,quantity=net/pack,calculated=['ud','paquete'].includes(unit)?ceil(gross/pack):ceil(gross*100)/100;
  const format=packed?' · formato '+fmt(pack)+' m':'';
  return {name:installRowName(p,r)+format,ref,installProductId:p.id,installPack:pack,installNet:net,...(r.dimensions?{installDimensions:r.dimensions}:{}),quantity,calculated,materialUnit:unit,referencePrice:r.customPrice??cents(p.price*pack),waste:0,packInfo:p.unit==='m'?fmt(net,3)+' m netos · '+fmt(gross,3)+' m con merma · '+fmt(calculated*pack,3)+' m de compra'+(packed?' ('+fmt(pack)+' m por unidad)':''):fmt(net,3)+' '+p.unit};
 });
 return {area:0,waste:0,items,installation:true,note:'Compra calculada por longitud o unidades. Los formatos completos se redondean una sola vez por referencia dentro de esta lista. Los precios son estimaciones editables sin IVA; verifica los formatos, cantidades y especificaciones con el instalador.'};
}
function setPiece(s,code){
 const r=masonryFormats.find(x=>String(x[5])===String(code));
 const rec=({Refractario:'fire','Hormigón celular':'thin','Gran formato':'glue',Rasillón:'none'})[r?.[0]];
 s.Format=String(code);s.family=r?family(r):'A medida';
 s.Module=r&&block(r)&&[40,50].includes(r[1])?'nominal':'real';
 s.Bond='normal';s.JointH=({thin:2,fire:3,glue:3,none:0})[rec]??10;
 s.JointV=r?.[0]==='Termoarcilla'?0:s.JointH;
 s.Binder=rec||(['m5','m75','mix'].includes(s.Binder)?s.Binder:'mix');
 s.BinderRate=masonryProducts[s.Binder]?.[3]||1.75;s.Override='';s.Litres='';
}
// Despiece recto con aprovechamiento de tiras iguales, sin girar retales.
function layoutCuts(length,height,width,panel){
 const nx=Math.floor(length/width+1e-8),ny=Math.floor(height/panel+1e-8);
 const rx=length-nx*width,ry=height-ny*panel;
 const right=rx>1e-7,top=ry>1e-7;
 const a=right?Math.max(1,Math.floor(width/rx+1e-8)):1;
 const b=top?Math.max(1,Math.floor(panel/ry+1e-8)):1;
 const corner=right&&top&&ny%a===0&&nx%b===0?1:0;
 const reused=nx*ny+(right?Math.ceil(ny/a):0)+(top?Math.ceil(nx/b):0)+corner;
 return {reused,grid:(nx+Number(right))*(ny+Number(top))}
}
function cutAdvice(s,w,h,faces=1){
 const l=num(s.length),a=num(s.height);
 if(!(l>0&&a>0)||s.mode!=='size'||num(s.open))return '';
 const first=layoutCuts(l,a,w,h),second=layoutCuts(l,a,h,w);
 const rotate=second.reused<first.reused,r=rotate?second:first;
 return ' Despiece orientativo por franjas · '+fmt(100*(rotate?h:w))+' cm en horizontal · '+r.reused*faces+' piezas reutilizando tiras frente a '+r.grid*faces+' sin aprovechar cortes. Sin juntas, merma ni espesor de corte. Revisa la orientación. No cambia la compra.';
}

// Estimación de compra para una estancia rectangular: Pladur T-45/400 1x12,5 N MW.
// Ficha de sistema 421110400: ejes 400 mm, separación máxima de cuelgues 1,10 m,
// fijación perimetral cada 600 mm. Materiales y precios son un presupuesto, no un replanteo.
// https://selector-de-sistemas.pladur.com/Sistemas/Detalle/421110400
function ceilingBill(s,read,gross,push,items){
 if(!['size','direct','saved'].includes(s.mode))throw new RangeError('ceilingWidth');
 const length=read('length',.2,100),width=s.mode==='size'?read('height',.2,100):gross/length;
 if(!(width>=.2&&width<=100))throw new RangeError('ceilingWidth');
 const drop=read('ceilingDrop',5,90);
 const along=s.ceilingDirection==='width'?width:length,across=s.ceilingDirection==='width'?length:width;
 const perimeter=2*(length+width);
 // Contabiliza una línea próxima a cada borde; nunca aumenta la modulación en los extremos.
 const rows=Math.max(1,ceil((across-.20)/.4)+1);
 const hangersPerRow=Math.max(1,ceil((along-.40)/1)+1);
 const hangers=rows*hangersPerRow,segments=ceil(along/3);
 const profiles=rows*segments,joins=rows*(segments-1);
 const clips=2*(ceil(length/3)+ceil(width/3));
 const wallFix=2*(ceil(length/.6)+ceil(width/.6)+2);
 const rodLength=(drop+5)/100; // reserva de regulación; la longitud real depende del anclaje
 const rods=ceil(hangers/Math.max(1,Math.floor(1/(rodLength+.002)+1e-8)));
 // Placas de 2,50 x 1,20: 2,40 m de largo modular aprovechable en el presupuesto;
 // cantidad por superficie + merma, no representa un plano de corte.
 push('Placa de yeso laminado estándar 250×120×1,25 cm',gross/(2.4*1.2),'ud',6.36,10043054);
 push('Perfil T-45 · 3 m',profiles,'ud',3.24);
 push('Clip perimetral T-45 · 3 m',clips,'ud',2.03);
 push('Horquilla T-45',hangers,'ud',.65);
 push('Empalme T-45',joins,'ud',.55);
 push('Varilla roscada M6 · 1 m',rods,'ud',.23);
 push('Tuerca M6 (previsión)',hangers*2,'ud',.05);
 push('Arandela M6 (previsión)',hangers*2,'ud',.04);
 push('Anclaje de suspensión al forjado (según soporte)',hangers,'ud',.65);
 push('Fijación de perfil perimetral (según soporte)',wallFix,'ud',.18);
 push('Tornillos 3,5×25 · caja 500 ud',Math.max(gross*20,(rows+2)*(ceil(along/.17)+1)+2*(ceil(across/.17)+1))/500,'ud',2.95);
 push('Cinta de juntas 50 mm · rollo 150 m',gross*1.3/150,'ud',3.60);
 push('Pasta de juntas · saco 20 kg',gross*.35/20,'saco',11.96);
 push('Banda estanca perimetral · rollo 30 m',perimeter/30,'ud',4.21);
 push('Sellador perimetral compatible · cartucho (previsión)',perimeter/10,'ud',1.57);
 if(s.ceilingInsulate)addInsulation(items,push,gross,insulationPacks.ceiling);
 return 'Estancia rectangular de '+fmt(length,3)+' × '+fmt(width,3)+' m = '+fmt(gross,4)+' m². Perímetro '+fmt(perimeter,3)+' m. '+rows+' líneas de T-45 ('+fmt(rows*along,2)+' m), '+hangers+' cuelgues y '+fmt(hangers*rodLength,2)+' m de varilla antes de merma. Barras estimadas por tramo sin reutilizar recortes. Placas, juntas, sellador y accesorios: rendimientos orientativos. No incluye huecos especiales, refuerzos, luminarias ni otros sistemas.';
}
function compute(s){
 if(installationJob(s.job))return computeInstallation(s);
 const read=(k,min=0,max=1e6)=>{
  const v=number(s[k]);if(!Number.isFinite(v)||v<min||v>max)throw new RangeError(k);
  return v;
 };
 const measured=s.mode==='saved',dimensions=['size','perimeter'].includes(s.mode);
 const waste=read('waste',0,30),opening=measured||s.job==='ceiling'?0:read('open');
 const gross=dimensions?read('length',.001)*read('height',.001):read('area',.0001);
 const area=Number((gross-opening).toFixed(8));
 if(area<=0)throw new RangeError('open');
 let items=[],note='',extra='',work=area;
 const push=(name,quantity,unit,price,ref=null)=>{
  if(quantity>0)items.push({name,quantity,materialUnit:unit,calculated:purchaseQuantity(quantity,waste,unit),referencePrice:price,ref,waste});
 };
 if(isMason(s)){
  for(const k of ['JointH','JointV'])read(k,0,50);
  if(s.Format==='custom')for(const k of ['PieceL','PieceH','PieceT'])read(k,1,500);
  if(s.Binder==='mix'){
   if(s.Sand!=='bulk')read('SandDensity',500,2500);
   if(s.Litres!=='')read('Litres',.001);
  }else if(s.Binder!=='none'){
   if(s.Override!=='')read('Override',.001);else read('BinderRate',.1,5);
  }
  items=masonryBill(s,area,waste);
  if(!items?.length)throw new RangeError('format');
  note=items[0].basis;
  if(s.Binder!=='none'&&items.length===1)throw new RangeError('joints');
 }else if(s.job==='ceiling'){
  note=ceilingBill(s,read,gross,push,items);
 }else if(s.job==='drywall'){
  const [board,bh,price]=boards[s.board],sides=read('sides',1,2);
  const stock=Number(s.profileLength||3); if(![2.5,2.6,2.8,3,3.5,4].includes(stock))throw new RangeError('height');
  const height=read('height',.1,stock),length=dimensions?read('length',.01):(gross+(measured?num(s.structuralOpen):0))/height;
  const spacing=read('spacing',30,80)/100,prof=s.profile;
  const count=ceil(length/spacing)+1,bar=ceil(count/Math.max(1,Math.floor(stock/height)));
  const channels=ceil(length*2/3);
  work=area*sides;
  push('Placa '+board+' cm',work/(1.2*bh),'ud',price,s.board==='wet'?10977540:s.board==='normal'?10043054:null);
  push('Montante '+prof+' mm · '+fmt(stock)+' m',bar,'ud',Math.round(({48:2.4,70:2.95,90:6.60})[prof]*stock/3*100)/100);
  push('Canal '+prof+' mm · 3 m',channels,'ud',({48:2.18,70:3.06,90:5.10})[prof]);
  push('Tornillos 3,5×25',work*20,'ud',.0059);
  push('Tornillos metal-metal',count*2,'ud',.0064);
  push('Cinta de juntas 50 mm',work*.8,'m',.024);
  push('Pasta de juntas',work*.35,'kg',.598);
  push('Banda acústica · rollo 10 m',length*2/10,'ud',8.5);
  if(s.insulate)addInsulation(items,push,area,Number(prof)===48?insulationPacks.wall48:insulationPacks.wall70);
  note=fmt(work)+' m² de placa · '+count+' montantes antes de merma. Estructura estimada para un tramo continuo. Revisa esquinas y refuerzos de huecos.'+cutAdvice(s,1.2,bh,sides);
 }else if(tiles(s)){
  const product=tileProduct(s),spacing=s.tileSpacing||'none';
  if(!tileFormats.includes(s.texture)&&!product)throw new RangeError('tileFormat');
  if(!product&&s.texture==='custom'&&!validCeramicDimensions(s))throw new RangeError('tileDimensions');
  const [w,h]=product?[product.w,product.h]:s.texture==='custom'?ceramicDimensions(s):s.texture.split('x').map(Number);
  const pack=product?product.pack:s.pack===''?0:read('pack',1,10000);
  if(!Number.isInteger(pack))throw new RangeError('pack');
  const manualCoverage=!product&&s.tileManualCoverage!==''&&s.tileManualCoverage!==undefined?read('tileManualCoverage',.0001,10000):0;
  if(manualCoverage&&!pack)throw new RangeError('tileManualCoverage');
  const coverage=product?product.coverage:pack?(manualCoverage||pack*w*h/10000):0;
  const perPiece=coverage?coverage/pack:w*h/10000;
  const units=ceil(area*(1+waste/100)/perPiece);
  const boxes=pack?ceil(area*(1+waste/100)/coverage):0,buy=boxes?boxes*pack:units;
  const bought=Number((boxes?boxes*coverage:buy*perPiece).toFixed(6));
  const size=fmt(w,4)+'×'+fmt(h,4)+' cm';
  if(product){
   push(product.name+' · caja '+fmt(coverage,4)+' m²',area/coverage,'ud',product.price,Number(s.tileProduct));
   items[0].calculated=boxes;
   items[0].tileBoxArea=coverage;
  }else{
   const customName=String(s.tileManualName||'').trim(),manualFamily=tileFamilies[s.tileManualFamily];
   const comparable=availableTiles(s).map(([,p])=>p).filter(p=>p.family===s.tileManualFamily);
   const exact=comparable.filter(p=>Math.abs(p.w-w)<.001&&Math.abs(p.h-h)<.001);
   const rates=(exact.length?exact:comparable).map(p=>p.price/p.coverage).sort((a,b)=>a-b);
   const rate=rates.length?Math.round(rates[Math.floor(rates.length/2)]*100)/100:floor(s)?12:10;
   push((customName||manualFamily||(floor(s)?'Baldosa':'Azulejo'))+' '+size,area,'m²',rate);
   items[0].calculated=bought;
  }
  extra=fmt(units,0)+' piezas previstas · '+(pack?fmt(boxes,0)+' cajas de '+(product?'aprox. ':'')+pack+' ('+fmt(buy,0)+(product?' piezas aprox.)':' piezas)'):'sin redondeo por caja')+' · '+fmt(bought,4)+' m² de compra';
  items[0].packInfo=extra+(product?' · Precio por caja. Piezas estimadas por formato; confirma en el embalaje.':' · Precio por m² comprado.');
  const addLength=(k)=>s[k]===''||s[k]===undefined?0:read(k,0,100000);
  const skirting=floor(s)?addLength('tileSkirtingLength'):0;
  let skArea=0,skGrout=0;
  if(skirting){
   const piece=read('tileSkirtingPiece',1,500),height=read('tileSkirtingHeight',1,50),piecesPerPack=read('tileSkirtingPack',1,1000);
   if(!Number.isInteger(piecesPerPack))throw new RangeError('tileSkirtingPack');
   const perPack=piece/100*piecesPerPack;
   push('Rodapié '+fmt(height)+'×'+fmt(piece)+' cm · pack '+piecesPerPack,skirting/perPack,'ud',12/2.4*perPack);
   items.at(-1).packInfo=fmt(skirting)+' m lineales netos · '+fmt(items.at(-1).calculated*perPack)+' m lineales de compra. Precio orientativo por pack.';
   skArea=skirting*height/100;
   skGrout=skArea; // el consumo aproximado se aplica solo a la superficie del rodapié.
  }
  const glueRate=read('glueRate',.01),backRate=s.tileDouble?read('tileBackRate',.01):0;
  const kg=(area+skArea)*glueRate+area*backRate;
  push('Adhesivo '+s.glue+' · 25 kg',kg/25,'saco',glues[s.glue],({C1:25118682,C2TES1:25115276})[s.glue]);
  const joint=jointWidth(s)||read('tileJointWidth',.5,20);
  let groutKg;
  if(s.tileGroutMode==='auto'){
   const depth=read('tileJointDepth',1,30),factor=read('tileGroutFactor',.5,3);
   groutKg=area*groutRate(w,h,joint,depth,factor)+(skirting?skGrout*groutRate(read('tileSkirtingPiece',1,500),read('tileSkirtingHeight',1,50),joint,depth,factor):0);
  }else groutKg=(area+skGrout)*read('grout');
  push('Rejuntado · 5 kg',groutKg/5,'saco',7.02,25118307);
  const clipRate=(clipsPerEdge(w)+clipsPerEdge(h))/perPiece;
  if(spacing.startsWith('cross')){
   const refs={cross2:[10482612,1.74],cross3:[10482626,2.02],cross5:[10482654,1.90]},spec=refs[spacing];
   if(!spec)throw new RangeError('format');
   const count=area/perPiece*read('tileCrossPerPiece',.1,10)+(skirting?skirting/(read('tileSkirtingPiece',1,500)/100)*2:0);
   push('Crucetas '+joint+' mm · bolsa 300 ud',count/300,'ud',spec[1],spec[0]);
   items.at(-1).packInfo=fmt(ceil(count*(1+waste/100)),0)+' separadores previstos incluida merma · '+fmt(items.at(-1).calculated,0)+' bolsas de 300 ud.';
  }else if(spacing.startsWith('level')){
   const spec={level2:[10922814,22.27],level3:[10922821,23.14]}[spacing];
   if(!spec)throw new RangeError('format');
   const count=area*clipRate;
   push('Calzos nivelación '+joint+' mm · bolsa 500 ud',count/500,'ud',spec[1],spec[0]);
   items.at(-1).packInfo=fmt(ceil(count*(1+waste/100)),0)+' calzos previstos con merma · '+fmt(clipRate,2)+' ud/m². No incluye el rodapié.';
  }
  // Cuñas reutilizables: compra opcional e independiente del ancho de junta o de la compra de calzos.
  if(s.tileWedges){
   const working=s.tileWorkArea===''?area:read('tileWorkArea',.01,area);
   push('Cuñas reutilizables · bolsa 300 ud',working*clipRate/300,'ud',17.36,25100809);
   items.at(-1).packInfo='Para '+fmt(working)+' m² trabajados simultáneamente. Comprueba compatibilidad con tus calzos; puedes reutilizarlas.';
  }
  if(s.tilePliers&&(spacing.startsWith('level')||s.tileWedges)){push('Alicate de nivelación compatible',1,'ud',20);items.at(-1).calculated=1;}
  const trim=addLength('tileTrimLength');
  if(trim){
   const bar=read('tileTrimBar',.1,10);
   push('Cantonera / perfil cerámico · barra '+fmt(bar)+' m',trim/bar,'ud',2.4*bar);
   items.at(-1).packInfo=fmt(trim)+' m lineales de remate · '+fmt(items.at(-1).calculated*bar)+' m de compra (revisa cortes y espesor de baldosa).';
  }
  const seal=addLength('tileSealLength');
  if(seal){
   const yieldM=read('tileSealYield',.1,100);
   push('Sellador elástico compatible · cartucho 300 ml',seal/yieldM,'ud',3.50);
   items.at(-1).packInfo=fmt(seal)+' m lineales · rendimiento indicado '+fmt(yieldM)+' m/cartucho.';
  }
  note=items[0].packInfo+' Adhesivo: '+fmt(kg,3)+' kg · Rejuntado: '+fmt(groutKg,3)+' kg antes de merma. Los consumos son previsiones; confirma ficha del producto, soporte y juntas.'+cutAdvice(s,w/100,h/100);
 }else if(s.job==='render'){
  const depth=read('renderDepth',.01,100),volume=area*depth/100;
  if(s.renderType==='site'){
   const parts=Number(String(s.renderMix).split(':')[1]);
   if(![3,4,5,6].includes(parts)||!String(s.renderMix).startsWith('1:'))throw new RangeError('renderMix');
   const cementVolume=volume*read('renderDryFactor',1,2)/(1+parts),sandVolume=cementVolume*parts;
   const cementKg=cementVolume*read('renderCementDensity',500,2000);
   cementBill(push,cementKg,s.renderCementType,read('renderCementPack',1,1000));
   const sandDensity=s.renderSandFormat==='bulk'?0:read('renderSandDensity',500,2500);
   aggregateBill(push,sandVolume,'sand',s.renderSandGrade,s.renderSandFormat,sandDensity);
   note=fmt(volume,4)+' m³ de mortero antes de merma · '+fmt(cementKg,2)+' kg de cemento y '+fmt(sandVolume,4)+' m³ de arena suelta. Mezcla '+s.renderMix+' por volumen, con factor seco '+fmt(s.renderDryFactor)+'. Estimación de compra; verifica dosificación y rendimiento adecuados al soporte.';
  }else{
   const product=renderProducts[s.renderType];if(!product)throw new RangeError('renderType');
   const kg=area*depth*read('renderRate',.01,100);packedProduct(push,product,kg,read('renderPack',1,1000));
   note=fmt(kg)+' kg antes de merma · confirma el consumo y espesor de la ficha técnica.';
  }
 }else if(s.job==='gypsum'){
  const product=gypsumProducts[s.gypsumType];if(!product)throw new RangeError('gypsumType');
  const size=read('gypsumPack',1,1000),depth=read('gypsumDepth',.01,100),rate=read('gypsumRate',.01,100);
  const kg=area*depth*rate;
  if(s.gypsumLegacyName&&s.gypsumType==='normal'&&size===17)push('Yeso · 17 kg',kg/17,'saco',1.41,10975314);
  else packedProduct(push,product,kg,size,s.gypsumType==='normal'&&size===17?10975314:null);
  note=fmt(kg)+' kg de '+product.name.toLowerCase()+' antes de merma.';
  if(s.gypsumFinish&&s.gypsumType!=='fine'){
   const finishKg=area*read('gypsumFinishDepth',.01,2)*read('gypsumFinishRate',.01,100);
   packedProduct(push,gypsumProducts.fine,finishKg,read('gypsumFinishPack',1,1000));
   note+=' Acabado fino: '+fmt(finishKg)+' kg antes de merma.';
  }
  note+=' Revestimientos interiores: comprueba el uso, espesor y rendimiento del producto.';
 }else if(s.job==='concrete'){
  const vol=area*read('depth',.1)/100;
  if(s.concreteType==='plant')push('Hormigón preparado',vol,'m³',115);
  else if(s.concreteType==='dry'){
   const size=read('concreteDryPack',1,1000),kg=vol*read('concreteDryRate',100,3500);
   packedProduct(push,{name:'Hormigón seco predosificado',price:2.3},kg,size);
  }else if(s.concreteType==='site'||s.concreteType==='mixed'){
   cementBill(push,vol*read('cement',.1,2000),s.concreteCementType,read('concreteCementPack',1,1000));
   if(s.concreteType==='site'){
    aggregateBill(push,vol*read('sand',.001,5),'sand',s.concreteSandGrade,s.concreteSandFormat,s.concreteSandFormat==='bulk'?0:read('concreteSandDensity',500,2500));
    aggregateBill(push,vol*read('gravel',.001,5),'gravel',s.concreteGravelGrade,s.concreteGravelFormat,s.concreteGravelFormat==='bulk'?0:read('concreteGravelDensity',500,2500));
   }else aggregateBill(push,vol*read('concreteMixedVolume',.001,5),'mixed',s.concreteMixedGrade,s.concreteMixedFormat,s.concreteMixedFormat==='bulk'?0:read('concreteMixedDensity',500,2500));
  }else throw new RangeError('concreteType');
  note=fmt(vol,3)+' m³ antes de merma. '+(s.concreteType==='plant'?'Sin transporte ni bombeo.':s.concreteType==='dry'?'Rendimiento de saco editable según ficha técnica.':'Los consumos son datos de compra, no una resistencia garantizada. Usa la dosificación prescrita para tu proyecto.');
 }

 if(!items.length||items.some(x=>!Number.isFinite(x.calculated)||x.calculated<=0))throw new RangeError('format');
 return {area,items,work,note,waste};
}
const iconPaths={
 brick:'M2 5h20v14H2zM2 12h20M12 5v7M7 12v7M17 12v7',
 block:'M2 8l12-5 8 4v9l-12 5-8-4zM2 8l8 4 12-5M10 12v9M7 8l2-1M13 6l2-1',
 drywall:'M4 20V4h12v16zM8 8v.2M12 8v.2M8 16v.2M12 16v.2M20 6v12',
 ceiling:'M2 4h20M6 4v9M12 4v9M18 4v9M2 13h20v4H2zM5 19h14',
 tileWall:'M3 3h18v18H3zM3 12h18M12 3v18',
 tileFloor:'M12 3l10 9-10 9-10-9zM7 7.5l10 9M7 16.5l10-9',
 render:'M3 13l15-8 3 12-18 2zM8 10l-2-5 5-2 2 4',
 gypsum:'M3 15h18v5H3zM7 15V8h10v7M6 4h12',
 concrete:'M4 6h16l-2 15H6zM8 6a4 4 0 0 1 8 0M9 10v6M15 10v6'
};
const svg=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+iconPaths[k]+'"/></svg>';
const btn=(a,t,c='',val='')=>'<button type="button" class="'+c+'" data-mc="'+a+'" data-key="'+esc(val)+'">'+t+'</button>';
const blockName=r=>r[0]==='Bloque gris'?pieceTitle(r):masonryLabel(r);
const options=(pairs,v)=>pairs.map(([id,text])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(text)+'</option>').join('');
const pairs=values=>values.map(v=>[v,v]);
const buttons=(s,k,values)=>'<div class="mc-tabs">'+values.map(([id,label])=>btn(k,esc(label),String(s[k])===id?'on':'',id)).join('')+'</div>';
// Miniaturas orientativas por familia: atlas locales, sin dependencias ni marcas.
const masonryPhotoIndex={'Hueco sencillo':0,'Hueco doble':1,'Hueco triple':2,'Supermahón':3,'Perforado':4,'Macizo perforado':5,'Tosco':6,'Gero':7,'Macizo':8,'Rústico':9,'Cara vista':10,'Klinker':11,'Termoarcilla':12,'Bloque liso blanco':17,'Bloque split blanco':18,'Bloque split crema':19,'Bloque split albero':20,'Bloque hidrófugo':21,'Bloque ligero':22,'Bloque tapado':23,'Bloque ciego':24,'Bloque semitapado':25,'Hormigón celular':26,'Refractario':27,'Gran formato':28,'Rasillón':29,'Acústico':4};
const masonryPhoto=r=>r?['masonry',r[0]==='Bloque gris'?(r[3]<=12?13:r[3]<=16?14:r[3]<=23?15:16):masonryPhotoIndex[r[0]]]:null;
const supplyPhoto=i=>Number.isInteger(i)?['supplies',i]:null;
const drywallPhoto=i=>Number.isInteger(i)?['drywall',i]:null;
const tileFamilyPhoto={blanca:18,roja:19,gres:20,gresExt:22,porcel:21,porcelExt:22};
function ceramicPhoto(p){
 if(!p)return null;
 const tags=p.tags||[];
 // Las imágenes de acabados no representan el modelo exacto del almacén.
 return supplyPhoto(tags.includes('madera')?24:tags.includes('mármol')?23:tags.includes('piedra')?25:tags.includes('cemento')?26:(tags.includes('decorativo')||tags.includes('hidráulico'))?27:tileFamilyPhoto[p.family]);
}
const materialPhotoKeys=new Set(['installFamily','installProduct','family','Format','Binder','Sand','board','profile','tileManualFamily','tileProduct','glue','tileSpacing','renderType','gypsumType','concreteType','renderCementType','concreteCementType','renderSandGrade','concreteSandGrade','concreteGravelGrade','concreteMixedGrade']);
function choicePhoto(s,key,val){
 if(key==='installProduct')return installationPhoto(INSTALL_PRODUCTS[val]);
 if(key==='installFamily')return installationPhoto(installationStateProducts(s,val)[0]);
 if(key==='family'){
  const selected=masonryFormats.find(r=>String(r[5])===String(s.Format)&&family(r)===val);
  return masonryPhoto(selected||masonryFormats.find(r=>family(r)===val));
 }
 if(key==='Format')return masonryPhoto(masonryFormats.find(r=>String(r[5])===String(val)));
 if(key==='tileProduct')return ceramicPhoto(tileCatalog[val]);
 if(key==='tileManualFamily')return supplyPhoto(tileFamilyPhoto[val]);
 if(key==='board')return supplyPhoto(val==='fire'?14:['wet','short'].includes(val)?13:12);
 if(key==='profile')return drywallPhoto(({48:0,70:1,90:2})[val]);
 if(key==='Binder')return val==='none'?null:supplyPhoto(val==='mix'?8:['thin','glue'].includes(val)?28:7);
 if(key==='Sand')return supplyPhoto(2);
 if(key==='glue')return supplyPhoto(28);
 if(key==='tileSpacing')return val==='none'?null:supplyPhoto(29);
 if(key==='renderType')return supplyPhoto(val==='site'?8:7);
 if(key==='gypsumType')return supplyPhoto(9);
 if(key==='concreteType')return supplyPhoto(val==='dry'?11:val==='mixed'?6:val==='site'?5:10);
 if(key.endsWith('CementType'))return supplyPhoto(val==='white'?1:0);
 if(key.endsWith('SandGrade'))return supplyPhoto(val==='fine'?2:3);
 if(key.endsWith('GravelGrade'))return supplyPhoto(val==='medium'?5:4);
 if(key.endsWith('MixedGrade'))return supplyPhoto(6);
 return null;
}
function materialThumb(photo){
 if(photo?.[0]==='shower'&&[0,1].includes(photo[1]))return '<span class="mc-material-thumb mc-shower" style="--mc-photo-x:'+(photo[1]*100)+'%;--mc-photo-y:0%" aria-hidden="true"></span>';
 if(!photo||!['masonry','supplies','drywall','installations'].includes(photo[0])||!Number.isInteger(photo[1])||photo[1]<0||photo[1]>=30)return '';
 const [sheet,i]=photo;
 return '<span class="mc-material-thumb mc-'+sheet+'" style="--mc-photo-x:'+(i%6*20)+'%;--mc-photo-y:'+(Math.floor(i/6)*25)+'%" aria-hidden="true"></span>';
}
function visualOptions(s,key,values){
 return values.map(([val,title])=>'<button type="button" class="mc-photo-option" data-mc="visual-select" data-field="'+esc(key)+'" data-key="'+esc(val)+'" aria-pressed="'+(String(val)===String(s[key]))+'">'+materialThumb(choicePhoto(s,key,val))+'<span>'+esc(title)+'</span></button>').join('');
}
function visualSummary(s,key,values){
 const item=values.find(([v])=>String(v)===String(s[key]))||values[0];
 return item?materialThumb(choicePhoto(s,key,item[0]))+'<span>'+esc(item[1])+'</span>':'<span>Sin opciones</span>';
}
function visualMaterialSelect(s,key,title,values,wide){
 return '<div class="mc-visual-wrap '+(wide?'wide':'')+'"><span class="mc-visual-label" id="mc-photo-label-'+key+'">'+esc(title)+'</span>'+
 '<span hidden class="mc-native-select"><select name="'+key+'">'+options(values,s[key])+'</select></span>'+
 '<details class="mc-visual-select" data-visual-field="'+key+'"><summary aria-describedby="mc-photo-label-'+key+'">'+visualSummary(s,key,values)+'</summary>'+
 '<div class="mc-photo-options">'+visualOptions(s,key,values)+'</div></details></div>';
}
function materialLinePhoto(x){
 const install=installationProductForRecord(x);if(install)return installationPhoto(install);
 const r=masonryFormats.find(r=>String(r[5])===String(x.ref))||masonryFormats.find(r=>String(x.name)===masonryLabel(r));
 if(r)return masonryPhoto(r);
 if(tileCatalog[x.ref])return ceramicPhoto(tileCatalog[x.ref]);
 const n=genericMaterialName(x.name).toLowerCase();
 if(/cemento blanco/.test(n))return supplyPhoto(1);
 if(/^cemento gris|^cemento\b/.test(n))return supplyPhoto(0);
 if(/^mezcla de (arena|áridos)/.test(n))return supplyPhoto(6);
 if(/^arena\b/.test(n))return supplyPhoto(n.includes('0–4')?3:2);
 if(/^grava\b/.test(n))return supplyPhoto(n.includes('12–20')?5:4);
 if(/^hormigón (seco|preparado)/.test(n))return supplyPhoto(n.includes('seco')?11:10);
 if(/^mortero cola|^adhesivo|^pegamento/.test(n))return supplyPhoto(28);
 if(/^mortero|^revoco/.test(n))return supplyPhoto(7);
 if(/^yeso |^pasta de agarre/.test(n))return supplyPhoto(9);
 if(/^placa /.test(n))return supplyPhoto(/fuego/.test(n)?14:/hidrófug|húmed/.test(n)?13:12);
 // Cada componente del tabique y del techo tiene su propia miniatura; no confundir canal con montante.
 if(/^perfil t-45/.test(n))return drywallPhoto(5);
 if(/^clip perimetral t-45/.test(n))return drywallPhoto(6);
 if(/^horquilla t-45/.test(n))return drywallPhoto(7);
 if(/^empalme t-45/.test(n))return drywallPhoto(8);
 if(/^varilla roscada/.test(n))return drywallPhoto(9);
 if(/^tuerca\b/.test(n))return drywallPhoto(10);
 if(/^arandela\b/.test(n))return drywallPhoto(11);
 if(/^anclaje de suspensión/.test(n))return drywallPhoto(12);
 if(/^fijación de perfil/.test(n))return drywallPhoto(13);
 if(/^montante\b/.test(n))return drywallPhoto(3);
 if(/^canal\b/.test(n))return drywallPhoto(4);
 if(/tornillo.*metal-metal/.test(n))return drywallPhoto(15);
 if(/tornillo/.test(n))return drywallPhoto(14);
 if(/cinta de juntas/.test(n))return drywallPhoto(16);
 if(/^pasta de juntas/.test(n))return drywallPhoto(17);
 if(/^banda acústica/.test(n))return drywallPhoto(18);
 if(/^banda estanca/.test(n))return drywallPhoto(19);
 if(/^sellador/.test(n))return drywallPhoto(20);
 if(/lana mineral/.test(n))return drywallPhoto(n.includes('40 mm')?21:n.includes('60 mm')?22:23);
 if(/^rodapié/.test(n))return drywallPhoto(26);
 if(/^cantonera/.test(n))return drywallPhoto(27);
 if(/^alicate de nivelación/.test(n))return drywallPhoto(28);
 if(/^rejuntado/.test(n))return drywallPhoto(29);
 if(/perfil|maestra/.test(n))return supplyPhoto(15);
 if(/cruceta|calzo|cuña/.test(n))return supplyPhoto(29);
 if(/porcelánico|gres|azulejo|baldosa|cerámica/.test(n)){
  const family=n.includes('porcelánico')?(n.includes('exterior')?'porcelExt':'porcel'):n.includes('pasta roja')?'roja':n.includes('pasta blanca')?'blanca':n.includes('exterior')?'gresExt':'gres';
  return ceramicPhoto({family,tags:['madera','mármol','piedra','cemento','decorativo'].filter(t=>n.includes(t))});
 }
 return null;
}
function componentIndex(s,x){
 const prefixes=s.job==='ceiling'?['Placa ','Perfil T-45','Clip perimetral','Horquilla','Empalme','Varilla','Tuerca','Arandela','Anclaje','Fijación','Tornillos','Cinta','Pasta','Banda','Sellador','Lana']:s.job==='drywall'?['Placa ','Montante','Canal','Tornillos 3','Tornillos metal','Cinta','Pasta','Banda','Lana']:[];
 return prefixes.findIndex(p=>x.name.startsWith(p));
}
function componentExcluded(s,x){const i=componentIndex(s,x);return i>=0&&s.componentExclusions?.[s.job]?.[i]===true;}
function systemComponents(s){
 const ceiling=s.job==='ceiling';
 // Las cantidades y la compra siguen dependiendo exclusivamente del cálculo original.
 const components=ceiling?[
  ['Placa de yeso laminado',supplyPhoto(12)],['Perfil T-45',drywallPhoto(5)],['Clip perimetral T-45',drywallPhoto(6)],['Horquilla T-45',drywallPhoto(7)],['Empalme T-45',drywallPhoto(8)],
  ['Varilla roscada M6',drywallPhoto(9)],['Tuerca M6',drywallPhoto(10)],['Arandela M6',drywallPhoto(11)],['Anclaje de suspensión',drywallPhoto(12)],['Fijación perimetral',drywallPhoto(13)],
  ['Tornillos de placa',drywallPhoto(14)],['Cinta de juntas',drywallPhoto(16)],['Pasta de juntas',drywallPhoto(17)],['Banda estanca',drywallPhoto(19)],['Sellador perimetral',drywallPhoto(20)],
  ['Lana mineral de 50 mm'+(s.ceilingInsulate?'':' (opcional)'),drywallPhoto(23)]
 ]:[
  ['Placa '+(boards[s.board]?.[0]||'estándar'),choicePhoto(s,'board',s.board)],['Montante C · '+s.profile+' mm',drywallPhoto(3)],['Canal U · '+s.profile+' mm',drywallPhoto(4)],['Tornillos de placa',drywallPhoto(14)],['Tornillos metal-metal',drywallPhoto(15)],
  ['Cinta de juntas',drywallPhoto(16)],['Pasta de juntas',drywallPhoto(17)],['Banda acústica',drywallPhoto(18)],['Lana mineral de '+(Number(s.profile)===48?'40':'60')+' mm'+(s.insulate?'':' (opcional)'),drywallPhoto(Number(s.profile)===48?21:22)]
 ];
 return '<details class="wide mc-system-components" '+(s.systemComponentsOpen?'open':'')+'><summary>Ver componentes del '+(ceiling?'techo':'tabique')+'</summary><div class="mc-system-list">'+components.map(([title,photo],i)=>'<label class="mc-system-item" style="display:flex;flex-direction:row;align-items:center;justify-content:flex-start;text-align:left;gap:8px;font-weight:normal">'+materialThumb(photo)+'<span style="flex:1">'+esc(title)+'</span><input type="checkbox" aria-label="Comprar '+esc(title)+'" data-component-buy="'+i+'" style="width:22px;height:22px;flex:none" '+(s.componentExclusions?.[s.job]?.[i]?'':'checked')+'></label>').join('')+'</div></details>';
}
function installationFields(s,d){
 normalizeInstallation(s);
 const p=INSTALL_PRODUCTS[s.installProduct],m=measurements(d).find(x=>x.id===s.measurement),compatible=installationMeasurementUnit(m)===p.unit;
 const input=(key,title,placeholder='')=>'<label>'+title+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="12" name="'+key+'" value="'+esc(s[key]??'')+'" placeholder="'+placeholder+'"></label>';
 const select=(key,title,values)=>'<label class="wide">'+title+'<select name="'+key+'">'+options(values,s[key])+'</select></label>';
 const shownName=s.installName??(p.freeEntry?'':p.name),shownPrice=s.installUnitPrice??(p.freeEntry?'':installRefPrice(s,d,p));
 return '<h4>'+jobs[s.job]+' · Materiales</h4><small>Selecciona el material, la medida y cuántos necesitas. Fotos orientativas por familia cuando hay una imagen representativa.</small>'+
 '<div class="mc-grid">'+select('measurement','Medición de esta obra (opcional)',[['','Sin vincular'],...measurements(d).filter(x=>installationMeasurementUnit(x)).map(x=>[x.id,x.name+' · '+fmt(x.result)+' '+x.unit])])+
 visualMaterialSelect(s,'installFamily','Familia de materiales',Object.entries(installationFamilies(s)),true)+
 visualMaterialSelect(s,'installProduct','Material y medida',installationStateProducts(s,s.installFamily).map(x=>[x.id,x.showerPhoto!=null||x.freeEntry?x.name:x.name+' · '+euros(x.price)+' / '+x.unit]),true)+
 '<label class="wide">Nombre del material (marca y modelo opcionales)<input name="installName" type="text" maxlength="120" value="'+esc(shownName)+'" placeholder="'+esc(p.name)+'"></label>'+
 (p.dimensions?'<label>'+(p.showerPhoto===0?'Largo':'Ancho')+' (cm)<input name="installDimA" type="text" inputmode="decimal" maxlength="8" value="'+esc(s.installDimA??p.dimensions[0])+'"></label><label>'+(p.showerPhoto===0?'Ancho':'Alto')+' (cm)<input name="installDimB" type="text" inputmode="decimal" maxlength="8" value="'+esc(s.installDimB??p.dimensions[1])+'"></label>':'')+
 (p.unit==='m'?select('installPack','Formato de compra',p.packs.map(n=>[n,n===1?'Por metro suelto':'Formato completo de '+n+' m · '+euros(cents(p.price*n))])):'')+
 '<label class="wide">Precio de compra sin IVA (€ / '+(Number(s.installPack)>1?'formato':p.unit)+')<input name="installUnitPrice" type="text" inputmode="decimal" maxlength="12" value="'+esc(String(shownPrice).replace('.',','))+'"></label>'+
 input('installAmount',p.unit==='m'?'Longitud por tramo (m)':p.unit==='ud'?'Unidades por grupo':'Cantidad por grupo ('+p.unit+')',p.unit==='m'?'Ej. 12,5':'Ej. 3')+input('installRepeat','Tramos / grupos','1')+
 (p.unit==='m'?input('installWaste','Merma (%)','5'):'')+
 (m?'<div class="wide">'+(compatible?btn('installUseMeasure','Usar '+fmt(m.result)+' '+m.unit+' de la medición','mc-link'):'<small>La unidad de esta medición no coincide con este material. Introduce su cantidad manualmente.</small>')+'</div>':'')+
 '<div class="wide">'+btn('installAdd',s.installEditing?'Actualizar material':'Añadir material a la lista','mc-main')+btn('installCancel','Limpiar entrada','mc-link')+'</div></div>'+
 (s.installRows.length?'<div class="mc-install-list"><h4>Materiales añadidos · '+s.installRows.length+'</h4>'+s.installRows.map(r=>{const x=INSTALL_PRODUCTS[r.product];return '<div class="mc-row"><div class="mc-material-name">'+materialThumb(installationPhoto(x))+'<b>'+esc(x?installRowName(x,r):'Material no disponible')+'</b></div><small>'+fmt(r.amount,3)+' '+(x?.unit||'')+' × '+fmt(r.repeat)+(x?.unit==='m'?' · '+fmt(r.waste)+' % merma'+(r.pack>1?' · formato '+fmt(r.pack)+' m':''):'')+(r.measured?' · Medición vinculada':'')+' · '+euros(installRefPrice(s,d,x,r))+' / '+(r.pack>1?'formato':x.unit)+'</small><div class="mc-actions">'+btn('installEdit','Editar','mc-link',r.id)+btn('installDelete','Quitar','mc-danger',r.id)+'</div></div>'}).join('')+'</div>':'')+
  (s.job==='miscellaneous'?'<small>Escribe el nombre exacto de cualquier material y su precio de compra. Para un trabajo no catalogado, utiliza Otro trabajo en Mano de obra.</small>':s.job==='bathroom'?'<small>Comprueba las medidas y el modelo antes de comprar.</small>':'<small>Las secciones, protecciones, diámetros y compatibilidad los determina el profesional. Esta lista no dimensiona ni comprueba instalaciones.</small>');
}
function fields(s,d){
 if(installationJob(s.job))return installationFields(s,d);
 const label=(title,body,wide=true)=>'<label class="'+(wide?'wide':'')+'">'+title+body+'</label>';
 const input=(key,title,placeholder='',wide=false,type='decimal')=>label(title,'<input autocomplete="off" type="text" inputmode="'+type+'" maxlength="'+(type==='text'?65:12)+'" name="'+key+'" value="'+esc(s[key]??'')+'" placeholder="'+esc(placeholder)+'">',wide);
 const select=(key,title,values,wide=true)=>materialPhotoKeys.has(key)?visualMaterialSelect(s,key,title,values,wide):label(title,'<select name="'+key+'">'+options(values,s[key])+'</select>',wide);
 const settings=(body,summary='Ajustes avanzados')=>'<details class="wide mc-more" '+(s.more?'open':'')+'><summary>'+summary+'</summary><div class="mc-grid">'+body+'</div></details>';
 const saved=measurements(d),isFloor=floor(s);
 const modes=s.job==='ceiling'?[['size','Largo × ancho'],['direct','m² + lado'],['saved','Medición']]:[['direct','m² directos'],['size',isFloor?'Largo × ancho':'Largo × alto'],['saved','Medición']];
 if(!isFloor&&!tiles(s))modes.push(['perimeter','Perímetro']);
 let dims='';
 if(s.mode==='saved'){
  dims=select('measurement','Medición de la obra',[['','Elegir medición'],...saved.map(m=>[m.id,m.name+' · '+fmt(m.result)+' '+m.unit])]);
  dims+='<small class="wide">'+(s.measurement?'Se usan los m² netos guardados, sin volver a restar huecos.':'Para usar dimensiones, selecciona una medición o introduce los m² directamente.')+'</small>';
 }else{
  dims=s.mode==='direct'?input('area','Superficie (m²)','Ej. 11,33',true):
   input('length',s.mode==='perimeter'?'Perímetro (m)':'Largo (m)','4,50')+input('height',isFloor?'Ancho (m)':'Alto (m)','2,50');
  if(s.job!=='ceiling')dims+=input('open',isFloor?'Descontar (m²)':'Huecos (m²)','0');
 }
 if(s.job==='ceiling'){
  if(s.mode!=='size')dims+=input('length','Medida de uno de los lados del techo (m)','Ej. 4,50',true)+'<small class="wide">Mide de pared a pared (no la altura). La aplicación calcula el otro lado a partir de los m². Solo para techos rectangulares. Divide las formas irregulares en tramos y revisa sus perímetros.</small>';
  else dims+='<small class="wide">Mide el largo y ancho de una sola estancia rectangular; la altura de la habitación no interviene en la superficie.</small>';
 }
 if(s.job==='drywall'&&['direct','saved'].includes(s.mode))dims+=input('height','Alto (m)','2,50');
 dims+=input('waste','Merma (%)','0 a 30');
 let body='',more='';
 if(isMason(s)){
  const all=masonryFormats.filter(r=>block(r)===(s.job==='block'));
  const selected=all.filter(r=>family(r)===s.family);
  const fam=[...new Set(all.map(family))];
  body='<div class="wide mc-find"><input type="search" name="query" placeholder="Buscar por nombre o medida" aria-label="Buscar pieza" autocomplete="off" value=""><div id="mcMatches" hidden></div></div>';
  const stars=all.filter(r=>favorites().includes(String(r[5])));
  if(stars.length)body+='<div class="wide mc-stars">'+stars.map(r=>btn('piece',materialThumb(masonryPhoto(r))+'<span>★ '+esc(blockName(r))+'</span>','mc-photo-result',r[5])).join('')+'</div>';
  body+=select('family','Familia',pairs([...fam,'A medida']));
  if(s.Format==='custom'){
   body+=input('PieceName','Nombre de la pieza','Ej. Bloque especial',true,'text')+input('PieceL','Largo (cm)')+input('PieceH','Alto (cm)')+input('PieceT','Espesor (cm)');
  }else{
   body+=select('Format','Largo × alto × espesor',selected.map(r=>[r[5],blockName(r)]));
   const row=selected.find(r=>String(r[5])===s.Format);
   body+='<div class="wide mc-line"><small>'+(s.Module==='real'?'Medida real':'Con junta incluida')+'</small>'+btn('favorite',favorites().includes(s.Format)?'★ Quitar':'☆ Favorito','mc-link')+'</div>';
  }
  body+=select('Binder','Agarre',[['mix','Cemento y arena'],...Object.entries(masonryProducts).filter(([,p])=>p.length>3).map(([k,p])=>[k,p[0]]),['none','Solo piezas']]);
  if(s.Binder==='mix')body+=select('Sand','Arena',[['small','Sacos de 25 kg'],['big','Sacas de 1.000 kg'],['bulk','Granel (m³)']]);
  more=select('Bond','Colocación',[['normal','Como se indica'],['rotate','Intercambiar alto y espesor'],['header','A tizón · girar largo y espesor']])+
   select('Module','Medidas',[['real','Reales · sumar juntas'],['nominal','Modulares · junta incluida']])+
   input('JointH','Junta horizontal (mm)')+input('JointV','Junta vertical (mm)');
  if(s.Binder==='mix')more+=select('Mix','Cemento : arena (volumen)',pairs(['1:3','1:4','1:5','1:6']))+(s.Sand!=='bulk'?input('SandDensity','Arena (kg/m³)','',true):'')+input('Litres','Mortero según ficha (l/m²)','Automático por juntas',true);
  else if(s.Binder!=='none')more+=input('BinderRate','Consumo (kg/l)','',true)+input('Override','Consumo según ficha (kg/m²)','Automático por juntas',true);
 }else if(s.job==='ceiling'){
  body='<div class="wide mc-system-heading">'+materialThumb(drywallPhoto(25))+'<div><strong>Techo continuo suspendido · T-45 / 400</strong><small>Una placa N de 12,5 mm · interior seco · horquillas y varilla M6 · acabado de juntas Q2.</small></div></div>'+
   input('ceilingDrop','Descuelgue (cm)','Ej. 20',false)+select('ceilingDirection','Sentido de perfiles',[['length','A lo largo'],['width','A lo ancho']],false)+
   '<label class="wide mc-check"><input type="checkbox" name="ceilingInsulate" '+(s.ceilingInsulate?'checked':'')+'> '+materialThumb(drywallPhoto(23))+'<span>Añadir lana mineral de 50 mm</span></label>'+systemComponents(s)+
   '<small class="wide">Estimación de compra, no dimensionamiento estructural. Verifica soporte, anclajes, distancias, juntas y cargas antes de ejecutar. Sin clasificación de fuego acreditada; no válido para zonas húmedas o exterior. Precios orientativos editables por unidad de compra. Confirma los envases, la compatibilidad y las fijaciones con el almacén.</small>';
 }else if(s.job==='drywall'){
  body='<div class="wide mc-system-heading">'+materialThumb(drywallPhoto(24))+'<strong>Tabique de yeso laminado</strong></div>'+select('board','Placa (cm)',Object.entries(boards).map(([k,b])=>[k,b[0]]))+select('sides','Revestimiento',[[1,'Una cara'],[2,'Dos caras']],false)+select('profile','Perfil (mm)',[[48,'48 mm'],[70,'70 mm'],[90,'90 mm']],false)+select('profileLength','Longitud montante (m)',[[2.5,'2,50 m'],[2.6,'2,60 m'],[2.8,'2,80 m'],[3,'3,00 m'],[3.5,'3,50 m'],[4,'4,00 m']])+select('spacing','Separación de montantes (cm)',pairs([40,60]))+'<label class="wide mc-check"><input type="checkbox" name="insulate" '+(s.insulate?'checked':'')+'> '+materialThumb(drywallPhoto(Number(s.profile)===48?21:22))+'<span>Añadir lana mineral ('+(Number(s.profile)===48?'40':'60')+' mm)</span></label>'+systemComponents(s);
 }else if(tiles(s)){
  const selected=tileProduct(s),spacing=s.tileSpacing||'none',level=spacing.startsWith('level');
  const check=(key,title)=>'<label class="wide mc-check"><input type="checkbox" name="'+key+'" '+(s[key]?'checked':'')+'> '+title+'</label>';
  const catalog=availableTiles(s);
  const familyOptions=[...new Set(catalog.map(([,p])=>p.family))].map(k=>[k,tileFamilies[k]]);
  const finishOptions=[...new Set(catalog.flatMap(([,p])=>p.tags))].sort((a,b)=>a.localeCompare(b,'es')).map(v=>[v,v[0].toUpperCase()+v.slice(1)]);
  const browse=tileFormState(s);
  body='<div class="wide"><strong>Catálogo de cerámica · '+catalog.length+' opciones</strong><small style="display:block">Elige el tipo y el formato una sola vez. Precios orientativos sin IVA, editables en el desglose.</small>'+(s.job==='tileWall'?'<small>Para piezas pesadas o de exterior, verifica que el formato, adhesivo y soporte sean aptos para colocación vertical.</small>':'')+'</div>'+
   select('tileManualFamily','Tipo de cerámica',[['','Genérica'],...familyOptions])+
   select('texture','Formato (cm)',[['','Elige el formato'],...tileFormats.map(v=>[v,v==='custom'?'Otro formato (personalizado)':formatLabel(v)])])+
   (s.texture==='custom'?select('tileDimensionUnit','Unidad del tamaño',[['m','Metros (m) · 0,20 × 1,20'],['cm','Centímetros (cm) · 20 × 120']])+input('tw','Ancho ('+s.tileDimensionUnit+')',s.tileDimensionUnit==='m'?'0,20':'20')+input('th','Largo ('+s.tileDimensionUnit+')',s.tileDimensionUnit==='m'?'1,20':'120')+
    '<small class="wide" id="mcTileDimensions" aria-live="polite">'+esc(customTileHint(s))+'</small><button type="button" class="wide mc-link" id="mcTileUseMetres" data-mc="tileUseMetres" '+(tileMetreSuggestion(s)?'':'hidden')+'>Estas medidas son metros: corregir unidad</button>':'')+
   '<details class="wide mc-tile-catalog" '+(s.tileBrowse?'open':'')+'><summary>Elegir envase del catálogo (opcional)</summary><div class="mc-grid">'+
   input('tileQuery','Buscar cerámica por acabado','Ej. gris, roble, mate',true,'text')+
   select('tileFinishFilter','Acabado / aspecto',[['','Todos'],...finishOptions])+
   '<div class="wide mc-line"><small id="mcTileCount" aria-live="polite">'+esc(tileCountText(browse))+'</small>'+btn('tileClear','Quitar filtros','mc-link')+'</div>'+
   select('tileProduct','Envase y precio',tileChoiceOptions(browse))+
   '</div></details>'+
   (selected?'<small class="wide">Caja de aprox. '+selected.pack+' piezas · '+fmt(selected.coverage,4)+' m² · '+euros(selected.price)+' sin IVA/caja · '+euros(selected.price/selected.coverage)+'/m² orientativo. Precio editable en el desglose.</small>':
   input('tileManualName','Descripción (opcional)','Ej. acabado mate',true,'text')+input('pack','Piezas por caja','Opcional')+input('tileManualCoverage','m² reales por caja','Opcional · según envase')+
   '<small class="wide">Si no hay un envase de catálogo o no lo necesitas, el cálculo usa el tipo y formato indicados arriba. Puedes editar el precio por m² y completar los datos de la caja.</small>')+
   select('glue','Adhesivo · 25 kg',pairs(Object.keys(glues)))+input('glueRate','Adhesivo (kg/m²)','4')+
   check('tileDouble','Doble encolado (consumo adicional)')+(s.tileDouble?input('tileBackRate','Extra reverso (kg/m²)'): '')+
   select('tileSpacing','Crucetas o calzos de nivelación',tilePlacement)+
   '<h4 class="wide">Cuñas (opcional)</h4>'+
   check('tileWedges','Comprar cuñas reutilizables · bolsa 300 ud')+
   (s.tileWedges?input('tileWorkArea','m² colocados a la vez','Toda la superficie',true)+'<small class="wide">Comprueba que son compatibles con tus calzos.</small>':'<small class="wide">Si ya tienes cuñas, no necesitas añadirlas.</small>')+
   (level||s.tileWedges?check('tilePliers','Añadir alicate de nivelación'):'')+
   select('tileGroutMode','Consumo de rejuntado',[['auto','Automático · por dimensiones de junta'],['manual','Indicar kg/m²']])+
   (s.tileGroutMode==='auto'?(spacing==='none'?input('tileJointWidth','Ancho de junta (mm)'):'')+input('tileJointDepth','Profundidad de junta (mm)'):input('grout','Junta (kg/m²)'))+
   '<h4 class="wide">Remates opcionales</h4>'+
   (isFloor?input('tileSkirtingLength','Rodapié (m lineales netos)','0 · descontar puertas',true):'')+
   input('tileTrimLength','Cantoneras / perfiles (m lineales)','0',true)+input('tileSealLength','Sellado elástico (m lineales)','0',true)+
   '<small class="wide">Introduce las longitudes reales de remate. Si no las necesitas, déjalas vacías. Selecciona la junta, el adhesivo y el perfil adecuados para la baldosa y el soporte.</small>';
  more=(spacing.startsWith('cross')?input('tileCrossPerPiece','Crucetas previstas por pieza'):'')+
   (s.tileGroutMode==='auto'?input('tileGroutFactor','Factor de consumo del rejuntado','Consulta ficha'):'')+
   (isFloor?input('tileSkirtingPiece','Largo de rodapié (cm)')+input('tileSkirtingHeight','Alto de rodapié (cm)')+input('tileSkirtingPack','Piezas por pack de rodapié'):'')+
   input('tileTrimBar','Largo de barra de perfil (m)')+input('tileSealYield','Sellador (m/cartucho)')+
   '<small class="wide">El cálculo por superficie no sustituye un despiece real. Nivelación: previsión por bordes compartidos según geometría de colocación; revisa cortes y encuentros. Rejuntado: volumen aproximado y factor del producto. Sellador: ajusta el rendimiento según sección de junta.</small>';
 }else if(wetJob(s)){
  const cementFields=prefix=>select(prefix+'CementType','Tipo de cemento',Object.entries(cementTypes).map(([k,p])=>[k,p[0]]))+select(prefix+'CementPack','Cemento · peso del saco (kg)',pairs([20,25,35,50]));
  const aggregateFields=(prefix,title,grades)=>select(prefix+'Grade','Tipo de '+title,Object.entries(grades).filter(([k])=>k!=='legacy'||s[prefix+'Grade']==='legacy'))+select(prefix+'Format','Compra de '+title,aggregateFormats)+(s[prefix+'Format']!=='bulk'?input(prefix+'Density','Densidad aparente (kg/m³)'):'');
  const check=(key,title)=>'<label class="wide mc-check"><input type="checkbox" name="'+key+'" '+(s[key]?'checked':'')+'> '+title+'</label>';
  if(s.job==='render'){
   body=select('renderType','Tipo de enfoscado',[['standard','Mortero preparado · normal'],['hydro','Mortero preparado · hidrófugo'],['fine','Revoco fino preparado'],['lime','Mortero de cal preparado'],['site','Preparar en obra · cemento y arena']])+input('renderDepth','Espesor medio (cm)','',true);
   if(s.renderType==='site')body+=cementFields('render')+aggregateFields('renderSand','arena',sandGrades)+select('renderMix','Dosificación cemento : arena (volumen)',pairs(['1:3','1:4','1:5','1:6']))+'<small class="wide">Se calcula el volumen de mortero y se convierte en sacos de cemento y arena o m³ a granel. Confirma la dosificación y el rendimiento en obra.</small>';
   else body+=input('renderRate','Consumo (kg/m² por cm)')+select('renderPack','Peso del saco (kg)',pairs([20,25,30]));
   if(s.renderType==='site')more=input('renderDryFactor','Factor de volumen seco','1,33')+input('renderCementDensity','Densidad aparente del cemento (kg/m³)','1440');
  }else if(s.job==='gypsum'){
   body=select('gypsumType','Tipo de yeso',Object.entries(gypsumProducts).map(([k,p])=>[k,p.name]))+select('gypsumPack','Peso del saco (kg)',pairs([15,17,20,25,30]))+input('gypsumDepth','Espesor (cm)')+input('gypsumRate','Consumo (kg/m² por cm)');
   body+=s.gypsumType==='fine'?'<small class="wide">Solo acabado fino sobre un soporte preparado: 0,2 cm equivalen a 2 mm. Comprueba el espesor de la ficha.</small>':check('gypsumFinish','Añadir capa de acabado en yeso fino');
   if(s.gypsumFinish&&s.gypsumType!=='fine')body+=select('gypsumFinishPack','Peso del saco de yeso fino (kg)',pairs([15,17,20,25,30]))+input('gypsumFinishDepth','Espesor de acabado (cm)','0,2')+input('gypsumFinishRate','Consumo fino (kg/m² por cm)','10')+'<small class="wide">La capa fina se suma al guarnecido, con sacos y precio independientes.</small>';
   if(s.gypsumType==='normal')body+='<small class="wide">El yeso rápido es habitual en recibidos y reparaciones; verifica que el producto elegido sea apto para revestir toda la superficie.</small>';
  }else{
   body=select('concreteType','Forma de preparar el hormigón',[['plant','Preparado de planta'],['dry','Hormigón seco · sacos preparados'],['site','Mezcla en obra · cemento, arena y grava'],['mixed','Mezcla en obra · cemento y árido mezclado']])+input('depth','Espesor (cm)','',true);
   if(s.concreteType==='dry')body+=select('concreteDryPack','Peso del saco (kg)',pairs([20,25,30]))+input('concreteDryRate','Consumo de mezcla seca (kg/m³)','2200',true)+'<small class="wide">Ajusta los kg/m³ al rendimiento de la ficha del saco elegido.</small>';
   if(['site','mixed'].includes(s.concreteType)){
    body+=cementFields('concrete')+input('cement','Cemento (kg por m³ de hormigón)','',true);
    if(s.concreteType==='site')body+=aggregateFields('concreteSand','arena',sandGrades)+input('sand','Arena suelta (m³ por m³)','',true)+aggregateFields('concreteGravel','grava',gravelGrades)+input('gravel','Grava suelta (m³ por m³)','',true);
    else body+=aggregateFields('concreteMixed','árido mezclado',mixedGrades)+input('concreteMixedVolume','Árido suelto (m³ por m³)','',true);
    body+='<small class="wide">Previsión de compra con dosificación editable. No acredita resistencia ni es apta para dimensionar hormigón estructural. En elementos estructurales usa la composición prescrita en el proyecto y sus controles. No incluye transporte, bombeo ni agua.</small>';
   }
  }
 }

 return '<h4>Superficie</h4>'+buttons(s,'mode',modes)+'<div class="mc-grid">'+dims+'</div>'+
 '<div class="mc-line">'+btn('voice','Dictar medidas','mc-link')+'<small id="mcVoice">Ej. 4,50 por 2,50</small></div>'+
 '<h4>'+jobs[s.job]+'</h4><small>Fotos orientativas por tipo y acabado; consulta las medidas y referencias indicadas.</small><div class="mc-grid">'+body+(more?settings(more):'')+'</div>';
}
const favorites=()=>{try{return JSON.parse(localStorage.getItem(accountKey('lqdd-mc-favorites'))||'[]')}catch{return []}};
const allMeasurements=d=>pending()&&!d.measurements.some(m=>m.id===pending().id)?[...d.measurements,pending()]:d.measurements;
const measurements=d=>zoneRecords(d,allMeasurements(d));
function render(){
 return '<section id="mc" class="module-panel"><div class="mc-line"><h3>Calculadora de materiales</h3>'+btn('reset','Nuevo','mc-link')+'</div><div class="mc-tabs mc-nav">'+btn('tab','Calcular','on','calc')+btn('tab','Guardados','','saved')+btn('tab','Compra','','shop')+'</div>'+
 '<div id="mcMsg" role="status"></div><div id="mcCalc"><div id="mcJobs"></div><form novalidate id="mcForm"></form><div id="mcPreview"></div></div><div id="mcRecords" hidden></div></section>';
}
const groupKey=materialGroupKey;
const groups=materialGroups;
const shopping=aggregateShopping;
const moneyKey=(s,x)=>keyFor(x);
function quote(s,d,result){
 for(const x of result.items){
  const k=moneyKey(s,x);
  const old=d.materials.slice().reverse().find(m=>neutralPriceKey(m.priceKey||keyFor(m))===k&&Number.isFinite(number(m.unitPrice)));
  const price=s.prices[k]??d.materialPriceDefaults?.[k]??neutralPrices(d.materialPriceDefaults)[k]??old?.unitPrice??d.materialPriceDefaults?.[x.name]??x.referencePrice;
  const verified=checkedPrices[x.ref];
  x.priceLink='';
  x.checkedPrice=verified?.[0];x.checkedPriceDate=verified?.[2]||'21/12/2026';
  x.unitPrice=price==null?'':price;x.priceKey=k;applyPurchaseQuantity(s,x);
 }
 return result;
}
const priceOK=x=>qty(x)===0||Number.isFinite(number(x.unitPrice));
const quantityLabel=x=>fmt(qty(x),6)+' '+esc(materialQuantityUnit(x,qty(x)));
function installationDisplayName(x){return installationProductForRecord(x)?String(x.name||''):genericMaterialName(x.name)}
function detail(x,i,edit=false){
 const unit=esc(materialPurchaseUnit(x));
 return '<div class="mc-row"><div class="mc-line mc-material-line"><span class="mc-material-name">'+materialThumb(materialLinePhoto(x))+'<b>'+esc(installationDisplayName(x))+'</b></span><strong data-purchase-label="'+i+'">'+quantityLabel(x)+'</strong></div>'+
 (edit?'<label>Cantidad a utilizar / comprar ('+unit+')<input type="text" inputmode="decimal" autocomplete="off" maxlength="16" data-purchase-quantity="'+i+'" aria-label="Cantidad de '+esc(installationDisplayName(x))+'" placeholder="'+esc(String(x.recommendedQuantity??qty(x)).replace('.',','))+'" value="'+esc(qty(x)===(x.recommendedQuantity??qty(x))?'':String(qty(x)).replace('.',','))+'"></label><small>Recomendado: '+fmt(x.recommendedQuantity??qty(x),6)+' '+unit+' · 0 = no incluir · vacío = automático.</small>':'')+
 (x.packInfo?'<small style="display:block">'+esc(x.packInfo)+'</small>':'')+
 (x.tileBoxArea?'<small data-tile-rate="'+i+'">'+(priceOK(x)?euros(num(x.unitPrice)/x.tileBoxArea)+' / m² de cerámica comprada · sin IVA':'')+'</small>':'')+
 (x.insulationPackArea?'<small>'+fmt(x.insulationArea,3)+' m² netos · '+'<span data-insulation-quantity="'+i+'">'+fmt(qty(x)*x.insulationPackArea,3)+'</span> m² comprados en paquetes completos (incluida merma). Precio por paquete de '+fmt(x.insulationPackArea,3)+' m².</small>':'')+
 (x.checkedPrice!=null?'<small>Precio orientativo · '+euros(x.checkedPrice)+' sin IVA · '+esc(x.checkedPriceDate||'21/12/2026')+'</small>':'<small>Estimación editable</small>')+
 '<div class="mc-line">'+(edit?'<label>€ / '+unit+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="12" data-price="'+i+'" aria-label="Precio de '+esc(installationDisplayName(x))+'" placeholder="Indica precio" value="'+esc(String(x.unitPrice).replace('.',','))+'"></label>':'<small>'+fmt(x.unitPrice,5)+' € / '+unit+'</small>')+
 '<b data-cost="'+i+'">'+(priceOK(x)?euros(cost(x)):'Pendiente')+'</b></div></div>';
}
const messages={installCustom:'Revisa el nombre, las dimensiones y el precio de compra. Indica un precio válido (puede ser 0).',installEmpty:'Añade al menos un material a la lista para calcular su coste.',installQuantity:'Revisa cantidad, tramos, formato y merma. Para piezas, introduce unidades enteras.',aggregateFormat:'Selecciona una granulometría y formato de compra válidos.',renderMix:'Selecciona una proporción de cemento y arena válida.',renderDryFactor:'El factor de volumen seco debe estar entre 1 y 2.',gypsumFinishDepth:'Revisa el espesor de la capa fina en centímetros.',concreteDryRate:'Introduce el consumo de la mezcla seca en kg por m³ según la ficha técnica.',tileFormat:'Elige el formato de la cerámica para calcular los materiales.',ceilingDrop:'Indica un descuelgue entre 5 y 90 cm. Para descuelgues mayores, consulta otro sistema.',ceilingWidth:'Revisa las dimensiones rectangulares (entre 0,20 y 100 m).',ceilingSaved:'Elige una medición de superficie de una sola estancia rectangular, sin huecos descontados, o calcula por largo y ancho.',area:'Indica los m² de trabajo.',open:'Revisa el descuento. Debe ser inferior a la superficie.',waste:'La merma debe estar entre 0 y 30 %.',length:'Introduce la longitud en metros.',height:'Revisa la segunda medida.',pack:'Indica las piezas enteras de cada caja o deja el campo vacío.',tileDimensions:'El tamaño de la baldosa no es válido. Comprueba si lo has introducido en metros o centímetros. Corrige las medidas antes de calcular o presupuestar.',tileManualCoverage:'Para usar los m² reales por caja, indica también las piezas enteras por caja.',tileWorkArea:'Los m² trabajados simultáneamente deben ser inferiores o iguales a la superficie total.',tileSkirtingPack:'Indica el número entero de piezas de rodapié de cada pack.',joints:'Falta consumo. Indica las juntas o elige solo piezas.',JointH:'Junta horizontal entre 0 y 50 mm.',JointV:'Junta vertical entre 0 y 50 mm.',SandDensity:'Densidad de arena entre 500 y 2.500 kg/m³.'};
function mount(){
 const root=$('#mc');if(!root||root.mc)return;
 let d=dataFor();const active=d,q=selector=>$(selector,root),form=q('#mcForm');
 const storageKey=draftKey('materials');
 let s=restoreMaterialConfig(getDraft(storageKey)),tab='calc',bill=null,editing='',undo=null,compare=null,submitted='',recognizer=null;
 const msg=text=>{q('#mcMsg').textContent=text};
 const goto=el=>el?.scrollIntoView({block:'start',behavior:'smooth'});
 const measure=id=>allMeasurements(d).find(m=>m.id===id);
 function fromMeasurement(id){
  const m=measure(id);if(s.measurement!==id)s.quantityOverrides={};s.measurement=id;if(installationJob(s.job)){s.mode='install';if(s.installFromMeasure)s.installAmount='';s.installFromMeasure=false;for(const r of s.installRows||[]){if(r.measured){if(installationMeasurementUnit(m)===INSTALL_PRODUCTS[r.product]?.unit&&num(m.result)>0)r.amount=num(m.result);else r.measured=false}}return}s.mode='saved';s.area='';s.open=0;
  if(!m)return;
  s.structuralOpen=m.openingArea||0;s.area=m.unit==='m²'?m.result:'';
  if(s.job==='ceiling'){
   // Una superficie procedente de un plano puede tener longitud = perímetro; no inventar lado.
   s.length=!m.sourcePlan&&num(m.quantity||1)===1&&num(m.length)>0&&num(m.width)>0&&Math.abs(num(m.length)*num(m.width)-num(m.result))<.005?m.length:'';
   s.height='';
   return;
  }
  s.length=m.length||'';s.height=m.height||m.width||'';
  if(m.sourcePlan&&m.unit==='m²'&&m.category!=='wall'&&!floor(s)&&s.job!=='tileWall'){s.mode='perimeter';s.length=m.perimeter||(m.length&&m.width?2*(num(m.length)+num(m.width)):'');s.height=m.height||'';s.open=m.openingArea||0}
  else if(m.unit==='ml'||m.unit==='m'){s.mode='size';s.length=m.result;s.height=m.height||'';s.open=m.openingArea||0}
  if(m.unit==='m³'&&s.job==='concrete'&&m.height>0){s.mode='direct';s.area=+(m.result/m.height).toFixed(8);s.depth=+(m.height*100).toFixed(6)}
  if(s.job==='drywall'&&s.mode==='saved')s.height=m.height||m.width||'';
 }
 function refresh(){
  q('#mcCalc').inert=!activeZone(d)&&!editing&&!s.measurement;
  q('#mcJobs').innerHTML='<div class="mc-jobs">'+Object.entries(jobs).map(([k,name])=>btn('job',materialThumb(({brick:['masonry',1],block:['masonry',15],drywall:['drywall',24],ceiling:['drywall',25],tileWall:['supplies',18],tileFloor:['supplies',21],render:['supplies',8],gypsum:['supplies',9],concrete:['supplies',10],electricity:['installations',0],plumbing:['installations',15],bathroom:['shower',0],miscellaneous:null})[k])+'<span>'+esc(name)+'</span>',k===s.job?'on':'',k)).join('')+'</div>';
  if(form.innerHTML)remember();
  syncTileSelection(s);form.innerHTML=fields(s,d);preview();
 }
 function remember(){
  s.more=!!q('.mc-more')?.open;const catalog=q('.mc-tile-catalog');if(catalog)s.tileBrowse=!!catalog.open;const components=q('.mc-system-components');if(components)s.systemComponentsOpen=!!components.open;
 }
 function total(){
  const bad=bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity),amount=sum(bill.items);
  q('#mcAmount').textContent=bad?'Faltan precios':euros(amount);
  q('#mcRate').textContent=bad?'Revisa cantidades y precios pendientes.':bill.installation?'Importe de compra · sin IVA':euros(amount/bill.area)+' / m² · sin IVA';
  for(const b of $$('[data-mc="saveProject"],[data-mc="saveBudget"]',root))b.disabled=bad||!!submitted;
  q('#mcSave').disabled=bad||!!submitted||!active;if(!active)q('#mcSave').textContent='Crea una obra para guardar';if(!bill.installation)q('[data-mc="compare"]').disabled=bad;
  if(compare&&!bill.installation){
   const diff=amount/bill.area-compare.rate;
   q('#mcDiff').textContent=compare.name+' · '+euros(compare.rate)+'/m²'+(bad?'':' · Actual: '+(diff>0?'+':'')+euros(diff)+'/m² de diferencia');
  }
 }
 function preview(){
  const box=q('#mcPreview');bill=null;
  try{
   if(s.mode==='saved'&&measure(s.measurement)?.unit!=='m²')throw new RangeError('saved');
   if(s.job==='ceiling'&&s.mode==='saved'){
    const m=measure(s.measurement);
    if(m.directTotal||num(m.quantity||1)!==1||num(m.openingArea)>0||m.category==='wall')throw new RangeError('ceilingSaved');
   }
   bill=quote(s,d,compute(s));
  }catch(e){
   if(!(e instanceof RangeError))throw e;
   const hint=e.message==='saved'?'Elige una medición en m² o utiliza m² directos.':e.message==='height'&&s.job==='drywall'?'Indica la altura del tabique. La altura no puede superar la longitud del montante seleccionado.':messages[e.message]||'Revisa el formato, las dimensiones y los consumos de la pieza.';
   box.innerHTML='<p class="mc-help">'+hint+'</p>';return;
  }
  box.innerHTML='<div class="mc-total"><span>'+(bill.installation?bill.items.length+' referencias de compra':fmt(bill.area,4)+' m² netos · '+fmt(bill.waste)+' % merma')+'</span><strong id="mcAmount"></strong><span id="mcRate"></span></div>'+
   '<p class="mc-help">'+esc(bill.note)+'</p>'+
   (compare?'<div class="mc-line"><small id="mcDiff"></small>'+btn('stopCompare','Cerrar')+'</div>':'')+
   '<details '+(bill.installation||['ceiling','drywall'].includes(s.job)||tiles(s)||wetJob(s)||bill.items.some(x=>!priceOK(x))?'open':'')+'><summary>Desglose y precios · '+bill.items.length+' materiales</summary>'+bill.items.map((x,i)=>detail(x,i,true)).join('')+'</details>'+
   '<p class="mc-help">Precios orientativos sin IVA por unidad de compra. Comprueba precio, rendimiento y formato antes de comprar. Se guardan con el cálculo.</p>'+
   (!bill.installation&&measure(s.measurement)?.proposedRate?'<p>Mano de obra propuesta · '+fmt(measure(s.measurement).proposedRate)+' €/m² · '+fmt(cents(measure(s.measurement).proposedRate*measure(s.measurement).result))+' € al presupuestar</p>':'')+
   '<label>Nombre del cálculo<input id="mcTitle" maxlength="65" placeholder="'+esc(defaultTitle())+'" value="'+esc(s.title)+'"></label>'+
   '<div class="mc-actions">'+(bill.installation?'':btn('compare',compare?'Cambiar referencia':'Comparar'))+'<button type="button" class="mc-main" id="mcSave" data-mc="save">'+(editing?'Guardar cambios':'Guardar aquí')+'</button>'+btn('saveProject','Guardar en proyecto')+btn('saveBudget','Guardar y presupuestar')+'</div>';
  total();
 }
 function defaultTitle(){return jobs[s.job]+' · '+(measure(s.measurement)?.name||(bill.installation?'Lista de compra':fmt(bill.area)+' m²'))}
 function switchTab(next){
  tab=next;
  for(const b of $$('[data-mc="tab"]',root))b.classList.toggle('on',b.dataset.key===tab);
  q('#mcCalc').hidden=tab!=='calc';q('#mcRecords').hidden=tab==='calc';
  if(tab==='calc')refresh();else records();
 }
 const hasBudget=k=>d.budget.some(x=>x.source==='materials-calculation'&&x.sourceId===k||x.calculationGroupId===k||k==='single-'+x.materialId);
 const buy=()=>shopping(d.materials).map(x=>supply(x,d));
 const shopQuantity=(n,u)=>fmt(n,6)+' '+(n===1?u:({ud:'uds.',saco:'sacos',saca:'sacas',caja:'cajas',bolsa:'bolsas',paquete:'paquetes'})[u]||u);
 const shopPrice=(x)=>fmt(x.unitPrice,5)+' € / '+shopUnit(x);
 const shopUnit=materialPurchaseUnit;
 const shopNote=x=>x.calculated===0?'Stock suficiente · no necesitas comprar':x.pack?fmt(x.packages)+' '+(x.packages===1?'paquete':'paquetes')+' de '+shopQuantity(x.pack,shopUnit(x)):x.tileBoxArea?'Compra por cajas completas':'Compra suelta';
 const shopAlternative=x=>x.alt!==''?'Otra oferta: '+euros(qty(x)*num(x.alt))+' · '+(cost(x)>=qty(x)*num(x.alt)?'Ahorro ':'Coste adicional ')+euros(Math.abs(cost(x)-qty(x)*num(x.alt))):'';
 function inventoryRow(x,i){
  const u=shopUnit(x),unit=esc(u);
  const field=(key,label,value,placeholder)=>'<label>'+label+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="16" data-stock="'+key+'" data-pos="'+i+'" value="'+esc(String(value??'').replace('.',','))+'" placeholder="'+esc(placeholder)+'"></label>';
  return `<article class="mc-shop-row" data-shop-row="${i}"><h4 class="mc-material-name">${materialThumb(materialLinePhoto(x))}<span>${esc(installationDisplayName(x))}</span></h4><small>Precio del cálculo: ${fmt(x.originalUnitPrice,5)} € / ${unit}</small>
  <div class="mc-shop-metrics">
   <div><small>Necesitas</small><strong data-shop="required">${shopQuantity(x.required,u)}</strong><small class="mc-shop-value-label">Valor necesario</small><b class="mc-shop-value" data-shop="requiredValue">${euros(x.requiredValue)}</b></div>
   <div><small>En almacén</small><strong data-shop="stock">${shopQuantity(x.stock,u)}</strong><small class="mc-shop-value-label">Valor del stock utilizado</small><b class="mc-shop-value" data-shop="stockValue">${euros(x.stockValue)}</b></div>
   <div class="mc-shop-buy"><small>A comprar</small><strong data-shop="buy">${shopQuantity(qty(x),u)}</strong></div>
   <div class="mc-shop-buy"><small>Importe de compra</small><strong data-shop="cost">${euros(x.purchaseValue)}</strong></div>
  </div>
  <div class="mc-shop-price"><span>Precio de compra</span><strong data-shop="price">${shopPrice(x)}</strong></div>
  <div class="mc-shop-edit no-print">
  ${field('stock','En almacén ('+unit+')',x.stockInput,'0')}
  ${field('price','Precio de compra (€ / '+unit+')',x.priceInput||String(x.originalUnitPrice),String(x.originalUnitPrice).replace('.',','))}
  </div>
  <small data-shop="note">${shopNote(x)}</small>
  <details class="mc-shop-options no-print"><summary>Redondeo por envases</summary><div class="mc-shop-edit">
   ${field('pack',(x.tileBoxArea?'Cajas por palé':unit+' por caja o palé'),x.packInput,'Sin redondeo')}
  </div></details>
  <small class="mc-shop-error" data-shop="error" role="status"></small></article>`
 }
 function updateInventory(){
  const lines=buy(),totals=shoppingTotals(lines);
  for(const [id,value] of [['#mcShopTotal',totals.purchase],['#mcShopRequired',totals.required],['#mcShopCovered',totals.covered]]){const el=q(id);if(el)el.textContent=euros(value);}
  for(const [i,x] of lines.entries()){
   const row=q('[data-shop-row="'+i+'"]');if(!row)continue;
   const u=shopUnit(x),values={required:shopQuantity(x.required,u),stock:shopQuantity(x.stock,u),buy:shopQuantity(qty(x),u),requiredValue:euros(x.requiredValue),stockValue:euros(x.stockValue),cost:euros(x.purchaseValue),price:shopPrice(x),note:shopNote(x),alternative:shopAlternative(x)};
   for(const [key,value] of Object.entries(values)){const node=$('[data-shop="'+key+'"]',row);if(node)node.textContent=value}
  }
 }
 function editInventory(e){
  const input=e.target,field=input.dataset.stock;
  if(tab!=='shop'||!['stock','pack','price','alt'].includes(field))return;
  const x=buy()[+input.dataset.pos];if(!x)return;
  const row=q('[data-shop-row="'+input.dataset.pos+'"]'),error=row&&$('[data-shop="error"]',row);
  const raw=input.value.trim(),parsed=raw===''?0:number(raw);
  if(!Number.isFinite(parsed)||parsed<0||(field==='pack'&&['ud','saco','saca','caja','bolsa','paquete'].includes(shopUnit(x))&&!Number.isInteger(parsed))){
   input.setAttribute('aria-invalid','true');if(error)error.textContent='Introduce un número válido'+(field==='pack'&&['ud','saco','saca','caja','bolsa','paquete'].includes(shopUnit(x))?' de unidades enteras':'')+'. Se mantiene el último valor válido.';return
  }
  input.removeAttribute('aria-invalid');if(error)error.textContent='';
  d.inventory??={};const old=d.inventory[x.key],value=raw===''?'':String(parsed);
  if((old?.[field]??'')!==value){
   d.inventory[x.key]={...old,[field]:value};
   if(!persistData()){if(old)d.inventory[x.key]=old;else delete d.inventory[x.key];if(error)error.textContent='No se ha podido guardar el cambio.';return}
  }
  // Update only the numbers; rebuilding the row on blur loses the next tap and the mobile keyboard.
  updateInventory();
 }
 root.addEventListener('input',editInventory);
 root.addEventListener('change',editInventory);

 function records(){
  const list=q('#mcRecords');
  let body=undo?btn('undo','↶ Deshacer último cambio','mc-link'):'';
  if(!(tab==='shop'?d.materials:zoneRecords(d,d.materials)).length)body+='<p>Todavía no hay materiales guardados en este apartado.</p>';
  else if(tab==='shop'){
   const lines=buy(),totals=shoppingTotals(lines);
   if(d.materials.some(x=>materialNeedsReview(d,x)))body+=reviewNotice('Hay materiales pendientes de revisión. Las cantidades de compra siguen siendo las del último cálculo guardado.');
   body+='<div class="mc-total mc-shop-summary"><span>'+esc(project()?.name)+' · '+lines.length+' referencias · Sin IVA</span><div class="mc-shop-summary-values"><div><span>Valor total necesario</span><strong id="mcShopRequired">'+euros(totals.required)+'</strong></div><div><span>Valor cubierto por stock</span><strong id="mcShopCovered">'+euros(totals.covered)+'</strong></div></div><div class="mc-shop-summary-buy"><span>Pendiente de comprar</span><strong id="mcShopTotal">'+euros(totals.purchase)+'</strong></div></div>'+
    '<p class="mc-help">El valor necesario incluye el material que ya tienes. El stock se valora solo hasta la cantidad necesaria, al precio de compra indicado. El importe pendiente incluye el redondeo por envases. Si vacías el precio, vuelve al precio del cálculo. Los ajustes de esta lista no cambian el presupuesto.</p>'+btn('print','Imprimir / Guardar PDF','mc-main')+
    lines.map(inventoryRow).join('');
  }else{
   for(const [k,items] of [...groups(d)].reverse().filter(([k,items])=>zoneRecords(d,items).length)){
    const x=items[0],linked=hasBudget(k),config=items.find(a=>a.mcConfig)?.mcConfig;
    body+='<details class="mc-group" '+(k===submitted?'open':'')+'><summary>'+esc((activeZone(d)?'':zoneFor(d,x)+' · ')+genericMaterialName(x.calculationName||x.name))+' · '+euros(sum(items))+'</summary>'+
     '<small>'+esc(x.workSurface||'')+(x.workArea?' · '+fmt(x.workArea)+' m²':'')+(linked?' · Ya presupuestado':'')+'</small>'+
     items.map((item,i)=>detail(item,i)+(!config?btn('legacyPrice','Editar cantidad y precio','mc-link',item.id):'')).join('')+
     '<div class="mc-actions">'+(config?btn('edit','Modificar','',k):'')+btn('delete','Borrar','mc-danger',k)+'</div>'+
     btn('copy','Guardar en proyecto','',k)+(needsPlanReview(d.measurements.find(m=>m.id===x.measurementId))?reviewNotice('Plano modificado. Actualiza primero la medición de origen.'):invalidSavedCeramic(config)?reviewNotice('Tamaño de baldosa incorrecto. Pulsa Modificar, selecciona la unidad correcta y guarda de nuevo antes de presupuestar.'):items.some(a=>a.stale)?reviewNotice('Medición modificada. Pulsa Modificar y revisa el cálculo.'):'')+(d.budget.some(b=>b.needsMaterialReview&&(b.calculationGroupId===k||b.sourceId===k||k==='single-'+b.materialId))?reviewNotice('El presupuesto conserva los precios o cantidades anteriores. Pulsa Actualizar presupuesto para revisarlo.'):'')+btn('budget',linked?'Actualizar presupuesto':'Pasar al presupuesto','mc-main',k)+'</details>';
   }
  }
  list.innerHTML=body;
 }
 function change(fn){
  const before=JSON.stringify({materials:d.materials,budget:d.budget,measurements:d.measurements,materialPriceDefaults:d.materialPriceDefaults||{},budgetQuoteReady:!!d.budgetQuoteReady});
  fn();
  if(!persistData()){Object.assign(d,JSON.parse(before));return false}
  undo={before,after:JSON.stringify([d.materials,d.budget,d.measurements])};return true;
 }
 function save(overrideZone=''){
  if(!active||!bill||submitted||bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity))return;
  if(bill.installation&&(s.installEditing||String(s.installAmount).trim())){msg('Añade o cancela el material que estás editando antes de guardar.');return}
  const key=editing||uid(),name=s.title.trim()||defaultTitle();
  const link=measure(s.measurement);
  if(needsPlanReview(link)){msg('Actualiza primero la medición desde el plano de origen.');goto(root);return}
  if(editing&&!groups(d).has(key)){msg('El cálculo ya no existe.');return}
  remember();
  const config={...structuredClone(s),prices:{},query:'',tileQuery:'',tileFamilyFilter:'',tileFormatFilter:'',tileFinishFilter:'',installEditing:'',installAmount:'',installFromMeasure:false};
  const zone=link?zoneFor(d,link):overrideZone||entryZone(d,{name},groups(d).get(key)?.[0]);
  const items=bill.items.map((x,i)=>({...x,id:uid(),zone,calculationGroupId:key,calculationName:name,
   system:isMason(s)?'masonry':s.job,calculationMode:'advanced-system',measurementId:link?.id||null,workArea:bill.area,
   workSurface:jobs[s.job],unitPrice:Number.isFinite(number(x.unitPrice))?number(x.unitPrice):0,priceSource:'user-or-catalog',...(i===0?{mcConfig:config}:{} )}));
  if(!change(()=>{
   if(link&&!d.measurements.some(m=>m.id===link.id))d.measurements.push({...link});
   d.materialPriceDefaults??={};
   for(const [i,x] of items.entries())if(Number.isFinite(number(bill.items[i].unitPrice)))d.materialPriceDefaults[x.priceKey]=x.unitPrice;
   const prior=groups(d).get(key)||[],signature=rows=>JSON.stringify(rows.map(x=>[x.name,x.materialUnit,qty(x),num(x.unitPrice),x.calculationName]));
   if(prior.length&&signature(prior)!==signature(items)){for(const line of d.budget)if(line.calculationGroupId===key||line.source==='materials-calculation'&&line.sourceId===key||key==='single-'+line.materialId)line.needsMaterialReview=true;d.budgetQuoteReady=false;}
   d.materials=d.materials.filter(x=>groupKey(x)!==key).concat(items);
  }))return;
  if(!editing)saveDraft(storageKey,null);submitted=key;editing=key;switchTab('saved');
  msg(hasBudget(key)?'Guardado. Pulsa Actualizar presupuesto para cambiar las partidas enviadas.':'Cálculo guardado en la obra.');goto(root);
 }
 function transfer(k,items){
  if(items.some(x=>materialNeedsReview(d,x))){msg('Actualiza la medición y el cálculo de materiales antes de presupuestar.');goto(root);return}
  if(items.some(x=>qty(x)>0&&(!priceOK(x)||x.priceSource==='unpriced'&&num(x.unitPrice)===0))){msg('Hay precios pendientes. Modifícalos antes de enviar.');goto(root);return}
  if(hasBudget(k)&&!confirm('¿Sustituir las partidas enviadas de este cálculo? Se reemplazarán sus precios y cantidades, incluidos los cambios manuales del presupuesto.'))return;
  const source=d.measurements.find(m=>m.id===items[0]?.measurementId);
  const include=!installationJob(items[0]?.system)&&source?.proposedRate&&!d.budget.some(x=>x.type==='labor'&&x.measurementId===source.id)&&confirm('¿Incluir también la mano de obra de '+fmt(source.result)+' m² a '+fmt(source.proposedRate)+' €/m²?');
  if(!change(()=>{
   if(include){
    const job={id:uid(),type:'labor',name:'Mano de obra · '+source.name,unit:'m²',quantity:source.result,unitPrice:source.proposedRate,category:labourCategory(source.name),measurementName:source.name,measurementId:source.id,sentToBudget:true};
    d.budget.push(job,{id:uid(),source:'labour',sourceId:job.id,name:job.name,unit:job.unit,quantity:job.quantity,unitPrice:job.unitPrice,measurementId:source.id});
   }
   d.budget=d.budget.filter(x=>!(x.source==='materials-calculation'&&x.sourceId===k||x.calculationGroupId===k||k==='single-'+x.materialId));
   for(const x of items.filter(x=>qty(x)>0))d.budget.push({id:uid(),zone:zoneFor(d,x),source:'materials-calculation',sourceId:k,calculationGroupId:k,measurementId:x.measurementId||null,name:(x.calculationName?x.calculationName+' · ':'')+installationDisplayName(x),...(x.installProductId?{installProductId:x.installProductId}:{}),unit:materialPurchaseUnit(x),quantity:qty(x),unitPrice:num(x.unitPrice),createdAt:new Date().toISOString()});
   d.budgetQuoteReady=false;
  }))return;
  records();msg('Partidas guardadas en el presupuesto.');openBudgetReview();
 }
 function printShop(){
  const pending=d.materials.some(x=>materialNeedsReview(d,x));if(pending&&!confirm('Hay materiales pendientes de revisar. ¿Imprimir las cantidades anteriores?'))return;
  const sheet=document.createElement('section');sheet.id='mcPrint';
  const lines=buy(),totals=shoppingTotals(lines);
  sheet.innerHTML='<h1>Lista de compra</h1><p>'+esc(project()?.name)+' · '+new Date().toLocaleDateString('es-ES')+' · Importes sin IVA</p>'+
   (pending?'<p>ATENCIÓN: cantidades de cálculos pendientes de revisión.</p>':'')+'<table><thead><tr><th>Material</th><th>Necesitas / Valor</th><th>En almacén / Valor utilizado</th><th>Comprar</th><th>Precio unitario</th><th>Importe de compra</th></tr></thead><tbody>'+
   lines.map(x=>'<tr><td>'+(qty(x)>0?'□ ':'')+esc(installationDisplayName(x))+'</td><td>'+shopQuantity(x.required,shopUnit(x))+'<small>'+euros(x.requiredValue)+'</small></td><td>'+shopQuantity(x.stock,shopUnit(x))+'<small>'+euros(x.stockValue)+'</small></td><td>'+shopQuantity(qty(x),shopUnit(x))+'</td><td>'+shopPrice(x)+'</td><td>'+euros(x.purchaseValue)+'</td></tr>').join('')+
   '</tbody></table><section class="mc-print-totals"><p>Valor total necesario: <strong>'+euros(totals.required)+'</strong></p><p>Valor cubierto por stock: <strong>'+euros(totals.covered)+'</strong></p><h2>Pendiente de comprar: '+euros(totals.purchase)+'</h2></section><p class="mc-print-note">El stock se valora solo hasta cubrir lo necesario, al precio de compra indicado (no al coste histórico). El importe pendiente incluye los envases completos cuando procede. Importes sin IVA.</p>';
  $('#mcPrint')?.remove();document.body.append(sheet);document.body.classList.add('mc-printing');
  window.addEventListener('afterprint',()=>{sheet.remove();document.body.classList.remove('mc-printing')},{once:true});window.print();
 }

 function search(value){
  const area=q('#mcMatches'),clean=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[×x,]/g,' ').trim();
  const terms=clean(value).split(/\s+/);
  area.hidden=!value.trim();
  if(area.hidden)return;
  const list=masonryFormats.filter(r=>block(r)===(s.job==='block')&&terms.every(t=>clean(blockName(r)+' '+r[5]).includes(t)));
  area.innerHTML=list.map(r=>btn('piece',materialThumb(masonryPhoto(r))+'<span>'+esc(blockName(r))+'</span>','mc-photo-result',r[5])).join('')||'<small>Sin coincidencias. Puedes elegir «A medida».</small>';
 }
 function speak(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  const apply=text=>{
   const parsed=parseMeasurementSpeech(text),normalized=normalizeConstructionSpeech(text);
   const one=normalized.match(/^\s*(\d+(?:[.,]\d+)?)\s*(?:m²|m2|metros cuadrados)?[.]?\s*$/i);
   if(parsed.calculationError){q('#mcVoice').textContent=parsed.calculationError;return}
   let message='Revisa las medidas dictadas';
   if(parsed.directTotal>0&&parsed.unit==='m²'){
    if(s.job==='ceiling'){q('#mcVoice').textContent='Calcula cada techo rectangular por separado.';return}
    s.mode='direct';s.area=parsed.directTotal;s.length=s.height='';
   }else if(parsed.calculation&&parsed.unit==='ml'&&parsed.length>0){s.mode='size';s.length=parsed.length;s.height='';s.area='';message='Lado: '+fmt(parsed.length,4)+' m. Completa la otra dimensión.'}
   else if(parsed.length>0&&parsed.width>0&&parsed.quantity>0){
    if(parsed.quantity!==1){
     if(!tiles(s)&&!['render','gypsum'].includes(s.job)){q('#mcVoice').textContent='Guarda primero las repeticiones en Mediciones para conservar su desglose.';return}
     s.mode='direct';s.area=parsed.length*parsed.width*parsed.quantity;s.length=s.height='';
    }else{s.mode='size';s.length=parsed.length;s.height=parsed.width}
   }
   else if(one&&num(one[1])>0){s.mode='direct';s.area=one[1];if(s.job==='ceiling')s.length=s.height=''}
   else{q('#mcVoice').textContent='Prueba «4,50 por 2,50»';return}
   s.measurement='';s.open=0;submitted='';refresh();q('#mcVoice').textContent=message;
  };
  if(!Speech){const text=prompt('Usa el micrófono del teclado o escribe las medidas. Ejemplo: 4,50 por 2,50');if(text)apply(text);return}
  if(recognizer){recognizer.stop();return}
  const recogn=new Speech();recognizer=recogn;recogn.lang='es-ES';
  recogn.onresult=e=>{if(root.isConnected&&tab==='calc')apply(e.results[0][0].transcript)};
  recogn.onend=()=>{recognizer=null;if(q('#mcVoice')?.textContent==='Escuchando…')q('#mcVoice').textContent='Ej. 4,50 por 2,50'};
  recogn.onerror=()=>q('#mcVoice').textContent='Revisa el permiso del micrófono';
  try{recogn.start();q('#mcVoice').textContent='Escuchando…'}catch{recognizer=null;q('#mcVoice').textContent='Micrófono no disponible'}
 }
 function reset(){saveDraft(storageKey,null);s=initial();submitted=editing='';compare=null;switchTab('calc')}
 function updateTileChoices(){
  if(!tiles(s))return;
  const dropdown=q('select[name="tileProduct"]'),count=q('#mcTileCount');
  const browse=tileFormState(s);
  const choices=tileChoiceOptions(browse);
  if(dropdown)dropdown.innerHTML=options(choices,s.tileProduct);
  const visual=q('[data-visual-field="tileProduct"]');
  if(visual){visual.querySelector('summary').innerHTML=visualSummary(browse,'tileProduct',choices);visual.querySelector('.mc-photo-options').innerHTML=visualOptions(browse,'tileProduct',choices);}
  if(count)count.textContent=tileCountText(browse);
 }
 function edited(){submitted='';msg('');if(!editing)queueMicrotask(()=>{if(!submitted&&!editing)saveDraft(storageKey,s)})}
 root.addEventListener('input',e=>{
  const field=e.target,k=field.name;
   if(field.dataset.purchaseQuantity!==undefined&&bill){
    const i=Number(field.dataset.purchaseQuantity),x=bill.items[i];if(!x)return;
    const raw=field.value.trim(),key=quantityKey(s,x);
    edited();x.invalidPurchaseQuantity=raw!==''&&!validPurchaseQuantity(x,raw);
    if(x.invalidPurchaseQuantity){field.setAttribute('aria-invalid','true');msg('Introduce una cantidad válida (unidades enteras para envases y piezas).');total();return}
    field.removeAttribute('aria-invalid');s.quantityOverrides??={};
    if(raw==='')delete s.quantityOverrides[key];else s.quantityOverrides[key]=number(raw);
    applyPurchaseQuantity(s,x);
    q('[data-purchase-label="'+i+'"]').textContent=fmt(qty(x),6)+' '+materialQuantityUnit(x,qty(x));
    q('[data-cost="'+i+'"]').textContent=priceOK(x)?euros(cost(x)):'Pendiente';
    const insulation=q('[data-insulation-quantity="'+i+'"]');if(x.insulationPackArea&&insulation)insulation.textContent=fmt(qty(x)*x.insulationPackArea,3);
    total();return;
   }
   if(field.dataset.price!==undefined&&bill){
   const i=Number(field.dataset.price),x=bill.items[i];
   edited();x.unitPrice=field.value;s.prices[x.priceKey]=field.value;
   q('[data-cost="'+i+'"]').textContent=priceOK(x)?euros(cost(x)):'Pendiente';
   const rate=x.tileBoxArea&&q('[data-tile-rate="'+i+'"]');if(rate)rate.textContent=priceOK(x)?euros(num(x.unitPrice)/x.tileBoxArea)+' / m² de cerámica comprada · sin IVA':'';
   total();return;
  }
  if(field.id==='mcTitle'){edited();s.title=field.value;if(bill)total();return}
  if(k==='query'){search(field.value);return}
  if(k==='tileQuery'){s.tileQuery=field.value;updateTileChoices();return}
  if(!k||field.tagName!=='INPUT'||field.type==='checkbox')return;
  edited();s[k]=field.value;if(k==='installAmount')s.installFromMeasure=false;
  if(tiles(s)&&s.texture==='custom'&&['tw','th'].includes(k)){
   const hint=q('#mcTileDimensions'),button=q('#mcTileUseMetres');if(hint)hint.textContent=customTileHint(s);if(button)button.hidden=!tileMetreSuggestion(s);
  }
  preview();
 });
 form.addEventListener('submit',e=>e.preventDefault());
 function changeField(field){
  const k=field.name;
  if(!k||field.tagName!=='SELECT'&&field.type!=='checkbox')return;
  if(k==='tileFinishFilter'){s[k]=field.value;updateTileChoices();return}
  if(installationJob(s.job)&&['installFamily','installProduct','installPack','measurement'].includes(k)){
   if(k==='measurement'){
    if(field.value!==s.measurement&&s.installRows.length&&!confirm('¿Cambiar la medición de esta lista? Se actualizarán solo las longitudes o unidades tomadas de la medición.')){field.value=s.measurement;return}
    fromMeasurement(field.value);
   }else{
    s[k]=field.value;
    if(k!=='installPack'){s.installPack=1;s.installFromMeasure=false;s.installAmount='';clearInstallEntry(s);}else{s.installUnitPrice=null;}
    normalizeInstallation(s);
   }
   edited();refresh();return;
  }
  if(k==='measurement'&&(tiles(s)||wetJob(s))&&field.value!==s.measurement){
   // Nueva medición, nuevo cálculo. No sobrescribir el anterior ni arrastrar sus medidas o envases.
   s=tiles(s)?newCeramicCalculation(s.job):{...initial(),job:s.job};editing=submitted='';compare=null;
   fromMeasurement(field.value);form.innerHTML='';switchTab('calc');saveDraft(storageKey,s);return;
  }
  edited();
  if(k==='tileDimensionUnit'){if(field.value==='m'&&tileMetreSuggestion(s))s.tileDimensionUnit='m';else changeTileDimensionUnit(s,field.value);refresh();return}
  const previousTexture=s.texture;
  s[k]=field.type==='checkbox'?field.checked:field.value;
  if(tiles(s)&&['texture','tileManualFamily'].includes(k)){
   s.tileProduct='manual';s.tileFamilyFilter=s.tileFormatFilter='';s.tileQuery=s.tileFinishFilter='';
   s.pack='';s.tileManualCoverage='';
  }
  if(k==='tileProduct'&&tiles(s)){syncTileSelection(s);s.pack='';s.tileManualCoverage='';}
  if(k==='texture'){
   s.pack='';s.tileManualCoverage='';
   if(s.texture==='custom'&&previousTexture!=='custom'){
    const [w,h]=previousTexture.split('x').map(Number);
    if(w>0&&h>0){s.tw=String(w/100).replace('.',',');s.th=String(h/100).replace('.',',');s.tileDimensionUnit='m'}
   }
  }
  if(k==='family')setPiece(s,masonryFormats.find(r=>family(r)===s.family)?.[5]||'custom');
  if(k==='Format')setPiece(s,s.Format);
  if(k==='measurement'){fromMeasurement(s.measurement);refresh();return}
  if(k==='renderType'){
   const product=renderProducts[s.renderType];if(product){s.renderDepth=product.depth;s.renderRate=product.rate;s.renderPack=25;}else{s.renderDepth=1.5;}
  }
  if(k==='gypsumType'){
   const product=gypsumProducts[s.gypsumType];if(product){s.gypsumDepth=product.depth;s.gypsumRate=product.rate;s.gypsumPack=product.size;s.gypsumLegacyName=false;if(s.gypsumType==='fine')s.gypsumFinish=false;}
  }
  if(k==='Binder'){s.BinderRate=masonryProducts[s.Binder]?.[3]||1.75;s.Override='';s.Litres=''}
  refresh();
 }
 form.addEventListener('change',e=>{const f=e.target;if(f.dataset.componentBuy!==undefined){s.componentExclusions??={};s.componentExclusions[s.job]??={};s.componentExclusions[s.job][f.dataset.componentBuy]=!f.checked;edited();preview();return;}changeField(f);});
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-mc]');if(!b||!root.isConnected)return;
  const {mc:a,key:k}=b.dataset,items=groups(d).get(k);
  if(a==='visual-select'){
   const field=b.dataset.field;if(!materialPhotoKeys.has(field))return;
   const select=q('select[name="'+field+'"]');
   if(!select||!Array.from(select.options||[]).some(o=>o.value===k))return;
   if(select.value===k){const panel=b.closest('details');if(panel)panel.open=false;return}
   select.value=k;changeField(select);q('[data-visual-field="'+field+'"] summary')?.focus({preventScroll:true});return;
  }
  if(installationJob(s.job)&&['installUseMeasure','installAdd','installEdit','installDelete','installCancel'].includes(a)){
   if(a==='installUseMeasure'){
    const m=measure(s.measurement),p=INSTALL_PRODUCTS[s.installProduct];if(installationMeasurementUnit(m)!==p?.unit||!(num(m.result)>0)||needsPlanReview(m))return;
    s.installAmount=m.result;s.installFromMeasure=true;
   }
   if(a==='installAdd'){
    let row;try{row=installationRow(s,d)}catch(e){msg(messages[e.message]||messages.installQuantity);return}
    if(row.variant)s.prices[installRowRef(INSTALL_PRODUCTS[row.product],row)+'|'+(row.pack>1?'ud':INSTALL_PRODUCTS[row.product].unit)]=row.customPrice;
    const i=s.installRows.findIndex(x=>x.id===row.id);
    if(i>=0)s.installRows[i]=row;else s.installRows.push(row);
    s.installEditing='';s.installAmount='';s.installFromMeasure=false;s.installRepeat=1;clearInstallEntry(s);
   }
   if(a==='installEdit'){
    const row=s.installRows.find(x=>x.id===k),p=INSTALL_PRODUCTS[row?.product];if(!row||!p)return;
    Object.assign(s,{installEditing:row.id,installFamily:p.family,installProduct:row.product,installAmount:row.amount,installRepeat:row.repeat,installPack:row.pack,installWaste:row.waste,installFromMeasure:row.measured,installName:row.customName??p.name,installUnitPrice:installRefPrice(s,d,p,row),installDimA:(row.dimensions||p.dimensions)?.[0]??null,installDimB:p.id==='basin-screen'&&!row.dimensions?'':(row.dimensions||p.dimensions)?.[1]??null});
   }
   if(a==='installDelete'){s.installRows=s.installRows.filter(x=>x.id!==k);if(s.installEditing===k){s.installEditing='';s.installAmount='';s.installFromMeasure=false;}}
   if(a==='installCancel'){s.installEditing='';s.installAmount='';s.installFromMeasure=false;clearInstallEntry(s);}
   edited();refresh();return;
  }
  if(a==='tab'){msg('');if(k==='calc'&&submitted&&tab!=='calc'){reset();return}switchTab(k);return}
  if(a==='reset'){reset();msg('Nuevo cálculo');return}
  if(a==='tileUseMetres'&&tiles(s)&&s.texture==='custom'&&tileMetreSuggestion(s)){edited();s.tileDimensionUnit='m';refresh();return}
  if(a==='tileClear'){s.tileQuery=s.tileFinishFilter='';refresh();return}
  if(a==='saveProject'||a==='saveBudget'){
   if(!bill||submitted||bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity))return;
   if(a==='saveBudget'){save();if(submitted)transfer(submitted,groups(d).get(submitted));return}
   chooseProject(p=>{
    if(p.id===selectedProjectId){save();return !!submitted}
    const link=measure(s.measurement),old=d,previous=selectedProjectId,edit=editing,zone=link?zoneFor(d,link):entryZone(d,{name:s.title||defaultTitle()},groups(d).get(editing)?.[0]);
    d=dataFor(p.id);selectedProjectId=p.id;editing='';
    if(link&&!d.measurements.some(x=>x.id===link.id))d.measurements.push(structuredClone({...link,zone}));
    save(zone);
    if(!submitted){d=old;selectedProjectId=previous;editing=edit;return false}
    openSection('materiales',p.id);$('#mc [data-key="saved"]').click();renderProjects();
   });return
  }
  if(a==='save'){save();return}
  if(a==='print'){printShop();return}
  if(a==='voice'){speak();return}
  if(a==='undo'&&undo){
   if(undo.after!==JSON.stringify([d.materials,d.budget,d.measurements])){msg('Hay cambios posteriores. No se puede deshacer.');return}
   const previous={...d};Object.assign(d,JSON.parse(undo.before));
   if(!persistData()){Object.assign(d,previous);return}
   undo=null;submitted=editing='';s=initial();records();msg('Cambio deshecho.');return;
  }
  if(a==='delete'&&items){
   if(!confirm('¿Borrar este cálculo de materiales? Las partidas enviadas al presupuesto se conservarán.'))return;
   if(change(()=>{d.materials=d.materials.filter(x=>groupKey(x)!==k)})){
    if(editing===k){editing=submitted='';s=initial()}
    records();msg('Cálculo eliminado.');goto(root);
   }return;
  }
  if(a==='legacyPrice'){
   const x=d.materials.find(t=>t.id===k);if(!x)return;
   const quantity=prompt('Cantidad de compra final en '+x.materialUnit,String(qty(x)));if(quantity===null)return;
   if(!validPurchaseQuantity(x,quantity)){alert('Cantidad no válida.');return}
   const val=prompt('Precio sin IVA por '+x.materialUnit+' (€)',String(x.unitPrice??''));if(val===null)return;
   if(!Number.isFinite(number(val))){alert('Introduce un precio válido.');return}
   if(change(()=>{if(number(quantity)!==qty(x)){x.quantity=x.calculated=number(quantity);x.waste=0}x.unitPrice=num(val);x.priceSource='manual';for(const line of d.budget)if(line.materialId===x.id||line.calculationGroupId==='single-'+x.id||line.sourceId==='single-'+x.id)line.needsMaterialReview=true;d.materialPriceDefaults??={};d.materialPriceDefaults[x.priceKey||keyFor(x)]=x.unitPrice}))records();return;
  }
  if(a==='copy'&&items){copyWork(d,'materials',k);return}
  if(a==='budget'&&items){if(items.some(x=>materialNeedsReview(d,x))){msg('Actualiza la medición con Modificar antes de presupuestar.');goto(root);return}transfer(k,items);return}
  if(a==='edit'&&items){
   if(items.some(x=>needsPlanReview(d.measurements.find(m=>m.id===x.measurementId)))){msg('Actualiza la medición de origen desde Planos antes de modificar el cálculo.');goto(root);return}
   const config=items.find(x=>x.mcConfig)?.mcConfig;
   if(!config)return;
   s={...restoreMaterialConfig(config),prices:{}};editing=k;submitted='';compare=null;
   for(const x of items)s.prices[neutralPriceKey(x.priceKey||keyFor(x))]=x.unitPrice;
   if(items[0].stale&&measure(s.measurement))fromMeasurement(s.measurement);
   if(installationJob(s.job)&&s.measurement&&!measure(s.measurement))fromMeasurement('');
   if(s.mode==='saved'&&!measure(s.measurement)){s.mode='direct';s.measurement='';s.area=items[0].workArea}
   
   form.innerHTML='';switchTab('calc');msg('Editando el cálculo guardado.');goto(root);return;
  }
  if(a==='favorite'){
   const fav=favorites(),next=fav.includes(s.Format)?fav.filter(x=>x!==s.Format):[s.Format,...fav];
   try{localStorage.setItem(accountKey('lqdd-mc-favorites'),JSON.stringify(next));refresh()}catch{msg('No se pudo guardar el favorito.')}return;
  }
  if(a==='compare'&&bill){editing=submitted='';
   compare={name:s.title||bill.items[0].name,rate:sum(bill.items)/bill.area};preview();goto(root);msg('Elige otro formato para comparar el coste por m².');return;
  }
  if(a==='stopCompare'){compare=null;preview();msg('');return}
  if(a==='piece')setPiece(s,k);
  else if(a==='job'){
   if(k===s.job)return;
   if(installationJob(k)||installationJob(s.job)){
    if(installationJob(s.job)&&s.installRows.length&&!submitted&&!confirm('¿Cambiar de familia de trabajos? Si no guardas esta lista, se perderá.'))return;
    const link=measure(s.measurement);s={...initial(),job:k};editing=submitted='';compare=null;
    if(installationJob(k)){normalizeInstallation(s);if(installationMeasurementUnit(link))fromMeasurement(link.id)}
    else if(link?.unit==='m²')fromMeasurement(link.id);
    edited();refresh();return;
   }
   const wasFloor=floor(s),wasCeiling=s.job==='ceiling';s.job=k;s.quantityOverrides={};
   if(tiles(s)||wetJob(s)){
    const {mode,area,length,height,measurement,open,structuralOpen,waste}=s;
    s={...(tiles(s)?newCeramicCalculation(k):{...initial(),job:k}),mode,area,length,height,measurement,open,structuralOpen,waste};
    editing=submitted='';compare=null;
   }
   if(k==='ceiling'&&!s.measurement){s.mode='size';s.length=s.height=s.area='';s.open=0;}
   if(wasCeiling&&k!=='ceiling'&&!s.measurement){s.mode='direct';s.length=s.height=s.area='';s.open=0;}
   if(isMason(s))setPiece(s,k==='block'?10568285:10455564);
   if(s.mode==='perimeter'&&(floor(s)||tiles(s))){s.mode='direct';s.area=s.length=s.height='';s.open=0}
   if(s.measurement&&(wasCeiling||k==='ceiling'||wasFloor!==floor(s)||measure(s.measurement)?.sourcePlan))fromMeasurement(s.measurement);
   if(k==='drywall'&&!s.height&&s.mode!=='size')s.height=2.5;
  }else if(a==='mode'){
   if(s.mode===k)return;
   s.mode=k;s.measurement='';s.quantityOverrides={};s.open=0;s.area='';s.length='';s.height=s.job==='drywall'?2.5:'';
  }else return;
  edited();refresh();
 });
 root.mc={snapshot:()=>{remember();return {s:structuredClone(s),tab,editing,submitted,compare,undo}},restore:value=>{
  s=restoreMaterialConfig(value.s);editing=value.editing||'';submitted=value.submitted||'';compare=value.compare||null;undo=value.undo||null;
  if(editing&&!groups(d).has(editing)){editing=submitted=''}
  form.innerHTML='';switchTab(value.tab==='saved'||value.tab==='shop'?value.tab:'calc');
 },load:id=>{
  if(!editing)s=initial();
  const m=measure(id);
  if(m){
   const name=String(m.name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
   const job=installationJobFor(name)||(/techo|falso techo/.test(name)&&/pladur|carton yeso|yeso laminado/.test(name)?'ceiling':/bloques?/.test(name)?'block':/ladrillos?/.test(name)?'brick':/pladur|carton yeso|yeso laminado/.test(name)?'drywall':/alicat|azulejo/.test(name)?'tileWall':/solado|soleria|pavimento/.test(name)?'tileFloor':/enfosc/.test(name)?'render':/enlucido|yeso/.test(name)?'gypsum':/hormigon|solera/.test(name)?'concrete':null);
   if(job){
    s.job=job;
    const config=d.materials.slice().reverse().find(x=>x.mcConfig?.job===job)?.mcConfig;
    if(installationJob(job)){s=normalizeInstallation({...initial(),job});editing=submitted='';compare=null;}else if(tiles(s)||wetJob(s)){
     s=tiles(s)?newCeramicCalculation(job):{...initial(),job};editing=submitted='';compare=null;
    }else if(config){
     const {mode,area,length,height,measurement,open,prices,title}=s;
     s={...s,...restoreMaterialConfig(config),mode,area,length,height,measurement,open,prices,title,quantityOverrides:{},...(tiles(config)?{tileWedges:false,tileWorkArea:'',tilePliers:false}:{})};
    }else if(isMason(s))setPiece(s,job==='block'?10568285:10455564);
   }else msg('Revisa el tipo de trabajo antes de guardar.');
  }
  fromMeasurement(id);form.innerHTML='';switchTab('calc');saveDraft(storageKey,s);goto(bill?q('#mcPreview'):root)
 }};
 refresh();
}
return {render,mount,purchaseQuantity,genericMaterialName};
};

const materialsUI=createMaterialCalculator(()=>pendingPlanMeasurement);
function renderMaterials(){return materialsUI.render()}
function updateAdvancedSystemFields(){materialsUI.mount()}
function openMaterialMeasurement(id){$('#mc')?.mc?.load(id)}

// Las compras y los costes de obra deben valorar las mismas referencias y no duplicar el stock.
function materialGroupKey(x){return x.calculationGroupId||(x.calculationMode==='advanced-system'?'legacy-'+x.measurementId+'-'+(x.system||x.calculationName||'materials'):'single-'+x.id)}
function materialGroups(d){
 const map=new Map();
 for(const x of d.materials||[]){
  const k=materialGroupKey(x);
  if(!map.has(k))map.set(k,[]);
  map.get(k).push(x);
 }
 return map;
}
function aggregateShopping(list){
 const map=new Map();
 for(const x of list){
  const key=JSON.stringify([x.name,x.materialUnit,x.provider||'',num(x.unitPrice)]);
  if(!map.has(key))map.set(key,{...x,calculated:0});
  map.get(key).calculated+=num(x.calculated??x.quantity);
 }
 return [...map.values()].sort((a,b)=>(a.provider||'').localeCompare(b.provider||'')||String(a.name||'').localeCompare(String(b.name||'')));
}

// Gestión por obra. El presupuesto usa las mismas líneas redondeadas que el documento.
const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
function quoteAmounts(q,rows){
 const entries=rows.filter(b=>b.type!=='labor').map(x=>({...x,unitPrice:+(num(x.unitPrice)*(1+Math.max(0,num(q.uplift))/100)).toFixed(6)}));
 const subtotal=cents(entries.reduce((s,b)=>s+cents(num(b.quantity)*b.unitPrice),0));
 const discountRate=Math.max(0,Math.min(100,num(q.discountRate))),discount=cents(subtotal*discountRate/100);
 const base=cents(subtotal-discount),vatRate=Math.max(0,Math.min(100,num(q.vatRate))),vat=cents(base*vatRate/100);
 return {entries,subtotal,discountRate,discount,base,vatRate,vat,total:cents(base+vat)}
}
function nextQuoteNumber(year){
 const prefix=year+'-';
 const last=Math.max(num(localStorage.getItem(accountKey(prefix+'sequence'))),num(localStorage.getItem(accountKey('LQDD-'+prefix+'sequence'))),...Object.values(projectData).map(d=>{
  const n=String(d?.budgetQuote?.number||'').replace(/^LQDD-(?=\d{4}-\d+$)/,'');
  return n.startsWith(prefix)&&/^\d{5,}$/.test(n.slice(prefix.length))?num(n.slice(prefix.length)):0
 }));
 return prefix+String(last+1).padStart(5,'0')
}
function issueQuote(d){
 if(d.budgetQuote)return;
 d.budgetQuote=defaultBudgetQuote();
 const n=d.budgetQuote.number;
 try{localStorage.setItem(accountKey(n.slice(0,5)+'sequence'),String(Number(n.slice(5))))}catch{}
}
function stamp(d){
 return JSON.stringify([project()?.name,d.budgetQuote,d.budget.filter(x=>x.type!=='labor').map(x=>[x.name,x.unit,x.quantity,x.unitPrice])])
}
function validStatus(d){return d.approval?.version===stamp(d)?d.approval.state:'Borrador'}
function professionalStamp(d){
 const groups=budgetZoneGroups(d,d.budget.filter(x=>x.type!=='labor'));
 return JSON.stringify([stamp(d),groups.map(z=>[z.zone,z.groups.map(g=>[budgetWorkTitle(d,g,z.zone),g.measurement?.result,g.measurement?.unit,quoteZoneComponents(d,g,z.zone).map(b=>[b.name,b.unit,b.quantity,b.unitPrice])])])]);
}
function signature(d,role='client'){
 const record=role==='professional'?d.professionalSignature:d.approval;
 const valid=role==='professional'?record?.version===professionalStamp(d)&&!budgetNeedsReview(d):validStatus(d)!=='Borrador';
 if(!valid||!record?.ink)return '';
 return '<img style="display:block;width:145px;max-width:100%" alt="Firma manuscrita '+(role==='professional'?'del profesional':'del cliente')+'" src="'+esc(record.ink)+'"><small>'+esc(record.date)+'</small>'
}
function saveProfessionalSignature(d,version,ink){
 if(!ink||version!==professionalStamp(d)||budgetNeedsReview(d))return false;
 const old=d.professionalSignature;
 d.professionalSignature={version,ink,date:new Date().toLocaleDateString('es-ES')};
 if(!persistData()){d.professionalSignature=old;return false}
 renderModule();return true;
}
function quoteActions(d){
 const status=validStatus(d);
 return `<section class="ops no-print"><h3>Seguimiento del presupuesto</h3>
 <label>Estado<select id="opsState">${['Borrador','Enviado','Aceptado','Rechazado','Cobrado'].map(s=>'<option '+(s===status?'selected':'')+'>'+s+'</option>').join('')}</select></label>
 <div class="ops-actions"><button data-ops="sign-professional">Firma del profesional</button><button data-ops="sign">Firma del cliente</button><button data-ops="share">Compartir resumen</button><button data-action="workspace-tab" data-tab="control">Ver costes</button></div>
 <small>Cada firma se vincula al presupuesto actual. Al modificarlo, se vuelve a borrador y las firmas dejan de mostrarse. Guarda el PDF firmado antes de editar. Numeración local por año.</small></section>`
}
function approve(d,state,ink){
 if(state!=='Borrador'&&budgetNeedsReview(d))return alert('Revisa las partidas y cálculos pendientes antes de cambiar el estado.');
 if(state!=='Borrador'&&!d.budget.some(x=>x.type!=='labor'))return alert('Añade partidas antes de cambiar el estado.');
 const old=d.approval,keep=validStatus(d)!=='Borrador'&&['Aceptado','Cobrado'].includes(state);
 d.approval={state,version:state==='Borrador'?'':stamp(d),ink:ink||(keep?old.ink:''),date:ink?new Date().toLocaleDateString('es-ES'):old?.date};
 if(!persistData())d.approval=old;
 renderModule()
}
function signQuote(d,role='client'){
 const professional=role==='professional';
 if(budgetNeedsReview(d))return alert('Revisa las partidas y cálculos pendientes antes de firmar.');
 if(!String(professional?d.budgetQuote.businessName||'':d.budgetQuote.clientName||'').trim())return alert(professional?'Completa el nombre del profesional o empresa para firmar.':'Completa el nombre del cliente para firmar.');
 const entries=d.budget.filter(x=>x.type!=='labor');
 if(!entries.length||budgetPartGroups(d,entries).some(g=>quotePartComponents(g).some(x=>!num(x.unitPrice))))return alert('Revisa las partidas y los precios antes de firmar.');
 const dialog=document.createElement('dialog'),version=professional?professionalStamp(d):stamp(d);
 dialog.className='dialog save-target ops';
 dialog.innerHTML=`<h3>${professional?'Firma del profesional':'Aceptación del cliente'} · ${esc(d.budgetQuote.number)}</h3><p>${esc(professional?d.budgetQuote.businessName:d.budgetQuote.clientName)} · ${fmt(quoteAmounts(d.budgetQuote,d.budget).total)} € con IVA</p><p>${professional?'Firma aquí como profesional que emite el presupuesto. No cambia la aceptación del cliente.':'Firma aquí para aceptar el presupuesto revisado.'} La firma queda guardada con esta obra.</p><canvas width="600" height="230" style="width:100%;background:white;touch-action:none;border:1px solid #789"></canvas><div class="ops-actions"><button>Cancelar</button><button>Limpiar</button><button>${professional?'Guardar mi firma':'Aceptar y firmar'}</button></div>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const c=dialog.querySelector('canvas'),ctx=c.getContext('2d'),[cancel,clear,save]=dialog.querySelectorAll('button');
 let down=null,dirty=false;
 function point(e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*230/r.height]}
 c.onpointerdown=e=>{down=e.pointerId;c.setPointerCapture(down);ctx.beginPath();ctx.moveTo(...point(e))};
 c.onpointermove=e=>{if(e.pointerId===down){ctx.lineWidth=3;ctx.lineTo(...point(e));ctx.stroke();dirty=true}};
 c.onpointerup=c.onpointercancel=()=>down=null;
 cancel.onclick=()=>dialog.close();clear.onclick=()=>{ctx.clearRect(0,0,600,230);dirty=false};
 save.onclick=()=>{if(!dirty||dataFor()!==d||(professional?professionalStamp(d):stamp(d))!==version)return alert('Revisa el documento y firma antes de guardar.');if(professional){if(!saveProfessionalSignature(d,version,c.toDataURL()))return}else approve(d,'Aceptado',c.toDataURL());dialog.close()}
}
const todayLocal=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const COST_LABELS={materials:'Materiales',labour:'Personal',transport:'Transporte',other:'Otros gastos'};
const journalCategory=r=>r.kind==='Materiales'?'materials':r.kind==='Jornada'?'labour':r.kind==='Transporte'?'transport':['Cobro','Antes','Durante','Después'].includes(r.kind)?null:'other';
const journalLabel=r=>COST_LABELS[journalCategory(r)]||r.kind;
const opsExpandedCategories=new Map();
function opsExpanded(){const id=selectedProjectId;if(!opsExpandedCategories.has(id))opsExpandedCategories.set(id,new Set());return opsExpandedCategories.get(id)}

const COST_CATEGORIES=Object.keys(COST_LABELS);
const expenseAmount=r=>cents(r.kind==='Jornada'&&r.paymentBasis==='day'?num(r.rate):num(r.units)*num(r.rate));
const journalHours=r=>num(r.paymentBasis==='day'?r.hours:r.units);
const workerKey=name=>String(name||'').trim().toLocaleLowerCase('es').replace(/\s+/g,' ');
function dailyJournalEntry(values){
 const hours=parseLabourCost(values.hours),rate=parseLabourCost(values.rate),description=String(values.description||'').trim();
 if(hours===null||hours<=0||hours>24||rate===null||!description)return null;
 return {paymentBasis:'day',units:1,hours,rate,description};
}
function existingWorkerDay(d,name,date){return (d.journal||[]).filter(r=>!r.removed&&r.kind==='Jornada'&&r.date===date&&workerKey(r.name)===workerKey(name))}

const budgetAmount=r=>cents(num(r.quantity)*num(r.unitPrice));
function classifyBudgetCost(line){
 if(line.materialId||line.calculationGroupId||line.source==='materials-calculation')return 'materials';
 if(line.source==='labour')return 'sale';
 if([...COST_CATEGORIES,'sale'].includes(line.costCategory))return line.costCategory;
 return /^(transporte|portes?|gasolina|gasoil|combustible|peajes?)\b/i.test(String(line.name||'').trim())?'transport':'other';
}
function costPlan(d){
 const materials=d.materials||[],budget=d.budget||[],groups=materialGroups(d);
 const materialIds=new Set(materials.map(r=>r.id).filter(Boolean));
 const jobs=budget.filter(r=>r.type==='labor'),jobIds=new Set(jobs.map(r=>r.id).filter(Boolean));
 const includedGroups=new Set(),includedMaterials=new Set(),includedJobs=new Set();
 const value=shoppingTotals(aggregateShopping(materials).map(x=>supply(x,d)));
 const planned={materials:value.required,labour:cents(jobs.reduce((sum,r)=>sum+labourCostAmount(r),0)),transport:0,other:0};
 const manual=[];
 const entries=budget.filter(r=>r.type!=='labor');
 for(const line of entries){
  const group=line.calculationGroupId||(line.source==='materials-calculation'?line.sourceId:'');
  if(group&&groups.has(group)){includedGroups.add(group);continue}
  if(line.materialId&&materialIds.has(line.materialId)){includedMaterials.add(line.materialId);continue}
  if(line.source==='labour'&&line.sourceId&&jobIds.has(line.sourceId)){includedJobs.add(line.sourceId);continue}
  const category=classifyBudgetCost(line);
  if(!line.materialId&&!group&&line.source!=='materials-calculation'&&line.source!=='labour')manual.push(line);
  if(category!=='sale')planned[category]=cents(planned[category]+budgetAmount(line));
 }
 const unsentMaterials=materials.filter(x=>!includedGroups.has(materialGroupKey(x))&&!includedMaterials.has(x.id)).length;
 const unsentJobs=jobs.filter(x=>!includedJobs.has(x.id)).length;
 return {planned,value,manual,unsentMaterials,unsentJobs,labourJobs:jobs,unconfirmedLabour:jobs.filter(job=>!labourCostConfirmed(job)).length,orphanLabour:entries.filter(line=>line.source==='labour'&&!jobIds.has(line.sourceId)).length,hasQuote:entries.length>0};
}
function costBasis(planned,journal,value){
 return JSON.stringify([COST_CATEGORIES.map(k=>planned[k]),COST_CATEGORIES.map(k=>journal[k]),value.required,value.covered,value.purchase]);
}
function closedCostAmounts(raw,journal){
 const amounts={};
 for(const k of COST_CATEGORIES){
  const v=raw?.[k];if(v===undefined||v===null||String(v).trim()==='')return null;
  const n=Number(String(v).trim().replace(',','.'));if(!Number.isFinite(n)||n<0||n>1e10||cents(n)<journal[k])return null;
  amounts[k]=cents(n);
 }
 return amounts;
}
function costs(d){
 const rows=(d.journal||[]).filter(r=>!r.removed),journal={materials:0,labour:0,transport:0,other:0};
 let paid=0;
 for(const r of rows){
  const amount=expenseAmount(r);
  if(r.kind==='Cobro')paid=cents(paid+amount);
  else {const category=journalCategory(r);if(category)journal[category]=cents(journal[category]+amount)}
 }
 const plan=costPlan(d),basis=costBasis(plan.planned,journal,plan.value),closure=d.costClosure;
 // Los cierres de tres categorías conservan su validez si no hay transporte que separar.
 const legacyBasis=JSON.stringify([[plan.planned.materials,plan.planned.labour,cents(plan.planned.other+plan.planned.transport)],[journal.materials,journal.labour,cents(journal.other+journal.transport)],plan.value.required,plan.value.covered,plan.value.purchase]);
 const legacyClosure=!!closure?.amounts&&closure.amounts.transport===undefined;
 const compatibleLegacy=legacyClosure&&closure.basis===legacyBasis&&!plan.planned.transport&&!journal.transport;
 const reviewed=closedCostAmounts(compatibleLegacy?{...closure.amounts,transport:0}:closure?.amounts,journal);
 const complete=d.costsComplete===true&&(closure?.basis===basis||compatibleLegacy)&&!!reviewed;
 const needsCloseReview=d.costsComplete===true&&!complete;
 // Preserve forecasts and journal independently. Final verified amounts replace (not add to) estimates.
 const forecast=Object.fromEntries(COST_CATEGORIES.map(k=>[k,complete?reviewed[k]:Math.max(plan.planned[k],journal[k])]));
 const sum=obj=>cents(COST_CATEGORIES.reduce((n,k)=>n+obj[k],0));
 const spent=sum(journal),costTotal=sum(forecast),expected=sum(plan.planned);
 const q=quoteAmounts(d.budgetQuote||{vatRate:21},d.budget||[]);
 return {...plan,complete,needsCloseReview,basis,rows,spent,q,labour:journal.labour,paid,journal,forecast,expected,costTotal,margin:cents(q.base-costTotal)}
}
// Preseleccionar exclusivamente costes existentes; preservar los importes revisados al reabrir.
function closeCostSelection(d,current){
 let prior=d.costClosure?.amounts||{};
 const sameBasis=d.costClosure?.basis===current.basis;
 if(prior.transport===undefined&&prior.other!==undefined){
  const combined=parseLabourCost(prior.other)??0;
  const transport=cents(Math.min(Math.max(current.planned.transport,current.journal.transport),Math.max(0,combined-current.journal.other)));
  prior={...prior,transport,other:cents(combined-transport)};
 }
 const defaults={},visible=[];
 for(const k of COST_CATEGORIES){
  const previous=parseLabourCost(prior[k]);
  defaults[k]=cents(Math.max(current.journal[k],sameBasis&&previous!==null?previous:Math.max(current.forecast[k],previous??0)));
  if(defaults[k]>0||current.forecast[k]>0)visible.push(k);
 }
 return {defaults,visible};
}
function readClosingAmounts(visible,getValue,journal){
 const active=new Set(visible);
 return closedCostAmounts(Object.fromEntries(COST_CATEGORIES.map(k=>[k,active.has(k)?getValue(k):0])),journal);
}
function closeCostField(k,current,amount){
 return `<label class="ops-final-cost"><strong>${COST_LABELS[k]}</strong><small>Previsto: ${fmt(current.planned[k])} € · Anotado: ${fmt(current.journal[k])} €</small><span>Coste definitivo (€)</span><input name="${k}" type="number" step=".01" min="${current.journal[k]}" max="10000000000" value="${amount.toFixed(2)}" required inputmode="decimal"></label>`;
}
function closeCostsDialog(d){
 const current=costs(d),dialog=document.createElement('dialog'),selection=closeCostSelection(d,current),visible=new Set(selection.visible);
 const missing=COST_CATEGORIES.filter(k=>!visible.has(k));
 dialog.className='dialog save-target ops ops-close-dialog';
 dialog.innerHTML=`<form><h3 tabindex="-1" autofocus>Confirmar cierre de costes</h3><p class="ops-close-intro">${visible.size?'Importes rellenados automáticamente. Revisa solo los gastos que correspondan a esta obra.':'No se han registrado costes de materiales, personal, transporte ni otros gastos.'}</p>
 <div class="ops-close-fields">${selection.visible.map(k=>closeCostField(k,current,selection.defaults[k])).join('')}</div>
 ${missing.length?`<details class="ops-add-cost"><summary>¿Falta algún coste?</summary><p>Añade una categoría solo si tienes un gasto sin registrar.</p><div class="ops-add-cost-buttons">${missing.map(k=>`<button type="button" data-add-close-cost="${k}">+ ${COST_LABELS[k]}</button>`).join('')}</div></details>`:''}
 <div class="ops-close-preview" aria-live="polite"></div><p class="ops-close-confirm-note">Al confirmar, declaras que se han incluido todos los costes reales de la obra, sin duplicados. Este cierre es interno.</p>
 <div class="ops-actions"><button type="button" data-cancel-close>Cancelar</button><button type="submit" class="ops-confirm-close">Confirmar cierre</button></div></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 dialog.querySelector('h3')?.focus({preventScroll:true});dialog.scrollTop=0;
 const form=dialog.querySelector('form'),preview=dialog.querySelector('.ops-close-preview'),fields=form.querySelector('.ops-close-fields');
 const read=()=>readClosingAmounts(visible,k=>form.elements.namedItem(k)?.value,current.journal);
 function refresh(){
  const m=read();if(!m){preview.textContent='Introduce importes válidos, no inferiores al diario. Si el diario contiene un error, corrígelo antes.';return}
  const total=cents(COST_CATEGORIES.reduce((n,k)=>n+m[k],0));preview.innerHTML='<strong>Coste definitivo: '+fmt(total)+' €</strong>'+(current.hasQuote?'<strong>Resultado antes de impuestos: '+fmt(cents(current.q.base-total))+' €</strong>':'');
 }
 form.addEventListener('input',refresh);refresh();
 form.addEventListener('click',e=>{
  const button=e.target.closest('[data-add-close-cost]');if(!button)return;
  const k=button.dataset.addCloseCost;if(!COST_CATEGORIES.includes(k)||visible.has(k))return;
  visible.add(k);fields.insertAdjacentHTML('beforeend',closeCostField(k,current,selection.defaults[k]));button.remove();
  const extra=form.querySelector('.ops-add-cost');if(extra&&!extra.querySelector('[data-add-close-cost]'))extra.remove();
  form.querySelector('.ops-close-intro').textContent='Revisa los costes de esta obra antes de cerrar.';
  refresh();form.elements.namedItem(k)?.focus();
 });
 dialog.querySelector('[data-cancel-close]').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();const latest=costs(d),amounts=read();
  if(d!==dataFor()||latest.basis!==current.basis||latest.hasQuote!==current.hasQuote||latest.q.base!==current.q.base){alert('Los importes han cambiado. Abre de nuevo el cierre para revisar los datos actualizados.');dialog.close();return}
  if(!amounts)return;
  const old=d.costsComplete,oldClosure=d.costClosure;d.costsComplete=true;d.costClosure={amounts,basis:latest.basis,confirmedAt:new Date().toISOString()};
  if(!persistData()){if(old===undefined)delete d.costsComplete;else d.costsComplete=old;if(oldClosure===undefined)delete d.costClosure;else d.costClosure=oldClosure;return}
  dialog.close();renderModule();
 };
}
function receiptFields(v={}){
 return `<div class="ops-fields"><label>Emisor / acreedor (opcional)<input name="receiptIssuer" maxlength="160" value="${esc(v.issuer||'')}"></label><label>NIF del emisor (opcional)<input name="receiptTaxId" maxlength="30" value="${esc(v.issuerTaxId||'')}"></label><label>N.º de factura o justificante<input name="receiptDocument" maxlength="100" value="${esc(v.document||'')}"></label><label>Fecha del justificante (opcional)<input type="date" name="receiptDate" value="${esc(v.date||'')}"></label><label>IVA según justificante (€)<input name="receiptVat" type="number" step=".01" min="0" max="10000000000" value="${v.vat===undefined||v.vat===null?'':esc(v.vat)}" placeholder="Sin informar"></label></div><small>No calculamos el IVA ni su deducción. Introduce 0 solo si sabes que no hay IVA.</small>`;
}
function readReceipt(v){
 const text=(key,max)=>String(v.get(key)||'').trim().slice(0,max);
 const raw=String(v.get('receiptVat')??'').trim(),vat=raw?parseLabourCost(raw):null;
 if(raw&&vat===null)return null;
 return {issuer:text('receiptIssuer',160),issuerTaxId:text('receiptTaxId',30),document:text('receiptDocument',100),date:text('receiptDate',10),vat:vat===null?null:cents(vat)};
}
function receiptHasData(r){return !!r&&(!!r.issuer||!!r.issuerTaxId||!!r.document||!!r.date||r.vat!==null&&r.vat!==undefined)}
function receiptDetails(r){
 const x=r.receipt;if(!receiptHasData(x))return '';
 return `<div class="ops-receipt-data">${x.issuer?'<small>Emisor: '+esc(x.issuer)+'</small>':''}${x.issuerTaxId?'<small>NIF: '+esc(x.issuerTaxId)+'</small>':''}${x.document?'<small>Justificante: '+esc(x.document)+'</small>':''}${x.date?'<small>Fecha del justificante: '+esc(x.date)+'</small>':''}${x.vat!==null&&x.vat!==undefined?'<small>IVA informado: '+fmt(x.vat)+' €</small>':''}</div>`;
}
function expenseReceiptDialog(d,row=null){
 if(row&&(!journalCategory(row)||row.removed))return;
 const dialog=document.createElement('dialog'),owner=cloudUser?.id,epoch=authEpoch;
 dialog.className='dialog save-target ops ops-receipt-dialog';
 dialog.innerHTML=`<form><h3>${row?'Datos del justificante':'Registrar compra real de materiales'}</h3>
 ${row?`<p><strong>${esc(row.name||journalLabel(row))}</strong> · ${fmt(expenseAmount(row))} € sin IVA</p>`:'<p>Registra cada compra efectiva una sola vez. No vuelvas a anotar el cálculo automático: la previsión y las compras reales se comparan sin duplicarlas.</p><div class="ops-fields"><label>Fecha de compra<input name="date" type="date" value="'+todayLocal()+'" required></label><label>Concepto<input name="concept" maxlength="100" required placeholder="Ej. Cemento y arena"></label><label>Importe sin IVA (€)<input name="rate" type="number" min="0" max="10000000000" step=".01" required></label><label>Notas<input name="memo" maxlength="400"></label></div>'}
 ${receiptFields(row?.receipt||{})}<label>${row?.photo?'Sustituir foto (opcional)':'Foto del justificante (opcional)'}<input name="photo" type="file" accept="image/*"></label><small>Conserva el documento original, aunque adjuntes una foto.</small>
 <div class="ops-actions"><button type="button" data-cancel-receipt>Cancelar</button><button type="submit" class="ops-submit">Guardar</button></div><p data-receipt-status role="status"></p></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const form=dialog.querySelector('form'),status=dialog.querySelector('[data-receipt-status]'),button=form.querySelector('button[type="submit"]');
 dialog.querySelector('[data-cancel-receipt]').onclick=()=>dialog.close();
 form.onsubmit=async e=>{
  e.preventDefault();if(button.disabled)return;
  const v=new FormData(form),receipt=readReceipt(v),name=String(v.get('concept')||'').trim(),rate=parseLabourCost(v.get('rate')),date=v.get('date');
  if(!receipt||(!row&&(!name||rate===null||!date))){status.textContent='Revisa el concepto, la fecha y los importes.';return}
  button.disabled=true;status.textContent='Guardando…';
  try{
   const photo=await smallPhoto(v.get('photo'));
   if(!dialog.open||!sameAccount(owner,epoch)||d!==dataFor()||(row&&(!d.journal?.includes(row)||row.removed)))return;
   const previous=d.journal;
   if(row)d.journal=previous.map(r=>r===row?{...row,receipt,photo:photo||row.photo||''}:r);
   else d.journal=[{id:uid(),kind:'Materiales',date,name,units:1,rate,memo:String(v.get('memo')||''),photo,receipt},...(previous||[])];
   if(!persistData()){d.journal=previous;status.textContent='No se pudo guardar. Comprueba el espacio disponible.';return}
   opsExpanded().add(row?journalCategory(row):'materials');dialog.close();renderModule();
  }catch{status.textContent='No se pudo guardar. Prueba con una foto más pequeña.'}finally{button.disabled=false}
 };
}
function expenseReportRange(preset,from='',to='',now=todayLocal()){
 const [year,month]=now.split('-').map(Number),pad=n=>String(n).padStart(2,'0'),end=(y,m)=>y+'-'+pad(m)+'-'+pad(new Date(y,m,0).getDate());
 if(preset==='all')return {from:'',to:'',label:'Todo el historial'};
 if(preset==='month'){from=year+'-'+pad(month)+'-01';to=end(year,month)}
 if(preset==='quarter'){const start=Math.floor((month-1)/3)*3+1;from=year+'-'+pad(start)+'-01';to=end(year,start+2)}
 if(preset==='year'){from=year+'-01-01';to=year+'-12-31'}
 const dateOk=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!['month','quarter','year','custom'].includes(preset)||!dateOk(from)||!dateOk(to)||from>to)return null;
 const human=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
 return {from,to,label:human(from)+' – '+human(to)};
}
function buildExpenseReport(all,range,options={}){
 const chosen=projects.filter(p=>isProjectActive(p.id)&&(all||p.id===selectedProjectId));
 const categories=COST_CATEGORIES.map(k=>({key:k,label:COST_LABELS[k],amount:0})),rows=[],summaries=[];
 let undated=0,vatKnown=0,vatUnknown=0;
 for(const p of chosen){
  const d=projectData[p.id]||{measurements:[],materials:[],budget:[]},cost=costs(d);
  summaries.push({name:p.name,costTotal:cost.costTotal,complete:cost.complete,categories:COST_CATEGORIES.map(k=>({label:COST_LABELS[k],planned:cost.planned[k],journal:cost.journal[k],forecast:cost.forecast[k]}))});
  for(const r of cost.rows){
   const category=journalCategory(r);if(!category)continue;
   const date=String(r.date||''),validDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
   if((range.from||range.to)&&!validDate){undated++;continue}
   if(range.from&&date<range.from||range.to&&date>range.to)continue;
   const amount=expenseAmount(r),v=r.receipt||{},tax=parseLabourCost(v.vat),vat=tax===null?null:cents(tax);
   const item=categories.find(x=>x.key===category);item.amount=cents(item.amount+amount);
   if(vat===null)vatUnknown++;else vatKnown=cents(vatKnown+vat);
   rows.push({date:validDate?date:'',category:COST_LABELS[category],project:p.name,name:r.name,amount,vat,description:r.description,memo:r.memo,hours:r.kind==='Jornada'?fmt(journalHours(r)):null,daily:r.paymentBasis==='day',issuer:v.issuer,issuerTaxId:v.issuerTaxId,document:v.document,receiptDate:v.date,photo:r.photo});
  }
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.project).localeCompare(String(b.project))||String(a.name).localeCompare(String(b.name)));
 return {scope:all?'Todas las obras ('+chosen.length+')':chosen[0]?.name||'Obra',period:range.label,generated:todayLocal(),holder:options.holder||'',taxId:options.taxId||'',includePhotos:options.includePhotos!==false,categories,rows,projects:summaries,total:cents(categories.reduce((s,x)=>s+x.amount,0)),vatKnown,vatUnknown,undated};
}
function expenseReportDialog(d){
 const owner=cloudUser?.id,epoch=authEpoch,dialog=document.createElement('dialog'),profile=currentProfile(),quote=d.budgetQuote||{};
 dialog.className='dialog save-target ops ops-report-dialog';
 dialog.innerHTML=`<form><h3>Exportar gastos a PDF</h3><p>Descarga los gastos anotados y sus justificantes. El periodo utiliza la fecha del gasto registrada. Las previsiones se muestran aparte.</p>
 <div class="ops-fields"><label>Obras<select name="scope"><option value="project">Esta obra</option><option value="all">Todas mis obras</option></select></label>
 <label>Periodo<select name="period"><option value="all">Todo el historial</option><option value="month">Este mes</option><option value="quarter">Este trimestre</option><option value="year">Este año</option><option value="custom">Elegir fechas</option></select></label>
 <label data-report-date hidden>Desde<input name="from" type="date" disabled></label><label data-report-date hidden>Hasta<input name="to" type="date" disabled></label>
 <label>Nombre o empresa<input name="holder" maxlength="160" value="${esc(profile.company||profile.fullName||quote.businessName||'')}"></label><label>NIF (opcional)<input name="taxId" maxlength="30" value="${esc(quote.businessTaxId||'')}"></label></div>
 <label class="ops-report-check"><input name="photos" type="checkbox" checked> Incluir fotos de los justificantes</label>
 <p data-report-preview aria-live="polite"></p><small>Informe de control interno, no sustituye a facturas, libros registro ni declaraciones de IVA o IRPF. Guarda los justificantes originales.</small>
 <div class="ops-actions"><button type="button" data-cancel-report>Cancelar</button><button type="submit" class="ops-submit">Descargar PDF</button></div></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const form=dialog.querySelector('form'),preview=dialog.querySelector('[data-report-preview]'),button=form.querySelector('button[type="submit"]');
 const get=()=>{const v=new FormData(form),range=expenseReportRange(v.get('period'),v.get('from'),v.get('to'));return range?buildExpenseReport(v.get('scope')==='all',range,{holder:v.get('holder'),taxId:v.get('taxId'),includePhotos:v.get('photos')==='on'}):null};
 function refresh(){
  const custom=form.elements.namedItem('period').value==='custom';
  for(const label of form.querySelectorAll('[data-report-date]')){label.hidden=!custom;label.querySelector('input').disabled=!custom;label.querySelector('input').required=custom}
  const report=get();button.disabled=!report;
  preview.textContent=report?report.rows.length+' gasto(s) · '+fmt(report.total)+' € sin IVA'+(report.vatUnknown?' · '+report.vatUnknown+' sin IVA informado':''):'Selecciona un intervalo de fechas válido.';
 }
 form.addEventListener('change',refresh);refresh();
 dialog.querySelector('[data-cancel-report]').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();if(!sameAccount(owner,epoch)||dataFor()!==d)return;
  const report=get();if(!report)return;
  try{
   const pdf=window.LQDDExpensePdf?.createPdf(report);if(!pdf)throw Error('PDF no disponible');
   const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=document.createElement('a');
   const scope=String(report.scope).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,65)||'obra';
   a.href=url;a.download='Gastos-'+scope+'-'+todayLocal()+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);dialog.close();
  }catch{preview.textContent='No se pudo generar el PDF. Prueba sin fotos o con un periodo más corto.'}
 };
}
function renderExpense(r,workerEntry=false){
 const isWork=r.kind==='Jornada',isPhoto=['Antes','Durante','Después'].includes(r.kind);
 const amount=isPhoto?'':fmt(expenseAmount(r))+' €';
 const concept=workerEntry?(r.description||r.date||r.name):(r.name||journalLabel(r));
 return `<details class="ops-expense"><summary><span>${esc(concept||'Sin concepto')}</span><strong>${amount}</strong></summary><div class="ops-expense-detail"><small>${esc(r.date||'Sin fecha')} · ${esc(journalLabel(r))}${isWork?' · '+fmt(journalHours(r))+' h · '+(r.paymentBasis==='day'?'Pago por día':'Registro anterior'):''}</small>${isWork&&r.description?'<p>'+esc(r.description)+'</p>':''}${r.memo?'<p>'+esc(r.memo)+'</p>':''}${receiptDetails(r)}${r.photo?'<img loading="lazy" src="'+esc(r.photo)+'" alt="Foto del concepto">':''}${r.id&&journalCategory(r)?'<button type="button" data-ops="receipt" data-key="'+esc(r.id)+'">Datos del justificante</button>':''}${r.id?'<button type="button" data-ops="trash" data-key="'+esc(r.id)+'">Papelera</button>':''}</div></details>`;
}
function renderCategoryEntries(rows,k){
 const entries=rows.filter(r=>journalCategory(r)===k).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const materialReceipt=k==='materials'?'<button type="button" class="ops-material-receipt" data-ops="material-receipt">Registrar compra real de materiales</button>':'';
 if(!entries.length)return '<p class="ops-empty">Aún no hay gastos anotados'+(k==='materials'?'. El coste previsto se obtiene de Materiales.':'.')+'</p>'+materialReceipt;
 if(k!=='labour')return entries.map(r=>renderExpense(r)).join('')+materialReceipt;
 const workers=new Map();
 for(const r of entries){const key=workerKey(r.name),w=workers.get(key)||{name:r.name,entries:[],hours:0,value:0,dates:new Set()};w.entries.push(r);w.hours+=journalHours(r);w.value=cents(w.value+expenseAmount(r));w.dates.add(r.date);workers.set(key,w)}
 return [...workers.values()].map(w=>w.entries.length===1?renderExpense(w.entries[0]):`<details class="ops-expense ops-worker-days"><summary><span>${esc(w.name)}<small>${w.dates.size} día(s) · ${fmt(w.hours)} h</small></span><strong>${fmt(w.value)} €</strong></summary><div class="ops-expense-detail">${w.entries.map(r=>renderExpense(r,true)).join('')}</div></details>`).join('');
}
function renderControl(d){
 const {rows,q,spent,paid,margin,planned,journal,forecast,costTotal,expected,complete,needsCloseReview,manual,unsentMaterials,unsentJobs,labourJobs,unconfirmedLabour,orphanLabour,hasQuote,value}=costs(d),state=validStatus(d);
 const metric=(label,v,variant='')=>`<div${variant?' class="'+variant+'"':''}><small>${label}</small><strong>${v===null?'—':fmt(v)+' €'}</strong></div>`;
 const expanded=opsExpanded();
 const detailRows=COST_CATEGORIES.map(k=>`<tr><th scope="row"><button type="button" class="ops-category-toggle" data-ops="toggle-category" data-key="${k}" aria-controls="ops-category-${k}" aria-expanded="${expanded.has(k)}">${COST_LABELS[k]}</button></th><td data-label="Previsto">${fmt(planned[k])} €</td><td data-label="Anotado">${fmt(journal[k])} €</td><td data-label="${complete?'Definitivo':'Computado'}"><strong>${fmt(forecast[k])} €</strong></td></tr><tr class="ops-category-content" id="ops-category-${k}"${expanded.has(k)?'':' hidden'}><td colspan="4">${renderCategoryEntries(rows,k)}</td></tr>`).join('');
 const classifications=manual.filter(x=>x.id).map(x=>`<label class="ops-cost-class"><span>${esc(x.name||'Partida')} · ${fmt(budgetAmount(x))} €</span><select data-ops-cost-category="${esc(x.id)}">${[...COST_CATEGORIES,'sale'].map(k=>`<option value="${k}" ${classifyBudgetCost(x)===k?'selected':''}>${k==='sale'?'Solo venta · sin coste imputado':COST_LABELS[k]}</option>`).join('')}</select></label>`).join('');
 const labourCosts=labourJobs.filter(job=>job.id).map(job=>{
  const daily=dailyPlanFields(job);
  return `<div class="ops-cost-class" data-ops-labour-plan="${esc(job.id)}"><strong>${esc(job.name||'Trabajo de mano de obra')}</strong><small>Coste previsto: ${fmt(labourCostAmount(job))} €${daily.legacy?' · '+esc(daily.legacy):''}</small><label>Jornadas previstas<input type="number" min="0" max="10000000000" step="1" data-ops-days value="${esc(daily.days)}" inputmode="numeric"></label><label>Coste diario del equipo (€)<input type="number" min="0" max="10000000000" step=".01" data-ops-day-rate value="${esc(daily.rate)}" inputmode="decimal"></label><button type="button" data-ops="save-labour-plan" data-ops-labour-cost="${esc(job.id)}">Guardar previsión</button></div>`;
 }).join('');
 const payments=rows.filter(r=>r.kind==='Cobro').sort((a,b)=>String(b.date).localeCompare(String(a.date))),oldNotes=rows.filter(r=>['Antes','Durante','Después'].includes(r.kind));
 return `<section class="ops"><p class="eyebrow">${esc(project().name)} · ${state}</p><h3>Resultado de obra</h3><p class="field-help">Control interno · solo los cobros aparecen en el presupuesto del cliente.</p>
 <div class="ops-grid ops-result">
 ${metric('Venta presupuestada sin IVA',hasQuote?q.base:null)}${metric(complete?'Coste total definitivo':'Coste total previsto',costTotal)}
 ${metric(complete?'Resultado con costes cerrados':'Beneficio previsto antes de impuestos',hasQuote?margin:null,margin<0&&hasQuote?'ops-loss':'ops-profit')}${metric('Gastos anotados',spent)}
 </div>
 ${!hasQuote?'<p>Incorpora tus partidas al presupuesto para calcular el beneficio.</p>':''}
 <div class="ops-cost-breakdown">
 <h4>Conceptos y gastos · sin IVA</h4>
 <button type="button" class="ops-export-pdf" data-ops="export-expenses">Exportar gastos a PDF</button>
 <div class="ops-cost-scroll"><table class="ops-cost-table"><thead><tr><th scope="col">Concepto</th><th scope="col">Previsto</th><th scope="col">Anotado</th><th scope="col">${complete?'Definitivo':'Computado'}</th></tr></thead><tbody>${detailRows}</tbody><tfoot><tr><th scope="row">Total</th><td data-label="Previsto">${fmt(expected)} €</td><td data-label="Anotado">${fmt(spent)} €</td><td data-label="${complete?'Definitivo':'Computado'}"><strong>${fmt(costTotal)} €</strong></td></tr></tfoot></table></div>
 <details class="ops-entry-panel"><summary>Añadir gasto</summary><form id="opsEntry"><div class="ops-fields">
 <label>Tipo<select name="kind"><option value="Jornada">Personal</option><option value="Transporte">Transporte</option><option value="Otros gastos">Otros gastos</option></select></label>
 <label>Fecha<input type="date" name="date" value="${todayLocal()}" required></label>
 <label><span id="opsName">Trabajador</span><input name="concept" required maxlength="100" placeholder="Nombre del trabajador"></label>
 <label>Horas trabajadas<input name="hours" type="number" step=".01" min=".01" max="24" required></label>
 <label>Descripción del trabajo realizado<textarea name="description" rows="3" maxlength="1000" required placeholder="Ej. Colocación de solería, preparación del soporte y remates"></textarea></label>
 <label><span id="opsRate">Coste por jornada (€)</span><input name="rate" type="number" step=".01" min="0" max="10000000000" required></label>
 <label>Notas<input name="memo" maxlength="400"></label><label>Foto opcional<input name="photo" type="file" accept="image/*"></label></div>
 <details class="ops-receipt-fields"><summary>Datos del justificante (opcional)</summary>${receiptFields()}</details>
 <button class="ops-submit">Guardar gasto</button></form></details>
 <p>${complete?'Se utilizan los costes definitivos confirmados.':'Se computa el mayor importe entre lo previsto y lo anotado en cada categoría, sin duplicar gastos.'} El beneficio se calcula sobre la venta sin IVA. El trabajo propio no se descuenta como personal contratado. Aún pueden faltar cuotas e impuestos.</p>
 ${needsCloseReview?'<p class="ops-cost-alert">El cierre anterior no tiene importes definitivos revisados o los costes han cambiado. Se muestra la previsión hasta que confirmes el nuevo cierre.</p>':''}
 ${value.required>0?`<p>Materiales guardados: ${fmt(value.required)} € de material necesario, incluidos ${fmt(value.covered)} € de stock utilizado. Pendiente de comprar: ${fmt(value.purchase)} €. Se usa el valor necesario, no solo el pendiente de compra.</p>`:''}
 ${!complete&&(unsentMaterials||unsentJobs)?`<p class="ops-cost-alert">${unsentMaterials} referencia(s) de material y ${unsentJobs} trabajo(s) guardado(s) aún no facturados en el presupuesto. Solo se computa el coste explícito de cada trabajo.</p>`:''}
 ${unconfirmedLabour?`<p class="ops-cost-alert">${unconfirmedLabour} trabajo(s) antiguo(s) sin coste de personal confirmado: se computan a 0 €. Revísalos si pagaste a trabajadores.</p>`:''}
 ${orphanLabour?`<p class="ops-cost-alert">${orphanLabour} partida(s) de mano de obra sin cálculo vinculado: son venta; registra cualquier coste de personal en el diario.</p>`:''}
 ${labourCosts?`<details class="ops-cost-categories"><summary>Coste de personal contratado por trabajo</summary><p>Introduce las jornadas previstas y el coste del equipo por día, no el precio de venta. Deja 0 si haces tú el trabajo. Solo se utiliza para este control interno.</p>${labourCosts}</details>`:''}
 ${budgetNeedsReview(d)||(d.materials||[]).some(x=>materialNeedsReview(d,x))?'<p class="ops-cost-alert">Hay mediciones o cálculos pendientes de revisión. Comprueba los importes antes de dar por definitivo el resultado.</p>':''}
 ${classifications?`<details class="ops-cost-categories"><summary>Clasificar partidas sin vincular</summary><p>Asigna los costes manuales a su categoría. Si una partida es exclusivamente un ingreso o su coste ya está incluido en otro cálculo o diario, selecciona «Solo venta».</p>${classifications}</details>`:''}
 <button data-ops="toggle-costs">${complete?'Volver a la previsión de costes':'Cerrar costes de la obra'}</button>
 <small>${complete?'Reabre la previsión si queda trabajo por hacer.':'Revisa los importes definitivos de materiales, personal, transporte y otros gastos antes de cerrar. La previsión no se borra.'}</small>
 </div>
 <h4>Cobros</h4><div class="ops-grid ops-payments">${metric('Cobros con IVA',paid)}${metric('Pendiente de cobrar',hasQuote?cents(q.total-paid):null)}</div>
 <details class="ops-payment-panel"><summary>Registrar o consultar cobros</summary>${payments.map(r=>renderExpense(r)).join('')}<form id="opsPayment"><div class="ops-fields"><label>Fecha<input type="date" name="date" value="${todayLocal()}" required></label><label>Concepto<input name="concept" required maxlength="100" placeholder="Ej. Primer pago"></label><label>Cobro con IVA (€)<input name="rate" type="number" step=".01" min="0" max="10000000000" required></label><label>Notas<input name="memo" maxlength="400"></label><label>Foto opcional<input name="photo" type="file" accept="image/*"></label></div><button class="ops-submit">Guardar cobro</button></form></details>
 <div class="ops-actions"><button data-action="workspace-tab" data-tab="presupuestos">Presupuesto</button><button data-ops="history">Historial y recuperación</button></div>
 ${oldNotes.length?`<details class="ops-legacy-notes"><summary>Anotaciones anteriores · ${oldNotes.length}</summary>${oldNotes.map(r=>renderExpense(r)).join('')}</details>`:''}
 <details><summary>Papelera del diario</summary>${(d.journal||[]).filter(r=>r.removed).map(r=>`<button data-ops="restore" data-key="${esc(r.id)}">Recuperar ${esc(r.name)} · ${esc(r.date)}</button>`).join('')}</details>
 <small>El diario, las firmas y las versiones se guardan en este navegador. Exporta el informe para conservarlo fuera del dispositivo.</small></section>`
}
workspace.addEventListener('change',e=>{
 const f=e.target.form;
 if(e.target.id==='opsState')return approve(dataFor(),e.target.value);
 if(e.target.dataset.opsCostCategory){
  const d=dataFor(),line=d.budget.find(x=>x.id===e.target.dataset.opsCostCategory&&x.type!=='labor');
  const next=e.target.value;if(!line||line.materialId||line.calculationGroupId||line.source==='materials-calculation'||line.source==='labour'||![...COST_CATEGORIES,'sale'].includes(next))return;
  const old=line.costCategory;line.costCategory=next;
  if(!persistData()){if(old===undefined)delete line.costCategory;else line.costCategory=old}
  renderModule();return;
 }
 if(f?.id!=='opsEntry'||e.target.name!=='kind')return;
 const k=e.target.value,work=k==='Jornada';
 for(const key of ['hours','description','rate']){
  const input=f.elements.namedItem(key);
  input.disabled=input.parentElement.hidden=key==='rate'?false:!work;
  input.value=''
 }
 $('#opsRate').textContent=work?'Coste por jornada (€)':'Coste total sin IVA (€)';
 $('#opsName').textContent=work?'Trabajador':'Concepto';
 f.elements.concept.placeholder=work?'Nombre del trabajador':'Concepto'
});
async function smallPhoto(file){
 if(!file?.size)return '';
 const img=await createImageBitmap(file),ratio=Math.min(1,900/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
 canvas.width=img.width*ratio;canvas.height=img.height*ratio;
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
 return canvas.toDataURL('image/jpeg',.65)
}
workspace.addEventListener('submit',async e=>{
 const f=e.target;if(f.id!=='opsEntry'&&f.id!=='opsPayment')return;
 e.preventDefault();
 const d=dataFor(),v=new FormData(f),name=String(v.get('concept')||'').trim();
 if(!name)return alert('Indica el concepto o trabajador.');
 const kind=f.id==='opsPayment'?'Cobro':v.get('kind'),date=v.get('date'),rate=parseLabourCost(v.get('rate'));
 if(!['Jornada','Transporte','Otros gastos','Cobro'].includes(kind)||!date||rate===null)return alert('Indica el concepto, la fecha y un importe válido.');
 const work=kind==='Jornada',daily=work?dailyJournalEntry({hours:v.get('hours'),rate:v.get('rate'),description:v.get('description')}):null;
 if(work&&!daily)return alert('Indica las horas trabajadas, una descripción y el coste de la jornada.');
 const existing=work?existingWorkerDay(d,name,date):[];
 if(existing.length&&(existing.length!==1||existing[0].paymentBasis!=='day'))return alert('Ya hay registros anteriores de este trabajador en esa fecha. Revísalos en el diario antes de guardar una jornada nueva.');
 const prior=existing[0],receipt=kind!=='Cobro'?readReceipt(v):null;
 if(kind!=='Cobro'&&!receipt)return alert('Indica un IVA válido o deja ese campo en blanco.');
 if(prior&&!confirm('Ya existe una jornada de este trabajador en esta fecha. ¿Actualizar sus horas, descripción y coste sin contar otra jornada?'))return;
 const button=f.querySelector('button');if(button.disabled)return;button.disabled=true;
 try{
  const photo=await smallPhoto(v.get('photo'));
  if(d!==dataFor()||!f.isConnected)return;
  if(work){const latest=existingWorkerDay(d,name,date);if(latest.length!==existing.length||latest[0]!==prior)return alert('El diario ha cambiado. Revisa la jornada antes de guardar.');}
  const row={id:prior?.id||uid(),kind,date,name,units:1,rate,memo:v.get('memo'),photo:photo||prior?.photo||'',...daily};
  if(kind!=='Cobro'){if(receiptHasData(receipt)){row.receipt={...(prior?.receipt||{}),...Object.fromEntries(Object.entries(receipt).filter(([,v])=>v!==null&&v!==''))};if(row.receipt.vat===undefined)row.receipt.vat=null}else if(prior?.receipt)row.receipt=prior.receipt}
  const previous=d.journal;d.journal=[row,...(previous||[]).filter(r=>r!==prior)];
  if(!persistData()){d.journal=previous;return}
  const category=journalCategory(row);if(category)opsExpanded().add(category);
  renderModule();if(category)document.getElementById('ops-category-'+category)?.previousElementSibling?.scrollIntoView?.({block:'nearest'});else{const panel=$('.ops-payment-panel');if(panel)panel.open=true}
 }catch{alert('No se pudo guardar la anotación. Prueba con una foto más pequeña.')}finally{button.disabled=false}
});
workspace.addEventListener('click',async e=>{
 const b=e.target.closest('[data-ops]');if(!b)return;
 const d=dataFor(),op=b.dataset.ops;
 if(!d)return;
 if(op==='toggle-category'){
  const k=b.dataset.key;if(!COST_CATEGORIES.includes(k))return;
  const expanded=opsExpanded(),open=!expanded.has(k);if(open)expanded.add(k);else expanded.delete(k);
  b.setAttribute('aria-expanded',String(open));const panel=document.getElementById('ops-category-'+k);if(panel)panel.hidden=!open;return;
 }
 if(op==='export-expenses')return expenseReportDialog(d);
 if(op==='material-receipt')return expenseReceiptDialog(d);
 if(op==='history')return historyDialog(d);
 if(op==='save-labour-plan'){
  const job=d.budget.find(x=>x.type==='labor'&&x.id===b.dataset.opsLabourCost),panel=b.closest('[data-ops-labour-plan]');
  if(!job||!panel)return;
  const days=panel.querySelector('[data-ops-days]'),rate=panel.querySelector('[data-ops-day-rate]');
  if(!days.reportValidity()||!rate.reportValidity())return;
  const plan=dailyLabourCost(days.value,rate.value);if(!plan)return alert('Indica las jornadas previstas y el coste por día del equipo, o 0 en ambos campos.');
  const old=d.budget;d.budget=old.map(x=>x===job?{...job,costBasis:'day',...plan,costUnitPrice:null}:x);
  if(!persistData()){d.budget=old;return}
  renderModule();const costsPanel=$('[data-ops-labour-cost]')?.closest('details');if(costsPanel)costsPanel.open=true;return;
 }
 if(op==='toggle-costs'){
  if(!costs(d).complete)return closeCostsDialog(d);
  const old=d.costsComplete;d.costsComplete=false;if(!persistData())d.costsComplete=old;
  renderModule();return;
 }
 if(op==='sign-professional')return signQuote(d,'professional');
 if(op==='sign')return signQuote(d);
 if(op==='share'){
  const q=d.budgetQuote,amount=quoteAmounts(q,d.budget),text='Presupuesto '+q.number+' · '+q.businessName+' · '+project().name+' · '+fmt(amount.base)+' € sin IVA · Total '+fmt(amount.total)+' € con IVA';
  if(navigator.share){try{await navigator.share({text});return}catch(err){if(err.name==='AbortError')return}}
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener');return
 }
 if(op==='report')return expenseReportDialog(d);
 const row=d.journal?.find(r=>r.id===b.dataset.key);
 if(row){
  if(op==='receipt')return expenseReceiptDialog(d,row);
  if(op==='restore'&&row.kind==='Jornada'&&existingWorkerDay(d,row.name,row.date).some(r=>r.paymentBasis==='day'||row.paymentBasis==='day'))return alert('Ya existe una jornada activa de este trabajador en esta fecha. Evita duplicar el coste.');
  if(!['trash','restore'].includes(op))return;
  const old=row.removed;row.removed=op==='trash';if(!persistData())row.removed=old;const category=journalCategory(row);if(category)opsExpanded().add(category);renderModule();
 }
});

// Versiones locales independientes de las tablas de sincronización.
const versionTimers=new Map();
function versionStore(key,fn){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('lqdd-control-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('history');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('history','readwrite'),store=tx.objectStore('history'),r=store.get(key);
   let list;
   r.onsuccess=()=>{list=r.result||[];if(fn)store.put(fn(list),key)};
   tx.oncomplete=()=>{db.close();resolve(list)};
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
function versionKey(id){return (cloudUser?.id||'local')+'/'+id}
function trackVersions(before,after){
 if(typeof indexedDB==='undefined')return;
 for(const [id,d] of Object.entries(before)){
  if(!isProjectActive(id)||JSON.stringify(d)===JSON.stringify(after[id]))continue;
  const key=versionKey(id);
  if(versionTimers.has(key))continue;
  versionTimers.set(key,setTimeout(()=>versionTimers.delete(key),1500));
  versionStore(key,rows=>[{date:Date.now(),data:d},...rows].slice(0,12)).catch(()=>{versionTimers.delete(key);console.warn('No se pudo guardar una versión de la obra')})
 }
}
function storageProjectId(key){
 const draft=key.match(/^lqdd-draft:([^:]+):/);if(draft)return draft[1];
 for(const prefix of ['lqdd-plan-creator-v1:','lqdd-plan-creator-draft-v1:'])if(key.startsWith(prefix))return key.slice(prefix.length);
 if(key.startsWith('lqdd-plan-editor-v4:')){try{return JSON.parse(key.slice('lqdd-plan-editor-v4:'.length).split('|Página ')[0])[0]}catch{return null}}
 return null;
}
function storageKeys(){return Array.from({length:localStorage.length||0},(_,i)=>localStorage.key(i)).filter(Boolean)}
function purgeProjectStorage(id){
 window.LQDDPlanForgetDraft?.(id);
 for(const key of storageKeys())if(storageProjectId(key)===id)localStorage.removeItem(key);
 for(const key of ['lqdd-draft:'+id+':measurement','lqdd-draft:'+id+':materials','lqdd-plan-creator-v1:'+id,'lqdd-plan-creator-draft-v1:'+id])localStorage.removeItem(key);
}
function purgeOrphanedActiveData(){
 if(!hasAccount())return new Set();
 const removed=new Set([LEGACY_LOCAL_ID,...knownDeletedProjects]);
 for(const id of Object.keys(projectData))if(!isProjectActive(id)){removed.add(id);delete projectData[id]}
 // Plan storage is keyed by project ID; only delete IDs known to be deleted by this account.

 for(const id of removed)purgeProjectStorage(id);
 persistProjects();persistData();
 return removed;
}
async function cleanupHistory(id=null){
 if(typeof indexedDB==='undefined'||!hasAccount())return;
 const owner=cloudUser.id;const deleted=new Set([...knownDeletedProjects,LEGACY_LOCAL_ID]);
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('lqdd-control-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('history');req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{const db=req.result,tx=db.transaction('history','readwrite'),store=tx.objectStore('history'),r=store.openCursor();
   r.onsuccess=()=>{const c=r.result;if(!c)return;const parts=String(c.key).split('/'),part=parts.pop();
    if(parts[0]!==owner){c.continue();return}
    if(part!=='trash'&&(id?part===id:deleted.has(part)))c.delete();
    else if(part==='trash'&&id&&Array.isArray(c.value)){const rows=c.value.filter(x=>x.p?.id!==id);if(rows.length!==c.value.length)rows.length?c.update(rows):c.delete()}
    c.continue();};
   tx.oncomplete=()=>{db.close();resolve()};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)};
  };
 });
}
async function cleanupProjectFilesAndHistory(id){
 await Promise.all([deleteProjectFiles(id),cleanupHistory(id)]);
}
async function cleanupOrphanedFiles(){
 if(typeof indexedDB==='undefined'||!hasAccount())return;
 const deleted=new Set([...knownDeletedProjects,LEGACY_LOCAL_ID]);
 const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),r=store.openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return;if(deleted.has(c.value.projectId))c.delete();c.continue()};tx.oncomplete=()=>{db.close();resolve()};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)}});
}
async function refreshLegacyTrashButton(){
 if(typeof indexedDB==='undefined')return;
 const key=versionKey('trash');try{const rows=await versionStore(key);if(!rows.length||currentView!=='proyectos'||key!==versionKey('trash')||workspace.querySelector('[data-action="legacy-trash"]'))return;
  const el=document.createElement('button');el.className='small-button no-print';el.textContent='Copias antiguas de obras eliminadas';el.dataset.action='legacy-trash';workspace.append(el);
 }catch{}
}
async function permanentlyDeleteProject(p){
 if(!p||!isProjectActive(p.id))return false;
 const id=p.id;
 deletedProjectIds=[...new Set([...deletedProjectIds,id])];
 if(!persistDeletionQueue()){deletedProjectIds=deletedProjectIds.filter(x=>x!==id);alert('No se pudo confirmar la eliminación. No se ha borrado la obra.');return false}
 knownDeletedProjects.add(id);persistTombstones();
 // Invalidate all in-memory views and drafts before deleting their persistent storage.
 if(selectedProjectId===id){window.LQDDPlanForgetDraft?.(id);window.LQDDPlanEditor?.resetViewer();if(activePlanViewer?.url)URL.revokeObjectURL(activePlanViewer.url);activePlanViewer=null;
  if(activeVoiceRecognition){const recognition=activeVoiceRecognition;activeVoiceRecognition=null;try{recognition.stop()}catch{}}
  selectedProjectId=null;
 }
 projects=projects.filter(x=>x.id!==id);delete projectData[id];routeUI.clear();routeScroll.clear();purgeProjectStorage(id);
 if(!projects.length)purgeOrphanedActiveData();else{persistProjects();persistData()}
 showView('proyectos',{replace:true,force:true});
 try{await cleanupProjectFilesAndHistory(id);if(!projects.length)await Promise.all([cleanupOrphanedFiles(),cleanupHistory()])}catch(error){console.warn('Limpieza local de obra pendiente:',error);alert('La obra ya no está disponible. Queda una limpieza de archivos pendiente; se volverá a intentar al abrir la aplicación.')}
 if(hasAccount()){if(cloudSyncBusy)scheduleCloudSync();else await syncCloudToRemote()}
 return true;
}
async function projectTrash(){
 const key=versionKey('trash');
 let rows;
 try{rows=await versionStore(key)}catch{return alert('No se pudo abrir la papelera de este navegador.')}
 if(key!==versionKey('trash'))return;
 const dialog=document.createElement('dialog');dialog.className='dialog save-target ops';
 dialog.innerHTML=`<h3>Copias antiguas</h3><small>Copias conservadas por versiones anteriores. Las nuevas eliminaciones son definitivas.</small><button>Cerrar</button><button data-erase-all>Eliminar todas las copias antiguas</button>${rows.map(({p,date,files},i)=>`<article><b>${esc(p.name)}</b>${new Date(date).toLocaleString('es-ES')} · ${files.length} archivos<button data-recover="${i}">Recuperar obra</button><button data-erase="${i}">Eliminar definitivamente</button></article>`).join('')||'<p>Papelera vacía</p>'}`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 dialog.onclick=async e=>{
  const b=e.target.closest('button');if(!b||dialog.dataset.busy)return;
  if(b.dataset.eraseAll!==undefined){if(confirm('¿Eliminar definitivamente todas estas copias antiguas?')){try{await versionStore(key,()=>[]);dialog.close();if(currentView==='proyectos')renderAllProjects()}catch{alert('No se pudieron eliminar las copias. Inténtalo otra vez.')}}return}
  const row=rows[Number(b.dataset.recover??b.dataset.erase)];
  if(!row||key!==versionKey('trash'))return dialog.close();
  dialog.dataset.busy='1';
  const remove=()=>versionStore(key,list=>list.filter(x=>x.id!==row.id));
  try{
   if(b.dataset.erase!==undefined){
    if(confirm('¿Borrar la copia local de «'+row.p.name+'» definitivamente?')){await remove();dialog.close();projectTrash()}
    return
   }
   const p={...row.p,id:uid(),createdAt:new Date().toISOString()};
   try{
    projects.unshift(p);projectData[p.id]=structuredClone(row.data);
    for(const f of row.files)await saveFile(p.id,f.blob);
    if(key!==versionKey('trash'))throw Error('Cambio de sesión');
    if(row.plans){localStorage.setItem('lqdd-plan-creator-v1:'+p.id,row.plans);window.LQDDPlanSavedInProject(p.id)}
    if(!persistData()||!persistProjects())throw Error('Sin espacio')
   }catch(err){
    projects=projects.filter(x=>x.id!==p.id);delete projectData[p.id];persistData();persistProjects();
    localStorage.removeItem('lqdd-plan-creator-v1:'+p.id);await deleteProjectFiles(p.id);throw err
   }
   dialog.close();renderProjects();openSection('control',p.id);
   try{await remove()}catch{alert('Obra recuperada. La copia sigue en la papelera.')}
  }catch{alert('No se pudo completar la operación. La copia se conserva en la papelera.')}finally{delete dialog.dataset.busy}
 }
}

function cloudVersionData(snapshot){
 if(!snapshot||typeof snapshot!=='object'||!['measurements','materials','budget','openings','saved_plans'].every(k=>Array.isArray(snapshot[k])))return null;
 return {...(snapshot.workspace_data||{}),measurements:snapshot.measurements,materials:snapshot.materials,budget:snapshot.budget,openings:snapshot.openings};
}
async function loadCloudVersions(id){
 if(!isProjectActive(id)||!cloudClient)return [];
 const owner=cloudUser.id,epoch=authEpoch;
 const {data,error}=await cloudClient.from('lqdd_project_versions').select('id,user_id,project_id,captured_at,snapshot').eq('user_id',owner).eq('project_id',id).order('captured_at',{ascending:false}).limit(5);
 if(error)throw error;if(!sameAccount(owner,epoch)||!isProjectActive(id))return [];
 return (data||[]).filter(r=>r.user_id===owner&&r.project_id===id&&cloudVersionData(r.snapshot)).map(r=>({date:Date.parse(r.captured_at),data:cloudVersionData(r.snapshot),plans:r.snapshot.saved_plans,drafts:r.snapshot.draft_state,cloud:true}));
}
function recoverVersion(id,row){
 if(!isProjectActive(id)||!row?.data)return null;
 const source=projects.find(p=>p.id===id),copy=structuredClone(row.data);
 delete copy.approval;delete copy.professionalSignature;if(copy.budgetQuote)copy.budgetQuote.number=nextQuoteNumber(new Date().getFullYear());
 const p={...source,id:uid(),name:source.name+' · Recuperado',createdAt:new Date().toISOString()};
 try{
  projects.unshift(p);projectData[p.id]=copy;
  if(row.cloud){localStorage.setItem(planStorageKey(p.id),JSON.stringify(row.plans||[]));applyDraftRecords(p.id,row.drafts||{})}
  if(!persistProjects()||!persistData())throw Error('Sin espacio');
  return p;
 }catch{
  projects=projects.filter(x=>x.id!==p.id);delete projectData[p.id];try{purgeProjectStorage(p.id);persistProjects(false);persistData(false)}catch{}
  alert('No se pudo recuperar la copia. La obra original y su historial se conservan.');return null
 }
}
async function historyDialog(d){
 const id=selectedProjectId,key=versionKey(id),owner=cloudUser?.id,epoch=authEpoch;
 const [local,remote]=await Promise.allSettled([versionStore(key),loadCloudVersions(id)]);
 if(!sameAccount(owner,epoch)||dataFor()!==d||selectedProjectId!==id)return;
 const rows=[...(remote.status==='fulfilled'?remote.value:[]),...(local.status==='fulfilled'?local.value:[])].sort((a,b)=>b.date-a.date);
 const dialog=document.createElement('dialog');dialog.className='dialog save-target ops';
 dialog.innerHTML=`<h3>Historial y recuperación</h3><p>Hasta cinco versiones anteriores en la nube (4 MB por versión), además de las copias locales. Las versiones de nube incluyen los datos, planos editables y borradores guardados. Los PDF y fotografías originales no forman parte del historial. Se recupera en una obra nueva sin reemplazar la actual.</p>
 ${remote.status==='rejected'?'<p class="field-help">No se pudo consultar la nube. Comprueba tu conexión.</p>':''}${local.status==='rejected'?'<p class="field-help">Historial local no disponible.</p>':''}
 <button>Cerrar</button>${rows.map(({date,data,cloud},i)=>`<article>${new Date(date).toLocaleString('es-ES')} · ${cloud?'Nube privada':'Dispositivo'}<small>${data.measurements?.length||0} mediciones · ${data.materials?.length||0} materiales · ${data.journal?.length||0} anotaciones</small><button data-index="${i}">Recuperar copia</button></article>`).join('')||'<p>Aún no hay versiones guardadas.</p>'}`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 dialog.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.index===undefined)return dialog.close();if(!sameAccount(owner,epoch)||dataFor()!==d||selectedProjectId!==id)return dialog.close();if(!confirm('Se creará una obra recuperada sin reemplazar la actual. ¿Continuar?'))return;
  const p=recoverVersion(id,rows[Number(b.dataset.index)]);if(p){dialog.close();renderProjects();openSection('control',p.id)}
 };
}
function supply(x,d){
 const key=JSON.stringify([x.name,x.materialUnit,x.provider||'',num(x.unitPrice)]);
 const conf=d.inventory?.[key]||{},stock=Math.max(0,num(conf.stock)),pack=Math.max(0,num(conf.pack));
 const required=Math.max(0,num(x.calculated??x.quantity)),missing=Math.max(0,cents6(required-stock));
 const packages=pack&&missing?Math.max(1,Math.ceil(missing/pack-1e-10)):0;
 const originalUnitPrice=num(x.unitPrice),priceInput=String(conf.price??'').trim();
 const unitPrice=priceInput!==''&&/^\d+(?:[.,]\d+)?$/.test(priceInput)?num(priceInput):originalUnitPrice;
 const buy=pack?cents6(packages*pack):['ud','saco','saca'].includes(x.materialUnit)?Math.max(0,Math.ceil(missing-1e-10)):missing;
 const usedStock=Math.min(required,stock),requiredValue=cents(required*unitPrice),stockValue=cents(usedStock*unitPrice),purchaseValue=cents(buy*unitPrice);
 return {...x,key,stock,pack,required,usedStock,requiredValue,stockValue,purchaseValue,packages,originalUnitPrice,unitPrice,stockInput:conf.stock??'',packInput:conf.pack??'',priceInput,calculated:buy,alt:conf.alt??''}
}
function shoppingTotals(lines){return {required:cents(lines.reduce((n,x)=>n+x.requiredValue,0)),covered:cents(lines.reduce((n,x)=>n+x.stockValue,0)),purchase:cents(lines.reduce((n,x)=>n+x.purchaseValue,0))}}
function cents6(n){return Math.round(n*1e6)/1e6}

function defaultBudgetQuote(){
 const today=new Date(),date=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const meta=cloudUser?.user_metadata||{};
 return {number:nextQuoteNumber(today.getFullYear()),date,validity:'15',businessName:currentProfile().company||currentProfile().fullName||currentProfile().username||'',businessTaxId:'',businessAddress:'',businessPhone:meta.phone||'',businessEmail:cloudUser?.email||'',clientName:'',clientTaxId:'',clientAddress:'',clientPhone:'',clientEmail:'',workAddress:project()?.location||'',vatRate:'21',discountRate:'0',paymentTerms:'A convenir',notes:'',};
}
// Partidas compartidas: sólo se agrupan por identidad de medición, nunca por parecido de nombres.
function isMeasurementBudgetLine(b){return b.type!=='labor'&&!b.materialId&&!b.calculationGroupId&&!b.sourceId&&!b.source}
function budgetMeasurementId(d,b,materials=materialGroups(d)){
 const exists=id=>!!id&&(d.measurements||[]).some(m=>m.id===id);
 if(b.source==='labour'){
  const job=(d.budget||[]).find(x=>x.type==='labor'&&x.id===b.sourceId);
  if(job)return exists(job.measurementId)?job.measurementId:null;
 }
 if(exists(b.measurementId))return b.measurementId;
 if(b.materialId){const m=(d.materials||[]).find(x=>x.id===b.materialId);return exists(m?.measurementId)?m.measurementId:null}
 const k=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
 const linked=k?materials.get(k):null;
 // A legacy calculation can be recovered only when all its saved products share one valid measurement.
 if(linked?.length&&exists(linked[0].measurementId)&&linked.every(m=>m.measurementId===linked[0].measurementId))return linked[0].measurementId;
 return null;
}
function budgetPartGroups(d,entries){
 const groups=new Map(),materials=materialGroups(d),measurements=new Map((d.measurements||[]).map(m=>[m.id,m]));
 entries.filter(b=>b.type!=='labor').forEach((b,index)=>{
  const id=budgetMeasurementId(d,b,materials),linkedMeasurement=measurements.get(id);
  const job=b.source==='labour'?(d.budget||[]).find(x=>x.type==='labor'&&x.id===b.sourceId):null;
  const issue=labourLinkIssue(job?{...job,name:b.name||job.name}:(b.source==='labour'?b:null),linkedMeasurement),measurement=issue?null:linkedMeasurement;
  const calculation=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
  const key=measurement?'measurement:'+id:calculation?'calculation:'+calculation:'line:'+index;
  if(!groups.has(key))groups.set(key,{key,measurement,issue,reviewMeasurement:issue?linkedMeasurement:null,reviewJobId:issue?job?.id:null,title:measurement?.name||(calculation?String(b.name||'Cálculo de materiales').split(' · ')[0]:b.name)||'Partida',items:[],total:0});
  groups.get(key).items.push(b);
 });
 for(const g of groups.values()){
  g.items.sort((a,b)=>Number(a.source==='labour')-Number(b.source==='labour'));
  g.total=cents(g.items.reduce((n,b)=>n+budgetAmount(b),0));
 }
 return [...groups.values()];
}
function budgetZoneGroups(d,entries){
 const list=new Map();
 for(const group of budgetPartGroups(d,entries)){
  const zone=zoneFor(d,group.measurement||group.items[0]);
  if(!list.has(zone))list.set(zone,{zone,groups:[],total:0});
  list.get(zone).groups.push(group);list.get(zone).total=cents(list.get(zone).total+group.total);
 }
 return [...list.values()].sort((a,b)=>a.zone==='Varios'?1:b.zone==='Varios'?-1:0);
}
function removeRepeatedHeading(value,heading){
 let text=String(value||'').trim(),key=zoneKey(heading);if(!key)return text;
 while(text){
  const before=text,normalized=zoneKey(text);
  if(normalized===key)return '';
  if(normalized.startsWith(key+' · ')||normalized.startsWith(key+' - ')||normalized.startsWith(key+' — ')||normalized.startsWith(key+':')||normalized.startsWith(key+' '))text=text.slice(String(heading).length).replace(/^[\s·:–—-]+/,'');
  else if(normalized.endsWith(' · '+key)||normalized.endsWith(' - '+key)||normalized.endsWith(' — '+key)||normalized.endsWith(' '+key))text=text.slice(0,-String(heading).length).replace(/[\s·:–—-]+$/,'').replace(/\s+(?:en|del|de la)$/i,'');
  if(before===text)break;
 }
 return text;
}
function budgetWorkTitle(d,g,zone){
 const text=removeRepeatedHeading(g.title,zone);
 if(text)return text;
 const x=g.items.find(b=>b.calculationGroupId||b.source==='materials-calculation')||g.items[0],linked=(d.materials||[]).find(m=>materialGroupKey(m)===(x.calculationGroupId||x.sourceId)||m.id===x.materialId);
 return removeRepeatedHeading(linked?.workSurface||linked?.calculationName||'',zone)||'Trabajos y materiales';
}
function zoneBudgetComponent(d,b,g,zone){
 if(isMeasurementBudgetLine(b)&&!num(b.unitPrice))return 'Medición';
 let name=budgetComponentName(b);
 const key=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
 if(key){
  // La parte posterior al título identifica el producto: conserva modelo, medida y marca.
  const source=(d.materials||[]).find(m=>materialGroupKey(m)===key),title=source?.calculationName||String(b.name||'').split(' · ')[0];
  const prefix=title+' · ';
  if(String(b.name||'').startsWith(prefix))name=b.installProductId?String(b.name).slice(prefix.length):materialsUI.genericMaterialName(String(b.name).slice(prefix.length));
  else if(!b.installProductId)name=removeRepeatedHeading(name,g.title)||name;
  return name||'Material';
 }
 if(b.source==='labour'){
  let work=name.replace(/^Mano de obra(?:\s*·\s*|\s+)/i,'');
  work=removeRepeatedHeading(work,zone);if(g.measurement&&zoneKey(work)===zoneKey(budgetWorkTitle(d,g,zone)))work='';
  return work?'Mano de obra · '+work:'Mano de obra';
 }
 // Los suministros independientes pueden llevar «baño» en su nombre comercial.
 if(b.materialId||b.installProductId)return name;
 return removeRepeatedHeading(name,zone)||budgetWorkTitle(d,g,zone);
}
function quoteZoneComponents(d,g,zone){
 const items=g.items.filter(b=>!(g.measurement&&g.items.length>1&&isMeasurementBudgetLine(b)&&!num(b.unitPrice)));
 return (items.length?items:g.items).map(b=>({...b,name:zoneBudgetComponent(d,b,g,zone)}));
}
function budgetComponentName(b){
 const name=!b.installProductId&&(b.materialId||b.calculationGroupId||b.source==='materials-calculation')?materialsUI.genericMaterialName(b.name||'Partida'):String(b.name||'Partida');
 if(b.source==='labour')return /^Mano de obra(?:\s|$)/i.test(name)?name:'Mano de obra · '+name;
 if(b.materialId)return /^Suministro de /i.test(name)?name:'Suministro de '+name;
 return name;
}
function quotePartComponents(group){
 const components=[],calculations=new Map();
 for(const b of group.items){
  const key=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
  // The zero-price measurement is a reference, not an additional supply or job.
  if(group.measurement&&group.items.length>1&&isMeasurementBudgetLine(b)&&!num(b.unitPrice))continue;
  if(!key){components.push({...b,name:budgetComponentName(b)});continue}
  const segments=(b.installProductId?String(b.name||'Partida'):materialsUI.genericMaterialName(b.name||'Partida')).split(' · '),title=segments.shift();
  if(!calculations.has(key)){
   const item={name:group.measurement?'Materiales · '+title:title,materialTitle:group.measurement?(sameLabourDescription(title,group.title)?'Materiales':'Materiales · '+title):title,unit:'partida',quantity:1,unitPrice:0,materials:[]};calculations.set(key,item);components.push(item);
  }
  const item=calculations.get(key),description=segments.filter(x=>x!==title).join(' · ');
  if(description&&!item.materials.includes(description))item.materials.push(description);
  item.unitPrice=cents(item.unitPrice+budgetAmount(b));
 }
 for(const item of calculations.values())if(item.materials.length)item.name+=' — Suministro de materiales: '+item.materials.join('; ')+'.';
 return components.length?components:group.items;
}
function budgetPayments(d,total){
 const payments=(d.journal||[]).filter(r=>r.kind==='Cobro'&&!r.removed).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 const paid=cents(payments.reduce((sum,r)=>sum+expenseAmount(r),0)),balance=cents(total-paid);
 return {payments,paid,pending:Math.max(0,balance),excess:Math.max(0,-balance)};
}
function budgetPaymentsHtml(d,total){
 const {payments,paid,pending,excess}=budgetPayments(d,total);
 if(!payments.length)return '';
 const money=v=>num(v).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
 return '<section class="quote-conditions"><h4>COBROS A CUENTA DEL PRESUPUESTO</h4><div class="table-scroll"><table class="quote-table"><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Importe con IVA</th></tr></thead><tbody>'+payments.map(r=>'<tr><td>'+esc(String(r.date||'').split('-').reverse().join('/'))+'</td><td>'+esc(r.name||'Cobro')+'</td><td class="num">'+money(expenseAmount(r))+' €</td></tr>').join('')+'</tbody></table></div><div class="quote-totals"><div><span>Total cobrado</span><strong>− '+money(paid)+' €</strong></div><div class="quote-grand-total-line"><span>PENDIENTE DE PAGO</span><strong>'+money(pending)+' €</strong></div>'+(excess?'<div><span>Exceso cobrado</span><strong>'+money(excess)+' €</strong></div>':'')+'</div></section>';
}
function renderProfessionalBudgetQuote(d,entries){
 const q=d.budgetQuote||(d.budgetQuote=defaultBudgetQuote());
 if(/^LQDD-\d{4}-\d+$/.test(q.number||''))q.number=q.number.slice(5);
 if(q.businessName==='LQDD OBRA AI')q.businessName=currentProfile().company||currentProfile().fullName||currentProfile().username||'';
 const amounts=quoteAmounts(q,entries),{subtotal,discountRate,discount,base,vatRate,vat,total}=amounts;
 entries=amounts.entries;
 const field=(key,label,type='text',placeholder='')=>'<label class="quote-field"><span>'+label+'</span><input type="'+type+'" data-quote-field="'+key+'" value="'+esc(q[key]||'')+'" placeholder="'+esc(placeholder)+'"></label>';
 const price=(v,digits=2)=>num(v).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:digits});
 const zones=budgetZoneGroups(d,entries),showZones=zones.some(z=>z.zone!=='Varios')||entries.some(b=>b.zone)||!!d.activeZone;
 let no=0;
 const parts=zones.map(z=>({...z,parts:z.groups.map(g=>({no:++no,name:esc(showZones?budgetWorkTitle(d,g,z.zone):g.title),linked:!!g.measurement,review:g.issue,reviewJobId:g.reviewJobId,measurement:g.measurement?fmt(g.measurement.result,6)+' '+esc(g.measurement.unit||''):'',amount:price(g.total)+' €',components:(showZones?quoteZoneComponents(d,g,z.zone):quotePartComponents(g)).map(b=>({
  materials:b.materials?.map(esc)||[],materialTitle:b.materialTitle?esc(b.materialTitle):'',name:esc(String(b.name||'Partida').replace(/^([^·]+) · \1(?: · | - )/i,'$1 · ')),unit:esc(b.unit||'ud'),quantity:fmt(b.quantity,6),rate:price(b.unitPrice,6)+' €',amount:price(budgetAmount(b))+' €'
 }))}))}));
 const detailRow=(b,no='')=>`<tr><td class="quote-line-number">${no}</td><td><strong>${b.name}</strong></td><td>${b.unit}</td><td class="num">${b.quantity}</td><td class="num">${b.rate}</td><td class="num"><strong>${b.amount}</strong></td></tr>`;
 const partRows=g=>!g.linked&&g.components.length===1?detailRow(g.components[0],g.no):
  `<tr class="quote-group-heading"><td>${g.no}</td><td colspan="5"><strong>${g.name}</strong>${g.measurement?' · '+g.measurement:''}</td></tr>${g.components.map(b=>detailRow(b)).join('')}<tr class="quote-group-total"><td></td><td colspan="4"><strong>Total partida</strong></td><td class="num"><strong>${g.amount}</strong></td></tr>`;
 const items=parts.map(z=>(showZones?`<tr class="quote-zone-heading"><td colspan="6"><strong>${esc(z.zone)}</strong></td></tr>`:'')+z.parts.map(partRows).join('')+(showZones?`<tr class="quote-zone-total"><td colspan="5">Subtotal de zona</td><td class="num"><strong>${price(z.total)} €</strong></td></tr>`:'' )).join('');
 const componentDetails=b=>`<dl><div><dt>Cantidad</dt><dd>${b.quantity} ${b.unit==='saco'&&b.quantity!=='1'?'sacos':b.unit}</dd></div><div><dt>Precio unitario</dt><dd>${b.rate}</dd></div><div><dt>Importe</dt><dd>${b.amount}</dd></div></dl>`;
 const reviewButton=g=>g.review?`<div class="quote-link-review no-print"><p>⚠ ${esc(g.review.message)}</p>${g.reviewJobId?`<button class="small-button" data-action="link-budget-labour" data-id="${esc(g.reviewJobId)}">Revisar vinculación</button>`:''}</div>`:'';
 const mobileComponent=b=>b.materials.length?`<div class="quote-component"><div class="quote-component-title"><strong>${b.materialTitle}</strong><strong class="quote-component-amount">${b.amount}</strong></div><details class="quote-material-detail"><summary>Ver materiales</summary><ul>${b.materials.map(m=>`<li>${m}</li>`).join('')}</ul></details></div>`:`<div class="quote-component"><div class="quote-component-title"><strong>${b.name}</strong><strong class="quote-component-amount">${b.amount}</strong></div><p class="quote-component-rate">${b.quantity} ${b.unit} × ${b.rate}</p></div>`;
 const partCard=g=>!g.linked&&g.components.length===1?`<section class="quote-item"><small>Partida ${g.no}</small><h4>${g.components[0].name}</h4>${componentDetails(g.components[0])}${reviewButton(g)}</section>`:`<section class="quote-item quote-item-grouped"><small>Partida ${g.no}</small><h4>${g.name}</h4>${g.measurement?`<p class="quote-measure-reference">Medición: ${g.measurement}</p>`:''}${g.components.map(mobileComponent).join('')}${reviewButton(g)}<dl><div><dt>Total partida</dt><dd>${g.amount}</dd></div></dl></section>`;
 const cards=parts.length?`<label class="quote-view-toggle no-print"><input type="checkbox"> Vista móvil</label><div class="quote-cards">${parts.map(z=>(showZones?`<h3 class="quote-zone-title">${esc(z.zone)}</h3>`:'')+z.parts.map(partCard).join('')+(showZones?`<div class="quote-zone-subtotal"><span>Subtotal de zona</span><strong>${price(z.total)} €</strong></div>`:'' )).join('')}</div>`:'';
 
 const notes=String(q.notes||'').trim();
 return quoteActions(d)+'<section class="quote-builder no-print"><div class="quote-builder-heading"><div><p class="eyebrow">DOCUMENTO PROFESIONAL</p><h3>Preparar presupuesto</h3><p>Completa los datos del profesional y del cliente. Los importes se calculan automáticamente con las partidas guardadas.</p></div><div class="quote-builder-actions"><button type="button" class="primary-button" data-action="print-budget-quote">Imprimir / Guardar PDF</button><button type="button" class="secondary-button" data-action="close-budget-quote">Volver a partidas</button></div></div><div class="quote-editor-grid"><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Datos del profesional o empresa</summary><section>'+field('businessName','Nombre / empresa','text','Nombre comercial')+'<label class="quote-field">Logotipo (PNG o JPG, hasta 200 KB)<input type="file" id="businessLogo" accept="image/png,image/jpeg"></label><button class="small-button" type="button" data-action="remove-logo">Quitar logotipo</button>'+field('businessTaxId','NIF / CIF','text','NIF o CIF')+field('businessAddress','Dirección','text','Dirección fiscal')+field('businessPhone','Teléfono','tel','Teléfono de contacto')+field('businessEmail','Correo electrónico','email','correo@ejemplo.com')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Datos del cliente</summary><section>'+field('clientName','Cliente / empresa','text','Nombre del cliente')+field('clientTaxId','NIF / CIF','text','NIF o CIF del cliente')+field('clientAddress','Dirección del cliente','text','Dirección')+field('clientPhone','Teléfono','tel','Teléfono')+field('clientEmail','Correo electrónico','email','correo@ejemplo.com')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Datos de la obra y del presupuesto</summary><section>'+field('number','Número de presupuesto')+field('date','Fecha','date')+field('validity','Validez (días)','number')+field('workAddress','Dirección de la obra','text','Dirección de ejecución')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Condiciones económicas</summary><section>'+field('uplift','Recargo sobre partidas (%) · interno','number','0')+''+field('discountRate','Descuento (%)','number')+field('vatRate','IVA (%)','number')+field('paymentTerms','Forma y condiciones de pago','text','A convenir')+'<label class="quote-field"><span>Observaciones</span><textarea data-quote-field="notes" rows="3" placeholder="Plazos, alcance, exclusiones u otras condiciones">'+esc(q.notes||'')+'</textarea></label></section></details></div><p class="quote-save-hint">Datos guardados automáticamente en esta obra al salir de cada campo. Pulsa un apartado para editarlo.</p></section><article class="quote-sheet" id="budgetQuoteSheet"><header class="quote-paper-header"><div>'+(/^data:image\/(png|jpeg);base64,/.test(q.logo||'')?'<img style="max-width:145px;max-height:70px" alt="Logotipo" src="'+esc(q.logo)+'">':'<p class="quote-paper-brand">'+esc(q.businessName||'')+'</p>')+'<p class="quote-paper-subtitle">PRESUPUESTO DE EJECUCIÓN DE OBRA</p></div><div class="quote-paper-number"><span>PRESUPUESTO</span><strong>'+esc(q.number||'—')+'</strong><small>Fecha: '+esc(/^\d{4}-\d{2}-\d{2}$/.test(q.date||'')?q.date.split('-').reverse().join('/'):q.date||'—')+'</small><small>Validez: '+esc(q.validity||'0')+' días</small></div></header><div class="quote-parties"><section><h4>PROFESIONAL / EMPRESA</h4><strong>'+esc(q.businessName||'—')+'</strong><p>'+esc(q.businessTaxId||'')+'</p><p>'+esc(q.businessAddress||'')+'</p><p>'+esc(q.businessPhone||'')+'</p><p>'+esc(q.businessEmail||'')+'</p></section><section><h4>CLIENTE</h4><strong>'+esc(q.clientName||'Cliente no indicado')+'</strong><p>'+esc(q.clientTaxId||'')+'</p><p>'+esc(q.clientAddress||'')+'</p><p>'+esc(q.clientPhone||'')+'</p><p>'+esc(q.clientEmail||'')+'</p></section></div><section class="quote-work-info"><span>OBRA / PROYECTO</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong><p>'+esc(q.workAddress||project()?.location||'Dirección no indicada')+'</p></section><h3 class="quote-table-title">DESGLOSE DE TRABAJOS Y SUMINISTROS</h3>'+cards+'<div class="quote-table-wrap"><table class="quote-table"><thead><tr><th>N.º</th><th>Descripción de la partida</th><th>Ud.</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>'+(items||'<tr><td colspan="6" class="quote-empty">No hay partidas incorporadas a este presupuesto.</td></tr>')+'</tbody></table></div><div class="quote-totals"><div><span>Subtotal</span><strong>'+price(subtotal)+' €</strong></div>'+(discount>0?'<div><span>Descuento ('+fmt(discountRate)+' %)</span><strong>− '+price(discount)+' €</strong></div>':'')+'<div><span>Base imponible</span><strong>'+price(base)+' €</strong></div><div><span>IVA ('+fmt(vatRate)+' %)</span><strong>'+price(vat)+' €</strong></div><div class="quote-grand-total-line"><span>TOTAL DEL PRESUPUESTO</span><strong>'+price(total)+' €</strong></div></div>'+budgetPaymentsHtml(d,total)+'<section class="quote-conditions"><h4>CONDICIONES Y OBSERVACIONES</h4><p><strong>Forma de pago:</strong> '+esc(q.paymentTerms||'A convenir')+'</p>'+(notes?'<p>'+esc(notes).replace(/\n/g,'<br>')+'</p>':'<p>Los trabajos descritos se ejecutarán conforme a las partidas y cantidades indicadas en este documento. Cualquier trabajo no incluido requerirá valoración y aceptación previa.</p>')+'</section><footer class="quote-signatures"><div><span>Firma del profesional / empresa</span><small>Fecha y firma</small>'+signature(d,'professional')+'</div><div><span>Aceptación del cliente</span><small>Fecha y firma</small>'+signature(d)+'</div></footer><p class="quote-paper-footer">'+esc(q.businessName||'')+' · '+esc(q.businessPhone||'')+' · '+esc(q.businessEmail||'')+'</p></article>';
}
function renderBudget(){
 const d=dataFor(),entries=(d.budget||[]).filter(b=>b.type!=='labor');
 const groups=budgetPartGroups(d,entries);
 const zones=budgetZoneGroups(d,entries);
 const cards=zones.map(z=>'<section class="budget-zone"><h4 class="budget-zone-title"><span>'+esc(z.zone)+'</span><strong>'+fmt(z.total)+' €</strong></h4>'+z.groups.map(g=>{const {key,items,total,measurement,issue}=g,title=budgetWorkTitle(d,g,z.zone);
  const detail=items.map(b=>'<tr><td><strong>'+esc(zoneBudgetComponent(d,b,g,z.zone))+'</strong></td><td>'+esc(b.unit||'ud')+'</td><td>'+fmt(b.quantity,6)+'</td><td>'+fmt(b.unitPrice,6)+' €</td><td><strong>'+fmt(budgetAmount(b))+' €</strong></td><td><button class="table-action" data-action="edit-budget" data-id="'+esc(b.id)+'">Modificar</button> '+(b.source==='labour'&&d.budget.some(j=>j.type==='labor'&&j.id===b.sourceId)?'<button class="table-action" data-action="link-budget-labour" data-id="'+esc(b.sourceId)+'">'+(issue?'Revisar vinculación':measurement?'Editar trabajo':'Vincular medición')+'</button> ':'')+'<button class="table-action danger-text" data-action="delete-budget" data-id="'+esc(b.id)+'" data-source-id="'+esc(b.sourceId||'')+'">Borrar</button></td></tr>').join('');
  return '<details class="budget-document-card"><summary><span><strong>'+esc(title)+'</strong><small>'+(measurement?fmt(measurement.result,6)+' '+esc(measurement.unit||'')+' · ':'')+items.length+' concepto(s)'+(issue?' · ⚠ Revisar vinculación':!measurement&&items.some(b=>b.source==='labour')?' · Sin medición vinculada':'')+'</small></span><strong class="budget-document-total">'+fmt(total)+' €</strong><button type="button" class="table-action danger-text" style="flex:none;min-width:40px;min-height:44px" data-action="delete-budget-group" data-id="'+esc(key)+'" aria-label="Borrar partida completa" title="Borrar partida completa">🗑</button></summary>'+(issue?reviewNotice(issue.message):'')+'<div class="table-scroll"><table class="data-table"><thead><tr><th>Producto / partida</th><th>Ud.</th><th>Cantidad</th><th>Precio unitario</th><th>Importe</th><th>Acciones</th></tr></thead><tbody>'+detail+'</tbody></table></div></details>';
 }).join('')+'</section>').join('');
 const total=cents(entries.reduce((sum,b)=>sum+cents(num(b.quantity)*num(b.unitPrice)),0));
 const quote=d.budgetQuoteReady?renderProfessionalBudgetQuote(d,entries):'';
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Presupuestos de esta obra</h3><p>Todas las zonas de la obra, con materiales y mano de obra agrupados por medición.</p></div></div><div class="budget-project-heading"><span>Proyecto / obra</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong></div>'+(budgetNeedsReview(d,entries)?reviewNotice('Hay partidas pendientes de revisión. Los importes mostrados son los últimos presupuestados; actualiza las mediciones y los cálculos afectados antes de entregar el presupuesto.'):'')+(groups.some(g=>g.issue)?reviewNotice('Hay trabajos cuyo tipo no coincide con su medición. Revisa la vinculación; por ahora aparecen separados y sus importes se conservan.'):'')+(cards||'<p class="empty-projects">Todavía no hay trabajos en el presupuesto. Guarda un cálculo y pásalo aquí cuando quieras.</p>')+'<div class="budget-total-actions"><button class="small-button" data-action="copy-budget">Guardar en proyecto</button><button class="small-button" data-action="extra-cost">Añadir partida o transporte</button><button type="button" class="primary-button" data-action="sum-budget-total">Sumar presupuesto total y preparar documento</button><div class="budget-grand-total"'+(d.budgetQuoteReady?'':' hidden')+'><span>Importe de partidas antes de recargo, descuento e IVA</span><strong>'+fmt(total)+' €</strong><p>Incluye '+groups.length+' apartado(s) y '+entries.length+' concepto(s) incorporado(s).</p></div></div>'+(quote||budgetPaymentsHtml(d,quoteAmounts(d.budgetQuote||{vatRate:21},entries).total)+'<p class="formula-note">Al sumar el presupuesto se generará un documento profesional listo para imprimir o guardar como PDF.</p>')+'</section>';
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
const measurementVoiceClosed=text=>/(?:\b(?:total|igual(?:\s+a)?)\b|=)[\s.,!?;:]*$/i.test(String(text||''));
function startVoiceEntry(formId){
 if(formId==='labourForm')return;
 const form=document.getElementById(formId),field=form?.elements.namedItem('voiceText');if(!field)return;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){field.focus();alert('El dictado integrado no está disponible. Pulsa el micrófono del teclado Android para dictar en este campo.');return}
 if(activeVoiceRecognition){if(activeVoiceFormId===formId){activeVoiceRecognition.stop();return}activeVoiceRecognition.stop()}
 try{
  const recognition=new Speech();activeVoiceRecognition=recognition;activeVoiceFormId=formId;voiceFinalText=field.value.trim();
  recognition.lang='es-ES';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
  const button=form.querySelector('[data-action^="voice-"]');
  if(button){button.textContent='■ Parar y rellenar';button.disabled=false;button.classList.add('recording')}
  field.placeholder='Escuchando… habla con calma. Pulsa «Parar y rellenar» cuando termines.';
  field.dataset.voiceInterim='';
  recognition.onresult=event=>{
   if(activeVoiceRecognition!==recognition)return;
   let interim='';
   for(let i=event.resultIndex;i<event.results.length;i++){
    const transcript=event.results[i][0].transcript;
    if(event.results[i].isFinal)voiceFinalText+=(voiceFinalText?' ':'')+transcript;
    else interim+=transcript;
   }
   const transcript=(voiceFinalText+(interim?' '+interim:'')).trim();
   field.value=formId==='measurementForm'?formatMeasurementTranscript(transcript):transcript;
   field.dataset.voiceInterim=interim;
   if(formId==='measurementForm'&&!interim&&measurementVoiceClosed(voiceFinalText)){
    try{recognition.stop()}catch{}
   }
  };
  recognition.onerror=event=>{
   if(activeVoiceRecognition!==recognition)return;
   if(event.error==='not-allowed'||event.error==='service-not-allowed')alert('No hay permiso para usar el micrófono. Revisa los permisos del navegador.');
   else if(event.error!=='no-speech'&&event.error!=='aborted')alert('Problema con el reconocimiento de voz: '+event.error);
  };
  recognition.onend=()=>{
   if(activeVoiceRecognition!==recognition)return;
   const finalText=field.value.trim();activeVoiceRecognition=null;activeVoiceFormId=null;
   if(button){button.textContent=formId==='measurementForm'?'🎙 Dictar medición':'🎙 Dictar con voz';button.classList.remove('recording')}
   field.placeholder='Puedes dictar una descripción completa y después revisar los campos.';
   if(finalText){field.value=finalText;if(formId==='measurementForm'){measurementReviewReady=true;applyMeasurementSpeech();if(measurementVoiceClosed(finalText)&&!parseBatch(finalText).length)renderMeasurementReview();}else {applyQuickEntry(formId);if(formId==='materialForm'){const calc=form.querySelector('.material-calculator');if(calc){calc.open=true;calc.scrollIntoView({behavior:'smooth',block:'nearest'})}}}}
  };
  recognition.start();field.focus();
 }catch(error){activeVoiceRecognition=null;activeVoiceFormId=null;const button=form.querySelector('[data-action^="voice-"]');if(button){button.classList.remove('recording');button.textContent=formId==='measurementForm'?'🎙 Dictar medición':'🎙 Dictar con voz'}field.focus();alert('No se pudo iniciar el micrófono. Comprueba los permisos del navegador.')}
}

// El reinicio solo descarta el borrador visible. Invalida primero la sesión
// de voz, porque Android puede entregar resultados finales incluso tras abortar.
function resetMeasurementDraft(form){
 if(!form)return;
 if(activeVoiceFormId==='measurementForm'){
  const recognition=activeVoiceRecognition;activeVoiceRecognition=null;activeVoiceFormId=null;voiceFinalText='';
  if(recognition){try{if(typeof recognition.abort==='function')recognition.abort();else recognition.stop()}catch{}}
 }else if(!activeVoiceRecognition)voiceFinalText='';
 if(!editingMeasurementId)saveDraft(draftKey('measurement'),null);
 form.reset();
 delete form.dataset.order;delete form.dataset.interpreted;delete form.dataset.batch;
 const set=(name,value)=>{const input=form.elements.namedItem(name);if(input)input.value=value};
 // Al editar una guardada se vacía el formulario, pero se conserva su ID
 // y la medición original hasta que se confirmen los cambios.
 for(const name of ['voiceText','name','length','width','height','directTotal','doorWidth','doorHeight','windowWidth','windowHeight'])set(name,'');
 for(const name of ['doorCount','windowCount'])set(name,'0');
 set('id',editingMeasurementId||'');set('quantity','1');set('unit','m²');
 const field=form.elements.namedItem('voiceText');if(field){field.placeholder='Ej. Rozas: 1,50 m más 50 cm más 2,86 m';if(field.dataset)delete field.dataset.voiceInterim;field.blur?.()}
 const button=form.querySelector('[data-action="voice-measurement"]');if(button){button.textContent='🎙 Dictar medición';button.disabled=false;button.classList.remove('recording')}
 const direct=form.querySelector('[data-measurement-direct]');if(direct)direct.hidden=true;
 const adjustments=form.querySelector('.measurement-adjustments');if(adjustments)adjustments.open=false;
 measurementReviewReady=false;
 const review=$('#measurementReview');if(review){review.hidden=true;review.innerHTML=''}
 const total=$('#measurementLiveTotal');if(total)total.textContent='Resultado: pendiente de dimensiones';
 form.scrollIntoView?.({behavior:'smooth',block:'start'});button?.focus({preventScroll:true});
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

function renderAssistant(){
 const d=dataFor();
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Analizador de planos LQDD</h3><p>Prepara el flujo de análisis automático de planos.</p></div><span class="beta-tag">PRUEBAS GRATUITAS</span></div><div class="assistant-explainer"><strong>Modo de pruebas:</strong> esta versión no llama a ninguna API ni genera costes. La IA real todavía no está conectada. El ejemplo que puedes abrir es ficticio y no procede de tu plano.</div><div class="data-form"><label>Selecciona un plano para preparar la prueba<input id="demoPlanFile" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"></label><p id="demoPlanName" class="field-help">No se envía ni se analiza ningún archivo.</p><div class="form-actions"><button type="button" class="primary-button" data-action="show-analysis-demo">Ver ejemplo de resultado</button><button type="button" class="small-button" data-action="run-checks">Revisar datos del proyecto</button></div></div><div id="analysisDemo" class="assistant-results"></div><div id="assistantResults" class="assistant-results">'+assistantChecks(d)+'</div></section>';
}
function assistantChecks(d){
 const issues=[];
 if(!d.measurements.length)issues.push('No hay mediciones registradas.');
 d.measurements.forEach(m=>{if(m.result<=0)issues.push('La medición «'+m.name+'» da cero o un valor no válido. Comprueba sus dimensiones.');if(m.unit==='m³'&&(!m.height||m.height<=0))issues.push('La medición «'+m.name+'» necesita altura o espesor para calcular volumen.')});
 d.materials.forEach(m=>{if(m.measurementId&&!d.measurements.some(x=>x.id===m.measurementId))issues.push('El material «'+m.name+'» está vinculado a una medición eliminada.')});
 if(!issues.length)return '<p class="check-ok">No se han detectado incoherencias básicas en los datos guardados. Esto no sustituye una revisión técnica.</p>';
 return '<ul class="check-list">'+issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
}
async function openDb(){
 return new Promise((resolve,reject)=>{
  if(!('indexedDB'in window)){reject(new Error('IndexedDB no disponible'));return}
  const request=indexedDB.open('lqdd-obra-ai-db',3);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('files')){const store=db.createObjectStore('files',{keyPath:'id',autoIncrement:true});store.createIndex('projectId','projectId',{unique:false})}const store=request.transaction.objectStore('files');if(!store.indexNames.contains('cloudId'))store.createIndex('cloudId','cloudId',{unique:true})};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
const fileSyncTasks=new Map();
function cloudFileId(){return globalThis.crypto?.randomUUID?.()||uid()}
async function localFileRows(projectId,owner=cloudUser?.id){
 const db=await openDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readonly'),request=tx.objectStore('files').index('projectId').getAll(projectId);
  request.onsuccess=()=>{db.close();resolve((request.result||[]).filter(f=>!f.ownerId||f.ownerId===owner))};request.onerror=()=>{db.close();reject(request.error)};
 });
}
async function putFileRow(row,active){
 if(!active())throw Error('Cambio de sesión');const db=await openDb();if(!active()){db.close();throw Error('Cambio de sesión')}
 return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite'),request=tx.objectStore('files').put(row);let id;request.onsuccess=()=>{id=request.result};tx.oncomplete=()=>{db.close();resolve(id)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)}});
}
async function removeLocalFile(id,active){
 if(!active())throw Error('Cambio de sesión');const db=await openDb();if(!active()){db.close();throw Error('Cambio de sesión')}
 return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(Number(id));tx.oncomplete=()=>{db.close();resolve()};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)}});
}
async function syncProjectFiles(projectId){
 if(typeof indexedDB==='undefined'||!cloudClient?.storage||!window.LQDDCloudFiles||!isProjectActive(projectId)||!cloudBases[projectId])return;
 const owner=cloudUser.id,epoch=authEpoch,key=owner+'/'+projectId,active=()=>sameAccount(owner,epoch)&&isProjectActive(projectId);
 if(fileSyncTasks.has(key))return fileSyncTasks.get(key);
 const promise=window.LQDDCloudFiles.syncProject({client:cloudClient,owner,project:projectId,active,readLocal:()=>localFileRows(projectId,owner),writeLocal:row=>putFileRow(row,active),removeLocal:id=>removeLocalFile(id,active),newId:cloudFileId});
 fileSyncTasks.set(key,promise);try{await promise}finally{if(fileSyncTasks.get(key)===promise)fileSyncTasks.delete(key)}
}
async function saveFile(projectId,file){
 if(!isProjectActive(projectId))throw Error('Proyecto no disponible');
 const owner=cloudUser.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch)&&isProjectActive(projectId);
 if(!file||!file.size||file.size>20*1024*1024||!['application/pdf','image/png','image/jpeg'].includes(file.type))throw Error('Archivo inválido');
 await putFileRow({projectId,ownerId:owner,cloudId:cloudFileId(),cloudState:'pending',name:file.name||'Documento',type:file.type,size:file.size,addedAt:new Date().toISOString(),blob:file},active);scheduleCloudSync();
}
async function deleteProjectFiles(projectId){
 if(typeof indexedDB==='undefined'||!hasAccount())return;const owner=cloudUser.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch);
 const files=await localFileRows(projectId,owner);for(const file of files)await removeLocalFile(file.id,active);
}
async function getFiles(projectId){
 if(!isProjectActive(projectId))return [];const owner=cloudUser.id,epoch=authEpoch;
 try{await syncProjectFiles(projectId)}catch(error){console.warn('Documentos de nube no disponibles',error);if(sameAccount(owner,epoch))cloudStatus('No se pudo completar la sincronización de documentos. Se conserva la copia local.','error')}
 if(!sameAccount(owner,epoch)||!isProjectActive(projectId))return [];
 const files=await localFileRows(projectId,owner);if(!sameAccount(owner,epoch)||!isProjectActive(projectId))return [];return files.filter(f=>f.cloudState!=='deleted');
}
async function ensureFileBlob(file){
 if(!isProjectActive(file.projectId))throw Error('Obra no disponible');
 const owner=cloudUser.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch)&&isProjectActive(file.projectId);
 if(file.ownerId&&file.ownerId!==owner)throw Error('Archivo no disponible');
 if(file.blob)return file;
 if(!file.cloudId||!cloudClient?.storage)throw Error('Archivo no disponible sin conexión');
 const data=await window.LQDDCloudFiles.download(cloudClient,owner,file.projectId,file.cloudId,file.size,active);
 const latest=(await localFileRows(file.projectId,owner)).find(r=>r.id===file.id);if(!active()||!latest||latest.cloudState==='deleted')throw Error('Archivo eliminado');const blob=new File([data],file.name,{type:file.type});const next={...latest,blob};await putFileRow(next,active);return next;
}
async function deleteFile(id){
 const projectId=selectedProjectId;if(!isProjectActive(projectId))return;const owner=cloudUser.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch)&&isProjectActive(projectId);
 const task=fileSyncTasks.get(owner+'/'+projectId);if(task)try{await task}catch{}
 if(!active())return;const file=(await localFileRows(projectId,owner)).find(f=>f.id===Number(id));if(!file)return;
 if(file.cloudId)await putFileRow({...file,ownerId:owner,cloudState:'deleted',blob:null},active);else await removeLocalFile(file.id,active);
 const d=dataFor(projectId);if(file.cloudId&&d?.planTextAnalyses?.[file.cloudId]){delete d.planTextAnalyses[file.cloudId];persistData()}
 scheduleCloudSync();
}
let planAnalysisBusy=false;
function classifyPlanText(text){
 const raw=String(text||'').replace(/\r/g,'\n');
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const lines=[...new Set(raw.split(/\n+/).map(v=>v.replace(/\s+/g,' ').trim()).filter(v=>v.length>2))];
 const rooms=[],roomMap=new Map(),openings=[],walls=[],notes=[];
 const roomRx=/\b(sal[oó]n(?:\s*[-–]\s*(?:cocina|comedor))?|comedor|cocina|dormitorio(?:\s*\d+(?![\d.,]))?|habitaci[oó]n(?:\s*\d+(?![\d.,]))?|ba[nñ]o(?:\s*\d+(?![\d.,]))?|aseo(?:\s*\d+(?![\d.,]))?|distribuidor|pasillo|recibidor|lavadero|terraza(?:\s*\d+(?![\d.,]))?|porche|garaje|trastero|vestidor|balc[oó]n|patio)\b/gi;
 const ignored=/\b(leyenda|cuadro de estancias|estancia dimensiones|superficie|proyecto:|plano:|escala grafica|unidades:|documento ficticio|codigo de tabique|pagina\s+\d+)\b/i;
 const addUnique=(target,value)=>{const v=String(value||'').replace(/\s+/g,' ').trim(),k=normalize(v);if(v&&k&&!target.some(x=>normalize(x)===k))target.push(v)};
 for(const line of lines){
  if(/^\s*(?:plano de prueba|plano de vivienda|proyecto de vivienda)\b/i.test(line))continue;
  if(/\bsuperficie\s+(?:[uú]til|constr|construida|total)|\bsuma\s+de\s+superficies/i.test(line))continue;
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
function renderPlanAnalysis(name,analysis,file){
 analysisSource=name;
 const {extracted='',pagesRead=0,usedOcr=false,ocrConfidence=null}=analysis,clean=String(extracted||'').trim(),parsed=classifyPlanText(analysis.roomText??clean),out=$('#planAnalysis');
 if(!out)return;
 const rooms=window.LQDDPlanSurfaces?.combineRooms(analysis.roomAreas||[],parsed.rooms)||parsed.rooms;
 const knownAreas=rooms.filter(r=>r.area>0),interior=knownAreas.filter(r=>!/(terraza|balc[oó]n|patio|porche)/i.test(r.name)),exterior=knownAreas.filter(r=>!interior.includes(r));
 const sumAreas=rows=>rows.reduce((n,r)=>n+Number(r.area),0);
 const areaSummary=knownAreas.length?'<p class="field-help"><strong>'+knownAreas.length+' de '+rooms.length+' estancias con superficie leída.</strong> Suma de superficies interiores: '+fmt(sumAreas(interior))+' m²'+(exterior.length?' · Exteriores: '+fmt(sumAreas(exterior))+' m²':'')+'. Revisa las cifras con el plano original.</p>':'<p class="field-help">No se han podido asociar superficies a las estancias. Introduce las medidas comprobadas; no se inventarán dimensiones.</p>';
 const visual=analysis.visual||{};
 const kinds=['Puertas','Ventanas'];
 const labels=kinds.map((kind,i)=>{
  const count=i?visual.windows:visual.doors;
  const hints=parsed.openings.filter(x=>x.toLowerCase().includes(kind.toLowerCase().slice(0,-1))&&/^\d+ /.test(x));
  return count?kind+' · '+count+' posibles en el dibujo':kind+(hints.length?' · Texto: '+hints.join(' / '):' · Recuento manual');
 });
 const roomRows=rooms.map((r,i)=>{const checked=!r.conflict&&!!(r.area||(r.length&&r.width)),area=r.area||(r.length&&r.width?Number((r.length*r.width).toFixed(2)):'');return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="roomSelected" value="'+i+'" '+(checked?'checked':'')+'><span><strong>'+esc(r.name)+'</strong><small>'+(r.area?(r.conflict?'Las lecturas difieren · comprobar':esc(r.source||'Superficie detectada')+' · confirmar'):'Superficie pendiente de confirmar')+'</small></span></label><label>Superficie (m²)<input type="number" name="roomArea_'+i+'" min="0" step="0.01" value="'+area+'" placeholder="Introduce m²"></label><input type="hidden" name="roomLength_'+i+'" value="'+(r.length||'')+'"><input type="hidden" name="roomWidth_'+i+'" value="'+(r.width||'')+'"></div>'}).join('');
 const openingRow=(label,i)=>'<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="openingSelected" value="'+i+'"><span><strong>'+esc(label)+'</strong><small>Revisa la cantidad y marca para incluirla.</small></span></label><label>Unidades<input type="number" name="openingQty_'+i+'" min="0" step="1" value="'+((i?visual.windows:visual.doors)||0)+'"></label></div>';
 const accordion=(id,title,items,body,empty)=>'<details class="plan-accordion" id="'+id+'"'+(id==='planRooms'?' open':'')+'><summary><span>'+title+'</span><small>'+items+'</small></summary><div class="plan-accordion-body">'+(body||'<p class="field-help">'+empty+'</p>')+'</div></details>';
 const dims=[...(parsed.dimensions||[]),...(visual.dimensions||[]).map(d=>(d.text?'':d.vertical?'↕ ':'↔ ')+Number(d.meters).toFixed(2).replace('.',',')+' m')];
 const drawn=visual.walls||[],wallCount=drawn.length+parsed.walls.length;
 const measureNote=visual.scale?'<p class="field-help">'+esc(visual.scale)+' · Comprueba la escala. Las cotas con flechas se miden entre las marcas del dibujo.</p>':'';
 const roomBody=areaSummary+roomRows;
 const wallsBody=(drawn.length?'<p class="field-help">Tramos estimados entre ejes. Revisa los extremos y el espesor de cada muro en el editor.</p><ol>'+drawn.map(w=>'<li>'+fmt(w.length)+' m · espesor aprox. '+fmt(w.thickness*100)+' cm</li>').join('')+'</ol>':'')+(parsed.walls.length?'<ul class="plan-detected-list">'+parsed.walls.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'');
 const techBody=measureNote+(dims.length?'<h4>Cotas detectadas</h4><div class="dimension-chips">'+dims.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>':'<p class="field-help">No se han detectado cotas claras.</p>')+(parsed.notes.length?'<h4>Notas del documento</h4><ul class="plan-detected-list">'+parsed.notes.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+'<details class="plan-raw-text"><summary>Ver texto OCR original</summary><pre class="extracted-plan-text">'+(clean?esc(clean.slice(0,100000)):'No se ha podido extraer texto legible.')+'</pre></details>';
 out.innerHTML='<div class="panel-heading"><div><h3>Lectura de textos y símbolos</h3><p>'+pagesRead+' página(s) · '+(usedOcr?'texto digital y OCR':'texto digital')+(ocrConfidence!==null?' · confianza OCR '+Math.round(ocrConfidence)+' %':'')+'</p></div><span class="beta-tag">LECTURA PRELIMINAR</span></div><div class="assistant-explainer"><strong>Lectura preliminar, no es el plano editable.</strong> Se leen superficies junto al nombre o debajo de él. Los huecos son propuestas. Un guion indica que no se ha identificado la cantidad. Revisa las cifras antes de guardarlas.</div><div class="plan-summary-strip"><span><b>'+rooms.length+'</b> estancias</span><span><b>'+(visual.doors||'—')+'</b> posibles puertas</span><span><b>'+(visual.windows||'—')+'</b> posibles ventanas</span><span><b>'+wallCount+'</b> '+(drawn.length?'tramos y referencias a muros':'referencias a muros en texto')+'</span></div><div id="planGeometrySummary" class="field-help"></div><p class="plan-opening-unit-totals">Unidades confirmadas tras revisar: Puertas <strong id="planDoorUnitCount">0</strong> · Ventanas <strong id="planWindowUnitCount">0</strong></p><form id="planReviewForm" class="data-form plan-review-accordion-form"><input type="hidden" name="sourcePlan" value="'+esc(name)+'">'+accordion('planRooms','Estancias',rooms.length,roomBody,'No se han identificado estancias. Puedes dibujarlas en el editor.')+accordion('planDoors','Puertas',visual.doors||'—',openingRow(labels[0],0),'')+accordion('planWindows','Ventanas',visual.windows||'—',openingRow(labels[1],1),'')+accordion('planWalls',drawn.length?'Muros y tabiques':'Referencias escritas de muros',wallCount,wallsBody,'No se han detectado referencias claras. Puedes dibujar y medir los tabiques en el editor.')+accordion('planTechnical','Cotas y notas',dims.length+parsed.notes.length,techBody,'No hay datos técnicos adicionales.')+'<div class="plan-review-actions"><button class="primary-button" type="submit">Guardar selección revisada</button><button type="button" class="small-button" data-plan-convert>Convertir a plano editable</button></div></form><p class="field-help">Las superficies aparecen abiertas para que puedas revisarlas de inmediato. Los demás apartados son desplegables. El texto original queda guardado dentro de «Cotas y notas». Las cantidades de puertas y ventanas se calculan sumando las unidades de las filas marcadas; si falta algún hueco, introdúcelo manualmente y el resumen se actualizará.</p>';
 const reviewForm=$('#planReviewForm');
 // Open the file being reviewed, even if the viewer still shows another one.
 const convert=reviewForm?.querySelector?.('[data-plan-convert]');
 if(convert&&file)convert.onclick=async()=>{
  if(convert.disabled)return;
  convert.disabled=true;
  try{if(await openPlanViewer(file))await window.LQDDPlanEditor?.startCopy()}
  finally{convert.disabled=false}
 };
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
 const owner=cloudUser?.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch);const db=await openDb();if(!active()){db.close();return}return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),request=store.get(Number(id));let saved=false;
  request.onsuccess=()=>{if(active()&&request.result&&request.result.cloudState!=='deleted'&&(!request.result.ownerId||request.result.ownerId===owner)&&isProjectActive(request.result.projectId)){request.result.analysis=analysis;store.put(request.result);saved=true}};
  tx.oncomplete=()=>{db.close();resolve(saved)};tx.onerror=()=>{db.close();reject(tx.error)};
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
 const worker=await api.createWorker('spa',1,{
  workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
  langPath:'https://tessdata.projectnaptha.com/4.0.0',
  corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'
 });
 await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',user_defined_dpi:'300'});return worker;
}
// OCR fallback for scanned drawings, performed once on demand before conversion.
async function enrichPlanLabels(canvas){
 const S=window.LQDDPlanSurfaces;if(!S)return;
 const digital=canvas.lqddRoomLabels||[];
 if(digital.length>=8&&digital.filter(t=>S.names(t.text).length).length>=2)return;
 if(!canvas.lqddLabelPromise)canvas.lqddLabelPromise=(async()=>{let worker;try{worker=await createSpanishOcrWorker();const result=await worker.recognize(canvas,{}, {text:true,blocks:true});const tokens=S.ocrTokens(result.data).filter(t=>t.height>0),merged=[...digital];for(const t of tokens){if(!digital.some(d=>Math.abs(d.x-t.x)<Math.max(d.width,t.width)/2&&Math.abs(d.y-t.y)<Math.max(d.height,t.height)*.7))merged.push(t)}for(const a of S.stackedAreas(merged,'OCR / PDF')){const label=merged.find(t=>Math.abs(t.x-a.x)<.5*t.height&&Math.abs(t.y-a.y)<.5*t.height&&S.names(t.text).some(r=>S.key(r.name)===S.key(a.name)));if(label&&!label.pdfArea)label.pdfArea=a.area}canvas.lqddRoomLabels=merged;}catch(e){console.warn('No se pudo completar el OCR; se conserva el texto digital.',e)}finally{await worker?.terminate()}})();
 await canvas.lqddLabelPromise;
}
window.LQDDReadPlanLabels=enrichPlanLabels;
// Analysis and editing must use exactly the same page coordinates and scale.
function preparePdfPlan(canvas,items,viewport){
 const S=window.LQDDPlanSurfaces,I=window.LQDDPlanImport;
 const tokens=S.pdfTokens(items,viewport),areas=S.stackedAreas(tokens,'PDF');
 canvas.lqddRoomLabels=tokens;
 for(const a of areas){
  const label=tokens.find(t=>Math.abs(t.x-a.x)<.5*t.height&&Math.abs(t.y-a.y)<.5*t.height&&S.names(t.text).some(r=>S.key(r.name)===S.key(a.name)));
  if(label)label.pdfArea=a.area;
 }
 if(!I)return {tokens,areas};
 const printed=I.printedScale(tokens,viewport),rulers=I.scaleCandidates(tokens);
 if(!printed&&!rulers.length)return {tokens,areas};
 const {width:w,height:h}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const scale=(rulers.length&&I.graphicalScale(tokens,pixels,w,h))||printed;
 if(!scale)return {tokens,areas};
 canvas.lqddGraphicalScale=scale;
 const region=I.areaRegion(areas,scale.ratio,pixels,w,h);
 canvas.lqddAreaRegion=region;
 const crop=region||I.dwellingRegion(tokens,scale.ratio,w,h,window.LQDDPlanDesigner?.labelType);
 return {tokens,areas,scale,crop,region};
}
function recordPlanScan(visual,detected){
 visual.scopedPages++;
 for(const w of detected.walls){
  if(visual.walls.length>=160)break;
  visual.walls.push({length:Math.hypot(w.x2-w.x1,w.y2-w.y1),thickness:w.thickness});
 }
 for(const g of detected.gaps||[]){
  if(g.type==='door')visual.doors++;else if(g.type==='window')visual.windows++;else visual.unclassified++;
 }
}
async function analyzePlanFile(file,force=false){
 try{file=await ensureFileBlob(file)}catch{alert('No se pudo abrir el documento. Comprueba tu conexión.');return}
 const owner=cloudUser?.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch)&&isProjectActive(file.projectId);
 const {id,name,blob}=file,out=$('#planAnalysis');if(!out||planAnalysisBusy||!isProjectActive(file.projectId)||file.projectId!==selectedProjectId)return;
 const cached=projectData[file.projectId]?.planTextAnalyses?.[file.cloudId]||file.analysis;
 if(!force&&cached?.visualVersion===5){renderPlanAnalysis(name,cached,file);return}
 if(blob.size>20*1024*1024){alert('El archivo supera el límite de 20 MB.');return}
 planAnalysisBusy=true;
 const showProgress=(message)=>{out.innerHTML='<div class="assistant-explainer">'+esc(message)+'</div>';};
 try{
  const visual={doors:0,windows:0,scopedPages:0,unclassified:0,walls:[],dimensions:[]},surfaceReader=window.LQDDPlanSurfaces,surfaceLists=[];
  function scan(canvas,tokens,proposal,region){
   const ratio=Math.min(1,1500/Math.max(canvas.width,canvas.height));
   if(!window.LQDDPlanImport||!window.LQDDPlanScanCanvas)return;
   try{
    const scale=proposal||window.LQDDPlanImport.graphicalScale(tokens,canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
    if(!scale)return;
    const crop=region||window.LQDDPlanImport.dwellingRegion(tokens,scale.ratio,canvas.width,canvas.height,window.LQDDPlanDesigner?.labelType);
    if(!crop)return;
    const work=document.createElement('canvas');work.width=Math.max(1,Math.round(crop.width*ratio));work.height=Math.max(1,Math.round(crop.height*ratio));
    try{
     work.getContext('2d').drawImage(canvas,crop.x,crop.y,crop.width,crop.height,0,0,work.width,work.height);
     const detected=window.LQDDPlanScanCanvas(work,{width:crop.width*scale.ratio,height:crop.height*scale.ratio});
     recordPlanScan(visual,detected);
    }finally{work.width=work.height=0}
   }catch(error){console.warn('Geometría preliminar no disponible',error)}
  }
  let roomText='',extracted='',pagesRead=0,usedOcr=false;const ocrConfidences=[];
  if(blob.type==='application/pdf'||/\.pdf$/i.test(name)){
   const pdfjs=await loadPdfJs();const pdf=await pdfjs.getDocument({data:await blob.arrayBuffer()}).promise;
   let worker=null,ocrAttempted=false;
   try{
    for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
     showProgress('Leyendo textos, cotas y trazos de la página '+pageNo+' de '+pdf.numPages+' de «'+name+'»…');
     const page=await pdf.getPage(pageNo),canvas=document.createElement('canvas');
     try{
      const textContent=await page.getTextContent(),size=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(3.2,4000/Math.max(size.width,size.height))});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport}).promise;
      const {tokens,areas,scale,crop,region}=preparePdfPlan(canvas,textContent.items,viewport);
      const local=t=>!region||(t.x>=region.x&&t.x<=region.x+region.width&&t.y>=region.y&&t.y<=region.y+region.height);
      const rows=arr=>surfaceReader.groupRows(arr).map(row=>row.text);
      const digitalRows=rows(tokens),roomRows=region?rows(tokens.filter(local)):digitalRows;
      surfaceLists.push(areas,surfaceReader.readRows(roomRows,'PDF'));
      let scanned=false;
      if(scale&&window.LQDDPlanPdfVector){
       try{
        const V=window.LQDDPlanPdfVector,cropRegion=crop||{x:0,y:0,width:canvas.width,height:canvas.height};
        const paths=V.extract(await page.getOperatorList({annotationMode:0}),viewport,pdfjs.OPS);
        const full=V.detect(paths,{width:canvas.width,height:canvas.height,ratio:scale.ratio,labels:tokens},[],true);
        const detected=full?.masked?full:V.detect(paths,{width:cropRegion.width,height:cropRegion.height,sourceRegion:cropRegion,ratio:scale.ratio,labels:tokens.filter(t=>t.x>=cropRegion.x&&t.x<=cropRegion.x+cropRegion.width&&t.y>=cropRegion.y&&t.y<=cropRegion.y+cropRegion.height).map(t=>({...t,x:t.x-cropRegion.x,y:t.y-cropRegion.y}))});
        visual.scale=scale.source;
        for(const t of tokens){if(/^\d{1,3}[.,]\d{1,3}$/.test(t.text.trim())&&visual.dimensions.length<80)visual.dimensions.push({meters:Number(t.text.replace(',','.')),vertical:false,text:true})}
        for(const d of detected.dimensions||[])if(visual.dimensions.length<80)visual.dimensions.push({vertical:d.vertical,meters:d.meters});
        if(detected.hatched||detected.masked){recordPlanScan(visual,detected);scanned=true}
       }catch(error){console.warn('Se conserva la lectura visual de la página.',error)}
      }
      // Avoid downloading and running OCR when the labelled drawing is already complete.
      const complete=tokens.length>=8&&tokens.filter(t=>surfaceReader.names(t.text).length).length>=2;
      let ocrText='',ocrTokens=[];
      if(!complete){
       if(!ocrAttempted){
        ocrAttempted=true;
        try{worker=await createSpanishOcrWorker()}catch(error){console.warn('OCR no disponible. Se conserva el texto digital.',error)}
       }
       if(worker)try{
        const result=await worker.recognize(canvas,{}, {text:true,blocks:true});usedOcr=true;
        ocrText=String(result.data.text||'').trim();ocrTokens=surfaceReader.ocrTokens(result.data).filter(local);
        surfaceLists.push(surfaceReader.stackedAreas(ocrTokens,'OCR posicionado'),surfaceReader.readRows(rows(ocrTokens),'OCR posicionado'));
        if(!region)surfaceLists.push(surfaceReader.readRows(ocrText.split(/\r?\n/),'Texto OCR'));
        const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
       }catch(error){console.warn('OCR de página no disponible',error)}
      }
      if(!scanned)scan(canvas,tokens.length?tokens:ocrTokens,scale,crop);
      roomText+='\n'+roomRows.join('\n')+'\n'+(region?rows(ocrTokens).join('\n'):ocrText);
      extracted+='\n[PÁGINA '+pageNo+' · TEXTO DIGITAL]\n'+digitalRows.join('\n')+(ocrText?'\n[PÁGINA '+pageNo+' · OCR]\n'+ocrText:'');
      pagesRead++;
     }finally{canvas.width=canvas.height=0;page.cleanup?.()}
    }
   }finally{await worker?.terminate();await pdf.destroy?.()}
  }else{
   usedOcr=true;showProgress('Preparando la imagen «'+name+'» para reconocer textos, números y cotas…');
   const worker=await createSpanishOcrWorker();
   try{
    const bitmap=await createImageBitmap(blob);
    try{
     const canvas=document.createElement('canvas');const scale=Math.min(3.5,3600/Math.max(bitmap.width,bitmap.height));
     canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     showProgress('Reconociendo el contenido de la imagen…');await new Promise(resolve=>setTimeout(resolve,0));
     const result=await worker.recognize(canvas,{}, {text:true,blocks:true});extracted=String(result.data.text||'');
     const ocrTokens=surfaceReader.ocrTokens(result.data);
     surfaceLists.push(surfaceReader.stackedAreas(ocrTokens,'OCR posicionado'),surfaceReader.readRows(surfaceReader.groupRows(ocrTokens),'OCR posicionado'),surfaceReader.readRows(extracted.split(/\r?\n/),'Texto OCR'));scan(canvas,ocrTokens);
     const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
     pagesRead=1;canvas.width=0;canvas.height=0;
    }finally{bitmap.close();}
   }finally{await worker.terminate();}
  }
  const averageConfidence=ocrConfidences.length?ocrConfidences.reduce((sum,value)=>sum+value,0)/ocrConfidences.length:null;
  const analysis={visualVersion:5,...(roomText?{roomText:roomText.slice(0,100000)}:{}),visual,roomAreas:surfaceReader.mergeSurfaces(...surfaceLists),extracted:extracted.trim().slice(0,100000),pagesRead,usedOcr,ocrConfidence:averageConfidence,ocrPages:ocrConfidences.length,analyzedAt:new Date().toISOString()};
  if(!active())return;const saved=await saveFileAnalysis(id,analysis);if(!active()||!saved)return;file.analysis=analysis;
  if(file.cloudId){const d=dataFor(file.projectId);if(d){d.planTextAnalyses??={};d.planTextAnalyses[file.cloudId]=analysis;persistData()}}
  if(active()&&selectedProjectId===file.projectId&&out.isConnected)renderPlanAnalysis(name,analysis,file);
 }catch(error){if(active()&&out.isConnected)out.innerHTML='<div class="check-list">No se pudo leer este archivo. Comprueba que el PDF no esté protegido y que tengas conexión para cargar las bibliotecas gratuitas de lectura. Detalle: '+esc(error.message||String(error))+'</div>'}
 finally{planAnalysisBusy=false}
}
let activePlanViewer=null;
function closePlanViewer(){
 window.LQDDPlanEditor?.resetViewer();if(activePlanViewer?.url)URL.revokeObjectURL(activePlanViewer.url);
 activePlanViewer=null;const panel=$('#planViewer');if(panel)panel.hidden=true;
 const editor=$('#lqddPlanEditor');if(editor)editor.hidden=true;
}
async function openPlanViewer(file){
 try{file=await ensureFileBlob(file)}catch{alert('No se pudo abrir el documento. Comprueba tu conexión.');return false}
 if(!isProjectActive(file.projectId)||selectedProjectId!==file.projectId)return false;
 const panel=$('#planViewer'),stage=$('#planViewerStage'),title=$('#planViewerName');if(!panel||!stage)return;
 window.LQDDPlanEditor?.resetViewer();
 if(activePlanViewer?.url)URL.revokeObjectURL(activePlanViewer.url);
 const url=URL.createObjectURL(file.blob);activePlanViewer={file,url,page:1,scale:1,pdf:null,pages:1};
 const viewer=activePlanViewer;
 stage.dataset.fileKey=JSON.stringify([selectedProjectId,file.id,file.name,file.size]);
 panel.hidden=false;title.textContent=file.name;
 const pageLabel=$('#planViewerPage');if(pageLabel)pageLabel.textContent='Página 1 de 1';
 const summary=$('#planGeometrySummary');if(summary)summary.innerHTML='';
 for(const control of panel.querySelectorAll('[data-viewer="prev"],[data-viewer="next"]'))control.disabled=true;stage.innerHTML='<p class="field-help">Preparando vista previa…</p>';
 panel.scrollIntoView({behavior:'smooth',block:'start'});
 try{
  if(file.blob.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   const api=await loadPdfJs();const pdf=await api.getDocument({data:await file.blob.arrayBuffer()}).promise;
   if(viewer!==activePlanViewer||!stage.isConnected)return;activePlanViewer.pdf=pdf;activePlanViewer.ops=api.OPS;activePlanViewer.pages=pdf.numPages;await renderPlanViewerPage();
  }else{
   stage.innerHTML='<div class="plan-image-wrap"><img class="plan-viewer-image" src="'+url+'" alt="Vista previa del plano '+esc(file.name)+'"></div>';
  }
  if(!viewer.pdf)await stage.querySelector('img').decode();
  if(viewer!==activePlanViewer||!stage.isConnected)return false;
  window.LQDDPlanEditor?.open();
  return true;
 }catch(error){if(viewer!==activePlanViewer)return;stage.innerHTML='<p class="empty-projects">No se pudo mostrar este archivo. Puedes descargarlo o volver a intentarlo. '+esc(error.message||String(error))+'</p>'}
}
async function renderPlanViewerPage(){
 const state=activePlanViewer,stage=$('#planViewerStage');if(!state?.pdf||!stage)return;
 const ticket=state.ticket=(state.ticket||0)+1;
 const page=await state.pdf.getPage(state.page),base=page.getViewport({scale:1}),css=getComputedStyle(stage),
 fitWidth=Math.max(1,stage.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-1),
 fitHeight=Math.max(1,(stage.closest(".lqdd-cad-layout")?stage.clientHeight:Math.min(innerHeight*.32,parseFloat(css.maxHeight)||stage.clientHeight))-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)-2),
 fitScale=Math.min(fitWidth/base.width,fitHeight/base.height),displayScale=fitScale*state.scale;
 // Keep the PDF drawing coordinates stable across zoom levels.
 let scale=Math.min(3.2,3600/Math.max(base.width,base.height));
 try{
  const prior=JSON.parse(localStorage.getItem('lqdd-plan-editor-v4:'+stage.dataset.fileKey+'|Página '+state.page+' de '+state.pages)||'null');
  if(prior)scale=prior.pdfScale||Math.max(.2,Math.min(5,(Math.max(220,stage.clientWidth-22)/base.width)));
 }catch{}
 const viewport=page.getViewport({scale});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.className='plan-pdf-canvas';canvas.dataset.pdfScale=String(scale);canvas.style.width=Math.max(1,Math.floor(base.width*displayScale))+'px';canvas.setAttribute('aria-label','Página completa del plano');
 await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport}).promise;
 // Read vector paths on demand from the original PDF, not from the rendered pixels.
 if(state.ops&&window.LQDDPlanPdfVector)canvas.lqddReadVectors=async()=>window.LQDDPlanPdfVector.extract(await page.getOperatorList({annotationMode:0}),viewport,state.ops);
 // Read text-layer room labels in the exact canvas coordinate system; images/scans may have none.
 try{preparePdfPlan(canvas,(await page.getTextContent()).items,viewport)}catch{canvas.lqddRoomLabels=[]}
 if(activePlanViewer!==state||state.ticket!==ticket||!stage.isConnected||!isProjectActive(state.file.projectId))return;stage.replaceChildren(canvas);stage.scrollLeft=0;stage.scrollTop=0;
 const label=$('#planViewerPage');if(label)label.textContent='Página '+state.page+' de '+state.pages;
 const prev=$('[data-viewer="prev"]'),next=$('[data-viewer="next"]');if(prev)prev.disabled=state.page<=1;if(next)next.disabled=state.page>=state.pages;
}
async function renderFiles(){
 window.LQDDRenderSavedPlans?.();
 const list=$('#projectFileList'),id=selectedProjectId;if(!list||!isProjectActive(id))return;
 try{
  const files=await getFiles(id);if(!isProjectActive(id)||id!==selectedProjectId||!list.isConnected)return;list.innerHTML='';
  if(!files.length){list.innerHTML='<p class="empty-projects">Todavía no has subido ningún plano o documento.</p>';return}
  files.forEach(file=>{
   const row=document.createElement('div');row.className='file-row';
   const info=document.createElement('div');info.className='file-info';
   const icon=document.createElement('span');icon.className='file-type-icon';icon.textContent=file.type==='application/pdf'?'PDF':'IMG';
   const name=document.createElement('strong');name.textContent=file.name;
   const meta=document.createElement('small');meta.textContent=fmt(file.size/1024/1024)+' MB · '+new Date(file.addedAt).toLocaleDateString('es-ES')+' · '+(file.cloudState==='synced'?'En nube privada':'Pendiente de enviar');
   info.append(icon,name,meta);
   const actions=document.createElement('div');actions.className='file-actions';
    const analyze=document.createElement('button');analyze.type='button';analyze.className='file-open';analyze.textContent=(projectData[id]?.planTextAnalyses?.[file.cloudId]||file.analysis)?.visualVersion===5?'Ver análisis':'Analizar';analyze.addEventListener('click',()=>analyzePlanFile(file));
   const view=document.createElement('button');view.type='button';view.className='file-open';view.textContent='Abrir plano';view.addEventListener('click',()=>openPlanViewer(file));
   const download=document.createElement('button');download.type='button';download.className='file-open';download.textContent='Descargar';download.addEventListener('click',async()=>{try{const ready=await ensureFileBlob(file);if(!isProjectActive(ready.projectId)||ready.ownerId&&ready.ownerId!==cloudUser.id)return;const url=URL.createObjectURL(ready.blob),a=document.createElement('a');a.href=url;a.download=ready.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch{alert('No se pudo descargar el documento. Comprueba la conexión.')}});
   const remove=document.createElement('button');remove.type='button';remove.className='file-delete';remove.textContent='Eliminar';remove.addEventListener('click',async()=>{if(confirm('¿Eliminar «'+file.name+'» de este proyecto?')){try{await deleteFile(file.id);renderFiles()}catch{alert('No se pudo confirmar la eliminación. Inténtalo otra vez.')}}});
   const copy=document.createElement('button');copy.type='button';copy.className='file-open pc-open-copy';copy.textContent='Editar plano';
   copy.onclick=async()=>{if(await openPlanViewer(file))window.LQDDPlanEditor?.startCopy()};
   actions.append(copy,view,analyze);if((projectData[id]?.planTextAnalyses?.[file.cloudId]||file.analysis)?.visualVersion===5){const retry=document.createElement('button');retry.type='button';retry.className='file-open';retry.textContent='Volver a analizar';retry.onclick=()=>analyzePlanFile(file,true);actions.append(retry)}actions.append(download,remove);row.append(info,actions);list.append(row);
  });
 }catch(error){list.innerHTML='<p class="empty-projects">No se pudo acceder al almacenamiento de archivos de este navegador. Comprueba el espacio disponible.</p>'}
}
workspace.addEventListener('change',event=>{
 if(event.target.id==='businessLogo'){
  const f=event.target.files?.[0],d=dataFor();
  if(!f)return;
  if(!['image/png','image/jpeg'].includes(f.type)||f.size>200000)return alert('Usa un PNG o JPG de hasta 200 KB.');
  const reader=new FileReader();
  reader.onload=()=>{const old=d.budgetQuote.logo;d.budgetQuote.logo=reader.result;if(!persistData())d.budgetQuote.logo=old;else if(d===dataFor())renderModule()};
  reader.readAsDataURL(f);return
 }
 const field=event.target.closest('[data-quote-field]');if(!field)return;
 const d=dataFor();if(!d)return;
 d.budgetQuote=d.budgetQuote||defaultBudgetQuote();
 d.budgetQuote[field.dataset.quoteField]=field.value;
 if(persistData()){
  const sheet=$('#budgetQuoteSheet');
  if(sheet){const temp=document.createElement('div');temp.innerHTML=renderProfessionalBudgetQuote(d,d.budget.filter(x=>x.type!=='labor'));sheet.replaceWith(temp.querySelector('#budgetQuoteSheet'));if($('#opsState'))$('#opsState').value=validStatus(d)}
 }
});
workspace.addEventListener('click',async event=>{
 const control=event.target.closest('[data-viewer]');if(!control)return;const action=control.dataset.viewer,state=activePlanViewer;
 if(action==='close'){closePlanViewer();return}
 if(action==='copy'){window.LQDDPlanEditor?.startCopy();return}
 if(action==='download'){if(!state)return;const a=document.createElement('a');a.href=state.url;a.download=state.file.name;a.click();return}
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
document.addEventListener('fullscreenchange',()=>{const button=$('[data-viewer="fullscreen"]');if(button)button.textContent=document.fullscreenElement?'Salir':'Pantalla completa';if(activePlanViewer?.pdf&&activePlanViewer.scale===1)requestAnimationFrame(renderPlanViewerPage)});
workspace.addEventListener('input',event=>{const pf=event.target.closest('#planReviewForm');if(pf&&['length','width','height','quantity','unit'].includes(event.target.name)){const unit=pf.elements.namedItem('unit').value,l=num(pf.elements.namedItem('length').value),w=num(pf.elements.namedItem('width').value),h=num(pf.elements.namedItem('height').value),q=num(pf.elements.namedItem('quantity').value)||1,valid=l>0&&((unit==='ml'||unit==='ud')||(unit==='m²'&&w>0)||(unit==='m³'&&w>0&&h>0));const out=$('#planReviewTotal');if(out)out.textContent=valid?'Resultado revisado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Completa las dimensiones necesarias.'}const mf=event.target.closest('#measurementForm');if(mf)storeMeasurement(mf);if(mf&&event.target.name!=='voiceText'){updateMeasurementTotal();if(measurementReviewReady)renderMeasurementReview();}const form=event.target.closest('#materialForm');if(form&&['quantity','unitPrice','waste','consumption'].includes(event.target.name))updateMaterialLinkedTotal();const other=event.target.closest('#budgetForm');if(other&&['quantity','unitPrice'].includes(event.target.name))updateLiveTotal(other.id);const lf=event.target.closest('#labourForm');if(lf){clearLabourPreview();updateLabourTotal()}});
// El micrófono del teclado Android también puede cerrar una medición con «igual» o «total».
workspace.addEventListener('input',event=>{
 const field=event.target;
 if(field.name!=='voiceText'||event.isComposing||!field.closest('#measurementForm')||activeVoiceFormId==='measurementForm')return;
 const form=field.closest('#measurementForm');
 if(measurementVoiceClosed(field.value)){
  measurementReviewReady=true;applyMeasurementSpeech();
  if(!parseBatch(field.value).length)renderMeasurementReview();
 }else if(form.dataset.interpreted!==field.value){
  measurementReviewReady=false;const review=$('#measurementReview');if(review){review.hidden=true;review.innerHTML=''}
 }
});
workspace.addEventListener('change',async event=>{if(event.target.closest('#labourForm'))clearLabourPreview();if(event.target.closest('#labourForm')&&event.target.name==='category'){const rate=LABOUR_RATES[event.target.value]||20;if(!labourEditingId)event.target.form.elements.namedItem('unitPrice').value=rate;const unit=LABOUR_CATEGORIES.find(c=>c[0]===event.target.value)?.[2]||'m²';const f=event.target.form,m=dataFor()?.measurements.find(x=>x.id===f.elements.namedItem('measurementId')?.value),name=f.elements.namedItem('name');f.elements.namedItem('unit').value=/^(el|pl)-/.test(event.target.value)?unit:m?.unit||unit;if(name&&(!name.value||m&&name.value===m.name||LABOUR_CATEGORIES.some(c=>sameLabourDescription(c[1],name.value))))name.value=m&&event.target.value===explicitLabourCategory(m.name)?m.name:labourCategoryLabel(event.target.value);updateLabourTotal()}if(event.target.closest('#labourForm')&&event.target.name==='measurementId'){const m=dataFor()?.measurements.find(x=>x.id===event.target.value);if(m)selectLabourMeasurement(event.target.form,dataFor(),m);updateLabourTotal()}
 if(event.target.id==='demoPlanFile'){const file=event.target.files?.[0];const label=$('#demoPlanName');if(label)label.textContent=file?file.name+' · '+fmt(file.size/1024/1024)+' MB · Solo seleccionado en este dispositivo':'No se envía ni se analiza ningún archivo.';}
 if(event.target.id==='projectFiles'){
  const projectId=selectedProjectId;if(!isProjectActive(projectId))return;const files=[...event.target.files];for(const file of files){if(!isProjectActive(projectId))break;
   if(file.size>20*1024*1024){alert(file.name+' supera el límite de 20 MB.');continue}
   if(!['application/pdf','image/png','image/jpeg'].includes(file.type)){alert('Formato no admitido: '+file.name);continue}
   try{await saveFile(projectId,file)}catch{alert('No se pudo guardar '+file.name+'. Comprueba el almacenamiento del dispositivo.')}
  }event.target.value='';if(selectedProjectId===projectId&&isProjectActive(projectId))renderFiles();
 }
});
workspace.addEventListener('submit',event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
 const d=dataFor();if(!d)return;const fd=new FormData(form);
 if(form.id==='planReviewForm'){
  const sourcePlan=String(fd.get('sourcePlan')||''),selectedRooms=[...form.querySelectorAll('input[name="roomSelected"]:checked')],selectedOpenings=[...form.querySelectorAll('input[name="openingSelected"]:checked')],pending=[];
  for(const checkbox of selectedRooms){const i=checkbox.value,area=num(fd.get('roomArea_'+i)),length=num(fd.get('roomLength_'+i)),width=num(fd.get('roomWidth_'+i)),finalArea=area>0?area:(length>0&&width>0?length*width:0);if(finalArea<=0){alert('Completa la superficie de '+checkbox.closest('.plan-review-row').querySelector('strong').textContent+'.');return}const roomName=checkbox.closest('.plan-review-row').querySelector('strong').textContent;pending.push({id:uid(),name:roomName,category:'estancia',unit:'m²',length:length>0?length:0,width:width>0?width:0,height:0,quantity:1,result:finalArea,area:finalArea,sourcePlan,verifiedDimension:(length>0&&width>0?'Dimensiones extraídas: '+fmt(length)+' × '+fmt(width)+' m. ':'')+'Superficie confirmada por el usuario: '+fmt(finalArea)+' m²',reviewed:true,updatedAt:new Date().toISOString()})}
  for(const checkbox of selectedOpenings){const i=checkbox.value,row=checkbox.closest('.plan-review-row'),label=row.querySelector('strong').textContent,qty=num(fd.get('openingQty_'+i));if(qty<=0){alert('Revisa la cantidad de '+label+'.');return}const kind=/ventana/i.test(label)?'Ventanas':'Puertas';pending.push({id:uid(),name:kind+' · Recuento revisado',unit:'ud',length:1,width:1,height:0,quantity:qty,result:qty,sourcePlan,verifiedDimension:'Cantidad revisada en el plano',reviewed:true,updatedAt:new Date().toISOString()})}
  if(!pending.length){alert('Marca al menos una estancia o un hueco para guardar.');return}
  const pendingOpenings=pending.filter(x=>x.unit==='ud'&&/puertas|ventanas/i.test(x.name));const pendingMeasurements=pending.filter(x=>!pendingOpenings.includes(x));const keyOf=m=>m.elementId||[String(m.sourcePlan||'').trim().toLowerCase(),String(m.name||'').trim().toLowerCase(),String(m.unit||''),Number(m.length||0).toFixed(3),Number(m.width||0).toFixed(3),Number(m.height||0).toFixed(3),Number(m.result||0).toFixed(3)].join('|');const known=new Set(d.measurements.filter(m=>m.sourcePlan).map(keyOf));const uniqueMeasurements=pendingMeasurements.filter(m=>{const key=keyOf(m);if(known.has(key))return false;known.add(key);return true});d.measurements.push(...uniqueMeasurements);d.openings ||= [];const knownOpenings=new Set(d.openings.filter(o=>o.sourcePlan).map(o=>[String(o.sourcePlan).trim().toLowerCase(),String(o.name).trim().toLowerCase(),Number(o.quantity||0)].join('|')));const uniqueOpenings=pendingOpenings.filter(o=>{const key=[String(o.sourcePlan).trim().toLowerCase(),String(o.name).trim().toLowerCase(),Number(o.quantity||0)].join('|');if(knownOpenings.has(key))return false;knownOpenings.add(key);return true});d.openings.push(...uniqueOpenings.map(x=>({id:x.id,name:x.name,kind:/ventanas/i.test(x.name)?'Ventana':'Puerta',quantity:x.quantity,sourcePlan:x.sourcePlan,reviewed:true,createdAt:x.updatedAt})));if(persistData()){openSection('mediciones',selectedProjectId);alert(uniqueMeasurements.length+' mediciones nuevas y '+uniqueOpenings.length+' huecos nuevos guardados. '+(pendingMeasurements.length-uniqueMeasurements.length+pendingOpenings.length-uniqueOpenings.length)+' elementos repetidos omitidos.')}
  return;
 }
 if(form.id==='measurementForm'){
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={...draft,valid:undefined,updatedAt:new Date().toISOString()};
  delete m.valid;
  saveMeasurementToProject(d,m);
 }

});
function exportCsv(filename,rows){
 const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
workspace.addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action,d=dataFor();
 if(action==='legacy-trash'){projectTrash();return}
 if(action==='open-project'){openSection('resumen',button.dataset.projectId);return}
 if(action==='new-project'){openProjectCreation();return}
 if(!d)return;
 if(action==='create-zone'){
  if(currentView==='mano-obra'&&(laborDraft||labourEditingId||$('#labourForm')?.elements?.namedItem('name')?.value)&&!confirm('¿Cambiar de zona? Guarda primero el trabajo si quieres conservarlo.'))return;
  const name=prompt('Nombre de la zona (ej. Baño principal, Habitación 2)');
  if(!name)return;const z=createProjectZone(d,name);if(!z){alert('Introduce un nombre de zona válido.');return}
  if(!setProjectZone(d,z))return;
  editingMeasurementId=viewingMeasurementId=labourEditingId=null;laborDraft=labourNextDefaults=null;measurementReviewReady=false;updateRoute({measurementId:null});
  renderModule();return;
 }
 if(action==='change-measurement-zone'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;
  const name=prompt('Zona de la medición. '+projectZones(d).join(' · '),zoneFor(d,m));if(!name)return;
  const z=createProjectZone(d,name);if(!z)return;const old=m.zone;m.zone=z;
  if(!persistData()){m.zone=old;return}setProjectZone(d,z);renderModule();return;
 }
 if(action.startsWith('copy-')){copyWork(d,action.slice(5),button.dataset.id);return}
 if(action==='project-home'){openSection('resumen',selectedProjectId);return}
 if(action==='workspace-home'){backToPrevious();return}
 if(action==='workspace-tab'){openSection(button.dataset.tab||'resumen',selectedProjectId);return}
 if(action==='select-installation-labour'){
  const row=installationLabourSuggestions(d).find(x=>x.category===button.dataset.id&&(!button.dataset.zone||x.zone===button.dataset.zone));if(!row)return;
  if(row.review){alert('Revisa primero el cálculo de materiales vinculado a la medición.');return}
  const f=$('#labourForm'),hasDraft=labourEditingId||laborDraft||f?.elements?.namedItem('name')?.value||f?.elements?.namedItem('quantity')?.value;
  if(hasDraft&&!confirm('¿Cambiar el trabajo que estás introduciendo? Guarda primero si quieres conservarlo.'))return;
  if(row.existing&&!confirm('Ya tienes un trabajo de este tipo guardado. ¿Preparar otro distinto? Para modificar el existente, usa Editar en los trabajos guardados.'))return;
  labourEditingId=null;laborDraft=null;labourNotice='';
  if(activeZone(d)!==row.zone&&!setProjectZone(d,row.zone))return;
  labourNextDefaults={category:row.category,unit:row.unit,name:row.label,unitPrice:row.rate,quantity:row.quantity,measurementId:null};
  renderModule();$('#labourForm')?.scrollIntoView?.({block:'start',behavior:'smooth'});return;
 }
 if(action==='calculate-labour'||action==='send-labour-direct'||action==='save-labour-draft'){
  const f=$('#labourForm'),draft=readLabourForm(f,d,labourEditingId);if(!draft)return;
  if(action==='calculate-labour'){
   laborDraft=draft;labourNotice='';const slot=$('#labourResultSlot'),notice=$('#labourNotice');
   if(slot)slot.innerHTML=labourResultHtml(draft);if(notice){notice.hidden=true;notice.textContent=''}
   updateLabourTotal();return;
  }
  saveLabourForm(d,draft,action!=='save-labour-draft');return;
 }
 if(action==='clear-labour-draft'){laborDraft=null;labourEditingId=null;labourNotice='';renderModule();return}
 if(action==='link-budget-labour'){const item=d.budget.find(x=>x.type==='labor'&&x.id===button.dataset.id);if(!item)return;setProjectZone(d,zoneFor(d,item));openSection('mano-obra',selectedProjectId,{force:true});labourEditingId=item.id;laborDraft=null;labourNotice='';renderModule();return}
 if(action==='edit-labour'){const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(activeZone(d)!==zoneFor(d,item))setProjectZone(d,zoneFor(d,item));labourEditingId=item.id;laborDraft=null;labourNotice='';renderModule();return}
 if(action==='go-labour-budget'){openBudgetReview();return}
 if(action==='send-labour-budget'||action==='send-labour-pending'){
  const previous=d.budget;const ids=action==='send-labour-budget'?[button.dataset.id]:zoneRecords(d,previous.filter(x=>x.type==='labor'&&!labourSaleLine(d,x))).map(x=>x.id);
  const items=previous.filter(x=>x.type==='labor'&&ids.includes(x.id));
  if(!items.length)return;
  if(items.some(item=>item.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===item.measurementId))))return alert('Actualiza primero las mediciones pendientes de revisar desde el plano de origen.');
  const reviewed=items.map(x=>({...x}));if(!reviewed.every(item=>confirmLabourLink(d,item)))return;
  d.budget=previous.map(x=>({...x}));let amount=0;
  for(const id of ids){const item=d.budget.find(x=>x.id===id&&x.type==='labor');if(item){item.linkConfirmation=reviewed.find(x=>x.id===id)?.linkConfirmation||null;labourBudgetLink(d,item,true);amount+=num(item.quantity)*num(item.unitPrice)}}
  if(persistData()){labourNotice='✓ '+items.length+' trabajo(s) en presupuesto · '+fmt(amount)+' €';renderModule()}else d.budget=previous;return;
 }
 if(action==='delete-labour'){
  const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(!confirm('¿Borrar este cálculo de mano de obra?'))return;d.budget=d.budget.filter(x=>x.id!==item.id&&x.sourceId!==item.id);if(labourEditingId===item.id){labourEditingId=null;laborDraft=null}persistData();renderModule();return;
 }
 if(action==='delete-project'){
  const p=project();if(!p||!confirm('¿Eliminar definitivamente «'+p.name+'»? Se borrarán sus planos, archivos, mediciones, materiales, mano de obra, presupuesto, gastos y versiones guardadas. No se podrá recuperar.'))return;
  await permanentlyDeleteProject(p);return;
 }
 if(action==='calculate-plan-room'){
  const area=num(button.dataset.area),length=num(button.dataset.length),width=num(button.dataset.width),name=button.dataset.name||'Estancia';if(!(area>0)){alert('Esta estancia no tiene una superficie válida. Revisa el plano y confirma sus medidas primero.');return}const id='plan-'+uid();pendingPlanMeasurement={id,name,zone:inferZone(d,name)||activeZone(d)||'Varios',unit:'m²',length:length||0,width:width||0,height:0,quantity:1,result:area,sourcePlan:'Plano analizado',verifiedDimension:'Superficie detectada en plano; revisar sobre el dibujo antes de ejecutar',reviewed:false,updatedAt:new Date().toISOString()};if(activeZone(d)!==pendingPlanMeasurement.zone)setProjectZone(d,pendingPlanMeasurement.zone);openSection('materiales',selectedProjectId,{keepPending:true});openMaterialMeasurement(id);return;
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

 if(action==='voice-measurement'){startVoiceEntry('measurementForm');return}

 if(action==='measurement-labour'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert('Actualiza primero la medición desde el plano de origen.');
  if(activeZone(d)!==zoneFor(d,m))setProjectZone(d,zoneFor(d,m));openSection('mano-obra',selectedProjectId,{force:true});
  const f=$('#labourForm');labourEditingId=null;f.elements.namedItem('measurementId').value=m.id;selectLabourMeasurement(f,d,m);updateLabourTotal();return
 }
 if(action==='save-batch'||action==='project-batch'){
  const f=$('#measurementForm'),raw=f.elements.voiceText.value;
  if(f.dataset.batch!==raw)return alert('Vuelve a interpretar el texto modificado.');
  const rows=parseBatch(raw);
  if(!rows.length||rows.some(m=>!(m.result>0&&Number.isFinite(m.result))))return;
  const key=draftKey('measurement');
  const commit=p=>{
   const target=dataFor(p.id);
   target.measurements.push(...rows.map(m=>({...m,zone:entryZone(d,m)})));
   if(!persistData()){target.measurements.splice(-rows.length);return false}
   saveDraft(key,null);openSection('mediciones',p.id);renderProjects();
  };
  if(action==='project-batch')chooseProject(commit);else commit(project());
  return
 }
 if(action==='parse-measurement'){const f=$('#measurementForm');
 if(parseBatch(f.elements.voiceText.value).length){applyMeasurementSpeech();return}
 if(f.elements.voiceText.value.trim()&&f.dataset.interpreted!==f.elements.voiceText.value)applyMeasurementSpeech();measurementReviewReady=true;renderMeasurementReview();return}
 if(action==='order-site'||action==='save-local'||action==='save-measurement'||action==='send-measurement-to-materials'||action==='save-and-send-materials'){
  const form=$('#measurementForm');if(!form)return;
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={zone:entryZone(d,draft,d.measurements.find(x=>x.id===draft.id)),id:draft.id,name:draft.name,unit:draft.unit,length:draft.length,width:draft.width,height:draft.height,quantity:draft.quantity,result:draft.result,grossResult:draft.grossResult,openingArea:draft.openingArea,openings:draft.openings,directTotal:draft.directTotal,calculation:draft.calculation,updatedAt:new Date().toISOString()};
  const order=JSON.parse(form.dataset.order||'{}');
  if(order.unclear&&!confirm('Hay huecos que no se han interpretado. ¿Has revisado las medidas manualmente?'))return;
  if(order.rate&&m.unit==='m²')m.proposedRate=order.rate;
  if(action==='order-site'){
   const site=projects.find(p=>p.id===button.dataset.id);
   if(!site)return;
   const prev=selectedProjectId,key=draftKey('measurement');selectedProjectId=site.id;m.id=uid();
   if(!saveMeasurementToProject(dataFor(),m,false)){selectedProjectId=prev;return}
   saveDraft(key,null);openSection('materiales',site.id);openMaterialMeasurement(m.id);return
  }
  const send=action==='send-measurement-to-materials'||action==='save-and-send-materials';
  if(action==='save-measurement'){
   chooseProject(p=>{
    const prior=selectedProjectId,key=draftKey('measurement');selectedProjectId=p.id;
    if(!saveMeasurementToProject(dataFor(),m,false)){selectedProjectId=prior;return false}saveDraft(key,null);openSection('mediciones',p.id,{measurementId:m.id,force:true});
    renderProjects();
   });return
  }
  if(!saveMeasurementToProject(d,m))return;
  if(send){
   if(activeZone(d)&&activeZone(d)!==m.zone)setProjectZone(d,m.zone);
   openSection('materiales',selectedProjectId);
   openMaterialMeasurement(m.id);
  }else alert('Guardado en '+project().name);
  return;
 }
 if(action==='clear-measurement-draft'){resetMeasurementDraft($('#measurementForm'));return}
 if(action==='cancel-edit'){editingMeasurementId=null;renderModule();return}
 if(action==='send-saved-measurement-materials'){const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert(planReviewLabel(m));if(m.unit==='ud'&&m.elementId&&m.sourcePlan){alert('Esta pieza se mide por unidades. Usa «Pasar a presupuesto» para indicar su precio por unidad.');return;}if(activeZone(d)!==zoneFor(d,m))setProjectZone(d,zoneFor(d,m));openSection('materiales',selectedProjectId,{force:true});openMaterialMeasurement(m.id);return;}
 if(action==='view-measurement'){openSection('mediciones',selectedProjectId,{measurementId:button.dataset.id});return}
 if(action==='close-measurement-detail'){closeRouteDetail({measurementId:null});return}
 if(action==='edit-measurement'){const m=d.measurements.find(x=>x.id===button.dataset.id);if(m?.elementId&&m.sourcePlan){if(!PLANOS_ENABLED){alert('Planos estará disponible próximamente. Se conserva la medición guardada.');return}if(m.planId&&window.LQDDOpenPlanMeasurement){openSection('planos',selectedProjectId);if(!window.LQDDOpenPlanMeasurement(m.planId,m.elementId))alert('No se encuentra el plano de origen en este dispositivo. Abre o recupera el plano guardado.');}else alert('Esta medición está vinculada al plano. Modifica allí sus medidas y vuelve a enviarla a Mediciones para actualizarla sin duplicados.');return}event.preventDefault();event.stopPropagation();editingMeasurementId=button.dataset.id;viewingMeasurementId=null;updateRoute({measurementId:null});renderModule();requestAnimationFrame(()=>{$('#measurementForm')?.scrollIntoView({behavior:'smooth',block:'start'});$('#measurementForm [name="name"]')?.focus({preventScroll:true})});return}
 if(action==='delete-measurement'){
  event.preventDefault();event.stopPropagation();
  if(!confirm('¿Eliminar definitivamente esta medición? Los materiales vinculados conservarán sus datos, pero dejarán de estar asociados a ella.'))return;
  const before=structuredClone(d),id=button.dataset.id;d.measurements=d.measurements.filter(x=>x.id!==id);for(const x of [...d.materials,...d.budget])if(x.measurementId===id){x.zone=zoneFor(d,{...x,measurementId:null,zone:zoneFor(d,before.measurements.find(m=>m.id===id))});x.measurementId=null;if(x.mcConfig?.measurement===id)x.mcConfig={...x.mcConfig,measurement:'',mode:'direct',area:x.workArea};}if(!persistData()){Object.assign(d,before);return}if(editingMeasurementId===id)editingMeasurementId=null;if(viewingMeasurementId===id){viewingMeasurementId=null;updateRoute({measurementId:null})}measurementReviewReady=false;renderModule();return;
 }
 if(action==='edit-material'){
  const item=d.materials.find(x=>x.id===button.dataset.id);if(!item)return;
  const quantity=prompt('Cantidad base de '+item.name, String(item.quantity??item.calculated??0));if(quantity===null)return;
  const price=prompt('Precio por unidad (€)',String(item.unitPrice??0));if(price===null)return;
  const waste=prompt('Merma (%)',String(item.waste??0));if(waste===null)return;
  const q=num(quantity),p=num(price),w=num(waste);if(!quantity.trim()||!price.trim()||!waste.trim()||[quantity,price,waste].some(v=>!Number.isFinite(Number(v.replace(',','.'))))||q<0||p<0||w<0||w>100){alert('Revisa cantidad, precio y merma.');return}
  const oldQuantity=num(item.quantity),oldWaste=num(item.waste);item.quantity=q;item.unitPrice=p;item.waste=w;if(item.system==='masonry')item.calculated=materialsUI.purchaseQuantity(q,w,item.materialUnit);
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
  const q=num(quantity),p=num(price);if(!quantity.trim()||!Number.isFinite(Number(quantity.replace(',','.')))||!price.trim()||!Number.isFinite(Number(price.replace(',','.')))||!name.trim()||q<0||p<0){alert('Revisa el concepto, la cantidad y el precio.');return}
  Object.assign(item,{name:name.trim(),quantity:q,unitPrice:p,updatedAt:new Date().toISOString()});
  if(item.source==='labour'){const job=d.budget.find(x=>x.type==='labor'&&x.id===item.sourceId);if(job)Object.assign(job,{name:item.name,quantity:q,unitPrice:p,updatedAt:item.updatedAt});}
  if(item.materialId){const material=d.materials.find(x=>x.id===item.materialId);if(material){material.unitPrice=p;material.quantity=q;material.calculated=q*(1+Number(material.waste||0)/100)}}
  if(persistData())renderModule();return;
 }
 if(action==='delete-material'){if(!confirm('¿Borrar este material guardado de la obra?'))return;const removed=d.materials.find(x=>x.id===button.dataset.id);d.materials=d.materials.filter(x=>x.id!==button.dataset.id);if(removed)d.budget=d.budget.filter(x=>x.materialId!==removed.id);persistData();renderModule();return}
 if(action==='send-material-group-budget'){
  const groupId=button.dataset.id,items=d.materials.filter(m=>m.calculationMode==='advanced-system'&&(m.calculationGroupId||('legacy-'+m.measurementId+'-'+(m.system||m.calculationName||'materials')) )===groupId);
  if(!items.length){alert('No se han encontrado los materiales de este cálculo.');return}
  if(items.some(x=>materialNeedsReview(d,x)))return alert('Actualiza las mediciones y materiales pendientes antes de presupuestar.');
  if(d.budget.some(line=>line.source==='materials-calculation'&&line.sourceId===groupId)){openBudgetReview();return}
  const groupName=items[0].calculationName||'Cálculo de materiales';
  items.forEach(m=>d.budget.push({id:uid(),zone:zoneFor(d,m),source:'materials-calculation',sourceId:groupId,calculationGroupId:groupId,measurementId:m.measurementId||null,name:groupName+' · '+m.name,unit:materialPurchaseUnit(m),quantity:num(m.calculated??m.quantity),unitPrice:num(m.unitPrice),createdAt:new Date().toISOString()}));
  if(persistData())openBudgetReview();else d.budget=d.budget.filter(line=>!(line.source==='materials-calculation'&&line.sourceId===groupId));
  return;
 }
 if(action==='import-material-budget'){const m=d.materials.find(x=>x.id===button.dataset.id);if(!m)return;if(materialNeedsReview(d,m))return alert('Actualiza primero el material.');if(d.budget.some(x=>x.materialId===m.id)){openBudgetReview();return}const line={id:uid(),zone:zoneFor(d,m),materialId:m.id,measurementId:m.measurementId||null,name:'Suministro de '+m.name,unit:materialPurchaseUnit(m),quantity:m.calculated,unitPrice:m.unitPrice};d.budget.push(line);if(persistData())openBudgetReview();else d.budget=d.budget.filter(x=>x.id!==line.id);return}
 if(action==='remove-logo'){delete d.budgetQuote.logo;persistData();renderModule();return}
 if(action==='extra-cost'){
  const name=prompt('Concepto','Transporte')?.trim();if(!name)return;
  const price=prompt('Importe sin IVA (€)');if(!price)return;
  if(!/^\d+([.,]\d{1,2})?$/.test(price))return alert('Importe incorrecto');
  d.budget.push({id:uid(),zone:entryZone(d,{name}),name,unit:'ud',quantity:1,unitPrice:num(price)});if(persistData())renderModule();return;
 }
 if(action==='sum-budget-total'){d.budgetQuoteReady=true;issueQuote(d);if(!persistData())return;openSection('presupuestos',selectedProjectId,{quoteOpen:true});$('#budgetQuoteSheet')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(action==='close-budget-quote'){d.budgetQuoteReady=false;persistData();closeRouteDetail({quoteOpen:false});return}
 if(action==='print-budget-quote'){
  if(!d.budget.some(x=>x.type!=='labor'))return alert('Añade partidas antes de imprimir.');
  if(budgetPartGroups(d,d.budget).some(g=>g.issue)&&!confirm('Hay trabajos con una vinculación pendiente de revisar. Se imprimirán separados de su medición. ¿Continuar?'))return;
  if(budgetPartGroups(d,d.budget).some(g=>quotePartComponents(g).some(x=>!num(x.unitPrice)))&&!confirm('Hay partidas a 0 €. ¿Imprimir igualmente?'))return;
  if(budgetNeedsReview(d)&&!confirm('Hay partidas pendientes de revisión. ¿Imprimir los importes anteriores?'))return;
 document.body.classList.add('printing-quote');window.onafterprint=()=>document.body.classList.remove('printing-quote');window.print();return}
 if(action==='delete-budget-group'){
  event.preventDefault();
  const group=budgetPartGroups(d,(d.budget||[]).filter(b=>b.type!=='labor')).find(g=>g.key===button.dataset.id);
  if(!group||!confirm('¿Borrar '+group.title+' y sus '+group.items.length+' conceptos del presupuesto? Se conservarán las mediciones y los trabajos originales.'))return;
  const removed=new Set(group.items),previous=d.budget;
  d.budget=previous.filter(b=>!removed.has(b)).map(b=>b.type==='labor'&&group.items.some(x=>x.source==='labour'&&x.sourceId===b.id)&&!previous.some(x=>!removed.has(x)&&x.type!=='labor'&&x.source==='labour'&&x.sourceId===b.id)?{...b,sentToBudget:false}:b);
  if(!persistData())d.budget=previous;
  renderModule();return;
 }
 if(action==='delete-budget'){if(!confirm('¿Borrar esta partida del presupuesto?'))return;const sourceId=button.dataset.sourceId;d.budget=d.budget.filter(x=>x.id!==button.dataset.id);const labour=d.budget.find(x=>x.type==='labor'&&x.id===sourceId);if(labour)labour.sentToBudget=false;persistData();renderModule();return}
 if(action==='import-measurement'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert(planReviewLabel(m));
  if(d.budget.some(x=>x.type!=='labor'&&budgetMeasurementId(d,x)===m.id)){openBudgetReview();return}
  const line={id:uid(),zone:zoneFor(d,m),measurementId:m.id,name:m.name,unit:m.unit,quantity:m.result,unitPrice:0};d.budget.push(line);if(persistData())openBudgetReview();else d.budget=d.budget.filter(x=>x.id!==line.id);return;
 }
 if(action==='export-measurements'){exportCsv('LQDD-mediciones.csv',[['Partida','Unidad','Longitud m','Anchura m','Altura m','Repeticiones','Resultado'],...d.measurements.map(m=>[m.name,m.unit,m.length,m.width,m.height,m.quantity,m.result])]);return}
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
  const stale=!document.querySelector('script[src$="app.js?v=228.3"]')||!window.LQDDImportDrawing;
  const refresh=()=>{
   if(!stale||sessionStorage.getItem('lqdd-sw-reloaded')==='v211')return;
   if(document.querySelector('#projectWorkspace:not([hidden]),dialog[open]'))return;
   sessionStorage.setItem('lqdd-sw-reloaded','v211');
   window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange',refresh);
  const registration=await navigator.serviceWorker.register('./sw.js?v=228',{updateViaCache:'none'});
  await registration.update();
  if(registration.active?.scriptURL.endsWith('sw.js?v=228'))refresh();
 }catch(error){console.warn('No se pudo actualizar la aplicación:',error)}
});
window.LQDDAccountBridge={get client(){return cloudClient},get user(){return hasAccount()?cloudUser:null},refresh:refreshProfileIdentity,openLogin:openCloudDialog};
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
 if(action==='profile'&&hasAccount())openProfileDialog();
 else if(action==='login'&&!hasAccount())openCloudDialog();
 else if(action==='logout'&&hasAccount()){try{await signOutAccount()}catch(error){alert('No se pudo cerrar sesión. Inténtalo otra vez.')}}
});
document.addEventListener('click',event=>{if(!event.target.closest('.account-menu-wrap'))closeAccountDropdown()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeAccountDropdown()});
$('#profileSidebarButton')?.addEventListener('click',openAccountArea);
refreshProfileIdentity();
showSessionScreen();
initCloud();
window.addEventListener('online',()=>{if(cloudUser)syncCloudFromRemote().catch(error=>{cloudStatus('Error de sincronización','error');console.error('LQDD cloud retry:',error)});else if(restoreRetry&&!recoveryMode)initCloud()});



document.addEventListener('dragstart',event=>{if(event.target instanceof HTMLImageElement)event.preventDefault()});
})();

