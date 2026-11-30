/* Tes: tukar shift/libur — 2 mode, alur Rekan->HOD->HR, alasan wajib, Berkas A4. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function click(w,sel){ var el=typeof sel==='string'?w.document.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; w.confirm=function(){return true;}; await sleep(400);
  w.STATE.loaded=true; w.saveDB=function(){ return Promise.resolve(true); };
  w.DB.settings=w.DB.settings||{}; w.DB.settings.approveVerify=false;
  w.DB.departmentHods={Service:['H1']};
  w.DB.employees=[
    {id:'S1',name:'Sari Staff',username:'sari',department:'Service',position:'Waiter',active:true},
    {id:'S2',name:'Agus Rekan',username:'agus',department:'Service',position:'Waiter',active:true},
    {id:'H1',name:'Budi HOD',username:'budi',department:'Service',position:'Supervisor',active:true}
  ];
  w.DB.swapRequests=[];

  console.log('\n[Alasan wajib]');
  w.SESSION={role:'staff',empId:'S1'}; w.STATE.swapMode='self'; w.STATE.view='swap-request'; w.render(); await sleep(20);
  d.getElementById('sw_mydate').value='2026-12-01';
  d.getElementById('sw_todate').value='2026-12-03';
  // reason kosong
  click(w,'[data-action="submit-swap-request"]'); await sleep(30);
  ok((w.DB.swapRequests||[]).length===0, 'tanpa alasan, pengajuan ditolak (alasan wajib)');

  console.log('\n[Ganti sendiri -> HOD -> HR]');
  d.getElementById('sw_reason').value='Ada keperluan keluarga';
  click(w,'[data-action="submit-swap-request"]'); await sleep(40);
  var selfReq=(w.DB.swapRequests||[])[0];
  ok(selfReq && selfReq.mode==='self' && selfReq.status==='pending_hod', 'ganti sendiri masuk ke HOD (pending_hod)');

  console.log('\n[Tukar dengan rekan: Rekan -> HOD -> HR]');
  w.SESSION={role:'staff',empId:'S1'}; w.STATE.swapMode='peer'; w.render(); await sleep(20);
  d.getElementById('sw_mydate').value='2026-12-05';
  d.getElementById('sw_peer').value='S2';
  d.getElementById('sw_peerdate').value='2026-12-06';
  d.getElementById('sw_reason').value='Tukar libur dengan Agus';
  click(w,'[data-action="submit-swap-request"]'); await sleep(40);
  var peerReq=(w.DB.swapRequests||[]).filter(function(r){return r.mode==='peer';})[0];
  ok(peerReq && peerReq.status==='pending_peer' && peerReq.peerEmpId==='S2', 'tukar dgn rekan menunggu konfirmasi rekan (pending_peer)');

  // Rekan konfirmasi
  w.SESSION={role:'staff',empId:'S2'}; w.render(); await sleep(20);
  ok(/Permintaan Tukar untuk Anda/.test(d.getElementById('app').textContent) && d.querySelector('[data-action="swap-peer-approve"][data-id="'+peerReq.id+'"]'), 'rekan melihat permintaan konfirmasi');
  click(w,'[data-action="swap-peer-approve"][data-id="'+peerReq.id+'"]'); await sleep(40);
  ok(w.swapFindById(peerReq.id).status==='pending_hod' && w.swapFindById(peerReq.id).peerDecisionAt, 'setelah rekan setuju, lanjut ke HOD');

  // HOD setujui
  w.SESSION={role:'hod',empId:'H1'}; w.render(); await sleep(20);
  ok(d.querySelector('[data-action="swap-approve"][data-id="'+peerReq.id+'"]'), 'HOD melihat pengajuan tim');
  click(w,'[data-action="swap-approve"][data-id="'+peerReq.id+'"]'); await sleep(40);
  ok(w.swapFindById(peerReq.id).status==='pending_hr' && w.swapFindById(peerReq.id).hodDecisionAt, 'HOD setuju -> menunggu HR');

  // HR setujui final
  w.SESSION={role:'hr',empId:null}; w.STATE.view='swap-approval'; w.render(); await sleep(20);
  ok(d.querySelector('[data-action="swap-approve"][data-id="'+peerReq.id+'"]'), 'HR melihat pengajuan di halaman persetujuan');
  click(w,'[data-action="swap-approve"][data-id="'+peerReq.id+'"]'); await sleep(40);
  ok(w.swapFindById(peerReq.id).status==='approved' && w.swapFindById(peerReq.id).hrDecisionAt, 'HR setuju final -> disetujui');

  console.log('\n[Berkas A4 tukar]');
  var a4=w.renderOfficialA4DocHtml('swap', w.swapFindById(peerReq.id), false);
  ok(/TUKAR SHIFT \/ HARI LIBUR/.test(a4) && /Tukar libur dengan Agus/.test(a4) && /Agus Rekan/.test(a4), 'A4 tukar memuat judul, alasan, dan nama rekan');
  ok(/a4-sign-Decision ok/.test(a4), 'A4 menampilkan status persetujuan (badge berwarna)');

  console.log('\n[Tolak oleh HOD dgn alasan]');
  w.SESSION={role:'hod',empId:'H1'}; w.STATE.view='swap-request'; w.render(); await sleep(20);
  // selfReq (S1) masih pending_hod -> HOD tolak
  click(w,'[data-action="swap-reject"][data-id="'+selfReq.id+'"]'); await sleep(20);
  d.getElementById('swapRejectNote').value='Jadwal tim sedang padat';
  click(w,'[data-action="confirm-swap-reject"][data-id="'+selfReq.id+'"]'); await sleep(40);
  var sr=w.swapFindById(selfReq.id);
  ok(sr.status==='rejected' && sr.rejectedBy==='hod' && sr.hodNote==='Jadwal tim sedang padat', 'HOD menolak dgn alasan tercatat');

  console.log('\n[Berkas A4 formal: font Arial]');
  ok(/font-family:Arial,Helvetica,sans-serif/.test(html), 'Berkas A4 memakai font Arial');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
