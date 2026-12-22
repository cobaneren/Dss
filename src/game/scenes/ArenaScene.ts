import Phaser from 'phaser';
import { GAME_DPR_CAP, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../GameController';
import { DEFAULT_SETTINGS, gameBridge } from '../bridge';
import { ObjectPool } from '../core/ObjectPool';
import { SpatialHash } from '../core/SpatialHash';
import {
  rollAugmentChoices,
  rollSingleReplacementAugment,
} from '../data/augments';
import { addCounts, singleElementCounts } from '../data/elements';
import { pickPrimaryParent, resolveSpell } from '../data/recipes';
import {
  getWaveSpecForTime,
  MAX_CONCURRENT_ENEMIES,
  rollArchetypeFromWave,
} from '../data/waves';
import type {
  AugmentChoiceCard,
  AugmentId,
  BossHudState,
  ElementId,
  EliteAffix,
  EnemyArchetype,
  ForgedCodexEntry,
  GameCommandApi,
  GamePhase,
  GameSettings,
  GameSpeed,
  OwnedSpellSnapshot,
  SlotLocation,
  SpellSpec,
} from '../types';

const WORLD_W = 2400;
const WORLD_H = 1800;
const PLAYER_SPEED = 245;
const PLAYER_HITBOX_RADIUS = 8;
const INVULN_SEC = 0.4;
const PASSIVE_REGEN_PER_SEC = 0.9;
const MAX_ACTIVE_SLOTS = 4;
const MAX_RESERVE_SLOTS = 3;
const MAX_ENEMIES = MAX_CONCURRENT_ENEMIES;
const MAX_GEMS = 80;
const PICKUP_RADIUS = 118;
const HUD_SNAPSHOT_INTERVAL_SEC = 0.12; // ~8.3 Hz cap for React HUD
const SHRINE_CHARGE_SEC = 2.5;
const SHRINE_RADIUS = 88;
const SHRINE_BUFF_SEC = 10;
const SHRINE_FIRST_DELAY_SEC = 32;
const SHRINE_COOLDOWN_SEC = 68;
const BOSS_SPAWN_SEC = 720; // 12:00 Final Boss
const BOSS_NAME = 'The Archon of Ash & Glass';
const UNPAUSE_RAMP_SEC = 0.6;

interface OwnedSpellSlot {
  uid: number;
  spec: SpellSpec;
  cooldownLeftMs: number;
  burstRemaining: number;
  burstDelayMs: number;
  burstTargetX: number;
  burstTargetY: number;
  totalDamage: number;
  totalKills: number;
  activeSeconds: number;
}

interface EnemyEntity {
  active: boolean;
  archetype: EnemyArchetype;
  affix?: EliteAffix;
  x: number;
  y: number;
  kbX: number;
  kbY: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  xpValue: number;
  flashLeft: number;
  slowLeft: number;
  slowFactor: number;
  burnLeft: number;
  burnDps: number;
  burnTickAccum: number;
  burnOwnerUid: number;
  reactionCd: number;
  shootCd: number;
  telegraphLeft: number;
  chargeState: 'chase' | 'telegraph' | 'dash' | 'recover';
  chargeTimer: number;
  dashVx: number;
  dashVy: number;
  dashAngle: number;
  animPhase: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  telegraphGlow: Phaser.GameObjects.Image;
  telegraphLine: Phaser.GameObjects.Image;
}

interface DragonEntity {
  active: boolean;
  ownerUid: number;
  spec: SpellSpec;
  x: number;
  y: number;
  angle: number;
  speed: number;
  lifeLeft: number;
  maxLife: number;
  age: number;
  breathAccum: number;
  trailAccum: number;
  dmgScale: number;
  trailX: Float32Array;
  trailY: Float32Array;
  trailHead: number;
  hitCooldowns: Map<number, number>;
  headSprite: Phaser.GameObjects.Image;
  headGlow: Phaser.GameObjects.Image;
  segments: Phaser.GameObjects.Image[];
}

interface PlayerProjectile {
  active: boolean;
  ownerUid: number;
  spec: SpellSpec;
  isMortar: boolean;
  isSplitShard: boolean;
  isBoomerang: boolean;
  returning: boolean;
  apexLeft: number;
  homingStrength: number;
  trailTimer: number;
  shatterDone: boolean;
  chainDone: boolean;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  flightTime: number;
  flightElapsed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierceLeft: number;
  bouncesLeft: number;
  aoeRadius: number;
  knockback: number;
  burnDps: number;
  burnSec: number;
  slowFactor: number;
  slowSec: number;
  lifeLeft: number;
  spinSpeed: number;
  baseScale: number;
  hitIds: Set<number>;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
}

interface PendingEcho {
  delayLeft: number;
  slotUid: number;
  tx: number;
  ty: number;
}

interface DelayedSpellEffect {
  kind: 'aftershock' | 'fissure' | 'meteor' | 'wake';
  delayLeft: number;
  ownerUid: number;
  spec: SpellSpec;
  x: number;
  y: number;
  radius: number;
  damage: number;
  knockback: number;
  dmgScale: number;
}

interface OrbitSatellite {
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
}

interface SpellZone {
  active: boolean;
  ownerUid: number;
  spec: SpellSpec;
  isVortex: boolean;
  stormSpit: boolean;
  spitAccum: number;
  implodeOnEnd: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  burnDps: number;
  burnSec: number;
  slowFactor: number;
  slowSec: number;
  pullForce: number;
  durationLeft: number;
  maxDuration: number;
  tickInterval: number;
  tickAccum: number;
  tint: number;
  sprite: Phaser.GameObjects.Image;
}

interface SpellBeam {
  active: boolean;
  life: number;
  maxLife: number;
  sprite: Phaser.GameObjects.Image;
}

interface EnemyBullet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  lifeLeft: number;
  sprite: Phaser.GameObjects.Image;
}

interface XpGem {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
  bobPhase: number;
  sprite: Phaser.GameObjects.Image;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  sprite: Phaser.GameObjects.Image;
}

interface DamagePop {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  bitmapText: Phaser.GameObjects.BitmapText;
}

interface AmbientMote {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
  amp: number;
}

export class ArenaScene extends Phaser.Scene {
  // Core state
  private phase: GamePhase = 'TITLE';
  private isStartingPick = true;
  private mustFreeSlotForLevelUp = false;
  private elapsedSec = 0;
  private wave = 1;
  private waveLabel = 'Swarm Awakening';
  private level = 1;
  private xp = 0;
  private xpToNext = 24;
  private hp = 100;
  private maxHp = 100;
  private kills = 0;
  private syntheses = 0;
  private activeEnemyCount = 0;
  private activeGemCount = 0;
  private pendingPicks = 0;
  private pendingAugments = 0;
  private invulnLeft = 0;
  private hitstopLeft = 0;
  private shakeIntensity = 0;
  private spawnTimer = 0.6;
  private nextSpellUid = 1;
  private snapshotAccum = 0;
  private smoothedFps = 60;
  private causeOfDeath = '';
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  // Milestone 3: Wave Elites, Mana Shrines & Augments state
  private triggeredElites = new Set<number>();
  private shrineActive = false;
  private shrineX = WORLD_W / 2;
  private shrineY = WORLD_H / 2;
  private shrineCharge = 0;
  private nextShrineTimer = SHRINE_FIRST_DELAY_SEC;
  private shrineBuffLeft = 0;
  private shrineObelisk!: Phaser.GameObjects.Image;
  private shrineRing!: Phaser.GameObjects.Image;
  private shrineProgressRing!: Phaser.GameObjects.Image;
  private shrineArrow!: Phaser.GameObjects.Image;

  private ownedAugments = new Set<AugmentId>();
  private banishedAugments = new Set<AugmentId>();
  private augmentChoices: AugmentChoiceCard[] = [];
  private rerollsLeft = 2;
  private banishesLeft = 1;
  private twinCrucibleBuffLeft = 0;
  private kineticMoveCharge = 0;
  private kineticStillTimer = 0;
  private enemyDebtHpMult = 1;
  private pendingEchoes: PendingEcho[] = [];
  private delayedEffects: DelayedSpellEffect[] = [];
  private orbitSatellites: OrbitSatellite[] = [];
  private orbitPhase = 0;
  private orbitHitCooldowns = new Map<number, number>();

  // Milestone 4: Speed toggle, 0.6s unpause slow-mo ramp, Final Boss & Endless mode
  private gameSpeed: GameSpeed = 1;
  private unpauseRampLeft = 0;
  private bossSpawned = false;
  private bossDefeated = false;
  private endlessMode = false;
  private bossEntity: EnemyEntity | null = null;
  private bossPatternIndex = 0;
  private bossPhase2Triggered = false;
  private bossSecondSpiralDelay = 0;
  private bossSpiralOffset = 0;

  // Session synthesis caches (in-memory only)
  private spellCache = new Map<string, SpellSpec>();
  private discoveredCoreKeys = new Set<string>();
  private forgedCodexMap = new Map<string, ForgedCodexEntry>();

  // Camera follow position (world space)
  private camFocusX = WORLD_W / 2;
  private camFocusY = WORLD_H / 2;

  // Inventory (4 Active + 3 Reserve)
  private activeSlots: (OwnedSpellSlot | null)[] = [null, null, null, null];
  private reserveSlots: (OwnedSpellSlot | null)[] = [null, null, null];

  // Player
  private playerX = WORLD_W / 2;
  private playerY = WORLD_H / 2;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerHitbox!: Phaser.GameObjects.Image;
  private playerAura!: Phaser.GameObjects.Image;
  private playerRuneRing!: Phaser.GameObjects.Image;
  private walkAnimPhase = 0;
  private playerDir: 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne' = 's';
  private playerMoving = false;
  private playerCastAnimLeft = 0;
  private playerCastCooldownLeft = 0;
  private playerHurtAnimLeft = 0;
  private brazierSprites: Phaser.GameObjects.Image[] = [];
  private brazierFrameB = false;
  private brazierTimer = 0;

  // Input
  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
  };
  private joyX = 0;
  private joyY = 0;

  // Systems & pools
  private enemyGrid = new SpatialHash<EnemyEntity>(96);
  private queryScratch: EnemyEntity[] = [];
  private sepScratch: EnemyEntity[] = [];
  private enemyPool!: ObjectPool<EnemyEntity>;
  private projPool!: ObjectPool<PlayerProjectile>;
  private zonePool!: ObjectPool<SpellZone>;
  private beamPool!: ObjectPool<SpellBeam>;
  private dragonPool!: ObjectPool<DragonEntity>;
  private enemyBulletPool!: ObjectPool<EnemyBullet>;
  private gemPool!: ObjectPool<XpGem>;
  private particlePool!: ObjectPool<Particle>;
  private dmgPopPool!: ObjectPool<DamagePop>;
  private ambientMotes: AmbientMote[] = [];
  private enemyIdMap = new WeakMap<EnemyEntity, number>();
  private nextEnemyId = 1;

  constructor() {
    super('ArenaScene');
  }

  public create(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setBackgroundColor('#0d0a1c');
    cam.setZoom(GAME_DPR_CAP);

    this.buildArenaEnvironment();
    this.buildPlayerVisuals();
    this.buildShrineVisuals();
    this.buildPools();
    this.buildAmbientMotes();
    this.buildInput();
    this.buildVignette();

    this.camFocusX = this.playerX;
    this.camFocusY = this.playerY;
    cam.centerOn(this.camFocusX, this.camFocusY);

    this.registerCommands();
    this.emitSnapshot();

    this.events.once('shutdown', () => {
      gameBridge.registerCommands(null);
    });
  }

  private buildArenaEnvironment(): void {
    // Single tiled stone floor + single pre-baked sanctum seal + static architectural landmarks (ZERO Graphics redraw)
    const floor = this.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'arena_tile');
    floor.setOrigin(0, 0).setDepth(0);

    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;

    this.add
      .image(cx, cy, 'sanctum_ring')
      .setAlpha(0.52)
      .setDepth(2);

    // 4 Cardinal floor rune medallions (subtle orientation landmarks)
    const cardinalOffsets: [number, number][] = [
      [0, -560],
      [560, 0],
      [0, 560],
      [-560, 0],
    ];
    for (const [ox, oy] of cardinalOffsets) {
      this.add
        .image(cx + ox, cy + oy, 'arena_rune_stone')
        .setScale(0.84)
        .setAlpha(0.68)
        .setDepth(2);
    }

    // 4 Inner diagonal Sanctuary Braziers + 4 Outer Corner Braziers (purely ambient static sprites)
    const brazierCoords: [number, number][] = [
      [cx - 335, cy - 285],
      [cx + 335, cy - 285],
      [cx - 335, cy + 285],
      [cx + 335, cy + 285],
      [210, 210],
      [WORLD_W - 210, 210],
      [210, WORLD_H - 210],
      [WORLD_W - 210, WORLD_H - 210],
    ];
    for (const [bx, by] of brazierCoords) {
      this.add
        .image(bx, by + 4, 'soft_glow')
        .setTint(0xf4c258)
        .setAlpha(0.16)
        .setScale(1.85)
        .setDepth(2);
      this.add
        .image(bx, by + 24, 'shadow')
        .setScale(0.76)
        .setDepth(3);
      const brazier = this.add
        .image(bx, by - 4, 'arena_brazier')
        .setScale(0.56)
        .setDepth(6);
      this.brazierSprites.push(brazier);
    }

    // Sculpted dark void outer margin + double antique-gold arena dais border
    const m = 44;
    const w = WORLD_W - m * 2;
    const h = WORLD_H - m * 2;
    this.add.rectangle(cx, m / 2, WORLD_W, m, 0x090716, 0.72).setDepth(3);
    this.add.rectangle(cx, WORLD_H - m / 2, WORLD_W, m, 0x090716, 0.72).setDepth(3);
    this.add.rectangle(m / 2, cy, m, WORLD_H - m * 2, 0x090716, 0.72).setDepth(3);
    this.add.rectangle(WORLD_W - m / 2, cy, m, WORLD_H - m * 2, 0x090716, 0.72).setDepth(3);

    this.add.rectangle(cx, m, w, 3.5, 0xf4c258, 0.48).setDepth(4);
    this.add.rectangle(cx, WORLD_H - m, w, 3.5, 0xf4c258, 0.48).setDepth(4);
    this.add.rectangle(m, cy, 3.5, h, 0xf4c258, 0.48).setDepth(4);
    this.add.rectangle(WORLD_W - m, cy, 3.5, h, 0xf4c258, 0.48).setDepth(4);

    const innerM = 54;
    const iw = WORLD_W - innerM * 2;
    const ih = WORLD_H - innerM * 2;
    this.add.rectangle(cx, innerM, iw, 1.5, 0x2dd4bf, 0.24).setDepth(4);
    this.add.rectangle(cx, WORLD_H - innerM, iw, 1.5, 0x2dd4bf, 0.24).setDepth(4);
    this.add.rectangle(innerM, cy, 1.5, ih, 0x2dd4bf, 0.24).setDepth(4);
    this.add.rectangle(WORLD_W - innerM, cy, 1.5, ih, 0x2dd4bf, 0.24).setDepth(4);
  }

  private buildPlayerVisuals(): void {
    this.playerRuneRing = this.add
      .image(this.playerX, this.playerY + 14, 'player_rune_ring')
      .setTint(0x2dd4bf)
      .setAlpha(0.24)
      .setScale(0.56, 0.34)
      .setDepth(28);

    this.playerAura = this.add
      .image(this.playerX, this.playerY, 'soft_glow')
      .setTint(0x2dd4bf)
      .setAlpha(0.16)
      .setScale(1.1)
      .setDepth(29);

    this.playerShadow = this.add
      .image(this.playerX, this.playerY + 28, 'shadow')
      .setScale(0.6)
      .setDepth(30);

    this.playerSprite = this.add
      .sprite(this.playerX, this.playerY, 'mage_sheet', 54)
      .setScale(1.18)
      .setDepth(32);

    this.playerHitbox = this.add
      .image(this.playerX, this.playerY + 6, 'hitbox_std')
      .setScale(0.62)
      .setDepth(33);
  }

  private buildShrineVisuals(): void {
    this.shrineRing = this.add
      .image(-999, -999, 'shrine_ring')
      .setDepth(12)
      .setAlpha(0.88)
      .setVisible(false);

    this.shrineProgressRing = this.add
      .image(-999, -999, 'ring_aoe')
      .setTint(0xf4c258)
      .setDepth(13)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);

    this.shrineObelisk = this.add
      .image(-999, -999, 'shrine_obelisk')
      .setScale(0.64)
      .setDepth(22)
      .setVisible(false);

    this.shrineArrow = this.add
      .image(-999, -999, 'shrine_arrow')
      .setScrollFactor(0)
      .setScale(0.66)
      .setDepth(72)
      .setVisible(false);
  }

  private buildPools(): void {
    const defaultSpec = resolveSpell(singleElementCounts('F'), this.spellCache);

    this.enemyPool = new ObjectPool<EnemyEntity>(() => {
      const shadow = this.add.image(-999, -999, 'shadow').setVisible(false).setDepth(30);
      const telegraphGlow = this.add
        .image(-999, -999, 'soft_glow')
        .setTint(0xff2e5c)
        .setVisible(false)
        .setDepth(30.5)
        .setBlendMode(Phaser.BlendModes.ADD);
      const telegraphLine = this.add
        .image(-999, -999, 'telegraph_line')
        .setOrigin(0, 0.5)
        .setVisible(false)
        .setDepth(10.5)
        .setBlendMode(Phaser.BlendModes.ADD);
      const sprite = this.add.image(-999, -999, 'enemy_swarm').setVisible(false).setDepth(31);
      const entity: EnemyEntity = {
        active: false,
        archetype: 'swarm',
        affix: undefined,
        x: 0,
        y: 0,
        kbX: 0,
        kbY: 0,
        radius: 16,
        hp: 20,
        maxHp: 20,
        speed: 80,
        contactDamage: 12,
        xpValue: 6,
        flashLeft: 0,
        slowLeft: 0,
        slowFactor: 0,
        burnLeft: 0,
        burnDps: 0,
        burnTickAccum: 0,
        burnOwnerUid: -1,
        reactionCd: 0,
        shootCd: 1.5,
        telegraphLeft: 0,
        chargeState: 'chase',
        chargeTimer: 0,
        dashVx: 0,
        dashVy: 0,
        dashAngle: 0,
        animPhase: 0,
        sprite,
        shadow,
        telegraphGlow,
        telegraphLine,
      };
      this.enemyIdMap.set(entity, this.nextEnemyId++);
      return entity;
    }, 125);

    this.projPool = new ObjectPool<PlayerProjectile>(() => {
      const glow = this.add
        .image(-999, -999, 'soft_glow')
        .setVisible(false)
        .setDepth(39.5)
        .setBlendMode(Phaser.BlendModes.ADD);
      const sprite = this.add.image(-999, -999, 'spell_fire').setVisible(false).setDepth(40);
      return {
        active: false,
        ownerUid: -1,
        spec: defaultSpec,
        isMortar: false,
        isSplitShard: false,
        isBoomerang: false,
        returning: false,
        apexLeft: 0,
        homingStrength: 0,
        trailTimer: 0,
        shatterDone: false,
        chainDone: false,
        startX: 0,
        startY: 0,
        targetX: 0,
        targetY: 0,
        flightTime: 0.5,
        flightElapsed: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 14,
        damage: 10,
        pierceLeft: 0,
        bouncesLeft: 0,
        aoeRadius: 0,
        knockback: 0,
        burnDps: 0,
        burnSec: 0,
        slowFactor: 0,
        slowSec: 0,
        lifeLeft: 1,
        spinSpeed: 0,
        baseScale: 0.5,
        hitIds: new Set<number>(),
        sprite,
        glow,
      };
    }, 260);

    // Pooled orbiting runic satellites (Depth 39 — beneath Depth 50 enemy bullets)
    this.orbitSatellites = [];
    for (let i = 0; i < 16; i++) {
      const glow = this.add
        .image(-999, -999, 'soft_glow')
        .setVisible(false)
        .setDepth(38.5)
        .setBlendMode(Phaser.BlendModes.ADD);
      const sprite = this.add
        .image(-999, -999, 'spell_orbit_blade')
        .setVisible(false)
        .setDepth(39);
      this.orbitSatellites.push({ sprite, glow });
    }

    // Pooled ground zones & vortices (Depth 10 — always beneath enemies & enemy bullets)
    this.zonePool = new ObjectPool<SpellZone>(() => {
      const sprite = this.add.image(-999, -999, 'zone_cloud').setVisible(false).setDepth(10);
      return {
        active: false,
        ownerUid: -1,
        spec: defaultSpec,
        isVortex: false,
        stormSpit: false,
        spitAccum: 0,
        implodeOnEnd: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 100,
        damage: 15,
        knockback: 0,
        burnDps: 0,
        burnSec: 0,
        slowFactor: 0,
        slowSec: 0,
        pullForce: 0,
        durationLeft: 0,
        maxDuration: 3,
        tickInterval: 0.35,
        tickAccum: 0,
        tint: 0xffffff,
        sprite,
      };
    }, 36);

    // Pooled near-instant piercing beams & crackling lightning chains (Depth 41 — below Depth 50 enemy bullets!)
    this.beamPool = new ObjectPool<SpellBeam>(() => {
      const sprite = this.add
        .image(-999, -999, 'spell_beam')
        .setOrigin(0, 0.5)
        .setVisible(false)
        .setDepth(41)
        .setBlendMode(Phaser.BlendModes.ADD);
      return {
        active: false,
        life: 0,
        maxLife: 0.24,
        sprite,
      };
    }, 56);

    // Pooled serpentine Elemental Dragons (Depth 42 — always beneath Depth 50 enemy bullets!)
    this.dragonPool = new ObjectPool<DragonEntity>(() => {
      const segments: Phaser.GameObjects.Image[] = [];
      for (let s = 0; s < 8; s++) {
        const seg = this.add
          .image(-999, -999, 'spell_dragon_seg')
          .setVisible(false)
          .setDepth(41.8 - s * 0.04);
        segments.push(seg);
      }
      const headGlow = this.add
        .image(-999, -999, 'soft_glow')
        .setVisible(false)
        .setDepth(41.9)
        .setBlendMode(Phaser.BlendModes.ADD);
      const headSprite = this.add
        .image(-999, -999, 'spell_dragon_head')
        .setVisible(false)
        .setDepth(42.2);
      return {
        active: false,
        ownerUid: -1,
        spec: defaultSpec,
        x: 0,
        y: 0,
        angle: 0,
        speed: 360,
        lifeLeft: 0,
        maxLife: 4,
        age: 0,
        breathAccum: 0,
        trailAccum: 0,
        dmgScale: 1,
        trailX: new Float32Array(48),
        trailY: new Float32Array(48),
        trailHead: 0,
        hitCooldowns: new Map<number, number>(),
        headSprite,
        headGlow,
        segments,
      };
    }, 6);

    // Enemy bullets strictly on Depth 50 (ALWAYS above player spells/beams/zones)
    this.enemyBulletPool = new ObjectPool<EnemyBullet>(() => {
      const sprite = this.add.image(-999, -999, 'bullet_enemy').setVisible(false).setDepth(50);
      return {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 7,
        damage: 14,
        lifeLeft: 4,
        sprite,
      };
    }, 180);

    this.gemPool = new ObjectPool<XpGem>(() => {
      const sprite = this.add.image(-999, -999, 'gem_small').setVisible(false).setDepth(20);
      return {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        value: 5,
        magnetized: false,
        bobPhase: 0,
        sprite,
      };
    }, 90);

    this.particlePool = new ObjectPool<Particle>(() => {
      const sprite = this.add.image(-999, -999, 'spark').setVisible(false).setDepth(60);
      return {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.3,
        startScale: 1,
        endScale: 0,
        startAlpha: 1,
        sprite,
      };
    }, 220);

    // Pre-baked BitmapText damage pool — zero GPU texture uploads per hit
    this.dmgPopPool = new ObjectPool<DamagePop>(() => {
      const bitmapText = this.add
        .bitmapText(-999, -999, 'dmg_font', '0', 22)
        .setOrigin(0.5)
        .setLetterSpacing(-7)
        .setVisible(false)
        .setDepth(62);
      return {
        active: false,
        x: 0,
        y: 0,
        vy: -52,
        life: 0,
        maxLife: 0.46,
        bitmapText,
      };
    }, 64);
  }

  private buildAmbientMotes(): void {
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    for (let i = 0; i < 14; i++) {
      const x = cx + (Math.random() - 0.5) * 1240;
      const y = cy + (Math.random() - 0.5) * 720;
      const isGold = i % 3 === 0;
      const sprite = this.add
        .image(x, y, 'soft_glow')
        .setTint(isGold ? 0xf4c258 : 0x2dd4bf)
        .setScale(0.11 + Math.random() * 0.1)
        .setAlpha(0.11 + Math.random() * 0.14)
        .setDepth(8);
      this.ambientMotes.push({
        sprite,
        baseX: x,
        baseY: y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.8,
        amp: 12 + Math.random() * 14,
      });
    }
  }

  private buildInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.keys = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      UP: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      DOWN: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      LEFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
    };

    kb.on('keydown-ESC', () => {
      if (this.phase === 'PLAYING') {
        this.phase = 'PAUSED';
        this.emitSnapshot();
      } else if (this.phase === 'PAUSED') {
        this.resumeToPlaying(true);
      } else if (this.phase === 'SYNTHESIS' && !this.mustFreeSlotForLevelUp) {
        this.closeSynthesis();
      }
    });

    const toggleSynthKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') ev.preventDefault();
      if (this.phase === 'PLAYING' && this.canSynthesizeNow()) {
        this.openSynthesis();
      } else if (this.phase === 'SYNTHESIS' && !this.mustFreeSlotForLevelUp) {
        this.closeSynthesis();
      }
    };
    kb.on('keydown-TAB', toggleSynthKey);
    kb.on('keydown-E', toggleSynthKey);

    kb.on('keydown-F', () => {
      if (this.phase === 'PLAYING') {
        const next: GameSpeed =
          this.gameSpeed === 1 ? 1.5 : this.gameSpeed === 1.5 ? 2 : 1;
        this.setGameSpeed(next);
      }
    });
  }

  private buildVignette(): void {
    const cam = this.cameras.main;
    const vig = this.add
      .image(cam.width * 0.5, cam.height * 0.5, 'vignette')
      .setScrollFactor(0)
      .setDepth(70);
    vig.setDisplaySize(cam.width / GAME_DPR_CAP, cam.height / GAME_DPR_CAP);
  }

  private registerCommands(): void {
    const api: GameCommandApi = {
      startRun: () => this.startRun(),
      pickBaseElement: (el) => this.pickBaseElement(el),
      chooseAugment: (id) => this.chooseAugment(id),
      rerollAugments: () => this.rerollAugments(),
      banishAugment: (id) => this.banishAugment(id),
      openSynthesis: () => this.openSynthesis(),
      closeSynthesis: () => this.closeSynthesis(),
      mergeSlots: (a, b) => this.mergeSlots(a, b),
      salvageReserve: (idx) => this.salvageReserve(idx),
      togglePause: () => this.togglePause(),
      resume: () => this.resume(),
      continueEndless: () => this.continueEndless(),
      setGameSpeed: (speed) => this.setGameSpeed(speed),
      restart: () => this.startRun(),
      setJoystickVector: (x, y) => {
        this.joyX = x;
        this.joyY = y;
      },
      updateSettings: (partial) => this.applySettings(partial),
    };
    gameBridge.registerCommands(api);
  }

  private applySettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.playerHitbox.setTexture(
      this.settings.highContrastHitbox ? 'hitbox_hc' : 'hitbox_std'
    );
    this.playerHitbox.setScale(this.settings.highContrastHitbox ? 0.68 : 0.62);

    const tex = this.settings.highContrastHitbox ? 'bullet_enemy_hc' : 'bullet_enemy';
    for (let i = 0; i < this.enemyBulletPool.items.length; i++) {
      const b = this.enemyBulletPool.items[i];
      if (b.active) b.sprite.setTexture(tex);
    }

    for (let i = 0; i < this.projPool.items.length; i++) {
      const p = this.projPool.items[i];
      if (p.active) {
        p.sprite.setAlpha(this.settings.spellOpacity);
        p.glow.setAlpha(this.settings.spellOpacity * 0.36);
      }
    }

    for (let i = 0; i < this.zonePool.items.length; i++) {
      const z = this.zonePool.items[i];
      if (z.active) {
        z.sprite.setAlpha(this.settings.spellOpacity * 0.52);
      }
    }

    this.emitSnapshot();
  }

  private resetWorld(): void {
    this.enemyPool.releaseAll((e) => {
      e.sprite.setVisible(false).clearTint();
      e.shadow.setVisible(false);
      e.telegraphGlow.setVisible(false);
      e.telegraphLine.setVisible(false);
    });
    this.projPool.releaseAll((p) => {
      p.sprite.setVisible(false);
      p.glow.setVisible(false);
      p.hitIds.clear();
    });
    this.zonePool.releaseAll((z) => {
      z.sprite.setVisible(false);
    });
    this.beamPool.releaseAll((b) => {
      b.sprite.setVisible(false);
    });
    this.dragonPool.releaseAll((d) => {
      d.headSprite.setVisible(false);
      d.headGlow.setVisible(false);
      d.hitCooldowns.clear();
      for (let s = 0; s < d.segments.length; s++) {
        d.segments[s].setVisible(false);
      }
    });
    this.enemyBulletPool.releaseAll((b) => {
      b.sprite.setVisible(false);
    });
    this.gemPool.releaseAll((g) => {
      g.sprite.setVisible(false);
    });
    this.particlePool.releaseAll((pt) => {
      pt.sprite.setVisible(false);
    });
    this.dmgPopPool.releaseAll((dp) => {
      dp.bitmapText.setVisible(false);
    });
    this.enemyGrid.clear();

    this.spellCache.clear();
    this.discoveredCoreKeys.clear();
    this.forgedCodexMap.clear();
    this.triggeredElites.clear();
    this.ownedAugments.clear();
    this.banishedAugments.clear();
    this.augmentChoices = [];
    this.pendingEchoes = [];
    this.delayedEffects = [];
    this.orbitHitCooldowns.clear();
    for (let i = 0; i < this.orbitSatellites.length; i++) {
      this.orbitSatellites[i].sprite.setVisible(false);
      this.orbitSatellites[i].glow.setVisible(false);
    }

    this.shrineActive = false;
    this.shrineCharge = 0;
    this.nextShrineTimer = SHRINE_FIRST_DELAY_SEC;
    this.shrineBuffLeft = 0;
    this.shrineObelisk.setVisible(false);
    this.shrineRing.setVisible(false);
    this.shrineProgressRing.setVisible(false);
    this.shrineArrow.setVisible(false);

    this.rerollsLeft = 2;
    this.banishesLeft = 1;
    this.twinCrucibleBuffLeft = 0;
    this.kineticMoveCharge = 0;
    this.kineticStillTimer = 0;
    this.enemyDebtHpMult = 1;

    this.unpauseRampLeft = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.endlessMode = false;
    this.bossEntity = null;
    this.bossPatternIndex = 0;
    this.bossPhase2Triggered = false;
    this.bossSecondSpiralDelay = 0;
    this.bossSpiralOffset = 0;

    this.activeEnemyCount = 0;
    this.activeGemCount = 0;

    this.playerX = WORLD_W / 2;
    this.playerY = WORLD_H / 2;
    this.camFocusX = this.playerX;
    this.camFocusY = this.playerY;
    this.playerDir = 's';
    this.playerMoving = false;
    this.playerCastAnimLeft = 0;
    this.playerCastCooldownLeft = 0;
    this.playerHurtAnimLeft = 0;
    this.playerSprite
      .setPosition(this.playerX, this.playerY)
      .setAlpha(1)
      .setAngle(0)
      .setFlipX(false)
      .setScale(1.18)
      .anims.stop();
    this.playerSprite.setFrame(54);
    this.playerShadow.setPosition(this.playerX, this.playerY + 28);
    this.playerHitbox.setPosition(this.playerX, this.playerY + 6).setAlpha(1);
    this.playerAura.setPosition(this.playerX, this.playerY + 4);
    this.playerRuneRing.setPosition(this.playerX, this.playerY + 22).setTint(0x2dd4bf).setAlpha(0.24);
    this.cameras.main.centerOn(this.camFocusX, this.camFocusY);

    this.elapsedSec = 0;
    this.wave = 1;
    this.waveLabel = 'Swarm Awakening';
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 24;
    this.hp = 100;
    this.maxHp = 100;
    this.kills = 0;
    this.syntheses = 0;
    this.invulnLeft = 0;
    this.hitstopLeft = 0;
    this.shakeIntensity = 0;
    this.spawnTimer = 0.35;
    this.causeOfDeath = '';
    this.joyX = 0;
    this.joyY = 0;
    this.nextSpellUid = 1;
    this.activeSlots = [null, null, null, null];
    this.reserveSlots = [null, null, null];
    this.pendingPicks = 0;
    this.pendingAugments = 0;
    this.mustFreeSlotForLevelUp = false;
    this.snapshotAccum = 0;
  }

  private startRun(): void {
    this.resetWorld();
    this.isStartingPick = true;
    this.pendingPicks = 1;
    this.phase = 'PICK_ELEMENT';
    this.emitSnapshot();
  }

  private isInventoryFull(): boolean {
    return (
      this.activeSlots.every((s) => s !== null) &&
      this.reserveSlots.every((s) => s !== null)
    );
  }

  private countOwnedSpells(): number {
    let n = 0;
    for (let i = 0; i < MAX_ACTIVE_SLOTS; i++) if (this.activeSlots[i]) n++;
    for (let i = 0; i < MAX_RESERVE_SLOTS; i++) if (this.reserveSlots[i]) n++;
    return n;
  }

  private canSynthesizeNow(): boolean {
    return this.countOwnedSpells() >= 2;
  }

  private pickBaseElement(el: ElementId): void {
    if (this.phase !== 'PICK_ELEMENT' || this.pendingPicks <= 0) return;

    // Anti-softlock safeguard: if all 7 slots are full, route to Synthesis first
    if (this.isInventoryFull()) {
      this.mustFreeSlotForLevelUp = true;
      this.phase = 'SYNTHESIS';
      this.emitSnapshot();
      return;
    }

    const counts = singleElementCounts(el);
    const spec = resolveSpell(counts, this.spellCache);
    this.discoveredCoreKeys.add(spec.key);

    const slot: OwnedSpellSlot = {
      uid: this.nextSpellUid++,
      spec,
      cooldownLeftMs: 100,
      burstRemaining: 0,
      burstDelayMs: 0,
      burstTargetX: 0,
      burstTargetY: 0,
      totalDamage: 0,
      totalKills: 0,
      activeSeconds: 0,
    };

    const emptyActiveIdx = this.activeSlots.findIndex((s) => s === null);
    if (emptyActiveIdx !== -1) {
      this.activeSlots[emptyActiveIdx] = slot;
    } else {
      const emptyReserveIdx = this.reserveSlots.findIndex((s) => s === null);
      if (emptyReserveIdx !== -1) {
        this.reserveSlots[emptyReserveIdx] = slot;
      }
    }

    this.pendingPicks = Math.max(0, this.pendingPicks - 1);
    const wasStarting = this.isStartingPick;
    this.isStartingPick = false;

    this.spawnRing(this.playerX, this.playerY, 0.25, 1.4, spec.tint, 0.4, 0.52);

    if (wasStarting) {
      this.spawnWaveBurst(5);
    }

    this.routeNextPendingLevelReward();
  }

  private getActiveSpellSpecs(): SpellSpec[] {
    const list: SpellSpec[] = [];
    for (let i = 0; i < MAX_ACTIVE_SLOTS; i++) {
      const s = this.activeSlots[i];
      if (s) list.push(s.spec);
    }
    return list;
  }

  private routeNextPendingLevelReward(): void {
    if (this.pendingAugments > 0) {
      const choices = rollAugmentChoices(
        this.ownedAugments,
        this.banishedAugments,
        this.getActiveSpellSpecs(),
        this.syntheses
      );
      if (choices.length > 0) {
        this.augmentChoices = choices;
        this.phase = 'PICK_AUGMENT';
        this.emitSnapshot();
        return;
      }
      // Fallback if all 12 augments were already owned or banished
      this.pendingPicks += this.pendingAugments;
      this.pendingAugments = 0;
    }

    if (this.pendingPicks > 0) {
      if (this.isInventoryFull()) {
        this.mustFreeSlotForLevelUp = true;
        this.phase = 'SYNTHESIS';
      } else {
        this.phase = 'PICK_ELEMENT';
      }
      this.emitSnapshot();
      return;
    }

    this.resumeToPlaying(true);
  }

  private chooseAugment(id: AugmentId): void {
    if (this.phase !== 'PICK_AUGMENT') return;
    if (!this.augmentChoices.some((c) => c.spec.id === id)) return;

    this.ownedAugments.add(id);
    this.augmentChoices = [];
    this.pendingAugments = Math.max(0, this.pendingAugments - 1);

    if (id === 'glass_crown') {
      this.maxHp = Math.max(40, Math.round(this.maxHp * 0.8));
      this.hp = Math.min(this.hp, this.maxHp);
    } else if (id === 'alchemists_debt') {
      this.pendingPicks++;
      this.enemyDebtHpMult *= 1.12;
    }

    this.spawnRing(this.playerX, this.playerY, 0.28, 1.9, 0xf4c258, 0.48, 0.62);
    this.routeNextPendingLevelReward();
  }

  private rerollAugments(): void {
    if (this.phase !== 'PICK_AUGMENT' || this.rerollsLeft <= 0) return;
    this.rerollsLeft--;
    const exclude = new Set(this.augmentChoices.map((c) => c.spec.id));
    this.augmentChoices = rollAugmentChoices(
      this.ownedAugments,
      this.banishedAugments,
      this.getActiveSpellSpecs(),
      this.syntheses,
      exclude
    );
    this.emitSnapshot();
  }

  private banishAugment(id: AugmentId): void {
    if (this.phase !== 'PICK_AUGMENT' || this.banishesLeft <= 0) return;
    const idx = this.augmentChoices.findIndex((c) => c.spec.id === id);
    if (idx === -1) return;

    this.banishesLeft--;
    this.banishedAugments.add(id);
    const slotKind = this.augmentChoices[idx].slotKind;
    const currentlyOffered = new Set(this.augmentChoices.map((c) => c.spec.id));
    const replacement = rollSingleReplacementAugment(
      this.ownedAugments,
      this.banishedAugments,
      currentlyOffered,
      this.getActiveSpellSpecs(),
      this.syntheses,
      slotKind
    );

    if (replacement) {
      this.augmentChoices = this.augmentChoices.map((c, i) =>
        i === idx ? replacement : c
      );
    } else {
      this.augmentChoices = this.augmentChoices.filter((_, i) => i !== idx);
      if (this.augmentChoices.length === 0) {
        this.pendingAugments = Math.max(0, this.pendingAugments - 1);
        this.pendingPicks++;
        this.routeNextPendingLevelReward();
        return;
      }
    }
    this.emitSnapshot();
  }

  private openSynthesis(): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    if (!this.canSynthesizeNow()) return;
    this.phase = 'SYNTHESIS';
    this.emitSnapshot();
  }

  private closeSynthesis(): void {
    if (this.phase !== 'SYNTHESIS') return;
    if (this.mustFreeSlotForLevelUp) {
      // Cannot dismiss until at least one slot is open for pending level-up pick
      if (this.isInventoryFull()) return;
      this.mustFreeSlotForLevelUp = false;
      this.routeNextPendingLevelReward();
      return;
    }
    this.resumeToPlaying(true);
  }

  private getSlotAt(loc: SlotLocation): OwnedSpellSlot | null {
    return loc.zone === 'active'
      ? this.activeSlots[loc.index] ?? null
      : this.reserveSlots[loc.index] ?? null;
  }

  private setSlotAt(loc: SlotLocation, value: OwnedSpellSlot | null): void {
    if (loc.zone === 'active') {
      this.activeSlots[loc.index] = value;
    } else {
      this.reserveSlots[loc.index] = value;
    }
  }

  /**
   * Free uncapped merging: ANY two owned spells (Active+Active or Active+Reserve).
   * Consumes both and places the vector-summed result into the first selected Active slot.
   */
  private mergeSlots(first: SlotLocation, second: SlotLocation): boolean {
    if (this.phase !== 'SYNTHESIS') return false;
    if (first.zone === second.zone && first.index === second.index) return false;

    const slotA = this.getSlotAt(first);
    const slotB = this.getSlotAt(second);
    if (!slotA || !slotB) return false;

    // Determine target Active slot (first selected Active slot; Reserve never holds Mass 2+)
    let destActiveIndex = -1;
    if (first.zone === 'active') {
      destActiveIndex = first.index;
    } else if (second.zone === 'active') {
      destActiveIndex = second.index;
    } else {
      // Both were Reserve: allow only if an empty Active slot is available
      destActiveIndex = this.activeSlots.findIndex((s) => s === null);
      if (destActiveIndex === -1) return false;
    }

    const sumCounts = addCounts(slotA.spec.counts, slotB.spec.counts);
    const { primary } = pickPrimaryParent(slotA.spec, slotB.spec);
    const mergedSpec = resolveSpell(sumCounts, this.spellCache, primary);

    // Consume both source slots
    this.setSlotAt(first, null);
    this.setSlotAt(second, null);

    // Place forged spell into destination Active slot
    const forgedSlot: OwnedSpellSlot = {
      uid: this.nextSpellUid++,
      spec: mergedSpec,
      cooldownLeftMs: 80, // Fires promptly upon returning to combat
      burstRemaining: 0,
      burstDelayMs: 0,
      burstTargetX: 0,
      burstTargetY: 0,
      totalDamage: 0,
      totalKills: 0,
      activeSeconds: 0,
    };
    this.activeSlots[destActiveIndex] = forgedSlot;
    this.syntheses++;

    // Record discovery in Core Tree or Forged Codex
    if (mergedSpec.isCoreTree) {
      this.discoveredCoreKeys.add(mergedSpec.key);
    } else if (!this.forgedCodexMap.has(mergedSpec.key)) {
      this.forgedCodexMap.set(mergedSpec.key, {
        key: mergedSpec.key,
        name: mergedSpec.name,
        tier: mergedSpec.tier,
        mass: mergedSpec.mass,
        counts: { ...mergedSpec.counts },
        primaryElement: mergedSpec.primaryElement,
        archetype: mergedSpec.archetype,
        summary: mergedSpec.summary,
        evolutionTitle: mergedSpec.evolutionTitle,
        mutationLabels: [...mergedSpec.mutationLabels],
        primaryHex: mergedSpec.primaryHex,
        lightHex: mergedSpec.lightHex,
        diversityBonusPct: mergedSpec.diversityBonusPct,
      });
    }

    this.spawnRing(this.playerX, this.playerY, 0.3, 1.9, mergedSpec.tint, 0.48, 0.6);

    // Augment hooks on merge
    if (this.ownedAugments.has('twin_crucible')) {
      this.hp = Math.min(this.maxHp, this.hp + 15);
      this.twinCrucibleBuffLeft = 16;
    }
    if (this.ownedAugments.has('golden_salvage')) {
      this.triggerGoldenSalvageReward();
    }

    // If Synthesis was opened due to full 7/7 inventory on level-up, route straight to next pick!
    if (this.mustFreeSlotForLevelUp && !this.isInventoryFull()) {
      this.mustFreeSlotForLevelUp = false;
      this.routeNextPendingLevelReward();
      return true;
    }

    this.emitSnapshot();
    return true;
  }

  private triggerGoldenSalvageReward(): void {
    this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.15));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnXpGem(
        this.playerX + Math.cos(a) * 58,
        this.playerY + Math.sin(a) * 58,
        28
      );
    }
  }

  /**
   * Optional Reserve Salvage (Mana Surge) inside the Synthesis screen.
   */
  private salvageReserve(reserveIndex: number): void {
    if (this.phase !== 'SYNTHESIS') return;
    if (reserveIndex < 0 || reserveIndex >= MAX_RESERVE_SLOTS) return;
    const slot = this.reserveSlots[reserveIndex];
    if (!slot) return;

    this.reserveSlots[reserveIndex] = null;
    this.triggerManaSurgePulse();
    if (this.ownedAugments.has('golden_salvage')) {
      this.triggerGoldenSalvageReward();
    }

    if (this.mustFreeSlotForLevelUp && !this.isInventoryFull()) {
      this.mustFreeSlotForLevelUp = false;
      this.routeNextPendingLevelReward();
      return;
    }
    this.emitSnapshot();
  }

  private triggerManaSurgePulse(): void {
    this.hp = Math.min(this.maxHp, this.hp + 18);
    this.spawnRing(this.playerX, this.playerY, 0.3, 3.0, 0x2dd4bf, 0.5, 0.6);
    for (let i = 0; i < this.enemyBulletPool.items.length; i++) {
      const b = this.enemyBulletPool.items[i];
      if (!b.active) continue;
      const dx = b.x - this.playerX;
      const dy = b.y - this.playerY;
      if (dx * dx + dy * dy < 240 * 240) {
        b.active = false;
        b.sprite.setVisible(false);
        this.spawnBurst(b.x, b.y, 0x2dd4bf, 2);
      }
    }
  }

  private resumeToPlaying(withRamp: boolean): void {
    this.phase = 'PLAYING';
    if (withRamp && this.elapsedSec > 0.4) {
      this.unpauseRampLeft = UNPAUSE_RAMP_SEC;
    }
    this.emitSnapshot();
  }

  private togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.emitSnapshot();
    } else if (this.phase === 'PAUSED') {
      this.resumeToPlaying(true);
    }
  }

  private resume(): void {
    if (this.phase === 'PAUSED') {
      this.resumeToPlaying(true);
    }
  }

  private continueEndless(): void {
    if (this.phase !== 'VICTORY') return;
    this.endlessMode = true;
    this.hp = Math.min(this.maxHp, this.hp + 40);
    this.spawnRing(this.playerX, this.playerY, 0.25, 2.8, 0x2dd4bf, 0.5, 0.65);
    this.resumeToPlaying(true);
  }

  private setGameSpeed(speed: GameSpeed): void {
    if (speed !== 1 && speed !== 1.5 && speed !== 2) return;
    this.gameSpeed = speed;
    this.emitSnapshot();
  }

  public update(_time: number, deltaMs: number): void {
    const rawDt = Math.min(0.05, deltaMs / 1000);
    const tNow = _time * 0.001;

    // Smooth real FPS diagnostic readout
    const actualFps = this.game.loop.actualFps;
    if (Number.isFinite(actualFps) && actualFps > 0) {
      this.smoothedFps = this.smoothedFps * 0.9 + actualFps * 0.1;
    }

    for (let i = 0; i < this.ambientMotes.length; i++) {
      const m = this.ambientMotes[i];
      m.sprite.y = m.baseY + Math.sin(tNow * m.speed + m.phase) * m.amp;
      m.sprite.x = m.baseX + Math.cos(tNow * m.speed * 0.6 + m.phase) * (m.amp * 0.45);
    }

    // Animate crackling pixel sanctuary braziers (2-frame swap ~5 Hz)
    this.brazierTimer += rawDt;
    if (this.brazierTimer >= 0.2) {
      this.brazierTimer = 0;
      this.brazierFrameB = !this.brazierFrameB;
      const bKey = this.brazierFrameB ? 'arena_brazier_b' : 'arena_brazier';
      for (let i = 0; i < this.brazierSprites.length; i++) {
        this.brazierSprites[i].setTexture(bKey);
      }
    }

    if (this.phase === 'TITLE') {
      if (this.anims.exists('mage_idle_s') && this.playerSprite.anims.currentAnim?.key !== 'mage_idle_s') {
        this.playerSprite.anims.play('mage_idle_s', true);
      }
      this.playerSprite.setPosition(this.playerX, this.playerY);
      this.playerHitbox.setPosition(this.playerX, this.playerY + 6);
      this.playerShadow.setPosition(this.playerX, this.playerY + 28);
      this.playerAura.setScale(1.08 + Math.sin(tNow * 1.8) * 0.08);
      this.playerRuneRing.setPosition(this.playerX, this.playerY + 22);
      this.playerRuneRing.rotation = tNow * 0.45;
      return;
    }

    if (this.phase !== 'PLAYING') {
      return;
    }

    if (this.hitstopLeft > 0) {
      this.hitstopLeft = Math.max(0, this.hitstopLeft - rawDt);
      this.updateCamera(rawDt);
      return;
    }

    // 0.6s Unpause slow-mo ramp-up (0.15x -> 1.0x) in wall-clock time
    let rampMult = 1;
    if (this.unpauseRampLeft > 0) {
      this.unpauseRampLeft = Math.max(0, this.unpauseRampLeft - rawDt);
      const progress = 1 - this.unpauseRampLeft / UNPAUSE_RAMP_SEC;
      rampMult = 0.15 + 0.85 * progress;
    }

    const totalSimDt = rawDt * this.gameSpeed * rampMult;
    const substeps = totalSimDt > 0.024 ? 2 : 1;
    const stepDt = totalSimDt / substeps;

    for (let step = 0; step < substeps; step++) {
      if (this.phase !== 'PLAYING') break;
      this.stepSimulation(stepDt, tNow);
    }

    // Throttled HUD snapshots (~8.3 Hz in wall-clock time regardless of 2x speed)
    this.snapshotAccum += rawDt;
    if (this.snapshotAccum >= HUD_SNAPSHOT_INTERVAL_SEC) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }
  }

  private stepSimulation(dt: number, tNow: number): void {
    this.elapsedSec += dt;
    const waveSpec = getWaveSpecForTime(this.elapsedSec);
    this.wave = waveSpec.minute + 1;
    this.waveLabel =
      this.bossEntity && this.bossEntity.active ? BOSS_NAME : waveSpec.label;

    if (this.twinCrucibleBuffLeft > 0) {
      this.twinCrucibleBuffLeft = Math.max(0, this.twinCrucibleBuffLeft - dt);
    }

    if (this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + PASSIVE_REGEN_PER_SEC * dt);
    }

    if (this.invulnLeft > 0) {
      this.invulnLeft = Math.max(0, this.invulnLeft - dt);
      const blink = Math.floor(this.invulnLeft * 28) % 2 === 0;
      this.playerSprite.setAlpha(blink ? 0.48 : 0.96);
    } else {
      this.playerSprite.setAlpha(1);
    }

    this.updatePlayerMovement(dt);
    this.rebuildSpatialGrid();
    this.updateWaveSpawner(dt);
    this.updateSpells(dt);
    this.updatePlayerProjectiles(dt);
    this.updateSpellZones(dt);
    this.updateSpellBeams(dt);
    this.updateDragons(dt);
    this.updateEnemies(dt);
    this.updateEnemyBullets(dt);
    this.updateGems(dt);
    this.updateParticles(dt);
    this.updateDamagePops(dt);
    this.updateCamera(dt);
    this.updateShrine(dt, tNow);
  }

  private updatePlayerMovement(dt: number): void {
    let mx = this.joyX;
    let my = this.joyY;

    let kx = 0;
    let ky = 0;
    if (this.keys) {
      if (this.keys.A.isDown || this.keys.LEFT.isDown) kx -= 1;
      if (this.keys.D.isDown || this.keys.RIGHT.isDown) kx += 1;
      if (this.keys.W.isDown || this.keys.UP.isDown) ky -= 1;
      if (this.keys.S.isDown || this.keys.DOWN.isDown) ky += 1;
    }

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      mx = kx / len;
      my = ky / len;
    } else {
      const jLen = Math.hypot(mx, my);
      if (jLen > 1) {
        mx /= jLen;
        my /= jLen;
      }
    }

    // Walk-only positioning (no dash mechanic)
    const moveSpeed = this.ownedAugments.has('glass_crown')
      ? PLAYER_SPEED * 1.14
      : PLAYER_SPEED;
    this.playerX += mx * moveSpeed * dt;
    this.playerY += my * moveSpeed * dt;

    const pad = 74;
    if (this.playerX < pad) this.playerX = pad;
    else if (this.playerX > WORLD_W - pad) this.playerX = WORLD_W - pad;
    if (this.playerY < pad) this.playerY = pad;
    else if (this.playerY > WORLD_H - pad) this.playerY = WORLD_H - pad;

    if (this.playerHurtAnimLeft > 0) {
      this.playerHurtAnimLeft = Math.max(0, this.playerHurtAnimLeft - dt);
    }
    if (this.playerCastAnimLeft > 0) {
      this.playerCastAnimLeft = Math.max(0, this.playerCastAnimLeft - dt);
    }
    if (this.playerCastCooldownLeft > 0) {
      this.playerCastCooldownLeft = Math.max(0, this.playerCastCooldownLeft - dt);
    }

    const animLocked = this.playerHurtAnimLeft > 0 || this.playerCastAnimLeft > 0;
    const moving = mx * mx + my * my > 0.0064;
    this.playerMoving = moving;
    if (moving) {
      const moveDir = this.angleToDir8(Math.atan2(my, mx));
      if (!animLocked) {
        this.playerDir = moveDir;
        const walkKey = `mage_walk_${moveDir}`;
        this.playerSprite.setFlipX(false);
        if (this.playerSprite.anims.currentAnim?.key !== walkKey || !this.playerSprite.anims.isPlaying) {
          this.playerSprite.anims.play(walkKey, true);
        }
      }
      this.playerSprite.setScale(1.18);
      this.playerSprite.setAngle(0);
      this.playerSprite.setPosition(this.playerX, this.playerY);

      if (this.ownedAugments.has('kinetic_drift')) {
        this.kineticMoveCharge = Math.min(1, this.kineticMoveCharge + dt / 2.5);
        this.kineticStillTimer = 0;
      }
    } else {
      this.walkAnimPhase += dt * 2.5;
      if (!animLocked) {
        this.playerSprite.setFlipX(false);
        if (this.playerDir === 's' && this.anims.exists('mage_idle_s')) {
          if (this.playerSprite.anims.currentAnim?.key !== 'mage_idle_s' || !this.playerSprite.anims.isPlaying) {
            this.playerSprite.anims.play('mage_idle_s', true);
          }
        } else {
          const idleFrame = this.getWalkIdleFrame(this.playerDir);
          if (this.playerSprite.anims.isPlaying) {
            this.playerSprite.anims.stop();
          }
          this.playerSprite.setFrame(idleFrame);
        }
      }
      this.playerSprite.setScale(1.18);
      this.playerSprite.setAngle(0);
      this.playerSprite.setPosition(this.playerX, this.playerY);

      if (this.ownedAugments.has('kinetic_drift')) {
        this.kineticStillTimer += dt;
        if (this.kineticStillTimer >= 0.55 && this.kineticMoveCharge >= 0.35) {
          this.triggerKineticShockPulse();
          this.kineticMoveCharge = 0;
          this.kineticStillTimer = 0;
        }
      }
    }

    this.playerShadow.setPosition(this.playerX, this.playerY + 28);
    this.playerHitbox.setPosition(this.playerX, this.playerY + 6);
    this.playerAura.setPosition(this.playerX, this.playerY + 4);
    this.playerRuneRing.setPosition(this.playerX, this.playerY + 22);
    const empowered = this.shrineBuffLeft > 0 || this.twinCrucibleBuffLeft > 0;
    this.playerRuneRing.rotation += dt * (empowered ? 1.55 : 0.65);
    this.playerRuneRing.setTint(empowered ? 0xf4c258 : 0x2dd4bf);
    this.playerRuneRing.setAlpha(empowered ? 0.44 : 0.24);
  }

  private angleToDir8(rad: number): 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne' {
    const dirs = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'] as const;
    const idx = ((Math.round(rad / (Math.PI / 4)) % 8) + 8) % 8;
    return dirs[idx];
  }

  private getWalkIdleFrame(dir: 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne'): number {
    switch (dir) {
      case 'e': return 0;
      case 'ne': return 9;
      case 'n': return 18;
      case 'nw': return 27;
      case 'w': return 36;
      case 'sw': return 45;
      case 's': return 54;
      case 'se': return 63;
    }
  }

  private triggerPlayerCastAnim(angleRad: number): void {
    if (this.playerHurtAnimLeft > 0 || this.playerCastAnimLeft > 0) return;
    if (this.playerMoving && this.playerCastCooldownLeft > 0) return;

    const dir = this.angleToDir8(angleRad);
    this.playerDir = dir;
    const animKey = `mage_cast_${dir}`;

    if (this.anims.exists(animKey)) {
      this.playerSprite.setFlipX(false);
      this.playerSprite.anims.play(animKey, false);
      this.playerCastAnimLeft = this.playerMoving ? 0.34 : 0.45;
      this.playerCastCooldownLeft = this.playerMoving ? 0.95 : 0.25;
    }
  }

  private triggerKineticShockPulse(): void {
    const radius = 165;
    this.spawnRing(this.playerX, this.playerY, 0.2, radius / 68, 0xa78bfa, 0.36, 0.65);
    this.spawnRing(this.playerX, this.playerY, 0.14, (radius * 0.72) / 68, 0x2dd4bf, 0.28, 0.55);
    this.addShake(2.6);

    const targets = this.enemyGrid.queryRadius(
      this.playerX,
      this.playerY,
      radius,
      this.queryScratch
    );
    const dmg = 26 + this.wave * 5;
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      if (!e.active) continue;
      this.damageEnemy(
        e,
        dmg,
        -1,
        e.x - this.playerX,
        e.y - this.playerY,
        260,
        0xa78bfa
      );
    }

    this.clearEnemyBulletsInRadius(this.playerX, this.playerY, 125);
  }

  private clearEnemyBulletsInRadius(cx: number, cy: number, radius: number): void {
    const rSq = radius * radius;
    const bullets = this.enemyBulletPool.items;
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (!b.active) continue;
      const dx = b.x - cx;
      const dy = b.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        b.active = false;
        b.sprite.setVisible(false);
        this.spawnBurst(b.x, b.y, 0x2dd4bf, 2);
      }
    }
  }

  private rebuildSpatialGrid(): void {
    this.enemyGrid.clear();
    const items = this.enemyPool.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (e.active) this.enemyGrid.insert(e);
    }
  }

  private updateWaveSpawner(dt: number): void {
    const waveSpec = getWaveSpecForTime(this.elapsedSec);

    // Spawn 12:00 Final Boss (The Archon of Ash & Glass)
    if (!this.bossSpawned && this.elapsedSec >= BOSS_SPAWN_SEC) {
      this.bossSpawned = true;
      this.spawnBoss();
    }

    const bossAlive = this.bossEntity !== null && this.bossEntity.active;

    // Trigger scheduled Elites at exact minute timestamps (pause elite triggers while boss is active)
    if (!bossAlive) {
      for (let i = 0; i < waveSpec.eliteTriggersSec.length; i++) {
        const triggerSec = waveSpec.eliteTriggersSec[i];
        if (this.elapsedSec >= triggerSec && !this.triggeredElites.has(triggerSec)) {
          this.triggeredElites.add(triggerSec);
          this.spawnEnemy('elite');
        }
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const activeCap = bossAlive ? 26 : MAX_ENEMIES;
    if (this.activeEnemyCount < activeCap) {
      const batch = bossAlive ? Math.min(3, waveSpec.batchSize) : waveSpec.batchSize;
      const count = Math.min(activeCap - this.activeEnemyCount, batch);
      this.spawnWaveBurst(count);
    }

    this.spawnTimer = bossAlive
      ? Math.max(1.4, waveSpec.spawnIntervalSec * 3)
      : waveSpec.spawnIntervalSec;
  }

  private spawnBoss(): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = 420;
    const sx = Phaser.Math.Clamp(this.playerX + Math.cos(angle) * dist, 220, WORLD_W - 220);
    const sy = Phaser.Math.Clamp(this.playerY + Math.sin(angle) * dist, 220, WORLD_H - 220);

    const e = this.enemyPool.acquire();
    this.activeEnemyCount++;

    e.archetype = 'boss';
    e.affix = undefined;
    e.x = sx;
    e.y = sy;
    e.kbX = 0;
    e.kbY = 0;
    e.radius = 44;
    e.maxHp = Math.round(7800 * this.enemyDebtHpMult);
    e.hp = e.maxHp;
    e.speed = 92;
    e.contactDamage = 24;
    e.xpValue = 160;
    e.flashLeft = 0;
    e.slowLeft = 0;
    e.slowFactor = 0;
    e.burnLeft = 0;
    e.burnDps = 0;
    e.burnTickAccum = 0;
    e.burnOwnerUid = -1;
    e.reactionCd = 0;
    e.shootCd = 1.6;
    e.telegraphLeft = 0;
    e.chargeState = 'chase';
    e.chargeTimer = 0;
    e.dashVx = 0;
    e.dashVy = 0;
    e.dashAngle = 0;
    e.animPhase = 0;

    e.sprite.setTexture('enemy_boss').setScale(0.78).clearTint().setPosition(sx, sy).setVisible(true);
    e.shadow.setScale(1.05).setPosition(sx, sy + 44).setVisible(true);
    e.telegraphGlow.setVisible(false);
    e.telegraphLine.setVisible(false);

    this.bossEntity = e;
    this.bossPatternIndex = 0;
    this.bossPhase2Triggered = false;
    this.bossSecondSpiralDelay = 0;
    this.bossSpiralOffset = 0;

    // Give the player breathing room on boss arrival
    this.clearEnemyBulletsInRadius(this.playerX, this.playerY, 280);
    this.spawnRing(sx, sy, 0.35, 3.6, 0xf4c258, 0.65, 0.78);
    this.spawnRing(sx, sy, 0.2, 2.6, 0xff2e5c, 0.55, 0.72);
    this.addShake(6.5);
    this.emitSnapshot();
  }

  private spawnWaveBurst(count: number): void {
    const waveSpec = getWaveSpecForTime(this.elapsedSec);
    for (let i = 0; i < count; i++) {
      this.spawnEnemy(rollArchetypeFromWave(waveSpec));
    }
  }

  private spawnEnemy(archetype: EnemyArchetype): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = archetype === 'elite' ? 540 : 460 + Math.random() * 190;
    const sx = Phaser.Math.Clamp(this.playerX + Math.cos(angle) * dist, 96, WORLD_W - 96);
    const sy = Phaser.Math.Clamp(this.playerY + Math.sin(angle) * dist, 96, WORLD_H - 96);

    const waveSpec = getWaveSpecForTime(this.elapsedSec);
    const scaleHp = waveSpec.hpMult * this.enemyDebtHpMult;
    const speedScale = waveSpec.speedMult; // Hard capped <= 1.45

    const e = this.enemyPool.acquire();
    this.activeEnemyCount++;

    e.archetype = archetype;
    e.affix = undefined;
    e.x = sx;
    e.y = sy;
    e.kbX = 0;
    e.kbY = 0;
    e.flashLeft = 0;
    e.slowLeft = 0;
    e.slowFactor = 0;
    e.burnLeft = 0;
    e.burnDps = 0;
    e.burnTickAccum = 0;
    e.burnOwnerUid = -1;
    e.telegraphLeft = 0;
    e.chargeState = 'chase';
    e.chargeTimer = 0.8 + Math.random() * 0.55;
    e.dashVx = 0;
    e.dashVy = 0;
    e.dashAngle = 0;
    e.reactionCd = 0;
    e.animPhase = Math.random() * Math.PI * 2;

    if (archetype === 'swarm') {
      e.radius = 16;
      e.maxHp = Math.round(30 * scaleHp);
      e.hp = e.maxHp;
      e.speed = 86 * speedScale;
      e.contactDamage = 12;
      e.xpValue = 6;
      e.shootCd = 999;
      e.sprite.setTexture('enemy_swarm').setScale(0.46).clearTint().setVisible(true);
      e.shadow.setScale(0.42).setVisible(true);
    } else if (archetype === 'shooter') {
      e.radius = 18;
      e.maxHp = Math.round(46 * scaleHp);
      e.hp = e.maxHp;
      e.speed = 68 * speedScale;
      e.contactDamage = 14;
      e.xpValue = 11;
      e.shootCd = 1.35 + Math.random() * 1.05;
      e.sprite.setTexture('enemy_shooter').setScale(0.46).clearTint().setVisible(true);
      e.shadow.setScale(0.46).setVisible(true);
    } else if (archetype === 'charger') {
      e.radius = 19;
      e.maxHp = Math.round(54 * scaleHp);
      e.hp = e.maxHp;
      e.speed = 78 * speedScale;
      e.contactDamage = 16;
      e.xpValue = 14;
      e.shootCd = 999;
      e.sprite.setTexture('enemy_charger').setScale(0.5).clearTint().setVisible(true);
      e.shadow.setScale(0.5).setVisible(true);
    } else {
      // Elite enemy with random affix ('swift' | 'volley' | 'fortified')
      const affixes: EliteAffix[] = ['swift', 'volley', 'fortified'];
      const affix = affixes[Math.floor(Math.random() * affixes.length)];
      e.affix = affix;
      e.radius = 28;
      e.maxHp = Math.round(230 * scaleHp * (affix === 'fortified' ? 1.35 : 1));
      e.hp = e.maxHp;
      e.speed = Math.min(138, 82 * speedScale * (affix === 'swift' ? 1.22 : 1));
      e.contactDamage = 20;
      e.xpValue = 36;
      e.shootCd = 1.6;
      e.sprite.setTexture('enemy_elite').setScale(0.62).clearTint().setVisible(true);
      e.shadow.setScale(0.68).setVisible(true);
      this.spawnRing(sx, sy, 0.25, 1.85, 0xf4c258, 0.46, 0.65);
    }

    e.sprite.setPosition(sx, sy);
    e.shadow.setPosition(sx, sy + (archetype === 'elite' ? 28 : 20));
    e.telegraphGlow.setVisible(false);
    e.telegraphLine.setVisible(false);
  }

  private spawnShrine(): void {
    let sx = this.playerX;
    let sy = this.playerY;
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 520 + Math.random() * 260;
      const cx = Phaser.Math.Clamp(this.playerX + Math.cos(a) * dist, 210, WORLD_W - 210);
      const cy = Phaser.Math.Clamp(this.playerY + Math.sin(a) * dist, 210, WORLD_H - 210);
      if (Math.hypot(cx - this.playerX, cy - this.playerY) >= 420) {
        sx = cx;
        sy = cy;
        break;
      }
    }

    this.shrineActive = true;
    this.shrineX = sx;
    this.shrineY = sy;
    this.shrineCharge = 0;

    this.shrineRing.setPosition(sx, sy).setScale(1).setVisible(true);
    this.shrineProgressRing.setPosition(sx, sy).setScale(0.18).setAlpha(0).setVisible(true);
    this.shrineObelisk.setPosition(sx, sy - 6).setVisible(true);
    this.spawnRing(sx, sy, 0.3, 2.2, 0x2dd4bf, 0.55, 0.6);
    this.emitSnapshot();
  }

  private updateShrine(dt: number, tNow: number): void {
    if (this.shrineBuffLeft > 0) {
      this.shrineBuffLeft = Math.max(0, this.shrineBuffLeft - dt);
    }

    if (!this.shrineActive) {
      this.shrineArrow.setVisible(false);
      this.nextShrineTimer -= dt;
      if (this.nextShrineTimer <= 0) {
        this.spawnShrine();
      }
      return;
    }

    this.shrineRing.rotation += dt * 0.55;
    this.shrineObelisk.setPosition(this.shrineX, this.shrineY - 6 + Math.sin(tNow * 3.2) * 3.5);

    const dx = this.playerX - this.shrineX;
    const dy = this.playerY - this.shrineY;
    const inside = dx * dx + dy * dy <= SHRINE_RADIUS * SHRINE_RADIUS;

    if (inside) {
      this.shrineCharge = Math.min(SHRINE_CHARGE_SEC, this.shrineCharge + dt);
    } else if (this.shrineCharge > 0) {
      this.shrineCharge = Math.max(0, this.shrineCharge - dt * 0.25);
    }

    const pct = this.shrineCharge / SHRINE_CHARGE_SEC;
    if (pct > 0.01) {
      this.shrineProgressRing
        .setPosition(this.shrineX, this.shrineY)
        .setScale(0.2 + pct * 1.12)
        .setAlpha(0.35 + pct * 0.55)
        .setVisible(true);
    } else {
      this.shrineProgressRing.setVisible(false);
    }

    if (this.shrineCharge >= SHRINE_CHARGE_SEC) {
      this.completeShrine();
      return;
    }

    // Off-screen directional indicator arrow
    const cam = this.cameras.main;
    const view = cam.worldView;
    const inView =
      this.shrineX >= view.x + 28 &&
      this.shrineX <= view.right - 28 &&
      this.shrineY >= view.y + 28 &&
      this.shrineY <= view.bottom - 28;

    if (inView) {
      this.shrineArrow.setVisible(false);
    } else {
      const vdx = this.shrineX - view.centerX;
      const vdy = this.shrineY - view.centerY;
      const angle = Math.atan2(vdy, vdx);
      const halfW = LOGICAL_WIDTH * 0.5 - 54;
      const halfH = LOGICAL_HEIGHT * 0.5 - 54;
      const scaleX = Math.abs(vdx) > 0.001 ? halfW / Math.abs(vdx) : 9999;
      const scaleY = Math.abs(vdy) > 0.001 ? halfH / Math.abs(vdy) : 9999;
      const edgeT = Math.min(scaleX, scaleY);
      const localX = vdx * edgeT;
      const localY = vdy * edgeT;
      const pulse = 0.64 + Math.sin(tNow * 6) * 0.07;

      this.shrineArrow
        .setPosition(cam.width * 0.5 + localX, cam.height * 0.5 + localY)
        .setRotation(angle)
        .setScale(pulse)
        .setVisible(true);
    }
  }

  private completeShrine(): void {
    const sx = this.shrineX;
    const sy = this.shrineY;

    this.shrineActive = false;
    this.shrineCharge = 0;
    this.nextShrineTimer = SHRINE_COOLDOWN_SEC;
    this.shrineBuffLeft = SHRINE_BUFF_SEC;
    this.shrineObelisk.setVisible(false);
    this.shrineRing.setVisible(false);
    this.shrineProgressRing.setVisible(false);
    this.shrineArrow.setVisible(false);

    // Bullet-clearing pulse + heal + XP gem burst + 10s cast-haste buff
    this.clearEnemyBulletsInRadius(sx, sy, 340);
    this.hp = Math.min(this.maxHp, this.hp + 22);
    this.spawnRing(sx, sy, 0.25, 3.6, 0x2dd4bf, 0.52, 0.72);
    this.spawnRing(sx, sy, 0.18, 2.5, 0xf4c258, 0.42, 0.68);
    this.spawnBurst(sx, sy, 0x5eead4, 10);
    this.addShake(3.6);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gx = sx + Math.cos(a) * 44;
      const gy = sy + Math.sin(a) * 44;
      this.spawnXpGem(gx, gy, 18, true);
    }

    this.emitSnapshot();
  }

  private getSpellDamageMult(): number {
    let mult = 1;
    if (this.ownedAugments.has('glass_crown')) {
      mult *= 1.35;
    }
    if (this.ownedAugments.has('zero_sum_resonance')) {
      let emptyReserve = 0;
      for (let i = 0; i < MAX_RESERVE_SLOTS; i++) {
        if (!this.reserveSlots[i]) emptyReserve++;
      }
      mult *= 1 + emptyReserve * 0.1;
    }
    return mult;
  }

  private getCastSpeedMult(spec: SpellSpec): number {
    let mult = 1;
    if (this.shrineBuffLeft > 0) mult += 0.28;
    if (this.twinCrucibleBuffLeft > 0) mult += 0.35;
    if (this.ownedAugments.has('kinetic_drift')) {
      mult += this.kineticMoveCharge * 0.3;
    }
    if (this.ownedAugments.has('overclocked_sigil') && spec.tier >= 2) {
      mult /= 0.76; // 24% shorter cooldown
    }
    return mult;
  }

  private getEffectiveRange(spec: SpellSpec): number {
    return this.ownedAugments.has('overclocked_sigil') && spec.tier >= 2
      ? spec.range * 0.88
      : spec.range;
  }

  private updateSpells(dt: number): void {
    const dtMs = dt * 1000;

    // Update orbiting satellites and delayed effects (aftershocks, crawling fissures, meteor waves)
    this.updateOrbitSatellites(dt);
    this.updateDelayedEffects(dt);

    // Process delayed Echoing Rune recasts
    for (let i = this.pendingEchoes.length - 1; i >= 0; i--) {
      const echo = this.pendingEchoes[i];
      echo.delayLeft -= dt;
      if (echo.delayLeft <= 0) {
        this.pendingEchoes.splice(i, 1);
        const slot = this.findActiveSlotByUid(echo.slotUid);
        if (slot) {
          this.castSpell(slot, echo.tx, echo.ty, true);
        }
      }
    }

    for (let i = 0; i < MAX_ACTIVE_SLOTS; i++) {
      const slot = this.activeSlots[i];
      if (!slot) continue;
      slot.activeSeconds += dt;

      // Handle staggered burst follow-ups (e.g. Blaze twin homing fireballs)
      if (slot.burstRemaining > 0) {
        slot.burstDelayMs -= dtMs;
        if (slot.burstDelayMs <= 0) {
          slot.burstRemaining--;
          slot.burstDelayMs = 105;
          const jitterAngle = (Math.random() - 0.5) * 0.24;
          const baseAngle = Math.atan2(
            slot.burstTargetY - this.playerY,
            slot.burstTargetX - this.playerX
          );
          this.spawnProjectileShot(slot, baseAngle + jitterAngle, 1.0);
        }
      }

      slot.cooldownLeftMs -= dtMs;
      if (slot.cooldownLeftMs > 0) continue;

      const spec = slot.spec;
      const range = this.getEffectiveRange(spec);
      const target =
        spec.targeting === 'densest'
          ? this.enemyGrid.findDensestCluster(
              this.playerX,
              this.playerY,
              range,
              Math.max(85, spec.aoeRadius * 1.25),
              this.queryScratch
            )
          : this.enemyGrid.findNearest(this.playerX, this.playerY, range);

      if (!target) {
        slot.cooldownLeftMs = 90;
        continue;
      }

      this.castSpell(slot, target.x, target.y, false);
      slot.cooldownLeftMs = spec.cooldownMs / this.getCastSpeedMult(spec);
    }
  }

  private castSpell(slot: OwnedSpellSlot, tx: number, ty: number, isEcho: boolean): void {
    const spec = slot.spec;
    const angle = Math.atan2(ty - this.playerY, tx - this.playerX);
    const dmgScale = isEcho ? 0.45 : 1.0;

    if (!isEcho) {
      this.triggerPlayerCastAnim(angle);
    }

    // Schedule Echoing Rune recast for projectile-family spells
    if (
      !isEcho &&
      this.ownedAugments.has('echoing_rune') &&
      (spec.archetype === 'projectile' ||
        spec.archetype === 'burst' ||
        spec.archetype === 'fan' ||
        spec.archetype === 'cone' ||
        spec.archetype === 'spear' ||
        spec.archetype === 'boomerang' ||
        spec.archetype === 'chain')
    ) {
      if (this.pendingEchoes.length < 24) {
        this.pendingEchoes.push({
          delayLeft: 0.35,
          slotUid: slot.uid,
          tx,
          ty,
        });
      }
    }

    switch (spec.archetype) {
      case 'burst': {
        this.spawnProjectileShot(slot, angle, dmgScale);
        if (!isEcho) {
          slot.burstRemaining = Math.max(1, spec.projectileCount - 1);
          slot.burstDelayMs = 105;
          slot.burstTargetX = tx;
          slot.burstTargetY = ty;
        }
        break;
      }
      case 'boomerang': {
        const count = Math.max(1, spec.projectileCount);
        const totalSpread = Math.max(0.45, spec.spreadRad);
        for (let c = 0; c < count; c++) {
          const frac = count === 1 ? 0 : c / (count - 1) - 0.5;
          this.spawnProjectileShot(slot, angle + frac * totalSpread, dmgScale);
        }
        break;
      }
      case 'chain': {
        this.fireChainSpell(slot, tx, ty, dmgScale);
        break;
      }
      case 'fissure': {
        this.fireFissureSpell(slot, angle, dmgScale);
        break;
      }
      case 'orbit': {
        // Orbiting satellites run continuously around the mage; active cast hurls a heavy quake stone
        const count = Math.max(1, spec.projectileCount);
        for (let c = 0; c < count; c++) {
          const offset = count === 1 ? 0 : (c / (count - 1) - 0.5) * 0.24;
          this.spawnProjectileShot(slot, angle + offset, dmgScale);
        }
        break;
      }
      case 'meteor':
      case 'mortar': {
        this.fireMeteorBarrage(slot, tx, ty, dmgScale);
        break;
      }
      case 'fan':
      case 'cone': {
        const count = Math.max(2, spec.projectileCount);
        const totalSpread = spec.spreadRad;
        for (let c = 0; c < count; c++) {
          const frac = count === 1 ? 0 : c / (count - 1) - 0.5;
          const jitter = spec.archetype === 'cone' ? (Math.random() - 0.5) * 0.08 : 0;
          this.spawnProjectileShot(slot, angle + frac * totalSpread + jitter, dmgScale);
        }
        break;
      }
      case 'beam': {
        this.fireBeamSpell(slot, angle, dmgScale);
        break;
      }
      case 'spear': {
        const count = Math.max(1, spec.projectileCount);
        for (let c = 0; c < count; c++) {
          const offset = count === 1 ? 0 : (c / (count - 1) - 0.5) * 0.22;
          this.spawnProjectileShot(slot, angle + offset, dmgScale);
        }
        if (!isEcho) this.addShake(3.2);
        break;
      }
      case 'zone': {
        this.spawnZoneSpell(slot, tx, ty, false, dmgScale);
        break;
      }
      case 'vortex': {
        this.spawnZoneSpell(slot, tx, ty, true, dmgScale);
        break;
      }
      case 'nova': {
        this.triggerNovaSpell(slot, tx, ty, dmgScale);
        break;
      }
      case 'dragon': {
        this.spawnDragonSpell(slot, tx, ty, dmgScale);
        break;
      }
      case 'titan': {
        this.fireTitanSlam(slot, tx, ty, dmgScale);
        break;
      }
      case 'projectile':
      default: {
        const count = Math.max(1, spec.projectileCount);
        for (let c = 0; c < count; c++) {
          const offset = count === 1 ? 0 : (c / (count - 1) - 0.5) * Math.max(0.18, spec.spreadRad);
          this.spawnProjectileShot(slot, angle + offset, dmgScale);
        }
        break;
      }
    }
  }

  private spawnDragonSpell(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    dmgScale: number
  ): void {
    const spec = slot.spec;
    const d = this.dragonPool.acquire();
    const angle = Math.atan2(ty - this.playerY, tx - this.playerX);

    d.ownerUid = slot.uid;
    d.spec = spec;
    d.x = this.playerX + Math.cos(angle) * 24;
    d.y = this.playerY + Math.sin(angle) * 24;
    d.angle = angle;
    d.speed = Math.max(320, spec.speed || 360);
    d.maxLife = Math.max(3.6, spec.zoneDurationSec || 4.2);
    d.lifeLeft = d.maxLife;
    d.age = 0;
    d.breathAccum = 0.25;
    d.trailAccum = 0;
    d.dmgScale = dmgScale;
    d.trailHead = 0;
    d.hitCooldowns.clear();

    for (let t = 0; t < d.trailX.length; t++) {
      d.trailX[t] = d.x - Math.cos(angle) * t * 3;
      d.trailY[t] = d.y - Math.sin(angle) * t * 3;
    }

    const dragonScale = spec.dragonScale ?? 0.72;
    const activeSegCount = dragonScale >= 0.95 ? 8 : dragonScale >= 0.78 ? 7 : 5;
    const headScale = 0.48 + dragonScale * 0.44;
    d.headSprite
      .setPosition(d.x, d.y)
      .setRotation(angle)
      .setScale(headScale)
      .setTint(spec.tint)
      .setAlpha(this.settings.spellOpacity * 0.96)
      .setVisible(true);

    d.headGlow
      .setPosition(d.x, d.y)
      .setTint(spec.tint)
      .setScale(headScale * 1.9)
      .setAlpha(this.settings.spellOpacity * 0.36)
      .setVisible(true);

    const secondaryTint =
      spec.counts.W > 0 && spec.primaryElement === 'F'
        ? 0x38bdf8
        : spec.counts.F > 0 && spec.primaryElement === 'W'
          ? 0xff6b35
          : spec.counts.Wi > 0 && spec.primaryElement !== 'Wi'
            ? 0xc084fc
            : spec.tint;

    for (let s = 0; s < d.segments.length; s++) {
      const visible = s < activeSegCount;
      const segScale = headScale * (0.82 - s * 0.068);
      const useAltTint = s % 2 === 1;
      d.segments[s]
        .setPosition(d.x, d.y)
        .setRotation(angle)
        .setScale(segScale)
        .setTint(useAltTint ? secondaryTint : spec.tint)
        .setAlpha(this.settings.spellOpacity * (0.94 - s * 0.06))
        .setVisible(visible);
    }

    this.spawnRing(d.x, d.y, 0.22, 1.9, spec.tint, 0.34, this.settings.spellOpacity * 0.56);
    this.addShake(3.0);
  }

  private updateDragons(dt: number): void {
    const items = this.dragonPool.items;
    const dmgMult = this.getSpellDamageMult();
    const trailLen = 48;

    for (let i = 0; i < items.length; i++) {
      const d = items[i];
      if (!d.active) continue;

      d.lifeLeft -= dt;
      d.age += dt;
      if (d.lifeLeft <= 0) {
        this.releaseDragon(d);
        continue;
      }

      const slot = this.findActiveSlotByUid(d.ownerUid);
      const spec = d.spec;

      // Decay per-enemy dragon hit cooldowns
      for (const [eid, cd] of d.hitCooldowns) {
        if (cd - dt <= 0) d.hitCooldowns.delete(eid);
        else d.hitCooldowns.set(eid, cd - dt);
      }

      // Smoothly hunt nearby enemy clusters while weaving in a sinusoidal serpent path
      const huntTarget = this.findNearestEnemyInRadius(d.x, d.y, 520);
      if (huntTarget) {
        const desired = Math.atan2(huntTarget.y - d.y, huntTarget.x - d.x);
        const diff = Phaser.Math.Angle.Wrap(desired - d.angle);
        d.angle += Phaser.Math.Clamp(diff, -3.4 * dt, 3.4 * dt);
      } else {
        // Orbit gracefully around the player if no enemies are close
        const toPlayer = Math.atan2(this.playerY - d.y, this.playerX - d.x) + 0.9;
        const diff = Phaser.Math.Angle.Wrap(toPlayer - d.angle);
        d.angle += Phaser.Math.Clamp(diff, -2.2 * dt, 2.2 * dt);
      }

      const weave = Math.sin(d.age * 7.4 + i * 1.7) * 0.62;
      const moveAngle = d.angle + weave;
      d.x = Phaser.Math.Clamp(d.x + Math.cos(moveAngle) * d.speed * dt, 90, WORLD_W - 90);
      d.y = Phaser.Math.Clamp(d.y + Math.sin(moveAngle) * d.speed * dt, 90, WORLD_H - 90);

      // Push head position into fixed circular trail buffer (~60 samples/sec)
      d.trailAccum += dt;
      while (d.trailAccum >= 0.014) {
        d.trailAccum -= 0.014;
        d.trailHead = (d.trailHead + 1) % trailLen;
        d.trailX[d.trailHead] = d.x;
        d.trailY[d.trailHead] = d.y;
      }

      const fade = d.lifeLeft < 0.45 ? Math.max(0, d.lifeLeft / 0.45) : 1;
      const headAlpha = this.settings.spellOpacity * 0.96 * fade;

      d.headSprite
        .setPosition(d.x, d.y)
        .setRotation(moveAngle)
        .setAlpha(headAlpha);
      d.headGlow
        .setPosition(d.x, d.y)
        .setAlpha(this.settings.spellOpacity * 0.38 * fade);

      // Position 8 trailing scale segments along the sinuous trail
      for (let s = 0; s < d.segments.length; s++) {
        const idx = (d.trailHead - (s + 1) * 4 + trailLen * 4) % trailLen;
        const prevIdx = (idx + 2) % trailLen;
        const sx = d.trailX[idx];
        const sy = d.trailY[idx];
        const segAng = Math.atan2(d.trailY[prevIdx] - sy, d.trailX[prevIdx] - sx);
        d.segments[s]
          .setPosition(sx, sy)
          .setRotation(segAng)
          .setAlpha(this.settings.spellOpacity * (0.92 - s * 0.065) * fade);
      }

      // Head + mid-body collision damage against enemy packs
      const contactDmg = spec.damage * 0.72 * dmgMult * d.dmgScale;
      const checkIndices = [-1, 2, 5];
      for (let ci = 0; ci < checkIndices.length; ci++) {
        const segI = checkIndices[ci];
        const cx = segI === -1 ? d.x : d.segments[segI].x;
        const cy = segI === -1 ? d.y : d.segments[segI].y;
        const hitR = segI === -1 ? 42 : 28;
        const hits = this.enemyGrid.queryRadius(cx, cy, hitR, this.queryScratch);
        for (let h = 0; h < hits.length; h++) {
          const e = hits[h];
          if (!e.active) continue;
          const eid = this.enemyIdMap.get(e) ?? 0;
          if (d.hitCooldowns.has(eid)) continue;
          d.hitCooldowns.set(eid, 0.28);

          this.damageEnemy(
            e,
            contactDmg,
            d.ownerUid,
            e.x - cx,
            e.y - cy,
            spec.knockback * 0.65,
            spec.tint
          );
          this.spawnBurst(e.x, e.y, spec.tint, 3);

          if (spec.burnDps > 0 && e.active) {
            e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
            e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
            e.burnOwnerUid = d.ownerUid;
          }
          if (spec.slowFactor > 0 && e.active) {
            e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
            e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
          }
        }
      }

      // Periodic Dragon Elemental Breath (pyre blast / frost shatter / storm chain / aftershock)
      d.breathAccum += dt;
      if (d.breathAccum >= 0.44 && slot) {
        d.breathAccum = 0;
        const breathX = d.x + Math.cos(moveAngle) * 34;
        const breathY = d.y + Math.sin(moveAngle) * 34;
        const breathDmg = spec.damage * 0.85 * dmgMult * d.dmgScale;

        this.spawnRing(
          breathX,
          breathY,
          0.18,
          Math.max(1.0, spec.aoeRadius / 68),
          spec.tint,
          0.3,
          this.settings.spellOpacity * 0.62
        );
        this.spawnBurst(breathX, breathY, spec.tint, 6);

        const breathHits = this.enemyGrid.queryRadius(breathX, breathY, spec.aoeRadius, this.sepScratch);
        let firstVictim: EnemyEntity | null = null;
        for (let h = 0; h < breathHits.length; h++) {
          const e = breathHits[h];
          if (!e.active) continue;
          if (!firstVictim) firstVictim = e;
          this.damageEnemy(
            e,
            breathDmg,
            d.ownerUid,
            e.x - breathX,
            e.y - breathY,
            spec.knockback * 0.8,
            spec.tint
          );
          if (spec.burnDps > 0 && e.active) {
            e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
            e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
            e.burnOwnerUid = d.ownerUid;
          }
          if (spec.slowFactor > 0 && e.active) {
            e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
            e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
          }
        }

        if (spec.shatterCount > 0) {
          this.spawnRadialShatter(slot, breathX, breathY, Math.min(5, spec.shatterCount), breathDmg * 0.48, -1);
        }
        if (spec.chainCount > 0 && firstVictim && firstVictim.active) {
          this.triggerChainLightning(slot, firstVictim, Math.min(5, spec.chainCount), breathDmg * 0.62);
        }
        if (spec.aftershock) {
          this.scheduleAftershock(slot, breathX, breathY, spec.aoeRadius * 0.85, breathDmg * 0.6, spec.knockback);
        }
      }
    }
  }

  private releaseDragon(d: DragonEntity): void {
    d.active = false;
    d.headSprite.setVisible(false);
    d.headGlow.setVisible(false);
    d.hitCooldowns.clear();
    for (let s = 0; s < d.segments.length; s++) {
      d.segments[s].setVisible(false);
    }
  }

  private findNearestEnemyInRadius(x: number, y: number, radius: number): EnemyEntity | null {
    const cands = this.enemyGrid.queryRadius(x, y, radius, this.sepScratch);
    let best: EnemyEntity | null = null;
    let bestDistSq = radius * radius;
    for (let i = 0; i < cands.length; i++) {
      const e = cands[i];
      if (!e.active) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private fireTitanSlam(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    dmgScale: number
  ): void {
    const spec = slot.spec;
    const angle = Math.atan2(ty - this.playerY, tx - this.playerX);
    const dmgMult = this.getSpellDamageMult() * dmgScale;

    // 1. Massive radial Earth Titan shockwave at densest cluster
    const slamDmg = spec.damage * dmgMult;
    this.spawnRing(tx, ty, 0.24, Math.max(1.8, spec.aoeRadius / 62), spec.tint, 0.42, this.settings.spellOpacity * 0.72);
    this.spawnRing(tx, ty, 0.14, Math.max(1.2, spec.aoeRadius / 85), 0xd9f99d, 0.34, this.settings.spellOpacity * 0.6);
    this.spawnBurst(tx, ty, spec.tint, 10);

    const hits = this.enemyGrid.queryRadius(tx, ty, spec.aoeRadius, this.queryScratch);
    let firstHit: EnemyEntity | null = null;
    for (let h = 0; h < hits.length; h++) {
      const e = hits[h];
      if (!e.active) continue;
      if (!firstHit) firstHit = e;
      this.damageEnemy(e, slamDmg, slot.uid, e.x - tx, e.y - ty, spec.knockback, spec.tint);
      if (spec.slowFactor > 0 && e.active) {
        e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
        e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
      }
      if (spec.burnDps > 0 && e.active) {
        e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
        e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
        e.burnOwnerUid = slot.uid;
      }
    }

    // 2. Delayed seismic aftershock + 3 crawling tectonic faultlines from the mage!
    this.scheduleAftershock(slot, tx, ty, spec.aoeRadius * 1.12, slamDmg * 0.68, spec.knockback);
    this.fireFissureSpell(slot, angle, dmgScale * 0.75);

    if (spec.shatterCount > 0) {
      this.spawnRadialShatter(slot, tx, ty, Math.min(6, spec.shatterCount), slamDmg * 0.42, -1);
    }
    if (spec.chainCount > 0 && firstHit && firstHit.active) {
      this.triggerChainLightning(slot, firstHit, Math.min(5, spec.chainCount), slamDmg * 0.55);
    }
    this.addShake(4.6);
  }

  /**
   * Persistent orbiting runic glaives/boulders for every active spell with orbitCount > 0.
   */
  private updateOrbitSatellites(dt: number): void {
    this.orbitPhase += dt * 3.1;

    // Decay per-enemy satellite hit cooldowns
    for (const [eid, cd] of this.orbitHitCooldowns) {
      if (cd - dt <= 0) this.orbitHitCooldowns.delete(eid);
      else this.orbitHitCooldowns.set(eid, cd - dt);
    }

    let satIdx = 0;
    const dmgMult = this.getSpellDamageMult();

    for (let s = 0; s < MAX_ACTIVE_SLOTS; s++) {
      const slot = this.activeSlots[s];
      if (!slot || slot.spec.orbitCount <= 0) continue;

      const spec = slot.spec;
      const count = Math.min(5, spec.orbitCount);
      const orbitR = 84 + s * 22;
      const dir = s % 2 === 0 ? 1 : -1;
      const lvRatio = Math.min(1, Math.max(0, spec.mass - 2) / 18);
      const baseAngle = this.orbitPhase * dir * (1 + lvRatio * 0.65) + s * 1.1;
      const useBoulder = spec.primaryElement === 'E' && (spec.mass <= 8 || spec.archetype === 'titan');

      for (let k = 0; k < count && satIdx < this.orbitSatellites.length; k++) {
        const sat = this.orbitSatellites[satIdx++];
        const a = baseAngle + (k * Math.PI * 2) / count;
        const sx = this.playerX + Math.cos(a) * orbitR;
        const sy = this.playerY + Math.sin(a) * orbitR;
        const scale =
          spec.archetype === 'titan'
            ? 0.66
            : 0.44 + lvRatio * 0.18;

        sat.sprite
          .setTexture(useBoulder ? 'spell_boulder' : 'spell_orbit_blade')
          .setPosition(sx, sy)
          .setRotation(this.orbitPhase * 4.5 * dir)
          .setScale(scale)
          .setAlpha(this.settings.spellOpacity * 0.92)
          .setVisible(true);
        if (useBoulder) sat.sprite.clearTint();
        else sat.sprite.setTint(spec.tint);

        sat.glow
          .setPosition(sx, sy)
          .setTint(spec.tint)
          .setScale(scale * 1.35)
          .setAlpha(this.settings.spellOpacity * 0.34)
          .setVisible(true);

        // Contact damage against nearby enemies with smooth cooldown
        const hits = this.enemyGrid.queryRadius(sx, sy, 32, this.sepScratch);
        for (let h = 0; h < hits.length; h++) {
          const e = hits[h];
          if (!e.active) continue;
          const eid = this.enemyIdMap.get(e) ?? 0;
          const key = eid * 16 + s;
          if (this.orbitHitCooldowns.has(key)) continue;
          this.orbitHitCooldowns.set(key, 0.36);

          this.damageEnemy(
            e,
            spec.damage * 0.58 * dmgMult,
            slot.uid,
            e.x - this.playerX,
            e.y - this.playerY,
            Math.max(140, spec.knockback * 0.6),
            spec.tint
          );
          this.spawnBurst(sx, sy, spec.tint, 3);

          if (spec.burnDps > 0 && e.active) {
            e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
            e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
            e.burnOwnerUid = slot.uid;
          }
          if (spec.slowFactor > 0 && e.active) {
            e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
            e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
          }
          if (spec.chainCount > 0 && e.active) {
            this.triggerChainLightning(slot, e, Math.min(3, spec.chainCount), spec.damage * 0.4 * dmgMult);
          }
        }
      }
    }

    // Hide unused satellite sprites
    for (let i = satIdx; i < this.orbitSatellites.length; i++) {
      this.orbitSatellites[i].sprite.setVisible(false);
      this.orbitSatellites[i].glow.setVisible(false);
    }
  }

  /**
   * Processes staggered crawling fissures, delayed tectonic aftershocks, wake blasts & meteor waves.
   */
  private updateDelayedEffects(dt: number): void {
    for (let i = this.delayedEffects.length - 1; i >= 0; i--) {
      const fx = this.delayedEffects[i];
      fx.delayLeft -= dt;
      if (fx.delayLeft > 0) continue;
      this.delayedEffects.splice(i, 1);

      const slot = this.findActiveSlotByUid(fx.ownerUid);
      if (!slot) continue;

      if (fx.kind === 'meteor') {
        this.spawnMortarShot(slot, fx.x, fx.y, fx.dmgScale);
      } else if (fx.kind === 'fissure' || fx.kind === 'aftershock' || fx.kind === 'wake') {
        const scaleEnd = Math.max(0.7, fx.radius / 68);
        this.spawnRing(
          fx.x,
          fx.y,
          0.16,
          scaleEnd,
          fx.spec.tint,
          fx.kind === 'aftershock' ? 0.34 : 0.26,
          this.settings.spellOpacity * 0.62
        );

        // Visual jagged stone/crystal spike eruption using pooled particle sprite
        if (fx.kind === 'fissure' || fx.kind === 'aftershock') {
          const spike = this.particlePool.acquire();
          spike.x = fx.x;
          spike.y = fx.y;
          spike.vx = 0;
          spike.vy = -12;
          spike.life = 0;
          spike.maxLife = 0.34;
          spike.startScale = fx.kind === 'aftershock' ? 0.72 : 0.56;
          spike.endScale = fx.kind === 'aftershock' ? 0.42 : 0.34;
          spike.startAlpha = this.settings.spellOpacity * 0.92;
          spike.sprite
            .setTexture('spell_fissure')
            .setTint(fx.spec.tint)
            .setPosition(fx.x, fx.y)
            .setRotation((Math.random() - 0.5) * 0.25)
            .setScale(spike.startScale)
            .setAlpha(spike.startAlpha)
            .setVisible(true);
        }

        this.spawnBurst(fx.x, fx.y, fx.spec.tint, 4);

        const hits = this.enemyGrid.queryRadius(fx.x, fx.y, fx.radius, this.queryScratch);
        let firstEnemy: EnemyEntity | null = null;
        for (let h = 0; h < hits.length; h++) {
          const e = hits[h];
          if (!e.active) continue;
          if (!firstEnemy) firstEnemy = e;
          this.damageEnemy(
            e,
            fx.damage,
            fx.ownerUid,
            e.x - fx.x,
            e.y - fx.y,
            fx.knockback,
            fx.spec.tint
          );
          if (fx.spec.burnDps > 0 && e.active) {
            e.burnDps = Math.max(e.burnDps, fx.spec.burnDps * this.getSpellDamageMult());
            e.burnLeft = Math.max(e.burnLeft, fx.spec.burnSec);
            e.burnOwnerUid = fx.ownerUid;
          }
          if (fx.spec.slowFactor > 0 && e.active) {
            e.slowFactor = Math.max(e.slowFactor, fx.spec.slowFactor);
            e.slowLeft = Math.max(e.slowLeft, fx.spec.slowSec);
          }
        }
        if (fx.kind === 'fissure' && fx.spec.chainCount > 0 && firstEnemy && firstEnemy.active) {
          this.triggerChainLightning(slot, firstEnemy, Math.min(3, fx.spec.chainCount), fx.damage * 0.55);
        }
      }
    }
  }

  private scheduleAftershock(
    slot: OwnedSpellSlot,
    x: number,
    y: number,
    radius: number,
    damage: number,
    knockback: number
  ): void {
    if (this.delayedEffects.length >= 48) return;
    this.delayedEffects.push({
      kind: 'aftershock',
      delayLeft: 0.28,
      ownerUid: slot.uid,
      spec: slot.spec,
      x,
      y,
      radius: Math.min(185, radius * 1.18),
      damage,
      knockback: Math.max(150, knockback * 0.85),
      dmgScale: 1,
    });
  }

  private fireFissureSpell(slot: OwnedSpellSlot, angle: number, dmgScale: number): void {
    const spec = slot.spec;
    const dmgMult = this.getSpellDamageMult() * dmgScale;
    const lanes = spec.mass >= 8 ? [-0.32, 0, 0.32] : [0];
    const steps = Math.max(3, Math.min(6, spec.projectileCount + 1));
    const stepDist = Math.min(82, spec.range / steps);

    for (let l = 0; l < lanes.length; l++) {
      const a = angle + lanes[l];
      for (let s = 1; s <= steps; s++) {
        if (this.delayedEffects.length >= 48) break;
        const dist = 42 + s * stepDist;
        this.delayedEffects.push({
          kind: 'fissure',
          delayLeft: (s - 1) * 0.085,
          ownerUid: slot.uid,
          spec,
          x: this.playerX + Math.cos(a) * dist,
          y: this.playerY + Math.sin(a) * dist,
          radius: Math.max(58, spec.aoeRadius),
          damage: spec.damage * dmgMult * (lanes.length > 1 ? 0.78 : 1),
          knockback: spec.knockback,
          dmgScale,
        });
      }
    }
    this.addShake(2.4);
  }

  private fireMeteorBarrage(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    dmgScale: number
  ): void {
    const spec = slot.spec;
    const count = Math.max(1, Math.min(5, spec.meteorCount || 1));
    const perDmgScale = count > 1 ? dmgScale * (1 / Math.pow(count, 0.28)) : dmgScale;

    this.spawnMortarShot(slot, tx, ty, perDmgScale);

    for (let m = 1; m < count; m++) {
      if (this.delayedEffects.length >= 48) break;
      const a = (m * Math.PI * 2) / Math.max(1, count - 1) + Math.random() * 0.6;
      const spread = 68 + m * 22;
      const mx = Phaser.Math.Clamp(tx + Math.cos(a) * spread, 90, WORLD_W - 90);
      const my = Phaser.Math.Clamp(ty + Math.sin(a) * spread, 90, WORLD_H - 90);
      this.delayedEffects.push({
        kind: 'meteor',
        delayLeft: m * 0.17,
        ownerUid: slot.uid,
        spec,
        x: mx,
        y: my,
        radius: spec.aoeRadius,
        damage: spec.damage,
        knockback: spec.knockback,
        dmgScale: perDmgScale,
      });
    }
  }

  private fireChainSpell(slot: OwnedSpellSlot, tx: number, ty: number, dmgScale: number): void {
    const spec = slot.spec;
    const dmgMult = this.getSpellDamageMult() * dmgScale;
    const first = this.enemyGrid.findNearest(tx, ty, 120) ?? this.enemyGrid.findNearest(this.playerX, this.playerY, this.getEffectiveRange(spec));
    if (!first) return;

    // Draw initial crackling bolt from mage to primary target
    this.spawnLightningSegment(this.playerX, this.playerY, first.x, first.y, spec.tint, 34);
    this.triggerChainLightning(slot, first, Math.max(3, spec.chainCount), spec.damage * dmgMult);
    this.addShake(2.0);
  }

  private spawnLightningSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    tint: number,
    thickness: number
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(12, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);

    const beam = this.beamPool.acquire();
    beam.life = 0;
    beam.maxLife = 0.22;
    beam.sprite
      .setTexture('spell_lightning')
      .setPosition(x1, y1)
      .setRotation(angle)
      .setDisplaySize(dist, thickness)
      .setTint(tint)
      .setAlpha(this.settings.spellOpacity * 0.96)
      .setVisible(true);
  }

  private triggerChainLightning(
    slot: OwnedSpellSlot,
    startEnemy: EnemyEntity,
    maxHops: number,
    baseDamage: number
  ): void {
    const spec = slot.spec;
    const visited = new Set<number>();
    let current: EnemyEntity | null = startEnemy;
    let dmg = baseDamage;

    for (let hop = 0; hop < maxHops && current && current.active; hop++) {
      const eid = this.enemyIdMap.get(current) ?? 0;
      visited.add(eid);

      this.damageEnemy(
        current,
        dmg,
        slot.uid,
        current.x - this.playerX,
        current.y - this.playerY,
        spec.knockback * 0.5,
        spec.tint
      );
      this.spawnBurst(current.x, current.y, spec.tint, 3);

      if (spec.slowFactor > 0 && current.active) {
        current.slowFactor = Math.max(current.slowFactor, spec.slowFactor);
        current.slowLeft = Math.max(current.slowLeft, spec.slowSec);
      }
      if (spec.burnDps > 0 && current.active) {
        current.burnDps = Math.max(current.burnDps, spec.burnDps * this.getSpellDamageMult());
        current.burnLeft = Math.max(current.burnLeft, spec.burnSec);
        current.burnOwnerUid = slot.uid;
      }

      if (hop === 0 && spec.shatterCount > 0) {
        this.spawnRadialShatter(slot, current.x, current.y, Math.min(4, spec.shatterCount), dmg * 0.45, eid);
      }

      const next = this.findBounceTarget(current.x, current.y, visited, 230);
      if (!next) break;
      this.spawnLightningSegment(current.x, current.y, next.x, next.y, spec.tint, 28);
      current = next;
      dmg *= 0.88;
    }
  }

  private spawnRadialShatter(
    slot: OwnedSpellSlot,
    x: number,
    y: number,
    count: number,
    shardDamage: number,
    excludeEnemyId: number
  ): void {
    const spec = slot.spec;
    const baseRot = Math.random() * Math.PI * 2;
    const useIce =
      spec.primaryElement === 'W' ||
      (spec.primaryElement !== 'F' && spec.counts.W > spec.counts.F);
    const tex = useIce ? 'spell_ice' : 'spell_fire';

    for (let i = 0; i < count; i++) {
      const a = baseRot + (i * Math.PI * 2) / count;
      const p = this.projPool.acquire();
      p.ownerUid = slot.uid;
      p.spec = spec;
      p.isMortar = false;
      p.isSplitShard = true;
      p.isBoomerang = false;
      p.returning = false;
      p.apexLeft = 0;
      p.homingStrength = 0;
      p.trailTimer = 0;
      p.shatterDone = true;
      p.chainDone = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * 560;
      p.vy = Math.sin(a) * 560;
      p.radius = 12;
      p.damage = shardDamage;
      p.pierceLeft = 1;
      p.bouncesLeft = 0;
      p.aoeRadius = 0;
      p.knockback = 45;
      p.burnDps = spec.burnDps * 0.5;
      p.burnSec = spec.burnSec;
      p.slowFactor = spec.slowFactor;
      p.slowSec = spec.slowSec;
      p.lifeLeft = 0.42;
      p.spinSpeed = 0;
      p.baseScale = 0.4;
      p.hitIds.clear();
      if (excludeEnemyId >= 0) p.hitIds.add(excludeEnemyId);

      p.sprite
        .setTexture(tex)
        .setPosition(x, y)
        .setRotation(a)
        .setScale(0.4)
        .setTint(spec.tint)
        .setAlpha(this.settings.spellOpacity * 0.9)
        .setVisible(true);

      p.glow
        .setPosition(x, y)
        .setTint(spec.tint)
        .setScale(0.55)
        .setAlpha(this.settings.spellOpacity * 0.3)
        .setVisible(true);
    }
  }

  private triggerCinderNova(
    slot: OwnedSpellSlot,
    x: number,
    y: number,
    radius: number,
    damage: number,
    excludeEnemy?: EnemyEntity
  ): void {
    const spec = slot.spec;
    this.spawnRing(x, y, 0.16, Math.max(0.65, radius / 68), spec.tint, 0.28, this.settings.spellOpacity * 0.56);
    const hits = this.enemyGrid.queryRadius(x, y, radius, this.sepScratch);
    for (let i = 0; i < hits.length; i++) {
      const e = hits[i];
      if (!e.active || e === excludeEnemy) continue;
      this.damageEnemy(e, damage, slot.uid, e.x - x, e.y - y, 75, spec.tint);
      if (spec.burnDps > 0 && e.active) {
        e.burnDps = Math.max(e.burnDps, spec.burnDps * this.getSpellDamageMult());
        e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
        e.burnOwnerUid = slot.uid;
      }
    }
  }

  private pickProjectileTexture(spec: SpellSpec): {
    tex: string;
    radius: number;
    scale: number;
    spin: number;
    tintOverride: number | null;
  } {
    const lvFrac = Math.min(1, Math.max(0, spec.mass - 1) / 19);
    if (spec.archetype === 'spear') {
      return {
        tex: 'spell_spear',
        radius: Math.round(22 + lvFrac * 6),
        scale: 0.62 + lvFrac * 0.18,
        spin: 0,
        tintOverride: null,
      };
    }
    if (spec.boomerang || spec.archetype === 'boomerang') {
      return {
        tex: spec.mass >= 8 ? 'spell_orbit_blade' : 'spell_wind',
        radius: Math.round(20 + lvFrac * 8),
        scale: 0.52 + lvFrac * 0.22,
        spin: 12.5,
        tintOverride: spec.authored && spec.mass <= 4 ? null : spec.tint,
      };
    }
    if (
      spec.key === 'E:2' ||
      spec.archetype === 'orbit' ||
      (spec.primaryElement === 'E' && spec.mass >= 2 && spec.archetype === 'projectile')
    ) {
      return {
        tex: 'spell_boulder',
        radius: Math.round(26 + lvFrac * 8),
        scale: 0.56 + lvFrac * 0.2,
        spin: 5.2,
        tintOverride: null,
      };
    }
    if (
      spec.primaryElement === 'W' &&
      (spec.mass >= 4 || spec.archetype === 'cone' || spec.archetype === 'fan' || spec.pierce >= 2)
    ) {
      return {
        tex: 'spell_ice',
        radius: Math.round(15 + lvFrac * 6),
        scale: 0.48 + lvFrac * 0.18,
        spin: 0,
        tintOverride: null,
      };
    }
    if (spec.primaryElement === 'F') {
      return {
        tex: 'spell_fire',
        radius: Math.round(15 + lvFrac * 8),
        scale: 0.52 + lvFrac * 0.24,
        spin: 0,
        tintOverride: null,
      };
    }
    if (spec.primaryElement === 'W') {
      return {
        tex: 'spell_water',
        radius: Math.round(15 + lvFrac * 7),
        scale: 0.44 + lvFrac * 0.2,
        spin: 0,
        tintOverride: null,
      };
    }
    if (spec.primaryElement === 'E') {
      return {
        tex: 'spell_earth',
        radius: Math.round(18 + lvFrac * 7),
        scale: 0.48 + lvFrac * 0.2,
        spin: 5.5,
        tintOverride: null,
      };
    }
    return {
      tex: 'spell_wind',
      radius: Math.round(18 + lvFrac * 7),
      scale: 0.46 + lvFrac * 0.2,
      spin: 0,
      tintOverride: spec.authored ? null : spec.tint,
    };
  }

  private spawnProjectileShot(slot: OwnedSpellSlot, angle: number, dmgScale: number): void {
    const spec = slot.spec;
    const p = this.projPool.acquire();
    const vis = this.pickProjectileTexture(spec);
    const dmgMult = this.getSpellDamageMult();
    const effRange = this.getEffectiveRange(spec);
    const spd = Math.max(320, spec.speed || 500);

    p.ownerUid = slot.uid;
    p.spec = spec;
    p.isMortar = false;
    p.isSplitShard = false;
    p.isBoomerang = spec.boomerang || spec.archetype === 'boomerang';
    p.returning = false;
    p.apexLeft = 0;
    p.homingStrength = spec.homingStrength;
    p.trailTimer = 0.09;
    p.shatterDone = false;
    p.chainDone = false;
    p.x = this.playerX + Math.cos(angle) * 20;
    p.y = this.playerY + Math.sin(angle) * 20;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd;
    p.radius = vis.radius;
    p.damage = spec.damage * dmgScale * dmgMult;
    p.pierceLeft = p.isBoomerang ? 99 : spec.pierce;
    p.bouncesLeft = spec.bounces;
    p.aoeRadius = spec.aoeRadius;
    p.knockback = spec.knockback;
    p.burnDps = spec.burnDps * dmgMult;
    p.burnSec = spec.burnSec;
    p.slowFactor = spec.slowFactor;
    p.slowSec = spec.slowSec;
    p.lifeLeft = p.isBoomerang
      ? Math.max(0.55, (effRange / spd) * 0.85)
      : (effRange / Math.max(120, spd)) * 1.25;
    p.spinSpeed = vis.spin;
    p.baseScale = vis.scale;
    p.hitIds.clear();

    p.sprite
      .setTexture(vis.tex)
      .setPosition(p.x, p.y)
      .setRotation(vis.spin > 0 ? Math.random() * Math.PI * 2 : angle)
      .setScale(vis.scale)
      .setAlpha(this.settings.spellOpacity)
      .setVisible(true);

    if (vis.tintOverride !== null) p.sprite.setTint(vis.tintOverride);
    else p.sprite.clearTint();

    p.glow
      .setPosition(p.x, p.y)
      .setTint(spec.tint)
      .setScale(vis.scale * 1.25)
      .setAlpha(this.settings.spellOpacity * 0.34)
      .setVisible(true);
  }

  private spawnSplitShards(source: PlayerProjectile, excludeEnemyId: number): void {
    const baseAngle = Math.atan2(source.vy, source.vx);
    const speed = Math.max(360, Math.hypot(source.vx, source.vy) * 1.05);
    const offsets = [-0.42, 0.42];
    const vis = this.pickProjectileTexture(source.spec);

    for (let i = 0; i < offsets.length; i++) {
      const a = baseAngle + offsets[i];
      const shard = this.projPool.acquire();
      shard.ownerUid = source.ownerUid;
      shard.spec = source.spec;
      shard.isMortar = false;
      shard.isSplitShard = true;
      shard.isBoomerang = false;
      shard.returning = false;
      shard.apexLeft = 0;
      shard.homingStrength = 0;
      shard.trailTimer = 0;
      shard.shatterDone = true;
      shard.chainDone = true;
      shard.x = source.x;
      shard.y = source.y;
      shard.vx = Math.cos(a) * speed;
      shard.vy = Math.sin(a) * speed;
      shard.radius = Math.max(10, source.radius * 0.72);
      shard.damage = source.damage * 0.5;
      shard.pierceLeft = 0;
      shard.bouncesLeft = 0;
      shard.aoeRadius = 0;
      shard.knockback = source.knockback * 0.4;
      shard.burnDps = source.burnDps * 0.5;
      shard.burnSec = source.burnSec;
      shard.slowFactor = source.slowFactor;
      shard.slowSec = source.slowSec;
      shard.lifeLeft = 0.52;
      shard.spinSpeed = vis.spin;
      shard.baseScale = vis.scale * 0.72;
      shard.hitIds.clear();
      shard.hitIds.add(excludeEnemyId);

      shard.sprite
        .setTexture(vis.tex)
        .setPosition(shard.x, shard.y)
        .setRotation(a)
        .setScale(shard.baseScale)
        .setTint(0x38bdf8)
        .setAlpha(this.settings.spellOpacity * 0.9)
        .setVisible(true);

      shard.glow
        .setPosition(shard.x, shard.y)
        .setTint(0x38bdf8)
        .setScale(shard.baseScale * 1.15)
        .setAlpha(this.settings.spellOpacity * 0.3)
        .setVisible(true);
    }
  }

  private spawnMortarShot(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    dmgScale = 1
  ): void {
    const spec = slot.spec;
    const p = this.projPool.acquire();
    const dist = Math.max(90, Math.hypot(tx - this.playerX, ty - this.playerY));
    const flightTime = Phaser.Math.Clamp(dist / Math.max(260, spec.speed || 380), 0.36, 0.72);
    const dmgMult = this.getSpellDamageMult();

    p.ownerUid = slot.uid;
    p.spec = spec;
    p.isMortar = true;
    p.isSplitShard = true;
    p.isBoomerang = false;
    p.returning = false;
    p.apexLeft = 0;
    p.homingStrength = 0;
    p.trailTimer = 0;
    p.shatterDone = false;
    p.chainDone = false;
    p.startX = this.playerX;
    p.startY = this.playerY;
    p.targetX = tx;
    p.targetY = ty;
    p.flightTime = flightTime;
    p.flightElapsed = 0;
    p.x = this.playerX;
    p.y = this.playerY;
    p.vx = (tx - this.playerX) / flightTime;
    p.vy = (ty - this.playerY) / flightTime;
    p.radius = 20;
    p.damage = spec.damage * dmgScale * dmgMult;
    p.pierceLeft = 0;
    p.bouncesLeft = 0;
    p.aoeRadius = spec.aoeRadius;
    p.knockback = spec.knockback;
    p.burnDps = spec.burnDps * dmgMult;
    p.burnSec = spec.burnSec;
    p.slowFactor = spec.slowFactor;
    p.slowSec = spec.slowSec;
    p.lifeLeft = flightTime + 0.05;
    p.spinSpeed = 6;
    p.baseScale = 0.56 + Math.min(0.24, Math.max(0, spec.mass - 2) * 0.014);
    p.hitIds.clear();

    p.sprite
      .setTexture('spell_mortar')
      .setTint(spec.tint)
      .setPosition(p.x, p.y)
      .setScale(p.baseScale)
      .setAlpha(this.settings.spellOpacity)
      .setVisible(true);

    p.glow
      .setPosition(p.x, p.y)
      .setTint(spec.tint)
      .setScale(0.75)
      .setAlpha(this.settings.spellOpacity * 0.38)
      .setVisible(true);

    // Crisp arcane meteor target sigil painted on the arena floor
    const sigil = this.particlePool.acquire();
    sigil.x = tx;
    sigil.y = ty;
    sigil.vx = 0;
    sigil.vy = 0;
    sigil.life = 0;
    sigil.maxLife = flightTime;
    sigil.startScale = (spec.aoeRadius / 66) * 0.55;
    sigil.endScale = (spec.aoeRadius / 66) * 1.02;
    sigil.startAlpha = this.settings.spellOpacity * 0.58;
    sigil.sprite
      .setTexture('spell_meteor_sigil')
      .setTint(spec.tint)
      .setPosition(tx, ty)
      .setRotation(Math.random() * Math.PI)
      .setScale(sigil.startScale)
      .setAlpha(sigil.startAlpha)
      .setVisible(true);
  }

  private fireBeamSpell(slot: OwnedSpellSlot, angle: number, dmgScale = 1): void {
    const spec = slot.spec;
    const isSplit = spec.mutations.includes('split_beam');
    const isFiveFan = isSplit && spec.mass >= 16;
    const angles = isFiveFan
      ? [angle - 0.34, angle - 0.17, angle, angle + 0.17, angle + 0.34]
      : isSplit
        ? [angle - 0.22, angle, angle + 0.22]
        : [angle];

    const perBeamMult = angles.length >= 5 ? dmgScale * 0.64 : angles.length > 1 ? dmgScale * 0.74 : dmgScale;
    for (let i = 0; i < angles.length; i++) {
      this.fireSingleBeamRay(slot, angles[i], perBeamMult, i === Math.floor(angles.length / 2));
    }
    this.addShake(angles.length > 1 ? 3.0 : 2.2);
  }

  private fireSingleBeamRay(
    slot: OwnedSpellSlot,
    angle: number,
    dmgScale: number,
    spawnWake: boolean
  ): void {
    const spec = slot.spec;
    const range = this.getEffectiveRange(spec);
    const dmgMult = this.getSpellDamageMult() * dmgScale;
    const halfWidth = Math.max(24, spec.aoeRadius);
    const sx = this.playerX + Math.cos(angle) * 18;
    const sy = this.playerY + Math.sin(angle) * 18;
    const ex = sx + Math.cos(angle) * range;
    const ey = sy + Math.sin(angle) * range;

    const beam = this.beamPool.acquire();
    beam.life = 0;
    beam.maxLife = Math.max(0.24, spec.zoneDurationSec || 0.26);
    beam.sprite
      .setTexture('spell_beam')
      .setPosition(sx, sy)
      .setRotation(angle)
      .setDisplaySize(range, halfWidth * 1.9)
      .setTint(spec.tint)
      .setAlpha(this.settings.spellOpacity * 0.92)
      .setVisible(true);

    // Line-segment hit detection against active enemies
    const dx = ex - sx;
    const dy = ey - sy;
    const lenSq = dx * dx + dy * dy || 1;
    const enemies = this.enemyPool.items;
    let chained = false;
    let shattered = false;
    let novaPopped = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const t = Phaser.Math.Clamp(((e.x - sx) * dx + (e.y - sy) * dy) / lenSq, 0, 1);
      const px = sx + t * dx;
      const py = sy + t * dy;
      const ddx = e.x - px;
      const ddy = e.y - py;
      const hitR = halfWidth + e.radius;
      if (ddx * ddx + ddy * ddy <= hitR * hitR) {
        this.damageEnemy(e, spec.damage * dmgMult, slot.uid, dx, dy, spec.knockback, spec.tint);
        if (spec.burnDps > 0 && e.active) {
          e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
          e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
          e.burnOwnerUid = slot.uid;
        }
        if (spec.slowFactor > 0 && e.active) {
          e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
          e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
        }
        if (!chained && spec.chainCount > 0 && e.active) {
          chained = true;
          this.triggerChainLightning(slot, e, Math.min(5, spec.chainCount), spec.damage * dmgMult * 0.48);
        }
        if (!shattered && spec.shatterCount > 0 && e.active) {
          shattered = true;
          this.spawnRadialShatter(slot, e.x, e.y, Math.min(5, spec.shatterCount), spec.damage * dmgMult * 0.34, this.enemyIdMap.get(e) ?? -1);
        }
        if (!novaPopped && spec.mutations.includes('cinder_nova')) {
          novaPopped = true;
          this.triggerCinderNova(slot, e.x, e.y, Math.max(76, halfWidth * 2.2), spec.damage * dmgMult * 0.38, e);
        }
      }
    }

    // Wake ember explosions along the laser path (Flame Lance & trail_eruption)
    if (spawnWake && spec.trailErupt) {
      for (let step = 1; step <= 4; step++) {
        if (this.delayedEffects.length >= 48) break;
        const frac = step / 4.3;
        this.delayedEffects.push({
          kind: 'wake',
          delayLeft: 0.08 + step * 0.06,
          ownerUid: slot.uid,
          spec,
          x: sx + dx * frac,
          y: sy + dy * frac,
          radius: Math.max(54, halfWidth * 1.9),
          damage: spec.damage * dmgMult * 0.36,
          knockback: 80,
          dmgScale: 1,
        });
      }
    }
  }

  private spawnZoneSpell(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    isVortex: boolean,
    damageMult = 1
  ): void {
    const spec = slot.spec;
    const z = this.zonePool.acquire();
    const totalMult = damageMult * this.getSpellDamageMult();
    z.ownerUid = slot.uid;
    z.spec = spec;
    z.isVortex = isVortex;
    z.stormSpit = spec.stormSpit;
    z.spitAccum = 0.25;
    z.implodeOnEnd = spec.mutations.includes('gravity_implosion');
    z.x = tx;
    z.y = ty;
    z.vx = 0;
    z.vy = 0;
    z.radius = Math.max(68, spec.aoeRadius);
    z.damage = spec.damage * totalMult;
    z.knockback = spec.knockback;
    z.burnDps = spec.burnDps * totalMult;
    z.burnSec = spec.burnSec;
    z.slowFactor = spec.slowFactor;
    z.slowSec = spec.slowSec;
    z.pullForce = isVortex ? Math.max(120, spec.pullForce) : spec.pullForce;
    z.maxDuration = Math.max(2.2, spec.zoneDurationSec);
    z.durationLeft = z.maxDuration;
    z.tickInterval = Math.max(0.22, spec.zoneTickSec || 0.35);
    z.tickAccum = z.tickInterval; // Immediate first pulse on spawn!
    z.tint = spec.tint;

    const diameter = z.radius * 2;
    z.sprite
      .setTexture(isVortex ? 'zone_vortex' : 'zone_cloud')
      .setPosition(tx, ty)
      .setTint(spec.tint)
      .setDisplaySize(diameter, diameter)
      .setAlpha(this.settings.spellOpacity * 0.54)
      .setVisible(true);

    // Earth-infused zones erupt an immediate seismic aftershock ring on spawn
    if (spec.aftershock) {
      this.scheduleAftershock(slot, tx, ty, z.radius * 0.9, z.damage * 1.15, Math.max(180, spec.knockback));
    }
  }

  private triggerNovaSpell(
    slot: OwnedSpellSlot,
    tx: number,
    ty: number,
    dmgScale = 1
  ): void {
    const spec = slot.spec;
    const radius = Math.max(115, spec.aoeRadius);
    const scaleEnd = radius / 68;
    const dmgMult = this.getSpellDamageMult() * dmgScale;

    this.spawnRing(tx, ty, 0.2, scaleEnd, spec.tint, 0.42, this.settings.spellOpacity * 0.72);
    this.spawnRing(tx, ty, 0.12, scaleEnd * 0.72, 0xfff7e8, 0.3, this.settings.spellOpacity * 0.55);
    this.spawnBurst(tx, ty, spec.tint, 8);
    this.addShake(3.6);

    const targets = this.enemyGrid.queryRadius(tx, ty, radius, this.queryScratch);
    let firstEnemy: EnemyEntity | null = null;
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      if (!e.active) continue;
      if (!firstEnemy) firstEnemy = e;
      this.damageEnemy(e, spec.damage * dmgMult, slot.uid, e.x - tx, e.y - ty, spec.knockback, spec.tint);
      if (spec.burnDps > 0 && e.active) {
        e.burnDps = Math.max(e.burnDps, spec.burnDps * dmgMult);
        e.burnLeft = Math.max(e.burnLeft, spec.burnSec);
        e.burnOwnerUid = slot.uid;
      }
      if (spec.slowFactor > 0 && e.active) {
        e.slowFactor = Math.max(e.slowFactor, spec.slowFactor);
        e.slowLeft = Math.max(e.slowLeft, spec.slowSec);
      }
    }

    if (spec.shatterCount > 0) {
      this.spawnRadialShatter(slot, tx, ty, spec.shatterCount, spec.damage * dmgMult * 0.36, -1);
    }
    if (spec.aftershock) {
      this.scheduleAftershock(slot, tx, ty, radius, spec.damage * dmgMult * 0.55, spec.knockback * 0.7);
    }
    if (spec.chainCount > 0 && firstEnemy && firstEnemy.active) {
      this.triggerChainLightning(slot, firstEnemy, spec.chainCount, spec.damage * dmgMult * 0.45);
    }
  }

  private updatePlayerProjectiles(dt: number): void {
    const items = this.projPool.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;

      if (p.isMortar) {
        p.flightElapsed += dt;
        const t = Math.min(1, p.flightElapsed / p.flightTime);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.y = p.startY + (p.targetY - p.startY) * t;
        const arcLift = Math.sin(t * Math.PI) * 68;
        const arcScale = p.baseScale * (1 + Math.sin(t * Math.PI) * 0.45);
        p.sprite.setPosition(p.x, p.y - arcLift).setScale(arcScale);
        p.sprite.rotation += p.spinSpeed * dt;
        p.glow.setPosition(p.x, p.y - arcLift);

        if (t >= 1) {
          this.detonateMortar(p);
          this.releaseProjectile(p);
        }
        continue;
      }

      // Boomerang curve-out, hover-saw apex, and return-to-mage flight
      if (p.isBoomerang) {
        if (!p.returning) {
          p.lifeLeft -= dt;
          if (p.lifeLeft <= 0) {
            p.returning = true;
            p.apexLeft = 0.14;
            p.hitIds.clear(); // Resets hit list so returning scythe slices every enemy a SECOND time!
            this.spawnRing(p.x, p.y, 0.16, 0.65, p.spec.tint, 0.22, this.settings.spellOpacity * 0.45);
          } else {
            // Smoothly decelerate near apex
            const decel = p.lifeLeft < 0.22 ? 0.88 : 0.99;
            p.vx *= Math.pow(decel, dt * 30);
            p.vy *= Math.pow(decel, dt * 30);
          }
        } else if (p.apexLeft > 0) {
          p.apexLeft -= dt;
          p.vx *= 0.85;
          p.vy *= 0.85;
        } else {
          const dx = this.playerX - p.x;
          const dy = this.playerY - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 28) {
            this.releaseProjectile(p);
            continue;
          }
          const retSpd = Math.max(620, p.spec.speed * 1.18);
          p.vx = (dx / dist) * retSpd;
          p.vy = (dy / dist) * retSpd;
        }
      } else {
        p.lifeLeft -= dt;
        if (p.lifeLeft <= 0) {
          this.releaseProjectile(p);
          continue;
        }

        // Homing curve guidance toward nearby enemy
        if (p.homingStrength > 0 && !p.isSplitShard) {
          const seek = this.enemyGrid.findNearest(p.x, p.y, 260);
          if (seek) {
            const curAngle = Math.atan2(p.vy, p.vx);
            const targetAngle = Math.atan2(seek.y - p.y, seek.x - p.x);
            let diff = targetAngle - curAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = p.homingStrength * dt;
            const newAngle = curAngle + Phaser.Math.Clamp(diff, -maxTurn, maxTurn);
            const spd = Math.hypot(p.vx, p.vy);
            p.vx = Math.cos(newAngle) * spd;
            p.vy = Math.sin(newAngle) * spd;
            if (p.spinSpeed <= 0) p.sprite.setRotation(newAngle);
          }
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.sprite.setPosition(p.x, p.y);
      p.glow.setPosition(p.x, p.y);
      if (p.spinSpeed > 0) {
        p.sprite.rotation += p.spinSpeed * dt;
      }

      // Trail wake eruptions for Iron Spear & Fire-infused trail spells
      if (!p.isSplitShard && p.spec.trailErupt) {
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.13;
          if (this.delayedEffects.length < 48) {
            this.delayedEffects.push({
              kind: 'wake',
              delayLeft: 0.04,
              ownerUid: p.ownerUid,
              spec: p.spec,
              x: p.x,
              y: p.y,
              radius: Math.max(48, p.aoeRadius * 0.85),
              damage: p.damage * 0.34,
              knockback: 75,
              dmgScale: 1,
            });
          }
        }
      }

      const hits = this.enemyGrid.queryRadius(p.x, p.y, p.radius + 18, this.queryScratch);
      let consumed = false;

      for (let h = 0; h < hits.length; h++) {
        const enemy = hits[h];
        const eid = this.enemyIdMap.get(enemy) ?? 0;
        if (p.hitIds.has(eid)) continue;
        p.hitIds.add(eid);

        const tint = p.spec.tint;
        const slot = this.findActiveSlotByUid(p.ownerUid);
        this.damageEnemy(enemy, p.damage, p.ownerUid, p.vx, p.vy, p.knockback, tint);

        // Prism Split augment: fork 2 angled mini-shards on first enemy hit
        if (!p.isSplitShard && p.hitIds.size === 1 && this.ownedAugments.has('prism_split')) {
          this.spawnSplitShards(p, eid);
        }

        // Frost / Elemental Radial Shatter mutation on first hit
        if (!p.isSplitShard && !p.shatterDone && p.spec.shatterCount > 0 && slot) {
          p.shatterDone = true;
          this.spawnRadialShatter(slot, p.x, p.y, p.spec.shatterCount, p.damage * 0.42, eid);
        }

        // Crackling Chain Lightning mutation on hit
        if (!p.isSplitShard && !p.chainDone && p.spec.chainCount > 0 && slot && enemy.active) {
          p.chainDone = true;
          this.triggerChainLightning(slot, enemy, p.spec.chainCount, p.damage * 0.48);
        }

        // Pyre Cinder Nova AoE explosion on hit
        if (!p.isSplitShard && p.spec.mutations.includes('cinder_nova') && slot) {
          this.triggerCinderNova(slot, p.x, p.y, Math.max(58, p.aoeRadius), p.damage * 0.44, enemy);
        }

        // Delayed Seismic Aftershock on heavy/Earth-infused first hit
        if (!p.isSplitShard && p.spec.aftershock && p.hitIds.size === 1 && slot) {
          this.scheduleAftershock(slot, p.x, p.y, Math.max(66, p.aoeRadius), p.damage * 0.52, p.knockback);
        }

        if (p.burnDps > 0 && enemy.active) {
          enemy.burnDps = Math.max(enemy.burnDps, p.burnDps);
          enemy.burnLeft = Math.max(enemy.burnLeft, p.burnSec);
          enemy.burnOwnerUid = p.ownerUid;
        }
        if (p.slowFactor > 0 && enemy.active) {
          enemy.slowFactor = Math.max(enemy.slowFactor, p.slowFactor);
          enemy.slowLeft = Math.max(enemy.slowLeft, p.slowSec);
        }

        // Splash & bounce for Water-family bouncing orbs
        if (p.bouncesLeft > 0 || (p.spec.primaryElement === 'W' && p.spec.bounces > 0)) {
          this.spawnRing(
            p.x,
            p.y,
            0.2,
            Math.max(0.8, p.aoeRadius / 72),
            tint,
            0.3,
            0.35 * this.settings.spellOpacity
          );
          const splash = this.enemyGrid.queryRadius(p.x, p.y, p.aoeRadius, this.sepScratch);
          for (let s = 0; s < splash.length; s++) {
            const se = splash[s];
            if (se !== enemy && se.active) {
              this.damageEnemy(
                se,
                p.damage * 0.45,
                p.ownerUid,
                se.x - p.x,
                se.y - p.y,
                45,
                0x7dd3fc
              );
              if (p.slowFactor > 0 && se.active) {
                se.slowFactor = Math.max(se.slowFactor, p.slowFactor * 0.85);
                se.slowLeft = Math.max(se.slowLeft, p.slowSec * 0.8);
              }
            }
          }
          if (p.bouncesLeft > 0) {
            p.bouncesLeft--;
            const next = this.findBounceTarget(p.x, p.y, p.hitIds, 230);
            if (next) {
              const na = Math.atan2(next.y - p.y, next.x - p.x);
              const spd = Math.hypot(p.vx, p.vy);
              p.vx = Math.cos(na) * spd;
              p.vy = Math.sin(na) * spd;
              p.lifeLeft = Math.max(p.lifeLeft, 0.55);
              continue;
            }
          }
          consumed = true;
          break;
        }

        // Heavy shock ring for Earth / Boulder / Blaze / Iron Spear
        if (p.knockback >= 200 || p.spec.archetype === 'burst' || p.spec.archetype === 'spear') {
          this.spawnRing(
            p.x,
            p.y,
            0.18,
            Math.max(0.75, p.aoeRadius / 68),
            tint,
            0.24,
            0.38 * this.settings.spellOpacity
          );
          if (p.spec.archetype === 'spear') {
            this.addShake(2.6);
          } else if (p.knockback >= 240) {
            this.addShake(2.2);
          }
        }

        this.spawnBurst(p.x, p.y, tint, 3);

        if (p.pierceLeft > 0) {
          p.pierceLeft--;
        } else if (!p.isBoomerang) {
          consumed = true;
          break;
        }
      }

      if (consumed) {
        this.releaseProjectile(p);
      }
    }
  }

  private detonateMortar(p: PlayerProjectile): void {
    const slot = this.findActiveSlotByUid(p.ownerUid);
    const radius = Math.max(84, p.aoeRadius);

    this.spawnRing(p.x, p.y, 0.22, radius / 66, p.spec.tint, 0.36, 0.62 * this.settings.spellOpacity);
    this.spawnBurst(p.x, p.y, p.spec.tint, 8);
    this.addShake(3.2);

    const hits = this.enemyGrid.queryRadius(p.x, p.y, radius, this.queryScratch);
    let firstEnemy: EnemyEntity | null = null;
    for (let i = 0; i < hits.length; i++) {
      const e = hits[i];
      if (!e.active) continue;
      if (!firstEnemy) firstEnemy = e;
      this.damageEnemy(e, p.damage, p.ownerUid, e.x - p.x, e.y - p.y, p.knockback, p.spec.tint);
      if (p.burnDps > 0 && e.active) {
        e.burnDps = Math.max(e.burnDps, p.burnDps);
        e.burnLeft = Math.max(e.burnLeft, p.burnSec);
        e.burnOwnerUid = p.ownerUid;
      }
      if (p.slowFactor > 0 && e.active) {
        e.slowFactor = Math.max(e.slowFactor, p.slowFactor);
        e.slowLeft = Math.max(e.slowLeft, p.slowSec);
      }
    }

    if (slot) {
      this.spawnZoneSpell(slot, p.x, p.y, false, 0.32);
      if (p.spec.shatterCount > 0) {
        this.spawnRadialShatter(slot, p.x, p.y, p.spec.shatterCount, p.damage * 0.36, -1);
      }
      if (p.spec.chainCount > 0 && firstEnemy && firstEnemy.active) {
        this.triggerChainLightning(slot, firstEnemy, Math.min(3, p.spec.chainCount), p.damage * 0.42);
      }
      if (p.spec.aftershock) {
        this.scheduleAftershock(slot, p.x, p.y, radius, p.damage * 0.48, p.knockback * 0.7);
      }
    }
  }

  private updateSpellZones(dt: number): void {
    const items = this.zonePool.items;
    for (let i = 0; i < items.length; i++) {
      const z = items[i];
      if (!z.active) continue;

      z.durationLeft -= dt;
      if (z.durationLeft <= 0) {
        // Gravity / Glacial Implosion detonation when storm expires!
        if (z.implodeOnEnd) {
          this.spawnRing(z.x, z.y, 0.16, (z.radius * 1.25) / 68, z.tint, 0.38, this.settings.spellOpacity * 0.68);
          this.spawnBurst(z.x, z.y, z.tint, 8);
          const boom = this.enemyGrid.queryRadius(z.x, z.y, z.radius * 1.2, this.queryScratch);
          for (let b = 0; b < boom.length; b++) {
            const e = boom[b];
            if (!e.active) continue;
            this.damageEnemy(e, z.damage * 2.1, z.ownerUid, e.x - z.x, e.y - z.y, 240, z.tint);
          }
          const slot = this.findActiveSlotByUid(z.ownerUid);
          if (slot && z.spec.shatterCount > 0) {
            this.spawnRadialShatter(slot, z.x, z.y, Math.min(5, z.spec.shatterCount), z.damage * 0.9, -1);
          }
        }
        z.active = false;
        z.sprite.setVisible(false);
        continue;
      }

      // Spin vortices and gently hunt nearest nearby foe
      if (z.isVortex) {
        z.sprite.rotation += dt * 4.8;
        const driftTarget = this.enemyGrid.findNearest(z.x, z.y, 260);
        if (driftTarget) {
          const dx = driftTarget.x - z.x;
          const dy = driftTarget.y - z.y;
          const d = Math.hypot(dx, dy) || 1;
          z.x += (dx / d) * 64 * dt;
          z.y += (dy / d) * 64 * dt;
          z.sprite.setPosition(z.x, z.y);
        }
      } else {
        z.sprite.rotation += dt * 0.55;
      }

      // Storm-Spitter (Firenado / Geyser / Glacial Spire): periodically flings spiraling bolts outward!
      if (z.stormSpit) {
        z.spitAccum -= dt;
        if (z.spitAccum <= 0) {
          z.spitAccum = 0.48;
          const slot = this.findActiveSlotByUid(z.ownerUid);
          if (slot) {
            const bolts = z.spec.mass >= 12 ? 3 : 2;
            const baseA = z.sprite.rotation * 2;
            for (let b = 0; b < bolts; b++) {
              const a = baseA + (b * Math.PI * 2) / bolts;
              const p = this.projPool.acquire();
              p.ownerUid = z.ownerUid;
              p.spec = z.spec;
              p.isMortar = false;
              p.isSplitShard = true;
              p.isBoomerang = false;
              p.returning = false;
              p.apexLeft = 0;
              p.homingStrength = 0;
              p.trailTimer = 0;
              p.shatterDone = true;
              p.chainDone = true;
              p.x = z.x;
              p.y = z.y;
              p.vx = Math.cos(a) * 430;
              p.vy = Math.sin(a) * 430;
              p.radius = 12;
              p.damage = z.damage * 0.85;
              p.pierceLeft = 1;
              p.bouncesLeft = 0;
              p.aoeRadius = 0;
              p.knockback = 50;
              p.burnDps = z.burnDps;
              p.burnSec = z.burnSec;
              p.slowFactor = z.slowFactor;
              p.slowSec = z.slowSec;
              p.lifeLeft = 0.52;
              p.spinSpeed = 0;
              p.baseScale = 0.42;
              p.hitIds.clear();

              const tex =
                z.spec.primaryElement === 'F'
                  ? 'spell_fire'
                  : z.spec.primaryElement === 'W'
                    ? 'spell_ice'
                    : z.spec.primaryElement === 'E'
                      ? 'spell_earth'
                      : 'spell_wind';
              p.sprite
                .setTexture(tex)
                .setPosition(z.x, z.y)
                .setRotation(a)
                .setScale(0.42)
                .setTint(z.tint)
                .setAlpha(this.settings.spellOpacity * 0.88)
                .setVisible(true);
              p.glow
                .setPosition(z.x, z.y)
                .setTint(z.tint)
                .setScale(0.54)
                .setAlpha(this.settings.spellOpacity * 0.28)
                .setVisible(true);
            }
          }
        }
      }

      // Smooth fade-out in final 0.5s
      const fade = z.durationLeft < 0.5 ? z.durationLeft / 0.5 : 1;
      z.sprite.setAlpha(this.settings.spellOpacity * 0.54 * fade);

      // Continuous inward pull for vortices & mire quicksand
      if (z.pullForce > 0) {
        const pulled = this.enemyGrid.queryRadius(z.x, z.y, z.radius * 1.15, this.sepScratch);
        for (let p = 0; p < pulled.length; p++) {
          const e = pulled[p];
          const dx = z.x - e.x;
          const dy = z.y - e.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 14) {
            e.x += (dx / d) * z.pullForce * dt;
            e.y += (dy / d) * z.pullForce * dt;
          }
        }
      }

      // Periodic AoE damage + slow + burn + chain tick
      z.tickAccum += dt;
      if (z.tickAccum >= z.tickInterval) {
        z.tickAccum -= z.tickInterval;
        const targets = this.enemyGrid.queryRadius(z.x, z.y, z.radius, this.queryScratch);
        let firstEnemy: EnemyEntity | null = null;
        for (let t = 0; t < targets.length; t++) {
          const e = targets[t];
          if (!e.active) continue;
          if (!firstEnemy) firstEnemy = e;
          this.damageEnemy(
            e,
            z.damage,
            z.ownerUid,
            z.isVortex ? z.x - e.x : e.x - z.x,
            z.isVortex ? z.y - e.y : e.y - z.y,
            z.knockback,
            z.tint
          );
          if (z.burnDps > 0 && e.active) {
            e.burnDps = Math.max(e.burnDps, z.burnDps);
            e.burnLeft = Math.max(e.burnLeft, z.burnSec);
            e.burnOwnerUid = z.ownerUid;
          }
          if (z.slowFactor > 0 && e.active) {
            e.slowFactor = Math.max(e.slowFactor, z.slowFactor);
            e.slowLeft = Math.max(e.slowLeft, z.slowSec);
          }
        }
        if (firstEnemy && firstEnemy.active && z.spec.chainCount > 0) {
          const slot = this.findActiveSlotByUid(z.ownerUid);
          if (slot) {
            this.triggerChainLightning(slot, firstEnemy, Math.min(3, z.spec.chainCount), z.damage * 0.72);
          }
        }
      }
    }
  }

  private updateSpellBeams(dt: number): void {
    const items = this.beamPool.items;
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      if (!b.active) continue;
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.sprite.setVisible(false);
        continue;
      }
      const t = b.life / b.maxLife;
      b.sprite.setAlpha(this.settings.spellOpacity * 0.94 * (1 - t));
      b.sprite.scaleY = Math.max(0.15, b.sprite.scaleY * (1 - dt * 2.8));
    }
  }

  private findBounceTarget(
    x: number,
    y: number,
    excludeIds: Set<number>,
    range: number
  ): EnemyEntity | null {
    const cands = this.enemyGrid.queryRadius(x, y, range, this.sepScratch);
    let best: EnemyEntity | null = null;
    let bestDistSq = range * range;
    for (let i = 0; i < cands.length; i++) {
      const e = cands[i];
      const eid = this.enemyIdMap.get(e) ?? 0;
      if (excludeIds.has(eid)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private releaseProjectile(p: PlayerProjectile): void {
    p.active = false;
    p.sprite.setVisible(false);
    p.glow.setVisible(false);
    p.hitIds.clear();
  }

  private findActiveSlotByUid(uid: number): OwnedSpellSlot | null {
    for (let i = 0; i < MAX_ACTIVE_SLOTS; i++) {
      const s = this.activeSlots[i];
      if (s && s.uid === uid) return s;
    }
    return null;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    rawDmg: number,
    ownerUid: number,
    dirX: number,
    dirY: number,
    knockback: number,
    sparkColor: number,
    isReaction = false
  ): void {
    if (!enemy.active) return;

    const slot = this.findActiveSlotByUid(ownerUid);
    let dmg = Math.max(1, Math.round(rawDmg));
    let displayColor = sparkColor;

    // Elemental Reactions: reward combining Burn, Chill, Earth Quakes, and Wind Lightning!
    if (!isReaction && slot && enemy.reactionCd <= 0) {
      const spec = slot.spec;
      const hasFire = spec.counts.F > 0;
      const hasWater = spec.counts.W > 0;
      const hasEarth = spec.counts.E > 0;
      const hasWind = spec.counts.Wi > 0;

      if ((hasWater && enemy.burnLeft > 0) || (hasFire && enemy.slowLeft > 0)) {
        // VAPORIZE: +48% thermal shock burst + scalding steam ring
        enemy.reactionCd = 0.58;
        dmg = Math.round(dmg * 1.48);
        displayColor = 0xfef08a;
        this.spawnRing(enemy.x, enemy.y, 0.14, 1.15, 0xfb923c, 0.24, this.settings.spellOpacity * 0.65);
        this.spawnBurst(enemy.x, enemy.y, 0xbae6fd, 5);
      } else if (hasEarth && enemy.slowLeft > 0) {
        // SHATTER: +58% bonus burst + 3 radial crystal splinters!
        enemy.reactionCd = 0.6;
        dmg = Math.round(dmg * 1.58);
        displayColor = 0xe0f2fe;
        this.spawnRing(enemy.x, enemy.y, 0.14, 1.05, 0x7dd3fc, 0.22, this.settings.spellOpacity * 0.68);
        const eid = this.enemyIdMap.get(enemy) ?? -1;
        this.spawnRadialShatter(slot, enemy.x, enemy.y, 3, dmg * 0.4, eid);
      } else if (hasWind && enemy.burnLeft > 0) {
        // OVERLOAD: explosive fire-lightning blast + knockback to nearby foes
        enemy.reactionCd = 0.62;
        dmg = Math.round(dmg * 1.38);
        displayColor = 0xff7b3b;
        const blastR = 102;
        this.spawnRing(enemy.x, enemy.y, 0.16, blastR / 66, 0xff4d6d, 0.28, this.settings.spellOpacity * 0.68);
        this.spawnBurst(enemy.x, enemy.y, 0xc084fc, 6);
        const victims = this.enemyGrid.queryRadius(enemy.x, enemy.y, blastR, this.sepScratch);
        for (let vIdx = 0; vIdx < victims.length; vIdx++) {
          const v = victims[vIdx];
          if (!v.active || v === enemy) continue;
          this.damageEnemy(v, dmg * 0.45, ownerUid, v.x - enemy.x, v.y - enemy.y, 160, 0xff7b3b, true);
        }
      } else if (hasWind && enemy.slowLeft > 0) {
        // SUPERCONDUCT: extra frost-lightning arc jumping to up to 2 nearby chilled foes
        enemy.reactionCd = 0.58;
        dmg = Math.round(dmg * 1.32);
        displayColor = 0x5eead4;
        const nearby = this.enemyGrid.queryRadius(enemy.x, enemy.y, 195, this.sepScratch);
        let arcs = 0;
        for (let nIdx = 0; nIdx < nearby.length && arcs < 2; nIdx++) {
          const n = nearby[nIdx];
          if (!n.active || n === enemy) continue;
          arcs++;
          this.spawnLightningSegment(enemy.x, enemy.y, n.x, n.y, 0x5eead4, 24);
          this.damageEnemy(n, dmg * 0.48, ownerUid, n.x - enemy.x, n.y - enemy.y, 50, 0x5eead4, true);
        }
      }
    }

    const effectiveDmg = Math.min(enemy.hp, dmg);
    enemy.hp -= dmg;

    if (slot) slot.totalDamage += effectiveDmg;

    enemy.flashLeft = 0.095;
    enemy.sprite.setTintFill(0xffffff);

    if (knockback > 0) {
      const kbResist =
        enemy.archetype === 'boss' ? 0.05 : enemy.archetype === 'elite' ? 0.32 : 1;
      const dLen = Math.hypot(dirX, dirY) || 1;
      enemy.kbX += (dirX / dLen) * knockback * kbResist;
      enemy.kbY += (dirY / dLen) * knockback * kbResist;
    }

    if (this.settings.damageNumbers) {
      this.spawnDamagePop(enemy.x, enemy.y - 18, dmg, displayColor);
    }

    if (enemy.hp <= 0) {
      if (slot) slot.totalKills++;
      this.killEnemy(enemy, displayColor, ownerUid);
    }
  }

  private killEnemy(enemy: EnemyEntity, color: number, killerUid = -1): void {
    const hadStatus = enemy.burnLeft > 0 || enemy.slowLeft > 0;
    const ex = enemy.x;
    const ey = enemy.y;
    const arch = enemy.archetype;

    enemy.active = false;
    this.activeEnemyCount = Math.max(0, this.activeEnemyCount - 1);
    enemy.sprite.setVisible(false).clearTint();
    enemy.shadow.setVisible(false);
    enemy.telegraphGlow.setVisible(false);
    enemy.telegraphLine.setVisible(false);

    this.kills++;
    this.spawnBurst(ex, ey, color, arch === 'boss' ? 24 : arch === 'elite' ? 12 : 5);
    this.spawnXpGem(ex, ey, enemy.xpValue);

    // Volatile Catalyst augment: burning or slowed foes detonate on death
    if (hadStatus && this.ownedAugments.has('volatile_catalyst')) {
      const blastR = 95;
      const blastDmg = (24 + this.wave * 6) * this.getSpellDamageMult();
      this.spawnRing(ex, ey, 0.2, blastR / 66, 0xff6b35, 0.32, 0.55);
      const victims = this.enemyGrid.queryRadius(ex, ey, blastR, this.sepScratch);
      for (let i = 0; i < victims.length; i++) {
        const v = victims[i];
        if (!v.active) continue;
        this.damageEnemy(v, blastDmg, killerUid, v.x - ex, v.y - ey, 90, 0xff6b35);
      }
    }

    if (arch === 'boss') {
      this.bossEntity = null;
      this.bossDefeated = true;
      this.bossSecondSpiralDelay = 0;

      // Clear all enemy bullets across the entire arena on boss defeat
      this.clearEnemyBulletsInRadius(this.playerX, this.playerY, 4000);

      // Magnetize all gems & burst celebration rings
      const gems = this.gemPool.items;
      for (let i = 0; i < gems.length; i++) {
        if (gems[i].active) gems[i].magnetized = true;
      }
      this.spawnRing(ex, ey, 0.35, 6.2, 0xf4c258, 0.72, 0.85);
      this.spawnRing(ex, ey, 0.2, 4.4, 0x2dd4bf, 0.58, 0.78);
      this.hitstopLeft = 0.08;
      this.addShake(8);

      this.phase = 'VICTORY';
      this.emitSnapshot();
      return;
    }

    if (arch === 'elite') {
      // Rich XP drop + Map-wide XP magnet pulse!
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random() * 0.4;
        this.spawnXpGem(ex + Math.cos(a) * 32, ey + Math.sin(a) * 32, 20, true);
      }
      const gems = this.gemPool.items;
      for (let i = 0; i < gems.length; i++) {
        if (gems[i].active) gems[i].magnetized = true;
      }
      this.spawnRing(ex, ey, 0.3, 5.2, 0x2dd4bf, 0.62, 0.72);
      this.spawnRing(ex, ey, 0.2, 3.4, 0xf4c258, 0.48, 0.7);
      this.hitstopLeft = Math.max(this.hitstopLeft, 0.055);
      this.addShake(5.6);
    } else if (arch === 'shooter' || arch === 'charger') {
      this.hitstopLeft = Math.max(this.hitstopLeft, 0.025);
      this.addShake(3.2);
    } else {
      this.hitstopLeft = Math.max(this.hitstopLeft, 0.012);
      this.addShake(1.2);
    }
  }

  private updateEnemies(dt: number): void {
    const kbDecay = Math.pow(0.002, dt);
    const items = this.enemyPool.items;

    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e.active) continue;

      const prevToggle = Math.floor(e.animPhase * 0.65) & 1;
      e.animPhase += dt * 6;
      const nextToggle = Math.floor(e.animPhase * 0.65) & 1;
      if (nextToggle !== prevToggle) {
        const baseKey =
          e.archetype === 'boss'
            ? 'enemy_boss'
            : e.archetype === 'elite'
              ? 'enemy_elite'
              : e.archetype === 'charger'
                ? 'enemy_charger'
                : e.archetype === 'shooter'
                  ? 'enemy_shooter'
                  : 'enemy_swarm';
        e.sprite.setTexture(nextToggle === 1 ? `${baseKey}_b` : baseKey);
      }

      if (e.reactionCd > 0) {
        e.reactionCd = Math.max(0, e.reactionCd - dt);
      }

      if (e.burnLeft > 0) {
        e.burnLeft -= dt;
        e.burnTickAccum += dt;
        if (e.burnTickAccum >= 0.45) {
          e.burnTickAccum -= 0.45;
          this.damageEnemy(e, e.burnDps * 0.45, e.burnOwnerUid, 0, 0, 0, 0xff6b35, true);
          if (!e.active) continue;
        }
      }

      if (e.flashLeft > 0) {
        e.flashLeft -= dt;
        if (e.flashLeft <= 0) {
          e.sprite.clearTint();
          if (e.slowLeft > 0) e.sprite.setTint(0x7dd3fc);
        }
      }

      let speedMult = 1;
      if (e.slowLeft > 0) {
        e.slowLeft -= dt;
        speedMult = Math.max(0.28, 1 - e.slowFactor);
        if (e.flashLeft <= 0) e.sprite.setTint(0x93c5fd);
      } else if (e.flashLeft <= 0) {
        e.sprite.clearTint();
      }

      const toPx = this.playerX - e.x;
      const toPy = this.playerY - e.y;
      const dist = Math.hypot(toPx, toPy) || 1;
      const nx = toPx / dist;
      const ny = toPy / dist;

      let targetVx = nx * e.speed * speedMult;
      let targetVy = ny * e.speed * speedMult;
      let skipSeparation = false;

      if (e.archetype === 'shooter') {
        if (dist < 230) {
          targetVx = -nx * e.speed * 0.65 * speedMult;
          targetVy = -ny * e.speed * 0.65 * speedMult;
        } else if (dist < 350) {
          targetVx = -ny * e.speed * 0.55 * speedMult;
          targetVy = nx * e.speed * 0.55 * speedMult;
        }

        if (e.telegraphLeft > 0) {
          e.telegraphLeft -= dt;
          e.telegraphGlow.setVisible(true).setPosition(e.x, e.y);
          const pulse = 0.55 + (1 - Math.max(0, e.telegraphLeft) / 0.55) * 0.55;
          e.telegraphGlow.setScale(pulse).setAlpha(0.75);
          targetVx *= 0.25;
          targetVy *= 0.25;
          if (e.telegraphLeft <= 0) {
            e.telegraphGlow.setVisible(false);
            this.fireEnemyBullet(e.x, e.y, nx, ny, 14);
            e.shootCd = Math.max(1.45, 2.5 - this.elapsedSec * 0.003);
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && dist < 560) {
            e.telegraphLeft = 0.55;
          }
        }
      } else if (e.archetype === 'charger') {
        if (e.chargeState === 'chase') {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0 && dist < 345 && dist > 52) {
            e.chargeState = 'telegraph';
            e.chargeTimer = 0.75;
            e.dashAngle = Math.atan2(toPy, toPx);
            e.dashVx = Math.cos(e.dashAngle) * 460;
            e.dashVy = Math.sin(e.dashAngle) * 460;
          }
        } else if (e.chargeState === 'telegraph') {
          e.chargeTimer -= dt;
          targetVx *= 0.08;
          targetVy *= 0.08;
          const progress = 1 - Math.max(0, e.chargeTimer) / 0.75;
          e.telegraphLine
            .setVisible(true)
            .setPosition(e.x, e.y)
            .setRotation(e.dashAngle)
            .setDisplaySize(340, 12 + progress * 8)
            .setAlpha(0.45 + 0.5 * Math.abs(Math.sin(progress * Math.PI * 3.5)));
          if (e.chargeTimer <= 0) {
            e.telegraphLine.setVisible(false);
            e.chargeState = 'dash';
            e.chargeTimer = 0.6;
            this.spawnBurst(e.x, e.y, 0xff2e5c, 4);
          }
        } else if (e.chargeState === 'dash') {
          e.chargeTimer -= dt;
          const dashSlow = Math.max(0.55, speedMult);
          targetVx = e.dashVx * dashSlow;
          targetVy = e.dashVy * dashSlow;
          skipSeparation = true;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'recover';
            e.chargeTimer = 0.58;
          }
        } else {
          // Recover stun window after dash
          e.chargeTimer -= dt;
          targetVx *= 0.12;
          targetVy *= 0.12;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'chase';
            e.chargeTimer = 1.35 + Math.random() * 0.5;
          }
        }
      } else if (e.archetype === 'elite') {
        if (e.telegraphLeft > 0) {
          e.telegraphLeft -= dt;
          e.telegraphGlow.setVisible(true).setPosition(e.x, e.y);
          const pulse = 0.75 + (1 - Math.max(0, e.telegraphLeft) / 0.6) * 0.65;
          e.telegraphGlow.setScale(pulse).setAlpha(0.8);
          targetVx *= 0.45;
          targetVy *= 0.45;
          if (e.telegraphLeft <= 0) {
            e.telegraphGlow.setVisible(false);
            const baseA = Math.atan2(ny, nx);
            if (e.affix === 'volley') {
              const fan = [-0.26, 0, 0.26];
              for (let f = 0; f < fan.length; f++) {
                this.fireEnemyBullet(
                  e.x,
                  e.y,
                  Math.cos(baseA + fan[f]),
                  Math.sin(baseA + fan[f]),
                  15
                );
              }
            } else {
              this.fireEnemyBullet(e.x, e.y, nx, ny, 16);
            }
            e.shootCd = e.affix === 'volley' ? 2.4 : 2.1;
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && dist < 580) {
            e.telegraphLeft = 0.6;
          }
        }
      } else if (e.archetype === 'boss') {
        const isPhase2 = e.hp <= e.maxHp * 0.5;
        if (isPhase2 && !this.bossPhase2Triggered) {
          this.bossPhase2Triggered = true;
          this.spawnRing(e.x, e.y, 0.3, 4.2, 0xff2e5c, 0.55, 0.78);
          this.spawnRing(e.x, e.y, 0.2, 3.0, 0xf4c258, 0.45, 0.75);
          this.addShake(6.5);
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            this.fireEnemyBullet(e.x, e.y, Math.cos(a), Math.sin(a), 18, 240);
          }
          this.emitSnapshot();
        }

        // Phase 2 staggered second Ash Spiral ring
        if (this.bossSecondSpiralDelay > 0) {
          this.bossSecondSpiralDelay -= dt;
          if (this.bossSecondSpiralDelay <= 0) {
            const count = 14;
            for (let k = 0; k < count; k++) {
              const a = this.bossSpiralOffset + ((k + 0.5) / count) * Math.PI * 2;
              this.fireEnemyBullet(e.x, e.y, Math.cos(a), Math.sin(a), 18, 268);
            }
          }
        }

        // Boss dash state machine (Phase 2 Shatter Charge)
        if (e.chargeState === 'telegraph') {
          e.chargeTimer -= dt;
          targetVx *= 0.06;
          targetVy *= 0.06;
          const progress = 1 - Math.max(0, e.chargeTimer) / 0.85;
          e.telegraphLine
            .setVisible(true)
            .setPosition(e.x, e.y)
            .setRotation(e.dashAngle)
            .setDisplaySize(420, 18 + progress * 10)
            .setAlpha(0.5 + 0.5 * Math.abs(Math.sin(progress * Math.PI * 4)));
          if (e.chargeTimer <= 0) {
            e.telegraphLine.setVisible(false);
            e.chargeState = 'dash';
            e.chargeTimer = 0.55;
            this.spawnBurst(e.x, e.y, 0xf4c258, 8);
          }
        } else if (e.chargeState === 'dash') {
          e.chargeTimer -= dt;
          targetVx = e.dashVx;
          targetVy = e.dashVy;
          skipSeparation = true;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'recover';
            e.chargeTimer = 0.78;
          }
        } else if (e.chargeState === 'recover') {
          e.chargeTimer -= dt;
          targetVx *= 0.1;
          targetVy *= 0.1;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'chase';
            e.shootCd = 1.25;
          }
        } else {
          // Comfortable mid-range hover & strafe
          if (dist < 210) {
            targetVx = -nx * e.speed * 0.6 * speedMult;
            targetVy = -ny * e.speed * 0.6 * speedMult;
          } else if (dist < 330) {
            targetVx = -ny * e.speed * 0.7 * speedMult;
            targetVy = nx * e.speed * 0.7 * speedMult;
          }

          if (e.telegraphLeft > 0) {
            e.telegraphLeft -= dt;
            e.telegraphGlow.setVisible(true).setPosition(e.x, e.y);
            const pulse = 1.0 + (1 - Math.max(0, e.telegraphLeft) / 0.75) * 0.9;
            e.telegraphGlow.setScale(pulse).setAlpha(0.85);
            targetVx *= 0.25;
            targetVy *= 0.25;
            if (e.telegraphLeft <= 0) {
              e.telegraphGlow.setVisible(false);
              const pattern = this.bossPatternIndex % 3;
              this.bossPatternIndex++;
              const baseA = Math.atan2(ny, nx);

              if (pattern === 0) {
                // Ash Ring (P1: 12) / Twin Ash Spiral (P2: 14 + staggered 14)
                const count = isPhase2 ? 14 : 12;
                const spd = isPhase2 ? 275 : 248;
                this.bossSpiralOffset = baseA;
                for (let k = 0; k < count; k++) {
                  const a = baseA + (k / count) * Math.PI * 2;
                  this.fireEnemyBullet(e.x, e.y, Math.cos(a), Math.sin(a), 18, spd);
                }
                if (isPhase2) {
                  this.bossSecondSpiralDelay = 0.44;
                }
                e.shootCd = isPhase2 ? 2.0 : 2.35;
              } else if (pattern === 1) {
                // Aimed Glass Volley Fan (P1: 5, P2: 7)
                const count = isPhase2 ? 7 : 5;
                const spread = isPhase2 ? 1.05 : 0.82;
                const spd = isPhase2 ? 335 : 300;
                for (let k = 0; k < count; k++) {
                  const frac = k / (count - 1) - 0.5;
                  const a = baseA + frac * spread;
                  this.fireEnemyBullet(e.x, e.y, Math.cos(a), Math.sin(a), 17, spd);
                }
                e.shootCd = isPhase2 ? 1.85 : 2.2;
              } else if (isPhase2) {
                // Phase 2 Shatter Charge
                e.chargeState = 'telegraph';
                e.chargeTimer = 0.85;
                e.dashAngle = baseA;
                e.dashVx = Math.cos(baseA) * 410;
                e.dashVy = Math.sin(baseA) * 410;
              } else {
                // Phase 1 Glass Cross Burst (8-way alternating)
                for (let k = 0; k < 8; k++) {
                  const a = (k / 8) * Math.PI * 2 + (this.bossPatternIndex % 2) * (Math.PI / 8);
                  this.fireEnemyBullet(e.x, e.y, Math.cos(a), Math.sin(a), 17, 265);
                }
                e.shootCd = 2.1;
              }
            }
          } else {
            e.shootCd -= dt;
            if (e.shootCd <= 0) {
              e.telegraphLeft = 0.75;
            }
          }
        }
      }

      let sepX = 0;
      let sepY = 0;
      if (!skipSeparation) {
        const neighbors = this.enemyGrid.queryRadius(e.x, e.y, e.radius * 2.1, this.sepScratch);
        for (let n = 0; n < neighbors.length; n++) {
          const other = neighbors[n];
          if (other === e) continue;
          const dx = e.x - other.x;
          const dy = e.y - other.y;
          const dSq = dx * dx + dy * dy;
          const minD = e.radius + other.radius;
          if (dSq > 0.001 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            const push = (minD - d) * 2.8;
            sepX += (dx / d) * push;
            sepY += (dy / d) * push;
          }
        }
      }

      e.kbX *= kbDecay;
      e.kbY *= kbDecay;

      e.x += (targetVx + sepX + e.kbX) * dt;
      e.y += (targetVy + sepY + e.kbY) * dt;
      if (e.x < 68) e.x = 68;
      else if (e.x > WORLD_W - 68) e.x = WORLD_W - 68;
      if (e.y < 68) e.y = 68;
      else if (e.y > WORLD_H - 68) e.y = WORLD_H - 68;

      const bob = Math.sin(e.animPhase) * (e.archetype === 'boss' ? 4.5 : e.archetype === 'elite' ? 3.2 : 2.5);
      e.sprite.setPosition(e.x, e.y + bob);
      e.sprite.setFlipX(toPx < 0);
      e.shadow.setPosition(
        e.x,
        e.y + (e.archetype === 'boss' ? 44 : e.archetype === 'elite' ? 28 : 20)
      );

      const hitDist = e.radius + PLAYER_HITBOX_RADIUS;
      const cdx = this.playerX - e.x;
      const cdy = this.playerY - e.y;
      if (cdx * cdx + cdy * cdy <= hitDist * hitDist) {
        const cause =
          e.archetype === 'swarm'
            ? 'Swarm Wisp contact'
            : e.archetype === 'shooter'
              ? 'Arcane Eye contact'
              : e.archetype === 'charger'
                ? 'Horned Charger gore'
                : e.archetype === 'boss'
                  ? BOSS_NAME
                  : 'Crowned Elite crush';
        this.damagePlayer(e.contactDamage, cause);
      }
    }
  }

  private fireEnemyBullet(
    x: number,
    y: number,
    nx: number,
    ny: number,
    damage = 14,
    speedOverride?: number
  ): void {
    const b = this.enemyBulletPool.acquire();
    // Bullet speed strictly driven by capped Wave Director (<= 360 px/s)
    const speed = Math.min(
      360,
      speedOverride ?? getWaveSpecForTime(this.elapsedSec).bulletSpeed
    );
    b.x = x;
    b.y = y;
    b.vx = nx * speed;
    b.vy = ny * speed;
    b.radius = 7;
    b.damage = damage;
    b.lifeLeft = 4.6;
    b.sprite
      .setTexture(this.settings.highContrastHitbox ? 'bullet_enemy_hc' : 'bullet_enemy')
      .setPosition(x, y)
      .setScale(0.46)
      .setVisible(true);
  }

  private updateEnemyBullets(dt: number): void {
    const items = this.enemyBulletPool.items;
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      if (!b.active) continue;

      b.lifeLeft -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.lifeLeft <= 0 || b.x < 30 || b.x > WORLD_W - 30 || b.y < 30 || b.y > WORLD_H - 30) {
        b.active = false;
        b.sprite.setVisible(false);
        continue;
      }

      b.sprite.setPosition(b.x, b.y);

      const dx = this.playerX - b.x;
      const dy = this.playerY + 4 - b.y;
      const hitR = b.radius + PLAYER_HITBOX_RADIUS;
      if (dx * dx + dy * dy <= hitR * hitR) {
        b.active = false;
        b.sprite.setVisible(false);
        this.damagePlayer(b.damage, 'Crimson Bolt');
      }
    }
  }

  private damagePlayer(amount: number, source: string): void {
    if (this.invulnLeft > 0 || this.phase !== 'PLAYING') return;

    this.hp = Math.max(0, this.hp - amount);
    const hasWard = this.ownedAugments.has('shatter_ward');
    this.invulnLeft = hasWard ? INVULN_SEC * 2 : INVULN_SEC;
    this.addShake(6.2);
    this.hitstopLeft = Math.max(this.hitstopLeft, 0.03);
    this.spawnRing(this.playerX, this.playerY, 0.2, 1.05, 0xf43f5e, 0.26, 0.58);

    if (hasWard && this.hp > 0) {
      this.clearEnemyBulletsInRadius(this.playerX, this.playerY, 260);
      this.spawnRing(this.playerX, this.playerY, 0.25, 2.8, 0x5eead4, 0.42, 0.65);
    }

    if (this.hp <= 0) {
      this.causeOfDeath = source;
      this.phase = 'GAME_OVER';
      this.playerSprite.setAlpha(1).setFlipX(false).setAngle(0);
      if (this.anims.exists('mage_death')) {
        this.playerSprite.anims.play('mage_death', true);
      }
    } else if (this.anims.exists('mage_hurt')) {
      this.playerCastAnimLeft = 0;
      this.playerHurtAnimLeft = 0.25;
      this.playerSprite.setFlipX(false);
      this.playerSprite.anims.play('mage_hurt', false);
    }
    this.emitSnapshot();
  }

  /**
   * Enforces hard XP gem cap (80) by merging the two lowest-value unmagnetized gems
   * farthest from the player + new value into a faceted Gold Mega-Gem (zero XP lost).
   */
  private spawnXpGem(x: number, y: number, value: number, magnetized = false): void {
    if (this.activeGemCount >= MAX_GEMS) {
      let first: XpGem | null = null;
      let second: XpGem | null = null;
      let firstScore = -1;
      let secondScore = -1;
      const items = this.gemPool.items;

      for (let i = 0; i < items.length; i++) {
        const g = items[i];
        if (!g.active || g.magnetized) continue;
        const dx = g.x - this.playerX;
        const dy = g.y - this.playerY;
        const score = (dx * dx + dy * dy) / (1 + g.value * 0.08);
        if (score > firstScore) {
          second = first;
          secondScore = firstScore;
          first = g;
          firstScore = score;
        } else if (score > secondScore) {
          second = g;
          secondScore = score;
        }
      }

      if (first && second) {
        second.active = false;
        second.sprite.setVisible(false);
        this.activeGemCount = Math.max(0, this.activeGemCount - 1);
        first.value += second.value + value;
        first.sprite.setTexture('gem_mega').setScale(0.46);
        return;
      }

      if (first) {
        first.value += value;
        first.sprite.setTexture('gem_mega').setScale(0.46);
        return;
      }

      // Edge case: all 80 gems are currently magnetized flying in; fold into first active gem
      for (let i = 0; i < items.length; i++) {
        if (items[i].active) {
          items[i].value += value;
          items[i].sprite.setTexture('gem_mega').setScale(0.46);
          return;
        }
      }
    }

    const g = this.gemPool.acquire();
    this.activeGemCount++;
    g.x = x;
    g.y = y;
    const popAngle = Math.random() * Math.PI * 2;
    g.vx = Math.cos(popAngle) * 55;
    g.vy = Math.sin(popAngle) * 55;
    g.value = value;
    g.magnetized = magnetized;
    g.bobPhase = Math.random() * Math.PI * 2;

    const tex = value >= 25 ? 'gem_mega' : value >= 10 ? 'gem_med' : 'gem_small';
    g.sprite.setTexture(tex).setPosition(x, y).setScale(value >= 25 ? 0.44 : 0.38).setVisible(true);
  }

  private updateGems(dt: number): void {
    const drag = Math.pow(0.02, dt);
    const hasMagnet = this.ownedAugments.has('magnetic_tide');
    const pickupR = hasMagnet ? PICKUP_RADIUS * 2 : PICKUP_RADIUS;
    const pickupRSq = pickupR * pickupR;
    const pullSpeed = hasMagnet ? 640 : 490;

    const items = this.gemPool.items;
    for (let i = 0; i < items.length; i++) {
      const g = items[i];
      if (!g.active) continue;

      g.bobPhase += dt * 5;
      const dx = this.playerX - g.x;
      const dy = this.playerY - g.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < pickupRSq) {
        g.magnetized = true;
      }

      if (g.magnetized) {
        const dist = Math.sqrt(distSq) || 1;
        g.x += (dx / dist) * pullSpeed * dt;
        g.y += (dy / dist) * pullSpeed * dt;
      } else {
        g.vx *= drag;
        g.vy *= drag;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      }

      g.sprite.setPosition(g.x, g.y + Math.sin(g.bobPhase) * 2);

      if (distSq < 24 * 24) {
        g.active = false;
        this.activeGemCount = Math.max(0, this.activeGemCount - 1);
        g.sprite.setVisible(false);
        this.gainXp(g.value);
      }
    }
  }

  private gainXp(amount: number): void {
    this.xp += amount;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(
        18 + (this.level - 1) * 9 + Math.pow(this.level - 1, 1.24) * 2.2
      );
      // Strictly every 4th level triggers an Augment choice; all other levels grant base Mass-1 Element
      if (this.level % 4 === 0) {
        this.pendingAugments++;
      } else {
        this.pendingPicks++;
      }
      leveled = true;
    }

    if (leveled && this.phase === 'PLAYING') {
      this.routeNextPendingLevelReward();
    }
  }

  private spawnBurst(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particlePool.acquire();
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 135;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed;
      pt.life = 0;
      pt.maxLife = 0.2 + Math.random() * 0.14;
      pt.startScale = 0.26 + Math.random() * 0.14;
      pt.endScale = 0.02;
      pt.startAlpha = 0.8;
      pt.sprite
        .setTexture('spark')
        .setTint(color)
        .setPosition(x, y)
        .setRotation(0)
        .setScale(pt.startScale)
        .setAlpha(pt.startAlpha)
        .setDepth(60)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(true);
    }
  }

  private spawnRing(
    x: number,
    y: number,
    startScale: number,
    endScale: number,
    color: number,
    duration: number,
    alpha: number
  ): void {
    const pt = this.particlePool.acquire();
    pt.x = x;
    pt.y = y;
    pt.vx = 0;
    pt.vy = 0;
    pt.life = 0;
    pt.maxLife = duration;
    pt.startScale = startScale;
    pt.endScale = endScale;
    pt.startAlpha = alpha;
    pt.sprite
      .setTexture('ring_aoe')
      .setTint(color)
      .setPosition(x, y)
      .setRotation(0)
      .setScale(startScale)
      .setAlpha(alpha)
      .setDepth(11)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(true);
  }

  private updateParticles(dt: number): void {
    const drag = Math.pow(0.08, dt);
    const items = this.particlePool.items;
    for (let i = 0; i < items.length; i++) {
      const pt = items[i];
      if (!pt.active) continue;

      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.active = false;
        pt.sprite.setVisible(false);
        continue;
      }

      const t = pt.life / pt.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= drag;
      pt.vy *= drag;

      pt.sprite.setPosition(pt.x, pt.y);
      pt.sprite.setScale(pt.startScale + (pt.endScale - pt.startScale) * easeOut);
      pt.sprite.setAlpha(pt.startAlpha * (1 - t));
    }
  }

  private spawnDamagePop(x: number, y: number, dmg: number, colorNum: number): void {
    const dp = this.dmgPopPool.acquire();
    dp.x = x + (Math.random() - 0.5) * 14;
    dp.y = y;
    dp.vy = -56;
    dp.life = 0;
    dp.maxLife = 0.44;
    dp.bitmapText
      .setText(String(dmg))
      .setTint(colorNum)
      .setPosition(dp.x, dp.y)
      .setScale(0.66)
      .setAlpha(1)
      .setVisible(true);
  }

  private updateDamagePops(dt: number): void {
    const items = this.dmgPopPool.items;
    for (let i = 0; i < items.length; i++) {
      const dp = items[i];
      if (!dp.active) continue;

      dp.life += dt;
      if (dp.life >= dp.maxLife) {
        dp.active = false;
        dp.bitmapText.setVisible(false);
        continue;
      }
      dp.y += dp.vy * dt;
      dp.vy *= 0.92;
      const t = dp.life / dp.maxLife;
      dp.bitmapText.setPosition(dp.x, dp.y).setAlpha(1 - t * t);
    }
  }

  private addShake(amount: number): void {
    if (!this.settings.screenShake) return;
    this.shakeIntensity = Math.min(9, Math.max(this.shakeIntensity, amount));
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
    const lerp = 1 - Math.exp(-10 * dt);
    this.camFocusX += (this.playerX - this.camFocusX) * lerp;
    this.camFocusY += (this.playerY - this.camFocusY) * lerp;

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.1) {
      sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= Math.pow(0.002, dt);
    } else {
      this.shakeIntensity = 0;
    }

    cam.centerOn(this.camFocusX + sx, this.camFocusY + sy);
  }

  private mapSlot(slot: OwnedSpellSlot | null): OwnedSpellSnapshot | null {
    if (!slot) return null;
    const dps = slot.activeSeconds > 0.2 ? slot.totalDamage / slot.activeSeconds : 0;
    return {
      uid: slot.uid,
      key: slot.spec.key,
      name: slot.spec.name,
      primaryElement: slot.spec.primaryElement,
      archetype: slot.spec.archetype,
      counts: { ...slot.spec.counts },
      mass: slot.spec.mass,
      tier: slot.spec.tier,
      nextTierMass: slot.spec.nextTierMass,
      primaryHex: slot.spec.primaryHex,
      lightHex: slot.spec.lightHex,
      summary: slot.spec.summary,
      evolutionTitle: slot.spec.evolutionTitle,
      mutationLabels: [...slot.spec.mutationLabels],
      lineageKey: slot.spec.lineageKey,
      graftedTraits: [...slot.spec.graftedTraits],
      totalDamage: slot.totalDamage,
      totalKills: slot.totalKills,
      dps,
    };
  }

  private emitSnapshot(): void {
    const activeSnapshots = this.activeSlots.map((s) => this.mapSlot(s));
    const reserveSnapshots = this.reserveSlots.map((s) => this.mapSlot(s));
    const inventoryFull = this.isInventoryFull();
    const ownedAugmentList = Array.from(this.ownedAugments);
    const bossHud: BossHudState | null =
      this.bossEntity && this.bossEntity.active
        ? {
            name: BOSS_NAME,
            hp: Math.max(0, Math.round(this.bossEntity.hp)),
            maxHp: this.bossEntity.maxHp,
            phase: this.bossEntity.hp <= this.bossEntity.maxHp * 0.5 ? 2 : 1,
          }
        : null;

    const showSummary = this.phase === 'GAME_OVER' || this.phase === 'VICTORY';

    gameBridge.setSnapshot({
      phase: this.phase,
      isStartingPick: this.isStartingPick,
      mustFreeSlotForLevelUp: this.mustFreeSlotForLevelUp,
      elapsedSec: this.elapsedSec,
      fps: Math.round(this.smoothedFps),
      gameSpeed: this.gameSpeed,
      endlessMode: this.endlessMode,
      boss: bossHud,
      wave: this.wave,
      waveLabel: this.waveLabel,
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      kills: this.kills,
      syntheses: this.syntheses,
      activeEnemies: this.activeEnemyCount,
      shrineActive: this.shrineActive,
      shrineChargePct: this.shrineActive
        ? Math.min(1, this.shrineCharge / SHRINE_CHARGE_SEC)
        : 0,
      shrineBuffRemaining: this.shrineBuffLeft,
      activeSlots: activeSnapshots,
      reserveSlots: reserveSnapshots,
      inventoryFull,
      canSynthesize: this.canSynthesizeNow(),
      pendingPicks: this.pendingPicks,
      invulnRemaining: this.invulnLeft,
      ownedAugments: ownedAugmentList,
      augmentChoices: this.augmentChoices,
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      discoveredCoreKeys: Array.from(this.discoveredCoreKeys),
      forgedCodex: Array.from(this.forgedCodexMap.values()),
      settings: { ...this.settings },
      runSummary: showSummary
        ? {
            victory: this.phase === 'VICTORY' || this.bossDefeated,
            endlessMode: this.endlessMode,
            elapsedSec: this.elapsedSec,
            wave: this.wave,
            level: this.level,
            kills: this.kills,
            syntheses: this.syntheses,
            causeOfDeath: this.causeOfDeath || 'Unknown arcane force',
            ownedAugments: ownedAugmentList,
            spells: activeSnapshots
              .filter((s): s is OwnedSpellSnapshot => s !== null)
              .sort((a, b) => b.totalDamage - a.totalDamage),
          }
        : null,
    });
  }
}
