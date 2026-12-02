/* Tes: halaman khusus HR "Persetujuan Perangkat" — nav, daftar permintaan, kelola per karyawan. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true;
  w.DB.settings=w.DB.settings||{}; w.DB.settings.deviceLimit=true;
  w.DB.employees=[
    {id:'E1',name:'Afrizal Tegar',department:'Finance',active:true,username:'afrizal',position:'Staff'},
    {id:'E2',name:'Budi Santoso',department:'Engineering',active:true,username:'budi',position:'Teknisi'}
  ];
  // E1: punya 1 desktop approved + 1 mobile PENDING. E2: tidak punya perangkat.
  w.DB.loginDevices={'emp:E1':{
    'dev-pc':{status:'approved',cls:'desktop',loginAt:'2026-12-01T00:00:00.000Z',label:'PC Kantor'},
    'dev-hp':{status:'pending',cls:'mobile',loginAt:'2026-12-02T00:00:00.000Z',requestedAt:'2026-12-02T09:00:00.000Z',label:'HP Afrizal',requestEmp:'E1'}
  }};
  w.SESSION={role:'hr',empId:null,hrAccountId:null};

  console.log('\n[Menu HR punya item Persetujuan Perangkat + badge jumlah]');
  w.STATE.view='dashboard'; w.STATE.navSeenView=null; w.render(); await sleep(20);
  var navItem=d.querySelector('.nav-item[data-view="device-approval"]');
  ok(!!navItem, 'item menu "Persetujuan Perangkat" ada di nav HR');
  ok(navItem && /1/.test(navItem.querySelector('.nav-badge') ? navItem.querySelector('.nav-badge').textContent : ''), 'badge menampilkan 1 permintaan menunggu');

  console.log('\n[Halaman menampilkan permintaan menunggu + daftar per karyawan]');
  w.STATE.view='device-approval'; w.render(); await sleep(20);
  var app=d.getElementById('app').textContent;
  ok(/Permintaan Perangkat Baru/.test(app), 'kartu permintaan menunggu tampil');
  ok(/Afrizal Tegar/.test(app), 'nama pemohon (Afrizal) tampil');
  ok(!!d.querySelector('[data-action="device-approve"][data-key="emp:E1"][data-id="dev-hp"]'), 'tombol Setujui untuk perangkat pending ada');
  ok(/Perangkat per Karyawan/.test(app) && !!d.querySelector('[data-action="device-manage"][data-id="E1"]'), 'daftar per karyawan + tombol Kelola E1 ada');
  ok(!d.querySelector('[data-action="device-manage"][data-id="E2"]'), 'karyawan tanpa perangkat (E2) tidak muncul di daftar');

  console.log('\n[Kelola membuka modal berisi kartu perangkat + bebas batas]');
  var modalHtml=w.deviceManageModalHtml('E1');
  ok(/Kelola Perangkat/.test(modalHtml) && /PC Kantor/.test(modalHtml), 'modal kelola memuat daftar perangkat karyawan');
  ok(/Bebaskan batas perangkat/.test(modalHtml), 'modal kelola memuat tombol bebas batas');

  console.log('\n[Menyetujui lewat halaman -> status approved tersimpan]');
  var saved=null; w.saveDB=function(){ saved=true; return Promise.resolve(); };
  var btn=d.querySelector('[data-action="device-approve"][data-key="emp:E1"][data-id="dev-hp"]');
  btn.click(); await sleep(20);
  ok(w.DB.loginDevices['emp:E1']['dev-hp'].status==='approved', 'perangkat pending jadi approved setelah Setujui');
  ok(saved===true, 'perubahan persetujuan disimpan');

  console.log('\n[Halaman kosong saat tidak ada permintaan]');
  w.DB.loginDevices={}; w.render(); await sleep(20);
  ok(/Tidak ada permintaan perangkat yang menunggu/.test(d.getElementById('app').textContent), 'empty-state tampil saat tak ada permintaan');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
