"""Gera a fonte de ícones Vivalo (OTF + WOFF2) a partir de lib/icons/set*.ts e do mapa emoji->ícone.
Uso: python3 scripts/icons/build_font.py   (precisa de: fonttools brotli picosvg skia-pathops)"""
import re, os, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from picosvg.svg import SVG

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'scripts/icons'))
from emoji_map import M

icons = {}
for f in ('set1', 'set2', 'set3'):
    s = open(os.path.join(ROOT, 'lib/icons', f + '.ts'), encoding='utf-8').read()
    for m in re.finditer(r"^\s+([A-Za-z0-9_]+): '((?:[^'\\]|\\.)*)',", s, re.M):
        icons[m.group(1)] = m.group(2)

UPM, TOP, K = 1000, 850, 1000 / 24.0
used = sorted(set(M.values()))

def outline(name):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">{icons[name]}</g></svg>'
    pico = SVG.fromstring(svg).topicosvg()
    return [p.d for p in pico.shapes()]

glyph_order = ['.notdef', 'space', 'zw', 'ri']
char_strings = {}
def empty(w):
    pen = T2CharStringPen(w, None); return pen.getCharString()
char_strings['.notdef'] = empty(UPM); char_strings['space'] = empty(250); char_strings['zw'] = empty(0); char_strings['ri'] = empty(0)
advance = {'.notdef': (UPM, 0), 'space': (250, 0), 'zw': (0, 0), 'ri': (0, 0)}

for name in used:
    gname = 'i_' + name
    pen = T2CharStringPen(UPM, None)
    tp = TransformPen(pen, (K, 0, 0, -K, 0, TOP))
    for d in outline(name):
        parse_path(d, tp)
    char_strings[gname] = pen.getCharString()
    advance[gname] = (UPM, 0)
    glyph_order.append(gname)

cmap = {0x20: 'space', 0xFE0F: 'zw', 0xFE0E: 'zw', 0x200D: 'zw'}
for cp in range(0x1F3FB, 0x1F400): cmap[cp] = 'zw'          # tons de pele
for cp in range(0x1F1E6, 0x1F200): cmap[cp] = 'ri'          # letras de bandeira (sozinhas somem; em par viram globo)
ligs = []
def cps(s): return [ord(c) for c in s]
for emo, name in M.items():
    seq = [c for c in cps(emo) if c != 0xFE0F]
    g = 'i_' + name
    if len(seq) == 1:
        cmap[seq[0]] = g
    else:
        ligs.append((seq, g))
# componentes de sequências que não têm ícone próprio usam o da sequência
for seq, g in ligs:
    for c in seq:
        if c not in cmap: cmap[c] = g
fea = 'languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature ccmp {\n'
for seq, g in sorted(ligs, key=lambda x: -len(x[0])):
    fea += '  sub ' + ' '.join(cmap[c] for c in seq) + f' by {g};\n'
fea += '  sub ri ri by i_globe;\n} ccmp;\n'

fb = FontBuilder(UPM, isTTF=False)
fb.setupGlyphOrder(glyph_order)
fb.setupCharacterMap(cmap)
fb.setupCFF('VivaloIcons-Regular', {'FullName': 'Vivalo Icons'}, char_strings, {})
fb.setupHorizontalMetrics(advance)
fb.setupHorizontalHeader(ascent=TOP, descent=-(UPM - TOP))
fb.setupNameTable({'familyName': 'Vivalo Icons', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=TOP, sTypoDescender=-(UPM - TOP), usWinAscent=TOP, usWinDescent=UPM - TOP)
fb.setupPost()
# a sequência com ZWJ inclui o glifo "zw" no meio; resolve com ligaduras pela ordem dos glifos
addOpenTypeFeaturesFromString(fb.font, fea)
# Camada "colorida" com a cor do texto (0xFFFF = cor do primeiro plano): assim o navegador aceita a fonte
# também para emojis com o seletor de cor (U+FE0F), que de outro modo forçariam o emoji colorido do sistema.
from fontTools.colorLib.builder import buildCOLR, buildCPAL
fb.setupGlyphOrder(glyph_order)  # (mantém a ordem; COLR referencia o próprio glifo como camada)
fb.font['COLR'] = buildCOLR({g: [(g, 0xFFFF)] for g in glyph_order if g.startswith('i_')}, version=0)
fb.font['CPAL'] = buildCPAL([[(0, 0, 0, 1.0)]])
out = os.path.join(ROOT, 'public/fonts')
os.makedirs(out, exist_ok=True)
fb.save(os.path.join(out, 'vivalo-icons.otf'))
fb.font.flavor = 'woff2'
fb.save(os.path.join(out, 'vivalo-icons.woff2'))

# lib/icons/emoji.ts: mapa e utilitários (notificações, widgets)
emo_ts = '/* Gerado por scripts/icons/build_font.py — não editar à mão. */\nexport const EMOJI_ICON: Record<string, string> = ' + \
    '{\n' + ''.join(f'  {repr(k)}: {repr(v)},\n' for k, v in M.items()) + '};\n'
emo_ts += r"""
/** Qualquer emoji (inclui sequências com ZWJ, tons de pele, bandeiras e seletores de variação). */
export const EMOJI_RE = /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:[\u{1F3FB}-\u{1F3FF}])?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F)?(?:[\u{1F3FB}-\u{1F3FF}])?)*)|[\u2713\u2714\u2716\u2715\u2605\u2606\u2610\u2611\u2630\u232B]/gu;
export const iconForEmoji = (e: string) => EMOJI_ICON[e] ?? EMOJI_ICON[e.replace(/\uFE0F/g, '')];
/** Tira emojis de um texto (para notificações e widgets, que usam a fonte do sistema). */
export const stripEmoji = (s: string) => s.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/g, '').replace(/^[·•:,-]\s*/, '');
"""
open(os.path.join(ROOT, 'lib/icons/emoji.ts'), 'w', encoding='utf-8').write(emo_ts)
print('icons', len(used), 'cmap', len(cmap), 'ligs', len(ligs), 'size', os.path.getsize(os.path.join(out, 'vivalo-icons.woff2')))
