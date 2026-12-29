import type { GameStateId, PlatformDimensions } from '../data/types/common';
import type { InputAction, InputSource } from '../data/types/input';
import type { UserSettings } from '../data/types/settings';
import { EventEmitter } from '../utils/EventEmitter';

export interface DeepworksEventMap {
  'app:state-changed': { previous: GameStateId; current: GameStateId };
  'platform:resized': PlatformDimensions;
  'settings:updated': UserSettings;
  'input:source-changed': { source: InputSource };
  'input:action-triggered': { action: InputAction; source: InputSource };
  'camera:zoom-changed': { zoom: number };
  'ui:modal-toggled': { open: boolean; modalId: string | null };
  'app:error': { scope: string; message: string };
}

export class EventSystem extends EventEmitter<DeepworksEventMap> {}
