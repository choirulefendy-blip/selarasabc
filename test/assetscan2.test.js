/* Tes: kartu aset hasil scan bisa diubah oleh yg berakses (view-only utk lainnya) + verifikasi sign. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function click(w,sel){ var el=typeof sel==='string'?w.document.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true; w.saveDB=function(){ return Promise.resolve(true); };
  w.DB.employees=[{id:'H1',name:'Budi HOD',department:'Engineering',position:'Supervisor',active:true}];
  w.DB.departmentHods={Engineering:['H1']};
  w.DB.assets=[{id:'AS1',code:'AST-ENG-001',name:'AC Split 1PK',category:'Lainnya',dept:'Engineering',property:'Briggs Inn',location:'Lobby',condition:'baik',status:'dipakai',qty:1,price:3000000}];

  console.log('\n[Scan tanpa login -> view only + tombol masuk]');
  w.location.hash='#aset/AST-ENG-001'; w.SESSION={}; w.render(); await sleep(20);
  var t1=d.getElementById('app').textContent;
  ok(/AC Split 1PK/.test(t1), 'kartu aset tampil saat discan');
  ok(!d.getElementById('pa_status') && d.querySelector('[data-action="pub-go-login"]'), 'tanpa login: tidak ada panel ubah, ada tombol Masuk');

  console.log('\n[Scan login tanpa akses -> view only]');
  // HR akun lain? pakai staff tanpa akses aset
  w.DB.employees.push({id:'S9',name:'Staff Lain',department:'Service',position:'Waiter',active:true});
  w.SESSION={role:'staff',empId:'S9'}; w.render(); await sleep(20);
  ok(!d.getElementById('pa_status') && /tidak memiliki akses/.test(d.getElementById('app').textContent), 'login tanpa akses: hanya lihat');

  console.log('\n[Scan login berakses (HOD dept) -> bisa ubah]');
  w.SESSION={role:'hod',empId:'H1'}; w.render(); await sleep(20);
  ok(!!d.getElementById('pa_status') && !!d.getElementById('pa_cond') && d.querySelector('[data-action="pub-asset-save"]'), 'HOD berakses: panel ubah cepat muncul');
  d.getElementById('pa_status').value='perbaikan';
  d.getElementById('pa_cond').value='rusak_ringan';
  d.getElementById('pa_loc').value='Gudang';
  click(w,'[data-action="pub-asset-save"][data-id="AS1"]'); await sleep(40);
  var a=w.assetByCode('AST-ENG-001');
  ok(a.status==='perbaikan' && a.condition==='rusak_ringan' && a.location==='Gudang', 'perubahan status/kondisi/lokasi tersimpan dari kartu scan');
  ok((a.history||[]).some(function(x){ return /scan QR/.test(x.type); }), 'perubahan tercatat di riwayat aset');

  console.log('\n[HR selalu berakses]');
  w.SESSION={role:'hr',empId:null}; w.render(); await sleep(20);
  ok(!!d.getElementById('pa_status'), 'HR dapat mengubah aset dari kartu scan');

  console.log('\n[Verifikasi Sign diperkuat]');
  w.DB.signatures=[{id:'SG1',signerName:'SARI',kind:'Serah Terima',subject:'Serah terima aset',at:'2026-11-30T05:00:00.000Z',atText:'30 November 2026, 12.00 WIB',note:'Terima 1 unit',by:'HR Admin'}];
  w.location.hash='#ttd/SG1'; w.SESSION={}; w.render(); await sleep(20);
  var tv=d.getElementById('app').textContent;
  ok(/Tanda Tangan Sah/.test(tv) && /DIAUDIT secara otomatis/.test(tv) && /tidak dapat diubah atau dipalsukan/.test(tv), 'halaman verifikasi sign memuat deskripsi audit yang jelas');
  ok(new RegExp('Kode Verifikasi '+w.sgVerifyCode('SG1')).test(tv), 'kode verifikasi ditampilkan di deskripsi');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
