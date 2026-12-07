/* Tes: input jadwal gaya spreadsheet (paint grid) — pilih kuas, ketuk sel -> jadwal tertulis. */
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
  w.DB.employees=[
    {id:'H1',name:'Kepala Service',department:'Service',position:'Supervisor',active:true},
    {id:'E1',name:'Andi',department:'Service',position:'Staff',active:true},
    {id:'E2',name:'Budi',department:'Service',position:'Staff',active:true}
  ];
  w.DB.departmentHods={Service:['H1']};
  w.DB.shiftPresets=[{id:'P1',name:'Pagi',start:'08:00',end:'16:00'},{id:'P2',name:'Siang',start:'14:00',end:'22:00'}];
  w.DB.schedules={};
  w.SESSION={role:'hod',empId:'H1'};
  w.STATE.currentMonth='2026-12'; w.STATE.selectedHodDepartment='Service'; w.STATE.schedView='sheet';
  w.STATE.view='schedule';

  console.log('\n[Unit: schedBrushToCell]');
  ok(w.schedBrushToCell('libur').type==='libur','kuas libur -> libur');
  ok(w.schedBrushToCell('cuti').cuti===true,'kuas cuti -> libur+cuti');
  ok(w.schedBrushToCell('sakit').leave==='sakit','kuas sakit -> leave sakit');
  var kc=w.schedBrushToCell('shift:P1'); ok(kc&&kc.type==='kerja'&&kc.start==='08:00','kuas shift:P1 -> kerja 08:00');
  ok(w.schedBrushToCell('unset')===undefined,'kuas kosongkan -> undefined');

  console.log('\n[Render: palette + grid tampil]');
  w.render(); await sleep(30);
  ok(!!d.querySelector('.ss-palette'),'palette kuas tampil');
  ok(d.querySelectorAll('.ss-cell').length>=3*28,'grid sel tampil (banyak sel)');
  ok(!!d.querySelector('.ss-brush[data-brush="shift:P1"]'),'kuas shift Pagi ada di palette');
  ok(!!d.querySelector('.ss-colh[data-day="3"]'),'judul kolom tanggal bisa diklik');

  console.log('\n[Ketuk sel dengan kuas Libur -> tertulis libur]');
  d.querySelector('.ss-brush[data-brush="libur"]').click(); await sleep(5);
  ok(w.STATE.schedBrush==='libur','kuas aktif = libur');
  var cell=d.querySelector('.ss-cell[data-emp="E1"][data-day="5"]'); cell.click(); await sleep(5);
  ok(kind(w.DB.schedules['2026-12'].E1[5])==='libur','sel E1 tgl 5 jadi libur setelah diketuk');

  console.log('\n[Isi baris: seluruh bulan satu orang jadi shift Pagi]');
  d.querySelector('.ss-brush[data-brush="shift:P1"]').click(); await sleep(5);
  d.querySelector('.ss-rowfill[data-emp="E2"]').click(); await sleep(5);
  var e2=w.DB.schedules['2026-12'].E2||{}; var daysFilled=Object.keys(e2).filter(function(dd){ return e2[dd]&&e2[dd].type==='kerja'&&e2[dd].start==='08:00'; }).length;
  ok(daysFilled>=28,'seluruh hari E2 terisi shift Pagi ('+daysFilled+' hari)');

  console.log('\n[Isi kolom: satu tanggal untuk semua orang]');
  d.querySelector('.ss-brush[data-brush="libur"]').click(); await sleep(5);
  d.querySelector('.ss-colh[data-day="25"]').click(); await sleep(5);
  var allLiburD25=['H1','E1','E2'].every(function(id){ return kind((w.DB.schedules['2026-12'][id]||{})[25])==='libur'; });
  ok(allLiburD25,'tgl 25 jadi libur untuk semua staf (isi kolom)');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
