/* Reproduksi bug: HOD sesuaikan shift -> di sisi HR jadwal balik "rata satu shift".
   Akar: merge jadwal dulu "isi hari kosong" saja, jadi nilai lama di HR tak pernah ditimpa edit baru HOD.
   Perbaikan: sel jadwal diberi stempel waktu (u); merge pakai "terbaru menang", sel tanpa stempel
   dianggap paling lama (aman dari clobber perangkat lama). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function sig(sc){ return sc ? (sc.type==='kerja' ? sc.start+'-'+sc.end : (sc.cuti?'cuti':(sc.leave||'libur'))) : 'unset'; }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };
  w.STATE.loaded=true; w.STATE.offline=false;

  w.DB.employees=[{id:'E1',name:'Andi',department:'Service',active:true}];
  w.DB.schedules={};
  w.SESSION={role:'hr'};

  console.log('\n[1. Edit sel jadwal diberi stempel waktu (u)]');
  w.schedSetCell('2026-12','E1',5,{type:'kerja',start:'07:00',end:'15:00'});
  ok(!!w.DB.schedules['2026-12'].E1[5].u,'schedSetCell menstempel sel (u ada)');

  console.log('\n[2. Sisi HR (punya versi lama/rata) menarik blob HOD -> shift baru HOD menang]');
  // HR lokal: hari 5 = rata 08:30-17:00 (stempel LAMA), hari 6 legacy tanpa stempel
  w.DB.schedules={'2026-12':{E1:{
    5:{type:'kerja',start:'08:30',end:'17:00',u:'2026-12-01T00:00:00.000Z'},
    6:{type:'kerja',start:'08:30',end:'17:00'}            // legacy, tanpa u
  }}};
  // Remote = blob HOD: hari 5 disesuaikan (stempel BARU), hari 7 hari baru
  var remote=JSON.parse(JSON.stringify(w.DB));
  remote.schedules={'2026-12':{E1:{
    5:{type:'kerja',start:'07:00',end:'15:00',u:'2026-12-10T09:00:00.000Z'},
    7:{type:'libur',cuti:true,u:'2026-12-10T09:00:00.000Z'}
  }}};
  w.mergeLiveData(remote);
  ok(sig(w.DB.schedules['2026-12'].E1[5])==='07:00-15:00','hari 5: shift baru HOD MENANG (bukan balik ke 08:30-17:00)');
  ok(sig(w.DB.schedules['2026-12'].E1[6])==='08:30-17:00','hari 6: sel lokal yang tak ada di remote tetap ada');
  ok(sig(w.DB.schedules['2026-12'].E1[7])==='cuti','hari 7: hari baru dari HOD ikut terisi');

  console.log('\n[3. Anti-clobber: sel remote tanpa stempel TIDAK menimpa edit baru lokal]');
  w.DB.schedules={'2026-12':{E1:{
    8:{type:'kerja',start:'07:00',end:'15:00',u:'2026-12-10T09:00:00.000Z'} // edit baru lokal (ada u)
  }}};
  var remote2=JSON.parse(JSON.stringify(w.DB));
  remote2.schedules={'2026-12':{E1:{
    8:{type:'kerja',start:'08:30',end:'17:00'}            // versi lama tanpa u dari perangkat lain
  }}};
  w.mergeLiveData(remote2);
  ok(sig(w.DB.schedules['2026-12'].E1[8])==='07:00-15:00','hari 8: edit baru lokal bertahan, tak ditimpa sel lama tanpa stempel');

  console.log('\n[4. Dua-duanya tanpa stempel (data lama murni): perilaku lama dipertahankan -> lokal menang]');
  w.DB.schedules={'2026-12':{E1:{9:{type:'kerja',start:'06:00',end:'14:00'}}}};
  var remote3=JSON.parse(JSON.stringify(w.DB));
  remote3.schedules={'2026-12':{E1:{9:{type:'kerja',start:'08:30',end:'17:00'}}}};
  w.mergeLiveData(remote3);
  ok(sig(w.DB.schedules['2026-12'].E1[9])==='06:00-14:00','hari 9: tanpa stempel, lokal dipertahankan (tak ada regresi)');

  console.log('\n[5. applyWeeklyPatternToMonth & apply-date juga menstempel]');
  w.DB.schedules={};
  w.applyWeeklyPatternToMonth(w.DB,'2026-12','E1',w.defaultWeekPattern());
  var someDay=Object.keys(w.DB.schedules['2026-12'].E1)[0];
  ok(!!w.DB.schedules['2026-12'].E1[someDay].u,'applyWeeklyPatternToMonth menstempel sel');

  console.log('\n'+pass+' ok, '+fail+' FAIL');
  process.exit(fail?1:0);
})();
