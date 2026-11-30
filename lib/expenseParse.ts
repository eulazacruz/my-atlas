/* Lê uma nota livre (ex.: do Google Keep) e transforma em lançamentos.
   Entende linhas como "Mercado 45,90", "12/11 uber R$ 23", "- farmácia 30", "Salário +2.500",
   cabeçalhos de data ("Segunda 12/11", "Ontem:") que valem para as linhas de baixo,
   e totais ("Total: 300") que são ignorados. */
import { ymd } from './utils';

export interface ParsedTx { line: string; description: string; amount: number; type: 'income' | 'expense'; category: string; date: string; ok: boolean }

const CAT_WORDS: [string, RegExp][] = [
  ['Mercado', /mercad|supermerc|atacad|assa[ií]|carrefour|padaria|p[aã]o|feira|a[çc]ougue|hortifr|ifood|lanche|comida|restaurante|pizza|hamb[uú]rg|a[çc]a[ií]|caf[eé]|almo[çc]o|janta/i],
  ['Transporte', /uber|99|t[aá]xi|gasolina|combust|posto|[oô]nibus|passagem|estacion|ped[aá]gio|metr[oô]|moto|carro|oficina|pneu/i],
  ['Contas', /luz|energia|[aá]gua|internet|wi-?fi|telefone|celular|conta|boleto|aluguel|condom[ií]nio|iptu|ipva|fatura|cart[aã]o|netflix|spotify|assinatura|streaming|plano/i],
  ['Casa', /casa|m[oó]vel|limpeza|detergente|sab[aã]o|g[aá]s|reforma|material|ferramenta|cama|cozinha/i],
  ['Saúde', /farm[aá]cia|rem[eé]dio|m[eé]dic|consulta|exame|dentista|academia|hospital|psic[oó]log/i],
  ['Pet', /pet|ra[çc][aã]o|veterin|banho e tosa|petshop|cachorr|gato/i],
  ['Lazer', /cinema|show|viagem|passeio|praia|bar|cerveja|jogo|presente|roupa|shopping|sorvete|lazer/i],
  ['Dízimo', /d[ií]zimo/i],
  ['Oferta', /oferta/i],
  ['Igreja', /igreja|culto|retiro|miss[oõ]es/i],
];
const INCOME = /sal[aá]rio|recebi|receb|entrada|pix recebido|renda|freela|vendi|venda|reembolso|\+\s*r?\$?\s*\d/i;
const SKIP = /^\s*(total|subtotal|saldo|sobrou|resta|soma)\b/i;
const MONTHS: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

export function guessCategory(text: string) {
  for (const [c, re] of CAT_WORDS) if (re.test(text)) return c;
  return 'Outros';
}

function toNumber(raw: string) {
  let s = raw.replace(/[^\d.,]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lastComma > -1) s = s.replace(/\./g, '').replace(',', '.');
  else if (lastDot > -1 && s.length - lastDot - 1 === 3 && s.split('.').length >= 2) s = s.replace(/\./g, ''); // 1.500 = mil e quinhentos
  return Number(s);
}

function dateIn(text: string, now: Date): { date: string; rest: string } | null {
  const t = text;
  if (/\bhoje\b/i.test(t)) return { date: ymd(now), rest: t.replace(/\bhoje\b:?/i, '') };
  if (/\bontem\b/i.test(t)) { const d = new Date(now); d.setDate(d.getDate() - 1); return { date: ymd(d), rest: t.replace(/\bontem\b:?/i, '') }; }
  if (/\banteontem\b/i.test(t)) { const d = new Date(now); d.setDate(d.getDate() - 2); return { date: ymd(d), rest: t.replace(/\banteontem\b:?/i, '') }; }
  let m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
  if (m) {
    const dd = Number(m[1]), mm = Number(m[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      let yy = m[3] ? Number(m[3]) : now.getFullYear();
      if (yy < 100) yy += 2000;
      const d = new Date(yy, mm - 1, dd);
      if (!m[3] && d.getTime() - now.getTime() > 45 * 864e5) d.setFullYear(yy - 1); // "28/12" lido em janeiro = ano passado
      return { date: ymd(d), rest: t.replace(m[0], ' ') };
    }
  }
  m = t.match(/\b(\d{1,2})\s*(?:de\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?/i);
  if (m) {
    const d = new Date(now.getFullYear(), MONTHS[m[2].toLowerCase()] - 1, Number(m[1]));
    return { date: ymd(d), rest: t.replace(m[0], ' ') };
  }
  return null;
}

export function parseExpenses(text: string, now = new Date()): ParsedTx[] {
  const out: ParsedTx[] = [];
  let ctxDate = ymd(now);
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.replace(/^[\s\-–•*☐☑✅✔️·>]+|\[[ xX]\]/g, '').trim();
    if (!line || SKIP.test(line)) continue;
    const d = dateIn(line, now);
    let rest = d ? d.rest : line;
    // valores: R$ 1.234,56 | 45,90 | 45 | 45 reais | 45k
    const money = [...rest.matchAll(/([+-])?\s*(?:r\$\s*)?(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?(?!\d)|\d+[.,]\d{1,2}(?!\d)|\d+)\s*(k|mil|reais|real)?/gi)]
      .filter((x) => /\d/.test(x[2]) && !(x[0].trim().length <= 2 && Number(x[2]) < 1));
    if (!money.length) {
      // linha só com data = cabeçalho do dia
      if (d && rest.replace(/[^a-zà-ú]/gi, '').length < 14) ctxDate = d.date;
      continue;
    }
    const pick = money[money.length - 1];
    let amount = toNumber(pick[2]);
    if (/k|mil/i.test(pick[3] ?? '')) amount *= 1000;
    if (!isFinite(amount) || amount <= 0) continue;
    rest = rest.replace(pick[0], ' ');
    const description = rest.replace(/r\$|reais|=|:|\(|\)|\s{2,}/gi, ' ').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '').replace(/\s{2,}/g, ' ').trim();
    const income = pick[1] === '+' || INCOME.test(rawLine);
    const desc = description ? description[0].toUpperCase() + description.slice(1) : income ? 'Entrada' : 'Gasto';
    out.push({ line: rawLine.trim(), description: desc, amount: Math.round(amount * 100) / 100, type: income ? 'income' : 'expense', category: income ? 'Outros' : guessCategory(desc), date: d?.date ?? ctxDate, ok: true });
  }
  return out;
}
