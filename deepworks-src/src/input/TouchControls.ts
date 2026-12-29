import type { Vec2 } from '../data/types/common';
import type { InputAction } from '../data/types/input';
import { clamp } from '../utils/MathUtils';

interface TrackedTouch {
  id: number;
  x: number;
  y: number;
}

export interface TouchControlCallbacks {
  onActionTriggered: (action: InputAction) => void;
  onPinchZoomRatio: (ratio: number) => void;
  onPanDrag: (delta: Vec2) => void;
  onSourceUsed: () => void;
}

export class TouchControls {
  private readonly callbacks: TouchControlCallbacks;
  private readonly activeTouches = new Map<number, TrackedTouch>();
  private targetCanvas: HTMLCanvasElement | null = null;
  private attached = false;

  private virtualHorizontal = 0;
  private virtualVertical = 0;
  private virtualJumpHeld = false;
  private virtualJumpEdge = false;
  private virtualMineHeld = false;

  private lastScreenX = 0;
  private lastScreenY = 0;
  private lastPinchDistance: number | null = null;
  private activeSingleTouchId: number | null = null;

  constructor(callbacks: TouchControlCallbacks) {
    this.callbacks = callbacks;
  }

  attach(canvas: HTMLCanvasElement): void {
    if (this.attached) return;
    this.targetCanvas = canvas;
    this.attached = true;

    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: false });
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    if (this.targetCanvas) {
      this.targetCanvas.removeEventListener('touchstart', this.handleTouchStart);
      this.targetCanvas.removeEventListener('touchmove', this.handleTouchMove);
      this.targetCanvas.removeEventListener('touchend', this.handleTouchEnd);
      this.targetCanvas.removeEventListener('touchcancel', this.handleTouchEnd);
    }
    this.targetCanvas = null;
    this.clearState();
  }

  clearState(): void {
    this.activeTouches.clear();
    this.activeSingleTouchId = null;
    this.lastPinchDistance = null;
    this.virtualHorizontal = 0;
    this.virtualVertical = 0;
    this.virtualJumpHeld = false;
    this.virtualJumpEdge = false;
    this.virtualMineHeld = false;
  }

  setVirtualVector(horizontal: number, vertical: number): void {
    this.virtualHorizontal = clamp(horizontal, -1, 1);
    this.virtualVertical = clamp(vertical, -1, 1);
    this.callbacks.onSourceUsed();
  }

  setVirtualJump(pressed: boolean): void {
    if (pressed && !this.virtualJumpHeld) {
      this.virtualJumpEdge = true;
      this.callbacks.onActionTriggered('jump');
    }
    this.virtualJumpHeld = pressed;
    this.callbacks.onSourceUsed();
  }

  setVirtualMine(pressed: boolean): void {
    if (pressed && !this.virtualMineHeld) {
      this.callbacks.onActionTriggered('primary-action');
    }
    this.virtualMineHeld = pressed;
    this.callbacks.onSourceUsed();
  }

  triggerVirtualAction(action: InputAction): void {
    this.callbacks.onSourceUsed();
    this.callbacks.onActionTriggered(action);
  }

  getVirtualMovement(): {
    horizontal: number;
    vertical: number;
    jumpHeld: boolean;
    jumpEdge: boolean;
    mineHeld: boolean;
  } {
    const jumpEdge = this.virtualJumpEdge;
    this.virtualJumpEdge = false;
    return {
      horizontal: this.virtualHorizontal,
      vertical: this.virtualVertical,
      jumpHeld: this.virtualJumpHeld,
      jumpEdge,
      mineHeld: this.virtualMineHeld,
    };
  }

  getTouchPointerState(): {
    screenX: number;
    screenY: number;
    activeTouchCount: number;
    primaryDown: boolean;
  } {
    return {
      screenX: this.lastScreenX,
      screenY: this.lastScreenY,
      activeTouchCount: this.activeTouches.size,
      primaryDown: this.activeTouches.size === 1,
    };
  }

  private toCanvasCoords(touch: Touch): { x: number; y: number } {
    if (!this.targetCanvas) return { x: touch.clientX, y: touch.clientY };
    const rect = this.targetCanvas.getBoundingClientRect();
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
    };
  }

  private readonly handleTouchStart = (event: TouchEvent): void => {
    event.preventDefault();
    this.callbacks.onSourceUsed();

    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches.item(i);
      if (!t) continue;
      const coords = this.toCanvasCoords(t);
      this.activeTouches.set(t.identifier, { id: t.identifier, x: coords.x, y: coords.y });
      this.lastScreenX = coords.x;
      this.lastScreenY = coords.y;
    }

    if (this.activeTouches.size === 1) {
      const first = this.activeTouches.values().next().value;
      this.activeSingleTouchId = first ? first.id : null;
      this.lastPinchDistance = null;
      this.callbacks.onActionTriggered('primary-action');
    } else if (this.activeTouches.size >= 2) {
      this.activeSingleTouchId = null;
      this.lastPinchDistance = this.measureTwoTouchDistance();
    }
  };

  private readonly handleTouchMove = (event: TouchEvent): void => {
    event.preventDefault();

    let singleDeltaX = 0;
    let singleDeltaY = 0;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches.item(i);
      if (!t) continue;
      const coords = this.toCanvasCoords(t);
      const prev = this.activeTouches.get(t.identifier);
      if (prev && this.activeTouches.size === 1 && t.identifier === this.activeSingleTouchId) {
        singleDeltaX += coords.x - prev.x;
        singleDeltaY += coords.y - prev.y;
      }
      this.activeTouches.set(t.identifier, { id: t.identifier, x: coords.x, y: coords.y });
      this.lastScreenX = coords.x;
      this.lastScreenY = coords.y;
    }

    if (this.activeTouches.size >= 2) {
      const currentDist = this.measureTwoTouchDistance();
      if (this.lastPinchDistance && this.lastPinchDistance > 12 && currentDist > 12) {
        this.callbacks.onPinchZoomRatio(currentDist / this.lastPinchDistance);
      }
      this.lastPinchDistance = currentDist;
    } else if (this.activeTouches.size === 1 && (Math.abs(singleDeltaX) > 0 || Math.abs(singleDeltaY) > 0)) {
      this.callbacks.onPanDrag({ x: singleDeltaX, y: singleDeltaY });
    }
  };

  private readonly handleTouchEnd = (event: TouchEvent): void => {
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches.item(i);
      if (!t) continue;
      this.activeTouches.delete(t.identifier);
    }

    if (this.activeTouches.size < 2) {
      this.lastPinchDistance = null;
    }
    if (this.activeTouches.size === 1) {
      const first = this.activeTouches.values().next().value;
      this.activeSingleTouchId = first ? first.id : null;
    } else if (this.activeTouches.size === 0) {
      this.activeSingleTouchId = null;
    }
  };

  private measureTwoTouchDistance(): number {
    const values = Array.from(this.activeTouches.values());
    if (values.length < 2) return 0;
    const dx = values[0].x - values[1].x;
    const dy = values[0].y - values[1].y;
    return Math.hypot(dx, dy);
  }
}
