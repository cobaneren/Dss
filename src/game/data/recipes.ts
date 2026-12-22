import type {
  ElementCounts,
  ElementId,
  OwnedSpellSnapshot,
  SpellArchetype,
  SpellMutationId,
  SpellSpec,
  TargetingMode,
} from '../types';
import {
  BASE_ELEMENTS,
  ELEMENT_ORDER,
  MAX_EVOLUTION_LEVEL,
  addCounts,
  diversityMultiplier,
  effectiveElementValue,
  multisetKey,
  pureResonanceMultiplier,
  requiredMassForTier,
  singleElementCounts,
  tierFromMass,
  totalMass,
} from './elements';

function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function computeBalanceMetrics(counts: ElementCounts): {
  diversityBonusPct: number;
  pureResonancePct: number;
  isPurePath: boolean;
  saturatedElements: { el: ElementId; count: number; marginalPct: number }[];
  effectiveMass: number;
} {
  let effectiveMass = 0;
  let distinct = 0;
  const saturatedElements: { el: ElementId; count: number; marginalPct: number }[] = [];
  for (const el of ELEMENT_ORDER) {
    const c = counts[el];
    if (c > 0) distinct++;
    effectiveMass += effectiveElementValue(c);
    if (c >= 21) {
      saturatedElements.push({ el, count: c, marginalPct: 75 });
    }
  }
  const divMult = diversityMultiplier(counts);
  const pureMult = pureResonanceMultiplier(counts);
  return {
    diversityBonusPct: Math.round((divMult - 1) * 100),
    pureResonancePct: Math.round((pureMult - 1) * 100),
    isPurePath: distinct === 1,
    saturatedElements,
    effectiveMass,
  };
}

export function dominantElement(counts: ElementCounts): ElementId {
  let best: ElementId = 'F';
  let bestCount = -1;
  for (const el of ELEMENT_ORDER) {
    if (counts[el] > bestCount) {
      bestCount = counts[el];
      best = el;
    }
  }
  return best;
}

function buildMutationLabels(spec: {
  archetype: SpellArchetype;
  mutations: SpellMutationId[];
  chainCount: number;
  shatterCount: number;
  orbitCount: number;
  meteorCount: number;
  homingStrength: number;
  boomerang: boolean;
  aftershock: boolean;
  stormSpit: boolean;
  trailErupt: boolean;
}): string[] {
  const labels: string[] = [];
  if (spec.archetype === 'dragon') labels.push('Serpent Summon');
  if (spec.archetype === 'titan') labels.push('Titan Slam');
  if (spec.mutations.includes('dragon_breath')) labels.push('Breath Volley');
  if (spec.boomerang) labels.push('Boomerang');
  if (spec.homingStrength > 0) labels.push('Homing');
  if (spec.chainCount > 0) labels.push(`Chain ×${spec.chainCount}`);
  if (spec.shatterCount > 0) labels.push(`Shatter ×${spec.shatterCount}`);
  if (spec.orbitCount > 0) labels.push(`Orbit ×${spec.orbitCount}`);
  if (spec.meteorCount > 1) labels.push(`Barrage ×${spec.meteorCount}`);
  if (spec.aftershock) labels.push('Aftershock');
  if (spec.stormSpit) labels.push('Storm Erupt');
  if (spec.trailErupt) labels.push('Wake Blasts');
  if (spec.mutations.includes('cinder_nova')) labels.push('Pyre Burst');
  if (spec.mutations.includes('split_beam')) labels.push('Prism Split');
  if (spec.mutations.includes('gravity_implosion')) labels.push('Implosion');
  return labels.slice(0, 5);
}

// ============================================================================
// SHARED 20-LEVEL STAGE DEFINITION (USED FOR BOTH 4 PURE + 7 HYBRID LADDERS!)
// ============================================================================

export interface EvolutionLevelDef {
  level: number;
  name: string;
  perkTag: string;
  summary: string;
  archetype: SpellArchetype;
  targeting: TargetingMode;
  primaryElement: ElementId;
  primaryHex: string;
  lightHex: string;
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
  mutations: SpellMutationId[];
  chainCount?: number;
  shatterCount?: number;
  orbitCount?: number;
  meteorCount?: number;
  homingStrength?: number;
  boomerang?: boolean;
  aftershock?: boolean;
  stormSpit?: boolean;
  trailErupt?: boolean;
  dragonScale?: number;
}

// Keep alias exported so any existing imports continue working cleanly
export type PureLevelDef = EvolutionLevelDef;

// ============================================================================
// 20-LEVEL GRADUAL PURE MASTERY LADDERS (ALL 4 SINGLE ELEMENTS)
// Early levels (Lv.1-5) evolve smoothly with NO jarring archetype resets.
// Lv.12 awakens the young Elemental Familiar/Dragon/Titan -> Lv.20 Grand Apex.
// ============================================================================

function buildFireLadder(): EvolutionLevelDef[] {
  const names = [
    ['Fire', 'Ember Bolt', 'Fires a focused ember bolt that lightly scorches on hit.'],
    ['Ember', '+Cinder Splash', 'Ember bolt splashes heat in a tighter radius and burns slightly hotter.'],
    ['Kindle', '+Deep Burn', 'Extended burn duration and brisker flame velocity.'],
    ['Flare', '+Twin Shot', 'Fires 2 synchronized fire bolts in a tight twin pair.'],
    ['Blaze', '+Gentle Homing', 'Twin fireballs gently curve toward nearby targets.'],
    ['Cinder Burst', '+Pyre Burst', 'Impacts detonate a crackling cinder ring around the hit.'],
    ['Scorch', '+Pierce ×1', 'Blazing bolts punch through 1 enemy while igniting behind them.'],
    ['Wildfire', '+Triple Volley', 'Unleashes 3 seeking fireballs with tighter cast rhythm.'],
    ['Pyre', '+Ember Wake', 'Volleys leave scorching ember bursts along their path.'],
    ['Inferno', '+Wide Pyre', 'Expanded fireballs with searing blast rings and deep pierce.'],
    ['Sunflare', '+Flame Wisp ×1', 'Awakens 1 orbiting fire wisp guarding you alongside triple fireballs.'],
    ['Drake Spark', 'Young Fire Drake', 'Awakens a nimble 5-segment Young Fire Drake that weaves through foes and breathes embers.'],
    ['Hellfire', '+Breath Blast', 'Young Drake breathes wider explosive pyre rings every sweep.'],
    ['Phoenix Flame', '+Flame Halo ×2', 'Drake sweeps alongside 2 orbiting phoenix flame wisps.'],
    ['Solaris', '+Molten Wake', 'Leaves erupting molten blasts behind its sinuous body.'],
    ['Crimson Wyrm', 'Elder Fire Wyrm', 'Grows into a larger 7-segment Crimson Wyrm with faster sweeps and fierce burn.'],
    ['Supernova', '+Afterburn', 'Dragon breath triggers delayed secondary pyre aftershocks.'],
    ['Starfire Drake', '+Ember Shards', 'Every breath shatters 4 blazing cinder shards outward.'],
    ['Emperor Wyrm', '+Solar Guard ×3', 'Sweeps with 3 orbiting solar orbs and blazing speed.'],
    ['Ancient Fire Dragon', 'Lv.20 GRAND APEX', 'Colossal 8-segment Ancient Fire Dragon tearing across hordes with chain pyre explosions and solar halo.'],
  ] as const;

  return names.map(([name, perkTag, summary], idx) => {
    const lv = idx + 1;
    const isDragon = lv >= 12;
    const isElder = lv >= 16;
    const isApex = lv === 20;
    const dmg = Math.round(22 * Math.pow(1.135, lv - 1));
    const cd = isDragon
      ? Math.max(1180, 1650 - (lv - 12) * 55)
      : Math.max(540, 720 - (lv - 1) * 14);
    const mutations: SpellMutationId[] = [];
    if (lv >= 5 && !isDragon) mutations.push('homing');
    if (lv >= 6) mutations.push('cinder_nova');
    if (lv >= 9) mutations.push('trail_eruption');
    if (lv >= 11) mutations.push('orbit_satellites');
    if (isDragon) mutations.push('dragon_breath');
    if (lv >= 17) mutations.push('seismic_aftershock');
    if (lv >= 18) mutations.push('frost_shatter');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: isDragon ? 'dragon' : lv >= 4 ? 'burst' : 'projectile',
      targeting: isDragon ? 'densest' : 'nearest',
      primaryElement: 'F',
      primaryHex: isApex ? '#ff3b00' : isElder ? '#ef4444' : lv >= 8 ? '#f97316' : '#ff6b35',
      lightHex: isApex ? '#fff7b0' : '#ffd166',
      damage: dmg,
      cooldownMs: cd,
      projectileCount: isDragon ? 1 : lv >= 8 ? 3 : lv >= 4 ? 2 : 1,
      spreadRad: isDragon ? 0 : lv >= 8 ? 0.38 : lv >= 4 ? 0.24 : 0,
      speed: isDragon ? 320 + (lv - 12) * 14 : 500 + lv * 10,
      range: isDragon ? 720 + (lv - 12) * 15 : 440 + lv * 14,
      pierce: isDragon ? 99 : lv >= 10 ? 3 : lv >= 7 ? 1 : 0,
      bounces: 0,
      aoeRadius: isDragon ? 92 + (lv - 12) * 6 : 42 + lv * 5,
      knockback: 70 + lv * 6,
      burnDps: Math.round(7 * Math.pow(1.14, lv - 1)),
      burnSec: Math.min(5.0, 2.2 + lv * 0.14),
      slowFactor: 0,
      slowSec: 0,
      zoneDurationSec: isDragon ? 3.5 + (lv - 12) * 0.22 : 0,
      zoneTickSec: 0.28,
      pullForce: 0,
      mutations,
      homingStrength: !isDragon && lv >= 5 ? Math.min(3.8, 1.8 + (lv - 5) * 0.3) : 0,
      orbitCount: lv >= 19 ? 3 : lv >= 14 ? 2 : lv >= 11 ? 1 : 0,
      trailErupt: lv >= 9,
      aftershock: lv >= 17,
      shatterCount: lv >= 20 ? 5 : lv >= 18 ? 4 : 0,
      dragonScale: isApex ? 1.0 : isElder ? 0.82 : isDragon ? 0.62 : undefined,
    };
  });
}

function buildWaterLadder(): EvolutionLevelDef[] {
  const names = [
    ['Water', 'Ricochet Droplet', 'Chilling tidal orb that splashes and bounces to 1 nearby enemy.'],
    ['Splash', '+Wider Tide', 'Expanded chilling splash ring with stronger slow.'],
    ['Riptide', '+Extra Bounce', 'Orb ricochets cleanly across 3 foes in a pack.'],
    ['Frostbolt', '+Cryo Speed', 'Sharpens into a crisp high-velocity ice bolt with deeper chill.'],
    ['Ice Lance', '+Pierce ×2', 'Freezing lance pierces 2 foes straight through the front line.'],
    ['Crystal Shard', '+Shatter ×2', 'Ice lance fractures into 2 radial frost splinters on hit.'],
    ['Glacial Edge', '+Twin Lance', 'Fires twin parallel frost lances that chill and splinter.'],
    ['Rime Wave', '+Shatter ×4', 'Deeper freeze slow and 4-way crystal splinter bursts.'],
    ['Frost Fan', '+Triple Fan', 'Sweeps 3 piercing ice lances across advancing waves.'],
    ['Permafrost', '+Cryo Prism ×1', 'Awakens 1 orbiting ice crystal guarding you while freezing packs.'],
    ['Blizzard', '+Quad Volley', 'Unleashes 4 piercing blizzard spears with heavy slow.'],
    ['Tide Serpent', 'Young Frost Serpent', 'Awakens a sleek 5-segment Tide Serpent coiling through packs and chilling everything it touches.'],
    ['Glacier Coil', '+Crystal Breath', 'Serpent breath shatters 4 razor ice splinters outward.'],
    ['Cryo Halo', '+Ice Guard ×2', 'Serpent sweeps alongside 2 orbiting glacial prisms.'],
    ['Abyssal Surge', '+Deep Freeze', 'Extreme frost slow and wider freezing breath rings.'],
    ['Glacial Drake', 'Elder Frost Wyrm', 'Grows into a larger 7-segment Glacial Drake weaving rapidly through hordes.'],
    ['Avalanche', '+Glacial Crush', 'Breath triggers delayed icy shockwaves that shatter slowed packs.'],
    ['Tidal Sovereign', '+Shatter ×6', 'Every glacial breath erupts 6 piercing ice lances in a full ring.'],
    ['Elder Leviathan', '+Prism Halo ×3', 'Massive ice serpent flanked by 3 orbiting frost prisms.'],
    ['Abyssal Frost Leviathan', 'Lv.20 GRAND APEX', 'Colossal 8-segment Frost Leviathan freezing waves solid and blanketing the arena in crystal shatters.'],
  ] as const;

  return names.map(([name, perkTag, summary], idx) => {
    const lv = idx + 1;
    const isDragon = lv >= 12;
    const isElder = lv >= 16;
    const isApex = lv === 20;
    const dmg = Math.round(18 * Math.pow(1.132, lv - 1));
    const cd = isDragon
      ? Math.max(1220, 1680 - (lv - 12) * 55)
      : Math.max(540, 780 - (lv - 1) * 18);
    const mutations: SpellMutationId[] = [];
    if (lv >= 6) mutations.push('frost_shatter');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (isDragon) mutations.push('dragon_breath');
    if (lv >= 17) mutations.push('seismic_aftershock');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: isDragon ? 'dragon' : lv >= 7 ? 'fan' : 'projectile',
      targeting: isDragon || lv <= 3 ? 'densest' : 'nearest',
      primaryElement: 'W',
      primaryHex: isApex ? '#06b6d4' : isElder ? '#0284c7' : lv >= 4 ? '#38bdf8' : '#22d3ee',
      lightHex: '#e0f2fe',
      damage: dmg,
      cooldownMs: cd,
      projectileCount: isDragon ? 1 : lv >= 11 ? 4 : lv >= 9 ? 3 : lv >= 7 ? 2 : 1,
      spreadRad: isDragon ? 0 : lv >= 11 ? 0.52 : lv >= 9 ? 0.42 : lv >= 7 ? 0.24 : 0,
      speed: isDragon ? 310 + (lv - 12) * 13 : lv >= 4 ? 610 + lv * 10 : 420 + lv * 15,
      range: isDragon ? 720 + (lv - 12) * 14 : 460 + lv * 14,
      pierce: isDragon ? 99 : lv >= 9 ? 4 : lv >= 5 ? 2 : 0,
      bounces: isDragon ? 0 : lv >= 3 ? 2 : 1,
      aoeRadius: isDragon ? 96 + (lv - 12) * 6 : 56 + lv * 4,
      knockback: 55 + lv * 5,
      burnDps: 0,
      burnSec: 0,
      slowFactor: Math.min(0.76, 0.3 + lv * 0.024),
      slowSec: Math.min(4.5, 2.0 + lv * 0.12),
      zoneDurationSec: isDragon ? 3.8 + (lv - 12) * 0.2 : 0,
      zoneTickSec: 0.28,
      pullForce: 0,
      mutations,
      shatterCount: lv >= 18 ? 6 : lv >= 13 ? 4 : lv >= 8 ? 4 : lv >= 6 ? 2 : 0,
      orbitCount: lv >= 19 ? 3 : lv >= 14 ? 2 : lv >= 10 ? 1 : 0,
      aftershock: lv >= 17,
      dragonScale: isApex ? 1.0 : isElder ? 0.82 : isDragon ? 0.62 : undefined,
    };
  });
}

function buildEarthLadder(): EvolutionLevelDef[] {
  const names = [
    ['Earth', 'Pebble Quake', 'Splits the stone with 2 crawling spikes that knock foes back.'],
    ['Tremor', '+Third Spike', 'Extends the fissure to 3 erupting spikes with heavier push.'],
    ['Stone Fang', '+Quake Radius', 'Wider jagged stone eruptions crush clustered melee packs.'],
    ['Crag', '+Aftershock', 'Fissure strikes echo with a delayed seismic shockwave.'],
    ['Boulder Guard', '+Orbit ×1', 'Awakens 1 heavy orbiting boulder around you alongside fissures.'],
    ['Faultline', '+4-Spike Reach', 'Crawls farther across the floor with 4 crushing eruptions.'],
    ['Twin Guard', '+Orbit ×2', '2 runic boulders orbit you, smashing enemies away.'],
    ['Tectonic Rift', '+Split Rift', 'Fissures widen into heavier multi-lane faultlines.'],
    ['Obsidian Spike', '+Crippling Crush', 'Heavy obsidian spikes slow and stagger struck enemies.'],
    ['Monolith', '+Orbit ×3', '3 orbiting obsidian monoliths protect your perimeter.'],
    ['Earthshaker', '+Heavy Tremors', 'Expanded seismic blast zones with powerful knockback.'],
    ['Golem Fist', 'Titan Slam Awakens', 'Awakens radial Earth Titan slams on dense packs plus crawling faultlines!'],
    ['Granite Bastion', '+Orbit ×4', '4 colossal granite slabs orbit you continuously.'],
    ['Rift Breaker', '+Wide Shockwave', 'Radial slams cover a huge seismic zone with crippling weight.'],
    ['Deep Core', '+Rock Shards', 'Slams shatter flying stone splinters outward on impact.'],
    ['Colossus', 'Elder Titan', 'Massive heavy slams with towering orbiting stone pillars.'],
    ['Continental', '+5-Step Fault', 'Triple 5-step faultlines tear across the arena floor.'],
    ['Runic Fortress', '+Orbit ×5', 'Maximum 5 orbiting Titan Pillars crushing all incoming foes.'],
    ['World-Render', '+Twin Tremor', 'Rapid tectonic slams with huge knockback and shockwaves.'],
    ['Primordial Earth Titan', 'Lv.20 GRAND APEX', '5 colossal Runic Titan Pillars and screen-shaking World-Breaker tectonic slams.'],
  ] as const;

  return names.map(([name, perkTag, summary], idx) => {
    const lv = idx + 1;
    const isTitan = lv >= 12;
    const isApex = lv === 20;
    const dmg = Math.round(28 * Math.pow(1.132, lv - 1));
    const cd = isTitan
      ? Math.max(960, 1280 - (lv - 12) * 38)
      : Math.max(760, 960 - (lv - 1) * 16);
    const mutations: SpellMutationId[] = [];
    if (lv >= 4) mutations.push('seismic_aftershock');
    if (lv >= 5) mutations.push('orbit_satellites');
    if (lv >= 15) mutations.push('frost_shatter');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: isTitan ? 'titan' : 'fissure',
      targeting: isTitan ? 'densest' : 'nearest',
      primaryElement: 'E',
      primaryHex: isApex ? '#15803d' : lv >= 12 ? '#16a34a' : lv >= 6 ? '#22c55e' : '#4ade80',
      lightHex: isApex ? '#ecfccb' : '#bbf7d0',
      damage: dmg,
      cooldownMs: cd,
      projectileCount: lv >= 17 ? 5 : lv >= 6 ? 4 : lv >= 2 ? 3 : 2,
      spreadRad: lv >= 8 ? 0.34 : 0,
      speed: 440 + lv * 8,
      range: 340 + lv * 14,
      pierce: 99,
      bounces: 0,
      aoeRadius: isTitan ? 116 + (lv - 12) * 7 : 54 + lv * 5,
      knockback: Math.min(460, 220 + lv * 14),
      burnDps: 0,
      burnSec: 0,
      slowFactor: lv >= 9 ? Math.min(0.48, 0.2 + (lv - 9) * 0.025) : 0.14,
      slowSec: lv >= 9 ? 1.4 : 0.5,
      zoneDurationSec: 0,
      zoneTickSec: 0,
      pullForce: 0,
      mutations,
      aftershock: lv >= 4,
      orbitCount:
        lv >= 18 ? 5 : lv >= 13 ? 4 : lv >= 10 ? 3 : lv >= 7 ? 2 : lv >= 5 ? 1 : 0,
      shatterCount: lv >= 15 ? 4 : 0,
    };
  });
}

function buildWindLadder(): EvolutionLevelDef[] {
  const names = [
    ['Wind', 'Gale Boomerang', 'Spinning wind boomerang that curves out and returns through foes.'],
    ['Gust', '+Longer Reach', 'Faster blade velocity and wider return arc.'],
    ['Zephyr', '+Gale Haste', 'Snappier throw cadence with deeper piercing cuts.'],
    ['Twin Gale', '+Twin Scythes', 'Flings 2 synchronized wind boomerangs together.'],
    ['Cyclone Edge', '+Gentle Homing', 'Blades bend subtly toward enemies on their arc.'],
    ['Spark Wind', '+Static Arc ×2', 'Slicing foes discharges a crisp 2-target lightning spark.'],
    ['Gale Fan', '+Triple Scythes', 'Throws 3 sweeping wind boomerangs across the lane.'],
    ['Static Squall', '+Chain Arc ×3', 'Lightning arcs leap across 3 enemies per volley.'],
    ['Tempest Blades', '+Quad Chakrams', 'Unleashes 4 homing wind chakrams slicing in and out.'],
    ['Storm Ring', '+Orbit Blade ×1', 'Awakens 1 razor wind glaive orbiting continuously around you.'],
    ['Hurricane', '+5-Blade Surge', '5 high-speed storm blades with Chain ×4 lightning.'],
    ['Sky Hatchling', 'Young Storm Wyrm', 'Awakens a rapid 5-segment Storm Wyrm zig-zagging through packs with chain lightning!'],
    ['Volt Wyrm', '+Volt Breath ×4', 'Every wyrm sweep discharges 4-target arc lightning.'],
    ['Zephyr Halo', '+Gale Guard ×2', 'Wyrm races alongside 2 orbiting storm blades.'],
    ['Thunderclap', '+Gale Shards', 'Thunder breath shatters 4 piercing air blades outward.'],
    ['Tempest Dragon', 'Elder Storm Dragon', 'Grows into a larger 7-segment Storm Dragon at blistering speed.'],
    ['Supercell', '+Chain Arc ×6', 'High-voltage lightning leaps across 6 enemies at once.'],
    ['Valkyrie Gale', '+Blade Halo ×3', '3 orbiting razor storm blades + swift wyrm recast.'],
    ['Sky Sovereign', '+Hypersonic', 'Blazing speed dragon carpeting entire waves in static sparks.'],
    ['Celestial Storm Wyrm', 'Lv.20 GRAND APEX', 'Colossal 8-segment Celestial Thunder Dragon weaving at supersonic speed with Chain ×6 lightning.'],
  ] as const;

  return names.map(([name, perkTag, summary], idx) => {
    const lv = idx + 1;
    const isDragon = lv >= 12;
    const isElder = lv >= 16;
    const isApex = lv === 20;
    const dmg = Math.round(14 * Math.pow(1.135, lv - 1));
    const cd = isDragon
      ? Math.max(980, 1420 - (lv - 12) * 52)
      : Math.max(410, 560 - (lv - 1) * 12);
    const mutations: SpellMutationId[] = [];
    if (!isDragon) mutations.push('boomerang');
    if (!isDragon && lv >= 5) mutations.push('homing');
    if (lv >= 6) mutations.push('chain_arc');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (isDragon) mutations.push('dragon_breath');
    if (lv >= 15) mutations.push('frost_shatter');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: isDragon ? 'dragon' : 'boomerang',
      targeting: 'nearest',
      primaryElement: 'Wi',
      primaryHex: isApex ? '#9333ea' : isElder ? '#a855f7' : lv >= 6 ? '#b26cf7' : '#c084fc',
      lightHex: '#99f6e4',
      damage: dmg,
      cooldownMs: cd,
      projectileCount: isDragon ? 1 : lv >= 11 ? 5 : lv >= 9 ? 4 : lv >= 7 ? 3 : lv >= 4 ? 2 : 1,
      spreadRad: isDragon ? 0 : lv >= 9 ? 0.72 : lv >= 7 ? 0.58 : lv >= 4 ? 0.36 : 0,
      speed: isDragon ? 390 + (lv - 12) * 16 : 580 + lv * 14,
      range: isDragon ? 760 + (lv - 12) * 14 : 370 + lv * 16,
      pierce: 99,
      bounces: 0,
      aoeRadius: isDragon ? 84 + (lv - 12) * 5 : 32 + lv * 2,
      knockback: 50 + lv * 4,
      burnDps: 0,
      burnSec: 0,
      slowFactor: 0,
      slowSec: 0,
      zoneDurationSec: isDragon ? 3.4 + (lv - 12) * 0.2 : 0,
      zoneTickSec: 0.24,
      pullForce: 0,
      mutations,
      boomerang: !isDragon,
      homingStrength: !isDragon && lv >= 5 ? Math.min(3.6, 1.8 + (lv - 5) * 0.28) : 0,
      chainCount: lv >= 17 ? 6 : lv >= 11 ? 4 : lv >= 8 ? 3 : lv >= 6 ? 2 : 0,
      orbitCount: lv >= 18 ? 3 : lv >= 14 ? 2 : lv >= 10 ? 1 : 0,
      shatterCount: lv >= 15 ? 4 : 0,
      dragonScale: isApex ? 1.0 : isElder ? 0.82 : isDragon ? 0.62 : undefined,
    };
  });
}

export const PURE_LADDERS: Record<ElementId, readonly EvolutionLevelDef[]> = {
  F: buildFireLadder(),
  W: buildWaterLadder(),
  E: buildEarthLadder(),
  Wi: buildWindLadder(),
};

// ============================================================================
// FULL 20-LEVEL GRADUAL EVOLUTION LADDERS FOR ALL 7 HYBRIDS!
// Every hybrid keeps its iconic attack identity from Lv.2/Lv.4 all the way to Lv.20!
// Feeding ANY element (core or off-element) advances the hybrid's level smoothly
// and grafts off-element perks WITHOUT EVER flipping its archetype or attack!
// ============================================================================

export interface HybridLadderMeta {
  key: string;
  baseCounts: ElementCounts;
  requirementLabel: string;
  startLevel: number;
  title: string;
  apexName: string;
  primaryElement: ElementId;
  primaryHex: string;
  lightHex: string;
  levels: readonly EvolutionLevelDef[];
}

function buildFlameLanceLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Flame Lance', 'Solar Beam', 'Instant searing solar laser that pierces straight through enemy lines.'],
    ['Sunspark Ray', '+Beam Width', 'Broadens the fiery laser lane and boosts burn heat.'],
    ['Solar Ray', '+Ember Wake', 'Laser path detonates crackling ember blasts along its wake.'],
    ['Searing Lance', '+Deep Burn', 'Sustained intense solar burn and snappier recharge.'],
    ['Ember Beam', '+Pyre Burst', 'Target scorches burst outward in fiery cinder rings.'],
    ['Corona Ray', '+Long Reach', 'Longer piercing beam slicing clean across the arena.'],
    ['Twin-Flare', '+Prism Split ×3', 'Beam splits through a solar prism into 3 scorching rays!'],
    ['Radiant Lance', '+Focus Heat', 'Concentrated thermal beam with faster fire rhythm.'],
    ['Prism Sunbeam', '+Solar Prism ×1', 'Awakens 1 orbiting solar prism guarding you alongside triple beams.'],
    ['Flare Rail', '+Heavy Push', 'Beam blasts push advancing waves cleanly backward.'],
    ['Hyperion Ray', '+Static Arc ×3', 'Solar beams discharge 3-target plasma lightning on hit.'],
    ['Starburst Beam', '+Flare Shards ×3', 'Beam impacts shatter 3 blazing shards outward.'],
    ['Corona Cannon', '+Solar Prism ×2', 'Sweeps with 2 orbiting solar prisms and wider lasers.'],
    ['Blazing Vector', '+Aftershock', 'Laser strikes trigger delayed thermal aftershocks.'],
    ['Starlight Rail', '+5-Beam Fan!', 'Unleashes a sweeping 5-beam solar prism fan across the horde!'],
    ['Nova Projector', '+Static Arc ×5', 'Plasma arcs leap across 5 foes per laser strike.'],
    ['Helios Cannon', '+Solar Prism ×3', '3 orbiting Helios prisms flanking blazing 5-way rays.'],
    ['Astral Ignition', '+Flare Shards ×5', 'High-intensity beams scatter 5 solar embers per sweep.'],
    ['Solaris Astral Hyperbeam', 'Lv.20 GRAND APEX', 'Colossal 5-way Astral Hyperbeam with plasma chains, wake blasts, and triple solar prism halo.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2; // Lv.2 -> Lv.20
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = [];
    if (lv >= 4) mutations.push('trail_eruption');
    if (lv >= 6) mutations.push('cinder_nova');
    if (lv >= 8) mutations.push('split_beam');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('chain_arc');
    if (lv >= 13) mutations.push('frost_shatter');
    if (lv >= 15) mutations.push('seismic_aftershock');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'beam',
      targeting: 'nearest',
      primaryElement: 'F',
      primaryHex: isApex ? '#ff3b00' : lv >= 12 ? '#f97316' : '#ff7b3b',
      lightHex: '#fef08a',
      damage: Math.round(54 * Math.pow(1.128, lv - 2)),
      cooldownMs: Math.max(460, 840 - (lv - 2) * 20),
      projectileCount: 1,
      spreadRad: 0,
      speed: 0,
      range: Math.min(820, 560 + (lv - 2) * 14),
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(54, 28 + Math.floor((lv - 2) * 1.4)),
      knockback: Math.min(260, 110 + (lv - 2) * 8),
      burnDps: Math.round(16 * Math.pow(1.125, lv - 2)),
      burnSec: Math.min(5.0, 2.6 + (lv - 2) * 0.12),
      slowFactor: 0,
      slowSec: 0,
      zoneDurationSec: Math.min(0.42, 0.26 + (lv - 2) * 0.008),
      zoneTickSec: 0.26,
      pullForce: 0,
      mutations,
      trailErupt: lv >= 4,
      orbitCount: lv >= 18 ? 3 : lv >= 14 ? 2 : lv >= 10 ? 1 : 0,
      chainCount: lv >= 17 ? 5 : lv >= 12 ? 3 : 0,
      shatterCount: lv >= 19 ? 5 : lv >= 13 ? 3 : 0,
      aftershock: lv >= 15,
    };
  });
}

function buildMagmaLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Magma', 'Twin Meteors', 'Calls down 2 molten meteors that leave burning lava pools.'],
    ['Slag Drop', '+Lava Radius', 'Wider molten splash zones scorch clustered packs.'],
    ['Lava Bomb', '+Pyre Burst', 'Meteor impacts erupt a fiery pyre blast wave.'],
    ['Cinder Stone', '+Longer Lava', 'Molten craters linger longer, melting waves walking through.'],
    ['Caldera', '+Triple Barrage ×3', 'Calls down 3 staggered molten meteors onto the densest horde.'],
    ['Scoria Rain', '+Aftershock', 'Every meteor impact echoes with a heavy seismic aftershock.'],
    ['Basalt Rain', '+Magma Shards ×3', 'Meteors shatter 3 blazing slag shards on landing.'],
    ['Crust Breaker', '+Heavy Quake', 'Crushing impact knockback throws enemies out of formation.'],
    ['Volcano', '+Quad Barrage ×4', '4 molten volcanic meteors rain over enemy packs.'],
    ['Mantle Rock', '+Magma Orbit ×1', 'Awakens 1 orbiting molten boulder circling you.'],
    ['Pyroclasm', '+Storm Erupt', 'Burning lava pools spit fiery projectiles outward!'],
    ['Obsidian Fall', '+Magma Shards ×4', 'Each meteor explodes into 4 volcanic splinters.'],
    ['Mantle Breaker', '+5-Meteor Barrage', '5 massive meteors carpet the target pack in lava.'],
    ['Magma Ring', '+Magma Orbit ×2', '2 glowing molten boulders orbit around you.'],
    ['Obsidian Starfall', '+Implosion', 'Lava craters implode violently when they cool!'],
    ['Infernal Crater', '+Magma Shards ×5', 'Volcanic impacts spray 5 piercing obsidian embers.'],
    ['Tectonic Comet', '+Magma Orbit ×3', '3 heavy molten orbs protect you while meteors rain.'],
    ['Hellcore Meteor', '+Ultra Crater', 'Massive blast radius with blistering burn damage.'],
    ['Cataclysmic Volcano', 'Lv.20 GRAND APEX', '5 apocalyptic meteors, erupting lava craters, implosions, and a triple molten guard halo.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2;
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = ['meteor_cluster'];
    if (lv >= 4) mutations.push('cinder_nova');
    if (lv >= 7) mutations.push('seismic_aftershock');
    if (lv >= 8) mutations.push('frost_shatter');
    if (lv >= 11) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('storm_spitter');
    if (lv >= 16) mutations.push('gravity_implosion');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'meteor',
      targeting: 'densest',
      primaryElement: 'F',
      primaryHex: isApex ? '#dc2626' : lv >= 10 ? '#ea580c' : '#f97316',
      lightHex: '#facc15',
      damage: Math.round(50 * Math.pow(1.126, lv - 2)),
      cooldownMs: Math.max(880, 1480 - (lv - 2) * 32),
      projectileCount: 1,
      spreadRad: 0,
      speed: 380 + (lv - 2) * 8,
      range: 500 + (lv - 2) * 12,
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(165, 94 + (lv - 2) * 4),
      knockback: Math.min(390, 210 + (lv - 2) * 10),
      burnDps: Math.round(18 * Math.pow(1.125, lv - 2)),
      burnSec: Math.min(5.2, 2.8 + (lv - 2) * 0.13),
      slowFactor: Math.min(0.38, 0.18 + (lv - 2) * 0.01),
      slowSec: 1.4,
      zoneDurationSec: Math.min(5.4, 2.8 + (lv - 2) * 0.14),
      zoneTickSec: 0.34,
      pullForce: 0,
      mutations,
      meteorCount: lv >= 14 ? 5 : lv >= 10 ? 4 : lv >= 6 ? 3 : 2,
      aftershock: lv >= 7,
      shatterCount: lv >= 17 ? 5 : lv >= 13 ? 4 : lv >= 8 ? 3 : 2,
      orbitCount: lv >= 18 ? 3 : lv >= 15 ? 2 : lv >= 11 ? 1 : 0,
      stormSpit: lv >= 12,
    };
  });
}

function buildSteamLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Steam', 'Boiling Field', 'Scalding vapor field that chills and burns enemy packs.'],
    ['Warm Mist', '+Wider Cloud', 'Expands the boiling vapor cloud over wider packs.'],
    ['Hot Spring', '+Longer Field', 'Boiling cloud persists longer and ticks steadily.'],
    ['Vapor Surge', '+Deeper Slow', 'Thick steam drags enemy speed down while scalding.'],
    ['Geyser Field', '+Storm Erupt', 'Boiling geyser periodically flings scalding droplets outward!'],
    ['Scald Cloud', '+Hotter Burn', 'Superheated vapor doubles down on burn pressure.'],
    ['Scalding Mist', '+Pyre Burst', 'Geyser eruptions pop fiery steam rings on foes.'],
    ['Thermal Fog', '+Fast Pulse', 'Rapid boiling ticks shred crowded enemy waves.'],
    ['Thermal Vent', '+Steam Shards ×3', 'Scalding vents burst 3 pressurized jets outward.'],
    ['Boiling Basin', '+Vapor Pull', 'Rising thermal updraft gently draws enemies toward the center.'],
    ['Pressure Dome', '+Implosion!', 'Collapsing steam field implodes with massive pressure!'],
    ['Supersteam', '+Steam Orbit ×1', 'Awakens 1 orbiting pressurized steam orb around you.'],
    ['Boiling Abyss', '+Aftershock', 'Field implosions trigger delayed hydro-shockwaves.'],
    ['Fumarole', '+Static Arc ×3', 'Charged steam clouds arc lightning across 3 soaked foes.'],
    ['Superheated Cloud', '+Steam Orbit ×2', '2 orbiting steam cores guard your flank.'],
    ['Vortex Geyser', '+Heavy Pull', 'Stronger thermal suction locks hordes inside the boil.'],
    ['Hydrothermal Nova', '+Steam Orbit ×3', '3 orbiting steam cores + rapid boiling eruptions.'],
    ['Caldera Steam', '+Steam Shards ×5', 'Pressure vents unleash 5 scalding jets per pop.'],
    ['Abyssal Geyser Cataclysm', 'Lv.20 GRAND APEX', 'Colossal boiling hydrothermal field with pull, implosion, arc steam, and triple orbit cores.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2;
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = [];
    if (lv >= 6) mutations.push('storm_spitter');
    if (lv >= 8) mutations.push('cinder_nova');
    if (lv >= 10) mutations.push('frost_shatter');
    if (lv >= 12) mutations.push('gravity_implosion');
    if (lv >= 13) mutations.push('orbit_satellites');
    if (lv >= 14) mutations.push('seismic_aftershock');
    if (lv >= 15) mutations.push('chain_arc');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'zone',
      targeting: 'densest',
      primaryElement: 'W',
      primaryHex: isApex ? '#f97316' : lv >= 12 ? '#fb923c' : '#fdba74',
      lightHex: '#bae6fd',
      damage: Math.round(20 * Math.pow(1.128, lv - 2)),
      cooldownMs: Math.max(960, 1620 - (lv - 2) * 35),
      projectileCount: 1,
      spreadRad: 0,
      speed: 0,
      range: 480 + (lv - 2) * 12,
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(205, 112 + (lv - 2) * 5),
      knockback: 45 + (lv - 2) * 4,
      burnDps: Math.round(12 * Math.pow(1.128, lv - 2)),
      burnSec: Math.min(5.0, 2.4 + (lv - 2) * 0.13),
      slowFactor: Math.min(0.64, 0.3 + (lv - 2) * 0.018),
      slowSec: Math.min(3.8, 1.5 + (lv - 2) * 0.11),
      zoneDurationSec: Math.min(6.4, 3.6 + (lv - 2) * 0.15),
      zoneTickSec: Math.max(0.22, 0.36 - (lv - 2) * 0.007),
      pullForce: lv >= 17 ? 130 : lv >= 11 ? 75 : 0,
      mutations,
      stormSpit: lv >= 6,
      shatterCount: lv >= 19 ? 5 : lv >= 10 ? 3 : 0,
      orbitCount: lv >= 18 ? 3 : lv >= 16 ? 2 : lv >= 13 ? 1 : 0,
      aftershock: lv >= 14,
      chainCount: lv >= 15 ? 3 : 0,
    };
  });
}

function buildMudLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Mud', 'Quicksand Mire', 'Heavy mire that drags and slows enemies inside a bog.'],
    ['Silt Pool', '+Wider Mire', 'Broadens the bog radius to snare entire fronts.'],
    ['Mire Bog', '+Stronger Pull', 'Deep suction pulls foes steadily toward the mud core.'],
    ['Clay Trap', '+Deep Slow', 'Thick clay nearly halts enemy advance inside the mire.'],
    ['Quicksand', '+Aftershock', 'Sinking bog triggers heavy subterranean stone tremors.'],
    ['Sinking Fen', '+Longer Bog', 'Mire persists longer, controlling lanes effortlessly.'],
    ['Clay Spikes', '+Storm Erupt', 'Quicksand spits jagged hardened clay shards outward!'],
    ['Gravel Mire', '+Heavy Crush', 'Crushing mud weight deals heavier seismic tick damage.'],
    ['Swamp Monolith', '+Stone Orbit ×1', 'Awakens 1 orbiting runic mudstone boulder around you.'],
    ['Deep Marsh', '+Wider Pull', 'Expanded mire drags enemies from farther outside.'],
    ['Tar Pit', '+Implosion!', 'Ending bog collapses violently inward, crushing trapped packs!'],
    ['Obsidian Mud', '+Stone Orbit ×2', '2 heavy orbiting monoliths smash through nearby foes.'],
    ['Sunken Rift', '+Stone Shards ×3', 'Collapsing mire shatters 3 razor stone chunks outward.'],
    ['Bog Crusher', '+Cripple Slow', 'Maximum slow trap locks elite enemies in place.'],
    ['Abyssal Fen', '+Stone Orbit ×3', '3 orbiting monoliths guard your perimeter.'],
    ['Quake Swamp', '+Massive Mire', 'Huge tectonic swamp dominating the arena floor.'],
    ['Primordial Bog', '+Stone Shards ×5', 'Every seismic pulse flings 5 jagged rock splinters.'],
    ['Titan Marsh', '+Stone Orbit ×4', '4 towering stone monoliths orbiting continuously.'],
    ['Tectonic Abyssal Mire', 'Lv.20 GRAND APEX', 'Colossal gravity-crushing bog with implosion, clay volleys, and 4 orbiting stone pillars.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2;
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = [];
    if (lv >= 6) mutations.push('seismic_aftershock');
    if (lv >= 8) mutations.push('storm_spitter');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('gravity_implosion');
    if (lv >= 14) mutations.push('frost_shatter');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'zone',
      targeting: 'densest',
      primaryElement: 'E',
      primaryHex: isApex ? '#65a30d' : lv >= 10 ? '#84cc16' : '#a3e635',
      lightHex: '#d97706',
      damage: Math.round(20 * Math.pow(1.128, lv - 2)),
      cooldownMs: Math.max(1020, 1740 - (lv - 2) * 38),
      projectileCount: 1,
      spreadRad: 0,
      speed: 0,
      range: 470 + (lv - 2) * 12,
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(215, 120 + (lv - 2) * 5),
      knockback: 55 + (lv - 2) * 6,
      burnDps: 0,
      burnSec: 0,
      slowFactor: Math.min(0.76, 0.54 + (lv - 2) * 0.012),
      slowSec: Math.min(4.2, 2.2 + (lv - 2) * 0.11),
      zoneDurationSec: Math.min(6.6, 4.1 + (lv - 2) * 0.14),
      zoneTickSec: Math.max(0.24, 0.4 - (lv - 2) * 0.008),
      pullForce: Math.min(185, 52 + (lv - 2) * 7),
      mutations,
      aftershock: lv >= 6,
      stormSpit: lv >= 8,
      orbitCount: lv >= 19 ? 4 : lv >= 16 ? 3 : lv >= 13 ? 2 : lv >= 10 ? 1 : 0,
      shatterCount: lv >= 18 ? 5 : lv >= 14 ? 3 : 0,
    };
  });
}

function buildSquallLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Squall', 'Cryo-Arc ×4', 'Crackling cryo-lightning that arcs across 4 foes and chills every hit.'],
    ['Chill Spark', '+Longer Arc', 'Lightning leaps farther across spread-out packs.'],
    ['Frost Spark', '+Deep Chill', 'Stronger freezing chill slows every shocked target.'],
    ['Rime Bolt', '+Fast Cast', 'Snappier storm discharge cadence.'],
    ['Storm Surge', '+Chain ×5', 'Cryo-lightning jumps across 5 enemies per cast!'],
    ['Hail Static', '+Splash Shock', 'Wider freezing thunder pop around every struck foe.'],
    ['Ice Conduit', '+Ice Shatter ×3', 'Primary lightning target shatters 3 razor frost splinters!'],
    ['Cryo Flash', '+High Voltage', 'Sharper burst voltage with brisk recharge.'],
    ['Monsoon Arc', '+Storm Prism ×1', 'Awakens 1 orbiting cryo-volt prism guarding you.'],
    ['Gale Freeze', '+Chain ×6', 'High-voltage storm chains across 6 enemies at once!'],
    ['Blizzard Volt', '+Aftershock', 'Thunder strikes trigger delayed glacial shockwaves.'],
    ['Sleet Coil', '+Ice Shatter ×4', 'Freezing arcs burst 4 ice splinters outward.'],
    ['Cryo Tempest', '+Storm Prism ×2', '2 orbiting storm prisms sweep around you.'],
    ['Glacial Static', '+Rapid Surge', 'Blistering lightning cast rhythm across waves.'],
    ['Polar Lightning', '+Ice Shatter ×5', '5 piercing frost shards explode from struck targets.'],
    ['Permafrost Arc', '+Deep Freeze', 'Extreme cryo slow freezes hordes mid-charge.'],
    ['Arctic Supercell', '+Storm Prism ×3', '3 orbiting cryo-volt prisms + rapid 6-chain lightning.'],
    ['Tempest Eye', '+Ice Shatter ×6', 'Full 6-shard radial frost shatter on discharge.'],
    ['Maelstrom Conduit', 'Lv.20 GRAND APEX', 'Supersonic 6-chain Arctic Maelstrom with glacial aftershocks, 6-way ice shatter, and triple prism halo.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2;
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = ['chain_arc'];
    if (lv >= 8) mutations.push('frost_shatter');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('seismic_aftershock');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'chain',
      targeting: 'nearest',
      primaryElement: 'W',
      primaryHex: isApex ? '#06b6d4' : lv >= 10 ? '#14b8a6' : '#2dd4bf',
      lightHex: '#a5f3fc',
      damage: Math.round(32 * Math.pow(1.126, lv - 2)),
      cooldownMs: Math.max(330, 640 - (lv - 2) * 17),
      projectileCount: 1,
      spreadRad: 0,
      speed: 0,
      range: Math.min(720, 490 + (lv - 2) * 13),
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(92, 48 + (lv - 2) * 2),
      knockback: 60 + (lv - 2) * 4,
      burnDps: 0,
      burnSec: 0,
      slowFactor: Math.min(0.75, 0.44 + (lv - 2) * 0.017),
      slowSec: Math.min(4.2, 2.2 + (lv - 2) * 0.11),
      zoneDurationSec: 0,
      zoneTickSec: 0,
      pullForce: 0,
      mutations,
      chainCount: lv >= 11 ? 6 : lv >= 6 ? 5 : 4,
      shatterCount: lv >= 19 ? 6 : lv >= 16 ? 5 : lv >= 13 ? 4 : lv >= 8 ? 3 : 0,
      orbitCount: lv >= 18 ? 3 : lv >= 14 ? 2 : lv >= 10 ? 1 : 0,
      aftershock: lv >= 12,
    };
  });
}

function buildSandstormLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Sandstorm', 'Hunting Cyclone', 'Roaring grit cyclone that hunts packs and drags foes inward.'],
    ['Dust Swirl', '+Faster Hunt', 'Cyclone glides faster toward dense enemy clusters.'],
    ['Dust Devil', '+Stronger Pull', 'Fiercer vortex suction drags enemies straight into the eye.'],
    ['Grit Squall', '+Longer Cyclone', 'Sandstorm swirls longer across the battlefield.'],
    ['Dune Cyclone', '+Storm Erupt', 'Spinning cyclone flings razor grit blades outward!'],
    ['Desert Wind', '+Wider Eye', 'Broader swirling storm envelopes larger hordes.'],
    ['Sirocco', '+Aftershock', 'Sandstorm ticks trigger heavy seismic grit shockwaves.'],
    ['Shifting Sands', '+Heavy Slow', 'Blinding grit slows foes trapped in the funnel.'],
    ['Desert Maelstrom', '+Sand Blade ×1', 'Awakens 1 orbiting razor sand glaive around you.'],
    ['Quartz Gale', '+Stronger Vortex', 'High-pressure funnel locks waves in the cyclone core.'],
    ['Glass Tornado', '+Implosion!', 'Dissipating tornado implodes in a shattering gravity blast!'],
    ['Static Dune', '+Static Arc ×3', 'Friction sparks discharge 3-target desert lightning!'],
    ['Haboob', '+Grit Shards ×4', 'Cyclone eruptions shatter 4 razor quartz splinters.'],
    ['Grit Tempest', '+Sand Blade ×2', '2 orbiting desert glaives slice enemies near you.'],
    ['Obsidian Cyclone', '+Static Arc ×4', 'Charged obsidian dust chains lightning across 4 foes.'],
    ['Wasteland Eye', '+Massive Vortex', 'Colossal storm funnel sweeping whole lanes clean.'],
    ['Eye of the Wastes', '+Sand Blade ×3', '3 orbiting glaives + rapid cyclone recasts.'],
    ['Sand Sovereign', '+Grit Shards ×6', 'Every storm burst fires 6 piercing quartz blades.'],
    ['Singularity Sandstorm', 'Lv.20 GRAND APEX', 'Colossal hunting singularity vortex with gravity implosion, desert arcs, and triple sand glaives.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 2;
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = [];
    if (lv >= 6) mutations.push('storm_spitter');
    if (lv >= 8) mutations.push('seismic_aftershock');
    if (lv >= 10) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('gravity_implosion');
    if (lv >= 13) mutations.push('chain_arc');
    if (lv >= 14) mutations.push('frost_shatter');

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'vortex',
      targeting: 'densest',
      primaryElement: 'E',
      primaryHex: isApex ? '#d97706' : lv >= 10 ? '#eab308' : '#f4c258',
      lightHex: '#fde68a',
      damage: Math.round(18 * Math.pow(1.128, lv - 2)),
      cooldownMs: Math.max(1020, 1760 - (lv - 2) * 40),
      projectileCount: 1,
      spreadRad: 0,
      speed: Math.min(140, 68 + (lv - 2) * 4),
      range: 480 + (lv - 2) * 12,
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(205, 116 + (lv - 2) * 5),
      knockback: 0,
      burnDps: 0,
      burnSec: 0,
      slowFactor: Math.min(0.62, 0.32 + (lv - 2) * 0.016),
      slowSec: 1.3,
      zoneDurationSec: Math.min(6.4, 3.9 + (lv - 2) * 0.14),
      zoneTickSec: Math.max(0.18, 0.26 - (lv - 2) * 0.004),
      pullForce: Math.min(255, 175 + (lv - 2) * 4.5),
      mutations,
      stormSpit: lv >= 6,
      aftershock: lv >= 8,
      orbitCount: lv >= 18 ? 3 : lv >= 15 ? 2 : lv >= 10 ? 1 : 0,
      chainCount: lv >= 16 ? 4 : lv >= 13 ? 3 : 0,
      shatterCount: lv >= 19 ? 6 : lv >= 14 ? 4 : 0,
    };
  });
}

function buildIronSpearLadder(): EvolutionLevelDef[] {
  const rows = [
    ['Iron Spear', 'Sovereign Rail', '4-element sovereign spear that impales entire lines with shockwave wakes.'],
    ['Steel Javelin', '+Faster Thrust', 'Higher velocity rail spear with tighter recharge rhythm.'],
    ['Tempered Lance', '+Ember Wake', 'Flight path detonates blazing elemental wake blasts.'],
    ['Forged Pike', '+Chain ×3', 'Impaling strikes discharge 3-target prismatic lightning.'],
    ['Twin Rail-Spear', '+Twin Volley ×2', 'Hurls 2 parallel sovereign spears tearing across the horde!'],
    ['Aegis Spear', '+Aftershock', 'Piercing strikes trigger delayed seismic shockwaves.'],
    ['Runic Javelin', '+Orbit Guard ×1', 'Awakens 1 orbiting sovereign glaive guarding you.'],
    ['Storm Pike', '+Chain ×4', 'Prismatic lightning leaps across 4 foes per volley.'],
    ['Astral Halberd', '+Shatter ×4', 'Impacts fracture into 4 elemental shards outward!'],
    ['Titan Lance', '+Orbit Guard ×2', '2 sovereign glaives circle you while spears impale lines.'],
    ['Tri-Spear Volley', '+Triple Volley ×3', 'Fires a sweeping fan of 3 sovereign rail spears!'],
    ['Starforged Pike', '+Pyre Burst', 'Every impale triggers explosive pyre rings + frost chill.'],
    ['Celestial Pike', '+Chain ×5', '5-target celestial lightning arcs from every spear hit.'],
    ['Valkyrie Rail', '+Orbit Guard ×3', '3 orbiting celestial glaives shield you continuously.'],
    ['Heaven-Piercer', '+Quad Volley ×4', 'Unleashes 4 blinding rail-spears across the entire screen!'],
    ['Omni-Lance', '+Shatter ×6', 'Impales erupt 6 prismatic shards in a full ring.'],
    ['Sovereign Astral Lance', 'Lv.20 GRAND APEX', '4-spear Astral Rail Volley with Chain ×5, 6-way shatter, wake blasts, and triple sovereign halo.'],
  ] as const;

  return rows.map(([name, perkTag, summary], idx) => {
    const lv = idx + 4; // Lv.4 -> Lv.20
    const isApex = lv === 20;
    const mutations: SpellMutationId[] = ['trail_eruption', 'chain_arc', 'seismic_aftershock'];
    if (lv >= 10) mutations.push('orbit_satellites');
    if (lv >= 12) mutations.push('frost_shatter');
    if (lv >= 15) mutations.push('cinder_nova');

    const projCount = lv >= 18 ? 4 : lv >= 14 ? 3 : lv >= 8 ? 2 : 1;

    return {
      level: lv,
      name,
      perkTag,
      summary,
      archetype: 'spear',
      targeting: 'nearest',
      primaryElement: 'E',
      primaryHex: isApex ? '#fbbf24' : lv >= 12 ? '#f59e0b' : '#f4c258',
      lightHex: '#fff7e8',
      damage: Math.round(138 * Math.pow(1.124, lv - 4)),
      cooldownMs: Math.max(430, 780 - (lv - 4) * 21),
      projectileCount: projCount,
      spreadRad: projCount > 1 ? 0.18 + (projCount - 1) * 0.09 : 0,
      speed: Math.min(980, 850 + (lv - 4) * 8),
      range: Math.min(860, 660 + (lv - 4) * 12),
      pierce: 99,
      bounces: 0,
      aoeRadius: Math.min(92, 56 + (lv - 4) * 2),
      knockback: Math.min(440, 340 + (lv - 4) * 6),
      burnDps: Math.round(28 * Math.pow(1.12, lv - 4)),
      burnSec: Math.min(5.0, 3.2 + (lv - 4) * 0.11),
      slowFactor: Math.min(0.62, 0.36 + (lv - 4) * 0.016),
      slowSec: Math.min(3.8, 1.8 + (lv - 4) * 0.12),
      zoneDurationSec: 0,
      zoneTickSec: 0,
      pullForce: 0,
      mutations,
      trailErupt: true,
      aftershock: true,
      chainCount: lv >= 16 ? 5 : lv >= 11 ? 4 : 3,
      orbitCount: lv >= 17 ? 3 : lv >= 13 ? 2 : lv >= 10 ? 1 : 0,
      shatterCount: lv >= 19 ? 6 : lv >= 12 ? 4 : 0,
    };
  });
}

export const HYBRID_LADDERS: readonly HybridLadderMeta[] = [
  {
    key: 'F:1|Wi:1',
    baseCounts: { F: 1, W: 0, E: 0, Wi: 1 },
    requirementLabel: 'Fire + Wind',
    startLevel: 2,
    title: 'Flame Lance',
    apexName: 'Solaris Astral Hyperbeam',
    primaryElement: 'F',
    primaryHex: '#ff7b3b',
    lightHex: '#fef08a',
    levels: buildFlameLanceLadder(),
  },
  {
    key: 'E:1|F:1',
    baseCounts: { F: 1, W: 0, E: 1, Wi: 0 },
    requirementLabel: 'Fire + Earth',
    startLevel: 2,
    title: 'Magma',
    apexName: 'Cataclysmic Volcano',
    primaryElement: 'F',
    primaryHex: '#ea580c',
    lightHex: '#facc15',
    levels: buildMagmaLadder(),
  },
  {
    key: 'F:1|W:1',
    baseCounts: { F: 1, W: 1, E: 0, Wi: 0 },
    requirementLabel: 'Fire + Water',
    startLevel: 2,
    title: 'Steam',
    apexName: 'Abyssal Geyser Cataclysm',
    primaryElement: 'W',
    primaryHex: '#fb923c',
    lightHex: '#bae6fd',
    levels: buildSteamLadder(),
  },
  {
    key: 'E:1|W:1',
    baseCounts: { F: 0, W: 1, E: 1, Wi: 0 },
    requirementLabel: 'Earth + Water',
    startLevel: 2,
    title: 'Mud',
    apexName: 'Tectonic Abyssal Mire',
    primaryElement: 'E',
    primaryHex: '#84cc16',
    lightHex: '#d97706',
    levels: buildMudLadder(),
  },
  {
    key: 'W:1|Wi:1',
    baseCounts: { F: 0, W: 1, E: 0, Wi: 1 },
    requirementLabel: 'Water + Wind',
    startLevel: 2,
    title: 'Squall',
    apexName: 'Maelstrom Conduit',
    primaryElement: 'W',
    primaryHex: '#2dd4bf',
    lightHex: '#a5f3fc',
    levels: buildSquallLadder(),
  },
  {
    key: 'E:1|Wi:1',
    baseCounts: { F: 0, W: 0, E: 1, Wi: 1 },
    requirementLabel: 'Earth + Wind',
    startLevel: 2,
    title: 'Sandstorm',
    apexName: 'Singularity Sandstorm',
    primaryElement: 'E',
    primaryHex: '#f4c258',
    lightHex: '#fde68a',
    levels: buildSandstormLadder(),
  },
  {
    key: 'E:1|F:1|W:1|Wi:1',
    baseCounts: { F: 1, W: 1, E: 1, Wi: 1 },
    requirementLabel: 'All 4 Elements',
    startLevel: 4,
    title: 'Iron Spear',
    apexName: 'Sovereign Astral Lance',
    primaryElement: 'E',
    primaryHex: '#f4c258',
    lightHex: '#fff7e8',
    levels: buildIronSpearLadder(),
  },
];

export const HYBRID_LADDER_MAP: ReadonlyMap<string, HybridLadderMeta> = new Map(
  HYBRID_LADDERS.map((h) => [h.key, h])
);

function makePureSpec(el: ElementId, levelDef: EvolutionLevelDef, actualMass: number): SpellSpec {
  const counts = singleElementCounts(el);
  counts[el] = actualMass;
  const tier = tierFromMass(actualMass);
  const nextTierMass = requiredMassForTier(tier + 1);
  const { diversityBonusPct, pureResonancePct, isPurePath, saturatedElements } =
    computeBalanceMetrics(counts);

  const extraLevels = Math.max(0, actualMass - MAX_EVOLUTION_LEVEL);
  const endlessMult = Math.pow(1.11, extraLevels);

  const mutations = [...levelDef.mutations];
  const chainCount = levelDef.chainCount ?? 0;
  const shatterCount = levelDef.shatterCount ?? 0;
  const orbitCount = levelDef.orbitCount ?? 0;
  const meteorCount = levelDef.meteorCount ?? 0;
  const homingStrength = levelDef.homingStrength ?? 0;
  const boomerang = levelDef.boomerang ?? false;
  const aftershock = levelDef.aftershock ?? false;
  const stormSpit = levelDef.stormSpit ?? false;
  const trailErupt = levelDef.trailErupt ?? false;

  const displayName =
    extraLevels > 0 ? `${levelDef.name} +${extraLevels}` : levelDef.name;
  const prevName =
    levelDef.level > 1 ? PURE_LADDERS[el][levelDef.level - 2].name : 'Base Element';

  return {
    key: multisetKey(counts),
    name: displayName,
    counts,
    mass: actualMass,
    tier,
    nextTierMass,
    primaryElement: el,
    archetype: levelDef.archetype,
    targeting: levelDef.targeting,
    authored: actualMass <= MAX_EVOLUTION_LEVEL,
    isCoreTree: actualMass <= MAX_EVOLUTION_LEVEL,
    requirementLabel:
      levelDef.level === 1
        ? 'Base Element'
        : `${prevName} + ${BASE_ELEMENTS[el].name}`,
    evolutionTitle: `Lv.${actualMass} · ${levelDef.perkTag}`,
    summary: levelDef.summary,
    primaryHex: levelDef.primaryHex,
    lightHex: levelDef.lightHex,
    tint: hexToInt(levelDef.primaryHex),
    damage: Math.round(levelDef.damage * endlessMult),
    cooldownMs: Math.max(240, Math.round(levelDef.cooldownMs * Math.pow(0.985, extraLevels))),
    projectileCount: levelDef.projectileCount,
    spreadRad: levelDef.spreadRad,
    speed: levelDef.speed,
    range: levelDef.range,
    pierce: levelDef.pierce,
    bounces: levelDef.bounces,
    aoeRadius: Math.min(230, Math.round(levelDef.aoeRadius * (1 + extraLevels * 0.03))),
    knockback: levelDef.knockback,
    burnDps: Math.round(levelDef.burnDps * endlessMult),
    burnSec: levelDef.burnSec,
    slowFactor: levelDef.slowFactor,
    slowSec: levelDef.slowSec,
    zoneDurationSec: levelDef.zoneDurationSec,
    zoneTickSec: levelDef.zoneTickSec,
    pullForce: levelDef.pullForce,
    mutations,
    mutationLabels: buildMutationLabels({
      archetype: levelDef.archetype,
      mutations,
      chainCount,
      shatterCount,
      orbitCount,
      meteorCount,
      homingStrength,
      boomerang,
      aftershock,
      stormSpit,
      trailErupt,
    }),
    chainCount,
    shatterCount,
    orbitCount,
    meteorCount,
    homingStrength,
    boomerang,
    aftershock,
    stormSpit,
    trailErupt,
    diversityBonusPct,
    pureResonancePct,
    isPurePath,
    lineageKey: el,
    graftedTraits: [],
    dragonScale: levelDef.dragonScale,
    saturatedElements,
  };
}

function makeHybridFoundationSpec(meta: HybridLadderMeta): SpellSpec {
  const levelDef = meta.levels[0];
  const counts = { ...meta.baseCounts };
  const mass = totalMass(counts);
  const tier = tierFromMass(mass);
  const nextTierMass = requiredMassForTier(tier + 1);
  const { diversityBonusPct, pureResonancePct, isPurePath, saturatedElements } =
    computeBalanceMetrics(counts);
  const mutations = [...levelDef.mutations];
  const chainCount = levelDef.chainCount ?? 0;
  const shatterCount = levelDef.shatterCount ?? 0;
  const orbitCount = levelDef.orbitCount ?? 0;
  const meteorCount = levelDef.meteorCount ?? 0;
  const homingStrength = levelDef.homingStrength ?? 0;
  const boomerang = levelDef.boomerang ?? false;
  const aftershock = levelDef.aftershock ?? false;
  const stormSpit = levelDef.stormSpit ?? false;
  const trailErupt = levelDef.trailErupt ?? false;

  return {
    key: meta.key,
    name: levelDef.name,
    counts,
    mass,
    tier,
    nextTierMass,
    primaryElement: levelDef.primaryElement,
    archetype: levelDef.archetype,
    targeting: levelDef.targeting,
    authored: true,
    isCoreTree: true,
    requirementLabel: meta.requirementLabel,
    evolutionTitle: `Lv.${mass} Hybrid · ${levelDef.perkTag}`,
    summary: levelDef.summary,
    primaryHex: levelDef.primaryHex,
    lightHex: levelDef.lightHex,
    tint: hexToInt(levelDef.primaryHex),
    damage: levelDef.damage,
    cooldownMs: levelDef.cooldownMs,
    projectileCount: levelDef.projectileCount,
    spreadRad: levelDef.spreadRad,
    speed: levelDef.speed,
    range: levelDef.range,
    pierce: levelDef.pierce,
    bounces: levelDef.bounces,
    aoeRadius: levelDef.aoeRadius,
    knockback: levelDef.knockback,
    burnDps: levelDef.burnDps,
    burnSec: levelDef.burnSec,
    slowFactor: levelDef.slowFactor,
    slowSec: levelDef.slowSec,
    zoneDurationSec: levelDef.zoneDurationSec,
    zoneTickSec: levelDef.zoneTickSec,
    pullForce: levelDef.pullForce,
    mutations,
    mutationLabels: buildMutationLabels({
      archetype: levelDef.archetype,
      mutations,
      chainCount,
      shatterCount,
      orbitCount,
      meteorCount,
      homingStrength,
      boomerang,
      aftershock,
      stormSpit,
      trailErupt,
    }),
    chainCount,
    shatterCount,
    orbitCount,
    meteorCount,
    homingStrength,
    boomerang,
    aftershock,
    stormSpit,
    trailErupt,
    diversityBonusPct,
    pureResonancePct,
    isPurePath,
    lineageKey: meta.key,
    graftedTraits: [],
    saturatedElements,
  };
}

// Complete Core Catalog: All 4x20 Pure Levels (80) + All 7 Hybrid Foundations
const PURE_CORE_SPECS: SpellSpec[] = ELEMENT_ORDER.flatMap((el) =>
  PURE_LADDERS[el].map((def) => makePureSpec(el, def, def.level))
);

export const HYBRID_FOUNDATION_SPECS: readonly SpellSpec[] =
  HYBRID_LADDERS.map(makeHybridFoundationSpec);

export const CORE_SPELLS: readonly SpellSpec[] = [
  ...PURE_CORE_SPECS,
  ...HYBRID_FOUNDATION_SPECS,
];

export const CORE_SPELL_MAP: ReadonlyMap<string, SpellSpec> = new Map(
  CORE_SPELLS.map((s) => [s.key, s])
);

export const PURE_PATH_KEYS: Record<ElementId, readonly string[]> = {
  F: PURE_LADDERS.F.map((d) => `F:${d.level}`),
  W: PURE_LADDERS.W.map((d) => `W:${d.level}`),
  E: PURE_LADDERS.E.map((d) => `E:${d.level}`),
  Wi: PURE_LADDERS.Wi.map((d) => `Wi:${d.level}`),
};

function isElementId(s: string | undefined): s is ElementId {
  return s === 'F' || s === 'W' || s === 'E' || s === 'Wi';
}

function containsCounts(outer: ElementCounts, inner: ElementCounts): boolean {
  return (
    outer.F >= inner.F &&
    outer.W >= inner.W &&
    outer.E >= inner.E &&
    outer.Wi >= inner.Wi
  );
}

/**
 * Deterministic Primary Parent Picker (CRITICAL FIX for click-order bugs!):
 *
 * When merging any two spells A and B (e.g., Lv.1 Water + Lv.7 Flame Lance OR Lv.7 Flame Lance + Lv.1 Water):
 * 1. The HIGHER-LEVEL spell ALWAYS wins as the Primary Base lineage!
 *    A Lv.1 orb can NEVER overwrite a Lv.7 Flame Lance regardless of click order!
 * 2. If both spells have EQUAL mass, a named Hybrid beats a pure base (unless both are hybrids,
 *    in which case slotA wins so the player's Swap A/B toggle works deterministically).
 */
export function pickPrimaryParent<
  T extends Pick<SpellSpec, 'key' | 'lineageKey' | 'counts' | 'primaryElement'>
>(slotA: T, slotB: T): { primary: T; secondary: T; swapped: boolean } {
  const massA = totalMass(slotA.counts);
  const massB = totalMass(slotB.counts);

  if (massB > massA) {
    return { primary: slotB, secondary: slotA, swapped: true };
  }
  if (massA > massB) {
    return { primary: slotA, secondary: slotB, swapped: false };
  }

  // Equal mass: prefer specialized Hybrid over single-element if only one is a Hybrid
  const aIsHybrid = Boolean(slotA.lineageKey && HYBRID_LADDER_MAP.has(slotA.lineageKey));
  const bIsHybrid = Boolean(slotB.lineageKey && HYBRID_LADDER_MAP.has(slotB.lineageKey));
  if (bIsHybrid && !aIsHybrid) {
    return { primary: slotB, secondary: slotA, swapped: true };
  }
  return { primary: slotA, secondary: slotB, swapped: false };
}

const INFUSION_EPITHET: Record<ElementId, string> = {
  F: 'Blazing',
  W: 'Frost',
  E: 'Runic',
  Wi: 'Storm',
};

/**
 * Apply incremental off-element grafted traits ("Ekstra Özellik") cleanly on top
 * of ANY spell without EVER altering its core archetype, attack style, or lineage!
 */
function applyOffElementTraits(
  extraOff: ElementCounts,
  archetype: SpellArchetype,
  state: {
    mutationSet: Set<SpellMutationId>;
    chainCount: number;
    shatterCount: number;
    orbitCount: number;
    meteorCount: number;
    homingStrength: number;
    aftershock: boolean;
    stormSpit: boolean;
    trailErupt: boolean;
  }
): string[] {
  const graftedTraits: string[] = [];

  if (extraOff.F > 0) {
    if (extraOff.F === 1) {
      graftedTraits.push('+Fire: Ignite Burn');
    } else if (extraOff.F === 2) {
      state.mutationSet.add('cinder_nova');
      graftedTraits.push('+Fire ×2: Pyre Burst');
    } else if (extraOff.F === 3) {
      state.mutationSet.add('cinder_nova');
      state.trailErupt = true;
      state.mutationSet.add('trail_eruption');
      graftedTraits.push('+Fire ×3: Ember Wake');
    } else {
      state.mutationSet.add('cinder_nova');
      state.trailErupt = true;
      state.mutationSet.add('trail_eruption');
      if (archetype === 'meteor') {
        state.meteorCount = Math.min(5, Math.max(2, state.meteorCount) + 1);
      }
      if (archetype === 'zone' || archetype === 'vortex') {
        state.stormSpit = true;
        state.mutationSet.add('storm_spitter');
      }
      graftedTraits.push(`+Fire ×${extraOff.F}: Solar Inferno`);
    }
  }

  if (extraOff.W > 0) {
    if (extraOff.W === 1) {
      graftedTraits.push('+Water: Frost Chill');
    } else if (extraOff.W === 2) {
      state.shatterCount = Math.min(6, Math.max(2, state.shatterCount + 2));
      state.mutationSet.add('frost_shatter');
      graftedTraits.push('+Water ×2: Ice Shatter');
    } else if (extraOff.W === 3) {
      state.shatterCount = Math.min(6, Math.max(4, state.shatterCount + 2));
      state.mutationSet.add('frost_shatter');
      graftedTraits.push('+Water ×3: Crystal Surge');
    } else {
      state.shatterCount = Math.min(6, Math.max(5, state.shatterCount + 3));
      state.mutationSet.add('frost_shatter');
      graftedTraits.push(`+Water ×${extraOff.W}: Permafrost`);
    }
  }

  if (extraOff.E > 0) {
    if (extraOff.E === 1) {
      graftedTraits.push('+Earth: Stone Weight');
    } else if (extraOff.E === 2) {
      state.aftershock = true;
      state.mutationSet.add('seismic_aftershock');
      graftedTraits.push('+Earth ×2: Aftershock');
    } else if (extraOff.E === 3) {
      state.aftershock = true;
      state.orbitCount = Math.min(5, Math.max(1, state.orbitCount + 1));
      state.mutationSet.add('seismic_aftershock');
      state.mutationSet.add('orbit_satellites');
      graftedTraits.push('+Earth ×3: Runic Guard');
    } else {
      state.aftershock = true;
      state.orbitCount = Math.min(
        5,
        Math.max(2, state.orbitCount + Math.min(3, Math.floor(extraOff.E / 2)))
      );
      state.mutationSet.add('seismic_aftershock');
      state.mutationSet.add('orbit_satellites');
      graftedTraits.push(`+Earth ×${extraOff.E}: Obsidian Guard`);
    }
  }

  if (extraOff.Wi > 0) {
    if (extraOff.Wi === 1) {
      graftedTraits.push('+Wind: Gale Haste');
    } else if (extraOff.Wi === 2) {
      if (archetype === 'beam') {
        state.mutationSet.add('split_beam');
        graftedTraits.push('+Wind ×2: Prism Split');
      } else if (archetype === 'zone' || archetype === 'vortex') {
        state.stormSpit = true;
        state.mutationSet.add('storm_spitter');
        graftedTraits.push('+Wind ×2: Storm Erupt');
      } else {
        state.homingStrength = Math.min(4.2, Math.max(2.2, state.homingStrength + 1.1));
        state.mutationSet.add('homing');
        graftedTraits.push('+Wind ×2: Wind Guidance');
      }
    } else if (extraOff.Wi === 3) {
      state.chainCount = Math.min(6, Math.max(2, state.chainCount + 2));
      state.mutationSet.add('chain_arc');
      if (archetype === 'beam') state.mutationSet.add('split_beam');
      graftedTraits.push('+Wind ×3: Static Arc');
    } else {
      state.chainCount = Math.min(6, Math.max(4, state.chainCount + Math.min(4, extraOff.Wi - 1)));
      state.mutationSet.add('chain_arc');
      if (archetype === 'beam') state.mutationSet.add('split_beam');
      graftedTraits.push(`+Wind ×${extraOff.Wi}: Tempest Conduit`);
    }
  }

  return graftedTraits;
}

/**
 * Resolve a Hybrid Ladder spell at ANY level from Lv.2/Lv.4 up to Lv.20+ (and endless Lv.21+)!
 * Preserves the Hybrid's exact archetype, visuals, and 20-level progression while smoothly
 * grafting any off-element traits (e.g. Lv.7 Flame Lance + Water -> Lv.8 Twin-Flare + Frost Chill!).
 */
function buildHybridLadderSpec(
  meta: HybridLadderMeta,
  counts: ElementCounts,
  sessionCache: Map<string, SpellSpec>
): SpellSpec {
  const key = multisetKey(counts);
  const mass = totalMass(counts);
  const cacheKey = `hybrid:${meta.key}=>${key}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) return cached;

  const clampedLv = Math.max(meta.startLevel, Math.min(MAX_EVOLUTION_LEVEL, mass));
  const stageIdx = Math.max(
    0,
    Math.min(meta.levels.length - 1, clampedLv - meta.startLevel)
  );
  const levelDef = meta.levels[stageIdx];
  const extraEndless = Math.max(0, mass - MAX_EVOLUTION_LEVEL);
  const endlessMult = Math.pow(1.11, extraEndless);

  const tier = tierFromMass(mass);
  const nextTierMass = requiredMassForTier(tier + 1);
  const { diversityBonusPct, pureResonancePct, isPurePath, saturatedElements } =
    computeBalanceMetrics(counts);

  // Off-elements = elements NOT part of this Hybrid's base recipe!
  // Example: For Flame Lance (F+Wi), Water (W) and Earth (E) are off-elements that graft extra traits!
  // For Iron Spear (all 4), any element with count >= 2 grants extra stacked affinity perks.
  const isFourEl = meta.startLevel >= 4;
  const extraOff: ElementCounts = {
    F: isFourEl ? Math.max(0, counts.F - 1) : meta.baseCounts.F === 0 ? counts.F : 0,
    W: isFourEl ? Math.max(0, counts.W - 1) : meta.baseCounts.W === 0 ? counts.W : 0,
    E: isFourEl ? Math.max(0, counts.E - 1) : meta.baseCounts.E === 0 ? counts.E : 0,
    Wi: isFourEl ? Math.max(0, counts.Wi - 1) : meta.baseCounts.Wi === 0 ? counts.Wi : 0,
  };

  const state = {
    mutationSet: new Set<SpellMutationId>(levelDef.mutations),
    chainCount: levelDef.chainCount ?? 0,
    shatterCount: levelDef.shatterCount ?? 0,
    orbitCount: levelDef.orbitCount ?? 0,
    meteorCount: levelDef.meteorCount ?? 0,
    homingStrength: levelDef.homingStrength ?? 0,
    aftershock: levelDef.aftershock ?? false,
    stormSpit: levelDef.stormSpit ?? false,
    trailErupt: levelDef.trailErupt ?? false,
  };

  const graftedTraits = applyOffElementTraits(extraOff, levelDef.archetype, state);

  // Diversity synergy reward for mixing off-elements into a hybrid
  const baseDiv = diversityMultiplier(meta.baseCounts);
  const curDiv = diversityMultiplier(counts);
  const divBoost = Math.max(1, curDiv / baseDiv);

  const damage = Math.round(
    levelDef.damage *
      endlessMult *
      divBoost *
      (1 + extraOff.F * 0.03 + extraOff.E * 0.025)
  );
  const cooldownMs = Math.max(
    240,
    Math.round(
      levelDef.cooldownMs *
        Math.pow(0.985, extraEndless) *
        Math.max(0.74, 1 - extraOff.Wi * 0.04)
    )
  );
  const aoeRadius = Math.min(
    230,
    Math.round(levelDef.aoeRadius * (1 + extraOff.E * 0.04 + extraOff.W * 0.03 + extraEndless * 0.02))
  );
  const knockback = Math.min(460, Math.round(levelDef.knockback + extraOff.E * 28));

  const burnDps =
    levelDef.burnDps > 0 || extraOff.F > 0
      ? Math.round((levelDef.burnDps + extraOff.F * 11) * endlessMult)
      : 0;
  const burnSec =
    burnDps > 0 ? Math.min(5.2, Math.max(levelDef.burnSec, 2.2) + extraOff.F * 0.25) : 0;

  const slowFactor =
    levelDef.slowFactor > 0 || extraOff.W > 0
      ? Math.min(0.76, Math.max(levelDef.slowFactor, 0.28) + extraOff.W * 0.06)
      : 0;
  const slowSec =
    slowFactor > 0 ? Math.min(4.6, Math.max(levelDef.slowSec, 1.8) + extraOff.W * 0.25) : 0;

  // Determine tasteful epithet only if an off-element has >= 2 stacks (and never for Iron Spear)
  let topOffEl: ElementId | null = null;
  let topOffVal = 0;
  if (!isFourEl) {
    for (const el of ELEMENT_ORDER) {
      if (extraOff[el] > topOffVal) {
        topOffVal = extraOff[el];
        topOffEl = el;
      }
    }
  }

  let name = extraEndless > 0 ? `${levelDef.name} +${extraEndless}` : levelDef.name;
  if (topOffEl && topOffVal >= 2) {
    name = `${INFUSION_EPITHET[topOffEl]} ${name}`;
  }

  const mutations = Array.from(state.mutationSet);
  const mutationLabels = buildMutationLabels({
    archetype: levelDef.archetype,
    mutations,
    chainCount: state.chainCount,
    shatterCount: state.shatterCount,
    orbitCount: state.orbitCount,
    meteorCount: state.meteorCount,
    homingStrength: state.homingStrength,
    boomerang: levelDef.boomerang ?? false,
    aftershock: state.aftershock,
    stormSpit: state.stormSpit,
    trailErupt: state.trailErupt,
  });

  const evolutionTitle =
    graftedTraits.length > 0
      ? `Lv.${mass} · ${levelDef.perkTag} · ${graftedTraits[graftedTraits.length - 1]}`
      : `Lv.${mass} · ${levelDef.perkTag}`;

  const summary =
    graftedTraits.length > 0
      ? `${levelDef.summary} Infused: ${graftedTraits.join(', ')}.`
      : levelDef.summary;

  const spec: SpellSpec = {
    key,
    name,
    counts: { ...counts },
    mass,
    tier,
    nextTierMass,
    primaryElement: levelDef.primaryElement,
    archetype: levelDef.archetype,
    targeting: levelDef.targeting,
    authored: graftedTraits.length === 0 && mass <= MAX_EVOLUTION_LEVEL,
    isCoreTree: mass === meta.startLevel && key === meta.key,
    requirementLabel:
      mass === meta.startLevel
        ? meta.requirementLabel
        : `${meta.title} Path · Lv.${mass}`,
    evolutionTitle,
    summary,
    primaryHex: levelDef.primaryHex,
    lightHex: topOffEl ? BASE_ELEMENTS[topOffEl].lightHex : levelDef.lightHex,
    tint: hexToInt(levelDef.primaryHex),
    damage,
    cooldownMs,
    projectileCount: levelDef.projectileCount,
    spreadRad: levelDef.spreadRad,
    speed: levelDef.speed,
    range: Math.min(860, levelDef.range + extraEndless * 10),
    pierce: levelDef.pierce,
    bounces: levelDef.bounces,
    aoeRadius,
    knockback,
    burnDps,
    burnSec,
    slowFactor,
    slowSec,
    zoneDurationSec: levelDef.zoneDurationSec,
    zoneTickSec: levelDef.zoneTickSec,
    pullForce: levelDef.pullForce,
    mutations,
    mutationLabels,
    chainCount: state.chainCount,
    shatterCount: state.shatterCount,
    orbitCount: state.orbitCount,
    meteorCount: state.meteorCount,
    homingStrength: state.homingStrength,
    boomerang: levelDef.boomerang ?? false,
    aftershock: state.aftershock,
    stormSpit: state.stormSpit,
    trailErupt: state.trailErupt,
    diversityBonusPct,
    pureResonancePct,
    isPurePath,
    lineageKey: meta.key,
    graftedTraits,
    saturatedElements,
  };

  sessionCache.set(cacheKey, spec);
  return spec;
}

/**
 * Build a read-only preview SpellSpec for any stage of a Hybrid's 20-level Skill Tree!
 */
export function getHybridStageSpec(
  hybridKey: string,
  level: number
): SpellSpec | null {
  const meta = HYBRID_LADDER_MAP.get(hybridKey);
  if (!meta) return null;
  const stageIdx = Math.max(0, Math.min(meta.levels.length - 1, level - meta.startLevel));
  const levelDef = meta.levels[stageIdx];
  // Construct representative counts using the hybrid's core elements up to `level`
  const counts: ElementCounts = { ...meta.baseCounts };
  const coreEls = ELEMENT_ORDER.filter((el) => meta.baseCounts[el] > 0);
  let rem = Math.max(0, level - meta.startLevel);
  let i = 0;
  while (rem > 0) {
    counts[coreEls[i % coreEls.length]]++;
    rem--;
    i++;
  }
  const tier = tierFromMass(level);
  const nextTierMass = requiredMassForTier(tier + 1);
  const { diversityBonusPct, pureResonancePct, isPurePath, saturatedElements } =
    computeBalanceMetrics(counts);
  const mutations = [...levelDef.mutations];
  const chainCount = levelDef.chainCount ?? 0;
  const shatterCount = levelDef.shatterCount ?? 0;
  const orbitCount = levelDef.orbitCount ?? 0;
  const meteorCount = levelDef.meteorCount ?? 0;
  const homingStrength = levelDef.homingStrength ?? 0;
  const boomerang = levelDef.boomerang ?? false;
  const aftershock = levelDef.aftershock ?? false;
  const stormSpit = levelDef.stormSpit ?? false;
  const trailErupt = levelDef.trailErupt ?? false;

  return {
    key: `${meta.key}@${level}`,
    name: levelDef.name,
    counts,
    mass: level,
    tier,
    nextTierMass,
    primaryElement: levelDef.primaryElement,
    archetype: levelDef.archetype,
    targeting: levelDef.targeting,
    authored: true,
    isCoreTree: level === meta.startLevel,
    requirementLabel:
      level === meta.startLevel
        ? meta.requirementLabel
        : `${meta.levels[stageIdx - 1].name} + Any Orb`,
    evolutionTitle: `Lv.${level} · ${levelDef.perkTag}`,
    summary: levelDef.summary,
    primaryHex: levelDef.primaryHex,
    lightHex: levelDef.lightHex,
    tint: hexToInt(levelDef.primaryHex),
    damage: levelDef.damage,
    cooldownMs: levelDef.cooldownMs,
    projectileCount: levelDef.projectileCount,
    spreadRad: levelDef.spreadRad,
    speed: levelDef.speed,
    range: levelDef.range,
    pierce: levelDef.pierce,
    bounces: levelDef.bounces,
    aoeRadius: levelDef.aoeRadius,
    knockback: levelDef.knockback,
    burnDps: levelDef.burnDps,
    burnSec: levelDef.burnSec,
    slowFactor: levelDef.slowFactor,
    slowSec: levelDef.slowSec,
    zoneDurationSec: levelDef.zoneDurationSec,
    zoneTickSec: levelDef.zoneTickSec,
    pullForce: levelDef.pullForce,
    mutations,
    mutationLabels: buildMutationLabels({
      archetype: levelDef.archetype,
      mutations,
      chainCount,
      shatterCount,
      orbitCount,
      meteorCount,
      homingStrength,
      boomerang,
      aftershock,
      stormSpit,
      trailErupt,
    }),
    chainCount,
    shatterCount,
    orbitCount,
    meteorCount,
    homingStrength,
    boomerang,
    aftershock,
    stormSpit,
    trailErupt,
    diversityBonusPct,
    pureResonancePct,
    isPurePath,
    lineageKey: meta.key,
    graftedTraits: [],
    saturatedElements,
  };
}

/**
 * Resolve the stable Pure Lineage Anchor when a Pure Mastery spell is infused with off-elements.
 */
function resolvePureAnchor(
  counts: ElementCounts,
  parentSpec?: Pick<SpellSpec, 'key' | 'lineageKey' | 'counts' | 'primaryElement' | 'isPurePath'> | null
): SpellSpec {
  if (parentSpec && isElementId(parentSpec.lineageKey)) {
    const el = parentSpec.lineageKey;
    const pureCount = Math.max(1, Math.min(MAX_EVOLUTION_LEVEL, counts[el]));
    const pureAnchor = CORE_SPELL_MAP.get(`${el}:${pureCount}`);
    if (pureAnchor) return pureAnchor;
  }
  const dom = dominantElement(counts);
  const clamped = Math.max(1, Math.min(MAX_EVOLUTION_LEVEL, counts[dom]));
  return CORE_SPELL_MAP.get(`${dom}:${clamped}`) ?? CORE_SPELL_MAP.get(`${dom}:1`)!;
}

/**
 * Gradual 20-Level + Non-Destructive Infinite Craft Evolution Engine.
 *
 * Core Guarantees:
 * 1. ALL 4 Pure Elements AND ALL 7 Hybrids have full gradual Lv.1/2/4 -> Lv.20 ladders!
 * 2. Feeding ANY element into a Hybrid (e.g. Lv.7 Flame Lance + Water) advances that Hybrid
 *    smoothly along its OWN 20-level ladder (Lv.8 Twin-Flare) and grafts Water's extra trait
 *    (+Water: Frost Chill) WITHOUT EVER turning it into a Water attack!
 * 3. Feeding off-elements into a Pure spell (e.g. Lv.7 Scorch + Water) preserves Scorch's
 *    Fire archetype and grafts +Water: Frost Chill cleanly!
 */
export function resolveSpell(
  counts: ElementCounts,
  sessionCache: Map<string, SpellSpec>,
  parentSpec?: Pick<SpellSpec, 'key' | 'lineageKey' | 'counts' | 'primaryElement' | 'isPurePath'> | null
): SpellSpec {
  const key = multisetKey(counts);
  const mass = totalMass(counts);
  const distinct = ELEMENT_ORDER.filter((el) => counts[el] > 0);

  // 1. PURE SINGLE-ELEMENT PATH: Smooth 20-level ladder (+ endless Lv.21+)
  if (distinct.length === 1) {
    const el = distinct[0];
    if (mass <= MAX_EVOLUTION_LEVEL) {
      return CORE_SPELL_MAP.get(key)!;
    }
    const cacheKey = `pure|${key}`;
    const cached = sessionCache.get(cacheKey);
    if (cached) return cached;
    const apexDef = PURE_LADDERS[el][MAX_EVOLUTION_LEVEL - 1];
    const spec = makePureSpec(el, apexDef, mass);
    sessionCache.set(cacheKey, spec);
    return spec;
  }

  // 2. EXACT LV.2 HYBRID FOUNDATION (Fire+Wind=Flame Lance, Fire+Earth=Magma, etc.)
  if (mass === 2) {
    const exact = CORE_SPELL_MAP.get(key);
    if (exact) return exact;
  }

  // 3. EXACT 4-ELEMENT CONVERGENCE (Iron Spear) when forged cleanly from Lv.1/Lv.2 parts
  if (
    key === 'E:1|F:1|W:1|Wi:1' &&
    (!parentSpec || totalMass(parentSpec.counts) <= 3)
  ) {
    return CORE_SPELL_MAP.get(key)!;
  }

  // 4. EXISTING HYBRID LINEAGE -> ALWAYS FOLLOW THAT HYBRID'S FULL 20-LEVEL LADDER!
  // (This completely guarantees Lv.7 Flame Lance + Water -> Lv.8 Flame Lance + Frost Chill!)
  if (parentSpec?.lineageKey && HYBRID_LADDER_MAP.has(parentSpec.lineageKey)) {
    const hybridMeta = HYBRID_LADDER_MAP.get(parentSpec.lineageKey)!;
    if (containsCounts(counts, hybridMeta.baseCounts)) {
      return buildHybridLadderSpec(hybridMeta, counts, sessionCache);
    }
  }

  // 5. FALLBACK WITHOUT PARENT: If no single element dominates (all <= 2), match highest Hybrid ladder
  if (!parentSpec) {
    const dom = dominantElement(counts);
    if (counts[dom] <= 2) {
      let bestMeta: HybridLadderMeta | null = null;
      for (const h of HYBRID_LADDERS) {
        if (!containsCounts(counts, h.baseCounts)) continue;
        if (!bestMeta || h.startLevel > bestMeta.startLevel) {
          bestMeta = h;
        }
      }
      if (bestMeta) {
        return buildHybridLadderSpec(bestMeta, counts, sessionCache);
      }
    }
  }

  // 6. PURE MASTERY LINEAGE + OFF-ELEMENT GRAFTING (e.g. Lv.7 Fire + Water -> Fire + Frost Chill)
  const anchor = resolvePureAnchor(counts, parentSpec);
  const lineageId = anchor.lineageKey ?? anchor.primaryElement;
  const cacheKey = `pureGraft:${lineageId}=>${key}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) return cached;

  const tier = tierFromMass(mass);
  const nextTierMass = requiredMassForTier(tier + 1);
  const { diversityBonusPct, pureResonancePct, isPurePath, saturatedElements, effectiveMass } =
    computeBalanceMetrics(counts);
  const divMult = diversityMultiplier(counts);
  const pureMult = pureResonanceMultiplier(counts);

  const extraOff: ElementCounts = {
    F: Math.max(0, counts.F - anchor.counts.F),
    W: Math.max(0, counts.W - anchor.counts.W),
    E: Math.max(0, counts.E - anchor.counts.E),
    Wi: Math.max(0, counts.Wi - anchor.counts.Wi),
  };
  const addedMass = Math.max(0, mass - anchor.mass);

  const anchorMetrics = computeBalanceMetrics(anchor.counts);
  const addedEff = Math.max(0, effectiveMass - anchorMetrics.effectiveMass);
  const anchorBonus = Math.max(
    diversityMultiplier(anchor.counts),
    pureResonanceMultiplier(anchor.counts)
  );
  const curBonus = Math.max(divMult, pureMult);
  const netBonusRatio = curBonus / anchorBonus;
  const gradualPowerMult = Math.pow(1.132, addedEff) * netBonusRatio;

  const archetype: SpellArchetype = anchor.archetype;
  const state = {
    mutationSet: new Set<SpellMutationId>(anchor.mutations),
    chainCount: anchor.chainCount,
    shatterCount: anchor.shatterCount,
    orbitCount: anchor.orbitCount,
    meteorCount: anchor.meteorCount,
    homingStrength: anchor.homingStrength,
    aftershock: anchor.aftershock,
    stormSpit: anchor.stormSpit,
    trailErupt: anchor.trailErupt,
  };

  const graftedTraits = applyOffElementTraits(extraOff, archetype, state);

  let projectileCount = anchor.projectileCount;
  if (
    archetype === 'projectile' ||
    archetype === 'burst' ||
    archetype === 'fan' ||
    archetype === 'cone' ||
    archetype === 'spear' ||
    archetype === 'boomerang' ||
    archetype === 'fissure'
  ) {
    const extraProj = Math.min(2, Math.floor(addedMass / 4));
    projectileCount = Math.min(6, anchor.projectileCount + extraProj);
  }
  const spreadRad =
    projectileCount > 1
      ? Math.max(anchor.spreadRad, Math.min(0.78, 0.16 + projectileCount * 0.08))
      : anchor.spreadRad;

  const damage = Math.round(
    anchor.damage * gradualPowerMult * (1 + extraOff.F * 0.04 + extraOff.E * 0.03)
  );
  const hasteMult = Math.max(0.56, 1 - extraOff.Wi * 0.05 - addedMass * 0.01);
  const cooldownMs = Math.max(240, Math.round(anchor.cooldownMs * hasteMult));

  const pierce =
    anchor.pierce >= 99 || anchor.boomerang || archetype === 'dragon' || archetype === 'titan'
      ? 99
      : anchor.pierce + Math.floor(addedMass / 3);
  const bounces = anchor.bounces + (extraOff.W >= 3 ? 1 : 0);
  const aoeRadius = Math.min(
    230,
    Math.round(anchor.aoeRadius * (1 + extraOff.E * 0.05 + extraOff.W * 0.035 + addedMass * 0.018))
  );
  const knockback = Math.min(
    460,
    Math.round(anchor.knockback + extraOff.E * 34 + addedMass * 5)
  );
  const burnDps =
    anchor.burnDps > 0 || extraOff.F > 0
      ? Math.round((anchor.burnDps + extraOff.F * 10) * Math.pow(1.09, addedEff))
      : 0;
  const burnSec =
    burnDps > 0 ? Math.min(5.2, Math.max(anchor.burnSec, 2.2) + extraOff.F * 0.25) : 0;
  const slowFactor =
    anchor.slowFactor > 0 || extraOff.W > 0
      ? Math.min(0.76, Math.max(anchor.slowFactor, 0.28) + extraOff.W * 0.065)
      : 0;
  const slowSec =
    slowFactor > 0 ? Math.min(4.6, Math.max(anchor.slowSec, 1.8) + extraOff.W * 0.25) : 0;

  let topExtraEl: ElementId | null = null;
  let topExtraVal = 0;
  for (const el of ELEMENT_ORDER) {
    if (extraOff[el] > topExtraVal) {
      topExtraVal = extraOff[el];
      topExtraEl = el;
    }
  }

  let name = anchor.name;
  if (anchor.archetype === 'dragon' && extraOff.W > 0 && anchor.primaryElement === 'F') {
    name = mass >= 20 ? 'Frostfire Dragon' : 'Frostfire Wyrm';
  } else if (anchor.archetype === 'dragon' && extraOff.F > 0 && anchor.primaryElement === 'W') {
    name = mass >= 20 ? 'Steamfire Leviathan' : 'Frostfire Serpent';
  } else if (topExtraEl && topExtraVal >= 2 && topExtraEl !== anchor.primaryElement) {
    name = `${INFUSION_EPITHET[topExtraEl]} ${anchor.name}`;
  }

  const mutations = Array.from(state.mutationSet);
  const mutationLabels = buildMutationLabels({
    archetype,
    mutations,
    chainCount: state.chainCount,
    shatterCount: state.shatterCount,
    orbitCount: state.orbitCount,
    meteorCount: state.meteorCount,
    homingStrength: state.homingStrength,
    boomerang: anchor.boomerang,
    aftershock: state.aftershock,
    stormSpit: state.stormSpit,
    trailErupt: state.trailErupt,
  });

  const evolutionTitle =
    graftedTraits.length > 0
      ? `Lv.${mass} ${anchor.name} · ${graftedTraits[graftedTraits.length - 1]}`
      : `Lv.${mass} Empowered ${anchor.name}`;

  const summary =
    graftedTraits.length > 0
      ? `Preserves ${anchor.name} and adds: ${graftedTraits.join(', ')}.`
      : `Gradually empowers ${anchor.name} to Lv.${mass}.`;

  const spec: SpellSpec = {
    key,
    name,
    counts: { ...counts },
    mass,
    tier,
    nextTierMass,
    primaryElement: anchor.primaryElement,
    archetype,
    targeting: anchor.targeting,
    authored: false,
    isCoreTree: false,
    evolutionTitle,
    summary,
    primaryHex: anchor.primaryHex,
    lightHex:
      topExtraEl && topExtraEl !== anchor.primaryElement
        ? BASE_ELEMENTS[topExtraEl].lightHex
        : anchor.lightHex,
    tint: hexToInt(anchor.primaryHex),
    damage,
    cooldownMs,
    projectileCount,
    spreadRad,
    speed: Math.min(860, Math.round(anchor.speed * (1 + extraOff.Wi * 0.04))),
    range: Math.min(840, Math.round(anchor.range + addedMass * 12)),
    pierce,
    bounces,
    aoeRadius,
    knockback,
    burnDps,
    burnSec,
    slowFactor,
    slowSec,
    zoneDurationSec: anchor.zoneDurationSec,
    zoneTickSec: anchor.zoneTickSec || 0.3,
    pullForce: anchor.pullForce,
    mutations,
    mutationLabels,
    chainCount: state.chainCount,
    shatterCount: state.shatterCount,
    orbitCount: state.orbitCount,
    meteorCount: state.meteorCount,
    homingStrength: state.homingStrength,
    boomerang: anchor.boomerang,
    aftershock: state.aftershock,
    stormSpit: state.stormSpit,
    trailErupt: state.trailErupt,
    diversityBonusPct,
    pureResonancePct,
    isPurePath,
    lineageKey: lineageId,
    graftedTraits,
    dragonScale:
      archetype === 'dragon'
        ? Math.min(1.05, (anchor.dragonScale ?? 0.65) + addedMass * 0.03)
        : undefined,
    saturatedElements,
  };

  sessionCache.set(cacheKey, spec);
  return spec;
}

export interface MergePreview {
  spec: SpellSpec;
  baseSlotSwapped: boolean;
  baseSpellName: string;
  isTierBreakthrough: boolean;
  previousMaxTier: number;
  massProgressLabel: string;
  addedTraitLabel: string | null;
}

function toParentHint(
  slot: OwnedSpellSnapshot | SpellSpec | null | undefined
): Pick<SpellSpec, 'key' | 'lineageKey' | 'counts' | 'primaryElement' | 'isPurePath'> | null {
  if (!slot) return null;
  const distinct = ELEMENT_ORDER.filter((el) => slot.counts[el] > 0).length;
  return {
    key: slot.key,
    lineageKey: slot.lineageKey,
    counts: slot.counts,
    primaryElement: slot.primaryElement,
    isPurePath: distinct === 1,
  };
}

export function previewMerge(
  slotA: OwnedSpellSnapshot | SpellSpec,
  slotB: OwnedSpellSnapshot | SpellSpec,
  sessionCache: Map<string, SpellSpec>
): MergePreview {
  // Always lock onto the higher-level (or specialized hybrid) spell regardless of A/B click order!
  const { primary, swapped } = pickPrimaryParent(slotA, slotB);
  const sum = addCounts(slotA.counts, slotB.counts);
  const spec = resolveSpell(sum, sessionCache, toParentHint(primary));
  const prevMaxTier = Math.max(
    tierFromMass(totalMass(slotA.counts)),
    tierFromMass(totalMass(slotB.counts))
  );

  const prevTraits = new Set(primary.graftedTraits ?? []);
  const newTrait = spec.graftedTraits.find((t) => !prevTraits.has(t)) ?? null;
  const isMilestone =
    spec.mass === 8 ||
    spec.mass === 12 ||
    spec.mass === 16 ||
    spec.mass === MAX_EVOLUTION_LEVEL;

  return {
    spec,
    baseSlotSwapped: swapped,
    baseSpellName: primary.name,
    isTierBreakthrough: isMilestone || spec.archetype !== primary.archetype,
    previousMaxTier: prevMaxTier,
    massProgressLabel:
      spec.mass < MAX_EVOLUTION_LEVEL
        ? `Lv.${spec.mass} / ${MAX_EVOLUTION_LEVEL}`
        : `Lv.${spec.mass} GRAND APEX`,
    addedTraitLabel: newTrait,
  };
}

export interface BranchSuggestion {
  addedElement: ElementId;
  resultSpec: SpellSpec;
  isPureStep: boolean;
  preservesBase: boolean;
  addedTrait: string | null;
}

/**
 * Infinite Craft live branch helper: shows the exact gradual next evolution
 * if you infuse +Fire, +Water, +Earth, or +Wind into your selected spell!
 */
export function getBranchSuggestions(
  baseSpell: OwnedSpellSnapshot | SpellSpec,
  sessionCache: Map<string, SpellSpec>
): BranchSuggestion[] {
  const parentHint = toParentHint(baseSpell);
  const prevTraits = new Set(baseSpell.graftedTraits ?? []);
  return ELEMENT_ORDER.map((el) => {
    const nextCounts = addCounts(baseSpell.counts, singleElementCounts(el));
    const resultSpec = resolveSpell(nextCounts, sessionCache, parentHint);
    const addedTrait =
      resultSpec.graftedTraits.find((t) => !prevTraits.has(t)) ?? null;
    return {
      addedElement: el,
      resultSpec,
      isPureStep: resultSpec.isPurePath,
      preservesBase: resultSpec.archetype === baseSpell.archetype,
      addedTrait,
    };
  });
}
