var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.chatPoll=function(){}; w.fetch=function(){ return Promise.reject(new Error('no net')); };
  var D=w.DB; D.settings.bpjsKesehatanPct=1; D.settings.bpjsKetenagakerjaanPct=2;
  D.employees.push({id:'E1',name:'Fadjar',username:'fadjar',password:'lama',department:'Front Office',properties:[],baseSalary:3000000,active:true});
  w.SESSION={role:'hr',empId:null,hrAccountId:null}; w.STATE.loaded=true;
  var click=function(a){ d.querySelector('[data-action="'+a+'"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true})); };
  var P=function(){ return w.computePayroll('E1','2026-12'); }, $=function(i){ return d.getElementById(i); };
  ok(P().bpjsKes===30000 && P().bpjsTK===60000,'kosong: tetap otomatis dari persentase');
  w.openModal(w.employeeModalHtml(w.getEmployee('E1')));
  ok($('f_bpjsKesAmt').value==='' && /30000/.test($('f_bpjsKesAmt').placeholder),'form menampilkan perkiraan otomatis');
  $('f_bpjsKesAmt').value='45.500'; $('f_bpjsTkAmt').value='0';
  click('emp-pw-new'); var np=$('f_password').value; ok(/^[a-z2-9]{8}$/.test(np),'password baru dibuat & terlihat');
  var copied=''; Object.defineProperty(w.navigator,'clipboard',{value:{writeText:function(t){copied=t;return Promise.resolve();}},configurable:true});
  click('emp-pw-copy'); ok(copied.indexOf('fadjar')!==-1 && copied.indexOf(np)!==-1,'username & password bisa disalin');
  click('save-employee'); await sleep(700);
  var e=w.getEmployee('E1'), p=P();
  ok(p.bpjsKes===45500 && p.bpjsTK===0 && p.totalDeduction===p.lateDeduction+45500+p.othersTotal,'nominal manual dipakai di gaji (0 = tidak dipotong)');
  ok(!e.password && e.passwordHash && await w.pwVerify(np,e) && !(await w.pwVerify('lama',e)),'password baru bisa login, tersimpan ter-hash');
  ok(w.bpjsLabel(e,true)==='BPJS Kesehatan','slip: label tanpa persen bila manual');
  w.openModal(w.employeeModalHtml(e)); ok($('f_bpjsKesAmt').value==='45500' && $('f_bpjsTkAmt').value==='0','nilai manual muncul lagi saat edit');
  $('f_bpjsKesAmt').value=''; $('f_bpjsTK').checked=false; $('f_bpjsTkAmt').value='99'; click('save-employee'); await sleep(500);
  ok(P().bpjsKes===30000 && P().bpjsTK===0,'dikosongkan = otomatis lagi; tidak ikut = 0'); ok(await w.pwVerify(np,e),'password kosong tidak mengubah password');
  ok(/BPJS Kesehatan \(1%\)/.test(w.bpjsLabel(e,true)),'label otomatis memakai persen');
  w.STATE.view='payroll-detail'; w.STATE.payrollEmpId='E1'; try{ w.render(); ok(true,'halaman slip dirender'); }catch(x){ ok(false,'render '+x.message); }
  console.log('\n'+pass+' ok, '+fail+' FAIL'); process.exit(fail?1:0);
})();
