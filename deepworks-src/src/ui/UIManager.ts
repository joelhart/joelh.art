import { getLayoutProfile, type LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type { GameStateId, PlatformDimensions } from '../data/types/common';
import type { GameManager } from '../game/GameManager';
import type { WorldHudDiagnostics } from '../scenes/GameScene';
import { readPlatformDimensions } from '../utils/PlatformDetector';
import { BlueprintPanel } from './BlueprintPanel';
import { BuildingPanel } from './BuildingPanel';
import { ContextualInspectorPanel } from './ContextualInspectorPanel';
import { EnvironmentPanel, type EnvironmentPanelTab } from './EnvironmentPanel';
import { FactoryPanel } from './FactoryPanel';
import { HUD } from './HUD';
import { InventoryPanel, type InventoryPanelTab } from './InventoryPanel';
import { ItemRecipeInspectorModal } from './ItemRecipeInspectorModal';
import { MachinePanel } from './MachinePanel';
import { MenuManager } from './MenuManager';
import { ResearchPanel, type ResearchPanelTab } from './ResearchPanel';
import { UtilitiesPanel, type UtilitiesPanelTab } from './UtilitiesPanel';

export class UIManager {
  private readonly app: GameManager;
  private readonly uiRoot: HTMLElement;
  private readonly hostRoot: HTMLElement;
  private readonly menu: MenuManager;
  private readonly hud: HUD;
  private readonly contextualInspector: ContextualInspectorPanel;
  private readonly inventoryPanel: InventoryPanel;
  private readonly buildingPanel: BuildingPanel;
  private readonly machinePanel: MachinePanel;
  private readonly techModal: ResearchPanel;
  private readonly factoryPanel: FactoryPanel;
  private readonly blueprintPanel: BlueprintPanel;
  private readonly utilitiesPanel: UtilitiesPanel;
  private readonly environmentPanel: EnvironmentPanel;
  private readonly itemInspector: ItemRecipeInspectorModal;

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
    this.contextualInspector = new ContextualInspectorPanel(app, uiRoot);
    this.inventoryPanel = new InventoryPanel(app, uiRoot);
    this.buildingPanel = new BuildingPanel(app, uiRoot);
    this.machinePanel = new MachinePanel(app, uiRoot);
    this.techModal = new ResearchPanel(app, uiRoot);
    this.factoryPanel = new FactoryPanel(app, uiRoot);
    this.blueprintPanel = new BlueprintPanel(app, uiRoot);
    this.utilitiesPanel = new UtilitiesPanel(app, uiRoot);
    this.environmentPanel = new EnvironmentPanel(app, uiRoot);
    this.itemInspector = new ItemRecipeInspectorModal(app, uiRoot);

    this.applyPlatformDataset();
    window.addEventListener('resize', this.handleWindowResize);
    window.addEventListener('orientationchange', this.handleWindowResize);

    this.app.events.on('app:state-changed', ({ current }) => this.syncStateViews(current));
    this.app.events.on('settings:updated', (settings) => {
      this.hud.refreshLayout(this.layoutProfile, settings, this.platform.hasTouch);
    });
    this.app.events.on('ui:modal-toggled', ({ open }) => {
      this.app.input.setUiBlocksGameplay(open);
      this.contextualInspector.refresh();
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
    return (
      this.menu.isModalOpen() ||
      this.inventoryPanel.isOpen() ||
      this.buildingPanel.isOpen() ||
      this.machinePanel.isOpen() ||
      this.techModal.isOpen() ||
      this.factoryPanel.isOpen() ||
      this.blueprintPanel.isOpen() ||
      this.utilitiesPanel.isOpen() ||
      this.environmentPanel.isOpen() ||
      this.itemInspector.isOpen()
    );
  }

  closeModal(): void {
    if (this.itemInspector.isOpen()) {
      this.itemInspector.close();
      return;
    }
    this.utilitiesPanel.close();
    this.environmentPanel.close();
    this.blueprintPanel.close();
    this.factoryPanel.close();
    this.techModal.close();
    this.machinePanel.close();
    this.inventoryPanel.close();
    this.buildingPanel.close();
    this.menu.closeModal();
  }

  closeAllModals(): void {
    this.itemInspector.close();
    this.utilitiesPanel.close();
    this.environmentPanel.close();
    this.blueprintPanel.close();
    this.factoryPanel.close();
    this.techModal.close();
    this.machinePanel.close();
    this.inventoryPanel.close();
    this.buildingPanel.close();
    this.menu.closeModal();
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

  openMachineModal(objectId: string): void {
    this.menu.closeModal();
    this.inventoryPanel.close();
    this.buildingPanel.close();
    this.machinePanel.openMachine(objectId);
  }

  closeMachineModal(): void {
    this.machinePanel.close();
  }

  refreshMachineModalIfOpen(): void {
    this.machinePanel.refreshLive();
  }

  openTechModal(tab: ResearchPanelTab = 'tree'): void {
    this.menu.closeModal();
    this.inventoryPanel.close();
    this.buildingPanel.close();
    this.machinePanel.close();
    this.techModal.openPanel(tab);
  }

  toggleTechModal(): void {
    this.app.audio.playUiClick();
    if (this.techModal.isOpen()) {
      this.techModal.close();
    } else {
      this.openTechModal('tree');
    }
  }

  refreshTechModalIfOpen(): void {
    this.techModal.refresh();
  }

  tickResearchModalLive(dt: number): void {
    this.techModal.tickLive(dt);
  }

  openFactoryModal(tab: 'overview' | 'logistics' | 'diagnostics' = 'overview'): void {
    this.closeAllModals();
    this.factoryPanel.openPanel(tab);
  }

  toggleFactoryModal(): void {
    this.app.audio.playUiClick();
    if (this.factoryPanel.isOpen()) {
      this.factoryPanel.close();
    } else {
      this.openFactoryModal('overview');
    }
  }

  tickFactoryModalLive(dt: number): void {
    this.factoryPanel.tickLive(dt);
  }

  openBlueprintModal(): void {
    this.closeAllModals();
    this.blueprintPanel.openPanel();
  }

  toggleBlueprintModal(): void {
    this.app.audio.playUiClick();
    if (this.blueprintPanel.isOpen()) {
      this.blueprintPanel.close();
    } else {
      this.openBlueprintModal();
    }
  }

  openUtilitiesModal(tab: UtilitiesPanelTab = 'power'): void {
    this.closeAllModals();
    this.utilitiesPanel.openPanel(tab);
  }

  toggleUtilitiesModal(): void {
    this.app.audio.playUiClick();
    if (this.utilitiesPanel.isOpen()) {
      this.utilitiesPanel.close();
    } else {
      this.openUtilitiesModal('power');
    }
  }

  tickUtilitiesModalLive(dt: number): void {
    this.utilitiesPanel.tickLive(dt);
  }

  openEnvironmentModal(tab: EnvironmentPanelTab = 'hazards'): void {
    this.closeAllModals();
    this.environmentPanel.openPanel(tab);
  }

  toggleEnvironmentModal(): void {
    this.app.audio.playUiClick();
    if (this.environmentPanel.isOpen()) {
      this.environmentPanel.close();
    } else {
      this.openEnvironmentModal('hazards');
    }
  }

  tickEnvironmentModalLive(dt: number): void {
    this.environmentPanel.tickLive(dt);
  }

  refreshContextualInspector(): void {
    this.contextualInspector.refresh();
  }

  openItemRecipeInspector(itemId: string): void {
    this.itemInspector.openItem(itemId, !this.itemInspector.isOpen());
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
      this.itemInspector.close();
      this.utilitiesPanel.close();
      this.environmentPanel.close();
      this.blueprintPanel.close();
      this.factoryPanel.close();
      this.techModal.close();
      this.machinePanel.close();
      this.inventoryPanel.close();
      this.buildingPanel.close();
      this.contextualInspector.hide();
      this.hud.hide();
      this.menu.showTitleMenu(this.layoutProfile);
    } else if (state === 'WORLD_EXPLORE') {
      this.menu.hideTitleMenu();
      this.hud.show(this.layoutProfile, this.app.getSettings(), this.platform.hasTouch);
      this.contextualInspector.show();
    } else {
      this.itemInspector.close();
      this.utilitiesPanel.close();
      this.environmentPanel.close();
      this.blueprintPanel.close();
      this.factoryPanel.close();
      this.techModal.close();
      this.machinePanel.close();
      this.inventoryPanel.close();
      this.buildingPanel.close();
      this.contextualInspector.hide();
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
    this.contextualInspector.refresh();
    this.inventoryPanel.refresh();
    this.buildingPanel.refresh();
    this.machinePanel.refreshLive();
    this.techModal.refresh();
    this.factoryPanel.refresh();
    this.blueprintPanel.refresh();
    this.utilitiesPanel.refresh();
    this.environmentPanel.refresh();
    this.itemInspector.refresh();
  };

  private applyPlatformDataset(): void {
    this.hostRoot.dataset.viewportProfile = this.platform.profile;
    this.hostRoot.dataset.touchCapable = String(this.platform.hasTouch);
  }
}
