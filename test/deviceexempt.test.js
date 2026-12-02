/* Tes: HR bisa membebaskan batas perangkat per-karyawan -> gerbang login langsung lolos. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true;
  w.DB.settings=w.DB.settings||{}; w.DB.settings.deviceLimit=true;
  w.DB.employees=[{id:'E1',name:'Afrizal',department:'Finance',active:true,username:'afrizal'}];
  // sudah ada 1 perangkat desktop disetujui -> perangkat desktop baru akan diblok
  w.DB.loginDevices={'emp:E1':{'dev-lama':{status:'approved',cls:'desktop',loginAt:'2026-12-01T00:00:00.000Z'}}};
  w.currentDeviceId=function(){ return 'dev-baru'; };
  w.deviceCurrentClass=function(){ return 'desktop'; };

  console.log('\n[Tanpa pembebasan: perangkat baru sejenis diblok]');
  var g1=w.deviceLoginGate('E1');
  ok(g1 && g1.ok===false, 'gerbang memblok perangkat baru saat batas aktif (butuh persetujuan HR)');

  console.log('\n[HR membebaskan batas perangkat lewat tombol di profil karyawan]');
  // simulasikan aksi tombol device-exempt-toggle
  var emp=w.getEmployee('E1'); emp.deviceExempt=true;
  var g2=w.deviceLoginGate('E1');
  ok(g2 && g2.ok===true, 'setelah dibebaskan, gerbang langsung lolos tanpa persetujuan');

  console.log('\n[Dinyalakan lagi batasnya: kembali diblok]');
  emp.deviceExempt=false;
  var g3=w.deviceLoginGate('E1');
  ok(g3 && g3.ok===false, 'mengaktifkan kembali batas perangkat memblok lagi perangkat baru');

  console.log('\n[Render kartu & checkbox form mengenali status bebas batas]');
  emp.deviceExempt=true;
  var card=w.renderDeviceExemptCard(emp);
  ok(/Sedang bebas batas/.test(card) && /Aktifkan lagi batas perangkat/.test(card), 'kartu profil menampilkan status bebas batas + tombol aktifkan lagi');
  emp.deviceExempt=false;
  ok(/Bebaskan batas perangkat/.test(w.renderDeviceExemptCard(emp)), 'kartu menampilkan tombol bebaskan saat batas masih aktif');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
