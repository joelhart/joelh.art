import type { LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type { InteractionMode, ZoomTierId } from '../data/types/exploration';
import type { UserSettings } from '../data/types/settings';
import { TileId } from '../data/types/world';
import type { DevToolsToolMode, GameManager } from '../game/GameManager';
import type { WorldHudDiagnostics } from '../scenes/GameScene';

const MODE_BUTTONS: Array<{ mode: InteractionMode; label: string; keyHint: string }> = [
  { mode: 'select', label: 'Select', keyHint: 'V' },
  { mode: 'excavate', label: 'Excavate', keyHint: 'G' },
  { mode: 'scan', label: 'Scan', keyHint: 'F' },
  { mode: 'place', label: 'Build', keyHint: 'B' },
  { mode: 'dismantle', label: 'Clear', keyHint: 'X' },
];

export class HUD {
  private readonly app: GameManager;
  private readonly root: HTMLElement;
  private visible = false;
  private devDrawerOpen = false;
  private mapDrawerOpen = false;

  private biomeEl: HTMLElement | null = null;
  private depthEl: HTMLElement | null = null;
  private bagCountEl: HTMLElement | null = null;
  private zoomEl: HTMLElement | null = null;
  private zoomTierBtns = new Map<ZoomTierId, HTMLButtonElement>();
  private modeBtns = new Map<InteractionMode, HTMLButtonElement>();
  private queueCountEl: HTMLElement | null = null;
  private statusPromptEl: HTMLElement | null = null;

  private excPreviewBar: HTMLElement | null = null;
  private excPreviewText: HTMLElement | null = null;

  private buildBar: HTMLElement | null = null;
  private buildBarTitle: HTMLElement | null = null;
  private buildBarStatus: HTMLElement | null = null;
  private buildRotateBtn: HTMLButtonElement | null = null;

  private beltDragBar: HTMLElement | null = null;
  private beltDragText: HTMLElement | null = null;

  private cableDragBar: HTMLElement | null = null;
  private cableDragText: HTMLElement | null = null;

  private pipeDragBar: HTMLElement | null = null;
  private pipeDragText: HTMLElement | null = null;

  private bpBar: HTMLElement | null = null;
  private bpBarText: HTMLElement | null = null;

  private netOverlayBtn: HTMLButtonElement | null = null;
  private utilOverlayBtn: HTMLButtonElement | null = null;
  private hazardOverlayBtn: HTMLButtonElement | null = null;
  private envPanelBtn: HTMLButtonElement | null = null;
  private techPanelBtn: HTMLButtonElement | null = null;

  private mapCanvas: HTMLCanvasElement | null = null;
  private mapRefreshAccum = 0;

  private devChunkEl: HTMLElement | null = null;
  private devProbeEl: HTMLElement | null = null;
  private devPerfEl: HTMLElement | null = null;

  private lastDiag: WorldHudDiagnostics | null = null;
  private lastLayoutKey = '';

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.root = document.createElement('div');
    this.root.className = 'hidden pointer-events-none fixed inset-0 z-20 dw-safe-inset';
    container.appendChild(this.root);
  }

  show(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    this.visible = true;
    this.root.classList.remove('hidden');
    this.render(profile, settings, hasTouch);
  }

  hide(): void {
    this.visible = false;
    this.devDrawerOpen = false;
    this.mapDrawerOpen = false;
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    this.clearRefs();
  }

  refreshLayout(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    if (!this.visible) return;
    if (!settings.developerToolsEnabled) {
      this.devDrawerOpen = false;
    }
    this.render(profile, settings, hasTouch);
  }

  toggleDevInspector(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    if (!settings.developerToolsEnabled) return;
    this.devDrawerOpen = !this.devDrawerOpen;
    this.render(profile, settings, hasTouch);
  }

  toggleMapDrawer(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    this.mapDrawerOpen = !this.mapDrawerOpen;
    this.render(profile, settings, hasTouch);
    if (this.mapDrawerOpen) {
      this.drawOverviewMap();
    }
  }

  private clearRefs(): void {
    this.biomeEl = null;
    this.depthEl = null;
    this.bagCountEl = null;
    this.zoomEl = null;
    this.zoomTierBtns.clear();
    this.modeBtns.clear();
    this.queueCountEl = null;
    this.statusPromptEl = null;
    this.excPreviewBar = null;
    this.excPreviewText = null;
    this.buildBar = null;
    this.buildBarTitle = null;
    this.buildBarStatus = null;
    this.buildRotateBtn = null;
    this.beltDragBar = null;
    this.beltDragText = null;
    this.cableDragBar = null;
    this.cableDragText = null;
    this.pipeDragBar = null;
    this.pipeDragText = null;
    this.bpBar = null;
    this.bpBarText = null;
    this.netOverlayBtn = null;
    this.utilOverlayBtn = null;
    this.hazardOverlayBtn = null;
    this.envPanelBtn = null;
    this.techPanelBtn = null;
    this.mapCanvas = null;
    this.devChunkEl = null;
    this.devProbeEl = null;
    this.devPerfEl = null;
  }

  private stopTouch(el: HTMLElement): void {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }

  private render(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    this.clearRefs();
    this.root.replaceChildren();
    void hasTouch;

    const isPortrait = profile.profile === 'mobile-portrait';
    const minH = isPortrait ? 'min-h-[44px]' : 'min-h-[38px]';
    this.lastLayoutKey = `${profile.profile}:${settings.developerToolsEnabled}`;

    const frame = document.createElement('div');
    frame.className = 'w-full h-full flex flex-col justify-between gap-2 p-2';

    // === 1. TOP COMPACT BAR ===
    const topBar = document.createElement('div');
    topBar.className = 'flex flex-wrap items-start justify-between gap-2';

    const leftStrip = document.createElement('div');
    leftStrip.className = 'pointer-events-auto dw-panel rounded-xl px-2.5 py-1.5 flex items-center gap-2.5 max-w-full';
    this.stopTouch(leftStrip);

    const biomeBlock = document.createElement('div');
    biomeBlock.className = 'min-w-0';
    const worldNameEl = document.createElement('div');
    worldNameEl.className = 'text-[10px] font-medium text-amber-400 truncate max-w-[140px]';
    worldNameEl.textContent = this.app.world.getConfig().name;

    this.biomeEl = document.createElement('div');
    this.biomeEl.className = 'dw-display text-xs sm:text-sm font-semibold text-white truncate';
    this.biomeEl.textContent = 'Upper Caverns';
    biomeBlock.append(worldNameEl, this.biomeEl);

    const divider1 = document.createElement('div');
    divider1.className = 'h-6 w-px bg-slate-700/80 shrink-0';

    const depthWrap = document.createElement('div');
    depthWrap.className = 'text-[11px] dw-mono text-slate-300 shrink-0';
    this.depthEl = document.createElement('div');
    this.depthEl.textContent = '0m';
    this.bagCountEl = document.createElement('div');
    this.bagCountEl.className = 'text-[10px] text-amber-300';
    this.bagCountEl.textContent = '0/36';
    depthWrap.append(this.depthEl, this.bagCountEl);

    leftStrip.append(biomeBlock, divider1, depthWrap);

    if (this.app.isUnlimitedResourcesEnabled()) {
      const devBadge = document.createElement('span');
      devBadge.className = 'text-[10px] font-bold text-amber-300 uppercase tracking-wider shrink-0';
      devBadge.textContent = 'UNLIM';
      leftStrip.appendChild(devBadge);
    }

    const rightControls = document.createElement('div');
    rightControls.className = 'pointer-events-auto dw-panel rounded-xl px-1.5 py-1 flex flex-wrap items-center gap-1';
    this.stopTouch(rightControls);

    // Zoom tier presets on wider screens; compact +/- always
    if (!isPortrait) {
      const tiers: Array<[ZoomTierId, string]> = [
        ['close', 'Close'],
        ['exploration', 'Explore'],
        ['overview', 'Map'],
      ];
      for (const [tier, lbl] of tiers) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer min-h-[34px] text-slate-300 hover:bg-slate-800';
        tb.textContent = lbl;
        tb.onclick = () => {
          this.app.audio.playUiClick();
          this.app.setZoomTier(tier);
        };
        this.zoomTierBtns.set(tier, tb);
        rightControls.appendChild(tb);
      }
      const sep = document.createElement('div');
      sep.className = 'h-5 w-px bg-slate-700/80 mx-0.5';
      rightControls.appendChild(sep);
    }

    const zoomOutBtn = this.makeSmallBtn('−', () => this.app.camera.adjustZoom(-0.25), 'Zoom out');
    this.zoomEl = document.createElement('span');
    this.zoomEl.className = 'dw-mono text-[11px] text-slate-200 px-1 min-w-[38px] text-center';
    this.zoomEl.textContent = '1.8×';
    const zoomInBtn = this.makeSmallBtn('+', () => this.app.camera.adjustZoom(0.25), 'Zoom in');

    const outpostBtn = this.makeSmallBtn('Outpost', () => this.app.recenterOnOutpost(), 'Recenter on Outpost');
    const mapBtn = this.makeSmallBtn(
      this.mapDrawerOpen ? 'Hide Map' : 'Overview',
      () => this.toggleMapDrawer(profile, this.app.getSettings(), hasTouch),
      'Toggle world overview map'
    );
    const saveBtn = this.makeSmallBtn('Save', () => {
      void this.app.saveActiveWorld().then((ok) => {
        saveBtn.textContent = ok ? 'Saved' : 'Err';
        setTimeout(() => {
          saveBtn.textContent = 'Save';
        }, 1200);
      });
    });
    const menuBtn = this.makeSmallBtn('Menu', () => {
      void this.app.saveAndReturnToMainMenu();
    });

    rightControls.append(zoomOutBtn, this.zoomEl, zoomInBtn, outpostBtn, mapBtn, saveBtn, menuBtn);

    if (settings.developerToolsEnabled) {
      const devBtn = this.makeSmallBtn('Dev', () => {
        this.toggleDevInspector(profile, this.app.getSettings(), hasTouch);
      });
      rightControls.appendChild(devBtn);
    }

    topBar.append(leftStrip, rightControls);

    // === 2. MIDDLE FLOATING OVERLAYS (Status banner, Overview Map, Dev Inspector) ===
    const middleArea = document.createElement('div');
    middleArea.className = 'flex-1 flex flex-col items-start justify-start gap-2 min-h-0 overflow-hidden';

    if (this.mapDrawerOpen) {
      const mapCard = this.buildOverviewMapCard(profile, settings, hasTouch);
      middleArea.appendChild(mapCard);
    }

    if (this.devDrawerOpen && settings.developerToolsEnabled) {
      middleArea.appendChild(this.buildDevInspectorCard());
    }

    // === 3. BOTTOM CONTEXTUAL BARS + MOBILE-FIRST TOOL DOCK ===
    const bottomArea = document.createElement('div');
    bottomArea.className = 'flex flex-col items-center gap-1.5 w-full';

    // Subtle contextual status prompt
    this.statusPromptEl = document.createElement('div');
    this.statusPromptEl.className =
      'hidden dw-panel rounded-lg px-3 py-1 text-[11px] font-medium text-amber-200 max-w-md text-center';
    bottomArea.appendChild(this.statusPromptEl);

    // Excavation area confirmation bar (appears after drag-selecting a rectangle)
    this.excPreviewBar = document.createElement('div');
    this.excPreviewBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 border border-amber-400/70 max-w-xl w-full';
    this.stopTouch(this.excPreviewBar);

    this.excPreviewText = document.createElement('div');
    this.excPreviewText.className = 'text-xs text-slate-200 flex-1 min-w-[160px]';
    const excConfirmBtn = document.createElement('button');
    excConfirmBtn.type = 'button';
    excConfirmBtn.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    excConfirmBtn.textContent = 'Confirm Excavate';
    excConfirmBtn.onclick = () => this.app.confirmPendingExcavationPreview();

    const excCancelBtn = document.createElement('button');
    excCancelBtn.type = 'button';
    excCancelBtn.className = `dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    excCancelBtn.textContent = 'Cancel';
    excCancelBtn.onclick = () => this.app.cancelPendingExcavationPreview();
    this.excPreviewBar.append(this.excPreviewText, excConfirmBtn, excCancelBtn);
    bottomArea.appendChild(this.excPreviewBar);

    // Active Build / Dismantle bar
    this.buildBar = document.createElement('div');
    this.buildBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 border border-emerald-500/50 max-w-xl w-full';
    this.stopTouch(this.buildBar);

    const bInfo = document.createElement('div');
    bInfo.className = 'min-w-0 flex-1';
    this.buildBarTitle = document.createElement('div');
    this.buildBarTitle.className = 'text-xs font-semibold text-white truncate';
    this.buildBarStatus = document.createElement('div');
    this.buildBarStatus.className = 'text-[11px] text-slate-300 truncate';
    bInfo.append(this.buildBarTitle, this.buildBarStatus);

    const bActions = document.createElement('div');
    bActions.className = 'flex items-center gap-1.5';
    this.buildRotateBtn = document.createElement('button');
    this.buildRotateBtn.type = 'button';
    this.buildRotateBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    this.buildRotateBtn.textContent = 'Rotate';
    this.buildRotateBtn.onclick = () => this.app.rotatePlacement();

    const bConfirm = document.createElement('button');
    bConfirm.type = 'button';
    bConfirm.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    bConfirm.textContent = 'Confirm';
    bConfirm.onclick = () => this.app.confirmPlacementOrDismantle();

    const bCancel = document.createElement('button');
    bCancel.type = 'button';
    bCancel.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    bCancel.textContent = 'Cancel';
    bCancel.onclick = () => this.app.cancelPlacementMode();

    bActions.append(this.buildRotateBtn, bConfirm, bCancel);
    this.buildBar.append(bInfo, bActions);
    bottomArea.appendChild(this.buildBar);

    // Conveyor drag-to-build confirmation bar
    this.beltDragBar = document.createElement('div');
    this.beltDragBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 border border-emerald-400/70 max-w-xl w-full';
    this.stopTouch(this.beltDragBar);
    this.beltDragText = document.createElement('div');
    this.beltDragText.className = 'text-xs text-slate-200 flex-1 min-w-[160px]';
    const beltConfirmBtn = document.createElement('button');
    beltConfirmBtn.type = 'button';
    beltConfirmBtn.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    beltConfirmBtn.textContent = 'Build Run';
    beltConfirmBtn.onclick = () => this.app.confirmPendingBeltDrag();
    const beltCancelBtn = document.createElement('button');
    beltCancelBtn.type = 'button';
    beltCancelBtn.className = `dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    beltCancelBtn.textContent = 'Cancel';
    beltCancelBtn.onclick = () => this.app.cancelPendingBeltDrag();
    this.beltDragBar.append(this.beltDragText, beltConfirmBtn, beltCancelBtn);
    bottomArea.appendChild(this.beltDragBar);

    // Electrical cable drag-to-build confirmation bar
    this.cableDragBar = document.createElement('div');
    this.cableDragBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 border border-sky-400/70 max-w-xl w-full';
    this.stopTouch(this.cableDragBar);
    this.cableDragText = document.createElement('div');
    this.cableDragText.className = 'text-xs text-slate-200 flex-1 min-w-[160px]';
    const cableConfirmBtn = document.createElement('button');
    cableConfirmBtn.type = 'button';
    cableConfirmBtn.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    cableConfirmBtn.textContent = 'Build Cable';
    cableConfirmBtn.onclick = () => this.app.confirmPendingCableDrag();
    const cableCancelBtn = document.createElement('button');
    cableCancelBtn.type = 'button';
    cableCancelBtn.className = `dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    cableCancelBtn.textContent = 'Cancel';
    cableCancelBtn.onclick = () => this.app.cancelPendingCableDrag();
    this.cableDragBar.append(this.cableDragText, cableConfirmBtn, cableCancelBtn);
    bottomArea.appendChild(this.cableDragBar);

    // Fluid pipe drag-to-build confirmation bar
    this.pipeDragBar = document.createElement('div');
    this.pipeDragBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 border border-cyan-400/70 max-w-xl w-full';
    this.stopTouch(this.pipeDragBar);
    this.pipeDragText = document.createElement('div');
    this.pipeDragText.className = 'text-xs text-slate-200 flex-1 min-w-[160px]';
    const pipeConfirmBtn = document.createElement('button');
    pipeConfirmBtn.type = 'button';
    pipeConfirmBtn.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    pipeConfirmBtn.textContent = 'Build Pipes';
    pipeConfirmBtn.onclick = () => this.app.confirmPendingPipeDrag();
    const pipeCancelBtn = document.createElement('button');
    pipeCancelBtn.type = 'button';
    pipeCancelBtn.className = `dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    pipeCancelBtn.textContent = 'Cancel';
    pipeCancelBtn.onclick = () => this.app.cancelPendingPipeDrag();
    this.pipeDragBar.append(this.pipeDragText, pipeConfirmBtn, pipeCancelBtn);
    bottomArea.appendChild(this.pipeDragBar);

    // Blueprint placement bar
    this.bpBar = document.createElement('div');
    this.bpBar.className =
      'hidden pointer-events-auto dw-panel rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 border border-sky-400/70 max-w-xl w-full';
    this.stopTouch(this.bpBar);
    this.bpBarText = document.createElement('div');
    this.bpBarText.className = 'text-xs text-slate-200 flex-1 min-w-[160px]';
    const bpRotateBtn = document.createElement('button');
    bpRotateBtn.type = 'button';
    bpRotateBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    bpRotateBtn.textContent = 'Rotate';
    bpRotateBtn.onclick = () => this.app.rotateActiveBlueprint();
    const bpConfirmBtn = document.createElement('button');
    bpConfirmBtn.type = 'button';
    bpConfirmBtn.className = `dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    bpConfirmBtn.textContent = 'Build BP';
    bpConfirmBtn.onclick = () => this.app.confirmBlueprintPlacement();
    const bpCancelBtn = document.createElement('button');
    bpCancelBtn.type = 'button';
    bpCancelBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${minH}`;
    bpCancelBtn.textContent = 'Cancel';
    bpCancelBtn.onclick = () => this.app.cancelBlueprintMode();
    this.bpBar.append(this.bpBarText, bpRotateBtn, bpConfirmBtn, bpCancelBtn);
    bottomArea.appendChild(this.bpBar);

    // Main Bottom Dock (Modes + Core Menus)
    const dock = document.createElement('div');
    dock.className =
      'pointer-events-auto dw-panel rounded-xl px-1.5 py-1.5 flex items-center justify-between gap-1 max-w-full overflow-x-auto';
    this.stopTouch(dock);

    const modeGroup = document.createElement('div');
    modeGroup.className = 'flex items-center gap-1';

    for (const def of MODE_BUTTONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
      btn.textContent = def.label;
      btn.title = `${def.label} (${def.keyHint})`;
      btn.onclick = () => {
        if (def.mode === 'place') {
          this.app.ui.toggleBuildingModal();
        } else if (def.mode === 'dismantle') {
          this.app.toggleDismantleMode();
        } else {
          this.app.setInteractionMode(def.mode);
        }
      };
      this.modeBtns.set(def.mode, btn);
      modeGroup.appendChild(btn);
    }

    const queueBadge = document.createElement('button');
    queueBadge.type = 'button';
    queueBadge.className = `hidden rounded-lg border border-amber-500/60 bg-amber-950/60 px-2 py-1 text-[11px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap ${minH}`;
    queueBadge.title = 'Clear all excavation orders';
    queueBadge.onclick = () => this.app.clearAllExcavationOrders();
    this.queueCountEl = queueBadge;

    const dockSep = document.createElement('div');
    dockSep.className = 'h-7 w-px bg-slate-700/80 mx-0.5 shrink-0';

    const menuGroup = document.createElement('div');
    menuGroup.className = 'flex items-center gap-1';

    const bagBtn = document.createElement('button');
    bagBtn.type = 'button';
    bagBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    bagBtn.textContent = 'Bag';
    bagBtn.onclick = () => this.app.ui.toggleInventoryModal('inventory');

    const craftBtn = document.createElement('button');
    craftBtn.type = 'button';
    craftBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    craftBtn.textContent = 'Craft';
    craftBtn.onclick = () => this.app.ui.toggleInventoryModal('crafting');

    const techBtn = document.createElement('button');
    techBtn.type = 'button';
    techBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    techBtn.textContent = 'Tech';
    techBtn.title = 'Research & Tech Tree (T)';
    techBtn.onclick = () => this.app.ui.toggleTechModal();
    this.techPanelBtn = techBtn;

    const factoryBtn = document.createElement('button');
    factoryBtn.type = 'button';
    factoryBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    factoryBtn.textContent = 'Factory';
    factoryBtn.title = 'Factory Analytics & Diagnostics (K)';
    factoryBtn.onclick = () => this.app.ui.toggleFactoryModal();

    const bpBtn = document.createElement('button');
    bpBtn.type = 'button';
    bpBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    bpBtn.textContent = 'BP';
    bpBtn.title = 'Blueprints (P)';
    bpBtn.onclick = () => this.app.ui.toggleBlueprintModal();

    const netBtn = document.createElement('button');
    netBtn.type = 'button';
    netBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    netBtn.textContent = 'Net';
    netBtn.title = 'Toggle Logistics Overlay (N)';
    netBtn.onclick = () => this.app.toggleLogisticsOverlay();
    this.netOverlayBtn = netBtn;

    const gridBtn = document.createElement('button');
    gridBtn.type = 'button';
    gridBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    gridBtn.textContent = 'Grid';
    gridBtn.title = 'Power & Fluid Grid Dashboard (U)';
    gridBtn.onclick = () => this.app.ui.toggleUtilitiesModal();

    const utilBtn = document.createElement('button');
    utilBtn.type = 'button';
    utilBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    utilBtn.textContent = 'Util';
    utilBtn.title = 'Toggle Power & Fluid Overlay (O)';
    utilBtn.onclick = () => this.app.toggleUtilityOverlay();
    this.utilOverlayBtn = utilBtn;

    const envBtn = document.createElement('button');
    envBtn.type = 'button';
    envBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    envBtn.textContent = 'Env';
    envBtn.title = 'Environment, Defenses & Field Guide (J)';
    envBtn.onclick = () => this.app.ui.toggleEnvironmentModal();
    this.envPanelBtn = envBtn;

    const hazBtn = document.createElement('button');
    hazBtn.type = 'button';
    hazBtn.className = `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    hazBtn.textContent = 'Haz';
    hazBtn.title = 'Toggle Environmental Hazard Overlay (Z)';
    hazBtn.onclick = () => this.app.toggleHazardOverlay();
    this.hazardOverlayBtn = hazBtn;

    const cfgBtn = document.createElement('button');
    cfgBtn.type = 'button';
    cfgBtn.className = `dw-btn-secondary rounded-lg px-2 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${minH}`;
    cfgBtn.textContent = '⚙';
    cfgBtn.setAttribute('aria-label', 'Settings');
    cfgBtn.onclick = () => this.app.ui.openSettingsModal();

    menuGroup.append(bagBtn, craftBtn, techBtn, factoryBtn, bpBtn, netBtn, gridBtn, utilBtn, envBtn, hazBtn, cfgBtn);
    dock.append(modeGroup, queueBadge, dockSep, menuGroup);
    bottomArea.appendChild(dock);

    frame.append(topBar, middleArea, bottomArea);
    this.root.appendChild(frame);

    if (this.lastDiag) {
      this.updateMetrics(this.lastDiag, 0, 0);
    }
  }

  private buildOverviewMapCard(
    profile: LayoutProfileConfig,
    settings: UserSettings,
    hasTouch: boolean
  ): HTMLElement {
    const card = document.createElement('div');
    card.className = 'pointer-events-auto dw-panel rounded-xl p-2.5 space-y-2 w-[260px] sm:w-[300px]';
    this.stopTouch(card);

    const head = document.createElement('div');
    head.className = 'flex items-center justify-between gap-2';
    const title = document.createElement('div');
    title.className = 'text-xs font-semibold text-white';
    title.textContent = 'World Survey Overview';
    const closeBtn = this.makeSmallBtn('×', () => this.toggleMapDrawer(profile, settings, hasTouch));
    head.append(title, closeBtn);

    const canvas = document.createElement('canvas');
    canvas.width = 272;
    canvas.height = 148;
    canvas.className = 'w-full h-auto rounded-lg border border-slate-700 bg-[#05070b] cursor-crosshair';
    canvas.onclick = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
      const worldSize = this.app.world.getWorldPixelSize();
      this.app.focusWorldPosition(nx * worldSize.widthPx, ny * worldSize.heightPx, false);
    };
    this.mapCanvas = canvas;

    const legend = document.createElement('div');
    legend.className = 'flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400';
    legend.textContent = 'Tap anywhere to jump camera · Amber = Outpost/Orders';

    card.append(head, canvas, legend);
    return card;
  }

  private buildDevInspectorCard(): HTMLElement {
    const card = document.createElement('div');
    card.className = 'pointer-events-auto dw-panel rounded-xl p-2.5 space-y-2 w-[240px] text-[11px]';
    this.stopTouch(card);

    const title = document.createElement('div');
    title.className = 'text-xs font-semibold text-amber-300';
    title.textContent = 'Developer Inspector (F9)';

    const toolsRow = document.createElement('div');
    toolsRow.className = 'flex flex-wrap gap-1';
    const modes: Array<[DevToolsToolMode, string]> = [
      ['probe', 'Probe'],
      ['remove', 'Erase'],
      ['place-stone', 'Stone'],
      ['place-lumina', 'Lumina'],
      ['place-water', 'Water'],
    ];
    for (const [m, lbl] of modes) {
      const b = this.makeSmallBtn(lbl, () => {
        this.app.setDevToolMode(m);
      });
      toolsRow.appendChild(b);
    }

    const fbBtn = this.makeSmallBtn('Fullbright', () => {
      const cur = this.app.getDevOverlays();
      this.app.setDevOverlays({ fullBright: !cur.fullBright });
    });
    const gridBtn = this.makeSmallBtn('Chunk Grid', () => {
      const cur = this.app.getDevOverlays();
      this.app.setDevOverlays({ showChunkGrid: !cur.showChunkGrid });
    });
    toolsRow.append(fbBtn, gridBtn);

    this.devChunkEl = document.createElement('div');
    this.devChunkEl.className = 'dw-mono text-slate-300';
    this.devProbeEl = document.createElement('div');
    this.devProbeEl.className = 'dw-mono text-slate-400';
    this.devPerfEl = document.createElement('div');
    this.devPerfEl.className = 'dw-mono text-slate-400';

    card.append(title, toolsRow, this.devChunkEl, this.devProbeEl, this.devPerfEl);
    return card;
  }

  private drawOverviewMap(): void {
    const canvas = this.mapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, w, h);

    const cfg = this.app.world.getConfig();
    const fog = this.app.world.fogOfWar;
    const stepX = Math.max(1, Math.floor(cfg.widthTiles / w));
    const stepY = Math.max(1, Math.floor(cfg.heightTiles / h));

    // Sample discovered sectors lightly for fast interactive overview
    for (let py = 0; py < h; py += 2) {
      const ty = Math.min(cfg.heightTiles - 1, py * stepY);
      for (let px = 0; px < w; px += 2) {
        const tx = Math.min(cfg.widthTiles - 1, px * stepX);
        const vis = fog.getVisibilityAtTile(tx, ty);
        if (vis === 0) continue;
        const tile = this.app.world.getTile(tx, ty);
        if (tile === TileId.Water) {
          ctx.fillStyle = vis === 2 ? '#0284c7' : '#0c4a6e';
        } else if (tile === TileId.Lava) {
          ctx.fillStyle = vis === 2 ? '#f97316' : '#7c2d12';
        } else {
          ctx.fillStyle = vis === 2 ? '#334155' : '#1e293b';
        }
        ctx.fillRect(px, py, 2, 2);
      }
    }

    // Placed structures & machines
    ctx.fillStyle = '#34d399';
    for (const obj of this.app.world.placedObjects.getAllObjects()) {
      const mx = (obj.tx / cfg.widthTiles) * w;
      const my = (obj.ty / cfg.heightTiles) * h;
      ctx.fillRect(mx - 1, my - 1, 3, 3);
    }

    // Active excavation orders
    ctx.fillStyle = '#f59e0b';
    for (const ord of this.app.world.excavationQueue.getAll()) {
      const mx = (ord.tx / cfg.widthTiles) * w;
      const my = (ord.ty / cfg.heightTiles) * h;
      ctx.fillRect(mx, my, 2, 2);
    }

    // Unstable roof red signals
    for (const c of this.app.world.environment.getAllCells()) {
      if (c.structuralStress <= 0.4) continue;
      if (fog.getVisibilityAtTile(c.tx, c.ty) === 0) continue;
      const mx = (c.tx / cfg.widthTiles) * w;
      const my = (c.ty / cfg.heightTiles) * h;
      if (c.structuralStress > 0.8) {
        ctx.strokeStyle = 'rgba(255, 46, 84, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff2e54';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
      } else {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
    }

    // Discovered landmarks
    for (const lm of this.app.world.discoveryManager.getDiscovered()) {
      const mx = (lm.tx / cfg.widthTiles) * w;
      const my = (lm.ty / cfg.heightTiles) * h;
      ctx.fillStyle = lm.accentHex;
      ctx.beginPath();
      ctx.arc(mx, my, lm.kind === 'outpost_base' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Current camera focus crosshair
    const focus = this.app.camera.getFocus();
    const worldSize = this.app.world.getWorldPixelSize();
    const fx = (focus.x / worldSize.widthPx) * w;
    const fy = (focus.y / worldSize.heightPx) * h;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(fx - 6, fy - 4, 12, 8);
  }

  private makeSmallBtn(label: string, onClick: () => void, ariaLabel?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dw-btn-secondary rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer min-h-[34px] whitespace-nowrap';
    b.textContent = label;
    if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
    b.onclick = onClick;
    return b;
  }

  updateMetrics(diag: WorldHudDiagnostics, _cursorWorldX: number, _cursorWorldY: number): void {
    this.lastDiag = diag;
    if (!this.visible) return;
    void this.lastLayoutKey;

    if (this.biomeEl) this.biomeEl.textContent = diag.biomeName;
    if (this.depthEl) {
      this.depthEl.textContent = diag.depthTiles <= 0 ? `Surface +${Math.abs(diag.depthTiles)}t` : `Depth ${diag.depthTiles}t`;
    }
    if (this.bagCountEl) {
      this.bagCountEl.textContent = `Bag ${diag.inventoryUsedSlots}/${diag.inventoryCapacity} · ${diag.discoveredLandmarkCount}/${diag.totalLandmarkCount} ★`;
    }
    if (this.zoomEl) {
      this.zoomEl.textContent = `${diag.zoom.toFixed(1)}×`;
    }

    for (const [tier, btn] of this.zoomTierBtns.entries()) {
      const active = tier === diag.zoomTier;
      btn.className = active
        ? 'rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer min-h-[34px] bg-amber-500/25 border border-amber-400/70 text-amber-200'
        : 'rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer min-h-[34px] text-slate-300 hover:bg-slate-800';
    }

    for (const [mode, btn] of this.modeBtns.entries()) {
      const active = mode === diag.interactionMode;
      btn.className = active
        ? 'rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-amber-400 bg-amber-500/25 text-amber-200'
        : 'dw-btn-secondary rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
    }

    if (this.queueCountEl) {
      if (diag.excavationQueueCount > 0) {
        this.queueCountEl.classList.remove('hidden');
        this.queueCountEl.textContent = `Dig: ${diag.excavationQueueCount} ×`;
      } else {
        this.queueCountEl.classList.add('hidden');
      }
    }

    if (this.statusPromptEl) {
      if (diag.interactionPrompt) {
        this.statusPromptEl.classList.remove('hidden');
        this.statusPromptEl.textContent = diag.interactionPrompt;
      } else {
        this.statusPromptEl.classList.add('hidden');
      }
    }

    if (this.excPreviewBar && this.excPreviewText) {
      if (diag.excavationPreview) {
        const p = diag.excavationPreview;
        this.excPreviewBar.classList.remove('hidden');
        const breakdown = p.resourceBreakdown.map((r) => `${r.count}× ${r.label}`).join(', ');
        this.excPreviewText.textContent =
          `Queue ${p.queueableCount} block(s) (~${p.estimatedSeconds}s)` +
          (p.blockedTierCount > 0 ? ` · ${p.blockedTierCount} locked tier` : '') +
          (p.unexploredCount > 0 ? ` · ${p.unexploredCount} fogged` : '') +
          (breakdown ? ` — ${breakdown}` : '');
      } else {
        this.excPreviewBar.classList.add('hidden');
      }
    }

    if (this.buildBar && this.buildBarTitle && this.buildBarStatus) {
      if (diag.placementMode !== 'none') {
        this.buildBar.classList.remove('hidden');
        if (diag.placementMode === 'place') {
          this.buildBarTitle.textContent = `${diag.placementBuildingName ?? 'Build'} (${diag.placementFootprint ?? '1×1'} · ${diag.placementRotation}°)`;
          this.buildBarStatus.textContent = diag.placementStatusText ?? 'Tap to place';
          this.buildBarStatus.className =
            diag.placementValid && diag.placementCanAfford
              ? 'text-[11px] text-emerald-300 truncate'
              : 'text-[11px] text-rose-300 truncate';
          this.buildRotateBtn?.classList.toggle('hidden', !diag.placementRotatable);
        } else {
          this.buildBarTitle.textContent = 'Dismantle Mode';
          this.buildBarStatus.textContent = diag.placementStatusText ?? 'Tap any placed structure';
          this.buildBarStatus.className = 'text-[11px] text-amber-300 truncate';
          this.buildRotateBtn?.classList.add('hidden');
        }
      } else {
        this.buildBar.classList.add('hidden');
      }
    }

    if (this.netOverlayBtn) {
      this.netOverlayBtn.className = diag.logisticsOverlayEnabled
        ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-sky-400 bg-sky-500/25 text-sky-200'
        : 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
    }

    if (this.utilOverlayBtn) {
      this.utilOverlayBtn.className = diag.utilityOverlayEnabled
        ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-amber-400 bg-amber-500/25 text-amber-200'
        : 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
    }

    if (this.hazardOverlayBtn) {
      this.hazardOverlayBtn.className = diag.hazardOverlayEnabled
        ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-rose-400 bg-rose-500/25 text-rose-200'
        : 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
    }

    if (this.envPanelBtn) {
      this.envPanelBtn.textContent =
        diag.activeHazardAlerts > 0 ? `Env (${diag.activeHazardAlerts})` : 'Env';
      this.envPanelBtn.className =
        diag.criticalHazardAlerts > 0
          ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-rose-500/80 bg-rose-950/60 text-rose-200'
          : diag.activeHazardAlerts > 0
            ? 'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-amber-500/70 bg-amber-950/50 text-amber-200'
            : 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
    }

    if (this.techPanelBtn) {
      const pct = diag.activeResearchPct;
      const unread = diag.unreadResearchCount ?? 0;
      if (typeof pct === 'number') {
        this.techPanelBtn.textContent = `Tech ${pct}%`;
        this.techPanelBtn.className =
          'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-sky-400/70 bg-sky-950/50 text-sky-200';
      } else if (unread > 0) {
        this.techPanelBtn.textContent = `Tech (${unread})`;
        this.techPanelBtn.className =
          'rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] border border-purple-400/80 bg-purple-950/60 text-purple-200';
      } else {
        this.techPanelBtn.textContent = 'Tech';
        this.techPanelBtn.className =
          'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] text-slate-300';
      }
    }

    if (this.beltDragBar && this.beltDragText) {
      if (diag.beltDragPreview) {
        const p = diag.beltDragPreview;
        this.beltDragBar.classList.remove('hidden');
        this.beltDragText.textContent =
          `Conveyor run: ${p.validCount} ready` +
          (p.blockedCount > 0 ? ` · ${p.blockedCount} blocked` : '') +
          (p.canAfford ? '' : ' · Missing materials');
      } else {
        this.beltDragBar.classList.add('hidden');
      }
    }

    if (this.cableDragBar && this.cableDragText) {
      if (diag.cableDragPreview) {
        const p = diag.cableDragPreview;
        this.cableDragBar.classList.remove('hidden');
        this.cableDragText.textContent =
          `Cable run: ${p.validCount} ready` +
          (p.blockedCount > 0 ? ` · ${p.blockedCount} blocked` : '') +
          (p.canAfford ? '' : ' · Missing materials');
      } else {
        this.cableDragBar.classList.add('hidden');
      }
    }

    if (this.pipeDragBar && this.pipeDragText) {
      if (diag.pipeDragPreview) {
        const p = diag.pipeDragPreview;
        this.pipeDragBar.classList.remove('hidden');
        this.pipeDragText.textContent =
          `Pipe run: ${p.validCount} ready` +
          (p.blockedCount > 0 ? ` · ${p.blockedCount} blocked` : '') +
          (p.canAfford ? '' : ' · Missing materials');
      } else {
        this.pipeDragBar.classList.add('hidden');
      }
    }

    if (this.bpBar && this.bpBarText) {
      if (diag.interactionMode === 'blueprint_place' && diag.blueprintPreview) {
        const bp = diag.blueprintPreview;
        const readyCount = bp.resolvedEntries.filter((e) => e.valid).length;
        this.bpBar.classList.remove('hidden');
        this.bpBarText.textContent =
          `BP: ${diag.activeBlueprintName ?? 'Layout'} · ${readyCount} ready` +
          (bp.conflictCount > 0 ? ` · ${bp.conflictCount} conflict(s)` : '') +
          (bp.canConstructAll ? '' : bp.canConstructAny ? ' · Partial materials' : ' · Missing materials');
      } else {
        this.bpBar.classList.add('hidden');
      }
    }

    if (this.mapDrawerOpen && this.mapCanvas) {
      this.mapRefreshAccum += 1;
      if (this.mapRefreshAccum >= 12) {
        this.mapRefreshAccum = 0;
        this.drawOverviewMap();
      }
    }

    if (this.devDrawerOpen) {
      if (this.devChunkEl) {
        this.devChunkEl.textContent = `Chunks: ${diag.visibleChunks}v / ${diag.loadedChunks}l / ${diag.queuedChunks}q`;
      }
      if (this.devProbeEl) {
        this.devProbeEl.textContent = `Tile (${diag.probeTileX},${diag.probeTileY}) ${diag.probeTileName} · [${diag.probeChunkCoord}]`;
      }
      if (this.devPerfEl) {
        this.devPerfEl.textContent = `Gen ${diag.avgGenMs.toFixed(1)}ms · Ren ${diag.avgRenderMs.toFixed(1)}ms`;
      }
    }
  }
}
