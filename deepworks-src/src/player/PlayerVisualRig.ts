import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../../assets/sprites/PixelAssetFactory';
import { RENDER_LAYERS } from '../rendering/RenderingManager';
import type { Player } from './Player';

/**
 * Modular multi-part visual rig for the playable explorer.
 * Separates body/boots, backpack, mining helmet/headlamp, held pickaxe, and headlamp light halo
 * so equipment upgrades in later phases swap layers independently.
 */
export class PlayerVisualRig {
  private readonly container: Phaser.GameObjects.Container;
  private readonly bodySprite: Phaser.GameObjects.Sprite;
  private readonly backpackSprite: Phaser.GameObjects.Image;
  private readonly helmetSprite: Phaser.GameObjects.Image;
  private readonly toolSprite: Phaser.GameObjects.Image;
  private readonly headlampHalo: Phaser.GameObjects.Image;

  private walkPhase = 0;
  private swingPhase = 0;

  constructor(scene: Phaser.Scene, startX: number, startY: number) {
    this.container = scene.add.container(Math.round(startX), Math.round(startY));
    this.container.setDepth(RENDER_LAYERS.PLAYER);

    this.backpackSprite = scene.add.image(-5, -14, TEXTURE_KEYS.EXPLORER_PACK).setOrigin(0.5, 0.5);
    this.bodySprite = scene.add.sprite(0, 0, TEXTURE_KEYS.EXPLORER_BODY_SHEET, 0).setOrigin(0.5, 1);
    this.helmetSprite = scene.add.image(0, -23, TEXTURE_KEYS.EXPLORER_HELMET).setOrigin(0.5, 0.5);
    this.toolSprite = scene.add.image(4, -13, TEXTURE_KEYS.TOOL_PICKAXE).setOrigin(0.15, 0.85);

    this.container.add([
      this.backpackSprite,
      this.bodySprite,
      this.helmetSprite,
      this.toolSprite,
    ]);

    this.headlampHalo = scene.add
      .image(startX, startY - 22, TEXTURE_KEYS.HEADLAMP_GLOW)
      .setDepth(RENDER_LAYERS.LIGHTING_OVERLAY - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(1.25)
      .setAlpha(0.85);
  }

  update(player: Player, dtSeconds: number, aimWorldX?: number, aimWorldY?: number): void {
    const x = Math.round(player.position.x);
    const y = Math.round(player.position.y);
    this.container.setPosition(x, y);

    const f = player.facing;
    this.bodySprite.setFlipX(f === -1);
    this.helmetSprite.setFlipX(f === -1);
    this.backpackSprite.setFlipX(f === -1);
    this.backpackSprite.setPosition(-5 * f, -14);

    // Body frame & micro-bob
    let bodyFrame = 0;
    let headBobY = 0;
    if (player.animationState === 'jump' || player.animationState === 'fall') {
      bodyFrame = 5;
      headBobY = player.animationState === 'jump' ? -1 : 1;
      this.walkPhase = 0;
    } else if (player.animationState === 'walk') {
      this.walkPhase = (this.walkPhase + dtSeconds * 9.5) % 4;
      bodyFrame = 1 + Math.floor(this.walkPhase);
      headBobY = bodyFrame === 2 || bodyFrame === 4 ? 1 : 0;
    } else {
      this.walkPhase = 0;
    }
    this.bodySprite.setFrame(bodyFrame);
    this.helmetSprite.setPosition(0, -23 + headBobY);

    // Equipment visual upgrades
    const mods = player.getEffectiveModifiers();
    const spec = player.getEffectiveMiningSpec();
    const hasCustomHelm = Boolean(player.equipment.getEquippedItemId('head'));
    const hasCustomBody = Boolean(player.equipment.getEquippedItemId('body'));
    const hasCustomPack = Boolean(player.equipment.getEquippedItemId('backpack'));

    if (hasCustomHelm) {
      this.helmetSprite.setTint(0xfbbf24);
    } else {
      this.helmetSprite.clearTint();
    }

    if (hasCustomBody) {
      this.bodySprite.setTint(0x93c5fd);
    } else {
      this.bodySprite.clearTint();
    }

    if (hasCustomPack) {
      this.backpackSprite.setTint(0xf59e0b);
      this.backpackSprite.setScale(1.15);
    } else {
      this.backpackSprite.clearTint();
      this.backpackSprite.setScale(1);
    }

    if (spec.toolId === 'copper_pickaxe') {
      this.toolSprite.setTint(0xfb923c);
    } else if (spec.toolId === 'survey_scanner') {
      this.toolSprite.setTint(0x38bdf8);
    } else {
      this.toolSprite.clearTint();
    }

    // Held pickaxe pose & mining swing
    this.toolSprite.setFlipX(f === -1);
    if (player.animationState === 'mine') {
      this.swingPhase = (this.swingPhase + dtSeconds * 16) % (Math.PI * 2);
      const swingDeg = Math.sin(this.swingPhase) * 42 + 12;
      this.toolSprite.setVisible(true);
      this.toolSprite.setPosition(4 * f, -13 + headBobY);
      this.toolSprite.setOrigin(f === 1 ? 0.15 : 0.85, 0.85);
      this.toolSprite.setAngle(swingDeg * f);
    } else if (player.animationState === 'interact') {
      this.toolSprite.setVisible(false);
    } else {
      this.swingPhase = 0;
      this.toolSprite.setVisible(true);
      this.toolSprite.setPosition(4 * f, -12 + headBobY);
      this.toolSprite.setOrigin(f === 1 ? 0.15 : 0.85, 0.85);
      this.toolSprite.setAngle(-24 * f);
    }

    // Aimed headlamp halo scaled by equipped light bonuses
    this.headlampHalo.setScale(1.25 * mods.lightRadiusMult);
    this.headlampHalo.setAlpha(Math.min(1, 0.82 + (mods.lightRadiusMult - 1) * 0.25));

    let beamOffsetX = f * 24;
    let beamOffsetY = -2;
    if (typeof aimWorldX === 'number' && typeof aimWorldY === 'number') {
      const dx = aimWorldX - player.position.x;
      const dy = aimWorldY - (player.position.y - 22);
      const len = Math.hypot(dx, dy);
      if (len > 4) {
        const reach = Math.min(34 * mods.lightRadiusMult, len * 0.35);
        beamOffsetX = (dx / len) * reach;
        beamOffsetY = (dy / len) * reach;
      }
    }
    this.headlampHalo.setPosition(x + beamOffsetX, y - 22 + beamOffsetY);
  }

  destroy(): void {
    this.headlampHalo.destroy();
    this.container.destroy(true);
  }
}
