'use client';
/* Pausa com Deus: popup bíblico em tela cheia nos dois horários do dia (Fase 1 no app; no Android usa a tela nativa). */
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { Button, Chip, Glass, Section, Switch } from '@/components/ui/primitives';
import { AtlasNative, ensureNotificationPermission, haptic, isNative, permissionState } from '@/lib/native';
import {
  addPausaLog, dueSlot, getPausaConfig, getVerseNotifCfg, setVerseNotifCfg, getPausaLog, logPausaFailure, PAUSA_EVENT, pausaStreak, setPausaConfig, verseFor,
  type DayVerse, type PausaConfig, type PausaLog, type VerseNotifCfg,
} from '@/lib/pausa';
import { BIBLE_ATTRIBUTION } from '@/lib/bible';
import { addDays, cn, fmtDay, uid, ymd } from '@/lib/utils';

const TEST_EVENT = 'vivalo:pausa-test';
const K_PUSHED = 'vivalo:pausa-pushed';
const slotLabel = (s: number, cfg: PausaConfig) => (s === 9 ? 'Teste' : `${s === 0 ? '1ª' : '2ª'} pausa · ${cfg.times[s]}`);

/* Envia ao Android a configuração e os versículos dos próximos 60 dias (funciona offline). */
async function pushNative(force = false) {
  if (!isNative()) return;
  const cfg = getPausaConfig();
  const key = `${ymd()}|${JSON.stringify(cfg)}`;
  try { if (!force && localStorage.getItem(K_PUSHED) === key) return; } catch { /* noop */ }
  const verses: Record<string, { ref: string; text: string; refl: string }> = {};
  if (cfg.enabled) {
    for (let i = 0; i < 60; i++) {
      const date = ymd(addDays(new Date(), i));
      try { const v = await verseFor(date); verses[date] = { ref: v.ref, text: v.text, refl: v.reflection }; }
      catch (e) { logPausaFailure(`não carregou o versículo de ${date}: ${(e as Error).message}`); }
    }
  }
  try {
    await AtlasNative.pausaSet({ config: JSON.stringify({ ...cfg, verses }) });
    localStorage.setItem(K_PUSHED, key);
  } catch { /* app antigo sem o método */ }
}

/* ───── Popup do app (web e reserva do Android) ───── */
function PausaModal({ date, slot, onDone }: { date: string; slot: number; onDone: (v: DayVerse | null) => void }) {
  const cfg = getPausaConfig();
  const [v, setV] = useState<DayVerse | null>(null);
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [amen, setAmen] = useState(false);
  useEffect(() => {
    verseFor(date).then(setV).catch((e) => {
      // falha ao carregar: nunca prende — registra e libera
      logPausaFailure(`popup: ${(e as Error).message}`);
      addPausaLog({ date, slot, at: new Date().toISOString(), ref: '', status: 'liberada', reason: 'versículo não carregou' });
      onDone(null);
    });
    const t = setInterval(() => setNow(Date.now()), 250);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { clearInterval(t); document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const total = cfg.minSec * 1000;
  const el = v ? now - start : 0;
  const ok = !!v && el >= total;
  const finish = () => {
    if (!ok || !v) return;
    setAmen(true);
    haptic('success');
    setTimeout(() => onDone(v), 1600);
  };
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Pausa com Deus"
      className="fixed inset-0 z-[400] flex flex-col overflow-y-auto bg-gradient-to-b from-[#2a1f0e] to-[#0b0a08] px-7 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[calc(48px+env(safe-area-inset-top))] text-white">
      {amen ? (
        <div className="m-auto text-center">
          <motion.p initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="text-[64px]">🙏</motion.p>
          <p className="mt-3 text-[24px] font-bold">Amém! Leitura registrada</p>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
          <p className="text-center text-[46px]">🙏</p>
          <p className="mb-6 mt-2 text-center text-[12px] font-bold tracking-[0.18em] text-[#f5d9a8]/60">{slot === 9 ? 'TESTE · ' : ''}PAUSA COM DEUS</p>
          {v ? (
            <>
              <p className="text-center text-[24px] font-bold">{v.ref}</p>
              <p className="mt-5 font-serif text-[20px] leading-relaxed text-white/95">{v.text}</p>
              <p className="mt-5 rounded-2xl bg-white/[0.08] px-4 py-3 text-[15px] italic text-white/70">{v.reflection}</p>
            </>
          ) : <p className="text-center text-white/60">Carregando a Palavra…</p>}
          <div className="flex-1" />
          <div className="mt-8 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#f5d9a8] transition-[width] duration-200" style={{ width: `${Math.min(100, (el / total) * 100)}%` }} /></div>
          <p className="mt-2 text-center text-[13px] text-white/60">{ok ? 'Pronto. Quando terminar, confirme abaixo.' : `Leia com calma · ${Math.max(0, Math.ceil((total - el) / 1000))} s`}</p>
          <button disabled={!ok} onClick={finish} className={cn('mt-4 h-14 w-full rounded-full text-[17px] font-bold transition-colors', ok ? 'bg-[#f5d9a8] text-[#1b1408]' : 'bg-white/15 text-white/40')}>Li a passagem</button>
        </div>
      )}
    </motion.div>
  );
}

/* ───── Anfitrião global: decide quando a pausa aparece ───── */
export function PausaHost() {
  const { me, rows, save } = useAtlas();
  const [open, setOpen] = useState<{ date: string; slot: number } | null>(null);
  const busy = useRef(false);
  const ctx = useRef({ me, rows, save });
  ctx.current = { me, rows, save };

  /* Conta na rotina de fé: marca "Oração / devocional" do dia da leitura. */
  const markDevotional = useCallback((date: string) => {
    const { me: m, rows: r, save: sv } = ctx.current;
    if (!m) return;
    const h = r('habit_logs').find((x) => x.profileId === m.id && x.logDate === date);
    if (h?.devotional) return;
    sv('habit_logs', { ...(h ?? { id: uid(), profileId: m.id, logDate: date, workout: false, cleanDiet: false, reading: false, waterMl: 0 }), devotional: true, updatedAt: new Date().toISOString() });
  }, []);

  /* Traz para o histórico o que foi feito na tela nativa. */
  const syncNative = useCallback(async () => {
    if (!isNative()) return;
    try {
      const st = await AtlasNative.pausaState();
      const list = JSON.parse(st.log || '[]') as PausaLog[];
      for (const e of [...list].reverse()) if (addPausaLog(e) && e.status === 'lida' && e.slot !== 9) markDevotional(e.date);
    } catch { /* versão antiga */ }
  }, [markDevotional]);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await syncNative();
      await pushNative();
      const cfg = getPausaConfig();
      const s = dueSlot(cfg, getPausaLog());
      if (s == null || open) return;
      const date = ymd();
      if (isNative()) {
        try { await AtlasNative.pausaOpen({ date, slot: s }); return; } catch { /* sem tela nativa: usa o popup do app */ }
      }
      setOpen({ date, slot: s });
    } finally { busy.current = false; }
  }, [open, syncNative]);

  useEffect(() => {
    const first = setTimeout(check, 2500);
    const iv = setInterval(check, 30_000);
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    const cfgChanged = () => { pushNative(); };
    const test = async () => {
      if (isNative()) {
        await pushNative(true);
        try { await AtlasNative.pausaOpen({ date: ymd(), slot: 9 }); return; } catch { /* usa o popup */ }
      }
      setOpen({ date: ymd(), slot: 9 });
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener(PAUSA_EVENT, cfgChanged);
    window.addEventListener(TEST_EVENT, test);
    return () => { clearTimeout(first); clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener(PAUSA_EVENT, cfgChanged); window.removeEventListener(TEST_EVENT, test); };
  }, [check]);

  return (
    <AnimatePresence>
      {open && (
        <PausaModal key={`${open.date}-${open.slot}`} date={open.date} slot={open.slot} onDone={(v) => {
          if (v) {
            addPausaLog({ date: open.date, slot: open.slot, at: new Date().toISOString(), ref: v.ref, status: 'lida' });
            if (open.slot !== 9) markDevotional(open.date);
          }
          setOpen(null);
        }} />
      )}
    </AnimatePresence>
  );
}

/* ───── Configurações e histórico (aba Fé) ───── */
type Perms = { notif: boolean; exact: boolean; fullScreen: boolean; overlay: boolean };

export function PausaTool() {
  const [cfg, setCfg] = useState<PausaConfig>(getPausaConfig);
  const [log, setLog] = useState<PausaLog[]>([]);
  const [today, setToday] = useState<DayVerse | null>(null);
  const [perms, setPerms] = useState<Perms | null>(null);
  const [explain, setExplain] = useState(false);
  const [vn, setVn] = useState<VerseNotifCfg>(getVerseNotifCfg);
  const updVn = (c: VerseNotifCfg) => { setVn(c); setVerseNotifCfg(c); };
  const native = isNative();

  const refresh = useCallback(async () => {
    setLog(getPausaLog());
    if (!native) return;
    try {
      const [st, ps] = await Promise.all([AtlasNative.pausaState(), permissionState()]);
      setPerms({ notif: ps.notif === 'granted', exact: st.exact, fullScreen: st.fullScreen, overlay: st.overlay });
    } catch { setPerms(null); }
  }, [native]);

  useEffect(() => {
    refresh();
    verseFor(ymd()).then(setToday).catch(() => setToday(null));
    const vis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener(PAUSA_EVENT, refresh);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener(PAUSA_EVENT, refresh); };
  }, [refresh]);

  const update = (c: PausaConfig) => { setCfg(c); setPausaConfig(c); };
  const toggle = async (on: boolean) => {
    update({ ...cfg, enabled: on });
    if (on && native) {
      await ensureNotificationPermission();
      await refresh();
      setExplain(true);
    }
  };

  const total = perms ? perms.overlay && perms.notif : false;
  const streak = pausaStreak(log);
  const reads = log.filter((x) => x.status === 'lida' && x.slot !== 9).length;

  return (
    <>
      <Glass className="p-5">
        <p className="text-[12px] font-bold uppercase tracking-wider muted">Versículo de hoje</p>
        {today ? (
          <>
            <p className="mt-2 text-[17px] font-bold">{today.ref}</p>
            <p className="mt-1.5 font-serif text-[16px] leading-relaxed">{today.text}</p>
            <p className="mt-2 text-[13.5px] italic muted">{today.reflection}</p>
          </>
        ) : <p className="mt-2 text-[14px] muted">Carregando…</p>}
      </Glass>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Glass className="p-4 text-center"><p className="text-[28px] font-bold">🔥 {streak}</p><p className="text-[12.5px] muted">{streak === 1 ? 'dia seguido' : 'dias seguidos'}</p></Glass>
        <Glass className="p-4 text-center"><p className="text-[28px] font-bold">📖 {reads}</p><p className="text-[12.5px] muted">leituras feitas</p></Glass>
      </div>

      <Section title="Configuração" className="mt-6">
        <Glass className="p-5">
          <p className="text-[14.5px] leading-snug">Duas vezes por dia o Vivalo abre um versículo em tela cheia. Ele só some depois que você lê com calma e toca em <b>Li a passagem</b>. A leitura conta na sua rotina de fé.</p>
          <div className="mt-4 flex items-center justify-between"><span className="text-[15px] font-semibold">Ativar Pausa com Deus</span><Switch checked={cfg.enabled} onChange={toggle} label="Ativar Pausa com Deus" /></div>
        </Glass>
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <Glass key={i} className="flex items-center gap-3 p-4">
              <span className="flex-1 text-[15px] font-semibold">{i === 0 ? '1º horário' : '2º horário'}</span>
              <input type="time" value={cfg.times[i]} onChange={(e) => { const t = [...cfg.times] as [string, string]; t[i] = e.target.value || t[i]; update({ ...cfg, times: t }); }} className="input !w-28 !py-2" />
            </Glass>
          ))}
          <Glass className="p-4">
            <p className="text-[15px] font-semibold">Tempo mínimo de leitura</p>
            <div className="mt-2.5 flex gap-2">{[15, 30, 60].map((s) => <Chip key={s} active={cfg.minSec === s} onClick={() => update({ ...cfg, minSec: s })}>{s} s</Chip>)}</div>
          </Glass>
          <Glass className="p-4">
            <p className="text-[15px] font-semibold">Tradução</p>
            <p className="mt-1 text-[13.5px] muted">Bíblia Livre (Almeida revisada, 2018), guardada no aparelho. Funciona sem internet.</p>
          </Glass>
        </div>
      </Section>

      <Section title="Versículos ao longo do dia">
        <Glass className="p-4">
          <p className="text-[14px] leading-snug">Além das pausas, versículos chegam na barra de notificações, sem abrir tela cheia. Cada um é diferente do versículo do dia.</p>
          <div className="mt-3 flex flex-wrap gap-2">{[0, 2, 4, 6, 8].map((n) => <Chip key={n} active={vn.perDay === n} onClick={() => updVn({ ...vn, perDay: n })}>{n === 0 ? 'Desligado' : `${n} por dia`}</Chip>)}</div>
          <div className="mt-3 flex items-center gap-2 text-[14px]">
            <span className="muted">Entre</span>
            <input type="time" value={vn.from} onChange={(e) => e.target.value && updVn({ ...vn, from: e.target.value })} className="input !w-32 !py-2" />
            <span className="muted">e</span>
            <input type="time" value={vn.to} onChange={(e) => e.target.value && updVn({ ...vn, to: e.target.value })} className="input !w-32 !py-2" />
          </div>
          {!native && <p className="mt-2 text-[12px] muted">As notificações funcionam no app do Android.</p>}
        </Glass>
      </Section>

      {native && (
        <Section title="Bloqueio total (Android)">
          {explain && cfg.enabled && perms && !perms.overlay && (
            <Glass className="mb-2 border border-amber-400/40 p-4">
              <p className="text-[14.5px] font-semibold">Para o bloqueio total funcionar</p>
              <p className="mt-1 text-[13.5px] leading-snug muted">O Android precisa deixar o Vivalo <b>aparecer sobre outros apps</b>. Assim, se você sair da leitura antes de terminar, a tela volta. Sem essa permissão, a pausa aparece mas pode ser deixada de lado (modo app).</p>
              <div className="mt-3 flex gap-2">
                <Button variant="primary" className="h-10 flex-1" onClick={() => AtlasNative.detoxOpenSettings({ which: 'overlay' })}>Permitir</Button>
                <Button className="h-10 flex-1" onClick={() => setExplain(false)}>Usar só no app</Button>
              </div>
            </Glass>
          )}
          <Glass className="p-4">
            <p className={cn('text-[14.5px] font-bold', total ? 'text-emerald-500' : 'text-amber-500')}>{perms == null ? 'Verificando…' : total ? 'Bloqueio total ativo' : 'Modo app: bloqueio total desligado'}</p>
            <div className="mt-3 space-y-2.5">
              {([
                ['Notificações', 'Para avisar na hora da pausa', perms?.notif, () => ensureNotificationPermission().then(refresh)],
                ['Alarmes exatos', 'Para abrir no minuto certo', perms?.exact, () => AtlasNative.openAlarmSettings({ which: 'exact' })],
                ['Tela cheia na tela de bloqueio', 'Para aparecer mesmo com o celular bloqueado', perms?.fullScreen, () => AtlasNative.openAlarmSettings({ which: 'fullscreen' })],
                ['Sobrepor outros apps', 'Para trazer a leitura de volta se você sair', perms?.overlay, () => AtlasNative.detoxOpenSettings({ which: 'overlay' })],
              ] as const).map(([t, h, ok, go]) => (
                <div key={t} className="flex items-center gap-3">
                  <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] text-white', ok ? 'bg-emerald-500' : 'bg-zinc-400')}>{ok ? '✓' : '!'}</span>
                  <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold">{t}</p><p className="text-[12px] muted">{h}</p></div>
                  {!ok && <Button className="h-8 px-3 text-[12.5px]" onClick={go}>Abrir</Button>}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] leading-snug muted">Sempre há saída: o botão de emergência abre o discador, a tela não volta durante ligações e, por segurança, o celular é liberado sozinho depois de 20 minutos.</p>
          </Glass>
        </Section>
      )}

      <Button variant="primary" className="mb-7 h-12 w-full" onClick={() => window.dispatchEvent(new Event(TEST_EVENT))}>Testar agora</Button>

      <Section title="Histórico">
        {log.length ? (
          <div className="glass overflow-hidden">
            {log.slice(0, 40).map((e) => (
              <div key={`${e.date}-${e.slot}-${e.at}`} className="flex items-center gap-3 border-b px-4 py-3 last:border-0 hairline">
                <span className="text-[18px]">{e.status === 'lida' ? (e.slot === 9 ? '🧪' : '📖') : '⚠️'}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold">{e.ref || (e.status === 'liberada' ? 'Liberada por segurança' : '—')}</p>
                  <p className="text-[12px] muted">{fmtDay(e.date, { weekday: 'short', day: '2-digit', month: 'short' })} · {slotLabel(e.slot, cfg)}{e.reason ? ` · ${e.reason}` : ''}</p>
                </div>
              </div>
            ))}
          </div>
        ) : <p className="px-1 text-[14px] muted">Suas leituras aparecem aqui.</p>}
      </Section>
      <p className="px-1 pb-4 text-[11px] muted">{BIBLE_ATTRIBUTION}</p>
    </>
  );
}
