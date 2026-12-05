/* Coach sem IA: reconhece padrões de linguagem em português e conduz com perguntas.
   Tudo roda no celular; nada é enviado para fora. */

export type HitKind = 'generalizacao' | 'rotulo' | 'leitura' | 'acusacao' | 'desprezo' | 'exigencia' | 'comparacao' | 'ultimato' | 'defensiva' | 'muro' | 'catastrofe' | 'personalizacao' | 'intensidade' | 'sentimento-julgamento';
export interface Pattern { kind: HitKind; re: RegExp; label: string; why: string; tip: string }
export interface Hit { start: number; end: number; text: string; p: Pattern }
export interface Good { label: string; text: string }

const NEG = 'egoista|irresponsavel|preguicos[oa]|chat[oa]|insuportavel|imatur[oa]|egocentric[oa]|louc[oa]|ridicul[oa]|burr[oa]|idiota|gross[oa]|fri[oa]|ingrat[oa]|mentiros[oa]|fals[oa]|desorganizad[oa]|esquecid[oa]|ciument[oa]|exagerad[oa]|dramatic[oa]|infantil|insensivel|folgad[oa]|relaxad[oa]|incompetente|inutil|mimad[oa]|teimos[oa]|grudent[oa]|carente|controlador[a]?|possessiv[oa]|arrogante|orgulhos[oa]|ignorante|bob[oa]|sem nocao|sem graca|desligad[oa]|lerd[oa]|lent[oa]|grossa';

export const PATTERNS: Pattern[] = [
  { kind: 'generalizacao', re: /\b(voce|vc|tu)\s+(sempre|nunca|jamais)\b/g, label: 'Generalização', why: '"Sempre" e "nunca" quase nunca são literais. O outro vai buscar a exceção e a conversa vira disputa de memória.', tip: 'Fale do episódio: "ontem, quando…".' },
  { kind: 'generalizacao', re: /\b(toda vez|toda hora|todo santo dia|todo dia|o tempo todo|nada que eu|ninguem)\b/g, label: 'Palavra absoluta', why: 'Absolutos aumentam o problema e dão ao outro algo fácil de contestar.', tip: 'Troque por "às vezes", "nas últimas semanas" ou cite o fato.' },
  { kind: 'rotulo', re: new RegExp(`\\b(voce|vc|tu)\\s+(e|es|ta|esta|fica|virou|anda)\\s+(muito\\s+|tao\\s+|mo\\s+|mt\\s+|um\\s+|uma\\s+|bem\\s+)?(${NEG})\\b`, 'g'), label: 'Rótulo / crítica de caráter', why: 'Ataca quem a pessoa é, não o que ela fez. Gera defesa imediata (é um dos "4 cavaleiros").', tip: 'Descreva o comportamento: "quando você deixou… eu senti…".' },
  { kind: 'leitura', re: /\b(voce|vc|tu)\s+(so\s+)?(quer|queria|acha|pensa|nao liga|nao se importa|nem liga|nem se importa|faz de proposito|fez de proposito|gosta de me|adora me)\b/g, label: 'Leitura mental', why: 'Afirma o que se passa na cabeça do outro. Pode estar certo — mas é suposição até ser perguntado.', tip: 'Transforme em pergunta: "você quer…?" / "é isso que você pensa?".' },
  { kind: 'leitura', re: /\b(eu sei que voce|eu sei que vc|ta na cara que|e obvio que voce|claro que voce)\b/g, label: 'Certeza sobre o outro', why: 'Trata uma interpretação como fato comprovado.', tip: 'Use "parece pra mim que… é isso?".' },
  { kind: 'sentimento-julgamento', re: /\b(eu\s+)?(sinto|senti)\s+que\s+(voce|vc|tu)\b/g, label: 'Sentimento que é interpretação', why: '"Sinto que você não liga" não é um sentimento — é uma conclusão sobre o outro.', tip: 'Diga o sentimento puro: "eu me senti sozinho(a)".' },
  { kind: 'acusacao', re: /\b(por que|pq|porque)\s+(voce|vc|tu)\s+(nao|nunca|sempre|so|fez|faz)\b/g, label: 'Pergunta que acusa', why: '"Por que você não…?" soa como cobrança e pede uma defesa, não uma resposta.', tip: 'Troque por "o que aconteceu?" ou "o que te impediu?".' },
  { kind: 'desprezo', re: /\b(claro,?\s*ne|parabens|que surpresa|grande coisa|ta bom,?\s*ne|aham sei|sei sei|como sempre|obrigad[oa] por nada|nossa,?\s*que novidade|que maravilha,?\s*ne|tipico|so podia)\b/g, label: 'Ironia / desprezo', why: 'Ironia comunica superioridade. É o padrão mais corrosivo em relações.', tip: 'Diga diretamente o que incomodou, sem sarcasmo.' },
  { kind: 'exigencia', re: /\b(voce|vc|tu)\s+(tem que|tem de|tinha que|precisa|deveria|devia|era pra)\b/g, label: 'Exigência', why: 'Ordens despertam resistência, mesmo quando o pedido é justo.', tip: 'Faça um pedido: "você pode…?" / "eu gostaria que…".' },
  { kind: 'comparacao', re: /\b(igual (a|o|ao|à) (sua|seu|tua|teu) (mae|pai|ex|irma|irmao)|(sua|seu) ex|o marido d[ae]|a mulher d[oe]|o namorado d[ae]|a namorada d[oe]|diferente d[oe] fulan[oa])\b/g, label: 'Comparação', why: 'Comparar com outras pessoas fere e desvia do assunto.', tip: 'Fale só sobre vocês dois e do que você precisa.' },
  { kind: 'ultimato', re: /\b(ultima vez|cansei|chega|desisto|acabou|vou embora|termina(r)?|se voce nao .{0,40} eu (vou|nunca))\b/g, label: 'Ultimato / ameaça', why: 'Ameaças no calor da briga criam medo e insegurança que ficam depois.', tip: 'Diga o quanto isso é importante, sem ameaçar: "isso é muito sério pra mim".' },
  { kind: 'defensiva', re: /\b(mas voce tambem|mas vc tambem|e voce que|e vc que|voce que comecou|vc que comecou|a culpa e (sua|tua)|eu nao fiz nada|nao fiz nada demais|ue, ?mas)\b/g, label: 'Defensividade', why: 'Devolver a culpa impede o outro de se sentir ouvido.', tip: 'Reconheça uma parte primeiro: "você tem razão em…".' },
  { kind: 'muro', re: /\b(esquece|deixa pra la|deixa quieto|tanto faz|faz o que quiser|nao quero falar|nao vou falar mais nada|que seja)\b/g, label: 'Muro de silêncio', why: 'Encerrar a conversa assim deixa o problema guardado e o outro sem resposta.', tip: 'Se precisa de pausa, combine: "preciso de 20 minutos e volto".' },
  { kind: 'catastrofe', re: /\b(nunca vai mudar|nao tem jeito|vai dar tudo errado|sempre vai ser assim|acabou tudo|nao aguento mais|tudo errado)\b/g, label: 'Catastrofização', why: 'Projeta o pior como certo e tira a esperança da conversa.', tip: 'Fale do agora e do próximo passo possível.' },
  { kind: 'personalizacao', re: /\b(e culpa minha|tudo eu|so eu|deve ser por minha causa|eu sou o problema|eu estrago tudo)\b/g, label: 'Personalização', why: 'Assume toda a responsabilidade (ou injustiça) para si.', tip: 'Separe sua parte da parte das circunstâncias.' },
];

const GOOD: { re: RegExp; label: string }[] = [
  { re: /\beu\s+(me\s+)?(senti|sinto|fiquei|estou|to)\s+(triste|magoad[oa]|chatead[oa]|preocupad[oa]|sozinh[oa]|insegur[oa]|frustrad[oa]|com medo|ansios[oa]|cansad[oa]|expost[oa]|irritad[oa]|desrespeitad[oa])/g, label: 'Fala do próprio sentimento' },
  { re: /\b(eu preciso|preciso de|e importante pra mim|e importante para mim)\b/g, label: 'Diz a necessidade' },
  { re: /\b(voce pode|vc pode|podemos|a gente pode|voce poderia|topa|que tal)\b/g, label: 'Faz um pedido' },
  { re: /\b(desculpa|me desculpe|perdao|foi mal|errei)\b/g, label: 'Assume responsabilidade' },
  { re: /\b(entendo|entendi|faz sentido|voce tem razao|vc tem razao)\b/g, label: 'Valida o outro' },
  { re: /\b(quando voce|quando vc)\s+\w+/g, label: 'Descreve um momento concreto' },
  { re: /\b(o que voce quis dizer|voce quis dizer|e isso que voce|me explica)\b/g, label: 'Checa antes de supor' },
  { re: /\b(obrigad[oa]|te amo|admiro)\b/g, label: 'Carinho / apreciação' },
];

/** Normaliza mantendo o mesmo tamanho (para marcar trechos no texto original). */
function norm1(s: string) {
  let out = '';
  for (const ch of s) {
    const base = (ch.normalize('NFD')[0] ?? ch).toLowerCase();
    out += ch.length === 1 && base.length === 1 ? base : ' '; // 1 posição por caractere (emojis viram espaço)
  }
  return out;
}

export function analyze(text: string): { hits: Hit[]; good: Good[]; intensity: string[]; score: number } {
  const chars = Array.from(text);
  const n = norm1(text);
  const hits: Hit[] = [];
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.re.exec(n))) {
      const start = m.index, end = m.index + m[0].length;
      if (!hits.some((h) => start < h.end && end > h.start)) hits.push({ start, end, text: chars.slice(start, end).join(''), p });
      if (m[0].length === 0) p.re.lastIndex++;
    }
  }
  hits.sort((a, b) => a.start - b.start);
  const good: Good[] = [];
  for (const g of GOOD) {
    g.re.lastIndex = 0;
    const m = g.re.exec(n);
    if (m) good.push({ label: g.label, text: chars.slice(m.index, m.index + m[0].length).join('') });
  }
  const intensity: string[] = [];
  if (/[!?]{3,}/.test(text)) intensity.push('Muitas exclamações/interrogações aumentam o tom.');
  if (/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{5,}\b/.test(text)) intensity.push('Palavras em CAIXA ALTA soam como grito.');
  const score = Math.max(0, Math.min(100, 70 - hits.length * 14 + good.length * 8 - intensity.length * 6));
  return { hits, good, intensity, score };
}

/** Pontos de checagem sugeridos para uma mensagem RECEBIDA. */
export function receivedHints(text: string): string[] {
  const n = norm1(text).trim();
  const out: string[] = [];
  if (n.length <= 12) out.push('Mensagens curtas não trazem tom. A leitura de "seco" ou "bravo" é sua, não do texto.');
  if (/\?/.test(n)) out.push('É uma pergunta. Pode ser só curiosidade — responda a pergunta antes de responder ao "tom".');
  if (/\b(depois|mais tarde|agora nao|hoje nao)\b/.test(n)) out.push('É sobre o momento, não necessariamente sobre você ou o assunto.');
  if (/(^|\s)(tanto faz|ok|blz|beleza|ta|ta bom|certo)(\s|[.!]|$)/.test(n) || /👍/.test(text)) out.push('Respostas neutras costumam significar concordância ou cansaço — confirme antes de concluir.');
  if (/\b(sempre|nunca)\b/.test(n)) out.push('Há uma generalização: por trás dela normalmente existe um episódio específico que incomodou.');
  if (/(precisamos conversar|a gente precisa conversar|temos que conversar)/.test(n)) out.push('O assunto ainda é desconhecido. Evite imaginar o pior; pergunte o tema.');
  if (!out.length) out.push('Leia de novo devagar e anote só o que está escrito, sem completar.');
  return out;
}

export const SWAPS: [string, string][] = [
  ['Você nunca me escuta.', 'Ontem, quando falei do trabalho, senti que não fui ouvido(a). Pode me dar 10 minutos hoje?'],
  ['Você é egoísta.', 'Quando você decidiu o fim de semana sem me perguntar, eu me senti de lado.'],
  ['Por que você não me avisou?', 'O que aconteceu? Fiquei preocupado(a) sem notícia.'],
  ['Você só pensa em você.', 'Eu preciso sentir que minhas vontades também contam. Podemos decidir juntos?'],
  ['Você tem que mudar isso.', 'Isso é importante pra mim. Você topa a gente tentar de outro jeito?'],
  ['Esquece, deixa pra lá.', 'Estou muito nervoso(a) agora. Preciso de 20 minutos e volto pra conversar.'],
  ['Você sempre chega atrasado.', 'Hoje você chegou uma hora depois e eu fiquei esperando. Consegue me avisar da próxima vez?'],
  ['Claro, né, como sempre.', 'Isso me chateou. Posso te explicar por quê?'],
  ['Você não liga pra mim.', 'Tenho me sentido sozinho(a) nessa semana. Sinto falta de tempo nosso.'],
  ['Você fez de propósito.', 'Quero entender: o que te levou a fazer isso?'],
  ['A culpa é sua.', 'Acho que nós dois contribuímos. Minha parte foi…'],
  ['Você deveria saber o que eu quero.', 'Eu não falei antes, então vou falar agora: eu gostaria que…'],
];

export function buildCnv(o: { fato: string; sinto: string; preciso: string; pedido: string }) {
  const f = o.fato.trim().replace(/[.!]+$/, ''), s = o.sinto.trim().replace(/[.!]+$/, ''), n = o.preciso.trim().replace(/[.!]+$/, ''), p = o.pedido.trim().replace(/[.!?]+$/, '');
  const parts: string[] = [];
  if (f) parts.push(`Quando ${f.replace(/^quando\s+/i, '')}`);
  if (s) parts.push(`eu me senti ${s.replace(/^(eu\s+)?(me\s+)?(senti|sinto)\s+/i, '')}`);
  if (n) parts.push(`porque ${n.replace(/^(porque|pois)\s+/i, '')}`);
  let txt = parts.join(', ');
  if (txt) txt += '.';
  if (p) txt += `${txt ? ' ' : ''}${p.charAt(0).toUpperCase()}${p.slice(1)}?`;
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export const FEELINGS = ['triste', 'magoado(a)', 'preocupado(a)', 'sozinho(a)', 'inseguro(a)', 'frustrado(a)', 'exposto(a)', 'desrespeitado(a)', 'cansado(a)', 'ansioso(a)', 'com medo', 'irritado(a)', 'confuso(a)', 'desvalorizado(a)', 'sobrecarregado(a)'];
export const NEEDS = ['ser ouvido(a)', 'respeito', 'segurança', 'parceria', 'previsibilidade', 'carinho', 'reconhecimento', 'descanso', 'privacidade', 'confiança', 'tempo juntos', 'clareza', 'ajuda prática', 'leveza'];
