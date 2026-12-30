import { getBuildingDef } from '../data/registries/BuildingRegistry';
import { getItemDef, ITEM_DEFINITIONS } from '../data/registries/ItemRegistry';
import { isValidFuelItem } from '../data/registries/MachineRegistry';
import { ALL_FLUID_IDS, getFluidDef, type FluidId } from '../data/types/fluids';
import type {
  MergerPriority,
  RelativeDirOffset,
  SplitterPriority,
} from '../data/types/logistics';
import { getPowerBuildingSpec } from '../data/types/power';
import type { GameManager } from '../game/GameManager';
import { getNetworkColorHex } from '../logistics/FactoryAnalytics';
import { getLogisticsBuildingSpec } from '../logistics/TransportInterface';
import { MACHINE_STATE_LABELS } from '../machines/MachineInstance';
import { getPowerNetworkColorHex } from '../power/PowerManager';

/**
 * Contextual interaction panel for characterless direct world management.
 * Renders as a compact bottom sheet on mobile portrait and a right-hand card on landscape/desktop.
 * Supports inspecting machines, storage crates (with rename), structures, damaged starter fixtures,
 * discovered landmarks, and terrain blocks / resource deposits anywhere on the map.
 */
export class ContextualInspectorPanel {
  private readonly app: GameManager;
  private readonly container: HTMLElement;
  private root: HTMLElement | null = null;
  private visible = false;

  constructor(app: GameManager, container: HTMLElement) {
    this.app = app;
    this.container = container;
  }

  show(): void {
    this.visible = true;
    this.render();
  }

  hide(): void {
    this.visible = false;
    this.root?.remove();
    this.root = null;
  }

  refresh(): void {
    if (!this.visible) return;
    // Preserve input focus while renaming a storage crate
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && this.root?.contains(active)) {
      return;
    }
    this.render();
  }

  private render(): void {
    this.root?.remove();
    this.root = null;

    if (this.app.ui.isModalOpen()) return;
    const target = this.app.getInspectedTarget();
    if (!target) return;

    const isPortrait = this.app.ui.getPlatformDimensions().profile === 'mobile-portrait';

    const panel = document.createElement('div');
    panel.className = isPortrait
      ? 'pointer-events-auto fixed left-2 right-2 bottom-[78px] z-20 dw-panel rounded-xl p-3 space-y-2 text-slate-200 max-h-[38dvh] overflow-y-auto shadow-2xl'
      : 'pointer-events-auto fixed right-3 top-[66px] z-20 w-[290px] dw-panel rounded-xl p-3.5 space-y-2.5 text-slate-200 max-h-[68dvh] overflow-y-auto shadow-2xl';
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const header = document.createElement('div');
    header.className = 'flex items-start justify-between gap-2';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';

    const kindLabel = document.createElement('div');
    kindLabel.className = 'text-[10px] font-semibold tracking-wider uppercase text-amber-400';

    const title = document.createElement('h3');
    title.className = 'dw-display text-sm font-semibold text-white truncate';

    titleWrap.append(kindLabel, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className =
      'dw-btn-secondary rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer min-h-[34px] shrink-0';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close Inspector');
    closeBtn.onclick = () => {
      this.app.audio.playUiClick();
      this.app.clearInspectedTarget();
    };

    header.append(titleWrap, closeBtn);
    panel.appendChild(header);

    const body = document.createElement('div');
    body.className = 'space-y-2 text-xs text-slate-300';

    const actions = document.createElement('div');
    actions.className = 'flex flex-wrap gap-1.5 pt-1';

    if (target.kind === 'object') {
      const obj = this.app.world.placedObjects.getObjectById(target.objectId);
      if (!obj) {
        this.app.clearInspectedTarget();
        return;
      }
      const def = getBuildingDef(obj.buildingId);
      const isMachine = Boolean(def?.rules.machineType);

      kindLabel.textContent = isMachine
        ? 'Industrial Machine'
        : obj.container
          ? 'Storage Unit'
          : obj.state.damaged
            ? 'Damaged Outpost Fixture'
            : 'Placed Structure';
      title.textContent = obj.label;

      const meta = document.createElement('div');
      meta.className = 'text-[11px] text-slate-400 dw-mono';
      meta.textContent = `${def?.name ?? obj.buildingId} · (${obj.tx}, ${obj.ty})`;
      body.appendChild(meta);

      if (obj.state.note) {
        const note = document.createElement('p');
        note.className = 'text-[11px] text-amber-200/90 leading-snug rounded border border-amber-500/30 bg-amber-950/30 px-2.5 py-1.5';
        note.textContent = obj.state.note;
        body.appendChild(note);
      } else if (def?.description) {
        const desc = document.createElement('p');
        desc.className = 'text-[11px] text-slate-400 leading-snug';
        desc.textContent = def.description;
        body.appendChild(desc);
      }

      if (isMachine) {
        const inst = this.app.world.machineManager.getMachine(obj.id);
        if (inst) {
          const stateLine = document.createElement('div');
          stateLine.className = 'text-[11px] font-medium text-sky-300';
          stateLine.textContent = `Status: ${MACHINE_STATE_LABELS[inst.state]}`;
          body.appendChild(stateLine);
        }
        const openBtn = this.makeBtn('Configure Machine', 'primary', () => {
          this.app.ui.openMachineModal(obj.id);
        });
        actions.appendChild(openBtn);
      }

      if (obj.container) {
        const capInfo = document.createElement('div');
        capInfo.className = 'text-[11px] text-slate-300 dw-mono';
        capInfo.textContent = `Slots Used: ${obj.container.getUsedSlotCount()} / ${obj.container.getCapacity()}`;
        body.appendChild(capInfo);

        // Inline rename input for storage crates
        const renameRow = document.createElement('div');
        renameRow.className = 'flex items-center gap-1.5';
        const input = document.createElement('input');
        input.type = 'text';
        input.value = obj.label;
        input.maxLength = 32;
        input.className =
          'flex-1 min-w-0 rounded-lg border border-slate-700 bg-[#0b0f16] px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-amber-400 min-h-[36px]';
        const saveNameBtn = this.makeBtn('Rename', 'secondary', () => {
          if (this.app.renameWorldObject(obj.id, input.value)) {
            this.app.audio.playUiConfirm();
            this.render();
          }
        });
        renameRow.append(input, saveNameBtn);
        body.appendChild(renameRow);

        actions.appendChild(
          this.makeBtn('Open Storage', 'primary', () => {
            this.app.ui.openStorageCrateModal(obj.id);
          })
        );
      }

      if (def?.rules.isToggleableDoor) {
        actions.appendChild(
          this.makeBtn(obj.state.open ? 'Close Door' : 'Open Door', 'primary', () => {
            this.app.toggleWorldObjectState(obj.id);
            this.render();
          })
        );
      }

      if (def?.rules.isSwitch) {
        actions.appendChild(
          this.makeBtn(obj.state.active ? 'Switch OFF' : 'Switch ON', 'primary', () => {
            this.app.toggleWorldObjectState(obj.id);
            this.render();
          })
        );
      }

      const logNode = this.app.world.logistics.getNode(obj.id);
      if (logNode) {
        const netWrap = document.createElement('div');
        netWrap.className = 'rounded-lg border border-slate-700/80 bg-[#0b0f16]/90 p-2 space-y-2';

        const statusRow = document.createElement('div');
        statusRow.className = 'flex items-center justify-between gap-2 text-[11px]';
        const netLabel = document.createElement('span');
        netLabel.className = 'flex items-center gap-1.5 font-medium text-slate-200';
        const dot = document.createElement('span');
        dot.className = 'inline-block w-2.5 h-2.5 rounded-full shrink-0';
        dot.style.backgroundColor = getNetworkColorHex(logNode.networkId);
        dot.setAttribute('aria-hidden', 'true');
        netLabel.append(
          dot,
          document.createTextNode(
            logNode.networkId > 0 ? `Network #${logNode.networkId}` : 'Disconnected'
          )
        );
        const itemCount = document.createElement('span');
        itemCount.className = 'dw-mono text-slate-400';
        itemCount.textContent =
          logNode.kind === 'machine_port' || logNode.kind === 'storage_port'
            ? logNode.kind === 'machine_port'
              ? 'Machine Port'
              : 'Storage Port'
            : `${logNode.items.length}/${logNode.maxItems} items · ${logNode.speedTilesPerSec.toFixed(1)}/s`;
        statusRow.append(netLabel, itemCount);
        netWrap.appendChild(statusRow);

        if (logNode.blocked && logNode.blockedReason) {
          const warn = document.createElement('div');
          warn.className = 'text-[10px] text-rose-300 leading-snug';
          warn.textContent = logNode.blockedReason;
          netWrap.appendChild(warn);
        }

        // Splitter priority selector
        if (logNode.kind === 'splitter') {
          const row = document.createElement('div');
          row.className = 'space-y-1';
          const lbl = document.createElement('div');
          lbl.className = 'text-[10px] uppercase tracking-wider text-slate-400';
          lbl.textContent = 'Output Priority';
          const sel = document.createElement('select');
          sel.className =
            'w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 min-h-[34px]';
          const opts: Array<[SplitterPriority, string]> = [
            ['balanced', 'Balanced (Round-Robin)'],
            ['left', 'Prefer Left'],
            ['straight', 'Prefer Straight'],
            ['right', 'Prefer Right'],
          ];
          for (const [val, txt] of opts) {
            const o = document.createElement('option');
            o.value = val;
            o.textContent = txt;
            if (logNode.config.splitterPriority === val) o.selected = true;
            sel.appendChild(o);
          }
          sel.onchange = () => {
            this.app.updateLogisticsConfig(obj.id, {
              splitterPriority: sel.value as SplitterPriority,
            });
          };
          row.append(lbl, sel);
          netWrap.appendChild(row);
        }

        // Merger priority selector
        if (logNode.kind === 'merger') {
          const row = document.createElement('div');
          row.className = 'space-y-1';
          const lbl = document.createElement('div');
          lbl.className = 'text-[10px] uppercase tracking-wider text-slate-400';
          lbl.textContent = 'Input Priority';
          const sel = document.createElement('select');
          sel.className =
            'w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 min-h-[34px]';
          const opts: Array<[MergerPriority, string]> = [
            ['fair', 'Fair Round-Robin'],
            ['left', 'Prefer Left'],
            ['straight', 'Prefer Straight'],
            ['right', 'Prefer Right'],
          ];
          for (const [val, txt] of opts) {
            const o = document.createElement('option');
            o.value = val;
            o.textContent = txt;
            if (logNode.config.mergerPriority === val) o.selected = true;
            sel.appendChild(o);
          }
          sel.onchange = () => {
            this.app.updateLogisticsConfig(obj.id, {
              mergerPriority: sel.value as MergerPriority,
            });
          };
          row.append(lbl, sel);
          netWrap.appendChild(row);
        }

        // Underground belt max span & pair readout
        if (logNode.kind === 'underground_entry') {
          const pairLine = document.createElement('div');
          pairLine.className = `text-[10px] ${logNode.pairedObjectId ? 'text-emerald-300' : 'text-amber-300'}`;
          pairLine.textContent = logNode.pairedObjectId
            ? 'Paired with matching exit belt'
            : 'Unpaired — place exit facing same way';
          netWrap.appendChild(pairLine);

          const distRow = document.createElement('div');
          distRow.className = 'flex items-center gap-1';
          const distLbl = document.createElement('span');
          distLbl.className = 'text-[10px] text-slate-400 mr-1';
          distLbl.textContent = 'Max Span:';
          distRow.appendChild(distLbl);
          for (const d of [4, 6, 8, 12]) {
            const active = logNode.config.maxUndergroundDistance === d;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = active
              ? 'rounded border border-amber-400 bg-amber-500/25 px-2 py-0.5 text-[10px] font-semibold text-amber-200 min-h-[28px] cursor-pointer'
              : 'rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 min-h-[28px] cursor-pointer';
            b.textContent = `${d}t`;
            b.onclick = () => {
              this.app.updateLogisticsConfig(obj.id, { maxUndergroundDistance: d });
            };
            distRow.appendChild(b);
          }
          netWrap.appendChild(distRow);
        }

        // Machine auto I/O toggles
        if (logNode.kind === 'machine_port') {
          const ioRow = document.createElement('div');
          ioRow.className = 'flex flex-wrap gap-1.5';
          ioRow.append(
            this.makeBtn(
              `Auto-In: ${logNode.config.machineAutoInput ? 'ON' : 'OFF'}`,
              logNode.config.machineAutoInput ? 'primary' : 'secondary',
              () => {
                this.app.updateLogisticsConfig(obj.id, {
                  machineAutoInput: !logNode.config.machineAutoInput,
                });
              }
            ),
            this.makeBtn(
              `Auto-Out: ${logNode.config.machineAutoOutput ? 'ON' : 'OFF'}`,
              logNode.config.machineAutoOutput ? 'primary' : 'secondary',
              () => {
                this.app.updateLogisticsConfig(obj.id, {
                  machineAutoOutput: !logNode.config.machineAutoOutput,
                });
              }
            )
          );
          netWrap.appendChild(ioRow);
        }

        // Storage auto I/O, priority & total item limit
        if (logNode.kind === 'storage_port') {
          const ioRow = document.createElement('div');
          ioRow.className = 'flex flex-wrap gap-1.5';
          ioRow.append(
            this.makeBtn(
              `Insert: ${logNode.config.autoInsertEnabled ? 'ON' : 'OFF'}`,
              logNode.config.autoInsertEnabled ? 'primary' : 'secondary',
              () => {
                this.app.updateLogisticsConfig(obj.id, {
                  autoInsertEnabled: !logNode.config.autoInsertEnabled,
                });
              }
            ),
            this.makeBtn(
              `Extract: ${logNode.config.autoExtractEnabled ? 'ON' : 'OFF'}`,
              logNode.config.autoExtractEnabled ? 'primary' : 'secondary',
              () => {
                this.app.updateLogisticsConfig(obj.id, {
                  autoExtractEnabled: !logNode.config.autoExtractEnabled,
                });
              }
            )
          );
          netWrap.appendChild(ioRow);

          const limRow = document.createElement('div');
          limRow.className = 'flex items-center gap-1.5';
          const prioSel = document.createElement('select');
          prioSel.className =
            'flex-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-100 min-h-[30px]';
          for (const [pVal, pLbl] of [
            [-1, 'Low Prio'],
            [0, 'Normal'],
            [1, 'High Prio'],
            [2, 'Priority+'],
          ] as const) {
            const o = document.createElement('option');
            o.value = String(pVal);
            o.textContent = pLbl;
            if (logNode.config.storagePriority === pVal) o.selected = true;
            prioSel.appendChild(o);
          }
          prioSel.onchange = () => {
            this.app.updateLogisticsConfig(obj.id, {
              storagePriority: parseInt(prioSel.value, 10),
            });
          };

          const limSel = document.createElement('select');
          limSel.className =
            'flex-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-100 min-h-[30px]';
          for (const lVal of [0, 50, 200, 500]) {
            const o = document.createElement('option');
            o.value = String(lVal);
            o.textContent = lVal === 0 ? 'Limit: None' : `Limit: ${lVal}`;
            if (logNode.config.storageLimitTotal === lVal) o.selected = true;
            limSel.appendChild(o);
          }
          limSel.onchange = () => {
            this.app.updateLogisticsConfig(obj.id, {
              storageLimitTotal: parseInt(limSel.value, 10),
            });
          };
          limRow.append(prioSel, limSel);
          netWrap.appendChild(limRow);
        }

        // Filter settings for filter_sorter, loader, unloader, and storage_port
        if (
          logNode.kind === 'filter_sorter' ||
          logNode.kind === 'loader' ||
          logNode.kind === 'unloader' ||
          logNode.kind === 'storage_port'
        ) {
          const filterBox = document.createElement('div');
          filterBox.className = 'space-y-1.5 pt-1 border-t border-slate-800';

          const fHead = document.createElement('div');
          fHead.className = 'flex items-center justify-between gap-1';
          const fLbl = document.createElement('span');
          fLbl.className = 'text-[10px] uppercase tracking-wider text-slate-400';
          fLbl.textContent = 'Item Filter';
          const modeBtn = document.createElement('button');
          modeBtn.type = 'button';
          modeBtn.className =
            'rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-amber-300 cursor-pointer min-h-[26px]';
          modeBtn.textContent = logNode.config.filterMode === 'allow' ? 'Allow List' : 'Block List';
          modeBtn.onclick = () => {
            this.app.updateLogisticsConfig(obj.id, {
              filterMode: logNode.config.filterMode === 'allow' ? 'block' : 'allow',
            });
          };
          fHead.append(fLbl, modeBtn);
          filterBox.appendChild(fHead);

          if (logNode.kind === 'filter_sorter') {
            const dirRow = document.createElement('div');
            dirRow.className = 'flex items-center gap-1';
            for (const off of ['left', 'straight', 'right'] as RelativeDirOffset[]) {
              const b = document.createElement('button');
              b.type = 'button';
              b.className =
                logNode.config.filteredDirOffset === off
                  ? 'flex-1 rounded border border-sky-400 bg-sky-500/25 py-0.5 text-[10px] font-semibold text-sky-200 min-h-[28px] cursor-pointer capitalize'
                  : 'flex-1 rounded border border-slate-700 bg-slate-900 py-0.5 text-[10px] text-slate-300 min-h-[28px] cursor-pointer capitalize';
              b.textContent = off;
              b.onclick = () => {
                this.app.updateLogisticsConfig(obj.id, { filteredDirOffset: off });
              };
              dirRow.appendChild(b);
            }
            const ovBtn = document.createElement('button');
            ovBtn.type = 'button';
            ovBtn.className =
              logNode.config.overflowEnabled
                ? 'rounded border border-emerald-500/60 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] text-emerald-200 min-h-[28px] cursor-pointer'
                : 'rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 min-h-[28px] cursor-pointer';
            ovBtn.textContent = logNode.config.overflowEnabled ? 'Overflow' : 'Strict';
            ovBtn.onclick = () => {
              this.app.updateLogisticsConfig(obj.id, {
                overflowEnabled: !logNode.config.overflowEnabled,
              });
            };
            dirRow.appendChild(ovBtn);
            filterBox.appendChild(dirRow);
          }

          if (logNode.config.filterItemIds.length > 0) {
            const chips = document.createElement('div');
            chips.className = 'flex flex-wrap gap-1';
            for (const fid of logNode.config.filterItemIds) {
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.className =
                'rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-rose-400 cursor-pointer';
              chip.textContent = `${getItemDef(fid).name} ×`;
              chip.onclick = () => {
                this.app.updateLogisticsConfig(obj.id, {
                  filterItemIds: logNode.config.filterItemIds.filter((x) => x !== fid),
                });
              };
              chips.appendChild(chip);
            }
            filterBox.appendChild(chips);
          }

          const addRow = document.createElement('div');
          addRow.className = 'flex items-center gap-1';
          const itemSel = document.createElement('select');
          itemSel.className =
            'flex-1 min-w-0 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-100 min-h-[30px]';
          const itemChoices = Object.values(ITEM_DEFINITIONS)
            .filter(
              (d) =>
                d.category === 'raw_material' ||
                d.category === 'ore_mineral' ||
                d.category === 'processed_material' ||
                d.category === 'component'
            )
            .slice(0, 48);
          for (const d of itemChoices) {
            const o = document.createElement('option');
            o.value = d.id;
            o.textContent = d.name;
            itemSel.appendChild(o);
          }
          const addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className =
            'dw-btn-secondary rounded px-2 py-1 text-[10px] font-semibold min-h-[30px] cursor-pointer';
          addBtn.textContent = '+ Add';
          addBtn.onclick = () => {
            const pick = itemSel.value;
            if (!pick || logNode.config.filterItemIds.includes(pick)) return;
            this.app.updateLogisticsConfig(obj.id, {
              filterItemIds: [...logNode.config.filterItemIds, pick],
            });
          };
          addRow.append(itemSel, addBtn);
          filterBox.appendChild(addRow);
          netWrap.appendChild(filterBox);
        }

        body.appendChild(netWrap);
      }

      if (def?.rules.rotatable) {
        actions.appendChild(
          this.makeBtn(`Rotate (${obj.rotation}°)`, 'secondary', () => {
            this.app.rotateWorldObject(obj.id);
          })
        );
      }

      const logSpec = getLogisticsBuildingSpec(obj.buildingId);
      if (logSpec?.upgradeToBuildingId) {
        const nextDef = getBuildingDef(logSpec.upgradeToBuildingId);
        actions.appendChild(
          this.makeBtn(`Upgrade → ${nextDef?.name ?? 'Next'}`, 'primary', () => {
            this.app.upgradeLogisticsBelt(obj.id);
          })
        );
      }

      // === PHASE 8: POWER NODE INSPECTOR ===
      const pNode = this.app.world.power.getNode(obj.id);
      if (pNode) {
        const pWrap = document.createElement('div');
        pWrap.className = 'rounded-lg border border-sky-500/35 bg-[#0b1019] p-2 space-y-2';

        const pHead = document.createElement('div');
        pHead.className = 'flex items-center justify-between gap-2 text-[11px]';
        const netLbl = document.createElement('span');
        netLbl.className = 'flex items-center gap-1.5 font-semibold text-sky-200';
        const dot = document.createElement('span');
        dot.className = 'inline-block w-2.5 h-2.5 rounded-full shrink-0';
        dot.style.backgroundColor = getPowerNetworkColorHex(pNode.networkId);
        netLbl.append(
          dot,
          document.createTextNode(pNode.networkId > 0 ? `Power Net #${pNode.networkId}` : 'Unlinked Grid')
        );
        const pVal = document.createElement('span');
        pVal.className = 'dw-mono text-[10px] text-slate-300';
        pVal.textContent =
          pNode.kind === 'consumer'
            ? `${Math.round(pNode.satisfaction * 100)}% · ${Math.round(pNode.currentDemandWatts)}W`
            : pNode.kind === 'battery'
              ? `${pNode.batteryChargeWh.toFixed(1)}/${pNode.batteryCapacityWh}Wh`
              : pNode.kind === 'pole' || pNode.kind === 'pole_hv'
                ? `${pNode.connectedIds.length}/${pNode.config.maxConnectionsOverride} links · r=${pNode.config.connectionRangeOverride}`
                : `${Math.round(pNode.currentOutputWatts)}W out`;
        pHead.append(netLbl, pVal);
        pWrap.appendChild(pHead);

        if (pNode.warning) {
          const warn = document.createElement('div');
          warn.className = 'text-[10px] text-amber-300 leading-snug';
          warn.textContent = pNode.warning;
          pWrap.appendChild(warn);
        }

        // Generator controls
        if (
          pNode.kind === 'generator_basic' ||
          pNode.kind === 'generator_steam' ||
          pNode.kind === 'generator_geothermal'
        ) {
          const ctrl = document.createElement('div');
          ctrl.className = 'flex flex-wrap items-center gap-1';
          ctrl.appendChild(
            this.makeBtn(
              pNode.config.enabled ? 'Gen: ON' : 'Gen: OFF',
              pNode.config.enabled ? 'primary' : 'secondary',
              () => {
                this.app.updatePowerConfig(obj.id, { enabled: !pNode.config.enabled });
              }
            )
          );
          for (const eff of [0.5, 1, 1.5]) {
            const active = pNode.config.efficiencySetting === eff;
            const eb = document.createElement('button');
            eb.type = 'button';
            eb.className = active
              ? 'rounded border border-amber-400 bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-200 min-h-[30px] cursor-pointer'
              : 'rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-300 min-h-[30px] cursor-pointer';
            eb.textContent = `${eff}×`;
            eb.onclick = () => this.app.updatePowerConfig(obj.id, { efficiencySetting: eff });
            ctrl.appendChild(eb);
          }
          pWrap.appendChild(ctrl);

          if (pNode.kind === 'generator_basic') {
            const fInv = this.app.world.power.getFuelInventory(obj.id);
            const fSlot = fInv?.getSlot(0);
            const fLine = document.createElement('div');
            fLine.className = 'dw-mono text-[10px] text-orange-300';
            fLine.textContent =
              (pNode.fuelRemainingSec > 0
                ? `Burning ${pNode.activeFuelItemId ?? 'fuel'}: ${pNode.fuelRemainingSec.toFixed(0)}s`
                : 'No active fuel') +
              (fSlot ? ` · Buffer: ${fSlot.quantity}× ${getItemDef(fSlot.itemId).name}` : '');
            pWrap.appendChild(fLine);

            const player = this.app.getActivePlayer();
            if (player) {
              const fuelItems = player.inventory
                .getAllItemTotals()
                .filter((t) => isValidFuelItem(t.itemId));
              if (fuelItems.length > 0) {
                const fRow = document.createElement('div');
                fRow.className = 'flex flex-wrap gap-1';
                for (const fi of fuelItems) {
                  fRow.appendChild(
                    this.makeBtn(`+ ${getItemDef(fi.itemId).name} (${fi.quantity})`, 'secondary', () => {
                      this.app.insertGeneratorFuel(obj.id, fi.itemId, 8);
                      this.render();
                    })
                  );
                }
                pWrap.appendChild(fRow);
              }
            }
          } else if (pNode.kind === 'generator_steam') {
            const st = document.createElement('div');
            st.className = 'dw-mono text-[10px] text-slate-300';
            st.textContent = pNode.steamAvailable > 0 ? 'Receiving Steam from pipes' : 'Connect Steam pipe to run';
            pWrap.appendChild(st);
          } else if (pNode.kind === 'generator_geothermal') {
            const gt = document.createElement('div');
            gt.className = 'dw-mono text-[10px] text-orange-300';
            gt.textContent = pNode.hasHeatSource ? 'Thermal heat source active' : 'Needs lava or deep strata nearby';
            pWrap.appendChild(gt);
          }
        }

        // Battery charge bar
        if (pNode.kind === 'battery') {
          const pct = pNode.batteryCapacityWh > 0 ? Math.round((pNode.batteryChargeWh / pNode.batteryCapacityWh) * 100) : 0;
          const track = document.createElement('div');
          track.className = 'h-2.5 w-full rounded bg-slate-900 border border-slate-700 overflow-hidden';
          const fill = document.createElement('div');
          fill.className = 'h-full bg-emerald-400';
          fill.style.width = `${pct}%`;
          track.appendChild(fill);
          const rateTxt = document.createElement('div');
          rateTxt.className = 'dw-mono text-[10px] text-slate-300';
          const r = Math.round(pNode.batteryRateWatts);
          rateTxt.textContent = `${pct}% charged · ${r > 0 ? `+${r}W charging` : r < 0 ? `${r}W discharging` : 'Standby'}`;
          pWrap.append(track, rateTxt);
        }

        // Transformer load limit selector
        if (pNode.kind === 'transformer') {
          const tSel = document.createElement('select');
          tSel.className =
            'w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-100 min-h-[32px]';
          for (const w of [200, 400, 600, 1200]) {
            const o = document.createElement('option');
            o.value = String(w);
            o.textContent = `Relay Limit: ${w}W`;
            if (pNode.config.transformerLimitWatts === w) o.selected = true;
            tSel.appendChild(o);
          }
          tSel.onchange = () =>
            this.app.updatePowerConfig(obj.id, { transformerLimitWatts: parseInt(tSel.value, 10) });
          pWrap.appendChild(tSel);
        }

        const pSpec = getPowerBuildingSpec(obj.buildingId);
        if (pSpec?.upgradeToBuildingId) {
          const nextDef = getBuildingDef(pSpec.upgradeToBuildingId);
          actions.appendChild(
            this.makeBtn(`Upgrade → ${nextDef?.name ?? 'HV Pole'}`, 'primary', () => {
              this.app.upgradePowerPole(obj.id);
              this.render();
            })
          );
        }

        body.appendChild(pWrap);
      }

      // === PHASE 8: FLUID NODE INSPECTOR ===
      const fNode = this.app.world.fluids.getNode(obj.id);
      if (fNode) {
        const fWrap = document.createElement('div');
        fWrap.className = 'rounded-lg border border-cyan-500/35 bg-[#091219] p-2 space-y-2';

        const fHead = document.createElement('div');
        fHead.className = 'flex items-center justify-between gap-2 text-[11px]';
        const fLbl = document.createElement('span');
        fLbl.className = 'flex items-center gap-1.5 font-semibold text-cyan-200';
        const fDot = document.createElement('span');
        fDot.className = 'inline-block w-2.5 h-2.5 rounded-full shrink-0';
        fDot.style.backgroundColor = fNode.fluidId ? getFluidDef(fNode.fluidId).colorHex : '#64748b';
        fLbl.append(
          fDot,
          document.createTextNode(fNode.fluidId ? getFluidDef(fNode.fluidId).name : 'Empty Pipe')
        );
        const fAmt = document.createElement('span');
        fAmt.className = 'dw-mono text-[10px] text-slate-300';
        fAmt.textContent = `${fNode.amount.toFixed(1)}/${fNode.capacity} · ${Math.round(fNode.pressure * 100)}%`;
        fHead.append(fLbl, fAmt);
        fWrap.appendChild(fHead);

        const fBar = document.createElement('div');
        fBar.className = 'h-2 w-full rounded bg-slate-900 border border-slate-700 overflow-hidden';
        const fFill = document.createElement('div');
        fFill.className = 'h-full';
        fFill.style.width = `${Math.round(fNode.pressure * 100)}%`;
        fFill.style.backgroundColor = fNode.fluidId ? getFluidDef(fNode.fluidId).colorHex : '#334155';
        fBar.appendChild(fFill);
        fWrap.appendChild(fBar);

        const rateLine = document.createElement('div');
        rateLine.className = 'dw-mono text-[10px] text-slate-400';
        rateLine.textContent = `Line #${fNode.networkId} · Flow: ${fNode.flowRatePerSec.toFixed(1)}/s`;
        fWrap.appendChild(rateLine);

        if (fNode.warning) {
          const fw = document.createElement('div');
          fw.className = 'text-[10px] text-rose-300 leading-snug';
          fw.textContent = fNode.warning;
          fWrap.appendChild(fw);
        }

        if (fNode.kind === 'valve') {
          const vRow = document.createElement('div');
          vRow.className = 'flex flex-wrap gap-1';
          vRow.append(
            this.makeBtn(
              fNode.config.valveOpen ? 'Valve: OPEN' : 'Valve: CLOSED',
              fNode.config.valveOpen ? 'primary' : 'danger',
              () => this.app.updateFluidConfig(obj.id, { valveOpen: !fNode.config.valveOpen })
            ),
            this.makeBtn(
              fNode.config.oneWayOnly ? 'One-Way: ON' : 'One-Way: OFF',
              'secondary',
              () => this.app.updateFluidConfig(obj.id, { oneWayOnly: !fNode.config.oneWayOnly })
            )
          );
          fWrap.appendChild(vRow);
        }

        if (fNode.kind === 'pump') {
          fWrap.appendChild(
            this.makeBtn(
              fNode.config.pumpEnabled ? 'Pump: ON' : 'Pump: OFF',
              fNode.config.pumpEnabled ? 'primary' : 'secondary',
              () => this.app.updateFluidConfig(obj.id, { pumpEnabled: !fNode.config.pumpEnabled })
            )
          );
        }

        if (fNode.kind === 'filter' || fNode.kind === 'tank') {
          const sel = document.createElement('select');
          sel.className =
            'w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-100 min-h-[32px]';
          const anyOpt = document.createElement('option');
          anyOpt.value = '';
          anyOpt.textContent = 'Allow Any Fluid';
          if (!fNode.config.filterFluidId) anyOpt.selected = true;
          sel.appendChild(anyOpt);
          for (const fid of ALL_FLUID_IDS) {
            const o = document.createElement('option');
            o.value = fid;
            o.textContent = `Filter: ${getFluidDef(fid).name}`;
            if (fNode.config.filterFluidId === fid) o.selected = true;
            sel.appendChild(o);
          }
          sel.onchange = () =>
            this.app.updateFluidConfig(obj.id, {
              filterFluidId: sel.value ? (sel.value as FluidId) : null,
            });
          fWrap.appendChild(sel);
        }

        body.appendChild(fWrap);
      }

      actions.appendChild(
        this.makeBtn('Dismantle', 'danger', () => {
          this.app.dismantleWorldObject(obj.id);
        })
      );
    } else if (target.kind === 'landmark') {
      const lm = this.app.world.discoveryManager.getLandmarkById(target.landmarkId);
      if (!lm) {
        this.app.clearInspectedTarget();
        return;
      }
      kindLabel.textContent = lm.atmosphericOnly ? 'Environmental Discovery' : 'Notable Landmark';
      title.textContent = lm.name;

      const summary = document.createElement('p');
      summary.className = 'text-xs text-slate-200 leading-snug';
      summary.textContent = lm.summary;

      const detail = document.createElement('p');
      detail.className = 'text-[11px] text-slate-400 leading-snug';
      detail.textContent = lm.detailNote;

      const coords = document.createElement('div');
      coords.className = 'text-[11px] text-slate-500 dw-mono';
      coords.textContent = `Sector (${lm.tx}, ${lm.ty})`;

      body.append(summary, detail, coords);
      actions.appendChild(
        this.makeBtn('Center View', 'secondary', () => {
          this.app.focusWorldPosition(lm.tx * 16 + 8, lm.ty * 16 + 8, false);
        })
      );
      actions.appendChild(
        this.makeBtn('Pulse Scan Here', 'primary', () => {
          this.app.triggerScanPulseAtTile(lm.tx, lm.ty);
        })
      );
    } else if (target.kind === 'tile') {
      const info = this.app.getTileInspectionSummary(target.tx, target.ty);
      if (!info) return;

      kindLabel.textContent = info.discovered ? 'Geological Formation' : 'Fogged Sector';
      title.textContent = info.name;

      const meta = document.createElement('div');
      meta.className = 'text-[11px] text-slate-400 dw-mono';
      meta.textContent = `${info.biomeName} · (${info.tx}, ${info.ty})`;
      body.appendChild(meta);

      if (info.discovered) {
        const specs = document.createElement('div');
        specs.className = 'text-[11px] text-slate-300 space-y-0.5';
        const showRatings = this.app.world.getExplorationModifiers().showsStructuralRatings;
        const lines: string[] = [];
        if (info.destructible) {
          lines.push(`Required Tool Tier: ${info.requiredTier + 1}`);
          if (showRatings) {
            lines.push(`Hardness: ${info.hardnessSec.toFixed(1)}s base`);
          }
        } else {
          lines.push('Not excavatable.');
        }
        if (info.remainingDepositUnits !== null) {
          lines.push(`Deposit Reserve: ${info.remainingDepositUnits} units`);
        }
        for (const l of lines) {
          const row = document.createElement('div');
          row.textContent = l;
          specs.appendChild(row);
        }
        body.appendChild(specs);

        if (info.destructible) {
          if (info.queued) {
            actions.appendChild(
              this.makeBtn('Cancel Excavation', 'danger', () => {
                this.app.cancelTileExcavation(info.tx, info.ty);
                this.render();
              })
            );
          } else {
            const excBtn = this.makeBtn(
              info.canExcavateTier ? 'Queue Excavation' : `Needs Tier ${info.requiredTier + 1}`,
              info.canExcavateTier ? 'primary' : 'secondary',
              () => {
                this.app.queueSingleTileExcavation(info.tx, info.ty);
                this.render();
              }
            );
            actions.appendChild(excBtn);
          }
        }
      } else {
        const hint = document.createElement('p');
        hint.className = 'text-[11px] text-slate-400';
        hint.textContent = 'Pulse the Geological Scanner to map this underground sector before excavating or building.';
        body.appendChild(hint);
      }

      actions.appendChild(
        this.makeBtn('Scan Sector', 'secondary', () => {
          this.app.triggerScanPulseAtTile(info.tx, info.ty);
          this.render();
        })
      );
    }

    panel.append(body, actions);
    this.container.appendChild(panel);
    this.root = panel;
  }

  private makeBtn(
    label: string,
    variant: 'primary' | 'secondary' | 'danger',
    onClick: () => void
  ): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    const cls =
      variant === 'primary'
        ? 'dw-btn-primary'
        : variant === 'danger'
          ? 'border border-rose-500/60 bg-rose-950/70 text-rose-200 hover:bg-rose-900/70'
          : 'dw-btn-secondary';
    b.className = `${cls} rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer min-h-[40px] whitespace-nowrap`;
    b.textContent = label;
    b.onclick = onClick;
    return b;
  }
}
