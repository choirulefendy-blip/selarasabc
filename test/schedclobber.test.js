/* Tes: pengajuan jadwal HOD & permintaan perangkat tidak hilang tertimpa perangkat lain. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  var SERVER={};
  w.BACKEND='supabase'; w.hasRemoteStorage=function(){ return true; };
  var FAIL_REMOTE_SET=false;
  w.remoteGet=function(k){ return Promise.resolve(SERVER[k]!==undefined?{value:SERVER[k]}:null); };
  w.storageSet=function(k,v){ if(FAIL_REMOTE_SET) return Promise.reject(new Error('net')); SERVER[k]=v; return Promise.resolve({key:k,value:v}); };
  w.remoteSet=function(k,v){ if(FAIL_REMOTE_SET) return Promise.reject(new Error('net')); SERVER[k]=v; return Promise.resolve({key:k,value:v}); };
  w.STATE.offline=false; w.STATE.loadError=false; w.STATE.loaded=true;

  function baseDB(extra){
    var b={employees:[], departmentHods:{}, schedules:{}, scheduleApprovals:[], loginDevices:{},
      notifications:[], todos:[], announcements:[], activityLog:[], attendance:{},
      leaveRequests:[], swapRequests:[], overtimeRequests:[], formRequests:[], kpiRecords:[]};
    if(extra) for(var k in extra) b[k]=extra[k];
    return b;
  }

  console.log('\n[Pengajuan jadwal Finance tidak hilang ditimpa perangkat lain]');
  // Server: HOD Finance sudah mengajukan jadwal (approval + sel jadwal)
  var finApproval={id:'SA_FIN', department:'Finance', ym:'2026-12', status:'pending', submittedAt:'2026-12-02T01:00:00.000Z'};
  SERVER.hrdb=JSON.stringify(baseDB({
    departmentHods:{Finance:['FH1']},
    scheduleApprovals:[finApproval],
    schedules:{'2026-12':{FH1:{1:{type:'kerja',start:'08:00',end:'16:00'}}}}
  }));
  // Perangkat lain (mis. HR / perangkat baru di gerbang login) punya salinan TANPA Finance, lalu menyimpan
  w.SESSION={role:'hr',empId:null};
  w.DB.departmentHods={Marketing:['M1']};
  w.DB.scheduleApprovals=[{id:'SA_MKT',department:'Marketing',ym:'2026-12',status:'pending',submittedAt:'2026-12-01T00:00:00.000Z'}];
  w.DB.schedules={};
  await w.saveDB(true);
  var srv=JSON.parse(SERVER.hrdb);
  ok(srv.scheduleApprovals.some(function(a){ return a.id==='SA_FIN'; }), 'pengajuan jadwal Finance tetap ada setelah perangkat lain menyimpan');
  ok(srv.scheduleApprovals.some(function(a){ return a.id==='SA_MKT'; }), 'pengajuan Marketing milik perangkat ini juga ikut tersimpan (gabung)');
  ok(srv.schedules['2026-12'] && srv.schedules['2026-12'].FH1 && srv.schedules['2026-12'].FH1[1], 'sel jadwal Finance tidak hilang');
  ok(srv.departmentHods.Finance && srv.departmentHods.Finance[0]==='FH1', 'penugasan HOD Finance tidak hilang');

  console.log('\n[Perangkat baru di gerbang login tidak menimpa jadwal server]');
  // Server berisi Finance; perangkat BARU (belum login) hanya ingin menulis permintaan perangkat
  SERVER.hrdb=JSON.stringify(baseDB({
    employees:[{id:'FE1',name:'Rudi Finance',department:'Finance',active:true}],
    departmentHods:{Finance:['FH1']},
    scheduleApprovals:[finApproval],
    schedules:{'2026-12':{FH1:{1:{type:'kerja'}}}}
  }));
  // perangkat baru: DB lokal nyaris kosong (baru load sebagian), status login gate
  w.SESSION={role:null,empId:null};
  w.DB.scheduleApprovals=[]; w.DB.schedules={}; w.DB.departmentHods={}; w.DB.loginDevices={};
  w.DB.notifications=[];
  w.currentDeviceId=function(){ return 'dev-baru-3'; };
  var okSent=await w.deviceRequestPending({id:'FE1',name:'Rudi Finance'}, 'mobile');
  ok(okSent===true, 'deviceRequestPending melapor BERHASIL (terverifikasi mendarat di server)');
  var srv2=JSON.parse(SERVER.hrdb);
  ok(srv2.scheduleApprovals.some(function(a){ return a.id==='SA_FIN'; }), 'permintaan login perangkat baru TIDAK menghapus pengajuan jadwal Finance');
  ok(srv2.loginDevices['emp:FE1'] && srv2.loginDevices['emp:FE1']['dev-baru-3'] && srv2.loginDevices['emp:FE1']['dev-baru-3'].status==='pending', 'permintaan perangkat baru tersimpan (status pending)');
  ok(srv2.notifications.some(function(n){ return n.audience && n.audience.type==='hr' && /Permintaan perangkat baru/.test(n.message); }), 'notifikasi ke HR untuk permintaan perangkat tersimpan');
  ok(srv2.notifications.filter(function(n){ return n.audience && n.audience.type==='hr' && /Permintaan perangkat baru/.test(n.message); }).length===1, 'notifikasi HR tidak dobel (sekali per permintaan)');

  console.log('\n[HR melihat permintaan perangkat setelah sinkron]');
  w.SESSION={role:'hr',empId:null};
  w.DB.loginDevices={}; w.DB.notifications=[];
  await w.saveDB(true); // HR menyimpan sesuatu -> merge-before-write menarik permintaan
  ok((w.pendingDeviceRequests()||[]).some(function(p){ return p.id==='dev-baru-3'; }), 'kartu HR memuat permintaan perangkat baru setelah sinkron');

  console.log('\n[Tulisan gagal ke server dilaporkan JUJUR sebagai gagal (bukan diam-diam lokal)]');
  // Server berisi Finance; perangkat baru di jaringan buruk -> semua remoteSet gagal
  SERVER.hrdb=JSON.stringify(baseDB({
    employees:[{id:'FE1',name:'Rudi Finance',department:'Finance',active:true}],
    departmentHods:{Finance:['FH1']}, scheduleApprovals:[finApproval],
    schedules:{'2026-12':{FH1:{1:{type:'kerja'}}}}
  }));
  var serverBefore=SERVER.hrdb;
  w.SESSION={role:null,empId:null};
  w.DB.loginDevices={}; w.DB.notifications=[];
  w.currentDeviceId=function(){ return 'dev-buruk-9'; };
  FAIL_REMOTE_SET=true;
  var okSent2=await w.deviceRequestPending({id:'FE1',name:'Rudi Finance'}, 'mobile');
  FAIL_REMOTE_SET=false;
  ok(okSent2===false, 'deviceRequestPending melapor GAGAL saat tulisan server gagal (tidak pura-pura berhasil)');
  ok(SERVER.hrdb===serverBefore, 'server tidak berubah saat tulisan gagal (tidak ada penulisan sebagian/menimpa)');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
