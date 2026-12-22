import { memo, useState } from 'react';
import { gameBridge } from '../game/bridge';
import type { AugmentId, GameSnapshot } from '../game/types';
import {
  GrimoireCornerFiligree,
  GrimoireRule,
} from './components/GrimoireCornerFiligree';
import { PixelIcon, type PixelIconName } from './components/PixelIcon';

const AUGMENT_ICONS: Record<AugmentId, PixelIconName> = {
  echoing_rune: 'repeat',
  volatile_catalyst: 'flame',
  prism_split: 'gitFork',
  glass_crown: 'crown',
  twin_crucible: 'sparkles',
  magnetic_tide: 'magnet',
  alchemists_debt: 'scale',
  shatter_ward: 'shield',
  kinetic_drift: 'wind',
  overclocked_sigil: 'zap',
  golden_salvage: 'coins',
  zero_sum_resonance: 'orbit',
};

interface AugmentPickerModalProps {
  snapshot: GameSnapshot;
}

export const AugmentPickerModal = memo(function AugmentPickerModal({
  snapshot,
}: AugmentPickerModalProps) {
  const [banishMode, setBanishMode] = useState(false);
  const canBanish = snapshot.banishesLeft > 0;
  const isBanishing = banishMode && canBanish;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose an Augment"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090616]/88 p-3 sm:p-5"
    >
      <div className="grimoire-panel animate-modal-pop relative flex w-full max-w-4xl flex-col px-5 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
        <GrimoireCornerFiligree />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f4c258]">
              <PixelIcon name="sparkles" className="h-3.5 w-3.5" />
              <span>Level {snapshot.level} · Arcana Boon</span>
            </div>
            <h2 className="font-display mt-1 text-xl font-bold tracking-wide text-[#fff7e8] sm:text-2xl">
              {isBanishing
                ? 'Select Boon to Banish'
                : 'Choose 1 Arcane Augment'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={snapshot.rerollsLeft <= 0}
              onClick={() => {
                setBanishMode(false);
                gameBridge.getCommands()?.rerollAugments();
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf] ${
                snapshot.rerollsLeft > 0
                  ? 'grimoire-btn-plum cursor-pointer'
                  : 'cursor-not-allowed border-[3px] border-[#100c22] bg-[#16102c] text-[#6d6291]'
              }`}
            >
              <PixelIcon name="dices" className="h-4 w-4 text-[#2dd4bf]" />
              <span>Reroll ({snapshot.rerollsLeft})</span>
            </button>

            <button
              type="button"
              disabled={!canBanish}
              onClick={() => setBanishMode((prev) => !prev)}
              className={`inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fb7185] ${
                isBanishing
                  ? 'grimoire-btn-crimson cursor-pointer'
                  : canBanish
                    ? 'grimoire-btn-plum cursor-pointer'
                    : 'cursor-not-allowed border-[3px] border-[#100c22] bg-[#16102c] text-[#6d6291]'
              }`}
            >
              <PixelIcon name="ban" className="h-4 w-4 text-[#fda4af]" />
              <span>
                {isBanishing
                  ? 'Cancel'
                  : `Banish (${snapshot.banishesLeft})`}
              </span>
            </button>
          </div>
        </div>

        <GrimoireRule className="mt-3.5" />

        {/* 3 Collectible Pixel Arcana Boon Cards */}
        <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-5">
          {snapshot.augmentChoices.map(({ spec, slotKind }) => {
            const iconName = AUGMENT_ICONS[spec.id] ?? 'sparkles';
            const accent = isBanishing ? '#fb7185' : spec.accentHex;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  if (isBanishing) {
                    setBanishMode(false);
                    gameBridge.getCommands()?.banishAugment(spec.id);
                  } else {
                    gameBridge.getCommands()?.chooseAugment(spec.id);
                  }
                }}
                className="boon-card group relative flex cursor-pointer flex-col items-center px-4 pb-5 pt-11 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c258]"
                style={{
                  background: isBanishing
                    ? 'linear-gradient(180deg, #3b152a 0%, #3b152a 52%, #1d0c1c 52%, #1d0c1c 100%)'
                    : 'linear-gradient(180deg, #271d50 0%, #271d50 52%, #150f2e 52%, #150f2e 100%)',
                }}
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-2 border-b-2 border-[#100c22]"
                  style={{ backgroundColor: accent }}
                />

                <div
                  className="absolute -top-7 left-1/2 flex h-14 w-14 -translate-x-1/2 items-center justify-center border-[3px] border-[#100c22]"
                  style={{
                    backgroundColor: accent,
                    boxShadow: 'inset 3px 3px 0 rgba(255,255,255,0.5), inset -3px -3px 0 rgba(16,12,34,0.4), 0 4px 0 #090616',
                  }}
                >
                  <PixelIcon name={iconName} className="h-7 w-7 text-[#100c22]" />
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                  <span
                    style={{
                      color: isBanishing
                        ? '#fda4af'
                        : slotKind === 'pivot'
                          ? '#f4c258'
                          : '#2dd4bf',
                    }}
                  >
                    {slotKind === 'pivot' ? 'Pivot' : 'Synergy'}
                  </span>
                  <span aria-hidden="true" className="text-[#8a7db5]">
                    ·
                  </span>
                  <span className="text-[#c7bede]">{spec.roleTag}</span>
                </div>

                <h3
                  className="font-display mt-1.5 text-sm font-bold leading-snug"
                  style={{ color: isBanishing ? '#ffe4e6' : '#fff7e8' }}
                >
                  {spec.name}
                </h3>

                <div
                  className="my-3 h-[3px] w-14"
                  style={{ backgroundColor: accent }}
                />

                <p className="flex-1 text-sm leading-snug text-[#e6dff7]">
                  {spec.description}
                </p>

                <div
                  className="mt-4 w-full border-t-2 border-[#100c22] pt-2.5 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: isBanishing ? '#fb7185' : '#f4c258' }}
                >
                  {isBanishing ? 'Banish & Replace' : 'Claim Augment'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
