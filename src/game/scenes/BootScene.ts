import Phaser from 'phaser';
import { buildProceduralTextures } from '../sprites/TextureFactory';

const WALK_ROWS: readonly { dir: string; row: number }[] = [
  { dir: 'e', row: 0 },
  { dir: 'ne', row: 1 },
  { dir: 'n', row: 2 },
  { dir: 'nw', row: 3 },
  { dir: 'w', row: 4 },
  { dir: 'sw', row: 5 },
  { dir: 's', row: 6 },
  { dir: 'se', row: 7 },
];

const CAST_ROWS: readonly { dir: string; row: number }[] = [
  { dir: 'e', row: 8 },
  { dir: 'n', row: 9 },
  { dir: 'nw', row: 10 },
  { dir: 's', row: 11 },
  { dir: 'se', row: 12 },
  { dir: 'w', row: 13 },
  { dir: 'ne', row: 14 },
  { dir: 'sw', row: 15 },
];

const SHEET_COLS = 9;

const PX_IMAGE_ASSETS: readonly string[] = [
  'arena_tile',
  'enemy_swarm',
  'enemy_swarm_b',
  'enemy_shooter',
  'enemy_shooter_b',
  'enemy_charger',
  'enemy_charger_b',
  'enemy_elite',
  'enemy_elite_b',
  'enemy_boss',
  'enemy_boss_b',
  'arena_brazier',
  'arena_brazier_b',
  'shrine_obelisk',
  'spell_fire',
  'spell_water',
  'spell_earth',
  'spell_wind',
  'spell_ice',
  'spell_spear',
  'spell_mortar',
  'spell_orbit_blade',
  'spell_fissure',
  'gem_small',
  'gem_med',
  'gem_mega',
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public preload(): void {
    this.load.spritesheet('mage_sheet', '/assets/mage_sheet.png', {
      frameWidth: 68,
      frameHeight: 68,
    });
    for (const key of PX_IMAGE_ASSETS) {
      this.load.image(key, `/assets/px/${key}.png`);
    }
  }

  public create(): void {
    for (const key of PX_IMAGE_ASSETS) {
      if (this.textures.exists(key)) {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }

    if (this.textures.exists('mage_sheet')) {
      this.textures.get('mage_sheet').setFilter(Phaser.Textures.FilterMode.NEAREST);

      for (const { dir, row } of WALK_ROWS) {
        const key = `mage_walk_${dir}`;
        if (!this.anims.exists(key)) {
          const start = row * SHEET_COLS;
          this.anims.create({
            key,
            frames: this.anims.generateFrameNumbers('mage_sheet', {
              start,
              end: start + 7,
            }),
            frameRate: 11,
            repeat: -1,
          });
        }
      }

      for (const { dir, row } of CAST_ROWS) {
        const key = `mage_cast_${dir}`;
        if (!this.anims.exists(key)) {
          const start = row * SHEET_COLS;
          this.anims.create({
            key,
            frames: this.anims.generateFrameNumbers('mage_sheet', {
              start,
              end: start + 8,
            }),
            frameRate: 20,
            repeat: 0,
          });
        }
      }

      if (!this.anims.exists('mage_idle_s')) {
        this.anims.create({
          key: 'mage_idle_s',
          frames: this.anims.generateFrameNumbers('mage_sheet', {
            start: 16 * SHEET_COLS,
            end: 16 * SHEET_COLS + 3,
          }),
          frameRate: 4.5,
          repeat: -1,
        });
      }

      if (!this.anims.exists('mage_hurt')) {
        this.anims.create({
          key: 'mage_hurt',
          frames: this.anims.generateFrameNumbers('mage_sheet', {
            start: 17 * SHEET_COLS,
            end: 17 * SHEET_COLS + 3,
          }),
          frameRate: 16,
          repeat: 0,
        });
      }

      if (!this.anims.exists('mage_death')) {
        this.anims.create({
          key: 'mage_death',
          frames: this.anims.generateFrameNumbers('mage_sheet', {
            start: 18 * SHEET_COLS,
            end: 18 * SHEET_COLS + 5,
          }),
          frameRate: 9,
          repeat: 0,
        });
      }
    }

    buildProceduralTextures(this);
    this.scene.start('ArenaScene');
  }
}
