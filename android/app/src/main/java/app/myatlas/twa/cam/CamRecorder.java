package app.myatlas.twa.cam;

import android.annotation.SuppressLint;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.view.Surface;

import java.nio.ByteBuffer;

/** Grava vídeo (H.264/HEVC pela superfície do OpenGL) + áudio AAC e salva na galeria (Filmes/Vivalo). */
public class CamRecorder {
    public interface Level { void on(float rms, float peak); }
    private MediaCodec video, audio;
    private MediaMuxer muxer;
    private Surface input;
    private int vTrack = -1, aTrack = -1;
    private volatile boolean muxing = false, running = false;
    private AudioRecord rec;
    private Thread aThread, vThread;
    private Uri uri;
    private ParcelFileDescriptor pfd;
    private long t0 = 0;
    private final Object lock = new Object();
    private final Context ctx;
    private Level level;
    // medidor de áudio também com a câmera parada (prévia)
    private volatile boolean metering = false;
    private Thread meterThread;
    private AudioRecord meterRec;

    public CamRecorder(Context c) { ctx = c.getApplicationContext(); }
    public void setLevel(Level l) { level = l; }

    public Surface start(int w, int h, int fps, int bitrate, boolean hevc, String name, int hint) throws Exception {
        stopMeter();
        String mime = hevc && supports(MediaFormat.MIMETYPE_VIDEO_HEVC, w, h) ? MediaFormat.MIMETYPE_VIDEO_HEVC : MediaFormat.MIMETYPE_VIDEO_AVC;
        MediaFormat vf = MediaFormat.createVideoFormat(mime, w, h);
        vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        vf.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
        vf.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
        vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
        if (mime.equals(MediaFormat.MIMETYPE_VIDEO_AVC)) vf.setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileHigh);
        video = MediaCodec.createEncoderByType(mime);
        try { video.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); }
        catch (Exception e) { vf.setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileBaseline); video.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); }
        input = video.createInputSurface();
        video.start();

        MediaFormat af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, 48000, 1);
        af.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        af.setInteger(MediaFormat.KEY_BIT_RATE, 192000);
        af.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        audio = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        audio.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        audio.start();

        ContentValues cv = new ContentValues();
        cv.put(MediaStore.Video.Media.DISPLAY_NAME, name + ".mp4");
        cv.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        if (Build.VERSION.SDK_INT >= 29) { cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Vivalo"); cv.put(MediaStore.Video.Media.IS_PENDING, 1); }
        ContentResolver cr = ctx.getContentResolver();
        uri = cr.insert(Build.VERSION.SDK_INT >= 29 ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) : MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
        pfd = cr.openFileDescriptor(uri, "rw");
        muxer = new MediaMuxer(pfd.getFileDescriptor(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        try { muxer.setOrientationHint(((hint % 360) + 360) % 360); } catch (Exception ignored) { }
        vTrack = aTrack = -1; muxing = false; running = true; t0 = System.nanoTime();
        startAudio();
        vThread = new Thread(() -> drain(video, true), "cam-video");
        vThread.start();
        return input;
    }

    public void setOrientationHint(int deg) { /* o OpenGL já grava em pé */ }

    @SuppressLint("MissingPermission")
    private void startAudio() {
        int min = AudioRecord.getMinBufferSize(48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        try { rec = new AudioRecord(MediaRecorder.AudioSource.CAMCORDER, 48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 2, 8192)); rec.startRecording(); }
        catch (Exception e) { rec = null; }
        aThread = new Thread(() -> {
            byte[] buf = new byte[4096];
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            while (running) {
                int n = rec != null ? rec.read(buf, 0, buf.length) : 0;
                if (n <= 0) { if (rec == null) { try { Thread.sleep(20); } catch (Exception ignored) { } n = 1920; java.util.Arrays.fill(buf, (byte) 0); } else continue; }
                meter(buf, n);
                int i = audio.dequeueInputBuffer(10000);
                if (i >= 0) {
                    ByteBuffer ib = audio.getInputBuffer(i);
                    ib.clear(); ib.put(buf, 0, Math.min(n, ib.remaining()));
                    audio.queueInputBuffer(i, 0, Math.min(n, ib.capacity()), (System.nanoTime() - t0) / 1000, 0);
                }
                drainOnce(audio, info, false);
            }
            int i = audio.dequeueInputBuffer(10000);
            if (i >= 0) audio.queueInputBuffer(i, 0, 0, (System.nanoTime() - t0) / 1000, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            for (int k = 0; k < 50; k++) { if (drainOnce(audio, info, false)) break; }
        }, "cam-audio");
        aThread.start();
    }

    private void meter(byte[] b, int n) {
        if (level == null) return;
        double sum = 0; int peak = 0;
        for (int i = 0; i + 1 < n; i += 2) { int s = (short) ((b[i + 1] << 8) | (b[i] & 0xff)); sum += (double) s * s; peak = Math.max(peak, Math.abs(s)); }
        level.on((float) Math.sqrt(sum / Math.max(1, n / 2)) / 32768f, peak / 32768f);
    }

    /** Tempo do vídeo no mesmo relógio do áudio. */
    public long pts() { return System.nanoTime() - t0; }

    private void drain(MediaCodec c, boolean isVideo) {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        long eosAt = 0;
        while (true) {
            if (drainOnce(c, info, isVideo)) break;
            if (eosSent) { if (eosAt == 0) eosAt = System.currentTimeMillis(); else if (System.currentTimeMillis() - eosAt > 2500) break; }
        }
    }

    /** true quando chegou o fim do fluxo. */
    private boolean drainOnce(MediaCodec c, MediaCodec.BufferInfo info, boolean isVideo) {
        int o;
        try { o = c.dequeueOutputBuffer(info, 10000); } catch (Exception e) { return true; }
        if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            synchronized (lock) {
                if (isVideo) vTrack = muxer.addTrack(c.getOutputFormat()); else aTrack = muxer.addTrack(c.getOutputFormat());
                if (vTrack >= 0 && aTrack >= 0 && !muxing) { muxer.start(); muxing = true; lock.notifyAll(); }
            }
            return false;
        }
        if (o < 0) return false;
        ByteBuffer ob = c.getOutputBuffer(o);
        if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
        if (info.size > 0 && ob != null) {
            synchronized (lock) {
                long waitUntil = System.currentTimeMillis() + 2000;
                while (!muxing && System.currentTimeMillis() < waitUntil) { try { lock.wait(100); } catch (Exception ignored) { } }
                if (muxing) { ob.position(info.offset); ob.limit(info.offset + info.size); muxer.writeSampleData(isVideo ? vTrack : aTrack, ob, info); }
            }
        }
        c.releaseOutputBuffer(o, false);
        return (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
    }

    private volatile boolean eosSent = false;

    public Uri stop() {
        running = false;
        try { video.signalEndOfInputStream(); eosSent = true; } catch (Exception ignored) { }
        try { if (vThread != null) vThread.join(3000); } catch (Exception ignored) { }
        try { if (aThread != null) aThread.join(3000); } catch (Exception ignored) { }
        try { if (rec != null) { rec.stop(); rec.release(); } } catch (Exception ignored) { }
        try { video.stop(); video.release(); } catch (Exception ignored) { }
        try { audio.stop(); audio.release(); } catch (Exception ignored) { }
        try { if (muxing) muxer.stop(); muxer.release(); } catch (Exception ignored) { }
        try { pfd.close(); } catch (Exception ignored) { }
        if (Build.VERSION.SDK_INT >= 29 && uri != null) { ContentValues cv = new ContentValues(); cv.put(MediaStore.Video.Media.IS_PENDING, 0); ctx.getContentResolver().update(uri, cv, null, null); }
        Uri u = muxing ? uri : null;
        if (!muxing && uri != null) { try { ctx.getContentResolver().delete(uri, null, null); } catch (Exception ignored) { } }
        muxing = false; eosSent = false;
        startMeter();
        return u;
    }

    @SuppressLint("MissingPermission")
    public void startMeter() {
        if (metering) return;
        metering = true;
        meterThread = new Thread(() -> {
            int min = AudioRecord.getMinBufferSize(48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            try { meterRec = new AudioRecord(MediaRecorder.AudioSource.CAMCORDER, 48000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 4096)); meterRec.startRecording(); }
            catch (Exception e) { metering = false; return; }
            byte[] b = new byte[3840];
            while (metering) { int n = meterRec.read(b, 0, b.length); if (n > 0) meter(b, n); }
            try { meterRec.stop(); meterRec.release(); } catch (Exception ignored) { }
        }, "cam-meter");
        meterThread.start();
    }
    public void stopMeter() {
        metering = false;
        try { if (meterThread != null) meterThread.join(500); } catch (Exception ignored) { }
    }
    public boolean recording() { return running; }

    public static boolean supports(String mime, int w, int h) {
        try {
            MediaCodec c = MediaCodec.createEncoderByType(mime);
            MediaCodecInfo.VideoCapabilities v = c.getCodecInfo().getCapabilitiesForType(mime).getVideoCapabilities();
            boolean ok = v.isSizeSupported(w, h);
            c.release();
            return ok;
        } catch (Exception e) { return false; }
    }
}
