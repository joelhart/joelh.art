import {
  DEFAULT_KEY_BINDINGS,
  type InputAction,
  type KeyBindingsMap,
  type RebindableAction,
} from '../data/types/input';

export interface KeyboardMouseCallbacks {
  onActionTriggered: (action: InputAction) => void;
  onZoomWheel: (deltaSteps: number) => void;
  onSourceUsed: () => void;
}

export class KeyboardControls {
  private readonly pressedCodes = new Set<string>();
  private readonly callbacks: KeyboardMouseCallbacks;
  private bindings: KeyBindingsMap = { ...DEFAULT_KEY_BINDINGS };
  private targetCanvas: HTMLCanvasElement | null = null;
  private screenX = 0;
  private screenY = 0;
  private primaryDown = false;
  private secondaryDown = false;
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
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (!this.targetCanvas) return;
    const rect = this.targetCanvas.getBoundingClientRect();
    this.screenX = event.clientX - rect.left;
    this.screenY = event.clientY - rect.top;
    this.callbacks.onSourceUsed();

    if (event.button === 0) {
      this.primaryDown = true;
      this.callbacks.onActionTriggered('primary-action');
    } else if (event.button === 2) {
      this.secondaryDown = true;
      this.callbacks.onActionTriggered('secondary-action');
    }
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) {
      this.primaryDown = false;
    } else if (event.button === 2) {
      this.secondaryDown = false;
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.callbacks.onSourceUsed();
    if (Math.abs(event.deltaY) < 1) return;
    const steps = event.deltaY > 0 ? -1 : 1;
    this.callbacks.onZoomWheel(steps);
  };

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };
}
