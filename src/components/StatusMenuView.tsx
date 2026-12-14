import React, { useMemo, useState } from 'react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  calculateLevelFromAttributes,
  calculateNextLevelRuneCost,
  getStartingClass,
} from '../data/startingClasses';
import {
  ArmorItem,
  AttackElementCorrectRow,
  CalcCorrectGraphRow,
  CharacterProfile,
  ReinforceLevelRow,
  StatusBuildupValues,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import {
  AFFINITY_LABEL_MAP,
  calculateWeaponAttack,
  getDefaultUpgradeLevel,
} from '../utils/damageCalculator';
import { calculateDerivedStats } from '../utils/derivedStats';
import { getWeaponRequirementStatus } from '../utils/validation';

interface StatusMenuViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  reinforceParams?: Record<number, ReinforceLevelRow>;
  attackElementCorrect?: Record<number, AttackElementCorrectRow>;
  statusEffects?: Record<number, StatusBuildupValues>;
  twoHandingStrength: boolean;
  onToggleTwoHanding: () => void;
}

export const StatusMenuView: React.FC<StatusMenuViewProps> = ({
  character,
  weapons,
  armor,
  talismans,
  calcGraphs,
  reinforceParams = {},
  attackElementCorrect = {},
  statusEffects = {},
  twoHandingStrength,
  onToggleTwoHanding,
}) => {
  const [inspectMode, setInspectMode] = useState<'current' | 'planned'>('current');

  const startingClass = getStartingClass(character.startingClassId);
  const currentLevel = calculateLevelFromAttributes(character.currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(character.plannedAttributes);
  const hasPlannedDiff = plannedLevel > currentLevel;

  const activeAttrs =
    inspectMode === 'planned' && hasPlannedDiff
      ? character.plannedAttributes
      : character.currentAttributes;

  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const armorById = useMemo(() => new Map(armor.map((a) => [a.id, a])), [armor]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);

  const derived = useMemo(
    () =>
      calculateDerivedStats({
        attributes: activeAttrs,
        slots: character.equipmentSlots,
        weaponsById,
        armorById,
        talismansById,
        calcGraphs,
      }),
    [activeAttrs, character.equipmentSlots, weaponsById, armorById, talismansById, calcGraphs]
  );

  const runesToNextLevel = calculateNextLevelRuneCost(derived.level);
  const usedMemorySlots = character.equipmentSlots.spells.filter((id) => id !== null).length;

  const renderArmamentRow = (label: string, weaponId: number | null) => {
    const weapon = weaponId !== null ? weaponsById.get(weaponId) : undefined;
    if (!weapon) {
      return (
        <div key={label} className="flex items-center justify-between py-0.5 text-sm">
          <span className="text-[#969A98]">{label}</span>
          <span className="font-mono-num text-[#81745A]">-</span>
        </div>
      );
    }

    const cfg = character.weaponConfigs?.[String(weapon.id)];
    const affinity = cfg?.affinity ?? 'standard';
    const upgradeLevel = cfg?.upgradeLevel ?? getDefaultUpgradeLevel(weapon);
    const atk = calculateWeaponAttack(weapon, activeAttrs, {
      affinity,
      upgradeLevel,
      twoHanding: twoHandingStrength,
      calcGraphs,
      reinforceParams,
      attackElementCorrect,
      statusEffects,
    });
    const req = getWeaponRequirementStatus(
      weapon,
      activeAttrs,
      twoHandingStrength && !weapon.isDualBlade
    );
    const suffix =
      (affinity !== 'standard' ? ` ${AFFINITY_LABEL_MAP[affinity]}` : '') +
      (atk.maxUpgradeLevel > 0 ? ` +${atk.upgradeLevel}` : '');

    return (
      <div key={label} className="flex items-center justify-between gap-4 py-0.5 text-sm">
        <div className="min-w-0 flex items-baseline gap-2">
          <span className="text-[#DDD9CC] shrink-0">{label}</span>
          <span className="text-xs text-[#969A98] truncate">
            ({weapon.name}
            {suffix})
          </span>
        </div>
        <span
          className={`font-mono-num shrink-0 ${
            req.met ? 'text-[#DDD9CC]' : 'text-[#c47a74]'
          }`}
          title={
            req.met
              ? atk.isCatalyst
                ? `${weapon.name}${suffix} · Spell Buff ${atk.spellBuff}`
                : `${weapon.name}${suffix} · ${Math.floor(atk.baseTotal)} Base + ${Math.floor(atk.scalingTotal)} Scaling`
              : `Missing requirements: ${req.missing.map((m) => `${m.label} ${m.required}`).join(', ')}`
          }
        >
          {atk.isCatalyst ? `${atk.spellBuff} SB` : atk.displayAr}
          {!req.met ? ' !' : ''}
        </span>
      </div>
    );
  };

  return (
    <div className="er-panel p-5 sm:p-6 space-y-5">
      {/* Compact Character Identity & Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b er-divider pb-3">
        <div className="flex items-baseline gap-5 flex-wrap">
          <div>
            <span className="text-xs text-[#969A98] mr-2">Character Name</span>
            <span className="font-display text-base sm:text-lg text-[#DDD9CC] tracking-wide">
              {character.name}
            </span>
          </div>
          <div className="text-xs sm:text-sm text-[#969A98]">
            Origin: <span className="text-[#DDD9CC]">{startingClass.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {hasPlannedDiff && (
            <div className="flex items-center border border-[#665D4B] bg-[#111315]">
              <button
                type="button"
                onClick={() => setInspectMode('current')}
                className={`px-3 py-1 transition-colors cursor-pointer ${
                  inspectMode === 'current'
                    ? 'bg-[#34383A] text-[#B49A62]'
                    : 'text-[#81745A] hover:text-[#DDD9CC]'
                }`}
              >
                Current (Lv {currentLevel})
              </button>
              <button
                type="button"
                onClick={() => setInspectMode('planned')}
                className={`px-3 py-1 transition-colors cursor-pointer ${
                  inspectMode === 'planned'
                    ? 'bg-[#34383A] text-[#B49A62]'
                    : 'text-[#81745A] hover:text-[#DDD9CC]'
                }`}
              >
                Planned (Lv {plannedLevel})
              </button>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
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

      {/* Faithful Two-Column Status Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* LEFT COLUMN: Level, Attribute Points, Base Stats */}
        <div className="lg:col-span-5 space-y-4">
          {/* Level & Runes */}
          <div className="space-y-1 border-b er-divider pb-3.5">
            <div className="flex items-center justify-between text-[15px]">
              <span className="text-[#DDD9CC]">Level</span>
              <span className="font-mono-num text-[#DDD9CC]">{derived.level}</span>
            </div>
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="text-[#969A98]">Runes Required for Next Level</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {runesToNextLevel.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Attribute Points */}
          <div className="space-y-1 border-b er-divider pb-3.5">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">
              Attribute Points
            </div>
            {ATTRIBUTE_KEYS.map((key) => {
              const currentVal = character.currentAttributes[key];
              const shownVal = activeAttrs[key];
              const isBoosted = inspectMode === 'planned' && shownVal > currentVal;
              return (
                <div key={key} className="flex items-center justify-between py-0.5 text-sm">
                  <span className="text-[#DDD9CC]">{ATTRIBUTE_METADATA[key].label}</span>
                  <div className="flex items-center gap-2 font-mono-num">
                    {isBoosted && (
                      <span className="text-xs text-[#81745A]">{currentVal} →</span>
                    )}
                    <span className={isBoosted ? 'text-[#B49A62] font-semibold' : 'text-[#DDD9CC]'}>
                      {shownVal}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Base Stats */}
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">Base Stats</div>
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">HP</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.hp} / {derived.hp}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">FP</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.fp} / {derived.fp}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">Stamina</span>
              <span className="font-mono-num text-[#DDD9CC]">{derived.stamina}</span>
            </div>
            <div className="flex items-start justify-between text-sm py-0.5">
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
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">Poise</span>
              <span className="font-mono-num text-[#DDD9CC]">{derived.poise}</span>
            </div>
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">Discovery</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {derived.discovery.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm py-0.5">
              <span className="text-[#DDD9CC]">Memory Slots</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {usedMemorySlots} / {derived.baseMemorySlots}+
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Attack Power, Defense/Damage Negation, Resistance */}
        <div className="lg:col-span-7 space-y-5 lg:border-l lg:border-[#665D4B]/50 lg:pl-8">
          {/* Attack Power (Scaled AR from ERDB) */}
          <div className="space-y-1.5 border-b er-divider pb-4">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs uppercase tracking-wider text-[#B49A62]">
                Attack Power
              </span>
              <span className="text-[11px] text-[#969A98]">Scaled AR / Spell Buff</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
              <div className="space-y-1">
                {renderArmamentRow('R Armament 1', character.equipmentSlots.rightHand[0])}
                {renderArmamentRow('R Armament 2', character.equipmentSlots.rightHand[1])}
                {renderArmamentRow('R Armament 3', character.equipmentSlots.rightHand[2])}
              </div>
              <div className="space-y-1">
                {renderArmamentRow('L Armament 1', character.equipmentSlots.leftHand[0])}
                {renderArmamentRow('L Armament 2', character.equipmentSlots.leftHand[1])}
                {renderArmamentRow('L Armament 3', character.equipmentSlots.leftHand[2])}
              </div>
            </div>
          </div>

          {/* Defense / Damage Negation */}
          <div className="space-y-2 border-b er-divider pb-4">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs uppercase tracking-wider text-[#B49A62]">
                Defense / Damage Negation
              </span>
              <span className="text-[11px] text-[#969A98]">Base / Armor %</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Physical</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.physical}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.physical.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">VS Strike</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.physical}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.strike.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">VS Slash</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.physical}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.slash.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">VS Pierce</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.physical}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.pierce.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Magic</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.magic}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.magic.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Fire</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.fire}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.fire.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Lightning</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.lightning}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.lightning.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Holy</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.defense.holy}{' '}
                  <span className="text-[#81745A]">/</span>{' '}
                  {derived.negation.holy.toFixed(1)}
                </span>
              </div>
            </div>
          </div>

          {/* Resistance */}
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">Resistance</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Immunity</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.resistance.immunity}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Robustness</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.resistance.robustness}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Focus</span>
                <span className="font-mono-num text-[#DDD9CC]">{derived.resistance.focus}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#DDD9CC]">Vitality</span>
                <span className="font-mono-num text-[#DDD9CC]">
                  {derived.resistance.vitality}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
