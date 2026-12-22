package id.abchospitality.selaras;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

/** Dasar semua widget 2x2. Data dibaca dari SharedPreferences yang diisi SelarasWidgetPlugin. */
public abstract class SelarasWidget extends AppWidgetProvider {
    static final String PREFS = "selaras_widget";
    static final String EXTRA_LINK = "selaras_link";
    static final String ACTION_REFRESH = "id.abchospitality.selaras.WIDGET_REFRESH";
    static final Class<?>[] ALL = {WidgetRingkas.class, WidgetJadwal.class, WidgetTimer.class, WidgetBoard.class, WidgetApproval.class};

    protected abstract String kind();

    static Class<?> providerFor(String kind) {
        switch (kind == null ? "" : kind) {
            case "jadwal": return WidgetJadwal.class;
            case "timer": return WidgetTimer.class;
            case "board": return WidgetBoard.class;
            case "approval": return WidgetApproval.class;
            default: return WidgetRingkas.class;
        }
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION_REFRESH.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) refreshAll(ctx);
        else super.onReceive(ctx, intent);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        WidgetState s = load(ctx);
        for (int id : ids) mgr.updateAppWidget(id, render(ctx, kind(), s, System.currentTimeMillis()));
        schedule(ctx, s);
    }

    static WidgetState load(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return WidgetState.from(p.getString("data", ""), p.getLong("at", 0), System.currentTimeMillis());
    }

    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr == null) return;
        WidgetState s = load(ctx);
        boolean any = false;
        for (Class<?> c : ALL) {
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, c));
            if (ids == null || ids.length == 0) continue;
            any = true;
            try {
                String k = ((SelarasWidget) c.getDeclaredConstructor().newInstance()).kind();
                mgr.updateAppWidget(ids, render(ctx, k, s, System.currentTimeMillis()));
            } catch (ReflectiveOperationException ignored) { }
        }
        if (any) schedule(ctx, s);
    }

    /** Segarkan lagi di batas berikutnya (tengah malam, shift mulai/selesai, target jam kerja). Tanpa izin alarm presisi. */
    private static void schedule(Context ctx, WidgetState s) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 7001, new Intent(ctx, WidgetRingkas.class).setAction(ACTION_REFRESH),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.set(AlarmManager.RTC, s.nextRefresh + 1000, pi);
    }

    private static PendingIntent open(Context ctx, String link) {
        Intent i = new Intent(ctx, MainActivity.class).setAction("id.abchospitality.selaras.OPEN." + link)
            .putExtra(EXTRA_LINK, link).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(ctx, link.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void text(RemoteViews v, int id, String t) {
        v.setTextViewText(id, t);
        v.setViewVisibility(id, t == null || t.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static void chrono(RemoteViews v, long since, long now) {
        v.setViewVisibility(R.id.w_chrono, View.VISIBLE);
        v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() - (now - since), null, true);
    }

    static RemoteViews render(Context ctx, String kind, WidgetState s, long now) {
        RemoteViews v;
        switch (kind) {
            case "jadwal":
                v = new RemoteViews(ctx.getPackageName(), R.layout.widget_jadwal);
                text(v, R.id.w_title, s.ready ? s.schedTitle : "Jadwal");
                text(v, R.id.w_big, s.ready ? s.schedBig : "Masuk dulu");
                text(v, R.id.w_sub, s.ready ? s.schedSub : "Buka ABC Selaras");
                text(v, R.id.w_next_l, s.ready ? s.nextLabel : "Besok");
                text(v, R.id.w_next, s.ready ? s.nextText : "-");
                break;
            case "timer":
                v = new RemoteViews(ctx.getPackageName(), R.layout.widget_timer);
                text(v, R.id.w_title, s.hr ? "Kehadiran" : "Timer kerja");
                if (s.runningSince > 0) { chrono(v, s.runningSince, now); v.setViewVisibility(R.id.w_big, View.GONE); }
                else { v.setViewVisibility(R.id.w_chrono, View.GONE); text(v, R.id.w_big, s.ready ? s.timerBig : "Masuk dulu"); }
                text(v, R.id.w_sub, s.ready ? s.timerSub : "Buka ABC Selaras");
                text(v, R.id.w_foot, s.ready ? s.timerFoot : "");
                v.setViewVisibility(R.id.w_prog, s.showProgress ? View.VISIBLE : View.GONE);
                v.setProgressBar(R.id.w_prog, s.target, s.progress, false);
                break;
            case "board":
                v = new RemoteViews(ctx.getPackageName(), R.layout.widget_board);
                text(v, R.id.w_when, s.when);
                text(v, R.id.w_big, s.ready && s.hasBoard ? String.valueOf(s.open) : "-");
                text(v, R.id.w_sub, !s.ready ? "Buka aplikasi dan masuk" : (!s.hasBoard ? "Board tidak aktif" : (s.open == 0 ? "tidak ada tugas aktif" : "tugas aktif")));
                text(v, R.id.w_late, s.late > 0 ? s.late + " terlambat" : "");
                text(v, R.id.w_r1, s.top.size() > 0 ? s.top.get(0) : "");
                text(v, R.id.w_r2, s.top.size() > 1 ? s.top.get(1) : "");
                break;
            case "approval":
                v = new RemoteViews(ctx.getPackageName(), R.layout.widget_approval);
                text(v, R.id.w_when, s.when);
                text(v, R.id.w_big, s.ready ? String.valueOf(s.apprTotal) : "-");
                text(v, R.id.w_sub, s.ready ? s.apprSub : "Buka aplikasi dan masuk");
                int[][] r = {{R.id.w_row1, R.id.w_l1, R.id.w_n1}, {R.id.w_row2, R.id.w_l2, R.id.w_n2}, {R.id.w_row3, R.id.w_l3, R.id.w_n3}};
                for (int i = 0; i < 3; i++) {
                    boolean on = i < s.apprRows.size();
                    v.setViewVisibility(r[i][0], on ? View.VISIBLE : View.GONE);
                    if (on) { v.setTextViewText(r[i][1], s.apprRows.get(i)[0]); v.setTextViewText(r[i][2], s.apprRows.get(i)[1]); }
                }
                break;
            default:
                v = new RemoteViews(ctx.getPackageName(), R.layout.widget_ringkas);
                text(v, R.id.w_title, s.ready ? s.schedTitle : "ABC Selaras");
                text(v, R.id.w_big, s.ready ? s.schedLine : "Buka dan masuk");
                if (s.runningSince > 0) { chrono(v, s.runningSince, now); v.setViewVisibility(R.id.w_sub, View.GONE); }
                else { v.setViewVisibility(R.id.w_chrono, View.GONE); text(v, R.id.w_sub, s.ready ? s.timerShort : "Timer kerja"); }
                v.setTextViewText(R.id.w_t1_n, s.ready && s.hasBoard ? String.valueOf(s.open) : "-");
                v.setTextViewText(R.id.w_t2_n, s.ready ? String.valueOf(s.apprTotal) : "-");
                v.setOnClickPendingIntent(R.id.w_top, open(ctx, s.link("jadwal")));
                v.setOnClickPendingIntent(R.id.w_strip, open(ctx, s.link("timer")));
                v.setOnClickPendingIntent(R.id.w_t1, open(ctx, s.link("board")));
                v.setOnClickPendingIntent(R.id.w_t2, open(ctx, s.link("approval")));
        }
        v.setOnClickPendingIntent(android.R.id.background, open(ctx, s.link(kind)));
        return v;
    }
}
