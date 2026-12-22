import { memo } from 'react';
import { gameBridge } from '../game/bridge';
import { BASE_ELEMENTS, ELEMENT_ORDER } from '../game/data/elements';
import type { GameSnapshot } from '../game/types';
import { ElementGlyph } from './components/ElementGlyph';
import { GrimoireCornerFiligree } from './components/GrimoireCornerFiligree';
import { PixelIcon } from './components/PixelIcon';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface HudOverlayProps {
  snapshot: GameSnapshot;
}

export const HudOverlay = memo(function HudOverlay({ snapshot }: HudOverlayProps) {
  const hpPct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
  const xpPct = Math.max(0, Math.min(100, (snapshot.xp / snapshot.xpToNext) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR */}
      <div className="flex w-full items-start justify-between gap-2">
        {/* Top-Left: Chunky Pixel Gold LV Crest + Ruby HP & Turquoise XP Bars */}
        <div className="relative flex items-center pt-1">
          <div className="relative z-10 -mr-2 flex h-12 w-12 shrink-0 flex-col items-center justify-center border-[3px] border-[#100c22] bg-[#f4c258] shadow-[inset_2px_2px_0_#fff8dc,inset_-2px_-2px_0_#b88224,0_4px_0_#090616]">
            <span className="font-display text-[8px] font-bold leading-none text-[#3a2008]">
              LV
            </span>
            <span className="font-mono-tabular text-sm font-bold leading-tight text-[#161029]">
              {snapshot.level}
            </span>
          </div>

          <div className="flex w-[178px] flex-col gap-1.5 sm:w-[228px]">
            <div className="inked-bar relative h-6 w-full overflow-hidden bg-[#16102b]">
              <div
                className="relative h-full transition-[width] duration-150"
                style={{
                  width: `${hpPct}%`,
                  background:
                    hpPct <= 30
                      ? 'linear-gradient(180deg, #fb7185 0%, #fb7185 40%, #e11d48 40%, #e11d48 100%)'
                      : 'linear-gradient(180deg, #fb7185 0%, #fb7185 40%, #f43f5e 40%, #f43f5e 80%, #be123c 80%, #be123c 100%)',
                }}
              />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-[#f4c258]" />
              <div className="hud-text-stroke font-mono-tabular absolute inset-0 flex items-center justify-end pr-3 text-[11px] font-bold text-[#fff7e8]">
                {snapshot.hp}/{snapshot.maxHp}
              </div>
            </div>

            <div className="inked-bar relative ml-2 h-3 w-[calc(100%-8px)] overflow-hidden bg-[#130e26]">
              <div
                className="relative h-full transition-[width] duration-150"
                style={{
                  width: `${xpPct}%`,
                  background:
                    'linear-gradient(180deg, #8afaf0 0%, #8afaf0 42%, #2dd4bf 42%, #2dd4bf 100%)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Top-Center: Unboxed Pixel Timer + Wave & Kills + Boss Bar */}
        <div className="flex flex-col items-center pt-0.5">
          <div className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 border-2 border-[#100c22] bg-[#f4c258]"
              aria-hidden="true"
            />
            <span className="hud-text-stroke font-mono-tabular text-xl font-bold tracking-wide text-[#fff7e8] sm:text-2xl">
              {formatTime(snapshot.elapsedSec)}
            </span>
            <span
              className="h-2.5 w-2.5 border-2 border-[#100c22] bg-[#f4c258]"
              aria-hidden="true"
            />
          </div>

          <div className="hud-text-stroke mt-0.5 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold tracking-wide text-[#f4c258]">
            <span>
              {snapshot.endlessMode ? 'Endless · ' : ''}Wave {snapshot.wave} ·{' '}
              {snapshot.waveLabel}
            </span>
            <span aria-hidden="true" className="text-[#fff7e8]/75">
              ·
            </span>
            <span className="font-mono-tabular text-[11px] text-[#fff7e8]">
              {snapshot.kills} K
            </span>
            {snapshot.ownedAugments.length > 0 && (
              <>
                <span aria-hidden="true" className="text-[#fff7e8]/75">
                  ·
                </span>
                <span className="font-mono-tabular text-[11px] text-[#d8b4fe]">
                  {snapshot.ownedAugments.length} Aug
                </span>
              </>
            )}
          </div>

          {/* 12:00 Final Boss Pixel Health Bar */}
          {snapshot.boss && (
            <div className="mt-2 w-[276px] sm:w-[380px]">
              <div className="hud-text-stroke mb-0.5 flex items-center justify-between text-[11px] font-bold tracking-wide">
                <span className="font-display inline-flex items-center gap-1.5 text-[#ffe08a]">
                  <PixelIcon name="crown" className="h-3.5 w-3.5 text-[#f4c258]" />
                  <span>{snapshot.boss.name}</span>
                </span>
                <span className="font-mono-tabular text-[10px] text-[#fda4af]">
                  P{snapshot.boss.phase === 2 ? 'II' : 'I'} ·{' '}
                  {Math.max(
                    0,
                    Math.ceil((snapshot.boss.hp / snapshot.boss.maxHp) * 100)
                  )}
                  %
                </span>
              </div>
              <div className="relative flex items-center">
                <span
                  className="z-10 -mr-1 h-3 w-3 shrink-0 border-2 border-[#100c22] bg-[#f4c258]"
                  aria-hidden="true"
                />
                <div className="inked-bar relative h-4 flex-1 overflow-hidden bg-[#160d24]">
                  <div
                    className="relative h-full transition-[width] duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, (snapshot.boss.hp / snapshot.boss.maxHp) * 100))}%`,
                      background:
                        snapshot.boss.phase === 2
                          ? 'linear-gradient(180deg, #ffe08a 0%, #ffe08a 30%, #f43f5e 30%, #f43f5e 75%, #be123c 75%, #be123c 100%)'
                          : 'linear-gradient(180deg, #fda4af 0%, #fda4af 30%, #f43f5e 30%, #f43f5e 75%, #9f1239 75%, #9f1239 100%)',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[3px] bg-[#100c22]" />
                </div>
                <span
                  className="z-10 -ml-1 h-3 w-3 shrink-0 border-2 border-[#100c22] bg-[#f4c258]"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          {/* Unboxed Shrine Charge / Active Haste Readout */}
          {(snapshot.shrineChargePct > 0.01 || snapshot.shrineBuffRemaining > 0.1) && (
            <div className="hud-text-stroke mt-1 flex items-center gap-2 text-xs font-bold tracking-wide">
              {snapshot.shrineChargePct > 0.01 && (
                <span className="font-mono-tabular text-[#5eead4]">
                  Shrine {Math.round(snapshot.shrineChargePct * 100)}%
                </span>
              )}
              {snapshot.shrineBuffRemaining > 0.1 && (
                <span className="font-mono-tabular text-[#ffe08a]">
                  Haste +28% · {snapshot.shrineBuffRemaining.toFixed(1)}s
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Live FPS + Speed Toggle + Pause Pixel Button */}
        <div className="pointer-events-auto flex items-center gap-2 pt-0.5">
          <span
            className="hud-text-stroke font-mono-tabular hidden text-[10px] font-bold sm:inline"
            style={{
              color:
                snapshot.fps >= 55
                  ? '#4ade80'
                  : snapshot.fps >= 40
                    ? '#f4c258'
                    : '#fb7185',
            }}
          >
            {snapshot.fps} FPS
          </span>
          <button
            type="button"
            onClick={() => {
              const next =
                snapshot.gameSpeed === 1
                  ? 1.5
                  : snapshot.gameSpeed === 1.5
                    ? 2
                    : 1;
              gameBridge.getCommands()?.setGameSpeed(next);
            }}
            aria-label={`Game speed ${snapshot.gameSpeed}x`}
            title="Cycle speed (1x / 1.5x / 2x) · Key F"
            className={`font-mono-tabular flex min-h-[40px] min-w-[46px] cursor-pointer items-center justify-center px-2.5 text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf] ${
              snapshot.gameSpeed > 1 ? 'grimoire-btn-gold' : 'grimoire-btn-plum'
            }`}
          >
            {snapshot.gameSpeed}x
          </button>
          <button
            type="button"
            onClick={() => gameBridge.getCommands()?.togglePause()}
            aria-label="Pause game"
            className="grimoire-btn-plum flex h-11 w-11 cursor-pointer items-center justify-center text-[#f4c258] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            <PixelIcon name="pause" className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* BOTTOM-CENTER PIXEL SPELL DOCK + SYNTHESIS READY BUTTON */}
      <div className="flex w-full flex-col items-center gap-2 pb-1">
        {snapshot.canSynthesize && snapshot.phase === 'PLAYING' && (
          <button
            type="button"
            onClick={() => gameBridge.getCommands()?.openSynthesis()}
            className="grimoire-btn-turquoise font-display pointer-events-auto inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 px-4 py-1.5 text-[11px] font-bold tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c258]"
          >
            <PixelIcon name="sparkles" className="h-3.5 w-3.5" />
            <span>Synthesis Ready</span>
          </button>
        )}

        <div className="grimoire-dock relative flex items-center gap-2.5 px-3.5 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
          <GrimoireCornerFiligree compact />

          {/* 4 Active Spell Sockets (58x58px) */}
          <div className="flex items-center gap-2">
            {snapshot.activeSlots.map((slot, idx) => {
              const elementsPresent = slot
                ? ELEMENT_ORDER.filter((el) => slot.counts[el] > 0)
                : [];
              return (
                <div
                  key={idx}
                  title={
                    slot
                      ? `${slot.name} (T${slot.tier} · M${slot.mass})`
                      : `Active Slot ${idx + 1}`
                  }
                  className="relative flex h-[58px] w-[58px] flex-col items-center justify-center border-[3px] border-[#100c22] bg-[#120d26]"
                  style={
                    slot
                      ? {
                          boxShadow: `inset 2px 2px 0 ${slot.lightHex}, inset -2px -2px 0 ${slot.primaryHex}66`,
                        }
                      : {
                          boxShadow: 'inset 2px 2px 0 #0a0616, inset -2px -2px 0 #261d4a',
                        }
                  }
                >
                  {slot ? (
                    <>
                      {/* Multi-element square pixel pips */}
                      {slot.mass >= 2 && (
                        <div
                          className="pointer-events-none absolute -top-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5"
                          aria-hidden="true"
                        >
                          {elementsPresent.map((el) => (
                            <span
                              key={el}
                              className="h-2.5 w-2.5 border border-[#100c22]"
                              style={{ backgroundColor: BASE_ELEMENTS[el].lightHex }}
                            />
                          ))}
                        </div>
                      )}

                      <ElementGlyph
                        element={slot.primaryElement}
                        className="h-7 w-7"
                      />
                      {slot.mass >= 2 && (
                        <span className="mt-0.5 max-w-[50px] truncate text-[9px] font-bold leading-none text-[#fff7e8]">
                          {slot.name}
                        </span>
                      )}
                      <span className="font-mono-tabular absolute -bottom-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center border-2 border-[#100c22] bg-[#f4c258] px-1 text-[9px] font-bold text-[#161029] shadow-[inset_1px_1px_0_#fff8dc]">
                        T{slot.tier}
                      </span>
                    </>
                  ) : (
                    <span
                      className="h-3 w-3 border-2 border-[#2f2559] bg-[#191334]"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Pixel Gold Divider */}
          <div className="flex flex-col items-center gap-1 px-0.5" aria-hidden="true">
            <div className="h-3 w-[3px] bg-[#f4c258]/50" />
            <div className="h-2.5 w-2.5 border border-[#100c22] bg-[#f4c258]" />
            <div className="h-3 w-[3px] bg-[#f4c258]/50" />
          </div>

          {/* 3 Reserve Fuel Sockets (42x42px) */}
          <div className="flex items-center gap-1.5">
            {snapshot.reserveSlots.map((slot, idx) => (
              <div
                key={idx}
                title={slot ? `Reserve: ${slot.name}` : `Reserve Orb ${idx + 1}`}
                className="relative flex h-[42px] w-[42px] items-center justify-center border-[3px] border-[#100c22] bg-[#110c24]"
                style={
                  slot
                    ? {
                        boxShadow: `inset 2px 2px 0 ${slot.lightHex}, inset -2px -2px 0 ${slot.primaryHex}66`,
                      }
                    : {
                        boxShadow: 'inset 2px 2px 0 #0a0616, inset -2px -2px 0 #241b45',
                      }
                }
              >
                {slot ? (
                  <ElementGlyph element={slot.primaryElement} className="h-6 w-6" />
                ) : (
                  <span
                    className="h-2.5 w-2.5 border border-[#3a2f6b] bg-[#1a1438]"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
