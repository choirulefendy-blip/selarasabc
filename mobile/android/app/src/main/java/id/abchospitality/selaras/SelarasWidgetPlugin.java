package id.abchospitality.selaras;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Jembatan web -> widget layar utama: kirim data, kosongkan, pasang widget, dan buka halaman saat widget diketuk. */
@CapacitorPlugin(name = "SelarasWidget")
public class SelarasWidgetPlugin extends Plugin {
    private String pendingLink = "";

    @Override
    public void load() {
        Intent i = getActivity().getIntent();
        /* dibuka ulang dari daftar aplikasi terakhir: jangan ulangi tautan lama */
        if (i != null && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) pendingLink = take(i);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String l = take(intent);
        if (l.isEmpty()) return;
        JSObject o = new JSObject();
        o.put("link", l);
        notifyListeners("widgetLink", o, true);
    }

    private static String take(Intent i) {
        String l = i == null ? null : i.getStringExtra(SelarasWidget.EXTRA_LINK);
        if (l == null) return "";
        i.removeExtra(SelarasWidget.EXTRA_LINK);
        return l;
    }

    @PluginMethod
    public void getLink(PluginCall call) {
        JSObject o = new JSObject();
        o.put("link", pendingLink);
        pendingLink = "";
        call.resolve(o);
    }

    @PluginMethod
    public void set(PluginCall call) {
        getContext().getSharedPreferences(SelarasWidget.PREFS, Context.MODE_PRIVATE).edit()
            .putString("data", call.getString("data", "")).putLong("at", System.currentTimeMillis()).commit();
        SelarasWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        getContext().getSharedPreferences(SelarasWidget.PREFS, Context.MODE_PRIVATE).edit().clear().commit();
        SelarasWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pin(PluginCall call) {
        boolean ok = false;
        if (Build.VERSION.SDK_INT >= 26) {
            AppWidgetManager m = AppWidgetManager.getInstance(getContext());
            if (m != null && m.isRequestPinAppWidgetSupported()) {
                ok = m.requestPinAppWidget(new ComponentName(getContext(), SelarasWidget.providerFor(call.getString("kind"))), null, null);
            }
        }
        JSObject o = new JSObject();
        o.put("ok", ok);
        call.resolve(o);
    }
}
