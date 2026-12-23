import Phaser from 'phaser';
import './styles.css';
import { loadGame } from './game/save';
import { WorldScene } from './game/worldScene';
import { HudController } from './ui/hud';

async function bootstrap(): Promise<void> {
  const gameRoot = document.getElementById('game-root');
  const hudRoot = document.getElementById('hud-root');
  if (!gameRoot || !hudRoot) return;

  let hud: HudController | null = null;

  const scene = new WorldScene({
    onSnapshot: (snap) => {
      hud?.update(snap);
    },
    onToast: (msg) => {
      hud?.showToast(msg);
    },
    onOpenStation: (building) => {
      hud?.openStationModal(building);
    },
  });

  const existingSave = await loadGame();
  hud = new HudController(hudRoot, scene, existingSave);

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: gameRoot,
    backgroundColor: '#0e1511',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    scene: [scene],
  });
}

void bootstrap();
