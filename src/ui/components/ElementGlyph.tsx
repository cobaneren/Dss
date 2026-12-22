import { memo } from 'react';
import type { ElementId } from '../../game/types';

interface ElementGlyphProps {
  element: ElementId;
  className?: string;
}

const ELEMENT_SRC: Record<ElementId, string> = {
  F: '/assets/px/elem_fire.png',
  W: '/assets/px/elem_water.png',
  E: '/assets/px/elem_earth.png',
  Wi: '/assets/px/elem_wind.png',
};

const ELEMENT_ALT: Record<ElementId, string> = {
  F: 'Fire',
  W: 'Water',
  E: 'Earth',
  Wi: 'Wind',
};

/**
 * High-detail 48x48 native pixel-art elemental crests matching the mage spritesheet.
 */
export const ElementGlyph = memo(function ElementGlyph({
  element,
  className = 'w-7 h-7',
}: ElementGlyphProps) {
  return (
    <img
      src={ELEMENT_SRC[element]}
      alt={ELEMENT_ALT[element]}
      draggable={false}
      className={`pixelated shrink-0 object-contain select-none ${className}`}
    />
  );
});
