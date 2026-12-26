/* Tes: simulasi shift penuh tiap 5 menit (absen masuk -> lewat 00:00 -> absen pulang -> pagi berikutnya).
   Tidak boleh ada tampilan yang "ter-reset", dan target jam kerja mengikuti jadwal, bukan 8 jam. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var FILE=process.env.APP_HTML||path.join(__dirname,'..','web','index.html');
var html=fs.readFileSync(FILE,'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''")
  .replace(/var PUSH_FUNCTION_URL = '[^']*'/,"var PUSH_FUNCTION_URL = ''").replace(/var EMAIL_FUNCTION_URL = '[^']*'/,"var EMAIL_FUNCTION_URL = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function p2(n){ return ('0'+n).slice(-2); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.HTMLElement.prototype.scrollTo=function(){}; w.confirm=function(){return true;};
  await sleep(400); w.chatPoll=function(){}; w.liveTick=function(){ return Promise.resolve(false); };
  var Real=w.Date, NOW=new Real(2026,11,20,12,0).getTime();
  function F(){ if(!(this instanceof F)) return new Real(NOW).toString(); if(!arguments.length) return new Real(NOW);
    return new (Function.prototype.bind.apply(Real,[null].concat([].slice.call(arguments))))(); }
  F.now=function(){return NOW;}; F.UTC=Real.UTC; F.parse=Real.parse; F.prototype=Real.prototype; w.Date=F;
  function at(d,hm){ var a=hm.split(':'); return new Real(2026,11,d,+a[0],+a[1]).getTime(); }
  function hm(ms){ var d=new Real(ms); return p2(d.getHours())+':'+p2(d.getMinutes()); }
  function when(ms){ var d=new Real(ms); return 'tgl '+d.getDate()+' '+hm(ms); }
  var D=w.DB, ym='2026-12';
  D.settings.gracePeriodMinutes=0; D.settings.attVerify=false; D.settings.flexDepts=[]; D.officeLocations=[]; D.banners=[]; D.agenda=[];
  D.employees=[{id:'E1',empCode:'E1',name:'Budi Malam',position:'Security',department:'Front Office',properties:[],joinDate:'2025-01-01',username:'budi',password:'pw',active:true},
               {id:'H1',empCode:'H1',name:'Hana Kepala',position:'HOD',department:'Front Office',properties:[],joinDate:'2025-01-01',username:'hana',password:'pw',active:true}];
  D.departmentHods={'Front Office':['H1']};
  D.dailyTasks={'Front Office':{title:'Tugas Harian FO',items:[{id:'a1',time:'',desc:'Cek kunci',cat:''},{id:'a2',time:'',desc:'Patroli',cat:''}]}};
  function fresh(){ try{ w.localStorage.clear(); w.localStorage.setItem('hrdb',JSON.stringify(D)); }catch(e){} if(w.syncResetBase) w.syncResetBase(); }   /* mulai skenario tanpa sisa data lama */
  function strip(h){ return h.replace(/<[^>]+>/g,' ').replace(/&middot;/g,'·').replace(/\s+/g,' '); }

  /* sc: {n, s, e, inD, inT, outD, outT, hold: jam terakhir (tgl 21) shift lama masih tampil, next: [mulai,selesai] tgl 21} */
  async function sim(sc){
    console.log('\n['+sc.n+']');
    var day=sc.day||20;
    D.schedules[ym]={E1:{}}; D.attendance[ym]={E1:{}}; D.todos=[]; D.workStatus={}; D.dailyTaskChecks={}; D.notifications=[]; D.overtimeRequests=[];
    D.schedules[ym].E1[day]={type:'kerja',start:sc.s,end:sc.e,shift:sc.n};
    if(sc.next) D.schedules[ym].E1[day+1]={type:'kerja',start:sc.next[0],end:sc.next[1]};
    fresh();
    var iso=ym+'-'+p2(day), tIn=at(sc.inD,sc.inT), tOut=at(sc.outD,sc.outT), tHold=at(21,sc.hold), rec=null, bad={}, prevSec=-1, prevH=-1, reached=null, ot=null;
    var note=function(k,ms){ (bad[k]=bad[k]||[]).push(when(ms)); };
    w.SESSION={role:'staff',empId:'E1'};
    /* absen masuk lewat tombol asli */
    async function submit(type){
      w.CHECKIN_DRAFT.photoDataUrl='data:image/jpeg;base64,AAAA'; w.CHECKIN_DRAFT.location={lat:-7.9,lng:112.6,accuracy:9}; w.CHECKIN_DRAFT.locationStatus='ok'; w.CHECKIN_DRAFT.condition='sehat';
      var b=w.document.createElement('button'); b.setAttribute('data-action','submit-checkin'); b.setAttribute('data-type',type); w.document.body.appendChild(b); b.click(); b.remove(); await sleep(120);
    }
    NOW=tIn; w.STATE.view='checkin'; w.render();
    ok(/Kirim Absen Masuk|Absen Masuk/.test(w.document.getElementById('app').textContent), 'layar absen menawarkan Absen Masuk pukul '+sc.inT);
    await submit('in');
    rec=D.attendance[ym].E1[day]; ok(rec && rec.checkIn===sc.inT && Object.keys(D.attendance[ym].E1).length===1, 'absen masuk '+sc.inT+' tercatat di tanggal shift ('+day+')');
    var md=w.getMatchDay('E1',ym,day); ok(md.status===(sc.late?'telat':'hadir') && md.lateMinutes===(sc.late||0), 'status '+md.status+', telat '+md.lateMinutes+' menit');
    w.dailyToggle('E1', iso, 'a1');   /* 1 dari 2 tugas dicentang */
    w.addRekapEntry('E1',{title:'Patroli malam',date:iso,status:'done'});
    var out=false;
    for(var ms=tIn; ms<=tHold; ms+=300000){
      if(!out && ms>=tOut){ NOW=tOut; w.SESSION={role:'staff',empId:'E1'}; w.STATE.view='checkin'; w.render(); await submit('out'); out=true;
        ok(rec===D.attendance[ym].E1[day] && rec.checkOut===sc.outT && Object.keys(D.attendance[ym].E1).length===1, 'absen pulang '+sc.outT+' masuk ke catatan yang sama, tidak membuat catatan baru'); }
      NOW=ms; w.SESSION={role:'staff',empId:'E1'};
      if(w.attendanceDayFor('E1').iso!==iso) note('hari absen aktif',ms);
      w.STATE.view='checkin';
      if(strip(w.renderCheckinPage()).indexOf(sc.inT)===-1) note('halaman Absen',ms);
      if(strip(w.renderBentoHero(w.getEmployee('E1'),'staff')).indexOf(sc.inT)===-1) note('kartu utama Beranda',ms);
      if(strip(w.renderDashboardHeader(w.getEmployee('E1'),false)).indexOf(sc.inT)===-1) note('header Beranda',ms);
      if(strip(w.renderTodayCheckinCard('E1')).indexOf(sc.inT)===-1) note('kartu absen Beranda',ms);
      if(!/1 dari 2 selesai/.test(strip(w.renderDailyTaskQuick()))) note('Tugas Harian (Beranda)',ms);
      if(!/1\/2/.test(strip(w.renderDailyTasksPage()))) note('halaman Tugas Harian',ms);
      if(w.rekapTodayEntries('E1').length<1) note('Rekap Kerja',ms);
      var ws=w.workStatusEffective('E1'); if(!out ? !(ws && ws.k==='bekerja') : !!ws) note('status kerja',ms);
      var st=w.workTimerState(rec.checkIn, rec.checkOut||'', w.targetMinFor('E1',iso)), want=((out?tOut:ms)-tIn)/1000;
      if(!st || Math.abs(st.sec-want)>1) note('timer kerja',ms);
      if(!out && !reached && st.phase!=='work') reached=(ms-tIn)/60000;
      if(!out && !ot && st.phase==='overtime') ot=(ms-tIn)/60000;
      var pt=w.widgetPayload().timer; if(!pt || pt.i!==tIn || pt.o!==(out?tOut:0) || pt.d!==iso) note('widget timer',ms);
      var h=w.reportStatsFor(w.getEmployee('E1'),ym).hours; if(h+0.001<prevH || Math.abs(h*3600-want)>61) note('laporan jam kerja',ms); prevH=h;
      w.SESSION={role:'hr',empId:null,hrAccountId:null};
      if(strip(w.renderAdminDashboardBase()).indexOf(sc.inT)===-1) note('dashboard HR',ms);
      w.SESSION={role:'hod',empId:'H1'};
      if(strip(w.renderHodAttendancePage()).indexOf(sc.inT)===-1) note('absensi tim HOD',ms);
      if(!/1\/2 tugas/.test(strip(w.renderDailyTaskTeam(w.getEmployee('H1'))))) note('progres tim HOD',ms);
    }
    var ks=Object.keys(bad);
    ok(!ks.length, 'sampai '+when(tHold)+' tidak ada yang ter-reset'+(ks.length?' -> RESET: '+ks.map(function(k){ return k+' mulai '+bad[k][0]; }).join('; '):''));
    ok(rec.rekapCount===1 && w.todosOf('E1').every(function(t){ return w.rekapDateOf(t)===iso; }), 'rekap kerja ikut tanggal shift');
    if(sc.sw){ NOW=at(21,sc.sw); w.SESSION={role:'staff',empId:'E1'}; var a=w.attendanceDayFor('E1');
      ok(a.day===day+1 && !a.prev && !a.next, sc.sw+' tgl 21: siap untuk hari/shift berikutnya'); }
    return {reached:reached, ot:ot};
  }

  await sim({n:'N10 22:00-06:00', s:'22:00', e:'06:00', inD:20, inT:'21:55', outD:21, outT:'06:05', hold:'12:00', sw:'12:10', next:['22:00','06:00']});
  await sim({n:'Shift 3 23:00-07:00, besoknya libur', s:'23:00', e:'07:00', inD:20, inT:'23:00', outD:21, outT:'07:10', hold:'13:05', sw:'13:15'});
  await sim({n:'5 jam 19:00-00:00, pulang 00:05', s:'19:00', e:'00:00', inD:20, inT:'18:50', outD:21, outT:'00:05', hold:'06:00', sw:'06:10', next:['19:00','00:00']});
  await sim({n:'5 jam 20:00-01:00', s:'20:00', e:'01:00', inD:20, inT:'20:00', outD:21, outT:'01:30', hold:'07:25', sw:'07:35'});
  await sim({n:'15:00-23:00, pulang 23:05', s:'15:00', e:'23:00', inD:20, inT:'14:55', outD:20, outT:'23:05', hold:'05:00', sw:'05:10'});
  await sim({n:'00:00-08:00, datang 23:45 malam sebelumnya', s:'00:00', e:'08:00', day:21, inD:20, inT:'23:45', outD:21, outT:'08:05', hold:'23:55'});
  await sim({n:'Telat: masuk 00:20 untuk shift 23:00', s:'23:00', e:'07:00', inD:21, inT:'00:20', outD:21, outT:'07:05', hold:'13:00', sw:'13:10', late:80});

  console.log('\n[Lupa absen pulang & shift beruntun]');
  D.schedules[ym]={E1:{20:{type:'kerja',start:'22:00',end:'06:00'},21:{type:'kerja',start:'10:00',end:'18:00'}}}; D.attendance[ym]={E1:{20:{checkIn:'22:00'}}};
  w.SESSION={role:'staff',empId:'E1'};
  function dayAt(h){ NOW=at(21,h); return w.attendanceDayFor('E1'); }
  ok(dayAt('08:00').day===20 && dayAt('08:00').over, '08:00: masih bisa absen pulang shift semalam');
  ok(dayAt('09:05').day===21, '09:05: shift hari ini mulai 10:00 -> tidak terhalang catatan semalam');
  D.schedules[ym].E1[21]={type:'kerja',start:'06:00',end:'14:00'};
  ok(dayAt('06:00').day===20, 'shift beruntun 06:00: absen pulang shift malam dulu');
  NOW=at(21,'06:10'); w.STATE.view='checkin'; w.render();
  var nb=w.document.querySelector('[data-action="ck-new-shift"]'); ok(!!nb, 'ada tombol "Absen Masuk untuk Hari Ini"');
  if(nb){ nb.click(); ok(w.checkinDayFor('E1').day===21, 'setelah ditekan: absen masuk untuk tanggal 21'); w.resetCheckinDraft(); }
  D.schedules[ym]={E1:{20:{type:'kerja',start:'08:00',end:'17:00'},21:{type:'kerja',start:'08:00',end:'17:00'}}}; D.attendance[ym]={E1:{20:{checkIn:'07:55',checkOut:'17:05'}}};
  ok(dayAt('00:05').day===21, 'shift siang biasa: 00:05 tetap hari baru');
  ok(w.getMatchDay('E1',ym,21).status==='akan_datang', '00:05: shift pagi nanti "Akan Datang", bukan langsung Alpha');
  NOW=at(21,'08:30'); ok(w.getMatchDay('E1',ym,21).status==='alpha', '08:30 belum absen: Alpha seperti biasa');

  console.log('\n[Target jam kerja mengikuti jadwal]');
  var T=function(a,b){ return w.shiftTargetMin({type:'kerja',start:a,end:b}); };
  ok(T('09:00','14:00')===300 && T('19:00','00:00')===300 && T('06:00','14:00')===480 && T('08:00','17:00')===540 && T('07:00','19:00')===720, 'durasi: 5 jam, 5 jam malam, 8, 9, 12 jam');
  ok(w.shiftOtMin(300)===360 && w.shiftOtMin(480)===540 && w.shiftOtMin(540)===540 && w.shiftOtMin(720)===720, 'lembur: 5 jam -> lewat 6; 8 & 9 jam -> lewat 9; 12 jam -> lewat 12');
  ok(w.shiftTargetMin(null)===480 && w.shiftTargetMin({type:'libur'})===480, 'tanpa jadwal: cadangan 8 jam');
  D.schedules[ym].E1[21]={type:'kerja',start:'09:00',end:'14:00'}; D.attendance[ym].E1={21:{checkIn:'08:50'}};
  D.notifications=[]; try{ w.localStorage.clear(); }catch(e){} w.STATE.loaded=true; w.STATE.wrKey='';
  NOW=at(21,'13:55'); w.workReminderSync(); ok(!D.notifications.length, 'datang 08:50, pukul 13:55: belum diingatkan pulang (jadwal selesai 14:00)');
  NOW=at(21,'14:00'); w.workReminderSync(); ok(D.notifications.length===1 && /Sudah 5 jam kerja/.test(D.notifications[0].message), '14:00: "Sudah 5 jam kerja", bukan 8 jam');
  ok(w.notifKind({message:'Sudah 5 jam kerja hari ini.'}).k==='sys', 'ikon notifikasi pengingat 5 jam benar');
  var body=strip(w.renderCheckinPage()); ok(/5 jam/.test(body) && !/8 jam/.test(body), 'halaman Absen menyebut 5 jam, bukan 8 jam');
  D.attendance[ym].E1[21].checkOut='15:20'; w.STATE.view='report'; w.STATE.currentMonth=ym;
  var rp=w.renderReportPage(); ok(!/target 8 jam|9 jam\+/.test(rp) && /rp-b-ot/.test(rp), 'grafik laporan: 6,5 jam pada shift 5 jam ditandai lembur');

  console.log('\n[Simpan aman: tidak menimpa absen orang lain]');
  await sleep(400); fresh(); var row={value:JSON.stringify(D),updated_at:'T1'}, log=[];
  w.SUPABASE_URL='https://x.supabase.co'; w.SUPABASE_ANON_KEY='k';
  var other=JSON.parse(row.value); other.attendance[ym].H1={21:{checkIn:'07:58',u:'2026-12-21T00:58:00.000Z',source:'self'}};
  var raced=false, seq=1;
  w.fetch=function(url,o){ o=o||{}; var m=o.method||'GET'; log.push(m); var res=function(b,s){ return Promise.resolve({ok:!s||s<400,status:s||200,json:function(){return Promise.resolve(b);},text:function(){return Promise.resolve('');}}); };
    if(url.indexOf('kv_store')===-1) return res([]);
    if(m==='GET'){ var snap={value:row.value,updated_at:row.updated_at}; if(!raced && url.indexOf('value')!==-1){ raced=true; row={value:JSON.stringify(other),updated_at:'T2'}; } return res([snap]); }
    if(m==='PATCH'){ var ex=decodeURIComponent(/updated_at=eq\.([^&]+)/.exec(url)[1]); if(ex!==row.updated_at) return res([]); row={value:JSON.parse(o.body).value,updated_at:'S'+(++seq)}; return res([{key:'hrdb'}]); }
    row={value:JSON.parse(o.body).value,updated_at:'P'}; return res(null); };
  D.attendance[ym].E1[22]={checkIn:'08:00',u:'2026-12-22T01:00:00.000Z',source:'self'};
  await w.saveDB(true);
  var fin=JSON.parse(row.value).attendance[ym];
  ok(fin.H1 && fin.H1[21] && fin.H1[21].checkIn==='07:58', 'absen orang lain yang masuk di sela penyimpanan TIDAK tertimpa');
  ok(fin.E1 && fin.E1[22] && fin.E1[22].checkIn==='08:00', 'absen sendiri juga tersimpan');
  ok(log.filter(function(m){return m==='PATCH';}).length===2 && log.indexOf('POST')===-1, 'bentrok -> baca ulang & gabung, lalu tersimpan di percobaan kedua');

  console.log('\n[Server: pengingat belum absen untuk shift malam]');
  var mod=await import(path.join(__dirname,'..','scripts','run-schedules.mjs'));
  var sdb=function(s,e,att){ return {employees:[{id:'A',name:'Andi',department:'FO',active:true}],schedules:{'2026-12':{A:{20:{type:'kerja',start:s,end:e}}}},attendance:{'2026-12':{A:{20:att||{}}}},notifications:[]}; };
  var wib=function(d,h,m){ return Date.UTC(2026,11,d,h-7,m); };
  var x=sdb('23:45','07:45'); ok(mod.runAttMissing(x,wib(21,0,20)).length===2 && mod.runAttMissing(x,wib(21,0,30)).length===0, 'shift 23:45 belum absen: diberi tahu 00:20, sekali saja');
  ok(mod.runAttMissing(sdb('22:00','06:00',{checkIn:'21:58'}),wib(21,1,0)).length===0, 'sudah absen 21:58: tidak dianggap belum absen setelah 00:00');

  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})().catch(function(e){ console.log('ERROR',e); process.exit(1); });
