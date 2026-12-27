import { InventorySlot } from './items';
import { DifficultyKey, WorldConfig, WorldSizeKey } from './world';

export type TouchActionMode = 'auto' | 'mine' | 'place';

export interface WorldSaveSummary {
  id: string;
  name: string;
  seed: number;
  size: WorldSizeKey;
  difficulty: DifficultyKey;
  updatedAt: number;
  playTimeSeconds: number;
}

export interface SavedWorldBundle {
  version: number;
  config: WorldConfig;
  timeOfDay: number;
  playTimeSeconds: number;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    spawnX: number;
    spawnY: number;
    selectedHotbarIndex: number;
    inventory: (InventorySlot | null)[];
  };
  modifiedChunks: {
    cx: number;
    cy: number;
    tiles: number[];
    walls: number[];
  }[];
}

export interface HudSnapshot {
  worldName: string;
  worldSeed: number;
  hp: number;
  maxHp: number;
  depthMeters: number;
  zoneLabel: string;
  timeOfDay: number;
  dayCount: number;
  timeLabel: string;
  selectedHotbarIndex: number;
  inventory: (InventorySlot | null)[];
  cameraZoom: number;
  touchEnabled: boolean;
  touchMode: TouchActionMode;
  muted: boolean;
  lastSavedAt: number | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  activeTargetLabel: string | null;
  actionHint: string | null;
}

export interface CreateWorldOptions {
  name: string;
  seed: number;
  size: WorldSizeKey;
  difficulty: DifficultyKey;
}
