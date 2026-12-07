/* Terra Morta — sons: gravações (passos, portas, vidro, madeira, golpes — Kenney, CC0) e sintetizados (gemidos, tiros, fogo). */
import { ZED_URL } from './r3d/assets';
const SFX: Record<string, number> = { step_grass: 5, step_concrete: 5, step_wood: 5, step_carpet: 5, door: 2, doorClose: 3, glass: 3, wood: 3, bang: 4, hit: 4, shove: 3, hammer: 3, click: 1, reload: 4, bandage: 3, creak: 6, woodbreak: 3, step_gravel: 3, step_mud: 3, step_metal: 3, chop: 1, equip: 2, metal: 3, gun: 3, shotgun: 3, rifle: 3, groan: 8, zscream: 4, bite: 4, amb_wind: 1, amb_crows: 1, amb_dog: 1, alarm: 1 };
const CACHE = 'vivalo-zed-v3';
/* trilha: três faixas (calma, tensão, terror) que se cruzam conforme o perigo */
const TRACKS = ['calma', 'tensao', 'terror'] as const;
export type Mood = (typeof TRACKS)[number] | 'none';
class Music {
  el: Partial<Record<Mood, HTMLAudioElement>> = {}; vol: Record<string, number> = { calma: 0, tensao: 0, terror: 0 }; mood: Mood = 'none'; on = true; started = false; quietUntil = 0;
  async start() {
    if (this.started || typeof Audio === 'undefined') return; this.started = true;
    document.addEventListener('visibilitychange', this.onVis);
    for (const k of TRACKS) {
      try {
        const url = `${ZED_URL}music/${k}.mp3`; let src = url;
        try { const c = await caches.open(CACHE); let r = await c.match(url); if (!r) { const f = await fetch(url); if (f.ok) { await c.put(url, f.clone()); r = f; } } if (r?.ok) src = URL.createObjectURL(await r.blob()); } catch { /* usa a rede */ }
        const a = new Audio(src); a.loop = true; a.volume = 0; a.preload = 'auto'; this.el[k] = a;
      } catch { /* sem música */ }
    }
  }
  onVis = () => { if (document.hidden) for (const k of TRACKS) { const a = this.el[k]; if (a && !a.paused) a.pause(); } };
  set(m: Mood) { this.mood = m; }
  tick(dt: number) {
    const now = performance.now();
    for (const k of TRACKS) {
      const a = this.el[k]; if (!a) continue;
      // a calma toca em ondas: alguns minutos de música, depois silêncio só com o vento
      const want = !this.on ? 0 : this.mood === k ? (k === 'calma' ? (now < this.quietUntil ? 0 : 0.32) : k === 'tensao' ? 0.42 : 0.5) : 0;
      const cur = this.vol[k]; const nv = cur + Math.sign(want - cur) * Math.min(Math.abs(want - cur), dt * (want > cur ? 0.25 : 0.4));
      this.vol[k] = nv; a.volume = Math.max(0, Math.min(1, nv));
      if (nv > 0.001 && a.paused) void a.play().catch(() => {});
      if (nv <= 0.001 && !a.paused) { a.pause(); if (k !== 'calma') a.currentTime = 0; }
    }
    const c = this.el.calma; if (c && !c.paused && c.currentTime > 150 && now > this.quietUntil) { this.quietUntil = now + 90000 + Math.random() * 90000; }
  }
  stop() { document.removeEventListener('visibilitychange', this.onVis); for (const k of TRACKS) { const a = this.el[k]; if (a) { a.pause(); a.src = ''; } } this.el = {}; this.started = false; }
}

export class ZAudio {
  music = new Music();
  samples = new Map<string, AudioBuffer[]>();
  ctx: AudioContext | null = null; master: GainNode | null = null; noiseBuf: AudioBuffer | null = null; amb: AudioBufferSourceNode | null = null; on = true;
  init() {
    if (this.ctx) return;
    try {
      const C = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
      this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ambient(); void this.loadSamples(); try { this.music.on = localStorage.getItem('zed:music') !== '0'; } catch { /* */ } void this.music.start();
    } catch { this.ctx = null; }
  }
  async loadSamples() {
    const c = this.ctx; if (!c) return;
    void 0;
    await Promise.all(Object.entries(SFX).map(async ([k, n]) => { const list: AudioBuffer[] = []; for (let i = 0; i < n; i++) { try { const cache = await caches.open(CACHE).catch(() => null); const url = `${ZED_URL}sfx/${k}_${i}.mp3`; let r = await cache?.match(url); if (!r) { r = await fetch(url); if (r.ok) cache?.put(url, r.clone()); } if (r?.ok) list.push(await c.decodeAudioData(await r.arrayBuffer())); } catch { /* sem som */ } } if (list.length) this.samples.set(k, list); }));
    this.ambience();
  }
  ambTimer: ReturnType<typeof setTimeout> | null = null; wind: AudioBufferSourceNode | null = null;
  ambience() {
    const c = this.ctx; const w = this.samples.get('amb_wind')?.[0]; if (!c || !w) return;
    try { this.amb?.stop(); } catch { /* */ }
    const s = c.createBufferSource(); s.buffer = w; s.loop = true; const g = c.createGain(); g.gain.value = 0.22; s.connect(g); g.connect(this.master!); s.start(); this.wind = s;
    const tick = () => { if (!this.ctx) return; if (this.on) this.sample(Math.random() < 0.6 ? 'amb_crows' : 'amb_dog', 0.12 + Math.random() * 0.12); this.ambTimer = setTimeout(tick, 25000 + Math.random() * 50000); };
    this.ambTimer = setTimeout(tick, 15000);
  }
  sample(k: string, vol: number) {
    const list = this.samples.get(k); const c = this.ctx; if (!list?.length || !c) return false;
    const s = c.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)]; s.playbackRate.value = 0.92 + Math.random() * 0.16;
    const g = c.createGain(); g.gain.value = Math.min(1.2, vol); s.connect(g); g.connect(this.master!); s.start(); return true;
  }
  eng: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  /** ronco do motor: -1 desliga; senão segue a velocidade */
  setEngine(sp: number) {
    const c = this.ctx; if (!c) return;
    if (sp < 0) { if (this.eng) this.eng.g.gain.setTargetAtTime(0, c.currentTime, 0.2); return; }
    if (!this.eng) { const o = c.createOscillator(); o.type = 'sawtooth'; const o2 = c.createOscillator(); o2.type = 'square'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const g = c.createGain(); g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master!); o.start(); o2.start(); this.eng = { o, o2, g, f }; }
    const rpm = 38 + sp * 7; this.eng.o.frequency.setTargetAtTime(rpm, c.currentTime, 0.1); this.eng.o2.frequency.setTargetAtTime(rpm * 0.5, c.currentTime, 0.1); this.eng.f.frequency.setTargetAtTime(220 + sp * 60, c.currentTime, 0.1);
    this.eng.g.gain.setTargetAtTime(this.on ? 0.07 + sp * 0.008 : 0, c.currentTime, 0.15);
  }
  rainG: GainNode | null = null;
  setRain(v: number) {
    const c = this.ctx; if (!c || !this.noiseBuf) return;
    if (!this.rainG) { const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.4; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 6000; this.rainG = c.createGain(); this.rainG.gain.value = 0; src.connect(f); f.connect(f2); f2.connect(this.rainG); this.rainG.connect(this.master!); src.start(); }
    this.rainG.gain.setTargetAtTime(this.on ? v * 0.22 : 0, c.currentTime, 0.8);
  }
  stop() { try { this.eng?.o.stop(); this.eng?.o2.stop(); } catch { /* */ } this.music.stop(); if (this.ambTimer) clearTimeout(this.ambTimer); try { this.wind?.stop(); this.amb?.stop(); this.ctx?.close(); } catch { /* noop */ } this.ctx = null; }
  ambient() {
    const c = this.ctx!; const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = c.createGain(); g.gain.value = 0.05;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 0.03; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    src.connect(f); f.connect(g); g.connect(this.master!); src.start(); this.amb = src;
  }
  private noise(dur: number, freq: number, type: BiquadFilterType, vol: number, q = 1, at = 0) {
    const c = this.ctx!; const t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master!); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, at = 0) {
    const c = this.ctx!; const t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master!); o.start(t); o.stop(t + dur + 0.05);
  }
  groan(vol: number) {
    const c = this.ctx!; const t = c.currentTime; const dur = 0.9 + Math.random() * 0.9;
    const o = c.createOscillator(); o.type = 'sawtooth'; const base = 70 + Math.random() * 50;
    o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * (0.75 + Math.random() * 0.2), t + dur);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420 + Math.random() * 300; f.Q.value = 3;
    const vib = c.createOscillator(); vib.frequency.value = 5 + Math.random() * 4; const vg = c.createGain(); vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22 * vol, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.master!); o.start(t); o.stop(t + dur + 0.05);
    this.noise(dur * 0.8, 900, 'bandpass', 0.05 * vol, 2);
  }
  play(k: string, vol: number) {
    if (!this.ctx || !this.on || vol < 0.02) return;
    if (this.sample(k, vol)) { if (k === 'hit') this.tone(120, 50, 0.12, 'sine', 0.3 * vol); return; }
    if (k.startsWith('step_')) return;
    switch (k) {
      case 'groan': return this.groan(vol);
      case 'gun': this.noise(0.25, 1800, 'lowpass', 0.9 * vol); this.tone(160, 40, 0.18, 'square', 0.35 * vol); return;
      case 'shotgun': this.noise(0.45, 1200, 'lowpass', 1 * vol); this.tone(110, 30, 0.3, 'square', 0.45 * vol); return;
      case 'rifle': this.noise(0.5, 2400, 'lowpass', 1 * vol); this.tone(200, 35, 0.35, 'sawtooth', 0.35 * vol); return;
      case 'click': this.tone(1800, 1200, 0.03, 'square', 0.15 * vol); return;
      case 'reload': this.tone(900, 600, 0.05, 'square', 0.12 * vol); this.tone(700, 400, 0.06, 'square', 0.12 * vol, 0.25); return;
      case 'swing': this.noise(0.18, 2200, 'highpass', 0.25 * vol); return;
      case 'shove': this.noise(0.12, 600, 'lowpass', 0.3 * vol); return;
      case 'hit': this.tone(140, 50, 0.14, 'sine', 0.6 * vol); this.noise(0.1, 900, 'lowpass', 0.4 * vol); return;
      case 'die': this.tone(90, 40, 0.5, 'sawtooth', 0.15 * vol); this.noise(0.3, 400, 'lowpass', 0.3 * vol); return;
      case 'hurt': this.noise(0.15, 1400, 'bandpass', 0.4 * vol, 2); this.tone(320, 180, 0.2, 'triangle', 0.25 * vol); return;
      case 'glass': for (let k2 = 0; k2 < 6; k2++) this.tone(2500 + Math.random() * 3000, 1500, 0.08 + Math.random() * 0.15, 'triangle', 0.12 * vol, k2 * 0.03); this.noise(0.3, 5000, 'highpass', 0.35 * vol); return;
      case 'door': this.tone(220, 160, 0.35, 'triangle', 0.08 * vol); this.noise(0.12, 500, 'lowpass', 0.2 * vol); return;
      case 'doorClose': this.tone(120, 60, 0.12, 'sine', 0.4 * vol); this.noise(0.1, 400, 'lowpass', 0.4 * vol); return;
      case 'bang': this.tone(90, 50, 0.18, 'sine', 0.55 * vol); this.noise(0.15, 300, 'lowpass', 0.5 * vol); return;
      case 'woodbreak': case 'wood': this.noise(0.35, 700, 'lowpass', 0.6 * vol); this.tone(160, 60, 0.25, 'triangle', 0.3 * vol); return;
      case 'hammer': for (let k2 = 0; k2 < 3; k2++) this.tone(800, 300, 0.05, 'square', 0.18 * vol, k2 * 0.35); return;
      case 'fire': this.noise(1.2, 1600, 'bandpass', 0.25 * vol, 0.7); return;
      case 'eat': for (let k2 = 0; k2 < 3; k2++) this.noise(0.06, 1200, 'bandpass', 0.15 * vol, 3, k2 * 0.18); return;
      case 'drink': for (let k2 = 0; k2 < 3; k2++) this.tone(400 + k2 * 60, 250, 0.08, 'sine', 0.15 * vol, k2 * 0.2); return;
      case 'bandage': this.noise(0.4, 3000, 'highpass', 0.12 * vol); return;
      case 'engine_start': this.tone(60, 120, 0.6, 'sawtooth', 0.25 * vol); this.noise(0.5, 400, 'lowpass', 0.3 * vol); return;
      case 'thunder': this.noise(3.2, 160, 'lowpass', 0.9 * vol, 0.8, 0.4 + Math.random() * 1.2); this.noise(1.2, 900, 'lowpass', 0.35 * vol, 0.7, 0.3); return;
    }
  }
}
