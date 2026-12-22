const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../src/services/cloud-files.js');
const owner='owner-a',project='obra-a',id='doc-a',key=owner+'/'+project+'/'+id,blob=new Blob(['abc'],{type:'application/pdf'});
function fake(){
 const rows=new Map(),objects=new Map(),events=[];let active=true;
 const bucket={upload:async(k,b)=>{events.push('upload');if(objects.has(k))return {error:{statusCode:409,message:'duplicate'}};objects.set(k,b);return{error:null}},remove:async(keys)=>{for(const k of keys)objects.delete(k);return{error:null}},download:async(k)=>({data:objects.get(k),error:null}),list:async(prefix)=>({data:[...objects].filter(([k])=>k.startsWith(prefix+'/')).map(([k,b])=>({name:k.split('/').pop(),id:k,metadata:{size:b.size}})),error:null})};
 const client={storage:{from(name){assert.equal(name,api.BUCKET);return bucket}},from(table){assert.equal(table,api.TABLE);let op='read',patch,eq={},missingDeleted=false;const chain={select(){return this},eq(k,v){eq[k]=v;return this},order(){return this},range(){return this},is(k,v){if(k==='deleted_at')missingDeleted=true;return this},upsert(row){if(!rows.has(row.id))rows.set(row.id,{ready:false,deleted_at:null,...row,object_key:[row.user_id,row.project_id,row.id].join('/')});return Promise.resolve({error:null})},update(row){op='update';patch=row;return this},then(resolve){const data=[...rows.values()].filter(r=>Object.entries(eq).every(([k,v])=>r[k]===v)&&(!missingDeleted||r.deleted_at==null));if(op==='update'){for(const r of data)Object.assign(r,patch)}return Promise.resolve({data,error:null}).then(resolve)}};return chain}};
 const local=[];let seq=0;const args={client,owner,project,active:()=>active,readLocal:async()=>structuredClone(local),writeLocal:async row=>{const i=local.findIndex(r=>r.id===row.id&&row.id!=null);if(i<0)local.push({...row,id:++seq});else local[i]=row},removeLocal:async id=>{const i=local.findIndex(r=>r.id===id);if(i>=0)local.splice(i,1)},newId:()=>id};
 return {args,rows,objects,events,local,client,stop:()=>active=false};
}
test('Cloud files: upload once, recover metadata on another device, download privately and tombstone deletion',async()=>{
 const f=fake();f.local.push({id:9,projectId:project,ownerId:owner,cloudId:id,cloudState:'pending',name:'Plano.pdf',type:'application/pdf',size:3,addedAt:'2026-12-22T00:00:00Z',blob});
 await api.syncProject(f.args);assert.equal(f.local[0].cloudState,'synced');assert.equal(f.rows.get(id).ready,true);assert.equal(f.objects.get(key).size,3);
 await api.syncProject(f.args);assert.equal(f.events.length,1);
 f.local.length=0;await api.syncProject(f.args);assert.equal(f.local[0].name,'Plano.pdf');assert.equal(f.local[0].blob,null);assert.equal((await api.download(f.client,owner,project,id,3,()=>true)).size,3);
 f.local[0].cloudState='deleted';await api.syncProject(f.args);assert.equal(f.local.length,0);assert.ok(f.rows.get(id).deleted_at);assert.equal(f.objects.has(key),false);
 await api.syncProject(f.args);assert.equal(f.local.length,0);
});
test('Cloud files: failed upload does not erase pending local file; account change and invalid path block operations',async()=>{
 const f=fake();f.local.push({id:8,projectId:project,ownerId:owner,cloudId:id,cloudState:'pending',name:'Documento.pdf',type:'application/pdf',size:3,addedAt:'2026-12-22T00:00:00Z',blob});
 f.client.storage.from=()=>({upload:async()=>({error:{message:'Offline'}})});await assert.rejects(api.syncProject(f.args));assert.equal(f.local[0].cloudState,'pending');assert.equal(f.local[0].blob.size,3);
 f.stop();await assert.rejects(api.syncProject(f.args));assert.throws(()=>api.objectKey('../intruso',project,id));
});
