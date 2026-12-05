/* Exercícios do Crescer: treino de interpretação, distorções, simulador, reparos, mapas do amor, combinados e roteiros. */

/* ───── treino de interpretação: fato x suposição ───── */
export interface Drill { msg: string; ctx: string; opts: { t: string; ok: boolean; note: string }[]; check: string }
export const DRILLS: Drill[] = [
  { msg: 'Ok.', ctx: 'Você avisou que vai sair com amigos hoje.', opts: [
    { t: 'Ela entendeu o aviso.', ok: true, note: 'É o que o texto garante. O resto precisa de pergunta.' },
    { t: 'Ela ficou brava porque vou sair.', ok: false, note: 'Leitura mental: o "ok" não diz nada sobre raiva.' },
    { t: 'Ela não liga para o que eu faço.', ok: false, note: 'Generalização a partir de duas letras.' },
  ], check: 'Tudo bem mesmo eu ir hoje? Se preferir que eu fique, me fala.' },
  { msg: 'Você vai mesmo usar essa camisa?', ctx: 'Vocês estão se arrumando para um jantar.', opts: [
    { t: 'Ele está perguntando sobre a camisa.', ok: true, note: 'Pode ser dúvida, curiosidade ou opinião — só ele sabe.' },
    { t: 'Ele acha que eu me visto mal.', ok: false, note: 'Salto do comentário pontual para um julgamento geral.' },
    { t: 'Ele quer me controlar.', ok: false, note: 'Atribui intenção sem evidência.' },
  ], check: 'Você acha que não combina com o lugar? Prefere outra?' },
  { msg: 'Depois a gente conversa.', ctx: 'Você mandou um áudio longo sobre algo que te chateou.', opts: [
    { t: 'Agora não é um bom momento para ele conversar.', ok: true, note: 'É o que foi dito.' },
    { t: 'Ele está fugindo do assunto.', ok: false, note: 'Pode ser, mas não está no texto.' },
    { t: 'O que eu sinto não importa para ele.', ok: false, note: 'Personalização: transforma um adiamento em rejeição.' },
  ], check: 'Combinado. Que horas fica bom pra você hoje?' },
  { msg: 'Tanto faz.', ctx: 'Você perguntou onde jantar.', opts: [
    { t: 'Ela não tem preferência forte agora.', ok: true, note: 'É a leitura mais literal.' },
    { t: 'Ela está chateada comigo.', ok: false, note: 'Pode acontecer, mas é suposição.' },
    { t: 'Ela nunca quer decidir nada.', ok: false, note: '"Nunca" é generalização.' },
  ], check: 'Tô entre pizza e japonês. Algum desses te anima mais?' },
  { msg: 'Vi sua mensagem.', ctx: 'Você mandou uma mensagem carinhosa no meio da tarde.', opts: [
    { t: 'Ele leu a mensagem.', ok: true, note: 'Só isso é certo.' },
    { t: 'Ele achou boba e respondeu seco.', ok: false, note: 'Você está completando o tom.' },
    { t: 'Ele está ocupado e respondeu rápido.', ok: false, note: 'É uma hipótese melhor, mas ainda hipótese.' },
  ], check: 'Tá corrido aí? 😊' },
  { msg: 'A gente precisa conversar.', ctx: 'Mensagem no fim do expediente.', opts: [
    { t: 'Ela quer falar sobre algo.', ok: true, note: 'O assunto e o tom são desconhecidos.' },
    { t: 'Fiz algo de errado.', ok: false, note: 'Catastrofização: assume o pior cenário.' },
    { t: 'Ela vai terminar comigo.', ok: false, note: 'Catastrofização extrema.' },
  ], check: 'Claro. Aconteceu alguma coisa? Quer adiantar o assunto?' },
  { msg: 'Você esqueceu de novo.', ctx: 'Você não comprou pão como combinado.', opts: [
    { t: 'Ela está chateada por eu ter esquecido do pão.', ok: true, note: 'O fato é o esquecimento; a chateação aparece no texto.' },
    { t: 'Ela acha que eu sou irresponsável em tudo.', ok: false, note: 'Generaliza o episódio para a pessoa.' },
    { t: 'Ela está exagerando.', ok: false, note: 'Defensividade: invalida o sentimento dela.' },
  ], check: 'Desculpa, esqueci mesmo. Quer que eu passe na padaria agora?' },
  { msg: 'Legal sua foto.', ctx: 'Você postou uma foto no Instagram.', opts: [
    { t: 'Ele comentou que gostou da foto.', ok: true, note: 'É o literal.' },
    { t: 'Ele está sendo irônico.', ok: false, note: 'Ironia não está escrita; só o contexto e a pergunta dizem.' },
    { t: 'Ele está com ciúmes.', ok: false, note: 'Leitura mental.' },
  ], check: 'Obrigada! Ficou boa mesmo ou você achou algo estranho?' },
  { msg: 'Faz como você achar melhor.', ctx: 'Você pediu opinião sobre uma compra.', opts: [
    { t: 'Ele está deixando a decisão comigo.', ok: true, note: 'É o que foi dito.' },
    { t: 'Ele não se importa com a nossa casa.', ok: false, note: 'Salto para desinteresse geral.' },
    { t: 'Ele discorda mas não quer brigar.', ok: false, note: 'Possível, mas precisa de pergunta.' },
  ], check: 'Tô em dúvida entre as duas. Se fosse você, qual escolheria?' },
  { msg: 'Hoje não dá.', ctx: 'Você chamou para assistir um filme juntos.', opts: [
    { t: 'Hoje ela não pode/quer assistir.', ok: true, note: 'Só sobre hoje.' },
    { t: 'Ela não gosta mais de passar tempo comigo.', ok: false, note: 'Generalização a partir de um dia.' },
    { t: 'Ela prefere fazer outra coisa sem mim.', ok: false, note: 'Suposição sobre o motivo.' },
  ], check: 'Tranquilo! Amanhã ou sábado fica melhor?' },
  { msg: 'Por que você fez isso?', ctx: 'Você mudou um móvel de lugar.', opts: [
    { t: 'Ele quer saber o motivo da mudança.', ok: true, note: 'A pergunta pode ser curiosidade.' },
    { t: 'Ele não gostou.', ok: false, note: 'Possível, mas o texto não diz.' },
    { t: 'Ele está me criticando.', ok: false, note: 'Tom não vem escrito.' },
  ], check: 'Quis testar pra ganhar espaço. Você curtiu ou prefere como estava?' },
  { msg: 'Sério?', ctx: 'Você contou que comprou um presente para a sua mãe.', opts: [
    { t: 'Ela demonstrou surpresa.', ok: true, note: 'Surpresa pode ser boa ou ruim.' },
    { t: 'Ela acha que gastei demais.', ok: false, note: 'Suposição sobre o motivo da surpresa.' },
    { t: 'Ela não gosta da minha mãe.', ok: false, note: 'Salto enorme a partir de uma palavra.' },
  ], check: 'Sério! 😄 Você achou bom ou ficou preocupada com algo?' },
  { msg: 'Tô cansado.', ctx: 'Você perguntou como foi o dia.', opts: [
    { t: 'Ele está cansado.', ok: true, note: 'Literal e suficiente.' },
    { t: 'Ele não quer conversar comigo.', ok: false, note: 'Personalização.' },
    { t: 'Ele está escondendo algo.', ok: false, note: 'Leitura mental.' },
  ], check: 'Quer que eu faça algo por você agora, ou prefere descansar quietinho?' },
  { msg: 'Você só pensa em você.', ctx: 'Discussão sobre o fim de semana.', opts: [
    { t: 'Ela se sentiu desconsiderada em algo.', ok: true, note: 'Por trás da generalização há um sentimento real.' },
    { t: 'Ela me acha egoísta e pronto.', ok: false, note: 'Levar a generalização ao pé da letra trava a conversa.' },
    { t: 'Ela está querendo briga.', ok: false, note: 'Atribui intenção.' },
  ], check: 'O que eu fiz que te fez sentir que não pensei em você? Quero entender.' },
  { msg: '👍', ctx: 'Você mandou uma lista de tarefas da casa.', opts: [
    { t: 'Ele recebeu e confirmou.', ok: true, note: 'É o uso mais comum do emoji.' },
    { t: 'Ele achou chato e respondeu de má vontade.', ok: false, note: 'Você está lendo tom num emoji.' },
    { t: 'Ele não vai fazer nada.', ok: false, note: 'Previsão sem evidência.' },
  ], check: 'Fechado então! Qual dessas você pega hoje?' },
  { msg: 'Quem era no telefone?', ctx: 'Você atendeu uma ligação no viva-voz baixo.', opts: [
    { t: 'Ela quer saber quem ligou.', ok: true, note: 'Pergunta direta.' },
    { t: 'Ela desconfia de mim.', ok: false, note: 'Curiosidade não é desconfiança.' },
    { t: 'Ela está me vigiando.', ok: false, note: 'Atribui intenção.' },
  ], check: 'Era o fulano do trabalho, sobre a escala de amanhã.' },
  { msg: 'Não precisava.', ctx: 'Você fez o jantar de surpresa.', opts: [
    { t: 'Ela está dizendo que não era necessário.', ok: true, note: 'Muitas vezes é forma de agradecer.' },
    { t: 'Ela não gostou da surpresa.', ok: false, note: 'Possível, mas improvável sem outros sinais.' },
    { t: 'Ela me acha exagerado.', ok: false, note: 'Julgamento inventado.' },
  ], check: 'Eu quis fazer 😊 Gostou?' },
  { msg: 'Faz tempo que a gente não sai.', ctx: 'Comentário no domingo à tarde.', opts: [
    { t: 'Ele notou que faz tempo que não saem.', ok: true, note: 'Pode conter um desejo.' },
    { t: 'Ele está me cobrando.', ok: false, note: 'Pode ser só vontade.' },
    { t: 'Ele está entediado comigo.', ok: false, note: 'Personalização.' },
  ], check: 'Verdade! Bora marcar algo essa semana? O que você queria fazer?' },
  { msg: 'Você viu o que sua irmã postou?', ctx: 'Mensagem sem mais nada.', opts: [
    { t: 'Ela quer saber se eu vi o post.', ok: true, note: 'O resto é suspense.' },
    { t: 'Ela vai reclamar da minha família.', ok: false, note: 'Previsão negativa.' },
    { t: 'Minha irmã fez algo errado.', ok: false, note: 'Suposição.' },
  ], check: 'Não vi ainda. O que foi?' },
  { msg: 'Precisa ser agora?', ctx: 'Você pediu ajuda para arrumar o quarto.', opts: [
    { t: 'Ele quer saber se pode ser em outro momento.', ok: true, note: 'É uma negociação de horário.' },
    { t: 'Ele nunca quer ajudar.', ok: false, note: 'Generalização.' },
    { t: 'Ele está me enrolando.', ok: false, note: 'Atribui intenção.' },
  ], check: 'Pode ser daqui a meia hora? Só não queria deixar pra noite.' },
];

/* ───── distorções ───── */
export interface Distortion { id: string; name: string; emoji: string; desc: string; example: string; question: string }
export const DISTORTIONS: Distortion[] = [
  { id: 'mente', name: 'Leitura mental', emoji: '🔮', desc: 'Achar que sabe o que o outro pensa ou sente.', example: 'Ele está calado porque está bravo comigo.', question: 'Que evidência eu tenho? Eu perguntei?' },
  { id: 'catastrofe', name: 'Catastrofização', emoji: '🌋', desc: 'Imaginar o pior desfecho como o mais provável.', example: 'Se eu errar essa apresentação, vou ser demitido.', question: 'Qual o desfecho mais provável? E se o pior acontecer, como eu lidaria?' },
  { id: 'generalizar', name: 'Generalização', emoji: '♾️', desc: 'Tirar uma regra geral de um ou poucos episódios.', example: 'Você sempre esquece tudo.', question: 'Sempre mesmo? Quantas vezes não aconteceu?' },
  { id: 'pessoal', name: 'Personalização', emoji: '🎯', desc: 'Achar que tudo é sobre você ou culpa sua.', example: 'Ela chegou de cara fechada, deve ser algo que eu fiz.', question: 'Que outras causas poderiam explicar isso?' },
  { id: 'tudo-nada', name: 'Tudo ou nada', emoji: '⚫', desc: 'Ver em extremos, sem meio-termo.', example: 'Se não for perfeito, não serve.', question: 'O que existe entre o 0 e o 100 aqui?' },
  { id: 'filtro', name: 'Filtro negativo', emoji: '🕶️', desc: 'Focar só no que deu errado e ignorar o resto.', example: 'O dia foi ótimo, mas aquela frase dele estragou tudo.', question: 'O que mais aconteceu de bom hoje?' },
  { id: 'deveria', name: 'Tirania do "deveria"', emoji: '📏', desc: 'Regras rígidas sobre como você ou o outro deveriam ser.', example: 'Ele deveria saber o que eu quero sem eu falar.', question: 'Eu comuniquei essa expectativa?' },
  { id: 'rotulo', name: 'Rotulação', emoji: '🏷️', desc: 'Colocar um rótulo na pessoa a partir de um comportamento.', example: 'Ele é um egoísta.', question: 'Qual o comportamento específico que me incomodou?' },
  { id: 'emocional', name: 'Raciocínio emocional', emoji: '💥', desc: 'Achar que, se sinto, é verdade.', example: 'Me sinto rejeitada, então ele está me rejeitando.', question: 'O sentimento é real; mas o fato é qual?' },
  { id: 'futuro', name: 'Adivinhação', emoji: '🎱', desc: 'Prever o futuro como certo.', example: 'Nem vou falar, ela vai achar ruim.', question: 'Já testei essa previsão alguma vez?' },
];
export const DISTORTION_QUIZ: { phrase: string; a: string }[] = [
  { phrase: 'Ele não me ligou, deve estar com outra pessoa.', a: 'catastrofe' },
  { phrase: 'Você nunca me escuta.', a: 'generalizar' },
  { phrase: 'Ela está quieta, deve ser algo que eu fiz.', a: 'pessoal' },
  { phrase: 'Se não for viagem internacional, nem quero.', a: 'tudo-nada' },
  { phrase: 'Sei que ele achou minha ideia ridícula.', a: 'mente' },
  { phrase: 'Ela deveria ter adivinhado que eu estava mal.', a: 'deveria' },
  { phrase: 'Ele é um irresponsável.', a: 'rotulo' },
  { phrase: 'Estou com medo, então algo ruim vai acontecer.', a: 'emocional' },
  { phrase: 'Nem adianta pedir, vão dizer não.', a: 'futuro' },
  { phrase: 'Recebi dez elogios, mas aquela crítica mostra que sou um fracasso.', a: 'filtro' },
  { phrase: 'Esse silêncio dele quer dizer que ele não me ama mais.', a: 'mente' },
  { phrase: 'Sempre sou eu que tenho que ceder.', a: 'generalizar' },
  { phrase: 'Se eu perder esse cliente, minha carreira acabou.', a: 'catastrofe' },
  { phrase: 'Ou a gente concorda em tudo ou não dá certo.', a: 'tudo-nada' },
];

/* ───── simulador de conversas ───── */
export interface SceneStep { say: string; who: string; choices: { t: string; score: number; fb: string; next?: number }[] }
export interface Scene { id: string; title: string; emoji: string; ctx: string; steps: SceneStep[] }
export const SCENES: Scene[] = [
  { id: 'post', title: 'O post que incomodou', emoji: '📱', ctx: 'Seu par postou algo nos stories que pode ser mal interpretado por outras pessoas.', steps: [
    { who: 'Você', say: 'Como você começa a conversa?', choices: [
      { t: '"Você não pensa antes de postar, né?"', score: -2, fb: 'Crítica ao caráter + ironia. A conversa já começa na defensiva.' },
      { t: '"Posso te mostrar uma coisa no seu story que me deixou preocupado?"', score: 2, fb: 'Abertura suave: pede licença e fala da sua preocupação.', next: 1 },
      { t: 'Ficar em silêncio e responder seco o resto do dia.', score: -2, fb: 'Muro de silêncio: o outro sente o clima sem entender o motivo.' },
    ] },
    { who: 'Par', say: '"Mas não foi nada demais, eu só quis brincar."', choices: [
      { t: '"Eu sei que sua intenção foi boa. Só fiquei pensando em como quem não te conhece pode ler."', score: 2, fb: 'Valida a intenção e separa intenção de impacto. Perfeito.', next: 2 },
      { t: '"Nada demais pra você, né?"', score: -2, fb: 'Desprezo. Vai escalar.' },
      { t: '"Tá bom, esquece."', score: -1, fb: 'Desistir deixa o incômodo guardado.' },
    ] },
    { who: 'Par', say: '"Hum… é, não tinha pensado por esse lado."', choices: [
      { t: '"Pode ser que a gente combine de mostrar antes quando o post for sobre nós dois?"', score: 2, fb: 'Pedido concreto e futuro: vira um combinado, não uma bronca.' },
      { t: '"Viu? Eu sempre tenho razão."', score: -2, fb: 'Transformou o acordo numa disputa.' },
    ] },
  ] },
  { id: 'atraso', title: 'Chegou atrasado de novo', emoji: '⏰', ctx: 'Vocês combinaram jantar às 20h. Seu par chegou 21h sem avisar.', steps: [
    { who: 'Você', say: 'Ele entra pela porta. Você diz:', choices: [
      { t: '"Você é sempre assim, nunca respeita meu tempo."', score: -2, fb: 'Generalização + crítica de caráter.' },
      { t: '"Fiquei preocupada e chateada esperando. O que aconteceu?"', score: 2, fb: 'Sentimento + pergunta. Abre espaço para ouvir.', next: 1 },
      { t: '"Tudo bem." (mas não está)', score: -1, fb: 'Engolir gera acúmulo.' },
    ] },
    { who: 'Par', say: '"O trânsito estava horrível e meu celular descarregou."', choices: [
      { t: '"Entendi. Da próxima, consegue avisar de outro jeito, pelo celular de alguém?"', score: 2, fb: 'Aceita o motivo e faz um pedido concreto.' },
      { t: '"Sempre tem uma desculpa."', score: -2, fb: 'Desprezo e generalização.' },
    ] },
  ] },
  { id: 'dinheiro', title: 'A compra inesperada', emoji: '💳', ctx: 'Você viu na fatura uma compra alta que não foi combinada.', steps: [
    { who: 'Você', say: 'Você aborda assim:', choices: [
      { t: 'Mandar print da fatura com "???"', score: -2, fb: 'Acusação silenciosa; o outro já chega defendendo.' },
      { t: '"Vi uma compra de R$ 600 na fatura e fiquei apreensivo com o mês. Me conta o que foi?"', score: 2, fb: 'Fato + sentimento + curiosidade.', next: 1 },
    ] },
    { who: 'Par', say: '"Era um presente pra sua mãe, ia ser surpresa."', choices: [
      { t: '"Que carinho… e ao mesmo tempo, combinamos de conversar antes de gastos acima de R$ 300. Podemos manter isso, mesmo pra surpresas?"', score: 2, fb: 'Reconhece o gesto e reforça o combinado sem humilhar.' },
      { t: '"Mesmo assim, você não pensa."', score: -2, fb: 'Crítica de caráter depois de uma boa intenção.' },
    ] },
  ] },
  { id: 'cansaco', title: 'Ela chegou exausta', emoji: '😮‍💨', ctx: 'Seu par chega do trabalho visivelmente cansado e responde curto.', steps: [
    { who: 'Você', say: 'Você pensa: "Ela está estranha comigo." E faz:', choices: [
      { t: '"Você tá com algum problema comigo?"', score: -1, fb: 'Personalização: puxa para você um cansaço que pode não ter relação.' },
      { t: '"Parece que o dia foi pesado. Quer conversar ou prefere um tempo?"', score: 2, fb: 'Rotula a emoção e oferece escolha.' },
      { t: 'Ficar ofendido e se afastar.', score: -2, fb: 'Reação a uma suposição não checada.' },
    ] },
  ] },
  { id: 'trabalho', title: 'Colaborador desmotivado', emoji: '💼', ctx: 'Um membro da equipe vem errando metas e parece desanimado.', steps: [
    { who: 'Você', say: 'Na conversa individual, você abre com:', choices: [
      { t: '"Seus números estão péssimos, o que está acontecendo?"', score: -1, fb: 'Começa pelo julgamento; a pessoa vai se defender.' },
      { t: '"Quero te apoiar a voltar ao seu melhor. Notei que nas últimas duas semanas as metas ficaram abaixo — como você está vendo isso?"', score: 2, fb: 'Propósito + fato + pergunta aberta.', next: 1 },
    ] },
    { who: 'Colaborador', say: '"Estou com problemas em casa e não consigo focar."', choices: [
      { t: '"Obrigado por confiar em mim. O que posso ajustar nas próximas semanas para te ajudar?"', score: 2, fb: 'Acolhe e busca solução prática.' },
      { t: '"Problemas pessoais ficam fora do trabalho."', score: -2, fb: 'Fecha a porta e perde a pessoa.' },
    ] },
  ] },
];

/* ───── reparos ───── */
export const REPAIRS = [
  'Podemos recomeçar? Falei do jeito errado.',
  'Peraí, a gente está do mesmo lado.',
  'Desculpa, isso saiu mais duro do que eu queria.',
  'Eu te amo, mesmo nervoso.',
  'Me ajuda a entender o que você está sentindo?',
  'Você tem razão nessa parte.',
  'Preciso de um abraço antes de continuar.',
  'Vamos dar uma pausa e voltar em 20 minutos?',
  'Entendi que te magoei. Não era minha intenção.',
  'Posso tentar dizer de novo, com calma?',
  'Estou ficando na defensiva, me dá um segundo.',
  'O que você precisa de mim agora?',
  'A gente vai resolver isso juntos.',
  'Eu ouvi você. Deixa eu repetir pra ver se entendi.',
  'Isso é importante pra mim, mas você é mais.',
  'Vamos falar de um assunto de cada vez?',
  'Desculpa por ter levantado a voz.',
  'Estou com medo de te perder nessa briga. Vamos devagar.',
];

/* ───── mapas do amor ───── */
export const LOVEMAP_QS = [
  'Qual é a maior preocupação dele(a) nesta semana?',
  'Qual a comida que mais conforta ele(a) num dia ruim?',
  'Qual sonho ele(a) ainda não realizou?',
  'Quem é a pessoa do trabalho com quem ele(a) mais se dá bem?',
  'O que mais estressa ele(a) ultimamente?',
  'Qual foi o momento mais feliz dele(a) neste ano?',
  'Qual música ele(a) escuta quando está triste?',
  'O que ele(a) faria com um dia inteiro livre?',
  'Qual é o maior medo dele(a) hoje?',
  'Que elogio ele(a) gosta mais de ouvir?',
  'Qual amigo(a) ele(a) sente falta de ver?',
  'O que ele(a) mudaria na rotina de vocês?',
  'Qual a lembrança de infância favorita dele(a)?',
  'Em que área ele(a) quer crescer neste ano?',
  'Qual é o jeito favorito dele(a) de receber carinho?',
  'O que deixa ele(a) inseguro(a)?',
  'Qual filme ou série ele(a) reveria várias vezes?',
  'Qual o lugar onde ele(a) mais quer viajar?',
  'Do que ele(a) mais se orgulha?',
  'Qual pedido de oração ele(a) faria hoje?',
  'Qual pequena coisa do dia a dia irrita ele(a)?',
  'O que ele(a) gostaria de aprender?',
  'Quem ele(a) admira e por quê?',
  'Qual foi a maior conquista dele(a) no trabalho?',
  'O que faz ele(a) se sentir amado(a) de verdade?',
  'Qual o maior arrependimento dele(a)?',
  'Qual cheiro traz boas lembranças para ele(a)?',
  'O que ele(a) quer que vocês façam juntos nos próximos meses?',
  'Qual tema ele(a) evita conversar?',
  'Como ele(a) gosta de ser cuidado(a) quando está doente?',
];

/* ───── combinados ───── */
export const PACT_TEMPLATES = [
  { title: 'Posts sobre nós', body: 'Antes de postar algo que envolva o outro ou nossa relação, mostramos primeiro.' },
  { title: 'Falar do outro em público', body: 'Não falamos mal um do outro para amigos ou família. Críticas são feitas a dois.' },
  { title: 'Limite de compra', body: 'Compras acima de R$ 300 são conversadas antes.' },
  { title: 'Celular à mesa', body: 'Nas refeições juntos, o celular fica longe.' },
  { title: 'Pausa na briga', body: 'Quando um pede pausa, o outro respeita. Voltamos em até 1 hora.' },
  { title: 'Não dormir brigados', body: 'Antes de dormir, pelo menos um gesto de reparo — mesmo que o assunto continue amanhã.' },
  { title: 'Sem "sempre" e "nunca"', body: 'Evitamos generalizações nas discussões; falamos do episódio.' },
  { title: 'Encontro semanal', body: 'Uma vez por semana, um tempo só nosso, sem trabalho.' },
  { title: 'Conversa de dinheiro', body: 'Todo domingo, 20 minutos olhando as finanças juntos.' },
  { title: 'Perguntar antes de supor', body: 'Se uma mensagem ficar ambígua, perguntamos antes de reagir.' },
  { title: 'Família de origem', body: 'Decisões do casal são tomadas pelo casal; família opina, não decide.' },
  { title: 'Oração juntos', body: 'Oramos juntos pelo menos uma vez por semana.' },
];

/* ───── manual de mim ───── */
export const MANUAL_FIELDS = [
  { id: 'critica', q: 'Como gosto de receber uma crítica' },
  { id: 'gatilhos', q: 'O que me tira do sério' },
  { id: 'acalmar', q: 'O que me acalma quando estou nervoso(a)' },
  { id: 'desculpa', q: 'Como um pedido de desculpas funciona comigo' },
  { id: 'amado', q: 'O que me faz sentir amado(a)' },
  { id: 'estresse', q: 'Como fico quando estou estressado(a) (e o que preciso)' },
  { id: 'espaco', q: 'Quando preciso de espaço, isso significa…' },
  { id: 'nao-faca', q: 'Por favor, nunca…' },
  { id: 'apoio', q: 'Num dia ruim, a melhor ajuda é…' },
  { id: 'comunicacao', q: 'Como prefiro conversar sobre assuntos sérios (hora, lugar, jeito)' },
];

/* ───── antes de postar / pré-mortem ───── */
export const BEFORE_POST = [
  { q: 'Quem pode ver isso? (família, trabalho, desconhecidos)', hint: 'Imagine a pessoa mais distante de você lendo.' },
  { q: 'Qual é a minha intenção com esse post?', hint: 'Seja honesto(a): informar, brincar, desabafar, provocar?' },
  { q: 'Escreva 3 jeitos diferentes de alguém interpretar.', hint: 'Inclua uma leitura maldosa.' },
  { q: 'Qual a pior leitura possível — e quem ela atinge?', hint: 'Você, seu par, sua família, seu trabalho?' },
  { q: 'Isso expõe algo do nosso relacionamento ou da outra pessoa?', hint: 'Se sim, ela concordou?' },
  { q: 'Daqui a 1 ano, eu ficaria tranquilo(a) com esse post?', hint: 'Prints são para sempre.' },
];
export const PREMORTEM = [
  { q: 'Qual é a decisão?', hint: 'Descreva em uma frase.' },
  { q: 'Imagine: 6 meses depois, deu tudo errado. O que aconteceu?', hint: 'Liste todas as causas que vierem.' },
  { q: 'Quais dessas causas são mais prováveis?', hint: 'Marque as 2 ou 3 principais.' },
  { q: 'O que dá para fazer agora para evitar cada uma?', hint: 'Ações concretas.' },
  { q: 'Qual seria o sinal de alerta para recuar?', hint: 'Um critério objetivo.' },
];
export const IFTHEN_IDEAS = [
  'Se eu sentir vontade de postar algo sobre nós, então mostro antes.',
  'Se a conversa esquentar, então peço a pausa em vez de levantar a voz.',
  'Se uma mensagem me incomodar, então espero 10 minutos e pergunto o que quis dizer.',
  'Se eu quiser comprar algo acima de R$ 200, então espero 24 horas.',
  'Se eu chegar estressado(a) do trabalho, então aviso antes de entrar em casa.',
  'Se eu perceber que estou supondo, então escrevo a pergunta de checagem.',
];
