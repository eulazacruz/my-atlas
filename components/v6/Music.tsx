'use client';
/* Mini player universal: mostra e controla o que estiver tocando em qualquer app (Spotify, YouTube, YouTube Music, Deezer…). */
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Pause, Play, SkipBack, SkipForward, Volume1, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUI } from '@/components/providers/UIProvider';
import { AtlasNative, haptic, isNative, type MediaInfo } from '@/lib/native';
import { useSwipeDown } from '@/lib/swipe';
import { cn } from '@/lib/utils';

export const MUSIC_APPS: { pkg: string; name: string; color: string; web: string }[] = [
  { pkg: 'com.spotify.music', name: 'Spotify', color: '#1DB954', web: 'https://open.spotify.com' },
  { pkg: 'com.google.android.apps.youtube.music', name: 'YT Music', color: '#FF0033', web: 'https://music.youtube.com' },
  { pkg: 'com.google.android.youtube', name: 'YouTube', color: '#FF0000', web: 'https://m.youtube.com' },
  { pkg: 'deezer.android.app', name: 'Deezer', color: '#A238FF', web: 'https://www.deezer.com' },
  { pkg: 'com.apple.android.music', name: 'Apple Music', color: '#FA2D48', web: 'https://music.apple.com' },
  { pkg: 'com.amazon.mp3', name: 'Amazon Music', color: '#25D1DA', web: 'https://music.amazon.com.br' },
  { pkg: 'com.soundcloud.android', name: 'SoundCloud', color: '#FF5500', web: 'https://soundcloud.com' },
  { pkg: 'com.studiosol.palcomp3', name: 'Palco MP3', color: '#00A859', web: 'https://www.palcomp3.com.br' },
  { pkg: 'com.aspiro.tidal', name: 'Tidal', color: '#111111', web: 'https://listen.tidal.com' },
];
const appColor = (pkg?: string) => MUSIC_APPS.find((a) => a.pkg === pkg)?.color ?? '#10B981';

/* ───── estado compartilhado (um ouvinte só para o app inteiro) ───── */
let shared: MediaInfo = { granted: false };
const subs = new Set<(m: MediaInfo) => void>();
let started = false;
/* capa do Spotify pelo link público da faixa (oEmbed), sem login */
const arts = new Map<string, string>();
function withArt(m: MediaInfo): MediaInfo {
  const id = m.trackId?.startsWith('spotify:track:') ? m.trackId.split(':')[2] : null;
  if (!id) return m;
  const got = arts.get(id);
  if (got) return { ...m, art: got || undefined };
  arts.set(id, '');
  AtlasNative.httpText({ url: `https://open.spotify.com/oembed?url=https://open.spotify.com/track/${id}` })
    .then((r) => { const u = JSON.parse(r.text)?.thumbnail_url; if (u) { arts.set(id, u); set(shared); } })
    .catch(() => {});
  return m;
}
function set(m: MediaInfo) { shared = withArt(m); subs.forEach((f) => f(shared)); }
function startMedia() {
  if (started || !isNative()) return;
  started = true;
  AtlasNative.addListener('media', (m) => set(m)).catch(() => {});
  const poll = () => AtlasNative.mediaState().then((m) => set(m)).catch(() => {});
  poll();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && poll());
}
export function useMedia() {
  const [m, setM] = useState<MediaInfo>(shared);
  useEffect(() => { startMedia(); subs.add(setM); return () => { subs.delete(setM); }; }, []);
  // posição andando entre os eventos
  const [, tick] = useState(0);
  useEffect(() => { if (!m.playing) return; const t = window.setInterval(() => tick((x) => x + 1), 500); return () => window.clearInterval(t); }, [m.playing]);
  const pos = m.position != null ? Math.min(m.duration || Infinity, m.position + (m.playing && m.at ? (Date.now() - m.at) * (m.speed || 1) : 0)) : 0;
  const ctl = useCallback((action: 'toggle' | 'next' | 'prev' | 'seek', p?: number) => {
    haptic('light');
    if (action === 'toggle') { shared = { ...shared, playing: !shared.playing, position: pos, at: Date.now() }; subs.forEach((f) => f(shared)); }
    if (isNative()) AtlasNative.mediaControl({ action, pos: p }).then(() => window.setTimeout(() => AtlasNative.mediaState().then((x) => { shared = x; subs.forEach((f) => f(x)); }), 400)).catch(() => {});
  }, [pos]);
  return { m, pos, ctl };
}
const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Cor dominante da capa para o fundo do player. */
function useArtColor(art?: string, fallback = '#10B981') {
  const [c, setC] = useState(fallback);
  useEffect(() => {
    if (!art) { setC(fallback); return; }
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 24;
      const g = cv.getContext('2d')!; g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx - mn < 25 || mx < 40) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
      setC(n ? `rgb(${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)})` : fallback);
    };
    img.src = art;
  }, [art, fallback]);
  return c;
}

/* ───── mini player flutuante ───── */
export function MiniPlayer() {
  const { m, pos, ctl } = useMedia();
  const { view, navigate } = useUI();
  const show = isNative() && m.active && (m.playing || (!!m.title && pos > 0));
  const name = m.title || (m.app ? `Tocando no ${m.app}` : 'Tocando agora');
  const [hidden, setHidden] = useState(false);
  const swipe = useSwipeDown(() => setHidden(true), { threshold: 40, elastic: 1 });
  const last = useRef('');
  useEffect(() => { const k = m.title || (m.playing ? 'playing' : ''); if (k && k !== last.current) { last.current = k; setHidden(false); } }, [m.title, m.playing]);
  const col = appColor(m.package);
  const tint = useArtColor(m.art, col);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {show && !hidden && view !== 'tool' && (
        <motion.div key="mini" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed bottom-[calc(96px+env(safe-area-inset-bottom))] left-4 right-[84px] z-30 wide:bottom-[calc(20px+env(safe-area-inset-bottom))] wide:left-auto wide:right-[96px] wide:w-[250px]">
        <div ref={swipe.ref} {...swipe.handlers} className="overflow-hidden rounded-[20px] shadow-[0_10px_30px_-8px_rgba(0,0,0,.6)]"
          style={{ background: `linear-gradient(120deg, ${tint}, color-mix(in srgb, ${tint} 45%, #000))` }}>
          <div className="flex items-center gap-2.5 p-1.5 pr-2 text-white">
            <button onClick={() => navigate('tool', 'musica')} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
              <Art src={m.art} className="h-11 w-11 rounded-[13px]" spin={m.playing} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{name}</span><span className="block truncate text-[11.5px] opacity-75">{m.title ? (m.artist || m.app) : 'Toque para controlar'}</span></span>
            </button>
            <button onClick={() => ctl('toggle')} aria-label={m.playing ? 'Pausar' : 'Tocar'} className="grid h-10 w-10 place-items-center rounded-full bg-white/20">{m.playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}</button>
            <button onClick={() => ctl('next')} aria-label="Próxima" className="grid h-10 w-8 place-items-center"><SkipForward size={19} fill="currentColor" /></button>
          </div>
          {!!m.duration && <div className="h-[3px] bg-white/20"><div className="h-full origin-left bg-white/90 transition-transform duration-500 ease-linear" style={{ transform: `scaleX(${Math.min(1, Math.max(0, pos / m.duration))})` }} /></div>}
        </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Art({ src, className, spin }: { src?: string; className?: string; spin?: boolean }) {
  return src ? <img src={src} alt="" className={cn('shrink-0 object-cover shadow-md', className)} />
    : <span className={cn('grid shrink-0 place-items-center bg-white/15 text-[20px]', className)}><span className={spin ? 'spin-slow' : undefined}>🎵</span></span>;
}

/* ───── player completo ───── */
export function MusicTool() {
  const { m, pos, ctl } = useMedia();
  const [apps, setApps] = useState<string[]>([]);
  const [vol, setVol] = useState<{ value: number; max: number } | null>(null);
  const [seek, setSeek] = useState<number | null>(null);
  const col = appColor(m.package);
  const tint = useArtColor(m.art, col);
  useEffect(() => {
    if (!isNative()) return;
    AtlasNative.installedApps({ packages: MUSIC_APPS.map((a) => a.pkg) }).then((r) => setApps(r.packages)).catch(() => {});
    AtlasNative.musicVolume().then(setVol).catch(() => {});
  }, []);
  const open = (pkg: string, web: string) => { if (isNative()) AtlasNative.openApp({ package: pkg }).then((r) => { if (!r.ok) window.open(web, '_blank'); }); else window.open(web, '_blank'); };
  const list = useMemo(() => (isNative() ? MUSIC_APPS.filter((a) => apps.includes(a.pkg)) : MUSIC_APPS.slice(0, 4)), [apps]);

  if (!isNative()) {
    return (
      <div className="glass p-6 text-center">
        <p className="text-[46px]">🎧</p>
        <p className="mt-1 text-[18px] font-bold">O mini player funciona no app Android</p>
        <p className="mx-auto mt-1 max-w-[300px] text-[13.5px] muted">Lá ele mostra e controla o que estiver tocando em qualquer app. Aqui você pode abrir seu serviço de música:</p>
        <div className="mt-4 grid grid-cols-2 gap-2">{list.map((a) => <button key={a.pkg} onClick={() => open(a.pkg, a.web)} className="glass-thin flex h-12 items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />{a.name}</button>)}</div>
      </div>
    );
  }
  const shown = seek ?? pos;
  return (
    <div className="pb-4">
      <div className="relative -mx-4 overflow-hidden rounded-b-[36px] px-6 pb-7 pt-4 text-white" style={{ background: `linear-gradient(180deg, ${tint}, color-mix(in srgb, ${tint} 35%, #000))` }}>
        {m.art && <img src={m.art} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover opacity-30 blur-3xl" />}
        <div className="relative">
          {m.active && (m.title || m.playing) ? (
            <>
              <motion.div key={m.title} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: m.playing ? 1 : 0.92, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 20 }} className="mx-auto aspect-square w-full max-w-[300px]">
                {m.art ? <img src={m.art} alt="" className="h-full w-full rounded-[28px] object-cover shadow-[0_24px_60px_-12px_rgba(0,0,0,.6)]" /> : <div className="grid h-full w-full place-items-center rounded-[28px] bg-white/10 text-[80px]">🎵</div>}
              </motion.div>
              <div className="mt-6 flex items-end justify-between gap-3">
                <div className="min-w-0"><p className="truncate text-[22px] font-bold tracking-tight">{m.title || (m.app ? `Tocando no ${m.app}` : 'Tocando agora')}</p><p className="truncate text-[15px] opacity-75">{m.artist}{m.album ? ` · ${m.album}` : ''}</p></div>
                {m.package && m.app && <button onClick={() => open(m.package!, '')} className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold">{m.app}<ExternalLink size={12} /></button>}
              </div>
              {!!m.duration && (
                <div className="mt-4">
                  <input type="range" min={0} max={m.duration} value={shown} disabled={!m.canSeek} onChange={(e) => setSeek(Number(e.target.value))} onPointerUp={() => { if (seek != null) { ctl('seek', seek); window.setTimeout(() => setSeek(null), 600); } }} className="w-full accent-white" />
                  <div className="flex justify-between text-[11.5px] tabular-nums opacity-70"><span>{fmt(shown)}</span><span>-{fmt(m.duration - shown)}</span></div>
                </div>
              )}
            </>
          ) : (
            <div className="py-10 text-center">
              <motion.p animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }} className="text-[64px]">🎧</motion.p>
              <p className="mt-2 text-[18px] font-bold">Nada tocando agora</p>
              <p className="mx-auto mt-1 max-w-[280px] text-[13.5px] opacity-75">Dê play no Spotify, YouTube ou qualquer app e controle tudo por aqui.</p>
            </div>
          )}
          <div className="mt-4 flex items-center justify-center gap-6">
            <motion.button whileTap={{ scale: 0.85 }} onClick={() => ctl('prev')} aria-label="Anterior" className="grid h-14 w-14 place-items-center"><SkipBack size={30} fill="currentColor" /></motion.button>
            <motion.button whileTap={{ scale: 0.88 }} onClick={() => ctl('toggle')} aria-label={m.playing ? 'Pausar' : 'Tocar'} className="grid h-20 w-20 place-items-center rounded-full bg-white text-black shadow-xl">{m.playing ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" className="ml-1" />}</motion.button>
            <motion.button whileTap={{ scale: 0.85 }} onClick={() => ctl('next')} aria-label="Próxima" className="grid h-14 w-14 place-items-center"><SkipForward size={30} fill="currentColor" /></motion.button>
          </div>
          {vol && (
            <div className="mt-5 flex items-center gap-3">
              <Volume1 size={18} className="opacity-70" />
              <input type="range" min={0} max={vol.max} value={vol.value} onChange={(e) => { const v = Number(e.target.value); setVol({ ...vol, value: v }); AtlasNative.musicVolume({ value: v }).catch(() => {}); }} className="flex-1 accent-white" />
              <Volume2 size={18} className="opacity-70" />
            </div>
          )}
        </div>
      </div>

      {!m.title && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass mt-4 p-4">
          <p className="text-[15px] font-semibold">Quer ver o nome e a capa da música?</p>
          <p className="mt-1 text-[13px] muted">Os botões já controlam qualquer app (Spotify, YouTube, Deezer…). No <b>Spotify</b>, abra Configurações › Dispositivos e ligue <b>“Transmissão do status do dispositivo”</b> — aí aparecem nome, artista e capa aqui. Os outros apps não compartilham essa informação sem uma permissão que o Android bloqueia em apps fora da Play Store.</p>
        </motion.div>
      )}

      {list.length > 0 && (
        <div className="mt-5">
          <p className="label mb-2.5 px-1">Abrir</p>
          <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4">
            {list.map((a) => (
              <motion.button key={a.pkg} whileTap={{ scale: 0.93 }} onClick={() => open(a.pkg, a.web)} className={cn('glass flex shrink-0 items-center gap-2 rounded-full py-2.5 pl-2.5 pr-4 text-[13.5px] font-semibold', m.package === a.pkg && 'ring-2')} style={{ ['--tw-ring-color' as string]: a.color }}>
                <span className="grid h-7 w-7 place-items-center rounded-full text-[13px] font-black text-white" style={{ background: a.color }}>{a.name[0]}</span>{a.name}
              </motion.button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
