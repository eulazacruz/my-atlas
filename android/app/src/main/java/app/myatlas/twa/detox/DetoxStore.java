package app.myatlas.twa.detox;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

/** Regras do detox digital salvas no aparelho (o app em JS escreve; o serviço lê). */
public class DetoxStore {
    static final String PREFS = "vivalo_detox";

    static SharedPreferences sp(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    public static void setConfig(Context c, String json) { sp(c).edit().putString("config", json).apply(); }
    public static String config(Context c) { return sp(c).getString("config", "{\"rules\":[]}"); }

    public static void unlock(Context c, String pkg, long until) {
        try {
            JSONObject u = new JSONObject(sp(c).getString("unlocks", "{}"));
            u.put(pkg, until);
            sp(c).edit().putString("unlocks", u.toString()).apply();
        } catch (Exception ignored) {}
    }
    static long unlockedUntil(Context c, String pkg) {
        try { return new JSONObject(sp(c).getString("unlocks", "{}")).optLong(pkg, 0); } catch (Exception e) { return 0; }
    }

    /** Existe alguma regra ligada? */
    public static boolean anyEnabled(Context c) {
        try {
            JSONArray rules = new JSONObject(config(c)).optJSONArray("rules");
            if (rules == null) return false;
            for (int i = 0; i < rules.length(); i++) if (rules.getJSONObject(i).optBoolean("on", true) && rules.getJSONObject(i).optJSONArray("apps") != null && rules.getJSONObject(i).getJSONArray("apps").length() > 0) return true;
        } catch (Exception ignored) {}
        return false;
    }

    /** A regra que bloqueia este app agora (ou null). */
    public static JSONObject ruleFor(Context c, String pkg, long now) {
        if (pkg == null || pkg.equals(c.getPackageName())) return null;
        if (unlockedUntil(c, pkg) > now) return null;
        try {
            JSONArray rules = new JSONObject(config(c)).optJSONArray("rules");
            if (rules == null) return null;
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(now);
            int dow = cal.get(Calendar.DAY_OF_WEEK) - 1; // 0 = domingo
            int min = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            for (int i = 0; i < rules.length(); i++) {
                JSONObject r = rules.getJSONObject(i);
                if (!r.optBoolean("on", true)) continue;
                JSONArray apps = r.optJSONArray("apps");
                boolean has = false;
                if (apps != null) for (int k = 0; k < apps.length(); k++) if (pkg.equals(apps.optString(k))) { has = true; break; }
                if (!has) continue;
                if (r.optBoolean("always", false)) return r;
                int start = toMin(r.optString("start", "00:00")), end = toMin(r.optString("end", "23:59"));
                JSONArray days = r.optJSONArray("days");
                if (start <= end) {
                    if (min >= start && min < end && hasDay(days, dow)) return r;
                } else { // atravessa a meia-noite: começa num dia e termina no seguinte
                    if (min >= start && hasDay(days, dow)) return r;
                    if (min < end && hasDay(days, (dow + 6) % 7)) return r;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }
    static boolean hasDay(JSONArray days, int d) {
        if (days == null || days.length() == 0) return true;
        for (int i = 0; i < days.length(); i++) if (days.optInt(i, -1) == d) return true;
        return false;
    }
    static int toMin(String s) {
        try { String[] p = s.split(":"); return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]); } catch (Exception e) { return 0; }
    }
}
