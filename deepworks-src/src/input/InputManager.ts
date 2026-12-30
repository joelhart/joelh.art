import type { Vec2 } from '../data/types/common';
import type { InputAction, InputSnapshot, InputSource } from '../data/types/input';
import type { EventSystem } from '../systems/EventSystem';
import type { CameraController } from '../camera/CameraController';
import { KeyboardControls } from './KeyboardControls';
import { TouchControls, type GestureEventPayload } from './TouchControls';
import { clamp } from '../utils/MathUtils';

export interface WorldGestureHandlers {
  onDragStart?: (payload: GestureEventPayload, button: number) => void;
  onDragMove?: (payload: GestureEventPayload, button: number) => void;
  onDragEnd?: (payload: GestureEventPayload, button: number, wasTap: boolean) => void;
}

export class InputManager {
  private readonly events: EventSystem;
  private readonly keyboard: KeyboardControls;
  private readonly touch: TouchControls;

  private lastUsedSource: InputSource = 'keyboard-mouse';
  private uiBlocksGameplay = false;
  private pendingPanDelta: Vec2 = { x: 0, y: 0 };
  private cameraController: CameraController | null = null;
  private zoomAdjustCallback: ((delta: number, screenX?: number, screenY?: number) => void) | null = null;
  private zoomMultiplyCallback: ((ratio: number, screenX?: number, screenY?: number) => void) | null = null;
  private gestureHandlers: WorldGestureHandlers | null = null;

  constructor(events: EventSystem) {
    this.events = events;

    this.keyboard = new KeyboardControls({
      onActionTriggered: (action) => this.handleAction(action, 'keyboard-mouse'),
      onZoomWheelAtPoint: (deltaSteps, sx, sy) => {
        if (this.uiBlocksGameplay) return;
        this.zoomAdjustCallback?.(deltaSteps * 0.25, sx, sy);
      },
      onMouseDragStart: (payload, button) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragStart?.(payload, button);
      },
      onMouseDragMove: (payload, button) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragMove?.(payload, button);
      },
      onMouseDragEnd: (payload, button, wasClick) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragEnd?.(payload, button, wasClick);
      },
      onSourceUsed: () => this.setSource('keyboard-mouse'),
    });

    this.touch = new TouchControls({
      onActionTriggered: (action) => this.handleAction(action, 'touch'),
      onPinchZoomAtPoint: (ratio, midX, midY) => {
        if (this.uiBlocksGameplay) return;
        this.zoomMultiplyCallback?.(ratio, midX, midY);
      },
      onTwoFingerPan: (dx, dy) => {
        if (this.uiBlocksGameplay) return;
        this.cameraController?.panByScreenDelta(dx, dy);
      },
      onDragStart: (payload) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragStart?.(payload, 0);
      },
      onDragMove: (payload) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragMove?.(payload, 0);
      },
      onDragEnd: (payload, wasTap) => {
        if (this.uiBlocksGameplay) return;
        this.gestureHandlers?.onDragEnd?.(payload, 0, wasTap);
      },
      onSourceUsed: () => this.setSource('touch'),
    });
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.keyboard.attach(canvas);
    this.touch.attach(canvas);
  }

  detach(): void {
    this.keyboard.detach();
    this.touch.detach();
  }

  setWorldGestureHandlers(handlers: WorldGestureHandlers | null): void {
    this.gestureHandlers = handlers;
  }

  bindCamera(
    camera: CameraController,
    onZoomAdjust: (delta: number, screenX?: number, screenY?: number) => void,
    onZoomMultiply: (ratio: number, screenX?: number, screenY?: number) => void
  ): void {
    this.cameraController = camera;
    this.zoomAdjustCallback = onZoomAdjust;
    this.zoomMultiplyCallback = onZoomMultiply;
  }

  setUiBlocksGameplay(blocked: boolean): void {
    this.uiBlocksGameplay = blocked;
    if (blocked) {
      this.pendingPanDelta = { x: 0, y: 0 };
    }
  }

  getTouchAdapter(): TouchControls {
    return this.touch;
  }

  getLastUsedSource(): InputSource {
    return this.lastUsedSource;
  }

  getKeyboardAdapter(): KeyboardControls {
    return this.keyboard;
  }

  sampleSnapshot(): InputSnapshot {
    const kMouse = this.keyboard.getMouseState();
    const tTouch = this.touch.getTouchPointerState();
    const tVirt = this.touch.getVirtualMovement();

    const kHoriz = this.uiBlocksGameplay ? 0 : this.keyboard.getHorizontalAxis();
    const kVert = this.uiBlocksGameplay ? 0 : this.keyboard.getVerticalAxis();
    const kJumpHeld = !this.uiBlocksGameplay && this.keyboard.isJumpHeld();
    const kJumpEdge = !this.uiBlocksGameplay && this.keyboard.consumeJumpEdge();

    const horiz = clamp(kHoriz + (this.uiBlocksGameplay ? 0 : tVirt.horizontal), -1, 1);
    const vert = clamp(kVert + (this.uiBlocksGameplay ? 0 : tVirt.vertical), -1, 1);
    const jumpHeld = kJumpHeld || (!this.uiBlocksGameplay && tVirt.jumpHeld);
    const jumpPressed = kJumpEdge || (!this.uiBlocksGameplay && tVirt.jumpEdge);
    const virtualMineHeld = !this.uiBlocksGameplay && tVirt.mineHeld;

    const activeActions = new Set<InputAction>();
    if (horiz < -0.05) activeActions.add('move-left');
    if (horiz > 0.05) activeActions.add('move-right');
    if (vert < -0.05) activeActions.add('move-up');
    if (vert > 0.05) activeActions.add('move-down');
    if (jumpHeld) activeActions.add('jump');

    const pointerScreenX = this.lastUsedSource === 'touch' ? tTouch.screenX : kMouse.screenX;
    const pointerScreenY = this.lastUsedSource === 'touch' ? tTouch.screenY : kMouse.screenY;
    const worldPoint = this.cameraController
      ? this.cameraController.screenToWorld(pointerScreenX, pointerScreenY)
      : { x: pointerScreenX, y: pointerScreenY };

    const panDelta = { x: this.pendingPanDelta.x, y: this.pendingPanDelta.y };
    this.pendingPanDelta = { x: 0, y: 0 };

    return {
      movement: {
        horizontal: horiz,
        vertical: vert,
        jumpPressed,
        jumpHeld,
        source: this.lastUsedSource,
      },
      pointer: {
        screenX: pointerScreenX,
        screenY: pointerScreenY,
        worldX: worldPoint.x,
        worldY: worldPoint.y,
        primaryDown: !this.uiBlocksGameplay && (kMouse.primaryDown || tTouch.primaryDown),
        secondaryDown: !this.uiBlocksGameplay && kMouse.secondaryDown,
        activeTouchCount: tTouch.activeTouchCount,
        isOverUi: this.uiBlocksGameplay,
        source: this.lastUsedSource,
      },
      activeActions,
      lastUsedSource: this.lastUsedSource,
      panDelta,
      virtualMineHeld,
    };
  }

  private setSource(source: InputSource): void {
    if (this.lastUsedSource !== source) {
      this.lastUsedSource = source;
      this.events.emit('input:source-changed', { source });
    }
  }

  private handleAction(action: InputAction, source: InputSource): void {
    if (
      this.uiBlocksGameplay &&
      action !== 'pause-menu' &&
      action !== 'toggle-inventory' &&
      action !== 'toggle-crafting' &&
      action !== 'toggle-building' &&
      action !== 'toggle-tech' &&
      action !== 'toggle-map' &&
      action !== 'toggle-factory' &&
      action !== 'toggle-blueprints' &&
      action !== 'toggle-logistics-overlay' &&
      action !== 'toggle-utilities' &&
      action !== 'toggle-utility-overlay'
    ) {
      return;
    }
    this.events.emit('input:action-triggered', { action, source });
  }
}
