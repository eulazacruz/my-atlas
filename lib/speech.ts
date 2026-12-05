'use client';
/* Fala → texto: SpeechRecognizer do Android (no app) ou Web Speech API (navegador, quando existir). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AtlasNative, isNative } from './native';

type WebRec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: () => void };

export function useListen(lang = 'pt-BR') {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const [supported, setSupported] = useState<boolean | null>(null);
  const web = useRef<WebRec | null>(null);
  const subs = useRef<{ remove: () => void }[]>([]);
  const on = useRef(false);

  useEffect(() => {
    if (isNative()) AtlasNative.speechAvailable().then((r) => setSupported(r.available)).catch(() => setSupported(false));
    else setSupported(typeof window !== 'undefined' && !!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition));
    return () => { subs.current.forEach((s) => s.remove()); try { web.current?.stop(); } catch { /* noop */ } if (on.current && isNative()) AtlasNative.listenStop().catch(() => {}); };
  }, []);

  const start = useCallback(async () => {
    setError(''); setText('');
    if (isNative()) {
      subs.current.forEach((s) => s.remove()); subs.current = [];
      subs.current.push(await AtlasNative.addListener('speech', (e) => setText(e.text)));
      subs.current.push(await AtlasNative.addListener('speechLevel', (e) => setLevel(Math.max(0, Math.min(1, (e.rms + 2) / 12)))));
      subs.current.push(await AtlasNative.addListener('speechEnd', (e) => { if (e.text) setText(e.text); if (e.error && e.error > 0 && on.current) setError('O reconhecimento de voz parou. Toque para tentar de novo.'); on.current = false; setListening(false); }));
      try { await AtlasNative.listenStart({ lang }); on.current = true; setListening(true); }
      catch { setError('Permita o microfone e toque de novo.'); }
      return;
    }
    const W = window as unknown as Record<string, new () => WebRec>;
    const C = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!C) { setError('Seu navegador não reconhece voz. No app Android funciona.'); return; }
    const r = new C(); r.lang = lang; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + ' '; setText(t.trim()); };
    r.onend = () => { if (on.current) { try { r.start(); } catch { /* noop */ } } else setListening(false); };
    r.onerror = () => { /* tratado no onend */ };
    web.current = r; on.current = true; r.start(); setListening(true);
  }, [lang]);

  const stop = useCallback(async () => {
    on.current = false;
    setListening(false); setLevel(0);
    if (isNative()) { try { const r = await AtlasNative.listenStop(); if (r?.text) setText(r.text); return r?.text ?? ''; } catch { return ''; } }
    try { web.current?.stop(); } catch { /* noop */ }
    return '';
  }, []);

  return { listening, text, setText, level, error, supported, start, stop };
}

/* ───── análise de fala ───── */
export const FILLERS = ['né', 'tipo', 'então', 'aí', 'basicamente', 'entendeu', 'sabe', 'tá', 'assim', 'meio que', 'na verdade', 'tipo assim', 'é…', 'hã', 'hum', 'éé'];
export function speechStats(text: string, seconds: number) {
  const clean = text.toLowerCase().normalize('NFC');
  const words = clean.split(/\s+/).filter(Boolean);
  const wpm = seconds > 3 ? Math.round(words.length / (seconds / 60)) : 0;
  const fillers: Record<string, number> = {};
  for (const f of FILLERS) {
    const re = new RegExp(`(^|[^\\p{L}])${f.replace(/[.*+?^${}()|[\]\\…]/g, '\\$&')}(?=$|[^\\p{L}])`, 'gu');
    const n = (clean.match(re) ?? []).length;
    if (n) fillers[f] = n;
  }
  const fillerCount = Object.values(fillers).reduce((a, b) => a + b, 0);
  const freq: Record<string, number> = {};
  words.filter((w) => w.length > 4).forEach((w) => { freq[w] = (freq[w] ?? 0) + 1; });
  const repeated = Object.entries(freq).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { words: words.length, wpm, fillers, fillerCount, fillerRate: words.length ? fillerCount / words.length : 0, repeated };
}
