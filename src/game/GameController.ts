import Phaser from 'phaser';
import { ArenaScene } from './scenes/ArenaScene';
import { BootScene } from './scenes/BootScene';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

/**
 * Cap WebGL resolution strictly at 1x on touch/mobile devices (iPad Safari 60fps lock)
 * and at 1.5x on desktop with crisp pixel-art rendering (pixelArt: true, NEAREST).
 */
export const GAME_DPR_CAP =
  typeof window === 'undefined'
    ? 1
    : detectTouchDevice()
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.5);

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

export function createSimyaGame(parent: HTMLElement): Phaser.Game {
  const scaledW = Math.round(LOGICAL_WIDTH * GAME_DPR_CAP);
  const scaledH = Math.round(LOGICAL_HEIGHT * GAME_DPR_CAP);

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: scaledW,
    height: scaledH,
    backgroundColor: '#0d0a1c',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: scaledW,
      height: scaledH,
    },
    render: {
      antialias: false,
      pixelArt: true,
      powerPreference: 'high-performance',
    },
    scene: [BootScene, ArenaScene],
    banner: false,
  };

  return new Phaser.Game(config);
}
