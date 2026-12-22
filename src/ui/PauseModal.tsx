import { memo } from 'react';
import { gameBridge } from '../game/bridge';
import { AUGMENT_MAP } from '../game/data/augments';
import type { GameSnapshot, GameSpeed } from '../game/types';
import {
  GrimoireCornerFiligree,
  GrimoireRule,
} from './components/GrimoireCornerFiligree';
import { PixelIcon } from './components/PixelIcon';

interface PauseModalProps {
  snapshot: GameSnapshot;
}

const SPEED_OPTIONS: GameSpeed[] = [1, 1.5, 2];

function ArcaneSwitch({
  label,
  checked,
  accent = 'gold',
  onChange,
}: {
  label: string;
  checked: boolean;
  accent?: 'gold' | 'teal';
  onChange: (next: boolean) => void;
}) {
  const activeColor = accent === 'teal' ? '#2dd4bf' : '#f4c258';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-3 py-1 text-left text-sm font-bold text-[#fff7e8]"
    >
      <span>{label}</span>
      <span
        className="relative inline-flex h-6 w-12 shrink-0 items-center border-[3px] border-[#100c22] p-0.5"
        style={{ backgroundColor: checked ? activeColor : '#120d26' }}
      >
        <span
          className="h-3.5 w-4 border-2 border-[#100c22] bg-[#fff7e8] transition-transform"
          style={{
            transform: checked ? 'translateX(20px)' : 'translateX(0)',
          }}
        />
      </span>
    </button>
  );
}

export const PauseModal = memo(function PauseModal({
  snapshot,
}: PauseModalProps) {
  const { settings } = snapshot;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game paused and settings"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090616]/86 p-3 sm:p-4"
    >
      <div className="grimoire-panel animate-modal-pop relative flex max-h-[92dvh] w-full max-w-lg flex-col p-5 sm:p-6">
        <GrimoireCornerFiligree />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-[#fff7e8]">
              Paused &amp; Settings
            </h2>
            <div className="mt-0.5 text-xs font-medium text-[#c7bede]">
              {snapshot.endlessMode ? 'Endless · ' : ''}Wave {snapshot.wave} (
              {snapshot.waveLabel}) · Level {snapshot.level}
            </div>
          </div>

          <div className="flex items-center gap-1 border-[3px] border-[#100c22] bg-[#130e29] p-1">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => gameBridge.getCommands()?.setGameSpeed(spd)}
                className={`font-mono-tabular min-h-[30px] cursor-pointer px-2 py-0.5 text-[10px] font-bold ${
                  snapshot.gameSpeed === spd
                    ? 'bg-[#f4c258] text-[#100c22] shadow-[inset_1px_1px_0_#fff8dc]'
                    : 'text-[#c7bede] hover:text-[#fff7e8]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        <GrimoireRule className="mt-3" />

        {/* Scrollable Body */}
        <div className="mt-3.5 flex-1 space-y-4 overflow-y-auto pr-1">
          {snapshot.ownedAugments.length > 0 && (
            <div className="grimoire-well p-3">
              <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[#f4c258]">
                Active Augments ({snapshot.ownedAugments.length})
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold">
                {snapshot.ownedAugments.map((augId, idx) => {
                  const aug = AUGMENT_MAP.get(augId);
                  if (!aug) return null;
                  return (
                    <span
                      key={augId}
                      title={aug.description}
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

          {/* Full 7-Control Settings Panel */}
          <div className="space-y-3 text-sm font-medium">
            <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[#5eead4]">
              Visual Readability
            </div>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-bold text-[#fff7e8]">
                <span>Player Spell Opacity</span>
                <span className="font-mono-tabular text-[11px] text-[#5eead4]">
                  {Math.round(settings.spellOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={settings.spellOpacity}
                onChange={(e) =>
                  gameBridge.getCommands()?.updateSettings({
                    spellOpacity: parseFloat(e.target.value),
                  })
                }
                className="grimoire-slider"
              />
            </label>

            <div className="space-y-0.5 pt-1">
              <ArcaneSwitch
                label="Screen Shake"
                checked={settings.screenShake}
                onChange={(v) =>
                  gameBridge.getCommands()?.updateSettings({ screenShake: v })
                }
              />
              <ArcaneSwitch
                label="Damage Numbers"
                checked={settings.damageNumbers}
                onChange={(v) =>
                  gameBridge.getCommands()?.updateSettings({ damageNumbers: v })
                }
              />
              <ArcaneSwitch
                label="High-Contrast Hitbox & Bullets"
                checked={settings.highContrastHitbox}
                accent="teal"
                onChange={(v) =>
                  gameBridge
                    .getCommands()
                    ?.updateSettings({ highContrastHitbox: v })
                }
              />
            </div>

            <div className="font-display border-t-2 border-[#100c22] pt-3 text-[10px] font-bold uppercase tracking-wider text-[#5eead4]">
              Touch Joystick Controls
            </div>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-bold text-[#fff7e8]">
                <span>Joystick Size</span>
                <span className="font-mono-tabular text-[11px] text-[#f4c258]">
                  {settings.joystickSize}px
                </span>
              </div>
              <input
                type="range"
                min={84}
                max={156}
                step={4}
                value={settings.joystickSize}
                onChange={(e) =>
                  gameBridge.getCommands()?.updateSettings({
                    joystickSize: parseInt(e.target.value, 10),
                  })
                }
                className="grimoire-slider grimoire-slider-teal"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-bold text-[#fff7e8]">
                <span>Joystick Opacity</span>
                <span className="font-mono-tabular text-[11px] text-[#f4c258]">
                  {Math.round(settings.joystickOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={0.95}
                step={0.05}
                value={settings.joystickOpacity}
                onChange={(e) =>
                  gameBridge.getCommands()?.updateSettings({
                    joystickOpacity: parseFloat(e.target.value),
                  })
                }
                className="grimoire-slider grimoire-slider-teal"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-bold text-[#fff7e8]">
                <span>Joystick Dead Zone</span>
                <span className="font-mono-tabular text-[11px] text-[#f4c258]">
                  {Math.round(settings.joystickDeadZone * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.35}
                step={0.02}
                value={settings.joystickDeadZone}
                onChange={(e) =>
                  gameBridge.getCommands()?.updateSettings({
                    joystickDeadZone: parseFloat(e.target.value),
                  })
                }
                className="grimoire-slider grimoire-slider-teal"
              />
            </label>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => gameBridge.getCommands()?.resume()}
            className="grimoire-btn-gold font-display inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            <PixelIcon name="play" className="h-4 w-4" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={() => gameBridge.getCommands()?.restart()}
            className="grimoire-btn-plum font-display inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            <PixelIcon name="restart" className="h-4 w-4 text-[#f4c258]" />
            <span>Restart</span>
          </button>
        </div>
      </div>
    </div>
  );
});
