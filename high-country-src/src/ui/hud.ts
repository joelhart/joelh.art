import { BUILDING_ORDER, BUILDINGS, RECIPES, TOOL_NAMES, getRecipeById } from '../data/recipes';
import { NODE_DEFS, RESOURCES } from '../data/resources';
import { GREENHOUSE_CROPS, SELL_PRICE_MAP, TRADE_MARKET } from '../data/trade';
import { generateRandomSeedString } from '../game/rng';
import { isValidSave, loadGame } from '../game/save';
import type { BuildingKind, Direction4, PlacedBuilding, ResourceAmount, ResourceId, SaveDataV1 } from '../game/types';
import { CAVE_CENTER_TX, CAVE_CENTER_TY, SURFACE_BOUND } from '../game/worldGen';
import type { HudSnapshot, WorldScene } from '../game/worldScene';

type ModalId = 'none' | 'inventory' | 'craft' | 'build' | 'station' | 'crate' | 'generator' | 'greenhouse' | 'trade' | 'sorter' | 'status' | 'map' | 'menu';
type CraftTab = 'materials' | 'gear';
type BuildTab = 'camp' | 'automation' | 'power';
type TradeTab = 'orders' | 'sell' | 'buy';

const DIR_LABELS: Record<Direction4, string> = {
  up: 'North',
  right: 'East',
  down: 'South',
  left: 'West',
};

const DIR_ARROWS: Record<Direction4, string> = {
  up: '↑',
  right: '→',
  down: '↓',
  left: '←',
};

export class HudController {
  private root: HTMLElement;
  private scene: WorldScene;
  private existingSave: SaveDataV1 | null;
  private modal: ModalId = 'none';
  private craftTab: CraftTab = 'materials';
  private buildTab: BuildTab = 'camp';
  private activeStationId: string | null = null;
  private selectedInvIdx = 0;
  private seedInputVal = '';
  private toastMsg = '';
  private toastTimer: number | null = null;
  private latestSnap: HudSnapshot | null = null;

  private minimapCanvas: HTMLCanvasElement | null = null;
  private worldmapCanvas: HTMLCanvasElement | null = null;
  private worldMapOffsetX = 0;
  private worldMapOffsetY = 0;
  private worldMapRadius = 48;
  private lastMode: HudSnapshot['mode'] | null = null;
  private lastContextKey = '';
  private lastBuildBarKey = '';
  private lastInventoryKey = '';
  private lastCraftKey = '';
  private lastBuildKey = '';
  private lastStationKey = '';
  private lastCrateKey = '';
  private lastGeneratorKey = '';
  private lastGreenhouseKey = '';
  private lastTradeKey = '';
  private tradeTab: TradeTab = 'orders';
  private lastResKey = '';
  private lastObjKey = '';
  private itemHistory: ResourceId[] = [];
  private lastLookupKey = '';
  private lastMenuDevKey = '';
  private lastSorterKey = '';
  private lastStatusKey = '';
  private shortcutsBound = false;

  constructor(root: HTMLElement, scene: WorldScene, existingSave: SaveDataV1 | null) {
    this.root = root;
    this.scene = scene;
    this.existingSave = existingSave;
    this.seedInputVal = existingSave?.seed || generateRandomSeedString();
    this.bindDesktopShortcuts();
  }

  private bindDesktopShortcuts(): void {
    if (this.shortcutsBound) return;
    this.shortcutsBound = true;
    window.addEventListener('keydown', (e) => {
      if (this.latestSnap?.mode !== 'playing') return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (this.modal === 'map') {
        const panStep = Math.max(6, Math.round(this.worldMapRadius * 0.22));
        if (k === 'w' || e.key === 'ArrowUp') {
          e.preventDefault();
          this.worldMapOffsetY -= panStep;
          this.redrawWorldMap();
          return;
        }
        if (k === 's' || e.key === 'ArrowDown') {
          e.preventDefault();
          this.worldMapOffsetY += panStep;
          this.redrawWorldMap();
          return;
        }
        if (k === 'a' || e.key === 'ArrowLeft') {
          e.preventDefault();
          this.worldMapOffsetX -= panStep;
          this.redrawWorldMap();
          return;
        }
        if (k === 'd' || e.key === 'ArrowRight') {
          e.preventDefault();
          this.worldMapOffsetX += panStep;
          this.redrawWorldMap();
          return;
        }
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          this.worldMapRadius = Math.max(20, this.worldMapRadius - 10);
          this.redrawWorldMap();
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          this.worldMapRadius = Math.min(110, this.worldMapRadius + 10);
          this.redrawWorldMap();
          return;
        }
        if (e.key === ' ' || e.key === 'Home') {
          e.preventDefault();
          this.worldMapOffsetX = 0;
          this.worldMapOffsetY = 0;
          this.redrawWorldMap();
          return;
        }
      }

      if (k === 'escape' && this.modal !== 'none') {
        this.openModal('none');
      } else if (k === 'i') {
        this.toggleModal('inventory');
      } else if (k === 'c') {
        this.toggleModal('craft');
      } else if (k === 'b') {
        this.toggleModal('build');
      } else if (k === 'm') {
        this.toggleModal('map');
      } else if (k === 'v') {
        this.scene.toggleVehicle();
      } else if ((e.key === ' ' || e.key === 'Home') && this.modal === 'none') {
        e.preventDefault();
        this.scene.centerCamera();
      }
    });
  }

  setExistingSave(save: SaveDataV1 | null): void {
    this.existingSave = save;
    if (this.latestSnap?.mode === 'title') {
      this.renderTitle(this.latestSnap);
    }
  }

  openStationModal(building: PlacedBuilding): void {
    this.activeStationId = building.id;
    if (building.kind === 'workbench') {
      this.openModal('craft');
    } else if (building.kind === 'storage_crate' || building.kind === 'silo') {
      this.openModal('crate');
    } else if (building.kind === 'generator') {
      this.openModal('generator');
    } else if (
      building.kind === 'furnace' ||
      building.kind === 'sawmill' ||
      building.kind === 'electric_furnace' ||
      building.kind === 'assembler'
    ) {
      this.openModal('station');
    } else if (building.kind === 'beacon' || building.kind === 'summit_relay') {
      this.scene.fastTravelToBeacon(building.id);
    } else if (building.kind === 'greenhouse') {
      this.openModal('greenhouse');
    } else if (building.kind === 'trading_post') {
      this.openModal('trade');
    } else if (building.kind === 'sorter') {
      this.openModal('sorter');
    }
  }

  showToast(msg: string): void {
    this.toastMsg = msg;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.updateToastEl();
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = '';
      this.toastTimer = null;
      this.updateToastEl();
    }, 2600);
  }

  private updateToastEl(): void {
    const existing = this.root.querySelector<HTMLElement>('.hc-toast');
    if (!this.toastMsg) {
      existing?.remove();
      return;
    }
    if (existing) {
      existing.textContent = this.toastMsg;
    } else {
      const el = document.createElement('div');
      el.className = 'hc-toast';
      el.textContent = this.toastMsg;
      this.root.appendChild(el);
    }
  }

  private clearCaches(): void {
    this.lastContextKey = '';
    this.lastBuildBarKey = '';
    this.lastInventoryKey = '';
    this.lastCraftKey = '';
    this.lastBuildKey = '';
    this.lastStationKey = '';
    this.lastCrateKey = '';
    this.lastGeneratorKey = '';
    this.lastGreenhouseKey = '';
    this.lastTradeKey = '';
    this.lastResKey = '';
    this.lastObjKey = '';
    this.lastLookupKey = '';
    this.lastMenuDevKey = '';
  }

  update(snap: HudSnapshot): void {
    this.latestSnap = snap;
    if (snap.mode !== this.lastMode) {
      this.lastMode = snap.mode;
      this.modal = 'none';
      this.activeStationId = null;
      this.itemHistory = [];
      this.scene.setPausedInput(false);
      this.clearCaches();
      if (snap.mode === 'title') {
        this.renderTitle(snap);
      } else {
        this.renderPlayingShell();
        this.updatePlayingData(snap);
      }
      this.updateToastEl();
      return;
    }

    if (snap.mode === 'playing') {
      this.updatePlayingData(snap);
    }
  }

  private renderTitle(_snap: HudSnapshot): void {
    this.minimapCanvas = null;
    this.worldmapCanvas = null;
    this.root.innerHTML = '';

    const screen = document.createElement('div');
    screen.className = 'hc-title-screen';

    const card = document.createElement('div');
    card.className = 'hc-title-card';
    card.innerHTML = `
      <div class="hc-kicker">Idaho Wilderness</div>
      <h1 class="hc-title">HIGH COUNTRY</h1>
      <p class="hc-subtitle">
        Explore pine valleys, craft tools, smelt ore, and wire belts and power into a working mountain operation.
      </p>
      <div class="hc-seed-row">
        <label for="hc-seed-input">Seed</label>
        <input id="hc-seed-input" class="hc-input" type="text" maxlength="24" value="${this.escapeAttr(this.seedInputVal)}" />
        <button id="hc-seed-rand" class="hc-btn hc-btn-sm" type="button">Shuffle</button>
      </div>
      <div class="hc-btn-stack">
        ${this.existingSave ? `<button id="hc-continue" class="hc-btn hc-btn-primary" type="button">Continue (${this.escapeHtml(this.existingSave.seed)})</button>` : ''}
        <button id="hc-new-world" class="hc-btn ${this.existingSave ? '' : 'hc-btn-primary'}" type="button">New World</button>
      </div>
    `;

    screen.appendChild(card);
    this.root.appendChild(screen);

    const input = card.querySelector<HTMLInputElement>('#hc-seed-input')!;
    input.addEventListener('input', () => {
      this.seedInputVal = input.value.toUpperCase();
    });

    card.querySelector<HTMLButtonElement>('#hc-seed-rand')!.addEventListener('click', () => {
      this.seedInputVal = generateRandomSeedString();
      input.value = this.seedInputVal;
    });

    card.querySelector<HTMLButtonElement>('#hc-new-world')!.addEventListener('click', () => {
      this.scene.startNewWorld(input.value.trim() || this.seedInputVal);
    });

    card.querySelector<HTMLButtonElement>('#hc-continue')?.addEventListener('click', () => {
      if (this.existingSave) {
        this.scene.loadWorld(this.existingSave);
      }
    });
  }

  private renderPlayingShell(): void {
    this.root.innerHTML = '';

    const topbar = document.createElement('div');
    topbar.className = 'hc-topbar';
    topbar.innerHTML = `
      <div class="hc-bar-group" id="hc-res-bar"></div>
      <div class="hc-bar-group" id="hc-info-bar">
        <button id="hc-dev-badge" class="hc-dev-badge" type="button" style="display:none;" title="Developer Mode active — tap to manage">Dev ∞</button>
        <span class="hc-meta-text hc-tabular" id="hc-credits" style="display:none;color:#f2c977;font-weight:700;"></span>
        <span class="hc-divider-v" id="hc-credits-div" style="display:none;"></span>
        <span class="hc-meta-text hc-tabular" id="hc-tonic" style="display:none;color:#eb788d;font-weight:700;"></span>
        <span class="hc-divider-v" id="hc-tonic-div" style="display:none;"></span>
        <span class="hc-meta-text hc-tabular" id="hc-power" style="display:none;font-weight:700;"></span>
        <span class="hc-divider-v" id="hc-power-div" style="display:none;"></span>
        <span class="hc-meta-text hc-hide-mobile"><span class="hc-meta-strong" id="hc-biome">Meadow</span></span>
        <span class="hc-divider-v hc-hide-mobile"></span>
        <span class="hc-meta-text" id="hc-weather">Clear</span>
        <span class="hc-divider-v"></span>
        <span class="hc-meta-text hc-tabular" id="hc-clock">Day 1</span>
        <button id="hc-rover-btn" class="hc-btn hc-btn-sm" type="button" style="display:none;min-height:30px;padding:4px 9px;" title="Toggle Trail Rover (V)">Rover</button>
        <button id="hc-center-btn" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:4px 8px;" title="Center on explorer (Space)">Center</button>
        <button id="hc-mute-btn" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:4px 9px;">SFX On</button>
      </div>
    `;
    this.root.appendChild(topbar);

    topbar.querySelector('#hc-dev-badge')!.addEventListener('click', () => {
      this.openModal('menu');
    });

    topbar.querySelector('#hc-rover-btn')!.addEventListener('click', () => {
      this.scene.toggleVehicle();
    });

    topbar.querySelector('#hc-center-btn')!.addEventListener('click', () => {
      this.scene.centerCamera();
    });

    topbar.querySelector('#hc-mute-btn')!.addEventListener('click', () => {
      const muted = this.scene.toggleMute();
      const btn = topbar.querySelector('#hc-mute-btn')!;
      btn.textContent = muted ? 'Muted' : 'SFX On';
    });

    const left = document.createElement('div');
    left.className = 'hc-left-panel';
    left.innerHTML = `
      <h2 class="hc-panel-heading" id="hc-obj-heading">First Steps</h2>
      <div id="hc-objectives"></div>
    `;
    this.root.appendChild(left);

    const mmBox = document.createElement('div');
    mmBox.className = 'hc-minimap-box';
    mmBox.title = 'Open World Map';
    const mmCanvas = document.createElement('canvas');
    mmCanvas.width = 128;
    mmCanvas.height = 128;
    mmBox.appendChild(mmCanvas);
    mmBox.addEventListener('click', () => this.openModal('map'));
    this.root.appendChild(mmBox);
    this.minimapCanvas = mmCanvas;

    const ctxWrap = document.createElement('div');
    ctxWrap.id = 'hc-context-slot';
    this.root.appendChild(ctxWrap);

    const buildBarWrap = document.createElement('div');
    buildBarWrap.id = 'hc-build-bar-slot';
    this.root.appendChild(buildBarWrap);

    const bottom = document.createElement('div');
    bottom.className = 'hc-bottom-bar';
    bottom.innerHTML = `
      <div class="hc-toolbar">
        <button class="hc-tool-btn" data-action="inventory" type="button">
          <span>Pack</span>
          <span class="hc-meta-text hc-tabular" id="hc-pack-count" style="font-size:10px;">0/20</span>
        </button>
        <button class="hc-tool-btn" data-action="craft" type="button">Craft</button>
        <button class="hc-tool-btn" data-action="build" type="button">Build</button>
        <button class="hc-tool-btn" data-action="map" type="button">Map</button>
        <button class="hc-tool-btn" data-action="menu" type="button">Menu</button>
      </div>
    `;
    this.root.appendChild(bottom);

    bottom.querySelectorAll<HTMLButtonElement>('.hc-tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'inventory') this.toggleModal('inventory');
        else if (action === 'craft') this.toggleModal('craft');
        else if (action === 'build') this.toggleModal('build');
        else if (action === 'map') this.toggleModal('map');
        else if (action === 'menu') this.toggleModal('menu');
      });
    });

    const modalSlot = document.createElement('div');
    modalSlot.id = 'hc-modal-slot';
    this.root.appendChild(modalSlot);

    const lookupSlot = document.createElement('div');
    lookupSlot.id = 'hc-lookup-slot';
    this.root.appendChild(lookupSlot);

    // Delegated click handler so any ingredient or item chip opens the recipe inspector
    const handleInspectClick = (e: Event) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-inspect-item]');
      if (!target) return;
      const itemId = target.dataset.inspectItem as ResourceId | undefined;
      if (!itemId || !RESOURCES[itemId]) return;
      e.stopPropagation();
      this.openItemLookup(itemId);
    };
    modalSlot.addEventListener('click', handleInspectClick);
    lookupSlot.addEventListener('click', handleInspectClick);
  }

  private updatePlayingData(snap: HudSnapshot): void {
    const icons = this.scene.getIconUrls();

    const resKey = `${snap.wood},${snap.stone},${snap.berries},${snap.copper}`;
    const resBar = this.root.querySelector('#hc-res-bar');
    if (resBar && resKey !== this.lastResKey) {
      this.lastResKey = resKey;
      const items: Array<[ResourceId, string, number]> = [
        ['wood', 'Wood', snap.wood],
        ['stone', 'Stone', snap.stone],
        ['berries', 'Berries', snap.berries],
        ['copper', 'Copper', snap.copper],
      ];
      resBar.innerHTML = items
        .map(
          ([id, label, val]) => `
          <span class="hc-res-readout hc-tabular" title="${label}">
            <img class="hc-pixel-icon" src="${icons[id]}" width="16" height="16" alt="${label}" />
            <span>${val}</span>
          </span>`
        )
        .join('');
    }

    const devBadge = this.root.querySelector<HTMLElement>('#hc-dev-badge');
    if (devBadge) {
      devBadge.style.display = snap.devMode ? '' : 'none';
    }

    const creditsEl = this.root.querySelector<HTMLElement>('#hc-credits');
    const creditsDiv = this.root.querySelector<HTMLElement>('#hc-credits-div');
    if (creditsEl && creditsDiv) {
      const hasTrade = snap.credits > 0 || snap.buildings.some((b) => b.kind === 'trading_post');
      if (hasTrade) {
        creditsEl.style.display = '';
        creditsDiv.style.display = '';
        creditsEl.textContent = `${snap.credits} Cr`;
      } else {
        creditsEl.style.display = 'none';
        creditsDiv.style.display = 'none';
      }
    }

    const tonicEl = this.root.querySelector<HTMLElement>('#hc-tonic');
    const tonicDiv = this.root.querySelector<HTMLElement>('#hc-tonic-div');
    if (tonicEl && tonicDiv) {
      if (snap.tonicRemainingSec > 0) {
        tonicEl.style.display = '';
        tonicDiv.style.display = '';
        tonicEl.textContent = `Tonic ${Math.ceil(snap.tonicRemainingSec)}s`;
      } else {
        tonicEl.style.display = 'none';
        tonicDiv.style.display = 'none';
      }
    }

    const powerEl = this.root.querySelector<HTMLElement>('#hc-power');
    const powerDiv = this.root.querySelector<HTMLElement>('#hc-power-div');
    if (powerEl && powerDiv) {
      if (snap.power.hasGrid) {
        const { producedKw, consumedKw, batteryCapacityKwh, storedEnergyKwh, batteryDischarging } = snap.power;
        powerEl.style.display = '';
        powerDiv.style.display = '';
        const battText =
          batteryCapacityKwh > 0
            ? ` · ${Math.round((storedEnergyKwh / batteryCapacityKwh) * 100)}%`
            : '';
        powerEl.textContent = `Grid ${producedKw}/${consumedKw} kW${battText}`;
        powerEl.style.color =
          producedKw >= consumedKw
            ? '#9be0ad'
            : batteryDischarging
              ? '#79d0f2'
              : producedKw > 0
                ? 'var(--hc-amber-bright)'
                : '#e8968b';
      } else {
        powerEl.style.display = 'none';
        powerDiv.style.display = 'none';
      }
    }

    const biomeEl = this.root.querySelector('#hc-biome');
    if (biomeEl) biomeEl.textContent = snap.biomeName;
    const weatherEl = this.root.querySelector('#hc-weather');
    if (weatherEl) {
      weatherEl.textContent = snap.weatherLabel;
      weatherEl.setAttribute(
        'style',
        snap.weather === 'rain'
          ? 'color:#7cb5c9;'
          : snap.weather === 'snow'
            ? 'color:#dce8f0;'
            : snap.weather === 'overcast'
              ? 'color:#aeb5b0;'
              : 'color:var(--hc-amber-bright);'
      );
    }
    const clockEl = this.root.querySelector('#hc-clock');
    if (clockEl) clockEl.textContent = `Day ${snap.dayNumber} · ${snap.timeLabel}`;
    const muteBtn = this.root.querySelector('#hc-mute-btn');
    if (muteBtn) muteBtn.textContent = snap.muted ? 'Muted' : 'SFX On';

    const packEl = this.root.querySelector('#hc-pack-count');
    if (packEl) packEl.textContent = `${snap.usedSlots}/${snap.capacity}`;

    const objHeading = this.root.querySelector('#hc-obj-heading');
    if (objHeading) objHeading.textContent = snap.phaseTitle;
    const objKey = `${snap.phaseTitle}|${snap.objectives.map((o) => `${o.id}:${o.progress}:${o.done ? 1 : 0}`).join(',')}`;
    const objEl = this.root.querySelector('#hc-objectives');
    if (objEl && objKey !== this.lastObjKey) {
      this.lastObjKey = objKey;
      objEl.innerHTML = snap.objectives
        .map(
          (o) => `
          <div class="hc-obj-item ${o.done ? 'hc-obj-done' : ''}">
            <span>${this.escapeHtml(o.label)}</span>
            <span class="hc-meta-text hc-tabular">${this.escapeHtml(o.progress)}</span>
          </div>`
        )
        .join('');
    }

    if (this.minimapCanvas) {
      this.scene.drawMinimap(this.minimapCanvas, false);
    }
    if (this.worldmapCanvas && this.modal === 'map') {
      this.redrawWorldMap();
    }

    this.renderBuildBar(snap);
    this.renderContextCard(snap, icons);

    this.root.querySelectorAll<HTMLButtonElement>('.hc-tool-btn').forEach((btn) => {
      const a = btn.dataset.action;
      const active =
        (a === 'inventory' && this.modal === 'inventory') ||
        (a === 'craft' && this.modal === 'craft') ||
        (a === 'build' && (this.modal === 'build' || snap.buildModeKind !== null)) ||
        (a === 'map' && this.modal === 'map') ||
        (a === 'menu' && this.modal === 'menu');
      btn.classList.toggle('is-active', active);
    });

    const roverBtn = this.root.querySelector<HTMLButtonElement>('#hc-rover-btn');
    if (roverBtn) {
      const hasRover = (snap.tools.vehicleTier ?? 0) > 0;
      roverBtn.style.display = hasRover ? 'inline-flex' : 'none';
      if (hasRover) {
        roverBtn.textContent = snap.ridingVehicle ? 'On Rover' : 'Rover';
        roverBtn.classList.toggle('hc-btn-primary', snap.ridingVehicle);
      }
    }

    if (this.modal === 'inventory') this.renderInventoryBody(snap, icons);
    else if (this.modal === 'craft') this.renderCraftBody(snap, icons);
    else if (this.modal === 'build') this.renderBuildBody(snap, icons);
    else if (this.modal === 'station') this.renderStationBody(snap, icons);
    else if (this.modal === 'crate') this.renderCrateBody(snap, icons);
    else if (this.modal === 'generator') this.renderGeneratorBody(snap, icons);
    else if (this.modal === 'greenhouse') this.renderGreenhouseBody(snap, icons);
    else if (this.modal === 'trade') this.renderTradeBody(snap, icons);
    else if (this.modal === 'sorter') this.renderSorterBody(snap, icons);
    else if (this.modal === 'status') this.renderStatusBody(snap);
    else if (this.modal === 'menu') this.renderMenuDevState(snap);

    if (this.itemHistory.length > 0) {
      this.renderLookupPopover(snap, icons);
    }
  }

  private clampWorldMapView(): void {
    const p = this.scene.getPlayerTile();
    if (p.inCave) {
      const cx = Math.max(CAVE_CENTER_TX - 34, Math.min(CAVE_CENTER_TX + 34, p.tx + this.worldMapOffsetX));
      const cy = Math.max(CAVE_CENTER_TY - 34, Math.min(CAVE_CENTER_TY + 34, p.ty + this.worldMapOffsetY));
      this.worldMapOffsetX = cx - p.tx;
      this.worldMapOffsetY = cy - p.ty;
      return;
    }
    const cx = Math.max(-SURFACE_BOUND, Math.min(SURFACE_BOUND, p.tx + this.worldMapOffsetX));
    const cy = Math.max(-SURFACE_BOUND, Math.min(SURFACE_BOUND, p.ty + this.worldMapOffsetY));
    this.worldMapOffsetX = cx - p.tx;
    this.worldMapOffsetY = cy - p.ty;
  }

  private redrawWorldMap(): void {
    if (!this.worldmapCanvas || this.modal !== 'map') return;
    this.clampWorldMapView();
    this.scene.drawMinimap(this.worldmapCanvas, true, {
      offsetX: this.worldMapOffsetX,
      offsetY: this.worldMapOffsetY,
      radiusTiles: this.worldMapRadius,
    });
    const status = this.root.querySelector<HTMLElement>('#hc-map-status');
    const centerBtn = this.root.querySelector<HTMLButtonElement>('#hc-map-center');
    const ox = Math.round(this.worldMapOffsetX);
    const oy = Math.round(this.worldMapOffsetY);
    if (status) {
      status.textContent =
        ox === 0 && oy === 0
          ? 'Centered on you · Drag or scroll to explore'
          : `Panned (${ox >= 0 ? `+${ox}` : ox}, ${oy >= 0 ? `+${oy}` : oy}) · Drag to scroll`;
    }
    if (centerBtn) {
      centerBtn.disabled = ox === 0 && oy === 0;
    }
  }

  private renderBuildBar(snap: HudSnapshot): void {
    const slot = this.root.querySelector('#hc-build-bar-slot');
    if (!slot) return;
    if (!snap.buildModeKind || this.modal !== 'none') {
      if (this.lastBuildBarKey !== '') {
        this.lastBuildBarKey = '';
        slot.innerHTML = '';
      }
      return;
    }

    const def = BUILDINGS[snap.buildModeKind];
    const key = `${snap.buildModeKind}|${snap.buildModeDir}|${snap.buildPreviewValid ? 1 : 0}|${snap.buildPreviewTile?.tx},${snap.buildPreviewTile?.ty}`;
    if (key === this.lastBuildBarKey) return;
    this.lastBuildBarKey = key;

    const dirText = `${DIR_LABELS[snap.buildModeDir]} ${DIR_ARROWS[snap.buildModeDir]}`;
    const blockedHint =
      snap.buildModeKind === 'water_wheel'
        ? 'Place beside mountain stream'
        : snap.buildModeKind === 'auto_miner'
          ? 'Place beside stone, clay, sand, or ore'
          : snap.buildModeKind === 'auto_harvester'
            ? 'Place beside tree, reed, berry, or herb'
            : 'Blocked — tap open ground';
    const readyHint = def.rotatable
      ? `Ready · Facing ${dirText}`
      : 'Ready — tap Place or click ground';

    slot.innerHTML = `
      <div class="hc-build-bar">
        <div class="hc-build-bar-text">
          <div class="hc-build-bar-title">Placing ${this.escapeHtml(def.name)}</div>
          <div class="hc-build-bar-sub" style="color:${snap.buildPreviewValid ? '#9be0ad' : '#e8968b'};">
            ${snap.buildPreviewValid ? readyHint : blockedHint}
          </div>
        </div>
        <div class="hc-btn-row">
          ${def.rotatable ? `<button id="hc-place-rotate" class="hc-btn hc-btn-sm" type="button" title="Press R to rotate">Rotate ${DIR_ARROWS[snap.buildModeDir]}</button>` : ''}
          <button id="hc-place-confirm" class="hc-btn hc-btn-primary hc-btn-sm" type="button" ${snap.buildPreviewValid ? '' : 'disabled'}>Place</button>
          <button id="hc-place-cancel" class="hc-btn hc-btn-sm" type="button">Cancel</button>
        </div>
      </div>
    `;

    slot.querySelector('#hc-place-rotate')?.addEventListener('click', () => {
      this.scene.rotateBuildDir();
    });
    slot.querySelector('#hc-place-confirm')?.addEventListener('click', () => {
      this.scene.confirmBuildPlacement();
    });
    slot.querySelector('#hc-place-cancel')?.addEventListener('click', () => {
      this.scene.cancelBuildMode();
    });
  }

  private renderContextCard(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const slot = this.root.querySelector('#hc-context-slot');
    if (!slot) return;
    const t = snap.selectedTarget;
    if (!t || this.modal !== 'none' || snap.buildModeKind) {
      if (this.lastContextKey !== '') {
        this.lastContextKey = '';
        slot.innerHTML = '';
      }
      return;
    }

    const isGen = t.kind === 'building' && t.buildingKind === 'generator';
    const woodCount = isGen ? this.countInSnap(snap, 'wood') : 0;
    const charcoalCount = isGen ? this.countInSnap(snap, 'charcoal') : 0;
    const ctxKey = `${t.kind}|${t.id}|${t.subtitle}|${t.dir ?? ''}|${t.charges ?? ''}|${t.regenRemainingSec ?? ''}|${t.isGathering ? 1 : 0}|${t.canGather ? 1 : 0}|${t.readyOutputCount ?? 0}|${woodCount}|${charcoalCount}|${snap.devMode ? 1 : 0}`;
    if (ctxKey === this.lastContextKey) {
      const fill = slot.querySelector<HTMLElement>('.hc-progress-fill');
      if (fill) {
        fill.style.width = `${Math.round(t.gatherProgress * 100)}%`;
      }
      return;
    }
    this.lastContextKey = ctxKey;

    const iconHtml = t.iconResourceId
      ? `<img class="hc-pixel-icon" src="${icons[t.iconResourceId]}" width="28" height="28" alt="" />`
      : '';

    const chargesText =
      t.charges !== undefined && t.maxCharges !== undefined
        ? t.charges > 0
          ? `${t.charges}/${t.maxCharges} left`
          : t.regenRemainingSec !== undefined
            ? `Regrows in ${t.regenRemainingSec}s`
            : 'Depleted'
        : '';

    let actionHtml = '';
    if (t.kind === 'building' && t.buildingKind) {
      const isBeacon = t.buildingKind === 'beacon' || t.buildingKind === 'summit_relay';
      const openLabel =
        t.buildingKind === 'workbench'
          ? 'Open Crafting'
          : t.buildingKind === 'furnace' || t.buildingKind === 'electric_furnace'
            ? 'Open Furnace'
            : t.buildingKind === 'sawmill'
              ? 'Open Sawmill'
              : t.buildingKind === 'assembler'
                ? 'Open Assembler'
                : t.buildingKind === 'storage_crate'
                  ? 'Open Crate'
                  : t.buildingKind === 'silo'
                    ? 'Open Silo'
                    : t.buildingKind === 'greenhouse'
                      ? 'Open Greenhouse'
                      : t.buildingKind === 'trading_post'
                        ? 'Open Trading Post'
                        : t.buildingKind === 'sorter'
                          ? 'Set Filter'
                          : t.buildingKind === 'campfire'
                            ? 'Rest & Save'
                            : '';
      const dirArrow = DIR_ARROWS[t.dir ?? 'right'];
      const canWood = snap.devMode || woodCount > 0;
      const canCharcoal = snap.devMode || charcoalCount > 0;
      const genButtons = isGen
        ? `
        <div class="hc-btn-row" style="margin-bottom:6px;">
          <button id="hc-ctx-fuel-wood" class="hc-btn hc-btn-sm ${canWood ? 'hc-btn-primary' : ''}" type="button" style="flex:1;" ${canWood ? '' : 'disabled'}>+Wood (${snap.devMode ? '∞' : woodCount})</button>
          <button id="hc-ctx-fuel-charcoal" class="hc-btn hc-btn-sm ${canCharcoal ? 'hc-btn-primary' : ''}" type="button" style="flex:1;" ${canCharcoal ? '' : 'disabled'}>+Charcoal (${snap.devMode ? '∞' : charcoalCount})</button>
        </div>`
        : '';
      actionHtml = `
        ${genButtons}
        <div class="hc-btn-row">
          ${t.readyOutputCount && t.readyOutputCount > 0 ? `<button id="hc-ctx-collect" class="hc-btn hc-btn-primary hc-btn-sm" type="button" style="flex:1;">Collect (${t.readyOutputCount})</button>` : ''}
          ${t.rotatable ? `<button id="hc-ctx-rotate" class="hc-btn hc-btn-sm" type="button" style="flex:1;" title="Press R to rotate">Rotate ${dirArrow}</button>` : ''}
          ${isBeacon ? `<button id="hc-ctx-travel" class="hc-btn hc-btn-primary hc-btn-sm" type="button" style="flex:1;">Fast Travel</button>` : ''}
          ${openLabel ? `<button id="hc-ctx-station" class="hc-btn ${t.readyOutputCount ? '' : 'hc-btn-primary'} hc-btn-sm" type="button" style="flex:1;">${openLabel}</button>` : ''}
          <button id="hc-ctx-remove" class="hc-btn hc-btn-danger hc-btn-sm" type="button">Remove</button>
        </div>
      `;
    } else if (t.kind === 'landmark' && (t.landmarkKind === 'cave_entrance' || t.landmarkKind === 'cave_exit')) {
      actionHtml = `<button id="hc-ctx-cave" class="hc-btn hc-btn-primary" type="button" style="width:100%;min-height:38px;">${t.landmarkKind === 'cave_entrance' ? 'Enter Underground Caves' : 'Climb to Surface'}</button>`;
    } else if (t.canGather) {
      actionHtml = `<button id="hc-ctx-gather" class="hc-btn hc-btn-primary" type="button" style="width:100%;min-height:38px;">${t.isGathering ? 'Gathering...' : 'Gather'}</button>`;
    }

    slot.innerHTML = `
      <div class="hc-context-card">
        <div class="hc-context-head">
          ${iconHtml}
          <div style="min-width:0;flex:1;">
            <h3 class="hc-context-title">${this.escapeHtml(t.name)}</h3>
            <div class="hc-context-sub">${this.escapeHtml(t.subtitle)}${chargesText ? ` · ${chargesText}` : ''}</div>
          </div>
          <button id="hc-ctx-close" class="hc-btn hc-btn-sm" type="button" style="min-height:28px;padding:2px 8px;">X</button>
        </div>
        ${t.description ? `<p style="margin:0 0 8px;font-size:12px;line-height:1.45;color:var(--hc-muted);">${this.escapeHtml(t.description)}</p>` : ''}
        ${
          t.isGathering
            ? `<div class="hc-progress-track"><div class="hc-progress-fill" style="width:${Math.round(t.gatherProgress * 100)}%"></div></div>`
            : ''
        }
        ${actionHtml}
      </div>
    `;

    slot.querySelector('#hc-ctx-close')?.addEventListener('click', () => this.scene.cancelCommand());
    slot.querySelector('#hc-ctx-gather')?.addEventListener('click', () => this.scene.gatherSelected());
    slot.querySelector('#hc-ctx-cave')?.addEventListener('click', () => {
      if (t.landmarkKind === 'cave_entrance') {
        this.scene.enterCaveFromLandmark({
          id: t.id,
          kind: 'cave_entrance',
          name: t.name,
          tx: -10,
          ty: -9,
          width: 2,
          height: 2,
          discovered: true,
          description: t.description ?? '',
        });
      } else {
        this.scene.exitCaveToSurface();
      }
    });
    slot.querySelector('#hc-ctx-collect')?.addEventListener('click', () => {
      this.scene.collectProcessingOutputs(t.id);
    });
    slot.querySelector('#hc-ctx-rotate')?.addEventListener('click', () => {
      this.scene.rotateSelectedBuilding();
    });
    slot.querySelector('#hc-ctx-fuel-wood')?.addEventListener('click', () => {
      this.scene.addGeneratorFuel(t.id, 'wood');
    });
    slot.querySelector('#hc-ctx-fuel-charcoal')?.addEventListener('click', () => {
      this.scene.addGeneratorFuel(t.id, 'charcoal');
    });
    slot.querySelector('#hc-ctx-travel')?.addEventListener('click', () => {
      this.scene.fastTravelToBeacon(t.id);
    });
    slot.querySelector('#hc-ctx-station')?.addEventListener('click', () => {
      this.scene.openSelectedStation();
    });
    slot.querySelector('#hc-ctx-remove')?.addEventListener('click', () => {
      this.scene.demolishBuilding(t.id);
    });
  }

  private toggleModal(id: ModalId): void {
    if (this.modal === id) {
      this.openModal('none');
    } else {
      if (id !== 'none') this.scene.cancelBuildMode();
      this.openModal(id);
    }
  }

  private openModal(id: ModalId): void {
    this.modal = id;
    this.lastInventoryKey = '';
    this.lastCraftKey = '';
    this.lastBuildKey = '';
    this.lastStationKey = '';
    this.lastCrateKey = '';
    this.lastGeneratorKey = '';
    this.lastMenuDevKey = '';
    this.lastSorterKey = '';
    this.lastStatusKey = '';
    this.itemHistory = [];
    this.lastLookupKey = '';
    const lookupSlot = this.root.querySelector('#hc-lookup-slot');
    if (lookupSlot) lookupSlot.innerHTML = '';
    this.scene.setPausedInput(id !== 'none');

    const slot = this.root.querySelector('#hc-modal-slot');
    if (!slot) return;

    if (id === 'none') {
      this.worldmapCanvas = null;
      slot.innerHTML = '';
      if (this.latestSnap) this.updatePlayingData(this.latestSnap);
      return;
    }

    const activeB = this.activeStationId
      ? this.latestSnap?.buildings.find((b) => b.id === this.activeStationId)
      : null;

    const title =
      id === 'inventory'
        ? 'Backpack'
        : id === 'craft'
          ? 'Crafting & Tools'
          : id === 'build'
            ? 'Build Structures'
            : id === 'station'
              ? activeB ? BUILDINGS[activeB.kind].name : 'Processing Station'
              : id === 'crate'
                ? activeB?.kind === 'silo' ? 'Supply Silo' : 'Storage Crate'
                : id === 'generator'
                  ? 'Steam Generator'
                  : id === 'greenhouse'
                    ? 'Alpine Greenhouse'
                    : id === 'trade'
                      ? 'Trading Post'
                      : id === 'sorter'
                        ? 'Filter Sorter'
                        : id === 'status'
                          ? 'Outpost Status'
                          : id === 'map'
                            ? 'Wilderness Map'
                            : 'High Country Menu';

    const backdrop = document.createElement('div');
    backdrop.className = 'hc-modal-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.openModal('none');
    });

    const modal = document.createElement('div');
    modal.className = 'hc-modal';
    modal.innerHTML = `
      <div class="hc-modal-head">
        <h2 class="hc-modal-title">${this.escapeHtml(title)}</h2>
        <button id="hc-modal-close" class="hc-btn hc-btn-sm" type="button">Close</button>
      </div>
      <div class="hc-modal-body" id="hc-modal-body"></div>
    `;

    modal.querySelector('#hc-modal-close')!.addEventListener('click', () => this.openModal('none'));
    backdrop.appendChild(modal);
    slot.innerHTML = '';
    slot.appendChild(backdrop);

    const body = modal.querySelector<HTMLElement>('#hc-modal-body')!;
    const snap = this.latestSnap;

    if (id === 'map') {
      this.worldMapOffsetX = 0;
      this.worldMapOffsetY = 0;
      this.worldMapRadius = 48;

      const controls = document.createElement('div');
      controls.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;';
      controls.innerHTML = `
        <span id="hc-map-status" style="font-size:11.5px;color:var(--hc-muted);">Centered on you · Drag or scroll to explore</span>
        <div class="hc-btn-row" style="gap:6px;">
          <button id="hc-map-zoom-in" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:4px 9px;" title="Zoom in">+</button>
          <button id="hc-map-zoom-out" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:4px 9px;" title="Zoom out">−</button>
          <button id="hc-map-center" class="hc-btn hc-btn-sm hc-btn-primary" type="button" style="min-height:30px;padding:4px 10px;" disabled>Center on Me</button>
        </div>
      `;
      body.appendChild(controls);

      const canvas = document.createElement('canvas');
      canvas.className = 'hc-worldmap-canvas';
      canvas.width = 384;
      canvas.height = 384;
      body.appendChild(canvas);
      this.worldmapCanvas = canvas;
      this.redrawWorldMap();

      controls.querySelector('#hc-map-zoom-in')?.addEventListener('click', () => {
        this.worldMapRadius = Math.max(20, this.worldMapRadius - 10);
        this.redrawWorldMap();
      });
      controls.querySelector('#hc-map-zoom-out')?.addEventListener('click', () => {
        this.worldMapRadius = Math.min(110, this.worldMapRadius + 10);
        this.redrawWorldMap();
      });
      controls.querySelector('#hc-map-center')?.addEventListener('click', () => {
        this.worldMapOffsetX = 0;
        this.worldMapOffsetY = 0;
        this.redrawWorldMap();
      });

      let draggingMap = false;
      let lastPtrX = 0;
      let lastPtrY = 0;
      canvas.addEventListener('pointerdown', (e) => {
        draggingMap = true;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        canvas.classList.add('is-dragging');
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!draggingMap) return;
        const rect = canvas.getBoundingClientRect();
        const tilesPerPx = (this.worldMapRadius * 2) / Math.max(rect.width, 1);
        const dx = e.clientX - lastPtrX;
        const dy = e.clientY - lastPtrY;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        this.worldMapOffsetX -= dx * tilesPerPx;
        this.worldMapOffsetY -= dy * tilesPerPx;
        this.redrawWorldMap();
      });
      const stopDrag = (e: PointerEvent) => {
        if (!draggingMap) return;
        draggingMap = false;
        canvas.classList.remove('is-dragging');
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      };
      canvas.addEventListener('pointerup', stopDrag);
      canvas.addEventListener('pointercancel', stopDrag);
      canvas.addEventListener('dblclick', () => {
        this.worldMapOffsetX = 0;
        this.worldMapOffsetY = 0;
        this.redrawWorldMap();
      });
      canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          if (Math.abs(e.deltaX) > 2 && !e.ctrlKey && !e.metaKey) {
            const panScale = Math.max(0.06, this.worldMapRadius / 360);
            this.worldMapOffsetX += e.deltaX * panScale;
            this.worldMapOffsetY += e.deltaY * panScale;
          } else {
            const step = e.deltaY > 0 ? 8 : -8;
            this.worldMapRadius = Math.max(20, Math.min(110, Math.round(this.worldMapRadius + step)));
          }
          this.redrawWorldMap();
        },
        { passive: false }
      );

      const legend = document.createElement('div');
      legend.className = 'hc-legend';
      legend.innerHTML = `
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#567549"></span>Meadow</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#2d4e38"></span>Pine Forest</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#4c7e98"></span>Stream</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#696963"></span>Foothills</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#85c991"></span>Camp</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#a89f8d"></span>Belt</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#7cb5c9"></span>Power</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#7be69c"></span>Battery</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#f2c977"></span>Beacon</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#fff3a1"></span>Summit</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#6bb864"></span>Greenhouse</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#e6b85c"></span>Trading</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#4f4863"></span>Caves</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#d4a359"></span>Landmark</span>
        <span class="hc-legend-item"><span class="hc-swatch" style="background:#f2c977;border-radius:99px;"></span>Explorer</span>
      `;
      body.appendChild(legend);

      if (snap) {
        const beacons = snap.buildings.filter((b) => b.kind === 'beacon' || b.kind === 'summit_relay');
        const ftSection = document.createElement('div');
        ftSection.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid var(--hc-border);';
        ftSection.innerHTML = `
          <div class="hc-panel-heading" style="margin-bottom:8px;">Fast Travel</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button id="hc-ft-camp" class="hc-btn hc-btn-sm" type="button">Starting Valley</button>
            ${beacons
              .map(
                (b, idx) =>
                  `<button class="hc-btn hc-btn-sm hc-btn-primary" data-ft-beacon="${b.id}" type="button">${b.kind === 'summit_relay' ? 'Summit Relay' : `Beacon #${idx + 1}`} (${b.tx}, ${b.ty})</button>`
              )
              .join('')}
          </div>
          ${beacons.length === 0 ? `<div style="margin-top:6px;font-size:11.5px;color:var(--hc-muted);">Build and power a Radio Beacon or Summit Relay to unlock remote fast travel points.</div>` : ''}
        `;
        body.appendChild(ftSection);
        ftSection.querySelector('#hc-ft-camp')?.addEventListener('click', () => {
          this.scene.fastTravelToCamp();
          this.openModal('none');
        });
        ftSection.querySelectorAll<HTMLButtonElement>('[data-ft-beacon]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const ok = this.scene.fastTravelToBeacon(btn.dataset.ftBeacon!);
            if (ok) this.openModal('none');
          });
        });
      }
    } else if (id === 'menu' && snap) {
      const showAutoStats = snap.power.hasGrid || snap.beltDeliveredCount > 0;
      body.innerHTML = `
        <div style="margin-bottom:12px;padding:12px;border-radius:8px;background:rgba(10,16,13,0.6);border:1px solid var(--hc-border);font-size:13px;">
          <div style="color:var(--hc-muted);font-size:11px;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:4px;">World Seed</div>
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;color:var(--hc-amber-bright);">${this.escapeHtml(snap.seed)}</div>
          <div style="margin-top:6px;color:var(--hc-muted);font-size:12px;">
            Day ${snap.dayNumber} · Weather: <strong style="color:var(--hc-text);">${this.escapeHtml(snap.weatherLabel)}</strong> · ${snap.exploredTiles} tiles · ${snap.buildings.length} structures
          </div>
          ${snap.summitActive ? `<div style="margin-top:6px;color:#fff3a1;font-size:12px;font-weight:700;">Summit Relay Online — Backcountry Network Complete</div>` : ''}
          <div style="margin-top:6px;color:var(--hc-muted);font-size:12px;">
            Axe: <strong style="color:var(--hc-text);">${TOOL_NAMES.axe[snap.tools.axeTier]}</strong> ·
            Pick: <strong style="color:var(--hc-text);">${TOOL_NAMES.pick[snap.tools.pickTier]}</strong>
          </div>
          ${
            showAutoStats
              ? `<div style="margin-top:6px;color:var(--hc-muted);font-size:12px;">
                  Power: <strong style="color:${snap.power.producedKw >= snap.power.consumedKw ? '#9be0ad' : 'var(--hc-amber-bright)'};">${snap.power.producedKw}/${snap.power.consumedKw} kW</strong> ·
                  Automated deliveries: <strong style="color:var(--hc-text);">${snap.beltDeliveredCount}</strong>
                </div>`
              : ''
          }
        </div>
        <div id="hc-menu-dev-slot"></div>
        <div style="margin-bottom:12px;padding:10px 12px;border-radius:8px;background:rgba(10,16,13,0.48);border:1px solid var(--hc-border);">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:6px;">
            <span>Audio Volume (SFX &amp; Ambience)</span>
            <strong id="hc-vol-label" class="hc-tabular">${Math.round(snap.volume * 100)}%</strong>
          </div>
          <input id="hc-vol-slider" type="range" min="0" max="100" step="5" value="${Math.round(snap.volume * 100)}" style="width:100%;accent-color:var(--hc-amber-bright);" />
        </div>
        <div style="margin-bottom:12px;font-size:11.5px;line-height:1.5;color:var(--hc-muted);">
          Shortcuts: <strong style="color:var(--hc-text);">WASD/Arrows</strong> pan · <strong style="color:var(--hc-text);">I/C/B/M</strong> menus · <strong style="color:var(--hc-text);">R</strong> rotate · <strong style="color:var(--hc-text);">V</strong> Rover · <strong style="color:var(--hc-text);">Space</strong> center
        </div>
        <div class="hc-btn-stack">
          <button id="hc-menu-resume" class="hc-btn hc-btn-primary" type="button">Resume Exploring</button>
          <div class="hc-btn-row">
            <button id="hc-menu-status" class="hc-btn" type="button" style="flex:1;">Outpost Status (${snap.buildings.length})</button>
            <button id="hc-menu-center" class="hc-btn" type="button" style="flex:1;">Center Camera</button>
          </div>
          <div class="hc-btn-row">
            <button id="hc-menu-save" class="hc-btn" type="button" style="flex:1;">Save Now</button>
            <button id="hc-menu-export" class="hc-btn" type="button" style="flex:1;">Export JSON</button>
            <button id="hc-menu-import" class="hc-btn" type="button" style="flex:1;">Import JSON</button>
          </div>
          <input id="hc-import-file" type="file" accept=".json,application/json" style="display:none;" />
          <button id="hc-menu-title" class="hc-btn" type="button">Title Screen</button>
        </div>
      `;
      this.renderMenuDevState(snap);
      const volSlider = body.querySelector<HTMLInputElement>('#hc-vol-slider')!;
      const volLabel = body.querySelector<HTMLElement>('#hc-vol-label')!;
      volSlider.addEventListener('input', () => {
        const pct = Number(volSlider.value);
        volLabel.textContent = `${pct}%`;
        this.scene.setVolume(pct / 100);
      });
      body.querySelector('#hc-menu-resume')!.addEventListener('click', () => this.openModal('none'));
      body.querySelector('#hc-menu-status')!.addEventListener('click', () => this.openModal('status'));
      body.querySelector('#hc-menu-center')!.addEventListener('click', () => {
        this.scene.centerCamera();
        this.openModal('none');
      });
      body.querySelector('#hc-menu-save')!.addEventListener('click', async () => {
        await this.scene.saveNow(false);
        this.openModal('none');
      });
      body.querySelector('#hc-menu-export')!.addEventListener('click', () => {
        const data = this.scene.exportSaveObject();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `high-country-${data.seed.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('Save exported as JSON');
      });
      const fileInput = body.querySelector<HTMLInputElement>('#hc-import-file')!;
      body.querySelector('#hc-menu-import')!.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          if (!isValidSave(parsed)) {
            this.showToast('Invalid High Country save file');
            return;
          }
          await this.scene.importSaveObject(parsed);
          this.openModal('none');
        } catch {
          this.showToast('Could not read save JSON');
        }
      });
      body.querySelector('#hc-menu-title')!.addEventListener('click', async () => {
        await this.scene.returnToTitle();
        const latestSave = await loadGame();
        this.setExistingSave(latestSave);
      });
    }

    if (this.latestSnap) this.updatePlayingData(this.latestSnap);
  }

  private renderMenuDevState(snap: HudSnapshot): void {
    const slot = this.root.querySelector<HTMLElement>('#hc-menu-dev-slot');
    if (!slot) return;
    const key = snap.devMode ? '1' : '0';
    if (key === this.lastMenuDevKey && slot.querySelector('.hc-dev-card')) return;
    this.lastMenuDevKey = key;

    slot.innerHTML = `
      <div class="hc-dev-card ${snap.devMode ? 'is-on' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="min-width:140px;flex:1;">
            <div style="font-size:12px;font-weight:700;color:${snap.devMode ? 'var(--hc-amber-bright)' : 'var(--hc-text)'};">
              Dev Mode (Unlimited Materials)
            </div>
            <div style="font-size:11px;color:var(--hc-muted);margin-top:2px;">
              ${snap.devMode ? 'Active — craft, build, smelt &amp; fuel freely without Workbench locks.' : 'Locked — enter password to unlock unlimited materials.'}
            </div>
          </div>
          ${
            snap.devMode
              ? `<button id="hc-dev-disable" class="hc-btn hc-btn-sm hc-btn-primary" type="button">Turn Off</button>`
              : `<div style="display:flex;align-items:center;gap:6px;">
                  <input id="hc-dev-pass" class="hc-input" type="password" placeholder="Password" autocomplete="off" style="width:108px;min-height:30px;padding:4px 8px;font-size:12px;" />
                  <button id="hc-dev-unlock" class="hc-btn hc-btn-sm" type="button">Unlock</button>
                </div>`
          }
        </div>
        ${
          snap.devMode
            ? `<div class="hc-btn-row" style="margin-top:10px;">
                <button id="hc-dev-stock" class="hc-btn hc-btn-sm" type="button" style="flex:1;">Add +20 Materials</button>
                <button id="hc-dev-weather" class="hc-btn hc-btn-sm" type="button">Cycle Weather</button>
              </div>`
            : ''
        }
      </div>
    `;

    const passInput = slot.querySelector<HTMLInputElement>('#hc-dev-pass');
    const tryUnlock = () => {
      if (!passInput) return;
      const ok = this.scene.unlockDevMode(passInput.value);
      if (!ok) {
        passInput.value = '';
        passInput.focus();
      }
    };
    slot.querySelector('#hc-dev-unlock')?.addEventListener('click', tryUnlock);
    passInput?.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        tryUnlock();
      }
    });
    slot.querySelector('#hc-dev-disable')?.addEventListener('click', () => {
      this.scene.disableDevMode();
    });
    slot.querySelector('#hc-dev-stock')?.addEventListener('click', () => {
      this.scene.devStockMaterials();
    });
    slot.querySelector('#hc-dev-weather')?.addEventListener('click', () => {
      this.scene.cycleWeather();
    });
  }

  private renderCostChips(costs: ResourceAmount[], snap: HudSnapshot, icons: Record<ResourceId, string>): string {
    return costs
      .map((c) => {
        const have = this.countInSnap(snap, c.id);
        const short = !snap.devMode && have < c.qty;
        const name = RESOURCES[c.id].name;
        const title = snap.devMode
          ? `${name} (unlimited in Dev Mode) — tap to inspect`
          : `${name} — tap to see how to craft or gather`;
        return `
          <button type="button" class="hc-chip hc-tabular ${snap.devMode ? 'is-dev' : short ? 'is-short' : ''}" data-inspect-item="${c.id}" title="${this.escapeAttr(title)}">
            <img class="hc-pixel-icon" src="${icons[c.id]}" width="14" height="14" alt="" />
            ${snap.devMode ? `∞/${c.qty}` : `${have}/${c.qty}`}
          </button>
        `;
      })
      .join('');
  }

  private countInSnap(snap: HudSnapshot, id: ResourceId): number {
    let total = 0;
    for (let i = 0; i < snap.inventory.length; i++) {
      if (snap.inventory[i].resourceId === id) total += snap.inventory[i].quantity;
    }
    return total;
  }

  private renderCraftBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const invSig = snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',');
    const key = `${this.craftTab}|${snap.hasWorkbench ? 1 : 0}|${snap.devMode ? 1 : 0}|${snap.tools.axeTier},${snap.tools.pickTier},${snap.tools.packTier}|${invSig}`;
    if (key === this.lastCraftKey && body.querySelector('.hc-tabs')) return;
    this.lastCraftKey = key;

    const list = RECIPES.filter((r) => {
      if (r.station !== 'hand' && r.station !== 'workbench') return false;
      if (this.craftTab === 'materials') return r.category === 'material';
      return r.category === 'tool' || r.category === 'upgrade';
    });

    const cards = list
      .map((r) => {
        const needsWb = r.station === 'workbench' && !snap.hasWorkbench && !snap.devMode;
        const canAfford = this.scene.canAfford(r.inputs);
        let owned = false;
        let needsPrev = false;
        if (r.toolEffect) {
          const cur =
            r.toolEffect.slot === 'axe'
              ? snap.tools.axeTier
              : r.toolEffect.slot === 'pick'
                ? snap.tools.pickTier
                : r.toolEffect.slot === 'pack'
                  ? snap.tools.packTier
                  : snap.tools.vehicleTier ?? 0;
          owned = cur >= r.toolEffect.tier;
          needsPrev = r.toolEffect.tier > cur + 1;
        }
        const disabled = needsWb || !canAfford || owned || needsPrev;
        const btnLabel = owned ? 'Equipped' : needsWb ? 'Workbench' : needsPrev ? 'Prior Tier' : 'Craft';

        return `
          <div class="hc-card ${needsWb || owned ? 'is-locked' : ''}">
            <div class="hc-card-top">
              <button type="button" class="hc-btn-icon-title" data-inspect-item="${r.iconResourceId}" title="Tap to inspect item">
                <img class="hc-pixel-icon" src="${icons[r.iconResourceId]}" width="28" height="28" alt="" />
              </button>
              <div class="hc-card-info">
                <div class="hc-card-title">
                  <button type="button" class="hc-btn-icon-title" data-inspect-item="${r.iconResourceId}" title="Tap to inspect item">
                    <span class="hc-lookup-link">${this.escapeHtml(r.name)}</span>
                  </button>
                  ${owned ? `<span class="hc-tag hc-tag-ok">Owned</span>` : needsWb ? `<span class="hc-tag hc-tag-amber">Needs Workbench</span>` : r.station === 'workbench' ? `<span class="hc-tag">Workbench</span>` : ''}
                </div>
                <div class="hc-card-desc">${this.escapeHtml(r.description)}</div>
              </div>
            </div>
            <div class="hc-cost-row">
              <div class="hc-chips">${this.renderCostChips(r.inputs, snap, icons)}</div>
              <button class="hc-btn hc-btn-sm ${disabled ? '' : 'hc-btn-primary'}" data-craft-id="${r.id}" type="button" ${disabled ? 'disabled' : ''}>${btnLabel}</button>
            </div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="hc-gear-strip">
        <span>Axe: <strong>${this.escapeHtml(TOOL_NAMES.axe[snap.tools.axeTier])}</strong></span>
        <span>·</span>
        <span>Pick: <strong>${this.escapeHtml(TOOL_NAMES.pick[snap.tools.pickTier])}</strong></span>
        <span>·</span>
        <span>Pack: <strong>${snap.capacity} slots</strong></span>
        ${snap.hasWorkbench ? `<span class="hc-tag hc-tag-ok" style="margin-left:auto;">Workbench Ready</span>` : ''}
      </div>
      <div class="hc-tabs">
        <button class="hc-tab-btn ${this.craftTab === 'materials' ? 'is-active' : ''}" data-craft-tab="materials" type="button">Materials</button>
        <button class="hc-tab-btn ${this.craftTab === 'gear' ? 'is-active' : ''}" data-craft-tab="gear" type="button">Tools &amp; Pack</button>
      </div>
      <div class="hc-list">${cards}</div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-craft-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.craftTab = btn.dataset.craftTab as CraftTab;
        if (this.latestSnap) this.renderCraftBody(this.latestSnap, icons);
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-craft-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.craftId!;
        this.scene.craftRecipe(id);
      });
    });
  }

  private renderBuildBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const invSig = snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',');
    const key = `${this.buildTab}|${snap.hasWorkbench ? 1 : 0}|${snap.devMode ? 1 : 0}|${snap.power.producedKw},${snap.power.consumedKw}|${invSig}`;
    if (key === this.lastBuildKey && body.querySelector('.hc-tabs')) return;
    this.lastBuildKey = key;

    const list = BUILDING_ORDER.filter((kind) => BUILDINGS[kind].group === this.buildTab);

    const cards = list
      .map((kind) => {
        const def = BUILDINGS[kind];
        const needsWb = Boolean(def.requiresWorkbench) && !snap.hasWorkbench && !snap.devMode;
        const canAfford = this.scene.canAfford(def.costs);
        const disabled = needsWb || !canAfford;

        return `
          <div class="hc-card ${needsWb ? 'is-locked' : ''}">
            <div class="hc-card-top">
              <div class="hc-card-info">
                <div class="hc-card-title">
                  ${this.escapeHtml(def.name)}
                  <span class="hc-tag">${def.width}×${def.height}</span>
                  ${def.powerProduceKw ? `<span class="hc-tag hc-tag-ok">+${def.powerProduceKw} kW</span>` : ''}
                  ${def.powerStorageKwh ? `<span class="hc-tag hc-tag-ok">+${def.powerStorageKwh} kWh</span>` : ''}
                  ${kind === 'wind_turbine' ? `<span class="hc-tag hc-tag-water">+22 kW Ridge</span>` : ''}
                  ${kind === 'quarry' ? `<span class="hc-tag hc-tag-water">Bedrock Drill</span>` : ''}
                  ${kind === 'summit_relay' ? `<span class="hc-tag hc-tag-amber">20-tile Signal</span>` : ''}
                  ${kind === 'drone_pad' ? `<span class="hc-tag hc-tag-water">14-tile Range</span>` : ''}
                  ${kind === 'greenhouse' ? `<span class="hc-tag hc-tag-ok">All-Weather</span>` : ''}
                  ${def.powerConsumeKw ? `<span class="hc-tag hc-tag-amber">-${def.powerConsumeKw} kW</span>` : ''}
                  ${def.requiresWaterAdjacent ? `<span class="hc-tag hc-tag-water">Water edge</span>` : ''}
                  ${def.rotatable ? `<span class="hc-tag">Rotatable</span>` : ''}
                  ${needsWb ? `<span class="hc-tag hc-tag-danger">Needs Workbench</span>` : ''}
                </div>
                <div class="hc-card-desc">${this.escapeHtml(def.description)}</div>
              </div>
            </div>
            <div class="hc-cost-row">
              <div class="hc-chips">${this.renderCostChips(def.costs, snap, icons)}</div>
              <button class="hc-btn hc-btn-sm ${disabled ? '' : 'hc-btn-primary'}" data-build-kind="${kind}" type="button" ${disabled ? 'disabled' : ''}>
                ${needsWb ? 'Locked' : 'Place'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const gridStrip = snap.power.hasGrid
      ? `<div class="hc-gear-strip">
          <span>Power Grid: <strong style="color:${snap.power.producedKw >= snap.power.consumedKw ? '#9be0ad' : snap.power.batteryDischarging ? '#79d0f2' : 'var(--hc-amber-bright)'};">${snap.power.producedKw}/${snap.power.consumedKw} kW</strong></span>
          <span>·</span>
          <span>Eff: <strong>${Math.round(snap.power.efficiency * 100)}%</strong></span>
          ${snap.power.batteryCapacityKwh > 0 ? `<span>·</span><span>Battery: <strong>${Math.round((snap.power.storedEnergyKwh / snap.power.batteryCapacityKwh) * 100)}%</strong></span>` : ''}
          ${snap.beltDeliveredCount > 0 ? `<span class="hc-tabular" style="margin-left:auto;">${snap.beltDeliveredCount} delivered</span>` : ''}
        </div>`
      : '';

    body.innerHTML = `
      ${gridStrip}
      <div class="hc-tabs">
        <button class="hc-tab-btn ${this.buildTab === 'camp' ? 'is-active' : ''}" data-build-tab="camp" type="button">Camp</button>
        <button class="hc-tab-btn ${this.buildTab === 'automation' ? 'is-active' : ''}" data-build-tab="automation" type="button">Automation</button>
        <button class="hc-tab-btn ${this.buildTab === 'power' ? 'is-active' : ''}" data-build-tab="power" type="button">Power</button>
      </div>
      <div class="hc-list">${cards}</div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-build-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.buildTab = btn.dataset.buildTab as BuildTab;
        this.lastBuildKey = '';
        if (this.latestSnap) this.renderBuildBody(this.latestSnap, icons);
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-build-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.buildKind as BuildingKind;
        this.openModal('none');
        this.scene.startBuildMode(kind);
      });
    });
  }

  private renderStationBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body || !this.activeStationId) return;
    const b = snap.buildings.find((x) => x.id === this.activeStationId);
    if (!b) {
      this.openModal('none');
      return;
    }
    const def = BUILDINGS[b.kind];
    const isElectric = b.kind === 'electric_furnace';
    const isAssembler = b.kind === 'assembler';
    const needsPower = (isElectric || isAssembler) && snap.power.efficiency <= 0;
    const proc = b.processing;
    const activeRecipe = proc ? getRecipeById(proc.recipeId) : null;
    const readyKey = proc?.readyOutputs.map((o) => `${o.id}:${o.qty}`).join(',') ?? '';
    const invSig = snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',');
    const key = `${b.id}|${snap.devMode ? 1 : 0}|${snap.power.efficiency > 0 ? 1 : 0}|${proc?.recipeId ?? ''}|${proc?.queued ?? 0}|${readyKey}|${invSig}`;

    if (key === this.lastStationKey && body.querySelector('.hc-list')) {
      const fill = body.querySelector<HTMLElement>('.hc-progress-fill');
      if (fill && proc && proc.queued > 0) {
        fill.style.width = `${Math.round((proc.elapsed / proc.duration) * 100)}%`;
      }
      return;
    }
    this.lastStationKey = key;

    const readyTotal = proc?.readyOutputs.reduce((acc, o) => acc + o.qty, 0) ?? 0;
    const recipes = isAssembler
      ? RECIPES.filter((r) => r.category === 'material' && (r.station === 'hand' || r.station === 'workbench'))
      : RECIPES.filter((r) => r.station === (def.station === 'sawmill' ? 'sawmill' : 'furnace'));

    const statusHtml = `
      <div class="hc-station-banner">
        ${
          needsPower
            ? `<div style="margin-bottom:6px;font-size:12px;font-weight:700;color:#e8968b;">No Power — paused until grid produces energy.</div>`
            : ''
        }
        ${
          proc && proc.queued > 0 && activeRecipe
            ? `
          <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
            <span>Processing: ${this.escapeHtml(activeRecipe.name)}${isElectric ? ' (2× speed)' : ''}</span>
            <span class="hc-tabular" style="color:var(--hc-amber-bright);">${proc.queued} left</span>
          </div>
          <div class="hc-progress-track"><div class="hc-progress-fill" style="width:${Math.round((proc.elapsed / proc.duration) * 100)}%"></div></div>`
            : `<div style="font-size:12px;color:var(--hc-muted);">Idle — choose a recipe below to load this ${this.escapeHtml(def.name.toLowerCase())}${isElectric ? ' (runs at 2× speed on grid power)' : ''}.</div>`
        }
        ${
          readyTotal > 0 && proc
            ? `
          <div class="hc-cost-row" style="margin-top:8px;">
            <div class="hc-chips">
              ${proc.readyOutputs
                .map(
                  (o) => `<button type="button" class="hc-chip hc-tabular" data-inspect-item="${o.id}" title="Tap to inspect"><img class="hc-pixel-icon" src="${icons[o.id]}" width="14" height="14" alt="" />${o.qty} ${this.escapeHtml(RESOURCES[o.id].name)}</button>`
                )
                .join('')}
            </div>
            <button id="hc-station-collect" class="hc-btn hc-btn-primary hc-btn-sm" type="button">Collect All</button>
          </div>`
            : ''
        }
      </div>
    `;

    const listHtml = recipes
      .map((r) => {
        const canAfford = this.scene.canAfford(r.inputs);
        const busyOther = Boolean(proc && proc.queued > 0 && proc.recipeId !== r.id);
        const disabled = !canAfford || busyOther;
        const outLabel = r.outputs.map((o) => `${o.qty}× ${RESOURCES[o.id].name}`).join(', ');
        const baseSec = r.craftSec ?? 4.5;
        const timeTag = isElectric ? `${(baseSec / 2).toFixed(1)}s` : `${baseSec}s`;
        return `
          <div class="hc-card ${busyOther ? 'is-locked' : ''}">
            <div class="hc-card-top">
              <button type="button" class="hc-btn-icon-title" data-inspect-item="${r.iconResourceId}" title="Tap to inspect">
                <img class="hc-pixel-icon" src="${icons[r.iconResourceId]}" width="28" height="28" alt="" />
              </button>
              <div class="hc-card-info">
                <div class="hc-card-title">${this.escapeHtml(r.name)} <span class="hc-tag">${timeTag}</span></div>
                <div class="hc-card-desc">Yields ${this.escapeHtml(outLabel)}</div>
              </div>
            </div>
            <div class="hc-cost-row">
              <div class="hc-chips">${this.renderCostChips(r.inputs, snap, icons)}</div>
              <div class="hc-btn-row">
                <button class="hc-btn hc-btn-sm ${disabled ? '' : 'hc-btn-primary'}" data-queue-id="${r.id}" data-queue-qty="1" type="button" ${disabled ? 'disabled' : ''}>+1</button>
                <button class="hc-btn hc-btn-sm" data-queue-id="${r.id}" data-queue-qty="5" type="button" ${disabled ? 'disabled' : ''}>+5</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `${statusHtml}<div class="hc-list">${listHtml}</div>`;

    body.querySelector('#hc-station-collect')?.addEventListener('click', () => {
      this.scene.collectProcessingOutputs(b.id);
    });
    body.querySelectorAll<HTMLButtonElement>('[data-queue-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.queueProcessing(b.id, btn.dataset.queueId!, Number(btn.dataset.queueQty));
      });
    });
  }

  private renderCrateBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body || !this.activeStationId) return;
    const b = snap.buildings.find((x) => x.id === this.activeStationId);
    if (!b) {
      this.openModal('none');
      return;
    }
    const crateSlots = b.storage ?? [];
    const maxSlots = BUILDINGS[b.kind].storageSlots ?? 16;
    const key = `${b.id}|${crateSlots.map((s) => `${s.resourceId}:${s.quantity}`).join(',')}|${snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',')}`;
    if (key === this.lastCrateKey && body.querySelector('.hc-crate-section')) return;
    this.lastCrateKey = key;

    // Group totals for clean transfer rows
    const groupTotals = (slots: typeof crateSlots) => {
      const m = new Map<ResourceId, number>();
      slots.forEach((s) => m.set(s.resourceId, (m.get(s.resourceId) || 0) + s.quantity));
      return Array.from(m.entries());
    };

    const crateItems = groupTotals(crateSlots);
    const packItems = groupTotals(snap.inventory);

    body.innerHTML = `
      <div class="hc-crate-section">
        <div class="hc-panel-heading">Stored in ${b.kind === 'silo' ? 'Silo' : 'Crate'} (${crateSlots.length}/${maxSlots} slots)</div>
        ${
          crateItems.length === 0
            ? `<div style="font-size:12px;color:var(--hc-muted);padding:6px 0;">Empty — deposit items from your backpack below.</div>`
            : crateItems
                .map(
                  ([id, qty]) => `
            <div class="hc-crate-row">
              <div class="hc-crate-item">
                <img class="hc-pixel-icon" src="${icons[id]}" width="20" height="20" alt="" />
                <span>${this.escapeHtml(RESOURCES[id].name)}</span>
                <span class="hc-meta-text hc-tabular">×${qty}</span>
              </div>
              <div class="hc-btn-row">
                <button class="hc-btn hc-btn-sm" data-crate-out="${id}" data-qty="1" type="button">Take 1</button>
                <button class="hc-btn hc-btn-primary hc-btn-sm" data-crate-out="${id}" data-qty="${qty}" type="button">All</button>
              </div>
            </div>`
                )
                .join('')
        }
      </div>
      <div class="hc-crate-section">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div class="hc-panel-heading" style="margin:0;">Your Backpack (${snap.usedSlots}/${snap.capacity} slots)</div>
          ${crateItems.length > 0 && packItems.length > 0 ? `<button id="hc-crate-deposit-match" class="hc-btn hc-btn-sm" type="button" style="min-height:26px;padding:2px 8px;">Deposit Matching</button>` : ''}
        </div>
        ${
          packItems.length === 0
            ? `<div style="font-size:12px;color:var(--hc-muted);padding:6px 0;">Your backpack is empty.</div>`
            : packItems
                .map(
                  ([id, qty]) => `
            <div class="hc-crate-row">
              <div class="hc-crate-item">
                <img class="hc-pixel-icon" src="${icons[id]}" width="20" height="20" alt="" />
                <span>${this.escapeHtml(RESOURCES[id].name)}</span>
                <span class="hc-meta-text hc-tabular">×${qty}</span>
              </div>
              <div class="hc-btn-row">
                <button class="hc-btn hc-btn-sm" data-crate-in="${id}" data-qty="1" type="button">Store 1</button>
                <button class="hc-btn hc-btn-sm" data-crate-in="${id}" data-qty="${qty}" type="button">All</button>
              </div>
            </div>`
                )
                .join('')
        }
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-crate-out]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.withdrawFromCrate(b.id, btn.dataset.crateOut as ResourceId, Number(btn.dataset.qty));
      });
    });
    body.querySelector('#hc-crate-deposit-match')?.addEventListener('click', () => {
      this.scene.depositMatchingToCrate(b.id);
    });
    body.querySelectorAll<HTMLButtonElement>('[data-crate-in]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.depositToCrate(b.id, btn.dataset.crateIn as ResourceId, Number(btn.dataset.qty));
      });
    });
  }

  private renderGeneratorBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body || !this.activeStationId) return;
    const b = snap.buildings.find((x) => x.id === this.activeStationId);
    if (!b || b.kind !== 'generator') {
      this.openModal('none');
      return;
    }

    const fuelSec = Math.ceil(b.fuelSec ?? 0);
    const woodCount = this.countInSnap(snap, 'wood');
    const charcoalCount = this.countInSnap(snap, 'charcoal');
    const key = `${b.id}|${snap.devMode ? 1 : 0}|${fuelSec > 0 ? 1 : 0}|${woodCount}|${charcoalCount}|${snap.power.producedKw},${snap.power.consumedKw}`;
    if (key === this.lastGeneratorKey && body.querySelector('.hc-list')) {
      const secEl = body.querySelector<HTMLElement>('#hc-gen-fuel-sec');
      if (secEl) secEl.textContent = fuelSec > 0 ? `${fuelSec}s remaining` : 'Empty';
      const fill = body.querySelector<HTMLElement>('.hc-progress-fill');
      if (fill) fill.style.width = `${Math.min(100, Math.round((fuelSec / 180) * 100))}%`;
      return;
    }
    this.lastGeneratorKey = key;

    const canCharcoal = snap.devMode || charcoalCount > 0;
    const canWood = snap.devMode || woodCount > 0;
    const pct = Math.min(100, Math.round((fuelSec / 180) * 100));
    body.innerHTML = `
      <div class="hc-station-banner">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
          <span>${fuelSec > 0 ? 'Running · +18 kW' : 'Offline — needs fuel'}</span>
          <span class="hc-tabular" id="hc-gen-fuel-sec" style="color:${fuelSec > 0 ? 'var(--hc-amber-bright)' : '#e8968b'};">${fuelSec > 0 ? `${fuelSec}s remaining` : 'Empty'}</span>
        </div>
        <div class="hc-progress-track"><div class="hc-progress-fill" style="width:${pct}%"></div></div>
        <div style="font-size:12px;color:var(--hc-muted);">
          Grid output: <strong style="color:var(--hc-text);">${snap.power.producedKw}/${snap.power.consumedKw} kW</strong> (${Math.round(snap.power.efficiency * 100)}% efficiency)
        </div>
      </div>
      <div class="hc-list">
        <div class="hc-card">
          <div class="hc-card-top">
            <button type="button" class="hc-btn-icon-title" data-inspect-item="charcoal" title="Tap to inspect Charcoal">
              <img class="hc-pixel-icon" src="${icons.charcoal}" width="28" height="28" alt="" />
            </button>
            <div class="hc-card-info">
              <div class="hc-card-title">Charcoal <span class="hc-tag hc-tag-ok">+60s Fuel</span></div>
              <div class="hc-card-desc">High-energy furnace fuel for long steady runs.</div>
            </div>
            <button id="hc-gen-add-charcoal" class="hc-btn hc-btn-sm ${canCharcoal ? 'hc-btn-primary' : ''}" type="button" ${canCharcoal ? '' : 'disabled'}>Load (${snap.devMode ? '∞' : charcoalCount})</button>
          </div>
        </div>
        <div class="hc-card">
          <div class="hc-card-top">
            <button type="button" class="hc-btn-icon-title" data-inspect-item="wood" title="Tap to inspect Wood">
              <img class="hc-pixel-icon" src="${icons.wood}" width="28" height="28" alt="" />
            </button>
            <div class="hc-card-info">
              <div class="hc-card-title">Wood <span class="hc-tag hc-tag-amber">+28s Fuel</span></div>
              <div class="hc-card-desc">Burns pine logs directly when charcoal is low.</div>
            </div>
            <button id="hc-gen-add-wood" class="hc-btn hc-btn-sm ${canWood ? 'hc-btn-primary' : ''}" type="button" ${canWood ? '' : 'disabled'}>Load (${snap.devMode ? '∞' : woodCount})</button>
          </div>
        </div>
      </div>
    `;

    body.querySelector('#hc-gen-add-charcoal')?.addEventListener('click', () => {
      this.scene.addGeneratorFuel(b.id, 'charcoal');
    });
    body.querySelector('#hc-gen-add-wood')?.addEventListener('click', () => {
      this.scene.addGeneratorFuel(b.id, 'wood');
    });
  }

  private renderInventoryBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const invKey = `${this.selectedInvIdx}|${snap.capacity}|${snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',')}`;
    if (invKey === this.lastInventoryKey && body.querySelector('.hc-inv-grid')) return;
    this.lastInventoryKey = invKey;

    const cells: string[] = [];
    for (let i = 0; i < snap.capacity; i++) {
      const slot = snap.inventory[i];
      if (!slot) {
        cells.push(`<div class="hc-inv-slot is-empty"></div>`);
      } else {
        const def = RESOURCES[slot.resourceId];
        cells.push(`
          <button type="button" class="hc-inv-slot ${i === this.selectedInvIdx ? 'is-selected' : ''}" data-slot-idx="${i}" title="${this.escapeAttr(def.name)}">
            <img class="hc-pixel-icon" src="${icons[slot.resourceId]}" width="28" height="28" alt="${this.escapeAttr(def.name)}" />
            <span class="hc-inv-qty hc-tabular">${slot.quantity}</span>
          </button>
        `);
      }
    }

    const active = snap.inventory[this.selectedInvIdx];
    const activeDef = active ? RESOURCES[active.resourceId] : null;

    body.innerHTML = `
      <div class="hc-gear-strip">
        <span>Axe: <strong>${this.escapeHtml(TOOL_NAMES.axe[snap.tools.axeTier])}</strong></span>
        <span>·</span>
        <span>Pick: <strong>${this.escapeHtml(TOOL_NAMES.pick[snap.tools.pickTier])}</strong></span>
        <span class="hc-tabular" style="margin-left:auto;">${snap.usedSlots}/${snap.capacity}</span>
      </div>
      <div class="hc-inv-grid">${cells.join('')}</div>
      <div class="hc-inv-detail">
        ${
          active && activeDef
            ? `
          <div style="display:flex;align-items:center;gap:10px;width:100%;">
            <button type="button" class="hc-btn-icon-title" data-inspect-item="${active.resourceId}" style="flex:1;min-width:0;" title="Tap to see how to craft or gather">
              <img class="hc-pixel-icon" src="${icons[active.resourceId]}" width="28" height="28" alt="" />
              <div>
                <div class="hc-lookup-link" style="font-weight:700;">${this.escapeHtml(activeDef.name)} <span style="color:var(--hc-muted);font-weight:500;">(${active.quantity}/${activeDef.stackLimit})</span></div>
                <div style="font-size:12px;color:var(--hc-muted);margin-top:2px;">${this.escapeHtml(activeDef.description)}</div>
              </div>
            </button>
            ${
              active.resourceId === 'field_tonic'
                ? `<button id="hc-inv-drink-tonic" class="hc-btn hc-btn-primary hc-btn-sm" type="button" style="flex-shrink:0;">Drink (+40% Speed, 60s)</button>`
                : ''
            }
          </div>`
            : `<span style="color:var(--hc-muted);">Tap a resource in the wilderness to fill your pack.</span>`
        }
      </div>
    `;

    body.querySelector('#hc-inv-drink-tonic')?.addEventListener('click', () => {
      this.scene.drinkFieldTonic();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-slot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedInvIdx = Number(btn.dataset.slotIdx);
        if (this.latestSnap) this.renderInventoryBody(this.latestSnap, icons);
      });
    });
  }

  private openItemLookup(itemId: ResourceId): void {
    if (this.itemHistory[this.itemHistory.length - 1] !== itemId) {
      this.itemHistory.push(itemId);
    }
    this.lastLookupKey = '';
    if (this.latestSnap) {
      this.renderLookupPopover(this.latestSnap, this.scene.getIconUrls());
    }
  }

  private closeItemLookup(): void {
    this.itemHistory = [];
    this.lastLookupKey = '';
    const slot = this.root.querySelector('#hc-lookup-slot');
    if (slot) slot.innerHTML = '';
  }

  private renderLookupPopover(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const slot = this.root.querySelector('#hc-lookup-slot');
    if (!slot) return;
    if (this.itemHistory.length === 0) {
      if (this.lastLookupKey !== '') {
        this.lastLookupKey = '';
        slot.innerHTML = '';
      }
      return;
    }

    const itemId = this.itemHistory[this.itemHistory.length - 1];
    const invSig = snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',');
    const key = `${this.itemHistory.join('>')}|${snap.hasWorkbench ? 1 : 0}|${snap.devMode ? 1 : 0}|${invSig}`;
    if (key === this.lastLookupKey && slot.querySelector('.hc-item-popover')) return;
    this.lastLookupKey = key;

    const def = RESOURCES[itemId];
    const have = this.countInSnap(snap, itemId);
    const recipesForItem = RECIPES.filter((r) => r.outputs.some((o) => o.id === itemId));
    const gatherSources = Object.values(NODE_DEFS).filter(
      (n) => n.resourceId === itemId || n.bonusResource?.id === itemId
    );

    const stationLabel = (station: string, craftSec?: number): string => {
      const base =
        station === 'hand'
          ? 'Hand Craft'
          : station === 'workbench'
            ? 'Workbench'
            : station === 'furnace'
              ? 'Stone Furnace'
              : station === 'sawmill'
                ? 'Sawmill'
                : station;
      return craftSec ? `${base} · ${craftSec}s` : base;
    };

    const craftHtml =
      recipesForItem.length > 0
        ? `
        <div class="hc-lookup-section">
          <div class="hc-panel-heading">How to Craft</div>
          ${recipesForItem
            .map((r) => {
              const outQty = r.outputs.find((o) => o.id === itemId)?.qty ?? 1;
              const isDirect = r.station === 'hand' || r.station === 'workbench';
              const needsWb = r.station === 'workbench' && !snap.hasWorkbench && !snap.devMode;
              const canCraftNow = isDirect && !needsWb && this.scene.canAfford(r.inputs);
              return `
                <div class="hc-card" style="margin-bottom:6px;padding:9px 10px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                    <div style="font-size:12px;font-weight:700;color:var(--hc-text);">
                      ${this.escapeHtml(r.name)}
                      <span class="hc-tag ${needsWb ? 'hc-tag-amber' : 'hc-tag-ok'}">${stationLabel(r.station, r.craftSec)}</span>
                      <span class="hc-tag">×${outQty}</span>
                    </div>
                    ${
                      isDirect
                        ? `<button type="button" class="hc-btn hc-btn-sm ${canCraftNow ? 'hc-btn-primary' : ''}" data-lookup-craft="${r.id}" ${canCraftNow ? '' : 'disabled'} style="min-height:28px;padding:3px 9px;">${needsWb ? 'Needs WB' : 'Craft'}</button>`
                        : ''
                    }
                  </div>
                  <div class="hc-chips" style="margin-top:4px;">
                    ${this.renderCostChips(r.inputs, snap, icons)}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>`
        : '';

    const gatherHtml =
      gatherSources.length > 0
        ? `
        <div class="hc-lookup-section">
          <div class="hc-panel-heading">Where to Gather</div>
          ${gatherSources
            .map((n) => {
              const isBonus = n.resourceId !== itemId && n.bonusResource?.id === itemId;
              const toolHint =
                n.toolGroup === 'axe' ? 'Axe' : n.toolGroup === 'pick' ? 'Pickaxe' : 'By hand';
              return `
                <div class="hc-lookup-row">
                  <div>
                    <div style="font-size:12.5px;font-weight:600;color:var(--hc-text);">${this.escapeHtml(n.name)}</div>
                    <div style="font-size:11px;color:var(--hc-muted);">${this.escapeHtml(n.biomeNote)} · ${toolHint}</div>
                  </div>
                  <span class="hc-tag ${isBonus ? 'hc-tag-amber' : 'hc-tag-ok'}">${isBonus ? `Bonus ${Math.round((n.bonusResource?.chance ?? 0) * 100)}%` : `${n.yieldMin}–${n.yieldMax}`}</span>
                </div>
              `;
            })
            .join('')}
        </div>`
        : '';

    const canGoBack = this.itemHistory.length > 1;
    slot.innerHTML = `
      <div class="hc-item-popover-backdrop" id="hc-lookup-backdrop">
        <div class="hc-item-popover" role="dialog" aria-label="${this.escapeAttr(def.name)}">
          <div class="hc-modal-head" style="padding:12px 14px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              ${canGoBack ? `<button id="hc-lookup-back" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:3px 9px;">← Back</button>` : ''}
              <h3 class="hc-modal-title" style="font-size:15px;">Item Recipe</h3>
            </div>
            <button id="hc-lookup-close" class="hc-btn hc-btn-sm" type="button" style="min-height:30px;padding:3px 9px;">Close</button>
          </div>
          <div class="hc-modal-body" style="padding:14px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <img class="hc-pixel-icon" src="${icons[itemId]}" width="36" height="36" alt="" />
              <div style="min-width:0;flex:1;">
                <div style="font-size:16px;font-weight:700;color:var(--hc-text);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${this.escapeHtml(def.name)}
                  <span class="hc-tag">${this.escapeHtml(def.category)}</span>
                  ${snap.devMode ? `<span class="hc-tag hc-tag-amber">Dev ∞</span>` : ''}
                </div>
                <div style="font-size:12px;color:var(--hc-muted);margin-top:2px;">
                  In pack: <strong style="color:var(--hc-text);">${have}</strong> · ${this.escapeHtml(def.description)}
                </div>
              </div>
            </div>
            ${craftHtml}
            ${gatherHtml}
            ${recipesForItem.length > 0 ? `<div class="hc-lookup-hint">Tap any ingredient above to trace its recipe.</div>` : ''}
          </div>
        </div>
      </div>
    `;

    slot.querySelector('#hc-lookup-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeItemLookup();
    });
    slot.querySelector('#hc-lookup-close')?.addEventListener('click', () => this.closeItemLookup());
    slot.querySelector('#hc-lookup-back')?.addEventListener('click', () => {
      this.itemHistory.pop();
      this.lastLookupKey = '';
      this.renderLookupPopover(snap, icons);
    });
    slot.querySelectorAll<HTMLButtonElement>('[data-lookup-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.craftRecipe(btn.dataset.lookupCraft!);
      });
    });
  }

  private renderGreenhouseBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body || !this.activeStationId) return;
    const b = snap.buildings.find((x) => x.id === this.activeStationId && x.kind === 'greenhouse');
    if (!b) {
      this.openModal('none');
      return;
    }
    const curCropId = b.cropId ?? 'berries';
    const curCrop = GREENHOUSE_CROPS.find((c) => c.id === curCropId) ?? GREENHOUSE_CROPS[0];
    const bufSig = b.buffer?.map((x) => `${x.id}:${x.qty}`).join(',') ?? '';
    const key = `${b.id}|${curCropId}|${snap.power.efficiency > 0 ? 1 : 0}|${bufSig}`;
    if (key === this.lastGreenhouseKey && body.querySelector('.hc-list')) {
      const fill = body.querySelector<HTMLElement>('.hc-progress-fill');
      if (fill) {
        fill.style.width = `${Math.round(((b.extractElapsed ?? 0) / curCrop.growSec) * 100)}%`;
      }
      return;
    }
    this.lastGreenhouseKey = key;

    const readyTotal = b.buffer?.reduce((a, x) => a + x.qty, 0) ?? 0;
    const pct = Math.round(((b.extractElapsed ?? 0) / curCrop.growSec) * 100);

    body.innerHTML = `
      <div class="hc-station-banner">
        ${snap.power.efficiency <= 0 ? `<div style="margin-bottom:6px;font-size:12px;font-weight:700;color:#e8968b;">No Power — paused until grid produces energy.</div>` : ''}
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
          <span>Growing: ${this.escapeHtml(RESOURCES[curCrop.id].name)}</span>
          <span class="hc-tabular" style="color:var(--hc-amber-bright);">×${curCrop.yieldQty} / ${curCrop.growSec}s</span>
        </div>
        <div class="hc-progress-track"><div class="hc-progress-fill" style="width:${pct}%"></div></div>
        ${
          readyTotal > 0 && b.buffer
            ? `<div class="hc-cost-row" style="margin-top:8px;">
                <div class="hc-chips">
                  ${b.buffer.map((o) => `<span class="hc-chip hc-tabular"><img class="hc-pixel-icon" src="${icons[o.id]}" width="14" height="14" alt="" />${o.qty} ${this.escapeHtml(RESOURCES[o.id].name)}</span>`).join('')}
                </div>
                <button id="hc-gh-collect" class="hc-btn hc-btn-primary hc-btn-sm" type="button">Collect All</button>
              </div>`
            : `<div style="font-size:12px;color:var(--hc-muted);">Auto-pushes harvested crops onto belts, crates, silos, or drones.</div>`
        }
      </div>
      <div class="hc-list">
        ${GREENHOUSE_CROPS.map((c) => {
          const active = c.id === curCropId;
          return `
            <div class="hc-card ${active ? 'is-active' : ''}" style="${active ? 'border-color:var(--hc-amber-bright);' : ''}">
              <div class="hc-card-top">
                <button type="button" class="hc-btn-icon-title" data-inspect-item="${c.id}" title="Tap to inspect">
                  <img class="hc-pixel-icon" src="${icons[c.id]}" width="28" height="28" alt="" />
                </button>
                <div class="hc-card-info">
                  <div class="hc-card-title">${this.escapeHtml(RESOURCES[c.id].name)} <span class="hc-tag hc-tag-ok">×${c.yieldQty}</span> <span class="hc-tag">${c.growSec}s</span></div>
                  <div class="hc-card-desc">${this.escapeHtml(c.desc)}</div>
                </div>
                <button class="hc-btn hc-btn-sm ${active ? '' : 'hc-btn-primary'}" data-gh-crop="${c.id}" type="button" ${active ? 'disabled' : ''}>${active ? 'Active' : 'Select'}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelector('#hc-gh-collect')?.addEventListener('click', () => {
      this.scene.collectProcessingOutputs(b.id);
    });
    body.querySelectorAll<HTMLButtonElement>('[data-gh-crop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.setGreenhouseCrop(b.id, btn.dataset.ghCrop as ResourceId);
      });
    });
  }

  private renderTradeBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const invSig = snap.inventory.map((s) => `${s.resourceId}:${s.quantity}`).join(',');
    const ctSig = snap.tradeContracts.map((c) => c.id).join(',');
    const key = `${this.tradeTab}|${snap.credits}|${snap.contractsCompleted}|${snap.devMode ? 1 : 0}|${ctSig}|${invSig}`;
    if (key === this.lastTradeKey && body.querySelector('.hc-tabs')) return;
    this.lastTradeKey = key;

    let contentHtml = '';
    if (this.tradeTab === 'orders') {
      contentHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:12px;color:var(--hc-muted);">Fulfill orders for +55% bonus Credits. Completed: <strong style="color:var(--hc-text);">${snap.contractsCompleted}</strong></span>
          <button id="hc-trade-refresh" class="hc-btn hc-btn-sm" type="button" style="min-height:28px;padding:3px 9px;">Refresh</button>
        </div>
        <div class="hc-list">
          ${snap.tradeContracts.map((ct) => {
            const have = this.countInSnap(snap, ct.resourceId);
            const can = snap.devMode || have >= ct.qty;
            return `
              <div class="hc-card">
                <div class="hc-card-top">
                  <button type="button" class="hc-btn-icon-title" data-inspect-item="${ct.resourceId}" title="Tap to inspect">
                    <img class="hc-pixel-icon" src="${icons[ct.resourceId]}" width="28" height="28" alt="" />
                  </button>
                  <div class="hc-card-info">
                    <div class="hc-card-title">${this.escapeHtml(ct.title)} <span class="hc-tag hc-tag-amber">+${ct.rewardCredits} Cr</span></div>
                    <div class="hc-card-desc">Deliver ${ct.qty}× ${this.escapeHtml(RESOURCES[ct.resourceId].name)} (${snap.devMode ? '∞' : have}/${ct.qty})</div>
                  </div>
                  <button class="hc-btn hc-btn-sm ${can ? 'hc-btn-primary' : ''}" data-trade-contract="${ct.id}" type="button" ${can ? '' : 'disabled'}>Ship</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (this.tradeTab === 'sell') {
      const m = new Map<ResourceId, number>();
      snap.inventory.forEach((s) => m.set(s.resourceId, (m.get(s.resourceId) || 0) + s.quantity));
      const sellable = Array.from(m.entries()).filter(([id]) => (SELL_PRICE_MAP[id] ?? 0) > 0);
      contentHtml = sellable.length === 0
        ? `<div style="font-size:12.5px;color:var(--hc-muted);padding:12px 0;">Your backpack has no surplus goods to sell.</div>`
        : `<div class="hc-list">${sellable.map(([id, qty]) => {
            const unit = SELL_PRICE_MAP[id] ?? 1;
            return `
              <div class="hc-crate-row">
                <div class="hc-crate-item">
                  <img class="hc-pixel-icon" src="${icons[id]}" width="20" height="20" alt="" />
                  <span>${this.escapeHtml(RESOURCES[id].name)}</span>
                  <span class="hc-meta-text hc-tabular">×${qty} · ${unit} Cr ea</span>
                </div>
                <div class="hc-btn-row">
                  <button class="hc-btn hc-btn-sm" data-sell-id="${id}" data-sell-qty="1" type="button">+${unit}</button>
                  <button class="hc-btn hc-btn-primary hc-btn-sm" data-sell-id="${id}" data-sell-qty="${qty}" type="button">All (+${unit * qty})</button>
                </div>
              </div>
            `;
          }).join('')}</div>`;
    } else {
      const buyable = TRADE_MARKET.filter((e) => e.buyPrice && e.buyQty);
      contentHtml = `<div class="hc-list">${buyable.map((e) => {
        const can = snap.devMode || snap.credits >= (e.buyPrice ?? 0);
        return `
          <div class="hc-crate-row">
            <button type="button" class="hc-btn-icon-title hc-crate-item" data-inspect-item="${e.id}" title="Tap to inspect">
              <img class="hc-pixel-icon" src="${icons[e.id]}" width="20" height="20" alt="" />
              <span>${e.buyQty}× ${this.escapeHtml(RESOURCES[e.id].name)}</span>
            </button>
            <button class="hc-btn hc-btn-sm ${can ? 'hc-btn-primary' : ''}" data-buy-id="${e.id}" type="button" ${can ? '' : 'disabled'}>${snap.devMode ? 'Free' : `${e.buyPrice} Cr`}</button>
          </div>
        `;
      }).join('')}</div>`;
    }

    body.innerHTML = `
      <div class="hc-gear-strip">
        <span>Balance: <strong style="color:#f2c977;">${snap.credits} Credits</strong></span>
        <span style="margin-left:auto;color:var(--hc-muted);">Completed: <strong>${snap.contractsCompleted}</strong></span>
      </div>
      <div class="hc-tabs">
        <button class="hc-tab-btn ${this.tradeTab === 'orders' ? 'is-active' : ''}" data-trade-tab="orders" type="button">Orders</button>
        <button class="hc-tab-btn ${this.tradeTab === 'sell' ? 'is-active' : ''}" data-trade-tab="sell" type="button">Sell Goods</button>
        <button class="hc-tab-btn ${this.tradeTab === 'buy' ? 'is-active' : ''}" data-trade-tab="buy" type="button">Supply Drops</button>
      </div>
      ${contentHtml}
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-trade-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tradeTab = btn.dataset.tradeTab as TradeTab;
        this.lastTradeKey = '';
        if (this.latestSnap) this.renderTradeBody(this.latestSnap, icons);
      });
    });
    body.querySelector('#hc-trade-refresh')?.addEventListener('click', () => {
      this.scene.refreshTradeContracts();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-trade-contract]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.fulfillTradeContract(btn.dataset.tradeContract!);
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-sell-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.sellResource(btn.dataset.sellId as ResourceId, Number(btn.dataset.sellQty));
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-buy-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.buyMarketItem(btn.dataset.buyId as ResourceId);
      });
    });
  }

  private renderSorterBody(snap: HudSnapshot, icons: Record<ResourceId, string>): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const b = snap.buildings.find((x) => x.id === this.activeStationId);
    if (!b || b.kind !== 'sorter') {
      body.innerHTML = `<div class="hc-empty-state">Sorter removed.</div>`;
      return;
    }
    const key = `${b.id}:${b.filterResourceId ?? 'any'}:${b.dir ?? 'right'}`;
    if (key === this.lastSorterKey) return;
    this.lastSorterKey = key;

    const candidates: ResourceId[] = [
      'stone', 'iron', 'copper', 'silver', 'quartz', 'crystal', 'gemstone',
      'wood', 'fiber', 'clay', 'sand', 'water', 'berries', 'herbs', 'flowers',
      'iron_ingot', 'copper_ingot', 'silver_ingot', 'steel_ingot', 'alpine_alloy', 'planks', 'charcoal',
    ];
    body.innerHTML = `
      <div class="hc-gear-strip">
        <span>Forward (${DIR_ARROWS[b.dir ?? 'right']}): <strong>${b.filterResourceId ? this.escapeHtml(RESOURCES[b.filterResourceId].name) : 'Any'}</strong></span>
        <span style="margin-left:auto;color:var(--hc-muted);">Others → Side</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px;margin-top:8px;">
        <button class="hc-btn hc-btn-sm ${!b.filterResourceId ? 'hc-btn-primary' : ''}" data-filter-id="" type="button">Pass Any</button>
        ${candidates
          .map(
            (id) => `
          <button class="hc-btn hc-btn-sm ${b.filterResourceId === id ? 'hc-btn-primary' : ''}" data-filter-id="${id}" type="button" style="display:flex;align-items:center;gap:6px;justify-content:flex-start;">
            <img src="${icons[id]}" width="16" height="16" style="image-rendering:pixelated;" alt="" />
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${this.escapeHtml(RESOURCES[id].name)}</span>
          </button>`
          )
          .join('')}
      </div>
    `;
    body.querySelectorAll<HTMLButtonElement>('[data-filter-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.filterId;
        this.scene.setSorterFilter(b.id, val ? (val as ResourceId) : null);
      });
    });
  }

  private renderStatusBody(snap: HudSnapshot): void {
    const body = this.root.querySelector<HTMLElement>('#hc-modal-body');
    if (!body) return;
    const relevant = snap.buildings.filter(
      (b) => b.kind !== 'wood_path' && b.kind !== 'conveyor' && b.kind !== 'fast_conveyor' && b.kind !== 'lantern_post'
    );
    const key = `${snap.power.producedKw}:${snap.power.consumedKw}:${relevant.map((b) => `${b.id}:${this.scene.getBuildingStatusText(b).label}`).join('|')}`;
    if (key === this.lastStatusKey) return;
    this.lastStatusKey = key;

    if (relevant.length === 0) {
      body.innerHTML = `<div class="hc-empty-state">No machines or camp stations placed yet.</div>`;
      return;
    }

    const warnings = relevant.filter((b) => this.scene.getBuildingStatusText(b).tone === 'warn').length;
    body.innerHTML = `
      <div class="hc-gear-strip">
        <span>Structures: <strong>${relevant.length}</strong></span>
        <span>Power: <strong>${snap.power.producedKw}/${snap.power.consumedKw} kW</strong></span>
        <span style="margin-left:auto;color:${warnings > 0 ? '#eb9486' : '#9be0ad'};font-weight:700;">
          ${warnings > 0 ? `${warnings} Attention` : 'All Nominal'}
        </span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
        ${relevant
          .map((b) => {
            const st = this.scene.getBuildingStatusText(b);
            const col = st.tone === 'warn' ? '#eb9486' : st.tone === 'ok' ? '#9be0ad' : 'var(--hc-muted)';
            return `
            <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:rgba(10,16,13,0.52);border:1px solid var(--hc-border);">
              <div style="flex:1;min-width:0;">
                <div style="font-size:12.5px;font-weight:700;">${this.escapeHtml(BUILDINGS[b.kind].name)}</div>
                <div style="font-size:11px;color:${col};">${this.escapeHtml(st.label)} · (${b.tx}, ${b.ty})</div>
              </div>
              <button class="hc-btn hc-btn-sm" data-jump-bldg="${b.id}" type="button">Jump</button>
            </div>`;
          })
          .join('')}
      </div>
    `;
    body.querySelectorAll<HTMLButtonElement>('[data-jump-bldg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene.jumpToBuilding(btn.dataset.jumpBldg!);
        this.openModal('none');
      });
    });
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private escapeAttr(str: string): string {
    return this.escapeHtml(str).replace(/"/g, '&quot;');
  }
}
