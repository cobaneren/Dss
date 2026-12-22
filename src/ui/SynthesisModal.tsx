import { memo, useMemo, useRef, useState } from 'react';
import { gameBridge } from '../game/bridge';
import {
  BASE_ELEMENTS,
  ELEMENT_ORDER,
  MAX_EVOLUTION_LEVEL,
  addCounts,
  multisetKey,
} from '../game/data/elements';
import {
  CORE_SPELL_MAP,
  CORE_SPELLS,
  HYBRID_FOUNDATION_SPECS,
  HYBRID_LADDERS,
  HYBRID_LADDER_MAP,
  PURE_LADDERS,
  getBranchSuggestions,
  getHybridStageSpec,
  previewMerge,
} from '../game/data/recipes';
import type {
  ElementCounts,
  ElementId,
  GameSnapshot,
  OwnedSpellSnapshot,
  SlotLocation,
  SpellSpec,
} from '../game/types';
import { ElementGlyph } from './components/ElementGlyph';
import { GrimoireCornerFiligree } from './components/GrimoireCornerFiligree';
import { PixelIcon } from './components/PixelIcon';

interface SynthesisModalProps {
  snapshot: GameSnapshot;
}

type ModalTab = 'craft' | 'tree' | 'codex';
type TreeFilter = 'all' | ElementId | 'hybrids';

const APEX_PATH_LABELS: Record<ElementId, { title: string; apex: string }> = {
  F: { title: 'Fire', apex: 'Ancient Fire Dragon' },
  W: { title: 'Water', apex: 'Abyssal Frost Leviathan' },
  E: { title: 'Earth', apex: 'Primordial Earth Titan' },
  Wi: { title: 'Wind', apex: 'Celestial Storm Wyrm' },
};

const MILESTONE_LEVELS = [1, 5, 12, 16, 20] as const;

const SPRITE_BY_KEY: Record<string, string> = {
  'F:2': '/assets/px/spell_fire.png',
  'W:2': '/assets/px/spell_ice.png',
  'E:2': '/assets/px/spell_earth.png',
  'Wi:2': '/assets/px/spell_wind.png',
  'E:1|F:1': '/assets/px/spell_mortar.png',
  'E:1|F:1|W:1|Wi:1': '/assets/px/spell_spear.png',
};

const GRAFT_GUIDE: readonly {
  el: ElementId;
  steps: readonly string[];
}[] = [
  {
    el: 'F',
    steps: ['+1 Ignite Burn', '+2 Pyre Burst', '+3 Ember Wake', '+4+ Solar Inferno'],
  },
  {
    el: 'W',
    steps: ['+1 Frost Chill', '+2 Ice Shatter ×2', '+3 Crystal Surge ×4', '+4+ Permafrost ×6'],
  },
  {
    el: 'E',
    steps: ['+1 Stone Weight', '+2 Aftershock', '+3 Runic Guard ×1', '+4+ Obsidian Guard'],
  },
  {
    el: 'Wi',
    steps: ['+1 Gale Haste', '+2 Guidance / Split', '+3 Static Arc ×2', '+4+ Tempest Conduit'],
  },
];

function sameLoc(a: SlotLocation | null, b: SlotLocation | null): boolean {
  if (!a || !b) return false;
  return a.zone === b.zone && a.index === b.index;
}

function getSlot(
  snapshot: GameSnapshot,
  loc: SlotLocation | null
): OwnedSpellSnapshot | null {
  if (!loc) return null;
  return loc.zone === 'active'
    ? snapshot.activeSlots[loc.index] ?? null
    : snapshot.reserveSlots[loc.index] ?? null;
}

function formatCountsChips(counts: ElementCounts) {
  return ELEMENT_ORDER.filter((el) => counts[el] > 0).map((el) => ({
    el,
    count: counts[el],
    spec: BASE_ELEMENTS[el],
  }));
}

function findCraftablePairForKey(
  snapshot: GameSnapshot,
  targetKey: string
): [SlotLocation, SlotLocation] | null {
  const entries: { loc: SlotLocation; spell: OwnedSpellSnapshot }[] = [];
  snapshot.activeSlots.forEach((spell, index) => {
    if (spell) entries.push({ loc: { zone: 'active', index }, spell });
  });
  snapshot.reserveSlots.forEach((spell, index) => {
    if (spell) entries.push({ loc: { zone: 'reserve', index }, spell });
  });
  const hasEmptyActive = snapshot.activeSlots.some((s) => s === null);

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      if (
        a.loc.zone === 'reserve' &&
        b.loc.zone === 'reserve' &&
        !hasEmptyActive
      ) {
        continue;
      }
      const sumKey = multisetKey(addCounts(a.spell.counts, b.spell.counts));
      if (sumKey === targetKey) {
        if (a.loc.zone === 'reserve' && b.loc.zone === 'active') {
          return [b.loc, a.loc];
        }
        return [a.loc, b.loc];
      }
    }
  }
  return null;
}

function findMatchingElementSlot(
  snapshot: GameSnapshot,
  baseLoc: SlotLocation,
  el: ElementId
): SlotLocation | null {
  const targetKey = `${el}:1`;
  const hasEmptyActive = snapshot.activeSlots.some((s) => s === null);

  for (let i = 0; i < snapshot.reserveSlots.length; i++) {
    const loc: SlotLocation = { zone: 'reserve', index: i };
    const s = snapshot.reserveSlots[i];
    if (!s || sameLoc(loc, baseLoc)) continue;
    if (baseLoc.zone === 'reserve' && !hasEmptyActive) continue;
    if (s.key === targetKey) return loc;
  }
  for (let i = 0; i < snapshot.activeSlots.length; i++) {
    const loc: SlotLocation = { zone: 'active', index: i };
    const s = snapshot.activeSlots[i];
    if (!s || sameLoc(loc, baseLoc)) continue;
    if (s.key === targetKey) return loc;
  }
  return null;
}

function SpellVisualBadge({
  spec,
  size = 'md',
}: {
  spec: {
    key: string;
    name: string;
    counts: ElementCounts;
    primaryElement: ElementId;
  };
  size?: 'sm' | 'md' | 'lg';
}) {
  const present = ELEMENT_ORDER.filter((el) => spec.counts[el] > 0);
  const spriteSrc = SPRITE_BY_KEY[spec.key];
  const dim =
    size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-6 w-6' : 'h-8 w-8';

  if (spriteSrc) {
    return (
      <img
        src={spriteSrc}
        alt={spec.name}
        draggable={false}
        className={`pixelated object-contain select-none ${dim}`}
      />
    );
  }
  if (present.length <= 1) {
    return (
      <ElementGlyph
        element={present[0] ?? spec.primaryElement}
        className={dim}
      />
    );
  }
  const firstEl = present[0] ?? spec.primaryElement;
  const secondEl = present[1] ?? spec.primaryElement;
  const sub =
    size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <div className={`relative flex items-center justify-center ${dim}`}>
      <ElementGlyph element={firstEl} className={`absolute left-0 top-0 ${sub}`} />
      <ElementGlyph
        element={secondEl}
        className={`absolute bottom-0 right-0 ${sub}`}
      />
    </div>
  );
}

export const SynthesisModal = memo(function SynthesisModal({
  snapshot,
}: SynthesisModalProps) {
  const [tab, setTab] = useState<ModalTab>('craft');
  const [treeFilter, setTreeFilter] = useState<TreeFilter>('all');
  const [firstLoc, setFirstLoc] = useState<SlotLocation | null>(null);
  const [secondLoc, setSecondLoc] = useState<SlotLocation | null>(null);
  const [focusedTreeKey, setFocusedTreeKey] = useState<string>('F:20');
  const [selectedHybridKey, setSelectedHybridKey] = useState<string>('F:1|Wi:1');
  const [dragLoc, setDragLoc] = useState<SlotLocation | null>(null);
  const previewCacheRef = useRef<Map<string, SpellSpec>>(new Map());

  const slotA = getSlot(snapshot, firstLoc);
  const slotB = getSlot(snapshot, secondLoc);
  const validFirst = slotA ? firstLoc : null;
  const validSecond = slotB ? secondLoc : null;

  const hasEmptyActive = snapshot.activeSlots.some((s) => s === null);
  const bothReserveBlocked =
    validFirst?.zone === 'reserve' &&
    validSecond?.zone === 'reserve' &&
    !hasEmptyActive;

  const preview = useMemo(() => {
    if (!slotA || !slotB || bothReserveBlocked) return null;
    return previewMerge(slotA, slotB, previewCacheRef.current);
  }, [slotA, slotB, bothReserveBlocked]);

  const ownedKeyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of snapshot.activeSlots) {
      if (s) map.set(s.key, (map.get(s.key) ?? 0) + 1);
    }
    for (const s of snapshot.reserveSlots) {
      if (s) map.set(s.key, (map.get(s.key) ?? 0) + 1);
    }
    return map;
  }, [snapshot.activeSlots, snapshot.reserveSlots]);

  const craftableMap = useMemo(() => {
    const map = new Map<string, [SlotLocation, SlotLocation]>();
    for (const core of CORE_SPELLS) {
      if (core.mass < 2) continue;
      const pair = findCraftablePairForKey(snapshot, core.key);
      if (pair) map.set(core.key, pair);
    }
    return map;
  }, [snapshot.activeSlots, snapshot.reserveSlots]);

  const branchAnchor = useMemo<{
    loc: SlotLocation;
    spell: OwnedSpellSnapshot;
  } | null>(() => {
    if (validFirst && slotA) return { loc: validFirst, spell: slotA };
    for (let i = 0; i < snapshot.activeSlots.length; i++) {
      const s = snapshot.activeSlots[i];
      if (s) return { loc: { zone: 'active', index: i }, spell: s };
    }
    for (let i = 0; i < snapshot.reserveSlots.length; i++) {
      const s = snapshot.reserveSlots[i];
      if (s) return { loc: { zone: 'reserve', index: i }, spell: s };
    }
    return null;
  }, [validFirst, slotA, snapshot.activeSlots, snapshot.reserveSlots]);

  const branchSuggestions = useMemo(() => {
    if (!branchAnchor) return [];
    return getBranchSuggestions(branchAnchor.spell, previewCacheRef.current);
  }, [branchAnchor]);

  const handleTapSlot = (loc: SlotLocation) => {
    const clicked = getSlot(snapshot, loc);
    if (!clicked) return;
    if (sameLoc(validFirst, loc)) {
      setFirstLoc(validSecond);
      setSecondLoc(null);
      return;
    }
    if (sameLoc(validSecond, loc)) {
      setSecondLoc(null);
      return;
    }
    if (!validFirst) {
      setFirstLoc(loc);
      return;
    }
    if (!validSecond) {
      setSecondLoc(loc);
      return;
    }
    setSecondLoc(loc);
  };

  const handleDropIntoCrucible = (targetSlot: 'A' | 'B') => {
    if (!dragLoc) return;
    if (targetSlot === 'A') {
      if (sameLoc(dragLoc, validSecond)) setSecondLoc(null);
      setFirstLoc(dragLoc);
    } else {
      if (sameLoc(dragLoc, validFirst)) setFirstLoc(null);
      setSecondLoc(dragLoc);
    }
    setDragLoc(null);
  };

  const handleConfirmMerge = () => {
    if (!validFirst || !validSecond || bothReserveBlocked) return;
    const resultKey = preview?.spec.key ?? null;
    const ok = gameBridge.getCommands()?.mergeSlots(validFirst, validSecond);
    if (ok) {
      setFirstLoc(null);
      setSecondLoc(null);
      if (resultKey && CORE_SPELL_MAP.has(resultKey)) {
        setFocusedTreeKey(resultKey);
      }
    }
  };

  const handleQuickForgePair = (pair: [SlotLocation, SlotLocation]) => {
    const ok = gameBridge.getCommands()?.mergeSlots(pair[0], pair[1]);
    if (ok) {
      setFirstLoc(null);
      setSecondLoc(null);
    }
  };

  const focusedSpec = useMemo(() => {
    if (focusedTreeKey.includes('@')) {
      const [hKey, lvStr] = focusedTreeKey.split('@');
      const stage = getHybridStageSpec(hKey, Number(lvStr));
      if (stage) return stage;
    }
    return CORE_SPELL_MAP.get(focusedTreeKey) ?? CORE_SPELLS[0];
  }, [focusedTreeKey]);

  const focusedPair = craftableMap.get(focusedSpec.key) ?? null;
  const activeHybridMeta =
    HYBRID_LADDER_MAP.get(selectedHybridKey) ?? HYBRID_LADDERS[0];

  // Auto-resolve visual roles for Crucible Slot A and Slot B so player always sees which spell is locked Base
  const aIsAutoBase = preview ? !preview.baseSlotSwapped : true;
  const bIsAutoBase = preview ? preview.baseSlotSwapped : false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Infinite Craft Alchemy & 20-Level Skill Tree"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#090616]/90 p-2 sm:p-3.5"
    >
      <div className="grimoire-panel animate-modal-pop relative flex max-h-[95dvh] w-full max-w-6xl flex-col text-[#fff7e8]">
        <GrimoireCornerFiligree />

        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#100c22] bg-[#221947] px-3.5 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2">
              <PixelIcon name="sparkles" className="h-5 w-5 text-[#f4c258]" />
              <h2 className="font-display text-sm font-bold tracking-wide text-[#fff7e8] sm:text-base">
                Alchemy Crucible
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab('craft')}
                className={`font-display min-h-[34px] cursor-pointer px-3 py-1 text-[10px] font-bold whitespace-nowrap ${
                  tab === 'craft'
                    ? 'grimoire-btn-gold'
                    : 'border-2 border-[#100c22] bg-[#191336] text-[#c7bede] hover:text-[#fff7e8]'
                }`}
              >
                Infinite Craft
              </button>
              <button
                type="button"
                onClick={() => setTab('tree')}
                className={`font-display min-h-[34px] cursor-pointer px-3 py-1 text-[10px] font-bold whitespace-nowrap ${
                  tab === 'tree'
                    ? 'grimoire-btn-turquoise'
                    : 'border-2 border-[#100c22] bg-[#191336] text-[#c7bede] hover:text-[#fff7e8]'
                }`}
              >
                Skill Tree (20 Lv)
                {craftableMap.size > 0 ? ` · ${craftableMap.size}` : ''}
              </button>
              <button
                type="button"
                onClick={() => setTab('codex')}
                className={`font-display min-h-[34px] cursor-pointer px-3 py-1 text-[10px] font-bold whitespace-nowrap ${
                  tab === 'codex'
                    ? 'grimoire-btn-gold'
                    : 'border-2 border-[#100c22] bg-[#191336] text-[#c7bede] hover:text-[#fff7e8]'
                }`}
              >
                Codex ({snapshot.forgedCodex.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-tabular hidden text-[11px] font-bold text-[#c7bede] md:inline">
              {snapshot.syntheses} Forged
            </span>
            {!snapshot.mustFreeSlotForLevelUp && (
              <button
                type="button"
                onClick={() => gameBridge.getCommands()?.closeSynthesis()}
                className="grimoire-btn-plum font-display inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 px-3 py-1 text-[11px] font-bold whitespace-nowrap"
              >
                <PixelIcon name="close" className="h-3.5 w-3.5 text-[#f4c258]" />
                <span>Resume</span>
              </button>
            )}
          </div>
        </div>

        {/* Mandatory Full-Inventory Notice */}
        {snapshot.mustFreeSlotForLevelUp && (
          <div className="border-b-[3px] border-[#100c22] bg-[#451a36] px-4 py-1.5 text-center text-xs font-bold text-[#ffe08a]">
            Inventory Full (7/7) — Infuse two spells or Salvage a Reserve orb to claim Level {snapshot.level}.
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1: NON-DESTRUCTIVE INFINITE CRAFT WORKBENCH                   */}
        {/* ================================================================= */}
        {tab === 'craft' && (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
            {/* LEFT PANEL (5 cols): Active 4 + Reserve 3 Inventory */}
            <div className="flex flex-col gap-3 border-b-[3px] border-[#100c22] bg-[#15102d] p-3.5 lg:col-span-5 lg:overflow-y-auto lg:border-b-0 lg:border-r-[3px]">
              <div className="flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#ffe08a]">
                  Active Spells (4)
                </span>
                <span className="text-[11px] text-[#a79bc9]">
                  Higher Lv auto-locks as Base Spell
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {snapshot.activeSlots.map((slot, index) => {
                  const loc: SlotLocation = { zone: 'active', index };
                  const isA = sameLoc(validFirst, loc);
                  const isB = sameLoc(validSecond, loc);
                  const isGrandApex = (slot?.mass ?? 0) >= MAX_EVOLUTION_LEVEL;
                  return (
                    <button
                      key={`craft-a-${index}`}
                      type="button"
                      disabled={!slot}
                      draggable={Boolean(slot)}
                      onDragStart={() => setDragLoc(loc)}
                      onDragEnd={() => setDragLoc(null)}
                      onClick={() => handleTapSlot(loc)}
                      className={`relative flex min-h-[82px] flex-col justify-between border-[3px] p-2.5 text-left transition-transform active:translate-y-[1px] ${
                        slot
                          ? 'cursor-pointer bg-[#1c153a] hover:bg-[#251d4d]'
                          : 'cursor-default border-[#251d47] bg-[#100b22] opacity-50'
                      }`}
                      style={{
                        borderColor: isA
                          ? '#f4c258'
                          : isB
                            ? '#2dd4bf'
                            : slot
                              ? '#100c22'
                              : '#251d47',
                        boxShadow: slot
                          ? isA
                            ? '0 0 0 2px #f4c258, 0 3px 0 #090616'
                            : isB
                              ? '0 0 0 2px #2dd4bf, 0 3px 0 #090616'
                              : `inset 0 3px 0 ${slot.primaryHex}, 0 3px 0 #090616`
                          : undefined,
                      }}
                    >
                      {slot ? (
                        <>
                          <div className="flex items-center justify-between gap-1.5">
                            <SpellVisualBadge spec={slot} size="sm" />
                            <span
                              className={`font-mono-tabular px-1.5 py-0.5 text-[9px] font-bold ${
                                isGrandApex
                                  ? 'bg-[#f4c258] text-[#100c22]'
                                  : 'bg-[#100c22] text-[#ffe08a]'
                              }`}
                            >
                              Lv.{slot.mass}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <div className="truncate text-xs font-bold text-[#fff7e8]">
                              {slot.name}
                            </div>
                            <div className="font-mono-tabular mt-0.5 flex flex-wrap gap-1.5 text-[10px] text-[#b8add4]">
                              {formatCountsChips(slot.counts).map(
                                ({ el, count, spec }) => (
                                  <span key={el} style={{ color: spec.lightHex }}>
                                    {spec.name[0]}×{count}
                                  </span>
                                )
                              )}
                            </div>
                            {slot.graftedTraits.length > 0 && (
                              <div className="mt-0.5 truncate text-[9px] font-bold text-[#5eead4]">
                                {slot.graftedTraits[slot.graftedTraits.length - 1]}
                              </div>
                            )}
                          </div>
                          {(isA || isB) && (
                            <span
                              className="font-mono-tabular absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center border-2 border-[#100c22] text-[10px] font-bold text-[#100c22]"
                              style={{
                                backgroundColor: isA ? '#f4c258' : '#2dd4bf',
                              }}
                            >
                              {isA ? 'A' : 'B'}
                            </span>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-1 items-center justify-center text-[11px] font-bold text-[#5a4e85]">
                          Empty Slot
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Reserve 3 Orbs */}
              <div className="mt-1 flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#5eead4]">
                  Reserve Fuel (3)
                </span>
                <span className="text-[11px] text-[#a79bc9]">
                  Infuse or Salvage +18 HP
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {snapshot.reserveSlots.map((slot, index) => {
                  const loc: SlotLocation = { zone: 'reserve', index };
                  const isA = sameLoc(validFirst, loc);
                  const isB = sameLoc(validSecond, loc);
                  return (
                    <div key={`craft-r-${index}`} className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={!slot}
                        draggable={Boolean(slot)}
                        onDragStart={() => setDragLoc(loc)}
                        onDragEnd={() => setDragLoc(null)}
                        onClick={() => handleTapSlot(loc)}
                        className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 border-[3px] p-2 transition-transform active:translate-y-[1px] ${
                          slot
                            ? 'cursor-pointer bg-[#1c153a] hover:bg-[#251d4d]'
                            : 'cursor-default border-[#251d47] bg-[#100b22] opacity-50'
                        }`}
                        style={{
                          borderColor: isA
                            ? '#f4c258'
                            : isB
                              ? '#2dd4bf'
                              : slot
                                ? '#100c22'
                                : '#251d47',
                          boxShadow: slot
                            ? isA
                              ? '0 0 0 2px #f4c258, 0 3px 0 #090616'
                              : isB
                                ? '0 0 0 2px #2dd4bf, 0 3px 0 #090616'
                                : `inset 0 3px 0 ${slot.primaryHex}, 0 3px 0 #090616`
                            : undefined,
                        }}
                      >
                        {slot ? (
                          <>
                            <ElementGlyph
                              element={slot.primaryElement}
                              className="h-6 w-6"
                            />
                            <span className="truncate text-[10px] font-bold text-[#fff7e8]">
                              {slot.name}
                            </span>
                            {(isA || isB) && (
                              <span
                                className="font-mono-tabular absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center border-2 border-[#100c22] text-[10px] font-bold text-[#100c22]"
                                style={{
                                  backgroundColor: isA ? '#f4c258' : '#2dd4bf',
                                }}
                              >
                                {isA ? 'A' : 'B'}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] font-bold text-[#5a4e85]">
                            Empty
                          </span>
                        )}
                      </button>
                      {slot && (
                        <button
                          type="button"
                          onClick={() => {
                            if (sameLoc(validFirst, loc)) setFirstLoc(null);
                            if (sameLoc(validSecond, loc)) setSecondLoc(null);
                            gameBridge.getCommands()?.salvageReserve(index);
                          }}
                          className="cursor-pointer border-2 border-[#100c22] bg-[#14303d] py-1 text-[10px] font-bold text-[#7ef6e5] hover:bg-[#1a4052]"
                        >
                          Salvage +18 HP
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT PANEL (7 cols): Live Crucible + Non-Destructive Next Steps */}
            <div className="flex flex-col justify-between gap-4 bg-[#110c24] p-4 lg:col-span-7 lg:overflow-y-auto">
              <div className="border-[3px] border-[#100c22] bg-[#1b1438] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-[#ffe08a]">
                    Gradual Evolution Crucible (Lv.1 → Lv.20+)
                  </span>
                  {(validFirst || validSecond) && (
                    <div className="flex items-center gap-3">
                      {validFirst && validSecond && (
                        <button
                          type="button"
                          onClick={() => {
                            setFirstLoc(validSecond);
                            setSecondLoc(validFirst);
                          }}
                          className="cursor-pointer text-xs font-bold text-[#5eead4] hover:text-[#fff7e8]"
                        >
                          Swap A/B
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setFirstLoc(null);
                          setSecondLoc(null);
                        }}
                        className="cursor-pointer text-xs font-bold text-[#b2a7d1] hover:text-[#fff7e8]"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {/* [A Base] + [B Infusion] = [Evolved Result] */}
                <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr_auto_1.35fr]">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropIntoCrucible('A')}
                    onClick={() => validFirst && setFirstLoc(null)}
                    className={`flex min-h-[86px] flex-col items-center justify-center border-[3px] p-2 text-center ${
                      slotA
                        ? aIsAutoBase
                          ? 'cursor-pointer border-[#f4c258] bg-[#241b4b]'
                          : 'cursor-pointer border-[#2dd4bf] bg-[#152d3c]'
                        : 'border-dashed border-[#4b3c82] bg-[#120d26]'
                    }`}
                  >
                    {slotA ? (
                      <>
                        <SpellVisualBadge spec={slotA} size="md" />
                        <div
                          className={`mt-1 truncate text-xs font-bold ${
                            aIsAutoBase ? 'text-[#ffe08a]' : 'text-[#5eead4]'
                          }`}
                        >
                          {slotA.name}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[#b8add4]">
                          {aIsAutoBase ? 'BASE' : 'Infusion'} · Lv.{slotA.mass}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-[#8274b0]">
                        Slot A
                      </span>
                    )}
                  </div>

                  <div className="flex justify-center">
                    <PixelIcon name="plus" className="h-5 w-5 text-[#f4c258]" />
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropIntoCrucible('B')}
                    onClick={() => validSecond && setSecondLoc(null)}
                    className={`flex min-h-[86px] flex-col items-center justify-center border-[3px] p-2 text-center ${
                      slotB
                        ? bIsAutoBase
                          ? 'cursor-pointer border-[#f4c258] bg-[#241b4b]'
                          : 'cursor-pointer border-[#2dd4bf] bg-[#152d3c]'
                        : 'border-dashed border-[#4b3c82] bg-[#120d26]'
                    }`}
                  >
                    {slotB ? (
                      <>
                        <SpellVisualBadge spec={slotB} size="md" />
                        <div
                          className={`mt-1 truncate text-xs font-bold ${
                            bIsAutoBase ? 'text-[#ffe08a]' : 'text-[#5eead4]'
                          }`}
                        >
                          {slotB.name}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[#b8add4]">
                          {bIsAutoBase ? 'BASE' : 'Infusion'} · Lv.{slotB.mass}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-[#8274b0]">
                        Slot B
                      </span>
                    )}
                  </div>

                  <div className="flex justify-center font-display text-lg font-bold text-[#ffe08a]">
                    =
                  </div>

                  <div
                    className="flex min-h-[86px] flex-col items-center justify-center border-[3px] p-2.5 text-center"
                    style={{
                      borderColor: preview
                        ? preview.spec.mass >= MAX_EVOLUTION_LEVEL
                          ? '#f4c258'
                          : preview.spec.primaryHex
                        : '#2f2559',
                      backgroundColor: preview ? '#261d4e' : '#120d26',
                    }}
                  >
                    {bothReserveBlocked ? (
                      <span className="text-xs font-bold text-[#fda4af]">
                        Active Full — pick 1 Active spell
                      </span>
                    ) : preview ? (
                      <>
                        <SpellVisualBadge spec={preview.spec} size="md" />
                        <div className="font-display mt-1 text-xs font-bold text-[#fff7e8]">
                          {preview.spec.name}
                        </div>
                        <div className="font-mono-tabular text-[10px] font-bold text-[#ffe08a]">
                          {preview.massProgressLabel}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-[#786b9e]">
                        Evolved Spell
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Result Details */}
                {preview && !bothReserveBlocked && (
                  <div className="mt-3.5 border-t-2 border-[#2a2054] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#ffe08a]">
                        {preview.spec.evolutionTitle}
                      </div>
                      <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        {preview.spec.pureResonancePct > 0 && (
                          <span className="border border-[#100c22] bg-[#3b290c] px-2 py-0.5 text-[#ffe08a]">
                            +{preview.spec.pureResonancePct}% Pure Mastery
                          </span>
                        )}
                        {preview.spec.diversityBonusPct > 0 && (
                          <span className="border border-[#100c22] bg-[#123845] px-2 py-0.5 text-[#5eead4]">
                            +{preview.spec.diversityBonusPct}% Hybrid Synergy
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Lv.1 -> Lv.20 Progress Bar */}
                    <div className="mt-2 flex items-center gap-2">
                      <div className="inked-bar h-2.5 flex-1 overflow-hidden bg-[#120d26]">
                        <div
                          className="h-full bg-[#f4c258]"
                          style={{
                            width: `${Math.min(
                              100,
                              (preview.spec.mass / MAX_EVOLUTION_LEVEL) * 100
                            )}%`,
                            boxShadow: 'inset 0 2px 0 #fff3c4',
                          }}
                        />
                      </div>
                      <span className="font-mono-tabular text-[10px] font-bold text-[#c7bede]">
                        Lv.{preview.spec.mass}/{MAX_EVOLUTION_LEVEL}
                      </span>
                    </div>

                    {/* New Extra Grafted Trait Callout */}
                    {preview.addedTraitLabel && (
                      <div className="mt-2 border-2 border-[#100c22] bg-[#123542] px-2.5 py-1 text-xs font-bold text-[#7ef6e5]">
                        New Extra Trait: {preview.addedTraitLabel} (Base spell preserved)
                      </div>
                    )}

                    {/* All Active Grafted Traits */}
                    {preview.spec.graftedTraits.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold text-[#5eead4]">
                        {preview.spec.graftedTraits.map((tr) => (
                          <span
                            key={tr}
                            className="border border-[#234c5e] bg-[#102533] px-1.5 py-0.5"
                          >
                            {tr}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-1.5 text-sm leading-snug text-[#e8e0f5]">
                      {preview.spec.summary}
                    </p>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmMerge}
                        className="grimoire-btn-gold font-display inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 px-5 py-2 text-xs font-bold tracking-wider"
                      >
                        <PixelIcon name="flame" className="h-4 w-4" />
                        <span>
                          Evolve to {preview.spec.name} (Lv.{preview.spec.mass})
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* BOTTOM: Live Non-Destructive Next Evolutions Strip */}
              {branchAnchor && (
                <div className="border-[3px] border-[#100c22] bg-[#171130] p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SpellVisualBadge spec={branchAnchor.spell} size="sm" />
                      <span className="font-display text-xs font-bold text-[#fff7e8]">
                        Infuse into {branchAnchor.spell.name} (Lv.
                        {branchAnchor.spell.mass})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#9c8ec4]">
                      Same element → Lv.20 Apex · Other → Adds Extra Trait
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {branchSuggestions.map((b) => {
                      const elSpec = BASE_ELEMENTS[b.addedElement];
                      const ownedOrbLoc = findMatchingElementSlot(
                        snapshot,
                        branchAnchor.loc,
                        b.addedElement
                      );
                      const isBigMilestone =
                        b.resultSpec.mass === 12 ||
                        b.resultSpec.mass === 16 ||
                        b.resultSpec.mass === MAX_EVOLUTION_LEVEL;

                      return (
                        <button
                          key={b.addedElement}
                          type="button"
                          onClick={() => {
                            if (ownedOrbLoc) {
                              setFirstLoc(branchAnchor.loc);
                              setSecondLoc(ownedOrbLoc);
                            } else if (CORE_SPELL_MAP.has(b.resultSpec.key)) {
                              setFocusedTreeKey(b.resultSpec.key);
                              setTreeFilter(
                                b.resultSpec.isPurePath
                                  ? b.resultSpec.primaryElement
                                  : 'hybrids'
                              );
                              setTab('tree');
                            }
                          }}
                          className="flex cursor-pointer flex-col justify-between border-2 p-2.5 text-left transition-transform hover:-translate-y-0.5 active:translate-y-[1px]"
                          style={{
                            borderColor: ownedOrbLoc
                              ? '#2dd4bf'
                              : isBigMilestone
                                ? '#f4c258'
                                : '#2f2559',
                            backgroundColor: ownedOrbLoc
                              ? '#123340'
                              : isBigMilestone
                                ? '#2b1e4a'
                                : '#1c153a',
                            boxShadow: ownedOrbLoc
                              ? '0 0 0 1px #2dd4bf, 0 3px 0 #090616'
                              : '0 3px 0 #090616',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold"
                              style={{ color: elSpec.lightHex }}
                            >
                              +
                              <ElementGlyph
                                element={b.addedElement}
                                className="h-3.5 w-3.5"
                              />
                              {elSpec.name}
                            </span>
                            {ownedOrbLoc ? (
                              <span className="font-display bg-[#2dd4bf] px-1 py-0.5 text-[8px] font-bold text-[#0e1624]">
                                READY
                              </span>
                            ) : b.isPureStep ? (
                              <span className="text-[9px] font-bold text-[#f4c258]">
                                Lv.{b.resultSpec.mass}
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold text-[#5eead4]">
                                +TRAIT
                              </span>
                            )}
                          </div>

                          <div className="mt-2">
                            <div className="truncate text-xs font-bold text-[#fff7e8]">
                              {b.resultSpec.name}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-[#c7bede]">
                              {b.addedTrait ??
                                b.resultSpec.evolutionTitle?.split('·')[1]?.trim() ??
                                `Lv.${b.resultSpec.mass}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: FULL-VIEW 20-LEVEL SKILL TREE (Zero Horizontal Clipping!)  */}
        {/* ================================================================= */}
        {tab === 'tree' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#110c24]">
            {/* Element Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#100c22] bg-[#1a1336] px-4 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTreeFilter('all')}
                  className={`font-display cursor-pointer border-2 px-2.5 py-1 text-[10px] font-bold ${
                    treeFilter === 'all'
                      ? 'border-[#ffe08a] bg-[#362769] text-[#ffe08a]'
                      : 'border-[#100c22] bg-[#140f2c] text-[#b8add4] hover:text-[#fff7e8]'
                  }`}
                >
                  Overview (4 Paths)
                </button>
                {ELEMENT_ORDER.map((el) => {
                  const elSpec = BASE_ELEMENTS[el];
                  const active = treeFilter === el;
                  return (
                    <button
                      key={el}
                      type="button"
                      onClick={() => setTreeFilter(el)}
                      className="inline-flex cursor-pointer items-center gap-1.5 border-2 px-2.5 py-1 text-[10px] font-bold"
                      style={{
                        borderColor: active ? elSpec.lightHex : '#100c22',
                        backgroundColor: active ? '#2b2057' : '#140f2c',
                        color: active ? elSpec.lightHex : '#c7bede',
                      }}
                    >
                      <ElementGlyph element={el} className="h-3.5 w-3.5" />
                      <span>{elSpec.name} (1–20)</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setTreeFilter('hybrids')}
                  className={`font-display cursor-pointer border-2 px-2.5 py-1 text-[10px] font-bold ${
                    treeFilter === 'hybrids'
                      ? 'border-[#2dd4bf] bg-[#133845] text-[#5eead4]'
                      : 'border-[#100c22] bg-[#140f2c] text-[#b8add4] hover:text-[#fff7e8]'
                  }`}
                >
                  Hybrids (1–20)
                </button>
              </div>
              <span className="hidden text-[11px] font-bold text-[#9c8ec4] xl:inline">
                Click any element tab to inspect all 20 gradual levels
              </span>
            </div>

            {/* Tree Body */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
              {/* OVERVIEW: 4 Element Roads showing 5 Milestone Checkpoints (Lv.1 -> 5 -> 12 -> 16 -> 20) */}
              {treeFilter === 'all' && (
                <div className="flex flex-col gap-3">
                  {ELEMENT_ORDER.map((el) => {
                    const elSpec = BASE_ELEMENTS[el];
                    return (
                      <div
                        key={el}
                        className="border-2 border-[#251d4a] bg-[#171130] p-3"
                        style={{
                          boxShadow: `inset 4px 0 0 ${elSpec.primaryHex}`,
                        }}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ElementGlyph element={el} className="h-4 w-4" />
                            <span
                              className="font-display text-xs font-bold"
                              style={{ color: elSpec.lightHex }}
                            >
                              {elSpec.name} Path (Lv.1 → Lv.20)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTreeFilter(el)}
                            className="cursor-pointer border border-[#3a2d6b] bg-[#221947] px-2 py-0.5 text-[10px] font-bold text-[#ffe08a] hover:bg-[#2f2361]"
                          >
                            View All 20 Levels →
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                          {MILESTONE_LEVELS.map((lv) => {
                            const nodeKey = `${el}:${lv}`;
                            const spec = CORE_SPELL_MAP.get(nodeKey);
                            const def = PURE_LADDERS[el][lv - 1];
                            if (!spec || !def) return null;
                            const pair = craftableMap.get(nodeKey);
                            const owned = ownedKeyCounts.get(nodeKey) ?? 0;
                            const isFocused = focusedSpec.key === nodeKey;
                            const isGrand = lv === 20;

                            return (
                              <button
                                key={nodeKey}
                                type="button"
                                onClick={() => setFocusedTreeKey(nodeKey)}
                                onDoubleClick={() => {
                                  if (pair) handleQuickForgePair(pair);
                                }}
                                className="flex cursor-pointer flex-col justify-between border-[3px] p-2.5 text-left transition-transform hover:-translate-y-0.5"
                                style={{
                                  borderColor: isFocused
                                    ? '#ffe08a'
                                    : pair
                                      ? '#2dd4bf'
                                      : owned > 0
                                        ? '#f4c258'
                                        : isGrand
                                          ? elSpec.primaryHex
                                          : '#2c2254',
                                  backgroundColor: pair
                                    ? '#123642'
                                    : isGrand
                                      ? '#261a47'
                                      : '#1d163b',
                                }}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`font-mono-tabular text-[9px] font-bold ${
                                      isGrand
                                        ? 'bg-[#f4c258] px-1.5 py-0.5 text-[#100c22]'
                                        : lv >= 12
                                          ? 'text-[#ffe08a]'
                                          : 'text-[#9c8ec4]'
                                    }`}
                                  >
                                    Lv.{lv}
                                  </span>
                                  {owned > 0 && (
                                    <span className="font-mono-tabular bg-[#f4c258] px-1 text-[9px] font-bold text-[#100c22]">
                                      ×{owned}
                                    </span>
                                  )}
                                  {pair && owned === 0 && (
                                    <span className="font-display bg-[#2dd4bf] px-1 text-[8px] font-bold text-[#0e1624]">
                                      READY
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <SpellVisualBadge spec={spec} size="sm" />
                                  <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-[#fff7e8]">
                                      {def.name}
                                    </div>
                                    <div className="truncate text-[10px] text-[#b8add4]">
                                      {def.perkTag}
                                    </div>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* SINGLE ELEMENT FULL 20-LEVEL LADDER (4 rows x 5 cols = 100% readable!) */}
              {treeFilter !== 'all' && treeFilter !== 'hybrids' && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ElementGlyph element={treeFilter} className="h-5 w-5" />
                      <span
                        className="font-display text-sm font-bold"
                        style={{ color: BASE_ELEMENTS[treeFilter].lightHex }}
                      >
                        {BASE_ELEMENTS[treeFilter].name} — Full 20-Level Evolution Ladder
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#ffe08a]">
                      Lv.1–5 Gentle Core · Lv.6–11 Mastery · Lv.12 Awakening · Lv.20{' '}
                      {APEX_PATH_LABELS[treeFilter].apex}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                    {PURE_LADDERS[treeFilter].map((def) => {
                      const nodeKey = `${treeFilter}:${def.level}`;
                      const spec = CORE_SPELL_MAP.get(nodeKey);
                      if (!spec) return null;
                      const pair = craftableMap.get(nodeKey);
                      const owned = ownedKeyCounts.get(nodeKey) ?? 0;
                      const isFocused = focusedSpec.key === nodeKey;
                      const isAwaken =
                        def.level === 12 || def.level === 16 || def.level === 20;

                      return (
                        <button
                          key={nodeKey}
                          type="button"
                          onClick={() => setFocusedTreeKey(nodeKey)}
                          onDoubleClick={() => {
                            if (pair) handleQuickForgePair(pair);
                          }}
                          className="flex cursor-pointer flex-col justify-between border-[3px] p-2.5 text-left transition-transform hover:-translate-y-0.5"
                          style={{
                            borderColor: isFocused
                              ? '#ffe08a'
                              : pair
                                ? '#2dd4bf'
                                : owned > 0
                                  ? '#f4c258'
                                  : isAwaken
                                    ? BASE_ELEMENTS[treeFilter].primaryHex
                                    : '#2c2254',
                            backgroundColor: pair
                              ? '#123642'
                              : def.level === 20
                                ? '#2b1b4a'
                                : def.level >= 12
                                  ? '#211742'
                                  : '#1b1438',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-mono-tabular text-[10px] font-bold ${
                                def.level === 20
                                  ? 'bg-[#f4c258] px-1.5 py-0.5 text-[#100c22]'
                                  : isAwaken
                                    ? 'text-[#ffe08a]'
                                    : 'text-[#9c8ec4]'
                              }`}
                            >
                              Lv.{def.level}
                            </span>
                            {owned > 0 && (
                              <span className="font-mono-tabular bg-[#f4c258] px-1 text-[9px] font-bold text-[#100c22]">
                                ×{owned}
                              </span>
                            )}
                            {pair && owned === 0 && (
                              <span className="font-display bg-[#2dd4bf] px-1 text-[8px] font-bold text-[#0e1624]">
                                READY
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5">
                            <div className="truncate text-xs font-bold text-[#fff7e8]">
                              {def.name}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] font-bold text-[#5eead4]">
                              {def.perkTag}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* HYBRIDS FULL 20-LEVEL LADDERS & TRAIT GRAFTING */}
              {treeFilter === 'hybrids' && (
                <div className="flex flex-col gap-4">
                  {/* 7 Hybrid Path Selector Cards */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-[#ffe08a]">
                        7 Hybrid Evolution Paths (Lv.2/4 → Lv.20 GRAND APEX)
                      </span>
                      <span className="text-[11px] font-bold text-[#9c8ec4]">
                        Click any Hybrid to inspect all of its gradual levels up to Lv.20
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                      {HYBRID_FOUNDATION_SPECS.map((spec) => {
                        const pair = craftableMap.get(spec.key);
                        const isSelected = activeHybridMeta.key === spec.key;
                        return (
                          <button
                            key={spec.key}
                            type="button"
                            onClick={() => {
                              setSelectedHybridKey(spec.key);
                              setFocusedTreeKey(spec.key);
                            }}
                            onDoubleClick={() => {
                              if (pair) handleQuickForgePair(pair);
                            }}
                            className="flex cursor-pointer flex-col justify-between gap-1 border-[3px] p-2 text-left transition-transform hover:-translate-y-0.5"
                            style={{
                              borderColor: isSelected
                                ? '#ffe08a'
                                : pair
                                  ? '#2dd4bf'
                                  : '#2c2254',
                              backgroundColor: isSelected
                                ? '#291f52'
                                : pair
                                  ? '#123642'
                                  : '#1b1438',
                              boxShadow: `inset 0 3px 0 ${spec.primaryHex}, 0 3px 0 #090616`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <SpellVisualBadge spec={spec} size="sm" />
                              {pair ? (
                                <span className="font-display bg-[#2dd4bf] px-1 text-[8px] font-bold text-[#0e1624]">
                                  READY
                                </span>
                              ) : (
                                <span className="font-mono-tabular text-[9px] font-bold text-[#f4c258]">
                                  Lv.{spec.mass}–20
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="truncate text-[11px] font-bold text-[#fff7e8]">
                                {spec.name}
                              </div>
                              <div className="truncate text-[9px] font-bold text-[#b8add4]">
                                {spec.requirementLabel}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Hybrid Full 20-Level Evolution Ladder */}
                  <div className="border-2 border-[#251d4a] bg-[#16102e] p-3">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-display text-sm font-bold"
                          style={{ color: activeHybridMeta.lightHex }}
                        >
                          {activeHybridMeta.title} — Full Evolution Ladder (Lv.{activeHybridMeta.startLevel} → Lv.20)
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#ffe08a]">
                        Feed ANY orb to climb · Off-elements graft Extra Traits · Lv.20{' '}
                        {activeHybridMeta.apexName}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                      {activeHybridMeta.levels.map((def) => {
                        const stageKey =
                          def.level === activeHybridMeta.startLevel
                            ? activeHybridMeta.key
                            : `${activeHybridMeta.key}@${def.level}`;
                        const isFocused = focusedTreeKey === stageKey;
                        const isMilestone =
                          def.level === 8 ||
                          def.level === 12 ||
                          def.level === 16 ||
                          def.level === 20;

                        return (
                          <button
                            key={stageKey}
                            type="button"
                            onClick={() => setFocusedTreeKey(stageKey)}
                            className="flex cursor-pointer flex-col justify-between border-[3px] p-2.5 text-left transition-transform hover:-translate-y-0.5"
                            style={{
                              borderColor: isFocused
                                ? '#ffe08a'
                                : isMilestone
                                  ? activeHybridMeta.primaryHex
                                  : '#2c2254',
                              backgroundColor:
                                def.level === 20
                                  ? '#2b1b4a'
                                  : isMilestone
                                    ? '#211742'
                                    : '#1b1438',
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`font-mono-tabular text-[10px] font-bold ${
                                  def.level === 20
                                    ? 'bg-[#f4c258] px-1.5 py-0.5 text-[#100c22]'
                                    : isMilestone
                                      ? 'text-[#ffe08a]'
                                      : 'text-[#9c8ec4]'
                                }`}
                              >
                                Lv.{def.level}
                              </span>
                              {def.level === activeHybridMeta.startLevel && (
                                <span className="text-[9px] font-bold text-[#5eead4]">
                                  BASE
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5">
                              <div className="truncate text-xs font-bold text-[#fff7e8]">
                                {def.name}
                              </div>
                              <div className="mt-0.5 truncate text-[10px] font-bold text-[#5eead4]">
                                {def.perkTag}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Extra Element Grafting Reference */}
                  <div className="border-2 border-[#251d4a] bg-[#171130] p-3.5">
                    <div className="mb-2 font-display text-xs font-bold text-[#5eead4]">
                      Extra Elemental Traits (Ekstra Özellik — Never Wipes Your Base Spell!)
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {GRAFT_GUIDE.map(({ el, steps }) => {
                        const elSpec = BASE_ELEMENTS[el];
                        return (
                          <div
                            key={el}
                            className="border-2 border-[#100c22] bg-[#1d163b] p-2.5"
                            style={{
                              boxShadow: `inset 0 3px 0 ${elSpec.primaryHex}`,
                            }}
                          >
                            <div className="flex items-center gap-1.5">
                              <ElementGlyph element={el} className="h-4 w-4" />
                              <span
                                className="font-display text-xs font-bold"
                                style={{ color: elSpec.lightHex }}
                              >
                                +{elSpec.name} Infusion
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-col gap-1 text-[11px] text-[#d7cfeb]">
                              {steps.map((st) => (
                                <span key={st}>{st}</span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* BOTTOM SELECTED NODE INSPECTOR */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-[#100c22] bg-[#1d163c] px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center border-[3px] border-[#100c22] bg-[#120d26]"
                  style={{
                    boxShadow: `inset 2px 2px 0 ${focusedSpec.lightHex}`,
                  }}
                >
                  <SpellVisualBadge spec={focusedSpec} size="md" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#fff7e8]">
                      {focusedSpec.name}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-bold text-[#ffe08a]">
                      Lv.{focusedSpec.mass} · {focusedSpec.requirementLabel}
                    </span>
                    {focusedSpec.mutationLabels.length > 0 && (
                      <span className="text-xs font-bold text-[#5eead4]">
                        · {focusedSpec.mutationLabels.join(' · ')}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#d7cfeb] sm:text-sm">
                    {focusedSpec.summary}
                  </p>
                </div>
              </div>

              {focusedPair ? (
                <button
                  type="button"
                  onClick={() => handleQuickForgePair(focusedPair)}
                  className="grimoire-btn-gold font-display inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 px-4 py-2 text-xs font-bold tracking-wider"
                >
                  <PixelIcon name="flame" className="h-4 w-4" />
                  <span>Forge Now</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTab('craft')}
                  className="grimoire-btn-plum font-display min-h-[40px] shrink-0 cursor-pointer px-3.5 py-1.5 text-[11px] font-bold text-[#d7cfeb]"
                >
                  Open Crucible
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: DISCOVERY CODEX                                            */}
        {/* ================================================================= */}
        {tab === 'codex' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#110c24] p-4">
            {snapshot.forgedCodex.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <PixelIcon
                  name="sparkles"
                  className="mb-2 h-8 w-8 text-[#f4c258]/70"
                />
                <div className="font-display text-sm font-bold text-[#ffe08a]">
                  No Custom Infused Spells Yet
                </div>
                <p className="mt-1.5 max-w-md text-sm text-[#b2a7d1]">
                  Infuse extra elements onto any forged spell in the Crucible to keep its core identity while grafting new traits up to Lv.20+.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.forgedCodex.map((entry) => (
                  <div
                    key={entry.key}
                    className="border-2 border-[#100c22] bg-[#1c153a] p-3"
                    style={{
                      boxShadow: `0 3px 0 #090616, inset 0 3px 0 ${entry.primaryHex}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <SpellVisualBadge spec={entry} size="sm" />
                        <span className="truncate text-xs font-bold text-[#fff7e8]">
                          {entry.name}
                        </span>
                      </div>
                      <span className="font-mono-tabular shrink-0 text-[10px] font-bold text-[#f4c258]">
                        Lv.{entry.mass}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] font-bold text-[#ffe08a]">
                      {entry.evolutionTitle}
                    </div>
                    <div className="font-mono-tabular mt-1 flex flex-wrap gap-1.5 text-[10px]">
                      {formatCountsChips(entry.counts).map(({ el, count, spec }) => (
                        <span key={el} style={{ color: spec.lightHex }}>
                          {spec.name}×{count}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs leading-snug text-[#c7bede]">
                      {entry.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
