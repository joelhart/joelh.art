import type { Vec2 } from './common';

export type InputSource = 'keyboard-mouse' | 'touch';

export type InputAction =
  | 'move-left'
  | 'move-right'
  | 'move-up'
  | 'move-down'
  | 'jump'
  | 'interact'
  | 'primary-action'
  | 'secondary-action'
  | 'toggle-inventory'
  | 'toggle-crafting'
  | 'toggle-building'
  | 'toggle-tech'
  | 'toggle-factory'
  | 'toggle-blueprints'
  | 'toggle-logistics-overlay'
  | 'toggle-utilities'
  | 'toggle-utility-overlay'
  | 'toggle-environment'
  | 'toggle-hazard-overlay'
  | 'mode-select'
  | 'mode-excavate'
  | 'mode-scan'
  | 'recenter-outpost'
  | 'rotate-placement'
  | 'dismantle-mode'
  | 'drop-item'
  | 'toggle-map'
  | 'zoom-in'
  | 'zoom-out'
  | 'pause-menu';

export type RebindableAction =
  | 'move-left'
  | 'move-right'
  | 'move-up'
  | 'move-down'
  | 'jump'
  | 'interact'
  | 'toggle-inventory'
  | 'toggle-crafting'
  | 'toggle-building'
  | 'toggle-tech'
  | 'toggle-factory'
  | 'toggle-blueprints'
  | 'toggle-logistics-overlay'
  | 'toggle-utilities'
  | 'toggle-utility-overlay'
  | 'toggle-environment'
  | 'toggle-hazard-overlay'
  | 'mode-select'
  | 'mode-excavate'
  | 'mode-scan'
  | 'recenter-outpost'
  | 'rotate-placement'
  | 'dismantle-mode'
  | 'drop-item'
  | 'toggle-map'
  | 'zoom-in'
  | 'zoom-out'
  | 'pause-menu';

export type KeyBindingsMap = Record<RebindableAction, string[]>;

export const DEFAULT_KEY_BINDINGS: KeyBindingsMap = {
  'move-left': ['KeyA', 'ArrowLeft'],
  'move-right': ['KeyD', 'ArrowRight'],
  'move-up': ['KeyW', 'ArrowUp'],
  'move-down': ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  interact: ['KeyE'],
  'toggle-inventory': ['KeyI', 'Tab'],
  'toggle-crafting': ['KeyC'],
  'toggle-building': ['KeyB'],
  'toggle-tech': ['KeyT'],
  'toggle-factory': ['KeyK'],
  'toggle-blueprints': ['KeyP'],
  'toggle-logistics-overlay': ['KeyN'],
  'toggle-utilities': ['KeyU'],
  'toggle-utility-overlay': ['KeyO'],
  'toggle-environment': ['KeyJ'],
  'toggle-hazard-overlay': ['KeyZ'],
  'mode-select': ['KeyV'],
  'mode-excavate': ['KeyG'],
  'mode-scan': ['KeyF'],
  'recenter-outpost': ['KeyH', 'Home'],
  'rotate-placement': ['KeyR'],
  'dismantle-mode': ['KeyX'],
  'drop-item': ['KeyQ'],
  'toggle-map': ['KeyM'],
  'zoom-in': ['Equal', 'NumpadAdd'],
  'zoom-out': ['Minus', 'NumpadSubtract'],
  'pause-menu': ['Escape'],
};

export interface MovementCommand {
  horizontal: number;
  vertical: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  source: InputSource;
}

export interface PointerState {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  primaryDown: boolean;
  secondaryDown: boolean;
  activeTouchCount: number;
  isOverUi: boolean;
  source: InputSource;
}

export interface InputSnapshot {
  movement: MovementCommand;
  pointer: PointerState;
  activeActions: ReadonlySet<InputAction>;
  lastUsedSource: InputSource;
  panDelta: Vec2;
  virtualMineHeld: boolean;
}
