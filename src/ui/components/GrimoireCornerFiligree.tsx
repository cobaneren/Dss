import { memo } from 'react';

interface CornerProps {
  compact?: boolean;
}

// 16x16 ornate antique-gold carved pixel filigree corner with rivets, bevels & ruby jewel
const CORNER_PALETTE: Record<string, string> = {
  K: '#100c22', // dark plum-ink outline
  B: '#7a4f11', // deep bronze shadow
  G: '#c88f2d', // antique gold mid
  Y: '#f4c258', // bright gold
  L: '#ffe79e', // pale gold highlight
  W: '#fff9e6', // specular gleam
  R: '#e11d48', // inset ruby shadow
  P: '#ff6b8b', // inset ruby highlight
};

const CORNER_ROWS: readonly string[] = [
  'KKKKKKKKKKKKKKKK',
  'KWWLLLLYYYYGGGBK',
  'KWLLGGBBGGGGGBBK',
  'KLGGRPKKGGGGKKBK',
  'KLGRPPKGYGGKK..K',
  'KLGKKKGYGGK.....',
  'KYBGGGYGK..KK...',
  'KYBGYYGK..KGK...',
  'KYGGYGK...KKK...',
  'KYGGGK..........',
  'KGGBGK..........',
  'KGGKK...........',
  'KGBK............',
  'KBBK............',
  'KBKK............',
  'KK..............',
];

const cornerSvg = (
  <svg
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    className="pixelated h-full w-full"
  >
    {CORNER_ROWS.map((row, y) =>
      row.split('').map((ch, x) => {
        const fill = CORNER_PALETTE[ch];
        return fill ? (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fill} />
        ) : null;
      })
    )}
  </svg>
);

/**
 * Ornate 16x16 carved antique-gold pixel filigree corner ornaments with inset ruby jewels.
 */
export const GrimoireCornerFiligree = memo(function GrimoireCornerFiligree({
  compact = false,
}: CornerProps) {
  const size = compact ? 'h-6 w-6' : 'h-9 w-9';
  const offset = compact ? '-inset-[6px]' : '-inset-[7px]';

  return (
    <div
      className={`pointer-events-none absolute ${offset} z-10`}
      aria-hidden="true"
    >
      <div className={`absolute left-0 top-0 ${size}`}>{cornerSvg}</div>
      <div className={`absolute right-0 top-0 ${size} scale-x-[-1]`}>
        {cornerSvg}
      </div>
      <div className={`absolute bottom-0 left-0 ${size} scale-y-[-1]`}>
        {cornerSvg}
      </div>
      <div
        className={`absolute bottom-0 right-0 ${size} scale-x-[-1] scale-y-[-1]`}
      >
        {cornerSvg}
      </div>
    </div>
  );
});

const GEM_PALETTE: Record<string, string> = {
  K: '#100c22',
  B: '#7a4f11',
  G: '#f4c258',
  L: '#ffe79e',
  T: '#0f9688',
  C: '#2dd4bf',
  W: '#e6fffa',
};

const GEM_ROWS: readonly string[] = [
  '.....KKKK.....',
  '....KLLGGK....',
  '...KLGTTGGK...',
  '..KLGTCCTGGK..',
  '.KLGTCCWWGGGK.',
  'KGGGTCCWCCGGGK',
  'KGGGTCCCCCGGGK',
  '.KGGGTTTTGGGK.',
  '..KGGGGGGGGK..',
  '...KGBBBBGGK..',
  '....KGGGGK....',
  '.....KKKK.....',
];

export const GrimoireRule = memo(function GrimoireRule({
  className = '',
}: {
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center gap-1.5 ${className}`}
      aria-hidden="true"
    >
      <span className="h-2 w-2 border-2 border-[#100c22] bg-[#ffe79e]" />
      <div className="h-[5px] flex-1 border-y-2 border-[#100c22] bg-[#f4c258] shadow-[inset_0_1px_0_#fff9e6,inset_0_-1px_0_#8f5b12]" />
      <svg
        viewBox="0 0 14 12"
        shapeRendering="crispEdges"
        className="pixelated h-5 w-6 shrink-0"
      >
        {GEM_ROWS.map((row, y) =>
          row.split('').map((ch, x) => {
            const fill = GEM_PALETTE[ch];
            return fill ? (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fill} />
            ) : null;
          })
        )}
      </svg>
      <div className="h-[5px] flex-1 border-y-2 border-[#100c22] bg-[#f4c258] shadow-[inset_0_1px_0_#fff9e6,inset_0_-1px_0_#8f5b12]" />
      <span className="h-2 w-2 border-2 border-[#100c22] bg-[#ffe79e]" />
    </div>
  );
});
