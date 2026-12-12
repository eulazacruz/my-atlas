/* Casa Segura: guias de emergência, checklists, regras de "sozinho(a) em casa", quiz e dicas aleatórias.
   Orientações gerais de segurança doméstica — em emergência real, ligue para os números oficiais. */

export const EMERGENCY = [
  { n: '193', label: 'Bombeiros', hint: 'Gás, fogo, resgate', emoji: '🚒' },
  { n: '192', label: 'SAMU', hint: 'Urgência médica', emoji: '🚑' },
  { n: '190', label: 'Polícia', hint: 'Invasão, ameaça', emoji: '🚓' },
  { n: '199', label: 'Defesa Civil', hint: 'Alagamento, desabamento', emoji: '🌧️' },
  { n: '08007226001', label: 'Disque-Intoxicação', hint: 'Produto químico ou remédio', emoji: '☠️' },
];

export interface Guide { id: string; emoji: string; title: string; call?: string; first: string; doIt: string[]; dont: string[] }

export const GUIDES: Guide[] = [
  {
    id: 'gas', emoji: '🔥', title: 'Cheiro de gás', call: '193',
    first: 'Feche o registro do botijão e abra portas e janelas.',
    doIt: ['Feche o registro do botijão (ou o registro geral do gás encanado)', 'Abra portas e janelas para ventilar', 'Tire as pessoas e os pets do ambiente', 'Se o cheiro continuar forte, saia de casa e ligue 193 já do lado de fora', 'Depois, teste mangueira e regulador com espuma de sabão: bolha = vazamento'],
    dont: ['Não acenda nem apague luzes, interruptores ou tomadas', 'Não use fósforo, isqueiro, vela ou cigarro', 'Não ligue ventilador, exaustor ou qualquer aparelho elétrico', 'Não use o celular dentro do cômodo com cheiro forte: ligue de fora', 'Não procure o vazamento com fogo'],
  },
  {
    id: 'panela', emoji: '🍳', title: 'Fogo na panela', call: '193',
    first: 'Desligue o fogo e abafe com a tampa.',
    doIt: ['Desligue a boca do fogão', 'Tampe a panela com a tampa ou uma assadeira', 'Deixe tampada até esfriar bem', 'Se o fogo passar para o armário, saia e ligue 193'],
    dont: ['Nunca jogue água em óleo pegando fogo', 'Não carregue a panela em chamas', 'Não destampe para "ver se apagou" logo em seguida'],
  },
  {
    id: 'incendio', emoji: '🧯', title: 'Incêndio ou cheiro de queimado', call: '193',
    first: 'Saia de casa e ligue 193.',
    doIt: ['Se for na fiação e for seguro, desligue o disjuntor geral', 'Use o extintor só se o fogo for pequeno e você tiver saída às costas', 'Com fumaça, ande abaixado, perto do chão', 'Feche as portas ao sair para segurar o fogo', 'Combine um ponto de encontro fora de casa'],
    dont: ['Não jogue água em aparelho ou fiação energizada', 'Não volte para buscar objetos', 'Não use elevador'],
  },
  {
    id: 'choque', emoji: '⚡', title: 'Choque elétrico', call: '192',
    first: 'Desligue a energia antes de encostar na pessoa.',
    doIt: ['Desligue o disjuntor ou tire o aparelho da tomada', 'Se não der, afaste a pessoa com objeto seco que não seja de metal (cabo de vassoura de madeira)', 'Ligue 192', 'Se ela não respirar e você souber, comece a massagem cardíaca'],
    dont: ['Não toque na pessoa enquanto ela estiver em contato com a corrente', 'Não use nada molhado ou de metal'],
  },
  {
    id: 'engasgo', emoji: '😮‍💨', title: 'Engasgo', call: '192',
    first: 'Se a pessoa não consegue falar nem tossir, faça a manobra de Heimlich.',
    doIt: ['Se ela tosse forte, incentive a continuar tossindo', 'Se não fala nem respira: fique atrás, punho fechado um pouco acima do umbigo, puxe para dentro e para cima com força', 'Repita até sair ou a pessoa desmaiar', 'Ligue 192 (ou peça para alguém ligar)'],
    dont: ['Não dê água', 'Não tente tirar com os dedos às cegas', 'Não dê tapas nas costas de quem ainda tosse bem'],
  },
  {
    id: 'queimadura', emoji: '🩹', title: 'Queimadura', call: '192',
    first: 'Água corrente fria (não gelada) por 20 minutos.',
    doIt: ['Deixe em água corrente fria por cerca de 20 minutos', 'Tire anéis, pulseiras e relógio antes de inchar', 'Cubra com pano limpo ou plástico filme solto', 'Ligue 192 se for grande, no rosto, mãos, genitais ou em criança'],
    dont: ['Não passe pasta de dente, manteiga, pó de café nem gelo', 'Não estoure bolhas', 'Não arranque roupa grudada na pele'],
  },
  {
    id: 'corte', emoji: '🩸', title: 'Corte com muito sangue', call: '192',
    first: 'Aperte firme com um pano limpo.',
    doIt: ['Faça pressão firme e contínua com pano limpo', 'Se o pano encharcar, coloque outro por cima', 'Eleve o braço ou a perna, se der', 'Ligue 192 se o sangue jorrar ou não parar em 10 minutos'],
    dont: ['Não tire o pano encharcado', 'Não fique levantando o pano para olhar'],
  },
  {
    id: 'convulsao', emoji: '🧠', title: 'Convulsão ou desmaio', call: '192',
    first: 'Proteja a cabeça e afaste objetos.',
    doIt: ['Afaste móveis e objetos', 'Proteja a cabeça com algo macio', 'Quando parar, deite a pessoa de lado', 'Marque o tempo: mais de 5 minutos, ligue 192'],
    dont: ['Não coloque nada na boca da pessoa', 'Não segure os movimentos', 'Não dê água ou remédio durante a crise'],
  },
  {
    id: 'portao', emoji: '🚪', title: 'Alguém no portão / técnico', call: '190',
    first: 'Só abra para quem foi combinado antes.',
    doIt: ['Confirme com a empresa pelo número da conta ou do site, não pelo que a pessoa der', 'Peça crachá e nome, e avise o seu par pelo app', 'Se for entrega, peça para deixar na portaria ou no portão', 'Ao terminar o serviço, confira o que foi mexido (ex.: gás bem conectado)'],
    dont: ['Não diga que está sozinho(a) em casa', 'Não abra para "funcionário" que você não chamou', 'Não deixe ninguém entrar sem alguém da família saber'],
  },
  {
    id: 'luz', emoji: '🔦', title: 'Falta de luz',
    first: 'Use lanterna e tire aparelhos da tomada.',
    doIt: ['Use lanterna ou a luz do celular', 'Tire da tomada TV, computador e micro-ondas (o pico na volta queima)', 'Mantenha a geladeira fechada', 'Avise a distribuidora de energia'],
    dont: ['Não deixe vela acesa sem ninguém olhando ou perto de cortina', 'Não use fogareiro ou churrasqueira dentro de casa'],
  },
  {
    id: 'chuva', emoji: '🌧️', title: 'Alagamento', call: '199',
    first: 'Se a água entrar, desligue o disjuntor geral.',
    doIt: ['Desligue a energia se a água chegar às tomadas', 'Suba documentos e remédios', 'Ligue 199 (Defesa Civil) em risco de desabamento'],
    dont: ['Não ande nem dirija em água de enchente', 'Não mexa em aparelhos molhados ligados'],
  },
  {
    id: 'quimico', emoji: '🧴', title: 'Produto de limpeza ou remédio', call: '08007226001',
    first: 'Ligue para o Disque-Intoxicação: 0800 722 6001.',
    doIt: ['Ventile o ambiente se respirou vapor', 'Ligue 0800 722 6001 com a embalagem na mão', 'Lave a pele ou os olhos com água corrente por 15 minutos'],
    dont: ['Nunca misture água sanitária com outros produtos', 'Não provoque vômito', 'Não guarde produto em garrafa de refrigerante'],
  },
];

export interface CheckItem { id: string; emoji: string; title: string; hint: string; months: number }
export const CHECKS: CheckItem[] = [
  { id: 'espuma', emoji: '🫧', title: 'Teste de espuma no gás', hint: 'Espuma de sabão na mangueira e no regulador: bolha = vazamento', months: 1 },
  { id: 'mangueira', emoji: '🔥', title: 'Validade da mangueira e do regulador', hint: 'A validade vem impressa na mangueira (troca a cada 5 anos)', months: 6 },
  { id: 'extintor', emoji: '🧯', title: 'Extintor no prazo e carregado', hint: 'Ponteiro no verde e data de recarga em dia', months: 12 },
  { id: 'kit', emoji: '🩹', title: 'Kit de primeiros socorros', hint: 'Gaze, esparadrapo, soro, antisséptico, analgésico', months: 6 },
  { id: 'lanterna', emoji: '🔦', title: 'Lanterna e pilhas', hint: 'Teste e deixe num lugar que os dois sabem', months: 3 },
  { id: 'disjuntor', emoji: '⚡', title: 'Disjuntores identificados', hint: 'Saber qual é o geral e qual é o de cada cômodo', months: 24 },
  { id: 'docs', emoji: '📁', title: 'Documentos juntos', hint: 'RG, CPF, certidões e cartões num lugar só', months: 12 },
  { id: 'caixa', emoji: '💧', title: 'Limpeza da caixa d’água', hint: 'A cada 6 meses', months: 6 },
];

export const DEFAULT_RULES = [
  'Abrir o portão só para quem foi avisado antes',
  'Técnico ou entregador: avisar o outro pelo app antes de abrir',
  'Depois de troca de gás, conferir o cheiro e fazer o teste de espuma',
  'Se um não atender em 30 minutos num momento combinado, ligar para alguém próximo',
  'Fogão desligado e registro fechado ao sair de casa por muito tempo',
];

export interface QuizQ { q: string; options: string[]; answer: number; why: string }
export const QUIZ: QuizQ[] = [
  { q: 'Sentiu cheiro forte de gás em casa. O que fazer primeiro?', options: ['Acender a luz para enxergar', 'Fechar o registro e abrir as janelas', 'Ligar o ventilador'], answer: 1, why: 'Interruptor e aparelho elétrico podem soltar faísca.' },
  { q: 'Óleo da panela pegou fogo. Você…', options: ['Joga água', 'Desliga o fogo e tampa a panela', 'Leva a panela para a pia'], answer: 1, why: 'Água em óleo quente espalha o fogo.' },
  { q: 'Queimou a mão no fogão. O melhor é…', options: ['Pasta de dente', 'Gelo direto', 'Água corrente fria por 20 minutos'], answer: 2, why: 'Gelo e pastas pioram a lesão.' },
  { q: 'Qual número chama os Bombeiros?', options: ['190', '193', '192'], answer: 1, why: '193 Bombeiros, 192 SAMU, 190 Polícia.' },
  { q: 'Alguém levou choque e ainda está encostado no fio. Você…', options: ['Puxa a pessoa pela mão', 'Desliga o disjuntor primeiro', 'Joga água'], answer: 1, why: 'Encostar na pessoa passa a corrente para você.' },
  { q: 'Um "técnico da operadora" que você não chamou está no portão. Você…', options: ['Abre, ele está de uniforme', 'Confirma com a empresa pelo número oficial antes', 'Diz que está sozinho(a) e pede para voltar depois'], answer: 1, why: 'Uniforme não prova nada; nunca diga que está só.' },
  { q: 'Como saber se a mangueira do gás está vazando?', options: ['Com um isqueiro perto', 'Passando espuma de sabão', 'Cheirando bem de perto'], answer: 1, why: 'Se fizer bolha, há vazamento.' },
  { q: 'Pessoa engasgada, sem conseguir falar. O que fazer?', options: ['Dar água', 'Manobra de Heimlich', 'Esperar passar'], answer: 1, why: 'Sem falar nem tossir, a via está bloqueada.' },
  { q: 'Água sanitária pode ser misturada com…', options: ['Desinfetante, para limpar melhor', 'Nada: use sozinha', 'Vinagre'], answer: 1, why: 'Misturas soltam gases tóxicos.' },
  { q: 'Durante uma convulsão, você deve…', options: ['Colocar algo na boca', 'Proteger a cabeça e afastar objetos', 'Segurar os braços com força'], answer: 1, why: 'Nada na boca e sem segurar os movimentos.' },
  { q: 'Acabou a luz. O que tirar da tomada?', options: ['Nada', 'Aparelhos eletrônicos', 'Só a geladeira'], answer: 1, why: 'O pico na volta da energia pode queimá-los.' },
  { q: 'Corte sangrando muito e o pano encharcou. Você…', options: ['Tira o pano e olha', 'Coloca outro pano por cima e continua apertando', 'Lava com água e deixa aberto'], answer: 1, why: 'Tirar o pano solta o coágulo que está se formando.' },
];

/** Dicas curtas para as notificações aleatórias. */
export const TIPS = [
  'Cheiro de gás? Não acenda a luz: feche o registro e abra as janelas.',
  'Óleo pegou fogo? Desligue e tampe a panela. Nunca jogue água.',
  'Queimadura: água corrente fria por 20 minutos. Nada de pasta de dente.',
  '193 Bombeiros · 192 SAMU · 190 Polícia. Vale saber de cor.',
  'Técnico que você não chamou? Confirme com a empresa antes de abrir.',
  'Nunca diga a estranhos que está sozinho(a) em casa.',
  'Depois de trocar o gás, faça o teste de espuma na mangueira.',
  'A mangueira do gás tem validade impressa. Já conferiu a sua?',
  'Choque elétrico: desligue o disjuntor antes de tocar na pessoa.',
  'Engasgo sem conseguir falar: manobra de Heimlich e ligue 192.',
  'Água sanitária não se mistura com nada.',
  'Vela acesa? Longe de cortinas e nunca sem ninguém olhando.',
  'Acabou a luz? Tire os eletrônicos da tomada.',
  'Você sabe onde fica o disjuntor geral da casa?',
  'Fumaça em casa: ande abaixado, perto do chão, e saia.',
  'Saindo de casa por muito tempo? Feche o registro do gás.',
  'Produto químico ingerido: 0800 722 6001, com a embalagem na mão.',
  'Combine com seu par um ponto de encontro fora de casa em emergência.',
  'Convulsão: proteja a cabeça e não coloque nada na boca.',
  'Corte sangrando: aperte firme com pano limpo e não fique olhando.',
];

export interface CasaCfg { tipsPerWeek: number; checks: Record<string, string>; rules: string[] }
export const CASA_DEFAULT: CasaCfg = { tipsPerWeek: 2, checks: {}, rules: DEFAULT_RULES };

/** Pseudoaleatório estável (mesma semente → mesmo número). */
export function seeded(seed: number) {
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Acertos do quiz (ficam no aparelho; contam no caminho de conquistas). */
export const quizScore = () => { try { return Number(localStorage.getItem('vivalo:casa-quiz') || 0); } catch { return 0; } };
export const addQuizPoint = () => { try { localStorage.setItem('vivalo:casa-quiz', String(quizScore() + 1)); window.dispatchEvent(new Event('vivalo:casa')); } catch { /* noop */ } };
