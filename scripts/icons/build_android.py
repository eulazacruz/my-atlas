"""Converte os ícones Vivalo (lib/icons/set*.ts) em VectorDrawables do Android: res/drawable/vv_<nome>.xml"""
import re, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'android/app/src/main/res/drawable')
icons = {}
for f in ('set1', 'set2', 'set3'):
    s = open(os.path.join(ROOT, 'lib/icons', f + '.ts'), encoding='utf-8').read()
    for m in re.finditer(r"^\s+([A-Za-z0-9_]+): '((?:[^'\\]|\\.)*)',", s, re.M):
        icons[m.group(1)] = m.group(2)

def attrs(tag):
    return dict(re.findall(r'([a-zA-Z-]+)="([^"]*)"', tag))
def f(x): return float(x)
def circle(cx, cy, r): return f'M{cx-r},{cy}a{r},{r} 0 1,0 {2*r},0a{r},{r} 0 1,0 {-2*r},0Z'
def ellipse(cx, cy, rx, ry): return f'M{cx-rx},{cy}a{rx},{ry} 0 1,0 {2*rx},0a{rx},{ry} 0 1,0 {-2*rx},0Z'
def rect(x, y, w, h, rx):
    rx = min(rx, w / 2, h / 2)
    if rx <= 0: return f'M{x},{y}h{w}v{h}h{-w}Z'
    return (f'M{x+rx},{y}h{w-2*rx}a{rx},{rx} 0 0 1 {rx},{rx}v{h-2*rx}a{rx},{rx} 0 0 1 {-rx},{rx}'
            f'h{-(w-2*rx)}a{rx},{rx} 0 0 1 {-rx},{-rx}v{-(h-2*rx)}a{rx},{rx} 0 0 1 {rx},{-rx}Z')

def to_vd(svg):
    out = []
    for tag in re.findall(r'<(?:path|circle|rect|ellipse)[^>]*/>', svg):
        a = attrs(tag); name = tag[1:tag.index(' ')]
        if name == 'path': d = a['d']
        elif name == 'circle': d = circle(f(a['cx']), f(a['cy']), f(a['r']))
        elif name == 'ellipse': d = ellipse(f(a['cx']), f(a['cy']), f(a['rx']), f(a['ry']))
        else: d = rect(f(a['x']), f(a['y']), f(a['width']), f(a['height']), f(a.get('rx', '0')))
        filled = a.get('fill') not in (None, 'none')
        p = (f'<path android:pathData="{d}" android:fillColor="#FFFFFFFF"/>' if filled else
             f'<path android:pathData="{d}" android:strokeColor="#FFFFFFFF" android:strokeWidth="1.75" android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000"/>')
        t = a.get('transform', '')
        m = re.match(r'rotate\(([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\)', t)
        if m: p = f'<group android:rotation="{m.group(1)}" android:pivotX="{m.group(2)}" android:pivotY="{m.group(3)}">{p}</group>'
        m = re.match(r'translate\(([-\d.]+)\s+([-\d.]+)\)', t)
        if m: p = f'<group android:translateX="{m.group(1)}" android:translateY="{m.group(2)}">{p}</group>'
        out.append(p)
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- Ícone Vivalo (gerado por scripts/icons/build_android.py) -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" '
            'android:viewportWidth="24" android:viewportHeight="24">' + ''.join(out) + '</vector>\n')

n = 0
for k, svg in icons.items():
    fname = 'vv_' + re.sub(r'([A-Z])', lambda m: '_' + m.group(1).lower(), k)
    open(os.path.join(OUT, fname + '.xml'), 'w', encoding='utf-8').write(to_vd(svg)); n += 1
print('drawables', n)
