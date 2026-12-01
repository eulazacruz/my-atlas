package app.myatlas.twa.cam;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CameraMetadata;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.ColorSpaceTransform;
import android.hardware.camera2.params.MeteringRectangle;
import android.hardware.camera2.params.RggbChannelVector;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.hardware.camera2.params.TonemapCurve;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.opengl.EGLSurface;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Range;
import android.util.Size;
import android.util.SizeF;
import android.view.OrientationEventListener;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Câmera Pro: Camera2 + OpenGL (LUT e ferramentas) + gravação. A prévia fica atrás do WebView transparente. */
public class CamEngine {
    public interface Emit { void send(String ev, JSObject o); }
    private final Activity act;
    private final WebView web;
    private final Emit emit;
    private final CameraManager cm;
    private SurfaceView sv;
    private HandlerThread camT, glT;
    private Handler camH, glH;
    private CameraDevice dev;
    private CameraCaptureSession session;
    private CaptureRequest.Builder req;
    private CameraCharacteristics ch;
    private String camId;
    private SurfaceTexture st;
    private Surface stSurface;
    private ImageReader histReader;
    private final CamGl gl = new CamGl();
    private EGLSurface dispSurf, encSurf;
    private int dispW, dispH;
    private final float[] texM = new float[16];
    private Size cap = new Size(1920, 1080);
    private final CamRecorder recorder;
    private OrientationEventListener orient;
    private volatile int deviceDeg = 0;
    private int outW = 1080, outH = 1920;
    private long recStart = 0;
    private long lastHist = 0;

    // ajustes
    public volatile boolean manualExp = false, manualWb = false, manualFocus = false, aeLock = false, awbLock = false, stab = true, flat = false;
    public volatile int iso = 100, fps = 30, kelvin = 5500, tint = 0, ev = 0;
    public volatile long shutterNs = 16_666_666L;
    public volatile float focus = 0f, zoom = 1f;
    public volatile boolean lutView = true, lutBake = false, peak = false, falseColor = false;
    public volatile float zebra = 0f;
    public volatile int rotFix = 0; // ajuste manual caso algum aparelho mostre a imagem girada

    public CamEngine(Activity a, WebView w, Emit e) {
        act = a; web = w; emit = e;
        cm = (CameraManager) a.getSystemService(Context.CAMERA_SERVICE);
        recorder = new CamRecorder(a);
        recorder.setLevel((rms, pk) -> { JSObject o = new JSObject(); o.put("rms", rms); o.put("peak", pk); emit.send("camAudio", o); });
    }

    /* ───── lentes disponíveis ───── */
    public JSArray lenses() {
        JSArray out = new JSArray();
        try {
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics c = cm.getCameraCharacteristics(id);
                Integer face = c.get(CameraCharacteristics.LENS_FACING);
                float[] fl = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
                SizeF sensor = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
                float eq = 0;
                if (fl != null && fl.length > 0 && sensor != null) eq = (float) (fl[0] * 43.27 / Math.hypot(sensor.getWidth(), sensor.getHeight()));
                JSObject o = new JSObject();
                o.put("id", id);
                o.put("facing", face != null && face == CameraCharacteristics.LENS_FACING_FRONT ? "front" : "back");
                o.put("mm", Math.round(eq));
                int[] caps = c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
                boolean manual = false;
                if (caps != null) for (int k : caps) if (k == CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR) manual = true;
                o.put("manual", manual);
                out.put(o);
                if (Build.VERSION.SDK_INT >= 28 && face != null && face == CameraCharacteristics.LENS_FACING_BACK) {
                    try {
                        for (String pid : c.getPhysicalCameraIds()) {
                            if (java.util.Arrays.asList(cm.getCameraIdList()).contains(pid)) continue;
                            CameraCharacteristics pc = cm.getCameraCharacteristics(pid);
                            float[] pfl = pc.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
                            SizeF ps = pc.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
                            if (pfl == null || pfl.length == 0 || ps == null) continue;
                            JSObject q = new JSObject();
                            q.put("id", pid); q.put("facing", "back"); q.put("phys", true); q.put("manual", false);
                            q.put("mm", Math.round(pfl[0] * 43.27 / Math.hypot(ps.getWidth(), ps.getHeight())));
                            out.put(q);
                        }
                    } catch (Exception ignored) { }
                }
            }
        } catch (Exception ignored) { }
        return out;
    }

    /* ───── abrir ───── */
    @SuppressLint("MissingPermission")
    public void open(String id, int res, int fpsWanted) throws Exception {
        if (camT == null) { camT = new HandlerThread("cam"); camT.start(); camH = new Handler(camT.getLooper()); }
        if (glT == null) { glT = new HandlerThread("cam-gl"); glT.start(); glH = new Handler(glT.getLooper()); glH.post(gl::init); }
        closeCamera();
        camId = id != null && !id.isEmpty() ? id : firstBack();
        ch = cm.getCameraCharacteristics(camId);
        fps = fpsWanted;
        cap = pickSize(res);
        attachView();
        glH.post(() -> {
            if (st == null) {
                st = new SurfaceTexture(gl.oes());
                st.setOnFrameAvailableListener(t -> glH.post(this::frame));
            }
            st.setDefaultBufferSize(cap.getWidth(), cap.getHeight());
            if (stSurface == null) stSurface = new Surface(st);
            camH.post(this::openDevice);
        });
        if (orient == null) {
            orient = new OrientationEventListener(act) {
                @Override public void onOrientationChanged(int o) {
                    if (o == ORIENTATION_UNKNOWN) return;
                    int d = ((o + 45) / 90 * 90) % 360;
                    if (d != deviceDeg) { deviceDeg = d; JSObject j = new JSObject(); j.put("deg", d); emit.send("camOrient", j); }
                }
            };
        }
        orient.enable();
        recorder.startMeter();
    }

    private String firstBack() throws Exception {
        for (String id : cm.getCameraIdList()) { Integer f = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING); if (f != null && f == CameraCharacteristics.LENS_FACING_BACK) return id; }
        return cm.getCameraIdList()[0];
    }

    private Size pickSize(int res) {
        StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size[] sizes = map != null ? map.getOutputSizes(SurfaceTexture.class) : new Size[0];
        int wantW = res >= 2160 ? 3840 : res >= 1080 ? 1920 : 1280;
        Size best = null;
        for (Size s : sizes) {
            if (Math.abs((float) s.getWidth() / s.getHeight() - 16f / 9f) > 0.02f) continue;
            if (s.getWidth() > wantW) continue;
            if (best == null || s.getWidth() > best.getWidth()) best = s;
        }
        return best != null ? best : new Size(1920, 1080);
    }

    private void attachView() {
        act.runOnUiThread(() -> {
            if (sv != null) return;
            sv = new SurfaceView(act);
            sv.getHolder().addCallback(new SurfaceHolder.Callback() {
                @Override public void surfaceCreated(SurfaceHolder h) { }
                @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) {
                    dispW = w; dispH = hh;
                    glH.post(() -> { gl.release(dispSurf); dispSurf = gl.window(h.getSurface()); });
                }
                @Override public void surfaceDestroyed(SurfaceHolder h) { glH.post(() -> { gl.release(dispSurf); dispSurf = null; }); }
            });
            ViewGroup parent = (ViewGroup) web.getParent();
            parent.addView(sv, 0, new ViewGroup.LayoutParams(-1, -1));
            web.setBackgroundColor(Color.TRANSPARENT);
            web.bringToFront();
        });
    }

    private void openDevice() {
        try {
            cm.openCamera(camId, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) { dev = d; startSession(); }
                @Override public void onDisconnected(CameraDevice d) { d.close(); dev = null; }
                @Override public void onError(CameraDevice d, int e) { d.close(); dev = null; err("A câmera não abriu (erro " + e + ")."); }
            }, camH);
        } catch (SecurityException e) { err("Permita o acesso à câmera."); }
        catch (Exception e) { err(e.getMessage()); }
    }

    private void startSession() {
        try {
            histReader = ImageReader.newInstance(320, 180, ImageFormat.YUV_420_888, 2);
            histReader.setOnImageAvailableListener(this::hist, camH);
            List<Surface> outs = new ArrayList<>(Arrays.asList(stSurface, histReader.getSurface()));
            dev.createCaptureSession(outs, new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession s) { session = s; apply(); info(); }
                @Override public void onConfigureFailed(CameraCaptureSession s) {
                    // alguns aparelhos não aguentam as duas saídas: abre só a prévia
                    try {
                        histReader.close(); histReader = null;
                        dev.createCaptureSession(Arrays.asList(stSurface), new CameraCaptureSession.StateCallback() {
                            @Override public void onConfigured(CameraCaptureSession s2) { session = s2; apply(); info(); }
                            @Override public void onConfigureFailed(CameraCaptureSession s2) { err("Este modo não é suportado pela câmera."); }
                        }, camH);
                    } catch (Exception e) { err(e.getMessage()); }
                }
            }, camH);
        } catch (Exception e) { err(e.getMessage()); }
    }

    /* ───── aplica os ajustes na câmera ───── */
    public void apply() {
        if (dev == null || session == null) return;
        try {
            req = dev.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
            req.addTarget(stSurface);
            if (histReader != null) req.addTarget(histReader.getSurface());
            Range<Integer> range = fpsRange();
            if (range != null) req.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, range);
            req.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
            if (manualExp && hasCap(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR)) {
                req.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_OFF);
                Range<Integer> isoR = ch.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
                Range<Long> expR = ch.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
                req.set(CaptureRequest.SENSOR_SENSITIVITY, isoR != null ? isoR.clamp(iso) : iso);
                long frame = 1_000_000_000L / Math.max(1, fps);
                long exp = Math.min(shutterNs, frame);
                req.set(CaptureRequest.SENSOR_EXPOSURE_TIME, expR != null ? expR.clamp(exp) : exp);
                req.set(CaptureRequest.SENSOR_FRAME_DURATION, frame);
            } else {
                req.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
                req.set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION, ev);
                req.set(CaptureRequest.CONTROL_AE_LOCK, aeLock);
            }
            if (manualWb) {
                if (hasCap(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_POST_PROCESSING)) {
                    req.set(CaptureRequest.CONTROL_AWB_MODE, CaptureRequest.CONTROL_AWB_MODE_OFF);
                    req.set(CaptureRequest.COLOR_CORRECTION_MODE, CaptureRequest.COLOR_CORRECTION_MODE_TRANSFORM_MATRIX);
                    req.set(CaptureRequest.COLOR_CORRECTION_GAINS, gains(kelvin, tint));
                    req.set(CaptureRequest.COLOR_CORRECTION_TRANSFORM, new ColorSpaceTransform(new int[]{ 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1 }));
                } else {
                    int mode = kelvin < 3300 ? CaptureRequest.CONTROL_AWB_MODE_INCANDESCENT : kelvin < 4500 ? CaptureRequest.CONTROL_AWB_MODE_FLUORESCENT : kelvin < 6000 ? CaptureRequest.CONTROL_AWB_MODE_DAYLIGHT : kelvin < 7000 ? CaptureRequest.CONTROL_AWB_MODE_CLOUDY_DAYLIGHT : CaptureRequest.CONTROL_AWB_MODE_SHADE;
                    req.set(CaptureRequest.CONTROL_AWB_MODE, mode);
                }
            } else {
                req.set(CaptureRequest.CONTROL_AWB_MODE, CaptureRequest.CONTROL_AWB_MODE_AUTO);
                req.set(CaptureRequest.CONTROL_AWB_LOCK, awbLock);
            }
            Float minFocus = ch.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
            if (manualFocus && minFocus != null && minFocus > 0) {
                req.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF);
                req.set(CaptureRequest.LENS_FOCUS_DISTANCE, focus * minFocus);
            } else req.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO);
            req.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, stab ? CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_ON : CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF);
            int[] ois = ch.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION);
            if (ois != null) for (int m : ois) if (m == CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE_ON) req.set(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, stab ? 1 : 0);
            // perfil flat: curva de tons mais suave (só onde a câmera permite)
            int[] tm = ch.get(CameraCharacteristics.TONEMAP_AVAILABLE_TONE_MAP_MODES);
            boolean curve = false;
            if (tm != null) for (int m : tm) if (m == CaptureRequest.TONEMAP_MODE_CONTRAST_CURVE) curve = true;
            if (flat && curve) {
                float[] pts = { 0f, 0.06f, 0.1f, 0.22f, 0.25f, 0.42f, 0.5f, 0.64f, 0.75f, 0.82f, 1f, 0.94f };
                req.set(CaptureRequest.TONEMAP_MODE, CaptureRequest.TONEMAP_MODE_CONTRAST_CURVE);
                req.set(CaptureRequest.TONEMAP_CURVE, new TonemapCurve(pts, pts, pts));
            }
            applyZoom();
            session.setRepeatingRequest(req.build(), new CameraCaptureSession.CaptureCallback() {
                long last = 0;
                @Override public void onCaptureCompleted(CameraCaptureSession s, CaptureRequest r, TotalCaptureResult res) {
                    long now = System.currentTimeMillis();
                    if (now - last < 300) return;
                    last = now;
                    JSObject o = new JSObject();
                    Integer is = res.get(CaptureResult.SENSOR_SENSITIVITY);
                    Long ex = res.get(CaptureResult.SENSOR_EXPOSURE_TIME);
                    Float fd = res.get(CaptureResult.LENS_FOCUS_DISTANCE);
                    if (is != null) o.put("iso", is);
                    if (ex != null) o.put("shutterNs", ex);
                    if (fd != null && minFocus != null && minFocus > 0) o.put("focus", fd / minFocus);
                    o.put("recording", recorder.recording());
                    if (recorder.recording()) o.put("elapsed", now - recStart);
                    emit.send("camStatus", o);
                }
            }, camH);
        } catch (Exception e) { err(e.getMessage()); }
    }

    private void applyZoom() {
        if (Build.VERSION.SDK_INT >= 30) {
            Range<Float> zr = ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE);
            if (zr != null) { req.set(CaptureRequest.CONTROL_ZOOM_RATIO, zr.clamp(zoom)); return; }
        }
        Rect a = ch.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
        Float max = ch.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM);
        if (a == null) return;
        float z = Math.max(1f, Math.min(zoom, max != null ? max : 1f));
        int w = Math.round(a.width() / z), h = Math.round(a.height() / z);
        req.set(CaptureRequest.SCALER_CROP_REGION, new Rect(a.centerX() - w / 2, a.centerY() - h / 2, a.centerX() + w / 2, a.centerY() + h / 2));
    }

    private Range<Integer> fpsRange() {
        Range<Integer>[] rs = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
        if (rs == null) return null;
        Range<Integer> best = null;
        for (Range<Integer> r : rs) if (r.getUpper() == fps && (best == null || r.getLower() > best.getLower())) best = r;
        if (best == null) for (Range<Integer> r : rs) if (r.getUpper() >= fps && (best == null || r.getUpper() < best.getUpper())) best = r;
        return best;
    }

    private boolean hasCap(int c) {
        int[] caps = ch.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
        if (caps != null) for (int k : caps) if (k == c) return true;
        return false;
    }

    /** Ganhos RGGB aproximados para a temperatura (K) e tint. */
    private static RggbChannelVector gains(int k, int tint) {
        double t = k / 100.0, r, g, b;
        r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
        g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
        b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
        r = Math.max(1, Math.min(255, r)); g = Math.max(1, Math.min(255, g)); b = Math.max(1, Math.min(255, b));
        float gr = (float) (g / r), gb = (float) (g / b);
        float gt = 1f - tint / 300f;
        return new RggbChannelVector(gr * 1.0f, gt, gt, gb * 1.0f);
    }

    public JSObject caps() {
        JSObject o = new JSObject();
        if (ch == null) return o;
        Range<Integer> isoR = ch.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
        Range<Long> expR = ch.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
        Range<Integer> evR = ch.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE);
        Float minFocus = ch.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
        o.put("id", camId);
        o.put("manualSensor", hasCap(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR));
        o.put("manualWb", hasCap(CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_POST_PROCESSING));
        o.put("manualFocus", minFocus != null && minFocus > 0);
        if (isoR != null) { o.put("isoMin", isoR.getLower()); o.put("isoMax", isoR.getUpper()); }
        if (expR != null) { o.put("expMin", expR.getLower()); o.put("expMax", expR.getUpper()); }
        if (evR != null) { o.put("evMin", evR.getLower()); o.put("evMax", evR.getUpper()); }
        float zmax = 1f;
        if (Build.VERSION.SDK_INT >= 30) { Range<Float> zr = ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE); if (zr != null) { zmax = zr.getUpper(); o.put("zoomMin", zr.getLower()); } }
        else { Float m = ch.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM); if (m != null) zmax = m; }
        o.put("zoomMax", zmax);
        JSArray fr = new JSArray();
        Range<Integer>[] rs = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
        if (rs != null) for (Range<Integer> r : rs) if (r.getLower().equals(r.getUpper())) fr.put(r.getUpper());
        o.put("fps", fr);
        o.put("capW", cap.getWidth()); o.put("capH", cap.getHeight());
        o.put("hevc", CamRecorder.supports("video/hevc", 1920, 1080));
        o.put("uhd", CamRecorder.supports("video/avc", 3840, 2160));
        Integer lvl = ch.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL);
        o.put("level", lvl == null ? -1 : lvl);
        return o;
    }
    private void info() { emit.send("camReady", caps()); }

    /* ───── foco por toque ───── */
    public void focusAt(float x, float y) {
        if (session == null || req == null) return;
        try {
            Rect a = ch.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
            if (a == null) return;
            // tela em pé → coordenadas do sensor (rotação do sensor)
            int so = sensorDeg();
            float sx = x, sy = y;
            if (so == 90) { sx = y; sy = 1 - x; } else if (so == 270) { sx = 1 - y; sy = x; }
            int cx = (int) (a.left + sx * a.width()), cy = (int) (a.top + sy * a.height()), r = a.width() / 12;
            MeteringRectangle m = new MeteringRectangle(Math.max(a.left, cx - r), Math.max(a.top, cy - r), r * 2, r * 2, MeteringRectangle.METERING_WEIGHT_MAX);
            manualFocus = false;
            req.set(CaptureRequest.CONTROL_AF_REGIONS, new MeteringRectangle[]{ m });
            req.set(CaptureRequest.CONTROL_AE_REGIONS, new MeteringRectangle[]{ m });
            req.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_AUTO);
            req.set(CaptureRequest.CONTROL_AF_TRIGGER, CaptureRequest.CONTROL_AF_TRIGGER_START);
            session.capture(req.build(), null, camH);
            req.set(CaptureRequest.CONTROL_AF_TRIGGER, CaptureRequest.CONTROL_AF_TRIGGER_IDLE);
            session.setRepeatingRequest(req.build(), null, camH);
            camH.postDelayed(this::apply, 2500);
        } catch (Exception ignored) { }
    }

    /* ───── histograma ───── */
    private void hist(ImageReader r) {
        Image img = null;
        try {
            img = r.acquireLatestImage();
            if (img == null) return;
            long now = System.currentTimeMillis();
            if (now - lastHist < 280) return;
            lastHist = now;
            ByteBuffer y = img.getPlanes()[0].getBuffer();
            int[] h = new int[64];
            int n = y.remaining(), over = 0, under = 0, count = 0;
            for (int i = 0; i < n; i += 7) { int v = y.get(i) & 0xff; h[v >> 2]++; if (v > 250) over++; if (v < 6) under++; count++; }
            JSArray a = new JSArray();
            for (int v : h) a.put(v);
            JSObject o = new JSObject();
            o.put("hist", a);
            o.put("over", count > 0 ? over * 100f / count : 0);
            o.put("under", count > 0 ? under * 100f / count : 0);
            emit.send("camHist", o);
        } catch (Exception ignored) {
        } finally { if (img != null) img.close(); }
    }

    /* ───── desenho de cada quadro ───── */
    private int sensorDeg() { Integer s = ch != null ? ch.get(CameraCharacteristics.SENSOR_ORIENTATION) : null; return s == null ? 90 : s; }
    private boolean front() { Integer f = ch != null ? ch.get(CameraCharacteristics.LENS_FACING) : null; return f != null && f == CameraCharacteristics.LENS_FACING_FRONT; }

    private void frame() {
        if (st == null) return;
        try {
            CamGl.updateTex(st, texM);
            int base = rotFix % 360;
            if (dispSurf != null && dispW > 0) {
                gl.current(dispSurf);
                gl.clear();
                // prévia: quadro inteiro do sensor, em pé, cabendo na largura da tela
                float aspect = (base % 180 == 0) ? (float) cap.getHeight() / cap.getWidth() : (float) cap.getWidth() / cap.getHeight();
                int vw = dispW, vh = Math.round(dispW / aspect);
                if (vh > dispH) { vh = dispH; vw = Math.round(dispH * aspect); }
                CamGl.Pass p = pass(base, aspect, true);
                p.x = (dispW - vw) / 2; p.y = (dispH - vh) / 2; p.w = vw; p.h = vh;
                gl.draw(p);
                gl.swap(dispSurf, 0);
            }
            if (encSurf != null) {
                gl.current(encSurf);
                CamGl.Pass r = pass(rotFix % 360, (float) outW / outH, false);
                r.x = 0; r.y = 0; r.w = outW; r.h = outH;
                gl.draw(r);
                gl.swap(encSurf, Math.max(1, recorder.pts()));
            }
        } catch (Exception ignored) { }
    }

    private CamGl.Pass pass(int rot, float outAspect, boolean preview) {
        CamGl.Pass p = new CamGl.Pass();
        p.texM = texM;
        p.rotDeg = rot;
        p.mirror = front() && preview;
        // proporção do quadro depois de girar
        float fa = (rot % 180 == 0) ? (float) cap.getHeight() / cap.getWidth() : (float) cap.getWidth() / cap.getHeight();
        if (fa > outAspect) { p.scaleX = outAspect / fa; p.scaleY = 1; } else { p.scaleX = 1; p.scaleY = fa / outAspect; }
        p.lut = preview ? lutView : lutBake;
        p.peak = preview && peak;
        p.falseColor = preview && falseColor;
        p.zebra = preview ? zebra : 0f;
        p.texelX = 1.5f / cap.getWidth(); p.texelY = 1.5f / cap.getHeight();
        return p;
    }

    /* ───── gravar ───── */
    /** mode: "auto" (segue o giro do celular), "v" (vertical 9:16) ou "h" (horizontal 16:9). */
    public void startRecording(int res, int bitrateMbps, boolean hevc, String mode) throws Exception {
        int deg = deviceDeg;
        boolean phoneLand = deg == 90 || deg == 270;
        boolean wantV = "v".equals(mode) || (!"h".equals(mode) && !phoneLand);
        boolean full = wantV != phoneLand; // quadro inteiro em pé no celular; senão recorta 16:9 "deitado" no celular
        int big = res >= 2160 ? 3840 : res >= 1080 ? 1920 : 1280, small = res >= 2160 ? 2160 : res >= 1080 ? 1080 : 720;
        outW = full ? small : big; outH = full ? big : small;
        int hint = front() ? (360 - deg) % 360 : deg;
        String name = "Vivalo_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(new java.util.Date());
        Surface s = recorder.start(outW, outH, fps, bitrateMbps * 1_000_000, hevc, name, hint);
        recStart = System.currentTimeMillis();
        glH.post(() -> encSurf = gl.window(s));
    }
    public Uri stopRecording() {
        final Object w = new Object();
        glH.post(() -> { gl.release(encSurf); encSurf = null; synchronized (w) { w.notifyAll(); } });
        synchronized (w) { try { w.wait(800); } catch (Exception ignored) { } }
        return recorder.stop();
    }
    public boolean recording() { return recorder.recording(); }

    public void setLut(byte[] rgb, int n) { glH.post(() -> gl.lut(rgb, n)); }

    /* ───── fechar ───── */
    private void closeCamera() {
        try { if (session != null) session.close(); } catch (Exception ignored) { }
        try { if (dev != null) dev.close(); } catch (Exception ignored) { }
        try { if (histReader != null) histReader.close(); } catch (Exception ignored) { }
        session = null; dev = null; histReader = null;
    }
    public void close() {
        if (recorder.recording()) stopRecording();
        recorder.stopMeter();
        if (orient != null) orient.disable();
        closeCamera();
        act.runOnUiThread(() -> {
            if (sv != null) { ((ViewGroup) sv.getParent()).removeView(sv); sv = null; }
            web.setBackgroundColor(Color.BLACK);
        });
        if (glH != null) glH.post(() -> {
            gl.release(dispSurf); dispSurf = null;
            if (stSurface != null) stSurface.release();
            if (st != null) st.release();
            st = null; stSurface = null;
        });
    }

    private void err(String m) { JSObject o = new JSObject(); o.put("message", m == null ? "Erro na câmera" : m); emit.send("camError", o); }
    @SuppressWarnings("unused") private static void noop(View v) { }
}
