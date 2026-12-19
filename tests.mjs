import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker from './src/worker.js';
const schema=await readFile(new URL('./migrations/0001_initial.sql',import.meta.url),'utf8');
test('Worker: registro y login administrados, D1, roles, contactos y SOS sin envío',async t=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON;'+schema);
 const DB={prepare(sql){return {bind(...values){return {async first(){return sqlite.prepare(sql).get(...values)||null},async all(){return {results:sqlite.prepare(sql).all(...values)}},async run(){return {success:true,meta:sqlite.prepare(sql).run(...values)}}}}}},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const env={DB,SUPABASE_URL:'https://mock-project.supabase.co',SUPABASE_PUBLIC_KEY:'fake-for-test',ENABLE_LIVE_MESSAGING:'false',ASSETS:{fetch(){return new Response('asset',{status:200})}}};
 const users=new Map(),fetchOrig=globalThis.fetch;
 let providerCalls=0,unexpectedCalls=0;
 globalThis.fetch=async(u,options)=>{const url=new URL(u);if(url.hostname!=='mock-project.supabase.co'){unexpectedCalls++;throw new Error('No external calls in tests')}
 const body=JSON.parse(options.body);providerCalls++;const n=body.phone.replace(/^\+/,'');if(url.pathname.endsWith('/signup')){if(users.has(n))return Response.json({error:'duplicate'},{status:422});users.set(n,{id:crypto.randomUUID(),phone:n,user_metadata:body.data,password:body.password});}
 const a=users.get(n);if(!a||a.password!==body.password)return Response.json({error:'invalid'},{status:400});
 return Response.json({access_token:'mock-token',user:{id:a.id,phone:a.phone,user_metadata:a.user_metadata}})};
 t.after(()=>{globalThis.fetch=fetchOrig;sqlite.close()});
 const base='https://fivekeep.example';
 const call=async(p,m='GET',b={},cookie='',origin=true)=>{const headers={'CF-Connecting-IP':'192.0.2.1'};if(m!=='GET'){headers['Content-Type']='application/json';if(origin)headers.Origin=base}if(cookie)headers.Cookie=cookie;const res=await worker.fetch(new Request(base+'/api'+p,{method:m,headers,body:m==='GET'?undefined:JSON.stringify(b)}),env);return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0],fullCookie:res.headers.get('set-cookie')}}
 const password='Prueba-Nunca-Real-2026';
 assert.equal((await call('/me')).status,401);
 assert.equal((await call('/register','POST',{name:'A',phone:'18095550101',password:'short',terms:true})).status,400);
 assert.equal(providerCalls,0);
 const a=await call('/register','POST',{name:'Usuario A',phone:'18095550101',password,terms:true,remember:true,role:'admin'});
 assert.equal(a.status,201);assert.equal(a.data.user.role,'user');assert.ok(a.fullCookie.includes('HttpOnly'));assert.ok(a.fullCookie.includes('Secure'));assert.ok(a.fullCookie.includes('SameSite=Strict'));assert.ok(a.fullCookie.includes('Max-Age'));
 assert.equal((await call('/admin','GET',{},a.cookie)).status,403);
 assert.equal((await call('/profile','PATCH',{name:'Hack'},a.cookie,false)).status,403);
 assert.equal((await call('/login','POST',{phone:'18095550101',password:'incorrecta123456'})).status,401);
 const b=await call('/register','POST',{name:'Usuario B',phone:'18095550102',password,terms:true});
 assert.equal(b.status,201);
 for(let i=0;i<5;i++){const r=await call('/contacts','POST',{name:'Contacto '+i,phone:'1809555011'+i},a.cookie);assert.equal(r.status,201)}
 assert.equal((await call('/contacts','POST',{name:'Sexto',phone:'18095550120'},a.cookie)).status,400);
 const state=await call('/me','GET',{},a.cookie);assert.equal(state.data.contacts.length,5);
 assert.equal((await call('/contacts/'+state.data.contacts[0].id,'DELETE',{},b.cookie)).status,404);
 assert.equal((await call('/me','GET',{},b.cookie)).data.contacts.length,0);
 const sos=await call('/sos','POST',{},a.cookie);assert.equal(sos.status,200);assert.equal(sos.data.results.length,10);assert.ok(sos.data.results.every(x=>x.status==='not_configured'));
 assert.equal((await call('/verify/request','POST',{consent:true},a.cookie)).status,503);
 assert.equal((await call('/consent','POST',{id:state.data.contacts[0].id,sms:true},b.cookie)).status,403);
 const report=await call('/reports','POST',{type:'danger',area:'Zona ficticia',detail:'Ejemplo',consent:true,lat:18.476,lng:-69.896},a.cookie);assert.equal(report.status,201);assert.equal(report.data.reports[0].lat,18.48);
 assert.equal((await call('/me','GET',{},b.cookie)).data.reports.length,0);
 sqlite.prepare('UPDATE users SET role=? WHERE id=?').run('admin',a.data.user.id);
 const panel=await call('/admin','GET',{},a.cookie);assert.equal(panel.status,200);assert.equal(panel.data.totals.users,2);assert.equal(panel.data.totals.sos,1);assert.ok(!JSON.stringify(panel.data).includes(password));assert.ok(!JSON.stringify(panel.data).includes('mock-token'));
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM pragma_table_info('users') WHERE name LIKE '%password%'").get().n,0);
 assert.equal((await call('/logout','POST',{},a.cookie)).status,200);
 assert.equal((await call('/me','GET',{},a.cookie)).status,401);
 const re=await call('/login','POST',{phone:'18095550101',password,remember:true});assert.equal(re.status,200);assert.equal(re.data.user.role,'admin');assert.equal(re.data.contacts.length,5);
 assert.equal(unexpectedCalls,0);
});
