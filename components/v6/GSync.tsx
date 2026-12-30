'use client';
/* Sincronização completa com o Google Agenda (ida e volta) pela agenda compartilhada "Vivalo". */
import { RefreshCw as CalendarSync } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIsland } from '@/components/island/IslandProvider';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { Button, Glass, Section } from '@/components/ui/primitives';
import { getSupabase } from '@/lib/supabase';

type Member = { profile_id: string; email: string };

async function call(action: string, extra: Record<string, unknown> = {}) {
  const sb = getSupabase();
  if (!sb) throw new Error('sem conexão com o servidor');
  const { data, error } = await sb.functions.invoke('gsync', { body: { action, ...extra } });
  if (error) {
    // a função devolve o motivo no corpo
    const ctx = (error as { context?: Response }).context;
    const j = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(j?.error ?? error.message);
  }
  if (data && data.ok === false) throw new Error(data.error);
  return data;
}

function useMembers() {
  const { state, mode } = useAtlas();
  const [members, setMembers] = useState<Member[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const load = async () => {
    const sb = getSupabase();
    if (!sb || !state || mode === 'demo') return;
    const { data } = await sb.from('gcal_members').select('profile_id, email').eq('couple_id', state.couple.id);
    setMembers((data as Member[]) ?? []);
    const { data: c } = await sb.from('gcal_calendars').select('last_sync').eq('couple_id', state.couple.id).maybeSingle();
    setLastSync((c as { last_sync: string | null } | null)?.last_sync ?? null);
  };
  useEffect(() => { load(); }, [state?.couple.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  return { members, lastSync, reload: load };
}

/** Manda as mudanças para o Google logo depois de editar algo (o servidor também sincroniza a cada 10 min). */
export function GSyncHost() {
  const { state, mode, rows, me } = useAtlas();
  const connected = useRef(false);
  const evs = state?.db.events; const tks = state?.db.tasks;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sig = useMemo(() => (state ? `${rows('events').map((e) => `${e.id}${e.title}${e.startsAt}${e.endsAt}${e.allDay}${e.location}`).join('|')}#${rows('tasks').filter((t) => t.dueDate).map((t) => `${t.id}${t.title}${t.dueDate}${t.dueTime}${t.done}`).join('|')}` : ''), [evs, tks]);
  useEffect(() => {
    if (!state || mode === 'demo' || !me) return;
    const sb = getSupabase();
    sb?.from('gcal_members').select('profile_id').eq('couple_id', state.couple.id).limit(1).then(({ data }) => {
      connected.current = !!data?.length;
      if (connected.current) call('sync', { force: true }).catch(() => {});
    });
  }, [state?.couple.id, mode, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!connected.current) return;
    const t = setTimeout(() => call('sync').catch(() => {}), 6000);
    return () => clearTimeout(t);
  }, [sig]);
  return null;
}

export function GoogleSyncSettings() {
  const { me, partner, mode } = useAtlas();
  const { push } = useIsland();
  const { members, lastSync, reload } = useMembers();
  const mine = members.find((m) => m.profile_id === me?.id);
  const theirs = partner ? members.find((m) => m.profile_id === partner.id) : undefined;
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => { setEmail(mine?.email ?? me?.email ?? ''); }, [mine?.email, me?.email]);
  if (!me) return null;

  const connect = async () => {
    setBusy(true);
    try {
      const r = await call('connect', { email: email.trim() });
      push({ kind: 'agenda', title: 'Agenda “Vivalo” compartilhada 📅', subtitle: `${r.stats?.pushed ?? 0} itens enviados. Confira o e-mail do Google.`, duration: 6000 });
      setHelp(true);
      reload();
    } catch (e) {
      push({ kind: 'agenda', title: 'Não deu para conectar', subtitle: String((e as Error).message), duration: 6000 });
    }
    setBusy(false);
  };
  const disconnect = async () => {
    setBusy(true);
    try { await call('disconnect'); reload(); push({ kind: 'agenda', title: 'Google Agenda desconectado', duration: 3000 }); }
    catch (e) { push({ kind: 'agenda', title: 'Erro', subtitle: String((e as Error).message), duration: 4000 }); }
    setBusy(false);
  };
  const syncNow = async () => {
    setBusy(true);
    try { const r = await call('sync', { force: true }); push({ kind: 'agenda', title: 'Sincronizado ✓', subtitle: r.stats ? `${r.stats.pushed} enviados · ${r.stats.pulled} vindos do Google` : undefined, duration: 3500 }); reload(); }
    catch (e) { push({ kind: 'agenda', title: 'Erro ao sincronizar', subtitle: String((e as Error).message), duration: 5000 }); }
    setBusy(false);
  };

  return (
    <Section title="Sincronizar com o Google Agenda">
      <Glass className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl text-white" style={{ background: '#34A853' }}><CalendarSync size={18} /></span>
          <div className="flex-1">
            <p className="text-[15px] font-medium">Ida e volta</p>
            <p className="text-[12px] muted">{mode === 'demo' ? 'Disponível com a conta conectada.' : mine ? `Conectado: ${mine.email}` : 'Não conectado'}{lastSync && mine ? ` · ${new Date(lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
          </div>
          {mine && <button onClick={syncNow} disabled={busy} className="text-[12px] font-semibold muted">{busy ? '…' : 'Agora'}</button>}
        </div>
        <p className="text-[13px] leading-snug muted">Eventos e tarefas com data do Vivalo vão para uma agenda chamada <b>Vivalo</b> no seu Google, com notificações no celular (iPhone também). O que for criado, mudado ou apagado nela pelo Google volta para o app.</p>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" placeholder="seu e-mail do Google (Gmail)" className="input text-[14px]" disabled={mode === 'demo'} />
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => setHelp((h) => !h)}>{help ? 'Fechar ajuda' : 'Como funciona'}</Button>
          <Button variant="primary" className="flex-1" disabled={busy || mode === 'demo' || !email.trim() || email.trim() === mine?.email} onClick={connect}>{busy ? 'Conectando…' : mine ? 'Trocar e-mail' : 'Conectar'}</Button>
        </div>
        {mine && <button onClick={disconnect} disabled={busy} className="w-full text-center text-[12.5px] font-semibold text-red-500">Desconectar meu Google</button>}
        {partner && <p className="text-[12px] muted">{theirs ? `💞 ${partner.displayName.split(' ')[0]} também está conectado(a).` : `💞 ${partner.displayName.split(' ')[0]} ainda não conectou. Cada um conecta o próprio Google no app dele(a).`}</p>}
        {help && (
          <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-snug muted">
            <li>Toque em <b>Conectar</b> com o e-mail da sua conta Google.</li>
            <li>Chega um e-mail do Google dizendo que a agenda <b>Vivalo</b> foi compartilhada com você. Toque em <b>Adicionar esta agenda</b> (se não aparecer sozinha no app).</li>
            <li>No app <b>Google Agenda</b> (iPhone ou Android): ☰ → Configurações → <b>Vivalo</b> → <b>Notificações</b>, e escolha quando quer ser avisado (ex.: 30 min antes; para dia inteiro, no dia às 8h).</li>
            <li>Pronto: tudo que um dos dois marcar no Vivalo aparece lá em até alguns minutos, e vice-versa.</li>
          </ol>
        )}
      </Glass>
    </Section>
  );
}
