import { getScalingGrade } from '../data/startingClasses';
import {
  AttackElementCorrectRow,
  Attributes,
  CalcCorrectGraphRow,
  ReinforceLevelRow,
  StatusBuildupValues,
  TalismanItem,
  WeaponAffinityId,
  WeaponAffinityVariant,
  WeaponCorrectTypes,
  WeaponDamage,
  WeaponItem,
  WeaponScaling,
} from '../types/character';
import { DEFAULT_CALC_GRAPHS, evaluateCalcCorrectGraph } from './derivedStats';
import { getWeaponRequirementStatus } from './validation';

export interface AffinityMeta {
  id: WeaponAffinityId;
  label: string;
  shortLabel: string;
}

export const AFFINITY_OPTIONS: AffinityMeta[] = [
  { id: 'standard', label: 'Standard', shortLabel: 'Std' },
  { id: 'heavy', label: 'Heavy', shortLabel: 'Hvy' },
  { id: 'keen', label: 'Keen', shortLabel: 'Keen' },
  { id: 'quality', label: 'Quality', shortLabel: 'Qual' },
  { id: 'fire', label: 'Fire', shortLabel: 'Fire' },
  { id: 'flameArt', label: 'Flame Art', shortLabel: 'Flm' },
  { id: 'lightning', label: 'Lightning', shortLabel: 'Ltn' },
  { id: 'sacred', label: 'Sacred', shortLabel: 'Sac' },
  { id: 'magic', label: 'Magic', shortLabel: 'Mag' },
  { id: 'cold', label: 'Cold', shortLabel: 'Cold' },
  { id: 'poison', label: 'Poison', shortLabel: 'Psn' },
  { id: 'blood', label: 'Blood', shortLabel: 'Bld' },
  { id: 'occult', label: 'Occult', shortLabel: 'Occ' },
];

export const AFFINITY_LABEL_MAP: Record<WeaponAffinityId, string> = AFFINITY_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<WeaponAffinityId, string>
);

export type DamageElementKey = 'physical' | 'magic' | 'fire' | 'lightning' | 'holy';
export const DAMAGE_ELEMENT_KEYS: DamageElementKey[] = [
  'physical',
  'magic',
  'fire',
  'lightning',
  'holy',
];

export interface DamageElementBreakdown {
  base: number;
  scaling: number;
  total: number;
  byStat: {
    strength: number;
    dexterity: number;
    intelligence: number;
    faith: number;
    arcane: number;
  };
}

export interface WeaponAttackResult {
  weaponId: number;
  variantId: number;
  affinity: WeaponAffinityId;
  upgradeLevel: number;
  maxUpgradeLevel: number;
  twoHandingApplied: boolean;
  effectiveStrength: number;
  requirementsMet: boolean;
  missingRequirements: Array<{
    label: string;
    required: number;
    current: number;
    deficit: number;
  }>;
  elements: Record<DamageElementKey, DamageElementBreakdown>;
  baseTotal: number;
  scalingTotal: number;
  totalAr: number;
  displayAr: number;
  effectiveScaling: WeaponScaling;
  scalingGrades: Record<keyof WeaponScaling, ReturnType<typeof getScalingGrade>>;
  isCatalyst: boolean;
  catalystKind: 'Sorcery' | 'Incantation' | null;
  spellBuff: number | null;
  spellBuffRaw: number | null;
  statusBuildup: Required<StatusBuildupValues>;
}

const DEFAULT_REINFORCE_ROW: ReinforceLevelRow = {
  physicsAtkRate: 1,
  magicAtkRate: 1,
  fireAtkRate: 1,
  thunderAtkRate: 1,
  darkAtkRate: 1,
  correctStrengthRate: 1,
  correctAgilityRate: 1,
  correctMagicRate: 1,
  correctFaithRate: 1,
  correctLuckRate: 1,
  spEffectId1: 0,
  spEffectId2: 0,
  spEffectId3: 0,
};

const DEFAULT_AEC_ROW: AttackElementCorrectRow = {
  id: 10000,
  isStrength: [true, false, false, false, false],
  isDexterity: [true, false, false, true, false],
  isIntelligence: [false, true, false, false, false],
  isFaith: [false, false, true, false, true],
  isArcane: [false, false, false, false, false],
};

const FALLBACK_STANDARD_SCALING_GRAPH: CalcCorrectGraphRow = {
  id: 0,
  name: 'Weapon Scaling - Standard',
  stageMaxVal: [1, 18, 60, 80, 150],
  stageMaxGrowVal: [0, 25, 75, 90, 110],
  adjPtMaxGrowVal: [1.2, 1, -1.2, 1, 1],
};

export function getWeaponMaxUpgrade(weapon: WeaponItem): number {
  if (weapon.upgradeMaterial === 'Smithing Stone') return 25;
  if (weapon.upgradeMaterial === 'Somber Smithing Stone') return 10;
  return 0;
}

export function getDefaultUpgradeLevel(weapon: WeaponItem): number {
  return getWeaponMaxUpgrade(weapon);
}

export function getWeaponAvailableAffinities(weapon: WeaponItem): WeaponAffinityId[] {
  if (!weapon.allowAshOfWar || !weapon.affinities || weapon.affinities.length === 0) {
    return ['standard'];
  }
  const available = new Set<WeaponAffinityId>(['standard']);
  for (const variant of weapon.affinities) {
    available.add(variant.affinity);
  }
  return AFFINITY_OPTIONS.map((a) => a.id).filter((id) => available.has(id));
}

export function resolveWeaponVariant(
  weapon: WeaponItem,
  affinity: WeaponAffinityId = 'standard'
): WeaponAffinityVariant {
  if (affinity !== 'standard' && weapon.affinities) {
    const match = weapon.affinities.find((v) => v.affinity === affinity);
    if (match) return match;
  }
  return {
    id: weapon.id,
    affinity: 'standard',
    reinforceTypeId: weapon.reinforceTypeId ?? 0,
    attackElementCorrectId: weapon.attackElementCorrectId ?? 10000,
    damage: weapon.damage,
    scaling: weapon.scaling,
    correctTypes: weapon.correctTypes ?? {
      physical: 0,
      magic: 0,
      fire: 0,
      lightning: 0,
      holy: 0,
      poison: 6,
      blood: 6,
      sleep: 6,
      madness: 6,
    },
    spEffectIds: weapon.spEffectIds,
  };
}

export interface DamageCatalogTables {
  calcGraphs?: Record<number, CalcCorrectGraphRow>;
  reinforceParams?: Record<number, ReinforceLevelRow>;
  attackElementCorrect?: Record<number, AttackElementCorrectRow>;
  statusEffects?: Record<number, StatusBuildupValues>;
}

/**
 * Exact Regulation 1.10.0 AR, Spell Buff, and Status Buildup calculation for any weapon, affinity, and upgrade level.
 */
export function calculateWeaponAttack(
  weapon: WeaponItem,
  attributes: Attributes,
  options: {
    affinity?: WeaponAffinityId;
    upgradeLevel?: number;
    twoHanding?: boolean;
    ammoDamage?: WeaponDamage;
  } & DamageCatalogTables = {}
): WeaponAttackResult {
  const {
    affinity = 'standard',
    twoHanding = false,
    ammoDamage,
    calcGraphs = DEFAULT_CALC_GRAPHS,
    reinforceParams = {},
    attackElementCorrect = {},
    statusEffects = {},
  } = options;

  const maxUpgradeLevel = getWeaponMaxUpgrade(weapon);
  const upgradeLevel = Math.max(
    0,
    Math.min(maxUpgradeLevel, Math.round(options.upgradeLevel ?? maxUpgradeLevel))
  );

  const variant = resolveWeaponVariant(weapon, affinity);
  const reinforce =
    reinforceParams[variant.reinforceTypeId + upgradeLevel] ??
    reinforceParams[variant.reinforceTypeId] ??
    DEFAULT_REINFORCE_ROW;
  const aec = attackElementCorrect[variant.attackElementCorrectId] ?? DEFAULT_AEC_ROW;

  const twoHandingApplied = twoHanding && !weapon.isDualBlade;
  const reqStatus = getWeaponRequirementStatus(weapon, attributes, twoHandingApplied);
  const effectiveStrength = reqStatus.effectiveStrength;

  const effStats = {
    strength: effectiveStrength,
    dexterity: attributes.dexterity,
    intelligence: attributes.intelligence,
    faith: attributes.faith,
    arcane: attributes.arcane,
  };

  const effectiveScaling: WeaponScaling = {
    strength: variant.scaling.strength * reinforce.correctStrengthRate,
    dexterity: variant.scaling.dexterity * reinforce.correctAgilityRate,
    intelligence: variant.scaling.intelligence * reinforce.correctMagicRate,
    faith: variant.scaling.faith * reinforce.correctFaithRate,
    arcane: variant.scaling.arcane * reinforce.correctLuckRate,
  };

  const scalingGrades: Record<keyof WeaponScaling, ReturnType<typeof getScalingGrade>> = {
    strength: getScalingGrade(effectiveScaling.strength),
    dexterity: getScalingGrade(effectiveScaling.dexterity),
    intelligence: getScalingGrade(effectiveScaling.intelligence),
    faith: getScalingGrade(effectiveScaling.faith),
    arcane: getScalingGrade(effectiveScaling.arcane),
  };

  const getGraph = (graphId: number) =>
    calcGraphs[graphId] ?? DEFAULT_CALC_GRAPHS[graphId] ?? FALLBACK_STANDARD_SCALING_GRAPH;

  const elemConfigs: Array<{
    key: DamageElementKey;
    idx: number;
    atkRate: number;
    correctTypeId: number;
  }> = [
    {
      key: 'physical',
      idx: 0,
      atkRate: reinforce.physicsAtkRate,
      correctTypeId: variant.correctTypes.physical,
    },
    {
      key: 'magic',
      idx: 1,
      atkRate: reinforce.magicAtkRate,
      correctTypeId: variant.correctTypes.magic,
    },
    {
      key: 'fire',
      idx: 2,
      atkRate: reinforce.fireAtkRate,
      correctTypeId: variant.correctTypes.fire,
    },
    {
      key: 'lightning',
      idx: 3,
      atkRate: reinforce.thunderAtkRate,
      correctTypeId: variant.correctTypes.lightning,
    },
    {
      key: 'holy',
      idx: 4,
      atkRate: reinforce.darkAtkRate,
      correctTypeId: variant.correctTypes.holy,
    },
  ];

  const statSources: Array<{
    key: keyof WeaponScaling;
    isEnabled: [boolean, boolean, boolean, boolean, boolean];
    overwrite?: [number, number, number, number, number];
    influence?: [number, number, number, number, number];
  }> = [
    {
      key: 'strength',
      isEnabled: aec.isStrength,
      overwrite: aec.overwriteStrength,
      influence: aec.influenceStrength,
    },
    {
      key: 'dexterity',
      isEnabled: aec.isDexterity,
      overwrite: aec.overwriteDexterity,
      influence: aec.influenceDexterity,
    },
    {
      key: 'intelligence',
      isEnabled: aec.isIntelligence,
      overwrite: aec.overwriteIntelligence,
      influence: aec.influenceIntelligence,
    },
    {
      key: 'faith',
      isEnabled: aec.isFaith,
      overwrite: aec.overwriteFaith,
      influence: aec.influenceFaith,
    },
    {
      key: 'arcane',
      isEnabled: aec.isArcane,
      overwrite: aec.overwriteArcane,
      influence: aec.influenceArcane,
    },
  ];

  const elements = {} as Record<DamageElementKey, DamageElementBreakdown>;
  let magicScaleRatio = 0;

  for (const cfg of elemConfigs) {
    const rawBase = variant.damage[cfg.key] * cfg.atkRate + (ammoDamage ? ammoDamage[cfg.key] : 0);
    const graph = getGraph(cfg.correctTypeId);

    const byStat = {
      strength: 0,
      dexterity: 0,
      intelligence: 0,
      faith: 0,
      arcane: 0,
    };

    let scaleRatio = 0;
    for (const st of statSources) {
      if (!st.isEnabled[cfg.idx]) continue;
      const ow = st.overwrite?.[cfg.idx] ?? -1;
      const coeff = ow >= 0 ? ow / 100 : effectiveScaling[st.key];
      const influence = (st.influence?.[cfg.idx] ?? 100) / 100;
      const curvePct = evaluateCalcCorrectGraph(graph, effStats[st.key]) / 100;
      const contribRatio = coeff * curvePct * influence;
      scaleRatio += contribRatio;
      if (reqStatus.met) {
        byStat[st.key] = rawBase * contribRatio;
      }
    }

    if (cfg.key === 'magic') {
      magicScaleRatio = scaleRatio;
    }

    const base = reqStatus.met ? rawBase : rawBase * 0.6;
    const scaling = reqStatus.met ? rawBase * scaleRatio : 0;
    elements[cfg.key] = {
      base,
      scaling,
      total: base + scaling,
      byStat,
    };
  }

  const baseTotal = DAMAGE_ELEMENT_KEYS.reduce((s, k) => s + elements[k].base, 0);
  const scalingTotal = DAMAGE_ELEMENT_KEYS.reduce((s, k) => s + elements[k].scaling, 0);
  const totalAr = baseTotal + scalingTotal;

  const catalystKind: WeaponAttackResult['catalystKind'] =
    weapon.category === 'Glintstone Staff'
      ? 'Sorcery'
      : weapon.category === 'Sacred Seal'
        ? 'Incantation'
        : null;
  const isCatalyst = catalystKind !== null;
  const spellBuffRaw = isCatalyst ? (reqStatus.met ? 100 + 100 * magicScaleRatio : 60) : null;
  const spellBuff = spellBuffRaw !== null ? Math.floor(spellBuffRaw) : null;

  // Status buildup from SpEffectBehaviorId0/1/2 + Reinforce offsets + Arcane scaling
  const statusTotals: Required<StatusBuildupValues> = {
    poison: 0,
    scarletRot: 0,
    blood: 0,
    frost: 0,
    sleep: 0,
    madness: 0,
  };

  if (variant.spEffectIds) {
    const resolvedSpIds = [
      variant.spEffectIds[0] > 0 ? variant.spEffectIds[0] + reinforce.spEffectId1 : -1,
      variant.spEffectIds[1] > 0 ? variant.spEffectIds[1] + reinforce.spEffectId2 : -1,
      variant.spEffectIds[2] > 0 ? variant.spEffectIds[2] + reinforce.spEffectId3 : -1,
    ];
    for (const sid of resolvedSpIds) {
      if (sid <= 0) continue;
      const eff = statusEffects[sid];
      if (!eff) continue;
      if (eff.poison) statusTotals.poison += eff.poison;
      if (eff.scarletRot) statusTotals.scarletRot += eff.scarletRot;
      if (eff.blood) statusTotals.blood += eff.blood;
      if (eff.frost) statusTotals.frost += eff.frost;
      if (eff.sleep) statusTotals.sleep += eff.sleep;
      if (eff.madness) statusTotals.madness += eff.madness;
    }
  }

  // Arcane scales Bleed, Poison, Sleep, and Madness when isArcane[0] (isLuckCorrect_byPhysics) is active
  if (aec.isArcane[0] && reqStatus.met && effectiveScaling.arcane > 0) {
    const scaleStatus = (baseVal: number, graphId: number) => {
      if (baseVal <= 0) return 0;
      const curvePct = evaluateCalcCorrectGraph(getGraph(graphId), attributes.arcane) / 100;
      return Math.floor(baseVal * (1 + effectiveScaling.arcane * curvePct));
    };
    statusTotals.poison = scaleStatus(statusTotals.poison, variant.correctTypes.poison);
    statusTotals.blood = scaleStatus(statusTotals.blood, variant.correctTypes.blood);
    statusTotals.sleep = scaleStatus(statusTotals.sleep, variant.correctTypes.sleep);
    statusTotals.madness = scaleStatus(statusTotals.madness, variant.correctTypes.madness);
  }

  return {
    weaponId: weapon.id,
    variantId: variant.id,
    affinity: variant.affinity,
    upgradeLevel,
    maxUpgradeLevel,
    twoHandingApplied,
    effectiveStrength,
    requirementsMet: reqStatus.met,
    missingRequirements: reqStatus.missing,
    elements,
    baseTotal,
    scalingTotal,
    totalAr,
    displayAr: Math.floor(totalAr),
    effectiveScaling,
    scalingGrades,
    isCatalyst,
    catalystKind,
    spellBuff,
    spellBuffRaw,
    statusBuildup: statusTotals,
  };
}

// ============================================================================
// Motion Values, Buffs, Talismans & Enemy Defense / Absorption Hit Simulator
// ============================================================================

export type AttackActionKind =
  | 'lightR1_1h'
  | 'lightR1_2h'
  | 'heavyR2'
  | 'chargedR2'
  | 'jumpR2'
  | 'guardCounter'
  | 'critical'
  | 'dualL1'
  | 'skill'
  | 'custom';

export interface AttackMotionPreset {
  id: AttackActionKind;
  label: string;
  mvPercent: number;
  category: 'normal' | 'charged' | 'jump' | 'guardCounter' | 'critical' | 'skill';
  note: string;
}

export const ATTACK_MOTION_PRESETS: AttackMotionPreset[] = [
  { id: 'lightR1_1h', label: '1H Light (R1)', mvPercent: 100, category: 'normal', note: 'Standard 100% MV' },
  { id: 'lightR1_2h', label: '2H Light (R1)', mvPercent: 105, category: 'normal', note: 'Typical 103-108% 2H R1' },
  { id: 'heavyR2', label: 'Heavy (R2)', mvPercent: 130, category: 'normal', note: 'Uncharged strong attack' },
  { id: 'chargedR2', label: 'Charged Heavy (R2)', mvPercent: 165, category: 'charged', note: 'Triggers Axe Talisman' },
  { id: 'jumpR2', label: 'Jumping Heavy (R2)', mvPercent: 135, category: 'jump', note: 'Triggers Claw Talisman' },
  { id: 'guardCounter', label: 'Guard Counter', mvPercent: 150, category: 'guardCounter', note: 'Triggers Curved Sword Talisman' },
  { id: 'critical', label: 'Riposte / Backstab', mvPercent: 260, category: 'critical', note: 'Scaled by weapon Crit / 100' },
  { id: 'dualL1', label: 'Powerstance (L1)', mvPercent: 155, category: 'normal', note: 'Combined dual-wield swing' },
  { id: 'skill', label: 'Weapon Skill (L2)', mvPercent: 200, category: 'skill', note: 'Triggers Shard of Alexander' },
  { id: 'custom', label: 'Custom MV %', mvPercent: 100, category: 'normal', note: 'User-defined motion value' },
];

export type BuffSlotType = 'aura' | 'body' | 'tear' | 'talisman' | 'weapon';

export interface DamageModifierDefinition {
  id: string;
  name: string;
  slot: BuffSlotType;
  summary: string;
  /** Which attack elements receive an AR multiplier before defense */
  arMultipliers?: Partial<Record<DamageElementKey, number>>;
  /** Multiplicative hit bonus applied on matching attack category */
  hitMultiplier?: number;
  appliesToCategory?: AttackMotionPreset['category'] | 'all' | 'spell';
  /** Flat elemental AR added (e.g. Grease or Bloodflame) */
  flatBonus?: Partial<Record<DamageElementKey, number>>;
  /** Matching ERDB talisman names for auto-detection */
  matchTalismanNames?: string[];
}

export const DAMAGE_MODIFIERS: DamageModifierDefinition[] = [
  // Aura Buffs (mutually exclusive in-game)
  {
    id: 'golden_vow',
    name: 'Golden Vow (Spell)',
    slot: 'aura',
    summary: '+15% all damage (Aura)',
    arMultipliers: { physical: 1.15, magic: 1.15, fire: 1.15, lightning: 1.15, holy: 1.15 },
  },
  {
    id: 'rallying_standard',
    name: 'Rallying Standard',
    slot: 'aura',
    summary: '+20% all damage (Aura)',
    arMultipliers: { physical: 1.2, magic: 1.2, fire: 1.2, lightning: 1.2, holy: 1.2 },
  },
  // Body Buffs (mutually exclusive in-game)
  {
    id: 'fgms',
    name: 'Flame, Grant Me Strength',
    slot: 'body',
    summary: '+20% Physical & Fire AR (Body)',
    arMultipliers: { physical: 1.2, fire: 1.2 },
  },
  {
    id: 'howl_of_shabriri',
    name: 'Howl of Shabriri',
    slot: 'body',
    summary: '+25% all damage (Body)',
    arMultipliers: { physical: 1.25, magic: 1.25, fire: 1.25, lightning: 1.25, holy: 1.25 },
  },
  // Physick Tears
  {
    id: 'magic_tear',
    name: 'Magic-Shrouding Cracked Tear',
    slot: 'tear',
    summary: '+20% Magic damage',
    arMultipliers: { magic: 1.2 },
  },
  {
    id: 'flame_tear',
    name: 'Flame-Shrouding Cracked Tear',
    slot: 'tear',
    summary: '+20% Fire damage',
    arMultipliers: { fire: 1.2 },
  },
  {
    id: 'lightning_tear',
    name: 'Lightning-Shrouding Cracked Tear',
    slot: 'tear',
    summary: '+20% Lightning damage',
    arMultipliers: { lightning: 1.2 },
  },
  {
    id: 'holy_tear',
    name: 'Holy-Shrouding Cracked Tear',
    slot: 'tear',
    summary: '+20% Holy damage',
    arMultipliers: { holy: 1.2 },
  },
  {
    id: 'spiked_tear',
    name: 'Spiked Cracked Tear',
    slot: 'tear',
    summary: '+15% Charged Heavy attacks',
    hitMultiplier: 1.15,
    appliesToCategory: 'charged',
  },
  // Talismans (can auto-detect from equipped Talismans)
  {
    id: 'ritual_sword',
    name: 'Ritual Sword Talisman',
    slot: 'talisman',
    summary: '+10% Attack at full HP',
    arMultipliers: { physical: 1.1, magic: 1.1, fire: 1.1, lightning: 1.1, holy: 1.1 },
    matchTalismanNames: ['Ritual Sword Talisman'],
  },
  {
    id: 'red_feathered',
    name: 'Red-Feathered Branchsword',
    slot: 'talisman',
    summary: '+20% Attack at low HP',
    arMultipliers: { physical: 1.2, magic: 1.2, fire: 1.2, lightning: 1.2, holy: 1.2 },
    matchTalismanNames: ['Red-Feathered Branchsword'],
  },
  {
    id: 'magic_scorpion',
    name: 'Magic Scorpion Charm',
    slot: 'talisman',
    summary: '+12% Magic Attack',
    arMultipliers: { magic: 1.12 },
    matchTalismanNames: ['Magic Scorpion Charm'],
  },
  {
    id: 'fire_scorpion',
    name: 'Fire Scorpion Charm',
    slot: 'talisman',
    summary: '+12% Fire Attack',
    arMultipliers: { fire: 1.12 },
    matchTalismanNames: ['Fire Scorpion Charm'],
  },
  {
    id: 'lightning_scorpion',
    name: 'Lightning Scorpion Charm',
    slot: 'talisman',
    summary: '+12% Lightning Attack',
    arMultipliers: { lightning: 1.12 },
    matchTalismanNames: ['Lightning Scorpion Charm'],
  },
  {
    id: 'sacred_scorpion',
    name: 'Sacred Scorpion Charm',
    slot: 'talisman',
    summary: '+12% Holy Attack',
    arMultipliers: { holy: 1.12 },
    matchTalismanNames: ['Sacred Scorpion Charm'],
  },
  {
    id: 'shard_of_alexander',
    name: 'Shard of Alexander',
    slot: 'talisman',
    summary: '+15% Skill attack power',
    hitMultiplier: 1.15,
    appliesToCategory: 'skill',
    matchTalismanNames: ['Shard of Alexander'],
  },
  {
    id: 'axe_talisman',
    name: 'Axe Talisman',
    slot: 'talisman',
    summary: '+10% Charged attacks',
    hitMultiplier: 1.1,
    appliesToCategory: 'charged',
    matchTalismanNames: ['Axe Talisman'],
  },
  {
    id: 'claw_talisman',
    name: 'Claw Talisman',
    slot: 'talisman',
    summary: '+15% Jump attacks',
    hitMultiplier: 1.15,
    appliesToCategory: 'jump',
    matchTalismanNames: ['Claw Talisman'],
  },
  {
    id: 'curved_sword_talisman',
    name: 'Curved Sword Talisman',
    slot: 'talisman',
    summary: '+20% Guard Counters',
    hitMultiplier: 1.2,
    appliesToCategory: 'guardCounter',
    matchTalismanNames: ['Curved Sword Talisman'],
  },
  {
    id: 'dagger_talisman',
    name: 'Dagger Talisman',
    slot: 'talisman',
    summary: '+17% Critical hits',
    hitMultiplier: 1.17,
    appliesToCategory: 'critical',
    matchTalismanNames: ['Dagger Talisman'],
  },
  {
    id: 'godfrey_icon',
    name: 'Godfrey Icon',
    slot: 'talisman',
    summary: '+15% Charged Spells & Skills',
    hitMultiplier: 1.15,
    appliesToCategory: 'skill',
    matchTalismanNames: ['Godfrey Icon'],
  },
  {
    id: 'lord_of_blood',
    name: "Lord of Blood's Exultation",
    slot: 'talisman',
    summary: '+20% Attack after Bleed proc',
    arMultipliers: { physical: 1.2, magic: 1.2, fire: 1.2, lightning: 1.2, holy: 1.2 },
    matchTalismanNames: ["Lord of Blood's Exultation"],
  },
  {
    id: 'rotten_winged',
    name: 'Rotten Winged Sword (Max)',
    slot: 'talisman',
    summary: '+13% consecutive attack power',
    arMultipliers: { physical: 1.13, magic: 1.13, fire: 1.13, lightning: 1.13, holy: 1.13 },
    matchTalismanNames: ['Rotten Winged Sword Insignia'],
  },
  // Weapon flat buffs
  {
    id: 'grease_fire',
    name: 'Fire / Lightning Grease',
    slot: 'weapon',
    summary: '+85 Fire flat AR (buffable weapons)',
    flatBonus: { fire: 85 },
  },
  {
    id: 'drawstring_grease',
    name: 'Drawstring Grease',
    slot: 'weapon',
    summary: '+110 Fire flat AR (short duration)',
    flatBonus: { fire: 110 },
  },
];

export function detectEquippedModifierIds(
  talismanIds: Array<number | null>,
  talismansById: Map<number, TalismanItem>
): string[] {
  const equippedNames = new Set(
    talismanIds
      .map((id) => (id !== null ? talismansById.get(id)?.name : undefined))
      .filter((n): n is string => Boolean(n))
  );
  return DAMAGE_MODIFIERS.filter((mod) =>
    mod.matchTalismanNames?.some((name) => equippedNames.has(name))
  ).map((mod) => mod.id);
}

export interface EnemyTargetProfile {
  id: string;
  name: string;
  note: string;
  defense: Record<DamageElementKey, number>;
  absorption: Record<DamageElementKey, number>;
}

export const ENEMY_TARGET_PRESETS: EnemyTargetProfile[] = [
  {
    id: 'dummy',
    name: 'Training Dummy (Raw)',
    note: 'Zero defense & zero negation — shows pure MV-scaled output.',
    defense: { physical: 0, magic: 0, fire: 0, lightning: 0, holy: 0 },
    absorption: { physical: 0, magic: 0, fire: 0, lightning: 0, holy: 0 },
  },
  {
    id: 'pvp_150',
    name: 'PvP Duelist (RL 150)',
    note: 'Standard ~135 Def & ~25% armor absorption.',
    defense: { physical: 140, magic: 135, fire: 145, lightning: 140, holy: 130 },
    absorption: { physical: 25, magic: 22, fire: 24, lightning: 20, holy: 22 },
  },
  {
    id: 'leyndell_knight',
    name: 'Leyndell Knight',
    note: 'Late-game armored foe (weak to Strike/Lightning, resistant to Holy).',
    defense: { physical: 115, magic: 115, fire: 115, lightning: 115, holy: 115 },
    absorption: { physical: 25, magic: 20, fire: 20, lightning: 10, holy: 40 },
  },
  {
    id: 'morgott',
    name: 'Morgott, the Omen King',
    note: '0% Physical/Magic/Fire/Lightning absorption; 40% Holy.',
    defense: { physical: 114, magic: 114, fire: 114, lightning: 114, holy: 114 },
    absorption: { physical: 0, magic: 0, fire: 0, lightning: 0, holy: 40 },
  },
  {
    id: 'mohg',
    name: 'Mohg, Lord of Blood',
    note: '80% Fire resistance; 40% Magic/Lightning/Holy; 10% Physical.',
    defense: { physical: 119, magic: 119, fire: 119, lightning: 119, holy: 119 },
    absorption: { physical: 10, magic: 40, fire: 80, lightning: 40, holy: 40 },
  },
  {
    id: 'malenia',
    name: 'Malenia, Blade of Miquella',
    note: '0% Fire absorption; 10% Physical; 20% Magic/Lightning; 40% Holy.',
    defense: { physical: 119, magic: 119, fire: 119, lightning: 119, holy: 119 },
    absorption: { physical: 10, magic: 20, fire: 0, lightning: 20, holy: 40 },
  },
  {
    id: 'radagon',
    name: 'Radagon of the Golden Order',
    note: '0% Fire absorption; 80% Holy absorption; 20% Magic/Lightning.',
    defense: { physical: 120, magic: 120, fire: 120, lightning: 120, holy: 120 },
    absorption: { physical: 20, magic: 20, fire: 0, lightning: 20, holy: 80 },
  },
  {
    id: 'elden_beast',
    name: 'Elden Beast',
    note: '10% Physical; 40% Magic/Fire/Lightning; 80% Holy absorption.',
    defense: { physical: 120, magic: 120, fire: 120, lightning: 120, holy: 120 },
    absorption: { physical: 10, magic: 40, fire: 40, lightning: 40, holy: 80 },
  },
];

/**
 * Exact FromSoftware 5-tier Elden Ring defense curve.
 * Computes mitigated damage for a single damage type before % absorption.
 */
export function mitigateByDefense(atk: number, def: number): number {
  if (atk <= 0) return 0;
  if (def <= 0) return atk;
  const r = atk / def;
  if (r < 0.125) {
    return 0.1 * atk;
  }
  if (r < 1) {
    return ((19.2 / 49) * Math.pow(r - 0.125, 2) + 0.1) * atk;
  }
  if (r < 2.5) {
    return ((-0.4 / 3) * Math.pow(r - 2.5, 2) + 0.7) * atk;
  }
  if (r < 8) {
    return ((-0.8 / 121) * Math.pow(r - 8, 2) + 0.9) * atk;
  }
  return 0.9 * atk;
}

export interface HitDamageBreakdown {
  buffedAr: Record<DamageElementKey, number>;
  totalBuffedAr: number;
  damageByElement: Record<DamageElementKey, number>;
  totalDamage: number;
  effectiveMotionValue: number;
  defenseMitigationRatio: number;
}

export function calculateHitDamage(params: {
  attack: WeaponAttackResult;
  weapon?: WeaponItem;
  target: EnemyTargetProfile;
  motionPresetId: AttackActionKind;
  customMvPercent?: number;
  activeModifierIds: string[];
}): HitDamageBreakdown {
  const {
    attack,
    weapon,
    target,
    motionPresetId,
    customMvPercent = 100,
    activeModifierIds,
  } = params;

  const preset =
    ATTACK_MOTION_PRESETS.find((p) => p.id === motionPresetId) ?? ATTACK_MOTION_PRESETS[0];

  let effectiveMv = motionPresetId === 'custom' ? customMvPercent : preset.mvPercent;
  if (motionPresetId === 'critical' && weapon?.critical) {
    effectiveMv = preset.mvPercent * (weapon.critical / 100);
  }

  const activeMods = DAMAGE_MODIFIERS.filter((m) => activeModifierIds.includes(m.id));
  const elemArMult: Record<DamageElementKey, number> = {
    physical: 1,
    magic: 1,
    fire: 1,
    lightning: 1,
    holy: 1,
  };
  const elemFlatAdd: Record<DamageElementKey, number> = {
    physical: 0,
    magic: 0,
    fire: 0,
    lightning: 0,
    holy: 0,
  };
  let hitMult = 1;

  for (const mod of activeMods) {
    if (mod.arMultipliers) {
      for (const k of DAMAGE_ELEMENT_KEYS) {
        if (mod.arMultipliers[k]) elemArMult[k] *= mod.arMultipliers[k]!;
      }
    }
    if (mod.flatBonus) {
      for (const k of DAMAGE_ELEMENT_KEYS) {
        if (mod.flatBonus[k]) elemFlatAdd[k] += mod.flatBonus[k]!;
      }
    }
    if (
      mod.hitMultiplier &&
      (mod.appliesToCategory === 'all' || mod.appliesToCategory === preset.category)
    ) {
      hitMult *= mod.hitMultiplier;
    }
  }

  const buffedAr = {} as Record<DamageElementKey, number>;
  const damageByElement = {} as Record<DamageElementKey, number>;
  let totalBuffedAr = 0;
  let totalRawMv = 0;
  let totalDamage = 0;

  for (const k of DAMAGE_ELEMENT_KEYS) {
    const ar = (attack.elements[k].total + elemFlatAdd[k]) * elemArMult[k];
    buffedAr[k] = ar;
    totalBuffedAr += ar;

    const atkForHit = ar * (effectiveMv / 100);
    totalRawMv += atkForHit;

    const postDef = mitigateByDefense(atkForHit, target.defense[k]);
    const postAbs = postDef * (1 - target.absorption[k] / 100) * hitMult;
    damageByElement[k] = Math.max(0, postAbs);
    totalDamage += damageByElement[k];
  }

  return {
    buffedAr,
    totalBuffedAr,
    damageByElement,
    totalDamage: Math.floor(totalDamage),
    effectiveMotionValue: effectiveMv,
    defenseMitigationRatio: totalRawMv > 0 ? totalDamage / totalRawMv : 0,
  };
}

export interface AffinityComparisonRow {
  affinity: WeaponAffinityId;
  label: string;
  attack: WeaponAttackResult;
  hitDamage: number;
}

export function compareWeaponAffinities(params: {
  weapon: WeaponItem;
  attributes: Attributes;
  upgradeLevel: number;
  twoHanding: boolean;
  target: EnemyTargetProfile;
  motionPresetId: AttackActionKind;
  customMvPercent?: number;
  activeModifierIds: string[];
  tables: DamageCatalogTables;
}): AffinityComparisonRow[] {
  const available = getWeaponAvailableAffinities(params.weapon);
  const rows: AffinityComparisonRow[] = available.map((aff) => {
    const attack = calculateWeaponAttack(params.weapon, params.attributes, {
      affinity: aff,
      upgradeLevel: params.upgradeLevel,
      twoHanding: params.twoHanding,
      ...params.tables,
    });
    const hit = calculateHitDamage({
      attack,
      weapon: params.weapon,
      target: params.target,
      motionPresetId: params.motionPresetId,
      customMvPercent: params.customMvPercent,
      activeModifierIds: params.activeModifierIds,
    });
    return {
      affinity: aff,
      label: AFFINITY_LABEL_MAP[aff],
      attack,
      hitDamage: hit.totalDamage,
    };
  });

  return rows.sort((a, b) => b.hitDamage - a.hitDamage || b.attack.totalAr - a.attack.totalAr);
}

export interface RankedWeaponRow {
  weapon: WeaponItem;
  bestAffinity: WeaponAffinityId;
  bestAffinityLabel: string;
  attack: WeaponAttackResult;
  hitDamage: number;
}

/**
 * Ranks all weapons (or a chosen category) at max upgrade using their strongest affinity for the character's stats.
 */
export function rankWeaponsForBuild(params: {
  weapons: WeaponItem[];
  attributes: Attributes;
  category?: string;
  twoHanding: boolean;
  onlyMetRequirements?: boolean;
  target: EnemyTargetProfile;
  motionPresetId: AttackActionKind;
  customMvPercent?: number;
  activeModifierIds: string[];
  tables: DamageCatalogTables;
  limit?: number;
}): RankedWeaponRow[] {
  const {
    weapons,
    attributes,
    category = 'All',
    twoHanding,
    onlyMetRequirements = true,
    target,
    motionPresetId,
    customMvPercent,
    activeModifierIds,
    tables,
    limit = 20,
  } = params;

  const filtered =
    category === 'All' ? weapons : weapons.filter((w) => w.category === category);

  const ranked: RankedWeaponRow[] = [];
  for (const weapon of filtered) {
    const maxUpg = getWeaponMaxUpgrade(weapon);
    const available = getWeaponAvailableAffinities(weapon);
    let bestRow: RankedWeaponRow | null = null;

    for (const aff of available) {
      const attack = calculateWeaponAttack(weapon, attributes, {
        affinity: aff,
        upgradeLevel: maxUpg,
        twoHanding,
        ...tables,
      });
      if (onlyMetRequirements && !attack.requirementsMet) continue;

      const hit = calculateHitDamage({
        attack,
        weapon,
        target,
        motionPresetId,
        customMvPercent,
        activeModifierIds,
      });

      const score = attack.isCatalyst
        ? (attack.spellBuffRaw ?? 0)
        : hit.totalDamage;
      const bestScore = bestRow
        ? bestRow.attack.isCatalyst
          ? (bestRow.attack.spellBuffRaw ?? 0)
          : bestRow.hitDamage
        : -1;

      if (!bestRow || score > bestScore) {
        bestRow = {
          weapon,
          bestAffinity: aff,
          bestAffinityLabel: AFFINITY_LABEL_MAP[aff],
          attack,
          hitDamage: hit.totalDamage,
        };
      }
    }

    if (bestRow) ranked.push(bestRow);
  }

  return ranked
    .sort((a, b) => {
      if (a.attack.isCatalyst && b.attack.isCatalyst) {
        return (b.attack.spellBuffRaw ?? 0) - (a.attack.spellBuffRaw ?? 0);
      }
      return b.hitDamage - a.hitDamage || b.attack.totalAr - a.attack.totalAr;
    })
    .slice(0, limit);
}

export interface SpellCastPreviewResult {
  element: DamageElementKey;
  rawPower: number;
  mitigatedDamage: number;
}

/**
 * Estimates single-hit spell damage from catalyst Spell Buff, spell power multiplier (e.g. 2.55x for Comet), and target defense.
 */
export function calculateSpellCastDamage(params: {
  spellBuff: number;
  spellMultiplier: number;
  element: DamageElementKey;
  target: EnemyTargetProfile;
  activeModifierIds: string[];
  spellCategory: 'Sorcery' | 'Incantation';
  isCharged?: boolean;
  extraPassivesMultiplier?: number;
}): SpellCastPreviewResult {
  const {
    spellBuff,
    spellMultiplier,
    element,
    target,
    activeModifierIds,
    spellCategory,
    isCharged = false,
    extraPassivesMultiplier = 1,
  } = params;

  const activeMods = DAMAGE_MODIFIERS.filter((m) => activeModifierIds.includes(m.id));
  let mult = extraPassivesMultiplier;
  for (const mod of activeMods) {
    if (mod.arMultipliers?.[element]) {
      mult *= mod.arMultipliers[element]!;
    }
    if (mod.id === 'godfrey_icon' && isCharged) {
      mult *= 1.15;
    }
  }

  // Note: Graven / Canvas talisman checks if equipped/selected can also be passed via extraPassivesMultiplier
  void spellCategory;
  const rawPower = spellBuff * spellMultiplier * mult;
  const postDef = mitigateByDefense(rawPower, target.defense[element]);
  const mitigatedDamage = Math.floor(Math.max(0, postDef * (1 - target.absorption[element] / 100)));

  return {
    element,
    rawPower: Math.round(rawPower),
    mitigatedDamage,
  };
}

