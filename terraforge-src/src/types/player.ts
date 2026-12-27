import { InventorySlot } from './items';

export type PlayerAnimState = 'idle' | 'walk' | 'jump' | 'fall' | 'swing';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dropThroughTimer: number;
  swingTimer: number;
  animState: PlayerAnimState;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  fallStartY: number | null;
  spawnX: number;
  spawnY: number;
  selectedHotbarIndex: number;
  inventory: (InventorySlot | null)[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
}
