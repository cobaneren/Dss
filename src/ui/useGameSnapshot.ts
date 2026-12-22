import { useSyncExternalStore } from 'react';
import { gameBridge } from '../game/bridge';
import type { GameSnapshot } from '../game/types';

export function useGameSnapshot(): GameSnapshot {
  return useSyncExternalStore(
    (listener) => gameBridge.subscribe(listener),
    () => gameBridge.getSnapshot(),
    () => gameBridge.getSnapshot()
  );
}
