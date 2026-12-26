const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../app.js'),'utf8');
const range=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const store=new Map(),rows=new Map(),calls=[];
let failure=false,readWait=null,serial=0;
const context={console,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,val)=>store.set(key,val)},uid:()=>String(++serial),refreshProfileIdentity(){},accountReady:true,authEpoch:1,cloudUser:{id:'A',user_metadata:{avatar_url:'https://google.example/photo'}}};
context.hasAccount=()=>context.accountReady&&!!context.cloudUser;
context.sameAccount=(owner,epoch)=>context.hasAccount()&&context.cloudUser.id===owner&&context.authEpoch===epoch;
context.accountKey=(key,owner=context.cloudUser?.id)=>key+':account:'+owner;
context.cloudClient={auth:{async updateUser({data}){calls.push(data);context.cloudUser={...context.cloudUser,user_metadata:{...context.cloudUser.user_metadata,...data}};return {data:{user:context.cloudUser}}},async refreshSession(){return {data:{user:context.cloudUser}}}},from(table){assert.equal(table,'lqdd_user_logos');return {select(){return {eq(_,owner){return {async maybeSingle(){if(readWait)await readWait;if(failure)throw Error('offline');return {data:rows.has(owner)?{photo_url:rows.get(owner)}:null}}}}}},async upsert(row){if(failure)throw Error('offline');assert.equal(row.user_id,context.cloudUser.id);rows.set(row.user_id,row.photo_url);return {}}}}};
vm.createContext(context);
vm.runInContext(range("const PROFILE_STORAGE_KEY=","// Reduce el archivo"),context);
const logo='data:image/jpeg;base64,AAAA',logo2='data:image/png;base64,BBBB';
(async()=>{
 assert.equal(context.currentProfile().photoUrl,'https://google.example/photo');
 context.saveLocalLogoProfile('A',{photoUrl:logo});
 assert.equal(context.currentProfile().photoUrl,logo);await context.syncProfileLogo();assert.equal(rows.get('A'),logo);
 // OAuth provider overwrites its own avatar on re-login: our logo wins.
 context.authEpoch++;context.cloudUser={id:'A',user_metadata:{avatar_url:'https://google.example/new-photo'}};
 assert.equal(context.currentProfile().photoUrl,logo);await context.syncProfileLogo();assert.equal(context.currentProfile().photoUrl,logo);
 // New device with no cached image restores the private logo.
 store.clear();await context.syncProfileLogo();assert.equal(context.currentProfile().photoUrl,logo);
 // Offline update is retained and retried.
 context.saveLocalLogoProfile('A',{photoUrl:logo2,logoPending:true,logoRevision:'new'});failure=true;
 await assert.rejects(context.syncProfileLogo());assert.equal(context.currentProfile().photoUrl,logo2);assert.equal(context.readUserProfile().logoPending,true);
 failure=false;await context.syncProfileLogo();assert.equal(rows.get('A'),logo2);
 // Explicit removal is durable and never falls back to Google.
 context.saveLocalLogoProfile('A',{photoUrl:'',logoPending:true,logoRevision:'removed'});
 await context.syncProfileLogo();assert.equal(rows.get('A'),'');assert.equal(context.currentProfile().photoUrl,'');
 // Different account cannot access cached or cloud logo of A.
 context.cloudUser={id:'B',user_metadata:{avatar_url:'https://google.example/b'}};context.authEpoch++;
 await context.syncProfileLogo();assert.equal(context.currentProfile().photoUrl,'https://google.example/b');assert.equal(rows.has('B'),false);
 // Recover a legacy Auth data URL to a separate private record, strip binary metadata.
 context.cloudUser={id:'B',user_metadata:{avatar_url:logo}};await context.syncProfileLogo();assert.equal(rows.get('B'),logo);assert.equal(context.currentProfile().photoUrl,logo);assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),{avatar_url:null});
 // Changing accounts during an asynchronous fetch does not write across users.
 let release;readWait=new Promise(r=>release=r);
 const pending=context.syncProfileLogo();await Promise.resolve();await Promise.resolve();
 context.cloudUser={id:'C',user_metadata:{avatar_url:'https://google.example/c'}};context.authEpoch++;release();readWait=null;await pending;
 assert.equal(context.currentProfile().photoUrl,'https://google.example/c');assert(!rows.has('C'));
 assert.equal(context.validProfilePhoto('javascript:alert(1)'),false);
 assert.equal(context.validProfilePhoto('data:image/svg+xml;base64,AAA'),false);
 // Drawer state, backdrop, focus, access to page, and responsive reset.
 function node(){return {attrs:{},hidden:true,inert:false,focused:false,classList:{values:new Set(),toggle(k,v){if(v)this.values.add(k);else this.values.delete(k)},contains(k){return this.values.has(k)}},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},focus(){this.focused=true}}}
 const side=node(),main=node(),back=node(),menu=node(),close=node(),body=node(),media={matches:true,addEventListener(_,cb){this.change=cb}};
 const u={sidebar:side,window:{matchMedia:()=>media},document:{body},$:s=>({'#menuButton':menu,'#sidebarBackdrop':back,'.main':main,'#sidebarClose':close}[s])};
 vm.createContext(u);vm.runInContext(range('const mobileSidebar=','function dismissSidebarOutside'),u);
 u.setSidebarOpen(true);assert(side.classList.contains('open'));assert.equal(main.inert,true);assert.equal(back.hidden,false);assert.equal(close.focused,true);assert.equal(menu.attrs['aria-expanded'],'true');
 u.setSidebarOpen(false);assert(!side.classList.contains('open'));assert.equal(main.inert,false);assert.equal(side.inert,true);assert.equal(back.hidden,true);assert.equal(menu.focused,true);
 u.setSidebarOpen(true);media.matches=false;media.change();assert.equal(main.inert,false);assert.equal(side.inert,false);assert.equal(back.hidden,true);assert(!body.classList.contains('lqdd-menu-open'));
 const css=fs.readFileSync(require.resolve('../src/modules/account/workflow.css'),'utf8');
 assert(css.includes('z-index:1501')&&css.includes('z-index:1500'));
 assert(src.includes('syncProfileLogo(owner,currentEpoch)'));assert(!src.includes('avatar_url:profile.photoUrl'));
 console.log('PASS profile: legacy migration, Google OAuth re-login, account isolation, offline retry, durable removal, stale asynchronous request.');
 console.log('PASS mobile menu: overlay, background inert, close/focus, desktop reset.');
})().catch(err=>{console.error(err);process.exit(1)});
