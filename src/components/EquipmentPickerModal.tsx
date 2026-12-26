import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, Skull, SlidersHorizontal, X } from 'lucide-react';
import { getScalingGrade } from '../data/startingClasses';
import {
  AmmoItem,
  ArmorItem,
  Attributes,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import {
  DamageElementFilter,
  MinScalingGradeFilter,
  REQ_STAT_KEYS,
  REQ_STAT_LABELS,
  ReqStatKey,
  ScalingStatFilter,
  SpellPropertyFilter,
  SpellSlotFilter,
  StatRequirementFilters,
  WeaponUpgradeFilter,
  hasAnyStatRequirementFilter,
  matchesAmmoFilters,
  matchesArmorFilters,
  matchesQuickItemFilters,
  matchesSpellFilters,
  matchesTalismanFilters,
  matchesWeaponFilters,
  parseOptionalFilterNum,
} from '../utils/itemFilters';
import {
  BOSS_RELATION_LABELS,
  BossEquipmentSourceLink,
  buildCanonicalItemKey,
  getBossSourcesForItem,
} from '../utils/bossIndex';
import { getSpellRequirementStatus, getWeaponRequirementStatus } from '../utils/validation';
import { ItemSilhouetteIcon, SlotIconKind } from './ItemSilhouetteIcon';

export type EquipmentSlotTarget =
  | { group: 'rightHand'; index: 0 | 1 | 2; label: string; kind: 'rightHand' }
  | { group: 'leftHand'; index: 0 | 1 | 2; label: string; kind: 'leftHand' }
  | { group: 'arrows'; index: 0 | 1; label: string; kind: 'arrows' }
  | { group: 'bolts'; index: 0 | 1; label: string; kind: 'bolts' }
  | { group: 'head'; index: 0; label: string; kind: 'head' }
  | { group: 'chest'; index: 0; label: string; kind: 'chest' }
  | { group: 'arms'; index: 0; label: string; kind: 'arms' }
  | { group: 'legs'; index: 0; label: string; kind: 'legs' }
  | { group: 'talismans'; index: 0 | 1 | 2 | 3; label: string; kind: 'talisman' }
  | { group: 'spells'; index: number; label: string; kind: 'spell' }
  | { group: 'quickItems'; index: number; label: string; kind: 'quickItem' };

interface EquipmentPickerModalProps {
  target: EquipmentSlotTarget;
  currentEquippedId: number | null;
  equippedTalismanConflictGroups: Set<number>;
  attributes: Attributes;
  twoHandingStrength: boolean;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  spells: SpellItem[];
  tools: QuickItem[];
  bossesByItemKey?: Map<string, BossEquipmentSourceLink[]>;
  onOpenBoss?: (bossId: string) => void;
  onEquip: (itemId: number) => void;
  onUnequip: () => void;
  onClose: () => void;
}

type SortOption = 'default' | 'name' | 'weight' | 'power' | 'poise' | 'fp';

interface StatTextBound {
  min: string;
  max: string;
}

const EMPTY_STAT_TEXT: Record<ReqStatKey, StatTextBound> = {
  strength: { min: '', max: '' },
  dexterity: { min: '', max: '' },
  intelligence: { min: '', max: '' },
  faith: { min: '', max: '' },
  arcane: { min: '', max: '' },
};

export const EquipmentPickerModal: React.FC<EquipmentPickerModalProps> = ({
  target,
  currentEquippedId,
  equippedTalismanConflictGroups,
  attributes,
  twoHandingStrength,
  weapons,
  armor,
  talismans,
  ammo,
  spells,
  tools,
  bossesByItemKey,
  onOpenBoss,
  onEquip,
  onUnequip,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [subCategory, setSubCategory] = useState('All');
  const [onlyEquippable, setOnlyEquippable] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [highlightedId, setHighlightedId] = useState<number | null>(currentEquippedId);
  const [showFilters, setShowFilters] = useState(false);

  // Advanced filter states
  const [statBoundsText, setStatBoundsText] = useState<Record<ReqStatKey, StatTextBound>>(
    () => ({ ...EMPTY_STAT_TEXT })
  );
  const [requireNonZeroStats, setRequireNonZeroStats] = useState(false);
  const [damageElement, setDamageElement] = useState<DamageElementFilter>('all');
  const [scalingStat, setScalingStat] = useState<ScalingStatFilter>('all');
  const [minScalingGrade, setMinScalingGrade] = useState<MinScalingGradeFilter>('any');
  const [upgradeFilter, setUpgradeFilter] = useState<WeaponUpgradeFilter>('all');
  const [maxWeightText, setMaxWeightText] = useState('');
  const [minPoiseText, setMinPoiseText] = useState('');
  const [minPhysNegText, setMinPhysNegText] = useState('');
  const [maxFpText, setMaxFpText] = useState('');
  const [spellSlotsFilter, setSpellSlotsFilter] = useState<SpellSlotFilter>('all');
  const [spellPropertyFilter, setSpellPropertyFilter] = useState<SpellPropertyFilter>('all');
  const [hideConflictingTalismans, setHideConflictingTalismans] = useState(false);
  const [reusableQuickOnly, setReusableQuickOnly] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const rawPool = useMemo(() => {
    switch (target.group) {
      case 'rightHand':
      case 'leftHand':
        return weapons.map((w) => ({ type: 'weapon' as const, item: w }));
      case 'arrows':
        return ammo
          .filter((a) => a.category === 'Arrow' || a.category === 'Greatarrow')
          .map((a) => ({ type: 'ammo' as const, item: a }));
      case 'bolts':
        return ammo
          .filter((a) => a.category === 'Bolt' || a.category === 'Greatbolt')
          .map((a) => ({ type: 'ammo' as const, item: a }));
      case 'head':
        return armor
          .filter((a) => a.category === 'Head')
          .map((a) => ({ type: 'armor' as const, item: a }));
      case 'chest':
        return armor
          .filter((a) => a.category === 'Body')
          .map((a) => ({ type: 'armor' as const, item: a }));
      case 'arms':
        return armor
          .filter((a) => a.category === 'Arms')
          .map((a) => ({ type: 'armor' as const, item: a }));
      case 'legs':
        return armor
          .filter((a) => a.category === 'Legs')
          .map((a) => ({ type: 'armor' as const, item: a }));
      case 'talismans':
        return talismans.map((t) => ({ type: 'talisman' as const, item: t }));
      case 'spells':
        return spells.map((s) => ({ type: 'spell' as const, item: s }));
      case 'quickItems':
        return tools.map((q) => ({ type: 'quickItem' as const, item: q }));
    }
  }, [target.group, weapons, ammo, armor, talismans, spells, tools]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const entry of rawPool) {
      if (entry.type === 'weapon') set.add(entry.item.category);
      else if (entry.type === 'ammo') set.add(entry.item.category);
      else if (entry.type === 'spell') set.add(entry.item.category);
      else if (entry.type === 'quickItem') set.add(entry.item.category);
    }
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [rawPool]);

  const parsedStatBounds = useMemo<StatRequirementFilters>(() => {
    const out: StatRequirementFilters = {};
    for (const k of REQ_STAT_KEYS) {
      const min = parseOptionalFilterNum(statBoundsText[k].min);
      const max = parseOptionalFilterNum(statBoundsText[k].max);
      if (min !== undefined || max !== undefined) {
        out[k] = { min, max };
      }
    }
    return out;
  }, [statBoundsText]);

  const parsedMaxWeight = parseOptionalFilterNum(maxWeightText);
  const parsedMinPoise = parseOptionalFilterNum(minPoiseText);
  const parsedMinPhysNeg = parseOptionalFilterNum(minPhysNegText);
  const parsedMaxFp = parseOptionalFilterNum(maxFpText);

  const isWeaponSlot = target.group === 'rightHand' || target.group === 'leftHand';
  const isArmorSlot =
    target.group === 'head' ||
    target.group === 'chest' ||
    target.group === 'arms' ||
    target.group === 'legs';
  const isSpellSlot = target.group === 'spells';
  const isTalismanSlot = target.group === 'talismans';
  const isAmmoSlot = target.group === 'arrows' || target.group === 'bolts';
  const isQuickSlot = target.group === 'quickItems';

  const activeAdvancedCount = useMemo(() => {
    let count = 0;
    if (isWeaponSlot || isSpellSlot) {
      for (const k of REQ_STAT_KEYS) {
        if (parsedStatBounds[k]) count++;
      }
    }
    if (isWeaponSlot) {
      if (damageElement !== 'all') count++;
      if (scalingStat !== 'all' || minScalingGrade !== 'any') count++;
      if (upgradeFilter !== 'all') count++;
      if (parsedMaxWeight !== undefined) count++;
    } else if (isSpellSlot) {
      if (parsedMaxFp !== undefined) count++;
      if (spellSlotsFilter !== 'all') count++;
      if (spellPropertyFilter !== 'all') count++;
    } else if (isArmorSlot) {
      if (parsedMaxWeight !== undefined) count++;
      if (parsedMinPoise !== undefined) count++;
      if (parsedMinPhysNeg !== undefined) count++;
    } else if (isTalismanSlot) {
      if (parsedMaxWeight !== undefined) count++;
      if (hideConflictingTalismans) count++;
    } else if (isAmmoSlot) {
      if (damageElement !== 'all') count++;
    } else if (isQuickSlot) {
      if (parsedMaxFp !== undefined) count++;
      if (reusableQuickOnly) count++;
    }
    return count;
  }, [
    isWeaponSlot,
    isSpellSlot,
    isArmorSlot,
    isTalismanSlot,
    isAmmoSlot,
    isQuickSlot,
    parsedStatBounds,
    damageElement,
    scalingStat,
    minScalingGrade,
    upgradeFilter,
    parsedMaxWeight,
    parsedMaxFp,
    spellSlotsFilter,
    spellPropertyFilter,
    parsedMinPoise,
    parsedMinPhysNeg,
    hideConflictingTalismans,
    reusableQuickOnly,
  ]);

  const resetAllFilters = () => {
    setSearch('');
    setSubCategory('All');
    setOnlyEquippable(false);
    setSortBy('default');
    setStatBoundsText({ ...EMPTY_STAT_TEXT });
    setRequireNonZeroStats(false);
    setDamageElement('all');
    setScalingStat('all');
    setMinScalingGrade('any');
    setUpgradeFilter('all');
    setMaxWeightText('');
    setMinPoiseText('');
    setMinPhysNegText('');
    setMaxFpText('');
    setSpellSlotsFilter('all');
    setSpellPropertyFilter('all');
    setHideConflictingTalismans(false);
    setReusableQuickOnly(false);
  };

  const applyMyStatsAsMax = () => {
    const next: Record<ReqStatKey, StatTextBound> = { ...EMPTY_STAT_TEXT };
    if (isWeaponSlot) {
      const effectiveStr = twoHandingStrength
        ? Math.floor(attributes.strength * 1.5)
        : attributes.strength;
      next.strength = { min: statBoundsText.strength.min, max: String(effectiveStr) };
      next.dexterity = { min: statBoundsText.dexterity.min, max: String(attributes.dexterity) };
      next.intelligence = {
        min: statBoundsText.intelligence.min,
        max: String(attributes.intelligence),
      };
      next.faith = { min: statBoundsText.faith.min, max: String(attributes.faith) };
      next.arcane = { min: statBoundsText.arcane.min, max: String(attributes.arcane) };
    } else if (isSpellSlot) {
      next.intelligence = {
        min: statBoundsText.intelligence.min,
        max: String(attributes.intelligence),
      };
      next.faith = { min: statBoundsText.faith.min, max: String(attributes.faith) };
      next.arcane = { min: statBoundsText.arcane.min, max: String(attributes.arcane) };
    }
    setStatBoundsText(next);
  };

  const filteredPool = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rawPool.filter((entry) => {
      if (q && !entry.item.name.toLowerCase().includes(q)) return false;
      if (subCategory !== 'All') {
        if (entry.type === 'weapon' && entry.item.category !== subCategory) return false;
        if (entry.type === 'ammo' && entry.item.category !== subCategory) return false;
        if (entry.type === 'spell' && entry.item.category !== subCategory) return false;
        if (entry.type === 'quickItem' && entry.item.category !== subCategory) return false;
      }
      if (onlyEquippable) {
        if (entry.type === 'weapon') {
          if (!getWeaponRequirementStatus(entry.item, attributes, twoHandingStrength).met) {
            return false;
          }
        } else if (entry.type === 'spell') {
          if (!getSpellRequirementStatus(entry.item, attributes).met) return false;
        }
      }

      if (entry.type === 'weapon') {
        if (
          !matchesWeaponFilters(entry.item, {
            statBounds: parsedStatBounds,
            requireNonZeroOnBounded: requireNonZeroStats,
            damageElement,
            scalingStat,
            minScalingGrade,
            upgradeFilter,
            maxWeight: parsedMaxWeight,
          })
        ) {
          return false;
        }
      } else if (entry.type === 'spell') {
        if (
          !matchesSpellFilters(entry.item, {
            statBounds: parsedStatBounds,
            requireNonZeroOnBounded: requireNonZeroStats,
            maxFpCost: parsedMaxFp,
            slotsFilter: spellSlotsFilter,
            propertyFilter: spellPropertyFilter,
          })
        ) {
          return false;
        }
      } else if (entry.type === 'armor') {
        if (
          !matchesArmorFilters(entry.item, {
            maxWeight: parsedMaxWeight,
            minPoise: parsedMinPoise,
            minPhysicalNegation: parsedMinPhysNeg,
          })
        ) {
          return false;
        }
      } else if (entry.type === 'talisman') {
        if (
          !matchesTalismanFilters(entry.item, {
            maxWeight: parsedMaxWeight,
            hideConflicting: hideConflictingTalismans,
            currentEquippedId,
            equippedConflictGroups: equippedTalismanConflictGroups,
          })
        ) {
          return false;
        }
      } else if (entry.type === 'ammo') {
        if (!matchesAmmoFilters(entry.item, damageElement)) return false;
      } else if (entry.type === 'quickItem') {
        if (
          !matchesQuickItemFilters(entry.item, {
            maxFpCost: parsedMaxFp,
            reusableOnly: reusableQuickOnly,
          })
        ) {
          return false;
        }
      }

      return true;
    });

    if (sortBy === 'name') {
      list.sort((a, b) => a.item.name.localeCompare(b.item.name));
    } else if (sortBy === 'weight') {
      list.sort((a, b) => {
        const wa = 'weight' in a.item ? a.item.weight : 0;
        const wb = 'weight' in b.item ? b.item.weight : 0;
        return wa - wb;
      });
    } else if (sortBy === 'poise') {
      list.sort((a, b) => {
        const pa = a.type === 'armor' ? a.item.resistances.poise : 0;
        const pb = b.type === 'armor' ? b.item.resistances.poise : 0;
        return pb - pa;
      });
    } else if (sortBy === 'fp') {
      list.sort((a, b) => {
        const fa = 'fpCost' in a.item ? a.item.fpCost : 0;
        const fb = 'fpCost' in b.item ? b.item.fpCost : 0;
        return fa - fb;
      });
    } else if (sortBy === 'power') {
      list.sort((a, b) => {
        const score = (e: typeof a) => {
          if (e.type === 'weapon' || e.type === 'ammo') {
            return (
              e.item.damage.physical +
              e.item.damage.magic +
              e.item.damage.fire +
              e.item.damage.lightning +
              e.item.damage.holy
            );
          }
          if (e.type === 'armor') {
            return e.item.absorptions.physical + e.item.resistances.poise;
          }
          if (e.type === 'spell') return e.item.fpCost;
          return 0;
        };
        return score(b) - score(a);
      });
    }
    return list;
  }, [
    rawPool,
    search,
    subCategory,
    onlyEquippable,
    sortBy,
    attributes,
    twoHandingStrength,
    parsedStatBounds,
    requireNonZeroStats,
    damageElement,
    scalingStat,
    minScalingGrade,
    upgradeFilter,
    parsedMaxWeight,
    parsedMaxFp,
    spellSlotsFilter,
    spellPropertyFilter,
    parsedMinPoise,
    parsedMinPhysNeg,
    hideConflictingTalismans,
    currentEquippedId,
    equippedTalismanConflictGroups,
    reusableQuickOnly,
  ]);

  const activeEntry =
    filteredPool.find((e) => e.item.id === highlightedId) ||
    rawPool.find((e) => e.item.id === highlightedId) ||
    filteredPool[0] ||
    null;

  const currentEntry =
    currentEquippedId !== null ? rawPool.find((e) => e.item.id === currentEquippedId) || null : null;

  const formatDelta = (next: number, prev: number, decimals = 1) => {
    const diff = next - prev;
    if (Math.abs(diff) < 0.05) return null;
    const sign = diff > 0 ? '+' : '';
    const color = diff > 0 ? 'text-[#B49A62]' : 'text-[#969A98]';
    return (
      <span className={`font-mono-num text-xs ml-1.5 ${color}`}>
        ({sign}
        {decimals === 0 ? Math.round(diff) : diff.toFixed(decimals)})
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111315]/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Select equipment for ${target.label}`}
    >
      <div className="w-full max-w-[1180px] max-h-[90vh] bg-[#202326] border border-[#665D4B] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3 border-b er-divider flex items-center justify-between gap-4 bg-[#111315]">
          <div className="flex items-center gap-3 min-w-0">
            <ItemSilhouetteIcon kind={target.kind as SlotIconKind} equipped className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] text-[#969A98]">Inventory Selection</div>
              <h2 className="font-display text-base text-[#B49A62] truncate">
                {target.label}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {currentEquippedId !== null && (
              <button
                type="button"
                onClick={() => {
                  onUnequip();
                  onClose();
                }}
                className="px-3 py-1 border border-[#665D4B] bg-[#34383A] hover:border-[#B49A62] text-xs text-[#DDD9CC] cursor-pointer"
              >
                Remove Equipped
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel selection"
              className="p-1.5 border border-[#665D4B] text-[#969A98] hover:text-[#DDD9CC] hover:bg-[#34383A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-2.5 border-b er-divider bg-[#202326] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#969A98] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${rawPool.length} items...`}
                className="w-full pl-8 pr-3 py-1.5 bg-[#111315] border border-[#665D4B] text-xs sm:text-sm text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
              />
            </div>

            {categories.length > 2 && (
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                aria-label="Filter by subcategory"
                className="px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort items"
              className="px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
            >
              <option value="default">Sort: Default</option>
              <option value="name">Sort: Name</option>
              {(isWeaponSlot || isArmorSlot || isTalismanSlot) && (
                <option value="weight">Sort: Weight</option>
              )}
              {isArmorSlot && <option value="poise">Sort: Poise</option>}
              {(isSpellSlot || isQuickSlot) && <option value="fp">Sort: Lowest FP</option>}
              <option value="power">Sort: Stats / Power</option>
            </select>

            {(isWeaponSlot || isSpellSlot) && (
              <label className="inline-flex items-center gap-1.5 text-xs text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyEquippable}
                  onChange={(e) => setOnlyEquippable(e.target.checked)}
                  className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                />
                <span>Usable Only</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-xs transition-colors cursor-pointer ${
                showFilters || activeAdvancedCount > 0
                  ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                  : 'border-[#665D4B] bg-[#111315] text-[#DDD9CC] hover:border-[#B49A62]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                Filters{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
              </span>
            </button>

            <div className="flex items-center gap-2 ml-auto">
              {(activeAdvancedCount > 0 || search || subCategory !== 'All' || onlyEquippable) && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-[11px] text-[#B49A62] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
              <span className="font-mono-num text-xs text-[#969A98]">
                {filteredPool.length} shown
              </span>
            </div>
          </div>

          {/* Expandable Context-Aware Attribute & Stat Filter Panel */}
          {showFilters && (
            <div className="border border-[#665D4B]/70 bg-[#111315] p-3 space-y-3 text-xs">
              {(isWeaponSlot || isSpellSlot) && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#B49A62]">
                      Attribute Requirements (Min / Max)
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={requireNonZeroStats}
                          onChange={(e) => setRequireNonZeroStats(e.target.checked)}
                          className="accent-[#B49A62] w-3 h-3 cursor-pointer"
                        />
                        <span>Exclude 0-req for capped stats</span>
                      </label>
                      <button
                        type="button"
                        onClick={applyMyStatsAsMax}
                        className="px-2 py-0.5 border border-[#665D4B] bg-[#202326] text-[11px] text-[#DDD9CC] hover:border-[#B49A62] hover:text-[#B49A62] cursor-pointer"
                      >
                        Cap Max to My Stats
                      </button>
                      {hasAnyStatRequirementFilter(parsedStatBounds) && (
                        <button
                          type="button"
                          onClick={() => setStatBoundsText({ ...EMPTY_STAT_TEXT })}
                          className="text-[11px] text-[#969A98] hover:text-[#B49A62] cursor-pointer"
                        >
                          Clear Stats
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className={`grid gap-2 ${
                      isWeaponSlot
                        ? 'grid-cols-2 sm:grid-cols-5'
                        : 'grid-cols-1 sm:grid-cols-3'
                    }`}
                  >
                    {(isWeaponSlot
                      ? REQ_STAT_KEYS
                      : (['intelligence', 'faith', 'arcane'] as ReqStatKey[])
                    ).map((statKey) => (
                      <div
                        key={statKey}
                        className="border border-[#665D4B]/60 bg-[#202326]/70 px-2 py-1.5 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#DDD9CC] font-medium">
                            {REQ_STAT_LABELS[statKey].short} Req
                          </span>
                          <span className="text-[#81745A] font-mono-num">
                            You:{' '}
                            {statKey === 'strength' && isWeaponSlot && twoHandingStrength
                              ? Math.floor(attributes.strength * 1.5)
                              : attributes[statKey]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={statBoundsText[statKey].min}
                            onChange={(e) =>
                              setStatBoundsText((prev) => ({
                                ...prev,
                                [statKey]: { ...prev[statKey], min: e.target.value },
                              }))
                            }
                            placeholder="Min"
                            aria-label={`${REQ_STAT_LABELS[statKey].label} minimum requirement`}
                            className="w-1/2 px-1.5 py-1 bg-[#111315] border border-[#665D4B]/80 font-mono-num text-[11px] text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                          />
                          <span className="text-[#81745A]">–</span>
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={statBoundsText[statKey].max}
                            onChange={(e) =>
                              setStatBoundsText((prev) => ({
                                ...prev,
                                [statKey]: { ...prev[statKey], max: e.target.value },
                              }))
                            }
                            placeholder="<= Max"
                            aria-label={`${REQ_STAT_LABELS[statKey].label} maximum requirement`}
                            className="w-1/2 px-1.5 py-1 bg-[#111315] border border-[#665D4B]/80 font-mono-num text-[11px] text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Weapon Secondary Filters */}
              {isWeaponSlot && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t er-divider">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Damage Type</span>
                    <select
                      value={damageElement}
                      onChange={(e) => setDamageElement(e.target.value as DamageElementFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">All Types</option>
                      <option value="physical">Physical</option>
                      <option value="magic">Magic</option>
                      <option value="fire">Fire</option>
                      <option value="lightning">Lightning</option>
                      <option value="holy">Holy</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Scales With</span>
                    <select
                      value={scalingStat}
                      onChange={(e) => setScalingStat(e.target.value as ScalingStatFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">Any Stat</option>
                      <option value="strength">Strength</option>
                      <option value="dexterity">Dexterity</option>
                      <option value="intelligence">Intelligence</option>
                      <option value="faith">Faith</option>
                      <option value="arcane">Arcane</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Min Scaling</span>
                    <select
                      value={minScalingGrade}
                      onChange={(e) => setMinScalingGrade(e.target.value as MinScalingGradeFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="any">Any (&gt; 0)</option>
                      <option value="E">E or better</option>
                      <option value="D">D or better</option>
                      <option value="C">C or better</option>
                      <option value="B">B or better</option>
                      <option value="A">A or better</option>
                      <option value="S">S only</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Upgrade / Ash</span>
                    <select
                      value={upgradeFilter}
                      onChange={(e) => setUpgradeFilter(e.target.value as WeaponUpgradeFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">All Armaments</option>
                      <option value="infusable">Ash of War Infusable</option>
                      <option value="smithing">Smithing Stone</option>
                      <option value="somber">Somber Smithing</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Max Weight &lt;=</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={maxWeightText}
                      onChange={(e) => setMaxWeightText(e.target.value)}
                      placeholder="Any"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                </div>
              )}

              {/* Spell Secondary Filters */}
              {isSpellSlot && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t er-divider">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Max FP Cost &lt;=</span>
                    <input
                      type="number"
                      min={0}
                      value={maxFpText}
                      onChange={(e) => setMaxFpText(e.target.value)}
                      placeholder="Any FP"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Memory Slots</span>
                    <select
                      value={spellSlotsFilter}
                      onChange={(e) => setSpellSlotsFilter(e.target.value as SpellSlotFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">Any Slots</option>
                      <option value="1">1 Slot Only</option>
                      <option value="le2">2 Slots or Less</option>
                      <option value="ge2">2+ Slots</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Spell Property</span>
                    <select
                      value={spellPropertyFilter}
                      onChange={(e) =>
                        setSpellPropertyFilter(e.target.value as SpellPropertyFilter)
                      }
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">All Spells</option>
                      <option value="charge">Chargeable</option>
                      <option value="weaponBuff">Weapon Buff</option>
                      <option value="horseback">Horseback Castable</option>
                    </select>
                  </label>
                </div>
              )}

              {/* Armor Filters */}
              {isArmorSlot && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Max Weight &lt;=</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={maxWeightText}
                      onChange={(e) => setMaxWeightText(e.target.value)}
                      placeholder="Any"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">Min Poise &gt;=</span>
                    <input
                      type="number"
                      min={0}
                      value={minPoiseText}
                      onChange={(e) => setMinPoiseText(e.target.value)}
                      placeholder="Any"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[#969A98]">
                      Min Physical Negation &gt;=
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={minPhysNegText}
                      onChange={(e) => setMinPhysNegText(e.target.value)}
                      placeholder="Any"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                </div>
              )}

              {/* Talisman Filters */}
              {isTalismanSlot && (
                <div className="flex flex-wrap items-end gap-4">
                  <label className="space-y-1 w-36">
                    <span className="block text-[11px] text-[#969A98]">Max Weight &lt;=</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={maxWeightText}
                      onChange={(e) => setMaxWeightText(e.target.value)}
                      placeholder="Any"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#969A98] hover:text-[#DDD9CC] pb-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hideConflictingTalismans}
                      onChange={(e) => setHideConflictingTalismans(e.target.checked)}
                      className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Hide Conflicting Families</span>
                  </label>
                </div>
              )}

              {/* Ammo Filters */}
              {isAmmoSlot && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="space-y-1 w-44">
                    <span className="block text-[11px] text-[#969A98]">Damage Type</span>
                    <select
                      value={damageElement}
                      onChange={(e) => setDamageElement(e.target.value as DamageElementFilter)}
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="all">All Types</option>
                      <option value="physical">Physical</option>
                      <option value="magic">Magic</option>
                      <option value="fire">Fire</option>
                      <option value="lightning">Lightning</option>
                      <option value="holy">Holy</option>
                    </select>
                  </label>
                </div>
              )}

              {/* Quick Item Filters */}
              {isQuickSlot && (
                <div className="flex flex-wrap items-end gap-4">
                  <label className="space-y-1 w-36">
                    <span className="block text-[11px] text-[#969A98]">Max FP Cost &lt;=</span>
                    <input
                      type="number"
                      min={0}
                      value={maxFpText}
                      onChange={(e) => setMaxFpText(e.target.value)}
                      placeholder="Any FP"
                      className="w-full px-2 py-1 bg-[#202326] border border-[#665D4B] font-mono-num text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#969A98] hover:text-[#DDD9CC] pb-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={reusableQuickOnly}
                      onChange={(e) => setReusableQuickOnly(e.target.checked)}
                      className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Reusable Only (Non-Consumable)</span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Body: Left Item List + Right Comparison & Inspector */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Item List */}
          <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r er-divider bg-[#111315]/70 overflow-y-auto max-h-[38vh] lg:max-h-full divide-y divide-[#665D4B]/25">
            {filteredPool.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#969A98]">
                No items match the current filters.
              </div>
            ) : (
              filteredPool.slice(0, 250).map((entry) => {
                const isSelected = activeEntry?.item.id === entry.item.id;
                const isCurrentlyEquipped = currentEquippedId === entry.item.id;
                const reqMet =
                  entry.type === 'weapon'
                    ? getWeaponRequirementStatus(entry.item, attributes, twoHandingStrength).met
                    : entry.type === 'spell'
                      ? getSpellRequirementStatus(entry.item, attributes).met
                      : true;

                const conflictTalisman =
                  entry.type === 'talisman' &&
                  !isCurrentlyEquipped &&
                  entry.item.conflictGroup > 0 &&
                  equippedTalismanConflictGroups.has(entry.item.conflictGroup);

                const rightLabel =
                  entry.type === 'weapon'
                    ? `${entry.item.weight.toFixed(1)}`
                    : entry.type === 'armor'
                      ? `${entry.item.weight.toFixed(1)} · P${entry.item.resistances.poise}`
                      : entry.type === 'talisman'
                        ? `${entry.item.weight.toFixed(1)}`
                        : entry.type === 'spell'
                          ? `${entry.item.fpCost} FP`
                          : entry.type === 'quickItem' && entry.item.fpCost > 0
                            ? `${entry.item.fpCost} FP`
                            : '';

                return (
                  <button
                    key={entry.item.id}
                    type="button"
                    onClick={() => setHighlightedId(entry.item.id)}
                    onDoubleClick={() => {
                      if (!conflictTalisman) {
                        onEquip(entry.item.id);
                        onClose();
                      }
                    }}
                    className={`w-full px-4 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#34383A] text-[#DDD9CC] border-l-2 border-l-[#B49A62]'
                        : 'hover:bg-[#202326] text-[#DDD9CC]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 er-slot p-0.5 flex items-center justify-center shrink-0">
                        <ItemSilhouetteIcon
                          kind={target.kind as SlotIconKind}
                          category={'category' in entry.item ? entry.item.category : ''}
                          equipped
                          imageUrl={entry.item.image}
                          alt={entry.item.name}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm truncate ${
                              !reqMet ? 'text-[#c47a74]' : isSelected ? 'text-[#B49A62]' : ''
                            }`}
                          >
                            {entry.item.name}
                          </span>
                          {isCurrentlyEquipped && (
                            <span className="text-[11px] text-[#B49A62] shrink-0">
                              [Equipped]
                            </span>
                          )}
                          {conflictTalisman && (
                            <span className="text-[11px] text-[#81745A] shrink-0">
                              [Conflict]
                            </span>
                          )}
                        </div>
                        {'category' in entry.item && (
                          <div className="text-xs text-[#969A98] truncate">
                            {entry.item.category}
                          </div>
                        )}
                      </div>
                    </div>
                    {rightLabel && (
                      <span className="font-mono-num text-xs text-[#969A98] shrink-0">
                        {rightLabel}
                      </span>
                    )}
                  </button>
                );
              })
            )}
            {filteredPool.length > 250 && (
              <div className="px-4 py-2 text-xs text-[#969A98] text-center">
                Showing first 250 matches. Refine search to narrow further.
              </div>
            )}
          </div>

          {/* Inspector & Comparison */}
          <div className="lg:col-span-6 p-5 overflow-y-auto space-y-4 bg-[#202326]">
            {!activeEntry ? (
              <div className="text-sm text-[#969A98]">Select an item to inspect its stats.</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-14 er-slot p-1 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind={target.kind as SlotIconKind}
                        category={'category' in activeEntry.item ? activeEntry.item.category : ''}
                        equipped
                        imageUrl={activeEntry.item.image}
                        alt={activeEntry.item.name}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base sm:text-lg text-[#DDD9CC] truncate">
                        {activeEntry.item.name}
                      </h3>
                      {'category' in activeEntry.item && (
                        <div className="text-xs text-[#969A98]">
                          {activeEntry.item.category}
                        </div>
                      )}
                    </div>
                  </div>
                  {'weight' in activeEntry.item && (
                    <div className="text-right text-xs shrink-0">
                      <span className="text-[#969A98]">Weight </span>
                      <span className="font-mono-num text-[#DDD9CC]">
                        {activeEntry.item.weight.toFixed(1)}
                      </span>
                      {currentEntry &&
                        'weight' in currentEntry.item &&
                        formatDelta(activeEntry.item.weight, currentEntry.item.weight, 1)}
                    </div>
                  )}
                </div>

                {/* Weapon Inspector */}
                {activeEntry.type === 'weapon' && (
                  <div className="space-y-4 text-sm">
                    {activeEntry.item.skillName && (
                      <div className="flex items-center justify-between text-xs border-b er-divider pb-2">
                        <span className="text-[#969A98]">
                          Skill: <span className="text-[#DDD9CC]">{activeEntry.item.skillName}</span>
                        </span>
                        <span className="font-mono-num text-[#969A98]">
                          FP Cost <span className="text-[#DDD9CC]">{activeEntry.item.skillFpCost || '-'}</span>
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <div className="text-xs text-[#B49A62] mb-1">Attack Power</div>
                        {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {activeEntry.item.damage[k]}
                              {currentEntry?.type === 'weapon' &&
                                formatDelta(
                                  activeEntry.item.damage[k],
                                  currentEntry.item.damage[k],
                                  0
                                )}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between text-xs pt-0.5">
                          <span className="text-[#969A98]">Critical</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {activeEntry.item.critical ?? 100}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs text-[#B49A62] mb-1">Guarded Negation</div>
                        {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {(activeEntry.item.guard?.[k] ?? 0).toFixed(1)}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between text-xs pt-0.5">
                          <span className="text-[#969A98]">Guard Boost</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {activeEntry.item.guard?.guardBoost ?? 0}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6 pt-2 border-t er-divider text-xs">
                      <div>
                        <div className="text-[#B49A62] mb-1">Attribute Scaling</div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[#969A98]">
                          <span>
                            Str:{' '}
                            <strong className="text-[#DDD9CC]">
                              {getScalingGrade(activeEntry.item.scaling.strength)}
                            </strong>
                          </span>
                          <span>
                            Dex:{' '}
                            <strong className="text-[#DDD9CC]">
                              {getScalingGrade(activeEntry.item.scaling.dexterity)}
                            </strong>
                          </span>
                          <span>
                            Int:{' '}
                            <strong className="text-[#DDD9CC]">
                              {getScalingGrade(activeEntry.item.scaling.intelligence)}
                            </strong>
                          </span>
                          <span>
                            Fai:{' '}
                            <strong className="text-[#DDD9CC]">
                              {getScalingGrade(activeEntry.item.scaling.faith)}
                            </strong>
                          </span>
                          <span>
                            Arc:{' '}
                            <strong className="text-[#DDD9CC]">
                              {getScalingGrade(activeEntry.item.scaling.arcane)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[#B49A62] mb-1">Attributes Required</div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono-num text-[#969A98]">
                          {(
                            [
                              ['Str', activeEntry.item.requirements.strength, twoHandingStrength ? Math.floor(attributes.strength * 1.5) : attributes.strength],
                              ['Dex', activeEntry.item.requirements.dexterity, attributes.dexterity],
                              ['Int', activeEntry.item.requirements.intelligence, attributes.intelligence],
                              ['Fai', activeEntry.item.requirements.faith, attributes.faith],
                              ['Arc', activeEntry.item.requirements.arcane, attributes.arcane],
                            ] as const
                          ).map(([label, req, have]) => (
                            <span key={label}>
                              {label}:{' '}
                              <strong className={req > have ? 'text-[#c47a74]' : 'text-[#DDD9CC]'}>
                                {req}
                              </strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Armor Inspector */}
                {activeEntry.type === 'armor' && (
                  <div className="grid grid-cols-2 gap-6 text-xs">
                    <div className="space-y-1">
                      <div className="text-[#B49A62] mb-1">Damage Negation</div>
                      {(['physical', 'strike', 'slash', 'pierce', 'magic', 'fire', 'lightning', 'holy'] as const).map(
                        (k) => (
                          <div key={k} className="flex justify-between">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {activeEntry.item.absorptions[k].toFixed(1)}
                              {currentEntry?.type === 'armor' &&
                                formatDelta(
                                  activeEntry.item.absorptions[k],
                                  currentEntry.item.absorptions[k],
                                  1
                                )}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[#B49A62] mb-1">Resistance</div>
                      {(['immunity', 'robustness', 'focus', 'vitality', 'poise'] as const).map(
                        (k) => (
                          <div key={k} className="flex justify-between">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {activeEntry.item.resistances[k]}
                              {currentEntry?.type === 'armor' &&
                                formatDelta(
                                  activeEntry.item.resistances[k],
                                  currentEntry.item.resistances[k],
                                  0
                                )}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Talisman Inspector */}
                {activeEntry.type === 'talisman' && (
                  <div className="space-y-2 text-xs">
                    {activeEntry.item.summary && (
                      <div className="text-[#B49A62]">{activeEntry.item.summary}</div>
                    )}
                    {currentEquippedId !== activeEntry.item.id &&
                      activeEntry.item.conflictGroup > 0 &&
                      equippedTalismanConflictGroups.has(activeEntry.item.conflictGroup) && (
                        <div className="p-2 border border-[#8c4a45] bg-[#111315] text-[#c47a74]">
                          Another talisman from this same family is already equipped.
                        </div>
                      )}
                  </div>
                )}

                {/* Spell Inspector */}
                {activeEntry.type === 'spell' && (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-3 gap-2 border-b er-divider pb-2 font-mono-num">
                      <div>
                        <span className="text-[#969A98]">FP Cost: </span>
                        <span className="text-[#DDD9CC]">{activeEntry.item.fpCost}</span>
                      </div>
                      <div>
                        <span className="text-[#969A98]">Slots: </span>
                        <span className="text-[#DDD9CC]">{activeEntry.item.slotsUsed}</span>
                      </div>
                      <div>
                        <span className="text-[#969A98]">Stamina: </span>
                        <span className="text-[#DDD9CC]">{activeEntry.item.spCost}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-5 font-mono-num text-[#969A98]">
                      <span>
                        Int:{' '}
                        <strong
                          className={
                            activeEntry.item.requirements.intelligence > attributes.intelligence
                              ? 'text-[#c47a74]'
                              : 'text-[#DDD9CC]'
                          }
                        >
                          {activeEntry.item.requirements.intelligence}
                        </strong>
                      </span>
                      <span>
                        Fai:{' '}
                        <strong
                          className={
                            activeEntry.item.requirements.faith > attributes.faith
                              ? 'text-[#c47a74]'
                              : 'text-[#DDD9CC]'
                          }
                        >
                          {activeEntry.item.requirements.faith}
                        </strong>
                      </span>
                      <span>
                        Arc:{' '}
                        <strong
                          className={
                            activeEntry.item.requirements.arcane > attributes.arcane
                              ? 'text-[#c47a74]'
                              : 'text-[#DDD9CC]'
                          }
                        >
                          {activeEntry.item.requirements.arcane}
                        </strong>
                      </span>
                    </div>
                    {activeEntry.item.summary && (
                      <div className="text-[#B49A62]">{activeEntry.item.summary}</div>
                    )}
                  </div>
                )}

                {/* Ammo Inspector */}
                {activeEntry.type === 'ammo' && (
                  <div className="space-y-2 text-xs">
                    <div className="text-[#B49A62]">Attack Power</div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-0.5">
                      {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                        <div key={k} className="flex justify-between">
                          <span className="capitalize text-[#969A98]">{k}</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {activeEntry.item.damage[k]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Item Inspector */}
                {activeEntry.type === 'quickItem' && (
                  <div className="space-y-2 text-xs">
                    {activeEntry.item.fpCost > 0 && (
                      <div className="font-mono-num text-[#969A98]">
                        FP Cost: <span className="text-[#DDD9CC]">{activeEntry.item.fpCost}</span>
                      </div>
                    )}
                    {activeEntry.item.summary && (
                      <div className="text-[#B49A62]">{activeEntry.item.summary}</div>
                    )}
                  </div>
                )}

                {/* Linked Boss Sources */}
                {bossesByItemKey && (() => {
                  const bossLinks = getBossSourcesForItem(
                    buildCanonicalItemKey(activeEntry.type, activeEntry.item.id),
                    bossesByItemKey
                  );
                  if (bossLinks.length === 0) return null;
                  return (
                    <div className="border-t er-divider pt-3 space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider text-[#B49A62] flex items-center gap-1.5">
                        <Skull className="w-3.5 h-3.5" />
                        Obtained From Boss
                      </div>
                      <div className="space-y-1">
                        {bossLinks.map((link) => (
                          <button
                            key={`${link.bossId}-${link.relation}`}
                            type="button"
                            onClick={() => {
                              if (onOpenBoss) {
                                onClose();
                                onOpenBoss(link.bossId);
                              }
                            }}
                            className="w-full text-left px-2.5 py-1.5 border border-[#665D4B]/60 bg-[#111315] hover:border-[#B49A62] transition-colors flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <span className="text-[#DDD9CC] truncate">{link.bossName}</span>
                            <span className="text-[11px] text-[#B49A62] shrink-0">
                              {BOSS_RELATION_LABELS[link.relation]}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Description */}
                {activeEntry.item.description && (
                  <p className="text-xs text-[#969A98] leading-relaxed border-t er-divider pt-3 whitespace-pre-line">
                    {activeEntry.item.description}
                  </p>
                )}

                {/* Confirm Equip Footer */}
                <div className="pt-3 border-t er-divider flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-1.5 border border-[#665D4B] bg-[#34383A] text-xs text-[#DDD9CC] hover:border-[#B49A62] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      activeEntry.type === 'talisman' &&
                      currentEquippedId !== activeEntry.item.id &&
                      activeEntry.item.conflictGroup > 0 &&
                      equippedTalismanConflictGroups.has(activeEntry.item.conflictGroup)
                    }
                    onClick={() => {
                      onEquip(activeEntry.item.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#B49A62] hover:bg-[#c2aa75] disabled:opacity-40 disabled:cursor-not-allowed text-[#111315] text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Equip
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
