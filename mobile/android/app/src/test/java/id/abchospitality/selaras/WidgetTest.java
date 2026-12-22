package id.abchospitality.selaras;

import static org.junit.Assert.*;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Logika widget + render RemoteViews sungguhan ke PNG (build/widget-shots) dan cek tidak ada isi terpotong. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, application = android.app.Application.class, qualifiers = "w400dp-h800dp-xxhdpi")
public class WidgetTest {
    static final String[] KINDS = {"ringkas", "jadwal", "timer", "board", "approval"};

    @Before public void tz() { java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Asia/Jakarta")); }

    static long t(String iso, String hm) { return WidgetState.at(iso, hm, 0); }

    static String staff(String timer) {
        return "{'role':'staff','days':[{'d':'2026-12-22','k':'kerja','s':'22:00','e':'06:00','n':'Shift N10'},{'d':'2026-12-23','k':'libur','l':'Libur'},"
            + "{'d':'2026-12-24','k':'kerja','s':'06:00','e':'14:00','n':'Shift M6'},{'d':'2026-12-25','k':'kerja','s':'10:00','e':'18:00','n':'Shift MD10'}],'timer':" + timer
            + ",'board':{'open':4,'due':['2026-12-20','2026-12-23'],'top':[{'t':'Cek genset & panel listrik lantai 2'},{'t':'Laporan mingguan'}]},"
            + "'appr':{'mode':'mine','total':1,'rows':[{'l':'Cuti saya','n':1}]},'links':{'jadwal':'my-schedule'}}";
    }
    static final String HOD = "{'role':'hod','days':[{'d':'2026-12-23','k':'kerja','s':'07:00','e':'15:00','n':'Shift 1'},{'d':'2026-12-24','k':'kerja','s':'15:00','e':'23:00'}],"
        + "'timer':{'d':'2026-12-23','i':" + 0 + ",'o':0,'tg':480},'board':{'open':12,'due':['2026-12-20','2026-12-21'],'top':[{'t':'Cek stok linen'},{'t':'Laporan mingguan'}]},"
        + "'appr':{'mode':'approve','total':7,'rows':[{'l':'Cuti','n':4},{'l':'Lembur','n':2},{'l':'Tukar shift','n':1}]}}";

    static WidgetState st(String j, long now) { return WidgetState.from(j.replace((char) 39, (char) 34), now, now); }

    @Test public void shiftMalamLewatTengahMalam() {
        long in = t("2026-12-22", "21:55");
        String j = staff("{'d':'2026-12-22','i':" + in + ",'o':0,'tg':480}");
        WidgetState s = st(j, t("2026-12-23", "00:30"));
        assertTrue(s.ready);
        assertEquals("Berlangsung", s.schedTitle);
        assertEquals("22:00", s.schedBig);
        assertEquals("s.d. 06:00 \u00b7 N10", s.schedSub);
        assertEquals("Hari ini", s.nextLabel);
        assertEquals("Libur", s.nextText);
        assertEquals(in, s.runningSince);
        assertEquals("Target pukul 05:55", s.timerFoot);
        assertEquals(t("2026-12-23", "05:55"), s.nextRefresh);
        s = st(j, t("2026-12-23", "09:00"));
        assertEquals("Hari ini", s.schedTitle);
        assertEquals("Libur", s.schedBig);
        s = st(j, t("2026-12-23", "15:00"));
        assertEquals("Cek absen", s.timerBig);
        assertEquals(0, s.runningSince);
    }

    @Test public void gantiHariTanpaBukaAplikasi() {
        String j = staff("{'d':'2026-12-22','i':" + t("2026-12-22", "07:00") + ",'o':" + t("2026-12-22", "15:03") + ",'tg':480}");
        assertEquals("8j 03m", st(j, t("2026-12-22", "16:00")).timerBig);
        WidgetState s = st(j, t("2026-12-24", "05:00"));
        assertEquals("Belum absen", s.timerBig);
        assertEquals("Shift mulai 06:00", s.timerSub);
        assertEquals("06:00", s.schedBig);
        assertEquals(2, s.late);
        s = st(j, t("2026-12-24", "14:30"));
        assertEquals("Besok", s.schedTitle);
        assertEquals("10:00", s.schedBig);
    }

    @Test public void dataKosongAtauRusakTidakCrash() {
        assertFalse(st("", 1000).ready);
        assertFalse(st("{rusak", 1000).ready);
    }

    static final java.util.List<String> BAD = new java.util.ArrayList<>();

    private static void clipped(View v, View root, String tag) {
        if (v.getVisibility() != View.VISIBLE) return;
        if (v instanceof TextView && ((TextView) v).getText().length() > 0) {
            int[] xy = new int[2]; int x = 0, y = 0;
            for (View p = v; p != root; p = (View) p.getParent()) { x += p.getLeft(); y += p.getTop(); }
            TextView tv = (TextView) v;
            if (y < 0 || y + v.getHeight() > root.getHeight()) BAD.add(tag + " di luar batas: " + tv.getText() + " y=" + y + " h=" + v.getHeight() + "/" + root.getHeight());
            else if (tv.getLayout().getHeight() > v.getHeight() + 2) BAD.add(tag + " teks terpotong: " + tv.getText() + " " + tv.getLayout().getHeight() + ">" + v.getHeight());
        }
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) clipped(((ViewGroup) v).getChildAt(i), root, tag);
    }

    private void shoot(String name, WidgetState s, long now, int dp) throws Exception {
        Context c = RuntimeEnvironment.getApplication();
        float d = c.getResources().getDisplayMetrics().density;
        int px = Math.round(dp * d);
        for (String k : KINDS) {
            FrameLayout f = new FrameLayout(c);
            f.addView(SelarasWidget.render(c, k, s, now, dp, dp).apply(c, f), new FrameLayout.LayoutParams(-1, -1));
            for (int i = 0; i < 3; i++) {
                f.measure(View.MeasureSpec.makeMeasureSpec(px, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(px, View.MeasureSpec.EXACTLY));
                f.layout(0, 0, px, px);
                org.robolectric.shadows.ShadowLooper.idleMainLooper();
            }
            Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
            f.draw(new Canvas(b));
            File dir = new File("build/widget-shots");
            dir.mkdirs();
            try (FileOutputStream o = new FileOutputStream(new File(dir, name + "-" + k + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, o); }
            clipped(f, f, name + "/" + k + "@" + dp);
        }
    }

    private void all(String suffix) throws Exception {
        BAD.clear();
        long now = t("2026-12-23", "12:14");
        String hod = HOD.replace("'i':0", "'i':" + t("2026-12-23", "06:58"));
        shoot("run" + suffix, st(hod, now), now, 160);
        shoot("small" + suffix, st(hod, now), now, 110);
        shoot("idle" + suffix, st(staff("null"), now), now, 160);
        shoot("kosong" + suffix, st("", now), now, 160);
        shoot("hr" + suffix, st("{'role':'hr','days':[{'d':'2026-12-23','k':'tim','w':24,'o':8},{'d':'2026-12-24','k':'tim','w':21,'o':11}],'team':{'d':'2026-12-23','hadir':18,'jadwal':24},'board':{'open':0},'appr':{'mode':'approve','total':0,'rows':[]}}", now), now, 160);
        assertEquals("", String.join("\n", BAD));
    }

    @Test public void renderTerang() throws Exception { all(""); }

    @Test @Config(sdk = 34, application = android.app.Application.class, qualifiers = "w400dp-h800dp-night-xxhdpi")
    public void renderGelap() throws Exception { all("-dark"); }
}
