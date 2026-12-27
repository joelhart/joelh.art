import * as Phaser from 'phaser';
import { HOTBAR_SIZE } from '../engine/GameSimulation';
import { TouchPathfinder } from '../engine/TouchPathfinder';
import { InputState } from '../types/player';
import { CHUNK_SIZE, TILE_SIZE, TileId } from '../types/world';
import { GameBridge } from '../bridge/GameBridge';
import { ChunkRenderer } from './ChunkRenderer';
import { ParallaxSky } from './ParallaxSky';
import { ArtAtlas, getArtAtlas } from './PixelArtFactory';

interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: number;
  size: number;
}

export class SandboxScene extends Phaser.Scene {
  private bridge!: GameBridge;
  private atlas!: ArtAtlas;
  private sky!: ParallaxSky;
  private chunkRenderer!: ChunkRenderer;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private cursorGfx!: Phaser.GameObjects.Graphics;
  private crackSprite!: Phaser.GameObjects.Image;
  private particleGfx!: Phaser.GameObjects.Graphics;
  private lightGlowGfx!: Phaser.GameObjects.Graphics;

  private keys!: {
    a: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
  };

  private pointerDownLeft = false;
  private pointerDownRight = false;
  private pointerScreenX = 0;
  private pointerScreenY = 0;
  private hasMouseMoved = false;

  private activeTouchGoalTile: { tx: number; ty: number; action: 'mine' | 'place' | 'move' } | null = null;
  private activeTouchPointerId: number | null = null;
  private pinchActive = false;
  private lastTouchDragTile: { tx: number; ty: number } | null = null;
  private readonly pathfinder = new TouchPathfinder();
  private readonly debris: DebrisParticle[] = [];
  private pinchStartDist = 0;
  private pinchStartZoom = 2.5;

  private jumpJustPressed = false;
  private camSmoothX = 0;
  private camSmoothY = 0;
  private walkAnimTimer = 0;
  private snapshotAccum = 0;

  constructor() {
    super({ key: 'SandboxScene' });
  }

  public init(data: { bridge: GameBridge }): void {
    this.bridge = data.bridge;
  }

  public create(): void {
    this.atlas = getArtAtlas();
    this.registerTextures();

    this.sky = new ParallaxSky(this);
    this.chunkRenderer = new ChunkRenderer(this, this.atlas);

    // Player sprite anchored at bottom center matching 12x28 hitbox
    this.playerSprite = this.add.sprite(0, 0, 'tf_player', 0).setOrigin(0.5, 1).setDepth(20);
    this.lightGlowGfx = this.add.graphics().setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
    this.crackSprite = this.add.image(0, 0, 'tf_cracks', 0).setOrigin(0, 0).setDepth(10).setVisible(false);
    this.cursorGfx = this.add.graphics().setDepth(25);
    this.particleGfx = this.add.graphics().setDepth(22);

    const sim = this.bridge.simulation;
    const worldPxW = sim.world.widthTiles * TILE_SIZE;
    const worldPxH = sim.world.heightTiles * TILE_SIZE;

    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldPxW, worldPxH);
    cam.setZoom(sim.cameraZoom);

    this.camSmoothX = sim.player.x + sim.player.width * 0.5;
    this.camSmoothY = sim.player.y + sim.player.height * 0.5;
    cam.centerOn(this.camSmoothX, this.camSmoothY);

    this.setupInputs();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  private registerTextures(): void {
    if (!this.textures.exists('tf_player')) {
      const sheetTex = this.textures.addCanvas('tf_player', this.atlas.playerSheet)!;
      for (let i = 0; i < 10; i++) {
        sheetTex.add(i, 0, i * 24, 0, 24, 32);
      }
    }

    if (!this.textures.exists('tf_cracks')) {
      const crackTex = this.textures.addCanvas('tf_cracks', this.atlas.crackSheet)!;
      for (let i = 0; i < 4; i++) {
        crackTex.add(i, 0, i * 16, 0, 16, 16);
      }
    }
  }

  private setupInputs(): void {
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = {
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
        right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
        up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
        space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false),
      };

      kb.on('keydown', (ev: KeyboardEvent) => {
        if (this.bridge.isUiModalOpen()) return;
        if (ev.code === 'Space' || ev.code === 'KeyW' || ev.code === 'ArrowUp') {
          this.jumpJustPressed = true;
          this.pathfinder.clear();
          this.activeTouchGoalTile = null;
        }
        if (ev.key >= '1' && ev.key <= '9') {
          const idx = Number(ev.key) - 1;
          if (idx >= 0 && idx < HOTBAR_SIZE) {
            this.bridge.selectHotbar(idx);
          }
        } else if (ev.code === 'Equal' || ev.code === 'NumpadAdd') {
          this.bridge.adjustZoom(0.25);
        } else if (ev.code === 'Minus' || ev.code === 'NumpadSubtract') {
          this.bridge.adjustZoom(-0.25);
        }
      });
    }

    this.input.mouse?.disableContextMenu();

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.pointerScreenX = pointer.x;
      this.pointerScreenY = pointer.y;
      if (!pointer.wasTouch) {
        this.hasMouseMoved = true;
      }

      // Pinch zoom tracking (only when initiated on canvas)
      if (this.pinchActive && this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const dist = Phaser.Math.Distance.Between(
          this.input.pointer1.x,
          this.input.pointer1.y,
          this.input.pointer2.x,
          this.input.pointer2.y,
        );
        if (this.pinchStartDist > 10) {
          const scale = dist / this.pinchStartDist;
          this.bridge.setZoom(this.pinchStartZoom * scale);
        }
        return;
      }

      // Drag-to-mine or drag-to-place with single touch finger on canvas
      if (
        pointer.wasTouch &&
        !this.pinchActive &&
        pointer.isDown &&
        pointer.id === this.activeTouchPointerId &&
        !this.bridge.isUiModalOpen()
      ) {
        this.handleTouchWorldTap(pointer, true);
      }
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.bridge.isUiModalOpen()) return;
      if (pointer.downElement && pointer.downElement !== this.game.canvas) return;

      this.pointerScreenX = pointer.x;
      this.pointerScreenY = pointer.y;

      // Multi-touch pinch initialization (only on canvas touch pointers)
      if (pointer.wasTouch && this.input.pointer1.isDown && this.input.pointer2.isDown) {
        this.pinchActive = true;
        this.activeTouchPointerId = null;
        this.lastTouchDragTile = null;
        this.pinchStartDist = Phaser.Math.Distance.Between(
          this.input.pointer1.x,
          this.input.pointer1.y,
          this.input.pointer2.x,
          this.input.pointer2.y,
        );
        this.pinchStartZoom = this.bridge.simulation.cameraZoom;
        return;
      }

      if (pointer.wasTouch) {
        this.pinchActive = false;
        this.activeTouchPointerId = pointer.id;
        this.lastTouchDragTile = null;
        this.bridge.enableTouchMode();
        this.handleTouchWorldTap(pointer, false);
        return;
      }

      this.hasMouseMoved = true;
      if (pointer.rightButtonDown()) {
        this.pointerDownRight = true;
      } else {
        this.pointerDownLeft = true;
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) {
        this.pinchStartDist = 0;
        if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) {
          this.pinchActive = false;
        }
        if (pointer.id === this.activeTouchPointerId) {
          this.activeTouchPointerId = null;
          this.lastTouchDragTile = null;
        }
        this.pointerDownLeft = false;
        this.pointerDownRight = false;
        return;
      }
      if (!pointer.leftButtonDown()) this.pointerDownLeft = false;
      if (!pointer.rightButtonDown()) this.pointerDownRight = false;
      if (!this.pointerDownLeft && !this.pointerDownRight && !this.activeTouchGoalTile) {
        this.bridge.simulation.clearMining();
      }
    });

    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _gx: unknown, _gy: unknown, deltaY: number) => {
      if (this.bridge.isUiModalOpen()) return;
      if (this.keys?.s?.isDown || this.keys?.down?.isDown) {
        this.bridge.adjustZoom(deltaY > 0 ? -0.25 : 0.25);
      } else {
        const next = (this.bridge.simulation.player.selectedHotbarIndex + (deltaY > 0 ? 1 : -1) + HOTBAR_SIZE) % HOTBAR_SIZE;
        this.bridge.selectHotbar(next);
      }
    });
  }

  private handleTouchWorldTap(pointer: Phaser.Input.Pointer, isDrag: boolean): void {
    const sim = this.bridge.simulation;
    const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(worldPt.x / TILE_SIZE);
    const ty = Math.floor(worldPt.y / TILE_SIZE);
    if (!sim.world.inBounds(tx, ty)) return;

    if (isDrag && this.lastTouchDragTile && this.lastTouchDragTile.tx === tx && this.lastTouchDragTile.ty === ty) {
      return;
    }
    this.lastTouchDragTile = { tx, ty };

    const tileId = sim.world.getTile(tx, ty);
    const mode = sim.touchMode;
    const activeDef = sim.getActiveItemDef();
    const holdingPlaceable = Boolean(activeDef && (activeDef.placesTile !== undefined || activeDef.placesWall !== undefined));
    const wantsWall = activeDef?.placesWall !== undefined;

    if (mode === 'mine') {
      if (tileId !== TileId.Air) {
        this.activeTouchGoalTile = { tx, ty, action: 'mine' };
        if (!sim.isTileInReach(tx, ty) && !isDrag) {
          this.pathfinder.setGoal(tx, ty, 4.0);
        } else if (sim.isTileInReach(tx, ty)) {
          this.pathfinder.clear();
        }
      } else if (!isDrag) {
        this.activeTouchGoalTile = { tx, ty, action: 'move' };
        this.pathfinder.setGoal(tx, ty, 0.75);
      }
      return;
    }

    if (mode === 'place') {
      if (!holdingPlaceable) {
        if (!isDrag) {
          this.bridge.setActionHint('Select a block, platform, or torch in hotbar');
        }
        return;
      }

      if (sim.isTileInReach(tx, ty)) {
        const check = sim.canPlaceAt(tx, ty);
        if (check.valid) {
          if (sim.placeAt(tx, ty)) {
            this.bridge.setActionHint(null);
            this.bridge.emitSnapshot(true);
          }
        } else if (!isDrag && check.reason) {
          this.bridge.setActionHint(check.reason);
        }
      } else if (!isDrag) {
        this.activeTouchGoalTile = { tx, ty, action: 'place' };
        this.pathfinder.setGoal(tx, ty, 4.2);
      }
      return;
    }

    // Smart ('auto') mode
    if (tileId !== TileId.Air) {
      this.activeTouchGoalTile = { tx, ty, action: 'mine' };
      if (!sim.isTileInReach(tx, ty) && !isDrag) {
        this.pathfinder.setGoal(tx, ty, 4.0);
      } else if (sim.isTileInReach(tx, ty)) {
        this.pathfinder.clear();
      }
      return;
    }

    if (holdingPlaceable) {
      if (sim.isTileInReach(tx, ty)) {
        const check = sim.canPlaceAt(tx, ty);
        if (check.valid) {
          if (sim.placeAt(tx, ty)) {
            this.bridge.setActionHint(null);
            this.bridge.emitSnapshot(true);
          }
          return;
        }
        if (!isDrag && sim.world.hasPlacementSupport(tx, ty, wantsWall)) {
          if (check.reason) this.bridge.setActionHint(check.reason);
          return;
        }
      } else if (!isDrag && sim.world.hasPlacementSupport(tx, ty, wantsWall)) {
        this.activeTouchGoalTile = { tx, ty, action: 'place' };
        this.pathfinder.setGoal(tx, ty, 4.2);
        return;
      }
    }

    if (!isDrag) {
      this.activeTouchGoalTile = { tx, ty, action: 'move' };
      this.pathfinder.setGoal(tx, ty, 0.75);
    }
  }

  public update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const sim = this.bridge.simulation;
    const modalOpen = this.bridge.isUiModalOpen();

    // Assemble player input from keyboard + virtual touch controls + touch pathfinder
    const touchPad = this.bridge.virtualInput;
    if (touchPad.left || touchPad.right || touchPad.jumpPressed) {
      this.pathfinder.clear();
      this.activeTouchGoalTile = null;
    }

    const pathInput = !modalOpen ? this.pathfinder.update(sim.player, sim.world, dt, time / 1000) : {};

    const kbLeft = !modalOpen && (this.keys?.a.isDown || this.keys?.left.isDown);
    const kbRight = !modalOpen && (this.keys?.d.isDown || this.keys?.right.isDown);
    const kbDown = !modalOpen && (this.keys?.s.isDown || this.keys?.down.isDown);
    const kbJumpHeld = !modalOpen && (this.keys?.space.isDown || this.keys?.w.isDown || this.keys?.up.isDown);

    const input: InputState = {
      left: Boolean(kbLeft || touchPad.left || pathInput.left),
      right: Boolean(kbRight || touchPad.right || pathInput.right),
      up: Boolean(kbJumpHeld || touchPad.jumpHeld),
      down: Boolean(kbDown || touchPad.down),
      jumpPressed: !modalOpen && (this.jumpJustPressed || touchPad.jumpPressed || Boolean(pathInput.jumpPressed)),
      jumpHeld: Boolean(kbJumpHeld || touchPad.jumpHeld || pathInput.jumpHeld),
    };
    this.jumpJustPressed = false;
    this.bridge.consumeVirtualJumpEdge();

    if (!modalOpen) {
      const physEvents = sim.step(dt, input);
      if (physEvents.landed) {
        this.spawnDustBurst(sim.player.x + sim.player.width * 0.5, sim.player.y + sim.player.height, 0xb8c2d1, 5);
      }
      if (physEvents.fallDamage > 0 || physEvents.respawned) {
        this.bridge.emitSnapshot(true);
      }
    }

    // Handle active mining / placement
    if (!modalOpen) {
      this.processWorldInteraction(dt);
    }

    // Sync loaded chunks to renderer
    const centerTx = Math.floor((sim.player.x + sim.player.width * 0.5) / TILE_SIZE);
    const centerTy = Math.floor((sim.player.y + sim.player.height * 0.5) / TILE_SIZE);
    const activeChunks = sim.world.ensureChunksAround(centerTx, centerTy, 2);
    this.chunkRenderer.syncChunks(activeChunks, sim.world);

    // Camera zoom & smooth follow with gentle look-ahead
    const cam = this.cameras.main;
    if (Math.abs(cam.zoom - sim.cameraZoom) > 0.005) {
      cam.setZoom(Phaser.Math.Linear(cam.zoom, sim.cameraZoom, 0.25));
    }

    const targetCamX = sim.player.x + sim.player.width * 0.5 + sim.player.facing * 18;
    const targetCamY = sim.player.y + sim.player.height * 0.42;
    const followLerp = 1 - Math.exp(-10 * dt);
    this.camSmoothX = Phaser.Math.Linear(this.camSmoothX, targetCamX, followLerp);
    this.camSmoothY = Phaser.Math.Linear(this.camSmoothY, targetCamY, followLerp);
    cam.centerOn(Math.round(this.camSmoothX * 2) / 2, Math.round(this.camSmoothY * 2) / 2);

    // Render sky & parallax backdrop
    const surfaceY = sim.world.getSurfaceY(centerTx) * TILE_SIZE;
    const undergroundFactor = Math.max(0, Math.min(1, (this.camSmoothY - surfaceY - 40) / 260));
    this.sky.render(
      this.scale.width,
      this.scale.height,
      cam.scrollX,
      cam.scrollY,
      sim.timeOfDay,
      undergroundFactor,
      time / 1000,
    );

    // Update animated player sprite & subtle player lantern aura
    this.updatePlayerVisuals(dt, time);
    this.updateMiningCursorAndCracks();
    this.updateParticles(dt);

    // Throttled HUD update (~10 Hz)
    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.1) {
      this.snapshotAccum = 0;
      this.bridge.emitSnapshot(false);
    }
  }

  private processWorldInteraction(dt: number): void {
    const sim = this.bridge.simulation;

    // Touch approach-and-mine / approach-and-place completion
    if (this.activeTouchGoalTile?.action === 'mine') {
      const { tx, ty } = this.activeTouchGoalTile;
      if (sim.world.getTile(tx, ty) === TileId.Air) {
        this.activeTouchGoalTile = null;
        sim.clearMining();
      } else if (sim.isTileInReach(tx, ty)) {
        this.pathfinder.clear();
        const broke = sim.mineAt(tx, ty, dt, false);
        if (broke) {
          this.onTileBroken(broke.tx, broke.ty, broke.color);
          this.activeTouchGoalTile = null;
        }
        return;
      } else if (!this.pathfinder.hasGoal()) {
        this.activeTouchGoalTile = null;
        sim.clearMining();
        this.bridge.setActionHint('Cannot reach block');
      }
    } else if (this.activeTouchGoalTile?.action === 'place') {
      const { tx, ty } = this.activeTouchGoalTile;
      if (sim.isTileInReach(tx, ty)) {
        this.pathfinder.clear();
        const check = sim.canPlaceAt(tx, ty);
        if (check.valid) {
          if (sim.placeAt(tx, ty)) {
            this.bridge.setActionHint(null);
            this.bridge.emitSnapshot(true);
          }
        } else if (check.reason) {
          this.bridge.setActionHint(check.reason);
        }
        this.activeTouchGoalTile = null;
        return;
      } else if (!this.pathfinder.hasGoal()) {
        this.activeTouchGoalTile = null;
        this.bridge.setActionHint('Cannot reach spot');
      }
    }

    if (!this.hasMouseMoved || (!this.pointerDownLeft && !this.pointerDownRight)) {
      return;
    }

    const worldPt = this.cameras.main.getWorldPoint(this.pointerScreenX, this.pointerScreenY);
    const tx = Math.floor(worldPt.x / TILE_SIZE);
    const ty = Math.floor(worldPt.y / TILE_SIZE);
    const activeDef = sim.getActiveItemDef();
    const holdingPlaceable = Boolean(activeDef && (activeDef.placesTile !== undefined || activeDef.placesWall !== undefined));

    if (this.pointerDownLeft) {
      if (holdingPlaceable) {
        if (sim.placeAt(tx, ty)) {
          this.bridge.emitSnapshot(true);
        }
      } else {
        const broke = sim.mineAt(tx, ty, dt, false);
        if (broke) this.onTileBroken(broke.tx, broke.ty, broke.color);
      }
    } else if (this.pointerDownRight) {
      // Right click mines foreground blocks (or walls if Alt is held / tile is Air)
      const tileId = sim.world.getTile(tx, ty);
      const broke = sim.mineAt(tx, ty, dt, tileId === TileId.Air);
      if (broke) this.onTileBroken(broke.tx, broke.ty, broke.color);
    }
  }

  private onTileBroken(tx: number, ty: number, colorStr: string): void {
    const color = colorStr.startsWith('#') ? parseInt(colorStr.slice(1), 16) : 0x8b95a6;
    this.spawnDustBurst((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, color, 10);
    this.bridge.emitSnapshot(true);
  }

  private updatePlayerVisuals(dt: number, timeMs: number): void {
    const p = this.bridge.simulation.player;
    this.playerSprite.setPosition(Math.round(p.x + p.width * 0.5), Math.round(p.y + p.height));
    this.playerSprite.setFlipX(p.facing === -1);

    this.walkAnimTimer += dt;
    let frame = 0;
    if (p.animState === 'swing') {
      frame = p.swingTimer > 0.09 ? 8 : 9;
    } else if (p.animState === 'jump') {
      frame = 6;
    } else if (p.animState === 'fall') {
      frame = 7;
    } else if (p.animState === 'walk') {
      frame = 2 + (Math.floor(this.walkAnimTimer * 10) % 4);
    } else {
      frame = Math.floor(this.walkAnimTimer * 2) % 2;
    }
    this.playerSprite.setFrame(frame);

    // Subtle warm lantern glow when holding torch or campfire or deep underground
    const active = this.bridge.simulation.getActiveItemDef();
    const holdingTorch = active?.id === 'torch' || active?.id === 'campfire';
    this.lightGlowGfx.clear();
    if (holdingTorch) {
      const flicker = 0.09 + 0.02 * Math.sin(timeMs * 0.015);
      this.lightGlowGfx.fillStyle(0xffb85c, flicker);
      this.lightGlowGfx.fillCircle(p.x + p.width * 0.5 + p.facing * 6, p.y + 12, 46);
    }
  }

  private updateMiningCursorAndCracks(): void {
    const sim = this.bridge.simulation;

    // Mining cracks
    if (sim.miningProgress && sim.miningProgress.hardness > 0) {
      const ratio = Math.min(0.99, sim.miningProgress.damage / sim.miningProgress.hardness);
      const stage = Math.min(3, Math.floor(ratio * 4));
      this.crackSprite
        .setPosition(sim.miningProgress.tx * TILE_SIZE, sim.miningProgress.ty * TILE_SIZE)
        .setFrame(stage)
        .setVisible(true);
    } else {
      this.crackSprite.setVisible(false);
    }

    // Tile hover / touch target highlight
    this.cursorGfx.clear();
    if (this.bridge.isUiModalOpen()) {
      this.bridge.setActiveTargetLabel(null);
      return;
    }

    if (!this.hasMouseMoved) {
      if (this.activeTouchGoalTile) {
        const { tx, ty, action } = this.activeTouchGoalTile;
        const borderColor = action === 'mine' ? 0xfbbf24 : action === 'place' ? 0x38bdf8 : 0x94a3b8;
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        this.cursorGfx.fillStyle(borderColor, 0.16);
        this.cursorGfx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        this.cursorGfx.lineStyle(1, borderColor, 0.85);
        this.cursorGfx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      }
      this.bridge.setActiveTargetLabel(null);
      return;
    }

    const worldPt = this.cameras.main.getWorldPoint(this.pointerScreenX, this.pointerScreenY);
    const tx = Math.floor(worldPt.x / TILE_SIZE);
    const ty = Math.floor(worldPt.y / TILE_SIZE);
    if (!sim.world.inBounds(tx, ty)) {
      this.bridge.setActiveTargetLabel(null);
      return;
    }

    const inReach = sim.isTileInReach(tx, ty);
    const activeDef = sim.getActiveItemDef();
    const holdingPlaceable = Boolean(activeDef && (activeDef.placesTile !== undefined || activeDef.placesWall !== undefined));

    let borderColor = 0xf8fafc;
    let fillAlpha = 0.1;
    if (!inReach) {
      borderColor = 0xef4444;
      fillAlpha = 0.06;
    } else if (holdingPlaceable) {
      const check = sim.canPlaceAt(tx, ty);
      borderColor = check.valid ? 0x38bdf8 : 0xf59e0b;
      fillAlpha = check.valid ? 0.18 : 0.08;
    } else if (sim.world.getTile(tx, ty) !== TileId.Air) {
      borderColor = 0xfbbf24;
      fillAlpha = 0.15;
    }

    const px = tx * TILE_SIZE;
    const py = ty * TILE_SIZE;
    this.cursorGfx.fillStyle(borderColor, fillAlpha);
    this.cursorGfx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    this.cursorGfx.lineStyle(1, borderColor, inReach ? 0.85 : 0.4);
    this.cursorGfx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

    const tile = sim.world.getTile(tx, ty);
    this.bridge.setActiveTargetLabel(tile !== TileId.Air ? `${tx}, ${ty}` : null);
  }

  private spawnDustBurst(wx: number, wy: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.debris.push({
        x: wx + (Math.random() - 0.5) * 8,
        y: wy + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 95,
        vy: -30 - Math.random() * 85,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        color,
        size: Math.random() > 0.5 ? 3 : 2,
      });
    }
  }

  private updateParticles(dt: number): void {
    this.particleGfx.clear();
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.debris.splice(i, 1);
        continue;
      }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = 1 - p.life / p.maxLife;
      this.particleGfx.fillStyle(p.color, alpha);
      this.particleGfx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
  }

  private onShutdown(): void {
    this.chunkRenderer?.destroy();
    this.sky?.destroy();
  }
}

export function computeInitialChunksForDebug(cx: number, cy: number): number {
  return cx * CHUNK_SIZE + cy;
}
