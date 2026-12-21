/* Mesin sinkron generik: perubahan & penghapusan tidak boleh ditimpa / dihidupkan lagi oleh
   perangkat yang memegang salinan lama, tanpa merusak perilaku data lama (tanpa stempel). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function clone(o){ return JSON.parse(JSON.stringify(o)); }
var SEP='\u0001';
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.confirm=function(){return true;}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };
  w.SESSION={role:'hr', empId:null, hrAccountId:null};
  var D=function(){ return w.DB; };
  /* "server" = salinan blob saat ini; perangkat basi = salinan lama */
  function snap(){ return clone(w.DB); }
  function synced(){ w.syncResetBase(); }
  function localSave(){ w.syncStampLocal(); }   /* bagian sinkron dari saveDB (tanpa jaringan) */

  console.log('\n[1. Pengaturan: perubahan baru tidak ditimpa salinan lama]');
  D().settings.forceUpdate = true; synced();
  var stale = snap();                       /* HP lain memegang salinan ini */
  D().settings.forceUpdate = false; localSave();
  ok(!!D().syncAt['settings'+SEP+'forceUpdate'], 'perubahan setelan diberi stempel');
  w.mergeLiveData(stale);                    /* HP basi menyimpan -> server berisi salinannya */
  ok(D().settings.forceUpdate===false, 'setelan baru (false) tidak dikembalikan oleh salinan lama (true)');
  /* arah sebaliknya: perangkat ini basi, server punya perubahan berstempel */
  var fresh = snap(); fresh.settings.attVerify = true; fresh.syncAt = clone(fresh.syncAt||{}); fresh.syncAt['settings'+SEP+'attVerify'] = '2099-01-01T00:00:00.000Z';
  D().settings.attVerify = false; synced();
  w.mergeLiveData(fresh);
  ok(D().settings.attVerify===true, 'perubahan berstempel dari perangkat lain diadopsi');
  /* data lama tanpa stempel: bagian yang belum ada di sini diisi dari server, yang ada tetap */
  var legacy = snap(); legacy.settings.fieldBaru = 'x'; legacy.settings.gracePeriodMinutes = 99; delete legacy.syncAt;
  D().settings.gracePeriodMinutes = 5; synced();
  w.mergeLiveData(legacy);
  ok(D().settings.fieldBaru==='x', 'tanpa stempel: setelan yang belum ada diisi dari server');
  ok(D().settings.gracePeriodMinutes===5 || !!D().syncAt['settings'+SEP+'gracePeriodMinutes'], 'tanpa stempel: setelan yang sudah ada tidak ditimpa');

  console.log('\n[2. Password HR ikut tersinkron, tidak dikembalikan ke yang lama]');
  D().hr.password = 'lama123'; synced();
  var staleHr = snap();
  D().hr.password = 'baru456'; localSave();
  w.mergeLiveData(staleHr);
  ok(D().hr.password==='baru456', 'password HR baru tidak ditimpa salinan lama');

  console.log('\n[3. Daftar per-item: dua admin menambah bersamaan -> dua-duanya tetap]');
  D().departments = ['Front Office','Housekeeping']; synced();
  var base3 = snap();
  /* perangkat lain menambah "Security" (berstempel item) */
  var other = clone(base3); other.departments = ['Front Office','Housekeeping','Security'];
  other.syncEl = clone(other.syncEl||{}); other.syncEl['departments'] = {'v:"Security"':{t:'2026-12-21T07:00:00.000Z', on:true}};
  /* perangkat ini menambah "Spa" lebih baru */
  D().departments = ['Front Office','Housekeeping','Spa']; localSave();
  w.mergeLiveData(other);
  ok(D().departments.indexOf('Spa')!==-1 && D().departments.indexOf('Security')!==-1, 'departemen Spa & Security sama-sama ada (tidak saling membuang)');

  console.log('\n[4. Daftar per-item: hapus tidak dihidupkan lagi, dan menyebar]');
  D().accCats = {Kaly:['Bahan Baku','Transport','Listrik']}; synced();
  var stale4 = snap();
  D().accCats.Kaly = ['Bahan Baku','Listrik']; localSave();          /* hapus "Transport" */
  w.mergeLiveData(stale4);
  ok(D().accCats.Kaly.indexOf('Transport')===-1, 'kategori yang dihapus tidak bangkit dari salinan lama');
  /* perangkat lain (masih punya Transport) menerima tombstone -> ikut terhapus */
  var server4 = snap();
  D().accCats.Kaly = ['Bahan Baku','Transport','Listrik']; D().syncEl = {}; synced();
  w.mergeLiveData(server4);
  ok(D().accCats.Kaly.indexOf('Transport')===-1, 'penghapusan kategori menyebar ke perangkat lain');
  /* tambah lagi setelah dihapus tetap bisa */
  D().accCats.Kaly.push('Transport'); localSave();
  var stale4b = clone(server4);
  w.mergeLiveData(stale4b);
  ok(D().accCats.Kaly.indexOf('Transport')!==-1, 'item yang dihapus bisa ditambahkan lagi (stempel tambah lebih baru)');

  console.log('\n[5. Data lama tanpa stempel: perilaku lama dipertahankan]');
  D().accCats = {Kaly:['A']}; D().syncEl = {}; synced();
  var legacy5 = snap(); legacy5.accCats = {Kaly:['A','B']}; legacy5.syncEl = {};
  w.mergeLiveData(legacy5);
  ok(JSON.stringify(D().accCats.Kaly)==='["A","B"]', 'kategori tanpa stempel digabung (union) seperti dulu');
  D().departmentHods = {}; synced();
  var legacy5b = snap(); legacy5b.departmentHods = {Sales:['E1']};
  w.mergeLiveData(legacy5b);
  ok(JSON.stringify(D().departmentHods.Sales)==='["E1"]', 'HOD tanpa stempel: departemen kosong di sini diisi dari server');
  D().departmentHods = {Sales:['E2']}; synced();
  var legacy5c = snap(); legacy5c.departmentHods = {Sales:['E1']};
  w.mergeLiveData(legacy5c);
  ok(JSON.stringify(D().departmentHods.Sales)==='["E2"]', 'HOD tanpa stempel: penugasan yang sudah ada tidak ditimpa');

  console.log('\n[6. Ganti HOD menyebar ke perangkat dengan penugasan lama]');
  D().departmentHods = {Sales:['E1']}; D().syncEl = {}; synced();
  var stale6 = snap();
  D().departmentHods.Sales = ['E2']; localSave();
  var server6 = snap();
  w.mergeLiveData(stale6);
  ok(JSON.stringify(D().departmentHods.Sales)==='["E2"]', 'perangkat ini: HOD baru (E2) tidak dikembalikan salinan lama (E1)');
  /* perangkat basi menarik server */
  w.DB = clone(stale6); synced();
  w.mergeLiveData(server6);
  ok(JSON.stringify(w.DB.departmentHods.Sales)==='["E2"]', 'perangkat basi mengadopsi HOD baru');
  w.DB = clone(server6); synced();

  console.log('\n[7. Daftar ber-id: hapus artikel/SOP/aset tidak bangkit lagi]');
  D().articles = [{id:'A1', title:'Satu', createdAt:'2026-12-01T00:00:00.000Z'},{id:'A2', title:'Dua', createdAt:'2026-12-01T00:00:00.000Z'}]; synced();
  var stale7 = snap();
  D().articles = D().articles.filter(function(a){ return a.id!=='A2'; }); localSave();
  ok(!!(D().syncDeleted.articles||{}).A2, 'penghapusan artikel dicatat (tombstone)');
  w.mergeLiveData(stale7);
  ok(!D().articles.some(function(a){ return a.id==='A2'; }), 'artikel yang dihapus tidak dihidupkan lagi oleh union merge');
  var server7 = snap();
  w.DB = clone(stale7); synced();
  w.mergeLiveData(server7);
  ok(!w.DB.articles.some(function(a){ return a.id==='A2'; }), 'perangkat lain ikut menghapus artikel');
  w.DB = clone(server7); synced();

  console.log('\n[8. Daftar ber-id: edit menyebar (updatedAt otomatis)]');
  D().todos = [{id:'T1', title:'Lama', createdAt:'2026-12-01T00:00:00.000Z'}]; synced();
  var stale8 = snap();
  D().todos[0].title = 'Baru'; localSave();
  ok(!!D().todos[0].updatedAt, 'item yang diubah diberi updatedAt otomatis');
  w.mergeLiveData(stale8);
  ok(D().todos[0].title==='Baru', 'edit baru tidak ditimpa versi lama');

  console.log('\n[9. Batal pengajuan cuti (splice) tidak bangkit lagi]');
  D().leaveRequests = [{id:'L1', empId:'E1', status:'pending', createdAt:'2026-12-01T00:00:00.000Z'}]; synced();
  var stale9 = snap();
  D().leaveRequests.splice(0,1); localSave();
  w.mergeLiveData(stale9);
  ok(!D().leaveRequests.some(function(r){ return r.id==='L1'; }), 'pengajuan cuti yang dibatalkan tidak muncul lagi');

  console.log('\n[10. Akun HR tambahan ikut di-merge (tambah & hapus)]');
  D().hrAccounts = [{id:'H1', username:'hr2', createdAt:'2026-12-01T00:00:00.000Z'}]; synced();
  var stale10 = snap();
  var srv10 = snap(); srv10.hrAccounts.push({id:'H2', username:'hr3', createdAt:'2026-12-02T00:00:00.000Z'});
  w.mergeLiveData(srv10);
  ok(D().hrAccounts.some(function(a){ return a.id==='H2'; }), 'akun HR baru dari perangkat lain ikut masuk');
  D().hrAccounts = D().hrAccounts.filter(function(a){ return a.id!=='H1'; }); localSave();
  w.mergeLiveData(stale10);
  ok(!D().hrAccounts.some(function(a){ return a.id==='H1'; }), 'akun HR yang dihapus tidak bangkit lagi');

  console.log('\n[11. nextEmployeeSeq memakai nilai terbesar]');
  D().nextEmployeeSeq = 5; var s11 = snap(); s11.nextEmployeeSeq = 9;
  w.mergeLiveData(s11);
  ok(D().nextEmployeeSeq===9, 'nomor urut karyawan tidak mundur (pakai yang terbesar)');

  console.log('\n[12. Banner: staf selalu ikut server; HR tidak ditimpa salinan lama]');
  D().banners = [{id:'B1', title:'Lama'}]; synced();
  var stale12 = snap();
  D().banners = [{id:'B1', title:'Baru'}]; localSave();
  w.mergeLiveData(stale12);
  ok(D().banners[0].title==='Baru', 'HR: banner baru tidak ditimpa salinan lama');
  var srv12 = snap();
  w.SESSION = {role:'staff', empId:'E1'};
  w.DB = clone(stale12); synced();
  w.mergeLiveData(srv12);
  ok(w.DB.banners[0].title==='Baru', 'staf: banner mengikuti server');
  w.SESSION = {role:'hr', empId:null, hrAccountId:null};

  console.log('\n[13. Absensi: koreksi HR menang, foto/lokasi tidak hilang, hari lain tak tersentuh]');
  var ym='2026-12';
  D().attendance = {}; D().attendance[ym] = {E1:{
    10:{checkIn:'08:10', checkOut:'17:00', checkInPhotoKey:'p10', checkInLoc:{lat:1,lng:2}, u:'2026-12-10T10:00:00.000Z'},
    11:{checkIn:'08:00', checkOut:'17:00', checkInPhotoKey:'p11'}
  }}; synced();
  var stale13 = snap();
  ok(w.attWriteManual(ym,'E1',10,'08:00','17:00')===true, 'koreksi jam masuk tercatat');
  ok(w.attWriteManual(ym,'E1',11,'08:00','17:00')===false, 'hari yang tidak berubah tidak diberi stempel');
  ok(D().attendance[ym].E1[10].checkInPhotoKey==='p10' && D().attendance[ym].E1[10].checkInLoc.lat===1, 'foto & lokasi bukti tetap ada setelah koreksi HR');
  ok(!D().attendance[ym].E1[11].u, 'catatan hari lain tidak tersentuh');
  w.mergeLiveData(stale13);
  ok(D().attendance[ym].E1[10].checkIn==='08:00', 'koreksi HR tidak dikembalikan oleh salinan lama di HP staf');
  /* hapus oleh HR -> tombstone */
  w.attWriteManual(ym,'E1',11,null,null);
  w.mergeLiveData(stale13);
  ok(!D().attendance[ym].E1[11], 'absensi yang dihapus HR tidak bangkit dari salinan lama');
  var srv13 = snap();
  w.DB = clone(stale13); synced();
  w.mergeLiveData(srv13);
  ok(!w.DB.attendance[ym].E1[11] && w.DB.attendance[ym].E1[10].checkIn==='08:00', 'HP staf ikut menerima koreksi & penghapusan HR');
  /* absen pulang staf (lebih baru) diadopsi HR */
  w.DB = clone(srv13); synced();
  var staffSrv = snap(); staffSrv.attendance[ym].E1[12] = {checkIn:'08:00', u:'2026-12-12T01:00:00.000Z'};
  w.mergeLiveData(staffSrv);
  staffSrv.attendance[ym].E1[12] = {checkIn:'08:00', checkOut:'17:02', u:'2026-12-12T10:02:00.000Z'};
  w.mergeLiveData(staffSrv);
  ok(w.DB.attendance[ym].E1[12].checkOut==='17:02', 'absen pulang staf (stempel lebih baru) diadopsi');

  console.log('\n[14. saveDB memanggil penstempelan otomatis]');
  synced(); w.DB.settings.someToggle = 'on';
  await w.saveDB(true).catch(function(){});
  ok(!!w.DB.syncAt['settings'+SEP+'someToggle'], 'saveDB menstempel perubahan setelan');

  console.log('\n'+pass+' ok, '+fail+' FAIL');
  process.exit(fail?1:0);
})();
