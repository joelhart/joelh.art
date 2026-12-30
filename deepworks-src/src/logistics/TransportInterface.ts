import type { LogisticsNodeKind, TransportMedium } from '../data/types/logistics';

/**
 * Shared endpoint interface enabling conveyors, underground links, and future
 * transportation systems (minecarts, railways, elevators, drones) to connect
 * uniformly to machines and storage containers.
 */
export interface ITransportEndpoint {
  readonly endpointId: string;
  readonly medium: TransportMedium;
  readonly tx: number;
  readonly ty: number;
  canAcceptItem(itemId: string): boolean;
  tryInsertItem(itemId: string, quantity?: number): boolean;
  canExtractItem(): boolean;
  tryExtractItem(filter?: (itemId: string) => boolean): string | null;
}

export interface FutureTransportStationSpec {
  id: 'rail_station' | 'vertical_elevator' | 'drone_pad';
  medium: Exclude<TransportMedium, 'conveyor' | 'underground'>;
  name: string;
  phaseNote: string;
}

/** Architectural descriptors reserved for post-Phase 7 transportation expansion. */
export const RESERVED_TRANSPORT_SYSTEMS: ReadonlyArray<FutureTransportStationSpec> = [
  {
    id: 'rail_station',
    medium: 'rail',
    name: 'Minecart & Rail Station',
    phaseNote: 'Reserved for bulk horizontal rail haulage and loading/unloading stations.',
  },
  {
    id: 'vertical_elevator',
    medium: 'elevator',
    name: 'Shaft Freight Elevator',
    phaseNote: 'Reserved for multi-strata vertical freight lifts between cavern levels.',
  },
  {
    id: 'drone_pad',
    medium: 'drone',
    name: 'Logistics Drone Hub',
    phaseNote: 'Reserved for late-game autonomous point-to-point transport.',
  },
];

export interface LogisticsBuildingSpec {
  kind: LogisticsNodeKind;
  medium: TransportMedium;
  speedTilesPerSec: number;
  tier: number;
  maxItems: number;
  upgradeToBuildingId?: string;
  upgradeCost?: Array<{ itemId: string; quantity: number }>;
}

export const LOGISTICS_BUILDING_SPECS: Record<string, LogisticsBuildingSpec> = {
  conveyor_belt: {
    kind: 'belt',
    medium: 'conveyor',
    speedTilesPerSec: 1.25,
    tier: 1,
    maxItems: 3,
    upgradeToBuildingId: 'fast_conveyor_belt',
    upgradeCost: [
      { itemId: 'iron_plate', quantity: 1 },
      { itemId: 'iron_gear', quantity: 1 },
    ],
  },
  fast_conveyor_belt: {
    kind: 'belt',
    medium: 'conveyor',
    speedTilesPerSec: 2.6,
    tier: 2,
    maxItems: 3,
    upgradeToBuildingId: 'turbo_conveyor_belt',
    upgradeCost: [
      { itemId: 'copper_plate', quantity: 2 },
      { itemId: 'electrical_component', quantity: 1 },
    ],
  },
  turbo_conveyor_belt: {
    kind: 'belt',
    medium: 'conveyor',
    speedTilesPerSec: 4.5,
    tier: 3,
    maxItems: 3,
  },
  belt_splitter: {
    kind: 'splitter',
    medium: 'conveyor',
    speedTilesPerSec: 2.2,
    tier: 1,
    maxItems: 2,
  },
  belt_merger: {
    kind: 'merger',
    medium: 'conveyor',
    speedTilesPerSec: 2.2,
    tier: 1,
    maxItems: 2,
  },
  underground_belt_entry: {
    kind: 'underground_entry',
    medium: 'underground',
    speedTilesPerSec: 2.0,
    tier: 1,
    maxItems: 3,
  },
  underground_belt_exit: {
    kind: 'underground_exit',
    medium: 'underground',
    speedTilesPerSec: 2.0,
    tier: 1,
    maxItems: 2,
  },
  belt_loader: {
    kind: 'loader',
    medium: 'conveyor',
    speedTilesPerSec: 2.5,
    tier: 1,
    maxItems: 1,
  },
  belt_unloader: {
    kind: 'unloader',
    medium: 'conveyor',
    speedTilesPerSec: 2.5,
    tier: 1,
    maxItems: 1,
  },
  filter_sorter: {
    kind: 'filter_sorter',
    medium: 'conveyor',
    speedTilesPerSec: 2.2,
    tier: 1,
    maxItems: 2,
  },
};

export function getLogisticsBuildingSpec(buildingId: string): LogisticsBuildingSpec | null {
  return LOGISTICS_BUILDING_SPECS[buildingId] ?? null;
}

export function isBeltBuildingId(buildingId: string): boolean {
  return (
    buildingId === 'conveyor_belt' ||
    buildingId === 'fast_conveyor_belt' ||
    buildingId === 'turbo_conveyor_belt'
  );
}

export function isLogisticsBuildingId(buildingId: string): boolean {
  return buildingId in LOGISTICS_BUILDING_SPECS;
}
