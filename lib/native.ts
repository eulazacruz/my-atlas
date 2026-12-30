/* Ponte com o Android (Capacitor). No navegador tudo vira no-op. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { stripEmoji, iconForEmoji } from './icons/emoji';

let nativeCached: boolean | null = null;
export const isNative = () => {
  if (nativeCached !== null) return nativeCached;
  try {
    return (nativeCached = Capacitor.isNativePlatform());
  } catch {
    return false;
  }
};

export interface Cutout {
  hasCutout: boolean;
  /** retângulo do furo da câmera em px físicos */
  left: number;
  top: number;
  right: number;
  bottom: number;
  density: number;
}

export interface CamLens { id: string; facing: 'front' | 'back'; mm: number; manual: boolean; phys?: boolean }
export interface CamCaps {
  id?: string; manualSensor?: boolean; manualWb?: boolean; manualFocus?: boolean;
  isoMin?: number; isoMax?: number; expMin?: number; expMax?: number; evMin?: number; evMax?: number;
  zoomMin?: number; zoomMax?: number; fps?: number[]; capW?: number; capH?: number; hevc?: boolean; uhd?: boolean; level?: number;
}

interface AtlasNativePlugin {
  getCutout(): Promise<Cutout>;
  updateWidgets(opts: { data: string }): Promise<void>;
  hasFirebase(): Promise<{ value: boolean }>;
  setImmersive(opts: { enabled: boolean }): Promise<void>;
  setDnd(opts: { enabled: boolean }): Promise<{ value: string }>;
  speak(opts: { parts: string[]; rate: number; lang?: string; pitch?: number }): Promise<void>;
  setVolumeKeys(o: { on: boolean }): Promise<void>;
  keepAwake(o: { on: boolean }): Promise<void>;
  stopSpeak(): Promise<void>;
  setAlarms(opts: { data: string }): Promise<{ exact: boolean; fullScreen: boolean }>;
  stopAlarm(): Promise<void>;
  alarmState(): Promise<{ ringing: boolean; id?: string }>;
  alarmSounds(): Promise<{ sounds: { title: string; uri: string }[] }>;
  getSharedText(): Promise<{ text?: string }>;
  mediaState(): Promise<MediaInfo>;
  playTv(o: { channels: string; index: number }): Promise<void>;
  httpText(o: { url: string; ua?: string }): Promise<{ status: number; text: string }>;
  mediaControl(o: { action: 'play' | 'pause' | 'toggle' | 'next' | 'prev' | 'seek'; pos?: number }): Promise<void>;
  openMediaAccess(): Promise<void>;
  openApp(o: { package: string }): Promise<{ ok: boolean }>;
  installedApps(o: { packages: string[] }): Promise<{ packages: string[] }>;
  musicVolume(o?: { value?: number }): Promise<{ value: number; max: number }>;
  readClipboard(): Promise<{ text?: string }>;
  previewSound(o: { uri: string; short?: boolean }): Promise<void>;
  stopPreview(): Promise<void>;
  openAlarmSettings(opts: { which: 'exact' | 'fullscreen' }): Promise<void>;
  setInstantWidget(opts: { image: string; caption: string; from: string }): Promise<void>;
  islandOverlayState(): Promise<{ permission: boolean; enabled: boolean }>;
  setIslandOverlay(opts: { enabled: boolean; dx: number; dy: number; scale: number }): Promise<void>;
  openOverlaySettings(): Promise<void>;
  testIsland(opts: { title: string; body: string }): Promise<void>;
  setOrientation(o: { mode: 'landscape' | 'portrait' | 'auto'; immersive?: boolean }): Promise<void>;
  listen(opts: { lang: string; prompt?: string }): Promise<{ results: string[] }>;
  driveToken(opts: { interactive: boolean }): Promise<{ token: string }>;
  speechAvailable(): Promise<{ available: boolean; mic: boolean }>;
  detoxStatus(): Promise<{ usage: boolean; overlay: boolean; enabled: boolean }>;
  detoxOpenSettings(o: { which: 'usage' | 'overlay' }): Promise<void>;
  detoxApps(): Promise<{ apps: { pkg: string; label: string; icon?: string }[] }>;
  detoxSet(o: { config: string }): Promise<void>;
  detoxUnlock(o: { pkg: string; minutes: number }): Promise<void>;
  pausaSet(o: { config: string }): Promise<void>;
  pausaState(): Promise<{ pending: string | null; log: string; overlay: boolean; exact: boolean; fullScreen: boolean }>;
  pausaOpen(o: { date: string; slot: number }): Promise<{ opened: boolean }>;
  listenStart(o: { lang?: string }): Promise<void>;
  listenStop(): Promise<{ text: string }>;
  addListener(event: 'speech', cb: (e: { text: string; final: boolean }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'speechEnd', cb: (e: { text: string; error?: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'speechLevel', cb: (e: { rms: number }) => void): Promise<{ remove: () => void }>;
  downloadUpdate(o: { url: string }): Promise<{ path: string }>;
  installUpdate(o: { path: string }): Promise<{ needsPermission: boolean }>;
  addListener(event: 'updateProgress', cb: (e: { pct: number; got: number }) => void): Promise<{ remove: () => void }>;
  camPermissions(o?: { request?: boolean }): Promise<{ camera: boolean; mic: boolean }>;
  camLenses(): Promise<{ lenses: CamLens[] }>;
  camOpen(o: { id?: string; res: number; fps: number }): Promise<void>;
  camClose(): Promise<void>;
  camInfo(): Promise<CamCaps>;
  camSet(o: Record<string, number | boolean>): Promise<void>;
  camLut(o: { data: string; size: number }): Promise<void>;
  camFocusAt(o: { x: number; y: number }): Promise<void>;
  camRecord(o: { start: boolean; res?: number; bitrate?: number; hevc?: boolean; mode?: 'auto' | 'v' | 'h' }): Promise<{ uri?: string }>;
  camOpenVideo(o: { uri: string }): Promise<void>;
  addListener(event: 'camReady', cb: (e: CamCaps) => void): Promise<{ remove: () => void }>;
  addListener(event: 'camStatus', cb: (e: { iso?: number; shutterNs?: number; focus?: number; recording?: boolean; elapsed?: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'camHist', cb: (e: { hist: number[]; over: number; under: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'camAudio', cb: (e: { rms: number; peak: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'camOrient', cb: (e: { deg: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'camError', cb: (e: { message: string }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'ttsProgress', cb: (e: { index: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'ttsEnd', cb: () => void): Promise<{ remove: () => void }>;
  addListener(event: 'alarm', cb: (e: { id: string }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'volumeKey', cb: (e: { dir: number }) => void): Promise<{ remove: () => void }>;
  addListener(event: 'media', cb: (e: MediaInfo) => void): Promise<{ remove: () => void }>;
}
export const AtlasNative = registerPlugin<AtlasNativePlugin>('AtlasNative');

export async function haptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  if (!isNative()) {
    try {
      navigator.vibrate?.(kind === 'light' ? 8 : kind === 'medium' ? 18 : [10, 40, 18]);
    } catch { /* noop */ }
    return;
  }
  const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
  if (kind === 'success') return Haptics.notification({ type: NotificationType.Success });
  if (kind === 'warning') return Haptics.notification({ type: NotificationType.Warning });
  return Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
}

export async function getCutout(): Promise<Cutout | null> {
  if (!isNative()) return null;
  try {
    return await AtlasNative.getCutout();
  } catch {
    return null;
  }
}

/** Envia um retrato dos dados para os widgets da tela inicial. */
let lastWidgetPayload = '';
/** Widgets usam a fonte do sistema: emojis viram nome de ícone Vivalo (campo `icon`) ou somem do texto. */
function widgetSafe(v: unknown, key = ''): unknown {
  if (typeof v === 'string') return key === 'emoji' ? v : stripEmoji(v);
  if (Array.isArray(v)) return v.map((x) => widgetSafe(x));
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === 'emoji' && typeof x === 'string') { o.icon = iconForEmoji(x) ?? 'star'; continue; }
      o[k] = widgetSafe(x, k);
    }
    return o;
  }
  return v;
}
export async function pushWidgetData(data: unknown) {
  if (!isNative()) return;
  const json = JSON.stringify(widgetSafe(data));
  if (json === lastWidgetPayload) return;
  lastWidgetPayload = json;
  try {
    await AtlasNative.updateWidgets({ data: json });
  } catch (e) {
    console.warn('widgets', e);
  }
}

/* ───────── Notificações locais ───────── */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNative()) {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  }
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const cur = await LocalNotifications.checkPermissions();
  if (cur.display === 'granted') return true;
  const res = await LocalNotifications.requestPermissions();
  return res.display === 'granted';
}

let notifSeq = 1000;
export async function notifyNow(title: string, body: string) {
  if (!isNative()) {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') new Notification(stripEmoji(title), { body: stripEmoji(body), icon: '/icons/icon-192.png' });
    } catch { /* noop */ }
    return;
  }
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.schedule({ notifications: [{ id: notifSeq++, title: stripEmoji(title), body: stripEmoji(body), smallIcon: 'ic_stat_atlas' }] });
}

export interface Scheduled { id: number; title: string; body: string; at: Date }
/** Reagenda todos os lembretes locais (água, eventos, ciclo, sono…). */
let lastScheduleSig = '';
export async function scheduleLocal(list: Scheduled[]) {
  if (!isNative()) return;
  // só reagenda quando a lista realmente muda (antes: a cada pequena mudança de dados)
  const sig = list.filter((n) => n.at.getTime() > Date.now() + 5000).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 60).map((n) => `${n.id}|${n.at.getTime()}|${n.title}|${n.body}`).join('\n');
  if (sig === lastScheduleSig) return;
  lastScheduleSig = sig;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => n.id < 900000);
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  const future = list.filter((n) => n.at.getTime() > Date.now() + 5000).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 60);
  if (future.length)
    await LocalNotifications.schedule({
      notifications: future.map((n) => ({ id: n.id, title: stripEmoji(n.title), body: stripEmoji(n.body), schedule: { at: n.at, allowWhileIdle: true }, smallIcon: 'ic_stat_atlas' })),
    });
}

/* ───────── Push (Firebase) ───────── */
export async function registerPush(onToken: (t: string) => void) {
  if (!isNative()) return false;
  try {
    const { value } = await AtlasNative.hasFirebase();
    if (!value) return false;
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return false;
    await PushNotifications.addListener('registration', (t) => onToken(t.value));
    await PushNotifications.register();
    return true;
  } catch (e) {
    console.warn('push', e);
    return false;
  }
}

/* ───────── Deep links (login e ações dos widgets) ───────── */
export async function onDeepLink(cb: (url: string) => void) {
  if (!isNative()) return () => {};
  const { App } = await import('@capacitor/app');
  const h = await App.addListener('appUrlOpen', ({ url }) => cb(url));
  const launch = await App.getLaunchUrl();
  if (launch?.url) {
    // a URL de abertura só vale uma vez (evita reusar um código de login já trocado)
    let seen = '';
    try { seen = sessionStorage.getItem('atlas:launch-url') || ''; } catch { /* noop */ }
    if (seen !== launch.url) {
      try { sessionStorage.setItem('atlas:launch-url', launch.url); } catch { /* noop */ }
      cb(launch.url);
    }
  }
  return () => h.remove();
}

export async function openExternal(url: string) {
  if (!isNative()) {
    window.location.href = url;
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url, presentationStyle: 'fullscreen', toolbarColor: '#000000' });
}
export async function closeExternal() {
  if (!isNative()) return;
  const { Browser } = await import('@capacitor/browser');
  try {
    await Browser.close();
  } catch { /* noop */ }
}

/** Botão voltar do Android → histórico do app. */
export async function onBackButton(cb: () => void) {
  if (!isNative()) return () => {};
  const { App } = await import('@capacitor/app');
  const h = await App.addListener('backButton', () => cb());
  return () => h.remove();
}

/* ───────── Localização ───────── */
export async function ensureLocationPermission(background = false): Promise<boolean> {
  if (!isNative()) {
    if (!navigator.geolocation) return false;
    return new Promise((res) => navigator.geolocation.getCurrentPosition(() => res(true), () => res(false), { timeout: 15000 }));
  }
  try {
    const { Geolocation } = await import('@capacitor/geolocation');
    const cur = await Geolocation.checkPermissions();
    if (cur.location === 'granted') return true;
    const r = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
    void background;
    return r.location === 'granted' || r.coarseLocation === 'granted';
  } catch (e) {
    console.warn('geo', e);
    return false;
  }
}

export async function permissionState(): Promise<{ notif: string; geo: string }> {
  if (!isNative()) {
    const notif = typeof Notification === 'undefined' ? 'indisponível' : Notification.permission;
    let geo = 'prompt';
    try { geo = (await navigator.permissions.query({ name: 'geolocation' as PermissionName })).state; } catch { /* noop */ }
    return { notif, geo };
  }
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const { Geolocation } = await import('@capacitor/geolocation');
    const n = await LocalNotifications.checkPermissions();
    const g = await Geolocation.checkPermissions();
    return { notif: n.display, geo: g.location };
  } catch {
    return { notif: '?', geo: '?' };
  }
}

/** Notificação avulsa (ids >= 900000 não são apagados pelo reagendamento geral). */
export async function notifyAt(id: number, title: string, body: string, at: Date) {
  if (!isNative()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.schedule({ notifications: [{ id, title: stripEmoji(title), body: stripEmoji(body), schedule: { at, allowWhileIdle: true }, smallIcon: 'ic_stat_atlas' }] });
}
export async function cancelNotif(id: number) {
  if (!isNative()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});
}

/* ───────── Não perturbe (modo culto) ───────── */
export async function setDoNotDisturb(on: boolean): Promise<'ok' | 'permission' | 'unsupported'> {
  if (!isNative()) return 'unsupported';
  try {
    const r = await AtlasNative.setDnd({ enabled: on });
    return r.value as 'ok' | 'permission';
  } catch {
    return 'unsupported';
  }
}

export interface MediaInfo { granted: boolean; trackId?: string; active?: boolean; package?: string; app?: string; title?: string; artist?: string; album?: string; duration?: number; art?: string; playing?: boolean; position?: number; speed?: number; canSeek?: boolean; at?: number }
