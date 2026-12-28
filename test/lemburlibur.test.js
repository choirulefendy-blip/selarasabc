/* Tes: absen di hari yang tertera Libur -> pengajuan lembur otomatis (HOD -> HR), tanpa dobel. */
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

  console.log('\n[Staf masuk di hari libur]');
  at(28,'08:55'); as('staff','S1','checkin'); ok(/Jadwalmu hari ini libur/.test(app()) && /otomatis dikirim ke HOD setelah absen pulang/.test(app()), 'halaman Absen menjelaskan sebelum absen');
  await absen('S1','in'); ok(!ot('S1','2026-12-28').length, 'baru absen masuk: durasi belum ada, belum diajukan');
  at(28,'14:55'); await absen('S1','out'); var r=ot('S1','2026-12-28')[0];
  ok(r && r.auto && r.startTime==='08:55' && r.endTime==='14:55' && r.durationHours===6 && r.status==='pending_hod', 'absen pulang -> pengajuan lembur 08:55-14:55 (6 jam) ke HOD');
  ok(/Bantu event keluarga/.test(r.description), 'uraiannya berisi Rekap Kerja');
  ok(notif('H1',/Sari masuk kerja di hari liburnya/) && notif('S1',/lembur 6 jam otomatis dikirim ke HOD/), 'HOD dan staf dapat notifikasi');
  as('staff','S1','checkin'); ok(/Pengajuan lembur 6 jam: Menunggu/.test(app()), 'halaman Absen menampilkan status pengajuannya');
  ok(/jam kerja ini diajukan sebagai lembur\./.test(app()) && !/8 jam/.test(d.querySelector('.wt-msg').textContent), 'timer di hari libur tidak menagih 8 jam');
  w.otAutoTick(); w.otAutoTick(); ok(ot('S1','2026-12-28').length===1, 'tidak dobel walau dicek berulang');
  as('hod','H1','overtime-request'); ok(/Otomatis, jadwal libur/.test(app()), 'HOD melihat tandanya');
  await click('[data-action="approve-overtime-request"][data-id="'+r.id+'"]'); as('hr',null,'overtime-approval'); await click('[data-action="approve-overtime-request"][data-id="'+r.id+'"]');
  ok(r.status==='approved' && w.reportStatsFor(w.getEmployee('S1'),'2026-12').overtime===6, 'HOD lalu HR setuju: masuk jam lembur di laporan');

  console.log('\n[Yang tidak boleh jadi lembur otomatis]');
  at(28,'08:00'); await absen('S2','in'); at(28,'16:05'); await absen('S2','out'); ok(!ot('S2','2026-12-28').length, 'hari kerja biasa: tidak');
  at(29,'08:00'); await absen('S2','in'); at(29,'12:00'); await absen('S2','out'); ok(!ot('S2','2026-12-29').length, 'sedang cuti: tidak (cutinya yang ditarik)');
  D.attendance['2026-12'].S1[20]={checkIn:'08:00',checkOut:'16:00'}; as('staff','S1','dashboard'); at(26,'10:00'); w.otAutoTick(); at(28,'20:00'); w.otAutoTick(); ok(!ot('S1','2026-12-20').length, 'absen lama sebelum fitur ini ada: tidak diajukan mendadak');

  console.log('\n[Kasus khusus]');
  at(30,'09:00'); await absen('S2','in'); at(30,'13:30'); await absen('S2','out'); ok(ot('S2','2026-12-30').length===1 && ot('S2','2026-12-30')[0].durationHours===4.5, 'masuk saat Libur PH: 4,5 jam lembur');
  at(28,'20:00'); await absen('S3','in'); at(29,'01:15'); await absen('S3','out'); var r3=ot('S3','2026-12-28')[0]; ok(r3 && r3.durationHours===5.25 && ot('S3','2026-12-29').length===0, 'melewati 00.00: 5,25 jam, tetap di tanggal mulai');
  at(28,'09:00'); await absen('H1','in'); at(28,'12:00'); await absen('H1','out'); ok(ot('H1','2026-12-28')[0].status==='pending_hr' && notif('hr',/Hana masuk kerja di hari liburnya/), 'HOD sendiri: ke HR');
  at(28,'09:00'); await absen('N1','in'); at(28,'12:00'); await absen('N1','out'); ok(ot('N1','2026-12-28')[0].status==='pending_hr', 'departemen tanpa HOD: ke HR');
  D.overtimeRequests.push({id:'M1',empId:'S1',date:'2026-12-30',startTime:'08:00',endTime:'12:00',durationHours:4,status:'pending_hod',submittedAt:'2026-12-30T05:00:00Z'});
  at(30,'08:00'); await absen('S1','in'); at(30,'12:00'); await absen('S1','out'); ok(ot('S1','2026-12-30').length===1, 'sudah diajukan manual: tidak dibuat dobel');
  at(29,'08:00'); as('staff','S3','overtime-request'); await click('[data-action="cancel-overtime-request"][data-id="'+r3.id+'"]'); w.otAutoTick(); await sleep(100); ok(!ot('S3','2026-12-28').length, 'dibatalkan staf: tidak muncul lagi');
  at(28,'18:00'); r.status='approved'; var stale=JSON.parse(JSON.stringify(D)); w.syncStampLocal(); r.updatedAt=new Real(2026,11,28,17,0).toISOString();   /* disetujui setelah absen pulang, zona waktu apa pun */
  var remote=JSON.parse(JSON.stringify(w.DB)); w.DB.overtimeRequests=w.DB.overtimeRequests.filter(function(x){return x.id!==r.id;}); w.syncResetBase(); as('staff','S1','dashboard'); w.otAutoTick(); w.mergeLiveData(remote);
  var back=w.DB.overtimeRequests.filter(function(x){return x.id===r.id;}); ok(back.length===1 && back[0].status==='approved', 'HP kedua dengan data lama: tidak menimpa persetujuan yang sudah ada');
  D=w.DB; at(1,'08:00',0); await absen('S1','in'); at(1,'16:00',0); await absen('S1','out'); as('hod','H1','overtime-request'); ok(ot('S1','2027-01-01').length===1 && /Tahun Baru 2027 Masehi: sudah dapat \+1 PH/.test(app()), 'libur nasional + jadwal libur: lembur diajukan, HOD diberi tahu PH-nya sudah bertambah');
  ok(!/undefined|NaN/.test(app()), 'halaman bersih');
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
