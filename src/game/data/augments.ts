import type {
  AugmentChoiceCard,
  AugmentId,
  AugmentSpec,
  SpellSpec,
} from '../types';

export const AUGMENTS: readonly AugmentSpec[] = [
  {
    id: 'echoing_rune',
    name: 'Echoing Rune',
    roleTag: 'Cast Echo',
    description: 'Projectiles and bursts recast an arcane echo 0.35s later at 45% power.',
    accentHex: '#c084fc',
    tags: ['projectile', 'burst', 'fan', 'cone', 'spear', 'boomerang', 'chain', 'fissure', 'Wi'],
    isPivot: false,
  },
  {
    id: 'volatile_catalyst',
    name: 'Volatile Catalyst',
    roleTag: 'Status Detonation',
    description: 'Enemies slain while burning or slowed detonate in a 95px elemental blast.',
    accentHex: '#ff6b35',
    tags: ['F', 'W', 'zone', 'nova', 'mortar', 'meteor', 'fissure'],
    isPivot: false,
  },
  {
    id: 'prism_split',
    name: 'Prism Split',
    roleTag: 'Forking Shards',
    description: 'First projectile hit forks 2 angled shards at 50% damage.',
    accentHex: '#38bdf8',
    tags: ['projectile', 'spear', 'boomerang', 'F', 'W', 'E'],
    isPivot: false,
  },
  {
    id: 'glass_crown',
    name: 'Glass Crown',
    roleTag: 'High-Risk Pivot',
    description: '+35% spell damage and +14% move speed, but -20% max HP.',
    accentHex: '#f43f5e',
    tags: ['pivot', 'universal'],
    isPivot: true,
  },
  {
    id: 'twin_crucible',
    name: 'Twin Crucible',
    roleTag: 'Synthesis Surge',
    description: 'Every merge heals +15 HP and grants +35% cast haste for 16s.',
    accentHex: '#f4c258',
    tags: ['synthesis', 'universal'],
    isPivot: false,
  },
  {
    id: 'magnetic_tide',
    name: 'Magnetic Tide',
    roleTag: 'XP Harvester',
    description: 'Doubles XP pickup radius and pulls nearby crystals rapidly.',
    accentHex: '#2dd4bf',
    tags: ['universal', 'W'],
    isPivot: false,
  },
  {
    id: 'alchemists_debt',
    name: "Alchemist's Debt",
    roleTag: 'Tempo Pivot',
    description: 'Immediately gain +1 extra base element pick now; foes gain +12% HP.',
    accentHex: '#fbbf24',
    tags: ['pivot', 'synthesis'],
    isPivot: true,
  },
  {
    id: 'shatter_ward',
    name: 'Shatter Ward',
    roleTag: 'Defensive Pulse',
    description: 'Taking hit damage erases nearby enemy bullets and doubles i-frames to 0.8s.',
    accentHex: '#5eead4',
    tags: ['universal', 'defense', 'E'],
    isPivot: false,
  },
  {
    id: 'kinetic_drift',
    name: 'Kinetic Drift',
    roleTag: 'Movement Pivot',
    description: 'Moving builds up to +30% cast haste; pausing briefly fires a shock pulse.',
    accentHex: '#a78bfa',
    tags: ['pivot', 'Wi', 'universal'],
    isPivot: true,
  },
  {
    id: 'overclocked_sigil',
    name: 'Overclocked Sigil',
    roleTag: 'Tier Overdrive',
    description: 'Tier 2+ forged spells cast 24% faster with -12% cast range.',
    accentHex: '#fb923c',
    tags: ['tier2', 'synthesis', 'beam', 'zone', 'vortex', 'meteor', 'orbit', 'chain'],
    isPivot: false,
  },
  {
    id: 'golden_salvage',
    name: 'Golden Salvage',
    roleTag: 'Alchemy Sustain',
    description: 'Merging or salvaging heals 15% HP and spawns 3 high-value Mega-Gems.',
    accentHex: '#fde047',
    tags: ['pivot', 'synthesis'],
    isPivot: true,
  },
  {
    id: 'zero_sum_resonance',
    name: 'Zero-Sum Resonance',
    roleTag: 'Compact Build',
    description: 'Each empty Reserve orb boosts all Active spell damage by +10% (up to +30%).',
    accentHex: '#4ade80',
    tags: ['synthesis', 'universal', 'tier2'],
    isPivot: false,
  },
];

export const AUGMENT_MAP: ReadonlyMap<AugmentId, AugmentSpec> = new Map(
  AUGMENTS.map((a) => [a.id, a])
);

function buildPlayerTags(activeSpecs: SpellSpec[], syntheses: number): Set<string> {
  const tags = new Set<string>(['universal']);
  if (syntheses > 0) tags.add('synthesis');
  for (const s of activeSpecs) {
    tags.add(s.archetype);
    if (s.counts.F > 0) tags.add('F');
    if (s.counts.W > 0) tags.add('W');
    if (s.counts.E > 0) tags.add('E');
    if (s.counts.Wi > 0) tags.add('Wi');
    if (s.tier >= 2) tags.add('tier2');
  }
  return tags;
}

function isCompatible(aug: AugmentSpec, playerTags: Set<string>): boolean {
  let matches = 0;
  for (const t of aug.tags) {
    if (t !== 'universal' && t !== 'pivot' && playerTags.has(t)) {
      matches++;
    }
  }
  return matches > 0;
}

function weightedPick(
  candidates: AugmentSpec[],
  weightFn: (a: AugmentSpec) => number
): AugmentSpec | null {
  if (candidates.length === 0) return null;
  let total = 0;
  for (let i = 0; i < candidates.length; i++) {
    total += weightFn(candidates[i]);
  }
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weightFn(candidates[i]);
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * Selects up to 3 unique eligible augments weighted as:
 * 2 compatible (matching active elements/archetypes) + 1 pivot (rule-bending or outside core tags).
 */
export function rollAugmentChoices(
  owned: Set<AugmentId>,
  banished: Set<AugmentId>,
  activeSpecs: SpellSpec[],
  syntheses: number,
  excludeIds?: Set<AugmentId>
): AugmentChoiceCard[] {
  const baseEligible = AUGMENTS.filter(
    (a) => !owned.has(a.id) && !banished.has(a.id)
  );
  // Prefer excluding immediately rerolled cards if enough remain
  let pool =
    excludeIds && baseEligible.filter((a) => !excludeIds.has(a.id)).length >= 3
      ? baseEligible.filter((a) => !excludeIds.has(a.id))
      : [...baseEligible];

  const playerTags = buildPlayerTags(activeSpecs, syntheses);
  const chosen: AugmentChoiceCard[] = [];

  const takeOne = (
    slotKind: 'compatible' | 'pivot',
    weightFn: (a: AugmentSpec) => number
  ) => {
    const pick = weightedPick(pool, weightFn);
    if (!pick) return;
    chosen.push({ spec: pick, slotKind });
    pool = pool.filter((a) => a.id !== pick.id);
  };

  // Slot 1 & Slot 2: Compatible weighted 3x
  takeOne('compatible', (a) => (isCompatible(a, playerTags) && !a.isPivot ? 3.2 : 1));
  takeOne('compatible', (a) => (isCompatible(a, playerTags) && !a.isPivot ? 3.0 : 1));

  // Slot 3: Pivot weighted 3x toward rule-benders or off-tag synergies
  takeOne('pivot', (a) => (a.isPivot || !isCompatible(a, playerTags) ? 3.5 : 1));

  return chosen;
}

/**
 * Replaces a single banished card inside the active 3-card offer cleanly.
 */
export function rollSingleReplacementAugment(
  owned: Set<AugmentId>,
  banished: Set<AugmentId>,
  currentlyOffered: Set<AugmentId>,
  activeSpecs: SpellSpec[],
  syntheses: number,
  slotKind: 'compatible' | 'pivot'
): AugmentChoiceCard | null {
  const pool = AUGMENTS.filter(
    (a) => !owned.has(a.id) && !banished.has(a.id) && !currentlyOffered.has(a.id)
  );
  if (pool.length === 0) return null;
  const playerTags = buildPlayerTags(activeSpecs, syntheses);
  const pick = weightedPick(pool, (a) =>
    slotKind === 'pivot'
      ? a.isPivot || !isCompatible(a, playerTags)
        ? 3.2
        : 1
      : isCompatible(a, playerTags)
        ? 3.0
        : 1
  );
  return pick ? { spec: pick, slotKind } : null;
}
