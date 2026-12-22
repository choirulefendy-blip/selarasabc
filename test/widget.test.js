/* Preset shift baru + data widget Android 2x2 */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.confirm=function(){return true;}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };
  var D=w.DB, P=function(n){ return D.shiftPresets.filter(function(p){return p.name===n;}); };

  console.log('\n[1. Preset shift]');
  [['Shift M6','06:00','14:00'],['Shift M8','08:00','16:00'],['Shift MD10','10:00','18:00'],['Shift E13','13:00','21:00'],['Shift N10','22:00','06:00']].forEach(function(x){
    var p=P(x[0]); ok(p.length===1 && p[0].start===x[1] && p[0].end===x[2], x.join(' ')); });
  ok(P('Shift 1').length===1, 'preset lama tetap ada');
  ok(w.schedCrossesMidnight({type:'kerja',start:'22:00',end:'06:00'}), 'N10 dikenali sebagai shift malam');
  D.shiftPresets=D.shiftPresets.filter(function(p){return p.id!=='sp-m8';}); w.runDBMigrations();
  ok(!P('Shift M8').length, 'preset yang dihapus HR tidak dibuat ulang');
  delete D.settings.shiftSeed; D.shiftPresets=[{id:'X',name:'shift  m6',start:'06:30',end:'14:00'}]; w.runDBMigrations();
  ok(D.shiftPresets.filter(function(p){return /m6/i.test(p.name);}).length===1 && D.shiftPresets[0].start==='06:00', 'nama yang sudah ada tidak digandakan, jamnya disesuaikan');

  console.log('\n[2. Data widget staf]');
  D.employees.push({id:'E1',name:'Budi',username:'budi',password:'rahasia',department:'Front Office',properties:[],active:true},{id:'E2',name:'Sari',username:'sari',department:'Front Office',properties:[],active:true});
  D.schedules['2026-12']={E1:{22:{type:'kerja',start:'22:00',end:'06:00'},23:{type:'libur'},24:{type:'kerja',start:'06:00',end:'14:00'}}};
  D.attendance['2026-12']={E1:{22:{checkIn:'21:55'}}};
  D.todos=[{id:'T1',ownerId:'E1',title:'Cek genset',status:'todo',due:'2026-12-20'},{id:'T2',ownerId:'E1',title:'Laporan',status:'doing'},{id:'T3',ownerId:'E1',title:'x',status:'done'}];
  D.leaveRequests=[{id:'L1',empId:'E1',status:'pending_hod'},{id:'L2',empId:'E2',status:'pending_hr'}];
  w.SESSION={role:'staff',empId:'E1'};
  var now=new w.Date(2026,11,23,1,0), p=w.widgetPayload(now);
  ok(p.days.length===16 && p.days[0].d==='2026-12-22' && p.days[0].s==='22:00' && p.days[0].n==='Shift N10', 'jadwal mulai kemarin, 16 hari, dengan nama preset');
  ok(p.days[1].k==='libur' && p.days[2].s==='06:00', 'hari ini libur, besok M6');
  ok(p.timer.d==='2026-12-22' && p.timer.i===new Date(2026,11,22,21,55).getTime() && !p.timer.o, 'timer shift malam lewat 00:00 tetap berjalan');
  D.attendance['2026-12'].E1[22]={checkIn:'00:20',checkOut:'06:05'}; p=w.widgetPayload(new w.Date(2026,11,22,23,0));
  ok(p.timer.i===new Date(2026,11,23,0,20).getTime() && p.timer.o===new Date(2026,11,23,6,5).getTime(), 'masuk telat setelah 00:00 jatuh di tanggal berikutnya');
  ok(p.board.open===2 && p.board.top[0].t==='Cek genset', 'board: 2 tugas aktif, yang terlambat di atas');
  ok(p.appr.mode==='mine' && p.appr.total===1, 'staf melihat pengajuannya sendiri');
  ok(JSON.stringify(p).indexOf('rahasia')===-1 && JSON.stringify(p).indexOf('Sari')===-1, 'tidak ada password / nama orang lain');

  console.log('\n[3. HR & HOD]');
  w.SESSION={role:'hr',empId:null}; p=w.widgetPayload(now);
  ok(p.appr.mode==='approve' && p.appr.total===1 && p.links.approval==='leave-approval', 'HR: 1 cuti menunggu HR');
  ok(p.days[1].k==='tim' && p.team && p.timer===null, 'HR: jadwal & kehadiran tim');
  D.departmentHods={'Front Office':['E2']}; w.SESSION={role:'hod',empId:'E2'}; p=w.widgetPayload(now);
  ok(p.appr.total===1 && p.appr.rows[0].v==='leave-request', 'HOD: cuti tim menunggu HOD');

  console.log('\n[4. Jembatan native]');
  var sent=[],cleared=0,cb=null;
  w.Capacitor={isNativePlatform:function(){return true;},Plugins:{SelarasWidget:{set:function(o){sent.push(o);return Promise.resolve();},clear:function(){cleared++;return Promise.resolve();},addListener:function(e,f){cb=f;},getLink:function(){return Promise.resolve({link:'todo'});},pin:function(){return Promise.resolve({ok:true});}}}};
  w.STATE.loaded=true; w.STATE.view='dashboard'; w.APP_VERSION='dev'; w.render(); await sleep(1100);
  ok(w.STATE.view==='todo', 'ketuk widget saat aplikasi tertutup: membuka Selaras Board');
  ok(sent.length===1 && JSON.parse(sent[0].data).role==='hod', 'data terkirim sekali (debounce)');
  w.render(); await sleep(1000); ok(sent.length===1, 'data sama tidak dikirim ulang');
  cb({link:'checkin'}); ok(w.STATE.view==='checkin', 'ketuk widget saat aplikasi terbuka');
  cb({link:'payroll'}); ok(w.STATE.view==='checkin', 'halaman di luar hak akses ditolak');
  ok((w.renderNotifSettingsPage().match(/data-action="widget-pin"/g)||[]).length===5, 'kartu pasang 5 widget');
  var b=w.document.createElement('button'); b.setAttribute('data-action','logout'); w.document.body.appendChild(b); b.click();
  await sleep(1000); ok(cleared===1 && !w.SESSION.role, 'logout mengosongkan widget');
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})();
