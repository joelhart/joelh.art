import type Phaser from 'phaser';
import type { Vec2 } from '../data/types/common';
import type { ZoomTierId } from '../data/types/exploration';
import type { EventSystem } from '../systems/EventSystem';
import { clamp, damp, snapToPixelGrid, snapZoomStep } from '../utils/MathUtils';

export interface CameraBoundsConfig {
  widthPx: number;
  heightPx: number;
}

export interface WorldViewRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export const ZOOM_TIER_PRESETS: Record<ZoomTierId, number> = {
  close: 3.0,
  exploration: 1.5,
  overview: 0.6,
};

export function resolveZoomTier(zoom: number): ZoomTierId {
  if (zoom >= 2.0) return 'close';
  if (zoom >= 0.9) return 'exploration';
  return 'overview';
}

export class CameraController {
  private readonly events: EventSystem;
  private camera: Phaser.Cameras.Scene2D.Camera | null = null;

  private followTarget: Vec2 | null = null;
  private followOffset: Vec2 = { x: 0, y: 0 };
  private smoothGoal: Vec2 | null = null;
  private focusX = 0;
  private focusY = 0;
  private targetZoom = 1.75;
  private currentZoom = 1.75;
  private minZoom = 0.45;
  private maxZoom = 4.5;
  private bounds: CameraBoundsConfig | null = null;
  private smoothLambda = 11;

  constructor(events: EventSystem, initialZoom = 1.75) {
    this.events = events;
    this.targetZoom = clamp(initialZoom, this.minZoom, this.maxZoom);
    this.currentZoom = this.targetZoom;
  }

  attach(camera: Phaser.Cameras.Scene2D.Camera, bounds?: CameraBoundsConfig): void {
    this.camera = camera;
    this.camera.roundPixels = true;
    if (bounds) {
      this.setBounds(bounds.widthPx, bounds.heightPx);
    }
    this.camera.setZoom(this.currentZoom);
    this.camera.centerOn(this.focusX, this.focusY);
  }

  detach(): void {
    this.camera = null;
  }

  setBounds(widthPx: number, heightPx: number): void {
    this.bounds = {
      widthPx: Math.max(64, widthPx),
      heightPx: Math.max(64, heightPx),
    };
    this.camera?.setBounds(0, 0, this.bounds.widthPx, this.bounds.heightPx);
  }

  /**
   * Deprecated in characterless mode; retained only for compatibility if any helper calls it.
   */
  setFollowTarget(target: Vec2 | null, snapImmediately = false): void {
    this.followTarget = target;
    this.smoothGoal = null;
    if (target && snapImmediately) {
      this.focusX = target.x + this.followOffset.x;
      this.focusY = target.y + this.followOffset.y;
      this.clampFocusToBounds();
      this.applyCameraTransform();
    }
  }

  setFollowOffset(offsetX: number, offsetY: number): void {
    this.followOffset = { x: offsetX, y: offsetY };
  }

  setFocusImmediate(worldX: number, worldY: number): void {
    this.followTarget = null;
    this.smoothGoal = null;
    this.focusX = worldX;
    this.focusY = worldY;
    this.clampFocusToBounds();
    this.applyCameraTransform();
  }

  smoothFocusTo(worldX: number, worldY: number): void {
    this.followTarget = null;
    this.smoothGoal = { x: worldX, y: worldY };
  }

  panByScreenDelta(deltaScreenX: number, deltaScreenY: number): void {
    this.followTarget = null;
    this.smoothGoal = null;
    const z = Math.max(0.25, this.currentZoom);
    this.focusX -= deltaScreenX / z;
    this.focusY -= deltaScreenY / z;
    this.clampFocusToBounds();
  }

  panByWorldDelta(deltaWorldX: number, deltaWorldY: number): void {
    this.followTarget = null;
    this.smoothGoal = null;
    this.focusX += deltaWorldX;
    this.focusY += deltaWorldY;
    this.clampFocusToBounds();
  }

  setZoom(zoom: number, snapStep = false): void {
    const step = zoom < 1 ? 0.15 : 0.25;
    const next = snapStep
      ? snapZoomStep(zoom, step, this.minZoom, this.maxZoom)
      : clamp(zoom, this.minZoom, this.maxZoom);
    const rounded = Math.round(next * 100) / 100;
    if (Math.abs(rounded - this.targetZoom) > 0.001) {
      this.targetZoom = rounded;
      this.events.emit('camera:zoom-changed', { zoom: this.targetZoom });
    }
  }

  /**
   * Zooms smoothly around an arbitrary screen coordinate (cursor position or pinch midpoint),
   * keeping the exact world point under that screen pixel anchored visually.
   */
  zoomAtScreenPoint(nextZoom: number, screenX: number, screenY: number): void {
    const clamped = Math.round(clamp(nextZoom, this.minZoom, this.maxZoom) * 100) / 100;
    if (Math.abs(clamped - this.currentZoom) <= 0.001 && Math.abs(clamped - this.targetZoom) <= 0.001) {
      return;
    }

    if (this.camera) {
      const vw = this.camera.width || 1;
      const vh = this.camera.height || 1;
      const beforeWorldX = this.focusX + (screenX - vw * 0.5) / this.currentZoom;
      const beforeWorldY = this.focusY + (screenY - vh * 0.5) / this.currentZoom;
      this.currentZoom = clamped;
      this.targetZoom = clamped;
      this.focusX = beforeWorldX - (screenX - vw * 0.5) / this.currentZoom;
      this.focusY = beforeWorldY - (screenY - vh * 0.5) / this.currentZoom;
      this.followTarget = null;
      this.smoothGoal = null;
      this.clampFocusToBounds();
      this.applyCameraTransform();
      this.events.emit('camera:zoom-changed', { zoom: this.targetZoom });
      return;
    }

    this.setZoom(clamped, false);
  }

  setZoomTier(tier: ZoomTierId): void {
    this.setZoom(ZOOM_TIER_PRESETS[tier], false);
  }

  getZoomTier(): ZoomTierId {
    return resolveZoomTier(this.targetZoom);
  }

  adjustZoom(delta: number): void {
    const stepScale = this.targetZoom < 1 ? 0.6 : 1;
    this.setZoom(this.targetZoom + delta * stepScale, false);
  }

  multiplyZoom(ratio: number): void {
    this.setZoom(this.targetZoom * ratio, false);
  }

  getZoom(): number {
    return this.targetZoom;
  }

  getCurrentZoom(): number {
    return this.currentZoom;
  }

  getFocus(): Vec2 {
    return { x: this.focusX, y: this.focusY };
  }

  getViewportSize(): { width: number; height: number } {
    return {
      width: this.camera?.width ?? 1280,
      height: this.camera?.height ?? 720,
    };
  }

  getVisibleWorldRect(): WorldViewRect {
    const vw = this.camera?.width ?? 1280;
    const vh = this.camera?.height ?? 720;
    const z = Math.max(0.25, this.currentZoom);
    const halfW = (vw * 0.5) / z;
    const halfH = (vh * 0.5) / z;
    return {
      left: this.focusX - halfW,
      top: this.focusY - halfH,
      right: this.focusX + halfW,
      bottom: this.focusY + halfH,
      width: halfW * 2,
      height: halfH * 2,
    };
  }

  update(dtSeconds: number): void {
    if (!this.camera) return;

    if (this.smoothGoal) {
      this.focusX = damp(this.focusX, this.smoothGoal.x, 10, dtSeconds);
      this.focusY = damp(this.focusY, this.smoothGoal.y, 10, dtSeconds);
      if (Math.hypot(this.focusX - this.smoothGoal.x, this.focusY - this.smoothGoal.y) < 1.5) {
        this.focusX = this.smoothGoal.x;
        this.focusY = this.smoothGoal.y;
        this.smoothGoal = null;
      }
    } else if (this.followTarget) {
      const targetX = this.followTarget.x + this.followOffset.x;
      const targetY = this.followTarget.y + this.followOffset.y;
      this.focusX = damp(this.focusX, targetX, this.smoothLambda, dtSeconds);
      this.focusY = damp(this.focusY, targetY, this.smoothLambda, dtSeconds);
    }

    this.clampFocusToBounds();

    if (Math.abs(this.currentZoom - this.targetZoom) > 0.001) {
      this.currentZoom = damp(this.currentZoom, this.targetZoom, 14, dtSeconds);
      if (Math.abs(this.currentZoom - this.targetZoom) <= 0.004) {
        this.currentZoom = this.targetZoom;
      }
    }

    this.applyCameraTransform();
  }

  screenToWorld(screenX: number, screenY: number): Vec2 {
    if (!this.camera) {
      return { x: screenX, y: screenY };
    }
    const worldPoint = this.camera.getWorldPoint(screenX, screenY);
    return { x: worldPoint.x, y: worldPoint.y };
  }

  worldToScreen(worldX: number, worldY: number): Vec2 {
    if (!this.camera) {
      return { x: worldX, y: worldY };
    }
    const vw = this.camera.width || 1;
    const vh = this.camera.height || 1;
    return {
      x: (worldX - this.focusX) * this.currentZoom + vw * 0.5,
      y: (worldY - this.focusY) * this.currentZoom + vh * 0.5,
    };
  }

  private clampFocusToBounds(): void {
    if (!this.bounds) return;
    this.focusX = clamp(this.focusX, 0, this.bounds.widthPx);
    this.focusY = clamp(this.focusY, 0, this.bounds.heightPx);
  }

  private applyCameraTransform(): void {
    if (!this.camera) return;
    this.camera.setZoom(this.currentZoom);
    const snappedX = snapToPixelGrid(this.focusX, this.currentZoom);
    const snappedY = snapToPixelGrid(this.focusY, this.currentZoom);
    this.camera.centerOn(snappedX, snappedY);
  }
}
