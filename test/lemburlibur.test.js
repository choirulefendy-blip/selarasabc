/* Tes: absen di hari yang tertera Libur -> staf ditanya dulu -> pengajuan lembur (HOD -> HR), maksimal 4 jam. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abc.test/',runScripts:'dangerously',pretendToBeVisual:true}), w=dom.window, d=w.document;
  w.console.error=function(){}; w.scrollTo=function(){}; w.HTMLElement.prototype.scrollTo=function(){}; w.confirm=function(){return true;};
  await sleep(400); w.chatPoll=function(){}; w.liveTick=function(){return Promise.resolve(false);};
  var Real=w.Date, NOW=0; function F(){ if(!(this instanceof F)) return new Real(NOW).toString(); if(!arguments.length) return new Real(NOW); return new (Function.prototype.bind.apply(Real,[null].concat([].slice.call(arguments))))(); }
  F.now=function(){return NOW;}; F.UTC=Real.UTC; F.parse=Real.parse; F.prototype=Real.prototype; w.Date=F;
  function at(day,hm,mo){ var a=hm.split(':'); NOW=new Real(mo===0?2027:2026, mo===0?0:11, day, +a[0], +a[1]).getTime(); }
  function app(){ return d.getElementById('app').textContent; }
  async function click(sel){ var el=typeof sel==='string'?d.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); await sleep(130); }
  function as(role,id,view){ w.SESSION={role:role,empId:id,hrAccountId:null}; w.STATE.view=view; w.render(); }
  async function absen(id,type){ as(w.getHodDepartments(id).length?'hod':'staff',id,'checkin'); w.CHECKIN_DRAFT.photoDataUrl='data:image/jpeg;base64,AAAA'; w.CHECKIN_DRAFT.location={lat:-7.9,lng:112.6,accuracy:9}; w.CHECKIN_DRAFT.locationStatus='ok'; w.CHECKIN_DRAFT.condition='sehat';
    if(type==='out') w.addRekapEntry(id,{title:'Bantu event keluarga',date:w.shiftDayISO(id),status:'done'});
    var b=d.createElement('button'); b.setAttribute('data-action','submit-checkin'); b.setAttribute('data-type',type); d.body.appendChild(b); await click(b); b.remove(); await sleep(150); }
  function emp(id,name,dep){ return {id:id,empCode:id,name:name,position:'Staff',department:dep||'Kitchen',properties:[],joinDate:'2025-01-01',active:true,username:id,password:'p',baseSalary:1}; }
  var D=w.DB; D.settings.attVerify=false; D.settings.approveVerify=false; D.officeLocations=[]; D.banners=[];
  D.employees=[emp('S1','Sari'),emp('S2','Sigit'),emp('S3','Santi'),emp('H1','Hana'),emp('N1','Nina','Admin')]; D.departmentHods={Kitchen:['H1']};
  D.overtimeRequests=[]; D.notifications=[]; D.leaveRequests=[]; D.phRequests=[]; D.holidays=[]; D.attendance={'2026-12':{},'2027-01':{}}; D.todos=[];
  var L={type:'libur'}, K={type:'kerja',start:'08:00',end:'16:00'}, N={type:'kerja',start:'22:00',end:'06:00'};
  D.schedules={'2026-12':{S1:{20:L,28:L,29:K,30:L},S2:{28:K,29:{type:'libur',cuti:true},30:{type:'libur',leave:'ph'}},S3:{28:L,29:N},H1:{28:L},N1:{28:L}},'2027-01':{S1:{1:L}}};
  function ot(id,iso){ return D.overtimeRequests.filter(function(r){return r.empId===id && r.date===iso;}); }
  function notif(id,re){ return D.notifications.some(function(n){ return (id==='hr'?n.audience.type==='hr':n.audience.empId===id) && re.test(n.message); }); }

  function modal(){ return d.getElementById('modalRoot').textContent; }
  function askBtn(root,kind,id,iso){ return d.querySelector(root+' [data-action="ot-ask-'+kind+'"][data-id="OTL-'+id+'-'+iso+'"]'); }
  async function jawab(kind,id,iso){ w.closeModal(); as(w.getHodDepartments(id).length?'hod':'staff',id,'overtime-request'); await click(askBtn('#app',kind,id,iso)); await sleep(150); }

  console.log('\n[Staf dikonfirmasi dulu]');
  at(28,'08:55'); as('staff','S1','checkin'); ok(/Jadwalmu hari ini libur/.test(app()) && /kamu akan ditanya apakah ini diajukan sebagai lembur \(maksimal 4 jam\)/.test(app()), 'halaman Absen menjelaskan sebelum absen');
  await absen('S1','in'); ok(!w.otAskList('S1').length && !modal().trim(), 'baru absen masuk: belum ditanya');
  at(28,'14:55'); await absen('S1','out');
  ok(!ot('S1','2026-12-28').length && !notif('H1',/Sari/), 'absen pulang: BELUM ada pengajuan & HOD belum diberi tahu');
  ok(/Ajukan sebagai lembur\?/.test(modal()) && /08:55.14:55 \(6 jam\)/.test(modal()) && /paling banyak 4 jam/.test(modal()) && /Ajukan 4 Jam/.test(modal()), 'langsung muncul pertanyaan: kerja 6 jam, diajukan 4 jam');
  ok(notif('S1',/Konfirmasi dulu/), 'staf juga dapat notifikasi');
  w.closeModal(); w.otAskTick(); w.otAskTick(); await sleep(50); ok(!ot('S1','2026-12-28').length && D.notifications.filter(function(n){return n.audience.empId==='S1' && /Konfirmasi dulu/.test(n.message);}).length===1, 'ditutup tanpa menjawab: tetap tidak diajukan, notifikasi hanya sekali');
  as('staff','S1','checkin'); ok(askBtn('#app','yes','S1','2026-12-28') && /Menunggu konfirmasimu/.test(app()), 'halaman Absen: kartu konfirmasi masih ada');
  as('staff','S1','dashboard'); ok(askBtn('#app','yes','S1','2026-12-28') && askBtn('#app','no','S1','2026-12-28'), 'Beranda: kartu konfirmasi ada');
  as('staff','S2','dashboard'); ok(!askBtn('#app','yes','S1','2026-12-28'), 'tidak tampil ke staf lain');
  at(29,'07:00'); await jawab('yes','S1','2026-12-28'); var r=ot('S1','2026-12-28')[0];
  ok(r && r.durationHours===4 && r.workedHours===6 && r.startTime==='08:55' && r.endTime==='14:55' && r.status==='pending_hod' && r.confirmedAt, 'dijawab Ya esok harinya: diajukan 4 jam (kerja 6 jam) ke HOD');
  ok(/Bantu event keluarga/.test(r.description) && notif('H1',/Sari masuk di hari liburnya.*mengajukan lembur 4 jam/), 'uraian berisi Rekap Kerja, HOD diberi tahu');
  ok(!w.otAskList('S1').length && !askBtn('#app','yes','S1','2026-12-28'), 'tidak ditanya lagi');
  as('hod','H1','overtime-request'); ok(/Masuk di hari libur/.test(app()) && /dari 6 jam kerja, maksimal 4/.test(app()), 'HOD melihat asal & jam sebenarnya');
  await click('[data-action="approve-overtime-request"][data-id="'+r.id+'"]'); as('hr',null,'overtime-approval'); await click('[data-action="approve-overtime-request"][data-id="'+r.id+'"]');
  ok(r.status==='approved' && w.reportStatsFor(w.getEmployee('S1'),'2026-12').overtime===4, 'HOD lalu HR setuju: laporan menghitung 4 jam');

  console.log('\n[Bukan lembur]');
  at(28,'20:00'); await absen('S3','in'); at(29,'01:15'); await absen('S3','out'); ok(/28 Des/.test(modal()) && /Ajukan 4 Jam/.test(modal()), 'melewati 00.00: ditanya untuk tanggal mulai shift');
  await click(askBtn('#modalRoot','no','S3','2026-12-28')); await sleep(150);
  ok(!ot('S3','2026-12-28').length && !modal().trim() && !w.otAskList('S3').length, 'dijawab Bukan Lembur: tidak diajukan dan pertanyaannya hilang');
  var hp2=JSON.parse(JSON.stringify(w.DB)); delete (hp2.syncDeleted.overtimeRequests||{})['OTL-S3-2026-12-28']; w.mergeLiveData(hp2); D=w.DB; ok(!w.otAskList('S3').length, 'data lama dari perangkat lain tidak memunculkan pertanyaannya lagi');
  as('staff','S3','checkin'); w.STATE.view='overtime-request'; w.render();
  d.getElementById('ot_date').value='2026-12-28'; d.getElementById('ot_start').value='20:00'; d.getElementById('ot_end').value='01:15'; d.getElementById('ot_desc').value='Berubah pikiran';
  await click('[data-action="submit-overtime-request"]'); await sleep(150); var m3=ot('S3','2026-12-28')[0];
  ok(m3 && m3.durationHours===4 && m3.workedHours===5.25, 'berubah pikiran: ajukan manual bisa, tetap maksimal 4 jam');
  d.getElementById('ot_date').value='2026-12-28'; d.getElementById('ot_start').value='14:00'; d.getElementById('ot_end').value='16:00'; d.getElementById('ot_desc').value='Lagi';
  await click('[data-action="submit-overtime-request"]'); await sleep(150); ok(ot('S3','2026-12-28').length===1, 'pengajuan kedua di tanggal libur yang sama ditolak: batasnya per tanggal');

  console.log('\n[Yang tidak kena skema ini]');
  at(28,'08:00'); await absen('S2','in'); at(28,'16:05'); await absen('S2','out'); ok(!w.otAskList('S2').length && !modal().trim(), 'hari kerja biasa: tidak ditanya');
  as('staff','S2','overtime-request'); d.getElementById('ot_date').value='2026-12-28'; d.getElementById('ot_start').value='16:00'; d.getElementById('ot_end').value='22:00'; d.getElementById('ot_desc').value='Event';
  await click('[data-action="submit-overtime-request"]'); await sleep(150); ok(ot('S2','2026-12-28')[0].durationHours===6, 'lembur di hari kerja biasa: tidak dibatasi 4 jam');
  at(29,'08:00'); await absen('S2','in'); at(29,'12:00'); await absen('S2','out'); ok(!w.otAskList('S2').length, 'sedang cuti: tidak (cutinya yang ditarik)');
  D.attendance['2026-12'].S1[20]={checkIn:'08:00',checkOut:'16:00'}; at(26,'10:00'); ok(!w.otAskList('S1').length, 'absen lama sebelum fitur ini ada: tidak ditanyakan');

  console.log('\n[Kasus khusus]');
  at(30,'09:00'); await absen('S2','in'); at(30,'12:30'); await absen('S2','out'); await jawab('yes','S2','2026-12-30'); ok(ot('S2','2026-12-30')[0].durationHours===3.5, 'masuk saat Libur PH, 3,5 jam: di bawah batas, diajukan apa adanya');
  at(28,'09:00'); await absen('H1','in'); at(28,'12:00'); await absen('H1','out'); await jawab('yes','H1','2026-12-28'); ok(ot('H1','2026-12-28')[0].status==='pending_hr' && notif('hr',/Hana masuk di hari liburnya/), 'HOD sendiri: ke HR');
  at(28,'09:00'); await absen('N1','in'); at(28,'12:00'); await absen('N1','out'); await jawab('yes','N1','2026-12-28'); ok(ot('N1','2026-12-28')[0].status==='pending_hr', 'departemen tanpa HOD: ke HR');
  D.overtimeRequests.push({id:'M1',empId:'S1',date:'2026-12-30',startTime:'08:00',endTime:'12:00',durationHours:4,status:'pending_hod',submittedAt:'2026-12-30T05:00:00Z'});
  at(30,'08:00'); await absen('S1','in'); at(30,'12:00'); await absen('S1','out'); ok(!w.otAskList('S1').length, 'sudah diajukan manual: tidak ditanya');
  var lama={id:'OTL-S1-2027-01-01',empId:'S1',date:'2027-01-01',startTime:'08:00',endTime:'16:00',durationHours:8,auto:true,description:'x',status:'pending_hr',submittedAt:'2027-01-01T09:00:00Z'}; D.overtimeRequests.push(lama);
  as('hr',null,'overtime-approval'); ok(/Terkirim otomatis, belum dikonfirmasi staf/.test(app()) && /4 jamdari 8 jam kerja/.test(app()), 'pengajuan otomatis versi lama: ditandai & tampil 4 jam');
  await click('[data-action="approve-overtime-request"][data-id="'+lama.id+'"]'); ok(lama.status==='approved' && lama.durationHours===4 && lama.workedHours===8, 'disetujui: tersimpan 4 jam');
  ok(/Tahun Baru 2027 Masehi: sudah dapat \+1 PH/.test(app()), 'libur nasional: keterangan +1 PH tetap ada');
  D=w.DB; D.schedules['2027-01'].S3={1:L}; at(1,'08:00',0); await absen('S3','in'); at(1,'16:00',0); await absen('S3','out'); await jawab('yes','S3','2027-01-01'); var rn=ot('S3','2027-01-01')[0];
  ok(rn && rn.durationHours===4, 'libur nasional + jadwal libur: ditanya, lalu diajukan 4 jam');
  await click('[data-action="cancel-overtime-request"][data-id="'+rn.id+'"]'); await sleep(150); ok(!ot('S3','2027-01-01').length && !w.otAskList('S3').length, 'sudah diajukan lalu dibatalkan staf: tidak ditanya lagi');
  ok(!/undefined|NaN/.test(app()), 'halaman bersih');
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
