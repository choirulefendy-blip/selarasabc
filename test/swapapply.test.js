/* Tes: pengajuan tukar yang disetujui HR benar-benar mengubah jadwal (hari pilihan jadi libur). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function kind(sc){ if(!sc) return 'unset'; if(sc.type==='kerja') return 'kerja'; return sc.cuti?'cuti':(sc.leave||'libur'); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true; w.saveDB=function(){ return Promise.resolve(); };
  w.DB.employees=[{id:'E1',name:'Andi',department:'Service',active:true},{id:'E2',name:'Budi',department:'Service',active:true}];
  w.DB.settings={approveVerify:false};

  console.log('\n[Unit: tukar sendiri (self) — hari tujuan jadi libur]');
  w.DB.schedules={'2026-12':{E1:{5:{type:'kerja',start:'08:00',end:'16:00'},10:{type:'libur'}}}};
  var okSelf=w.applySwapToSchedule({empId:'E1',mode:'self',kind:'libur',myDate:'2026-12-10',toDate:'2026-12-05'});
  ok(okSelf===true,'applySwapToSchedule(self) mengembalikan true');
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='libur','hari tujuan (5 Des) kini LIBUR (tadinya kerja)');
  ok(kind(w.DB.schedules['2026-12'].E1[10])==='kerja','hari asal (10 Des) kini kerja (tadinya libur)');

  console.log('\n[Unit: tukar dengan rekan (peer)]');
  w.DB.schedules={'2026-12':{
    E1:{7:{type:'libur'},8:{type:'kerja',start:'08:00',end:'16:00'}},
    E2:{7:{type:'kerja',start:'08:00',end:'16:00'},8:{type:'libur'}}
  }};
  var okPeer=w.applySwapToSchedule({empId:'E1',peerEmpId:'E2',mode:'peer',kind:'libur',myDate:'2026-12-07',peerDate:'2026-12-08'});
  ok(okPeer===true,'applySwapToSchedule(peer) true');
  ok(kind(w.DB.schedules['2026-12'].E1[8])==='libur','E1 kini LIBUR di tanggal rekan (8 Des)');
  ok(kind(w.DB.schedules['2026-12'].E1[7])==='kerja','E1 kini kerja di tanggal asalnya (7 Des)');
  ok(kind(w.DB.schedules['2026-12'].E2[7])==='libur','E2 kini LIBUR di tanggal 7 Des');
  ok(kind(w.DB.schedules['2026-12'].E2[8])==='kerja','E2 kini kerja di tanggal 8 Des');

  console.log('\n[Integrasi: HR menekan Setujui -> status approved + jadwal berubah]');
  w.DB.schedules={'2026-12':{E1:{5:{type:'kerja',start:'08:00',end:'16:00'},10:{type:'libur'}}}};
  w.DB.swapRequests=[{id:'SW1',empId:'E1',mode:'self',kind:'libur',myDate:'2026-12-10',toDate:'2026-12-05',reason:'acara',status:'pending_hr',submittedAt:'2026-12-01T00:00:00.000Z'}];
  w.SESSION={role:'hr',empId:null,hrAccountId:null};
  w.STATE.view='swap-approval'; w.render(); await sleep(30);
  var btn=d.querySelector('[data-action="swap-approve"][data-id="SW1"]');
  ok(!!btn,'tombol Setujui muncul di halaman persetujuan HR');
  if(btn){ btn.click(); await sleep(40); }
  var req=w.DB.swapRequests[0];
  ok(req.status==='approved','status pengajuan jadi approved');
  ok(req.applied===true,'ditandai applied=true');
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='libur','hari yang dipilih (5 Des) kini LIBUR — tidak lagi dianggap masuk');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
