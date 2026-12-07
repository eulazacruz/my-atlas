/* Tutorial dos primeiros minutos: andar, vasculhar um armário, pegar um item e barricar uma janela. */
import type { Player, World } from './sim';

export interface Tut { s: number; x: number; y: number; base: number; done?: boolean }
export const TUT_STEPS: { title: string; text: string }[] = [
  { title: 'Andar', text: 'Arraste o dedo no lado esquerdo da tela para andar pela casa.' },
  { title: 'Vasculhar', text: 'Chegue perto de um armário, cômoda ou geladeira e toque no botão dourado para vasculhar.' },
  { title: 'Pegar um item', text: 'No painel que abriu, toque num item para guardá-lo na mochila.' },
  { title: 'Barricar', text: 'Você achou martelo, tábuas e pregos. Vá até uma janela e toque em “Barricar”: zumbi não entra por janela pregada.' },
];
export const newTut = (p: Player): Tut => ({ s: 0, x: p.x, y: p.y, base: 0 });

const items = (p: Player) => p.inv.reduce((a, i) => a + i.q, 0);
export function tutTick(w: World, p: Player) {
  const t = w.tut; if (!t || t.done) return;
  const next = () => { t.s++; if (t.s === 2) t.base = items(p); if (t.s === 3) giveKit(w, p); if (t.s >= TUT_STEPS.length) { t.done = true; w.say('Tutorial concluído. Agora é com você: coma, beba, durma em lugar seguro e não faça barulho à toa.', '#86efac'); } else w.sound('equip', p.x, p.y); };
  if (t.s === 0 && Math.hypot(p.x - t.x, p.y - t.y) > 4) { w.tutFlags.opened = 0; next(); }
  else if (t.s === 1 && w.tutFlags.opened > 0) next();
  else if (t.s === 2 && items(p) > t.base) { w.tutFlags.bar = 0; next(); }
  else if (t.s === 3 && w.tutFlags.bar > 0) next();
}
function giveKit(w: World, p: Player) {
  if (!w.count(p, 'martelo')) w.addToInv(p, { d: 'martelo', q: 1, dur: 60 });
  if (w.count(p, 'tabua') < 2) w.addToInv(p, { d: 'tabua', q: 2 });
  if (w.count(p, 'pregos') < 4) w.addToInv(p, { d: 'pregos', q: 4 });
  w.say('Na área de serviço: um martelo, tábuas e pregos.', '#fde68a');
}
