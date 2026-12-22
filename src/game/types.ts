export type ElementId = 'F' | 'W' | 'E' | 'Wi';

export interface ElementCounts {
  F: number;
  W: number;
  E: number;
  Wi: number;
}

export type GamePhase =
  | 'TITLE'
  | 'PICK_ELEMENT'
  | 'PICK_AUGMENT'
  | 'PLAYING'
  | 'SYNTHESIS'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER';

export type GameSpeed = 1 | 1.5 | 2;

export type EnemyArchetype = 'swarm' | 'shooter' | 'charger' | 'elite' | 'boss';

export type EliteAffix = 'swift' | 'volley' | 'fortified';

export interface BossHudState {
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
}

export type TargetingMode = 'nearest' | 'densest';

export type SpellArchetype =
  | 'projectile'
  | 'burst'
  | 'fan'
  | 'cone'
  | 'beam'
  | 'spear'
  | 'zone'
  | 'mortar'
  | 'vortex'
  | 'nova'
  | 'boomerang'
  | 'chain'
  | 'orbit'
  | 'meteor'
  | 'fissure'
  | 'dragon'
  | 'titan';

export type SpellMutationId =
  | 'boomerang'
  | 'homing'
  | 'chain_arc'
  | 'frost_shatter'
  | 'cinder_nova'
  | 'seismic_aftershock'
  | 'orbit_satellites'
  | 'storm_spitter'
  | 'split_beam'
  | 'meteor_cluster'
  | 'trail_eruption'
  | 'gravity_implosion'
  | 'dragon_breath';

export interface SpellSpec {
  key: string;
  name: string;
  counts: ElementCounts;
  mass: number;
  tier: number;
  nextTierMass: number;
  primaryElement: ElementId;
  archetype: SpellArchetype;
  targeting: TargetingMode;
  authored: boolean;
  isCoreTree: boolean;
  requirementLabel?: string;
  evolutionTitle?: string;
  summary: string;
  primaryHex: string;
  lightHex: string;
  tint: number;
  damage: number;
  cooldownMs: number;
  projectileCount: number;
  spreadRad: number;
  speed: number;
  range: number;
  pierce: number;
  bounces: number;
  aoeRadius: number;
  knockback: number;
  burnDps: number;
  burnSec: number;
  slowFactor: number;
  slowSec: number;
  zoneDurationSec: number;
  zoneTickSec: number;
  pullForce: number;
  // Creative behavioral mutations & gradual Infinite Craft evolution mechanics
  mutations: SpellMutationId[];
  mutationLabels: string[];
  chainCount: number;
  shatterCount: number;
  orbitCount: number;
  meteorCount: number;
  homingStrength: number;
  boomerang: boolean;
  aftershock: boolean;
  stormSpit: boolean;
  trailErupt: boolean;
  diversityBonusPct: number;
  pureResonancePct: number;
  isPurePath: boolean;
  lineageKey?: string;
  graftedTraits: string[];
  dragonScale?: number;
  saturatedElements: { el: ElementId; count: number; marginalPct: number }[];
}

export type AugmentId =
  | 'echoing_rune'
  | 'volatile_catalyst'
  | 'prism_split'
  | 'glass_crown'
  | 'twin_crucible'
  | 'magnetic_tide'
  | 'alchemists_debt'
  | 'shatter_ward'
  | 'kinetic_drift'
  | 'overclocked_sigil'
  | 'golden_salvage'
  | 'zero_sum_resonance';

export interface AugmentSpec {
  id: AugmentId;
  name: string;
  roleTag: string;
  description: string;
  accentHex: string;
  tags: string[];
  isPivot: boolean;
}

export interface AugmentChoiceCard {
  spec: AugmentSpec;
  slotKind: 'compatible' | 'pivot';
}

export type SlotLocation =
  | { zone: 'active'; index: number }
  | { zone: 'reserve'; index: number };

export interface OwnedSpellSnapshot {
  uid: number;
  key: string;
  name: string;
  primaryElement: ElementId;
  archetype: SpellArchetype;
  counts: ElementCounts;
  mass: number;
  tier: number;
  nextTierMass: number;
  primaryHex: string;
  lightHex: string;
  summary: string;
  evolutionTitle?: string;
  mutationLabels: string[];
  lineageKey?: string;
  graftedTraits: string[];
  totalDamage: number;
  totalKills: number;
  dps: number;
}

export interface ForgedCodexEntry {
  key: string;
  name: string;
  tier: number;
  mass: number;
  counts: ElementCounts;
  primaryElement: ElementId;
  archetype: SpellArchetype;
  summary: string;
  evolutionTitle?: string;
  mutationLabels: string[];
  primaryHex: string;
  lightHex: string;
  diversityBonusPct: number;
}

export interface GameSettings {
  spellOpacity: number; // 0.15..1.0
  screenShake: boolean;
  damageNumbers: boolean;
  highContrastHitbox: boolean;
  joystickSize: number; // 84..156 px
  joystickOpacity: number; // 0.25..0.95
  joystickDeadZone: number; // 0.05..0.35
}

export interface RunSummary {
  victory: boolean;
  endlessMode: boolean;
  elapsedSec: number;
  wave: number;
  level: number;
  kills: number;
  syntheses: number;
  causeOfDeath: string;
  ownedAugments: AugmentId[];
  spells: OwnedSpellSnapshot[];
}

export interface GameSnapshot {
  phase: GamePhase;
  isStartingPick: boolean;
  mustFreeSlotForLevelUp: boolean;
  elapsedSec: number;
  fps: number;
  gameSpeed: GameSpeed;
  endlessMode: boolean;
  boss: BossHudState | null;
  wave: number;
  waveLabel: string;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  kills: number;
  syntheses: number;
  activeEnemies: number;
  shrineActive: boolean;
  shrineChargePct: number;
  shrineBuffRemaining: number;
  activeSlots: (OwnedSpellSnapshot | null)[];
  reserveSlots: (OwnedSpellSnapshot | null)[];
  inventoryFull: boolean;
  canSynthesize: boolean;
  pendingPicks: number;
  invulnRemaining: number;
  ownedAugments: AugmentId[];
  augmentChoices: AugmentChoiceCard[];
  rerollsLeft: number;
  banishesLeft: number;
  discoveredCoreKeys: string[];
  forgedCodex: ForgedCodexEntry[];
  settings: GameSettings;
  runSummary: RunSummary | null;
}

export interface GameCommandApi {
  startRun: () => void;
  pickBaseElement: (el: ElementId) => void;
  chooseAugment: (id: AugmentId) => void;
  rerollAugments: () => void;
  banishAugment: (id: AugmentId) => void;
  openSynthesis: () => void;
  closeSynthesis: () => void;
  mergeSlots: (first: SlotLocation, second: SlotLocation) => boolean;
  salvageReserve: (reserveIndex: number) => void;
  togglePause: () => void;
  resume: () => void;
  continueEndless: () => void;
  setGameSpeed: (speed: GameSpeed) => void;
  restart: () => void;
  setJoystickVector: (x: number, y: number) => void;
  updateSettings: (partial: Partial<GameSettings>) => void;
}
