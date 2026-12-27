import * as Phaser from 'phaser';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: number): RGB {
  return {
    r: (hex >> 16) & 0xff,
    g: (hex >> 8) & 0xff,
    b: hex & 0xff,
  };
}

function lerpColor(a: number, b: number, t: number): number {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return (r << 16) | (g << 8) | bl;
}

export class ParallaxSky {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly stars: { xRatio: number; yRatio: number; size: number; phase: number }[] = [];

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics();
    this.gfx.setScrollFactor(0);
    this.gfx.setDepth(-100);

    for (let i = 0; i < 65; i++) {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      const frac1 = s - Math.floor(s);
      const s2 = Math.sin(i * 78.233) * 19341.123;
      const frac2 = s2 - Math.floor(s2);
      this.stars.push({
        xRatio: frac1,
        yRatio: frac2 * 0.65,
        size: i % 5 === 0 ? 2 : 1,
        phase: i * 0.7,
      });
    }
  }

  public render(
    width: number,
    height: number,
    camX: number,
    camY: number,
    timeOfDay: number,
    undergroundFactor: number,
    elapsedSec: number,
  ): void {
    const g = this.gfx;
    g.clear();

    // Compute sky top & horizon palettes from timeOfDay
    const { topColor, horizonColor, starAlpha, sunAlpha, moonAlpha } = this.getSkyPalette(timeOfDay);
    const ug = Math.max(0, Math.min(1, undergroundFactor));

    const finalTop = lerpColor(topColor, 0x090c14, ug);
    const finalHorizon = lerpColor(horizonColor, 0x101622, ug);

    g.fillGradientStyle(finalTop, finalTop, finalHorizon, finalHorizon, 1);
    g.fillRect(0, 0, width, height);

    // Stars (fade out underground and during daytime)
    const effectiveStars = starAlpha * (1 - ug);
    if (effectiveStars > 0.04) {
      for (const star of this.stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 1.9 + star.phase);
        g.fillStyle(0xe2eeff, effectiveStars * twinkle);
        g.fillRect(
          Math.floor(star.xRatio * width),
          Math.floor(star.yRatio * height),
          star.size,
          star.size,
        );
      }
    }

    // Sun & Moon arcs
    if (ug < 0.92) {
      const skyFade = 1 - ug;
      if (sunAlpha > 0.05) {
        const sunT = (timeOfDay - 0.22) / 0.56;
        const sx = sunT * width;
        const sy = height * (0.58 - Math.sin(sunT * Math.PI) * 0.44);
        g.fillStyle(0xffe18c, 0.18 * sunAlpha * skyFade);
        g.fillCircle(sx, sy, 36);
        g.fillStyle(0xfff1b8, sunAlpha * skyFade);
        g.fillCircle(sx, sy, 16);
      }
      if (moonAlpha > 0.05) {
        const moonPhase = timeOfDay >= 0.72 ? (timeOfDay - 0.72) / 0.56 : (timeOfDay + 0.28) / 0.56;
        const mx = moonPhase * width;
        const my = height * (0.56 - Math.sin(moonPhase * Math.PI) * 0.42);
        g.fillStyle(0x9fbce8, 0.14 * moonAlpha * skyFade);
        g.fillCircle(mx, my, 28);
        g.fillStyle(0xdde9ff, moonAlpha * skyFade);
        g.fillCircle(mx, my, 12);
      }

      // Parallax distant mountains (layer 1)
      const mountainFar = lerpColor(lerpColor(0x1f2d47, 0x0e1320, starAlpha), 0x0c1018, ug);
      this.drawRidge(g, width, height, camX * 0.04, camY * 0.02, height * 0.62, 46, 0.0045, mountainFar, skyFade);

      // Parallax mid hills & pines (layer 2)
      const mountainMid = lerpColor(lerpColor(0x183440, 0x0b101b, starAlpha), 0x0b0f17, ug);
      this.drawRidge(g, width, height, camX * 0.11 + 400, camY * 0.04, height * 0.74, 34, 0.0075, mountainMid, skyFade);

      // Parallax foreground mist ridge (layer 3)
      const ridgeNear = lerpColor(lerpColor(0x132a32, 0x090e17, starAlpha), 0x0a0d14, ug);
      this.drawRidge(g, width, height, camX * 0.2 + 950, camY * 0.07, height * 0.85, 22, 0.012, ridgeNear, skyFade);
    }
  }

  private drawRidge(
    g: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    scrollX: number,
    scrollY: number,
    baseY: number,
    amp: number,
    freq: number,
    color: number,
    alpha: number,
  ): void {
    const step = 18;
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(0, height);
    for (let x = 0; x <= width + step; x += step) {
      const wx = x + scrollX;
      const ridge =
        Math.sin(wx * freq) * amp +
        Math.sin(wx * freq * 2.3 + 1.4) * (amp * 0.42) +
        Math.cos(wx * freq * 4.1) * (amp * 0.16);
      const y = baseY - scrollY * 0.35 + ridge;
      g.lineTo(x, y);
    }
    g.lineTo(width + step, height);
    g.closePath();
    g.fillPath();
  }

  private getSkyPalette(t: number): {
    topColor: number;
    horizonColor: number;
    starAlpha: number;
    sunAlpha: number;
    moonAlpha: number;
  } {
    // 0.0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk
    if (t < 0.2) {
      return { topColor: 0x090e1c, horizonColor: 0x162038, starAlpha: 0.9, sunAlpha: 0, moonAlpha: 0.95 };
    }
    if (t < 0.34) {
      const k = (t - 0.2) / 0.14;
      return {
        topColor: lerpColor(0x090e1c, 0x2a5c8f, k),
        horizonColor: lerpColor(0xe68453, 0x8cc2e0, k),
        starAlpha: Math.max(0, 0.85 * (1 - k * 1.4)),
        sunAlpha: k,
        moonAlpha: Math.max(0, 1 - k * 1.5),
      };
    }
    if (t < 0.66) {
      return { topColor: 0x275f96, horizonColor: 0x8dc9e6, starAlpha: 0, sunAlpha: 1, moonAlpha: 0 };
    }
    if (t < 0.8) {
      const k = (t - 0.66) / 0.14;
      return {
        topColor: lerpColor(0x275f96, 0x13172b, k),
        horizonColor: lerpColor(0xd96b4e, 0x202744, k),
        starAlpha: Math.max(0, (k - 0.3) * 1.3),
        sunAlpha: Math.max(0, 1 - k * 1.3),
        moonAlpha: Math.max(0, (k - 0.4) * 1.5),
      };
    }
    return { topColor: 0x090e1c, horizonColor: 0x162038, starAlpha: 0.9, sunAlpha: 0, moonAlpha: 0.95 };
  }

  public destroy(): void {
    this.gfx.destroy();
  }
}
