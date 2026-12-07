/* Clima do Terra Morta: calculado só a partir do relógio e da semente do mundo, então os dois jogadores do co-op veem o mesmo céu sem precisar sincronizar nada. */
export type WeatherKind = 'limpo' | 'nublado' | 'chuva' | 'tempestade' | 'neblina';
export interface Weather { kind: WeatherKind; rain: number; fog: number; cloud: number; storm: number }

const h1 = (a: number, b: number) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BLOCK = 150; // minutos de jogo por "frente" de tempo

function kindOf(block: number, seed: number): WeatherKind {
  if (block < 3) return 'limpo'; // primeiras horas sempre limpas (tutorial)
  const r = h1(block, seed + 77);
  const hour = ((block * BLOCK) / 60) % 24;
  if ((hour < 7 || hour > 21) && r > 0.86) return 'neblina';
  return r < 0.5 ? 'limpo' : r < 0.68 ? 'nublado' : r < 0.86 ? 'chuva' : r < 0.94 ? 'tempestade' : 'neblina';
}
const VAL: Record<WeatherKind, Omit<Weather, 'kind'>> = {
  limpo: { rain: 0, fog: 0, cloud: 0, storm: 0 },
  nublado: { rain: 0, fog: 0.1, cloud: 0.6, storm: 0 },
  chuva: { rain: 0.65, fog: 0.25, cloud: 0.85, storm: 0 },
  tempestade: { rain: 1, fog: 0.35, cloud: 1, storm: 1 },
  neblina: { rain: 0, fog: 1, cloud: 0.5, storm: 0 },
};

export function weatherAt(time: number, seed: number): Weather {
  const b = Math.floor(time / BLOCK); const f = (time - b * BLOCK) / BLOCK;
  const a = kindOf(b, seed), c = kindOf(b + 1, seed);
  // transição suave nos últimos 25% do bloco
  const k = f < 0.75 ? 0 : (f - 0.75) / 0.25; const s = k * k * (3 - 2 * k);
  const A = VAL[a], C = VAL[c];
  return { kind: s > 0.5 ? c : a, rain: A.rain + (C.rain - A.rain) * s, fog: A.fog + (C.fog - A.fog) * s, cloud: A.cloud + (C.cloud - A.cloud) * s, storm: A.storm + (C.storm - A.storm) * s };
}
export const WEATHER_LABEL: Record<WeatherKind, string> = { limpo: 'Céu limpo', nublado: 'Nublado', chuva: 'Chuva', tempestade: 'Tempestade', neblina: 'Neblina' };
export const WEATHER_ICON: Record<WeatherKind, string> = { limpo: '', nublado: '☁️', chuva: '🌧️', tempestade: '⛈️', neblina: '🌫️' };
