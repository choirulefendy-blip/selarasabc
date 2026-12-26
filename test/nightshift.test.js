/* Shift malam lintas tengah malam (mis. Shift 3 23:00-07:00): absen masuk semalam tidak boleh
   "hilang" setelah 00:00, dan absen pulang harus menempel ke catatan tanggal mulai shift. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function text(w){ return w.document.getElementById('app').textContent; }
function click(w, action, attrs){
  var sel='[data-action="'+action+'"]'; if(attrs) Object.keys(attrs).forEach(function(k){ sel+='[data-'+k+'="'+attrs[k]+'"]'; });
  var el=w.document.querySelector(sel); if(!el) throw new Error('tidak ada: '+sel);
  el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); return sleep(150);
}
/* palsukan jam aplikasi (Date di jendela jsdom) */
function setNow(w, y, mo, d, h, mi){
  var Real = w.__RealDate || w.Date; w.__RealDate = Real;
  var fixed = new Real(y, mo, d, h, mi, 0).getTime();
  function F(){
    if(!(this instanceof F)) return new Real(fixed).toString();
    if(!arguments.length) return new Real(fixed);
    var a = [null].concat(Array.prototype.slice.call(arguments));
    return new (Function.prototype.bind.apply(Real, a))();
  }
  F.now = function(){ return fixed; }; F.UTC = Real.UTC; F.parse = Real.parse; F.prototype = Real.prototype;
  w.Date = F;
}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.HTMLElement.prototype.scrollTo=function(){}; w.confirm=function(){return true;};
  await sleep(400);
  w.chatPoll=function(){};
  var D=w.DB, ym='2026-12';
  D.settings.gracePeriodMinutes=0; D.settings.attVerify=false; D.settings.flexDepts=[];
  D.employees.push({id:'E1', empCode:'T-E1', name:'Budi Malam', position:'Security', department:'Front Office', properties:[], joinDate:'2025-01-01', username:'budi', password:'pw', active:true});
  D.schedules[ym]=D.schedules[ym]||{}; D.schedules[ym].E1={};
  var S=D.schedules[ym].E1;
  S[20]={type:'kerja', start:'23:00', end:'07:00', shift:'Shift 3'};
  D.attendance[ym]=D.attendance[ym]||{}; D.attendance[ym].E1={};
  var A=D.attendance[ym].E1;
  var R=w.Date;
  A[20]={checkIn:'23:02', checkInAt:new R(2026,11,20,23,2).toISOString(), checkInHasPhoto:true, source:'self'};

  console.log('\n[1. Hari absen aktif untuk shift malam]');
  var ad=w.attendanceDayFor('E1', new R(2026,11,21,1,0));
  ok(ad.ym===ym && ad.day===20 && ad.prev===true, '01:00 tgl 21: masih shift tanggal 20 (tidak "hilang")');
  ad=w.attendanceDayFor('E1', new R(2026,11,21,7,30));
  ok(ad.day===20, '07:30 tgl 21: absen pulang masih untuk shift tanggal 20 (toleransi)');
  ad=w.attendanceDayFor('E1', new R(2026,11,21,12,30));
  ok(ad.day===21 && !ad.prev, '12:30 tgl 21: lewat batas, kembali ke hari baru');
  A[20].checkOut='07:01';
  ad=w.attendanceDayFor('E1', new R(2026,11,21,8,0));
  ok(ad.day===20 && ad.prev && ad.done, 'baru absen pulang 07:01: pukul 08:00 shift yang selesai masih tampil (tidak loncat ke hari kosong)');
  ad=w.attendanceDayFor('E1', new R(2026,11,21,13,30));
  ok(ad.day===21 && !ad.prev, '13:30: absen berikutnya untuk hari baru');
  delete A[20].checkOut;

  console.log('\n[2. Telat masuk shift malam setelah 00:00]');
  var keep=A[20]; delete A[20];
  ad=w.attendanceDayFor('E1', new R(2026,11,21,0,30));
  ok(ad.day===20 && ad.prev, 'belum absen, 00:30: dicatat untuk shift tanggal 20 (telat)');
  ad=w.attendanceDayFor('E1', new R(2026,11,21,6,45));
  ok(ad.day===21, '06:45: sudah lewat paruh shift -> hari baru (bukan telat 8 jam)');
  A[20]={checkIn:'00:20'};
  var m=w.getMatchDay('E1', ym, 20);
  ok(m.status==='telat' && m.lateMinutes===80, 'masuk 00:20 untuk shift 23:00 = telat 80 menit (bukan tepat waktu)');
  A[20]={checkIn:'22:55'};
  m=w.getMatchDay('E1', ym, 20);
  ok(m.status==='hadir' && m.lateMinutes===0, 'masuk 22:55 untuk shift 23:00 = tepat waktu');
  A[20]=keep;

  console.log('\n[3. Shift 2 (15:00-23:00) pulang lewat 00:00]');
  S[14]={type:'kerja', start:'15:00', end:'23:00'}; A[14]={checkIn:'15:00'};
  ad=w.attendanceDayFor('E1', new R(2026,11,15,0,10));
  ok(ad.day===14 && ad.prev, '00:10: absen pulang shift 2 tetap tanggal 14');
  ad=w.attendanceDayFor('E1', new R(2026,11,15,4,30));
  ok(ad.day===15, '04:30: lewat batas -> hari baru');
  delete A[14]; delete S[14];

  console.log('\n[4. Shift pagi biasa & pergantian bulan]');
  S[22]={type:'kerja', start:'07:00', end:'15:00'};
  ad=w.attendanceDayFor('E1', new R(2026,11,22,8,0));
  ok(ad.day===22 && !ad.prev, 'shift pagi: hari ini seperti biasa');
  S[31]={type:'kerja', start:'23:00', end:'07:00'}; A[31]={checkIn:'23:00'};
  ad=w.attendanceDayFor('E1', new R(2027,0,1,0,30));
  ok(ad.ym==='2026-12' && ad.day===31, '1 Jan 00:30: masih shift 31 Des');
  delete A[31]; delete S[31]; delete S[22];

  console.log('\n[5. Timer & jam kerja sesi berjalan lewat 00:00]');
  setNow(w, 2026,11,21,1,0);
  var st=w.workTimerState('23:00','',480);
  ok(st && st.sec===7200, 'timer durasi kerja: 23:00 -> 01:00 = 2 jam (bukan 0)');
  ok(Math.abs(w.workedHours({checkIn:'23:00'}, true)-2)<0.01, 'jam kerja sesi berjalan = 2 jam');
  var mode=w.nsCardMode('E1', new R(2026,11,21,1,0));
  ok(mode.prevShift===true && mode.phase==='during', 'kartu jadwal: "Shift Malam Berlangsung" setelah 00:00');

  console.log('\n[6. End-to-end: buka layar absen 07:05 besok paginya lalu absen pulang]');
  setNow(w, 2026,11,21,7,5);
  w.SESSION={role:'staff', empId:'E1'}; w.STATE.view='checkin'; w.render(); await sleep(120);
  ok(text(w).indexOf('Absensi Shift Malam')!==-1, 'layar absen menampilkan shift malam yang berjalan');
  ok(text(w).indexOf('23:02')!==-1, 'jam masuk semalam (23:02) tetap terlihat, tidak "hilang"');
  w.addRekapEntry('E1', {title:'Patroli malam', date:'2026-12-20', status:'done'});
  w.CHECKIN_DRAFT.photoDataUrl='data:image/jpeg;base64,AAAA';
  w.CHECKIN_DRAFT.location={lat:-7.93, lng:112.6, accuracy:10}; w.CHECKIN_DRAFT.locationStatus='ok'; w.CHECKIN_DRAFT.condition='sehat';
  w.render(); await sleep(80);
  await click(w, 'submit-checkin', {type:'out'}); await sleep(400);
  ok(A[20].checkOut==='07:05', 'absen pulang 07:05 tercatat di catatan tanggal 20');
  ok(!(w.DB.attendance[ym].E1||{})[21], 'tidak ada catatan baru yang salah di tanggal 21');
  ok(!!A[20].u, 'catatan diberi stempel edit untuk sinkron');
  var wm=w.getMatchDay('E1', ym, 20);
  ok(Math.abs(w.workedHours(wm.att,false)-8.05)<0.02, 'jam kerja shift malam dihitung benar (8 jam 3 menit)');

  console.log('\n[7. Log aktivitas: urutan masuk -> pulang benar]');
  var items=w.myActivityItems().filter(function(it){ return it.kind==='absen'; });
  var tIn=null,tOut=null; items.forEach(function(it){ if(/Absen masuk pukul 23:02/.test(it.text)) tIn=it.ts; if(/Absen pulang pukul 07:05/.test(it.text)) tOut=it.ts; });
  ok(tIn && tOut && tOut>tIn, 'absen pulang (tgl 21) tercatat SETELAH absen masuk (tgl 20)');
  A[18]={checkIn:'23:00', checkOut:'07:00'}; S[18]={type:'kerja', start:'23:00', end:'07:00'};
  items=w.myActivityItems().filter(function(it){ return it.kind==='absen'; });
  var lIn=null,lOut=null; items.forEach(function(it){ if(/Absen masuk pukul 23:00/.test(it.text)) lIn=it.ts; if(/Absen pulang pukul 07:00/.test(it.text)) lOut=it.ts; });
  ok(lIn && lOut && lOut>lIn, 'catatan lama tanpa waktu ISO: pulang lewat 00:00 tetap di hari berikutnya');

  console.log('\n[8. Dashboard & status tidak "reset" setelah 00:00]');
  S[25]={type:'kerja', start:'23:00', end:'07:00'}; A[25]={checkIn:'23:10', source:'self'};
  setNow(w, 2026,11,26,1,0);
  w.SESSION={role:'staff', empId:'E1'};
  var emp=w.getEmployee('E1');
  var card=w.renderTodayCheckinCard('E1');
  ok(/Shift Malam Berlangsung/.test(card) && /23:10/.test(card), 'kartu absen dashboard: shift malam berjalan, jam masuk 23:10 tetap tampil');
  var hdr=w.renderDashboardHeader(emp, false);
  ok(/shift malam/.test(hdr) && /23:10/.test(hdr), 'header dashboard staf: tidak kembali ke "belum absen"');
  var hero=w.renderBentoHero(emp, 'staff');
  ok(/shift malam/.test(hero) && /23:10/.test(hero), 'kartu hero (Quick Attendance): masih menampilkan sesi semalam');
  var ws=w.workStatusEffective('E1');
  ok(ws && /bekerja/i.test(JSON.stringify(ws)), 'status kerja tetap "bekerja" setelah 00:00 (bukan offline)');
  w.SESSION={role:'hr', empId:null, hrAccountId:null};
  var alerts=w.renderTodayAlertsCard ? w.renderTodayAlertsCard() : '';
  ok(!/Budi Malam[^<]{0,80}belum absen/i.test(alerts), 'kartu peringatan HR: staf shift malam tidak dianggap belum absen');

  console.log('\n[9. Jadwal tidak sesuai kenyataan tetap aman]');
  S[16]={type:'kerja', start:'08:00', end:'17:00'}; A[16]={checkIn:'23:00'};
  ad=w.attendanceDayFor('E1', new R(2026,11,17,2,0));
  ok(ad.day===16 && ad.prev, 'jadwal tertulis shift pagi tapi masuk 23:00: 02:00 tetap sesi tanggal 16');
  S[13]={type:'kerja', start:'07:00', end:'15:00'}; A[13]={checkIn:'07:00'};
  ad=w.attendanceDayFor('E1', new R(2026,11,14,1,0));
  ok(ad.day===14, 'shift pagi lupa absen pulang: lewat tengah malam tetap hari baru');
  delete A[16]; delete S[16]; delete A[13]; delete S[13];

  console.log('\n'+pass+' ok, '+fail+' FAIL');
  process.exit(fail?1:0);
})();
