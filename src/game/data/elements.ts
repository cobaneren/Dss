import type { ElementCounts, ElementId, TargetingMode } from '../types';

export const ELEMENT_ORDER: readonly ElementId[] = ['F', 'W', 'E', 'Wi'] as const;

export interface BaseElementSpec {
  id: ElementId;
  name: string;
  shortRole: string;
  cardLead: string;
  cardKeyword: string;
  cardTail: string;
  targeting: TargetingMode;
  primaryHex: string;
  lightHex: string;
  glowHex: string;
  darkHex: string;
  cardBgTop: string;
  cardBgBottom: string;
  baseDamage: number;
  cooldownMs: number;
  speed: number;
  range: number;
  pierce: number;
  aoeRadius: number;
  bounces: number;
  knockback: number;
  burnDps: number;
  burnSec: number;
  slowFactor: number;
  slowSec: number;
}

export const BASE_ELEMENTS: Record<ElementId, BaseElementSpec> = {
  F: {
    id: 'F',
    name: 'Fire',
    shortRole: 'Pyre Nova · Burn',
    cardLead: 'Volatile embers erupt in a ',
    cardKeyword: 'Pyre Nova',
    cardTail: ' that ignites packs.',
    targeting: 'nearest',
    primaryHex: '#ff6b35',
    lightHex: '#ffd166',
    glowHex: '#ff8a4c',
    darkHex: '#6c2214',
    cardBgTop: '#4a1d28',
    cardBgBottom: '#22122b',
    baseDamage: 24,
    cooldownMs: 680,
    speed: 520,
    range: 460,
    pierce: 0,
    aoeRadius: 42,
    bounces: 0,
    knockback: 75,
    burnDps: 9,
    burnSec: 2.8,
    slowFactor: 0,
    slowSec: 0,
  },
  W: {
    id: 'W',
    name: 'Water',
    shortRole: 'Ricochet · Slow',
    cardLead: 'Tidal orbs ',
    cardKeyword: 'Ricochet',
    cardTail: ' across packs, splashing and chilling foes.',
    targeting: 'densest',
    primaryHex: '#22d3ee',
    lightHex: '#7dd3fc',
    glowHex: '#38bdf8',
    darkHex: '#0d3e5e',
    cardBgTop: '#133658',
    cardBgBottom: '#141736',
    baseDamage: 16,
    cooldownMs: 820,
    speed: 410,
    range: 470,
    pierce: 0,
    aoeRadius: 72,
    bounces: 2,
    knockback: 65,
    burnDps: 0,
    burnSec: 0,
    slowFactor: 0.38,
    slowSec: 2.4,
  },
  E: {
    id: 'E',
    name: 'Earth',
    shortRole: 'Fissure · Quake',
    cardLead: 'Splits the stone with crawling ',
    cardKeyword: 'Seismic Fissures',
    cardTail: ' that launch enemies.',
    targeting: 'nearest',
    primaryHex: '#4ade80',
    lightHex: '#bbf7d0',
    glowHex: '#d97706',
    darkHex: '#1c422c',
    cardBgTop: '#1c3e32',
    cardBgBottom: '#161b2e',
    baseDamage: 34,
    cooldownMs: 960,
    speed: 440,
    range: 420,
    pierce: 1,
    aoeRadius: 60,
    bounces: 0,
    knockback: 265,
    burnDps: 0,
    burnSec: 0,
    slowFactor: 0.15,
    slowSec: 0.5,
  },
  Wi: {
    id: 'Wi',
    name: 'Wind',
    shortRole: 'Boomerang · Pierce',
    cardLead: 'Hurls spinning gale ',
    cardKeyword: 'Boomerangs',
    cardTail: ' that hover and slice back.',
    targeting: 'nearest',
    primaryHex: '#c084fc',
    lightHex: '#5eead4',
    glowHex: '#d8b4fe',
    darkHex: '#3c1e66',
    cardBgTop: '#361f5e',
    cardBgBottom: '#191336',
    baseDamage: 13,
    cooldownMs: 390,
    speed: 620,
    range: 480,
    pierce: 2,
    aoeRadius: 28,
    bounces: 0,
    knockback: 55,
    burnDps: 0,
    burnSec: 0,
    slowFactor: 0,
    slowSec: 0,
  },
};

export function emptyCounts(): ElementCounts {
  return { F: 0, W: 0, E: 0, Wi: 0 };
}

export function singleElementCounts(el: ElementId): ElementCounts {
  const c = emptyCounts();
  c[el] = 1;
  return c;
}

export function addCounts(a: ElementCounts, b: ElementCounts): ElementCounts {
  return {
    F: a.F + b.F,
    W: a.W + b.W,
    E: a.E + b.E,
    Wi: a.Wi + b.Wi,
  };
}

export function multisetKey(c: ElementCounts): string {
  return (['E', 'F', 'W', 'Wi'] as const)
    .filter((el) => c[el] > 0)
    .map((el) => `${el}:${c[el]}`)
    .join('|');
}

export function totalMass(c: ElementCounts): number {
  return c.F + c.W + c.E + c.Wi;
}

export const MAX_EVOLUTION_LEVEL = 20;

/**
 * Smooth 20-level gradual evolution ladder:
 * Every single element fed from Mass 1..20 advances 1 clean level (Lv.1 -> Lv.20 Grand Apex),
 * and Mass 21+ continues scaling smoothly in Endless / Overdrive ranks.
 */
export function requiredMassForTier(tier: number): number {
  if (tier <= 1) return 1;
  if (tier <= MAX_EVOLUTION_LEVEL) return tier;
  return MAX_EVOLUTION_LEVEL + (tier - MAX_EVOLUTION_LEVEL) * 2;
}

export function tierFromMass(mass: number): number {
  const m = Math.max(1, mass);
  if (m <= MAX_EVOLUTION_LEVEL) return m;
  return MAX_EVOLUTION_LEVEL + Math.floor((m - MAX_EVOLUTION_LEVEL) / 2);
}

/**
 * Smooth gradual mass scaling across all 20 levels:
 * 100% through Lv.12, 90% for Lv.13-20, 75% beyond Lv.20.
 */
export function effectiveElementValue(count: number): number {
  if (count <= 0) return 0;
  if (count <= 12) return count;
  if (count <= 20) return 12 + (count - 12) * 0.9;
  return 19.2 + (count - 20) * 0.75;
}

/**
 * Alchemical Synergy Bonus for branching across multiple elements:
 * 1->+0%, 2->+15%, 3->+30%, 4->+48%.
 */
export function diversityMultiplier(c: ElementCounts): number {
  const distinct = ELEMENT_ORDER.filter((el) => c[el] > 0).length;
  if (distinct <= 1) return 1;
  if (distinct === 2) return 1.15;
  if (distinct === 3) return 1.3;
  return 1.48;
}

/**
 * Pure Mastery Resonance Bonus across the 20-level single-element ascent:
 * Lv.4-6 -> +10%, Lv.7-11 -> +22%, Lv.12-15 -> +35%, Lv.16-19 -> +48%, Lv.20+ -> +65%.
 */
export function pureResonanceMultiplier(c: ElementCounts): number {
  const distinct = ELEMENT_ORDER.filter((el) => c[el] > 0).length;
  if (distinct !== 1) return 1;
  const m = totalMass(c);
  if (m >= 20) return 1.65;
  if (m >= 16) return 1.48;
  if (m >= 12) return 1.35;
  if (m >= 7) return 1.22;
  if (m >= 4) return 1.1;
  return 1;
}
