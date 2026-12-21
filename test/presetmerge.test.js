/* Bug: tambah Preset Shift baru tersimpan (ada trace di log) tapi hilang lagi.
   Akar: shiftPresets (& officeLocations) tak ikut di-merge, jadi "merge-sebelum-simpan" tak
   melindunginya -> perangkat lain menimpa daftar preset server dengan salinan lamanya.
   Perbaikan: merge union by-id di mergeLiveData + tombstone untuk penghapusan. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function names(arr){ return (arr||[]).map(function(x){return x.name;}).sort(); }
function has(arr,nm){ return (arr||[]).some(function(x){return x.name===nm;}); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };
  w.STATE.loaded=true; w.DB.attendance=w.DB.attendance||{};

  function basePresets(){ return [
    {id:'sp1',name:'Shift 1',start:'07:00',end:'15:00'},
    {id:'sp2',name:'Shift 2',start:'15:00',end:'23:00'},
    {id:'sp3',name:'Shift 3',start:'23:00',end:'07:00'},
    {id:'sp4',name:'Shift Back Office',start:'09:00',end:'17:00'}
  ]; }

  console.log('\n[1. Perangkat B (daftar lama) menarik server yang punya Shift 4 -> Shift 4 ikut masuk]');
  w.DB.shiftPresets=basePresets(); w.DB.deletedShiftPresets={};
  var remote=JSON.parse(JSON.stringify(w.DB));
  remote.shiftPresets=basePresets().concat([{id:'SP-new',name:'Shift 4',start:'08:00',end:'16:00',updatedAt:'2026-12-21T07:30:00.000Z'}]);
  w.mergeLiveData(remote);
  ok(has(w.DB.shiftPresets,'Shift 4'),'Shift 4 dari perangkat lain ikut tergabung (tidak hilang)');
  ok(w.DB.shiftPresets.length===5,'tidak ada duplikat/collapse (tetap 5 preset)');

  console.log('\n[2. Perangkat A baru menambah Shift 4; server masih versi lama -> Shift 4 bertahan]');
  w.DB.shiftPresets=basePresets().concat([{id:'SP-new',name:'Shift 4',start:'08:00',end:'16:00',updatedAt:'2026-12-21T07:30:00.000Z'}]);
  w.DB.deletedShiftPresets={};
  var remoteOld=JSON.parse(JSON.stringify(w.DB));
  remoteOld.shiftPresets=basePresets();          // server stale, belum punya Shift 4
  w.mergeLiveData(remoteOld);
  ok(has(w.DB.shiftPresets,'Shift 4'),'tambahan lokal Shift 4 bertahan walau server belum punya (anti-clobber)');

  console.log('\n[3. Hapus preset pakai tombstone -> tidak hidup lagi walau perangkat lain masih punya]');
  // lokal sudah hapus sp2 (tombstone), server stale masih punya sp2 tanpa tombstone
  w.DB.shiftPresets=basePresets().filter(function(p){return p.id!=='sp2';});
  w.DB.deletedShiftPresets={sp2:'2026-12-21T08:00:00.000Z'};
  var remoteStale=JSON.parse(JSON.stringify(w.DB));
  remoteStale.shiftPresets=basePresets();        // masih ada sp2
  remoteStale.deletedShiftPresets={};
  w.mergeLiveData(remoteStale);
  ok(!has(w.DB.shiftPresets,'Shift 2'),'preset yang dihapus tidak dibangkitkan lagi oleh salinan lama');

  console.log('\n[4. Tombstone dari server ikut menghapus di perangkat yang masih memegang preset itu]');
  w.DB.shiftPresets=basePresets();               // masih punya sp3
  w.DB.deletedShiftPresets={};
  var remoteDel=JSON.parse(JSON.stringify(w.DB));
  remoteDel.deletedShiftPresets={sp3:'2026-12-21T09:00:00.000Z'};
  w.mergeLiveData(remoteDel);
  ok(!has(w.DB.shiftPresets,'Shift 3'),'penghapusan di perangkat lain menyebar (sp3 ikut terhapus)');

  console.log('\n[5. officeLocations: perilaku union + tombstone yang sama]');
  w.DB.officeLocations=[{id:'loc1',name:'Batu'}]; w.DB.deletedOfficeLocations={};
  var remoteLoc=JSON.parse(JSON.stringify(w.DB));
  remoteLoc.officeLocations=[{id:'loc1',name:'Batu'},{id:'LOC-x',name:'Lokasi Baru',updatedAt:'2026-12-21T07:00:00.000Z'}];
  w.mergeLiveData(remoteLoc);
  ok(has(w.DB.officeLocations,'Lokasi Baru'),'lokasi kantor baru dari perangkat lain ikut tergabung');

  console.log('\n[6. Handler add menstempel updatedAt (cek sumber)]');
  ok(/DB\.shiftPresets\.push\(\{id: uid\('SP'\),[^}]*updatedAt: new Date\(\)\.toISOString\(\)/.test(html),'add-shift-preset menstempel updatedAt');
  ok(/DB\.deletedShiftPresets\[delShiftId\] = new Date\(\)\.toISOString\(\)/.test(html),'delete-shift-preset menulis tombstone');

  console.log('\n'+pass+' ok, '+fail+' FAIL');
  process.exit(fail?1:0);
})();
