// Ukur egress (hanya baca, hanya angka): ukuran data utama mentah & terkompresi, dan seberapa sering data berubah.
import fs from 'node:fs';
import zlib from 'node:zlib';
const html = fs.readFileSync('web/index.html', 'utf8');
const pick = (n) => { const m = new RegExp("var " + n + " = '([^']*)'").exec(html); return m ? m[1] : ''; };
const URL = pick('SUPABASE_URL'), KEY = pick('SUPABASE_ANON_KEY');
const h = { apikey: KEY, Authorization: 'Bearer ' + KEY };
const say = (s) => console.log('::notice::' + s);
const gz = (s) => zlib.gzipSync(Buffer.from(s), { level: 6 }).length;
const r = await fetch(URL + '/rest/v1/kv_store?key=eq.hrdb&select=value,updated_at', { headers: { ...h, 'Accept-Encoding': 'gzip' } });
const b = await r.text(), row = JSON.parse(b)[0], v = JSON.parse(row.value);
say(`mentah ${b.length} gzip ${gz(b)} encoding=${r.headers.get('content-encoding')} length=${r.headers.get('content-length')}`);
say('gzip per bagian ' + Object.keys(v).map((k) => [k, gz(JSON.stringify(v[k]) || '')]).sort((a, c) => c[1] - a[1]).slice(0, 14).map((x) => x.join(':')).join(' '));
const recs = []; Object.values(v.attendance || {}).forEach((m) => Object.values(m || {}).forEach((e) => Object.values(e || {}).forEach((a) => recs.push(a))));
const f = {}; recs.forEach((a) => Object.keys(a || {}).forEach((k) => { f[k] = (f[k] || 0) + JSON.stringify(a[k] ?? null).length; }));
say(`absen ${recs.length} catatan; byte per kolom ` + Object.entries(f).sort((a, c) => c[1] - a[1]).slice(0, 12).map((x) => x.join(':')).join(' '));
const td = v.todos || [], tf = {}; td.forEach((t) => Object.keys(t || {}).forEach((k) => { tf[k] = (tf[k] || 0) + JSON.stringify(t[k] ?? null).length; }));
say(`tugas ${td.length}; byte per kolom ` + Object.entries(tf).sort((a, c) => c[1] - a[1]).slice(0, 10).map((x) => x.join(':')).join(' '));
const now = Date.now(), pr = await fetch(URL + '/rest/v1/chat_presence?select=last_seen', { headers: h });
if (pr.ok) { const p = (await pr.json()).map((x) => now - Date.parse(x.last_seen)); say(`aktif 2 menit: ${p.filter((x) => x < 12e4).length}, 1 jam: ${p.filter((x) => x < 36e5).length}, 24 jam: ${p.filter((x) => x < 864e5).length}`); }
const st = Object.entries(v.settings || {}).map(([k, x]) => [k, gz(JSON.stringify(x) || '')]).sort((a, c) => c[1] - a[1]).slice(0, 5); say('gzip pengaturan ' + st.map((x) => x.join(':')).join(' '));
// pembacaan bersyarat yang dipakai aplikasi: versi sama -> [] ; versi lain -> data
const cond = async (stamp) => { const c = await fetch(URL + '/rest/v1/kv_store?key=eq.hrdb&updated_at=neq.' + encodeURIComponent(stamp) + '&select=key,updated_at', { headers: h }); const t = await c.text(); return c.status + ' ' + t.length + ' byte'; };
say('bersyarat versi sama: ' + await cond((await (await fetch(URL + '/rest/v1/kv_store?key=eq.hrdb&select=updated_at', { headers: h })).json())[0].updated_at) + '; versi lama: ' + await cond('2026-01-01T00:00:00.123456Z'));
let last = row.updated_at, n = 0; const mins = +(process.env.MINUTES || 1), end = Date.now() + mins * 60000;
while (Date.now() < end) {
  await new Promise((q) => setTimeout(q, 4000));
  const s = await (await fetch(URL + '/rest/v1/kv_store?key=eq.hrdb&select=updated_at', { headers: h })).json();
  if (s[0] && s[0].updated_at !== last) { last = s[0].updated_at; n++; }
}
say(`perubahan data: ${n} kali dalam ${mins} menit`);
