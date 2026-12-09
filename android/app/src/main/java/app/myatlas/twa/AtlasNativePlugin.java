package app.myatlas.twa;

import android.content.Context;
import android.content.pm.ActivityInfo;
import android.view.WindowInsetsController;
import android.content.Intent;
import android.graphics.Rect;
import android.provider.Settings;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import app.myatlas.twa.widgets.WidgetData;
import app.myatlas.twa.widgets.InstantWidget;
import app.myatlas.twa.alarm.AlarmReceiver;
import app.myatlas.twa.alarm.AlarmScheduler;
import app.myatlas.twa.detox.DetoxService;
import app.myatlas.twa.detox.DetoxStore;
import android.app.AppOpsManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import java.io.ByteArrayOutputStream;
import java.util.List;
import android.app.NotificationManager;
import android.net.Uri;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "AtlasNative", requestCodes = {4711})
public class AtlasNativePlugin extends Plugin {

    /** Jogo: gira a tela (paisagem/retrato) e esconde as barras do sistema */
    @PluginMethod
    public void setOrientation(PluginCall call) {
        final String mode = call.getString("mode", "portrait");
        final boolean imm = Boolean.TRUE.equals(call.getBoolean("immersive", false));
        getActivity().runOnUiThread(() -> {
            try {
                int o = "landscape".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : "auto".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                getActivity().setRequestedOrientation(o);
                View decor = getActivity().getWindow().getDecorView();
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController c = getActivity().getWindow().getInsetsController();
                    if (c != null) {
                        if (imm) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
                        else c.show(WindowInsets.Type.systemBars());
                    }
                } else {
                    decor.setSystemUiVisibility(imm ? (View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE) : 0);
                }
            } catch (Exception ignored) { }
            call.resolve();
        });
    }

    @PluginMethod
    public void getCutout(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject r = new JSObject();
            float density = getContext().getResources().getDisplayMetrics().density;
            r.put("density", density);
            r.put("hasCutout", false);
            r.put("left", 0); r.put("top", 0); r.put("right", 0); r.put("bottom", 0);
            try {
                View decor = getActivity().getWindow().getDecorView();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    WindowInsets wi = decor.getRootWindowInsets();
                    DisplayCutout dc = wi != null ? wi.getDisplayCutout() : null;
                    if (dc != null && !dc.getBoundingRects().isEmpty()) {
                        Rect best = null;
                        for (Rect rc : dc.getBoundingRects()) {
                            if (best == null || rc.top < best.top) best = rc;
                        }
                        int[] loc = new int[2];
                        decor.getLocationOnScreen(loc);
                        r.put("hasCutout", true);
                        r.put("left", best.left - loc[0]);
                        r.put("top", best.top - loc[1]);
                        r.put("right", best.right - loc[0]);
                        r.put("bottom", best.bottom - loc[1]);
                        r.put("safeTop", dc.getSafeInsetTop());
                    }
                }
            } catch (Exception ignored) { }
            call.resolve(r);
        });
    }

    @PluginMethod
    public void updateWidgets(PluginCall call) {
        String data = call.getString("data", "{}");
        WidgetData.save(getContext(), data);
        WidgetData.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void hasFirebase(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("value", id != 0);
        call.resolve(r);
    }

    @PluginMethod
    public void setDnd(PluginCall call) {
        JSObject r = new JSObject();
        boolean on = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) { r.put("value", "unsupported"); call.resolve(r); return; }
        if (!nm.isNotificationPolicyAccessGranted()) {
            Intent i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            r.put("value", "permission");
            call.resolve(r);
            return;
        }
        nm.setInterruptionFilter(on ? NotificationManager.INTERRUPTION_FILTER_PRIORITY : NotificationManager.INTERRUPTION_FILTER_ALL);
        r.put("value", "ok");
        call.resolve(r);
    }

    @PluginMethod
    public void setImmersive(PluginCall call) {
        MainActivity.immersive = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).applyImmersive();
        });
        call.resolve();
    }

    /* ───────── Leitura em voz alta (TTS offline) ───────── */
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private int ttsTotal = 0;

    private void withTts(Runnable r) {
        if (tts != null && ttsReady) { r.run(); return; }
        tts = new TextToSpeech(getContext(), status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (ttsReady) {
                tts.setLanguage(new Locale("pt", "BR"));
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) {
                        JSObject e = new JSObject();
                        try { e.put("index", Integer.parseInt(id)); } catch (Exception ignored) { }
                        notifyListeners("ttsProgress", e);
                    }
                    @Override public void onDone(String id) {
                        try { if (Integer.parseInt(id) >= ttsTotal - 1) notifyListeners("ttsEnd", new JSObject()); } catch (Exception ignored) { }
                    }
                    @Override public void onError(String id) { }
                });
                r.run();
            }
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        JSONArray parts = call.getArray("parts");
        float rate = call.getFloat("rate", 1f);
        float pitch = call.getFloat("pitch", 1f);
        String lang = call.getString("lang", "pt-BR");
        withTts(() -> {
            tts.stop();
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            try { tts.setLanguage(Locale.forLanguageTag(lang)); } catch (Exception ignored) { }
            ttsTotal = parts == null ? 0 : parts.length();
            for (int i = 0; i < ttsTotal; i++) {
                tts.speak(parts.optString(i, ""), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, String.valueOf(i));
            }
            call.resolve();
        });
    }

    /* ───────── Leitor de livros: botões de volume e tela sempre acesa ───────── */
    static AtlasNativePlugin instance;
    public static volatile boolean volumeKeys = false;
    private app.myatlas.twa.media.MediaHub media;
    @Override public void load() {
        super.load(); instance = this;
        media = new app.myatlas.twa.media.MediaHub(getContext(), o -> notifyListeners("media", o));
        media.start();
    }

    /* ───────── TV (IPTV) ───────── */
    @PluginMethod
    public void playTv(PluginCall call) {
        Intent i = new Intent(getContext(), app.myatlas.twa.tv.TvPlayerActivity.class);
        i.putExtra("channels", call.getString("channels", "[]"));
        i.putExtra("index", call.getInt("index", 0));
        getActivity().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void httpText(PluginCall call) {
        String url = call.getString("url", "");
        String ua = call.getString("ua", "Mozilla/5.0 (Linux; Android) Vivalo/7");
        new Thread(() -> {
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(15000); c.setReadTimeout(60000);
                c.setRequestProperty("User-Agent", ua);
                c.setRequestProperty("Accept-Encoding", "gzip");
                int code = c.getResponseCode();
                if (code >= 300 && code < 400) { String loc = c.getHeaderField("Location"); c.disconnect(); c = (java.net.HttpURLConnection) new java.net.URL(new java.net.URL(url), loc).openConnection(); c.setRequestProperty("User-Agent", ua); code = c.getResponseCode(); }
                java.io.InputStream in = c.getInputStream();
                if ("gzip".equalsIgnoreCase(c.getContentEncoding()) || url.endsWith(".gz")) in = new java.util.zip.GZIPInputStream(in);
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[65536]; int n; long total = 0;
                while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); total += n; if (total > 60L * 1024 * 1024) break; }
                in.close();
                JSObject r = new JSObject();
                r.put("status", code);
                r.put("text", out.toString("UTF-8"));
                call.resolve(r);
            } catch (Exception e) { call.reject(e.getMessage() == null ? "erro de rede" : e.getMessage()); }
        }).start();
    }

    /* ───────── Mini player universal ───────── */
    @PluginMethod
    public void mediaState(PluginCall call) { media.start(); call.resolve(media.state()); }

    @PluginMethod
    public void mediaControl(PluginCall call) {
        media.control(call.getString("action", "toggle"), call.getLong("pos", 0L));
        call.resolve();
    }

    @PluginMethod
    public void openMediaAccess(PluginCall call) { call.resolve(); }

    @PluginMethod
    public void openApp(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ok", media.openApp(call.getString("package", "")));
        call.resolve(r);
    }

    @PluginMethod
    public void installedApps(PluginCall call) {
        JSObject r = new JSObject();
        com.getcapacitor.JSArray out = new com.getcapacitor.JSArray();
        JSONArray list = call.getArray("packages");
        if (list != null) for (int i = 0; i < list.length(); i++) { String p = list.optString(i); if (media.installed(p)) out.put(p); }
        r.put("packages", out);
        call.resolve(r);
    }

    @PluginMethod
    public void musicVolume(PluginCall call) {
        if (call.hasOption("value")) media.setVolume(call.getInt("value", 0));
        int[] v = media.volume();
        JSObject r = new JSObject();
        r.put("value", v[0]); r.put("max", v[1]);
        call.resolve(r);
    }
    public static void emitVolume(int dir) {
        if (instance == null) return;
        JSObject e = new JSObject();
        e.put("dir", dir);
        instance.notifyListeners("volumeKey", e);
    }

    @PluginMethod
    public void setVolumeKeys(PluginCall call) {
        volumeKeys = call.getBoolean("on", false);
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void stopSpeak(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    /* ───────── Despertador ───────── */
    private JSObject alarmPerms() {
        JSObject r = new JSObject();
        r.put("exact", AlarmScheduler.canExact(getContext()));
        boolean fs = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            fs = nm == null || nm.canUseFullScreenIntent();
        }
        r.put("fullScreen", fs);
        return r;
    }

    @PluginMethod
    public void setAlarms(PluginCall call) {
        AlarmScheduler.save(getContext(), call.getString("data", "{}"));
        AlarmReceiver.ensureChannel(getContext());
        AlarmScheduler.scheduleAll(getContext());
        call.resolve(alarmPerms());
    }

    @PluginMethod
    public void stopAlarm(PluginCall call) {
        AlarmReceiver.stop(getContext());
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 27) { getActivity().setShowWhenLocked(false); getActivity().setTurnScreenOn(false); }
            getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void alarmState(PluginCall call) {
        JSObject r = new JSObject();
        boolean ring = getContext().getSharedPreferences("atlas_alarms", Context.MODE_PRIVATE).getBoolean("ringing", false);
        r.put("ringing", ring);
        r.put("id", getContext().getSharedPreferences("atlas_alarms", Context.MODE_PRIVATE).getString("ringingId", null));
        call.resolve(r);
    }

    /* ───────── Texto compartilhado (Keep → Enviar → Vivalo) ───────── */
    public static String sharedText;

    @PluginMethod
    public void getSharedText(PluginCall call) {
        JSObject r = new JSObject();
        if (sharedText != null) { r.put("text", sharedText); sharedText = null; }
        call.resolve(r);
    }

    @PluginMethod
    public void readClipboard(PluginCall call) {
        JSObject r = new JSObject();
        try {
            android.content.ClipboardManager cm = (android.content.ClipboardManager) getContext().getSystemService(android.content.Context.CLIPBOARD_SERVICE);
            if (cm != null && cm.hasPrimaryClip() && cm.getPrimaryClip().getItemCount() > 0) {
                CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(getContext());
                if (t != null) r.put("text", t.toString());
            }
        } catch (Exception ignored) { }
        call.resolve(r);
    }

    @PluginMethod
    public void alarmSounds(PluginCall call) {
        com.getcapacitor.JSArray arr = new com.getcapacitor.JSArray();
        try {
            android.media.RingtoneManager rm = new android.media.RingtoneManager(getActivity());
            rm.setType(android.media.RingtoneManager.TYPE_ALARM);
            android.database.Cursor cur = rm.getCursor();
            while (cur.moveToNext()) {
                JSObject o = new JSObject();
                o.put("title", cur.getString(android.media.RingtoneManager.TITLE_COLUMN_INDEX));
                o.put("uri", rm.getRingtoneUri(cur.getPosition()).toString());
                arr.put(o);
            }
        } catch (Exception ignored) { }
        JSObject r = new JSObject();
        r.put("sounds", arr);
        call.resolve(r);
    }

    @PluginMethod
    public void previewSound(PluginCall call) {
        boolean shortPreview = call.getBoolean("short", false);
        app.myatlas.twa.alarm.AlarmSound.start(getContext(), call.getString("uri", ""), shortPreview ? 0.7f : 1f, shortPreview ? 1 : 8_000, !shortPreview);
        call.resolve();
    }

    @PluginMethod
    public void stopPreview(PluginCall call) {
        app.myatlas.twa.alarm.AlarmSound.stop();
        call.resolve();
    }

    @PluginMethod
    public void openAlarmSettings(PluginCall call) {
        String which = call.getString("which", "exact");
        Intent i;
        if ("exact".equals(which) && Build.VERSION.SDK_INT >= 31) i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()));
        else if ("fullscreen".equals(which) && Build.VERSION.SDK_INT >= 34) i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()));
        else i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) { }
        call.resolve();
    }

    /** Chamado pela MainActivity quando o alarme abre o app. */
    public void emitAlarm(String id) {
        JSObject e = new JSObject();
        e.put("id", id);
        notifyListeners("alarm", e, true);
    }

    /* ───────── Widget de instante ───────── */
    @PluginMethod
    public void setInstantWidget(PluginCall call) {
        String img = call.getString("image", "");
        try {
            File f = InstantWidget.file(getContext());
            if (img == null || img.isEmpty()) { f.delete(); }
            else { FileOutputStream o = new FileOutputStream(f); o.write(Base64.decode(img, Base64.DEFAULT)); o.close(); }
            getContext().getSharedPreferences("atlas_instant", Context.MODE_PRIVATE).edit()
                .putString("from", img == null || img.isEmpty() ? "" : call.getString("from", ""))
                .putString("caption", call.getString("caption", "")).apply();
            InstantWidget.refresh(getContext());
        } catch (Exception ignored) { }
        call.resolve();
    }



    /* ───────── Reconhecimento de fala (exercício "fale a frase") ───────── */
    @PluginMethod
    public void listen(PluginCall call) {
        Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "en-US"));
        i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", "Fale agora"));
        i.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        try { startActivityForResult(call, i, "onSpeech"); }
        catch (Exception e) { call.reject("Reconhecimento de voz indisponível"); }
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void onSpeech(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        com.getcapacitor.JSArray arr = new com.getcapacitor.JSArray();
        if (result.getResultCode() == android.app.Activity.RESULT_OK && result.getData() != null) {
            java.util.ArrayList<String> list = result.getData().getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if (list != null) for (String x : list) arr.put(x);
        }
        r.put("results", arr);
        call.resolve(r);
    }


    /* ───────── Google Drive (escopo drive.file) ───────── */
    private static final int REQ_DRIVE = 4711;
    private PluginCall driveCall;

    @PluginMethod
    public void driveToken(PluginCall call) {
        java.util.List<com.google.android.gms.common.api.Scope> scopes = java.util.Collections.singletonList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"));
        com.google.android.gms.auth.api.identity.AuthorizationRequest req = com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(scopes).build();
        boolean interactive = call.getBoolean("interactive", true);
        com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(getActivity()).authorize(req)
            .addOnSuccessListener(res -> {
                if (res.hasResolution()) {
                    if (!interactive || res.getPendingIntent() == null) { call.reject("needs-consent"); return; }
                    try {
                        driveCall = call;
                        getActivity().startIntentSenderForResult(res.getPendingIntent().getIntentSender(), REQ_DRIVE, null, 0, 0, 0, null);
                    } catch (Exception e) { call.reject(e.getMessage()); }
                } else {
                    JSObject r = new JSObject();
                    r.put("token", res.getAccessToken());
                    call.resolve(r);
                }
            })
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_DRIVE || driveCall == null) return;
        PluginCall c = driveCall;
        driveCall = null;
        try {
            com.google.android.gms.auth.api.identity.AuthorizationResult res = com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(data);
            JSObject r = new JSObject();
            r.put("token", res.getAccessToken());
            c.resolve(r);
        } catch (Exception e) { c.reject("Permissão do Drive negada"); }
    }

    /* ───────── Ilha fora do app ───────── */
    @PluginMethod
    public void islandOverlayState(PluginCall call) {
        JSObject r = new JSObject();
        r.put("permission", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()));
        r.put("enabled", getContext().getSharedPreferences(app.myatlas.twa.island.IslandOverlay.PREFS, Context.MODE_PRIVATE).getBoolean("enabled", false));
        call.resolve(r);
    }

    @PluginMethod
    public void setIslandOverlay(PluginCall call) {
        getContext().getSharedPreferences(app.myatlas.twa.island.IslandOverlay.PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", call.getBoolean("enabled", false))
            .putFloat("dx", call.getFloat("dx", 0f)).putFloat("dy", call.getFloat("dy", 0f)).putFloat("scale", call.getFloat("scale", 1f)).apply();
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) { }
        call.resolve();
    }

    @PluginMethod
    public void testIsland(PluginCall call) {
        app.myatlas.twa.island.IslandOverlay.show(getContext(), call.getString("title", "Teste da ilha"), call.getString("body", ""), "");
        call.resolve();
    }




    /* ───────── Reconhecimento de fala (treino por voz) ───────── */
    private android.speech.SpeechRecognizer recog;
    private boolean recogOn = false;
    private String recogLang = "pt-BR";
    private final StringBuilder recogText = new StringBuilder();

    /* ───── Detox digital (bloqueio de apps por horário) ───── */
    private boolean usageGranted() {
        try {
            AppOpsManager ops = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
            int mode = Build.VERSION.SDK_INT >= 29
                ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getContext().getPackageName())
                : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getContext().getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) { return false; }
    }

    @PluginMethod
    public void detoxStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("usage", usageGranted());
        r.put("overlay", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()));
        r.put("enabled", DetoxStore.anyEnabled(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void detoxOpenSettings(PluginCall call) {
        String which = call.getString("which", "usage");
        try {
            Intent i = "overlay".equals(which)
                ? new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()))
                : new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void detoxApps(PluginCall call) {
        new Thread(() -> {
            try {
                PackageManager pm = getContext().getPackageManager();
                Intent main = new Intent(Intent.ACTION_MAIN);
                main.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
                JSONArray arr = new JSONArray();
                java.util.HashSet<String> seen = new java.util.HashSet<>();
                for (ResolveInfo ri : list) {
                    String pkg = ri.activityInfo.packageName;
                    if (pkg.equals(getContext().getPackageName()) || !seen.add(pkg)) continue;
                    JSONObject o = new JSONObject();
                    o.put("pkg", pkg);
                    o.put("label", ri.loadLabel(pm).toString());
                    try {
                        Drawable d = ri.loadIcon(pm);
                        Bitmap bm = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
                        Canvas cv = new Canvas(bm);
                        d.setBounds(0, 0, 64, 64);
                        d.draw(cv);
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        bm.compress(Bitmap.CompressFormat.PNG, 90, bos);
                        o.put("icon", "data:image/png;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
                    } catch (Exception ignored) {}
                    arr.put(o);
                }
                JSObject r = new JSObject();
                r.put("apps", arr);
                call.resolve(r);
            } catch (Exception e) { call.reject(e.getMessage()); }
        }).start();
    }

    @PluginMethod
    public void detoxSet(PluginCall call) {
        String json = call.getString("config", "{\"rules\":[]}");
        DetoxStore.setConfig(getContext(), json);
        if (DetoxStore.anyEnabled(getContext())) DetoxService.start(getContext()); else DetoxService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void detoxUnlock(PluginCall call) {
        String pkg = call.getString("pkg", "");
        int minutes = call.getInt("minutes", 15);
        DetoxStore.unlock(getContext(), pkg, System.currentTimeMillis() + minutes * 60_000L);
        call.resolve();
    }

    /* ───────── Pausa com Deus ───────── */
    @PluginMethod
    public void pausaSet(PluginCall call) {
        android.content.Context c = getContext();
        app.myatlas.twa.pausa.PausaStore.setConfig(c, call.getString("config", "{}"));
        app.myatlas.twa.pausa.PausaReceiver.schedule(c);
        if (!app.myatlas.twa.pausa.PausaStore.enabled(c) && app.myatlas.twa.pausa.PausaStore.pending(c) != null)
            app.myatlas.twa.pausa.PausaStore.release(c, "Pausa com Deus desligada");
        call.resolve();
    }

    @PluginMethod
    public void pausaState(PluginCall call) {
        android.content.Context c = getContext();
        JSObject r = new JSObject();
        org.json.JSONObject p = app.myatlas.twa.pausa.PausaStore.pending(c);
        r.put("pending", p == null ? null : p.toString());
        r.put("log", app.myatlas.twa.pausa.PausaStore.log(c).toString());
        r.put("overlay", app.myatlas.twa.pausa.PausaReceiver.overlay(c));
        r.put("exact", app.myatlas.twa.alarm.AlarmScheduler.canExact(c));
        boolean fs = true;
        if (Build.VERSION.SDK_INT >= 34) {
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(android.content.Context.NOTIFICATION_SERVICE);
            fs = nm == null || nm.canUseFullScreenIntent();
        }
        r.put("fullScreen", fs);
        call.resolve(r);
    }

    /** Abre a tela nativa para um horário vencido (ou teste, slot 9). */
    @PluginMethod
    public void pausaOpen(PluginCall call) {
        android.content.Context c = getContext();
        String date = call.getString("date", app.myatlas.twa.pausa.PausaStore.today());
        int slot = call.getInt("slot", 0);
        JSObject r = new JSObject();
        if (app.myatlas.twa.pausa.PausaStore.isDone(c, date, slot)) { r.put("opened", false); call.resolve(r); return; }
        if (app.myatlas.twa.pausa.PausaStore.verse(c, date) == null) { call.reject("sem versículo salvo"); return; }
        app.myatlas.twa.pausa.PausaStore.setPending(c, date, slot);
        app.myatlas.twa.pausa.PausaReceiver.start(c);
        r.put("opened", true);
        call.resolve(r);
    }

    @PluginMethod
    public void speechAvailable(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", android.speech.SpeechRecognizer.isRecognitionAvailable(getContext()));
        o.put("mic", granted(android.Manifest.permission.RECORD_AUDIO));
        call.resolve(o);
    }

    @PluginMethod
    public void listenStart(PluginCall call) {
        if (!granted(android.Manifest.permission.RECORD_AUDIO)) {
            androidx.core.app.ActivityCompat.requestPermissions(getActivity(), new String[]{ android.Manifest.permission.RECORD_AUDIO }, 9124);
            call.reject("mic"); return;
        }
        recogLang = call.getString("lang", "pt-BR");
        recogText.setLength(0);
        recogOn = true;
        getActivity().runOnUiThread(() -> { startRecog(); call.resolve(); });
    }

    private void startRecog() {
        try {
            if (recog != null) { recog.destroy(); recog = null; }
            recog = android.speech.SpeechRecognizer.createSpeechRecognizer(getContext());
            recog.setRecognitionListener(new android.speech.RecognitionListener() {
                @Override public void onReadyForSpeech(android.os.Bundle b) { }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float v) { JSObject o = new JSObject(); o.put("rms", v); notifyListeners("speechLevel", o); }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onError(int e) {
                    // silêncio ou nada reconhecido: continua ouvindo enquanto estiver ligado
                    if (recogOn && (e == android.speech.SpeechRecognizer.ERROR_NO_MATCH || e == android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT)) { getActivity().runOnUiThread(() -> startRecog()); return; }
                    if (recogOn && e == android.speech.SpeechRecognizer.ERROR_RECOGNIZER_BUSY) { new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> { if (recogOn) startRecog(); }, 400); return; }
                    recogOn = false;
                    JSObject o = new JSObject(); o.put("error", e); o.put("text", recogText.toString()); notifyListeners("speechEnd", o);
                }
                @Override public void onResults(android.os.Bundle b) {
                    java.util.ArrayList<String> r = b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                    if (r != null && !r.isEmpty()) { if (recogText.length() > 0) recogText.append(' '); recogText.append(r.get(0)); }
                    JSObject o = new JSObject(); o.put("text", recogText.toString()); o.put("final", true); notifyListeners("speech", o);
                    if (recogOn) getActivity().runOnUiThread(() -> startRecog());
                }
                @Override public void onPartialResults(android.os.Bundle b) {
                    java.util.ArrayList<String> r = b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
                    String part = r != null && !r.isEmpty() ? r.get(0) : "";
                    JSObject o = new JSObject(); o.put("text", (recogText.length() > 0 ? recogText + " " : "") + part); o.put("final", false); notifyListeners("speech", o);
                }
                @Override public void onEvent(int t, android.os.Bundle b) { }
            });
            Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, recogLang);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L);
            recog.startListening(i);
        } catch (Exception e) {
            recogOn = false;
            JSObject o = new JSObject(); o.put("error", -1); o.put("text", recogText.toString()); notifyListeners("speechEnd", o);
        }
    }

    @PluginMethod
    public void listenStop(PluginCall call) {
        recogOn = false;
        getActivity().runOnUiThread(() -> {
            try { if (recog != null) { recog.stopListening(); recog.destroy(); recog = null; } } catch (Exception ignored) { }
            JSObject o = new JSObject(); o.put("text", recogText.toString()); notifyListeners("speechEnd", o);
            call.resolve(o);
        });
    }

    /* ───────── atualização dentro do app ───────── */
    @PluginMethod
    public void downloadUpdate(PluginCall call) {
        String url = call.getString("url", "");
        new Thread(() -> {
            java.net.HttpURLConnection c = null;
            try {
                java.io.File dir = new java.io.File(getContext().getCacheDir(), "update");
                dir.mkdirs();
                java.io.File out = new java.io.File(dir, "Vivalo.apk");
                java.net.URL u = new java.net.URL(url);
                for (int hop = 0; hop < 5; hop++) {
                    c = (java.net.HttpURLConnection) u.openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.setConnectTimeout(20000); c.setReadTimeout(30000);
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400) { u = new java.net.URL(u, c.getHeaderField("Location")); c.disconnect(); continue; }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                long total = c.getContentLengthLong(), got = 0; int last = -1;
                try (java.io.InputStream in = c.getInputStream(); java.io.FileOutputStream fo = new java.io.FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024]; int n;
                    while ((n = in.read(buf)) > 0) {
                        fo.write(buf, 0, n); got += n;
                        int pct = total > 0 ? (int) (got * 100 / total) : -1;
                        if (pct != last) { last = pct; JSObject e = new JSObject(); e.put("pct", pct); e.put("got", got); notifyListeners("updateProgress", e); }
                    }
                }
                JSObject r = new JSObject(); r.put("path", out.getAbsolutePath()); call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Falha no download" : e.getMessage());
            } finally { if (c != null) c.disconnect(); }
        }).start();
    }

    @PluginMethod
    public void installUpdate(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent s = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(s);
                JSObject o = new JSObject(); o.put("needsPermission", true); call.resolve(o); return;
            }
            java.io.File f = new java.io.File(call.getString("path", ""));
            Uri uri = androidx.core.content.FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            JSObject o = new JSObject(); o.put("needsPermission", false); call.resolve(o);
        } catch (Exception e) { call.reject(e.getMessage() == null ? "Não consegui abrir o instalador" : e.getMessage()); }
    }

    /* ───────── Câmera Pro ───────── */
    private app.myatlas.twa.cam.CamEngine cam;
    private app.myatlas.twa.cam.CamEngine cam() {
        if (cam == null) cam = new app.myatlas.twa.cam.CamEngine(getActivity(), getBridge().getWebView(), (ev, o) -> notifyListeners(ev, o));
        return cam;
    }
    private boolean granted(String p) { return androidx.core.content.ContextCompat.checkSelfPermission(getContext(), p) == android.content.pm.PackageManager.PERMISSION_GRANTED; }

    @PluginMethod
    public void camPermissions(PluginCall call) {
        boolean c = granted(android.Manifest.permission.CAMERA), m = granted(android.Manifest.permission.RECORD_AUDIO);
        if (call.getBoolean("request", false) && (!c || !m)) {
            java.util.List<String> ps = new java.util.ArrayList<>(java.util.Arrays.asList(android.Manifest.permission.CAMERA, android.Manifest.permission.RECORD_AUDIO));
            if (Build.VERSION.SDK_INT < 29) ps.add(android.Manifest.permission.WRITE_EXTERNAL_STORAGE);
            androidx.core.app.ActivityCompat.requestPermissions(getActivity(), ps.toArray(new String[0]), 9123);
        }
        JSObject o = new JSObject(); o.put("camera", c); o.put("mic", m); call.resolve(o);
    }

    @PluginMethod
    public void camLenses(PluginCall call) { JSObject o = new JSObject(); o.put("lenses", cam().lenses()); call.resolve(o); }

    @PluginMethod
    public void camOpen(PluginCall call) {
        if (!granted(android.Manifest.permission.CAMERA)) { call.reject("Permita o acesso à câmera."); return; }
        try { cam().open(call.getString("id", ""), call.getInt("res", 1080), call.getInt("fps", 30)); call.resolve(); }
        catch (Exception e) { call.reject(e.getMessage() == null ? "Não consegui abrir a câmera." : e.getMessage()); }
    }

    @PluginMethod
    public void camClose(PluginCall call) {
        try { if (cam != null) cam.close(); } catch (Exception ignored) { }
        call.resolve();
    }

    @PluginMethod
    public void camInfo(PluginCall call) { call.resolve(cam().caps()); }

    @PluginMethod
    public void camSet(PluginCall call) {
        app.myatlas.twa.cam.CamEngine c = cam();
        JSObject d = call.getData();
        try {
            if (d.has("manualExp")) c.manualExp = d.getBoolean("manualExp");
            if (d.has("iso")) c.iso = d.getInt("iso");
            if (d.has("shutterNs")) c.shutterNs = d.getLong("shutterNs");
            if (d.has("ev")) c.ev = d.getInt("ev");
            if (d.has("aeLock")) c.aeLock = d.getBoolean("aeLock");
            if (d.has("manualWb")) c.manualWb = d.getBoolean("manualWb");
            if (d.has("kelvin")) c.kelvin = d.getInt("kelvin");
            if (d.has("tint")) c.tint = d.getInt("tint");
            if (d.has("awbLock")) c.awbLock = d.getBoolean("awbLock");
            if (d.has("manualFocus")) c.manualFocus = d.getBoolean("manualFocus");
            if (d.has("focus")) c.focus = (float) d.getDouble("focus");
            if (d.has("zoom")) c.zoom = (float) d.getDouble("zoom");
            if (d.has("stab")) c.stab = d.getBoolean("stab");
            if (d.has("flat")) c.flat = d.getBoolean("flat");
            if (d.has("lutView")) c.lutView = d.getBoolean("lutView");
            if (d.has("lutBake")) c.lutBake = d.getBoolean("lutBake");
            if (d.has("peak")) c.peak = d.getBoolean("peak");
            if (d.has("falseColor")) c.falseColor = d.getBoolean("falseColor");
            if (d.has("zebra")) c.zebra = (float) d.getDouble("zebra");
            if (d.has("rotFix")) c.rotFix = ((d.getInt("rotFix") % 360) + 360) % 360;
            c.apply();
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage() == null ? "Ajuste não suportado" : e.getMessage()); }
    }

    @PluginMethod
    public void camLut(PluginCall call) {
        try {
            String b = call.getString("data", "");
            int n = call.getInt("size", 0);
            if (n < 2 || b.isEmpty()) { call.reject("LUT inválido"); return; }
            byte[] rgb = Base64.decode(b, Base64.DEFAULT);
            if (rgb.length != n * n * n * 3) { call.reject("LUT com tamanho errado"); return; }
            cam().setLut(rgb, n);
            call.resolve();
        } catch (Exception e) { call.reject("Não consegui carregar o LUT"); }
    }

    @PluginMethod
    public void camFocusAt(PluginCall call) {
        cam().focusAt(call.getFloat("x", 0.5f), call.getFloat("y", 0.5f));
        call.resolve();
    }

    @PluginMethod
    public void camRecord(PluginCall call) {
        app.myatlas.twa.cam.CamEngine c = cam();
        try {
            if (call.getBoolean("start", false)) {
                if (c.recording()) { call.resolve(); return; }
                c.startRecording(call.getInt("res", 1080), call.getInt("bitrate", 20), call.getBoolean("hevc", false), call.getString("mode", "auto"));
                call.resolve();
            } else {
                Uri u = c.stopRecording();
                JSObject o = new JSObject();
                if (u != null) o.put("uri", u.toString());
                call.resolve(o);
            }
        } catch (Exception e) { call.reject(e.getMessage() == null ? "Não consegui gravar" : e.getMessage()); }
    }

    @PluginMethod
    public void camOpenVideo(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(Uri.parse(call.getString("uri", "")), "video/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("Nenhum app para abrir o vídeo"); }
    }

    @Override
    protected void handleOnPause() {
        try { if (cam != null && !cam.recording()) cam.close(); } catch (Exception ignored) { }
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
        super.handleOnDestroy();
    }
}
