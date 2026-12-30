import {
  DEFAULT_KEY_BINDINGS,
  type InputAction,
  type KeyBindingsMap,
  type RebindableAction,
} from '../data/types/input';
import type { GestureEventPayload } from './TouchControls';

export interface KeyboardMouseCallbacks {
  onActionTriggered: (action: InputAction) => void;
  onZoomWheelAtPoint: (deltaSteps: number, screenX: number, screenY: number) => void;
  onMouseDragStart: (payload: GestureEventPayload, button: number) => void;
  onMouseDragMove: (payload: GestureEventPayload, button: number) => void;
  onMouseDragEnd: (payload: GestureEventPayload, button: number, wasClick: boolean) => void;
  onSourceUsed: () => void;
}

const CLICK_THRESHOLD_PX = 6;

export class KeyboardControls {
  private readonly pressedCodes = new Set<string>();
  private readonly callbacks: KeyboardMouseCallbacks;
  private bindings: KeyBindingsMap = { ...DEFAULT_KEY_BINDINGS };
  private targetCanvas: HTMLCanvasElement | null = null;
  private screenX = 0;
  private screenY = 0;
  private primaryDown = false;
  private secondaryDown = false;
  private middleDown = false;
  private dragButton = -1;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragMoved = false;
  private jumpEdgeQueued = false;
  private attached = false;

  constructor(callbacks: KeyboardMouseCallbacks) {
    this.callbacks = callbacks;
  }

  getBindings(): KeyBindingsMap {
    return { ...this.bindings };
  }

  setBinding(action: RebindableAction, codes: string[]): void {
    this.bindings[action] = [...codes];
  }

  attach(canvas: HTMLCanvasElement): void {
    if (this.attached) return;
    this.targetCanvas = canvas;
    this.attached = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.targetCanvas) {
      this.targetCanvas.removeEventListener('mousemove', this.handleMouseMove);
      this.targetCanvas.removeEventListener('mousedown', this.handleMouseDown);
      this.targetCanvas.removeEventListener('wheel', this.handleWheel);
      this.targetCanvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.targetCanvas = null;
    this.clearState();
  }

  clearState(): void {
    this.pressedCodes.clear();
    this.primaryDown = false;
    this.secondaryDown = false;
    this.middleDown = false;
    this.dragButton = -1;
    this.dragMoved = false;
    this.jumpEdgeQueued = false;
  }

  private hasBindingPressed(action: RebindableAction): boolean {
    const codes = this.bindings[action];
    for (let i = 0; i < codes.length; i++) {
      if (this.pressedCodes.has(codes[i])) return true;
    }
    return false;
  }

  getHorizontalAxis(): number {
    const left = this.hasBindingPressed('move-left');
    const right = this.hasBindingPressed('move-right');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  getVerticalAxis(): number {
    const up = this.hasBindingPressed('move-up');
    const down = this.hasBindingPressed('move-down');
    return (down ? 1 : 0) - (up ? 1 : 0);
  }

  isJumpHeld(): boolean {
    return this.hasBindingPressed('jump');
  }

  consumeJumpEdge(): boolean {
    const fired = this.jumpEdgeQueued;
    this.jumpEdgeQueued = false;
    return fired;
  }

  isSpaceHeld(): boolean {
    return this.pressedCodes.has('Space');
  }

  getMouseState(): {
    screenX: number;
    screenY: number;
    primaryDown: boolean;
    secondaryDown: boolean;
  } {
    return {
      screenX: this.screenX,
      screenY: this.screenY,
      primaryDown: this.primaryDown,
      secondaryDown: this.secondaryDown,
    };
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private matchesCode(action: RebindableAction, code: string): boolean {
    return this.bindings[action].includes(code);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingInInput(event.target)) return;
    if (event.code === 'Tab' || event.code === 'Space') {
      event.preventDefault();
    }
    this.callbacks.onSourceUsed();

    const firstPress = !this.pressedCodes.has(event.code);
    this.pressedCodes.add(event.code);

    if (firstPress) {
      if (this.matchesCode('jump', event.code)) {
        this.jumpEdgeQueued = true;
        this.callbacks.onActionTriggered('jump');
      } else if (this.matchesCode('interact', event.code)) {
        this.callbacks.onActionTriggered('interact');
      } else if (this.matchesCode('toggle-inventory', event.code)) {
        this.callbacks.onActionTriggered('toggle-inventory');
      } else if (this.matchesCode('toggle-crafting', event.code)) {
        this.callbacks.onActionTriggered('toggle-crafting');
      } else if (this.matchesCode('toggle-building', event.code)) {
        this.callbacks.onActionTriggered('toggle-building');
      } else if (this.matchesCode('toggle-tech', event.code)) {
        this.callbacks.onActionTriggered('toggle-tech');
      } else if (this.matchesCode('toggle-factory', event.code)) {
        this.callbacks.onActionTriggered('toggle-factory');
      } else if (this.matchesCode('toggle-blueprints', event.code)) {
        this.callbacks.onActionTriggered('toggle-blueprints');
      } else if (this.matchesCode('toggle-logistics-overlay', event.code)) {
        this.callbacks.onActionTriggered('toggle-logistics-overlay');
      } else if (this.matchesCode('toggle-utilities', event.code)) {
        this.callbacks.onActionTriggered('toggle-utilities');
      } else if (this.matchesCode('toggle-utility-overlay', event.code)) {
        this.callbacks.onActionTriggered('toggle-utility-overlay');
      } else if (this.matchesCode('mode-select', event.code)) {
        this.callbacks.onActionTriggered('mode-select');
      } else if (this.matchesCode('mode-excavate', event.code)) {
        this.callbacks.onActionTriggered('mode-excavate');
      } else if (this.matchesCode('mode-scan', event.code)) {
        this.callbacks.onActionTriggered('mode-scan');
      } else if (this.matchesCode('recenter-outpost', event.code)) {
        this.callbacks.onActionTriggered('recenter-outpost');
      } else if (this.matchesCode('rotate-placement', event.code)) {
        this.callbacks.onActionTriggered('rotate-placement');
      } else if (this.matchesCode('dismantle-mode', event.code)) {
        this.callbacks.onActionTriggered('dismantle-mode');
      } else if (this.matchesCode('drop-item', event.code)) {
        this.callbacks.onActionTriggered('drop-item');
      } else if (this.matchesCode('toggle-map', event.code)) {
        this.callbacks.onActionTriggered('toggle-map');
      } else if (this.matchesCode('pause-menu', event.code)) {
        this.callbacks.onActionTriggered('pause-menu');
      } else if (this.matchesCode('zoom-in', event.code)) {
        this.callbacks.onActionTriggered('zoom-in');
      } else if (this.matchesCode('zoom-out', event.code)) {
        this.callbacks.onActionTriggered('zoom-out');
      }
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedCodes.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.clearState();
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.targetCanvas) return;
    const rect = this.targetCanvas.getBoundingClientRect();
    this.screenX = event.clientX - rect.left;
    this.screenY = event.clientY - rect.top;
    this.callbacks.onSourceUsed();

    if (this.dragButton >= 0 && (this.primaryDown || this.secondaryDown || this.middleDown)) {
      const dx = this.screenX - this.dragLastX;
      const dy = this.screenY - this.dragLastY;
      this.dragLastX = this.screenX;
      this.dragLastY = this.screenY;
      if (Math.hypot(this.screenX - this.dragStartX, this.screenY - this.dragStartY) >= CLICK_THRESHOLD_PX) {
        this.dragMoved = true;
      }
      this.callbacks.onMouseDragMove(
        {
          startX: this.dragStartX,
          startY: this.dragStartY,
          currentX: this.screenX,
          currentY: this.screenY,
          deltaX: dx,
          deltaY: dy,
          source: 'keyboard-mouse',
        },
        this.dragButton
      );
    }
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (!this.targetCanvas) return;
    const rect = this.targetCanvas.getBoundingClientRect();
    this.screenX = event.clientX - rect.left;
    this.screenY = event.clientY - rect.top;
    this.callbacks.onSourceUsed();

    if (event.button === 0) this.primaryDown = true;
    else if (event.button === 1) {
      this.middleDown = true;
      event.preventDefault();
    } else if (event.button === 2) this.secondaryDown = true;

    this.dragButton = event.button;
    this.dragStartX = this.screenX;
    this.dragStartY = this.screenY;
    this.dragLastX = this.screenX;
    this.dragLastY = this.screenY;
    this.dragMoved = false;

    this.callbacks.onMouseDragStart(
      {
        startX: this.screenX,
        startY: this.screenY,
        currentX: this.screenX,
        currentY: this.screenY,
        deltaX: 0,
        deltaY: 0,
        source: 'keyboard-mouse',
      },
      event.button
    );
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    const wasTracked = this.dragButton === event.button;
    const wasClick = !this.dragMoved;

    if (event.button === 0) this.primaryDown = false;
    else if (event.button === 1) this.middleDown = false;
    else if (event.button === 2) this.secondaryDown = false;

    if (wasTracked) {
      this.callbacks.onMouseDragEnd(
        {
          startX: this.dragStartX,
          startY: this.dragStartY,
          currentX: this.screenX,
          currentY: this.screenY,
          deltaX: this.screenX - this.dragStartX,
          deltaY: this.screenY - this.dragStartY,
          source: 'keyboard-mouse',
        },
        event.button,
        wasClick
      );
      this.dragButton = -1;
      this.dragMoved = false;
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (!this.targetCanvas) return;
    const rect = this.targetCanvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    this.screenX = sx;
    this.screenY = sy;
    this.callbacks.onSourceUsed();
    if (Math.abs(event.deltaY) < 1) return;
    const steps = event.deltaY > 0 ? -1 : 1;
    this.callbacks.onZoomWheelAtPoint(steps, sx, sy);
  };

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };
}
