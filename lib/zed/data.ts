/* Terra Morta — dados do jogo: itens, loot, profissões, traços e tipos de zumbi. Conteúdo original do Vivalo. */

export type Cat = 'melee' | 'gun' | 'ammo' | 'food' | 'drink' | 'med' | 'tool' | 'mat' | 'bag' | 'light' | 'wear' | 'misc';
export interface ItemDef {
  id: string; name: string; cat: Cat; w: number; icon: string; stack?: number; desc?: string;
  // armas
  dmg?: number; range?: number; cd?: number; dur?: number; noise?: number; ammo?: string; mag?: number; spread?: number; pellets?: number; twoHand?: boolean; stam?: number;
  // consumo
  hunger?: number; thirst?: number; spoil?: number; fatigue?: number; uses?: number; sick?: number;
  // médico
  heal?: number; stopBleed?: boolean; disinfect?: boolean; pain?: boolean; antibio?: boolean;
  // equipamento
  cap?: number; armor?: number; battery?: number;
}
const I = (d: ItemDef) => d;
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  // corpo a corpo
  I({ id: 'faca', name: 'Faca de cozinha', cat: 'melee', w: 0.3, icon: '🔪', dmg: 22, range: 1.0, cd: 0.45, dur: 40, noise: 2, stam: 4 }),
  I({ id: 'taco', name: 'Taco de beisebol', cat: 'melee', w: 1.5, icon: '🏏', dmg: 38, range: 1.5, cd: 0.8, dur: 70, noise: 5, stam: 10, twoHand: true }),
  I({ id: 'pecabra', name: 'Pé de cabra', cat: 'melee', w: 1.8, icon: '🪛', dmg: 34, range: 1.3, cd: 0.75, dur: 160, noise: 5, stam: 9 }),
  I({ id: 'cano', name: 'Cano de ferro', cat: 'melee', w: 2, icon: '🔩', dmg: 32, range: 1.4, cd: 0.8, dur: 120, noise: 5, stam: 10 }),
  I({ id: 'machado', name: 'Machado', cat: 'melee', w: 3, icon: '🪓', dmg: 62, range: 1.5, cd: 1.05, dur: 110, noise: 6, stam: 15, twoHand: true }),
  I({ id: 'facao', name: 'Facão', cat: 'melee', w: 1.2, icon: '🗡️', dmg: 48, range: 1.4, cd: 0.7, dur: 90, noise: 3, stam: 9 }),
  I({ id: 'martelo', name: 'Martelo', cat: 'melee', w: 1, icon: '🔨', dmg: 26, range: 1.1, cd: 0.6, dur: 100, noise: 4, stam: 7 }),
  I({ id: 'pa', name: 'Pá', cat: 'melee', w: 2.5, icon: '🪏', dmg: 36, range: 1.7, cd: 0.95, dur: 90, noise: 6, stam: 13, twoHand: true }),
  I({ id: 'frigideira', name: 'Frigideira', cat: 'melee', w: 1.4, icon: '🍳', dmg: 24, range: 1.1, cd: 0.7, dur: 60, noise: 8, stam: 8 }),
  I({ id: 'katana', name: 'Katana', cat: 'melee', w: 1.3, icon: '⚔️', dmg: 70, range: 1.7, cd: 0.7, dur: 140, noise: 3, stam: 10, twoHand: true }),
  // armas de fogo
  I({ id: 'pistola', name: 'Pistola 9mm', cat: 'gun', w: 1, icon: '🔫', dmg: 55, range: 14, cd: 0.35, noise: 40, ammo: 'b9mm', mag: 15, spread: 0.06 }),
  I({ id: 'revolver', name: 'Revólver .38', cat: 'gun', w: 1.1, icon: '🔫', dmg: 70, range: 14, cd: 0.55, noise: 42, ammo: 'b38', mag: 6, spread: 0.05 }),
  I({ id: 'espingarda', name: 'Espingarda 12', cat: 'gun', w: 3.5, icon: '🔫', dmg: 34, range: 8, cd: 0.95, noise: 60, ammo: 'b12', mag: 6, spread: 0.32, pellets: 6, twoHand: true }),
  I({ id: 'rifle', name: 'Rifle de caça', cat: 'gun', w: 4, icon: '🔫', dmg: 140, range: 24, cd: 1.3, noise: 65, ammo: 'b308', mag: 5, spread: 0.015, twoHand: true }),
  I({ id: 'fuzil', name: 'Fuzil de assalto', cat: 'gun', w: 3.6, icon: '🔫', dmg: 60, range: 20, cd: 0.16, noise: 70, ammo: 'b556', mag: 30, spread: 0.07, twoHand: true }),
  I({ id: 'submetralhadora', name: 'Submetralhadora', cat: 'gun', w: 2.4, icon: '🔫', dmg: 38, range: 12, cd: 0.11, noise: 45, ammo: 'b9mm', mag: 30, spread: 0.1, twoHand: true }),
  I({ id: 'cano_serrado', name: 'Espingarda de cano serrado', cat: 'gun', w: 2.2, icon: '🔫', dmg: 30, range: 5.5, cd: 0.8, noise: 62, ammo: 'b12', mag: 2, spread: 0.45, pellets: 7, twoHand: true }),
  I({ id: 'b556', name: 'Munição 5.56', cat: 'ammo', w: 0.012, icon: '🟠', stack: 60 }),
  I({ id: 'b9mm', name: 'Munição 9mm', cat: 'ammo', w: 0.01, icon: '🟡', stack: 60 }),
  I({ id: 'b38', name: 'Munição .38', cat: 'ammo', w: 0.012, icon: '🟡', stack: 60 }),
  I({ id: 'b12', name: 'Cartucho calibre 12', cat: 'ammo', w: 0.03, icon: '🔴', stack: 30 }),
  I({ id: 'b308', name: 'Munição .308', cat: 'ammo', w: 0.02, icon: '🟤', stack: 40 }),
  // comida
  I({ id: 'feijao', name: 'Feijão em lata', cat: 'food', w: 0.5, icon: '🥫', hunger: 35, desc: 'Precisa de abridor ou faca para abrir.' }),
  I({ id: 'atum', name: 'Atum em lata', cat: 'food', w: 0.2, icon: '🐟', hunger: 22 }),
  I({ id: 'sardinha', name: 'Sardinha em lata', cat: 'food', w: 0.2, icon: '🐟', hunger: 20 }),
  I({ id: 'biscoito', name: 'Pacote de biscoito', cat: 'food', w: 0.2, icon: '🍪', hunger: 14 }),
  I({ id: 'barra', name: 'Barra de cereal', cat: 'food', w: 0.1, icon: '🍫', hunger: 10 }),
  I({ id: 'arroz', name: 'Pacote de arroz', cat: 'food', w: 1, icon: '🍚', hunger: 60, desc: 'Cru deixa doente. Cozinhe numa fogueira ou fogão.', sick: 20 }),
  I({ id: 'arrozcozido', name: 'Arroz cozido', cat: 'food', w: 0.8, icon: '🍛', hunger: 55, spoil: 2 }),
  I({ id: 'pao', name: 'Pão', cat: 'food', w: 0.3, icon: '🍞', hunger: 18, spoil: 3 }),
  I({ id: 'maca', name: 'Maçã', cat: 'food', w: 0.2, icon: '🍎', hunger: 8, thirst: 4, spoil: 5 }),
  I({ id: 'carne', name: 'Carne crua', cat: 'food', w: 0.5, icon: '🥩', hunger: 30, spoil: 1, sick: 30, desc: 'Cozinhe antes de comer.' }),
  I({ id: 'carneassada', name: 'Carne assada', cat: 'food', w: 0.4, icon: '🍖', hunger: 40, spoil: 2 }),
  I({ id: 'milho', name: 'Milho', cat: 'food', w: 0.3, icon: '🌽', hunger: 12, spoil: 6 }),
  I({ id: 'mel', name: 'Pote de mel', cat: 'food', w: 0.4, icon: '🍯', hunger: 18 }),
  // bebida
  I({ id: 'agua', name: 'Garrafa de água', cat: 'drink', w: 0.6, icon: '💧', thirst: 45, uses: 1, desc: 'Vazia, pode ser enchida numa torneira, poço ou rio.' }),
  I({ id: 'garrafavazia', name: 'Garrafa vazia', cat: 'misc', w: 0.1, icon: '🍾', desc: 'Encha com água ou use num coquetel molotov.' }),
  I({ id: 'refri', name: 'Refrigerante', cat: 'drink', w: 0.4, icon: '🥤', thirst: 30, hunger: 4 }),
  I({ id: 'suco', name: 'Caixa de suco', cat: 'drink', w: 0.3, icon: '🧃', thirst: 25, hunger: 4 }),
  I({ id: 'aguasuja', name: 'Água do rio (não tratada)', cat: 'drink', w: 0.6, icon: '🫗', thirst: 40, sick: 25, desc: 'Ferva antes de beber.' }),
  I({ id: 'cafe', name: 'Café solúvel', cat: 'drink', w: 0.2, icon: '☕', thirst: 5, fatigue: -25 }),
  // médicos
  I({ id: 'bandagem', name: 'Bandagem', cat: 'med', w: 0.05, icon: '🩹', stopBleed: true, heal: 5, stack: 10 }),
  I({ id: 'pano', name: 'Tira de pano', cat: 'med', w: 0.05, icon: '🧻', stopBleed: true, stack: 10, desc: 'Improvisada. Pode infeccionar se não desinfetar.' }),
  I({ id: 'alcool', name: 'Álcool / desinfetante', cat: 'med', w: 0.3, icon: '🧴', disinfect: true, uses: 6 }),
  I({ id: 'analgesico', name: 'Analgésico', cat: 'med', w: 0.05, icon: '💊', pain: true, heal: 6, stack: 10 }),
  I({ id: 'antibiotico', name: 'Antibiótico', cat: 'med', w: 0.05, icon: '💉', antibio: true, stack: 6, desc: 'Combate infecção de feridas (não cura mordida).' }),
  I({ id: 'kit', name: 'Kit de primeiros socorros', cat: 'med', w: 0.8, icon: '🧰', heal: 30, stopBleed: true, disinfect: true }),
  I({ id: 'tala', name: 'Tala', cat: 'med', w: 0.3, icon: '🦴', heal: 10 }),
  // ferramentas e materiais
  I({ id: 'tabua', name: 'Tábua', cat: 'mat', w: 1.2, icon: '🪵', stack: 10 }),
  I({ id: 'pregos', name: 'Pregos', cat: 'mat', w: 0.005, icon: '📍', stack: 100 }),
  I({ id: 'serrote', name: 'Serrote', cat: 'tool', w: 0.8, icon: '🪚' }),
  I({ id: 'abridor', name: 'Abridor de latas', cat: 'tool', w: 0.1, icon: '🥄' }),
  I({ id: 'fosforo', name: 'Caixa de fósforos', cat: 'tool', w: 0.05, icon: '🔥', uses: 20 }),
  I({ id: 'isqueiro', name: 'Isqueiro', cat: 'tool', w: 0.05, icon: '🔥', uses: 60 }),
  I({ id: 'panela', name: 'Panela', cat: 'tool', w: 1, icon: '🍲' }),
  I({ id: 'gasolina', name: 'Galão de gasolina', cat: 'mat', w: 3, icon: '⛽', uses: 10 }),
  I({ id: 'trapo', name: 'Trapo', cat: 'mat', w: 0.05, icon: '🧶', stack: 20 }),
  I({ id: 'fita', name: 'Fita adesiva', cat: 'mat', w: 0.1, icon: '🎞️', uses: 5 }),
  I({ id: 'molotov', name: 'Coquetel molotov', cat: 'misc', w: 0.7, icon: '🍾', dmg: 999, noise: 25, desc: 'Arremesse para incendiar uma área.' }),
  I({ id: 'pedra', name: 'Garrafa para distrair', cat: 'misc', w: 0.3, icon: '🫙', noise: 18, desc: 'Arremesse para atrair zumbis para longe.' }),
  I({ id: 'mapa', name: 'Mapa da região', cat: 'misc', w: 0.05, icon: '🗺️', desc: 'Mostra o mapa completo da cidade.' }),
  I({ id: 'relogio', name: 'Relógio de pulso', cat: 'misc', w: 0.05, icon: '⌚' }),
  I({ id: 'sementes', name: 'Pacote de sementes', cat: 'misc', w: 0.05, icon: '🌱', stack: 10, desc: 'Plante numa horta para colher comida.' }),
  I({ id: 'radio', name: 'Rádio portátil', cat: 'misc', w: 0.6, icon: '📻', desc: 'Às vezes capta transmissões de outros sobreviventes.' }),
  I({ id: 'livro', name: 'Livro velho', cat: 'misc', w: 0.4, icon: '📕', fatigue: 0, desc: 'Ler acalma e passa o tempo.' }),
  I({ id: 'chaves', name: 'Chave de carro', cat: 'misc', w: 0.02, icon: '🔑' }),
  // luz e bolsas
  I({ id: 'lanterna', name: 'Lanterna', cat: 'light', w: 0.4, icon: '🔦', battery: 100 }),
  I({ id: 'pilha', name: 'Pilhas', cat: 'misc', w: 0.05, icon: '🔋', stack: 8 }),
  I({ id: 'mochila', name: 'Mochila escolar', cat: 'bag', w: 0.6, icon: '🎒', cap: 10 }),
  I({ id: 'mochilagrande', name: 'Mochila de trilha', cat: 'bag', w: 1, icon: '🎒', cap: 18 }),
  I({ id: 'mochilamilitar', name: 'Mochila militar', cat: 'bag', w: 1.4, icon: '🎒', cap: 25 }),
  // proteção
  I({ id: 'jaqueta', name: 'Jaqueta de couro', cat: 'wear', w: 1.2, icon: '🧥', armor: 0.25 }),
  I({ id: 'colete', name: 'Colete policial', cat: 'wear', w: 2.5, icon: '🦺', armor: 0.5 }),
  I({ id: 'capacete', name: 'Capacete', cat: 'wear', w: 1, icon: '⛑️', armor: 0.15 }),
].map((d) => [d.id, d]));

/* Tabelas de loot por tipo de móvel/lugar: [item, peso, qtd mín, qtd máx] */
type L = [string, number, number?, number?];
export const LOOT: Record<string, { rolls: [number, number]; empty: number; items: L[] }> = {
  geladeira: { rolls: [1, 4], empty: 0.25, items: [['carne', 3], ['maca', 4], ['pao', 2], ['suco', 3], ['refri', 3], ['agua', 4], ['milho', 2]] },
  armario_cozinha: { rolls: [1, 4], empty: 0.2, items: [['feijao', 5], ['atum', 4], ['sardinha', 3], ['biscoito', 4], ['arroz', 3], ['mel', 1], ['cafe', 2], ['abridor', 2], ['faca', 3], ['panela', 2], ['frigideira', 2], ['garrafavazia', 2], ['fosforo', 2], ['barra', 2]] },
  guarda_roupa: { rolls: [1, 3], empty: 0.3, items: [['trapo', 5, 2, 5], ['mochila', 2], ['jaqueta', 1], ['lanterna', 1], ['pilha', 1, 1, 3], ['taco', 1], ['revolver', 0.25], ['b38', 0.4, 6, 18]] },
  comoda: { rolls: [1, 3], empty: 0.35, items: [['trapo', 4, 1, 4], ['livro', 3], ['relogio', 1], ['isqueiro', 1], ['analgesico', 2, 1, 3], ['pilha', 2, 1, 4], ['chaves', 1], ['radio', 0.5], ['mapa', 0.6]] },
  banheiro: { rolls: [1, 3], empty: 0.25, items: [['bandagem', 4, 1, 4], ['alcool', 3], ['analgesico', 3, 1, 4], ['antibiotico', 0.6, 1, 2], ['trapo', 2, 1, 3]] },
  estante: { rolls: [1, 2], empty: 0.5, items: [['livro', 6], ['mapa', 1], ['radio', 0.5], ['pilha', 1, 1, 2]] },
  mercado: { rolls: [2, 6], empty: 0.15, items: [['feijao', 6, 1, 3], ['atum', 5, 1, 3], ['sardinha', 4, 1, 3], ['biscoito', 5, 1, 3], ['arroz', 4], ['agua', 6, 1, 3], ['refri', 5, 1, 3], ['suco', 4, 1, 2], ['barra', 4, 1, 4], ['mel', 1], ['cafe', 2], ['abridor', 1], ['pilha', 2, 1, 4], ['fosforo', 2]] },
  farmacia: { rolls: [2, 5], empty: 0.15, items: [['bandagem', 6, 2, 6], ['alcool', 4], ['analgesico', 5, 2, 6], ['antibiotico', 3, 1, 3], ['kit', 1.5], ['tala', 2], ['agua', 1]] },
  hospital: { rolls: [1, 4], empty: 0.25, items: [['bandagem', 6, 2, 8], ['alcool', 4], ['antibiotico', 3, 1, 4], ['kit', 2], ['tala', 3], ['analgesico', 4, 2, 6]] },
  policia: { rolls: [1, 4], empty: 0.3, items: [['pistola', 2], ['b9mm', 5, 10, 30], ['espingarda', 1], ['b12', 3, 6, 18], ['colete', 1.5], ['capacete', 1], ['lanterna', 2], ['pilha', 2, 2, 4], ['mochilamilitar', 0.6], ['revolver', 1], ['b38', 2, 6, 18], ['submetralhadora', 0.5], ['fuzil', 0.25], ['b556', 1, 10, 30]] },
  armas: { rolls: [1, 4], empty: 0.2, items: [['pistola', 2], ['revolver', 2], ['espingarda', 1.5], ['rifle', 1], ['b9mm', 4, 15, 45], ['b38', 3, 12, 30], ['b12', 3, 8, 24], ['b308', 2, 5, 15], ['facao', 1.5], ['katana', 0.3], ['mochilagrande', 1], ['cano_serrado', 0.8], ['submetralhadora', 0.4], ['fuzil', 0.3], ['b556', 1.5, 10, 30]] },
  vazio: { rolls: [0, 0], empty: 1, items: [] },
  ferragens: { rolls: [2, 5], empty: 0.15, items: [['sementes', 2, 1, 3], ['tabua', 5, 2, 6], ['pregos', 6, 20, 60], ['martelo', 4], ['serrote', 3], ['machado', 1.5], ['pecabra', 2.5], ['pa', 2], ['fita', 3], ['lanterna', 2], ['pilha', 3, 2, 6], ['gasolina', 1], ['cano', 2]] },
  caixa: { rolls: [1, 4], empty: 0.3, items: [['tabua', 4, 1, 4], ['pregos', 4, 10, 40], ['cano', 2], ['pecabra', 1.5], ['trapo', 3, 2, 6], ['gasolina', 1], ['garrafavazia', 3, 1, 3], ['fita', 1], ['martelo', 1], ['machado', 0.6]] },
  porta_malas: { rolls: [1, 3], empty: 0.4, items: [['gasolina', 2], ['pecabra', 2], ['agua', 2], ['mochila', 1.5], ['mochilagrande', 0.7], ['kit', 0.7], ['lanterna', 1], ['taco', 1], ['pilha', 1, 1, 3]] },
  posto: { rolls: [1, 4], empty: 0.2, items: [['refri', 5, 1, 3], ['biscoito', 5, 1, 3], ['barra', 5, 1, 3], ['agua', 4, 1, 2], ['mapa', 2], ['isqueiro', 2], ['pilha', 2, 1, 4], ['gasolina', 1.5], ['fita', 1]] },
  fazenda: { rolls: [1, 3], empty: 0.3, items: [['sementes', 3, 1, 4], ['milho', 4, 2, 5], ['maca', 3, 2, 5], ['pa', 2], ['machado', 1.5], ['rifle', 0.6], ['b308', 1, 5, 10], ['espingarda', 0.6], ['b12', 1, 4, 10], ['tabua', 2, 1, 3], ['mel', 1]] },
  escola: { rolls: [1, 3], empty: 0.35, items: [['mochila', 4], ['livro', 4], ['suco', 2], ['biscoito', 2], ['taco', 1.5], ['bandagem', 1]] },
  igreja: { rolls: [1, 2], empty: 0.5, items: [['livro', 4], ['agua', 2], ['pao', 2]] },
  corpo: { rolls: [0, 2], empty: 0.55, items: [['trapo', 4, 1, 2], ['chaves', 1], ['isqueiro', 1], ['pilha', 1], ['barra', 1], ['b9mm', 0.6, 3, 10], ['faca', 1], ['analgesico', 1], ['relogio', 0.6]] },
  corpo_policia: { rolls: [1, 3], empty: 0.1, items: [['b9mm', 4, 5, 15], ['pistola', 1], ['lanterna', 1], ['colete', 0.6]] },
};

/* Profissões e traços */
export interface Skills { melee: number; guns: number; carp: number; aid: number; stealth: number; fitness: number; cook: number }
export const PROFS: { id: string; name: string; emoji: string; desc: string; skills: Partial<Skills>; items: [string, number?][] }[] = [
  { id: 'desempregado', name: 'Desempregado', emoji: '🧍', desc: 'Sem bônus, mas com 8 pontos extras para traços.', skills: {}, items: [] },
  { id: 'policial', name: 'Policial', emoji: '👮', desc: 'Mira e recarga melhores.', skills: { guns: 3, fitness: 1 }, items: [['lanterna']] },
  { id: 'enfermeira', name: 'Enfermeiro(a)', emoji: '🩺', desc: 'Cura mais rápido e trata feridas melhor.', skills: { aid: 3 }, items: [['bandagem', 3]] },
  { id: 'carpinteiro', name: 'Carpinteiro(a)', emoji: '🪚', desc: 'Barricadas mais fortes e rápidas; tira tábuas dos móveis.', skills: { carp: 3, melee: 1 }, items: [['martelo']] },
  { id: 'bombeiro', name: 'Bombeiro(a)', emoji: '🧑‍🚒', desc: 'Fôlego e força; machado é sua arma.', skills: { fitness: 2, melee: 2 }, items: [] },
  { id: 'cozinheiro', name: 'Cozinheiro(a)', emoji: '🧑‍🍳', desc: 'Cozinha sem errar e a comida rende mais.', skills: { cook: 3 }, items: [['faca']] },
  { id: 'atleta', name: 'Atleta', emoji: '🏃', desc: 'Corre mais e se cansa menos.', skills: { fitness: 3 }, items: [] },
  { id: 'ladrao', name: 'Ex-ladrão(a)', emoji: '🥷', desc: 'Furtivo: os zumbis demoram a notar você.', skills: { stealth: 3 }, items: [['pecabra']] },
  { id: 'cacador', name: 'Caçador(a)', emoji: '🦌', desc: 'Bom com rifle e em silêncio na mata.', skills: { guns: 2, stealth: 1 }, items: [['faca']] },
];
export const TRAITS: { id: string; name: string; cost: number; desc: string }[] = [
  { id: 'forte', name: 'Forte', cost: 4, desc: '+30% de dano corpo a corpo e carrega mais peso' },
  { id: 'veloz', name: 'Pés ligeiros', cost: 3, desc: 'Anda e corre mais rápido' },
  { id: 'olhos', name: 'Olhos de águia', cost: 2, desc: 'Enxerga mais longe, inclusive à noite' },
  { id: 'resistente', name: 'Pele grossa', cost: 3, desc: 'Arranhões e cortes acontecem menos' },
  { id: 'organizado', name: 'Organizado', cost: 3, desc: '+30% de espaço na mochila' },
  { id: 'sono', name: 'Sono leve', cost: 1, desc: 'Dorme menos e acorda com barulho' },
  { id: 'fraco', name: 'Fraco', cost: -3, desc: '-25% de dano e menos peso' },
  { id: 'lento', name: 'Lento', cost: -3, desc: 'Anda mais devagar' },
  { id: 'faminto', name: 'Fome de leão', cost: -2, desc: 'Sente fome mais rápido' },
  { id: 'medroso', name: 'Medroso', cost: -2, desc: 'Erra mais quando há muitos zumbis perto' },
  { id: 'barulhento', name: 'Desastrado', cost: -2, desc: 'Faz mais barulho ao andar' },
  { id: 'miope', name: 'Míope', cost: -2, desc: 'Enxerga menos longe' },
];

/* Zumbis: andarilho, recém-transformado (corredor), rastejante, inchado e blindado */
export type ZType = 'walker' | 'runner' | 'crawler' | 'bloated' | 'armored';
export const ZTYPES: Record<ZType, { name: string; speed: number; hp: number; dmg: number; sight: number; armor: number; weight: number }> = {
  walker: { name: 'Andarilho', speed: 0.95, hp: 100, dmg: 1, sight: 1, armor: 0, weight: 70 },
  runner: { name: 'Recém-transformado', speed: 3.4, hp: 80, dmg: 1.2, sight: 1.2, armor: 0, weight: 7 },
  crawler: { name: 'Rastejante', speed: 0.55, hp: 55, dmg: 0.8, sight: 0.5, armor: 0, weight: 9 },
  bloated: { name: 'Inchado', speed: 0.75, hp: 240, dmg: 1.4, sight: 0.8, armor: 0, weight: 8 },
  armored: { name: 'Blindado', speed: 0.9, hp: 160, dmg: 1.1, sight: 1, armor: 0.55, weight: 6 },
};

/* Receitas de criação */
export interface Recipe { id: string; name: string; needs: [string, number][]; tools?: string[]; out: [string, number]; fire?: boolean; water?: boolean; time: number; skill?: keyof Skills; desc: string }
export const RECIPES: Recipe[] = [
  { id: 'pano', name: 'Rasgar trapos em tiras', needs: [['trapo', 1]], out: ['pano', 2], time: 1.5, desc: 'Ataduras improvisadas.' },
  { id: 'molotov', name: 'Coquetel molotov', needs: [['garrafavazia', 1], ['trapo', 1]], tools: ['gasolina'], out: ['molotov', 1], time: 3, desc: 'Garrafa + trapo + um pouco de gasolina.' },
  { id: 'distrair', name: 'Garrafa de distração', needs: [['garrafavazia', 1]], out: ['pedra', 1], time: 0.5, desc: 'Arremesse longe para atrair os zumbis.' },
  { id: 'arroz', name: 'Cozinhar arroz', needs: [['arroz', 1], ['agua', 1]], tools: ['panela'], fire: true, out: ['arrozcozido', 2], time: 6, skill: 'cook', desc: 'Precisa de fogo (fogueira ou fogão) e panela.' },
  { id: 'carne', name: 'Assar carne', needs: [['carne', 1]], fire: true, out: ['carneassada', 1], time: 5, skill: 'cook', desc: 'Precisa de fogo.' },
  { id: 'ferver', name: 'Ferver água do rio', needs: [['aguasuja', 1]], tools: ['panela'], fire: true, out: ['agua', 1], time: 4, desc: 'Deixa a água segura.' },
  { id: 'tabua', name: 'Serrar tábuas de um móvel', needs: [], tools: ['serrote'], out: ['tabua', 2], time: 5, skill: 'carp', desc: 'Fique perto de um móvel de madeira.' },
  { id: 'fogueira', name: 'Acender fogueira', needs: [['tabua', 2]], tools: ['fosforo|isqueiro'], out: ['', 0], time: 4, desc: 'Coloca uma fogueira no chão (dura algumas horas).' },
];

/* Aparência do personagem */
export const SKINS = ['#f1c9a5', '#e0ac85', '#c68b5e', '#a26a43', '#7a4b2d', '#4e2f1c'];
export const HAIRS = ['#1b1512', '#3b2619', '#6b4423', '#a7743d', '#d8b56a', '#8a8a8a', '#e9e2d3', '#7b1f1a'];
export const CLOTHES = ['#3c4a5c', '#5b3a2e', '#3e5240', '#6b6b6b', '#2b2b2f', '#7a2e2e', '#8a7a55', '#2f4f6f', '#a0a0a0', '#5a4a6a'];
export const HAIR_STYLES = ['curto', 'raspado', 'longo', 'rabo', 'cacheado', 'boné', 'careca'] as const;
export const TOPS = [['camiseta', 'Camiseta'], ['manga', 'Manga longa'], ['regata', 'Regata'], ['jaqueta', 'Jaqueta']] as const;
export const BOTTOMS = [['calca', 'Calça'], ['bermuda', 'Bermuda']] as const;
export const SHOES = ['#1c1814', '#3b2a1c', '#5a4632', '#2a2f36', '#d6d2c8'];
export interface Look { body: 'm' | 'f'; skin: number; hair: number; hairStyle: typeof HAIR_STYLES[number]; beard: boolean; shirt: string; pants: string; top?: typeof TOPS[number][0]; bottom?: typeof BOTTOMS[number][0]; shoes?: string; skin3d?: string }
export const DEFAULT_LOOK: Look = { body: 'm', skin: 2, hair: 0, hairStyle: 'curto', beard: true, shirt: '#3c4a5c', pants: '#2b2b2f' };
