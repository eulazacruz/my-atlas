/* Palavras-chave no original (hebraico no AT, grego no NT), com número Strong. Texto explicativo original do Vivalo. */
export interface OrigWord { pt: string[]; orig: string; tr: string; strong: string; nt: boolean; sentido: string; nota?: string }

export const ORIG: OrigWord[] = [
  // ───── Grego (NT)
  { nt: true, pt: ['amor', 'ama', 'amou', 'amai', 'amado', 'amados', 'amar'], orig: 'ἀγάπη / ἀγαπάω', tr: 'agápē / agapáō', strong: 'G26 / G25', sentido: 'Amor que escolhe o bem do outro, mesmo sem retorno. É o amor de Deus e o amor que Jesus ordena.', nota: 'Em João 21, Jesus pergunta com agapáō e Pedro responde com philéō (G5368, amor de amizade).' },
  { nt: true, pt: ['palavra', 'verbo'], orig: 'λόγος', tr: 'lógos', strong: 'G3056', sentido: 'Palavra, razão, mensagem. Em João 1, é o próprio Cristo: a expressão perfeita de Deus.' },
  { nt: true, pt: ['graça'], orig: 'χάρις', tr: 'cháris', strong: 'G5485', sentido: 'Favor imerecido; presente gratuito de Deus. Da mesma raiz de "alegria" (chará).' },
  { nt: true, pt: ['fé', 'crê', 'crer', 'creu', 'crede', 'creram', 'crendo'], orig: 'πίστις / πιστεύω', tr: 'pístis / pisteúō', strong: 'G4102 / G4100', sentido: 'Confiança que se apoia em alguém; fidelidade. Crer é confiar o peso da vida em Cristo.' },
  { nt: true, pt: ['paz'], orig: 'εἰρήνη', tr: 'eirḗnē', strong: 'G1515', sentido: 'Paz, inteireza, reconciliação. Ecoa o shalom hebraico: tudo no lugar certo.' },
  { nt: true, pt: ['esperança'], orig: 'ἐλπίς', tr: 'elpís', strong: 'G1680', sentido: 'Expectativa confiante, não um "talvez". Esperança bíblica é certeza ainda não vista.' },
  { nt: true, pt: ['espírito'], orig: 'πνεῦμα', tr: 'pneúma', strong: 'G4151', sentido: 'Sopro, vento, espírito. Usado para o Espírito Santo e para a dimensão interior do ser humano.' },
  { nt: true, pt: ['alma', 'vida'], orig: 'ψυχή', tr: 'psychḗ', strong: 'G5590', sentido: 'Vida, alma, o eu. "Perder a vida" e "perder a alma" usam a mesma palavra.' },
  { nt: true, pt: ['vida eterna'], orig: 'ζωὴ αἰώνιος', tr: 'zōḗ aiṓnios', strong: 'G2222 + G166', sentido: 'Vida da era vindoura: não só duração infinita, mas qualidade de vida com Deus, que começa agora (Jo 17:3).' },
  { nt: true, pt: ['pecado', 'pecados', 'pecou', 'pecar'], orig: 'ἁμαρτία', tr: 'hamartía', strong: 'G266', sentido: 'Errar o alvo. Ficar aquém do propósito para o qual fomos criados.' },
  { nt: true, pt: ['arrependimento', 'arrependei', 'arrependeu', 'arrepender'], orig: 'μετάνοια', tr: 'metánoia', strong: 'G3341', sentido: 'Mudança de mente que muda a direção. Não é só sentir remorso, é virar o caminho.' },
  { nt: true, pt: ['igreja', 'igrejas'], orig: 'ἐκκλησία', tr: 'ekklēsía', strong: 'G1577', sentido: 'Os "chamados para fora", reunidos. Igreja é gente, não prédio.' },
  { nt: true, pt: ['evangelho'], orig: 'εὐαγγέλιον', tr: 'euangélion', strong: 'G2098', sentido: 'Boa notícia; usado para anúncios de vitória de reis. A vitória de Cristo anunciada.' },
  { nt: true, pt: ['salvação', 'salvar', 'salvo', 'salvos'], orig: 'σωτηρία / σῴζω', tr: 'sōtēría / sṓzō', strong: 'G4991 / G4982', sentido: 'Livramento, cura, resgate completo. A mesma palavra é usada para cura física nos Evangelhos.' },
  { nt: true, pt: ['justiça', 'justificados', 'justificação'], orig: 'δικαιοσύνη', tr: 'dikaiosýnē', strong: 'G1343', sentido: 'Ser declarado justo e viver de modo justo. Em Romanos, é a justiça que Deus dá pela fé.' },
  { nt: true, pt: ['senhor'], orig: 'κύριος', tr: 'kýrios', strong: 'G2962', sentido: 'Senhor, dono. Na tradução grega do AT, substitui o nome de Deus — chamar Jesus de Kýrios era confessar sua divindade.' },
  { nt: true, pt: ['cristo'], orig: 'Χριστός', tr: 'Christós', strong: 'G5547', sentido: 'Ungido; equivalente grego de Messias. Não é sobrenome, é título.' },
  { nt: true, pt: ['carne'], orig: 'σάρξ', tr: 'sárx', strong: 'G4561', sentido: 'Corpo humano, ou a natureza humana inclinada ao pecado, dependendo do contexto (ex.: Gl 5).' },
  { nt: true, pt: ['poder', 'virtude'], orig: 'δύναμις', tr: 'dýnamis', strong: 'G1411', sentido: 'Poder, capacidade, força em ação. Também usado para milagres.' },
  { nt: true, pt: ['mundo'], orig: 'κόσμος', tr: 'kósmos', strong: 'G2889', sentido: 'Mundo ordenado; a humanidade; ou o sistema que se opõe a Deus — depende do contexto.' },
  { nt: true, pt: ['consolador'], orig: 'παράκλητος', tr: 'paráklētos', strong: 'G3875', sentido: 'Aquele chamado para estar ao lado: advogado, ajudador, conselheiro. Título do Espírito Santo.' },
  { nt: true, pt: ['paciência', 'perseverança'], orig: 'ὑπομονή', tr: 'hypomonḗ', strong: 'G5281', sentido: 'Permanecer debaixo do peso sem desistir. Resistência ativa, não passividade.' },
  { nt: true, pt: ['comunhão'], orig: 'κοινωνία', tr: 'koinōnía', strong: 'G2842', sentido: 'Participação comum, partilha. Inclui partilhar a vida, os bens e o sofrimento.' },
  { nt: true, pt: ['misericórdia'], orig: 'ἔλεος', tr: 'éleos', strong: 'G1656', sentido: 'Compaixão que age para aliviar quem sofre.' },
  { nt: true, pt: ['verdade'], orig: 'ἀλήθεια', tr: 'alḗtheia', strong: 'G225', sentido: 'O que não está escondido; realidade. Jesus é a verdade em pessoa (Jo 14:6).' },
  { nt: true, pt: ['discípulo', 'discípulos'], orig: 'μαθητής', tr: 'mathētḗs', strong: 'G3101', sentido: 'Aprendiz que segue o mestre de perto para ficar parecido com ele.' },
  { nt: true, pt: ['bem-aventurados', 'bem-aventurado'], orig: 'μακάριος', tr: 'makários', strong: 'G3107', sentido: 'Feliz, abençoado, em situação privilegiada diante de Deus.' },
  { nt: true, pt: ['mansidão', 'mansos', 'manso'], orig: 'πραΰς', tr: 'praýs', strong: 'G4239', sentido: 'Força sob controle — usado para cavalos domados. Não é fraqueza.' },
  { nt: true, pt: ['longanimidade'], orig: 'μακροθυμία', tr: 'makrothymía', strong: 'G3115', sentido: '"Ânimo longo": demorar para se irar, suportar pessoas com paciência.' },
  { nt: true, pt: ['domínio próprio', 'temperança'], orig: 'ἐγκράτεια', tr: 'enkráteia', strong: 'G1466', sentido: 'Ter poder sobre si mesmo; autocontrole como fruto do Espírito.' },
  { nt: true, pt: ['gratidão', 'graças'], orig: 'εὐχαριστέω', tr: 'eucharistéō', strong: 'G2168', sentido: 'Dar graças; reconhecer a graça recebida. Origem da palavra "eucaristia".' },
  { nt: true, pt: ['adorar', 'adoração', 'adoravam'], orig: 'προσκυνέω', tr: 'proskynéō', strong: 'G4352', sentido: 'Prostrar-se, inclinar-se em reverência; adorar com o corpo e a vida.' },
  // ───── Hebraico (AT)
  { nt: false, pt: ['misericórdia', 'benignidade', 'bondade', 'amor'], orig: 'חֶסֶד', tr: 'chésed', strong: 'H2617', sentido: 'Amor leal de aliança: fidelidade que não desiste. Uma das palavras mais ricas do AT.' },
  { nt: false, pt: ['paz'], orig: 'שָׁלוֹם', tr: 'shalôm', strong: 'H7965', sentido: 'Inteireza, bem-estar completo, relações restauradas. Mais que ausência de conflito.' },
  { nt: false, pt: ['fidelidade', 'fé', 'fiel'], orig: 'אֱמוּנָה', tr: 'emunáh', strong: 'H530', sentido: 'Firmeza, confiabilidade. Da raiz aman, de onde vem "amém" (é firme!).' },
  { nt: false, pt: ['verdade'], orig: 'אֱמֶת', tr: 'emét', strong: 'H571', sentido: 'Verdade como confiabilidade: aquilo em que se pode apoiar.' },
  { nt: false, pt: ['justiça'], orig: 'צְדָקָה', tr: 'tsedaqáh', strong: 'H6666', sentido: 'Retidão nas relações; viver de acordo com o que é certo diante de Deus e do próximo.' },
  { nt: false, pt: ['juízo', 'direito'], orig: 'מִשְׁפָּט', tr: 'mishpát', strong: 'H4941', sentido: 'Justiça aplicada, decisão justa, especialmente em favor dos fracos.' },
  { nt: false, pt: ['espírito', 'vento', 'fôlego'], orig: 'רוּחַ', tr: 'rúach', strong: 'H7307', sentido: 'Vento, sopro, espírito. O Espírito pairava sobre as águas (Gn 1:2).' },
  { nt: false, pt: ['alma'], orig: 'נֶפֶשׁ', tr: 'néfesh', strong: 'H5315', sentido: 'O ser vivo inteiro, a pessoa. "Bendize, ó minha alma" = "bendiga, todo o meu ser".' },
  { nt: false, pt: ['coração'], orig: 'לֵב / לֵבָב', tr: 'lév / levav', strong: 'H3820 / H3824', sentido: 'Centro da pessoa: pensamentos, decisões e emoções. No hebraico, pensa-se com o coração.' },
  { nt: false, pt: ['senhor'], orig: 'יהוה', tr: 'YHWH (Javé)', strong: 'H3068', sentido: 'O nome pessoal de Deus revelado a Moisés: "Eu Sou o que Sou". Muitas Bíblias traduzem por SENHOR.' },
  { nt: false, pt: ['deus'], orig: 'אֱלֹהִים', tr: 'Elohím', strong: 'H430', sentido: 'Deus; forma plural de majestade usada com verbos no singular.' },
  { nt: false, pt: ['lei'], orig: 'תּוֹרָה', tr: 'Toráh', strong: 'H8451', sentido: 'Instrução, ensino de um pai. Mais que regras: direção para a vida.' },
  { nt: false, pt: ['aliança', 'concerto'], orig: 'בְּרִית', tr: 'berít', strong: 'H1285', sentido: 'Pacto de compromisso entre duas partes; base do relacionamento de Deus com seu povo — e figura do casamento.' },
  { nt: false, pt: ['graça', 'favor'], orig: 'חֵן', tr: 'chén', strong: 'H2580', sentido: 'Favor, encanto, aceitação. "Noé achou graça aos olhos do Senhor."' },
  { nt: false, pt: ['compaixão', 'misericórdias'], orig: 'רַחֲמִים', tr: 'rachamím', strong: 'H7356', sentido: 'Compaixão profunda; da mesma raiz de "útero": amor de mãe.' },
  { nt: false, pt: ['glória'], orig: 'כָּבוֹד', tr: 'kavód', strong: 'H3519', sentido: 'Peso, importância, esplendor. Glorificar a Deus é dar a ele o peso que ele tem.' },
  { nt: false, pt: ['santo', 'santidade', 'santo dos santos'], orig: 'קֹדֶשׁ', tr: 'qódesh', strong: 'H6944', sentido: 'Separado, diferente, dedicado a Deus.' },
  { nt: false, pt: ['converter', 'voltar', 'tornai'], orig: 'שׁוּב', tr: 'shúv', strong: 'H7725', sentido: 'Voltar, dar meia-volta. A palavra hebraica do arrependimento.' },
  { nt: false, pt: ['salvação', 'livramento'], orig: 'יְשׁוּעָה', tr: 'yeshuáh', strong: 'H3444', sentido: 'Salvação, livramento. Da mesma raiz do nome Yeshua — Jesus.' },
  { nt: false, pt: ['redentor', 'resgatar', 'remido'], orig: 'גָּאַל', tr: 'gaál', strong: 'H1350', sentido: 'Resgatar como parente próximo (o go\'el), como Boaz fez por Rute.' },
  { nt: false, pt: ['temor', 'temer', 'temei', 'teme'], orig: 'יָרֵא', tr: 'yaré', strong: 'H3372', sentido: 'Temer, reverenciar. Temor do Senhor é reverência que leva à sabedoria.' },
  { nt: false, pt: ['ouve', 'ouvir', 'escuta'], orig: 'שָׁמַע', tr: 'shamá', strong: 'H8085', sentido: 'Ouvir e obedecer. "Shemá, Israel" (Dt 6:4): ouvir de verdade já inclui fazer.' },
  { nt: false, pt: ['bendize', 'bendito', 'abençoar', 'bênção'], orig: 'בָּרַךְ', tr: 'barákh', strong: 'H1288', sentido: 'Abençoar; ligado a "ajoelhar". Bênção é palavra que dá vida.' },
  { nt: false, pt: ['esperar', 'esperam', 'espera'], orig: 'קָוָה', tr: 'qaváh', strong: 'H6960', sentido: 'Esperar com expectativa; também "trançar uma corda": esperar é se entrelaçar em Deus (Is 40:31).' },
  { nt: false, pt: ['confiar', 'confia', 'confiança'], orig: 'בָּטַח', tr: 'batách', strong: 'H982', sentido: 'Confiar, sentir-se seguro, apoiar-se com todo o peso.' },
  { nt: false, pt: ['sabedoria'], orig: 'חָכְמָה', tr: 'chokmáh', strong: 'H2451', sentido: 'Habilidade para viver bem; usada também para artesãos habilidosos.' },
  { nt: false, pt: ['ajudadora', 'auxílio', 'socorro'], orig: 'עֵזֶר', tr: 'ézer', strong: 'H5828', sentido: 'Ajuda essencial. Usada para Deus como socorro de Israel — não indica inferioridade.' },
  { nt: false, pt: ['conhecer', 'conheceu', 'conhece'], orig: 'יָדַע', tr: 'yadá', strong: 'H3045', sentido: 'Conhecer por experiência e intimidade, não só por informação.' },
];

const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Palavras-chave que aparecem no capítulo (texto já carregado). */
export function wordsIn(text: string, nt: boolean): OrigWord[] {
  const t = ` ${n(text).replace(/[^a-z\s-]/g, ' ')} `;
  return ORIG.filter((w) => w.nt === nt && w.pt.some((p) => t.includes(` ${n(p)} `)));
}
