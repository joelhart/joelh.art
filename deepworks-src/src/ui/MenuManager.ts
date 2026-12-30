import type { LayoutProfileConfig } from '../data/registries/LayoutProfiles';
import type {
  RendererPreference,
  TouchControlsMode,
  TouchLayoutPreset,
  UserSettings,
} from '../data/types/settings';
import { WORLD_SIZE_PRESETS, type WorldSizePreset } from '../data/types/world';
import type { GameManager } from '../game/GameManager';

type ActiveModal = 'none' | 'new-world' | 'load-world' | 'settings';

export class MenuManager {
  private readonly app: GameManager;
  private readonly root: HTMLElement;
  private menuVisible = false;
  private activeModal: ActiveModal = 'none';
  private currentProfile: LayoutProfileConfig | null = null;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.root = document.createElement('div');
    this.root.className = 'hidden pointer-events-none fixed inset-0 z-30 flex flex-col dw-safe-inset';
    container.appendChild(this.root);
  }

  showTitleMenu(profile: LayoutProfileConfig): void {
    this.menuVisible = true;
    this.currentProfile = profile;
    this.root.classList.remove('hidden');
    this.render();
  }

  hideTitleMenu(): void {
    this.menuVisible = false;
    this.activeModal = 'none';
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  openSettingsModal(): void {
    this.activeModal = 'settings';
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'settings' });
    this.root.classList.remove('hidden');
    this.render();
  }

  isModalOpen(): boolean {
    return this.activeModal !== 'none';
  }

  closeModal(): void {
    this.activeModal = 'none';
    this.app.events.emit('ui:modal-toggled', { open: false, modalId: null });
    if (!this.menuVisible) {
      this.root.classList.add('hidden');
      this.root.replaceChildren();
      return;
    }
    this.render();
  }

  refreshLayout(profile: LayoutProfileConfig): void {
    this.currentProfile = profile;
    if (!this.menuVisible && this.activeModal === 'none') return;
    this.render();
  }

  private render(): void {
    if (!this.currentProfile) return;
    this.root.replaceChildren();

    if (this.menuVisible) {
      const shell = this.buildTitleShell(this.currentProfile);
      this.root.appendChild(shell);
    }

    if (this.activeModal !== 'none') {
      const modal = this.buildModalOverlay(this.currentProfile);
      this.root.appendChild(modal);
    }
  }

  private buildTitleShell(profile: LayoutProfileConfig): HTMLElement {
    const container = document.createElement('div');
    const arrangement = profile.menuArrangement;

    if (arrangement === 'two-column-compact') {
      container.className = 'w-full h-full max-w-5xl mx-auto grid grid-cols-12 items-center gap-4';
    } else if (arrangement === 'bottom-stack') {
      container.className = 'w-full h-full max-w-md mx-auto flex flex-col justify-end pb-3';
    } else {
      container.className = 'w-full h-full max-w-6xl mx-auto flex flex-col justify-center';
    }

    const menuColumn = document.createElement('div');
    if (arrangement === 'two-column-compact') {
      menuColumn.className = 'col-span-6 pointer-events-auto dw-panel rounded-xl p-4 space-y-3';
    } else if (arrangement === 'bottom-stack') {
      menuColumn.className = 'pointer-events-auto dw-panel rounded-xl p-5 space-y-4 w-full';
    } else {
      menuColumn.className = 'pointer-events-auto dw-panel rounded-xl p-7 space-y-6 w-full max-w-[420px]';
    }

    const stopTouch = (el: HTMLElement): void => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    };
    stopTouch(menuColumn);

    const header = document.createElement('div');
    header.className = arrangement === 'two-column-compact' ? 'space-y-1' : 'space-y-2';

    const subtitle = document.createElement('p');
    subtitle.className = 'text-xs font-medium tracking-wide text-amber-400';
    subtitle.textContent = 'Subterranean Exploration & Factory Automation';

    const title = document.createElement('h1');
    title.className =
      arrangement === 'two-column-compact'
        ? 'dw-display text-3xl font-bold tracking-tight text-white'
        : 'dw-display text-4xl sm:text-5xl font-bold tracking-tight text-white';
    title.textContent = 'Deepworks';

    header.append(subtitle, title);

    const nav = document.createElement('div');
    nav.className = arrangement === 'two-column-compact' ? 'grid grid-cols-2 gap-2' : 'space-y-2.5';

    const newWorldBtn = document.createElement('button');
    newWorldBtn.type = 'button';
    newWorldBtn.style.minHeight = `${profile.minButtonHeightPx}px`;
    newWorldBtn.className = `dw-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap cursor-pointer ${
      arrangement === 'two-column-compact' ? 'col-span-2' : ''
    }`;
    newWorldBtn.textContent = 'New World';
    newWorldBtn.onclick = () => {
      this.app.audio.playUiConfirm();
      this.openModal('new-world');
    };

    const loadWorldBtn = document.createElement('button');
    loadWorldBtn.type = 'button';
    loadWorldBtn.style.minHeight = `${profile.minButtonHeightPx}px`;
    loadWorldBtn.className =
      'dw-btn-secondary w-full rounded-lg px-4 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer';
    loadWorldBtn.textContent = 'Load World';
    loadWorldBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.openModal('load-world');
    };

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.style.minHeight = `${profile.minButtonHeightPx}px`;
    settingsBtn.className =
      'dw-btn-secondary w-full rounded-lg px-4 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer';
    settingsBtn.textContent = 'Settings';
    settingsBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.openModal('settings');
    };

    nav.append(newWorldBtn, loadWorldBtn, settingsBtn);

    const footer = document.createElement('div');
    footer.className =
      'pt-3 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400';

    const quickExploreBtn = document.createElement('button');
    quickExploreBtn.type = 'button';
    quickExploreBtn.className =
      'text-slate-300 hover:text-amber-400 transition-colors font-medium whitespace-nowrap cursor-pointer py-1';
    quickExploreBtn.textContent = 'Quick Explore';
    quickExploreBtn.onclick = () => {
      this.app.audio.playUiConfirm();
      void this.app.enterQuickExplore();
    };

    const libLink = document.createElement('a');
    libLink.href = '../games/';
    libLink.className = 'text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap py-1';
    libLink.textContent = 'Game Library';

    footer.append(quickExploreBtn, libLink);
    menuColumn.append(header, nav, footer);

    if (arrangement === 'two-column-compact') {
      const rightOverview = document.createElement('div');
      rightOverview.className =
        'col-span-6 pointer-events-auto dw-panel rounded-xl p-4 space-y-2.5 text-xs text-slate-300';
      stopTouch(rightOverview);

      const h2 = document.createElement('h2');
      h2.className = 'dw-display text-base font-semibold text-white';
      h2.textContent = 'Characterless Underground Factory';

      const desc = document.createElement('p');
      desc.className = 'text-slate-400 leading-relaxed';
      desc.textContent =
        'Command excavation orders, scan eight subterranean biomes, automate conveyors, power grids, pipelines, defenses, and a six-tier research tree.';

      const meta = document.createElement('div');
      meta.className = 'pt-1 text-[11px] text-slate-400';
      const caps = this.app.rendering.getCapabilities();
      meta.textContent = `${caps.backend} Renderer · Active-Play Simulation · Local IndexedDB Saves`;

      rightOverview.append(h2, desc, meta);
      container.append(menuColumn, rightOverview);
    } else {
      container.appendChild(menuColumn);
    }

    return container;
  }

  private openModal(modal: Exclude<ActiveModal, 'none'>): void {
    this.activeModal = modal;
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: modal });
    this.render();
  }

  private buildModalOverlay(profile: LayoutProfileConfig): HTMLElement {
    const backdrop = document.createElement('div');
    backdrop.className =
      'pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4';
    backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) {
        this.closeModal();
      }
    });
    backdrop.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const card = document.createElement('div');
    card.style.maxWidth = `${profile.maxModalWidthPx}px`;
    card.className =
      'w-full max-h-[86vh] flex flex-col rounded-xl border border-slate-700/80 bg-[#151a23] shadow-2xl overflow-hidden';

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800';

    const title = document.createElement('h2');
    title.className = 'dw-display text-lg font-semibold text-white';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className =
      'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer min-h-[38px]';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.closeModal();
    };

    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'p-5 overflow-y-auto space-y-4 text-sm text-slate-300';

    if (this.activeModal === 'new-world') {
      title.textContent = 'Create New World';
      this.populateNewWorldBody(body);
    } else if (this.activeModal === 'load-world') {
      title.textContent = 'Load Saved World';
      void this.populateLoadWorldBody(body);
    } else if (this.activeModal === 'settings') {
      title.textContent = 'Settings';
      this.populateSettingsBody(body);
    }

    card.append(header, body);
    backdrop.appendChild(card);
    return backdrop;
  }

  private populateNewWorldBody(body: HTMLElement): void {
    const inputClass =
      'w-full rounded-lg border border-slate-700 bg-[#0c0f14] px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400 min-h-[40px]';

    let selectedPreset: WorldSizePreset = 'standard';

    const nameGroup = document.createElement('div');
    nameGroup.className = 'space-y-1.5';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'block text-xs font-medium text-slate-200';
    nameLabel.textContent = 'World Name';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 40;
    nameInput.value = 'Deepworks Frontier';
    nameInput.placeholder = 'Enter world name…';
    nameInput.className = inputClass;
    nameGroup.append(nameLabel, nameInput);

    const seedGroup = document.createElement('div');
    seedGroup.className = 'space-y-1.5';
    const seedLabel = document.createElement('label');
    seedLabel.className = 'block text-xs font-medium text-slate-200';
    seedLabel.textContent = 'World Seed';
    const seedRow = document.createElement('div');
    seedRow.className = 'flex items-center gap-2';
    const seedInput = document.createElement('input');
    seedInput.type = 'number';
    seedInput.min = '1';
    seedInput.max = '999999999';
    seedInput.value = String(Math.floor(100000 + Math.random() * 899999));
    seedInput.className = `${inputClass} dw-mono`;

    const randBtn = document.createElement('button');
    randBtn.type = 'button';
    randBtn.className =
      'dw-btn-secondary rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer min-h-[40px]';
    randBtn.textContent = 'Randomize';
    randBtn.onclick = () => {
      this.app.audio.playUiClick();
      seedInput.value = String(Math.floor(100000 + Math.random() * 899999));
    };
    seedRow.append(seedInput, randBtn);
    seedGroup.append(seedLabel, seedRow);

    const sizeGroup = document.createElement('div');
    sizeGroup.className = 'space-y-1.5';
    const sizeLabel = document.createElement('div');
    sizeLabel.className = 'text-xs font-medium text-slate-200';
    sizeLabel.textContent = 'World Dimensions';
    const presetGrid = document.createElement('div');
    presetGrid.className = 'grid grid-cols-2 gap-2';

    const presetButtons = new Map<WorldSizePreset, HTMLButtonElement>();
    const updatePresetStyles = (): void => {
      for (const [key, btn] of presetButtons.entries()) {
        const active = key === selectedPreset;
        btn.className = active
          ? 'rounded-lg border border-amber-400 bg-amber-500/15 p-2.5 text-left transition-colors cursor-pointer'
          : 'rounded-lg border border-slate-700/80 bg-[#0f131b] hover:border-slate-500 p-2.5 text-left transition-colors cursor-pointer';
      }
    };

    (Object.keys(WORLD_SIZE_PRESETS) as WorldSizePreset[]).forEach((presetKey) => {
      const info = WORLD_SIZE_PRESETS[presetKey];
      const btn = document.createElement('button');
      btn.type = 'button';

      const top = document.createElement('div');
      top.className = 'text-xs font-semibold text-white';
      top.textContent = info.label;

      const sub = document.createElement('div');
      sub.className = 'text-[11px] text-slate-400 dw-mono mt-0.5';
      sub.textContent = `${info.widthTiles} × ${info.heightTiles}`;

      btn.append(top, sub);
      btn.onclick = () => {
        this.app.audio.playUiClick();
        selectedPreset = presetKey;
        updatePresetStyles();
      };
      presetButtons.set(presetKey, btn);
      presetGrid.appendChild(btn);
    });
    updatePresetStyles();
    sizeGroup.append(sizeLabel, presetGrid);

    const actionRow = document.createElement('div');
    actionRow.className = 'pt-2 flex flex-wrap items-center justify-end gap-2';

    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className =
      'dw-btn-primary rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[44px]';
    createBtn.textContent = 'Create & Explore World';
    createBtn.onclick = () => {
      createBtn.disabled = true;
      createBtn.textContent = 'Generating Spawn…';
      this.app.audio.playUiConfirm();
      const parsedSeed = parseInt(seedInput.value, 10);
      const seed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : 482713;
      this.closeModal();
      void this.app.createAndEnterWorld({
        name: nameInput.value.trim() || 'Deepworks Frontier',
        seed,
        sizePreset: selectedPreset,
      });
    };

    actionRow.appendChild(createBtn);
    body.append(nameGroup, seedGroup, sizeGroup, actionRow);
  }

  private async populateLoadWorldBody(body: HTMLElement): Promise<void> {
    const loading = document.createElement('p');
    loading.className = 'text-xs text-slate-400';
    loading.textContent = 'Loading saved worlds from IndexedDB…';
    body.appendChild(loading);

    const [worldsRes, caps] = await Promise.all([
      this.app.saveManager.listWorlds(),
      this.app.saveManager.initialize(),
    ]);

    body.replaceChildren();

    if (!caps.ok) {
      const warn = document.createElement('p');
      warn.className = 'text-xs text-amber-300';
      warn.textContent = caps.error ?? 'IndexedDB persistence unavailable.';
      body.appendChild(warn);
      return;
    }

    const worlds = worldsRes.ok && worldsRes.data ? worldsRes.data : [];

    if (worlds.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'rounded-lg border border-slate-800 bg-[#0f131b] p-4 text-center space-y-3';

      const msg = document.createElement('p');
      msg.className = 'text-xs text-slate-400';
      msg.textContent = 'No saved subterranean worlds yet. Create a new world to start exploring.';

      const newBtn = document.createElement('button');
      newBtn.type = 'button';
      newBtn.className =
        'dw-btn-primary rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[42px]';
      newBtn.textContent = 'Create New World';
      newBtn.onclick = () => {
        this.app.audio.playUiConfirm();
        this.openModal('new-world');
      };

      emptyBox.append(msg, newBtn);
      body.appendChild(emptyBox);
      return;
    }

    const list = document.createElement('div');
    list.className = 'space-y-2.5';

    for (const world of worlds) {
      const row = document.createElement('div');
      row.className =
        'rounded-lg border border-slate-800 bg-[#0f131b] p-3.5 flex flex-wrap items-center justify-between gap-3';

      const info = document.createElement('div');
      info.className = 'min-w-0 space-y-1';

      const title = document.createElement('div');
      title.className = 'text-sm font-semibold text-white truncate';
      title.textContent = world.name;

      const presetInfo = WORLD_SIZE_PRESETS[world.sizePreset] ?? WORLD_SIZE_PRESETS.standard;
      const meta = document.createElement('div');
      meta.className = 'text-[11px] text-slate-400 dw-mono';
      meta.textContent = `Seed ${world.seed} · ${presetInfo.widthTiles}×${presetInfo.heightTiles} · ${world.discoveredChunkCount} chunks · ${world.modifiedChunkCount} edited`;

      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-2 shrink-0';

      let confirmingDelete = false;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className =
        'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer min-h-[40px]';
      delBtn.textContent = 'Delete';
      delBtn.onclick = () => {
        if (!confirmingDelete) {
          confirmingDelete = true;
          delBtn.textContent = 'Confirm?';
          delBtn.className =
            'rounded-lg border border-rose-500/70 bg-rose-950/80 px-3 py-1.5 text-xs font-semibold text-rose-200 whitespace-nowrap cursor-pointer min-h-[40px]';
          return;
        }
        delBtn.disabled = true;
        void this.app.saveManager.deleteWorld(world.id).then(() => {
          this.app.audio.playUiClick();
          void this.populateLoadWorldBody(body);
        });
      };

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className =
        'dw-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px]';
      loadBtn.textContent = 'Load';
      loadBtn.onclick = () => {
        loadBtn.disabled = true;
        this.app.audio.playUiConfirm();
        this.closeModal();
        void this.app.loadAndEnterWorld(world.id);
      };

      actions.append(delBtn, loadBtn);
      row.append(info, actions);
      list.appendChild(row);
    }

    body.appendChild(list);
  }

  private populateSettingsBody(body: HTMLElement): void {
    const settings: UserSettings = { ...this.app.getSettings() };
    const caps = this.app.rendering.getCapabilities();

    const makeRow = (labelText: string, helpText: string, control: HTMLElement): HTMLElement => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-4 py-2 border-b border-slate-800/80';
      const left = document.createElement('div');
      left.className = 'min-w-0';
      const lbl = document.createElement('div');
      lbl.className = 'text-xs font-medium text-slate-100';
      lbl.textContent = labelText;
      const help = document.createElement('div');
      help.className = 'text-[11px] text-slate-400';
      help.textContent = helpText;
      left.append(lbl, help);
      row.append(left, control);
      return row;
    };

    const selectClass =
      'rounded-lg border border-slate-700 bg-[#0c0f14] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400 min-h-[38px]';

    const rendererSel = document.createElement('select');
    rendererSel.className = selectClass;
    (
      [
        ['auto', 'Auto (WebGL + Canvas)'],
        ['webgl', 'WebGL'],
        ['canvas', 'Canvas'],
      ] as Array<[RendererPreference, string]>
    ).forEach(([val, text]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      opt.selected = settings.rendererPreference === val;
      rendererSel.appendChild(opt);
    });
    rendererSel.onchange = () => {
      settings.rendererPreference = rendererSel.value as RendererPreference;
      void this.app.updateSettings(settings);
    };

    const zoomWrap = document.createElement('div');
    zoomWrap.className = 'flex items-center gap-2';
    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'dw-mono text-xs text-slate-200 w-10 text-center';
    zoomLabel.textContent = `${settings.defaultZoom.toFixed(2)}×`;

    const zoomMinus = document.createElement('button');
    zoomMinus.type = 'button';
    zoomMinus.className = 'dw-btn-secondary rounded px-2.5 py-1 text-xs font-bold cursor-pointer';
    zoomMinus.textContent = '−';
    zoomMinus.onclick = () => {
      settings.defaultZoom = Math.max(1, Math.round((settings.defaultZoom - 0.25) * 100) / 100);
      zoomLabel.textContent = `${settings.defaultZoom.toFixed(2)}×`;
      this.app.camera.setZoom(settings.defaultZoom, true);
      void this.app.updateSettings(settings);
    };

    const zoomPlus = document.createElement('button');
    zoomPlus.type = 'button';
    zoomPlus.className = 'dw-btn-secondary rounded px-2.5 py-1 text-xs font-bold cursor-pointer';
    zoomPlus.textContent = '+';
    zoomPlus.onclick = () => {
      settings.defaultZoom = Math.min(4, Math.round((settings.defaultZoom + 0.25) * 100) / 100);
      zoomLabel.textContent = `${settings.defaultZoom.toFixed(2)}×`;
      this.app.camera.setZoom(settings.defaultZoom, true);
      void this.app.updateSettings(settings);
    };
    zoomWrap.append(zoomMinus, zoomLabel, zoomPlus);

    const touchSel = document.createElement('select');
    touchSel.className = selectClass;
    (
      [
        ['auto', 'Auto-detect'],
        ['always', 'Always Show'],
        ['off', 'Off'],
      ] as Array<[TouchControlsMode, string]>
    ).forEach(([val, text]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      opt.selected = settings.touchControlsMode === val;
      touchSel.appendChild(opt);
    });
    touchSel.onchange = () => {
      settings.touchControlsMode = touchSel.value as TouchControlsMode;
      void this.app.updateSettings(settings);
    };

    const layoutSel = document.createElement('select');
    layoutSel.className = selectClass;
    (
      [
        ['split', 'Standard Split'],
        ['compact', 'Compact'],
        ['left-handed', 'Left-Handed'],
      ] as Array<[TouchLayoutPreset, string]>
    ).forEach(([val, text]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      opt.selected = settings.touchLayoutPreset === val;
      layoutSel.appendChild(opt);
    });
    layoutSel.onchange = () => {
      settings.touchLayoutPreset = layoutSel.value as TouchLayoutPreset;
      void this.app.updateSettings(settings);
    };

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px]';
    muteBtn.textContent = settings.muted ? 'Muted' : 'Audio On';
    muteBtn.onclick = () => {
      settings.muted = !settings.muted;
      muteBtn.textContent = settings.muted ? 'Muted' : 'Audio On';
      void this.app.updateSettings(settings);
    };

    const motionBtn = document.createElement('button');
    motionBtn.type = 'button';
    motionBtn.className = 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px]';
    motionBtn.textContent = settings.reducedMotion ? 'Reduced' : 'Standard';
    motionBtn.onclick = () => {
      settings.reducedMotion = !settings.reducedMotion;
      motionBtn.textContent = settings.reducedMotion ? 'Reduced' : 'Standard';
      void this.app.updateSettings(settings);
    };

    const devBtn = document.createElement('button');
    devBtn.type = 'button';
    devBtn.className = settings.developerToolsEnabled
      ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer min-h-[38px]'
      : 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px]';
    devBtn.textContent = settings.developerToolsEnabled ? 'Enabled' : 'Hidden';
    devBtn.onclick = () => {
      settings.developerToolsEnabled = !settings.developerToolsEnabled;
      devBtn.textContent = settings.developerToolsEnabled ? 'Enabled' : 'Hidden';
      devBtn.className = settings.developerToolsEnabled
        ? 'rounded-lg border border-amber-400 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer min-h-[38px]'
        : 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px]';
      void this.app.updateSettings(settings);
    };

    const unlimitedControl = document.createElement('div');
    unlimitedControl.className = 'flex flex-col items-end gap-1';

    if (settings.unlimitedResourcesUnlocked) {
      const unlimBtn = document.createElement('button');
      unlimBtn.type = 'button';
      unlimBtn.className = settings.unlimitedResourcesEnabled
        ? 'rounded-lg border border-amber-400 bg-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer min-h-[38px] whitespace-nowrap'
        : 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px] whitespace-nowrap';
      unlimBtn.textContent = settings.unlimitedResourcesEnabled ? 'Unlimited: ON' : 'Unlimited: OFF';
      unlimBtn.onclick = () => {
        void this.app.toggleUnlimitedResources().then(() => {
          this.app.audio.playUiConfirm();
          this.render();
        });
      };
      unlimitedControl.appendChild(unlimBtn);
    } else {
      const lockRow = document.createElement('div');
      lockRow.className = 'flex items-center gap-1.5';
      const pwdInput = document.createElement('input');
      pwdInput.type = 'password';
      pwdInput.placeholder = 'Password';
      pwdInput.className =
        'w-28 rounded-lg border border-slate-700 bg-[#0c0f14] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400 min-h-[38px]';
      const unlockBtn = document.createElement('button');
      unlockBtn.type = 'button';
      unlockBtn.className =
        'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px] whitespace-nowrap';
      unlockBtn.textContent = 'Unlock';

      const errNote = document.createElement('div');
      errNote.className = 'hidden text-[11px] text-rose-400';

      const tryUnlock = (): void => {
        void this.app.unlockUnlimitedResources(pwdInput.value).then((ok) => {
          if (ok) {
            this.app.audio.playUiConfirm();
            this.render();
          } else {
            errNote.textContent = 'Incorrect password';
            errNote.classList.remove('hidden');
          }
        });
      };

      unlockBtn.onclick = tryUnlock;
      pwdInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') tryUnlock();
      });

      lockRow.append(pwdInput, unlockBtn);
      unlimitedControl.append(lockRow, errNote);
    }

    const makeSlider = (
      label: string,
      value: number,
      onChange: (nextVal: number) => void
    ): HTMLElement => {
      const wrap = document.createElement('div');
      wrap.className = 'flex items-center gap-2';
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.step = '5';
      slider.value = String(Math.round(value * 100));
      slider.setAttribute('aria-label', label);
      slider.className = 'w-24 sm:w-28 accent-amber-400 cursor-pointer';
      const readout = document.createElement('span');
      readout.className = 'dw-mono text-[11px] text-slate-300 w-9 text-right';
      readout.textContent = `${slider.value}%`;
      slider.oninput = () => {
        readout.textContent = `${slider.value}%`;
        onChange(parseInt(slider.value, 10) / 100);
      };
      wrap.append(slider, readout);
      return wrap;
    };

    const controlsGuide = document.createElement('div');
    controlsGuide.className =
      'mt-2 rounded-lg border border-slate-800 bg-[#0d1118] p-3 space-y-1.5 text-[11px] text-slate-300';
    const guideTitle = document.createElement('div');
    guideTitle.className = 'text-xs font-semibold text-amber-300';
    guideTitle.textContent = 'Controls & Field Guide';
    const guideDesktop = document.createElement('div');
    guideDesktop.textContent =
      'Desktop: Drag or WASD/Arrows pan · Scroll zoom · V Select · G Excavate · F Scan · B Build · X Clear · R Rotate · T Tech · K Factory · P Blueprints · U Grid · J Env · N/O/Z Overlays · Esc Close.';
    const guideMobile = document.createElement('div');
    guideMobile.className = 'text-slate-400';
    guideMobile.textContent =
      'Mobile: Two-finger pan & pinch zoom · Tap to inspect/interact · Drag in Excavate or belt/pipe/cable modes to queue runs · Confirm buttons sit pinned in the action bar.';
    controlsGuide.append(guideTitle, guideDesktop, guideMobile);

    body.append(
      makeRow('Renderer Preference', `Active backend: ${caps.backend} · Reload to switch backend`, rendererSel),
      makeRow('Default Camera Zoom', 'Applies to world exploration camera', zoomWrap),
      makeRow('Touch Controls', 'Direct tap, drag-pan & pinch-to-zoom gestures', touchSel),
      makeRow('Touch Pad Layout', 'Mobile interface arrangement preset', layoutSel),
      makeRow('Audio Output', 'Master mute toggle', muteBtn),
      makeRow(
        'Master Volume',
        'Scales all audio channels',
        makeSlider('Master Volume', settings.masterVolume, (v) => {
          settings.masterVolume = v;
          void this.app.updateSettings(settings);
        })
      ),
      makeRow(
        'Sound Effects',
        'Mining, building, scanning & UI ticks',
        makeSlider('Sound Effects Volume', settings.sfxVolume, (v) => {
          settings.sfxVolume = v;
          void this.app.updateSettings(settings);
        })
      ),
      makeRow(
        'Cave Ambience',
        'Biome-tuned subterranean resonance',
        makeSlider('Cave Ambience Volume', settings.ambientVolume, (v) => {
          settings.ambientVolume = v;
          void this.app.updateSettings(settings);
        })
      ),
      makeRow(
        'Music Volume',
        'Atmospheric underground pulses',
        makeSlider('Music Volume', settings.musicVolume, (v) => {
          settings.musicVolume = v;
          void this.app.updateSettings(settings);
        })
      ),
      makeRow('Motion Preference', 'Respects reduced motion settings', motionBtn),
      makeRow(
        'Developer World Inspector',
        'Optional debug overlays, seed regen & block test tools (F9)',
        devBtn
      ),
      makeRow(
        'Unlimited Resources (Testing)',
        'Free crafting, free building placement & Dev Grant ×10 button',
        unlimitedControl
      ),
      controlsGuide
    );
  }
}
