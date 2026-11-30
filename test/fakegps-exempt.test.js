/* Tes: deteksi Fake GPS + opsi akun absen langsung tanpa verifikasi. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true; w.DB.settings=w.DB.settings||{};

  console.log('\n[Deteksi Fake GPS - heuristik]');
  // posisi normal (GPS asli): altitude ada, koordinat beda antar pembacaan
  var realPos={coords:{latitude:-7.98,longitude:112.63,accuracy:12,altitude:445,speed:0.2,heading:90,altitudeAccuracy:8},timestamp:Date.now()};
  var realPos2={coords:{latitude:-7.980001,longitude:112.630002,accuracy:11,altitude:445,speed:0.1,heading:90,altitudeAccuracy:8},timestamp:Date.now()};
  var rReal=w.detectFakeGps(realPos,realPos2);
  ok(rReal.suspected===false, 'GPS asli tidak ditandai sebagai Fake');

  // mock: koordinat identik, sensor kosong, akurasi bulat -> >=2 sinyal
  var fakePos={coords:{latitude:-6.2,longitude:106.8,accuracy:5,altitude:null,speed:null,heading:null,altitudeAccuracy:null},timestamp:Date.now()};
  var rFake=w.detectFakeGps(fakePos,fakePos);
  ok(rFake.suspected===true, 'lokasi mock (sensor kosong + statis) ditandai mencurigakan');

  // perangkat menandai mock -> strong
  var mockedPos={coords:{latitude:-6.2,longitude:106.8,accuracy:14,altitude:40,speed:0,heading:0,altitudeAccuracy:5,mocked:true},timestamp:Date.now()};
  var rStrong=w.detectFakeGps(mockedPos,null);
  ok(rStrong.strong===true && rStrong.suspected===true, 'flag mock perangkat -> terdeteksi kuat (akan diblokir)');

  console.log('\n[Setelan & helper]');
  w.DB.settings.fakeGpsDetect=false;
  ok(w.fakeGpsDetectOn()===false, 'deteksi Fake GPS bisa dimatikan HR');
  w.DB.settings.fakeGpsDetect=true;
  ok(w.fakeGpsDetectOn()===true, 'deteksi Fake GPS aktif');

  console.log('\n[Opsi akun: absen tanpa verifikasi]');
  w.DB.settings.attVerify=true;
  var empNormal={id:'E1',name:'Normal',attExempt:false};
  var empExempt={id:'E2',name:'Bebas',attExempt:true};
  ok(w.attVerifyRequiredFor(empNormal)===true, 'akun biasa tetap wajib verifikasi saat absen');
  ok(w.attVerifyRequiredFor(empExempt)===false, 'akun dengan opsi bebas bisa absen langsung tanpa verifikasi');
  w.DB.settings.attVerify=false;
  ok(w.attVerifyRequiredFor(empNormal)===false, 'jika verifikasi global dimatikan, semua bebas');

  console.log('\n[Form karyawan punya opsi exempt + Setelan punya toggle Fake GPS]');
  w.SESSION={role:'hr',empId:null};
  ok(/id="f_attExempt"/.test(w.employeeModalHtml({id:'E1',name:'X',attExempt:true})), 'form karyawan punya opsi absen tanpa verifikasi');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
