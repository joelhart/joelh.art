export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(from: number, to: number, alpha: number): number {
  return from + (to - from) * clamp(alpha, 0, 1);
}

/**
 * Exponential decay smoothing independent of frame rate.
 */
export function damp(current: number, target: number, lambda: number, dtSeconds: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * Math.max(0, dtSeconds)));
}

/**
 * Snap camera/sprite coordinates to crisp texel increments based on active zoom.
 */
export function snapToPixelGrid(value: number, zoom: number): number {
  const safeZoom = Math.max(0.5, zoom);
  return Math.round(value * safeZoom) / safeZoom;
}

export function snapZoomStep(zoom: number, step = 0.25, min = 1, max = 5): number {
  const clamped = clamp(zoom, min, max);
  return Math.round(clamped / step) * step;
}
