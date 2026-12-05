/* Cenários de treino por voz: o app fala a parte da outra pessoa e você responde em voz alta. */
export type Check = 'sentimento' | 'pergunta' | 'valida' | 'pedido' | 'desculpa' | 'fato' | 'proposta' | 'agradece' | 'limite' | 'nome' | 'valor';
export interface Turn { say: string; hint: string; want: Check[] }
export interface VoiceScene { id: string; area: 'casal' | 'trabalho' | 'network'; emoji: string; title: string; ctx: string; who: string; pitch?: number; turns: Turn[] }

const nrm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const CHECKS: Record<Check, { label: string; re: RegExp; tip: string }> = {
  sentimento: { label: 'Falou do que sentiu', re: /\beu\s+(me\s+)?(senti|sinto|fiquei|estou|to|ando)\b|\b(chatead|magoad|preocupad|triste|frustrad|insegur|sobrecarregad|ansios)/, tip: 'Diga o que você sentiu: "eu me senti…".' },
  pergunta: { label: 'Fez uma pergunta aberta', re: /\b(como|o que|por que|qual|quais|me conta|me explica)\b.*\?|\?/, tip: 'Pergunte para entender: "como você viu isso?".' },
  valida: { label: 'Validou o outro', re: /\b(entendo|entendi|faz sentido|voce tem razao|imagino|compreendo|deve ter sido|percebo)\b/, tip: 'Mostre que entendeu: "faz sentido você se sentir assim".' },
  pedido: { label: 'Fez um pedido claro', re: /\b(voce pode|poderia|podemos|a gente pode|gostaria que|queria pedir|topa|que tal)\b/, tip: 'Termine com um pedido concreto.' },
  desculpa: { label: 'Assumiu sua parte', re: /\b(desculpa|desculpe|perdao|foi mal|errei|minha parte|eu deveria)\b/, tip: 'Reconheça sua parte, sem "mas".' },
  fato: { label: 'Citou um fato concreto', re: /\b(ontem|hoje|semana passada|na reuniao|quando voce|no dia|ultim[oa]s?|esse mes|nos ultimos)\b|\d/, tip: 'Use um exemplo específico, não "sempre".' },
  proposta: { label: 'Trouxe uma proposta', re: /\b(proponho|sugiro|minha ideia|podemos fazer|que tal|vamos|uma opcao|alternativa)\b/, tip: 'Traga uma saída: "proponho que…".' },
  agradece: { label: 'Agradeceu', re: /\b(obrigad|agradeco|valeu|grato|grata)\b/, tip: 'Agradeça o tempo ou a abertura.' },
  limite: { label: 'Colocou um limite com respeito', re: /\b(nao consigo|nao posso|nao vou|preciso que|nao da pra|meu limite)\b/, tip: 'Diga com calma o que não dá: "não consigo…, mas posso…".' },
  nome: { label: 'Usou o nome da pessoa', re: /\b(ana|carlos|marina|paulo|rafael|julia|fernanda|lucas)\b/, tip: 'Usar o nome cria conexão.' },
  valor: { label: 'Mostrou valor/resultado', re: /\b(resultado|aumentei|reduzi|entreguei|cresci|ajudei|consegui|%|por cento|meta)\b/, tip: 'Traga um número ou resultado concreto.' },
};
export function checkTurn(text: string, want: Check[]) {
  const n = nrm(text);
  return want.map((w) => ({ w, ok: CHECKS[w].re.test(n) }));
}

export const VOICE_SCENES: VoiceScene[] = [
  { id: 'post', area: 'casal', emoji: '📱', title: 'O post que incomodou', who: 'Seu par', ctx: 'Seu par postou algo nos stories que pode ser mal interpretado.', turns: [
    { say: 'Oi amor, você parece meio estranho. Aconteceu alguma coisa?', hint: 'Fale do fato e do que você sentiu, sem acusar.', want: ['fato', 'sentimento'] },
    { say: 'Ah, mas foi só uma brincadeira. Você está exagerando.', hint: 'Valide a intenção e explique o impacto. Não entre na defensiva.', want: ['valida', 'sentimento'] },
    { say: 'Tá, e o que você quer que eu faça agora?', hint: 'Faça um pedido concreto para o futuro.', want: ['pedido'] },
  ] },
  { id: 'atraso', area: 'casal', emoji: '⏰', title: 'Atrasou sem avisar', who: 'Seu par', ctx: 'Vocês combinaram às 20h e seu par chegou às 21h sem avisar.', turns: [
    { say: 'Cheguei! Nossa, que trânsito…', hint: 'Diga como se sentiu e pergunte o que aconteceu.', want: ['sentimento', 'pergunta'] },
    { say: 'Meu celular descarregou, não tinha como avisar.', hint: 'Valide e proponha uma solução para a próxima vez.', want: ['valida', 'pedido'] },
  ] },
  { id: 'erro-meu', area: 'casal', emoji: '🩹', title: 'Eu errei', who: 'Seu par', ctx: 'Você esqueceu um compromisso importante do seu par.', turns: [
    { say: 'Você esqueceu de novo. Era importante pra mim.', hint: 'Assuma sem justificar e valide o sentimento.', want: ['desculpa', 'valida'] },
    { say: 'Parece que minhas coisas nunca são prioridade.', hint: 'Não discuta o "nunca". Pergunte e proponha algo concreto.', want: ['pergunta', 'proposta'] },
  ] },
  { id: 'dinheiro', area: 'casal', emoji: '💳', title: 'Conversa sobre gastos', who: 'Seu par', ctx: 'Vocês precisam conversar sobre gastos que passaram do combinado.', turns: [
    { say: 'Você queria falar sobre dinheiro? Lá vem bronca…', hint: 'Tire o clima de bronca: fale de "nós" e do que sente.', want: ['sentimento', 'valida'] },
    { say: 'Eu sei que gastei, mas também mereço umas coisas.', hint: 'Valide e proponha um combinado.', want: ['valida', 'proposta'] },
  ] },
  { id: 'feedback', area: 'trabalho', emoji: '🎯', title: 'Feedback difícil', who: 'Colaborador', pitch: 0.9, ctx: 'Um colaborador vem atrasando entregas. Você vai conversar.', turns: [
    { say: 'Oi, você queria falar comigo?', hint: 'Diga o propósito e cite um fato concreto.', want: ['fato'] },
    { say: 'Mas eu estou fazendo o meu melhor, a equipe está sobrecarregada.', hint: 'Valide e pergunte o que está atrapalhando.', want: ['valida', 'pergunta'] },
    { say: 'Não sei o que fazer para melhorar.', hint: 'Proponha um próximo passo concreto e combine uma data.', want: ['proposta', 'fato'] },
  ] },
  { id: 'aumento', area: 'trabalho', emoji: '📈', title: 'Pedir aumento', who: 'Gestor', pitch: 0.85, ctx: 'Você vai pedir um aumento ao seu gestor.', turns: [
    { say: 'Pode falar, sobre o que você quer conversar?', hint: 'Agradeça o tempo e mostre resultados concretos.', want: ['agradece', 'valor'] },
    { say: 'Entendo, mas o orçamento está apertado este ano.', hint: 'Valide e traga uma proposta alternativa.', want: ['valida', 'proposta'] },
  ] },
  { id: 'nao', area: 'trabalho', emoji: '✋', title: 'Dizer não ao chefe', who: 'Gestor', pitch: 0.85, ctx: 'Seu gestor pediu mais uma demanda urgente e você já está no limite.', turns: [
    { say: 'Preciso que você pegue esse projeto novo até sexta.', hint: 'Coloque um limite com respeito e ofereça alternativa.', want: ['limite', 'proposta'] },
    { say: 'Mas é prioridade da diretoria.', hint: 'Valide e peça ajuda para priorizar.', want: ['valida', 'pergunta'] },
  ] },
  { id: 'apresentar', area: 'network', emoji: '🤝', title: 'Puxar conversa num evento', who: 'Ana', pitch: 1.1, ctx: 'Num evento, você se aproxima de Ana, que trabalha numa empresa que você admira.', turns: [
    { say: 'Oi! Tudo bem? Acho que ainda não nos conhecemos.', hint: 'Apresente-se em uma frase e faça uma pergunta sobre ela.', want: ['pergunta'] },
    { say: 'Eu trabalho com operações na área de tecnologia. E você?', hint: 'Use o nome dela, fale do que você faz e mostre interesse genuíno.', want: ['nome', 'pergunta'] },
    { say: 'Legal! Foi muito bom conversar.', hint: 'Agradeça e proponha manter contato de forma concreta.', want: ['agradece', 'proposta'] },
  ] },
  { id: 'indicacao', area: 'network', emoji: '📨', title: 'Pedir uma indicação', who: 'Carlos', pitch: 0.95, ctx: 'Carlos é um ex-colega que conhece o gestor de uma vaga que você quer.', turns: [
    { say: 'E aí, quanto tempo! Como você está?', hint: 'Seja caloroso, use o nome e pergunte dele antes de pedir.', want: ['nome', 'pergunta'] },
    { say: 'Tudo ótimo por aqui. E o que te traz?', hint: 'Faça o pedido claro e mostre por que você é uma boa indicação.', want: ['pedido', 'valor'] },
  ] },
];

export const PITCH_TOPICS = [
  'Apresente-se em 30 segundos para alguém num evento.',
  'Explique o que você faz no trabalho para alguém de fora da área.',
  'Conte uma conquista recente usando situação, ação e resultado.',
  'Convença alguém a ler o seu livro favorito.',
  'Faça um brinde de aniversário de casamento.',
  'Apresente uma ideia de melhoria para a sua equipe.',
  'Dê um testemunho de algo que Deus fez na sua vida.',
  'Explique um versículo como se fosse para um adolescente.',
  'Responda: "fale sobre você" numa entrevista de emprego.',
  'Defenda por que vale a pena ter uma reserva de emergência.',
];
export const PITCH_PARTS = [
  { k: 'quem', q: 'Quem sou eu', ph: 'Sou a Ana, analista de marketing…' },
  { k: 'oque', q: 'O que eu faço', ph: 'Lidero uma equipe de… que…' },
  { k: 'paraquem', q: 'Para quem / qual problema resolvo', ph: 'Ajudo empresas a…' },
  { k: 'prova', q: 'Uma prova (resultado)', ph: 'No último trimestre, reduzimos… em 20%' },
  { k: 'cta', q: 'O convite (próximo passo)', ph: 'Adoraria trocar uma ideia sobre…' },
];
