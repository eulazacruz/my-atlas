/* Autoavaliações do Crescer. São ferramentas de conversa, não diagnóstico. Itens originais. */
export interface TestItem { t: string; k: string; rev?: boolean }
export interface TestDef {
  id: string; title: string; emoji: string; intro: string;
  kind: 'likert' | 'pair';
  items?: TestItem[];
  pairs?: [TestItem, TestItem][];
  result: Record<string, { name: string; desc: string; tip: string }>;
}

export const LOVE: TestDef = {
  id: 'love', title: 'Como me sinto amado(a)', emoji: '💝', kind: 'pair',
  intro: 'Em cada par, escolha o que te faria se sentir mais amado(a). Não existe certo.',
  pairs: [
    [{ t: 'Ouvir "tenho orgulho de você"', k: 'palavras' }, { t: 'Um abraço demorado', k: 'toque' }],
    [{ t: 'Uma tarde inteira juntos, sem celular', k: 'tempo' }, { t: 'Ele(a) resolver algo que eu estava adiando', k: 'servico' }],
    [{ t: 'Um presentinho inesperado', k: 'presente' }, { t: 'Um bilhete carinhoso', k: 'palavras' }],
    [{ t: 'Andar de mãos dadas', k: 'toque' }, { t: 'Uma conversa longa e atenta', k: 'tempo' }],
    [{ t: 'Fazer o café da manhã pra mim', k: 'servico' }, { t: 'Trazer algo que lembrou de mim', k: 'presente' }],
    [{ t: 'Elogio na frente dos outros', k: 'palavras' }, { t: 'Passear juntos no fim de semana', k: 'tempo' }],
    [{ t: 'Cafuné', k: 'toque' }, { t: 'Lavar a louça sem eu pedir', k: 'servico' }],
    [{ t: 'Uma surpresa planejada', k: 'presente' }, { t: 'Um beijo ao chegar em casa', k: 'toque' }],
    [{ t: 'Mensagem no meio do dia dizendo que pensou em mim', k: 'palavras' }, { t: 'Ele(a) cuidar de uma tarefa minha num dia corrido', k: 'servico' }],
    [{ t: 'Um jantar a dois só nosso', k: 'tempo' }, { t: 'Ganhar algo que eu queria há tempos', k: 'presente' }],
    [{ t: 'Ouvir "você é importante pra mim"', k: 'palavras' }, { t: 'Ficar abraçados vendo série', k: 'toque' }],
    [{ t: 'Ele(a) organizar algo da casa pensando em mim', k: 'servico' }, { t: 'Fazer uma atividade nova juntos', k: 'tempo' }],
    [{ t: 'Um mimo simples na volta do trabalho', k: 'presente' }, { t: 'Ser reconhecido(a) pelo esforço', k: 'palavras' }],
    [{ t: 'Massagem depois de um dia cansativo', k: 'toque' }, { t: 'Uma lembrança de viagem', k: 'presente' }],
    [{ t: 'Tempo de qualidade antes de dormir', k: 'tempo' }, { t: 'Ele(a) me ajudar num projeto meu', k: 'servico' }],
  ],
  result: {
    palavras: { name: 'Palavras de afirmação', desc: 'Elogios, reconhecimento e frases de carinho enchem seu tanque.', tip: 'Para o par: diga em voz alta o que admira, com frequência e de forma específica.' },
    tempo: { name: 'Tempo de qualidade', desc: 'Atenção total e presença valem mais que qualquer coisa.', tip: 'Para o par: momentos sem celular, olho no olho, conversas sem pressa.' },
    toque: { name: 'Toque físico', desc: 'Abraço, mão dada e carinho comunicam amor direto.', tip: 'Para o par: toques pequenos e frequentes ao longo do dia.' },
    servico: { name: 'Atos de serviço', desc: 'Ações práticas que aliviam sua carga dizem "eu te amo".', tip: 'Para o par: resolver algo sem precisar pedir.' },
    presente: { name: 'Presentes', desc: 'Lembranças concretas mostram que você esteve no pensamento do outro.', tip: 'Para o par: o valor está no gesto, não no preço.' },
  },
};

const L = (t: string, k: string, rev?: boolean): TestItem => ({ t, k, rev });
export const CONFLICT: TestDef = {
  id: 'conflict', title: 'Meu estilo em conflitos', emoji: '⚔️', kind: 'likert',
  intro: 'Quanto cada frase descreve você em desentendimentos? (1 = nada, 5 = totalmente)',
  items: [
    L('Defendo meu ponto até o fim.', 'competir'), L('Gosto de ganhar a discussão.', 'competir'), L('Falo mais alto quando acho que tenho razão.', 'competir'),
    L('Prefiro deixar pra lá do que discutir.', 'evitar'), L('Mudo de assunto quando o clima esquenta.', 'evitar'), L('Fico em silêncio esperando passar.', 'evitar'),
    L('Cedo para manter a paz.', 'acomodar'), L('A vontade do outro costuma vir antes da minha.', 'acomodar'), L('Peço desculpas mesmo quando não acho que errei.', 'acomodar'),
    L('Proponho que cada um abra mão de um pouco.', 'negociar'), L('Busco um meio-termo rápido.', 'negociar'), L('Faço trocas: "faço isso se você fizer aquilo".', 'negociar'),
    L('Quero entender a fundo o que o outro precisa.', 'colaborar'), L('Procuro soluções em que os dois ganham.', 'colaborar'), L('Gosto de pensar junto até achar algo novo.', 'colaborar'),
  ],
  result: {
    competir: { name: 'Competir', desc: 'Firme e direto. Útil em emergências, mas pode atropelar o outro.', tip: 'Treine perguntar "o que é importante pra você aqui?" antes de defender seu lado.' },
    evitar: { name: 'Evitar', desc: 'Protege a paz no curto prazo, mas os assuntos voltam maiores.', tip: 'Use a pausa combinada em vez de sumir — e volte ao assunto.' },
    acomodar: { name: 'Acomodar', desc: 'Generoso, mas pode acumular mágoas silenciosas.', tip: 'Pratique dizer uma necessidade sua por dia, mesmo pequena.' },
    negociar: { name: 'Negociar', desc: 'Pragmático e rápido, às vezes deixa os dois meio insatisfeitos.', tip: 'Em temas importantes, aprofunde antes de dividir ao meio.' },
    colaborar: { name: 'Colaborar', desc: 'Busca o ganha-ganha; exige tempo e energia.', tip: 'Ótimo para temas grandes; em coisas pequenas, permita-se ceder.' },
  },
};

export const ATTACH: TestDef = {
  id: 'attach', title: 'Como me vinculo', emoji: '🪢', kind: 'likert',
  intro: 'Pense nos seus relacionamentos próximos. Quanto cada frase descreve você? (1 = nada, 5 = totalmente). É uma reflexão, não um diagnóstico.',
  items: [
    L('Fico ansioso(a) quando o outro demora a responder.', 'ans'), L('Preciso de muitas confirmações de que sou amado(a).', 'ans'),
    L('Tenho medo de ser deixado(a).', 'ans'), L('Quando sinto distância, tento me aproximar com mais intensidade.', 'ans'),
    L('Fico pensando se fiz algo errado quando o outro está quieto.', 'ans'), L('Me sinto seguro(a) mesmo quando estamos longe.', 'ans', true),
    L('Prefiro resolver meus problemas sozinho(a).', 'evi'), L('Fico desconfortável quando alguém depende muito de mim.', 'evi'),
    L('Tenho dificuldade de falar dos meus sentimentos.', 'evi'), L('Quando a relação fica muito próxima, sinto vontade de espaço.', 'evi'),
    L('Me abro com facilidade para quem amo.', 'evi', true), L('Gosto de contar com o outro.', 'evi', true),
  ],
  result: {
    seguro: { name: 'Tendência segura', desc: 'Você tende a se sentir confortável com proximidade e com autonomia.', tip: 'Seu papel no casal pode ser o de "porto": acolher sem se perder.' },
    ansioso: { name: 'Tendência ansiosa', desc: 'Sob estresse, você busca proximidade e confirmação com mais intensidade.', tip: 'Antes de concluir algo sobre o silêncio do outro, use a pergunta de checagem.' },
    evitativo: { name: 'Tendência evitativa', desc: 'Sob estresse, você busca espaço e autossuficiência.', tip: 'Avise quando precisar de espaço — "preciso de um tempo, mas volto" acalma o outro.' },
    misto: { name: 'Tendência mista', desc: 'Você oscila entre buscar e afastar quando se sente inseguro(a).', tip: 'Nomear o que sente na hora ("estou com medo e quero sumir") ajuda muito. Terapia é um ótimo apoio aqui.' },
  },
};

export const MONEY: TestDef = {
  id: 'money', title: 'Minhas crenças sobre dinheiro', emoji: '💸', kind: 'likert',
  intro: 'Quanto você concorda com cada frase? (1 = nada, 5 = totalmente)',
  items: [
    L('Prefiro não olhar o extrato.', 'evitar'), L('Falar de dinheiro me deixa desconfortável.', 'evitar'), L('Gente rica geralmente é gananciosa.', 'evitar'),
    L('Mais dinheiro resolveria a maioria dos meus problemas.', 'adorar'), L('Eu seria mais feliz se ganhasse mais.', 'adorar'), L('Nunca é dinheiro suficiente.', 'adorar'),
    L('As pessoas me respeitam pelo que eu tenho.', 'status'), L('Gosto de mostrar o que conquistei.', 'status'), L('Já comprei algo para impressionar alguém.', 'status'),
    L('Fico ansioso(a) se não tenho reserva.', 'vigiar'), L('Controlo cada gasto.', 'vigiar'), L('Gastar comigo me dá culpa.', 'vigiar'),
  ],
  result: {
    evitar: { name: 'Evitação', desc: 'Dinheiro parece complicado ou "sujo"; a tendência é não olhar.', tip: 'Comece com 10 minutos por semana olhando os números com seu par.' },
    adorar: { name: 'Adoração', desc: 'A crença de que mais dinheiro resolveria tudo.', tip: 'Defina o "suficiente" do casal para não correr atrás de uma linha que se move.' },
    status: { name: 'Status', desc: 'Dinheiro como medida de valor pessoal.', tip: 'A regra das 24h ajuda a separar desejo de comparação.' },
    vigiar: { name: 'Vigilância', desc: 'Cuidado e controle — ótimo para poupar, pode gerar culpa e tensão.', tip: 'Reserve um valor mensal "livre de culpa" para cada um.' },
  },
};

export const TESTS = [LOVE, CONFLICT, ATTACH, MONEY];

export function scoreTest(def: TestDef, answers: Record<number, number>): { top: string; scores: Record<string, number> } {
  const scores: Record<string, number> = {};
  if (def.kind === 'pair') {
    def.pairs!.forEach((p, i) => { const c = answers[i]; if (c === 0 || c === 1) scores[p[c].k] = (scores[p[c].k] ?? 0) + 1; });
  } else {
    def.items!.forEach((it, i) => { const v = answers[i]; if (v) scores[it.k] = (scores[it.k] ?? 0) + (it.rev ? 6 - v : v); });
  }
  if (def.id === 'attach') {
    const ans = (scores.ans ?? 0) / 6, evi = (scores.evi ?? 0) / 6;
    const top = ans < 3 && evi < 3 ? 'seguro' : ans >= 3 && evi < 3 ? 'ansioso' : ans < 3 ? 'evitativo' : 'misto';
    return { top, scores: { ansiedade: Math.round(ans * 10) / 10, evitacao: Math.round(evi * 10) / 10 } };
  }
  const top = Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  return { top, scores };
}
