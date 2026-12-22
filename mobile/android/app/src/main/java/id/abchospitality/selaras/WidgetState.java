package id.abchospitality.selaras;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Mengubah data kiriman aplikasi (JSON) + jam sekarang menjadi teks siap tampil.
 * Dihitung ulang setiap widget disegarkan, jadi pergantian hari & shift malam tetap benar
 * walau aplikasi tidak dibuka.
 */
class WidgetState {
    static final Locale ID = new Locale("id", "ID");
    static final long MAX_SESSION_MS = 16L * 3600000L;
    private static final String[] DAY = {"Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"};
    private static final String[] MON = {"Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"};

    boolean ready;
    boolean hr;
    /* jadwal */
    String schedTitle = "Hari ini", schedBig = "", schedSub = "", schedLine = "", nextLabel = "Besok", nextText = "-";
    /* timer: runningSince > 0 = sedang berjalan */
    long runningSince = 0;
    int progress = 0, target = 480;
    boolean showProgress = false;
    String timerBig = "Belum absen", timerSub = "", timerFoot = "", timerShort = "Belum absen";
    /* board */
    boolean hasBoard;
    int open = 0, late = 0;
    List<String> top = new ArrayList<>();
    /* approval */
    int apprTotal = 0;
    String apprSub = "";
    List<String[]> apprRows = new ArrayList<>();
    String when = "";
    /* waktu penyegaran berikutnya (ms) */
    long nextRefresh;

    private JSONObject links = new JSONObject();

    static String iso(long ms) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(ms)); }
    static String hm(long ms) { return new SimpleDateFormat("HH:mm", Locale.US).format(new Date(ms)); }

    static long at(String iso, String hm, int addDays) {
        String[] d = iso.split("-"), t = hm.split(":");
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]) + addDays, Integer.parseInt(t[0]), Integer.parseInt(t[1]), 0);
        return c.getTimeInMillis();
    }
    static String shortDate(String iso) {
        String[] d = iso.split("-");
        return Integer.parseInt(d[2]) + " " + MON[Integer.parseInt(d[1]) - 1];
    }
    static String dayName(String iso) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(at(iso, "12:00", 0));
        return DAY[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + shortDate(iso);
    }
    static String dur(long ms) {
        long m = Math.max(0, ms) / 60000L;
        return (m / 60) + "j " + String.format(Locale.US, "%02d", m % 60) + "m";
    }

    String link(String kind) { return links.optString(kind, "dashboard"); }

    private JSONObject day(JSONArray days, String iso) {
        for (int i = 0; days != null && i < days.length(); i++) {
            JSONObject o = days.optJSONObject(i);
            if (o != null && iso.equals(o.optString("d"))) return o;
        }
        return null;
    }
    private static boolean work(JSONObject o) { return o != null && "kerja".equals(o.optString("k")); }
    private static long start(JSONObject o) { return at(o.optString("d"), o.optString("s"), 0); }
    private static long end(JSONObject o) {
        boolean night = o.optString("e").compareTo(o.optString("s")) <= 0;
        return at(o.optString("d"), o.optString("e"), night ? 1 : 0);
    }
    private static String line(JSONObject o) {
        if (o == null) return "-";
        if (work(o)) return o.optString("s") + "\u2013" + o.optString("e");
        if ("tim".equals(o.optString("k"))) return o.optInt("w") + " kerja";
        return o.optString("l", "-");
    }
    private void soon(long t, long now) { if (t > now && t < nextRefresh) nextRefresh = t; }

    static WidgetState from(String json, long savedAt, long now) {
        WidgetState w = new WidgetState();
        w.nextRefresh = at(iso(now), "00:00", 1) + 1000;
        if (json == null || json.isEmpty()) return w;
        try {
            w.build(new JSONObject(json), savedAt, now);
            w.ready = true;
        } catch (Exception e) {
            w.ready = false;
        }
        return w;
    }

    private void build(JSONObject d, long savedAt, long now) {
        hr = "hr".equals(d.optString("role"));
        if (d.optJSONObject("links") != null) links = d.optJSONObject("links");
        String today = iso(now), yest = iso(at(today, "12:00", -1)), tom = iso(at(today, "12:00", 1)), aft = iso(at(today, "12:00", 2));
        when = savedAt <= 0 ? "" : (iso(savedAt).equals(today) ? hm(savedAt) : shortDate(iso(savedAt)));

        /* ---- jadwal ---- */
        JSONArray days = d.optJSONArray("days");
        JSONObject y = day(days, yest), t = day(days, today), n = day(days, tom);
        JSONObject cur = t, nxt = n;
        if (work(y) && now < end(y) && now >= start(y)) {
            schedTitle = "Berlangsung"; cur = y; nxt = t; nextLabel = "Hari ini"; soon(end(y), now);
        } else if (work(t)) {
            long s = start(t), e = end(t);
            soon(s, now); soon(e, now);
            if (now >= e) { schedTitle = "Besok"; cur = n; nxt = day(days, aft); nextLabel = dayName(aft); }
            else if (now >= s) schedTitle = "Berlangsung";
        }
        if (cur == null) {
            schedBig = "Buka app"; schedSub = "Jadwal perlu diperbarui";
        } else if (work(cur)) {
            schedBig = cur.optString("s");
            String nm = cur.optString("n");
            schedSub = "s.d. " + cur.optString("e") + (nm.isEmpty() ? "" : " \u00b7 " + nm.replaceFirst("(?i)^shift +(?=[a-z])", ""));
        } else if ("tim".equals(cur.optString("k"))) {
            schedBig = cur.optInt("w") + " staf"; schedSub = "bekerja, " + cur.optInt("o") + " tidak";
        } else {
            schedBig = cur.optString("l", "-"); schedSub = dayName(cur.optString("d"));
        }
        schedLine = cur == null ? "Buka aplikasi" : line(cur);
        nextText = line(nxt);

        /* ---- timer ---- */
        if (hr) {
            JSONObject tm = d.optJSONObject("team");
            if (tm != null && today.equals(tm.optString("d"))) {
                timerBig = tm.optInt("hadir") + "/" + tm.optInt("jadwal"); timerSub = "staf sudah absen"; timerFoot = "Data pukul " + when;
                timerShort = "Hadir " + timerBig;
            } else {
                timerBig = "Buka app"; timerSub = "Kehadiran hari ini"; timerFoot = "Data belum diperbarui"; timerShort = "Buka aplikasi";
            }
        } else {
            JSONObject tm = d.optJSONObject("timer");
            long in = tm == null ? 0 : tm.optLong("i"), out = tm == null ? 0 : tm.optLong("o");
            if (tm != null) target = Math.max(1, tm.optInt("tg", 480));
            long due = in + target * 60000L;
            if (in > 0 && out == 0 && now - in < MAX_SESSION_MS) {
                runningSince = Math.min(in, now);
                progress = (int) Math.min(target, Math.max(0, (now - in) / 60000L)); showProgress = true;
                timerSub = "Masuk " + hm(in);
                timerFoot = now >= due ? "Target tercapai" : "Target pukul " + hm(due);
                soon(due, now); soon(in + MAX_SESSION_MS, now);
            } else if (in > 0 && out == 0 && now - in < 2 * MAX_SESSION_MS) {
                timerBig = "Cek absen"; timerShort = "Cek absen pulang"; timerSub = "Masuk " + shortDate(iso(in)) + ", " + hm(in); timerFoot = "Belum absen pulang";
            } else if (out > 0 && (today.equals(iso(out)) || today.equals(tm.optString("d")))) {
                timerBig = dur(out - in); timerShort = "Selesai " + timerBig;
                progress = (int) Math.min(target, (out - in) / 60000L); showProgress = true;
                timerSub = hm(in) + "\u2013" + hm(out); timerFoot = "Selesai hari ini";
            } else {
                JSONObject ref = "Berlangsung".equals(schedTitle) ? cur : t;   /* termasuk shift malam kemarin */
                if (work(ref)) { timerSub = "Shift mulai " + ref.optString("s"); timerFoot = "Ketuk untuk absen"; }
                else if (ref != null) { timerBig = ref.optString("l", "-"); timerShort = "Tidak ada shift"; timerSub = "Tidak ada shift hari ini"; }
                else timerFoot = "Ketuk untuk absen";
            }
        }

        /* ---- board ---- */
        JSONObject b = d.optJSONObject("board");
        hasBoard = b != null;
        if (b != null) {
            open = b.optInt("open");
            JSONArray due = b.optJSONArray("due"), tp = b.optJSONArray("top");
            for (int i = 0; due != null && i < due.length(); i++) if (due.optString(i).compareTo(today) < 0) late++;
            for (int i = 0; tp != null && i < tp.length(); i++) top.add(tp.optJSONObject(i).optString("t"));
        }

        /* ---- approval ---- */
        JSONObject a = d.optJSONObject("appr");
        if (a != null) {
            apprTotal = a.optInt("total");
            boolean mine = "mine".equals(a.optString("mode"));
            apprSub = apprTotal == 0 ? (mine ? "tidak ada yang diproses" : "semua sudah beres") : (mine ? "pengajuan diproses" : "menunggu persetujuan");
            JSONArray rs = a.optJSONArray("rows");
            for (int i = 0; rs != null && i < rs.length(); i++) {
                JSONObject r = rs.optJSONObject(i);
                apprRows.add(new String[] {r.optString("l"), String.valueOf(r.optInt("n"))});
            }
        }
    }
}
