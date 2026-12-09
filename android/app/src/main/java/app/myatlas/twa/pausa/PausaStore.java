package app.myatlas.twa.pausa;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Configuração, pendência atual e registro das leituras da Pausa com Deus. */
public class PausaStore {
    static final String PREFS = "vivalo_pausa";

    static SharedPreferences sp(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    public static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    public static void setConfig(Context c, String json) { sp(c).edit().putString("cfg", json).apply(); }
    public static JSONObject config(Context c) {
        try { return new JSONObject(sp(c).getString("cfg", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    public static boolean enabled(Context c) { return config(c).optBoolean("enabled", false); }
    public static int minSec(Context c) { return Math.max(5, Math.min(120, config(c).optInt("minSec", 30))); }

    /** Versículo pré-calculado pelo app para a data (ref, text, refl) ou null. */
    public static JSONObject verse(Context c, String date) {
        JSONObject v = config(c).optJSONObject("verses");
        JSONObject o = v == null ? null : v.optJSONObject(date);
        if (o == null || o.optString("text", "").trim().isEmpty()) return null;
        return o;
    }

    /* ───── Pendência ───── */
    public static JSONObject pending(Context c) {
        try { String s = sp(c).getString("pending", null); return s == null ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }
    public static void setPending(Context c, String date, int slot) {
        JSONObject cur = pending(c);
        if (cur != null && date.equals(cur.optString("date")) && cur.optInt("slot") == slot) return;
        try {
            JSONObject o = new JSONObject();
            o.put("date", date); o.put("slot", slot); o.put("since", System.currentTimeMillis()); o.put("shownAt", 0L);
            sp(c).edit().putString("pending", o.toString()).putInt("launches", 0).apply();
        } catch (Exception ignored) {}
    }
    /** Marca o início da leitura (o tempo mínimo conta a partir da primeira vez que a tela apareceu). */
    public static long shownAt(Context c) {
        JSONObject p = pending(c);
        if (p == null) return System.currentTimeMillis();
        long at = p.optLong("shownAt", 0);
        if (at > 0) return at;
        at = System.currentTimeMillis();
        try { p.put("shownAt", at); sp(c).edit().putString("pending", p.toString()).apply(); } catch (Exception ignored) {}
        return at;
    }
    public static void clearPending(Context c) { sp(c).edit().remove("pending").remove("pauseUntil").apply(); }

    public static long pauseUntil(Context c) { return sp(c).getLong("pauseUntil", 0); }
    public static void pauseFor(Context c, long ms) { sp(c).edit().putLong("pauseUntil", System.currentTimeMillis() + ms).apply(); }

    /** Conta reaberturas seguidas sem a tela ficar visível (proteção contra laço). */
    public static int bumpLaunch(Context c) { int n = sp(c).getInt("launches", 0) + 1; sp(c).edit().putInt("launches", n).apply(); return n; }
    public static void resetLaunch(Context c) { sp(c).edit().putInt("launches", 0).apply(); }

    /* ───── Registro ───── */
    public static JSONArray log(Context c) {
        try { return new JSONArray(sp(c).getString("log", "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    public static boolean isDone(Context c, String date, int slot) {
        if (slot == 9) return false;
        JSONArray l = log(c);
        for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o != null && date.equals(o.optString("date")) && o.optInt("slot") == slot) return true; }
        return false;
    }
    public static void record(Context c, String date, int slot, String ref, String status, String reason) {
        try {
            JSONArray old = log(c);
            JSONArray n = new JSONArray();
            JSONObject o = new JSONObject();
            o.put("date", date); o.put("slot", slot); o.put("ref", ref == null ? "" : ref); o.put("status", status);
            o.put("at", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US).format(new Date()));
            if (reason != null) o.put("reason", reason);
            n.put(o);
            for (int i = 0; i < old.length() && n.length() < 120; i++) n.put(old.get(i));
            sp(c).edit().putString("log", n.toString()).apply();
        } catch (Exception ignored) {}
    }

    /** Libera o celular por segurança e registra o motivo. Nunca deixa o celular preso. */
    public static void release(Context c, String reason) {
        JSONObject p = pending(c);
        if (p != null) record(c, p.optString("date", today()), p.optInt("slot", 0), "", "liberada", reason);
        clearPending(c);
        PausaService.stop(c);
        PausaReceiver.cancelNotif(c);
        android.util.Log.w("PausaComDeus", "liberado: " + reason);
    }
}
