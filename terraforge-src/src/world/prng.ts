export function hash2D(seed: number, x: number, y: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash1D(seed: number, x: number): number {
  let h = (seed ^ Math.imul(x, 374761393)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise1D(seed: number, x: number): number {
  const x0 = Math.floor(x);
  const t = smoothstep(x - x0);
  const v0 = hash1D(seed, x0);
  const v1 = hash1D(seed, x0 + 1);
  return lerp(v0, v1, t);
}

export function fbm1D(seed: number, x: number, octaves = 4): number {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxVal = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise1D(seed + i * 1013, x * frequency) * amplitude;
    maxVal += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return total / maxVal;
}

export function valueNoise2D(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);

  const c00 = hash2D(seed, x0, y0);
  const c10 = hash2D(seed, x0 + 1, y0);
  const c01 = hash2D(seed, x0, y0 + 1);
  const c11 = hash2D(seed, x0 + 1, y0 + 1);

  const nx0 = lerp(c00, c10, tx);
  const nx1 = lerp(c01, c11, tx);
  return lerp(nx0, nx1, ty);
}

export function fbm2D(seed: number, x: number, y: number, octaves = 3): number {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxVal = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise2D(seed + i * 1619, x * frequency, y * frequency) * amplitude;
    maxVal += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return total / maxVal;
}
