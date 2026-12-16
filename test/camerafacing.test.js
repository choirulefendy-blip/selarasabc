/* Tes: pilihan kamera absen (per-karyawan HR + tombol ganti kamera) + heal notifikasi jadwal hantu. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true; w.saveDB=function(){ return Promise.resolve(); }; w.chatPoll=function(){};
  w.DB.employees=[
    {id:'E1',name:'Andi',department:'Service',active:true},
    {id:'E2',name:'Budi',department:'Service',active:true,cameraFacing:'environment'}
  ];

  console.log('\n[checkinFacing: default depan, hormati setelan karyawan]');
  w.SESSION={role:'staff',empId:'E1'}; w.CHECKIN_FACING=null;
  ok(w.checkinFacing()==='user','karyawan tanpa setelan -> kamera depan (user)');
  w.SESSION={role:'staff',empId:'E2'}; w.CHECKIN_FACING=null;
  ok(w.checkinFacing()==='environment','karyawan diset HR ke belakang -> environment');

  console.log('\n[Tombol ganti kamera membalik facing]');
  w.SESSION={role:'staff',empId:'E1'}; w.CHECKIN_FACING=null;
  // simulasikan handler ganti kamera
  w.CHECKIN_FACING = (w.checkinFacing()==='user') ? 'environment' : 'user';
  ok(w.checkinFacing()==='environment','ganti kamera: depan -> belakang');
  w.CHECKIN_FACING = (w.checkinFacing()==='user') ? 'environment' : 'user';
  ok(w.checkinFacing()==='user','ganti lagi: belakang -> depan');

  console.log('\n[Reset draft mengembalikan facing ke setelan karyawan]');
  w.CHECKIN_FACING='environment'; w.resetCheckinDraft();
  ok(w.CHECKIN_FACING===null,'resetCheckinDraft mengosongkan override facing');

  console.log('\n[Form karyawan HR punya pilihan kamera]');
  w.SESSION={role:'hr',empId:null};
  var modal=w.employeeModalHtml(w.getEmployee('E2'));
  ok(/f_cameraFacing/.test(modal) && /Kamera Belakang/.test(modal),'form karyawan HR menampilkan pilihan kamera (depan/belakang)');
  ok(/value="environment" selected/.test(modal),'pilihan tersimpan ter-set (E2 = belakang)');

  console.log('\n[Notifikasi jadwal hantu: klik memberi info, bukan diam saja]');
  w.DB.scheduleApprovals=[]; // record sudah hilang (tertimpa)
  w.DB.notifications=[{id:'NG',audience:{type:'hr'},message:'Jadwal "BIB EMPLOYEE · Briggs Inn Batu" bulan Desember 2026 menunggu persetujuan Anda.',link:'schedule-approval',createdAt:'2026-12-16T02:00:00.000Z',read:false,category:'general'}];
  var toasted=''; w.toast=function(m){ toasted=m; };
  w.SESSION={role:'hr',empId:null}; w.STATE.view='dashboard';
  // panggil handler open-notification lewat klik elemen
  w.STATE.notifPanelOpen=true; w.render(); await sleep(20);
  var item=d.querySelector('[data-action="open-notification"][data-id="NG"]');
  ok(!!item,'notifikasi tampil & dapat diklik');
  if(item){ item.click(); await sleep(20); }
  ok(w.STATE.view==='schedule-approval','klik notifikasi membuka halaman Persetujuan Jadwal');
  ok(/tidak ditemukan/i.test(toasted),'muncul info bahwa pengajuan tidak ditemukan (bukan diam saja)');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
