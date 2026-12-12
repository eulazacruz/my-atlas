// Travas de layout: o build falha se alguém desfizer correções pedidas pelo Lázaro.
import { readFileSync } from 'node:fs';

const rules = [
  ['components/screens/CoupleBits.tsx', ["flex: 'none'", 'left: 8, top: 8', 'minWidth: size + 16'], 'foto centralizada no anel (RingAvatar)'],
  ['components/ui/primitives.tsx', ["objectPosition: 'center'", 'absolute inset-0 block h-full w-full object-cover', "minWidth: size, minHeight: size, flex: 'none'"], 'foto preenchendo e centralizada no círculo (Avatar)'],
];
let bad = 0;
for (const [file, needles, what] of rules) {
  const src = readFileSync(file, 'utf8');
  for (const n of needles) if (!src.includes(n)) { console.error(`✖ Trava quebrada: ${what}\n  ${file} precisa conter: ${n}`); bad++; }
}
if (bad) process.exit(1);
console.log('✓ travas de layout ok');
