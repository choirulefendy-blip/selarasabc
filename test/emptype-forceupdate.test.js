/* Tes: tipe karyawan (Daily Worker/Freelance) + gerbang wajib perbarui APK. */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function click(w,sel){ var el=typeof sel==='string'?w.document.querySelector(sel):sel; if(!el) throw new Error('tidak ada: '+sel); el.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window; w.console.error=function(){}; w.scrollTo=function(){}; w.confirm=function(){return true;}; await sleep(400);
  var d=w.document;
  w.STATE.offline=false; w.STATE.loadError=false; w.STATE.loaded=true;
  w.saveDB=function(){ return Promise.resolve(true); };
  w.pwSweep=function(){ return Promise.resolve(); };

  console.log('\n[Tipe karyawan]');
  w.SESSION={role:'hr',empId:null};
  w.DB.employees=[];
  w.openModal(w.employeeModalHtml(null));
  ok(!!d.getElementById('f_empType'), 'form karyawan punya pilihan Tipe Karyawan');
  var opts = Array.prototype.map.call(d.getElementById('f_empType').options, function(o){ return o.value; });
  ok(opts.indexOf('Harian')!==-1 && opts.indexOf('Freelance')!==-1, 'pilihan memuat Harian (Daily Worker) & Freelance');
  d.getElementById('f_name').value='BUDI HARIAN';
  d.getElementById('f_username').value='budih';
  d.getElementById('f_empType').value='Harian';
  var saveBtn=d.querySelector('[data-action="save-employee"]');
  click(w, saveBtn); await sleep(60);
  var emp=(w.DB.employees||[])[0];
  ok(emp && emp.empType==='Harian', 'tipe karyawan tersimpan (Harian)');

  // tampil di daftar + filter
  w.STATE.view='employees'; w.render(); await sleep(20);
  ok(/Harian/.test(d.getElementById('app').textContent), 'tipe tampil di daftar karyawan');
  w.DB.employees.push({id:'E2',name:'SITI TETAP',username:'siti',active:true,department:'Marketing',empType:'Tetap'});
  w.STATE.employeeFilterType='Harian'; w.render(); await sleep(20);
  var bodyTxt=d.getElementById('app').textContent;
  ok(/BUDI HARIAN/.test(bodyTxt) && !/SITI TETAP/.test(bodyTxt), 'filter tipe hanya menampilkan karyawan Harian');
  w.STATE.employeeFilterType='';

  console.log('\n[Gerbang wajib perbarui APK]');
  ok(w.appVerCmp('1.5','1.9')<0 && w.appVerCmp('1.60','1.9')>0 && w.appVerCmp('1.7','1.7')===0, 'perbandingan versi dotted-numeric benar');
  // browser biasa: tidak pernah diblokir
  w.DB.settings.forceUpdate=true; w.DB.settings.minAppVersion='1.9';
  ok(w.forceUpdateBlocked()===false, 'browser biasa tidak diblokir walau wajib-update aktif');
  // native + versi di bawah minimum -> blokir
  w.Capacitor={ isNativePlatform:function(){return true;} };
  w.APP_VERSION='1.5';
  ok(w.forceUpdateBlocked()===true, 'APK lama (1.5 < 1.9) diblokir');
  w.SESSION={}; w.render(); await sleep(20);
  ok(/Wajib Perbarui Aplikasi/.test(d.getElementById('app').textContent) && d.querySelector('[data-action="force-update-download"]'), 'layar wajib perbarui tampil dengan tombol unduh');
  // native + versi memenuhi minimum -> tidak diblokir
  w.DB.settings.minAppVersion='1.3';
  ok(w.forceUpdateBlocked()===false, 'APK yang memenuhi versi minimum tidak diblokir');
  // fitur dimatikan -> tidak diblokir
  w.DB.settings.minAppVersion='1.9'; w.DB.settings.forceUpdate=false;
  ok(w.forceUpdateBlocked()===false, 'gerbang mati saat fitur dinonaktifkan');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
