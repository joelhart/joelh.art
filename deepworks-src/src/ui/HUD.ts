import { getItemDef } from '../data/registries/ItemRegistry';
import type { LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type { UserSettings } from '../data/types/settings';
import type { DevToolsToolMode, GameManager } from '../game/GameManager';
import { getItemIconDataUrl } from '../rendering/PixelItemIcons';
import type { WorldHudDiagnostics } from '../scenes/GameScene';

type HudDrawerKind = 'none' | 'map';

export class HUD {
  private readonly app: GameManager;
  private readonly root: HTMLElement;
  private visible = false;
  private devInspectorOpen = false;
  private activeDrawer: HudDrawerKind = 'none';
  private lastDiag: WorldHudDiagnostics | null = null;
  private lastRenderedInvRevision = -1;

  private worldTitleEl: HTMLElement | null = null;
  private biomeSwatchEl: HTMLElement | null = null;
  private biomeNameEl: HTMLElement | null = null;
  private depthValueEl: HTMLElement | null = null;
  private healthFillEl: HTMLElement | null = null;
  private healthTextEl: HTMLElement | null = null;
  private activeToolLabelEl: HTMLElement | null = null;
  private bagCountEl: HTMLElement | null = null;
  private promptBannerEl: HTMLElement | null = null;
  private interactTouchBtnEl: HTMLButtonElement | null = null;
  private placementBarEl: HTMLElement | null = null;
  private placementTitleEl: HTMLElement | null = null;
  private placementStatusEl: HTMLElement | null = null;
  private placementRotateBtnEl: HTMLButtonElement | null = null;
  private placementConfirmBtnEl: HTMLButtonElement | null = null;
  private placementDismantleBtnEl: HTMLButtonElement | null = null;
  private placeBtnMinH = 'min-h-[38px]';
  private hotbarRowEl: HTMLElement | null = null;
  private drawerBodyEl: HTMLElement | null = null;
  private devReadoutEl: HTMLElement | null = null;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.root = document.createElement('div');
    this.root.className = 'hidden pointer-events-none fixed inset-0 z-20 flex flex-col justify-between dw-safe-inset';
    container.appendChild(this.root);
  }

  show(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    this.visible = true;
    this.activeDrawer = 'none';
    this.lastRenderedInvRevision = -1;
    if (!settings.developerToolsEnabled) {
      this.devInspectorOpen = false;
    }
    this.root.classList.remove('hidden');
    this.render(profile, settings, hasTouch);
  }

  hide(): void {
    this.visible = false;
    this.activeDrawer = 'none';
    this.lastRenderedInvRevision = -1;
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    this.clearRefs();
  }

  refreshLayout(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    if (!this.visible) return;
    if (!settings.developerToolsEnabled) {
      this.devInspectorOpen = false;
    }
    this.lastRenderedInvRevision = -1;
    this.render(profile, settings, hasTouch);
  }

  toggleDevInspector(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    if (!this.visible || !settings.developerToolsEnabled) return;
    this.devInspectorOpen = !this.devInspectorOpen;
    this.lastRenderedInvRevision = -1;
    this.render(profile, settings, hasTouch);
  }

  toggleMapDrawer(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    if (!this.visible) return;
    this.activeDrawer = this.activeDrawer === 'map' ? 'none' : 'map';
    this.app.audio.playUiClick();
    this.lastRenderedInvRevision = -1;
    this.render(profile, settings, hasTouch);
  }

  updateMetrics(diag: WorldHudDiagnostics, cursorWorldX: number, cursorWorldY: number): void {
    if (!this.visible) return;
    this.lastDiag = diag;

    if (this.worldTitleEl) this.worldTitleEl.textContent = diag.worldName;
    if (this.biomeSwatchEl) this.biomeSwatchEl.style.backgroundColor = diag.biomeBadgeColor;
    if (this.biomeNameEl) this.biomeNameEl.textContent = diag.biomeName;
    if (this.depthValueEl) {
      this.depthValueEl.textContent =
        diag.depthTiles <= 0 ? `Surface +${Math.abs(diag.depthTiles)}m` : `Depth ${diag.depthTiles}m`;
    }

    const hpPct = Math.max(0, Math.min(100, (diag.health / Math.max(1, diag.maxHealth)) * 100));
    if (this.healthFillEl) this.healthFillEl.style.width = `${hpPct}%`;
    if (this.healthTextEl) this.healthTextEl.textContent = `${Math.round(diag.health)}/${diag.maxHealth}`;

    if (this.activeToolLabelEl) {
      const defInfo = diag.activeModifiers.defense > 0 ? ` · ${diag.activeModifiers.defense} DEF` : '';
      this.activeToolLabelEl.textContent = `${diag.selectedToolName} T${diag.activeModifiers.miningTier + 1}${defInfo}`;
    }

    if (this.bagCountEl) {
      this.bagCountEl.textContent = `${diag.inventoryUsedSlots}/${diag.inventoryCapacity}`;
    }

    if (this.hotbarRowEl && this.lastRenderedInvRevision !== diag.inventoryRevision) {
      this.lastRenderedInvRevision = diag.inventoryRevision;
      this.renderHotbarSlots(this.hotbarRowEl, diag.selectedHotbarIndex);
    }

    const banner = diag.interactionPrompt ?? null;
    if (this.promptBannerEl) {
      if (banner) {
        this.promptBannerEl.textContent = banner;
        this.promptBannerEl.classList.remove('hidden');
      } else {
        this.promptBannerEl.classList.add('hidden');
      }
    }

    if (this.interactTouchBtnEl) {
      const hasContext =
        Boolean(diag.nearbyCrateId) ||
        Boolean(diag.nearbyInteractableLabel) ||
        Boolean(diag.interactionPrompt?.includes('Outpost Beacon'));
      this.interactTouchBtnEl.className = hasContext
        ? 'rounded-lg border border-sky-400 bg-sky-500/35 px-3.5 text-xs font-semibold text-sky-100 active:bg-sky-500/55 whitespace-nowrap cursor-pointer'
        : 'dw-btn-secondary rounded-lg px-3.5 text-xs font-medium whitespace-nowrap cursor-pointer';
    }

    if (this.placementBarEl) {
      if (diag.placementMode === 'none') {
        this.placementBarEl.classList.add('hidden');
      } else {
        this.placementBarEl.classList.remove('hidden');
        if (this.placementTitleEl) {
          if (diag.placementMode === 'dismantle') {
            this.placementTitleEl.textContent = `Dismantle (${diag.placementTargetTx}, ${diag.placementTargetTy})`;
          } else {
            const rotStr = diag.placementRotatable ? ` · ${diag.placementRotation}°` : '';
            this.placementTitleEl.textContent = `${diag.placementBuildingName ?? 'Structure'} · ${diag.placementFootprint ?? '1×1'}${rotStr}`;
          }
        }
        if (this.placementStatusEl) {
          this.placementStatusEl.textContent = diag.placementStatusText ?? '';
          this.placementStatusEl.className =
            diag.placementMode === 'dismantle'
              ? 'text-[11px] text-amber-300 truncate'
              : diag.placementValid && diag.placementCanAfford
                ? 'text-[11px] text-emerald-300 truncate'
                : 'text-[11px] text-rose-300 truncate';
        }
        if (this.placementRotateBtnEl) {
          const canRotate = diag.placementMode === 'place' && diag.placementRotatable;
          this.placementRotateBtnEl.classList.toggle('hidden', diag.placementMode !== 'place');
          this.placementRotateBtnEl.disabled = !canRotate;
        }
        if (this.placementConfirmBtnEl) {
          if (diag.placementMode === 'dismantle') {
            this.placementConfirmBtnEl.textContent = 'Dismantle';
            this.placementConfirmBtnEl.className =
              `rounded-lg border border-rose-400 bg-rose-500/30 hover:bg-rose-500/45 px-3 py-1.5 text-xs font-semibold text-rose-100 whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
          } else {
            const ready = diag.placementValid && diag.placementCanAfford;
            this.placementConfirmBtnEl.textContent = 'Place';
            this.placementConfirmBtnEl.className = ready
              ? `rounded-lg border border-emerald-400 bg-emerald-500/30 hover:bg-emerald-500/45 px-3 py-1.5 text-xs font-semibold text-emerald-100 whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`
              : `rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-400 whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
          }
        }
        if (this.placementDismantleBtnEl) {
          this.placementDismantleBtnEl.textContent =
            diag.placementMode === 'dismantle' ? 'Mode: Dismantle' : 'Dismantle (X)';
          this.placementDismantleBtnEl.className =
            diag.placementMode === 'dismantle'
              ? `rounded-lg border border-amber-400 bg-amber-500/25 px-2.5 py-1.5 text-xs font-semibold text-amber-200 whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`
              : `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
        }
      }
    }

    if (this.drawerBodyEl && this.activeDrawer !== 'none') {
      this.populateMapDrawerBody(this.drawerBodyEl, diag);
    }

    if (this.devReadoutEl) {
      this.devReadoutEl.textContent =
        `Seed ${diag.seed} · Anim:${diag.animState} · Chunks ${diag.loadedChunks}/${diag.visibleChunks}/${diag.queuedChunks}q · ` +
        `Mod ${diag.modifiedChunks} · Gen ${diag.avgGenMs.toFixed(2)}ms · Draw ${diag.avgRenderMs.toFixed(2)}ms · ` +
        `Tile (${diag.probeTileX},${diag.probeTileY}) [${diag.probeChunkCoord}] ${diag.probeTileName} · Ptr ${Math.round(cursorWorldX)},${Math.round(cursorWorldY)}`;
    }
  }

  private clearRefs(): void {
    this.worldTitleEl = null;
    this.biomeSwatchEl = null;
    this.biomeNameEl = null;
    this.depthValueEl = null;
    this.healthFillEl = null;
    this.healthTextEl = null;
    this.activeToolLabelEl = null;
    this.bagCountEl = null;
    this.promptBannerEl = null;
    this.interactTouchBtnEl = null;
    this.placementBarEl = null;
    this.placementTitleEl = null;
    this.placementStatusEl = null;
    this.placementRotateBtnEl = null;
    this.placementConfirmBtnEl = null;
    this.placementDismantleBtnEl = null;
    this.hotbarRowEl = null;
    this.drawerBodyEl = null;
    this.devReadoutEl = null;
  }

  private render(profile: LayoutProfileConfig, settings: UserSettings, hasTouch: boolean): void {
    this.root.replaceChildren();
    this.clearRefs();
    const isPortrait = profile.profile === 'mobile-portrait';
    this.placeBtnMinH = profile.minButtonHeightPx >= 44 ? 'min-h-[44px]' : 'min-h-[38px]';

    const stopTouch = (el: HTMLElement): void => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    };

    const topStack = document.createElement('div');
    topStack.className = 'flex flex-col gap-1.5 items-end w-full';

    const topBar = document.createElement('div');
    topBar.className = 'w-full flex flex-wrap items-start justify-between gap-2';

    // Left cluster: Health + World/Biome/Depth + Inventory/Crafting/Map Bar
    const leftCluster = document.createElement('div');
    leftCluster.className = 'flex flex-col gap-1.5 items-start max-w-full';

    const statusBar = document.createElement('div');
    statusBar.className =
      'pointer-events-auto dw-panel rounded-lg px-3 py-1.5 text-xs text-slate-300 flex flex-wrap items-center gap-x-2.5 gap-y-1';
    stopTouch(statusBar);

    const hpWrap = document.createElement('div');
    hpWrap.className = 'inline-flex items-center gap-1.5 whitespace-nowrap';
    const hpTrack = document.createElement('div');
    hpTrack.className = 'w-16 h-2 rounded-xs bg-slate-800 overflow-hidden border border-slate-700';
    const hpFill = document.createElement('div');
    hpFill.className = 'h-full bg-emerald-500 transition-[width] duration-150';
    hpFill.style.width = '100%';
    hpTrack.appendChild(hpFill);
    const hpText = document.createElement('span');
    hpText.className = 'dw-mono text-[11px] text-emerald-300';
    hpText.textContent = '100/100';
    hpWrap.append(hpTrack, hpText);
    this.healthFillEl = hpFill;
    this.healthTextEl = hpText;

    const sep = (): HTMLSpanElement => {
      const s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      s.className = 'text-slate-600';
      s.textContent = '·';
      return s;
    };

    const worldTitle = document.createElement('span');
    worldTitle.className = 'font-semibold text-white whitespace-nowrap';
    worldTitle.textContent = this.app.world.getConfig().name;
    this.worldTitleEl = worldTitle;

    const biomeWrap = document.createElement('span');
    biomeWrap.className = 'inline-flex items-center gap-1.5 whitespace-nowrap';
    const swatch = document.createElement('span');
    swatch.className = 'inline-block w-2 h-2 rounded-xs bg-emerald-400 shrink-0';
    const biomeName = document.createElement('span');
    biomeName.className = 'text-slate-200';
    biomeName.textContent = 'Upper Caverns';
    biomeWrap.append(swatch, biomeName);
    this.biomeSwatchEl = swatch;
    this.biomeNameEl = biomeName;

    const depthVal = document.createElement('span');
    depthVal.className = 'dw-mono text-slate-200 whitespace-nowrap';
    depthVal.textContent = 'Depth 11m';
    this.depthValueEl = depthVal;

    statusBar.append(hpWrap, sep());
    if (!isPortrait) {
      statusBar.append(worldTitle, sep());
    }
    statusBar.append(biomeWrap, sep(), depthVal);

    // Quick Action Bar: Bag (I), Craft (C), Map (M), Active Tool & Bag Fill
    const toolBar = document.createElement('div');
    toolBar.className =
      'pointer-events-auto dw-panel rounded-lg px-2 py-1.5 text-xs text-slate-300 flex flex-wrap items-center gap-1.5';
    stopTouch(toolBar);

    const minActionH = profile.minButtonHeightPx >= 44 ? 'min-h-[40px]' : 'min-h-[34px]';

    const bagBtn = document.createElement('button');
    bagBtn.type = 'button';
    bagBtn.className = `dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${minActionH}`;
    const bagTxt = document.createElement('span');
    bagTxt.textContent = isPortrait ? 'Bag' : 'Bag (I)';
    const bagCnt = document.createElement('span');
    bagCnt.className = 'dw-mono text-[10px] text-amber-300';
    bagCnt.textContent = '0/36';
    this.bagCountEl = bagCnt;
    bagBtn.append(bagTxt, bagCnt);
    bagBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.ui.openInventoryModal('inventory');
    };

    const craftBtn = document.createElement('button');
    craftBtn.type = 'button';
    craftBtn.className = `rounded-md border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer ${minActionH}`;
    craftBtn.textContent = isPortrait ? 'Craft' : 'Craft (C)';
    craftBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.ui.openInventoryModal('crafting');
    };

    const buildBtn = document.createElement('button');
    buildBtn.type = 'button';
    buildBtn.className = `rounded-md border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 whitespace-nowrap cursor-pointer ${minActionH}`;
    buildBtn.textContent = isPortrait ? 'Build' : 'Build (B)';
    buildBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.ui.openBuildingModal();
    };

    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.className =
      this.activeDrawer === 'map'
        ? `rounded-md border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer ${minActionH}`
        : `dw-btn-secondary rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${minActionH}`;
    mapBtn.textContent = isPortrait ? 'Map' : 'Map (M)';
    mapBtn.onclick = () => this.toggleMapDrawer(profile, settings, hasTouch);

    const activeTool = document.createElement('span');
    activeTool.className = 'dw-mono text-[11px] text-sky-200/90 px-1 whitespace-nowrap';
    activeTool.textContent = 'Miner Pickaxe T1';
    this.activeToolLabelEl = activeTool;

    toolBar.append(bagBtn, craftBtn, buildBtn, mapBtn);
    if (!isPortrait) {
      toolBar.append(activeTool);
    }

    leftCluster.append(statusBar, toolBar);

    // Right actions cluster
    const actions = document.createElement('div');
    actions.className = 'pointer-events-auto flex flex-wrap items-center justify-end gap-1.5';
    stopTouch(actions);

    const btnClass =
      'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer';
    const minH = `${profile.minButtonHeightPx >= 44 ? 44 : 38}px`;

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.style.minHeight = minH;
    zoomOutBtn.className = btnClass;
    zoomOutBtn.textContent = '−';
    zoomOutBtn.setAttribute('aria-label', 'Zoom Out');
    zoomOutBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.camera.adjustZoom(-0.25);
    };

    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.style.minHeight = minH;
    zoomInBtn.className = btnClass;
    zoomInBtn.textContent = '+';
    zoomInBtn.setAttribute('aria-label', 'Zoom In');
    zoomInBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.camera.adjustZoom(0.25);
    };

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.style.minHeight = minH;
    saveBtn.className = btnClass;
    saveBtn.textContent = 'Save';
    saveBtn.onclick = () => {
      this.app.audio.playUiConfirm();
      saveBtn.textContent = 'Saving…';
      void this.app.saveActiveWorld().then((ok) => {
        saveBtn.textContent = ok ? 'Saved' : 'Error';
        setTimeout(() => {
          if (this.visible) saveBtn.textContent = 'Save';
        }, 1200);
      });
    };

    actions.append(zoomOutBtn, zoomInBtn, saveBtn);

    if (settings.developerToolsEnabled) {
      const followBtn = document.createElement('button');
      followBtn.type = 'button';
      followBtn.style.minHeight = minH;
      followBtn.className = btnClass;
      followBtn.textContent = this.app.isCameraFollowing() ? 'Follow: On' : 'Follow: Off';
      followBtn.onclick = () => {
        this.app.audio.playUiClick();
        const active = this.app.toggleCameraFollow();
        followBtn.textContent = active ? 'Follow: On' : 'Follow: Off';
      };

      const devBtn = document.createElement('button');
      devBtn.type = 'button';
      devBtn.style.minHeight = minH;
      devBtn.className = this.devInspectorOpen
        ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 whitespace-nowrap shrink-0 cursor-pointer'
        : btnClass;
      devBtn.textContent = 'Inspector';
      devBtn.onclick = () => {
        this.app.audio.playUiClick();
        this.toggleDevInspector(profile, settings, hasTouch);
      };
      actions.append(followBtn, devBtn);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.style.minHeight = minH;
    settingsBtn.className = btnClass;
    settingsBtn.textContent = 'Settings';
    settingsBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.ui.openSettingsModal();
    };

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.style.minHeight = minH;
    exitBtn.className =
      'dw-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer';
    exitBtn.textContent = 'Menu';
    exitBtn.onclick = () => {
      this.app.audio.playUiConfirm();
      void this.app.saveAndReturnToMainMenu();
    };

    actions.append(settingsBtn, exitBtn);
    topBar.append(leftCluster, actions);
    topStack.appendChild(topBar);

    if (this.activeDrawer === 'map') {
      topStack.appendChild(this.buildMapDrawer(profile, settings, hasTouch, stopTouch));
    }

    if (settings.developerToolsEnabled && this.devInspectorOpen) {
      topStack.appendChild(this.buildDevInspectorCard(profile, settings, hasTouch, stopTouch));
    }

    this.root.appendChild(topStack);

    // Bottom region: contextual prompt + Hotbar + Touch dock + Key hint
    const bottomRow = document.createElement('div');
    bottomRow.className = 'flex flex-col gap-1.5';

    const promptWrap = document.createElement('div');
    promptWrap.className = 'flex justify-center';
    const promptBanner = document.createElement('div');
    promptBanner.className =
      'hidden dw-panel rounded-md px-3 py-1 text-xs font-medium text-amber-200 text-center';
    this.promptBannerEl = promptBanner;
    promptWrap.appendChild(promptBanner);
    bottomRow.appendChild(promptWrap);

    // Active Placement / Dismantle Bar (auto-appears whenever in Place or Dismantle mode)
    const placeBarWrap = document.createElement('div');
    placeBarWrap.className = 'flex justify-center';
    const placeBar = document.createElement('div');
    placeBar.className =
      'hidden pointer-events-auto dw-panel rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-2 max-w-full';
    stopTouch(placeBar);

    const pInfo = document.createElement('div');
    pInfo.className = 'flex flex-col min-w-0 max-w-[230px] sm:max-w-[280px]';
    const pTitle = document.createElement('div');
    pTitle.className = 'text-xs font-semibold text-white truncate';
    const pStatus = document.createElement('div');
    pStatus.className = 'text-[11px] text-emerald-300 truncate';
    pInfo.append(pTitle, pStatus);
    this.placementTitleEl = pTitle;
    this.placementStatusEl = pStatus;

    const pBtns = document.createElement('div');
    pBtns.className = 'flex items-center gap-1.5';

    const rotBtn = document.createElement('button');
    rotBtn.type = 'button';
    rotBtn.className =
      `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${this.placeBtnMinH} disabled:opacity-35 disabled:cursor-not-allowed`;
    rotBtn.textContent = isPortrait ? 'Rotate' : 'Rotate (R)';
    rotBtn.onclick = () => this.app.rotatePlacement();
    this.placementRotateBtnEl = rotBtn;

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className =
      `rounded-lg border border-emerald-400 bg-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-100 whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
    confirmBtn.textContent = 'Place';
    confirmBtn.onclick = () => {
      this.app.confirmPlacementOrDismantle();
    };
    this.placementConfirmBtnEl = confirmBtn;

    const dismantleBtn = document.createElement('button');
    dismantleBtn.type = 'button';
    dismantleBtn.className =
      `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
    dismantleBtn.textContent = 'Dismantle (X)';
    dismantleBtn.onclick = () => this.app.toggleDismantleMode();
    this.placementDismantleBtnEl = dismantleBtn;

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className =
      `dw-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${this.placeBtnMinH}`;
    cancelBtn.textContent = isPortrait ? 'Cancel' : 'Cancel (Esc)';
    cancelBtn.onclick = () => this.app.cancelPlacementMode();

    pBtns.append(rotBtn, confirmBtn, dismantleBtn, cancelBtn);
    placeBar.append(pInfo, pBtns);
    this.placementBarEl = placeBar;
    placeBarWrap.appendChild(placeBar);
    bottomRow.appendChild(placeBarWrap);

    // Persistent 9-Slot Hotbar centered cleanly above touch controls (no overlap with left D-Pad or right Action Pad)
    const hotbarWrap = document.createElement('div');
    hotbarWrap.className = 'flex justify-center';
    const hotbarPanel = document.createElement('div');
    hotbarPanel.className =
      'pointer-events-auto dw-panel rounded-lg p-1.5 flex items-center gap-1 max-w-full overflow-x-auto';
    stopTouch(hotbarPanel);
    hotbarPanel.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (Math.abs(e.deltaY) >= 1) {
          this.app.cycleHotbarSlot(e.deltaY > 0 ? 1 : -1);
        }
      },
      { passive: false }
    );
    this.hotbarRowEl = hotbarPanel;
    this.renderHotbarSlots(hotbarPanel, this.app.getActivePlayer()?.selectedHotbarIndex ?? 0);
    hotbarWrap.appendChild(hotbarPanel);
    bottomRow.appendChild(hotbarWrap);

    const shouldShowTouch =
      settings.touchControlsMode === 'always' || (settings.touchControlsMode === 'auto' && hasTouch);

    if (shouldShowTouch) {
      bottomRow.appendChild(this.buildTouchDock(profile, settings));
    }

    const hintBar = document.createElement('div');
    hintBar.className = 'flex justify-center';
    const hintText = document.createElement('div');
    hintText.className = 'dw-panel rounded-md px-3 py-1 text-[11px] text-slate-300 text-center';
    hintText.textContent = shouldShowTouch
      ? 'Tap Hotbar 1–9 · Build/Craft/Bag top-left · Tap canvas to aim placement, then tap Place'
      : '1–9 Hotbar · A/D Move · Space Jump · L-Click Mine/Place · R Rotate · X Dismantle · E Interact · B Build · C Craft · I Bag';
    hintBar.appendChild(hintText);
    bottomRow.appendChild(hintBar);

    this.root.appendChild(bottomRow);

    if (this.lastDiag) {
      this.updateMetrics(this.lastDiag, 0, 0);
    }
  }

  private renderHotbarSlots(container: HTMLElement, activeIndex: number): void {
    container.replaceChildren();
    const player = this.app.getActivePlayer();

    for (let i = 0; i < 9; i++) {
      const stack = player ? player.inventory.getSlot(i) : null;
      const isSelected = i === activeIndex;
      const def = stack ? getItemDef(stack.itemId) : null;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `relative w-10 h-10 sm:w-11 sm:h-11 rounded-md border flex items-center justify-center shrink-0 cursor-pointer select-none transition-colors ${
        isSelected
          ? 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/60'
          : 'border-slate-700/80 bg-[#090c11] hover:border-slate-500'
      }`;
      btn.onclick = () => {
        if (isSelected && stack && def?.consumable) {
          this.app.useSlotItem(i);
        } else {
          this.app.selectHotbarSlot(i);
        }
      };

      const num = document.createElement('span');
      num.className = 'absolute top-0.5 left-1 dw-mono text-[9px] text-slate-400 leading-none';
      num.textContent = String(i + 1);
      btn.appendChild(num);

      if (stack && def) {
        const img = document.createElement('img');
        img.src = getItemIconDataUrl(stack.itemId);
        img.alt = def.name;
        img.className = 'w-6 h-6 [image-rendering:pixelated] pointer-events-none';
        btn.appendChild(img);

        if (stack.quantity > 1) {
          const qty = document.createElement('span');
          qty.className =
            'absolute bottom-0.5 right-1 dw-mono text-[10px] font-bold text-amber-200 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]';
          qty.textContent = String(stack.quantity);
          btn.appendChild(qty);
        }
        btn.title = `${i + 1}: ${def.name} (${stack.quantity})`;
      } else {
        btn.title = `${i + 1}: Empty`;
      }

      container.appendChild(btn);
    }
  }

  private buildMapDrawer(
    profile: LayoutProfileConfig,
    settings: UserSettings,
    hasTouch: boolean,
    stopTouch: (el: HTMLElement) => void
  ): HTMLElement {
    const card = document.createElement('div');
    card.className =
      'pointer-events-auto dw-panel rounded-xl p-3.5 space-y-2 text-xs text-slate-200 max-w-sm w-full self-start';
    stopTouch(card);

    const head = document.createElement('div');
    head.className = 'flex items-center justify-between gap-2 border-b border-slate-800 pb-2';
    const title = document.createElement('div');
    title.className = 'font-semibold text-white';
    title.textContent = 'Expedition Survey';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dw-btn-secondary rounded px-2 py-0.5 text-[11px] cursor-pointer';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.activeDrawer = 'none';
      this.render(profile, settings, hasTouch);
    };

    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'space-y-1.5 text-[11px] text-slate-300';
    this.drawerBodyEl = body;
    if (this.lastDiag) {
      this.populateMapDrawerBody(body, this.lastDiag);
    }

    card.append(head, body);
    return card;
  }

  private populateMapDrawerBody(body: HTMLElement, diag: WorldHudDiagnostics): void {
    body.replaceChildren();
    const note = document.createElement('p');
    note.className = 'text-slate-400';
    note.textContent = 'Current expedition location and quick Outpost beacon return:';
    const stats = document.createElement('div');
    stats.className = 'dw-mono rounded border border-slate-800 bg-[#0c0f14] p-2 space-y-1 text-slate-200';
    const lines = [
      `World: ${diag.worldName} (Seed ${diag.seed})`,
      `Position: ${Math.floor(diag.playerX / 16)}, ${Math.floor(diag.playerY / 16)} tiles`,
      `Biome: ${diag.biomeName}`,
      `Structures Placed: ${this.app.world.placedObjects.getAllObjects().length}`,
      `Storage Containers: ${this.app.world.placedObjects.getStorageObjects().length}`,
      `Active Chunks: ${diag.loadedChunks}`,
    ];
    for (const l of lines) {
      const d = document.createElement('div');
      d.textContent = l;
      stats.appendChild(d);
    }
    const returnBtn = document.createElement('button');
    returnBtn.type = 'button';
    returnBtn.className = 'dw-btn-secondary rounded px-2.5 py-1.5 text-[11px] font-medium cursor-pointer mt-1';
    returnBtn.textContent = 'Return to Outpost Beacon';
    returnBtn.onclick = () => this.app.respawnPlayerAtOutpost();

    body.append(note, stats, returnBtn);
  }

  private buildDevInspectorCard(
    profile: LayoutProfileConfig,
    settings: UserSettings,
    hasTouch: boolean,
    stopTouch: (el: HTMLElement) => void
  ): HTMLElement {
    const card = document.createElement('div');
    card.className =
      'pointer-events-auto dw-panel rounded-xl p-3 space-y-2.5 text-xs text-slate-200 max-w-md w-full';
    stopTouch(card);

    const overlays = this.app.getDevOverlays();
    const activeTool = this.app.getDevToolMode();

    const makeToggle = (label: string, active: boolean, onClick: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = active
        ? 'rounded-md border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer min-h-[32px]'
        : 'dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer min-h-[32px]';
      b.textContent = label;
      b.onclick = () => {
        this.app.audio.playUiClick();
        onClick();
        this.render(profile, settings, hasTouch);
      };
      return b;
    };

    const overlayRow = document.createElement('div');
    overlayRow.className = 'flex flex-wrap items-center gap-1.5';
    overlayRow.append(
      makeToggle('Chunk Grid', overlays.showChunkGrid, () =>
        this.app.setDevOverlays({ showChunkGrid: !overlays.showChunkGrid })
      ),
      makeToggle('Biome Map', overlays.showBiomeOverlay, () =>
        this.app.setDevOverlays({ showBiomeOverlay: !overlays.showBiomeOverlay })
      ),
      makeToggle('Ore Veins', overlays.showResourceHighlights, () =>
        this.app.setDevOverlays({ showResourceHighlights: !overlays.showResourceHighlights })
      ),
      makeToggle('Fullbright', overlays.fullBright, () =>
        this.app.setDevOverlays({ fullBright: !overlays.fullBright })
      )
    );

    const toolRow = document.createElement('div');
    toolRow.className = 'flex flex-wrap items-center gap-1.5';
    const tools: Array<[DevToolsToolMode, string]> = [
      ['probe', 'Gameplay Mine'],
      ['remove', 'Instant Dig'],
      ['place-stone', '+Stone'],
      ['place-lumina', '+Lumina'],
      ['place-water', '+Water'],
    ];
    for (const [mode, label] of tools) {
      toolRow.appendChild(
        makeToggle(label, activeTool === mode, () => {
          this.app.setDevToolMode(mode);
        })
      );
    }

    const navRow = document.createElement('div');
    navRow.className = 'flex flex-wrap items-center gap-1.5';
    const mkNav = (label: string, fn: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className =
        'dw-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer min-h-[32px]';
      b.textContent = label;
      b.onclick = () => {
        this.app.audio.playUiClick();
        fn();
      };
      return b;
    };

    const seedInput = document.createElement('input');
    seedInput.type = 'number';
    seedInput.value = String(this.app.world.getConfig().seed);
    seedInput.className =
      'w-24 rounded-md border border-slate-700 bg-[#0c0f14] px-2 py-1 text-[11px] text-slate-100 dw-mono min-h-[32px]';

    const seedApply = mkNav('Regen Seed', () => {
      const parsed = parseInt(seedInput.value, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        void this.app.regenerateDevSeed(parsed);
      }
    });

    navRow.append(
      mkNav('Outpost', () => this.app.respawnPlayerAtOutpost()),
      mkNav('Mid (45%)', () => this.app.jumpToDepthRatio(0.45)),
      mkNav('Abyss (85%)', () => this.app.jumpToDepthRatio(0.85)),
      seedInput,
      seedApply
    );

    const readout = document.createElement('div');
    readout.className = 'dw-mono text-[10px] leading-relaxed text-slate-300 border-t border-slate-800 pt-2';
    readout.textContent = 'Explorer telemetry active…';
    this.devReadoutEl = readout;

    card.append(overlayRow, toolRow, navRow, readout);
    return card;
  }

  private buildTouchDock(profile: LayoutProfileConfig, settings: UserSettings): HTMLElement {
    const wrapper = document.createElement('div');
    const leftHanded = settings.touchLayoutPreset === 'left-handed';
    const compact = settings.touchLayoutPreset === 'compact';
    wrapper.className = `flex items-end justify-between w-full gap-3 ${leftHanded ? 'flex-row-reverse' : 'flex-row'}`;

    const btnSize = Math.max(46, compact ? profile.touchControlSizePx - 4 : profile.touchControlSizePx);
    const stopPropagation = (el: HTMLElement): void => {
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    };

    // Left: Directional D-Pad with per-pointer capture for simultaneous move + jump + mine
    const dpad = document.createElement('div');
    dpad.className = 'pointer-events-auto grid grid-cols-3 gap-1.5 touch-none select-none';
    stopPropagation(dpad);

    const touchAdapter = this.app.input.getTouchAdapter();
    const bindDirButton = (label: string, ariaLabel: string, hx: number, vy: number): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', ariaLabel);
      btn.style.width = `${btnSize}px`;
      btn.style.height = `${btnSize}px`;
      btn.className =
        'dw-panel rounded-lg text-sm font-semibold text-slate-100 active:bg-amber-500/30 flex items-center justify-center cursor-pointer touch-none';
      btn.textContent = label;

      let activePointerId: number | null = null;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePointerId = e.pointerId;
        btn.setPointerCapture?.(e.pointerId);
        touchAdapter.setVirtualVector(hx, vy);
      });
      const release = (e: PointerEvent): void => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        activePointerId = null;
        touchAdapter.setVirtualVector(0, 0);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      return btn;
    };

    const spacer = (): HTMLDivElement => document.createElement('div');
    dpad.append(
      spacer(),
      bindDirButton('▲', 'Aim Up', 0, -1),
      spacer(),
      bindDirButton('◀', 'Move Left', -1, 0),
      bindDirButton('▼', 'Aim Down', 0, 1),
      bindDirButton('▶', 'Move Right', 1, 0)
    );

    // Right: Independent Use, Mine (hold), and Jump (hold for variable height) buttons
    const actionPad = document.createElement('div');
    actionPad.className = 'pointer-events-auto flex items-end gap-2 touch-none select-none';
    stopPropagation(actionPad);

    const interactBtn = document.createElement('button');
    interactBtn.type = 'button';
    interactBtn.style.height = `${btnSize}px`;
    interactBtn.className =
      'dw-btn-secondary rounded-lg px-3.5 text-xs font-medium whitespace-nowrap cursor-pointer touch-none';
    interactBtn.textContent = 'Use';
    interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touchAdapter.triggerVirtualAction('interact');
    });
    this.interactTouchBtnEl = interactBtn;

    const mineBtn = document.createElement('button');
    mineBtn.type = 'button';
    mineBtn.style.height = `${btnSize}px`;
    mineBtn.className =
      'rounded-lg border border-amber-500/70 bg-amber-500/25 px-4 text-xs font-semibold text-amber-100 active:bg-amber-500/45 whitespace-nowrap cursor-pointer touch-none';
    mineBtn.textContent = 'Mine';
    let minePointerId: number | null = null;
    mineBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      minePointerId = e.pointerId;
      mineBtn.setPointerCapture?.(e.pointerId);
      touchAdapter.setVirtualMine(true);
    });
    const releaseMine = (e: PointerEvent): void => {
      if (minePointerId !== null && e.pointerId !== minePointerId) return;
      minePointerId = null;
      touchAdapter.setVirtualMine(false);
    };
    mineBtn.addEventListener('pointerup', releaseMine);
    mineBtn.addEventListener('pointercancel', releaseMine);

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.style.height = `${btnSize + 6}px`;
    jumpBtn.className =
      'rounded-lg border border-emerald-500/70 bg-emerald-500/25 px-4 text-xs font-semibold text-emerald-100 active:bg-emerald-500/45 whitespace-nowrap cursor-pointer touch-none';
    jumpBtn.textContent = 'Jump';
    let jumpPointerId: number | null = null;
    jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      jumpPointerId = e.pointerId;
      jumpBtn.setPointerCapture?.(e.pointerId);
      touchAdapter.setVirtualJump(true);
    });
    const releaseJump = (e: PointerEvent): void => {
      if (jumpPointerId !== null && e.pointerId !== jumpPointerId) return;
      jumpPointerId = null;
      touchAdapter.setVirtualJump(false);
    };
    jumpBtn.addEventListener('pointerup', releaseJump);
    jumpBtn.addEventListener('pointercancel', releaseJump);

    actionPad.append(interactBtn, mineBtn, jumpBtn);
    wrapper.append(dpad, actionPad);
    return wrapper;
  }
}
