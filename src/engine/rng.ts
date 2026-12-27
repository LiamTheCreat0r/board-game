/** Générateur déterministe (mulberry32) : même graine, même partie. */
export interface HasRng {
  rng: number;
}

export function random(source: HasRng): number {
  source.rng = (source.rng + 0x6d2b79f5) | 0;
  let t = source.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pick<T>(source: HasRng, items: readonly T[]): T {
  return items[Math.floor(random(source) * items.length)];
}

export function shuffle<T>(source: HasRng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(source) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
