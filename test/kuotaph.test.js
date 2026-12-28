/* Tes: hari libur nasional + kuota PH (otomatis dari absen, klaim lewat pengajuan, tambah manual via HOD). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abc.test/',runScripts:'dangerously',pretendToBeVisual:true}), w=dom.window, d=w.document;
  w.console.error=function(){}; w.scrollTo=function(){}; w.HTMLElement.prototype.scrollTo=function(){}; w.HTMLElement.prototype.scrollIntoView=function(){}; var asked=[]; w.confirm=function(m){asked.push(m);return true;};
  await sleep(400); w.chatPoll=function(){}; w.liveTick=function(){return Promise.resolve(false);};
  var Real=w.Date, NOW=new Real(2026,11,28,11,0).getTime();
  function F(){ if(!(this instanceof F)) return new Real(NOW).toString(); if(!arguments.length) return new Real(NOW); return new (Function.prototype.bind.apply(Real,[null].concat([].slice.call(arguments))))(); }
  F.now=function(){return NOW;}; F.UTC=Real.UTC; F.parse=Real.parse; F.prototype=Real.prototype; w.Date=F;
  var T=[]; var t0=w.toast; w.toast=function(m){T.push(m);return t0(m);}; function last(){return T[T.length-1]||'';}
  function app(){ return d.getElementById('app').textContent; }
  async function click(sel){ var el=typeof sel==='string'?d.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); await sleep(120); }
  async function act(a,at){ var b=d.createElement('button'); b.setAttribute('data-action',a); Object.keys(at||{}).forEach(function(k){b.setAttribute(k,at[k]);}); d.body.appendChild(b); await click(b); b.remove(); }
  function as(role,id,view){ w.SESSION={role:role,empId:id,hrAccountId:null}; w.STATE.view=view; w.render(); }
  function emp(id,name,dep){ return {id:id,empCode:id,name:name,position:'Staff',department:dep||'Kitchen',properties:[],joinDate:'2025-01-01',active:true,username:id,password:'p',baseSalary:1}; }
  var D=w.DB; D.settings.attVerify=false; D.settings.approveVerify=false; D.officeLocations=[]; D.banners=[];
  D.employees=[emp('S1','Sari'),emp('S2','Sigit'),emp('H1','Hana'),emp('H2','Hadi'),emp('H9','Hod Lain','Service'),emp('N1','Nina','Admin')];
  D.departmentHods={Kitchen:['H1'],Service:['H9']}; D.leaveRequests=[]; D.phRequests=[]; D.holidays=[]; D.notifications=[]; D.attendance={'2026-12':{}}; D.schedules={'2026-12':{},'2027-01':{}};

  console.log('\n[Tanggal resmi SKB 3 Menteri]');
  function nas(y){ return w.holidaysBetween(y+'-01-01',y+'-12-31').filter(function(h){return h.kind==='nas';}); }
  function cb(y){ return w.holidaysBetween(y+'-01-01',y+'-12-31').filter(function(h){return h.kind==='cb';}); }
  ok(nas('2026').length===17 && cb('2026').length===8, '2026: 17 libur nasional + 8 cuti bersama');
  ok(nas('2027').length===18 && cb('2027').length===8, '2027: 18 libur nasional + 8 cuti bersama');
  ok(w.holidayOn('2027-03-10').name.indexOf('Idulfitri')!==-1 && w.holidayOn('2027-08-17').ph && !w.holidayOn('2026-12-24').ph && !w.holidayOn('2026-12-28'), 'Idulfitri, 17 Agustus dapat PH; cuti bersama tidak; hari biasa bukan libur');

  console.log('\n[Otomatis: masuk di hari libur nasional]');
  D.schedules['2026-12'].S1={24:{type:'kerja',start:'08:00',end:'16:00'},25:{type:'kerja',start:'08:00',end:'16:00'},30:{type:'kerja',start:'08:00',end:'16:00'},31:{type:'libur'}};
  D.attendance['2026-12'].S1={24:{checkIn:'07:55',checkOut:'16:01'},25:{checkIn:'07:58',checkOut:'16:02'}};
  D.attendance['2026-08']={S1:{17:{checkIn:'08:00',checkOut:'16:00'}}};
  var b=w.phBalance('S1'); ok(b.earned===1 && b.auto[0].date==='2026-12-25' && b.left===1, 'masuk Natal = +1; cuti bersama 24 Des & sebelum tanggal mulai (17 Agu) tidak');
  ok(w.phBalance('S2').earned===0, 'yang tidak masuk tidak dapat');
  D.attendance['2026-12'].S1[25].checkIn=null; ok(w.phBalance('S1').earned===0, 'HR menghapus absennya -> kuota ikut terkoreksi'); D.attendance['2026-12'].S1[25].checkIn='07:58';
  NOW=new Real(2027,0,1,7,50).getTime(); D.schedules['2027-01'].S2={1:{type:'kerja',start:'08:00',end:'16:00'}}; as('staff','S2','checkin');
  ok(/Libur nasional: Tahun Baru 2027/.test(app()) && /menambah 1 kuota PH/.test(app()), 'halaman Absen 1 Jan 2027: info libur nasional + PH');
  w.CHECKIN_DRAFT.photoDataUrl='data:image/jpeg;base64,AAAA'; w.CHECKIN_DRAFT.location={lat:-7.9,lng:112.6,accuracy:9}; w.CHECKIN_DRAFT.locationStatus='ok'; w.CHECKIN_DRAFT.condition='sehat';
  await act('submit-checkin',{'data-type':'in'}); await sleep(300);
  ok(w.phBalance('S2').left===1 && D.notifications.some(function(n){return n.audience.empId==='S2' && /Kuota PH bertambah 1/.test(n.message) && /Sisa PH kamu 1/.test(n.message);}), 'absen masuk 1 Jan 2027: kuota +1 & notifikasi');
  D.attendance['2027-01'].H2={}; NOW=new Real(2026,11,28,11,0).getTime();

  console.log('\n[Klaim: seperti pengajuan cuti]');
  as('staff','S1','ph'); ok(/Sisa Kuota PH/.test(app()) && /Natal/.test(app()) && /Hari Libur Nasional Berikutnya/.test(app()) && /Tahun Baru 2027/.test(app()), 'halaman Kuota PH staf');
  await click('[data-action="ph-claim"]'); ok(w.STATE.view==='leave-request' && d.getElementById('lr_type').value==='Libur PH', 'tombol Ambil Libur PH -> form pengajuan jenis Libur PH');
  async function claim(a,z){ d.getElementById('lr_type').value='Libur PH'; d.getElementById('lr_start').value=a; d.getElementById('lr_end').value=z||a; await click('[data-action="submit-leave-request"]'); }
  await claim('2026-12-30','2026-12-31'); ok(!D.leaveRequests.length && /tidak cukup: tersisa 1/.test(last()), 'minta 2 hari dengan sisa 1: ditolak');
  await claim('2026-12-31'); ok(!D.leaveRequests.length && /sudah libur di jadwalmu/.test(last()), 'tanggal yang memang libur: dicegah supaya kuota tidak terbuang');
  await claim('2026-12-30'); var lr=D.leaveRequests[0]; ok(lr && lr.type==='Libur PH' && lr.status==='pending_hod', 'pengajuan masuk ke HOD');
  await claim('2026-12-29'); ok(D.leaveRequests.length===1, 'kuota yang sedang diajukan tidak bisa dipakai dua kali');
  as('hod','H1','leave-request'); ok(/Sisa PH 1 hari/.test(app()), 'HOD melihat sisa PH pemohon');
  await click('[data-action="approve-leave-request"][data-id="'+lr.id+'"]'); as('hr',null,'leave-approval'); await click('[data-action="approve-leave-request"][data-id="'+lr.id+'"]');
  b=w.phBalance('S1'); ok(lr.status==='approved' && b.used===1 && b.left===0, 'disetujui HOD lalu HR: kuota terpakai 1, sisa 0');
  ok(D.schedules['2026-12'].S1[30].leave==='ph' && w.getMatchDay('S1','2026-12',30).status==='ph', 'jadwal 30 Des jadi Libur PH, bukan Alpha');
  ok(w.getMonthSummary('S1','2026-12').totals.ph===1 && w.leaveBalance('S1','2026-12-30').used===0, 'terhitung sebagai PH, tidak memotong cuti tahunan');
  w.applyWeeklyPatternToMonth(D,'2026-12','S1',w.defaultWeekPattern()); ok(D.schedules['2026-12'].S1[30].leave==='ph', 'pola mingguan tidak menimpa Libur PH');
  D.schedules['2026-12'].S1[30]={type:'kerja',start:'08:00',end:'16:00'}; NOW=new Real(2026,11,30,20,0).getTime(); ok(w.getMatchDay('S1','2026-12',30).status==='ph', 'jadwal tertimpa: tetap Libur PH, bukan Alpha'); NOW=new Real(2026,11,28,11,0).getTime();
  D.schedules['2026-12'].S1[30]={type:'libur',leave:'ph'}; as('staff','S1','leave-request'); await click('[data-action="withdraw-leave-request"][data-id="'+lr.id+'"]');
  ok(w.phBalance('S1').left===1 && !D.schedules['2026-12'].S1[30], 'pengajuan ditarik: kuota kembali & jadwal dikosongkan');

  console.log('\n[Tambah manual: alasan kuat + tanggal, cukup HOD]');
  as('staff','S1','ph'); await click('[data-action="ph-form"]');
  async function man(dt,rs){ if(!d.getElementById('ph_date')) await click('[data-action="ph-form"]'); d.getElementById('ph_date').value=dt; d.getElementById('ph_reason').value=rs; await click('[data-action="ph-submit"]'); }
  var R='Masuk event kemerdekaan di Padi Heritage, absen masih manual';
  await man('',R); ok(!D.phRequests.length && /tanggal/i.test(last()), 'tanpa tanggal: ditolak');
  await man('2026-08-17','lembur'); ok(!D.phRequests.length && /Alasan wajib jelas/.test(last()), 'alasan asal-asalan: ditolak');
  await man('2027-01-01',R); ok(!D.phRequests.length && /masa depan/.test(last()), 'tanggal masa depan: ditolak');
  await man('2026-12-25',R); ok(!D.phRequests.length && /sudah otomatis/.test(last()), 'tanggal yang sudah otomatis: tidak bisa dobel');
  await man('2026-08-17',R); var pr=D.phRequests[0]; ok(pr && pr.status==='pending_hod' && D.notifications.some(function(n){return n.audience.empId==='H1' && /tambahan PH/.test(n.message);}), 'pengajuan sah: ke HOD-nya, dengan notifikasi');
  ok(!D.notifications.some(function(n){return n.audience.type==='hr' && /tambahan PH/.test(n.message);}) && w.phBalance('S1').earned===1, 'HR tidak perlu menyetujui; kuota belum bertambah sebelum disetujui');
  await man('2026-08-17',R); ok(D.phRequests.length===1, 'tanggal sama tidak bisa diajukan dua kali');
  as('hod','H9','ph'); ok(!d.querySelector('[data-action="ph-approve"]'), 'HOD departemen lain tidak melihatnya'); await act('ph-approve',{'data-id':pr.id}); ok(pr.status==='pending_hod', 'HOD lain tidak bisa menyetujui');
  as('staff','S1','ph'); await act('ph-approve',{'data-id':pr.id}); ok(pr.status==='pending_hod', 'staf tidak bisa menyetujui sendiri');
  as('hod','H1','ph'); ok(/Proklamasi Kemerdekaan/.test(app()) && /absen 08:00/.test(app()), 'HOD melihat hari liburnya & bukti absen');
  await click('[data-action="ph-approve"]'); ok(pr.status==='approved' && w.phBalance('S1').left===2, 'HOD setuju: langsung final, sisa PH 2');
  D.settings.phStart='2026-08-01'; ok(w.phBalance('S1').earned===2, 'HR memajukan tanggal mulai: 17 Agustus tidak terhitung dobel'); delete D.settings.phStart;
  as('hod','H1','ph'); await click('[data-action="ph-reject"][data-id="'+pr.id+'"]'); d.getElementById('ph_note').value='Salah tanggal'; await click('[data-action="ph-reject-ok"]');
  ok(pr.status==='rejected' && pr.note==='Salah tanggal' && w.phBalance('S1').left===1, 'HOD bisa membatalkan yang keliru, kuota kembali');
  as('hod','H1','ph'); await click('[data-action="ph-form"]'); await man('2026-08-17','Saya jaga dapur penuh saat event kemerdekaan'); var ph2=D.phRequests.filter(function(r){return r.empId==='H1';})[0]; ok(ph2 && ph2.status==='pending_hr', 'HOD mengajukan untuk diri sendiri: ke HR, tidak menyetujui sendiri');
  as('staff','N1','ph'); await man('2026-08-17',R); ok(D.phRequests.filter(function(r){return r.empId==='N1';})[0].status==='pending_hr', 'departemen tanpa HOD: ke HR');
  as('hr',null,'ph'); ok(/PH Manual Menunggu HR/.test(app()), 'HR hanya melihat yang memang ke HR'); await click('[data-action="ph-approve"][data-id="'+ph2.id+'"]'); ok(ph2.status==='approved', 'HR menyetujui');

  console.log('\n[HR: kelola hari libur]');
  as('hr',null,'ph'); d.getElementById('holYear').value='2026'; d.getElementById('holYear').dispatchEvent(new w.Event('change',{bubbles:true}));
  ok(/sebelum tanggal mulai hitung/.test(app()), 'tanggal sebelum mulai hitung diberi keterangan'); d.getElementById('ph_start').value='2026-12-01'; await click('[data-action="ph-start-save"]');
  await click('[data-action="hol-toggle"][data-date="2026-12-24"]'); ok(w.holidayOn('2026-12-24').ph && w.phBalance('S1').earned===2, 'HR menyalakan PH untuk cuti bersama 24 Des: ikut terhitung');
  await click('[data-action="hol-toggle"][data-date="2026-12-24"]'); ok(w.phBalance('S1').earned===1, 'dimatikan lagi: kembali');
  d.getElementById('hol_date').value='2026-12-28'; d.getElementById('hol_name').value='HUT ABC'; await click('[data-action="hol-add"]'); ok(w.holidayOn('2026-12-28') && w.holidayOn('2026-12-28').name==='HUT ABC', 'tambah hari libur sendiri');
  await click('[data-action="hol-del"][data-date="2026-12-28"]'); ok(!w.holidayOn('2026-12-28'), 'hapus hari libur');
  await click('[data-action="hol-del"][data-date="2026-12-25"]'); ok(!w.holidayOn('2026-12-25') && w.phBalance('S1').earned===0, 'tanggal bawaan bisa dihapus bila pemerintah menggeser');
  d.getElementById('hol_date').value='2026-12-25'; d.getElementById('hol_name').value='Natal'; await click('[data-action="hol-add"]'); ok(w.phBalance('S1').earned===1, 'ditambahkan lagi: kuota pulih');

  console.log('\n[Tampilan jadwal & antar perangkat]');
  w.STATE.currentMonth='2026-12'; as('staff','S1','my-schedule'); ok(d.querySelector('.hol-tag') && /Natal/.test(app()), 'Jadwal Saya menandai libur nasional');
  as('staff','S1','my-attendance'); ok(/\+1 PH/.test(app()), 'Absensi Saya menandai +1 PH');
  as('hod','H1','schedule'); ok(/Libur nasional:/.test(app()), 'HOD melihat libur nasional saat mengatur jadwal');
  as('staff','S1','dashboard'); ok(/Jumat, 1 Jan/.test(app()) && /kuota PH bertambah/.test(app()), 'Beranda: pengingat libur nasional dalam 7 hari');
  var remote=JSON.parse(JSON.stringify(D)); remote.phRequests.push({id:'PHX',empId:'S2',date:'2026-08-25',reason:'x y z',status:'pending_hod',submittedAt:'2026-12-28T01:00:00Z'}); remote.holidays.push({id:'2027-07-01',date:'2027-07-01',name:'Libur lain',kind:'custom',ph:true,createdAt:'2026-12-28T01:00:00Z'});
  w.syncResetBase(); w.mergeLiveData(remote); ok(w.DB.phRequests.some(function(r){return r.id==='PHX';}) && w.holidayOn('2027-07-01'), 'pengajuan PH & hari libur dari perangkat lain tergabung');
  ['staff:S1','hod:H1','hr:'].forEach(function(x){ var a=x.split(':'); as(a[0],a[1]||null,'ph'); ok(!/undefined|NaN|\[object/.test(app()), 'halaman PH '+a[0]+' bersih'); });
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
