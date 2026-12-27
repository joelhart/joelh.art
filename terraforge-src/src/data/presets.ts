import { DifficultyKey, DifficultyPreset, WorldSizeKey, WorldSizePreset } from '../types/world';

export const WORLD_SIZE_PRESETS: Record<WorldSizeKey, WorldSizePreset> = {
  small: {
    key: 'small',
    label: 'Small',
    widthTiles: 512,
    heightTiles: 192,
    description: 'Compact 512 × 192 frontier for fast exploration.',
  },
  medium: {
    key: 'medium',
    label: 'Medium',
    widthTiles: 896,
    heightTiles: 256,
    description: 'Balanced 896 × 256 expanse with deep cave strata.',
  },
  large: {
    key: 'large',
    label: 'Large',
    widthTiles: 1280,
    heightTiles: 320,
    description: 'Vast 1,280 × 320 world built for long expeditions.',
  },
};

export const DIFFICULTY_PRESETS: Record<DifficultyKey, DifficultyPreset> = {
  casual: {
    key: 'casual',
    label: 'Casual',
    miningSpeedMultiplier: 1.35,
    fallDamageMultiplier: 0.4,
    description: 'Faster mining and gentle fall damage.',
  },
  standard: {
    key: 'standard',
    label: 'Standard',
    miningSpeedMultiplier: 1.0,
    fallDamageMultiplier: 1.0,
    description: 'Balanced survival, digging pace, and hazards.',
  },
  challenging: {
    key: 'challenging',
    label: 'Challenging',
    miningSpeedMultiplier: 0.85,
    fallDamageMultiplier: 1.4,
    description: 'Tougher stone and sharper fall penalties.',
  },
  hardcore: {
    key: 'hardcore',
    label: 'Hardcore',
    miningSpeedMultiplier: 0.8,
    fallDamageMultiplier: 1.8,
    description: 'Unforgiving terrain and high-stakes traversal.',
  },
};
