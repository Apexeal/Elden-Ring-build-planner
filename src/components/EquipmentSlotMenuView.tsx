import React, { useMemo, useState } from 'react';
import { MapPin, Skull } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  calculateLevelFromAttributes,
  getScalingGrade,
} from '../data/startingClasses';
import {
  AmmoItem,
  ArmorItem,
  CalcCorrectGraphRow,
  CharacterProfile,
  EquipmentSlots,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import {
  BOSS_RELATION_LABELS,
  BossEquipmentSourceLink,
  buildCanonicalItemKey,
  getBossSourcesForItem,
} from '../utils/bossIndex';
import { calculateDerivedStats } from '../utils/derivedStats';
import { getSpellRequirementStatus, getWeaponRequirementStatus } from '../utils/validation';
import { EquipmentPickerModal, EquipmentSlotTarget } from './EquipmentPickerModal';
import { ItemSilhouetteIcon, SlotIconKind } from './ItemSilhouetteIcon';

interface EquipmentSlotMenuViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  spells: SpellItem[];
  tools: QuickItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  twoHandingStrength: boolean;
  onToggleTwoHanding: () => void;
  onUpdateEquipmentSlots: (nextSlots: EquipmentSlots) => void;
  onLocateItem?: (itemKey: string) => void;
  bossesByItemKey?: Map<string, BossEquipmentSourceLink[]>;
  onOpenBoss?: (bossId: string) => void;
  loadingErdb: boolean;
}

export const EquipmentSlotMenuView: React.FC<EquipmentSlotMenuViewProps> = ({
  character,
  weapons,
  armor,
  talismans,
  ammo,
  spells,
  tools,
  calcGraphs,
  twoHandingStrength,
  onToggleTwoHanding,
  onUpdateEquipmentSlots,
  onLocateItem,
  bossesByItemKey,
  onOpenBoss,
  loadingErdb,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<EquipmentSlotTarget>({
    group: 'rightHand',
    index: 0,
    label: 'Right Hand Armament 1',
    kind: 'rightHand',
  });
  const [pickerTarget, setPickerTarget] = useState<EquipmentSlotTarget | null>(null);

  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const armorById = useMemo(() => new Map(armor.map((a) => [a.id, a])), [armor]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);
  const ammoById = useMemo(() => new Map(ammo.map((a) => [a.id, a])), [ammo]);
  const spellsById = useMemo(() => new Map(spells.map((s) => [s.id, s])), [spells]);
  const toolsById = useMemo(() => new Map(tools.map((q) => [q.id, q])), [tools]);

  const attrs = character.currentAttributes;
  const slots = character.equipmentSlots;
  const level = calculateLevelFromAttributes(attrs);

  const derived = useMemo(
    () =>
      calculateDerivedStats({
        attributes: attrs,
        slots,
        weaponsById,
        armorById,
        talismansById,
        calcGraphs,
      }),
    [attrs, slots, weaponsById, armorById, talismansById, calcGraphs]
  );

  const getSlotItemId = (target: EquipmentSlotTarget): number | null => {
    switch (target.group) {
      case 'rightHand':
        return slots.rightHand[target.index];
      case 'leftHand':
        return slots.leftHand[target.index];
      case 'arrows':
        return slots.arrows[target.index];
      case 'bolts':
        return slots.bolts[target.index];
      case 'head':
        return slots.head;
      case 'chest':
        return slots.chest;
      case 'arms':
        return slots.arms;
      case 'legs':
        return slots.legs;
      case 'talismans':
        return slots.talismans[target.index];
      case 'spells':
        return slots.spells[target.index] ?? null;
      case 'quickItems':
        return slots.quickItems[target.index] ?? null;
    }
  };

  const setSlotItemId = (target: EquipmentSlotTarget, itemId: number | null) => {
    const next: EquipmentSlots = {
      rightHand: [...slots.rightHand] as [number | null, number | null, number | null],
      leftHand: [...slots.leftHand] as [number | null, number | null, number | null],
      arrows: [...slots.arrows] as [number | null, number | null],
      bolts: [...slots.bolts] as [number | null, number | null],
      head: slots.head,
      chest: slots.chest,
      arms: slots.arms,
      legs: slots.legs,
      talismans: [...slots.talismans] as [
        number | null,
        number | null,
        number | null,
        number | null,
      ],
      spells: [...slots.spells],
      quickItems: [...slots.quickItems],
    };

    switch (target.group) {
      case 'rightHand':
        next.rightHand[target.index] = itemId;
        break;
      case 'leftHand':
        next.leftHand[target.index] = itemId;
        break;
      case 'arrows':
        next.arrows[target.index] = itemId;
        break;
      case 'bolts':
        next.bolts[target.index] = itemId;
        break;
      case 'head':
        next.head = itemId;
        break;
      case 'chest':
        next.chest = itemId;
        break;
      case 'arms':
        next.arms = itemId;
        break;
      case 'legs':
        next.legs = itemId;
        break;
      case 'talismans':
        next.talismans[target.index] = itemId;
        break;
      case 'spells':
        next.spells[target.index] = itemId;
        break;
      case 'quickItems':
        next.quickItems[target.index] = itemId;
        break;
    }
    onUpdateEquipmentSlots(next);
  };

  const selectedItemId = getSlotItemId(selectedSlot);

  const selectedResolution = useMemo(() => {
    if (selectedItemId === null) return null;
    if (selectedSlot.group === 'rightHand' || selectedSlot.group === 'leftHand') {
      const w = weaponsById.get(selectedItemId);
      return w ? { kind: 'weapon' as const, item: w } : null;
    }
    if (selectedSlot.group === 'arrows' || selectedSlot.group === 'bolts') {
      const a = ammoById.get(selectedItemId);
      return a ? { kind: 'ammo' as const, item: a } : null;
    }
    if (
      selectedSlot.group === 'head' ||
      selectedSlot.group === 'chest' ||
      selectedSlot.group === 'arms' ||
      selectedSlot.group === 'legs'
    ) {
      const a = armorById.get(selectedItemId);
      return a ? { kind: 'armor' as const, item: a } : null;
    }
    if (selectedSlot.group === 'talismans') {
      const t = talismansById.get(selectedItemId);
      return t ? { kind: 'talisman' as const, item: t } : null;
    }
    if (selectedSlot.group === 'spells') {
      const s = spellsById.get(selectedItemId);
      return s ? { kind: 'spell' as const, item: s } : null;
    }
    if (selectedSlot.group === 'quickItems') {
      const q = toolsById.get(selectedItemId);
      return q ? { kind: 'quickItem' as const, item: q } : null;
    }
    return null;
  }, [
    selectedItemId,
    selectedSlot.group,
    weaponsById,
    ammoById,
    armorById,
    talismansById,
    spellsById,
    toolsById,
  ]);

  const equippedConflictGroups = useMemo(() => {
    const groups = new Set<number>();
    slots.talismans.forEach((id, idx) => {
      if (id === null) return;
      if (pickerTarget?.group === 'talismans' && pickerTarget.index === idx) return;
      const t = talismansById.get(id);
      if (t && t.conflictGroup > 0) groups.add(t.conflictGroup);
    });
    return groups;
  }, [slots.talismans, pickerTarget, talismansById]);

  const isSameTarget = (a: EquipmentSlotTarget, b: EquipmentSlotTarget) =>
    a.group === b.group && a.index === b.index;

  const renderSlotButton = (
    target: EquipmentSlotTarget,
    categoryText?: string,
    titleText?: string,
    imageUrl?: string,
    warning?: boolean
  ) => {
    const itemId = getSlotItemId(target);
    const active = isSameTarget(selectedSlot, target);
    const equipped = itemId !== null;
    return (
      <button
        key={`${target.group}-${target.index}`}
        type="button"
        title={titleText ? `${target.label}: ${titleText}` : target.label}
        onClick={() => {
          if (active) {
            setPickerTarget(target);
          } else {
            setSelectedSlot(target);
          }
        }}
        onDoubleClick={() => setPickerTarget(target)}
        className={`relative aspect-square w-full flex items-center justify-center p-1 transition-colors cursor-pointer ${
          active ? 'er-slot-selected' : 'er-slot'
        }`}
      >
        <ItemSilhouetteIcon
          kind={target.kind as SlotIconKind}
          category={categoryText}
          equipped={equipped}
          imageUrl={imageUrl}
          alt={titleText}
          className="w-full h-full max-w-[44px] max-h-[44px]"
        />
        {warning && (
          <span
            className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#c47a74]"
            title="Requirements not met"
          />
        )}
      </button>
    );
  };

  const usedSpellSlotsCount = slots.spells.reduce<number>((sum, id) => {
    if (id === null) return sum;
    return sum + (spellsById.get(id)?.slotsUsed ?? 1);
  }, 0);

  return (
    <div className="er-panel p-4 sm:p-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
        {/* LEFT COLUMN: Faithful In-Game Equipment Slot Grid */}
        <div className="lg:col-span-4 space-y-2.5">
          {/* Selected Slot Caption */}
          <div className="min-h-[42px] flex flex-col justify-end pb-1 border-b er-divider">
            <div className="text-xs text-[#969A98]">{selectedSlot.label}</div>
            <div className="font-display text-sm sm:text-base text-[#B49A62] truncate">
              {selectedResolution ? selectedResolution.item.name : '-'}
            </div>
          </div>

          {/* Row 1: Right Hand (3) + Arrows (2) */}
          <div className="grid grid-cols-5 gap-1.5">
            {([0, 1, 2] as const).map((idx) => {
              const id = slots.rightHand[idx];
              const w = id !== null ? weaponsById.get(id) : undefined;
              const reqMet = w
                ? getWeaponRequirementStatus(w, attrs, twoHandingStrength).met
                : true;
              return renderSlotButton(
                {
                  group: 'rightHand',
                  index: idx,
                  label: `Right Hand Armament ${idx + 1}`,
                  kind: 'rightHand',
                },
                w?.category,
                w?.name,
                w?.image,
                !reqMet
              );
            })}
            {([0, 1] as const).map((idx) => {
              const id = slots.arrows[idx];
              const a = id !== null ? ammoById.get(id) : undefined;
              return renderSlotButton(
                { group: 'arrows', index: idx, label: `Arrow ${idx + 1}`, kind: 'arrows' },
                a?.category,
                a?.name,
                a?.image
              );
            })}
          </div>

          {/* Row 2: Left Hand (3) + Bolts (2) */}
          <div className="grid grid-cols-5 gap-1.5">
            {([0, 1, 2] as const).map((idx) => {
              const id = slots.leftHand[idx];
              const w = id !== null ? weaponsById.get(id) : undefined;
              const reqMet = w
                ? getWeaponRequirementStatus(w, attrs, twoHandingStrength).met
                : true;
              return renderSlotButton(
                {
                  group: 'leftHand',
                  index: idx,
                  label: `Left Hand Armament ${idx + 1}`,
                  kind: 'leftHand',
                },
                w?.category,
                w?.name,
                w?.image,
                !reqMet
              );
            })}
            {([0, 1] as const).map((idx) => {
              const id = slots.bolts[idx];
              const b = id !== null ? ammoById.get(id) : undefined;
              return renderSlotButton(
                { group: 'bolts', index: idx, label: `Bolt ${idx + 1}`, kind: 'bolts' },
                b?.category,
                b?.name,
                b?.image
              );
            })}
          </div>

          {/* Row 3: Armor (Head, Chest, Arms, Legs) */}
          <div className="grid grid-cols-5 gap-1.5">
            {(() => {
              const head = slots.head !== null ? armorById.get(slots.head) : undefined;
              return renderSlotButton(
                { group: 'head', index: 0, label: 'Head', kind: 'head' },
                'Head',
                head?.name,
                head?.image
              );
            })()}
            {(() => {
              const chest = slots.chest !== null ? armorById.get(slots.chest) : undefined;
              return renderSlotButton(
                { group: 'chest', index: 0, label: 'Chest', kind: 'chest' },
                'Body',
                chest?.name,
                chest?.image
              );
            })()}
            {(() => {
              const arms = slots.arms !== null ? armorById.get(slots.arms) : undefined;
              return renderSlotButton(
                { group: 'arms', index: 0, label: 'Arms', kind: 'arms' },
                'Arms',
                arms?.name,
                arms?.image
              );
            })()}
            {(() => {
              const legs = slots.legs !== null ? armorById.get(slots.legs) : undefined;
              return renderSlotButton(
                { group: 'legs', index: 0, label: 'Legs', kind: 'legs' },
                'Legs',
                legs?.name,
                legs?.image
              );
            })()}
            <div />
          </div>

          {/* Row 4: Talismans (4) */}
          <div className="grid grid-cols-5 gap-1.5">
            {([0, 1, 2, 3] as const).map((idx) => {
              const id = slots.talismans[idx];
              const t = id !== null ? talismansById.get(id) : undefined;
              return renderSlotButton(
                { group: 'talismans', index: idx, label: `Talisman Pouch ${idx + 1}`, kind: 'talisman' },
                'Talisman',
                t?.name,
                t?.image
              );
            })}
            <div />
          </div>

          {/* Rows 5-6: Quick Items (10) */}
          <div className="pt-1 space-y-1.5">
            <div className="grid grid-cols-5 gap-1.5">
              {[0, 1, 2, 3, 4].map((idx) => {
                const id = slots.quickItems[idx] ?? null;
                const q = id !== null ? toolsById.get(id) : undefined;
                return renderSlotButton(
                  { group: 'quickItems', index: idx, label: `Quick Item ${idx + 1}`, kind: 'quickItem' },
                  q?.category,
                  q?.name,
                  q?.image
                );
              })}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[5, 6, 7, 8, 9].map((idx) => {
                const id = slots.quickItems[idx] ?? null;
                const q = id !== null ? toolsById.get(id) : undefined;
                return renderSlotButton(
                  { group: 'quickItems', index: idx, label: `Quick Item ${idx + 1}`, kind: 'quickItem' },
                  q?.category,
                  q?.name,
                  q?.image
                );
              })}
            </div>
          </div>

          {/* Memorized Spells Grid */}
          <div className="pt-2 border-t er-divider space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#969A98]">
              <span>Memorized Spells</span>
              <span className="font-mono-num">
                {usedSpellSlotsCount} slots used
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 10 }, (_, idx) => {
                const id = slots.spells[idx] ?? null;
                const sp = id !== null ? spellsById.get(id) : undefined;
                const reqMet = sp ? getSpellRequirementStatus(sp, attrs).met : true;
                return renderSlotButton(
                  { group: 'spells', index: idx, label: `Memory Slot ${idx + 1}`, kind: 'spell' },
                  sp?.category,
                  sp?.name,
                  sp?.image,
                  !reqMet
                );
              })}
            </div>
          </div>

          {/* Slot Action Buttons */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={loadingErdb}
              onClick={() => setPickerTarget(selectedSlot)}
              className="flex-1 py-1.5 px-3 border border-[#B49A62] bg-[#34383A] hover:bg-[#34383A]/80 text-xs font-medium text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer disabled:opacity-40"
            >
              {selectedItemId !== null ? 'Change Equipment' : 'Equip Item'}
            </button>
            {selectedItemId !== null && (
              <>
                {onLocateItem && selectedResolution && (
                  <button
                    type="button"
                    onClick={() => onLocateItem(`${selectedResolution.kind}:${selectedResolution.item.id}`)}
                    title="Locate this item on the map"
                    className="inline-flex items-center gap-1 py-1.5 px-2.5 border border-[#665D4B] bg-[#111315] hover:border-[#B49A62] text-xs text-[#B49A62] transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Locate
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSlotItemId(selectedSlot, null)}
                  className="py-1.5 px-3 border border-[#665D4B] bg-[#111315] hover:border-[#B49A62] text-xs text-[#969A98] hover:text-[#DDD9CC] transition-colors cursor-pointer"
                >
                  Remove
                </button>
              </>
            )}
          </div>
        </div>

        {/* CENTER COLUMN: Selected Equipment Detail Sheet */}
        <div className="lg:col-span-5 lg:border-l lg:border-[#665D4B]/50 lg:pl-7 min-h-[420px]">
          {!selectedResolution ? (
            <div className="h-full flex flex-col justify-between py-4 space-y-6">
              <div>
                <div className="text-xs text-[#969A98]">{selectedSlot.label}</div>
                <h2 className="font-display text-lg text-[#B49A62] mt-1">Empty Slot</h2>
                <p className="text-sm text-[#969A98] mt-2 leading-relaxed">
                  Select "Equip Item" or click this slot again to browse the ERDB database and equip
                  an item into {selectedSlot.label}.
                </p>
              </div>
              <div className="w-24 h-24 er-slot flex items-center justify-center">
                <ItemSilhouetteIcon kind={selectedSlot.kind as SlotIconKind} className="w-12 h-12" />
              </div>
            </div>
          ) : selectedResolution.kind === 'weapon' ? (
            (() => {
              const w = selectedResolution.item;
              const req = getWeaponRequirementStatus(w, attrs, twoHandingStrength);
              const effStr = twoHandingStrength ? Math.floor(attrs.strength * 1.5) : attrs.strength;
              return (
                <div className="space-y-4">
                  {/* Top Title + Portrait Box */}
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{w.name}</h2>
                      <div className="text-xs text-[#969A98]">{w.category}</div>
                      {w.attackAttributes && w.attackAttributes.length > 0 && (
                        <div className="text-xs text-[#969A98]">
                          {w.attackAttributes.join('/')}
                        </div>
                      )}
                      <div className="pt-2 space-y-0.5 text-xs">
                        <div className="text-[#DDD9CC]">{w.skillName || 'No Skill'}</div>
                        <div className="flex justify-between gap-8">
                          <span className="text-[#969A98]">FP Cost</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {w.skillFpCost ? `( ${w.skillFpCost} )` : '-'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-8">
                          <span className="text-[#969A98]">Weight</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {w.weight.toFixed(1)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind={selectedSlot.kind as SlotIconKind}
                        category={w.category}
                        equipped
                        imageUrl={w.image}
                        alt={w.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>

                  {/* Attack Power & Guarded Damage Negation */}
                  <div className="grid grid-cols-2 gap-6 text-sm border-b er-divider pb-3">
                    <div className="space-y-1">
                      <div className="text-xs text-[#B49A62] pb-0.5">Attack Power</div>
                      {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                        <div key={k} className="flex justify-between text-xs">
                          <span className="capitalize text-[#969A98]">{k}</span>
                          <span className="font-mono-num text-[#DDD9CC]">{w.damage[k]}</span>
                        </div>
                      ))}
                      <div className="flex justify-between text-xs">
                        <span className="text-[#969A98]">Critical</span>
                        <span className="font-mono-num text-[#DDD9CC]">{w.critical ?? 100}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-[#B49A62] pb-0.5">Guarded Damage Negation</div>
                      {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                        <div key={k} className="flex justify-between text-xs">
                          <span className="capitalize text-[#969A98]">{k}</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {(w.guard?.[k] ?? 0).toFixed(1)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between text-xs">
                        <span className="text-[#969A98]">Guard Boost</span>
                        <span className="font-mono-num text-[#DDD9CC]">
                          {w.guard?.guardBoost ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Attribute Scaling & Attributes Required */}
                  <div className="grid grid-cols-2 gap-6 text-xs border-b er-divider pb-3">
                    <div className="space-y-1">
                      <div className="text-[#B49A62] pb-0.5">Attribute Scaling</div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Str</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {getScalingGrade(w.scaling.strength)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Dex</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {getScalingGrade(w.scaling.dexterity)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Int</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {getScalingGrade(w.scaling.intelligence)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Fai</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {getScalingGrade(w.scaling.faith)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Arc</span>
                          <span className="font-mono-num text-[#DDD9CC]">
                            {getScalingGrade(w.scaling.arcane)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[#B49A62] pb-0.5">Attributes Required</div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono-num">
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Str</span>
                          <span
                            className={
                              w.requirements.strength > effStr ? 'text-[#c47a74]' : 'text-[#DDD9CC]'
                            }
                          >
                            {w.requirements.strength}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Dex</span>
                          <span
                            className={
                              w.requirements.dexterity > attrs.dexterity
                                ? 'text-[#c47a74]'
                                : 'text-[#DDD9CC]'
                            }
                          >
                            {w.requirements.dexterity}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Int</span>
                          <span
                            className={
                              w.requirements.intelligence > attrs.intelligence
                                ? 'text-[#c47a74]'
                                : 'text-[#DDD9CC]'
                            }
                          >
                            {w.requirements.intelligence}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Fai</span>
                          <span
                            className={
                              w.requirements.faith > attrs.faith
                                ? 'text-[#c47a74]'
                                : 'text-[#DDD9CC]'
                            }
                          >
                            {w.requirements.faith}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#969A98]">Arc</span>
                          <span
                            className={
                              w.requirements.arcane > attrs.arcane
                                ? 'text-[#c47a74]'
                                : 'text-[#DDD9CC]'
                            }
                          >
                            {w.requirements.arcane}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Passive Effects / Description */}
                  <div className="space-y-1.5 text-xs">
                    <div className="text-[#B49A62]">Description & Effects</div>
                    {!req.met && (
                      <div className="text-[#c47a74]">
                        Lacks required attributes:{' '}
                        {req.missing.map((m) => `${m.label} (${m.current}/${m.required})`).join(', ')}
                      </div>
                    )}
                    <div className="text-[#969A98] leading-relaxed">
                      {w.description || '-'}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : selectedResolution.kind === 'armor' ? (
            (() => {
              const a = selectedResolution.item;
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{a.name}</h2>
                      <div className="text-xs text-[#969A98]">{a.category} Armor</div>
                      <div className="text-xs text-[#969A98] pt-1 font-mono-num">
                        Weight: <span className="text-[#DDD9CC]">{a.weight.toFixed(1)}</span>
                      </div>
                    </div>
                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind={selectedSlot.kind as SlotIconKind}
                        category={a.category}
                        equipped
                        imageUrl={a.image}
                        alt={a.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6 text-xs border-b er-divider pb-3">
                    <div className="space-y-1">
                      <div className="text-[#B49A62] pb-0.5">Damage Negation</div>
                      {(['physical', 'strike', 'slash', 'pierce', 'magic', 'fire', 'lightning', 'holy'] as const).map(
                        (k) => (
                          <div key={k} className="flex justify-between">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {a.absorptions[k].toFixed(1)}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[#B49A62] pb-0.5">Resistance</div>
                      {(['immunity', 'robustness', 'focus', 'vitality', 'poise'] as const).map(
                        (k) => (
                          <div key={k} className="flex justify-between">
                            <span className="capitalize text-[#969A98]">{k}</span>
                            <span className="font-mono-num text-[#DDD9CC]">
                              {a.resistances[k]}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {a.description && (
                    <p className="text-xs text-[#969A98] leading-relaxed whitespace-pre-line">
                      {a.description}
                    </p>
                  )}
                </div>
              );
            })()
          ) : selectedResolution.kind === 'talisman' ? (
            (() => {
              const t = selectedResolution.item;
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{t.name}</h2>
                      <div className="text-xs text-[#969A98]">Talisman</div>
                      <div className="text-xs text-[#969A98] font-mono-num pt-1">
                        Weight: <span className="text-[#DDD9CC]">{t.weight.toFixed(1)}</span>
                      </div>
                    </div>
                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind="talisman"
                        equipped
                        imageUrl={t.image}
                        alt={t.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                  {t.summary && <div className="text-sm text-[#B49A62]">{t.summary}</div>}
                  {t.description && (
                    <p className="text-xs text-[#969A98] leading-relaxed whitespace-pre-line">
                      {t.description}
                    </p>
                  )}
                </div>
              );
            })()
          ) : selectedResolution.kind === 'spell' ? (
            (() => {
              const s = selectedResolution.item;
              const req = getSpellRequirementStatus(s, attrs);
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{s.name}</h2>
                      <div className="text-xs text-[#969A98]">{s.category}</div>
                      <div className="text-xs text-[#969A98] font-mono-num pt-1 space-y-0.5">
                        <div>
                          FP Cost: <span className="text-[#DDD9CC]">{s.fpCost}</span>
                        </div>
                        <div>
                          Slots Used: <span className="text-[#DDD9CC]">{s.slotsUsed}</span>
                        </div>
                        <div>
                          Stamina Cost: <span className="text-[#DDD9CC]">{s.spCost}</span>
                        </div>
                      </div>
                    </div>
                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind="spell"
                        category={s.category}
                        equipped
                        imageUrl={s.image}
                        alt={s.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>

                  <div className="text-xs space-y-1 border-b er-divider pb-3">
                    <div className="text-[#B49A62]">Attributes Required</div>
                    <div className="flex gap-6 font-mono-num text-[#969A98]">
                      <span>
                        Int:{' '}
                        <strong
                          className={
                            s.requirements.intelligence > attrs.intelligence
                              ? 'text-[#c47a74]'
                              : 'text-[#DDD9CC]'
                          }
                        >
                          {s.requirements.intelligence}
                        </strong>
                      </span>
                      <span>
                        Fai:{' '}
                        <strong
                          className={
                            s.requirements.faith > attrs.faith ? 'text-[#c47a74]' : 'text-[#DDD9CC]'
                          }
                        >
                          {s.requirements.faith}
                        </strong>
                      </span>
                      <span>
                        Arc:{' '}
                        <strong
                          className={
                            s.requirements.arcane > attrs.arcane
                              ? 'text-[#c47a74]'
                              : 'text-[#DDD9CC]'
                          }
                        >
                          {s.requirements.arcane}
                        </strong>
                      </span>
                    </div>
                    {!req.met && (
                      <div className="text-[#c47a74] pt-1">
                        Missing: {req.missing.map((m) => `${m.label} (${m.current}/${m.required})`).join(', ')}
                      </div>
                    )}
                  </div>

                  {s.summary && <div className="text-sm text-[#B49A62]">{s.summary}</div>}
                  {s.description && (
                    <p className="text-xs text-[#969A98] leading-relaxed whitespace-pre-line">
                      {s.description}
                    </p>
                  )}
                </div>
              );
            })()
          ) : selectedResolution.kind === 'ammo' ? (
            (() => {
              const a = selectedResolution.item;
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{a.name}</h2>
                      <div className="text-xs text-[#969A98]">{a.category}</div>
                      {a.attackAttributes.length > 0 && (
                        <div className="text-xs text-[#969A98]">{a.attackAttributes.join('/')}</div>
                      )}
                    </div>
                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind={selectedSlot.kind as SlotIconKind}
                        category={a.category}
                        equipped
                        imageUrl={a.image}
                        alt={a.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                  <div className="space-y-1 text-xs border-b er-divider pb-3">
                    <div className="text-[#B49A62]">Attack Power</div>
                    {(['physical', 'magic', 'fire', 'lightning', 'holy'] as const).map((k) => (
                      <div key={k} className="flex justify-between max-w-[200px]">
                        <span className="capitalize text-[#969A98]">{k}</span>
                        <span className="font-mono-num text-[#DDD9CC]">{a.damage[k]}</span>
                      </div>
                    ))}
                  </div>
                  {a.description && (
                    <p className="text-xs text-[#969A98] leading-relaxed whitespace-pre-line">
                      {a.description}
                    </p>
                  )}
                </div>
              );
            })()
          ) : (
            (() => {
              const q = selectedResolution.item;
              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b er-divider pb-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl text-[#DDD9CC]">{q.name}</h2>
                      <div className="text-xs text-[#969A98]">{q.category}</div>
                      {q.fpCost > 0 && (
                        <div className="text-xs text-[#969A98] font-mono-num">
                          FP Cost: <span className="text-[#DDD9CC]">{q.fpCost}</span>
                        </div>
                      )}
                    </div>
                    <div className="w-24 h-24 er-slot p-1.5 flex items-center justify-center shrink-0">
                      <ItemSilhouetteIcon
                        kind="quickItem"
                        equipped
                        imageUrl={q.image}
                        alt={q.name}
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                  {q.summary && <div className="text-sm text-[#B49A62]">{q.summary}</div>}
                  {q.description && (
                    <p className="text-xs text-[#969A98] leading-relaxed whitespace-pre-line">
                      {q.description}
                    </p>
                  )}
                </div>
              );
            })()
          )}

          {/* Bidirectional Link: Boss Source(s) for Selected Equipment */}
          {selectedResolution && bossesByItemKey && (() => {
            const links = getBossSourcesForItem(
              buildCanonicalItemKey(selectedResolution.kind, selectedResolution.item.id),
              bossesByItemKey
            );
            if (links.length === 0) return null;
            return (
              <div className="mt-4 pt-3 border-t er-divider space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-[#B49A62] flex items-center gap-1.5">
                  <Skull className="w-3.5 h-3.5" />
                  Obtained From Boss
                </div>
                <div className="space-y-1.5">
                  {links.map((link) => (
                    <button
                      key={`${link.bossId}-${link.relation}`}
                      type="button"
                      onClick={() => onOpenBoss?.(link.bossId)}
                      className="w-full text-left px-3 py-2 border border-[#665D4B]/60 bg-[#111315]/80 hover:border-[#B49A62] transition-colors flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[#DDD9CC] font-medium truncate">
                          {link.bossName}
                        </div>
                        <div className="text-[11px] text-[#81745A] truncate">
                          {link.region}
                        </div>
                      </div>
                      <span className="text-[11px] text-[#B49A62] shrink-0">
                        {BOSS_RELATION_LABELS[link.relation]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* RIGHT COLUMN: Character Status Summary */}
        <div className="lg:col-span-3 lg:border-l lg:border-[#665D4B]/50 lg:pl-6 space-y-3.5 text-sm">
          <div className="border-b er-divider pb-2 flex items-center justify-between">
            <span className="font-display text-base text-[#B49A62]">Character Status</span>
          </div>

          <div className="space-y-1 border-b er-divider pb-2.5">
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">Level</span>
              <span className="font-mono-num text-[#DDD9CC]">{level}</span>
            </div>
          </div>

          <div className="space-y-0.5 border-b er-divider pb-2.5">
            {ATTRIBUTE_KEYS.map((key) => (
              <div key={key} className="flex justify-between text-[14px]">
                <span className="text-[#DDD9CC]">{ATTRIBUTE_METADATA[key].label}</span>
                <span className="font-mono-num text-[#DDD9CC]">{attrs[key]}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-b er-divider pb-2.5 text-[14px]">
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">HP</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.hp} / {derived.hp}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">FP</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.fp} / {derived.fp}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">Stamina</span>
              <span className="font-mono-num text-[#DDD9CC]">{derived.stamina}</span>
            </div>
          </div>

          <div className="space-y-1 text-[14px]">
            <div className="flex justify-between items-start">
              <span className="text-[#DDD9CC]">Equip Load</span>
              <div className="text-right font-mono-num">
                <div className="text-[#DDD9CC]">
                  {derived.equipLoadCurrent.toFixed(1)} / {derived.equipLoadMax.toFixed(1)}
                </div>
                <div
                  className={`text-xs ${
                    derived.equipLoadTier === 'Overloaded'
                      ? 'text-[#c47a74]'
                      : derived.equipLoadTier === 'Heavy Load'
                        ? 'text-[#B49A62]'
                        : 'text-[#969A98]'
                  }`}
                >
                  {derived.equipLoadTier}
                </div>
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">Poise</span>
              <span className="font-mono-num text-[#DDD9CC]">{derived.poise}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">Discovery</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.discovery.toFixed(1)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#DDD9CC]">Memory Slots</span>
              <span className="font-mono-num text-[#DDD9CC]">{usedSpellSlotsCount}</span>
            </div>
          </div>

          <div className="pt-2 border-t er-divider">
            <label className="inline-flex items-center gap-2 text-xs text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={twoHandingStrength}
                onChange={onToggleTwoHanding}
                className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
              />
              <span>Two-Handed (1.5x STR)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Inventory Picker Modal */}
      {pickerTarget && (
        <EquipmentPickerModal
          target={pickerTarget}
          currentEquippedId={getSlotItemId(pickerTarget)}
          equippedTalismanConflictGroups={equippedConflictGroups}
          attributes={attrs}
          twoHandingStrength={twoHandingStrength}
          weapons={weapons}
          armor={armor}
          talismans={talismans}
          ammo={ammo}
          spells={spells}
          tools={tools}
          bossesByItemKey={bossesByItemKey}
          onOpenBoss={onOpenBoss}
          onEquip={(itemId) => setSlotItemId(pickerTarget, itemId)}
          onUnequip={() => setSlotItemId(pickerTarget, null)}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
};
