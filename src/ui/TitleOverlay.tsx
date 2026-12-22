import { memo } from 'react';
import { gameBridge } from '../game/bridge';
import { BASE_ELEMENTS, ELEMENT_ORDER } from '../game/data/elements';
import { ElementGlyph } from './components/ElementGlyph';
import {
  GrimoireCornerFiligree,
  GrimoireRule,
} from './components/GrimoireCornerFiligree';
import { PixelIcon } from './components/PixelIcon';

export const TitleOverlay = memo(function TitleOverlay() {
  return (
    <div className="pixel-vignette-bg fixed inset-0 z-30 flex flex-col items-center justify-between px-4 py-6 sm:py-8">
      {/* Top Floating Pixel Display Crest — leaves center open so the animated pixel mage & sanctum shine */}
      <div className="animate-modal-pop flex flex-col items-center text-center">
        <GrimoireRule className="mb-2 w-44 sm:w-56" />
        <h1 className="font-display title-text-stroke text-3xl font-bold tracking-wider text-[#fff7e8] sm:text-5xl [text-wrap:balance]">
          Simya <span className="text-[#f4c258]">Grimoire</span>
        </h1>
        <p className="hud-text-stroke mt-2 max-w-md text-sm font-medium tracking-wide text-[#e5def5] sm:text-base">
          Weave Fire, Water, Earth &amp; Wind into living spells and outlast the
          arcane horde.
        </p>
      </div>

      {/* Bottom Sculpted Pixel Altar Plinth */}
      <div className="grimoire-panel animate-modal-pop relative w-full max-w-md px-6 pb-5 pt-5 text-center">
        <GrimoireCornerFiligree />

        {/* Four Pixel Element Medallions */}
        <div className="flex items-center justify-center gap-4 sm:gap-5">
          {ELEMENT_ORDER.map((id) => {
            const spec = BASE_ELEMENTS[id];
            return (
              <div key={id} className="flex flex-col items-center gap-1.5">
                <div
                  className="flex h-12 w-12 items-center justify-center border-[3px] border-[#100c22] shadow-[inset_2px_2px_0_rgba(255,255,255,0.35),inset_-2px_-2px_0_rgba(0,0,0,0.45),0_3px_0_#090616]"
                  style={{ backgroundColor: spec.darkHex }}
                >
                  <ElementGlyph element={id} className="h-8 w-8" />
                </div>
                <span
                  className="font-display text-[10px] font-bold tracking-wide"
                  style={{ color: spec.lightHex }}
                >
                  {spec.name}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => gameBridge.getCommands()?.startRun()}
          className="grimoire-btn-gold font-display mt-5 inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 px-6 py-3 text-sm font-bold tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
        >
          <PixelIcon name="play" className="h-4 w-4" />
          <span>Enter the Sanctum</span>
        </button>

        <div className="mt-3.5 flex items-center justify-center gap-2 text-xs font-medium text-[#c7bede]">
          <span>WASD / Arrows</span>
          <span aria-hidden="true" className="text-[#f4c258]">
            ·
          </span>
          <span>Left-side touch joystick</span>
        </div>
      </div>
    </div>
  );
});
