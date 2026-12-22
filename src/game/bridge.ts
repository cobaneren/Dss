import type { GameCommandApi, GameSettings, GameSnapshot } from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  spellOpacity: 0.72,
  screenShake: true,
  damageNumbers: true,
  highContrastHitbox: false,
  joystickSize: 118,
  joystickOpacity: 0.65,
  joystickDeadZone: 0.14,
};

export function createInitialSnapshot(): GameSnapshot {
  return {
    phase: 'TITLE',
    isStartingPick: true,
    mustFreeSlotForLevelUp: false,
    elapsedSec: 0,
    fps: 60,
    gameSpeed: 1,
    endlessMode: false,
    boss: null,
    wave: 1,
    waveLabel: 'Swarm Awakening',
    level: 1,
    xp: 0,
    xpToNext: 24,
    hp: 100,
    maxHp: 100,
    kills: 0,
    syntheses: 0,
    activeEnemies: 0,
    shrineActive: false,
    shrineChargePct: 0,
    shrineBuffRemaining: 0,
    activeSlots: [null, null, null, null],
    reserveSlots: [null, null, null],
    inventoryFull: false,
    canSynthesize: false,
    pendingPicks: 0,
    invulnRemaining: 0,
    ownedAugments: [],
    augmentChoices: [],
    rerollsLeft: 2,
    banishesLeft: 1,
    discoveredCoreKeys: [],
    forgedCodex: [],
    settings: { ...DEFAULT_SETTINGS },
    runSummary: null,
  };
}

type SnapshotListener = (snapshot: GameSnapshot) => void;

class GameBridge {
  private snapshot: GameSnapshot = createInitialSnapshot();
  private listeners: Set<SnapshotListener> = new Set();
  private commands: GameCommandApi | null = null;

  public getSnapshot(): GameSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setSnapshot(next: GameSnapshot): void {
    this.snapshot = next;
    this.listeners.forEach((listener) => listener(next));
  }

  public registerCommands(api: GameCommandApi | null): void {
    this.commands = api;
  }

  public getCommands(): GameCommandApi | null {
    return this.commands;
  }
}

export const gameBridge = new GameBridge();
