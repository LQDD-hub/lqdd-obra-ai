/* LQDD OBRA AI — gestión local de proyectos, planos, mediciones, materiales e informes */
(() => {
'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const {esc,num,fmt,uid,cents,cents6}=globalThis.LQDDValues;
const {equalPlanMeasurements,planMeasurementFromItem,needsPlanReview,planReviewLabel,planChangeStatus,measurementResult}=globalThis.LQDDMeasurementGeometry;
const {ceramicDimensions,validCeramicDimensions,invalidSavedCeramic,materialPurchaseUnit,materialQuantityUnit,materialNeedsReview,materialGroupKey,materialGroups,aggregateShopping,supply,shoppingTotals}=globalThis.LQDDMaterialQuantities;
const {DEFAULT_ZONES,zoneKey,projectZones,inferZone,zoneFor,activeZone,zoneRecords,entryZone}=globalThis.LQDDProjectZones;
const {labourUnitPrice,parseLabourCost,dailyLabourCost,labourCostConfirmed,labourCostAmount,dailyPlanFields}=globalThis.LQDDLabourCosts;
const {INSTALL_FAMILIES,INSTALL_PRODUCTS,INSTALL_LABOUR,installationJob,installationProducts,installationLegacyBathroom,installationFamilies,installationStateProducts,installationAllowed,installationMeasurementUnit,installationJobFor,installationProductForRecord}=globalThis.LQDDInstallationCatalog;
const {budgetNeedsReview,quoteAmounts,budgetAmount,isMeasurementBudgetLine,budgetMeasurementId,removeRepeatedHeading,createBudgetGrouping}=globalThis.LQDDBudgetTotals;
const {COST_LABELS,COST_CATEGORIES,journalCategory,journalLabel,expenseAmount,journalHours,workerKey,dailyJournalEntry,existingWorkerDay,classifyBudgetCost,costPlan,costBasis,closedCostAmounts,costs,budgetPayments}=globalThis.LQDDControlCosts;
const {budgetPartGroups,budgetZoneGroups}=createBudgetGrouping({labourLinkIssue});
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
window.LQDDMarkPlanChanges=(projectId,planId,items,sourceName)=>{
 const d=dataFor(projectId);if(!d)return {count:0};const rows=new Map(items.map(item=>[item.elementId,item])),before=[];let count=0;
 for(const m of d.measurements){if(!m.elementId||!m.sourcePlan||!(m.planId===planId||(!m.planId&&m.elementId.startsWith(planId+'-'))))continue;
  const state=planChangeStatus({...m,planId},rows,sourceName||m.sourcePlan);if(state!=='current')count++;
  if(m.planSyncStatus!==state||m.planId!==planId){before.push([m,m.planSyncStatus,m.planId]);m.planSyncStatus=state;m.planId=planId}
 }
 if(before.length&&!persistData()){for(const [m,status,id] of before){if(status===undefined)delete m.planSyncStatus;else m.planSyncStatus=status;if(id===undefined)delete m.planId;else m.planId=id}return {count,error:true}}
 return {count};
};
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
const materialsUI=globalThis.LQDDMaterialCalculator.createMaterialCalculator(()=>pendingPlanMeasurement,{$,$$,INSTALL_PRODUCTS,accountKey,activeZone,aggregateShopping,cents,ceramicDimensions,chooseProject,copyWork,dataFor,draftKey,entryZone,esc,fmt,getDraft,installationAllowed,installationFamilies,installationJob,installationJobFor,installationMeasurementUnit,installationProductForRecord,installationStateProducts,invalidSavedCeramic,labourCategory,materialGroupKey,materialGroups,materialNeedsReview,materialPurchaseUnit,materialQuantityUnit,needsPlanReview,normalizeConstructionSpeech,num,openBudgetReview,openSection,parseMeasurementSpeech,persistData,project,renderProjects,reviewNotice,saveDraft,shoppingTotals,supply,uid,validCeramicDimensions,zoneFor,zoneRecords,get selectedProjectId(){return selectedProjectId},set selectedProjectId(value){selectedProjectId=value}});
function renderMaterials(){return materialsUI.render()}
function updateAdvancedSystemFields(){materialsUI.mount()}
function openMaterialMeasurement(id){$('#mc')?.mc?.load(id)}

// Las compras y los costes de obra deben valorar las mismas referencias y no duplicar el stock.
// Gestión por obra. El presupuesto usa las mismas líneas redondeadas que el documento.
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
const opsExpandedCategories=new Map();
function opsExpanded(){const id=selectedProjectId;if(!opsExpandedCategories.has(id))opsExpandedCategories.set(id,new Set());return opsExpandedCategories.get(id)}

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
function defaultBudgetQuote(){
 const today=new Date(),date=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const meta=cloudUser?.user_metadata||{};
 return {number:nextQuoteNumber(today.getFullYear()),date,validity:'15',businessName:currentProfile().company||currentProfile().fullName||currentProfile().username||'',businessTaxId:'',businessAddress:'',businessPhone:meta.phone||'',businessEmail:cloudUser?.email||'',clientName:'',clientTaxId:'',clientAddress:'',clientPhone:'',clientEmail:'',workAddress:project()?.location||'',vatRate:'21',discountRate:'0',paymentTerms:'A convenir',notes:'',};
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
  const stale=!document.querySelector('script[src$="app.js?v=230"]')||!window.LQDDImportDrawing;
  const refresh=()=>{
   if(!stale||sessionStorage.getItem('lqdd-sw-reloaded')==='v230')return;
   if(document.querySelector('#projectWorkspace:not([hidden]),dialog[open]'))return;
   sessionStorage.setItem('lqdd-sw-reloaded','v230');
   window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange',refresh);
  const registration=await navigator.serviceWorker.register('./sw.js?v=230',{updateViaCache:'none'});
  await registration.update();
  if(registration.active?.scriptURL.endsWith('sw.js?v=230'))refresh();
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

