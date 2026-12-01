/* Tes: hash route publik (#aset/#ttd) tidak dihapus saat boot akun login -> kartu tampil. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/#aset/AST-ENG-001',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true;
  w.DB.employees=[{id:'H1',name:'Budi HOD',department:'Engineering',position:'Supervisor',active:true}];
  w.DB.departmentHods={Engineering:['H1']};
  w.DB.assets=[{id:'AS1',code:'AST-ENG-001',name:'AC Split Lobby',category:'Elektronik',dept:'Engineering',property:'Briggs Inn',condition:'baik',status:'dipakai',qty:1}];

  console.log('\n[Akun login scan QR aset]');
  w.SESSION={role:'hod',empId:'H1'};
  // simulasikan urutan boot: navRestoreView bisa set view lain, lalu openLinkFromHash
  w.STATE.view='dashboard';
  w.openLinkFromHash();
  ok(w.location.hash==='#aset/AST-ENG-001', 'hash #aset TIDAK dihapus saat boot akun login');
  w.render(); await sleep(20);
  ok(/AC Split Lobby/.test(d.getElementById('app').textContent) && w.assetPublicRoute().type==='asset', 'kartu aset tampil (bukan beranda) walau sudah login');

  console.log('\n[Hash menu biasa tetap dibersihkan & diarahkan]');
  w.location.hash='#dashboard';
  w.openLinkFromHash();
  ok(w.location.hash==='', 'hash menu internal tetap dibersihkan seperti semula');

  console.log('\n[Verifikasi TTD juga aman]');
  w.DB.signatures=[{id:'SG1',signerName:'SARI',kind:'Serah Terima',at:'2026-12-01T05:00:00.000Z',atText:'1 Desember 2026, 12.00 WIB',note:'ok',by:'HR'}];
  w.location.hash='#ttd/SG1';
  w.openLinkFromHash();
  ok(w.location.hash==='#ttd/SG1', 'hash #ttd tidak dihapus');
  w.render(); await sleep(20);
  ok(/Tanda Tangan Sah/.test(d.getElementById('app').textContent), 'halaman verifikasi TTD tampil untuk akun login');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
