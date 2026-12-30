import { getItemDef } from '../data/registries/ItemRegistry';

const iconUrlCache = new Map<string, string>();

/**
 * Generates crisp 16x16 pixel-art PNG data URLs cached per itemId
 * for UI inventory slots, hotbar, crafting recipes, and equipment slots.
 */
export function getItemIconDataUrl(itemId: string): string {
  const cached = iconUrlCache.get(itemId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const def = getItemDef(itemId);
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const px = (x: number, y: number, color: string, w = 1, h = 1): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const c = def.colorHex;
  const a = def.accentHex ?? '#e2e8f0';

  switch (def.iconKind) {
    case 'pickaxe': {
      for (let i = 2; i <= 11; i++) px(i, 14 - i, '#7c4d2b', 2, 2);
      px(6, 1, c, 6, 2);
      px(10, 2, a, 3, 2);
      px(12, 4, c, 2, 5);
      break;
    }
    case 'probe': {
      px(5, 3, '#334155', 6, 10);
      px(6, 4, c, 4, 5);
      px(7, 5, a, 2, 2);
      px(7, 0, '#94a3b8', 2, 3);
      break;
    }
    case 'ingot': {
      px(2, 6, c, 12, 6);
      px(4, 4, a, 8, 3);
      px(3, 11, '#1e293b', 10, 1);
      break;
    }
    case 'ore': {
      px(3, 4, '#3b4252', 10, 9);
      px(4, 3, '#4c566a', 8, 2);
      px(4, 5, c, 3, 3);
      px(9, 6, a, 3, 3);
      px(6, 9, a, 4, 3);
      break;
    }
    case 'crystal': {
      px(6, 2, a, 4, 11);
      px(4, 5, c, 3, 8);
      px(9, 6, c, 3, 7);
      px(7, 3, '#ffffff', 1, 4);
      break;
    }
    case 'brick': {
      px(2, 3, c, 12, 10);
      px(2, 7, '#0f172a', 12, 1);
      px(7, 3, '#0f172a', 1, 4);
      px(4, 8, '#0f172a', 1, 5);
      px(11, 8, '#0f172a', 1, 5);
      px(3, 4, a, 3, 1);
      break;
    }
    case 'wood': {
      px(3, 2, c, 10, 12);
      px(5, 3, a, 2, 10);
      px(9, 3, '#4e311c', 2, 10);
      break;
    }
    case 'gear': {
      px(5, 2, c, 6, 12);
      px(2, 5, c, 12, 6);
      px(4, 4, a, 8, 8);
      px(6, 6, '#0c0f14', 4, 4);
      break;
    }
    case 'plate': {
      px(2, 3, c, 12, 10);
      px(3, 4, a, 10, 1);
      px(3, 4, '#1e293b', 1, 1);
      px(12, 4, '#1e293b', 1, 1);
      px(3, 11, '#1e293b', 1, 1);
      px(12, 11, '#1e293b', 1, 1);
      break;
    }
    case 'wire': {
      px(4, 3, '#475569', 8, 10);
      px(5, 5, c, 6, 6);
      px(6, 6, a, 4, 2);
      px(6, 9, a, 4, 1);
      break;
    }
    case 'frame': {
      px(2, 2, c, 12, 12);
      px(4, 4, '#0c0f14', 8, 8);
      px(2, 2, a, 3, 3);
      px(11, 2, a, 3, 3);
      px(2, 11, a, 3, 3);
      px(11, 11, a, 3, 3);
      break;
    }
    case 'helmet': {
      px(3, 4, c, 10, 7);
      px(4, 2, c, 8, 2);
      px(2, 10, '#9a4f12', 12, 2);
      px(10, 5, '#334155', 4, 4);
      px(12, 6, a, 2, 2);
      break;
    }
    case 'tunic': {
      px(4, 3, c, 8, 10);
      px(2, 4, c, 2, 5);
      px(12, 4, c, 2, 5);
      px(6, 3, '#0c0f14', 4, 2);
      px(4, 10, a, 8, 1);
      break;
    }
    case 'boots': {
      px(3, 3, c, 4, 10);
      px(2, 10, a, 6, 3);
      px(9, 4, c, 4, 9);
      px(9, 10, a, 5, 3);
      break;
    }
    case 'pack': {
      px(4, 2, c, 8, 12);
      px(5, 4, a, 6, 3);
      px(3, 4, '#475569', 1, 7);
      px(12, 4, '#475569', 1, 7);
      break;
    }
    case 'charm': {
      px(7, 2, '#94a3b8', 2, 3);
      px(5, 5, c, 6, 8);
      px(6, 6, a, 4, 5);
      break;
    }
    case 'crate': {
      px(2, 2, c, 12, 12);
      px(3, 3, a, 10, 1);
      px(3, 12, a, 10, 1);
      px(3, 3, a, 1, 10);
      px(12, 3, a, 1, 10);
      px(4, 7, '#4e311c', 8, 2);
      break;
    }
    case 'torch': {
      px(7, 6, c, 2, 9);
      px(6, 3, '#f97316', 4, 4);
      px(7, 2, a, 2, 3);
      break;
    }
    case 'ration': {
      px(2, 5, c, 12, 6);
      px(4, 6, a, 8, 2);
      break;
    }
    case 'potion': {
      px(6, 2, '#cbd5e1', 4, 2);
      px(4, 5, c, 8, 9);
      px(5, 6, a, 3, 5);
      break;
    }
    case 'wall': {
      px(2, 2, c, 12, 12);
      px(3, 3, a, 10, 2);
      px(2, 8, '#0f172a', 12, 1);
      px(7, 2, '#0f172a', 1, 6);
      px(5, 9, '#0f172a', 1, 5);
      break;
    }
    case 'platform': {
      px(1, 3, c, 14, 4);
      px(1, 3, a, 14, 1);
      px(3, 7, '#4e311c', 2, 5);
      px(11, 7, '#4e311c', 2, 5);
      break;
    }
    case 'bridge': {
      px(1, 6, c, 14, 4);
      px(1, 5, a, 14, 1);
      px(2, 10, '#334155', 2, 3);
      px(7, 10, '#334155', 2, 3);
      px(12, 10, '#334155', 2, 3);
      break;
    }
    case 'ladder': {
      px(3, 1, c, 2, 14);
      px(11, 1, c, 2, 14);
      px(5, 3, a, 6, 2);
      px(5, 7, a, 6, 2);
      px(5, 11, a, 6, 2);
      break;
    }
    case 'pillar': {
      px(5, 1, c, 6, 14);
      px(3, 1, a, 10, 2);
      px(3, 13, a, 10, 2);
      px(7, 4, '#1e293b', 2, 8);
      break;
    }
    case 'lamp': {
      px(3, 4, c, 3, 8);
      px(6, 5, '#1e293b', 6, 6);
      px(7, 6, a, 4, 4);
      break;
    }
    case 'floodlight': {
      px(4, 2, c, 8, 3);
      px(3, 5, c, 10, 6);
      px(4, 6, a, 8, 4);
      px(6, 11, '#1e293b', 4, 3);
      break;
    }
    case 'lantern': {
      px(6, 1, '#94a3b8', 4, 2);
      px(5, 3, c, 6, 10);
      px(6, 5, a, 4, 6);
      px(7, 6, '#ffffff', 2, 4);
      break;
    }
    case 'locker': {
      px(4, 1, c, 8, 14);
      px(5, 2, a, 6, 1);
      px(5, 4, '#1e293b', 6, 1);
      px(5, 6, '#1e293b', 6, 1);
      px(10, 8, '#f59e0b', 1, 2);
      break;
    }
    case 'silo': {
      px(1, 3, c, 14, 8);
      px(2, 4, a, 12, 2);
      px(3, 11, '#1e293b', 3, 3);
      px(10, 11, '#1e293b', 3, 3);
      break;
    }
    case 'door': {
      px(4, 1, '#1e293b', 8, 14);
      px(5, 2, c, 6, 12);
      px(6, 4, a, 4, 3);
      px(10, 8, '#fbbf24', 1, 2);
      break;
    }
    case 'switch_icon': {
      px(4, 5, c, 8, 8);
      px(7, 2, a, 2, 6);
      px(6, 2, '#cbd5e1', 4, 2);
      break;
    }
    case 'sign': {
      px(7, 8, '#4e311c', 2, 7);
      px(2, 3, c, 12, 6);
      px(4, 5, a, 8, 1);
      px(4, 7, a, 6, 1);
      break;
    }
    case 'drill': {
      px(3, 2, c, 10, 7);
      px(5, 9, a, 6, 2);
      px(6, 11, '#cbd5e1', 4, 2);
      px(7, 13, '#ffffff', 2, 2);
      break;
    }
    case 'furnace': {
      px(2, 2, c, 12, 12);
      px(5, 7, '#0f172a', 6, 6);
      px(6, 8, a, 4, 5);
      px(6, 1, '#1e293b', 4, 2);
      break;
    }
    case 'crusher': {
      px(2, 4, c, 12, 9);
      px(4, 2, '#334155', 8, 3);
      px(4, 6, a, 3, 3);
      px(9, 6, a, 3, 3);
      break;
    }
    case 'pump': {
      px(5, 2, c, 6, 11);
      px(3, 5, a, 10, 3);
      px(6, 12, '#0284c7', 4, 3);
      break;
    }
    case 'generator': {
      px(2, 4, c, 12, 10);
      px(4, 1, '#475569', 3, 3);
      px(7, 6, a, 4, 4);
      px(3, 12, '#1e293b', 10, 2);
      break;
    }
    case 'assembler': {
      px(1, 3, c, 14, 10);
      px(3, 5, a, 10, 2);
      px(4, 8, '#fbbf24', 3, 3);
      px(9, 8, '#fbbf24', 3, 3);
      break;
    }
    case 'conveyor': {
      px(1, 6, c, 14, 5);
      px(2, 5, a, 3, 2);
      px(7, 5, a, 3, 2);
      px(11, 5, a, 3, 2);
      break;
    }
    case 'bench': {
      px(1, 5, c, 14, 3);
      px(1, 4, a, 14, 1);
      px(2, 8, '#334155', 2, 6);
      px(12, 8, '#334155', 2, 6);
      break;
    }
    case 'barrel': {
      px(4, 2, c, 8, 12);
      px(3, 5, a, 10, 2);
      px(3, 10, a, 10, 2);
      break;
    }
    case 'press': {
      px(2, 11, '#334155', 12, 3);
      px(3, 2, c, 10, 4);
      px(5, 6, a, 6, 3);
      px(3, 9, '#1e293b', 10, 2);
      break;
    }
    case 'crushed_ore': {
      px(3, 8, c, 10, 5);
      px(4, 6, c, 4, 3);
      px(8, 7, a, 4, 3);
      px(5, 10, a, 2, 2);
      px(9, 11, '#cbd5e1', 2, 2);
      break;
    }
    case 'canister': {
      px(5, 2, '#94a3b8', 6, 2);
      px(4, 4, c, 8, 10);
      px(5, 6, a, 6, 5);
      px(6, 7, '#e0f2fe', 2, 3);
      break;
    }
    case 'component_part': {
      px(3, 4, c, 10, 8);
      px(4, 5, '#0f172a', 8, 6);
      px(5, 6, a, 2, 4);
      px(9, 6, a, 2, 4);
      px(7, 7, '#e2e8f0', 2, 2);
      break;
    }
    case 'slag': {
      px(3, 6, c, 10, 7);
      px(5, 4, c, 6, 3);
      px(4, 7, a, 2, 2);
      px(9, 9, a, 3, 2);
      break;
    }
    case 'cable': {
      px(1, 6, c, 14, 4);
      px(1, 7, a, 14, 2);
      px(6, 5, '#475569', 4, 6);
      break;
    }
    case 'pole': {
      px(7, 2, c, 2, 13);
      px(2, 4, c, 12, 2);
      px(2, 2, a, 2, 2);
      px(12, 2, a, 2, 2);
      px(5, 13, '#334155', 6, 2);
      break;
    }
    case 'transformer': {
      px(3, 4, c, 10, 10);
      px(4, 2, a, 2, 2);
      px(10, 2, a, 2, 2);
      px(5, 6, a, 2, 6);
      px(9, 6, a, 2, 6);
      break;
    }
    case 'battery': {
      px(4, 3, c, 8, 12);
      px(6, 1, '#94a3b8', 4, 2);
      px(5, 5, a, 6, 3);
      px(5, 10, a, 6, 3);
      break;
    }
    case 'pipe': {
      px(1, 5, c, 14, 6);
      px(1, 6, a, 14, 2);
      px(2, 4, '#cbd5e1', 2, 8);
      px(12, 4, '#cbd5e1', 2, 8);
      break;
    }
    case 'tank': {
      px(3, 3, c, 10, 11);
      px(4, 8, a, 8, 5);
      px(6, 1, '#94a3b8', 4, 2);
      break;
    }
    case 'valve': {
      px(1, 6, c, 14, 4);
      px(7, 2, '#cbd5e1', 2, 5);
      px(3, 2, a, 10, 2);
      break;
    }
    case 'filter': {
      px(2, 5, c, 12, 6);
      px(5, 3, c, 6, 10);
      px(6, 5, a, 4, 6);
      break;
    }
    case 'boiler': {
      px(3, 4, c, 10, 10);
      px(5, 9, '#f97316', 5, 4);
      px(10, 1, a, 3, 6);
      break;
    }
    case 'refinery': {
      px(2, 6, c, 4, 8);
      px(6, 2, c, 4, 12);
      px(10, 7, c, 4, 7);
      px(7, 5, a, 2, 7);
      break;
    }
    case 'chem_plant': {
      px(2, 4, c, 12, 10);
      px(4, 6, a, 3, 6);
      px(9, 6, '#38bdf8', 3, 6);
      break;
    }
    case 'lump':
    default: {
      px(4, 4, c, 8, 8);
      px(3, 6, c, 10, 5);
      px(5, 5, a, 3, 2);
      break;
    }
  }

  const url = canvas.toDataURL();
  iconUrlCache.set(itemId, url);
  return url;
}
