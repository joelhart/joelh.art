import type { ResourceId, TradeContract } from '../game/types';

export interface TradeMarketEntry {
  id: ResourceId;
  sellValue: number;
  buyPrice?: number;
  buyQty?: number;
}

export const TRADE_MARKET: TradeMarketEntry[] = [
  // Common supplies
  { id: 'wood', sellValue: 2, buyPrice: 28, buyQty: 10 },
  { id: 'stone', sellValue: 2, buyPrice: 28, buyQty: 10 },
  { id: 'fiber', sellValue: 2 },
  { id: 'resin', sellValue: 4 },
  { id: 'clay', sellValue: 3 },
  { id: 'sand', sellValue: 3 },
  { id: 'berries', sellValue: 3 },
  { id: 'herbs', sellValue: 4 },
  { id: 'flowers', sellValue: 4 },
  { id: 'water', sellValue: 2 },
  // Ores & rare minerals
  { id: 'copper', sellValue: 5, buyPrice: 45, buyQty: 6 },
  { id: 'iron', sellValue: 7, buyPrice: 60, buyQty: 6 },
  { id: 'silver', sellValue: 12, buyPrice: 90, buyQty: 4 },
  { id: 'quartz', sellValue: 10, buyPrice: 75, buyQty: 4 },
  { id: 'crystal', sellValue: 22, buyPrice: 120, buyQty: 2 },
  { id: 'gemstone', sellValue: 35, buyPrice: 180, buyQty: 1 },
  // Processed & automation
  { id: 'planks', sellValue: 4 },
  { id: 'rope', sellValue: 6 },
  { id: 'brick', sellValue: 6 },
  { id: 'charcoal', sellValue: 5 },
  { id: 'glass', sellValue: 9 },
  { id: 'copper_ingot', sellValue: 12 },
  { id: 'iron_ingot', sellValue: 16 },
  { id: 'silver_ingot', sellValue: 26 },
  { id: 'steel_ingot', sellValue: 38, buyPrice: 145, buyQty: 2 },
  { id: 'alpine_alloy', sellValue: 75, buyPrice: 240, buyQty: 1 },
  { id: 'copper_wire', sellValue: 8 },
  { id: 'iron_gear', sellValue: 10 },
  { id: 'circuit', sellValue: 34, buyPrice: 130, buyQty: 2 },
  { id: 'battery', sellValue: 58, buyPrice: 195, buyQty: 1 },
  { id: 'processor', sellValue: 110, buyPrice: 320, buyQty: 1 },
  { id: 'field_tonic', sellValue: 14, buyPrice: 36, buyQty: 2 },
];

export const SELL_PRICE_MAP: Partial<Record<ResourceId, number>> = Object.fromEntries(
  TRADE_MARKET.map((e) => [e.id, e.sellValue])
);

const CONTRACT_TEMPLATES: Array<{ id: ResourceId; min: number; max: number; title: string }> = [
  { id: 'planks', min: 8, max: 16, title: 'Trailhead Timber' },
  { id: 'berries', min: 6, max: 12, title: 'Ranger Rations' },
  { id: 'herbs', min: 5, max: 10, title: 'Field Medicine' },
  { id: 'flowers', min: 5, max: 10, title: 'Valley Botanicals' },
  { id: 'brick', min: 6, max: 12, title: 'Masonry Repair' },
  { id: 'copper_ingot', min: 4, max: 8, title: 'Wire Foundry' },
  { id: 'iron_ingot', min: 4, max: 8, title: 'Bridge Hardware' },
  { id: 'glass', min: 4, max: 8, title: 'Lookout Panes' },
  { id: 'silver_ingot', min: 2, max: 5, title: 'Instrument Plating' },
  { id: 'circuit', min: 2, max: 4, title: 'Relay Telemetry' },
  { id: 'steel_ingot', min: 2, max: 4, title: 'Ridge Framing' },
  { id: 'field_tonic', min: 2, max: 4, title: 'Search & Rescue' },
  { id: 'crystal', min: 1, max: 3, title: 'Survey Optics' },
  { id: 'alpine_alloy', min: 1, max: 2, title: 'Alpine Shipment' },
];

export function generateTradeContracts(count = 3, excludeIds: ResourceId[] = []): TradeContract[] {
  const pool = CONTRACT_TEMPLATES.filter((t) => !excludeIds.includes(t.id));
  const picked: TradeContract[] = [];
  const used = new Set<ResourceId>();
  const src = pool.length >= count ? pool : CONTRACT_TEMPLATES;

  for (let i = 0; i < count; i++) {
    let tpl = src[Math.floor(Math.random() * src.length)];
    for (let tries = 0; tries < 10 && used.has(tpl.id); tries++) {
      tpl = src[Math.floor(Math.random() * src.length)];
    }
    used.add(tpl.id);
    const qty = tpl.min + Math.floor(Math.random() * (tpl.max - tpl.min + 1));
    const unit = SELL_PRICE_MAP[tpl.id] ?? 5;
    const reward = Math.round(unit * qty * 1.55);
    picked.push({
      id: `ct-${Date.now()}-${i}-${Math.floor(Math.random() * 999)}`,
      title: tpl.title,
      resourceId: tpl.id,
      qty,
      rewardCredits: reward,
    });
  }
  return picked;
}

export const GREENHOUSE_CROPS: Array<{ id: ResourceId; yieldQty: number; growSec: number; desc: string }> = [
  { id: 'berries', yieldQty: 2, growSec: 5.0, desc: 'Steady huckleberries year-round.' },
  { id: 'herbs', yieldQty: 2, growSec: 5.5, desc: 'Mountain sage and yarrow for tonics.' },
  { id: 'flowers', yieldQty: 2, growSec: 5.5, desc: 'Wild lupine & goldenrod blooms.' },
  { id: 'fiber', yieldQty: 3, growSec: 5.0, desc: 'Fast-growing river reeds for rope.' },
  { id: 'wood', yieldQty: 2, growSec: 6.5, desc: 'Nursery pine saplings for steady timber.' },
];
