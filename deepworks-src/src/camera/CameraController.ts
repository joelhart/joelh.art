import type Phaser from 'phaser';
import type { Vec2 } from '../data/types/common';
import type { EventSystem } from '../systems/EventSystem';
import { clamp, damp, snapToPixelGrid, snapZoomStep } from '../utils/MathUtils';

export interface CameraBoundsConfig {
  widthPx: number;
  heightPx: number;
}

export class CameraController {
  private readonly events: EventSystem;
  private camera: Phaser.Cameras.Scene2D.Camera | null = null;

  private followTarget: Vec2 | null = null;
  private followOffset: Vec2 = { x: 0, y: 0 };
  private focusX = 0;
  private focusY = 0;
  private targetZoom = 2;
  private currentZoom = 2;
  private minZoom = 1;
  private maxZoom = 4.5;
  private bounds: CameraBoundsConfig | null = null;
  private smoothLambda = 11;

  constructor(events: EventSystem, initialZoom = 2) {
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

  setFollowTarget(target: Vec2 | null, snapImmediately = false): void {
    this.followTarget = target;
    if (target && snapImmediately) {
      this.focusX = target.x + this.followOffset.x;
      this.focusY = target.y + this.followOffset.y;
      this.applyCameraTransform();
    }
  }

  setFollowOffset(offsetX: number, offsetY: number): void {
    this.followOffset = { x: offsetX, y: offsetY };
  }

  setFocusImmediate(worldX: number, worldY: number): void {
    this.followTarget = null;
    this.focusX = worldX;
    this.focusY = worldY;
    this.clampFocusToBounds();
    this.applyCameraTransform();
  }

  panByScreenDelta(deltaScreenX: number, deltaScreenY: number): void {
    this.followTarget = null;
    const z = Math.max(0.5, this.currentZoom);
    this.focusX -= deltaScreenX / z;
    this.focusY -= deltaScreenY / z;
    this.clampFocusToBounds();
  }

  panByWorldDelta(deltaWorldX: number, deltaWorldY: number): void {
    this.followTarget = null;
    this.focusX += deltaWorldX;
    this.focusY += deltaWorldY;
    this.clampFocusToBounds();
  }

  setZoom(zoom: number, snapStep = false): void {
    const next = snapStep
      ? snapZoomStep(zoom, 0.25, this.minZoom, this.maxZoom)
      : clamp(zoom, this.minZoom, this.maxZoom);
    const rounded = Math.round(next * 100) / 100;
    if (Math.abs(rounded - this.targetZoom) > 0.001) {
      this.targetZoom = rounded;
      this.events.emit('camera:zoom-changed', { zoom: this.targetZoom });
    }
  }

  adjustZoom(delta: number): void {
    this.setZoom(this.targetZoom + delta, true);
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

  update(dtSeconds: number): void {
    if (!this.camera) return;

    if (this.followTarget) {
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
    const cam = this.camera;
    const screenX = (worldX - cam.scrollX) * cam.zoom + cam.width * 0.5 * (1 - cam.zoom);
    const screenY = (worldY - cam.scrollY) * cam.zoom + cam.height * 0.5 * (1 - cam.zoom);
    return { x: screenX, y: screenY };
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
