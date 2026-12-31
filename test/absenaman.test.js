/* Tes: absen yang sudah dikirim TIDAK BOLEH hilang. Server Supabase tiruan dipakai bersama beberapa HP,
   lengkap dengan sinyal putus, salinan data lama, form HR yang basi, dan script pengingat server. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var FILE=process.env.APP_HTML||path.join(__dirname,'..','web','index.html');
var html=fs.readFileSync(FILE,'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = 'https://x.supabase.co'").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = 'k'")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
async function until(f,ms){ var t=Date.now(); while(Date.now()-t<(ms||4000)){ if(f()) return true; await sleep(30); } return !!f(); }

/* ---------- server tiruan ---------- */
var ROWS={}, FILES={}, SEQ=0, NOW0=Date.now();
function stamp(){ return new Date(Date.now()+(++SEQ)).toISOString().replace('Z','')+('00'+SEQ%1000).slice(-3)+'+00:00'; }
function q(url,k){ var m=new RegExp('[?&]'+k+'=([^&]*)').exec(url); return m?decodeURIComponent(m[1]):null; }
function resp(b,s){ s=s||200; return {ok:s<400,status:s,headers:{get:function(){return null;}},json:function(){return Promise.resolve(b);},text:function(){return Promise.resolve(JSON.stringify(b));}}; }
function serve(url,o){
  var m=(o&&o.method)||'GET', b=o&&o.body;
  if(url.indexOf('/rest/v1/kv_store')!==-1){
    var key=q(url,'key'), upd=q(url,'updated_at');
    if(m==='GET'){
      var ks=Object.keys(ROWS).filter(function(k){
        if(key && key.indexOf('eq.')===0 && k!==key.slice(3)) return false;
        if(key && key.indexOf('like.')===0 && !new RegExp('^'+key.slice(5).replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')+'$').test(k)) return false;
        if(upd && upd.indexOf('neq.')===0 && ROWS[k].updated_at===upd.slice(4)) return false;
        if(upd && upd.indexOf('gte.')===0 && Date.parse(ROWS[k].updated_at.slice(0,23)+'Z')<Date.parse(upd.slice(4))) return false;
        return true; });
      return resp(ks.map(function(k){ return {key:k,value:ROWS[k].value,updated_at:ROWS[k].updated_at}; }));
    }
    var d=JSON.parse(b);
    if(m==='PATCH'){ var k2=key.slice(3); if(!ROWS[k2]||(upd&&upd!=='eq.'+ROWS[k2].updated_at)) return resp([]); ROWS[k2]={value:d.value,updated_at:stamp()}; return resp([{key:k2,updated_at:ROWS[k2].updated_at}]); }
    if(/ignore-duplicates/.test((o.headers||{}).Prefer||'') && ROWS[d.key]) return resp([]);
    ROWS[d.key]={value:d.value,updated_at:stamp()}; return resp([{key:d.key}],201);
  }
  if(url.indexOf('/storage/v1/object/list/')!==-1){ return resp(Object.keys(FILES).map(function(n){ return {name:n,created_at:FILES[n]}; })); }
  if(url.indexOf('/storage/v1/object/')!==-1 && m==='POST'){ FILES[url.split('/attachments/')[1]]=new Date().toISOString(); return resp({}); }
  return resp([]);
}
function blob(){ return JSON.parse(ROWS.hrdb.value); }

/* ---------- satu HP ---------- */
var now=new Date(), Y=now.getFullYear(), ym=Y+'-'+('0'+(now.getMonth()+1)).slice(-2), day=now.getDate();
async function phone(sess, net, ls){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse:function(w){
    w.scrollTo=function(){}; w.confirm=function(){return true;}; w.console.error=function(){}; w.console.warn=function(){};
    if(ls) Object.keys(ls).forEach(function(k){ w.localStorage.setItem(k,ls[k]); });
    w.fetch=async function(url,o){ url=String(url); var m=(o&&o.method)||'GET', kind=url.indexOf('/storage/')!==-1?'UP':(m==='GET'?'GET':'PUT');
      if(net.log) net.log.push(kind+' '+(q(url,'key')||(o&&o.body&&/"key":"([^"]+)"/.exec(o.body)||[])[1]||url.slice(-30)));
      if(net.down || (net.fail&&net.fail(kind,url,m))) { await sleep(5); throw new TypeError('Failed to fetch'); }
      if(net.before) await net.before(kind,url,m);
      return serve(url,o||{}); };
  }});
  var w=dom.window; w.HTMLElement.prototype.scrollTo=function(){}; w.chatPoll=function(){};
  await until(function(){ return w.STATE && (w.STATE.loaded||w.STATE.loadError); });
  w.TOASTS=[]; var t0=w.toast; w.toast=function(m){ w.TOASTS.push(m); return t0&&t0(m); };
  w.SESSION=sess; w.STATE.view=sess.role==='hr'?'attendance':'checkin'; await sleep(60);
  return w;
}
async function absen(w,type){
  w.CHECKIN_DRAFT.photoDataUrl='data:image/jpeg;base64,/9j/AAAA'; w.CHECKIN_DRAFT.location={lat:-7.9,lng:112.6,accuracy:9}; w.CHECKIN_DRAFT.locationStatus='ok'; w.CHECKIN_DRAFT.condition='sehat';
  var b=w.document.createElement('button'); b.setAttribute('data-action','submit-checkin'); b.setAttribute('data-type',type); w.document.body.appendChild(b); b.click(); b.remove();
}
function said(w,re){ return w.TOASTS.some(function(t){ return re.test(t); }); }
function has(db,e,f){ var r=((db.attendance[ym]||{})[e]||{})[day]; return !!(r&&r[f||'checkIn']); }

(async function(){
  /* data awal lewat satu perangkat */
  var seed=await phone({role:'hr',empId:null,hrAccountId:null},{});
  await until(function(){ return !!ROWS.hrdb; });
  var S=blob(); S.settings.attVerify=false; S.settings.flexDepts=[]; S.officeLocations=[]; S.settings.forceUpdate=false;
  S.employees=['E1','E2','E3','H1'].map(function(i){ return {id:i,empCode:i,name:'Staf '+i,position:'Staff',department:'Marketing',properties:[],joinDate:'2025-01-01',username:i.toLowerCase(),password:'x',active:true}; });
  S.departmentHods={Marketing:['H1']}; S.attendance={}; S.attDeleted={}; S.notifications=[]; S.schedules={}; S.schedules[ym]={};
  ['E1','E2','E3'].forEach(function(i){ S.schedules[ym][i]={}; S.schedules[ym][i][day]={type:'kerja',start:'00:00',end:'23:59'}; });
  seed.close(); await sleep(50);
  function reset(){ Object.keys(ROWS).forEach(function(k){ delete ROWS[k]; }); FILES={}; ROWS.hrdb={value:JSON.stringify(S),updated_at:stamp()}; }

  console.log('\n[1. HP lain memegang data lama dan gagal membaca server, lalu menyimpan]');
  reset();
  var netB={}, B=await phone({role:'staff',empId:'E2'},netB), A=await phone({role:'staff',empId:'E1'},{});
  B.liveTick=function(){return Promise.resolve(false);}; 
  await absen(A,'in'); await until(function(){ return said(A,/berhasil dikirim/); });
  await until(function(){ return has(blob(),'E1'); }); ok(has(blob(),'E1'), 'E1 absen masuk: tersimpan di server'); await sleep(400);
  netB.fail=function(k,u,m){ return k==='GET'; };          /* sinyal B buruk: membaca gagal, menulis berhasil */
  B.addNotification({type:'hr'},'tes','x'); await B.saveDB(true); await sleep(80);
  ok(has(blob(),'E1'), 'E2 menyimpan dengan data lama: absen E1 TIDAK tertimpa');
  netB.fail=null; if(B.saveRetryDirty) await B.saveRetryDirty(); else await B.saveDB(true); await sleep(80);
  ok(has(blob(),'E1') && blob().notifications.some(function(n){return n.message==='tes';}), 'setelah sinyal pulih, simpanan E2 yang tertunda tetap masuk');
  A.close(); B.close();

  console.log('\n[2. Sinyal putus tepat saat kirim: jangan bilang berhasil, jangan hilang]');
  reset();
  var netC={}, C=await phone({role:'staff',empId:'E1'},netC);
  netC.fail=function(k){ return k!=='UP'; };                /* foto sempat naik, lalu sinyal putus total */
  await absen(C,'in'); await until(function(){ return C.TOASTS.length>=2; },9000); await sleep(200);
  ok(!said(C,/berhasil dikirim/), 'tidak ada pesan sukses palsu ('+C.TOASTS.slice(-1)[0]+')');
  var ls={}; for(var i=0;i<C.localStorage.length;i++){ var k=C.localStorage.key(i); ls[k]=C.localStorage.getItem(k); }
  C.close();                                                /* aplikasi ditutup sebelum sinyal kembali */
  var C2=await phone({role:'staff',empId:'E1'},{},ls); await until(function(){ return has(blob(),'E1'); });
  ok(has(blob(),'E1'), 'aplikasi dibuka lagi saat ada sinyal: absen terkirim sendiri ke server');
  C2.close();

  console.log('\n[3. Tanpa sinyal sama sekali, termasuk unggah foto]');
  reset();
  var netD={}, D=await phone({role:'staff',empId:'E3'},netD), t1=Date.now(); netD.down=true;
  await absen(D,'in'); await until(function(){ return D.TOASTS.length>=2; },9000); await sleep(100);
  ok(!said(D,/berhasil dikirim/) && has(D.DB,'E3'), 'jam absen tetap tercatat di HP ('+D.TOASTS.slice(-1)[0]+')');
  netD.down=false; D.dispatchEvent(new D.Event('online')); if(D.attjFlush) D.attjFlush();
  await until(function(){ return has(blob(),'E3'); });
  var r3=((blob().attendance[ym]||{}).E3||{})[day]||{};
  ok(r3.checkIn && r3.checkInPhotoUrl && Object.keys(FILES).length===1 && Math.abs(Date.parse(r3.checkInAt)-t1)<3000, 'sinyal kembali: absen + foto terkirim otomatis dengan jam aslinya');
  D.close();

  console.log('\n[4. Form Absensi HR dibuka SEBELUM staf absen, disimpan SESUDAHNYA]');
  reset();
  var H=await phone({role:'hr',empId:null,hrAccountId:null},{}), other=day>1?1:2;
  function form(){ return H.document.getElementById('attendanceDayBody'); }
  function inp(role,d){ return form().querySelector('[data-role="'+role+'"][data-day="'+d+'"]'); }
  H.STATE.view='attendance'; H.STATE.currentMonth=ym; H.STATE.selectedAttendanceEmp='E1'; H.render();
  ok(form() && inp('att-in',day).value==='', 'HR membuka halaman Absensi E1, hari ini masih kosong');
  inp('att-in',other).value='08:01';                         /* HR sedang mengoreksi hari lain */
  var E=await phone({role:'staff',empId:'E1'},{}); await absen(E,'in'); await until(function(){ return said(E,/berhasil dikirim/) && has(blob(),'E1'); }); await sleep(300);
  await H.liveTick(true); await sleep(100);
  ok(inp('att-in',day).value==='' && has(H.DB,'E1'), 'form HR masih versi lama (kosong), padahal data absen E1 sudah masuk');
  var sel=H.document.getElementById('attendanceEmpSelect'); sel.value='E2'; sel.dispatchEvent(new H.Event('change',{bubbles:true}));   /* HR cukup ganti nama karyawan */
  await H.saveDB(true); await sleep(150);
  ok(has(blob(),'E1') && has(H.DB,'E1'), 'HR ganti karyawan/menyimpan: absen E1 yang baru masuk tidak terhapus');
  ok(((blob().attendance[ym].E1||{})[other]||{}).checkIn==='08:01', 'koreksi HR di hari lain tetap tersimpan');
  sel=H.document.getElementById('attendanceEmpSelect'); sel.value='E1'; sel.dispatchEvent(new H.Event('change',{bubbles:true}));
  inp('att-out',day).value='23:50'; H.readAttendanceFormIntoDB('E1',ym); await H.saveDB(true); await sleep(80);
  ok(((blob().attendance[ym].E1||{})[day]||{}).checkOut==='23:50' && has(blob(),'E1'), 'HR mengisi jam pulang saja: jam masuk & foto tetap');
  H.render(); inp('att-in',day).value=''; H.readAttendanceFormIntoDB('E1',ym); await H.saveDB(true); await sleep(80);
  await H.liveTick(true); await E.liveTick(true); await sleep(2500);
  ok(!has(blob(),'E1') && !has(E.DB,'E1'), 'HR sengaja mengosongkan jam: tetap terhapus, tidak bangkit lagi');
  E.close();

  console.log('\n[5. Blob ditimpa versi aplikasi lama: absen dipulihkan]');
  reset(); var lama=ROWS.hrdb.value;
  var G=await phone({role:'staff',empId:'E1'},{}); await absen(G,'in'); await until(function(){ return said(G,/berhasil dikirim/) && has(blob(),'E1'); }); await sleep(500); G.close();
  ROWS.hrdb={value:lama,updated_at:stamp()};                /* aplikasi versi lama menimpa seluruh data */
  ok(!has(blob(),'E1'), '(simulasi) absen E1 hilang dari data utama');
  await H.liveTick(true); await until(function(){ return has(blob(),'E1'); },9000);
  ok(has(H.DB,'E1') && has(blob(),'E1'), 'perangkat HR memulihkan absen E1 dari catatan cadangan');

  console.log('\n[6. Script pengingat server]');
  var mod=await import(path.join(__dirname,'..','scripts','run-schedules.mjs'));
  ROWS.hrdb={value:lama,updated_at:stamp()}; var before=Object.keys(ROWS).length;
  var gf=global.fetch, pushes=[]; global.fetch=async function(u,o){ u=String(u); if(u.indexOf('kv_store')!==-1||u.indexOf('/storage/')!==-1) return serve(u,o||{}); pushes.push(o&&o.body); return resp({}); };
  /* E2: foto absen ada, tapi catatannya tidak pernah sampai (kasus nyata 27 Des); E3: memang belum absen */
  var ms=Date.now()-5*60000; FILES['photo_E2_'+ym+'_'+day+'_in_'+ms+'.jpg']=new Date(ms).toISOString();
  if(mod.main){ await mod.main(); }
  global.fetch=gf;
  var bb=blob(), miss=bb.notifications.filter(function(n){ return /[Bb]elum absen masuk|belum tercatat/.test(n.message); }).map(function(n){return n.message+'|'+(n.audience.empId||'hr');}).join('\n');
  ok(has(bb,'E1') && !/Staf E1|\|E1/.test(miss), 'E1 sudah absen: dipulihkan dari catatan cadangan, tidak dituduh belum absen');
  ok(has(bb,'E2') && !/Staf E2|\|E2/.test(miss), 'E2 punya foto absen: catatan dipulihkan dari foto, tidak dituduh belum absen');
  var r2=((bb.attendance[ym]||{}).E2||{})[day]||{}; ok(r2.restored===true && r2.checkInPhotoUrl && Date.parse(r2.checkInAt)===ms, 'jam & foto hasil pemulihan benar, ditandai "dipulihkan"');
  ok(/Staf E3/.test(miss), 'E3 yang memang belum absen tetap dilaporkan');
  /* penghapusan lewat form HR: akibat bug (sebelum batas) dibatalkan sekali; setelah itu dihormati */
  var nm=Date.UTC(2026,11,27,8,30), mk=function(del){ return {employees:[{id:'E9',name:'Sembilan',active:true}],attendance:{},attDeleted:{'2026-12':{E9:{27:del}}},notifications:[]}; };
  var ph=['photo_E9_2026-12_27_in_'+Date.UTC(2026,11,27,1,55)+'.jpg','photo_E9_2026-12_27_out_'+Date.UTC(2026,11,27,1,56)+'.jpg'].slice(0,1);
  var d1=mk('2026-12-27T03:00:00.000Z'), r1=mod.recoverAttendance(d1,nm,[],ph,'u/');
  ok(r1.photo.length===1 && r1.photo[0].undo && d1.attendance['2026-12'].E9[27].checkIn==='08:55' && d1.attendance['2026-12'].E9[27].u>'2026-12-27T03:00:00.000Z', 'terhapus tak sengaja lewat form HR: dipulihkan 08:55 dari foto');
  var d2=mk('2026-12-27T09:00:00.000Z'), r2b=mod.recoverAttendance(d2,nm+3600000,[r1.photo[0]],ph,'u/');
  ok(!r2b.photo.length && !(d2.attendance['2026-12']||{}).E9, 'dihapus HR lagi setelah dipulihkan: dihormati, tidak bolak-balik');
  var d3=mk('2026-12-28T02:00:00.000Z'); ok(!mod.recoverAttendance(d3,Date.UTC(2026,11,28,3,0),[],ph,'u/').photo.length, 'penghapusan HR mulai 28 Des selalu dihormati');
  var lv={employees:[{id:'L1',name:'Cuti',department:'X',active:true},{id:'L2',name:'Telat Lama',department:'X',active:true}],schedules:{'2026-12':{L1:{27:{type:'kerja',start:'09:00',end:'17:00'}},L2:{27:{type:'kerja',start:'09:00',end:'17:00'}}}},attendance:{},leaveRequests:[{empId:'L1',status:'approved',startDate:'2026-12-26',endDate:'2026-12-28',type:'Cuti'}],notifications:[]};
  var o=mod.runAttMissing(lv,Date.UTC(2026,11,27,7,58)); ok(o.length===1 && o[0].empId==='hr' && !/Cuti/.test(o[0].text) && /Telat Lama/.test(o[0].text), 'yang cuti tidak dilaporkan; lewat 358 menit: HR tahu, staf tidak disuruh "segera absen"');
  H.close();

  console.log('\n[7. Dua staf absen bersamaan + sinyal lambat]');
  reset();
  var slow={before:function(k){ return sleep(k==='PUT'?250:60); }}, P1=await phone({role:'staff',empId:'E1'},slow), P2=await phone({role:'staff',empId:'E2'},{}), P3=await phone({role:'staff',empId:'E3'},slow);
  absen(P1,'in'); absen(P2,'in'); absen(P3,'in');
  await until(function(){ return said(P1,/berhasil/)&&said(P2,/berhasil/)&&said(P3,/berhasil/); },12000); await until(function(){ return has(blob(),'E1')&&has(blob(),'E2')&&has(blob(),'E3'); },15000); await sleep(1500);   /* data utama menyusul di latar */
  ok(has(blob(),'E1')&&has(blob(),'E2')&&has(blob(),'E3'), 'ketiganya tersimpan, tidak saling menimpa');
  P1.close(); P2.close(); P3.close();

  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
