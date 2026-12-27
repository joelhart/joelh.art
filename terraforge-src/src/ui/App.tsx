import React, { useEffect, useRef, useState } from 'react';
import { GameBridge } from '../bridge/GameBridge';
import { CreateWorldOptions, HudSnapshot, SavedWorldBundle } from '../types/bridge';
import { HudOverlay } from './HudOverlay';
import { InventoryModal } from './InventoryModal';
import { PauseMenu } from './PauseMenu';
import { TitleScreen } from './TitleScreen';
import { TouchControls } from './TouchControls';

export const App: React.FC = () => {
  const [bridge, setBridge] = useState<GameBridge | null>(null);
  const [snapshot, setSnapshot] = useState<HudSnapshot | null>(null);
  const [activeModal, setActiveModal] = useState<'none' | 'inventory' | 'menu'>('none');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!bridge || !containerRef.current) return;
    bridge.mount(containerRef.current);
    const unsub = bridge.subscribe((snap) => setSnapshot(snap));
    return () => {
      unsub();
      bridge.destroy();
    };
  }, [bridge]);

  useEffect(() => {
    if (!bridge) return;
    bridge.setUiModalOpen(activeModal !== 'none');
  }, [bridge, activeModal]);

  useEffect(() => {
    if (!bridge) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code === 'KeyI' || ev.code === 'KeyE' || ev.code === 'KeyC') {
        setActiveModal((prev) => (prev === 'inventory' ? 'none' : 'inventory'));
      } else if (ev.code === 'Escape') {
        setActiveModal((prev) => (prev === 'none' ? 'menu' : 'none'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bridge]);

  const handleCreateWorld = (options: CreateWorldOptions) => {
    const next = GameBridge.createNew(options);
    setActiveModal('none');
    setBridge(next);
  };

  const handleLoadWorld = (bundle: SavedWorldBundle) => {
    const next = GameBridge.fromSave(bundle);
    setActiveModal('none');
    setBridge(next);
  };

  const handleExportSave = () => {
    if (!bridge) return;
    const json = bridge.exportWorldJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (snapshot?.worldName ?? 'terraforge-world').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    a.href = url;
    a.download = `${safeName}.terraforge.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExitToTitle = async () => {
    if (!bridge) return;
    await bridge.saveNow();
    setActiveModal('none');
    setSnapshot(null);
    setBridge(null);
  };

  if (!bridge) {
    return <TitleScreen onCreateWorld={handleCreateWorld} onLoadWorld={handleLoadWorld} />;
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b101b]">
      <div ref={containerRef} className="w-full h-full" />

      {snapshot && (
        <HudOverlay
          snapshot={snapshot}
          onSelectHotbar={(idx) => bridge.selectHotbar(idx)}
          onOpenInventory={() => setActiveModal((m) => (m === 'inventory' ? 'none' : 'inventory'))}
          onOpenMenu={() => setActiveModal((m) => (m === 'menu' ? 'none' : 'menu'))}
          onSaveNow={() => void bridge.saveNow()}
          onToggleTouch={() => bridge.toggleTouchControls()}
        />
      )}

      {snapshot && snapshot.touchEnabled && activeModal === 'none' && (
        <TouchControls
          bridge={bridge}
          touchMode={snapshot.touchMode}
          zoom={snapshot.cameraZoom}
        />
      )}

      {snapshot && activeModal === 'inventory' && (
        <InventoryModal
          inventory={snapshot.inventory}
          selectedHotbarIndex={snapshot.selectedHotbarIndex}
          onSwapSlots={(a, b) => bridge.swapSlots(a, b)}
          onSortBackpack={() => bridge.sortBackpack()}
          onCraft={(id) => bridge.craftRecipe(id)}
          onClose={() => setActiveModal('none')}
        />
      )}

      {snapshot && activeModal === 'menu' && (
        <PauseMenu
          snapshot={snapshot}
          onResume={() => setActiveModal('none')}
          onSaveNow={() => void bridge.saveNow()}
          onExportSave={handleExportSave}
          onToggleMute={() => bridge.toggleMute()}
          onToggleTouch={() => bridge.toggleTouchControls()}
          onAdjustZoom={(d) => bridge.adjustZoom(d)}
          onRespawn={() => bridge.respawnPlayer()}
          onExitToTitle={() => void handleExitToTitle()}
        />
      )}
    </div>
  );
};
