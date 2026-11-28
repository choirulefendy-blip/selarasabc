/* Tes: staf bisa lihat jadwal staf lain sedepartemen + HOD (hanya-baca). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  var d=w.document;
  w.STATE.loaded=true; w.STATE.currentMonth='2026-11';
  w.DB.employees=[
    {id:'ME',name:'Sari Staff',username:'sari',department:'Service',position:'Waiter',active:true},
    {id:'CO',name:'Agus Staff',username:'agus',department:'Service',position:'Waiter',active:true},
    {id:'HOD',name:'Budi Manajer',username:'budi',department:'Service',position:'Supervisor',active:true},
    {id:'OTH',name:'Dina Lain',username:'dina',department:'Kitchen',position:'Cook',active:true}
  ];
  w.DB.departmentHods={Service:['HOD']};
  w.DB.schedules={'2026-11':{
    ME:{1:{type:'kerja',start:'08:00',end:'16:00'}},
    CO:{1:{type:'kerja',start:'09:00',end:'17:00'}},
    HOD:{1:{type:'kerja',start:'08:00',end:'17:00'}}
  }};
  w.SESSION={role:'staff',empId:'ME'};
  w.STATE.view='my-schedule'; w.render(); await sleep(30);
  var txt=d.getElementById('app').textContent;

  ok(/Jadwal Tim Service/.test(txt), 'muncul kartu Jadwal Tim departemen staf');
  ok(/Agus Staff/.test(txt), 'staf melihat jadwal rekan sedepartemen (Agus)');
  ok(/Budi Manajer/.test(txt), 'staf melihat jadwal HOD (Budi)');
  ok(/beserta HOD \(Budi Manajer\)/.test(txt), 'HOD disebut di keterangan kartu');
  ok(!/Dina Lain/.test(txt), 'staf TIDAK melihat karyawan departemen lain (Dina/Kitchen)');

  // hanya-baca: tidak ada aksi edit jadwal pada kartu tim
  var hasEditAction = !!d.querySelector('[data-action="open-date-schedule-editor"]');
  ok(!hasEditAction, 'jadwal tim untuk staf bersifat hanya-baca (tanpa tombol edit)');

  // HOD yang departemennya berbeda tetap tampil
  w.DB.employees.push({id:'HOD2',name:'Eka Kepala',username:'eka',department:'Management',position:'Manager',active:true});
  w.DB.departmentHods={Service:['HOD2']};
  w.render(); await sleep(20);
  ok(/Eka Kepala/.test(d.getElementById('app').textContent), 'HOD dengan departemen pribadi berbeda tetap tampil di tim');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
