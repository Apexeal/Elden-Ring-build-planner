import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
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
  onEquip: (itemId: number) => void;
  onUnequip: () => void;
  onClose: () => void;
}

type SortOption = 'default' | 'name' | 'weight' | 'power';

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
  onEquip,
  onUnequip,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [subCategory, setSubCategory] = useState('All');
  const [onlyEquippable, setOnlyEquippable] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [highlightedId, setHighlightedId] = useState<number | null>(currentEquippedId);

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
  }, [rawPool, search, subCategory, onlyEquippable, sortBy, attributes, twoHandingStrength]);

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
        <div className="px-5 py-2.5 border-b er-divider bg-[#202326] flex flex-wrap items-center gap-3">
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
            {(target.group === 'rightHand' ||
              target.group === 'leftHand' ||
              target.group === 'head' ||
              target.group === 'chest' ||
              target.group === 'arms' ||
              target.group === 'legs' ||
              target.group === 'talismans') && <option value="weight">Sort: Weight</option>}
            <option value="power">Sort: Stats / Power</option>
          </select>

          {(target.group === 'rightHand' ||
            target.group === 'leftHand' ||
            target.group === 'spells') && (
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

          <div className="font-mono-num text-xs text-[#969A98] ml-auto">
            {filteredPool.length} shown
          </div>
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
