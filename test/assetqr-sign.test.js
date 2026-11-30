/* Tes: QR aset deep-link + halaman info publik, tanda tangan teraudit + verifikasi. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function click(w,sel){ var el=typeof sel==='string'?w.document.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.confirm=function(){return true;}; await sleep(400);
  var d=w.document;
  w.STATE.offline=false; w.STATE.loadError=false; w.STATE.loaded=true;
  w.saveDB=function(){ return Promise.resolve(true); };
  w.SESSION={role:'hr',empId:null};
  w.DB.assets=[{id:'AS1',code:'AST-ENG-001',name:'AC Split 1PK Lobby',category:'Lainnya',dept:'Engineering',property:'Briggs Inn',location:'Lobby',condition:'baik',status:'dipakai',qty:1}];
  w.DB.signatures=[];

  console.log('\n[QR aset = deep link]');
  ok(w.assetQrUrl('AST-ENG-001')==='https://abcselaras.my.id/web/#aset/AST-ENG-001', 'QR aset berisi URL deep-link #aset/kode');
  var dh = w.assetDetailHtml(w.DB.assets[0]);
  ok(html.indexOf('idcQrSvg(assetQrUrl(a.code)')!==-1, 'QR detail & label aset memakai URL deep-link');
  ok(/data-action="as-sign-open"/.test(dh), 'detail aset punya tombol Tanda Tangan / Serah Terima');

  console.log('\n[Scan menuju aset]');
  ok(w.assetByCode('ast-eng-001') && w.assetByCode('ast-eng-001').id==='AS1', 'cari aset berdasarkan kode (case-insensitive)');

  console.log('\n[Halaman info publik saat QR discan]');
  w.location.hash='#aset/AST-ENG-001'; w.SESSION={}; w.render(); await sleep(20);
  var pubTxt=d.getElementById('app').textContent;
  ok(w.assetPublicRoute() && w.assetPublicRoute().type==='asset', 'route publik aset terdeteksi');
  ok(/AC Split 1PK Lobby/.test(pubTxt) && /Briggs Inn/.test(pubTxt) && /tidak ditemukan/.test(pubTxt)===false, 'scan QR menampilkan data aset tanpa login');
  // QR tidak dikenal
  w.location.hash='#aset/NGAWUR-999'; w.render(); await sleep(20);
  ok(/tidak ditemukan/.test(d.getElementById('app').textContent), 'kode aset tak dikenal memberi pesan tidak ditemukan');

  console.log('\n[Tanda tangan teraudit]');
  w.location.hash=''; w.SESSION={role:'hr',empId:null};
  w.openModal(w.assetSignModalHtml(w.DB.assets[0]));
  ok(!!d.getElementById('sg_note'), 'form tanda tangan tampil');
  d.getElementById('sg_name').value='BUDI SANTOSO';
  d.getElementById('sg_note').value='Menerima 1 unit dalam kondisi baik';
  if(d.getElementById('sg_kind')) d.getElementById('sg_kind').value='Serah Terima';
  click(w,'[data-action="as-sign-save"][data-id="AS1"]'); await sleep(60);
  var sig=(w.DB.signatures||[])[0];
  ok(sig && sig.signerName==='BUDI SANTOSO' && sig.assetCode==='AST-ENG-001' && sig.atText && sig.at, 'tanda tangan tersimpan dengan nama, tanggal & jam');
  ok(w.DB.assets[0].history.some(function(h){ return h.type==='Tanda Tangan'; }), 'tanda tangan tercatat di riwayat aset (audit trail)');
  ok(w.signQrUrl(sig.id).indexOf('#ttd/')!==-1, 'QR tanda tangan berisi URL verifikasi #ttd/id');

  console.log('\n[Halaman verifikasi tanda tangan]');
  w.location.hash='#ttd/'+sig.id; w.SESSION={}; w.render(); await sleep(20);
  var vTxt=d.getElementById('app').textContent;
  ok(w.assetPublicRoute().type==='sign', 'route verifikasi tanda tangan terdeteksi');
  ok(/Tanda Tangan Sah/.test(vTxt) && /BUDI SANTOSO/.test(vTxt) && /DIAUDIT secara otomatis/.test(vTxt), 'verifikasi menampilkan nama + pernyataan sah & teraudit Selaras');
  ok(/Menerima 1 unit/.test(vTxt) && new RegExp(w.sgVerifyCode(sig.id)).test(vTxt), 'verifikasi memuat keterangan & kode verifikasi');
  // id palsu
  w.location.hash='#ttd/PALSU123'; w.render(); await sleep(20);
  ok(/tidak ditemukan/.test(d.getElementById('app').textContent), 'tanda tangan palsu ditolak');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
