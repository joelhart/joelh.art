import { RESERVED_TRANSPORT_SYSTEMS } from '../logistics/TransportInterface';
import type { GameManager } from '../game/GameManager';

/**
 * Blueprint library modal allowing players to capture factory areas, save/rename/delete
 * blueprints, and enter rotation-ready ghost placement consuming real materials.
 */
export class BlueprintPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private root: HTMLElement | null = null;
  private open = false;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  isOpen(): boolean {
    return this.open;
  }

  openPanel(): void {
    this.open = true;
    this.render();
    this.app.events.emit('ui:modal-toggled', { open: true, modalId: 'blueprints' });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root?.remove();
    this.root = null;
    this.app.events.emit('ui:modal-toggled', { open: this.app.ui.isModalOpen(), modalId: this.app.ui.isModalOpen() ? 'other' : null });
  }

  refresh(): void {
    if (!this.open) return;
    this.render();
  }

  private render(): void {
    this.root?.remove();
    const bps = this.app.world.blueprints.getAll();
    const resMods = this.app.world.research.getModifiers();

    const backdrop = document.createElement('div');
    backdrop.className =
      'pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-2 sm:p-4';
    backdrop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.close();
    });

    const card = document.createElement('div');
    card.className =
      'dw-panel w-full max-w-xl max-h-[86dvh] rounded-2xl p-3.5 sm:p-5 flex flex-col gap-3 text-slate-200 overflow-hidden shadow-2xl';
    card.addEventListener('pointerdown', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 shrink-0';
    const titleWrap = document.createElement('div');
    const kicker = document.createElement('div');
    kicker.className = 'text-[10px] font-semibold tracking-wider uppercase text-sky-400';
    kicker.textContent = `Factory Layouts · ${bps.length}/${resMods.maxBlueprints} Slots`;
    const title = document.createElement('h2');
    title.className = 'dw-display text-base sm:text-lg font-bold text-white';
    title.textContent = 'Blueprints';
    titleWrap.append(kicker, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dw-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer min-h-[40px]';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = () => this.close();
    header.append(titleWrap, closeBtn);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'flex flex-wrap items-center gap-2 shrink-0';
    const captureBtn = document.createElement('button');
    captureBtn.type = 'button';
    captureBtn.className = 'dw-btn-primary rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer min-h-[44px]';
    captureBtn.textContent = 'Capture Area Blueprint';
    captureBtn.onclick = () => {
      this.close();
      this.app.startBlueprintCaptureMode();
    };
    const info = document.createElement('span');
    info.className = 'text-[11px] text-slate-400';
    info.textContent = 'Drag across placed belts/machines to save. Placement uses real materials.';
    actionsRow.append(captureBtn, info);

    const list = document.createElement('div');
    list.className = 'flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5';

    if (bps.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rounded-xl border border-slate-700/70 bg-slate-900/50 p-4 text-xs text-slate-400 text-center';
      empty.textContent = 'No saved blueprints yet. Tap Capture Area Blueprint to save a factory layout.';
      list.appendChild(empty);
    } else {
      for (const bp of bps) {
        const row = document.createElement('div');
        row.className = 'rounded-xl border border-slate-700/70 bg-slate-900/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2';

        const meta = document.createElement('div');
        meta.className = 'min-w-0';
        const nameEl = document.createElement('div');
        nameEl.className = 'text-xs font-semibold text-white truncate';
        nameEl.textContent = bp.name;
        const sub = document.createElement('div');
        sub.className = 'text-[11px] text-slate-400 dw-mono';
        sub.textContent = `${bp.entries.length} structures · ${bp.width}×${bp.height} tiles`;
        meta.append(nameEl, sub);

        const btns = document.createElement('div');
        btns.className = 'flex items-center gap-1.5 shrink-0';
        const placeBtn = document.createElement('button');
        placeBtn.type = 'button';
        placeBtn.className = 'dw-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer min-h-[40px]';
        placeBtn.textContent = 'Place';
        placeBtn.onclick = () => {
          this.close();
          this.app.startBlueprintPlacementMode(bp.id);
        };
        if (resMods.blueprintMirroring) {
          const mirrorBtn = document.createElement('button');
          mirrorBtn.type = 'button';
          mirrorBtn.className = 'dw-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer min-h-[40px]';
          mirrorBtn.textContent = 'Mirror';
          mirrorBtn.onclick = () => {
            this.app.world.blueprints.mirrorBlueprint(bp.id);
            this.app.audio.playUiClick();
            this.render();
          };
          btns.appendChild(mirrorBtn);
        }
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 cursor-pointer min-h-[40px]';
        delBtn.textContent = 'Delete';
        delBtn.onclick = () => {
          this.app.world.blueprints.deleteBlueprint(bp.id);
          this.render();
        };
        btns.append(placeBtn, delBtn);

        row.append(meta, btns);
        list.appendChild(row);
      }
    }

    // Future transportation foundation note
    const futureNote = document.createElement('div');
    futureNote.className = 'shrink-0 rounded-xl border border-slate-700/60 bg-slate-900/40 p-2.5 text-[10px] text-slate-400';
    futureNote.textContent = `Transport interface ready for future: ${RESERVED_TRANSPORT_SYSTEMS.map((s) => s.name).join(' · ')}.`;

    card.append(header, actionsRow, list, futureNote);
    backdrop.appendChild(card);
    this.container.appendChild(backdrop);
    this.root = backdrop;
  }
}
