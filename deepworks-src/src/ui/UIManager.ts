import { getLayoutProfile, type LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type { GameStateId, PlatformDimensions } from '../data/types/common';
import type { GameManager } from '../game/GameManager';
import type { WorldHudDiagnostics } from '../scenes/GameScene';
import { readPlatformDimensions } from '../utils/PlatformDetector';
import { BuildingPanel } from './BuildingPanel';
import { HUD } from './HUD';
import { InventoryPanel, type InventoryPanelTab } from './InventoryPanel';
import { MenuManager } from './MenuManager';

export class UIManager {
  private readonly app: GameManager;
  private readonly uiRoot: HTMLElement;
  private readonly hostRoot: HTMLElement;
  private readonly menu: MenuManager;
  private readonly hud: HUD;
  private readonly inventoryPanel: InventoryPanel;
  private readonly buildingPanel: BuildingPanel;

  private platform: PlatformDimensions;
  private layoutProfile: LayoutProfileConfig;
  private errorBanner: HTMLElement | null = null;

  constructor(app: GameManager, hostRoot: HTMLElement, uiRoot: HTMLElement) {
    this.app = app;
    this.hostRoot = hostRoot;
    this.uiRoot = uiRoot;
    this.platform = readPlatformDimensions();
    this.layoutProfile = getLayoutProfile(this.platform.profile);

    this.menu = new MenuManager(app, uiRoot);
    this.hud = new HUD(app, uiRoot);
    this.inventoryPanel = new InventoryPanel(app, uiRoot);
    this.buildingPanel = new BuildingPanel(app, uiRoot);

    this.applyPlatformDataset();
    window.addEventListener('resize', this.handleWindowResize);
    window.addEventListener('orientationchange', this.handleWindowResize);

    this.app.events.on('app:state-changed', ({ current }) => this.syncStateViews(current));
    this.app.events.on('settings:updated', (settings) => {
      this.hud.refreshLayout(this.layoutProfile, settings, this.platform.hasTouch);
    });
    this.app.events.on('ui:modal-toggled', ({ open }) => {
      this.app.input.setUiBlocksGameplay(open);
    });
    this.app.events.on('input:action-triggered', ({ action }) => {
      if (action === 'pause-menu' && this.app.getState() === 'MAIN_MENU' && this.isModalOpen()) {
        this.closeModal();
      }
    });
  }

  getPlatformDimensions(): PlatformDimensions {
    return this.platform;
  }

  getLayoutProfile(): LayoutProfileConfig {
    return this.layoutProfile;
  }

  openSettingsModal(): void {
    this.menu.openSettingsModal();
  }

  isModalOpen(): boolean {
    return this.menu.isModalOpen() || this.inventoryPanel.isOpen() || this.buildingPanel.isOpen();
  }

  closeModal(): void {
    this.inventoryPanel.close();
    this.buildingPanel.close();
    this.menu.closeModal();
  }

  closeAllModals(): void {
    this.closeModal();
  }

  isInventoryModalOpen(): boolean {
    return this.inventoryPanel.isOpen();
  }

  openInventoryModal(tab: InventoryPanelTab = 'inventory'): void {
    this.menu.closeModal();
    this.buildingPanel.close();
    this.inventoryPanel.openPanel(tab);
  }

  openStorageCrateModal(crateId: string): void {
    this.menu.closeModal();
    this.buildingPanel.close();
    this.inventoryPanel.openPanel('storage', crateId);
  }

  toggleInventoryModal(tab: InventoryPanelTab = 'inventory'): void {
    this.app.audio.playUiClick();
    if (this.inventoryPanel.isOpen()) {
      this.inventoryPanel.close();
    } else {
      this.openInventoryModal(tab);
    }
  }

  closeInventoryModal(): void {
    this.inventoryPanel.close();
  }

  refreshInventoryModalIfOpen(): void {
    this.inventoryPanel.refresh();
  }

  isBuildingModalOpen(): boolean {
    return this.buildingPanel.isOpen();
  }

  openBuildingModal(): void {
    this.menu.closeModal();
    this.inventoryPanel.close();
    this.buildingPanel.openPanel();
  }

  toggleBuildingModal(): void {
    this.app.audio.playUiClick();
    if (this.buildingPanel.isOpen()) {
      this.buildingPanel.close();
    } else {
      this.openBuildingModal();
    }
  }

  closeBuildingModal(): void {
    this.buildingPanel.close();
  }

  refreshBuildingModalIfOpen(): void {
    this.buildingPanel.refresh();
  }

  toggleDevInspector(): void {
    this.hud.toggleDevInspector(this.layoutProfile, this.app.getSettings(), this.platform.hasTouch);
  }

  toggleMapDrawer(): void {
    this.hud.toggleMapDrawer(this.layoutProfile, this.app.getSettings(), this.platform.hasTouch);
  }

  updateHud(diag: WorldHudDiagnostics, cursorWorldX: number, cursorWorldY: number): void {
    this.hud.updateMetrics(diag, cursorWorldX, cursorWorldY);
  }

  showErrorBanner(message: string): void {
    if (!this.errorBanner) {
      this.errorBanner = document.createElement('div');
      this.errorBanner.className =
        'pointer-events-auto fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-lg border border-rose-500/50 bg-rose-950/90 px-4 py-2.5 text-xs text-rose-100 shadow-lg max-w-md text-center';
      this.uiRoot.appendChild(this.errorBanner);
    }
    this.errorBanner.textContent = message;
  }

  destroy(): void {
    window.removeEventListener('resize', this.handleWindowResize);
    window.removeEventListener('orientationchange', this.handleWindowResize);
  }

  private syncStateViews(state: GameStateId): void {
    if (state === 'MAIN_MENU') {
      this.inventoryPanel.close();
      this.buildingPanel.close();
      this.hud.hide();
      this.menu.showTitleMenu(this.layoutProfile);
    } else if (state === 'WORLD_EXPLORE') {
      this.menu.hideTitleMenu();
      this.hud.show(this.layoutProfile, this.app.getSettings(), this.platform.hasTouch);
    } else {
      this.inventoryPanel.close();
      this.buildingPanel.close();
      this.menu.hideTitleMenu();
      this.hud.hide();
    }
  }

  private readonly handleWindowResize = (): void => {
    this.platform = readPlatformDimensions();
    this.layoutProfile = getLayoutProfile(this.platform.profile);
    this.applyPlatformDataset();

    this.app.events.emit('platform:resized', this.platform);
    this.menu.refreshLayout(this.layoutProfile);
    this.hud.refreshLayout(this.layoutProfile, this.app.getSettings(), this.platform.hasTouch);
    this.inventoryPanel.refresh();
    this.buildingPanel.refresh();
  };

  private applyPlatformDataset(): void {
    this.hostRoot.dataset.viewportProfile = this.platform.profile;
    this.hostRoot.dataset.touchCapable = String(this.platform.hasTouch);
  }
}
