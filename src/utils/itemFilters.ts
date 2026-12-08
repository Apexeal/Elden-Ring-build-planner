import {
  AmmoItem,
  ArmorItem,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponDamage,
  WeaponItem,
} from '../types/character';

export type ReqStatKey = 'strength' | 'dexterity' | 'intelligence' | 'faith' | 'arcane';

export const REQ_STAT_KEYS: ReqStatKey[] = [
  'strength',
  'dexterity',
  'intelligence',
  'faith',
  'arcane',
];

export const REQ_STAT_LABELS: Record<ReqStatKey, { short: string; label: string }> = {
  strength: { short: 'STR', label: 'Strength' },
  dexterity: { short: 'DEX', label: 'Dexterity' },
  intelligence: { short: 'INT', label: 'Intelligence' },
  faith: { short: 'FAI', label: 'Faith' },
  arcane: { short: 'ARC', label: 'Arcane' },
};

export interface StatReqBound {
  min?: number;
  max?: number;
}

export type StatRequirementFilters = Partial<Record<ReqStatKey, StatReqBound>>;

export type DamageElementFilter = 'all' | 'physical' | 'magic' | 'fire' | 'lightning' | 'holy';
export type ScalingStatFilter = 'all' | ReqStatKey;
export type MinScalingGradeFilter = 'any' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export type WeaponUpgradeFilter = 'all' | 'infusable' | 'smithing' | 'somber';
export type SpellSlotFilter = 'all' | '1' | 'le2' | 'ge2';
export type SpellPropertyFilter = 'all' | 'charge' | 'weaponBuff' | 'horseback';

const SCALING_THRESHOLDS: Record<Exclude<MinScalingGradeFilter, 'any'>, number> = {
  E: 0.0001,
  D: 0.25,
  C: 0.6,
  B: 0.9,
  A: 1.4,
  S: 1.75,
};

export function parseOptionalFilterNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

export function hasAnyStatRequirementFilter(bounds: StatRequirementFilters): boolean {
  return REQ_STAT_KEYS.some((k) => {
    const b = bounds[k];
    return b && (b.min !== undefined || b.max !== undefined);
  });
}

export function matchesStatRequirementBounds(
  reqs: Partial<Record<ReqStatKey, number>>,
  bounds: StatRequirementFilters,
  requireNonZeroOnBounded = false
): boolean {
  for (const key of REQ_STAT_KEYS) {
    const bound = bounds[key];
    if (!bound) continue;
    const hasMin = bound.min !== undefined;
    const hasMax = bound.max !== undefined;
    if (!hasMin && !hasMax) continue;

    const val = reqs[key] ?? 0;
    if (hasMin && val < (bound.min as number)) return false;
    if (hasMax && val > (bound.max as number)) return false;
    if (requireNonZeroOnBounded && hasMax && !hasMin && val <= 0) return false;
  }
  return true;
}

export function matchesWeaponDamageFilter(
  damage: WeaponDamage,
  element: DamageElementFilter
): boolean {
  if (element === 'all') return true;
  return damage[element] > 0;
}

export function matchesWeaponScalingFilter(
  weapon: WeaponItem,
  stat: ScalingStatFilter,
  minGrade: MinScalingGradeFilter
): boolean {
  if (stat === 'all' && minGrade === 'any') return true;
  const threshold = minGrade === 'any' ? 0.0001 : SCALING_THRESHOLDS[minGrade];

  if (stat !== 'all') {
    return (weapon.scaling[stat] ?? 0) >= threshold;
  }
  return REQ_STAT_KEYS.some((k) => (weapon.scaling[k] ?? 0) >= threshold);
}

export function matchesWeaponUpgradeFilter(
  weapon: WeaponItem,
  upgrade: WeaponUpgradeFilter
): boolean {
  switch (upgrade) {
    case 'all':
      return true;
    case 'infusable':
      return weapon.allowAshOfWar;
    case 'smithing':
      return weapon.upgradeMaterial === 'Smithing Stone';
    case 'somber':
      return weapon.upgradeMaterial === 'Somber Smithing Stone';
  }
}

export interface WeaponFilterCriteria {
  statBounds: StatRequirementFilters;
  requireNonZeroOnBounded?: boolean;
  damageElement: DamageElementFilter;
  scalingStat: ScalingStatFilter;
  minScalingGrade: MinScalingGradeFilter;
  upgradeFilter: WeaponUpgradeFilter;
  maxWeight?: number;
}

export function matchesWeaponFilters(weapon: WeaponItem, criteria: WeaponFilterCriteria): boolean {
  if (
    !matchesStatRequirementBounds(
      weapon.requirements,
      criteria.statBounds,
      criteria.requireNonZeroOnBounded
    )
  ) {
    return false;
  }
  if (!matchesWeaponDamageFilter(weapon.damage, criteria.damageElement)) return false;
  if (!matchesWeaponScalingFilter(weapon, criteria.scalingStat, criteria.minScalingGrade)) {
    return false;
  }
  if (!matchesWeaponUpgradeFilter(weapon, criteria.upgradeFilter)) return false;
  if (criteria.maxWeight !== undefined && weapon.weight > criteria.maxWeight) return false;
  return true;
}

export interface SpellFilterCriteria {
  statBounds: StatRequirementFilters;
  requireNonZeroOnBounded?: boolean;
  maxFpCost?: number;
  slotsFilter: SpellSlotFilter;
  propertyFilter: SpellPropertyFilter;
}

export function matchesSpellFilters(spell: SpellItem, criteria: SpellFilterCriteria): boolean {
  if (
    !matchesStatRequirementBounds(
      spell.requirements,
      criteria.statBounds,
      criteria.requireNonZeroOnBounded
    )
  ) {
    return false;
  }
  if (criteria.maxFpCost !== undefined && spell.fpCost > criteria.maxFpCost) return false;
  if (criteria.slotsFilter === '1' && spell.slotsUsed !== 1) return false;
  if (criteria.slotsFilter === 'le2' && spell.slotsUsed > 2) return false;
  if (criteria.slotsFilter === 'ge2' && spell.slotsUsed < 2) return false;

  if (criteria.propertyFilter === 'charge' && spell.holdAction !== 'Charge') return false;
  if (criteria.propertyFilter === 'weaponBuff' && !spell.isWeaponBuff) return false;
  if (criteria.propertyFilter === 'horseback' && !spell.isHorsebackCastable) return false;
  return true;
}

export interface ArmorFilterCriteria {
  maxWeight?: number;
  minPoise?: number;
  minPhysicalNegation?: number;
}

export function matchesArmorFilters(armor: ArmorItem, criteria: ArmorFilterCriteria): boolean {
  if (criteria.maxWeight !== undefined && armor.weight > criteria.maxWeight) return false;
  if (criteria.minPoise !== undefined && armor.resistances.poise < criteria.minPoise) return false;
  if (
    criteria.minPhysicalNegation !== undefined &&
    armor.absorptions.physical < criteria.minPhysicalNegation
  ) {
    return false;
  }
  return true;
}

export interface TalismanFilterCriteria {
  maxWeight?: number;
  hideConflicting: boolean;
  currentEquippedId: number | null;
  equippedConflictGroups: Set<number>;
}

export function matchesTalismanFilters(
  talisman: TalismanItem,
  criteria: TalismanFilterCriteria
): boolean {
  if (criteria.maxWeight !== undefined && talisman.weight > criteria.maxWeight) return false;
  if (
    criteria.hideConflicting &&
    talisman.id !== criteria.currentEquippedId &&
    talisman.conflictGroup > 0 &&
    criteria.equippedConflictGroups.has(talisman.conflictGroup)
  ) {
    return false;
  }
  return true;
}

export function matchesAmmoFilters(ammo: AmmoItem, damageElement: DamageElementFilter): boolean {
  return matchesWeaponDamageFilter(ammo.damage, damageElement);
}

export function matchesQuickItemFilters(
  item: QuickItem,
  options: { maxFpCost?: number; reusableOnly: boolean }
): boolean {
  if (options.maxFpCost !== undefined && item.fpCost > options.maxFpCost) return false;
  if (options.reusableOnly && item.isConsumed) return false;
  return true;
}
