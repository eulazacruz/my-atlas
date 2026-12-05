'use client';
/* Atualização obrigatória: o app compara a própria versão com a publicada no site de download,
   baixa o APK por dentro do app e já abre o instalador do Android. */
import { AnimatePresence, motion } from 'framer-motion';
import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AtlasNative, isNative, openExternal } from '@/lib/native';
import { APK_URL, VERSION_CODE, VERSION_URL } from '@/lib/version';
import { AtlasGlyph } from './Intro';

interface Remote { code: number; min?: number; version: string; notes?: string[] | string; apk?: string }
type Step = 'idle' | 'down' | 'ready' | 'perm' | 'error';

export function UpdateGate() {
  const [r, setR] = useState<Remote | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [pct, setPct] = useState(0);
  const path = useRef<string | null>(null);
  useEffect(() => {
    if (!isNative()) return; // no navegador/iPhone a versão web já é sempre a mais nova
    const check = () => fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).then((j: Remote | null) => {
      if (j && typeof j.code === 'number' && j.code > VERSION_CODE) setR(j);
    }).catch(() => {});
    check();
    const on = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const install = async () => {
    if (!path.current) return;
    try {
      const res = await AtlasNative.installUpdate({ path: path.current });
      setStep(res.needsPermission ? 'perm' : 'ready');
    } catch { setStep('error'); }
  };
  // voltou das configurações depois de liberar a instalação → abre o instalador
  useEffect(() => {
    if (step !== 'perm') return;
    const on = () => { if (document.visibilityState === 'visible') window.setTimeout(install, 400); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    if (!r) return;
    const url = r.apk || APK_URL;
    setStep('down'); setPct(0);
    let sub: { remove: () => void } | null = null;
    try {
      sub = await AtlasNative.addListener('updateProgress', (e) => setPct(e.pct));
      const res = await AtlasNative.downloadUpdate({ url });
      path.current = res.path;
      setPct(100);
      await install();
    } catch {
      setStep('error');
    } finally { sub?.remove(); }
  };

  const notes = !r?.notes ? [] : Array.isArray(r.notes) ? r.notes : [r.notes];
  // Toda versão nova publicada é obrigatória (como combinado): sem botão de fechar.
  return (
    <AnimatePresence>
      {r && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-[var(--bg)] px-8 text-center">
          <AtlasGlyph size={88} />
          <h2 className="mt-8 text-[28px] font-bold tracking-tight">Nova versão disponível</h2>
          <p className="mt-2 text-[15px] muted">Vivalo {r.version} chegou. Seus dados ficam salvos.</p>
          {notes.length ? <ul className="mt-5 w-full max-w-sm space-y-1.5 rounded-[22px] bg-black/[0.04] p-4 text-left text-[14px] dark:bg-white/[0.06]">{notes.slice(0, 5).map((n) => <li key={n}>✨ {n}</li>)}</ul> : null}

          {step === 'idle' && (
            <button onClick={download} className="mt-7 flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-emerald-500 text-[16px] font-bold text-white"><Download size={18} /> Baixar e instalar</button>
          )}
          {step === 'down' && (
            <div className="mt-7 w-full max-w-sm">
              <div className="h-3 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <motion.div className="h-full rounded-full bg-emerald-500" animate={{ width: `${pct < 0 ? 50 : pct}%` }} transition={{ duration: 0.25 }} />
              </div>
              <p className="mt-2 text-[14px] font-semibold tabular-nums">{pct < 0 ? 'Baixando…' : `Baixando… ${pct}%`}</p>
            </div>
          )}
          {step === 'ready' && (
            <>
              <p className="mt-6 text-[14px] muted">Na janela do Android, toque em <b>“Atualizar”</b>.</p>
              <button onClick={install} className="mt-4 flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-emerald-500 text-[16px] font-bold text-white">Abrir instalador de novo</button>
            </>
          )}
          {step === 'perm' && (
            <>
              <p className="mt-6 max-w-sm text-[14px]">Só desta vez: ative <b>“Permitir desta fonte”</b> para o Vivalo e volte aqui — a instalação abre sozinha.</p>
              <button onClick={install} className="mt-4 flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-emerald-500 text-[16px] font-bold text-white">Já permiti, instalar</button>
            </>
          )}
          {step === 'error' && (
            <>
              <p className="mt-6 text-[14px] muted">Não deu para baixar por aqui. Tente de novo ou baixe pelo navegador.</p>
              <button onClick={download} className="mt-4 flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-emerald-500 text-[16px] font-bold text-white"><RefreshCw size={18} /> Tentar de novo</button>
              <button onClick={() => openExternal(r.apk || APK_URL)} className="mt-3 text-[14px] font-semibold muted underline">Baixar pelo navegador</button>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
