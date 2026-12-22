import { memo } from 'react';
import { gameBridge } from '../game/bridge';
import { AUGMENT_MAP } from '../game/data/augments';
import { BASE_ELEMENTS } from '../game/data/elements';
import type { GameSnapshot } from '../game/types';
import { ElementGlyph } from './components/ElementGlyph';
import {
  GrimoireCornerFiligree,
  GrimoireRule,
} from './components/GrimoireCornerFiligree';
import { PixelIcon } from './components/PixelIcon';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface GameOverModalProps {
  snapshot: GameSnapshot;
}

export const GameOverModal = memo(function GameOverModal({
  snapshot,
}: GameOverModalProps) {
  const summary = snapshot.runSummary;
  if (!summary) return null;

  const isVictoryScreen = snapshot.phase === 'VICTORY';
  const maxDmg = Math.max(1, ...summary.spells.map((s) => s.totalDamage));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVictoryScreen ? 'Victory' : 'Run ended'}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090616]/88 p-3 sm:p-4"
    >
      <div className="grimoire-panel animate-modal-pop relative flex max-h-[92dvh] w-full max-w-xl flex-col p-5 sm:p-6">
        <GrimoireCornerFiligree />

        {/* Header Crest */}
        <div className="text-center">
          {isVictoryScreen ? (
            <>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5eead4]">
                <PixelIcon name="crown" className="h-4 w-4 text-[#f4c258]" />
                <span>The Archon of Ash &amp; Glass Vanquished</span>
              </div>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-wide text-[#ffe08a] sm:text-3xl">
                Grimoire Victorious
              </h2>
            </>
          ) : (
            <>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#fda4af]">
                <PixelIcon name="skull" className="h-4 w-4 text-[#f43f5e]" />
                <span>Defeated by {summary.causeOfDeath}</span>
              </div>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-wide text-[#fff7e8] sm:text-3xl">
                {summary.endlessMode ? 'Endless Run Ended' : 'Run Complete'}
              </h2>
            </>
          )}
          <GrimoireRule className="mx-auto mt-2.5 w-48" />
        </div>

        {/* Core Run Stats */}
        <div className="mt-4 grid grid-cols-5 gap-2 border-b-2 border-[#100c22] pb-3.5 text-center">
          <div>
            <div className="font-mono-tabular text-sm font-bold text-[#fff7e8] sm:text-base">
              {formatTime(summary.elapsedSec)}
            </div>
            <div className="text-xs font-medium text-[#c7bede]">Time</div>
          </div>
          <div>
            <div className="font-mono-tabular text-sm font-bold text-[#fff7e8] sm:text-base">
              {summary.wave}
            </div>
            <div className="text-xs font-medium text-[#c7bede]">Wave</div>
          </div>
          <div>
            <div className="font-mono-tabular text-sm font-bold text-[#f4c258] sm:text-base">
              {summary.level}
            </div>
            <div className="text-xs font-medium text-[#c7bede]">Level</div>
          </div>
          <div>
            <div className="font-mono-tabular text-sm font-bold text-[#5eead4] sm:text-base">
              {summary.kills}
            </div>
            <div className="text-xs font-medium text-[#c7bede]">Kills</div>
          </div>
          <div>
            <div className="font-mono-tabular text-sm font-bold text-[#d8b4fe] sm:text-base">
              {summary.syntheses}
            </div>
            <div className="text-xs font-medium text-[#c7bede]">Merges</div>
          </div>
        </div>

        {/* Scrollable DPS Chart & Collected Augments */}
        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
          {summary.spells.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-display text-[10px] font-bold uppercase tracking-wider text-[#f4c258]">
                <span>Spell DPS Breakdown</span>
                <span className="font-mono-tabular normal-case tracking-normal text-[10px] text-[#c7bede]">
                  DPS · DMG · K
                </span>
              </div>
              {summary.spells.map((s) => {
                const spec = BASE_ELEMENTS[s.primaryElement];
                return (
                  <div key={s.uid} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <div className="flex min-w-0 items-center gap-2 text-[#fff7e8]">
                        <ElementGlyph
                          element={s.primaryElement}
                          className="h-5 w-5 shrink-0"
                        />
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono-tabular shrink-0 text-[10px] text-[#f4c258]">
                          T{s.tier}·M{s.mass}
                        </span>
                      </div>
                      <div className="font-mono-tabular shrink-0 text-[10px] text-[#fff7e8]">
                        {Math.round(s.dps)}
                        <span className="mx-1 text-[#6e6196]">·</span>
                        <span className="text-[#d7cfeb]">
                          {Math.round(s.totalDamage).toLocaleString()}
                        </span>
                        <span className="mx-1 text-[#6e6196]">·</span>
                        <span className="text-[#5eead4]">{s.totalKills}K</span>
                      </div>
                    </div>
                    <div className="inked-bar relative h-3.5 w-full overflow-hidden bg-[#120d26]">
                      <div
                        className="relative h-full"
                        style={{
                          width: `${Math.max(4, (s.totalDamage / maxDmg) * 100)}%`,
                          backgroundColor: s.primaryHex || spec.primaryHex,
                          boxShadow: `inset 0 3px 0 ${s.lightHex || spec.lightHex}`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {summary.ownedAugments.length > 0 && (
            <div className="grimoire-well p-3">
              <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[#d8b4fe]">
                Augments Collected ({summary.ownedAugments.length})
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold">
                {summary.ownedAugments.map((id, idx) => {
                  const aug = AUGMENT_MAP.get(id);
                  if (!aug) return null;
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-2"
                    >
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-[#5e528c]">
                          ·
                        </span>
                      )}
                      <span style={{ color: aug.accentHex }}>{aug.name}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {isVictoryScreen && (
            <button
              type="button"
              onClick={() => gameBridge.getCommands()?.continueEndless()}
              className="grimoire-btn-gold font-display inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 px-5 py-3 text-xs font-bold tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              <PixelIcon name="infinity" className="h-4 w-4" />
              <span>Continue Endless</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => gameBridge.getCommands()?.restart()}
            className={`${
              isVictoryScreen ? 'grimoire-btn-plum' : 'grimoire-btn-gold'
            } font-display inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 px-5 py-3 text-xs font-bold tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]`}
          >
            <PixelIcon name="restart" className="h-4 w-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
});
