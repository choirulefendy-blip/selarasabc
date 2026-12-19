/* Fitur: (1) gerbang wajib-update default aktif, (2) cap timestamp+lokasi pada foto absen,
   (3) timestamp lengkap (ISO) tersimpan di catatan absen. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };

  console.log('\n[1. Gerbang wajib-update AKTIF secara default (opt-out)]');
  w.DB.settings={}; ok(w.forceUpdateOn()===true,'default: forceUpdateOn true walau belum diset');
  w.DB.settings={forceUpdate:false}; ok(w.forceUpdateOn()===false,'HR bisa mematikan (forceUpdate=false)');
  w.DB.settings={forceUpdate:true}; ok(w.forceUpdateOn()===true,'eksplisit true tetap aktif');

  console.log('\n[1b. forceUpdateBlocked: aplikasi lama (native) diblokir bila ada update]');
  w.isNativeApp=function(){ return true; };
  w.APP_VERSION='1.0.0';
  w.DB.settings={}; w.STATE.updateInfo={sha:'deadbeef'};
  ok(w.forceUpdateBlocked()===true,'native + ada versi baru + default-on -> diblokir');
  w.DB.settings={forceUpdate:false};
  ok(w.forceUpdateBlocked()===false,'HR matikan -> tidak diblokir');
  w.DB.settings={minAppVersion:'2.0.0'};
  ok(w.forceUpdateBlocked()===true,'versi 1.0.0 < minimum 2.0.0 -> diblokir');
  w.DB.settings={minAppVersion:'1.0.0'};
  ok(w.forceUpdateBlocked()===false,'versi == minimum -> tidak diblokir');
  // render layar blok
  w.DB.settings={}; w.STATE.updateInfo={sha:'deadbeef',version:'3'};
  var blockHtml=w.renderForceUpdate();
  ok(/Wajib Perbarui Aplikasi/.test(blockHtml) && /force-update-download/.test(blockHtml),'layar blok satu-layar punya judul & tombol unduh');

  console.log('\n[2. Baris cap foto: tanggal, jam(detik), lokasi]');
  var now=new Date(2026,11,19,17,25,3); // 19 Des 2026 17:25:03
  var lines=w.checkinStampLines(now, {lat:-7.98123, lng:112.63011, accuracy:12});
  ok(/2026/.test(lines[0]) && /17:25:03/.test(lines[0]) && /WIB/.test(lines[0]),'baris 1: tanggal + jam:menit:detik + WIB');
  ok(/-7\.98123/.test(lines[1]) && /112\.63011/.test(lines[1]) && /12 m/.test(lines[1]),'baris 2: koordinat + akurasi');
  ok(lines.indexOf('ABC Selaras')!==-1,'ada label ABC Selaras');
  var linesNoLoc=w.checkinStampLines(now, null);
  ok(linesNoLoc.some(function(x){return /belum terdeteksi/.test(x);}),'tanpa lokasi: tetap ditandai "belum terdeteksi"');

  console.log('\n[2b. drawPhotoStamp menggambar band + semua baris teks]');
  var calls={rect:0,texts:[]};
  var fakeCtx={ save:function(){},restore:function(){},fillRect:function(){calls.rect++;},
    fillText:function(t){calls.texts.push(t);}, measureText:function(t){return {width:t.length*6};}, set font(v){}, get font(){return '';}, set fillStyle(v){}, set textBaseline(v){} };
  w.drawPhotoStamp(fakeCtx, 480, 640, lines);
  ok(calls.rect>=1,'band latar digambar (fillRect)');
  ok(lines.every(function(L){ return calls.texts.indexOf(L)!==-1; }),'semua baris cap tergambar sebagai teks');

  console.log('\n[2c. captureFromVideo meneruskan stampLines ke drawPhotoStamp]');
  var spy=0, origDraw=w.drawPhotoStamp; w.drawPhotoStamp=function(){ spy++; };
  var origCreate=d.createElement.bind(d);
  d.createElement=function(tag){ if(tag==='canvas'){ return {width:0,height:0,getContext:function(){return {drawImage:function(){}};},toDataURL:function(){return 'data:image/jpeg;base64,AAA';}}; } return origCreate(tag); };
  var vid={videoWidth:480,videoHeight:640};
  var r1=w.captureFromVideo(vid,480,0.6,['halo']);
  ok(spy===1 && r1==='data:image/jpeg;base64,AAA','dengan stampLines -> drawPhotoStamp dipanggil');
  spy=0; w.captureFromVideo(vid,480,0.6);
  ok(spy===0,'tanpa stampLines -> tidak ada cap (foto non-absen tak terpengaruh)');
  d.createElement=origCreate; w.drawPhotoStamp=origDraw;

  console.log('\n[3. Catatan absen menyimpan timestamp ISO lengkap]');
  // Verifikasi lewat kode sumber bahwa checkInAt/checkOutAt ditulis dengan ISO
  var src=html;
  ok(/rec\.checkInAt = nowCk\.toISOString\(\)/.test(src),'checkInAt = ISO lengkap disimpan');
  ok(/rec\.checkOutAt = nowCk\.toISOString\(\)/.test(src),'checkOutAt = ISO lengkap disimpan');

  console.log('\n'+pass+' ok, '+fail+' FAIL');
  process.exit(fail?1:0);
})();
