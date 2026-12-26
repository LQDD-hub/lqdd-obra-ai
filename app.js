/* LQDD OBRA AI — gestión local de proyectos, planos, mediciones, materiales e informes */
(() => {
'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const {esc,num,fmt,uid,cents,cents6}=globalThis.LQDDValues;
const {equalPlanMeasurements,planMeasurementFromItem,needsPlanReview,planReviewLabel,planChangeStatus,measurementResult}=globalThis.LQDDMeasurementGeometry;
const {ceramicDimensions,validCeramicDimensions,invalidSavedCeramic,materialPurchaseUnit,wholePurchaseUnit,materialQuantityUnit,materialNeedsReview,materialGroupKey,materialGroups,aggregateShopping,supply,shoppingTotals}=globalThis.LQDDMaterialQuantities;
const {DEFAULT_ZONES,zoneKey,projectZones,inferZone,zoneFor,activeZone,zoneRecords,entryZone,zoneRemoval}=globalThis.LQDDProjectZones;
const {labourUnitPrice,parseLabourCost,dailyLabourCost,labourCostConfirmed,labourCostAmount,dailyPlanFields}=globalThis.LQDDLabourCosts;
const {INSTALL_FAMILIES,INSTALL_PRODUCTS,INSTALL_LABOUR,installationJob,installationProducts,installationLegacyBathroom,installationFamilies,installationStateProducts,installationAllowed,installationMeasurementUnit,installationJobFor,installationProductForRecord}=globalThis.LQDDInstallationCatalog;
const {budgetNeedsReview,quoteAmounts,budgetAmount,isMeasurementBudgetLine,budgetMeasurementId,removeRepeatedHeading,createBudgetGrouping}=globalThis.LQDDBudgetTotals;
const {COST_LABELS,COST_CATEGORIES,journalCategory,journalLabel,expenseAmount,journalHours,workerKey,dailyJournalEntry,existingWorkerDay,classifyBudgetCost,costPlan,costBasis,closedCostAmounts,costs,budgetPayments}=globalThis.LQDDControlCosts;
const {budgetPartGroups,budgetZoneGroups}=createBudgetGrouping({labourLinkIssue:(...args)=>labourLinkIssue(...args)});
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
  'mano-obra': ['Mano de obra','Rendimientos y precios de colocación'],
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
 setSidebarOpen(false);closeAccountDropdown();refreshProfileIdentity();hideSessionScreen();gateMessage();showAuthGate(message,error);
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
  const shell=$('.app-shell');shell.hidden=false;shell.inert=false;hideSessionScreen();$('#authGate').hidden=true;$('#authGate').inert=true;gateMessage();
  syncProfileLogo(owner,currentEpoch).then(()=>{if(sameAccount(owner,currentEpoch)&&!cloudReadReady)return syncCloudFromRemote()}).catch(error=>console.warn('Logotipo o sincronización pendiente',error));
  return true;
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
function readUserProfile(id=cloudUser?.id){
 if(!id)return {};
 try{const p=JSON.parse(localStorage.getItem(accountKey(PROFILE_STORAGE_KEY,id))||'{}');return p&&typeof p==='object'&&!Array.isArray(p)?p:{}}catch{return {}}
}
function validProfilePhoto(value){
 return typeof value==='string'&&value.length<=120000&&(value===''||/^https:\/\/[^\s]+$/.test(value)||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value));
}
function selectedProfilePhoto(local,meta){
 // A deliberately removed logo is an empty string, not a missing value.
 if(Object.hasOwn(local,'photoUrl')&&validProfilePhoto(local.photoUrl))return local.photoUrl;
 return validProfilePhoto(meta.avatar_url)?meta.avatar_url:'';
}
function currentProfile(){
 const local=hasAccount()?readUserProfile():{},meta=cloudUser?.user_metadata||{};
 return {fullName:meta.full_name||local.fullName||'',username:meta.username||local.username||'',company:meta.company||local.company||'',phone:meta.phone||local.phone||'',photoUrl:selectedProfilePhoto(local,meta)};
}
const LOGO_TABLE='lqdd_user_logos';
let logoTask=null;
function saveLocalLogoProfile(owner,profile){localStorage.setItem(accountKey(PROFILE_STORAGE_KEY,owner),JSON.stringify(profile))}
function syncProfileLogo(owner=cloudUser?.id,epoch=authEpoch){
 const prior=logoTask?.owner===owner&&logoTask?.epoch===epoch?logoTask.promise:Promise.resolve();
 const promise=prior.catch(()=>{}).then(async()=>{
  if(!sameAccount(owner,epoch)||!cloudClient)return false;
  let local=readUserProfile(owner),legacy=cloudUser.user_metadata?.avatar_url;
  // Migrate old binary images out of Auth metadata (which is included in access tokens).
  // Never clear a legacy image before a safe per-account cache exists.
  if(typeof legacy==='string'&&legacy.startsWith('data:image/')&&validProfilePhoto(legacy)){
   if(!Object.hasOwn(local,'photoUrl')||!validProfilePhoto(local.photoUrl)){local={...local,photoUrl:legacy,logoPending:true,logoRevision:uid()};saveLocalLogoProfile(owner,local)}
   const {data,error}=await cloudClient.auth.updateUser({data:{avatar_url:null}});if(error)throw error;
   if(!sameAccount(owner,epoch))return false;
   cloudUser=data.user||cloudUser;
   // Regenerate the token so old image bytes no longer travel in project requests.
   const refreshed=await cloudClient.auth.refreshSession();if(refreshed.error)throw refreshed.error;
   if(!sameAccount(owner,epoch))return false;
   if(refreshed.data?.user?.id===owner)cloudUser=refreshed.data.user;
  }
  const {data:remote,error}=await cloudClient.from(LOGO_TABLE).select('photo_url').eq('user_id',owner).maybeSingle();
  if(error)throw error;if(!sameAccount(owner,epoch))return false;
  local=readUserProfile(owner);
  const localValid=Object.hasOwn(local,'photoUrl')&&validProfilePhoto(local.photoUrl);
  if(localValid&&(local.logoPending||!remote)){
   const value=local.photoUrl,revision=local.logoRevision;
   const {error:writeError}=await cloudClient.from(LOGO_TABLE).upsert({user_id:owner,photo_url:value,updated_at:new Date().toISOString()},{onConflict:'user_id'});
   if(writeError)throw writeError;if(!sameAccount(owner,epoch))return false;
   const latest=readUserProfile(owner);
   if(latest.photoUrl===value&&latest.logoRevision===revision)saveLocalLogoProfile(owner,{...latest,logoPending:false});
  }else if(remote&&validProfilePhoto(remote.photo_url)){
   saveLocalLogoProfile(owner,{...local,photoUrl:remote.photo_url,logoPending:false});
  }
  refreshProfileIdentity();return true;
 });
 const task={owner,epoch,promise};logoTask=task;
 const clear=()=>{if(logoTask===task)logoTask=null};promise.then(clear,clear);
 return promise;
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
 if(hasAccount()){setSidebarOpen(false);openProfileDialog()}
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
   const owner=cloudUser?.id,epoch=authEpoch,save=$('#profileSave');save.disabled=true;
   const url=URL.createObjectURL(file);
   try{
    const img=new Image();img.src=url;await img.decode();
    if(!sameAccount(owner,epoch)||!dialog.open)return;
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
   if(!validProfilePhoto(profile.photoUrl)){$('#profileMessage').textContent='Elige una imagen JPG, PNG o WebP, o una dirección HTTPS válida.';return}
   save.disabled=true;$('#profileMessage').textContent='Guardando perfil…';
   let savedLocally=false;
   try{
    if(!sameAccount(owner,epoch))return;
    saveLocalLogoProfile(owner,{...profile,logoPending:true,logoRevision:uid()});savedLocally=true;
    refreshProfileIdentity();
    // Store the logo privately as its own record, not in the provider's avatar_url.
    await syncProfileLogo(owner,epoch);if(!sameAccount(owner,epoch))return;
    const {data,error}=await cloudClient.auth.updateUser({data:{full_name:profile.fullName,username:profile.username,company:profile.company,phone:profile.phone}});
    if(error)throw error;
    if(!sameAccount(owner,epoch))return;cloudUser=data.user||cloudUser;
    refreshProfileIdentity();$('#profileMessage').textContent='Perfil y logotipo guardados en tu cuenta.';
    if(!cloudReadReady)syncCloudFromRemote().catch(console.warn);
    setTimeout(()=>{if(dialog.open&&sameAccount(owner,epoch))dialog.close()},700);
   }catch(error){if(sameAccount(owner,epoch))$('#profileMessage').textContent=savedLocally?'Logotipo guardado en este dispositivo. Se sincronizará cuando vuelva la conexión.':'No se pudo guardar el logotipo. Comprueba el espacio disponible e inténtalo de nuevo.';}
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
 const d=dataFor(projectId);if(!d)return {count:0};const rows=new Map((items||[]).map(item=>[item.elementId,item])),before=[];let count=0;
 for(const m of d.measurements){if(!m.elementId||!m.sourcePlan||!(m.planId===planId||(!m.planId&&m.elementId.startsWith(planId+'-'))))continue;
  const state=items===null?'changed':planChangeStatus({...m,planId},rows,sourceName||m.sourcePlan);if(state!=='current')count++;
  if(m.planSyncStatus!==state||m.planId!==planId){before.push([m,m.planSyncStatus,m.planId]);m.planSyncStatus=state;m.planId=planId}
 }
 if(before.length&&!persistData()){for(const [m,status,id] of before){if(status===undefined)delete m.planSyncStatus;else m.planSyncStatus=status;if(id===undefined)delete m.planId;else m.planId=id}return {count,error:true}}
 return {count};
};
// Delete by stable plan identity, not by its editable name.
window.LQDDSyncPlanLintels=(projectId,planId,rows)=>{
 const d=dataFor(projectId);if(!d||!window.LQDDLintels)return {error:true};
 const result=window.LQDDLintels.reconcile(d,planId,rows,activeZone(d)||'Varios');
 return !result.changed||applyLinkedRemoval(d,result)?{ok:true}:{error:true};
};
window.LQDDDeletePlanMeasurements=(projectId,planId)=>{
 const d=dataFor(projectId);if(!d)return false;
 const ids=globalThis.LQDDDeletion.planMeasurementIds(d,planId);
 const linked=window.LQDDLintels?.reconcile(d,planId,[])||{next:d,changed:false,removed:[]};
 if(!ids.length&&!linked.changed)return true;
 const result=ids.length?globalThis.LQDDDeletion.cascadeRemoval(linked.next,{kind:'measurement',ids},materialsUI.genericMaterialName):{next:linked.next,measurementIds:[],groupIds:[],labourIds:[]};
 if(result.error){alert(result.error);return false}
 if(!applyLinkedRemoval(d,result))return false;
 clearRemovedRecordState(projectId,{...result,groupIds:[...result.groupIds,...linked.removed]});return true;
};
function removePlanMeasurementIds(d,id,ids){
 if(!ids.length)return true;
 const result=globalThis.LQDDDeletion.cascadeRemoval(d,{kind:'measurement',ids},materialsUI.genericMaterialName);
 if(result.error){alert(result.error);return false}
 if(!applyLinkedRemoval(d,result))return false;
 clearRemovedRecordState(id,result);return true;
}
function reconcileMissingPlanMeasurements(id){
 const d=dataFor(id);if(!d||!d.measurements.some(m=>m.planId||m.elementId&&m.sourcePlan))return;
 let plans,draft;
 try{const raw=localStorage.getItem(planStorageKey(id));if(raw===null)return;plans=JSON.parse(raw);draft=JSON.parse(localStorage.getItem('lqdd-plan-creator-draft-v1:'+id)||'null')}catch{return}
 const ids=globalThis.LQDDDeletion.orphanPlanMeasurementIds(d,plans,draft);
 if(ids.length)removePlanMeasurementIds(d,id,ids);
}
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
window.LQDDCustomElementsKey=()=>hasAccount()?accountKey('lqdd-custom-elements-v1'):null;
window.LQDDPlanCreatorProjectId=()=>isProjectActive(selectedProjectId)?selectedProjectId:null;
window.LQDDPlanCreatorProjectName=()=>project()?.name||'';
window.LQDDPlanCreatorProjectData=()=>{const p=project();return {name:p?.name||'',address:p?.location||''}};
function draftKey(section){const z=activeZone(dataFor());return 'lqdd-draft:'+selectedProjectId+':'+section+(z?'@'+encodeURIComponent(z):'')}
function saveDraft(key,value){
 try{const id=key.match(/^lqdd-draft:([^:]+):/)?.[1];if(!isProjectActive(id))return;const next=value==null?null:JSON.stringify(value);if(localStorage.getItem(key)===next)return;if(next===null)localStorage.removeItem(key);else localStorage.setItem(key,next);window.LQDDDraftChanged(id)}
 catch{console.warn('No se pudo guardar el borrador local')}
}
function getDraft(key){const id=storageProjectId(key);if(!isProjectActive(id))return null;try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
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
 return '<div class="work-context no-print"><label class="work-context-project">Obra<select id="workContext">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+(section==='planos'?'<div class="project-zone-field no-print"><div class="project-zone-bar" style="display:block"><label for="workPlanSheet">Hoja del plano<select id="workPlanSheet" disabled><option value="">Cargando hojas…</option></select></label></div></div>':zonePicker(dataFor()))+'<label class="work-context-section">Ir a<select id="workSection" aria-label="Cambiar apartado de la misma obra">'+sections.map(([id,label])=>'<option value="'+id+'" '+(section===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div>';
}
workspace.addEventListener('change',e=>{
 if(e.target.id==='workZone'){const d=dataFor();if(currentView==='mano-obra'&&(laborDraft||labourEditingId||$('#labourForm')?.elements?.namedItem('name')?.value)&&!confirm('¿Cambiar de zona? Guarda primero el trabajo si quieres conservarlo.')){e.target.value=activeZone(d);return}if(setProjectZone(d,e.target.value)){editingMeasurementId=viewingMeasurementId=labourEditingId=null;laborDraft=labourNextDefaults=null;measurementReviewReady=false;if(currentView==='obra'&&activeWorkTab==='presupuestos'){d.budgetQuoteReady=false;updateRoute({quoteOpen:false})}updateRoute({measurementId:null});renderModule()}return}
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
 const prior=d.zones,priorRemoved=d.removedZones;d.zones=[...(prior||[]),z];
 d.removedZones=(priorRemoved||[]).filter(x=>zoneKey(x)!==zoneKey(z));
 if(!persistData()){d.zones=prior;d.removedZones=priorRemoved;return null}return projectZones(d).find(x=>zoneKey(x)===zoneKey(z))||z;
}
function zonePicker(d,manage=false){
 const current=activeZone(d);
 const count=z=>d.measurements.filter(m=>zoneFor(d,m)===z).length;
 const countLabel=n=>n+' '+(n===1?'medición':'mediciones');
 const label=z=>z==='Varios'?'Sin zona asignada':z||'Todas las zonas';
 if(manage){
  const summary=label(current)+' · '+countLabel(current?count(current):d.measurements.length);
  const rows=['',...projectZones(d)].map(z=>{
   const name=label(z),selected=current===z;
   return '<div class="project-zone-option'+(selected?' is-selected':'')+'"><button type="button" class="project-zone-choice" data-action="select-zone" data-zone="'+esc(z)+'" aria-pressed="'+selected+'"><span>'+esc(name+' · '+countLabel(z?count(z):d.measurements.length))+'</span></button>'+(z?'<button type="button" class="project-zone-trash" data-action="delete-zone" data-zone="'+esc(z)+'" aria-label="Eliminar '+esc(name)+'" title="Eliminar '+esc(name)+'">🗑︎</button>':'')+'</div>';
  }).join('');
  return '<div class="project-zone-field no-print"><div class="project-zone-bar" style="display:block"><span class="project-zone-title">Estancias del proyecto</span><details id="projectZoneList" class="project-zone-dropdown"><summary><span>'+esc(summary)+'</span></summary><div class="project-zone-options">'+rows+'</div></details></div><div class="form-actions"><button type="button" class="small-button" data-action="create-zone">＋ Añadir estancia</button></div></div>';
 }
 const options=projectZones(d).map(z=>'<option value="'+esc(z)+'" '+(current===z?'selected':'')+'>'+esc(label(z))+'</option>').join('');
 return '<div class="project-zone-field no-print"><div class="project-zone-bar" style="display:block"><label for="workZone">Zona de trabajo<select id="workZone"><option value="">Todas las zonas</option>'+options+'</select></label></div>'+(!current&&activeWorkTab!=='control'?'<p class="zone-context-help">Elige una estancia para medir o calcular. Se gestionan desde el resumen del proyecto.</p>':'')+'</div>';
}
function applyLinkedRemoval(d,result){
 const before={...d},next=result.next;
 if(!next.budget.some(x=>x.type!=='labor')){next.approval=null;next.professionalSignature=null}
 if(next.zoneQuotes){next.zoneQuotes=Object.fromEntries(Object.entries(next.zoneQuotes).map(([k,q])=>next.budget.some(x=>x.type!=='labor'&&'zone:'+zoneKey(zoneFor(next,x))===k)?[k,q]:[k,{...q,approval:null,professionalSignature:null}]))}
 Object.assign(d,next);
 if(!persistData()){for(const k of Object.keys(d))if(!Object.hasOwn(before,k))delete d[k];Object.assign(d,before);return false}
 return true;
}
function reconcileDeletedLinks(d){
 const result=globalThis.LQDDDeletion.orphanBudget(d);
 if(result)applyLinkedRemoval(d,result);
}
function deleteLinkedRecords(d,target){
 const result=globalThis.LQDDDeletion.cascadeRemoval(d,target,materialsUI.genericMaterialName);
 if(result.error){alert(result.error);return false}
 const c=result.counts;if(!Object.values(c).some(Boolean))return false;
 const description=[[c.measurements,'medición(es)'],[c.materials,'referencia(s) de material'],[c.labour,'trabajo(s) de mano de obra'],[c.budget,'concepto(s) de presupuesto']].filter(x=>x[0]).map(x=>x.join(' ')).join(', ');
 if(!confirm('¿Eliminar definitivamente '+description+'? Se borrarán también sus vínculos y se actualizará la lista de compra. Los demás trabajos se conservarán.'))return false;
 if(!applyLinkedRemoval(d,result))return false;
 clearRemovedRecordState(selectedProjectId,result);
 return true;
}
function clearRemovedRecordState(id,result){
 const mids=result.measurementIds,gids=result.groupIds,jids=result.labourIds;
 if(id===selectedProjectId){
 if(mids.includes(editingMeasurementId))editingMeasurementId=null;
 if(mids.includes(viewingMeasurementId))viewingMeasurementId=null;
 if(jids.includes(labourEditingId))labourEditingId=null;
 if(mids.includes(pendingPlanMeasurement?.id))pendingPlanMeasurement=null;
 for(const draft of [laborDraft,labourNextDefaults])if(draft&&(mids.includes(draft.measurementId)||gids.includes(draft.materialGroupId))){laborDraft=labourNextDefaults=null}
 if(jids.length)laborDraft=null;
 advancedMaterialDraft=null;measurementReviewReady=false;routeUI.clear();routeScroll.clear();
 if(activeRoute)updateRoute({measurementId:viewingMeasurementId||null,quoteOpen:false});
 }
 try{const prefix='lqdd-draft:'+id+':';for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;const v=JSON.parse(localStorage.getItem(k)||'null');if(v&&(mids.includes(v.measurement)||mids.includes(v.measurementId)||gids.includes(v.calculationGroupId)||mids.includes(v.s?.measurement))){localStorage.removeItem(k);window.LQDDDraftChanged(id)}}}catch{}
}
function deleteProjectZone(d,zone){
 const result=zoneRemoval(d,zone);if(!result)return false;
 const c=result.counts,items=[c.measurements+' mediciones',c.materials+' cálculos de materiales',c.labour+' trabajos de mano de obra',c.budget+' partidas de presupuesto',...(c.openings?[c.openings+' huecos']:[]),...(c.journal?[c.journal+' registros de control']:[])];
 if(!confirm('¿Eliminar «'+(zone==='Varios'?'Sin zona asignada':zone)+'»? Se borrarán '+items.join(', ')+'. Los planos compartidos y los demás datos del proyecto se conservarán. Esta acción no se puede deshacer desde esta pantalla.'))return false;
 const before={...d};Object.assign(d,result.next);
 if(!persistData()){for(const key of Object.keys(d))if(!Object.hasOwn(before,key))delete d[key];Object.assign(d,before);return false}
 const prefix='lqdd-draft:'+selectedProjectId+':',suffix='@'+encodeURIComponent(zone);
 try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(prefix)&&k.endsWith(suffix))localStorage.removeItem(k)}window.LQDDDraftChanged(selectedProjectId)}catch{}
 routeUI.clear();routeScroll.clear();pendingPlanMeasurement=advancedMaterialDraft=laborDraft=labourNextDefaults=null;editingMeasurementId=viewingMeasurementId=labourEditingId=null;measurementReviewReady=false;
 updateRoute({measurementId:null});renderModule();return true;
}
function project(){return isProjectActive(selectedProjectId)?projects.find(p=>p.id===selectedProjectId)||null:null}
function showDashboard(){
  workspace.hidden=true;dashboardParts.forEach(el=>el.hidden=false);
  content.classList.remove('project-detail-mode');
}
function setHeader(view){
  const item=MODULES[view]||MODULES.inicio;crumb.textContent=view==='obra'&&activeWorkTab!=='resumen'?({control:'Control de obra',planos:'Planos',mediciones:'Mediciones',materiales:'Materiales',presupuestos:'Presupuestos'}[activeWorkTab]||item[0]):item[0];pageTitle.textContent=item[1];
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  setSidebarOpen(false);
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
 if(!options.fromBack&&sameRoute(prior,target)&&!options.force){setSidebarOpen(false);return;}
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
 if(sidebar.classList.contains('open')){setSidebarOpen(false);if(activeRoute)writeRoute(activeRoute);return}
 setSidebarOpen(false);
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
    setSidebarOpen(false);
    event.preventDefault();
  }
});
const mobileSidebar=window.matchMedia('(max-width:650px)');
function setSidebarOpen(open){
 const mobile=mobileSidebar.matches,wasOpen=sidebar.classList.contains('open'),active=!!open&&mobile;
 sidebar.classList.toggle('open',active);
 sidebar.inert=mobile&&!active;
 if(mobile)sidebar.setAttribute('aria-hidden',String(!active));else sidebar.removeAttribute('aria-hidden');
 const button=$('#menuButton'),backdrop=$('#sidebarBackdrop'),main=$('.main');
 if(backdrop)backdrop.hidden=!active;
 if(main)main.inert=active;
 document.body.classList.toggle('lqdd-menu-open',active);
 button?.setAttribute('aria-expanded',String(active));
 button?.setAttribute('aria-label',active?'Cerrar menú':'Abrir menú');
 if(active&&!wasOpen)$('#sidebarClose')?.focus({preventScroll:true});
 if(!active&&wasOpen&&mobile)button?.focus({preventScroll:true});
}
mobileSidebar.addEventListener?.('change',()=>setSidebarOpen(false));
function dismissSidebarOutside(event){
 if(!sidebar.classList.contains('open')||sidebar.contains(event.target)||$('#menuButton')?.contains(event.target))return;
 // First tap dismisses the drawer only, never activates the underlying control.
 event.preventDefault();
 event.stopImmediatePropagation();
 setSidebarOpen(false);
}
// Capture before target handlers and delegated navigation can activate the underlying page.
document.addEventListener('click',dismissSidebarOutside,true);
$('#menuButton')?.addEventListener('click',()=>{closeAccountDropdown();setSidebarOpen(!sidebar.classList.contains('open'))});
$('#sidebarClose')?.addEventListener('click',()=>setSidebarOpen(false));
$('#sidebarBackdrop')?.addEventListener('click',()=>setSidebarOpen(false));
setSidebarOpen(false);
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
  return '<div class="project-context project-context-compact"><label for="activeProject">Obra activa</label><select id="activeProject">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedProjectId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>'+(currentView==='obra'?zonePicker(dataFor(),activeWorkTab==='resumen'):'')+'</div>';
}
function moduleTabs(){
 return '<nav class="module-tabs" aria-label="Apartados del proyecto">'+[['mediciones','Mediciones'],['materiales','Materiales'],['presupuestos','Presupuesto'],['planos','Planos']].filter(([id])=>PLANOS_ENABLED||id!=='planos').map(([id,label])=>'<button type="button" data-view="'+id+'" class="'+(currentView===id?'active':'')+'">'+label+'</button>').join('')+'</nav>';
}
function showProjectSection(view,id){return WORK_TABS.has(view)?openSection(view,id):showView(view,{projectId:id})}
function renderModule(){
  if(!hasAccount()){showAuthGate();return}
  if(project())window.LQDDPlanCheckpoint?.();
  if(!project()){if(currentView!=='proyectos')showView('proyectos',{replace:true,force:true});else renderAllProjects();return}
  reconcileMissingPlanMeasurements(selectedProjectId);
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
 const d=dataFor(),zone=activeZone(d),measurements=zoneRecords(d,d.measurements),materials=zoneRecords(d,d.materials),budget=zoneRecords(d,d.budget.filter(x=>x.type!=='labor')),total=budget.reduce((s,x)=>s+num(x.quantity)*num(x.unitPrice),0);
 const cards=[['mediciones','↔','Mediciones','Medir y dictar dimensiones'],['materiales','▤','Calculadora de materiales','Ladrillo, Pladur, cemento y más'],['mano-obra','€/h','Mano de obra','Tarifas y rendimientos'],['presupuestos','€','Presupuestos','Partidas y costes de la obra'],['control','▥','Control de obra','Gastos, jornadas, cobros y fotos'],['planos','▧','Planos','Consultar planos y estancias']];
 if(activeWorkTab==='resumen')return '<section class="work-home"><div class="work-home-heading"><h2>¿Qué necesitas hacer?</h2></div><div class="work-shortcut-grid">'+cards.map(([id,icon,label,desc])=>id==='planos'&&!PLANOS_ENABLED?'<a class="work-shortcut plan-preview-link" href="vista-3d.html"><span class="work-shortcut-icon">▧</span><strong>Planos</strong><small>Próximamente</small><b>Probar vista 3D →</b></a>':'<button type="button" class="work-shortcut" data-action="workspace-tab" data-tab="'+id+'"><span class="work-shortcut-icon">'+icon+'</span><strong>'+label+'</strong><small>'+desc+'</small><b>Abrir →</b></button>').join('')+'</div><section class="work-overview"><h3>Resumen · '+esc(zone==='Varios'?'Sin zona asignada':zone||'Todas las zonas')+'</h3><div class="work-overview-stats"><div><strong>'+measurements.length+'</strong><span>Mediciones</span></div><div><strong>'+new Set(materials.map(materialGroupKey)).size+'</strong><span>Cálculos de materiales</span></div><div><strong>'+budget.length+'</strong><span>Partidas de presupuesto</span></div><div><strong>'+fmt(total)+' €</strong><span>Total de presupuesto</span></div></div></section><div class="project-summary-actions no-print"><button type="button" class="small-button danger-button" data-action="delete-project">Eliminar proyecto</button></div></section>';
 if(activeWorkTab==='control')reconcileDeletedLinks(d);
 const body=activeWorkTab==='control'?renderControl(d):activeWorkTab==='planos'?renderPlans():activeWorkTab==='mediciones'?renderMeasurements():activeWorkTab==='materiales'?renderMaterials():renderBudget();
 return body;
}
// Catálogo genérico: precios de compra estimados sin IVA (23/12/2026), no tarifas de proveedor.
// Secciones, diámetros y protecciones los elige el profesional; no se dimensiona la instalación.
const labourController=globalThis.LQDDLabourController.createLabourController({$,INSTALL_LABOUR,activeZone,dailyLabourCost,dailyPlanFields,dataFor,deleteLinkedRecords,entryZone,esc,fmt,installationProductForRecord,labourCostAmount,materialNeedsReview,needsPlanReview,num,openBudgetReview,openSection,parseLabourCost,persistData,renderModule,setProjectZone,uid,zoneFor,zoneRecords,get laborDraft(){return laborDraft},set laborDraft(value){laborDraft=value},get labourEditingId(){return labourEditingId},set labourEditingId(value){labourEditingId=value},get labourNextDefaults(){return labourNextDefaults},set labourNextDefaults(value){labourNextDefaults=value},get labourNotice(){return labourNotice},set labourNotice(value){labourNotice=value},get selectedProjectId(){return selectedProjectId}});
const {installationTask,installationLabourSuggestions,installationLabourCards,LABOUR_CATEGORIES,LABOUR_RATES,labourOptions,readLabourForm,labourSaleLine,labourMeasurementState,labourOption,labourMeasurementOptions,selectLabourMeasurement,updateLabourMeasurementStatus,sameLabourDescription,labourBudgetLink,storeLabourJob,saveLabourForm,labourResultHtml,renderLabourArea,explicitLabourCategory,labourCategory,labourCategoryLabel,labourLinkIssue,confirmLabourLink,speechMeasurementMatch,clearLabourPreview,updateLabourTotal}=labourController;
const measurementsController=globalThis.LQDDMeasurementsController.createMeasurementsController({$,PLANOS_ENABLED,activeZone,cents,chooseProject,closeRouteDetail,dataFor,deleteLinkedRecords,draftKey,entryZone,esc,exportCsv,fmt,getDraft,measurementResult,needsPlanReview,num,openMaterialMeasurement,openSection,persistData,planReviewLabel,project,projectZones,renderModule,renderProjects,reviewNotice,saveDraft,setProjectZone,uid,updateLiveTotal,updateMaterialLinkedTotal,updateRoute,zoneFor,zoneRecords,get activeRoute(){return activeRoute},get activeWorkTab(){return activeWorkTab},get currentView(){return currentView},get editingMeasurementId(){return editingMeasurementId},set editingMeasurementId(value){editingMeasurementId=value},get viewingMeasurementId(){return viewingMeasurementId},set viewingMeasurementId(value){viewingMeasurementId=value},get measurementReviewReady(){return measurementReviewReady},set measurementReviewReady(value){measurementReviewReady=value},get projects(){return projects},get selectedProjectId(){return selectedProjectId},set selectedProjectId(value){selectedProjectId=value},get activeVoiceRecognition(){return activeVoiceRecognition},set activeVoiceRecognition(value){activeVoiceRecognition=value},get activeVoiceFormId(){return activeVoiceFormId},set activeVoiceFormId(value){activeVoiceFormId=value},get voiceFinalText(){return voiceFinalText},set voiceFinalText(value){voiceFinalText=value},get materialsUI(){return materialsUI}});
const {storeMeasurement,restoreMeasurement,parseBatch,reviewBatch,renderMeasurements,measurementParser,parseSpanishConstructionNumber,normalizeConstructionSpeech,formatMeasurementTranscript,voiceDimension,estimateMasonryMaterials,parseMeasurementSpeech,renderVoiceMaterialEstimate,measurementDimensions,spokenWorkName,workOrder,applyMeasurementSpeech,updateMeasurementTotal,readMeasurementDraft,measurementCalculation,renderMeasurementReview,updateMeasurementLinks,saveMeasurementToProject,parseQuickEntry,measurementVoiceClosed,startVoiceEntry,resetMeasurementDraft,applyQuickEntry}=measurementsController;
const materialsUI=globalThis.LQDDMaterialCalculator.createMaterialCalculator(()=>pendingPlanMeasurement,{$,$$,INSTALL_PRODUCTS,accountKey,activeZone,aggregateShopping,cents,ceramicDimensions,chooseProject,copyWork,dataFor,deleteLinkedRecords,draftKey,entryZone,esc,fmt,getDraft,installationAllowed,installationFamilies,installationJob,installationJobFor,installationMeasurementUnit,installationProductForRecord,installationStateProducts,invalidSavedCeramic,labourCategory,materialGroupKey,materialGroups,materialNeedsReview,materialPurchaseUnit,wholePurchaseUnit,materialQuantityUnit,needsPlanReview,normalizeConstructionSpeech,num,openBudgetReview,openLabourFromMaterials:labourController.openFromMaterials,openSection,parseMeasurementSpeech,persistData,project,renderProjects,reviewNotice,saveDraft,shoppingTotals,supply,uid,validCeramicDimensions,zoneFor,zoneRecords,get selectedProjectId(){return selectedProjectId},set selectedProjectId(value){selectedProjectId=value}});
function renderMaterials(){return materialsUI.render()}
function updateAdvancedSystemFields(){materialsUI.mount()}
function openMaterialMeasurement(id){$('#mc')?.mc?.load(id)}

// Las compras y los costes de obra deben valorar las mismas referencias y no duplicar el stock.
// Gestión por obra. El presupuesto usa las mismas líneas redondeadas que el documento.
// Cada estancia emite su propio documento sin reutilizar números ni firmas de la obra completa.
function quoteScope(d,zone=activeZone(d)){
 if(!d||!zone||d.scopeZone)return d;
 const key='zone:'+zoneKey(zone),view=Object.create(d),state=()=>d.zoneQuotes?.[key],ensure=()=>{d.zoneQuotes??={};return d.zoneQuotes[key]??={}};
 Object.defineProperties(view,{scopeZone:{value:zone},scopeSource:{value:d},budget:{value:d.budget.filter(x=>zoneFor(d,x)===zone)},journal:{value:(d.journal||[]).filter(x=>x.zone&&zoneKey(x.zone)===zoneKey(zone))}});
 for(const field of ['budgetQuote','approval','professionalSignature'])Object.defineProperty(view,field,{get:()=>state()?.[field],set:v=>{ensure()[field]=v},configurable:true});
 return view;
}
function currentQuoteScope(d){return currentView==='obra'&&activeWorkTab==='presupuestos'?quoteScope(d):d}
function nextQuoteNumber(year){
 const prefix=year+'-';
 const numbers=Object.values(projectData).flatMap(d=>[d.budgetQuote,...Object.values(d.zoneQuotes||{}).map(r=>r.budgetQuote)]).map(q=>{
  const n=String(q?.number||'').replace(/^LQDD-(?=\d{4}-\d+$)/,'');
  return n.startsWith(prefix)&&/^\d{5,}$/.test(n.slice(prefix.length))?num(n.slice(prefix.length)):0
 });
 const last=Math.max(num(localStorage.getItem(accountKey(prefix+'sequence'))),num(localStorage.getItem(accountKey('LQDD-'+prefix+'sequence'))),...numbers);
 return prefix+String(last+1).padStart(5,'0')
}
function issueQuote(d){
 if(d.budgetQuote)return;
 const fresh=defaultBudgetQuote(),prior=d.scopeSource?.budgetQuote;d.budgetQuote=prior?{...prior,number:fresh.number,date:fresh.date}:fresh;
 const n=d.budgetQuote.number;
 try{localStorage.setItem(accountKey(n.slice(0,5)+'sequence'),String(Number(n.slice(5))))}catch{}
}
function stamp(d){
 const parts=[project()?.name,d.budgetQuote,d.budget.filter(x=>x.type!=='labor').map(x=>[x.name,x.unit,x.quantity,x.unitPrice])];
 if(d.scopeZone)parts.push(d.scopeZone);
 return JSON.stringify(parts)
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
 return `<section class="quote-final-actions no-print" id="quoteFinalActions"><h3>Firmas y envío</h3>
 <div class="quote-sign-actions"><button type="button" class="small-button" data-ops="sign-professional">Firma profesional <small>${signature(d,'professional')?'Firmado':'Pendiente'}</small></button><button type="button" class="small-button" data-ops="sign">Firma cliente <small>${signature(d)?'Firmado':'Pendiente'}</small></button></div>
 <label class="quote-status-label">Estado<select id="opsState">${['Borrador','Enviado','Aceptado','Rechazado','Cobrado'].map(s=>'<option '+(s===status?'selected':'')+'>'+s+'</option>').join('')}</select></label>
 <p class="field-help">Guarda el PDF firmado antes de modificar el documento; los cambios invalidan las firmas.</p>
 <button type="button" class="small-button" data-ops="share">Compartir resumen</button>
 <button type="button" class="primary-button quote-print-final" data-action="print-budget-quote">Imprimir / Guardar PDF</button></section>`
}
function approve(d,state,ink){
 d=currentQuoteScope(d);if(!d?.budgetQuote)return;
 if(state!=='Borrador'&&budgetNeedsReview(d))return alert('Revisa las partidas y cálculos pendientes antes de cambiar el estado.');
 if(state!=='Borrador'&&!d.budget.some(x=>x.type!=='labor'))return alert('Añade partidas antes de cambiar el estado.');
 const old=d.approval,keep=validStatus(d)!=='Borrador'&&['Aceptado','Cobrado'].includes(state);
 d.approval={state,version:state==='Borrador'?'':stamp(d),ink:ink||(keep?old.ink:''),date:ink?new Date().toLocaleDateString('es-ES'):old?.date};
 if(!persistData())d.approval=old;
 renderModule()
}
function signQuote(d,role='client'){
 d=currentQuoteScope(d);if(!d?.budgetQuote)return;const source=d.scopeSource||d;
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
 save.onclick=()=>{if(!dirty||dataFor()!==source||(d.scopeZone&&activeZone(source)!==d.scopeZone)||(professional?professionalStamp(currentQuoteScope(source)):stamp(currentQuoteScope(source)))!==version)return alert('Revisa el documento y firma antes de guardar.');if(professional){if(!saveProfessionalSignature(d,version,c.toDataURL()))return}else approve(d,'Aceptado',c.toDataURL());dialog.close()}
}
const controlController=globalThis.LQDDControlController.createControlController({$,activeZone,zoneKey,currentQuoteScope,COST_CATEGORIES,COST_LABELS,approve,budgetAmount,budgetNeedsReview,cents,classifyBudgetCost,closedCostAmounts,costs,currentProfile,dailyJournalEntry,dailyLabourCost,dailyPlanFields,dataFor,esc,existingWorkerDay,expenseAmount,fmt,historyDialog,isProjectActive,journalCategory,journalHours,journalLabel,labourCostAmount,materialNeedsReview,parseLabourCost,persistData,project,quoteAmounts,renderModule,sameAccount,signQuote,uid,validStatus,workerKey,workspace,get authEpoch(){return authEpoch},get cloudUser(){return cloudUser},get projectData(){return projectData},get projects(){return projects},get selectedProjectId(){return selectedProjectId}});
const {todayLocal,opsExpandedCategories,opsExpanded,closeCostSelection,readClosingAmounts,closeCostField,closeCostsDialog,receiptFields,readReceipt,receiptHasData,receiptDetails,expenseReceiptDialog,expenseReportRange,buildExpenseReport,expenseReportDialog,renderExpense,renderCategoryEntries,renderControl,smallPhoto}=controlController;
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
const budgetController=globalThis.LQDDBudgetController.createBudgetController({$,quoteScope,activeZone,budgetAmount,budgetMeasurementId,budgetNeedsReview,budgetPartGroups,budgetPayments,budgetZoneGroups,cents,closeRouteDetail,currentProfile,dataFor,deleteLinkedRecords,reconcileDeletedLinks,entryZone,esc,expenseAmount,fmt,isMeasurementBudgetLine,issueQuote,materialGroupKey,materialsUI,needsPlanReview,nextQuoteNumber,num,openBudgetReview,openSection,persistData,planReviewLabel,project,quoteActions,quoteAmounts,removeRepeatedHeading,renderModule,reviewNotice,sameLabourDescription,signature,uid,validStatus,zoneFor,zoneKey,get cloudUser(){return cloudUser},get selectedProjectId(){return selectedProjectId}});
const {defaultBudgetQuote,budgetWorkTitle,zoneBudgetComponent,quoteZoneComponents,budgetComponentName,quotePartComponents,budgetPaymentsHtml,renderProfessionalBudgetQuote,renderBudget}=budgetController;
let activeVoiceRecognition=null;
let activeVoiceFormId=null;
let voiceFinalText='';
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
async function deleteFile(id,projectId=selectedProjectId){
 if(!isProjectActive(projectId))return false;const owner=cloudUser.id,epoch=authEpoch,active=()=>sameAccount(owner,epoch)&&isProjectActive(projectId);
 const task=fileSyncTasks.get(owner+'/'+projectId);if(task)try{await task}catch{}
 if(!active())return false;const file=(await localFileRows(projectId,owner)).find(f=>f.id===Number(id));if(!file)return false;
 if(file.cloudId)await putFileRow({...file,ownerId:owner,cloudState:'deleted',blob:null},active);else await removeLocalFile(file.id,active);
 const d=dataFor(projectId);let removed=false;if(file.cloudId&&d?.planTextAnalyses?.[file.cloudId]){delete d.planTextAnalyses[file.cloudId];removed=true}
 if(d?.planReviews)for(const key of Object.keys(d.planReviews)){try{if(['cloud:'+file.cloudId,'local:'+file.id].includes(JSON.parse(key)[0])){delete d.planReviews[key];removed=true}}catch{}}if(removed)persistData();
 scheduleCloudSync();return true;
}
let activePlanViewer=null;
const plansController=globalThis.LQDDPlansController.createPlansController({$,activeZone,dataFor,deleteFile,ensureFileBlob,esc,fmt,getFiles,inferZone,isProjectActive,num,openDb,openMaterialMeasurement,openSection,persistData,sameAccount,saveFile,setProjectZone,uid,get activePlanViewer(){return activePlanViewer},set activePlanViewer(value){activePlanViewer=value},get selectedProjectId(){return selectedProjectId},get pendingPlanMeasurement(){return pendingPlanMeasurement},set pendingPlanMeasurement(value){pendingPlanMeasurement=value},get projectData(){return projectData},get cloudUser(){return cloudUser},get authEpoch(){return authEpoch}});
const {renderPlans,classifyPlanText,renderPlanAnalysis,saveFileAnalysis,extractDimensionCandidates,loadPdfJs,loadOcr,createSpanishOcrWorker,enrichPlanLabels,preparePdfPlan,recordPlanScan,analyzePlanFile,closePlanViewer,openPlanViewer,renderPlanViewerPage,renderFiles}=plansController;
budgetController.bind(workspace);
plansController.bindViewer(workspace);
workspace.addEventListener('input',event=>{const pf=event.target.closest('#planReviewForm');if(pf&&['length','width','height','quantity','unit'].includes(event.target.name)){const unit=pf.elements.namedItem('unit').value,l=num(pf.elements.namedItem('length').value),w=num(pf.elements.namedItem('width').value),h=num(pf.elements.namedItem('height').value),q=num(pf.elements.namedItem('quantity').value)||1,valid=l>0&&((unit==='ml'||unit==='ud')||(unit==='m²'&&w>0)||(unit==='m³'&&w>0&&h>0));const out=$('#planReviewTotal');if(out)out.textContent=valid?'Resultado revisado: '+fmt(measurementResult(unit,l,w,h,q))+' '+unit:'Completa las dimensiones necesarias.'}const mf=event.target.closest('#measurementForm');if(mf)storeMeasurement(mf);if(mf&&event.target.name!=='voiceText'){updateMeasurementTotal();if(measurementReviewReady)renderMeasurementReview();}const form=event.target.closest('#materialForm');if(form&&['quantity','unitPrice','waste','consumption'].includes(event.target.name))updateMaterialLinkedTotal();const other=event.target.closest('#budgetForm');if(other&&['quantity','unitPrice'].includes(event.target.name))updateLiveTotal(other.id);const lf=event.target.closest('#labourForm');if(lf){clearLabourPreview();updateLabourTotal()}});
measurementsController.bindKeyboard(workspace);
workspace.addEventListener('change',async event=>{labourController.onFormChange(event);
 if(event.target.id==='demoPlanFile'){const file=event.target.files?.[0];const label=$('#demoPlanName');if(label)label.textContent=file?file.name+' · '+fmt(file.size/1024/1024)+' MB · Solo seleccionado en este dispositivo':'No se envía ni se analiza ningún archivo.';}
 await plansController.onFileChange(event);
});
workspace.addEventListener('submit',event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
 const d=dataFor();if(!d)return;const fd=new FormData(form);
 if(form.id==='planReviewForm'){plansController.submitPlanReview(form,d,fd,event.submitter?.value==='send');return}
 measurementsController.submitMeasurement(form,d);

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
 if(action==='select-zone'){
  if(currentView!=='obra'||activeWorkTab!=='resumen')return;
  const z=button.dataset.zone;if(typeof z!=='string'||z&&!projectZones(d).includes(z))return;
  if(z!==activeZone(d)&&!setProjectZone(d,z))return;
  editingMeasurementId=viewingMeasurementId=labourEditingId=null;laborDraft=labourNextDefaults=null;measurementReviewReady=false;updateRoute({measurementId:null});
  renderModule();return;
 }
 if(action==='delete-zone'){
  if(currentView==='obra'&&activeWorkTab==='resumen'&&button.dataset.zone&&projectZones(d).includes(button.dataset.zone)){
   const wasOpen=$('#projectZoneList')?.open;
   if(deleteProjectZone(d,button.dataset.zone)&&wasOpen){const list=$('#projectZoneList');if(list)list.open=true}
  }
  return;
 }
 if(action==='create-zone'){
  if(currentView!=='obra'||activeWorkTab!=='resumen')return;
  const name=prompt('Nombre de la estancia (ej. Baño principal, Habitación 2)');
  if(!name)return;const z=createProjectZone(d,name);if(!z){alert('Introduce un nombre de zona válido.');return}
  if(!setProjectZone(d,z))return;
  editingMeasurementId=viewingMeasurementId=labourEditingId=null;laborDraft=labourNextDefaults=null;measurementReviewReady=false;updateRoute({measurementId:null});
  renderModule();return;
 }
 if(measurementsController.handles(action)){measurementsController.handleAction(action,button,d,event);return}
 if(action.startsWith('copy-')){copyWork(d,action.slice(5),button.dataset.id);return}
 if(action==='project-home'){openSection('resumen',selectedProjectId);return}
 if(action==='workspace-home'){backToPrevious();return}
 if(action==='workspace-tab'){openSection(button.dataset.tab||'resumen',selectedProjectId);return}
 if(labourController.handles(action)){labourController.handleAction(action,button,d);return}
 if(action==='delete-project'){
  const p=project();if(!p||!confirm('¿Eliminar definitivamente «'+p.name+'»? Se borrarán sus planos, archivos, mediciones, materiales, mano de obra, presupuesto, gastos y versiones guardadas. No se podrá recuperar.'))return;
  await permanentlyDeleteProject(p);return;
 }
 if(plansController.handles(action)){plansController.handleAction(action,button,d);return}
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
 if(action==='delete-material-group'){if(deleteLinkedRecords(d,{kind:'material-group',id:button.dataset.id}))renderModule();return}
 if(budgetController.handles(action)){budgetController.handleAction(action,button,d,event);return}
 if(action==='delete-material'){if(deleteLinkedRecords(d,{kind:'material',id:button.dataset.id}))renderModule();return}
 if(action==='send-material-group-budget'){
  const groupId=button.dataset.id,items=d.materials.filter(m=>m.calculationMode==='advanced-system'&&(m.calculationGroupId||('legacy-'+m.measurementId+'-'+(m.system||m.calculationName||'materials')) )===groupId);
  if(!items.length){alert('No se han encontrado los materiales de este cálculo.');return}
  if(items.some(x=>materialNeedsReview(d,x)))return alert('Actualiza las mediciones y materiales pendientes antes de presupuestar.');
  if(d.budget.some(line=>line.source==='materials-calculation'&&line.sourceId===groupId)){openBudgetReview();return}
  const groupName=items[0].calculationName||'Cálculo de materiales';
  items.forEach(m=>d.budget.push({id:uid(),zone:zoneFor(d,m),source:'materials-calculation',sourceId:groupId,calculationGroupId:groupId,materialId:m.id,measurementId:m.measurementId||null,name:groupName+' · '+m.name,unit:materialPurchaseUnit(m),quantity:num(m.calculated??m.quantity),unitPrice:num(m.unitPrice),createdAt:new Date().toISOString()}));
  if(persistData())openBudgetReview();else d.budget=d.budget.filter(line=>!(line.source==='materials-calculation'&&line.sourceId===groupId));
  return;
 }
 if(action==='import-material-budget'){const m=d.materials.find(x=>x.id===button.dataset.id);if(!m)return;if(materialNeedsReview(d,m))return alert('Actualiza primero el material.');if(d.budget.some(x=>x.materialId===m.id)){openBudgetReview();return}const line={id:uid(),zone:zoneFor(d,m),materialId:m.id,measurementId:m.measurementId||null,name:'Suministro de '+m.name,unit:materialPurchaseUnit(m),quantity:m.calculated,unitPrice:m.unitPrice};d.budget.push(line);if(persistData())openBudgetReview();else d.budget=d.budget.filter(x=>x.id!==line.id);return}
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
  const stale=!document.querySelector('script[src$="app.js?v=276"]')||!window.LQDDImportDrawing;
  const refresh=()=>{
   if(!stale||sessionStorage.getItem('lqdd-sw-reloaded')==='v287')return;
   if(document.querySelector('#projectWorkspace:not([hidden]),dialog[open]'))return;
   sessionStorage.setItem('lqdd-sw-reloaded','v287');
   window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange',refresh);
  const registration=await navigator.serviceWorker.register('./sw.js?v=287',{updateViaCache:'none'});
  await registration.update();
  if(registration.active?.scriptURL.endsWith('sw.js?v=287'))refresh();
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
window.addEventListener('online',()=>{if(hasAccount()){const owner=cloudUser.id,epoch=authEpoch;syncProfileLogo(owner,epoch).catch(console.warn).then(()=>{if(sameAccount(owner,epoch))return syncCloudFromRemote()}).catch(error=>{cloudStatus('Error de sincronización','error');console.error('LQDD cloud retry:',error)})}else if(restoreRetry&&!recoveryMode)initCloud()});



document.addEventListener('dragstart',event=>{if(event.target instanceof HTMLImageElement)event.preventDefault()});
})();

