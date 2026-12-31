/* Tes hemat egress: data penuh hanya diunduh kalau berubah, tanpa mengorbankan keutuhan data.
   Server tiruan meniru PostgREST (filter updated_at eq/neq) dan menghitung byte yang dikirim. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var FILE=process.env.APP_HTML||path.join(__dirname,'..','web','index.html');
var html=fs.readFileSync(FILE,'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = 'https://x.supabase.co'").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = 'k'")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
async function until(f,ms){ var t=Date.now(); while(Date.now()-t<(ms||5000)){ if(f()) return true; await sleep(25); } return !!f(); }
var ROWS={}, SEQ=0, FULL=0, BYTES=0, PATCHES=0;
function pg(s){ return String(s).replace('Z','+00:00'); }
function q(url,k){ var m=new RegExp('[?&]'+k+'=([^&]*)').exec(url); return m?decodeURIComponent(m[1]):null; }
function resp(b,s){ s=s||200; BYTES+=JSON.stringify(b).length; return {ok:s<400,status:s,headers:{get:function(){return null;}},json:function(){return Promise.resolve(JSON.parse(JSON.stringify(b)));},text:function(){return Promise.resolve(JSON.stringify(b));}}; }
function serve(url,o){
  var m=(o&&o.method)||'GET';
  if(url.indexOf('/rest/v1/kv_store')===-1) return resp([]);
  var key=q(url,'key'), upd=q(url,'updated_at'), sel=(q(url,'select')||'').split(',');
  if(m==='GET'){
    var out=Object.keys(ROWS).filter(function(k){
      if(key.indexOf('eq.')===0 ? k!==key.slice(3) : !new RegExp('^'+key.slice(5).replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')+'$').test(k)) return false;
      if(upd && upd.indexOf('neq.')===0) return ROWS[k].updated_at!==upd.slice(4);
      if(upd && upd.indexOf('gte.')===0) return Date.parse(ROWS[k].updated_at)>=Date.parse(upd.slice(4));
      return true;
    }).map(function(k){ var r={}; sel.forEach(function(c){ r[c]= c==='key'?k:ROWS[k][c]; }); if(k==='hrdb'&&r.value) FULL++; return r; });
    return resp(out);
  }
  var d=JSON.parse(o.body);
  if(m==='PATCH'){ var k2=key.slice(3); if(!ROWS[k2]||upd!=='eq.'+ROWS[k2].updated_at) return resp([]); PATCHES++; ROWS[k2]={value:d.value,updated_at:pg(d.updated_at)}; var rr={}; sel.forEach(function(c){ rr[c]= c==='key'?k2:ROWS[k2][c]; }); return resp([rr]); }
  if(/ignore-duplicates/.test((o.headers||{}).Prefer||'') && ROWS[d.key]) return resp([]);
  ROWS[d.key]={value:d.value,updated_at:pg(d.updated_at||new Date(Date.now()+(++SEQ)).toISOString())}; return resp([],201);
}
function blob(){ return JSON.parse(ROWS.hrdb.value); }
function zero(){ FULL=0; BYTES=0; PATCHES=0; }
async function phone(sess, ls, net){
  net=net||{};
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse:function(w){
    w.scrollTo=function(){}; w.confirm=function(){return true;}; w.console.error=function(){}; w.console.warn=function(){};
    if(ls) Object.keys(ls).forEach(function(k){ w.localStorage.setItem(k,ls[k]); });
    w.fetch=async function(u,o){ u=String(u); if(net.fail&&net.fail(u,o)) throw new TypeError('Failed to fetch'); if(net.before) await net.before(u,o); var r=serve(u,o||{}); if(net.lost&&net.lost(u,o)) throw new TypeError('Failed to fetch'); return r; };
  }});
  var w=dom.window; w.HTMLElement.prototype.scrollTo=function(){}; w.chatPoll=function(){};
  await until(function(){ return w.STATE && (w.STATE.loaded||w.STATE.loadError); });
  /* jam maju bisa diatur supaya 30 menit bisa disimulasikan cepat */
  var RN=w.Date.now, off=0; w.Date.now=function(){ return RN()+off; }; w.maju=function(ms){ off+=ms; };
  w.SESSION=sess; w.STATE.view='profile'; w.net=net; await until(function(){ return !w.SAVE_ACTIVE; }); await sleep(60); return w;
}
function lsOf(w){ var o={}; for(var i=0;i<w.localStorage.length;i++){ var k=w.localStorage.key(i); o[k]=w.localStorage.getItem(k); } return o; }
function todo(id,t){ var n=new Date().toISOString(); return {id:id,ownerId:'E1',title:t,status:'todo',createdAt:n,updatedAt:n}; }
function hasTodo(db,id){ return (db.todos||[]).some(function(x){ return x.id===id; }); }

(async function(){
  var seed=await phone({role:'hr',empId:null}); await until(function(){ return !!ROWS.hrdb; }); var S=blob(); seed.close();
  S.settings.attVerify=false; S.settings.flexDepts=[]; S.settings.forceUpdate=false; S.officeLocations=[]; S.notifications=[]; S.attendance={}; S.todos=[];
  S.employees=['E1','E2','H1'].map(function(i){ return {id:i,empCode:i,name:'Staf '+i,position:'Staff',department:'Marketing',properties:[],joinDate:'2025-01-01',username:i.toLowerCase(),password:'x',active:true}; }); S.departmentHods={Marketing:['H1']};
  ROWS={hrdb:{value:JSON.stringify(S),updated_at:pg(new Date().toISOString())}};
  var w0=await phone({role:'staff',empId:'E1'}); await sleep(200); w0.close();   /* rapikan data awal */

  console.log('\n[Tidak ada perubahan]');
  zero(); var A=await phone({role:'staff',empId:'E1'}); ok(FULL===1, 'buka pertama kali: unduh penuh 1x');
  zero(); for(var i=0;i<180;i++){ A.maju(10000); await A.liveTick(false); }
  ok(FULL===0, '30 menit terbuka tanpa perubahan: 0 unduhan penuh (dulu 60)'); ok(BYTES<2000, 'total yang diterima '+BYTES+' byte');
  zero(); await A.liveTick(true); await A.liveTick(true); ok(FULL===0, 'bolak-balik ke aplikasi: 0 unduhan penuh');
  zero(); var A2=await phone({role:'staff',empId:'E1'}, lsOf(A)); ok(FULL===0 && A2.STATE.loaded && !A2.STATE.offline && A2.DB.employees.length===3, 'tutup lalu buka lagi: pakai salinan di HP, 0 unduhan penuh'); A2.close();
  var rusak=lsOf(A); rusak.abcSelarasCache=rusak.abcSelarasCache.slice(0,-40); zero(); var A3=await phone({role:'staff',empId:'E1'}, rusak); ok(FULL===1 && A3.DB.employees.length===3, 'salinan di HP rusak: unduh penuh dari server'); A3.close();
  var B=await phone({role:'staff',empId:'E2'});

  console.log('\n[Ada perubahan]');
  A.maju(60000); B.maju(60000); zero(); A.DB.todos.push(todo('T1','dari A')); await A.saveDB();
  ok(hasTodo(blob(),'T1') && FULL===0 && PATCHES===1, 'menyimpan: langsung tertulis tanpa mengunduh dulu');
  await A.liveTick(true); ok(FULL===0, 'simpanan sendiri tidak diunduh balik');
  await B.liveTick(false); ok(hasTodo(B.DB,'T1') && FULL===1, 'perangkat lain langsung mengambilnya, 1x unduh');
  await B.liveTick(false); A.DB.todos.push(todo('T2','lagi')); await A.saveDB(); zero(); await B.liveTick(false); ok(FULL===0 && !hasTodo(B.DB,'T2'), 'orang lain menyimpan beruntun: tidak langsung unduh lagi');
  B.maju(46000); await B.liveTick(false); ok(FULL===1 && hasTodo(B.DB,'T2'), 'diambil setelah jeda 45 detik');
  A.DB.todos.push(todo('T3','x')); await A.saveDB(); zero(); await B.liveTick(true); ok(FULL===1 && hasTodo(B.DB,'T3'), 'membuka kembali aplikasi: diambil saat itu juga');

  console.log('\n[Data orang lain tidak pernah tertimpa]');
  A.DB.todos.push(todo('T4','A')); await A.saveDB(); zero(); B.DB.todos.push(todo('T5','B')); await B.saveDB();
  ok(hasTodo(blob(),'T4') && hasTodo(blob(),'T5') && FULL===1, 'B belum tahu simpanan A: server menolak, B menggabungkan dulu, keduanya ada');
  await Promise.all([A,B].map(function(w,n){ w.DB.todos.push(todo('P'+n,'bersamaan')); return w.saveDB(); })); ok(hasTodo(blob(),'P0') && hasTodo(blob(),'P1'), 'menyimpan bersamaan: keduanya ada');
  for(var r=0;r<12;r++){ var ww=r%2?A:B; ww.DB.todos.push(todo('R'+r,'bergantian')); var ps=[ww.saveDB()]; if(r%3===0){ var o2=r%2?B:A; o2.DB.todos.push(todo('Q'+r,'tabrakan')); ps.push(o2.saveDB(), o2.liveTick(true)); } await Promise.all(ps); }
  var bb=blob(), miss=[0,1,2,3,4,5,6,7,8,9,10,11].filter(function(n){ return !hasTodo(bb,'R'+n) || (n%3===0 && !hasTodo(bb,'Q'+n)); }); ok(!miss.length, '12 putaran simpan bertabrakan + penyegaran: tidak ada yang hilang');
  await A.liveTick(true); A.DB.todos=A.DB.todos.filter(function(x){ return x.id!=='T1'; }); await A.saveDB(); await B.saveDB(); await B.liveTick(true); ok(!hasTodo(blob(),'T1') && !hasTodo(B.DB,'T1'), 'yang dihapus A tidak dihidupkan lagi oleh B');
  B.DB.todos.filter(function(x){return x.id==='T2';})[0].title='diedit B'; await B.saveDB(); A.DB.todos.push(todo('T6','A')); await A.saveDB(); ok(blob().todos.filter(function(x){return x.id==='T2';})[0].title==='diedit B', 'simpanan A tidak mengembalikan judul lama yang sudah diedit B');

  console.log('\n[Sinyal buruk]');
  await A.liveTick(true); A.net.lost=function(u,o){ return o&&o.method==='PATCH'; }; A.DB.todos.push(todo('L1','balasan hilang')); await Promise.race([A.saveDB(),sleep(6000)]); A.net.lost=null;
  B.DB.todos.push(todo('L2','B')); await B.saveDB(); await A.saveDB(); bb=blob(); ok(hasTodo(bb,'L1') && hasTodo(bb,'L2'), 'tertulis tapi balasannya hilang: simpanan berikutnya tetap menggabungkan');
  await A.liveTick(true); A.net.fail=function(u,o){ return o&&o.method==='PATCH'; }; A.DB.todos.push(todo('L3','gagal')); await Promise.race([A.saveDB(true),sleep(9000)]); ok(A.SAVE_DIRTY && !hasTodo(blob(),'L3'), 'gagal menyimpan: ditandai belum tersimpan');
  B.DB.todos.push(todo('L4','B')); await B.saveDB(); A.net.fail=null; await A.saveRetryDirty(); await until(function(){ return hasTodo(blob(),'L3'); }); ok(hasTodo(blob(),'L3') && hasTodo(blob(),'L4') && !A.SAVE_DIRTY, 'sinyal kembali: terkirim otomatis, simpanan B tetap ada');

  console.log('\n[Data diganti di perangkat (impor / reset)]');
  await A.liveTick(true); B.DB.todos.push(todo('I1','baru dari B')); await B.saveDB(); var imp=JSON.parse(JSON.stringify(A.DB)); imp.todos=imp.todos.slice(0,1); A.DB=imp; A.syncResetBase(); zero(); await A.saveDB();
  ok(FULL===1 && hasTodo(blob(),'I1') && hasTodo(blob(),'T6'), 'DB diganti: server dibaca & digabung dulu, tidak menimpa');

  console.log('\n[Absen]');
  var n=new Date(), ym=n.getFullYear()+'-'+('0'+(n.getMonth()+1)).slice(-2), day=n.getDate();
  await A.liveTick(true); zero(); A.DB.attendance[ym]=A.DB.attendance[ym]||{}; A.DB.attendance[ym].E1={}; A.DB.attendance[ym].E1[day]={checkIn:'08:00',checkInAt:n.toISOString(),u:n.toISOString(),status:'hadir'};
  var v=await A.attSaveVerified(ym,'E1',day,'in'); ok(v===true && ((blob().attendance[ym]||{}).E1||{})[day].checkIn==='08:00' && FULL===0, 'absen tersimpan & terverifikasi tanpa unduhan penuh (dulu 3x)');
  A.net.fail=function(u,o){ return o&&o.method==='PATCH'; }; A.DB.attendance[ym].E1[day].checkOut='16:00'; A.DB.attendance[ym].E1[day].u=new Date(Date.now()+5).toISOString(); var v2=await Promise.race([A.attSaveVerified(ym,'E1',day,'out'),sleep(25000)]); ok(v2===false, 'server tidak menerima: tidak pernah dilaporkan berhasil'); A.net.fail=null; await A.saveRetryDirty(); await until(function(){ return blob().attendance[ym].E1[day].checkOut==='16:00'; });
  /* catatan cadangan absen E2 masuk server, data utamanya belum: HP HR menerapkan walau data utama tidak berubah */
  var HR=await phone({role:'hr',empId:null}); var rec={checkIn:'09:01',checkInAt:n.toISOString(),u:n.toISOString(),status:'hadir'}, e=HR.attjMake(ym,'E2',day,'in',n,rec,null,null); ROWS[e.key]={value:JSON.stringify(e),updated_at:pg(new Date().toISOString())};
  zero(); HR.maju(60000); await HR.liveTick(false); await until(function(){ return (((blob().attendance||{})[ym]||{}).E2||{})[day]; },6000);
  ok(((blob().attendance[ym].E2||{})[day]||{}).checkIn==='09:01' && FULL===0, 'catatan cadangan absen dipulihkan ke data utama tanpa unduhan penuh');
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
