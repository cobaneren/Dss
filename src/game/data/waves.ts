import type { EnemyArchetype } from '../types';

export interface WaveMinuteSpec {
  minute: number; // 0..11 (and 12+ endless)
  label: string;
  spawnIntervalSec: number; // floored at >= 0.18s
  batchSize: number;
  weights: {
    swarm: number;
    shooter: number;
    charger: number;
  };
  hpMult: number;
  speedMult: number; // hard capped <= 1.45
  bulletSpeed: number; // hard capped <= 360
  eliteTriggersSec: number[]; // exact timestamps within this minute to spawn Elites
}

export const MAX_CONCURRENT_ENEMIES = 110;
export const MAX_ENEMY_SPEED_MULT = 1.45;
export const MAX_ENEMY_BULLET_SPEED = 360;
export const MIN_SPAWN_INTERVAL_SEC = 0.18;

/**
 * 12-Minute Minute-by-Minute Wave Schedule with capped scaling.
 */
const MINUTE_SCHEDULE: WaveMinuteSpec[] = [
  {
    minute: 0,
    label: 'Swarm Awakening',
    spawnIntervalSec: 1.55,
    batchSize: 3,
    weights: { swarm: 0.86, shooter: 0.14, charger: 0 },
    hpMult: 1.0,
    speedMult: 1.0,
    bulletSpeed: 220,
    eliteTriggersSec: [],
  },
  {
    minute: 1,
    label: 'Crimson Eyes',
    spawnIntervalSec: 1.32,
    batchSize: 4,
    weights: { swarm: 0.72, shooter: 0.28, charger: 0 },
    hpMult: 1.25,
    speedMult: 1.06,
    bulletSpeed: 240,
    eliteTriggersSec: [105], // Early mini-elite preview at 1:45
  },
  {
    minute: 2,
    label: 'Horned Vanguard',
    spawnIntervalSec: 1.15,
    batchSize: 4,
    weights: { swarm: 0.56, shooter: 0.24, charger: 0.2 },
    hpMult: 1.55,
    speedMult: 1.12,
    bulletSpeed: 258,
    eliteTriggersSec: [],
  },
  {
    minute: 3,
    label: 'Crowned Warden',
    spawnIntervalSec: 1.02,
    batchSize: 5,
    weights: { swarm: 0.5, shooter: 0.26, charger: 0.24 },
    hpMult: 1.9,
    speedMult: 1.16,
    bulletSpeed: 274,
    eliteTriggersSec: [185], // Minute-3 Elite
  },
  {
    minute: 4,
    label: 'Crossfire Pack',
    spawnIntervalSec: 0.9,
    batchSize: 5,
    weights: { swarm: 0.44, shooter: 0.3, charger: 0.26 },
    hpMult: 2.3,
    speedMult: 1.21,
    bulletSpeed: 290,
    eliteTriggersSec: [],
  },
  {
    minute: 5,
    label: 'Obsidian Stampede',
    spawnIntervalSec: 0.8,
    batchSize: 6,
    weights: { swarm: 0.38, shooter: 0.27, charger: 0.35 },
    hpMult: 2.75,
    speedMult: 1.25,
    bulletSpeed: 304,
    eliteTriggersSec: [305], // Minute-5 Elite
  },
  {
    minute: 6,
    label: 'Arcane Volley',
    spawnIntervalSec: 0.72,
    batchSize: 6,
    weights: { swarm: 0.36, shooter: 0.36, charger: 0.28 },
    hpMult: 3.25,
    speedMult: 1.29,
    bulletSpeed: 318,
    eliteTriggersSec: [],
  },
  {
    minute: 7,
    label: 'Twin Wardens',
    spawnIntervalSec: 0.64,
    batchSize: 6,
    weights: { swarm: 0.36, shooter: 0.32, charger: 0.32 },
    hpMult: 3.8,
    speedMult: 1.33,
    bulletSpeed: 330,
    eliteTriggersSec: [425, 455],
  },
  {
    minute: 8,
    label: 'Relentless Tide',
    spawnIntervalSec: 0.56,
    batchSize: 7,
    weights: { swarm: 0.42, shooter: 0.28, charger: 0.3 },
    hpMult: 4.45,
    speedMult: 1.36,
    bulletSpeed: 342,
    eliteTriggersSec: [],
  },
  {
    minute: 9,
    label: 'Iron Gauntlet',
    spawnIntervalSec: 0.48,
    batchSize: 7,
    weights: { swarm: 0.32, shooter: 0.34, charger: 0.34 },
    hpMult: 5.15,
    speedMult: 1.4,
    bulletSpeed: 350,
    eliteTriggersSec: [545, 575],
  },
  {
    minute: 10,
    label: 'Crucible Surge',
    spawnIntervalSec: 0.4,
    batchSize: 8,
    weights: { swarm: 0.34, shooter: 0.33, charger: 0.33 },
    hpMult: 5.95,
    speedMult: 1.43,
    bulletSpeed: 356,
    eliteTriggersSec: [625],
  },
  {
    minute: 11,
    label: 'Eve of the Archon',
    spawnIntervalSec: 0.32,
    batchSize: 8,
    weights: { swarm: 0.3, shooter: 0.35, charger: 0.35 },
    hpMult: 6.85,
    speedMult: 1.45,
    bulletSpeed: 360,
    eliteTriggersSec: [670, 700],
  },
];

export function getWaveSpecForTime(elapsedSec: number): WaveMinuteSpec {
  const minute = Math.max(0, Math.floor(elapsedSec / 60));
  if (minute < MINUTE_SCHEDULE.length) {
    return MINUTE_SCHEDULE[minute];
  }

  // Endless mode scaling (Minute 12+) respecting all hard speed/bullet/interval caps
  const extraMin = minute - 11;
  return {
    minute,
    label: `Endless Surge ${extraMin}`,
    spawnIntervalSec: Math.max(MIN_SPAWN_INTERVAL_SEC, 0.3 - extraMin * 0.025),
    batchSize: Math.min(11, 8 + Math.floor(extraMin / 2)),
    weights: { swarm: 0.3, shooter: 0.35, charger: 0.35 },
    hpMult: 6.85 * Math.pow(1.24, extraMin),
    speedMult: MAX_ENEMY_SPEED_MULT,
    bulletSpeed: MAX_ENEMY_BULLET_SPEED,
    eliteTriggersSec: [minute * 60 + 15, minute * 60 + 45],
  };
}

export function rollArchetypeFromWave(spec: WaveMinuteSpec): Exclude<EnemyArchetype, 'elite'> {
  const r = Math.random();
  if (r < spec.weights.swarm) return 'swarm';
  if (r < spec.weights.swarm + spec.weights.shooter) return 'shooter';
  return 'charger';
}
