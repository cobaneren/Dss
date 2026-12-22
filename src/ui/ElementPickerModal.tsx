import { memo, useEffect, useState } from 'react';
import { gameBridge } from '../game/bridge';
import { BASE_ELEMENTS, ELEMENT_ORDER } from '../game/data/elements';
import type { GameSnapshot } from '../game/types';
import { ElementGlyph } from './components/ElementGlyph';
import {
  GrimoireCornerFiligree,
  GrimoireRule,
} from './components/GrimoireCornerFiligree';

interface ElementPickerModalProps {
  snapshot: GameSnapshot;
}

export const ElementPickerModal = memo(function ElementPickerModal({
  snapshot,
}: ElementPickerModalProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const coarse =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    setIsTouchDevice(coarse);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1') gameBridge.getCommands()?.pickBaseElement('F');
      else if (e.key === '2') gameBridge.getCommands()?.pickBaseElement('W');
      else if (e.key === '3') gameBridge.getCommands()?.pickBaseElement('E');
      else if (e.key === '4') gameBridge.getCommands()?.pickBaseElement('Wi');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const emptyActive = snapshot.activeSlots.findIndex((s) => s === null);
  const emptyReserve = snapshot.reserveSlots.findIndex((s) => s === null);
  const slotHint =
    emptyActive !== -1
      ? `Fills Active Slot ${emptyActive + 1}`
      : emptyReserve !== -1
        ? `Stores in Reserve Slot ${emptyReserve + 1}`
        : 'Merge two spells in Synthesis to free a slot';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose an Element"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090616]/86 p-4"
    >
      <div className="grimoire-panel animate-modal-pop relative w-full max-w-4xl px-5 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-7">
        <GrimoireCornerFiligree />

        {/* Pixel Header */}
        <div className="text-center">
          <h2 className="font-display text-xl font-bold tracking-wide text-[#fff7e8] sm:text-2xl">
            {snapshot.isStartingPick
              ? 'Choose Starting Element'
              : 'Choose an Element'}
          </h2>
          <GrimoireRule className="mx-auto mt-2.5 w-44" />
          <p className="mt-2 text-sm font-bold tracking-wide text-[#5eead4]">
            {slotHint}
          </p>
        </div>

        {/* 4 Pixel-Art Elemental Cards */}
        <div className="mt-10 grid grid-cols-2 gap-4 sm:mt-11 sm:grid-cols-4 sm:gap-5">
          {ELEMENT_ORDER.map((id, index) => {
            const spec = BASE_ELEMENTS[id];
            const ownedCount =
              snapshot.activeSlots.filter((s) => s?.primaryElement === id).length +
              snapshot.reserveSlots.filter((s) => s?.primaryElement === id).length;

            return (
              <button
                key={id}
                type="button"
                onClick={() => gameBridge.getCommands()?.pickBaseElement(id)}
                className="boon-card group relative flex cursor-pointer flex-col items-center px-4 pb-5 pt-11 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c258]"
                style={{
                  background: `linear-gradient(180deg, ${spec.cardBgTop} 0%, ${spec.cardBgTop} 52%, ${spec.cardBgBottom} 52%, ${spec.cardBgBottom} 100%)`,
                }}
              >
                {/* Crisp Flat Jewel Top Strip */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-2 border-b-2 border-[#100c22]"
                  style={{ backgroundColor: spec.primaryHex }}
                />

                {/* Overflowing Pixel Crest Box */}
                <div
                  className="absolute -top-7 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center border-[3px] border-[#100c22]"
                  style={{
                    backgroundColor: spec.darkHex,
                    boxShadow: `inset 3px 3px 0 ${spec.lightHex}88, inset -3px -3px 0 #0a0616, 0 4px 0 #090616`,
                  }}
                >
                  <ElementGlyph element={id} className="h-11 w-11" />
                </div>

                {!isTouchDevice && (
                  <span className="font-mono-tabular absolute right-2 top-3 text-[10px] font-bold text-[#f4c258]">
                    [{index + 1}]
                  </span>
                )}

                <div className="font-display mt-1 text-base font-bold tracking-wide text-[#fff7e8]">
                  {spec.name}
                </div>

                <div
                  className="mt-1 text-xs font-bold tracking-wide"
                  style={{ color: spec.lightHex }}
                >
                  {spec.shortRole}
                </div>

                <div className="my-3 h-[3px] w-12 bg-[#f4c258]/50" />

                <p className="flex-1 text-sm leading-snug text-[#e8e0f5]">
                  {spec.cardLead}
                  <span
                    className="font-bold"
                    style={{ color: spec.lightHex }}
                  >
                    {spec.cardKeyword}
                  </span>
                  {spec.cardTail}
                </p>

                {ownedCount > 0 && (
                  <div className="font-mono-tabular mt-3 text-[10px] font-bold text-[#f4c258]">
                    Owned ×{ownedCount}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {!isTouchDevice && (
          <div className="mt-5 text-center text-xs font-medium text-[#c7bede]">
            Press 1–4 or click a card to claim
          </div>
        )}
      </div>
    </div>
  );
});
