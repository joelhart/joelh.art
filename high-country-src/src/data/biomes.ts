import type { BiomeId } from '../game/types';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  description: string;
  minimapColor: string;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  meadow: {
    id: 'meadow',
    name: 'Mountain Meadow',
    description: 'Sunlit clearings dotted with wildflowers, berries, and alpine herbs.',
    minimapColor: '#567549',
  },
  pine_forest: {
    id: 'pine_forest',
    name: 'Pine Forest',
    description: 'Dense stands of lodgepole and Douglas fir carpeted with warm needles.',
    minimapColor: '#2d4e38',
  },
  rocky_foothills: {
    id: 'rocky_foothills',
    name: 'Rocky Foothills',
    description: 'Weathered granite slopes rich in stone, copper, and iron outcrops.',
    minimapColor: '#696963',
  },
  river_valley: {
    id: 'river_valley',
    name: 'River Valley',
    description: 'Clear snowmelt streams lined with reeds, clay banks, and pale river sand.',
    minimapColor: '#487690',
  },
  alpine: {
    id: 'alpine',
    name: 'Alpine Mountains',
    description: 'High granite ridges holding silver seams, quartz veins, and rare crystals.',
    minimapColor: '#8d9291',
  },
  caves: {
    id: 'caves',
    name: 'Underground Caves',
    description: 'Cool subterranean granite caverns glowing with silver, quartz, and rare crystal seams.',
    minimapColor: '#433d57',
  },
};
