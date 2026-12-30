import type { Vec2 } from '../data/types/common';
import type { InputAction } from '../data/types/input';
import { clamp } from '../utils/MathUtils';

interface TrackedTouch {
  id: number;
  x: number;
  y: number;
}

export interface GestureEventPayload {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  deltaX: number;
  deltaY: number;
  source: 'touch' | 'keyboard-mouse';
}

export interface TouchControlCallbacks {
  onActionTriggered: (action: InputAction) => void;
  onPinchZoomAtPoint: (ratio: number, midScreenX: number, midScreenY: number) => void;
  onTwoFingerPan?: (deltaX: number, deltaY: number) => void;
  onDragStart: (payload: GestureEventPayload) => void;
  onDragMove: (payload: GestureEventPayload) => void;
  onDragEnd: (payload: GestureEventPayload, wasTap: boolean) => void;
  onSourceUsed: () => void;
}

const TAP_THRESHOLD_PX = 10;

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
  private lastPinchMidX: number | null = null;
  private lastPinchMidY: number | null = null;
  private activeSingleTouchId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private multiTouchOccurred = false;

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
    this.lastPinchMidX = null;
    this.lastPinchMidY = null;
    this.dragMoved = false;
    this.multiTouchOccurred = false;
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

  private toCanvasCoords(touch: Touch): Vec2 {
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
      this.dragMoved = false;
      this.multiTouchOccurred = false;
      if (first) {
        this.dragStartX = first.x;
        this.dragStartY = first.y;
        this.callbacks.onDragStart({
          startX: first.x,
          startY: first.y,
          currentX: first.x,
          currentY: first.y,
          deltaX: 0,
          deltaY: 0,
          source: 'touch',
        });
      }
    } else if (this.activeTouches.size >= 2) {
      this.multiTouchOccurred = true;
      this.activeSingleTouchId = null;
      const pinch = this.measureTwoTouch();
      this.lastPinchDistance = pinch.distance;
      this.lastPinchMidX = pinch.midX;
      this.lastPinchMidY = pinch.midY;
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
      const pinch = this.measureTwoTouch();
      if (this.lastPinchMidX !== null && this.lastPinchMidY !== null) {
        const mdx = pinch.midX - this.lastPinchMidX;
        const mdy = pinch.midY - this.lastPinchMidY;
        if (Math.abs(mdx) > 0.1 || Math.abs(mdy) > 0.1) {
          this.callbacks.onTwoFingerPan?.(mdx, mdy);
        }
      }
      if (this.lastPinchDistance && this.lastPinchDistance > 12 && pinch.distance > 12) {
        this.callbacks.onPinchZoomAtPoint(pinch.distance / this.lastPinchDistance, pinch.midX, pinch.midY);
      }
      this.lastPinchDistance = pinch.distance;
      this.lastPinchMidX = pinch.midX;
      this.lastPinchMidY = pinch.midY;
    } else if (
      this.activeTouches.size === 1 &&
      !this.multiTouchOccurred &&
      (Math.abs(singleDeltaX) > 0 || Math.abs(singleDeltaY) > 0)
    ) {
      if (Math.hypot(this.lastScreenX - this.dragStartX, this.lastScreenY - this.dragStartY) >= TAP_THRESHOLD_PX) {
        this.dragMoved = true;
      }
      this.callbacks.onDragMove({
        startX: this.dragStartX,
        startY: this.dragStartY,
        currentX: this.lastScreenX,
        currentY: this.lastScreenY,
        deltaX: singleDeltaX,
        deltaY: singleDeltaY,
        source: 'touch',
      });
    }
  };

  private readonly handleTouchEnd = (event: TouchEvent): void => {
    const endingSingleId = this.activeSingleTouchId;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches.item(i);
      if (!t) continue;
      const coords = this.toCanvasCoords(t);
      this.lastScreenX = coords.x;
      this.lastScreenY = coords.y;
      this.activeTouches.delete(t.identifier);
      if (t.identifier === endingSingleId && !this.multiTouchOccurred) {
        const wasTap = !this.dragMoved;
        this.callbacks.onDragEnd(
          {
            startX: this.dragStartX,
            startY: this.dragStartY,
            currentX: coords.x,
            currentY: coords.y,
            deltaX: coords.x - this.dragStartX,
            deltaY: coords.y - this.dragStartY,
            source: 'touch',
          },
          wasTap
        );
      }
    }

    if (this.activeTouches.size < 2) {
      this.lastPinchDistance = null;
      this.lastPinchMidX = null;
      this.lastPinchMidY = null;
    }
    if (this.activeTouches.size === 1) {
      const first = this.activeTouches.values().next().value;
      this.activeSingleTouchId = first ? first.id : null;
    } else if (this.activeTouches.size === 0) {
      this.activeSingleTouchId = null;
      this.dragMoved = false;
      this.multiTouchOccurred = false;
    }
  };

  private measureTwoTouch(): { distance: number; midX: number; midY: number } {
    const values = Array.from(this.activeTouches.values());
    if (values.length < 2) return { distance: 0, midX: 0, midY: 0 };
    const dx = values[0].x - values[1].x;
    const dy = values[0].y - values[1].y;
    return {
      distance: Math.hypot(dx, dy),
      midX: (values[0].x + values[1].x) * 0.5,
      midY: (values[0].y + values[1].y) * 0.5,
    };
  }
}
