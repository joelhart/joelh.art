/**
 * Pure deterministic world-space noise and hashing primitives.
 * Every function depends strictly on (seed, x, y) so chunk boundaries are always seamless.
 */

export function hashInt32(seed: number, x: number, y: number, salt = 0): number {
  let h = (seed | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

export function hashFloat(seed: number, x: number, y: number, salt = 0): number {
  return hashInt32(seed, x, y, salt) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic 2D value noise returning [-1, 1].
 */
export function valueNoise2D(seed: number, x: number, y: number, salt = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const n00 = hashFloat(seed, ix, iy, salt) * 2 - 1;
  const n10 = hashFloat(seed, ix + 1, iy, salt) * 2 - 1;
  const n01 = hashFloat(seed, ix, iy + 1, salt) * 2 - 1;
  const n11 = hashFloat(seed, ix + 1, iy + 1, salt) * 2 - 1;

  const nx0 = lerp(n00, n10, fx);
  const nx1 = lerp(n01, n11, fx);
  return lerp(nx0, nx1, fy);
}

/**
 * Deterministic 1D value noise returning [-1, 1].
 */
export function valueNoise1D(seed: number, x: number, salt = 0): number {
  const ix = Math.floor(x);
  const fx = smoothstep(x - ix);
  const a = hashFloat(seed, ix, 0, salt) * 2 - 1;
  const b = hashFloat(seed, ix + 1, 0, salt) * 2 - 1;
  return lerp(a, b, fx);
}

export function fbm2D(
  seed: number,
  x: number,
  y: number,
  octaves = 4,
  lacunarity = 2.02,
  gain = 0.5,
  salt = 0
): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(seed, x * frequency, y * frequency, salt + i * 97) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

export function fbm1D(
  seed: number,
  x: number,
  octaves = 4,
  lacunarity = 2,
  gain = 0.5,
  salt = 0
): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += valueNoise1D(seed, x * frequency, salt + i * 61) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

/**
 * Ridged noise in [0, 1], useful for veins, cracks, and tunnel bands near 1.0.
 */
export function ridged2D(seed: number, x: number, y: number, octaves = 3, salt = 0): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2D(seed, x * frequency, y * frequency, salt + i * 131));
    sum += n * n * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.05;
  }
  return norm > 0 ? sum / norm : 0;
}

/**
 * Worley cellular distance (F1) in [0, ~1.4] for natural cavern chambers & ore clusters.
 */
export function worleyF1(seed: number, x: number, y: number, jitter = 0.85, salt = 0): number {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let minDistSq = 999;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      const px = gx + 0.5 + (hashFloat(seed, gx, gy, salt + 11) - 0.5) * jitter;
      const py = gy + 0.5 + (hashFloat(seed, gx, gy, salt + 29) - 0.5) * jitter;
      const ddx = px - x;
      const ddy = py - y;
      const distSq = ddx * ddx + ddy * ddy;
      if (distSq < minDistSq) {
        minDistSq = distSq;
      }
    }
  }
  return Math.sqrt(minDistSq);
}
