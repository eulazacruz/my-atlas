/* Pausa com Deus: versículo do dia, horários, histórico e sequência.
   O texto vem SEMPRE da Bíblia embutida (/public/bible). Aqui só ficam as referências. */
import { bookOf, loadBook } from './bible';
import { addDays, parseYmd, ymd } from './utils';

export type Theme = 'paz' | 'confianca' | 'forca' | 'amor' | 'perdao' | 'gratidao' | 'sabedoria' | 'esperanca' | 'fidelidade' | 'oracao' | 'coragem';
type Ref = [Theme, number, number, number, number?];

/* Lista curada (conferida contra a Bíblia embutida). */
const REFS: Ref[] = [
  ['paz', 50, 4, 6, 7],
  ['paz', 43, 14, 27],
  ['paz', 23, 26, 3],
  ['paz', 19, 4, 8],
  ['paz', 51, 3, 15],
  ['paz', 53, 3, 16],
  ['paz', 40, 11, 28],
  ['paz', 19, 29, 11],
  ['paz', 45, 5, 1],
  ['paz', 43, 16, 33],
  ['confianca', 20, 3, 5, 6],
  ['confianca', 19, 37, 5],
  ['confianca', 19, 56, 3],
  ['confianca', 23, 41, 10],
  ['confianca', 19, 46, 1],
  ['confianca', 19, 62, 8],
  ['confianca', 24, 17, 7],
  ['confianca', 19, 9, 10],
  ['confianca', 34, 1, 7],
  ['confianca', 19, 125, 1],
  ['forca', 23, 40, 31],
  ['forca', 50, 4, 13],
  ['forca', 47, 12, 9],
  ['forca', 16, 8, 10],
  ['forca', 19, 18, 2],
  ['forca', 19, 73, 26],
  ['forca', 49, 6, 10],
  ['forca', 23, 40, 29],
  ['forca', 35, 3, 19],
  ['forca', 19, 28, 7],
  ['amor', 43, 3, 16],
  ['amor', 45, 8, 38, 39],
  ['amor', 62, 4, 19],
  ['amor', 46, 13, 4],
  ['amor', 62, 4, 8],
  ['amor', 45, 5, 8],
  ['amor', 24, 31, 3],
  ['amor', 36, 3, 17],
  ['amor', 25, 3, 22, 23],
  ['amor', 62, 3, 1],
  ['perdao', 62, 1, 9],
  ['perdao', 49, 4, 32],
  ['perdao', 19, 103, 12],
  ['perdao', 23, 1, 18],
  ['perdao', 51, 3, 13],
  ['perdao', 33, 7, 18],
  ['perdao', 19, 32, 1],
  ['perdao', 40, 6, 14],
  ['perdao', 44, 3, 19],
  ['perdao', 23, 43, 25],
  ['gratidao', 52, 5, 18],
  ['gratidao', 19, 100, 4],
  ['gratidao', 19, 118, 24],
  ['gratidao', 51, 3, 17],
  ['gratidao', 19, 107, 1],
  ['gratidao', 19, 103, 2],
  ['gratidao', 59, 1, 17],
  ['gratidao', 19, 136, 1],
  ['gratidao', 58, 12, 28],
  ['gratidao', 19, 9, 1],
  ['sabedoria', 59, 1, 5],
  ['sabedoria', 20, 2, 6],
  ['sabedoria', 19, 119, 105],
  ['sabedoria', 20, 9, 10],
  ['sabedoria', 19, 32, 8],
  ['sabedoria', 20, 16, 3],
  ['sabedoria', 20, 16, 9],
  ['sabedoria', 23, 30, 21],
  ['sabedoria', 45, 12, 2],
  ['sabedoria', 19, 90, 12],
  ['esperanca', 45, 15, 13],
  ['esperanca', 24, 29, 11],
  ['esperanca', 45, 8, 28],
  ['esperanca', 19, 42, 11],
  ['esperanca', 58, 11, 1],
  ['esperanca', 25, 3, 24],
  ['esperanca', 19, 31, 24],
  ['esperanca', 45, 5, 5],
  ['esperanca', 23, 43, 19],
  ['esperanca', 47, 4, 17],
  ['esperanca', 66, 21, 4],
  ['fidelidade', 5, 31, 8],
  ['fidelidade', 6, 1, 9],
  ['fidelidade', 58, 10, 23],
  ['fidelidade', 46, 10, 13],
  ['fidelidade', 19, 23, 1],
  ['fidelidade', 19, 23, 4],
  ['fidelidade', 40, 28, 20],
  ['fidelidade', 23, 54, 10],
  ['fidelidade', 55, 2, 13],
  ['fidelidade', 50, 1, 6],
  ['oracao', 40, 7, 7],
  ['oracao', 24, 33, 3],
  ['oracao', 60, 5, 7],
  ['oracao', 40, 6, 33],
  ['oracao', 19, 145, 18],
  ['oracao', 41, 11, 24],
  ['oracao', 50, 4, 19],
  ['oracao', 19, 34, 4],
  ['oracao', 58, 4, 16],
  ['oracao', 59, 5, 16],
  ['coragem', 55, 1, 7],
  ['coragem', 33, 6, 8],
  ['coragem', 48, 6, 9],
  ['coragem', 40, 5, 16],
  ['coragem', 51, 3, 23],
  ['coragem', 45, 12, 12],
  ['coragem', 46, 15, 58],
  ['coragem', 19, 27, 1],
  ['coragem', 23, 12, 2],
  ['coragem', 19, 121, 1, 2],
  ['coragem', 19, 91, 1, 2],
  ['coragem', 48, 2, 20],
  ['coragem', 47, 5, 17],
  ['coragem', 49, 2, 8],
  ['coragem', 19, 139, 14],
  ['coragem', 19, 16, 11],
  ['coragem', 19, 37, 4],
  ['coragem', 58, 13, 5],
];

/* Reflexões curtas por tema (texto nosso, não é citação bíblica). */
const REFLECTIONS: Record<Theme, string[]> = {
  paz: ['Respire. A paz de Deus não depende do que está ao seu redor.', 'Entregue a Ele o que tirou seu sossego hoje.', 'Antes da próxima tarefa, descanse um minuto na presença dEle.'],
  confianca: ['Você não precisa entender tudo para confiar em quem entende.', 'Troque a preocupação por uma entrega sincera agora.', 'Deus continua no controle, inclusive do que parece fora do lugar.'],
  forca: ['Quando a força acaba, a graça dEle começa.', 'Peça forças para o próximo passo, não para o ano inteiro.', 'Fraqueza admitida é espaço para o poder de Deus.'],
  amor: ['Você é amado antes de qualquer conquista.', 'Deixe esse amor transbordar em alguém hoje.', 'O amor de Deus não oscila com o seu dia.'],
  perdao: ['O que foi confessado já não define você.', 'Perdoar libera o seu coração primeiro.', 'Receba a misericórdia de hoje: ela é nova.'],
  gratidao: ['Pare e conte três motivos de gratidão agora.', 'Gratidão muda o tom do resto do dia.', 'Até o comum é presente quando olhamos com fé.'],
  sabedoria: ['Antes de decidir, pergunte: o que agrada a Deus aqui?', 'Peça direção e dê o próximo passo com calma.', 'A Palavra ilumina o suficiente para o passo de hoje.'],
  esperanca: ['O capítulo atual não é o fim da história.', 'Espere em Deus: Ele ainda está escrevendo.', 'Esperança é lembrar quem Deus é no meio do que está acontecendo.'],
  fidelidade: ['Deus não muda de ideia sobre você.', 'Ele foi fiel ontem e será fiel hoje.', 'Você não caminha sozinho em nenhum trecho do dia.'],
  oracao: ['Fale com Deus agora, com suas palavras, do jeito que está.', 'Lance sobre Ele a ansiedade que pesou hoje.', 'Uma oração curta e sincera vale mais que um discurso perfeito.'],
  coragem: ['Dê o próximo passo com coragem: Deus vai à frente.', 'Faça o que está ao seu alcance como para o Senhor.', 'Coragem não é ausência de medo, é obedecer mesmo assim.'],
};

/* Ordem embaralhada fixa: o mesmo dia sempre dá o mesmo versículo, e dias seguidos nunca repetem. */
const ORDER = (() => {
  const idx = REFS.map((_, i) => i);
  let s = 20261208;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
})();

const dayNumber = (date: string) => { const d = parseYmd(date); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };

export function refFor(date: string) {
  const n = dayNumber(date);
  const r = REFS[ORDER[((n % REFS.length) + REFS.length) % REFS.length]];
  const [theme, book, chapter, v1, v2 = v1] = r;
  const refl = REFLECTIONS[theme];
  return { theme, book, chapter, v1, v2, label: `${bookOf(book)?.name ?? ''} ${chapter}:${v1}${v2 !== v1 ? `-${v2}` : ''}`, reflection: refl[n % refl.length] };
}

export interface DayVerse { date: string; ref: string; text: string; reflection: string; book: number; chapter: number; v1: number }

export async function verseFor(date: string): Promise<DayVerse> {
  const r = refFor(date);
  const book = await loadBook(r.book);
  const text = (book[r.chapter - 1] ?? []).slice(r.v1 - 1, r.v2).join(' ').trim();
  if (!text) throw new Error(`texto não encontrado: ${r.label}`);
  return { date, ref: r.label, text, reflection: r.reflection, book: r.book, chapter: r.chapter, v1: r.v1 };
}

/* ───── Configuração ───── */
export interface PausaConfig { enabled: boolean; times: [string, string]; minSec: number }
export const PAUSA_DEFAULT: PausaConfig = { enabled: false, times: ['07:00', '20:00'], minSec: 30 };
const K_CFG = 'vivalo:pausa-cfg';
const K_LOG = 'vivalo:pausa-log';
const K_FAIL = 'vivalo:pausa-falhas';
export const PAUSA_EVENT = 'vivalo:pausa';

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } };
const ping = () => { try { window.dispatchEvent(new Event(PAUSA_EVENT)); } catch { /* ssr */ } };

export const getPausaConfig = (): PausaConfig => ({ ...PAUSA_DEFAULT, ...read<Partial<PausaConfig>>(K_CFG, {}) });
export function setPausaConfig(c: PausaConfig) { write(K_CFG, c); ping(); }

/* ───── Histórico ───── */
/* slot 0 e 1 = os dois horários; slot 9 = teste manual (não conta na sequência). */
export interface PausaLog { date: string; slot: number; at: string; ref: string; status: 'lida' | 'liberada'; reason?: string }
export const getPausaLog = (): PausaLog[] => read<PausaLog[]>(K_LOG, []);
export function addPausaLog(e: PausaLog) {
  const log = getPausaLog();
  if (log.some((x) => x.date === e.date && x.slot === e.slot && (e.slot !== 9 || x.at === e.at))) return false;
  write(K_LOG, [e, ...log].slice(0, 400));
  ping();
  return true;
}
export function logPausaFailure(reason: string) {
  write(K_FAIL, [{ at: new Date().toISOString(), reason }, ...read<{ at: string; reason: string }[]>(K_FAIL, [])].slice(0, 50));
}
export const getPausaFailures = () => read<{ at: string; reason: string }[]>(K_FAIL, []);

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** O horário de hoje que já passou e ainda não foi feito (o mais recente), ou null. */
export function dueSlot(cfg: PausaConfig, log: PausaLog[], now = new Date()): number | null {
  if (!cfg.enabled) return null;
  const today = ymd(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const slots = [0, 1].filter((s) => toMin(cfg.times[s]) <= mins).sort((a, b) => toMin(cfg.times[b]) - toMin(cfg.times[a]));
  const s = slots[0];
  if (s == null) return null;
  return log.some((x) => x.date === today && x.slot === s) ? null : s;
}

/** Dias seguidos com pelo menos uma leitura (hoje ainda pode estar em aberto). */
export function pausaStreak(log: PausaLog[], now = new Date()) {
  const days = new Set(log.filter((x) => x.status === 'lida' && x.slot !== 9).map((x) => x.date));
  let d = days.has(ymd(now)) ? now : addDays(now, -1);
  let n = 0;
  while (days.has(ymd(d))) { n++; d = addDays(d, -1); }
  return n;
}

/* ───── Versículos ao longo do dia (só notificação na barra, sem tela cheia) ───── */
export interface VerseNotifCfg { perDay: number; from: string; to: string }
export const VERSE_NOTIF_DEFAULT: VerseNotifCfg = { perDay: 4, from: '08:00', to: '21:00' };
const K_VN = 'vivalo:verse-notif';
export const getVerseNotifCfg = (): VerseNotifCfg => ({ ...VERSE_NOTIF_DEFAULT, ...read<Partial<VerseNotifCfg>>(K_VN, {}) });
export function setVerseNotifCfg(c: VerseNotifCfg) { write(K_VN, c); ping(); }

/** Versículos dos próximos dias em horários espalhados (diferentes do versículo do dia). Texto da Bíblia embutida. */
export async function verseNotifs(days = 5, now = new Date()) {
  const cfg = getVerseNotifCfg();
  const out: { key: string; title: string; body: string; at: Date }[] = [];
  if (cfg.perDay <= 0) return out;
  const a = toMin(cfg.from), b = Math.max(toMin(cfg.to), a + 60);
  const seg = (b - a) / cfg.perDay;
  for (let d = 0; d < days; d++) {
    const date = ymd(addDays(now, d));
    const n = dayNumber(date);
    const used = new Set([((n % REFS.length) + REFS.length) % REFS.length]);
    for (let k = 0; k < cfg.perDay; k++) {
      let i = (n * 7 + 3 + k * 11) % REFS.length;
      while (used.has(i)) i = (i + 1) % REFS.length;
      used.add(i);
      const [, book, chapter, v1, v2 = v1] = REFS[ORDER[i]];
      let s = (n * 131 + k * 977) % 2147483647 || 1;
      const rnd = (s = (s * 16807) % 2147483647) / 2147483647;
      const m = Math.round(a + seg * k + rnd * seg * 0.8);
      const at = parseYmd(date); at.setHours(Math.floor(m / 60), m % 60, 0, 0);
      if (at <= now) continue;
      try {
        const bk = await loadBook(book);
        const text = (bk[chapter - 1] ?? []).slice(v1 - 1, v2).join(' ').trim();
        if (!text) continue;
        out.push({ key: `vn${date}${k}`, title: `📖 ${bookOf(book)?.name ?? ''} ${chapter}:${v1}${v2 !== v1 ? `-${v2}` : ''}`, body: text.length > 230 ? `${text.slice(0, 227)}…` : text, at });
      } catch { /* sem o livro: pula */ }
    }
  }
  return out;
}
