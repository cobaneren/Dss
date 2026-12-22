import { useEffect, useRef } from 'react';
import { createSimyaGame } from './game/GameController';
import { AugmentPickerModal } from './ui/AugmentPickerModal';
import { ElementPickerModal } from './ui/ElementPickerModal';
import { GameOverModal } from './ui/GameOverModal';
import { HudOverlay } from './ui/HudOverlay';
import { PauseModal } from './ui/PauseModal';
import { SynthesisModal } from './ui/SynthesisModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { TouchJoystick } from './ui/components/TouchJoystick';
import { useGameSnapshot } from './ui/useGameSnapshot';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const snapshot = useGameSnapshot();

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const game = createSimyaGame(container);
    return () => {
      game.destroy(true);
    };
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#0d0a1c] select-none">
      {/* Phaser 1280x720 Scale.FIT centered viewport */}
      <div
        id="phaser-root"
        ref={mountRef}
        className="flex h-full w-full items-center justify-center"
      />

      {/* Active HUD */}
      {snapshot.phase !== 'TITLE' && <HudOverlay snapshot={snapshot} />}

      {/* Pure GPU-composited dynamic left-half touch joystick */}
      <TouchJoystick
        active={snapshot.phase === 'PLAYING'}
        settings={snapshot.settings}
      />

      {/* Phase Overlays */}
      {snapshot.phase === 'TITLE' && <TitleOverlay />}
      {snapshot.phase === 'PICK_ELEMENT' && (
        <ElementPickerModal snapshot={snapshot} />
      )}
      {snapshot.phase === 'PICK_AUGMENT' && (
        <AugmentPickerModal snapshot={snapshot} />
      )}
      {snapshot.phase === 'SYNTHESIS' && <SynthesisModal snapshot={snapshot} />}
      {snapshot.phase === 'PAUSED' && <PauseModal snapshot={snapshot} />}
      {(snapshot.phase === 'GAME_OVER' || snapshot.phase === 'VICTORY') && (
        <GameOverModal snapshot={snapshot} />
      )}
    </main>
  );
}
