// ABC Selaras — menjalankan Notifikasi Terjadwal (dipanggil GitHub Actions tiap ~10 menit).
// Membaca data dari Supabase (tabel kv_store, key "hrdb"), mengirim notifikasi yang jatuh tempo,
// menyimpan kembali, lalu memicu push (FCM / Web Push) lewat Edge Function send-push.
// Kunci yang dipakai = kunci publik (anon) yang sama dengan aplikasi web; tidak perlu secret.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(here, '..', 'web', 'index.html'), 'utf8');
const pick = (name) => { const m = new RegExp("var " + name + " = '([^']*)'").exec(html); return m ? m[1] : ''; };
const SUPABASE_URL = process.env.SUPABASE_URL || pick('SUPABASE_URL');
const ANON = process.env.SUPABASE_ANON_KEY || pick('SUPABASE_ANON_KEY');
const PUSH_URL = process.env.PUSH_FUNCTION_URL || pick('PUSH_FUNCTION_URL');
const DRY = process.argv.includes('--dry');
// Aturan catatan cadangan absen diambil dari aplikasi supaya selalu sama persis.
const ATTJ_SRC = (/\/\*ATTJ-START\*\/([\s\S]*?)\/\*ATTJ-END\*\//.exec(html) || [])[1] || '';
export const { attjApply, attjFromPhoto } = new Function(ATTJ_SRC + '\nreturn {attjApply: attjApply, attjFromPhoto: attjFromPhoto};')();

const NS_WIB = 7 * 3600 * 1000;
const NS_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export function nsWib(ms) { const d = new Date(ms + NS_WIB); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), iso: d.toISOString().slice(0, 10) }; }
export function nsOccMs(y, m, d, hm) { const p = String(hm || '08:00').split(':'); return Date.UTC(y, m, d, +p[0] || 0, +p[1] || 0) - NS_WIB; }
export function nsDueKey(s, nowMs) {
  if (!s || s.deleted || s.active === false) return null;
  const created = Date.parse(s.createdAt || '') || 0;
  if (s.freq === 'once') {
    if (s.lastKey || !s.date) return null;
    const dp = String(s.date).split('-');
    return nowMs >= nsOccMs(+dp[0], (+dp[1]) - 1, +dp[2], s.time) ? s.date : null;
  }
  const w = nsWib(nowMs); let match = false;
  if (s.freq === 'daily') match = true;
  else if (s.freq === 'weekly') match = w.wd === (+s.weekday || 0);
  else if (s.freq === 'monthly') { const dim = new Date(Date.UTC(w.y, w.m + 1, 0)).getUTCDate(); match = w.d === Math.min(+s.monthDay || 1, dim); }
  if (!match) return null;
  const occ = nsOccMs(w.y, w.m, w.d, s.time);
  if (nowMs < occ || occ < created - 60000 || s.lastKey === w.iso) return null;
  return w.iso;
}
function label(s) {
  const t = ' pukul ' + (s.time || '08:00') + ' WIB';
  if (s.freq === 'once') return 'Sekali, ' + s.date + t;
  if (s.freq === 'daily') return 'Setiap hari' + t;
  if (s.freq === 'weekly') return 'Setiap ' + NS_DAYS[+s.weekday || 0] + t;
  return 'Setiap tanggal ' + (s.monthDay || 1) + t;
}
export function recipients(db, target) {
  const emps = (db.employees || []).filter((e) => e.active);
  const hods = db.departmentHods || {};
  const isHod = (id) => Object.keys(hods).some((k) => (hods[k] || []).includes(id));
  if (target === 'all') return emps;
  if (target === 'hod') return emps.filter((e) => isHod(e.id));
  if (target === 'staff') return emps.filter((e) => !isHod(e.id));
  if (target.startsWith('dept:')) return emps.filter((e) => e.department === target.slice(5));
  if (target.startsWith('emp:')) return emps.filter((e) => e.id === target.slice(4));
  return [];
}
function allowed(db, empId) {
  const p = ((db.notifPrefs || {}).emp || {})[empId] || {};
  return p.enabled !== false && p.hrmsg !== false;
}
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function runDue(db, nowMs) {
  const sent = [];
  for (const s of db.notifSchedules || []) {
    const key = nsDueKey(s, nowMs);
    if (!key) continue;
    const text = 'Pesan HR' + (s.fromName ? ' (' + s.fromName + ')' : '') + ': ' + s.message;
    const to = recipients(db, s.target).filter((e) => allowed(db, e.id));
    const now = new Date(nowMs).toISOString();
    db.notifications = db.notifications || [];
    for (const e of to) {
      db.notifications.unshift({ id: uid('N'), audience: { type: 'emp', empId: e.id }, message: text, link: s.link || null, createdAt: now, read: false });
      sent.push({ empId: e.id, text, link: s.link || '' });
    }
    db.notifications = db.notifications.slice(0, 200);
    s.lastKey = key; s.lastRunAt = now; s.sentCount = (s.sentCount || 0) + 1; s.updatedAt = now;
    if (s.freq === 'once') s.active = false;
    db.notifBroadcasts = db.notifBroadcasts || [];
    db.notifBroadcasts.unshift({ id: uid('NB'), target: s.target, targetLabel: s.target, message: s.message, link: s.link, count: to.length, by: 'Jadwal: ' + label(s), createdAt: now });
    db.notifBroadcasts = db.notifBroadcasts.slice(0, 100);
    console.log('Terkirim: ' + label(s) + ' -> ' + to.length + ' orang');
  }
  return sent;
}

// ---- Pengingat 30 menit sebelum shift dimulai ----
export const SHIFT_REM_MIN = 30;
const pad2 = (n) => String(n).padStart(2, '0');
function shiftAllowed(db, empId) {
  const p = ((db.notifPrefs || {}).emp || {})[empId] || {};
  return p.enabled !== false && p.shift !== false;
}
export function runShiftReminders(db, nowMs) {
  const out = [];
  const isHod = (id) => Object.values(db.departmentHods || {}).some((a) => (a || []).includes(id));
  const today = nsWib(nowMs).iso;
  db.shiftRemSent = db.shiftRemSent || {};
  for (const e of (db.employees || []).filter((x) => x.active)) {
    if (!shiftAllowed(db, e.id)) continue;
    for (const off of [0, 1]) {               // hari ini + besok (shift dini hari, mis. 00:15 -> pengingat 23:45)
      const w = nsWib(nowMs + off * 86400000);
      const ym = w.y + '-' + pad2(w.m + 1);
      const sc = (((db.schedules || {})[ym] || {})[e.id] || {})[w.d];
      if (!sc || sc.type !== 'kerja' || !sc.start) continue;
      const startMs = nsOccMs(w.y, w.m, w.d, sc.start);
      if (nowMs < startMs - SHIFT_REM_MIN * 60000 || nowMs >= startMs) continue;
      const key = w.iso + '|' + sc.start;
      if (db.shiftRemSent[e.id] === key) continue;
      const att = (((db.attendance || {})[ym] || {})[e.id] || {})[w.d];
      if (att && att.checkIn) continue;
      const nat = (db.shiftRemNative || {})[e.id];
      const nativeRecent = nat && (Date.parse(today) - Date.parse(nat)) <= 6 * 86400000;
      const text = '⏰ Pengingat shift: pekerjaan akan dimulai pukul ' + sc.start + (sc.shift ? ' (' + sc.shift + ')' : '') + ', 30 menit lagi. Jangan lupa absen masuk ya!';
      db.notifications = db.notifications || [];
      db.notifications.unshift({ id: uid('N'), audience: { type: 'emp', empId: e.id }, message: text, link: 'checkin', category: 'shift', createdAt: new Date(nowMs).toISOString(), read: false });
      db.notifications = db.notifications.slice(0, 200);
      db.shiftRemSent[e.id] = key;
      // APK Android sudah menjadwalkan notifikasi lokal yang tepat waktu -> jangan kirim push lagi (hindari dobel)
      out.push({ empId: e.id, text, link: 'checkin', push: !nativeRecent, title: 'Shift dimulai 30 menit lagi' });
    }
  }
  return out;
}

// ---- Staf belum absen 30 menit setelah jadwal masuk -> HR, HOD departemen, dan staf ybs ----
export const ATT_MISS_MIN = 30;
// Staf hanya disuruh "segera absen" bila belum terlalu lama lewat; script ini bisa terlambat berjam-jam di GitHub.
export const ATT_MISS_SELF_MAX_MIN = 180;
const PHOTO_SETTLE_MS = 3 * 60000;
// Sampai versi 1.126, form Absensi HR yang basi bisa menghapus absen staf tanpa disengaja. Penghapusan sebelum
// batas ini yang punya foto absen dibatalkan SATU kali; setelah itu penghapusan HR selalu dihormati.
export const ATT_FORM_BUG_UNTIL = '2026-12-27T17:00:00.000Z';   // 28 Des 2026 00:00 WIB
// Pulihkan absen yang tidak ada di data utama: dari catatan cadangan ("att:...") lalu dari foto absennya.
// Yang sengaja dihapus HR tidak dibangkitkan lagi (kecuali akibat bug form, lihat ATT_FORM_BUG_UNTIL).
export function recoverAttendance(db, nowMs, journal, photos, urlBase) {
  const res = { journal: 0, photo: [], deletedByHr: [] };
  const list = (journal || []).filter(Boolean).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  for (const e of list) if (attjApply(db, e)) res.journal++;
  const active = new Set((db.employees || []).filter((x) => x.active).map((x) => x.id));
  const minIso = nsWib(nowMs - 86400000).iso;
  const got = (photos || []).map((n) => attjFromPhoto(n, urlBase)).filter((e) => e && active.has(e.emp) && nowMs - e.ms >= PHOTO_SETTLE_MS && (e.ym + '-' + pad2(e.day)) >= minIso);
  // absen masuk: foto pertama; absen pulang: foto terakhir, dan hanya bila absen masuknya ada
  got.sort((a, b) => (a.type === b.type ? (a.type === 'in' ? a.ms - b.ms : b.ms - a.ms) : (a.type === 'in' ? -1 : 1)));
  for (const e of got) {
    const cur = (((db.attendance || {})[e.ym] || {})[e.emp] || {})[e.day];
    if (e.type === 'out' && !(cur && cur.checkIn)) continue;
    if (cur && (e.type === 'in' ? cur.checkIn : cur.checkOut)) continue;
    const del = (((db.attDeleted || {})[e.ym] || {})[e.emp] || {})[e.day];
    if (del && String(del) >= e.at) {
      const before = list.some((x) => x.emp === e.emp && x.ym === e.ym && +x.day === e.day && x.type === e.type && x.rec && x.rec.restored);
      if (before || String(del) >= ATT_FORM_BUG_UNTIL) { if (e.type === 'in') res.deletedByHr.push(e); continue; }
      e.at = new Date(nowMs).toISOString(); e.rec.u = e.at; e.undo = true;      // lebih baru dari tanda hapus
    }
    if (attjApply(db, e)) res.photo.push(e);
  }
  return res;
}
function onLeave(db, empId, iso) { return (db.leaveRequests || []).some((r) => r.empId === empId && r.status === 'approved' && r.startDate <= iso && (r.endDate || r.startDate) >= iso); }
// Beri tahu staf & HR bahwa absennya sudah dipulihkan (mengoreksi notifikasi "belum absen" yang keliru).
export function runRecoveredNotice(db, nowMs, rec) {
  const out = [], names = [];
  for (const e of rec.photo) {
    const emp = (db.employees || []).find((x) => x.id === e.emp); if (!emp) continue;
    const hm = e.rec[e.type === 'in' ? 'checkIn' : 'checkOut'], lbl = e.type === 'in' ? 'masuk' : 'pulang';
    names.push(emp.name + ' (' + lbl + ' ' + hm + ', tgl ' + e.day + ')');
    out.push({ to: e.emp, text: '✅ Absen ' + lbl + ' kamu pukul ' + hm + ' (tgl ' + e.day + ') sudah tercatat, dipulihkan dari foto absen. Abaikan notifikasi "belum absen" sebelumnya.', link: 'checkin', cat: 'shift', title: 'Absen kamu sudah tercatat' });
  }
  if (names.length) out.push({ to: 'hr', text: '✅ ' + names.length + ' absen dipulihkan otomatis dari foto absen: ' + names.slice(0, 15).join('; ') + (names.length > 15 ? '; dan ' + (names.length - 15) + ' lainnya' : '') + '.', link: 'attendance', cat: 'attMissing', title: 'Absen dipulihkan' });
  return pushNotifs(db, nowMs, out);
}
function pushNotifs(db, nowMs, out) {
  const now = new Date(nowMs).toISOString();
  db.notifications = db.notifications || [];
  for (const x of out) {
    db.notifications.unshift({ id: uid('N'), audience: x.to === 'hr' ? { type: 'hr' } : { type: 'emp', empId: x.to }, message: x.text, link: x.link, category: x.cat, createdAt: now, read: false });
  }
  db.notifications = db.notifications.slice(0, 200);
  return out.map((x) => ({ empId: x.to, text: x.text, link: x.link, title: x.title }));
}
function prefsOf(db, aud) { const np = db.notifPrefs || {}; return aud === 'hr' ? (np.hr || {}) : ((np.emp || {})[aud] || {}); }
function allowCat(db, aud, cat) { const p = prefsOf(db, aud); return p.enabled !== false && p[cat] !== false; }
export function runAttMissing(db, nowMs, hasProof) {
  const out = [];
  db.attMissSent = db.attMissSent || {};
  const hodsOf = (dept) => ((db.departmentHods || {})[dept] || []);
  const groups = {};   // penerima -> [teks]
  // kemarin (shift malam yang masih berjalan setelah 00:00) + hari ini
  for (const e of (db.employees || []).filter((x) => x.active)) for (const off of [-1, 0]) {
    const w = nsWib(nowMs + off * 86400000), ym = w.y + '-' + pad2(w.m + 1);
    const sc = (((db.schedules || {})[ym] || {})[e.id] || {})[w.d];
    if (!sc || sc.type !== 'kerja' || !sc.start) continue;
    const startMs = nsOccMs(w.y, w.m, w.d, sc.start);
    let endMs = nsOccMs(w.y, w.m, w.d, sc.end || '23:59'); if (endMs <= startMs) endMs += 86400000;
    if (nowMs < startMs + ATT_MISS_MIN * 60000 || nowMs >= endMs) continue;
    if ((db.attMissSent[e.id] || '') >= w.iso) continue;
    const att = (((db.attendance || {})[ym] || {})[e.id] || {})[w.d];
    if (att && att.checkIn) continue;
    if (onLeave(db, e.id, w.iso)) continue;                       // izin/cuti disetujui
    if (hasProof && hasProof(e.id, w.iso)) continue;               // ada foto absennya: jangan dituduh belum absen
    db.attMissSent[e.id] = w.iso;
    const who = e.name + (e.department ? ' (' + e.department + ')' : '');
    const late = Math.round((nowMs - startMs) / 60000);
    const line = who + ' — jadwal ' + sc.start + ', lewat ' + late + ' menit';
    if (allowCat(db, 'hr', 'attMissing')) (groups.hr = groups.hr || []).push(line);
    for (const h of hodsOf(e.department)) { if (h !== e.id && allowCat(db, h, 'attMissing')) (groups[h] = groups[h] || []).push(line); }
    if (late <= ATT_MISS_SELF_MAX_MIN && allowCat(db, e.id, 'shift')) {
      out.push({ to: e.id, text: '⚠️ Absen masukmu belum tercatat (jadwal ' + sc.start + '). Segera absen ya, atau buka aplikasi sebentar kalau tadi sinyalnya putus.', link: 'checkin', cat: 'shift', title: 'Belum absen masuk' });
    }
  }
  for (const k of Object.keys(groups)) {
    const list = groups[k];
    const text = '⚠️ Belum absen masuk: ' + (list.length === 1 ? list[0] : list.length + ' staf — ' + list.join('; ')) + '.';
    out.push({ to: k, text, link: k === 'hr' ? 'attendance' : 'hod-attendance', cat: 'attMissing', title: 'Staf belum absen' });
  }
  return pushNotifs(db, nowMs, out);
}

async function readJournal(h, nowMs) {
  const since = new Date(nowMs - 3 * 86400000).toISOString();
  const r = await fetch(SUPABASE_URL + '/rest/v1/kv_store?key=like.' + encodeURIComponent('att:*') + '&updated_at=gte.' + encodeURIComponent(since) + '&select=key,value&order=updated_at.asc&limit=5000', { headers: h });
  if (!r.ok) throw new Error('catatan cadangan: HTTP ' + r.status);
  return (await r.json()).map((x) => { try { return JSON.parse(x.value); } catch (e) { return null; } }).filter(Boolean);
}
async function readPhotos(h, nowMs) {
  const minMs = Date.parse(nsWib(nowMs - 86400000).iso + 'T00:00:00+07:00'), out = [];
  for (let off = 0; off < 5000; off += 1000) {
    const r = await fetch(SUPABASE_URL + '/storage/v1/object/list/attachments', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 1000, offset: off, sortBy: { column: 'created_at', order: 'desc' }, search: 'photo_' }) });
    if (!r.ok) throw new Error('daftar foto: HTTP ' + r.status);
    const rows = await r.json(); if (!Array.isArray(rows)) break;
    out.push(...rows.filter((x) => Date.parse(x.created_at || 0) >= minMs).map((x) => x.name));
    if (rows.length < 1000 || rows.some((x) => Date.parse(x.created_at || 0) < minMs)) break;
  }
  return out;
}
export async function main() {
  if (!SUPABASE_URL || !ANON) { console.log('Supabase belum diatur; lewati.'); return; }
  const h = { apikey: ANON, Authorization: 'Bearer ' + ANON };
  // Tulis hanya bila data belum berubah sejak dibaca. Kalau ada yang absen/menyimpan di sela itu,
  // baca ulang dan hitung ulang: script ini tidak boleh menimpa absen yang baru masuk.
  // CEK SAJA (branch sementara): hanya jumlah, tidak menulis apa pun
  { const j = await readJournal(h, Date.now()); console.log('CEK jumlah baris cadangan: ' + j.length + ' (hasil pemulihan ' + j.filter((x) => x.rec && x.rec.restored).length + ', dari aplikasi ' + j.filter((x) => x.rec && !x.rec.restored).length + ')'); return; }
  let sent = [];
  let photos = [], restored = [];
  try { photos = await readPhotos(h, Date.now()); } catch (e) { console.log('Lewati cek foto (' + e.message + ')'); }
  for (let n = 0; ; n++) {
    const r = await fetch(SUPABASE_URL + '/rest/v1/kv_store?key=eq.hrdb&select=value,updated_at', { headers: h });
    if (!r.ok) throw new Error('Gagal membaca data: HTTP ' + r.status);
    const rows = await r.json();
    if (!rows.length || !rows[0].value) { console.log('Data kosong.'); return; }
    const db = JSON.parse(rows[0].value);
    const nowMs = Date.now();
    let journal = [], journalOk = true;
    try { journal = await readJournal(h, nowMs); } catch (e) { journalOk = false; console.log('Lewati ' + e.message); }
    const urlBase = SUPABASE_URL + '/storage/v1/object/public/attachments/';
    const rec = recoverAttendance(db, nowMs, journal, photos, urlBase);
    // log publik: hanya jumlah, tanpa nama
    console.log('Absen dipulihkan: ' + rec.journal + ' dari catatan cadangan, ' + rec.photo.length + ' dari foto (' + rec.photo.filter((e) => e.undo).length + ' sempat terhapus lewat form HR); ' + rec.deletedByHr.length + ' dibiarkan terhapus. Foto diperiksa: ' + photos.length + '.');
    const proof = new Set(photos.map((x) => attjFromPhoto(x, '')).filter((e) => e && e.type === 'in').map((e) => e.emp + '|' + e.ym + '-' + pad2(e.day)));
    sent = runDue(db, nowMs);
    sent.push(...runRecoveredNotice(db, nowMs, rec));
    const shifts = runShiftReminders(db, nowMs);
    if (shifts.length) console.log('Pengingat shift: ' + shifts.length + ' orang');
    sent.push(...shifts);
    const miss = journalOk ? runAttMissing(db, nowMs, (id, iso) => proof.has(id + '|' + iso)) : [];   // tidak yakin -> jangan menuduh
    if (miss.length) console.log('Belum absen: ' + miss.length + ' notifikasi');
    sent.push(...miss);
    if (!sent.length && !rec.journal && !rec.photo.length) { console.log('Tidak ada jadwal yang jatuh tempo.'); return; }
    if (DRY) { console.log('[dry] ' + sent.length + ' notifikasi'); return; }
    const w = await fetch(SUPABASE_URL + '/rest/v1/kv_store?key=eq.hrdb&updated_at=eq.' + encodeURIComponent(rows[0].updated_at) + '&select=key', {
      method: 'PATCH',
      headers: { ...h, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ value: JSON.stringify(db), updated_at: new Date().toISOString() }),
    });
    if (!w.ok) throw new Error('Gagal menyimpan: HTTP ' + w.status);
    if ((await w.json()).length) { restored = rec.photo; break; }
    if (n >= 5) throw new Error('Data terus berubah, dicoba lagi di putaran berikutnya.');
    console.log('Data berubah saat diproses, ulangi (' + (n + 1) + ').');
    await new Promise((res) => setTimeout(res, 300 + Math.random() * 700));
  }
  // hasil pemulihan juga dicatat sebagai catatan cadangan
  for (const e of restored) {
    try { await fetch(SUPABASE_URL + '/rest/v1/kv_store', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ key: 'att:' + e.ym + ':' + e.emp + ':' + e.day + ':' + e.type + ':' + e.ms, value: JSON.stringify({ ym: e.ym, emp: e.emp, day: e.day, type: e.type, at: e.at, rec: e.rec }) }) }); } catch (err) { console.log('catatan cadangan gagal ditulis'); }
  }
  if (PUSH_URL) {
    for (const x of sent) {
      if (x.push === false) continue;
      try {
        await fetch(PUSH_URL, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient: x.empId, title: x.title || 'ABC Selaras', body: x.text, url: x.link ? '#' + x.link : '#' }) });
      } catch (e) { console.log('push gagal untuk ' + x.empId); }
    }
  }
  console.log('Selesai: ' + sent.length + ' notifikasi.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
