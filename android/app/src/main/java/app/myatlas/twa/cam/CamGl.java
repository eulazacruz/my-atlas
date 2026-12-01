package app.myatlas.twa.cam;

import android.graphics.SurfaceTexture;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.view.Surface;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/** OpenGL da câmera: desenha o quadro da câmera com LUT 3D e ferramentas (peaking, zebra, false color) na tela e no gravador. */
public class CamGl {
    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY;
    private EGLContext ctx = EGL14.EGL_NO_CONTEXT;
    private EGLConfig cfg;
    private int prog, oesTex, lutTex;
    private int aPos, aUv, uTexM, uScale, uRot, uMirror, uLut, uLutSize, uLutOn, uPeak, uZebra, uFalse, uTexel, uTex;
    private float lutSize = 0;
    private final FloatBuffer quad;

    private static final String VS =
        "attribute vec2 aPos; attribute vec2 aUv; uniform mat4 uTexM; uniform vec2 uScale; uniform float uRot; uniform float uMirror; varying vec2 vUv;\n" +
        "void main(){ gl_Position = vec4(aPos,0.0,1.0); vec2 c = (aUv-0.5)*uScale; if(uMirror>0.5) c.x=-c.x;\n" +
        " float s=sin(uRot), k=cos(uRot); c = vec2(k*c.x - s*c.y, s*c.x + k*c.y); vUv = (uTexM*vec4(c+0.5,0.0,1.0)).xy; }";
    private static final String FS =
        "#extension GL_OES_EGL_image_external : require\nprecision mediump float;\n" +
        "uniform samplerExternalOES uTex; uniform sampler2D uLut; uniform float uLutSize; uniform float uLutOn;\n" +
        "uniform float uPeak; uniform float uZebra; uniform float uFalse; uniform vec2 uTexel; varying vec2 vUv;\n" +
        "vec3 lut(vec3 c){ float n=uLutSize; c=clamp(c,0.0,1.0); float b=c.b*(n-1.0); float b0=floor(b); float b1=min(b0+1.0,n-1.0); float f=b-b0;\n" +
        " float u=(c.r*(n-1.0)+0.5)/(n*n); float v=(c.g*(n-1.0)+0.5)/n;\n" +
        " return mix(texture2D(uLut,vec2(u+b0/n,v)).rgb, texture2D(uLut,vec2(u+b1/n,v)).rgb, f); }\n" +
        "float Y(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }\n" +
        "void main(){ vec3 c = texture2D(uTex, vUv).rgb; if(uLutOn>0.5) c = lut(c);\n" +
        " float y = Y(c);\n" +
        " if(uFalse>0.5){ vec3 f = vec3(y);\n" +
        "  if(y<0.025) f=vec3(0.45,0.0,0.65); else if(y<0.1) f=vec3(0.0,0.25,0.95); else if(y<0.2) f=vec3(0.25,0.55,1.0);\n" +
        "  else if(y>0.38 && y<0.45) f=vec3(0.2,0.8,0.3); else if(y>0.52 && y<0.58) f=vec3(1.0,0.6,0.7);\n" +
        "  else if(y>0.97) f=vec3(1.0,0.0,0.0); else if(y>0.9) f=vec3(1.0,0.85,0.0); c=f; }\n" +
        " if(uZebra>0.0 && y>uZebra){ float s = mod(gl_FragCoord.x+gl_FragCoord.y, 16.0); if(s<5.0) c = vec3(0.0); }\n" +
        " if(uPeak>0.5){ float l=Y(texture2D(uTex,vUv-vec2(uTexel.x,0.0)).rgb), r=Y(texture2D(uTex,vUv+vec2(uTexel.x,0.0)).rgb);\n" +
        "  float t=Y(texture2D(uTex,vUv-vec2(0.0,uTexel.y)).rgb), d=Y(texture2D(uTex,vUv+vec2(0.0,uTexel.y)).rgb);\n" +
        "  float g = abs(l-r)+abs(t-d); if(g>0.22) c = mix(c, vec3(0.1,1.0,0.35), 0.85); }\n" +
        " gl_FragColor = vec4(c,1.0); }";

    public CamGl() {
        float[] v = { -1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1 };
        quad = ByteBuffer.allocateDirect(v.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        quad.put(v).position(0);
    }

    public void init() {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] ver = new int[2];
        EGL14.eglInitialize(dpy, ver, 0, ver, 1);
        int[] attr = { EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, 0x3142 /* EGL_RECORDABLE_ANDROID */, 1, EGL14.EGL_NONE };
        EGLConfig[] cs = new EGLConfig[1];
        int[] n = new int[1];
        EGL14.eglChooseConfig(dpy, attr, 0, cs, 0, 1, n, 0);
        cfg = cs[0];
        ctx = EGL14.eglCreateContext(dpy, cfg, EGL14.EGL_NO_CONTEXT, new int[]{ EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE }, 0);
        // superfície mínima para criar texturas antes da tela existir
        EGLSurface pb = EGL14.eglCreatePbufferSurface(dpy, cfg, new int[]{ EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE }, 0);
        EGL14.eglMakeCurrent(dpy, pb, pb, ctx);
        prog = link(VS, FS);
        aPos = GLES20.glGetAttribLocation(prog, "aPos");
        aUv = GLES20.glGetAttribLocation(prog, "aUv");
        uTexM = GLES20.glGetUniformLocation(prog, "uTexM");
        uScale = GLES20.glGetUniformLocation(prog, "uScale");
        uRot = GLES20.glGetUniformLocation(prog, "uRot");
        uMirror = GLES20.glGetUniformLocation(prog, "uMirror");
        uLut = GLES20.glGetUniformLocation(prog, "uLut");
        uLutSize = GLES20.glGetUniformLocation(prog, "uLutSize");
        uLutOn = GLES20.glGetUniformLocation(prog, "uLutOn");
        uPeak = GLES20.glGetUniformLocation(prog, "uPeak");
        uZebra = GLES20.glGetUniformLocation(prog, "uZebra");
        uFalse = GLES20.glGetUniformLocation(prog, "uFalse");
        uTexel = GLES20.glGetUniformLocation(prog, "uTexel");
        uTex = GLES20.glGetUniformLocation(prog, "uTex");
        int[] t = new int[2];
        GLES20.glGenTextures(2, t, 0);
        oesTex = t[0]; lutTex = t[1];
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTex);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, lutTex);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
    }

    public int oes() { return oesTex; }

    public EGLSurface window(Surface s) { return EGL14.eglCreateWindowSurface(dpy, cfg, s, new int[]{ EGL14.EGL_NONE }, 0); }
    public void release(EGLSurface s) { if (s != null && s != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, s); }
    public void current(EGLSurface s) { EGL14.eglMakeCurrent(dpy, s, s, ctx); }
    public void swap(EGLSurface s, long ptsNs) { if (ptsNs > 0) EGLExt.eglPresentationTimeANDROID(dpy, s, ptsNs); EGL14.eglSwapBuffers(dpy, s); }

    /** Carrega um LUT .cube já convertido em bytes RGB (tamanho n): atlas n*n × n. */
    public void lut(byte[] rgb, int n) {
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, lutTex);
        ByteBuffer b = ByteBuffer.allocateDirect(rgb.length).order(ByteOrder.nativeOrder());
        b.put(rgb).position(0);
        GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1);
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGB, n * n, n, 0, GLES20.GL_RGB, GLES20.GL_UNSIGNED_BYTE, b);
        lutSize = n;
    }
    public boolean hasLut() { return lutSize > 0; }

    public static class Pass { public int x, y, w, h; public float[] texM; public float rotDeg, scaleX = 1, scaleY = 1; public boolean mirror, lut, peak, falseColor; public float zebra; public float texelX = 1f / 1920, texelY = 1f / 1080; }

    public void draw(Pass p) {
        GLES20.glViewport(p.x, p.y, p.w, p.h);
        GLES20.glUseProgram(prog);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTex);
        GLES20.glUniform1i(uTex, 0);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE1);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, lutTex);
        GLES20.glUniform1i(uLut, 1);
        GLES20.glUniform1f(uLutSize, Math.max(2f, lutSize));
        GLES20.glUniform1f(uLutOn, p.lut && lutSize > 0 ? 1f : 0f);
        GLES20.glUniform1f(uPeak, p.peak ? 1f : 0f);
        GLES20.glUniform1f(uZebra, p.zebra);
        GLES20.glUniform1f(uFalse, p.falseColor ? 1f : 0f);
        GLES20.glUniform2f(uTexel, p.texelX, p.texelY);
        GLES20.glUniformMatrix4fv(uTexM, 1, false, p.texM, 0);
        GLES20.glUniform2f(uScale, p.scaleX, p.scaleY);
        GLES20.glUniform1f(uRot, (float) Math.toRadians(p.rotDeg));
        GLES20.glUniform1f(uMirror, p.mirror ? 1f : 0f);
        quad.position(0);
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, quad);
        GLES20.glEnableVertexAttribArray(aPos);
        quad.position(2);
        GLES20.glVertexAttribPointer(aUv, 2, GLES20.GL_FLOAT, false, 16, quad);
        GLES20.glEnableVertexAttribArray(aUv);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
    }

    public void clear() { GLES20.glClearColor(0, 0, 0, 1); GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT); }

    public void destroy() {
        if (dpy != EGL14.EGL_NO_DISPLAY) {
            EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
            EGL14.eglDestroyContext(dpy, ctx);
            EGL14.eglTerminate(dpy);
        }
        dpy = EGL14.EGL_NO_DISPLAY;
    }

    private static int shader(int type, String src) {
        int s = GLES20.glCreateShader(type);
        GLES20.glShaderSource(s, src);
        GLES20.glCompileShader(s);
        int[] ok = new int[1];
        GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("shader: " + GLES20.glGetShaderInfoLog(s));
        return s;
    }
    private static int link(String vs, String fs) {
        int p = GLES20.glCreateProgram();
        GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs));
        GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs));
        GLES20.glLinkProgram(p);
        return p;
    }

    public static void updateTex(SurfaceTexture st, float[] m) { st.updateTexImage(); st.getTransformMatrix(m); }
}
