import { memo, useEffect, useRef } from 'react';
import { gameBridge } from '../../game/bridge';
import type { GameSettings } from '../../game/types';

interface TouchJoystickProps {
  active: boolean;
  settings: GameSettings;
}

interface DragTracking {
  pointerId: number;
  originX: number;
  originY: number;
}

/**
 * Pure GPU-composited pixel-art dynamic left-half touch joystick.
 * Updates DOM transforms directly on pointer events with ZERO React re-renders while dragging.
 */
export const TouchJoystick = memo(function TouchJoystick({
  active,
  settings,
}: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragTracking | null>(null);
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;

  const size = settings.joystickSize;
  const knobSize = Math.round(size * 0.42);

  useEffect(() => {
    const hideJoystick = () => {
      dragRef.current = null;
      if (baseRef.current) {
        baseRef.current.style.opacity = '0';
        baseRef.current.style.visibility = 'hidden';
      }
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      gameBridge.getCommands()?.setJoystickVector(0, 0);
    };

    if (!active) {
      hideJoystick();
      return;
    }

    const handlePointerDown = (e: PointerEvent) => {
      if (dragRef.current !== null) return;
      if (e.clientX > window.innerWidth * 0.52) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, [role="dialog"]')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      dragRef.current = {
        pointerId: e.pointerId,
        originX: e.clientX,
        originY: e.clientY,
      };

      const s = settingsRef.current.joystickSize;
      const base = baseRef.current;
      const knob = knobRef.current;
      if (base) {
        base.style.visibility = 'visible';
        base.style.opacity = String(settingsRef.current.joystickOpacity);
        base.style.transform = `translate3d(${e.clientX - s / 2}px, ${e.clientY - s / 2}px, 0px)`;
      }
      if (knob) {
        knob.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      gameBridge.getCommands()?.setJoystickVector(0, 0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const maxR = settingsRef.current.joystickSize * 0.44;
      const dx = e.clientX - current.originX;
      const dy = e.clientY - current.originY;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxR);
      const angle = dist > 0 ? Math.atan2(dy, dx) : 0;

      const knobX = Math.cos(angle) * clampedDist;
      const knobY = Math.sin(angle) * clampedDist;

      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${knobX}px, ${knobY}px, 0px)`;
      }

      const norm = clampedDist / maxR;
      const dz = settingsRef.current.joystickDeadZone;
      if (norm <= dz) {
        gameBridge.getCommands()?.setJoystickVector(0, 0);
      } else {
        const rescaled = (norm - dz) / (1 - dz);
        gameBridge
          .getCommands()
          ?.setJoystickVector(Math.cos(angle) * rescaled, Math.sin(angle) * rescaled);
      }
    };

    const releasePointer = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;
      hideJoystick();
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', releasePointer, { passive: true });
    window.addEventListener('pointercancel', releasePointer, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      hideJoystick();
    };
  }, [active]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20" aria-hidden="true">
      <div
        ref={baseRef}
        style={{
          width: size,
          height: size,
          opacity: 0,
          visibility: 'hidden',
          willChange: 'transform',
        }}
        className="fixed left-0 top-0 border-[3px] border-[#100c22] bg-[#1b1538]/82 shadow-[inset_3px_3px_0_#382b6e,inset_-3px_-3px_0_#0f0a21,0_0_0_2px_#f4c258,0_0_0_5px_#100c22,0_5px_0_#090616]"
      >
        {/* Ornate antique-gold corner studs */}
        <span className="absolute left-1 top-1 h-2 w-2 border border-[#100c22] bg-[#ffe79e]" />
        <span className="absolute right-1 top-1 h-2 w-2 border border-[#100c22] bg-[#f4c258]" />
        <span className="absolute left-1 bottom-1 h-2 w-2 border border-[#100c22] bg-[#f4c258]" />
        <span className="absolute right-1 bottom-1 h-2 w-2 border border-[#100c22] bg-[#b88224]" />
        {/* Beveled pixel cross guides & inner brass square */}
        <div className="absolute left-1/2 top-2 bottom-2 w-[3px] -translate-x-1/2 bg-[#2dd4bf]/35 shadow-[1px_0_0_#100c22]" />
        <div className="absolute top-1/2 left-2 right-2 h-[3px] -translate-y-1/2 bg-[#2dd4bf]/35 shadow-[0_1px_0_#100c22]" />
        <div className="absolute inset-3 border-2 border-[#f4c258]/40" />
        <div
          ref={knobRef}
          style={{
            width: knobSize,
            height: knobSize,
            left: size / 2 - knobSize / 2,
            top: size / 2 - knobSize / 2,
            willChange: 'transform',
          }}
          className="absolute flex items-center justify-center border-[3px] border-[#100c22] bg-[#f4c258] shadow-[inset_3px_3px_0_#fff9e6,inset_-3px_-3px_0_#9e6816,0_3px_0_#090616]"
        >
          <span className="h-3 w-3 border-2 border-[#100c22] bg-[#2dd4bf] shadow-[inset_1px_1px_0_#e6fffa]" />
        </div>
      </div>
    </div>
  );
});
