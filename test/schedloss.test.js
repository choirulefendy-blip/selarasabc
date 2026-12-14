/* Reproduksi: HOD atur shift (sheet) -> autosave -> AJUKAN -> jadwal tidak boleh hilang. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function kind(sc){ if(!sc) return 'unset'; if(sc.type==='kerja') return 'kerja'; return sc.cuti?'cuti':(sc.leave||'libur'); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  var SERVER={};
  w.BACKEND='supabase'; w.hasRemoteStorage=function(){ return true; };
  w.remoteGet=function(k){ return Promise.resolve(SERVER[k]!==undefined?{value:SERVER[k]}:null); };
  w.remoteSet=function(k,v){ SERVER[k]=v; return Promise.resolve({key:k,value:v}); };
  w.storageSet=function(k,v){ SERVER[k]=v; return Promise.resolve({key:k,value:v}); };
  w.STATE.loaded=true; w.STATE.offline=false; w.STATE.loadError=false;
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };

  w.DB.employees=[
    {id:'H1',name:'Kepala',department:'Service',position:'Supervisor',active:true,properties:['Kaly']},
    {id:'E1',name:'Andi',department:'Service',position:'Staff',active:true,properties:['Kaly']}
  ];
  w.DB.departmentHods={Service:['H1']};
  w.DB.shiftPresets=[{id:'P1',name:'Pagi',start:'08:00',end:'16:00'}];
  w.DB.schedules={};
  SERVER.hrdb=JSON.stringify(w.DB);
  w.SESSION={role:'hod',empId:'H1'};
  w.STATE.view='schedule'; w.STATE.currentMonth='2026-12'; w.STATE.selectedHodDepartment='Service'; w.STATE.schedView='sheet';

  console.log('\n[1. Atur shift di spreadsheet -> autosave ke server]');
  w.render(); await sleep(30);
  d.querySelector('.ss-brush[data-brush="shift:P1"]').click(); await sleep(5);
  d.querySelector('.ss-cell[data-emp="E1"][data-day="5"]').click(); await sleep(5);
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='kerja','shift tersimpan di DB lokal');
  await sleep(850); // tunggu autosave debounce (700ms)
  var srv1=JSON.parse(SERVER.hrdb);
  ok(srv1.schedules && srv1.schedules['2026-12'] && kind(srv1.schedules['2026-12'].E1[5])==='kerja','shift tersimpan ke server (autosave)');

  console.log('\n[2. HOD menekan AJUKAN -> jadwal TETAP ada]');
  var btn=d.querySelector('[data-action="submit-department-schedule-for-approval"]');
  ok(!!btn,'tombol Ajukan ada');
  btn.click(); await sleep(60);
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='kerja','shift masih ada di DB setelah Ajukan');
  var srv2=JSON.parse(SERVER.hrdb);
  ok(kind(srv2.schedules['2026-12'].E1[5])==='kerja','shift masih ada di server setelah Ajukan');

  console.log('\n[3. Sinkron penuh (liveTick 30s) dari server lain -> jadwal tidak hilang]');
  await w.refreshLiveData(); await sleep(20);
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='kerja','shift bertahan setelah refresh penuh');

  console.log('\n[4. Aman-gagal: HOD dibatasi properti, tapi staf BELUM punya properti -> jadwal TIDAK lenyap]');
  w.DB.employees[1].properties=[]; // staf Andi belum diisi propertinya
  w.DB.departmentHodProps={Service:{H1:['Padi Heritage']}}; // HOD dibatasi PHM
  w.STATE.selectedHodProperty=null;
  w.render(); await sleep(20);
  var cellEmps={}; Array.prototype.forEach.call(d.querySelectorAll('.ss-cell'), function(td){ cellEmps[td.getAttribute('data-emp')]=true; });
  ok(cellEmps['E1'], 'staf tanpa properti TETAP tampil (tidak lenyap) saat HOD dibatasi properti');
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='kerja', 'shift staf itu tetap ada');

  console.log('\n[5. Staf yg propertinya beda tetap dipisah bila sudah diisi]');
  w.DB.employees[1].properties=['Kaly']; // Andi = Kaly, HOD dibatasi PHM
  w.render(); await sleep(20);
  var cellEmps2={}; Array.prototype.forEach.call(d.querySelectorAll('.ss-cell'), function(td){ cellEmps2[td.getAttribute('data-emp')]=true; });
  ok(!cellEmps2['E1'], 'staf berproperti Kaly TIDAK tampil untuk HOD properti PHM (pemisahan tetap jalan)');

  console.log('\n[6. Konfirmasi login MATI secara default]');
  w.DB.settings={};
  ok(w.deviceLimitOn()===false, 'tanpa setelan, batas perangkat MATI (staf langsung bisa login)');
  w.DB.settings={deviceLimit:true};
  ok(w.deviceLimitOn()===true, 'HR masih bisa menyalakannya bila mau');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
