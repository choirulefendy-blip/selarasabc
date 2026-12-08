/* Tes: HOD dibatasi per PROPERTI — hanya kelola staf propertinya (jadwal, tim, persetujuan). */
var fs=require('fs'),path=require('path'),JSDOM=require('jsdom').JSDOM;
var html=fs.readFileSync(path.join(__dirname,'..','web','index.html'),'utf8')
  .replace(/var SUPABASE_URL = '[^']*'/,"var SUPABASE_URL = ''").replace(/var SUPABASE_ANON_KEY = '[^']*'/,"var SUPABASE_ANON_KEY = ''");
var pass=0,fail=0; function ok(c,n){ if(c){pass++;console.log('  ok   - '+n);}else{fail++;console.log('  FAIL - '+n);} }
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function ids(arr){ return arr.map(function(e){return e.id;}).sort(); }
(async function(){
  var dom=new JSDOM(html,{url:'https://abcselaras.my.id/web/',runScripts:'dangerously',pretendToBeVisual:true});
  var w=dom.window,d=w.document; w.console.error=function(){}; w.scrollTo=function(){}; await sleep(400);
  w.STATE.loaded=true; w.saveDB=function(){ return Promise.resolve(); };
  w.DB.properties=['Padi Heritage','Kaly'];
  w.DB.employees=[
    {id:'HPHM',name:'Rina FO PHM',department:'Front Office',position:'Supervisor',properties:['Padi Heritage'],active:true},
    {id:'HKALY',name:'Toni FO Kaly',department:'Front Office',position:'Supervisor',properties:['Kaly'],active:true},
    {id:'A1',name:'Andi',department:'Front Office',position:'FO',properties:['Padi Heritage'],active:true},
    {id:'A2',name:'Ayu',department:'Front Office',position:'FO',properties:['Padi Heritage'],active:true},
    {id:'B1',name:'Budi',department:'Front Office',position:'FO',properties:['Kaly'],active:true}
  ];
  w.DB.departmentHods={'Front Office':['HPHM','HKALY']};
  w.DB.departmentHodProps={'Front Office':{HPHM:['Padi Heritage'],HKALY:['Kaly']}};
  w.DB.schedules={};

  console.log('\n[getTeamForHod dibatasi properti]');
  ok(JSON.stringify(ids(w.getTeamForHod('HPHM')))===JSON.stringify(['A1','A2','HPHM']), 'HOD PHM hanya lihat staf FO PHM (A1,A2,HPHM)');
  ok(JSON.stringify(ids(w.getTeamForHod('HKALY')))===JSON.stringify(['B1','HKALY']), 'HOD Kaly hanya lihat staf FO Kaly (B1,HKALY)');
  ok(w.hodManagesEmployee('HPHM', w.getEmployee('A1'))===true && w.hodManagesEmployee('HPHM', w.getEmployee('B1'))===false, 'hodManagesEmployee memisahkan properti');

  console.log('\n[HOD bebas (tanpa setelan properti) tetap kelola semua]');
  w.DB.departmentHodProps={}; // reset -> bebas
  ok(JSON.stringify(ids(w.getTeamForHod('HPHM')))===JSON.stringify(['A1','A2','B1','HKALY','HPHM']), 'tanpa batasan, HOD lihat semua staf dept (default lama)');
  w.DB.departmentHodProps={'Front Office':{HPHM:['Padi Heritage'],HKALY:['Kaly']}}; // kembalikan

  console.log('\n[Builder jadwal HOD PHM hanya tampil staf PHM]');
  w.SESSION={role:'hod',empId:'HPHM'};
  w.STATE.view='schedule'; w.STATE.currentMonth='2026-12'; w.STATE.selectedHodDepartment='Front Office'; w.STATE.selectedHodProperty=null; w.STATE.schedView='sheet';
  w.render(); await sleep(30);
  var cellEmps={}; Array.prototype.forEach.call(d.querySelectorAll('.ss-cell'), function(td){ cellEmps[td.getAttribute('data-emp')]=true; });
  ok(cellEmps['A1']&&cellEmps['A2']&&cellEmps['HPHM']&&!cellEmps['B1']&&!cellEmps['HKALY'], 'grid jadwal hanya memuat staf PHM, bukan Kaly');
  ok(/Properti:\s*Padi Heritage/.test(d.getElementById('app').textContent), 'properti aktif tampil di builder');

  console.log('\n[Ajukan jadwal -> approval ber-properti]');
  var btn=d.querySelector('[data-action="submit-department-schedule-for-approval"]');
  ok(btn && btn.getAttribute('data-prop')==='Padi Heritage', 'tombol ajukan membawa properti PHM');
  btn.click(); await sleep(30);
  ok(!!w.getScheduleApproval('Front Office','2026-12','Padi Heritage'), 'approval PHM dibuat');
  ok(!w.getScheduleApproval('Front Office','2026-12','Kaly'), 'approval Kaly TIDAK ikut terbuat (terpisah per properti)');

  console.log('\n[Staf FO PHM hanya lihat rekan & HOD PHM]');
  w.SESSION={role:'staff',empId:'A1'};
  w.STATE.view='my-schedule';
  var sched=w.renderStaffSchedule();
  ok(/Ayu/.test(sched) && /Rina FO PHM/.test(sched), 'staf PHM lihat rekan PHM (Ayu) + HOD PHM (Rina)');
  ok(!/Budi/.test(sched) && !/Toni FO Kaly/.test(sched), 'staf PHM TIDAK lihat staf/HOD Kaly');

  console.log('\n[Simpan cakupan properti HOD]');
  w.setHodProperties('HPHM','Front Office',['Padi Heritage','Kaly']);
  ok(JSON.stringify(w.getHodProperties('HPHM','Front Office').sort())===JSON.stringify(['Kaly','Padi Heritage']), 'setHodProperties menyimpan daftar properti');
  w.setHodProperties('HPHM','Front Office',[]);
  ok(w.getHodProperties('HPHM','Front Office').length===0, 'properti kosong = kelola semua (hapus batasan)');

  console.log('\nHASIL: '+pass+' lulus, '+fail+' gagal');
  process.exit(fail?1:0);
})().catch(function(e){ console.error(e); process.exit(1); });
