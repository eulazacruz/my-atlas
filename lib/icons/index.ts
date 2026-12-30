/* Ícones Vivalo: conjunto próprio (traço 1.75 em grade 24, cor = currentColor). */
import { SET1 } from './set1';
import { SET2 } from './set2';
import { SET3 } from './set3';

export const ICONS: Record<string, string> = { ...SET1, ...SET2, ...SET3 };
export type IconName = keyof typeof ICONS;
export { EMOJI_ICON, iconForEmoji, stripEmoji, EMOJI_RE } from './emoji';
