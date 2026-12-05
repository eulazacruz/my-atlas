/* Trilhas do Crescer: microlições originais, inspiradas em pesquisas e livros clássicos (sem reproduzir os textos). */
export interface Quiz { q: string; options: string[]; a: number; why: string }
export interface Lesson { id: string; emoji: string; title: string; min: number; source?: string; idea: string[]; example: string; practice: string; quiz: Quiz[] }
export interface Track { id: TrackId; title: string; emoji: string; hint: string; lessons: Lesson[] }
export type TrackId = 'casal' | 'mente' | 'trabalho' | 'dinheiro';

const casal: Lesson[] = [
  {
    id: 'fato-suposicao', emoji: '🔍', title: 'Fato ou suposição?', min: 4, source: 'Terapia cognitivo-comportamental',
    idea: [
      'Toda mensagem tem duas camadas: o que foi escrito e o que a nossa cabeça completa. A primeira é fato. A segunda é suposição — e quase sempre vem colorida pelo nosso humor, cansaço e histórico.',
      'Quando a suposição vira certeza, a gente responde ao que imaginou, não ao que o outro disse. É assim que um "ok" vira "ela está brava comigo".',
      'O antídoto é simples e treinável: separar as camadas antes de reagir e, na dúvida, perguntar.',
    ],
    example: 'Mensagem: "Chego tarde hoje." Fato: vai chegar depois do horário de sempre. Suposições possíveis: "não quer ficar comigo", "está me evitando", "aconteceu algo no trabalho". Só a pergunta separa uma da outra.',
    practice: 'Hoje, na próxima mensagem que mexer com você, escreva em duas linhas: "O que foi dito" e "O que eu concluí". Depois mande uma pergunta curta de checagem.',
    quiz: [
      { q: 'Ela escreveu "tanto faz". Qual é o FATO?', options: ['Ela não liga para mim', 'Ela escreveu que tanto faz', 'Ela está irritada'], a: 1, why: 'Só o texto é fato. "Não liga" e "irritada" são leituras possíveis — talvez ela só esteja indecisa ou cansada.' },
      { q: 'Qual a melhor reação a uma mensagem ambígua?', options: ['Responder no mesmo tom', 'Esperar o outro explicar', 'Perguntar o que a pessoa quis dizer'], a: 2, why: 'A pergunta transforma suposição em informação e mostra interesse, não acusação.' },
    ],
  },
  {
    id: 'quatro-cavaleiros', emoji: '🐎', title: 'Os 4 cavaleiros da briga', min: 5, source: 'Pesquisas de John Gottman',
    idea: [
      'Décadas de observação de casais mostraram quatro padrões que, repetidos, desgastam qualquer relação: crítica (atacar a pessoa em vez do comportamento), desprezo (ironia, deboche, revirar os olhos), defensividade (se justificar ou devolver a culpa) e muro de silêncio (se fechar e parar de responder).',
      'O desprezo é o mais corrosivo: comunica "estou acima de você".',
      'Cada cavaleiro tem um antídoto: queixa sem culpa no lugar da crítica, apreciação no lugar do desprezo, assumir sua parte no lugar da defesa, e pausa combinada no lugar do muro.',
    ],
    example: 'Crítica: "Você é desorganizado, nunca guarda nada." Queixa suave: "Quando a toalha fica na cama, eu me incomodo. Pode pendurar depois do banho?"',
    practice: 'Na próxima conversa tensa, identifique qual cavaleiro apareceu primeiro em você (não no outro). Escreva o antídoto que você poderia ter usado.',
    quiz: [
      { q: '"Ah, claro, porque você é o perfeito da casa…" é:', options: ['Crítica', 'Desprezo', 'Defensividade'], a: 1, why: 'Ironia e superioridade são marcas do desprezo.' },
      { q: 'Antídoto da defensividade:', options: ['Explicar melhor seu lado', 'Assumir uma parte da responsabilidade', 'Mudar de assunto'], a: 1, why: 'Mesmo um "você tem razão nisso" já desarma a escalada.' },
    ],
  },
  {
    id: 'convites', emoji: '🤲', title: 'Convites de conexão', min: 4, source: 'Pesquisas de John Gottman',
    idea: [
      'Pequenos gestos pedem atenção o tempo todo: "olha esse vídeo", um suspiro, "você viu que choveu?". São convites de conexão.',
      'Podemos virar PARA o convite (responder com interesse), virar AS COSTAS (ignorar) ou virar CONTRA (responder com irritação).',
      'Casais que se mantêm unidos viram para os convites na grande maioria das vezes. Não são os grandes momentos que sustentam a relação — são as centenas de pequenas respostas.',
    ],
    example: 'Ele: "Nossa, que dia." Virar para: "Foi pesado? Me conta." Virar as costas: continuar no celular. Virar contra: "Todo dia é isso."',
    practice: 'Registre hoje 3 convites que você recebeu e como respondeu. Use o contador de convites no Crescer.',
    quiz: [
      { q: 'Responder "agora não dá, mas quero ouvir depois do jantar" é:', options: ['Virar as costas', 'Virar para', 'Virar contra'], a: 1, why: 'Reconhecer e marcar um momento ainda é acolher o convite.' },
    ],
  },
  {
    id: 'cinco-para-um', emoji: '⚖️', title: 'A conta do 5 para 1', min: 3, source: 'Pesquisas de John Gottman',
    idea: [
      'Em conflitos, casais estáveis mantêm por volta de cinco interações positivas para cada negativa: um toque, uma risada, um "entendi", um elogio.',
      'Não é proibido ter momentos negativos. O que importa é o saldo: as positivas criam um colchão que amortece as quedas.',
    ],
    example: 'Antes de falar de algo que incomodou, lembre de algo concreto que o outro fez bem na semana — e diga.',
    practice: 'Faça hoje cinco gestos positivos pequenos e intencionais. Marque no contador.',
    quiz: [{ q: 'A proporção saudável em conflitos é cerca de:', options: ['1 positiva : 1 negativa', '5 positivas : 1 negativa', '10 negativas : 1 positiva'], a: 1, why: 'Por volta de 5:1 nas pesquisas com casais estáveis.' }],
  },
  {
    id: 'cnv', emoji: '🕊️', title: 'Comunicação não-violenta', min: 5, source: 'Marshall Rosenberg',
    idea: [
      'Um pedido difícil fica muito mais fácil de ouvir em quatro passos: observação (o fato, sem julgamento), sentimento (o que senti), necessidade (o que é importante para mim) e pedido (algo concreto e possível).',
      'O segredo é a observação sem rótulo. "Você é egoísta" é julgamento; "você decidiu sem me consultar" é fato.',
      'Pedido não é exigência: o outro pode dizer não, e aí conversamos.',
    ],
    example: '"Quando você postou aquela foto sem me mostrar antes (fato), eu fiquei exposto (sentimento), porque preciso que nossa imagem pública seja combinada (necessidade). Pode me mostrar antes de postar algo sobre nós? (pedido)"',
    practice: 'Use o Coach › Reescrever para transformar uma queixa real em uma frase nos 4 passos.',
    quiz: [
      { q: 'Qual é uma OBSERVAÇÃO?', options: ['Você nunca me ajuda', 'Você é preguiçoso', 'A louça ficou na pia de ontem'], a: 2, why: 'É descritível por uma câmera, sem julgamento.' },
      { q: 'Um pedido bom é:', options: ['Vago ("muda isso")', 'Concreto e possível', 'Uma ameaça'], a: 1, why: 'Concreto e possível dá ao outro como acertar.' },
    ],
  },
  {
    id: 'escuta', emoji: '👂', title: 'Escuta que devolve', min: 4, source: 'Técnica do falante-ouvinte',
    idea: [
      'Em conversas difíceis, a maioria escuta para responder. A técnica do falante-ouvinte inverte: quem ouve só pode falar depois de resumir o que entendeu, até o outro dizer "é isso".',
      'Resumir não é concordar. É provar que você ouviu. Isso acalma o corpo de quem fala e evita brigas sobre coisas que ninguém disse.',
    ],
    example: '"Deixa eu ver se entendi: você ficou chateada não pela foto, mas por eu não ter perguntado antes. É isso?"',
    practice: 'Na próxima conversa séria, resuma o outro pelo menos duas vezes antes de dar sua opinião.',
    quiz: [{ q: 'Resumir o que o outro disse significa:', options: ['Que você concorda', 'Que você ouviu e entendeu', 'Que perdeu a discussão'], a: 1, why: 'Entender vem antes de concordar ou discordar.' }],
  },
  {
    id: 'inundacao', emoji: '🌊', title: 'Quando o corpo inunda', min: 3, source: 'Fisiologia do estresse',
    idea: [
      'Numa briga, o coração acelera e o corpo entra em modo de defesa. Nesse estado a gente literalmente escuta pior e lembra pior — é a "inundação".',
      'Continuar discutindo inundado só piora. A saída é uma pausa combinada de pelo menos 20 minutos, fazendo algo que acalme (não ruminando a briga), e voltar na hora marcada.',
      'A pausa não é fugir: é garantir que a conversa aconteça com os dois inteiros.',
    ],
    example: '"Estou muito alterado agora e não quero falar algo que machuque. Preciso de 20 minutos. Volto às 21h e a gente continua."',
    practice: 'Combine com seu par um sinal para a pausa. O botão de pausa do Crescer faz isso por vocês.',
    quiz: [{ q: 'Durante a pausa, o ideal é:', options: ['Repassar a briga mentalmente', 'Fazer algo que acalme', 'Mandar mensagens explicando seu lado'], a: 1, why: 'Ruminar mantém o corpo inundado.' }],
  },
  {
    id: 'reparo', emoji: '🩹', title: 'Tentativas de reparo', min: 3, source: 'Pesquisas de John Gottman',
    idea: [
      'Todo casal briga. A diferença entre os que ficam bem é a capacidade de reparar: frases ou gestos que freiam a escalada no meio do caminho.',
      'Um reparo pode ser humor leve, um toque, "desculpa, falei mal", "podemos recomeçar?". O mais importante: quem recebe precisa aceitar o reparo, mesmo que imperfeito.',
    ],
    example: '"Peraí, a gente está do mesmo lado. Posso tentar falar de novo, com calma?"',
    practice: 'Escolha 3 frases de reparo no Crescer que soam naturais para você e combine que vocês vão aceitá-las.',
    quiz: [{ q: 'Um reparo funciona melhor quando:', options: ['É perfeito', 'O outro aceita', 'Vem depois de vencer a discussão'], a: 1, why: 'Aceitar o reparo é metade do trabalho.' }],
  },
  {
    id: 'mapas', emoji: '🗺️', title: 'Mapas do amor', min: 3, source: 'Pesquisas de John Gottman',
    idea: [
      'Conhecer o mundo interno do outro — medos atuais, sonhos, preocupações, pequenas preferências — protege a relação quando chegam as fases difíceis.',
      'Esse mapa muda com o tempo, então precisa de atualização. Curiosidade é uma forma de amor.',
    ],
    example: 'Pergunta da semana: "O que está tirando seu sono ultimamente?" Responda sobre o outro e depois compare.',
    practice: 'Respondam juntos a pergunta da semana nos Mapas do amor.',
    quiz: [{ q: 'Mapas do amor servem para:', options: ['Testar o outro', 'Manter-se curioso e atualizado sobre o outro', 'Provar quem conhece mais'], a: 1, why: 'O objetivo é curiosidade, não competição.' }],
  },
  {
    id: 'prevencao', emoji: '🛡️', title: 'Pensar antes de agir', min: 5, source: 'Psicologia da prevenção',
    idea: [
      'Muitos conflitos nascem de ações sem maldade, mas sem previsão: um post, um comentário, uma compra. A pessoa sabe a intenção, mas não se pergunta como os outros vão ler.',
      'Prevenção é o hábito de imaginar consequências antes: quem vai ver, como pode ser interpretado, qual a pior leitura, quem pode ser afetado.',
      'Não é viver com medo. É gastar 30 segundos para evitar horas de conserto.',
    ],
    example: 'Antes de postar: "Se alguém que não me conhece ler isso, o que vai pensar de mim — e do meu marido?"',
    practice: 'Use o "Antes de postar" do Crescer na próxima publicação que envolva vocês dois.',
    quiz: [{ q: 'A pergunta-chave da prevenção é:', options: ['Eu tenho direito de fazer isso?', 'Como isso pode ser lido por quem vai ver?', 'Alguém vai reclamar?'], a: 1, why: 'Ter direito não impede a leitura errada. Prever a leitura impede.' }],
  },
];

const mente: Lesson[] = [
  {
    id: 'mindset', emoji: '🌱', title: 'Mentalidade fixa x de crescimento', min: 5, source: 'Inspirado em "Mindset", Carol Dweck',
    idea: [
      'Na mentalidade fixa, talento e inteligência são vistos como quantidades prontas: errar significa "não sou bom". Na de crescimento, habilidades se desenvolvem com esforço e estratégia: errar significa "ainda não aprendi".',
      'Todo mundo tem um pouco das duas. O que muda é perceber a voz fixa e responder com a de crescimento.',
      'Na relação vale igual: "a gente é assim e pronto" fecha portas; "a gente ainda não aprendeu a lidar com isso" abre.',
    ],
    example: 'Fixa: "Eu sou péssima em interpretar mensagem." Crescimento: "Interpretar mensagem é uma habilidade, e estou treinando."',
    practice: 'Anote hoje uma frase fixa que você pensou sobre si e reescreva com a palavra "ainda".',
    quiz: [{ q: 'Qual frase é de crescimento?', options: ['Não nasci pra isso', 'Ainda não sei, mas posso aprender', 'Ou você é bom ou não é'], a: 1, why: 'O "ainda" é o coração da mentalidade de crescimento.' }],
  },
  {
    id: 'distorcoes', emoji: '🌀', title: 'Distorções de pensamento', min: 6, source: 'Terapia cognitivo-comportamental',
    idea: [
      'Nossa mente usa atalhos que, sob emoção, distorcem a realidade: ler a mente do outro, prever catástrofes, generalizar ("sempre", "nunca"), levar tudo para o pessoal, pensar em tudo-ou-nada.',
      'Esses atalhos parecem verdade porque vêm com emoção forte. Reconhecer o nome da distorção já diminui o poder dela.',
    ],
    example: '"Ele não respondeu, deve estar cansado de mim" = leitura mental + personalização.',
    practice: 'Treine no Mente › Distorções e use o Registro de pensamentos quando algo te pegar.',
    quiz: [{ q: '"Isso sempre acontece comigo" é um sinal de:', options: ['Generalização', 'Fato', 'Otimismo'], a: 0, why: 'Palavras absolutas costumam esconder generalização.' }],
  },
  {
    id: 'registro', emoji: '📝', title: 'Registro de pensamentos', min: 5, source: 'Terapia cognitivo-comportamental',
    idea: [
      'Não é o fato que define a emoção, é o que pensamos sobre ele. O registro de pensamentos separa: situação, pensamento automático, emoção (e intensidade), evidências a favor e contra, e um pensamento alternativo mais equilibrado.',
      'Feito com frequência, ele treina a mente a fazer esse caminho sozinha.',
    ],
    example: 'Situação: ele saiu sem se despedir. Pensamento: "não sou prioridade". Emoção: tristeza 80%. Contra: estava atrasado, mandou mensagem depois. Alternativo: "Ele estava com pressa; posso pedir para se despedir mesmo assim." Tristeza: 35%.',
    practice: 'Faça um registro hoje no Mente › Registro de pensamentos.',
    quiz: [{ q: 'O pensamento alternativo deve ser:', options: ['Positivo a qualquer custo', 'Mais equilibrado e baseado em evidências', 'O oposto do automático'], a: 1, why: 'Não é otimismo forçado, é realismo.' }],
  },
  {
    id: 'dois-sistemas', emoji: '⚡', title: 'Pensamento rápido e lento', min: 4, source: 'Inspirado em Daniel Kahneman',
    idea: [
      'Temos um modo rápido, automático e emocional, e um modo lento, deliberado e lógico. O rápido é ótimo para o dia a dia, mas erra em situações novas, ambíguas ou carregadas.',
      'Pensar antes de agir é dar ao modo lento a chance de revisar o rápido. Pausas curtas, perguntas e checklists fazem exatamente isso.',
    ],
    example: 'Impulso de responder atravessado → respirar, reler a mensagem, perguntar "o que mais isso pode significar?".',
    practice: 'Crie uma regra pessoal: mensagens que te irritarem só são respondidas depois de 10 minutos.',
    quiz: [{ q: 'Quando o modo rápido mais erra?', options: ['Em tarefas rotineiras', 'Em situações ambíguas e emocionais', 'Nunca'], a: 1, why: 'Ambiguidade + emoção é o terreno favorito dos erros de julgamento.' }],
  },
  {
    id: 'premortem', emoji: '⚰️', title: 'Pré-mortem', min: 4, source: 'Técnica de Gary Klein',
    idea: [
      'Antes de uma decisão, imagine que já se passaram seis meses e deu tudo errado. Agora explique por quê.',
      'Esse truque libera a mente para enxergar riscos que o entusiasmo esconde, e permite agir antes.',
    ],
    example: 'Decisão: trocar de emprego. Pré-mortem: "deu errado porque o salário maior não compensou a distância e o horário".',
    practice: 'Use o Mente › Pré-mortem na próxima decisão importante, sozinho ou a dois.',
    quiz: [{ q: 'No pré-mortem, você imagina que:', options: ['Deu tudo certo', 'Deu tudo errado e busca as causas', 'Nada mudou'], a: 1, why: 'Partir do fracasso imaginado revela riscos.' }],
  },
  {
    id: 'se-entao', emoji: '🔁', title: 'Planos "se… então…"', min: 3, source: 'Intenções de implementação (Peter Gollwitzer)',
    idea: [
      'Boas intenções falham na hora H. Planos no formato "se X acontecer, então eu faço Y" decidem antes, quando a cabeça está fria — e aumentam muito a chance de agir como queremos.',
    ],
    example: '"Se eu sentir vontade de postar algo sobre nós, então eu mostro para ele antes." "Se ela levantar a voz, então eu peço a pausa em vez de levantar também."',
    practice: 'Crie dois planos se-então no Mente › Se-então.',
    quiz: [{ q: 'O plano se-então funciona porque:', options: ['Decide antes, com a cabeça fria', 'Proíbe emoções', 'Depende de força de vontade'], a: 0, why: 'A decisão já está pronta quando a situação chega.' }],
  },
  {
    id: 'defesas', emoji: '🎭', title: 'Mecanismos de defesa', min: 5, source: 'Psicanálise',
    idea: [
      'A mente se protege de sentimentos difíceis com estratégias inconscientes. Algumas comuns: projeção (ver no outro o que é meu), deslocamento (descontar em quem não tem culpa), racionalização (achar boas razões para algo que fiz por emoção), negação (não ver o que dói).',
      'Não são defeitos de caráter — todo mundo usa. Percebê-los dá liberdade de escolher outra resposta.',
    ],
    example: 'Dia ruim no trabalho, chega em casa e briga pela toalha molhada: deslocamento.',
    practice: 'Ao fim do dia, pergunte: "Em algum momento eu descontei em alguém algo que era de outro lugar?"',
    quiz: [
      { q: 'Acusar o outro de ciúmes quando eu é que estou inseguro é:', options: ['Projeção', 'Negação', 'Racionalização'], a: 0, why: 'Atribuir ao outro o que é meu.' },
      { q: 'Brigar com o cônjuge por causa do chefe é:', options: ['Deslocamento', 'Projeção', 'Sublimação'], a: 0, why: 'A emoção muda de alvo.' },
    ],
  },
  {
    id: 'pai-adulto-crianca', emoji: '👨‍👧', title: 'Pai, Adulto e Criança', min: 4, source: 'Análise transacional (Eric Berne)',
    idea: [
      'Falamos de três "lugares": o Pai (regras, crítica ou proteção — "você deveria"), o Adulto (fatos e soluções — "o que aconteceu e o que fazemos?") e a Criança (emoção, espontaneidade, birra ou brincadeira).',
      'Quando um fala do Pai crítico, o outro tende a responder da Criança rebelde — e a briga gira. Puxar a conversa para o Adulto quebra o ciclo.',
    ],
    example: 'Pai: "Você nunca pensa antes de fazer as coisas!" Adulto: "Esse post pode ser mal interpretado. Vamos ver juntos como ajustar?"',
    practice: 'Observe hoje de que lugar saem suas frases nas conversas difíceis.',
    quiz: [{ q: '"Vamos entender o que aconteceu e decidir o próximo passo" vem do:', options: ['Pai', 'Adulto', 'Criança'], a: 1, why: 'Foco em fatos e solução.' }],
  },
  {
    id: 'disciplina', emoji: '🧱', title: 'Disciplina é identidade', min: 4, source: 'Ciência dos hábitos',
    idea: [
      'Disciplina não é força de vontade infinita; é ambiente e identidade. Facilite o que você quer fazer, dificulte o que quer evitar, e pense em "quem eu quero ser" em vez de "o que eu quero ter".',
      'Cada pequena ação repetida é um voto para a identidade escolhida.',
    ],
    example: '"Sou alguém que conversa com calma" — e cada vez que pede uma pausa em vez de gritar, confirma isso.',
    practice: 'Escreva uma identidade que vocês querem construir como casal e uma ação mínima diária para ela.',
    quiz: [{ q: 'O que sustenta a disciplina no longo prazo?', options: ['Força de vontade', 'Ambiente e identidade', 'Motivação diária'], a: 1, why: 'Força de vontade acaba; sistemas ficam.' }],
  },
];

const trabalho: Lesson[] = [
  {
    id: 'interesse', emoji: '🤝', title: 'Interesse genuíno', min: 5, source: 'Inspirado em "Como Fazer Amigos e Influenciar Pessoas", Dale Carnegie',
    idea: [
      'As pessoas se aproximam de quem se interessa por elas. Lembrar nomes, ouvir de verdade, falar sobre o que importa para o outro e elogiar com sinceridade valem mais que qualquer argumento.',
      'Criticar, condenar e reclamar raramente mudam alguém — provocam defesa. Começar pelo que está bom abre espaço para o que precisa melhorar.',
    ],
    example: 'Em vez de "seu relatório veio errado", "a análise ficou clara; vamos só revisar esses três números juntos?"',
    practice: 'Amanhã, pergunte a duas pessoas da equipe algo sobre elas que não seja trabalho, e lembre da resposta.',
    quiz: [{ q: 'O que mais aproxima pessoas segundo esses princípios?', options: ['Argumentar bem', 'Interesse genuíno pelo outro', 'Mostrar autoridade'], a: 1, why: 'Interesse gera confiança; confiança gera influência.' }],
  },
  {
    id: 'cialdini', emoji: '🧲', title: 'Persuasão ética', min: 6, source: 'Princípios de Robert Cialdini',
    idea: [
      'Seis gatilhos influenciam decisões: reciprocidade (retribuímos), compromisso (somos coerentes com o que dissemos), prova social (seguimos os outros), afeição (dizemos sim a quem gostamos), autoridade (confiamos em quem sabe) e escassez (valorizamos o raro).',
      'Usar com ética é ativá-los com verdade. Reconhecê-los também protege você de ser manipulado.',
    ],
    example: 'Compromisso: em vez de impor uma meta, pergunte "qual meta você acha que consegue bater?" — a pessoa tende a cumprir o que ela mesma disse.',
    practice: 'Identifique hoje um anúncio ou vendedor usando escassez ou prova social.',
    quiz: [{ q: '"Só restam 2 unidades!" usa:', options: ['Reciprocidade', 'Escassez', 'Autoridade'], a: 1, why: 'O raro parece mais valioso.' }],
  },
  {
    id: 'negociacao', emoji: '🪞', title: 'Espelhar e rotular', min: 5, source: 'Inspirado em técnicas de negociação de Chris Voss',
    idea: [
      'Duas ferramentas simples fazem o outro se abrir: espelhar (repetir as últimas palavras importantes em tom de pergunta) e rotular (nomear a emoção: "parece que isso te preocupa").',
      'Elas mostram escuta e baixam a guarda — em negociação, em liderança e em casa.',
    ],
    example: 'Colaborador: "Esse prazo é impossível." Você: "Impossível?" Ele explica. Você: "Parece que você está sobrecarregado com as outras demandas."',
    practice: 'Use um espelho e um rótulo na próxima conversa difícil.',
    quiz: [{ q: '"Parece que você ficou frustrado com isso" é:', options: ['Espelhar', 'Rotular', 'Argumentar'], a: 1, why: 'Nomeia a emoção percebida.' }],
  },
  {
    id: 'feedback', emoji: '🎯', title: 'Feedback que funciona', min: 4, source: 'Modelo Situação–Comportamento–Impacto',
    idea: [
      'Feedback eficaz descreve a situação (quando e onde), o comportamento observável (o que a pessoa fez) e o impacto (o efeito disso). Depois, abre espaço para ouvir.',
      'Ele evita julgamentos de caráter e dá à pessoa algo concreto para repetir ou mudar.',
    ],
    example: '"Na reunião de ontem (situação), você interrompeu a Ana três vezes (comportamento), e ela parou de contribuir (impacto). Como você viu isso?"',
    practice: 'Escreva um feedback positivo SCI para alguém da equipe e entregue esta semana.',
    quiz: [{ q: 'O que NÃO entra no modelo?', options: ['Situação', 'Rótulo de personalidade', 'Impacto'], a: 1, why: 'Rótulos geram defesa; comportamento gera mudança.' }],
  },
  {
    id: 'conversa-dificil', emoji: '🧭', title: 'Conversa difícil com a equipe', min: 5, source: 'Liderança',
    idea: [
      'Prepare: qual é o fato, qual o impacto, o que você quer que mude. Abra com o propósito ("quero te ajudar a crescer"), descreva com SCI, escute de verdade, e combinem um próximo passo com data.',
      'Termine com confiança: deixe claro que você acredita na capacidade da pessoa.',
    ],
    example: '"Quero falar sobre os atrasos porque acredito no seu potencial aqui. Nas últimas duas semanas…"',
    practice: 'Monte o roteiro de uma conversa que você está adiando.',
    quiz: [{ q: 'Como terminar uma conversa difícil?', options: ['Com uma ameaça', 'Com próximo passo e confiança', 'Sem combinado'], a: 1, why: 'Clareza e confiança aumentam a chance de mudança.' }],
  },
  {
    id: 'jogos-poder', emoji: '♟️', title: 'Reconhecer jogos de poder', min: 5, source: 'Inspirado em "As 48 Leis do Poder", Robert Greene',
    idea: [
      'O livro descreve estratégias que pessoas usam para ganhar poder — muitas delas manipuladoras. O uso mais saudável é como DEFESA: reconhecer quando estão sendo usadas com você.',
      'Sinais comuns: alguém que concentra informação, cria dependência, usa elogios para desarmar, ou faz você sentir que precisa provar algo o tempo todo.',
      'Em casa, essas estratégias destroem confiança. Relação não é jogo de poder.',
    ],
    example: 'Colega que sempre "esquece" de te copiar nos e-mails importantes: concentração de informação. Resposta: combinar o fluxo com o gestor por escrito.',
    practice: 'Pense em uma situação de trabalho em que você se sentiu manipulado e identifique a estratégia.',
    quiz: [{ q: 'O uso mais saudável desses conceitos é:', options: ['Aplicar no cônjuge', 'Reconhecer e se proteger', 'Ignorar'], a: 1, why: 'Conhecer o jogo protege — usar em casa corrói.' }],
  },
  {
    id: 'assertividade', emoji: '🗣️', title: 'Assertividade', min: 4, source: 'Psicologia',
    idea: [
      'Assertivo é quem defende seus direitos respeitando os do outro. Fica entre o passivo (engole tudo) e o agressivo (atropela).',
      'Fórmula: "Eu penso/sinto… e preciso de…" com tom calmo e firme, sem pedir desculpas por ter necessidades.',
    ],
    example: '"Eu entendo a urgência, e não consigo entregar até amanhã sem comprometer a qualidade. Consigo na quinta."',
    practice: 'Diga um "não" educado e firme esta semana.',
    quiz: [{ q: 'Assertividade é:', options: ['Sempre ceder', 'Impor sua vontade', 'Defender-se respeitando o outro'], a: 2, why: 'Equilíbrio entre os dois extremos.' }],
  },
];

const dinheiro: Lesson[] = [
  {
    id: 'scripts', emoji: '📜', title: 'Suas crenças sobre dinheiro', min: 5, source: 'Psicologia financeira (Brad Klontz)',
    idea: [
      'Carregamos "roteiros" sobre dinheiro aprendidos na infância: evitar (dinheiro é sujo/complicado, melhor não pensar), adorar (mais dinheiro resolve tudo), status (valho o que tenho) e vigilância (preciso guardar e controlar sempre).',
      'Muitas brigas de casal sobre dinheiro são, na verdade, choques de roteiros. Conhecer o seu e o do outro troca acusação por compreensão.',
    ],
    example: 'Ele (vigilância) se irrita com a compra; ela (status) sente que ele não valoriza o esforço dela. Ninguém está errado — os roteiros são diferentes.',
    practice: 'Façam o teste de crenças sobre dinheiro e conversem sobre a infância financeira de cada um.',
    quiz: [{ q: '"Se eu tiver mais dinheiro, meus problemas acabam" é roteiro de:', options: ['Evitação', 'Adoração', 'Vigilância'], a: 1, why: 'Crença de que dinheiro resolve tudo.' }],
  },
  {
    id: 'impulso', emoji: '🛍️', title: 'Compra por emoção', min: 4, source: 'Economia comportamental',
    idea: [
      'Compramos para aliviar emoções: tédio, tristeza, recompensa, comparação. O alívio dura pouco; a fatura chega.',
      'A regra das 24 horas (ou 72 para valores maiores) dá tempo ao pensamento lento. Se depois do prazo ainda fizer sentido, compre sem culpa.',
    ],
    example: 'Viu uma promoção às 23h depois de um dia ruim? Salve na lista e decida amanhã.',
    practice: 'Ative a regra das 24h no Dinheiro › Regra 24h.',
    quiz: [{ q: 'A regra das 24h serve para:', options: ['Proibir compras', 'Dar tempo à decisão racional', 'Esperar o preço baixar'], a: 1, why: 'Separa vontade momentânea de necessidade.' }],
  },
  {
    id: 'juros', emoji: '📈', title: 'Juros: amigo ou inimigo', min: 4, source: 'Educação financeira',
    idea: [
      'Juros compostos trabalham para quem investe e contra quem deve. No cartão rotativo e em empréstimos caros, a dívida cresce sobre a própria dívida.',
      'Por isso quitar dívida cara é o "investimento" com melhor retorno garantido que existe.',
    ],
    example: 'Uma dívida a 10% ao mês dobra em pouco mais de 7 meses se nada for pago.',
    practice: 'Cadastre suas dívidas em Finanças › Planejar e veja a data de liberdade.',
    quiz: [{ q: 'Quitar dívida cara é como:', options: ['Perder dinheiro', 'Um investimento de alto retorno garantido', 'Indiferente'], a: 1, why: 'Você deixa de pagar juros altos.' }],
  },
  {
    id: 'bola-neve', emoji: '⛄', title: 'Bola de neve x avalanche', min: 4, source: 'Estratégias de quitação',
    idea: [
      'Avalanche: paga o mínimo em todas e joga o extra na dívida de MAIOR juros — economiza mais dinheiro.',
      'Bola de neve: joga o extra na MENOR dívida — quita rápido, ganha motivação e vai somando os valores liberados.',
      'A melhor é a que vocês conseguem manter.',
    ],
    example: 'Dívidas de R$ 300, R$ 500 e R$ 2.000: na bola de neve, começa pela de 300.',
    practice: 'Compare as duas estratégias no planejador de dívidas.',
    quiz: [{ q: 'A avalanche prioriza:', options: ['A menor dívida', 'A de maior juros', 'A mais antiga'], a: 1, why: 'Maior juros primeiro = menos juros no total.' }],
  },
  {
    id: 'conversa-dinheiro', emoji: '💬', title: 'Conversa de dinheiro a dois', min: 4, source: 'Terapia de casal',
    idea: [
      'Casais que conversam sobre dinheiro com rotina brigam menos por ele. Um encontro curto por semana ou por mês — sem acusação, olhando números juntos — muda o clima.',
      'Combinem limites: "compras acima de X a gente conversa antes".',
    ],
    example: 'Domingo à noite, 20 minutos: o que entrou, o que saiu, contas da semana, uma meta.',
    practice: 'Criem o combinado de limite de compra em Casal › Combinados.',
    quiz: [{ q: 'O que mais reduz brigas por dinheiro?', options: ['Cada um esconder seus gastos', 'Conversa regular e combinados', 'Evitar o assunto'], a: 1, why: 'Previsibilidade e transparência.' }],
  },
  {
    id: 'suficiente', emoji: '🌾', title: 'O suficiente', min: 3, source: 'Psicologia financeira',
    idea: [
      'Riqueza muitas vezes é o que você não vê: o dinheiro que não foi gasto. Quem compara o tempo todo nunca chega no "suficiente".',
      'Definir o que é suficiente para vocês protege de gastar para impressionar quem nem está olhando.',
    ],
    example: 'Escrever juntos: "Para nós, uma vida boa é…" e usar isso como filtro de gastos.',
    practice: 'Escrevam a definição de "suficiente" do casal numa caixinha de metas.',
    quiz: [{ q: 'Comparação constante tende a:', options: ['Aumentar a satisfação', 'Afastar o "suficiente"', 'Não ter efeito'], a: 1, why: 'Sempre haverá alguém com mais.' }],
  },
];

export const TRACKS: Track[] = [
  { id: 'casal', title: 'Casal', emoji: '💞', hint: 'Comunicação, conflito e conexão', lessons: casal },
  { id: 'mente', title: 'Mente', emoji: '🧠', hint: 'Pensamentos, emoções e hábitos', lessons: mente },
  { id: 'trabalho', title: 'Trabalho', emoji: '💼', hint: 'Influência, liderança e negociação', lessons: trabalho },
  { id: 'dinheiro', title: 'Dinheiro', emoji: '💰', hint: 'Psicologia financeira', lessons: dinheiro },
];
export const ALL_LESSONS = TRACKS.flatMap((t) => t.lessons.map((l) => ({ ...l, track: t.id })));
