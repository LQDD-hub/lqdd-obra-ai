/* Private immutable originals; metadata tombstones prevent resurrection. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LQDDCloudFiles=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const BUCKET='lqdd-project-files',TABLE='lqdd_project_files',MAX=20*1024*1024;
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const allowedType=s=>['application/pdf','image/jpeg','image/png'].includes(s);
const objectKey=(owner,project,id)=>{if(!validId(owner)||!validId(project)||!validId(id))throw Error('Identificador de archivo inválido');return [owner,project,id].join('/')};
function fail(error){if(error)throw error}
function check(active){if(!active())throw Error('Cuenta u obra no disponible')}
function metadata(file,owner,project){return {id:file.cloudId,user_id:owner,project_id:project,name:String(file.name||'Documento').slice(0,255),mime_type:file.type,size_bytes:file.size,created_at:file.addedAt}}
function validRemote(row,owner,project){return row?.user_id===owner&&row.project_id===project&&validId(row.id)&&row.object_key===objectKey(owner,project,row.id)&&allowedType(row.mime_type)&&Number.isInteger(row.size_bytes)&&row.size_bytes>0&&row.size_bytes<=MAX}
async function remoteRows(client,owner,project,active){
 const result=[];
 for(let offset=0;;offset+=200){
  check(active);
  const {data,error}=await client.from(TABLE).select('*').eq('user_id',owner).eq('project_id',project).order('id').range(offset,offset+199);fail(error);check(active);
  if(!Array.isArray(data)||data.some(r=>!validRemote(r,owner,project)))throw Error('Metadatos no válidos');
  result.push(...data);if(data.length<200)return result;
 }
}
async function syncProject({client,owner,project,active,readLocal,writeLocal,removeLocal,newId}){
 check(active);const bucket=client.storage.from(BUCKET),remote=await remoteRows(client,owner,project,active);
 const map=new Map(remote.map(r=>[r.id,r])),local=await readLocal();check(active);
 for(let file of local){
  check(active);
  if(file.ownerId&&file.ownerId!==owner)continue;
  if(!file.cloudId){
   if(!file.blob||!allowedType(file.type)||!(file.size>0&&file.size<=MAX))continue;
   file={...file,ownerId:owner,cloudId:newId(),cloudState:'pending'};await writeLocal(file);check(active);
  }
  const key=objectKey(owner,project,file.cloudId),r=map.get(file.cloudId);map.delete(file.cloudId);
  if(file.cloudState==='deleted'||r?.deleted_at){
   if(!r?.deleted_at){
    const row={...metadata(file,owner,project),deleted_at:new Date().toISOString(),ready:false};
    if(r){const {error}=await client.from(TABLE).update({deleted_at:row.deleted_at,ready:false}).eq('id',file.cloudId).eq('user_id',owner).eq('project_id',project);fail(error)}
    else{const {error}=await client.from(TABLE).upsert(row,{onConflict:'id',ignoreDuplicates:true});fail(error)}
   }
   check(active);
   // Apply tombstone again in case a simultaneous upload inserted the metadata.
   const {error:markError}=await client.from(TABLE).update({deleted_at:new Date().toISOString(),ready:false}).eq('id',file.cloudId).eq('user_id',owner).eq('project_id',project).is('deleted_at',null);fail(markError);
   check(active);const {error}=await bucket.remove([key]);fail(error);check(active);await removeLocal(file.id);continue;
  }
  if(r?.ready){if(file.cloudState!=='synced'||file.ownerId!==owner)await writeLocal({...file,ownerId:owner,cloudState:'synced'});continue}
  if(!file.blob)continue;
  if(!r){const {error}=await client.from(TABLE).upsert(metadata(file,owner,project),{onConflict:'id',ignoreDuplicates:true});fail(error)}
  check(active);
  const {error:uploadError}=await bucket.upload(key,file.blob,{contentType:file.type,upsert:false});
  if(uploadError){
   // A previous attempt can have uploaded the bytes but lost the response.
   if(!/409|already exists|duplicate/i.test(String(uploadError.statusCode||uploadError.status||'')+' '+String(uploadError.message||'')))throw uploadError;
   const {data,error}=await bucket.list(owner+'/'+project,{search:file.cloudId,limit:100});fail(error);
   if(!data?.some(x=>x.name===file.cloudId&&Number(x.metadata?.size)===file.size))throw uploadError;
  }
  check(active);
  const {data,error}=await client.from(TABLE).update({ready:true}).eq('id',file.cloudId).eq('user_id',owner).eq('project_id',project).is('deleted_at',null).select('id');fail(error);
  if(!data?.length)throw Error('El archivo fue eliminado antes de terminar el envío');
  check(active);await writeLocal({...file,ownerId:owner,cloudState:'synced'});
 }
 for(const r of map.values()){
  check(active);if(!r.ready||r.deleted_at)continue;
  await writeLocal({projectId:project,ownerId:owner,cloudId:r.id,cloudState:'synced',name:r.name,type:r.mime_type,size:r.size_bytes,addedAt:r.created_at,blob:null});
 }
}
async function download(client,owner,project,id,size,active){
 check(active);const {data,error}=await client.storage.from(BUCKET).download(objectKey(owner,project,id));fail(error);check(active);
 if(!data||data.size!==size)throw Error('El archivo descargado no coincide con el original');return data;
}
async function purgeProject(client,owner,project,active){
 if(!validId(owner)||!validId(project))throw Error('Ruta inválida');const bucket=client.storage.from(BUCKET),prefix=owner+'/'+project;
 for(let i=0;i<1000;i++){
  check(active);const {data,error}=await bucket.list(prefix,{limit:100,offset:0});fail(error);check(active);
  if(!Array.isArray(data))throw Error('Listado incompleto');if(!data.length)return;
  if(data.some(r=>!validId(r.name)||!r.id))throw Error('Ruta de archivo inesperada');
  const {error:removeError}=await bucket.remove(data.map(r=>prefix+'/'+r.name));fail(removeError);
 }
 throw Error('Quedan archivos pendientes de eliminar');
}
return {BUCKET,TABLE,MAX,objectKey,allowedType,validRemote,syncProject,download,purgeProject};
});
