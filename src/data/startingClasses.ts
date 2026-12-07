import { AttributeKey, Attributes, StartingClassDefinition, StartingClassId } from '../types/character';

export const CURRENT_SCHEMA_VERSION = 1;

export const ATTRIBUTE_KEYS: AttributeKey[] = [
  'vigor',
  'mind',
  'endurance',
  'strength',
  'dexterity',
  'intelligence',
  'faith',
  'arcane',
];

export const MIN_ATTRIBUTE_VALUE = 1;
export const MAX_ATTRIBUTE_VALUE = 99;
export const ELDEN_RING_STAT_LEVEL_OFFSET = 79;
export const MAX_CHARACTER_LEVEL = 713;

export interface AttributeMetadata {
  key: AttributeKey;
  label: string;
  shortLabel: string;
  governingSummary: string;
  softCaps: number[];
  description: string;
}

export const ATTRIBUTE_METADATA: Record<AttributeKey, AttributeMetadata> = {
  vigor: {
    key: 'vigor',
    label: 'Vigor',
    shortLabel: 'VIG',
    governingSummary: 'Max HP, Fire Resistance, Immunity',
    softCaps: [40, 60],
    description:
      'Governs maximum Health Points. Gains accelerate sharply up to 40, remain solid until 60, and taper off sharply afterward.',
  },
  mind: {
    key: 'mind',
    label: 'Mind',
    shortLabel: 'MND',
    governingSummary: 'Max FP, Focus',
    softCaps: [55, 60],
    description:
      'Governs Focus Points for skills and spells. A single Cerulean Tears +12 flask restores 220 FP (roughly 38 Mind).',
  },
  endurance: {
    key: 'endurance',
    label: 'Endurance',
    shortLabel: 'END',
    governingSummary: 'Stamina, Equip Load, Robustness',
    softCaps: [25, 50, 60],
    description:
      'Governs Stamina and maximum Equip Load. Equip Load continues scaling well through 60; Stamina hits major soft caps at 50.',
  },
  strength: {
    key: 'strength',
    label: 'Strength',
    shortLabel: 'STR',
    governingSummary: 'Heavy Weapon Scaling, Physical Defense',
    softCaps: [20, 55, 80],
    description:
      'Required for heavy armaments and greatshields. Two-handing a weapon multiplies effective Strength by 1.5x for requirements and scaling.',
  },
  dexterity: {
    key: 'dexterity',
    label: 'Dexterity',
    shortLabel: 'DEX',
    governingSummary: 'Dex Weapon Scaling, Cast Speed, Fall Damage',
    softCaps: [20, 55, 80],
    description:
      'Required for keen blades, bows, and spears. Also shortens spellcasting animation time and reduces fall damage.',
  },
  intelligence: {
    key: 'intelligence',
    label: 'Intelligence',
    shortLabel: 'INT',
    governingSummary: 'Glintstone Sorceries, Magic Scaling',
    softCaps: [20, 50, 80],
    description:
      'Required to cast Glintstone Sorceries and wield magic-infused armaments. Major scaling plateaus occur at 60 and 80.',
  },
  faith: {
    key: 'faith',
    label: 'Faith',
    shortLabel: 'FAI',
    governingSummary: 'Incantations, Fire & Sacred Scaling',
    softCaps: [20, 50, 80],
    description:
      'Required to cast Incantations and wield Sacred or Flame Art armaments. Most Sacred Seals peak between 60 and 80.',
  },
  arcane: {
    key: 'arcane',
    label: 'Arcane',
    shortLabel: 'ARC',
    governingSummary: 'Discovery, Status Buildup, Holy Defense',
    softCaps: [20, 45, 60, 80],
    description:
      'Governs Item Discovery and amplifies status buildup (Bleed, Poison, Madness, Sleep) on Arcane-scaling armaments and Dragon Communion seals.',
  },
};

export const STARTING_CLASSES: StartingClassDefinition[] = [
  {
    id: 'vagabond',
    name: 'Vagabond',
    archetype: 'Armored Knight',
    description:
      'A knight exiled from their homeland to wander. High Vigor, Strength, and Dexterity with minimal Arcane.',
    startingLevel: 9,
    baseAttributes: {
      vigor: 15,
      mind: 10,
      endurance: 11,
      strength: 14,
      dexterity: 13,
      intelligence: 9,
      faith: 9,
      arcane: 7,
    },
    startingEquipment: ['Longsword', 'Halberd', 'Heater Shield', 'Vagabond Knight Set'],
  },
  {
    id: 'warrior',
    name: 'Warrior',
    archetype: 'Dual-Blade Nomad',
    description:
      'A twinblade-fighting warrior from a nomadic tribe. Exceptional starting Dexterity and agile dual-wield readiness.',
    startingLevel: 8,
    baseAttributes: {
      vigor: 11,
      mind: 12,
      endurance: 11,
      strength: 10,
      dexterity: 16,
      intelligence: 10,
      faith: 8,
      arcane: 9,
    },
    startingEquipment: ['Scimitar (x2)', 'Riveted Wooden Shield', 'Blue Cloth Set'],
  },
  {
    id: 'hero',
    name: 'Hero',
    archetype: 'Badlands Chieftain',
    description:
      'A stalwart hero, at home with a battleaxe, descended from a badlands chieftain. Highest starting Strength.',
    startingLevel: 7,
    baseAttributes: {
      vigor: 14,
      mind: 9,
      endurance: 12,
      strength: 16,
      dexterity: 9,
      intelligence: 7,
      faith: 8,
      arcane: 11,
    },
    startingEquipment: ['Battle Axe', 'Large Leather Shield', 'Champion Set'],
  },
  {
    id: 'bandit',
    name: 'Bandit',
    archetype: 'Arcane Stalker',
    description:
      'A dangerous bandit who strikes for weak points. Starts at Level 5 with high Arcane and Buckler parrying.',
    startingLevel: 5,
    baseAttributes: {
      vigor: 10,
      mind: 11,
      endurance: 10,
      strength: 9,
      dexterity: 13,
      intelligence: 9,
      faith: 8,
      arcane: 14,
    },
    startingEquipment: ['Great Knife', 'Buckler', 'Shortbow', 'Bandit Set'],
  },
  {
    id: 'astrologer',
    name: 'Astrologer',
    archetype: 'Glintstone Scholar',
    description:
      'A scholar who reads fate in the stars. Heir to the school of glintstone sorcery with high Intelligence and Mind.',
    startingLevel: 6,
    baseAttributes: {
      vigor: 9,
      mind: 15,
      endurance: 9,
      strength: 8,
      dexterity: 12,
      intelligence: 16,
      faith: 7,
      arcane: 9,
    },
    startingEquipment: ['Astrologer\'s Staff', 'Short Sword', 'Scripture Wooden Shield', 'Astrologer Set'],
  },
  {
    id: 'prophet',
    name: 'Prophet',
    archetype: 'Exiled Seer',
    description:
      'A seer ostracized for inauspicious prophecies. Well-versed in healing and fire incantations with 16 Faith.',
    startingLevel: 7,
    baseAttributes: {
      vigor: 10,
      mind: 14,
      endurance: 8,
      strength: 11,
      dexterity: 10,
      intelligence: 7,
      faith: 16,
      arcane: 10,
    },
    startingEquipment: ['Short Spear', 'Finger Seal', 'Rickety Shield', 'Prophet Set'],
  },
  {
    id: 'samurai',
    name: 'Samurai',
    archetype: 'Land of Reeds Duelist',
    description:
      'A capable fighter from the distant Land of Reeds. Begins with Uchigatana bleed pressure and a Longbow.',
    startingLevel: 9,
    baseAttributes: {
      vigor: 12,
      mind: 11,
      endurance: 13,
      strength: 12,
      dexterity: 15,
      intelligence: 9,
      faith: 8,
      arcane: 8,
    },
    startingEquipment: ['Uchigatana', 'Longbow', 'Red Thorn Roundshield', 'Land of Reeds Set'],
  },
  {
    id: 'prisoner',
    name: 'Prisoner',
    archetype: 'Spellblade Convict',
    description:
      'A prisoner bound in an iron mask. Balanced between Dexterity and Intelligence for spellblade builds.',
    startingLevel: 9,
    baseAttributes: {
      vigor: 11,
      mind: 12,
      endurance: 11,
      strength: 11,
      dexterity: 14,
      intelligence: 14,
      faith: 6,
      arcane: 9,
    },
    startingEquipment: ['Estoc', 'Glintstone Staff', 'Rift Shield', 'Prisoner Set'],
  },
  {
    id: 'confessor',
    name: 'Confessor',
    archetype: 'Roundtable Inquisitor',
    description:
      'A church spy adept at covert operations. Versatile blend of melee fundamentals and 14 starting Faith.',
    startingLevel: 10,
    baseAttributes: {
      vigor: 10,
      mind: 13,
      endurance: 10,
      strength: 12,
      dexterity: 12,
      intelligence: 9,
      faith: 14,
      arcane: 9,
    },
    startingEquipment: ['Broadsword', 'Finger Seal', 'Blue Crest Heater Shield', 'Confessor Set'],
  },
  {
    id: 'wretch',
    name: 'Wretch',
    archetype: 'Blank Slate',
    description:
      'A poor, purposeless sod, naked as the day they were born. Starts at Level 1 with 10 in every attribute.',
    startingLevel: 1,
    baseAttributes: {
      vigor: 10,
      mind: 10,
      endurance: 10,
      strength: 10,
      dexterity: 10,
      intelligence: 10,
      faith: 10,
      arcane: 10,
    },
    startingEquipment: ['Club'],
  },
];

export const STARTING_CLASS_MAP: Record<StartingClassId, StartingClassDefinition> =
  STARTING_CLASSES.reduce(
    (acc, cls) => {
      acc[cls.id] = cls;
      return acc;
    },
    {} as Record<StartingClassId, StartingClassDefinition>
  );

export function getStartingClass(id: StartingClassId): StartingClassDefinition {
  return STARTING_CLASS_MAP[id];
}

export function sumAttributes(attrs: Attributes): number {
  return ATTRIBUTE_KEYS.reduce((total, key) => total + attrs[key], 0);
}

/**
 * Computes exact Elden Ring Rune Level from an attribute spread.
 * Every starting class satisfies sum(baseAttributes) === 79 + startingLevel.
 */
export function calculateLevelFromAttributes(attrs: Attributes): number {
  return sumAttributes(attrs) - ELDEN_RING_STAT_LEVEL_OFFSET;
}

/**
 * Exact community-verified Elden Ring rune cost to advance from level L to L + 1.
 */
export function calculateNextLevelRuneCost(currentLevel: number): number {
  if (currentLevel >= MAX_CHARACTER_LEVEL) return 0;
  const clampedLevel = Math.max(1, Math.floor(currentLevel));
  const x = Math.max(0, (clampedLevel + 81 - 92) * 0.02);
  return Math.floor((x + 0.1) * Math.pow(clampedLevel + 81, 2) + 1);
}

/**
 * Total runes required to level from `fromLevel` up to `toLevel`.
 */
export function calculateCumulativeRuneCost(fromLevel: number, toLevel: number): number {
  if (toLevel <= fromLevel) return 0;
  const start = Math.max(1, Math.floor(fromLevel));
  const end = Math.min(MAX_CHARACTER_LEVEL, Math.floor(toLevel));
  let total = 0;
  for (let lvl = start; lvl < end; lvl++) {
    total += calculateNextLevelRuneCost(lvl);
  }
  return total;
}

/**
 * Converts ERDB numeric scaling coefficient (e.g. 0.90) to in-game letter grade.
 */
export function getScalingGrade(value: number): 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | '-' {
  if (value <= 0) return '-';
  if (value >= 1.75) return 'S';
  if (value >= 1.4) return 'A';
  if (value >= 0.9) return 'B';
  if (value >= 0.6) return 'C';
  if (value >= 0.25) return 'D';
  return 'E';
}
