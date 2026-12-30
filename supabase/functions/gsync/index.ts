/* Sincronização Vivalo ⇄ Google Agenda.
   Uma agenda "Vivalo" por casal, criada pela conta de serviço e compartilhada (edição) com o Google de cada um.
   Ida: eventos e tarefas com data do Vivalo viram eventos lá. Volta: o que for criado, editado ou apagado
   nessa agenda pelo Google (iPhone, Android, web) volta para o Vivalo. */
import { createClient } from 'npm:@supabase/supabase-js@2';

type Row = Record<string, any>;
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const TZ = 'America/Fortaleza';
const API = 'https://www.googleapis.com/calendar/v3';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

let cached: { token: string; exp: number } | null = null;
const b64url = (b: ArrayBuffer | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function accessToken(sa: Row) {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar', aud: sa.token_uri, iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`));
  const res = await fetch(sa.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${b64url(sig)}` }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error('oauth: ' + JSON.stringify(json));
  cached = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return cached.token;
}


let SA: Row | null = null;
async function g(path: string, init: RequestInit = {}): Promise<Row> {
  const t = await accessToken(SA!);
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`google ${r.status}: ${j?.error?.message ?? ''}`) as Error & { status?: number }; e.status = r.status; throw e; }
  return j;
}
const enc = encodeURIComponent;

async function hash(o: unknown) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(JSON.stringify(o)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const addDay = (d: string, n = 1) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** "Hoje" no fuso do casal, como data YYYY-MM-DD. */
const localDate = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);

/* ───── Vivalo → corpo do evento no Google ───── */
function eventBody(e: Row) {
  const start = e.all_day ? { date: localDate(e.starts_at) } : { dateTime: e.starts_at, timeZone: TZ };
  const endIso = e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 3600e3).toISOString();
  const end = e.all_day ? { date: addDay(localDate(e.ends_at ?? e.starts_at)) } : { dateTime: endIso, timeZone: TZ };
  return {
    summary: e.title, location: e.location ?? '', description: e.notes ?? '',
    start, end,
    extendedProperties: { private: { vivaloKind: 'event', vivaloId: e.id } },
  };
}
function taskBody(t: Row) {
  const summary = `${t.done ? '✓' : '○'} ${t.title}`;
  let start: Row, end: Row;
  if (t.due_time && /^\d{2}:\d{2}$/.test(t.due_time)) {
    const s = `${t.due_date}T${t.due_time}:00-03:00`;
    start = { dateTime: s, timeZone: TZ };
    end = { dateTime: new Date(new Date(s).getTime() + 15 * 60e3).toISOString(), timeZone: TZ };
  } else { start = { date: t.due_date }; end = { date: addDay(t.due_date) }; }
  return {
    summary, description: [t.notes ?? '', 'Tarefa do Vivalo'].filter(Boolean).join('\n\n'),
    start, end, transparency: 'transparent',
    extendedProperties: { private: { vivaloKind: 'task', vivaloId: t.id } },
  };
}
const syncedFields = (b: Row) => ({ s: b.summary, l: b.location ?? '', d: b.description ?? '', st: b.start, en: b.end });

/* ───── Google → campos do Vivalo ───── */
function fromGoogleEvent(it: Row) {
  const allDay = !!it.start?.date;
  const starts = allDay ? `${it.start.date}T03:00:00Z` : new Date(it.start.dateTime).toISOString();
  const ends = allDay ? `${addDay(it.end?.date ?? it.start.date, -1)}T03:00:00Z` : (it.end?.dateTime ? new Date(it.end.dateTime).toISOString() : null);
  return { title: (it.summary ?? '(sem título)').slice(0, 300), starts_at: starts, ends_at: ends, all_day: allDay, location: it.location || null, notes: it.description || null };
}

async function ensureCalendar(coupleId: string): Promise<Row> {
  const { data } = await sb.from('gcal_calendars').select('*').eq('couple_id', coupleId).maybeSingle();
  if (data) return data;
  const { data: c } = await sb.from('couples').select('name').eq('id', coupleId).single();
  const cal = await g('/calendars', { method: 'POST', body: JSON.stringify({ summary: `Vivalo · ${c?.name ?? 'Casal'}`, description: 'Agenda e tarefas do app Vivalo. O que você mudar aqui volta para o app.', timeZone: TZ }) });
  const row = { couple_id: coupleId, calendar_id: cal.id };
  await sb.from('gcal_calendars').insert(row);
  return row;
}

async function share(calId: string, email: string) {
  await g(`/calendars/${enc(calId)}/acl?sendNotifications=true`, { method: 'POST', body: JSON.stringify({ role: 'writer', scope: { type: 'user', value: email } }) });
}
async function unshare(calId: string, email: string) {
  try { await g(`/calendars/${enc(calId)}/acl/${enc('user:' + email)}`, { method: 'DELETE' }); } catch { /* já removido */ }
}

/* ───── Sincroniza um casal ───── */
async function syncCouple(coupleId: string) {
  const cal = await ensureCalendar(coupleId);
  const calId = cal.calendar_id;
  const { data: linksArr } = await sb.from('gcal_links').select('*').eq('couple_id', coupleId);
  const links = new Map<string, Row>((linksArr ?? []).map((l) => [`${l.kind}:${l.row_id}`, l]));
  const byGid = new Map<string, Row>((linksArr ?? []).map((l) => [l.gid, l]));
  const { data: members } = await sb.from('gcal_members').select('profile_id, email').eq('couple_id', coupleId);
  const { data: profs } = await sb.from('profiles').select('id, email').eq('couple_id', coupleId);
  const emailToProfile = new Map<string, string>();
  for (const m of members ?? []) emailToProfile.set(m.email.toLowerCase(), m.profile_id);
  for (const p of profs ?? []) if (p.email) emailToProfile.set(p.email.toLowerCase(), p.id);
  const fallbackCreator = members?.[0]?.profile_id ?? profs?.[0]?.id;
  const stats = { pulled: 0, created: 0, updated: 0, deleted: 0, pushed: 0 };

  /* 1) Volta: o que mudou no Google desde a última vez */
  let pageToken: string | undefined; let nextSync: string | undefined;
  const base = cal.sync_token ? `syncToken=${enc(cal.sync_token)}` : `updatedMin=${enc(new Date(Date.now() - 864e5).toISOString())}`;
  const firstRun = !cal.sync_token;
  try {
    do {
      const r = await g(`/calendars/${enc(calId)}/events?showDeleted=true&maxResults=250&${base}${pageToken ? `&pageToken=${enc(pageToken)}` : ''}`);
      for (const it of r.items ?? []) {
        const vk = it.extendedProperties?.private?.vivaloKind; const vid = it.extendedProperties?.private?.vivaloId;
        const link = byGid.get(it.id) ?? (vk && vid ? links.get(`${vk}:${vid}`) : undefined);
        if (it.recurringEventId) continue; // repetições criadas no Google: ignoradas
        if (it.status === 'cancelled') {
          if (link) {
            if (link.kind === 'event') { await sb.from('events').delete().eq('id', link.row_id); stats.deleted++; }
            await sb.from('gcal_links').delete().eq('kind', link.kind).eq('row_id', link.row_id);
            links.delete(`${link.kind}:${link.row_id}`);
          }
          continue;
        }
        if (firstRun && !link) continue;
        const h = await hash(syncedFields(it));
        if (link) {
          if (link.rhash === h) continue; // é o nosso próprio envio
          if (link.kind === 'event') await sb.from('events').update(fromGoogleEvent(it)).eq('id', link.row_id);
          else {
            const f = fromGoogleEvent(it);
            const title = (it.summary ?? '').replace(/^(✅|✔️|✓|○)\s*/, '');
            const upd: Row = { title, due_date: f.all_day ? it.start.date : localDate(f.starts_at) };
            if (!f.all_day) upd.due_time = new Date(new Date(f.starts_at).getTime() - 3 * 3600e3).toISOString().slice(11, 16);
            await sb.from('tasks').update(upd).eq('id', link.row_id);
          }
          // força reenviar a versão normalizada pelo Vivalo na etapa de ida
          await sb.from('gcal_links').update({ rhash: h, hash: '', gupdated: it.updated }).eq('kind', link.kind).eq('row_id', link.row_id);
          link.rhash = h; link.hash = ''; stats.updated++;
        } else {
          // criado direto na agenda Vivalo pelo Google → vira evento no app
          const creator = emailToProfile.get((it.creator?.email ?? '').toLowerCase()) ?? fallbackCreator;
          const id = crypto.randomUUID();
          const { error } = await sb.from('events').insert({ id, couple_id: coupleId, created_by: creator, owner: null, ...fromGoogleEvent(it) });
          if (error) continue;
          const body = { ...it, extendedProperties: { private: { vivaloKind: 'event', vivaloId: id } } };
          const up = await g(`/calendars/${enc(calId)}/events/${enc(it.id)}`, { method: 'PATCH', body: JSON.stringify({ extendedProperties: body.extendedProperties }) });
          const l = { kind: 'event', row_id: id, couple_id: coupleId, gid: it.id, hash: '', rhash: await hash(syncedFields(up)), gupdated: up.updated };
          await sb.from('gcal_links').upsert(l); links.set(`event:${id}`, l); byGid.set(it.id, l); stats.created++;
        }
        stats.pulled++;
      }
      pageToken = r.nextPageToken; nextSync = r.nextSyncToken ?? nextSync;
    } while (pageToken);
  } catch (e) {
    if ((e as { status?: number }).status === 410) { await sb.from('gcal_calendars').update({ sync_token: null }).eq('couple_id', coupleId); } else throw e;
  }

  /* 2) Ida: eventos e tarefas do Vivalo */
  const from = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: evs } = await sb.from('events').select('*').eq('couple_id', coupleId).gte('starts_at', from).limit(1500);
  const { data: tks } = await sb.from('tasks').select('*').eq('couple_id', coupleId).not('due_date', 'is', null).gte('due_date', from.slice(0, 10)).limit(1500);
  const want = new Map<string, Row>();
  for (const e of evs ?? []) want.set(`event:${e.id}`, eventBody(e));
  for (const t of tks ?? []) want.set(`task:${t.id}`, taskBody(t));

  for (const [key, body] of want) {
    const h = await hash(syncedFields({ ...body, location: body.location ?? '', description: body.description ?? '' }));
    const link = links.get(key);
    if (link?.hash === h) continue;
    const [kind, rowId] = key.split(':');
    try {
      const res = link
        ? await g(`/calendars/${enc(calId)}/events/${enc(link.gid)}`, { method: 'PATCH', body: JSON.stringify(body) })
        : await g(`/calendars/${enc(calId)}/events`, { method: 'POST', body: JSON.stringify(body) });
      const rh = await hash(syncedFields(res));
      const l = { kind, row_id: rowId, couple_id: coupleId, gid: res.id, hash: h, rhash: rh, gupdated: res.updated };
      await sb.from('gcal_links').upsert(l); links.set(key, l);
      stats.pushed++;
    } catch (e) {
      if (link && (e as { status?: number }).status === 404) await sb.from('gcal_links').delete().eq('kind', kind).eq('row_id', rowId);
    }
  }
  // apagados no Vivalo (só os que ainda estão dentro da janela ou sumiram de vez)
  for (const [key, link] of links) {
    if (want.has(key)) continue;
    const tbl = link.kind === 'event' ? 'events' : 'tasks';
    const { data: still } = await sb.from(tbl).select('id').eq('id', link.row_id).maybeSingle();
    if (still && link.kind === 'event') continue; // só saiu da janela de 30 dias
    if (still && link.kind === 'task') { const { data: t } = await sb.from('tasks').select('due_date').eq('id', link.row_id).single(); if (t?.due_date) continue; }
    try { await g(`/calendars/${enc(calId)}/events/${enc(link.gid)}`, { method: 'DELETE' }); } catch { /* já apagado */ }
    await sb.from('gcal_links').delete().eq('kind', link.kind).eq('row_id', link.row_id);
    stats.deleted++;
  }

  // novo token de mudanças (depois da ida, para não reler nossos próprios envios na próxima vez basta o hash)
  if (!nextSync) {
    let pt: string | undefined;
    do { const r = await g(`/calendars/${enc(calId)}/events?maxResults=250&showDeleted=true&updatedMin=${enc(new Date(Date.now() - 60e3).toISOString())}${pt ? `&pageToken=${enc(pt)}` : ''}`); pt = r.nextPageToken; nextSync = r.nextSyncToken ?? nextSync; } while (pt);
  }
  await sb.from('gcal_calendars').update({ sync_token: nextSync ?? cal.sync_token ?? null, last_sync: new Date().toISOString(), last_error: null }).eq('couple_id', coupleId);
  return stats;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
    if (!raw) return json({ ok: false, error: 'sem a chave do Google no servidor (FIREBASE_SERVICE_ACCOUNT)' }, 503);
    SA = JSON.parse(raw);
    const body = await req.json().catch(() => ({}));
    const action = body.action ?? 'sync';

    if (action === 'cron') {
      const { data: cals } = await sb.from('gcal_calendars').select('couple_id, last_sync');
      const out: Row = {};
      for (const c of cals ?? []) {
        try { out[c.couple_id] = await syncCouple(c.couple_id); }
        catch (e) { out[c.couple_id] = String(e); await sb.from('gcal_calendars').update({ last_error: String(e).slice(0, 300) }).eq('couple_id', c.couple_id); }
      }
      return json({ ok: true, out });
    }

    // ações do app: precisa do usuário logado
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u?.user) return json({ ok: false, error: 'não autenticado' }, 401);
    const { data: me } = await sb.from('profiles').select('id, couple_id').eq('id', u.user.id).single();
    if (!me?.couple_id) return json({ ok: false, error: 'sem casal' }, 400);

    if (action === 'connect') {
      const email = String(body.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: 'e-mail inválido' }, 400);
      const cal = await ensureCalendar(me.couple_id);
      const { data: prev } = await sb.from('gcal_members').select('email').eq('profile_id', me.id).maybeSingle();
      if (prev && prev.email !== email) await unshare(cal.calendar_id, prev.email);
      await share(cal.calendar_id, email);
      await sb.from('gcal_members').upsert({ profile_id: me.id, couple_id: me.couple_id, email });
      const stats = await syncCouple(me.couple_id);
      return json({ ok: true, calendarId: cal.calendar_id, stats });
    }
    if (action === 'disconnect') {
      const { data: prev } = await sb.from('gcal_members').select('email').eq('profile_id', me.id).maybeSingle();
      const { data: cal } = await sb.from('gcal_calendars').select('calendar_id').eq('couple_id', me.couple_id).maybeSingle();
      if (prev && cal) await unshare(cal.calendar_id, prev.email);
      await sb.from('gcal_members').delete().eq('profile_id', me.id);
      return json({ ok: true });
    }
    // sync (chamado pelo app quando algo muda)
    const { data: cal } = await sb.from('gcal_calendars').select('last_sync').eq('couple_id', me.couple_id).maybeSingle();
    if (!cal) return json({ ok: true, skipped: 'não conectado' });
    if (!body.force && cal.last_sync && Date.now() - new Date(cal.last_sync).getTime() < 15_000) return json({ ok: true, skipped: 'recente' });
    return json({ ok: true, stats: await syncCouple(me.couple_id) });
  } catch (e) {
    return json({ ok: false, error: String(e).slice(0, 400) }, 500);
  }
});
