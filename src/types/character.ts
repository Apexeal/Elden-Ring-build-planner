export type AttributeKey =
  | 'vigor'
  | 'mind'
  | 'endurance'
  | 'strength'
  | 'dexterity'
  | 'intelligence'
  | 'faith'
  | 'arcane';

export type Attributes = Record<AttributeKey, number>;

export type StartingClassId =
  | 'vagabond'
  | 'warrior'
  | 'hero'
  | 'bandit'
  | 'astrologer'
  | 'prophet'
  | 'samurai'
  | 'prisoner'
  | 'confessor'
  | 'wretch';

export interface StartingClassDefinition {
  id: StartingClassId;
  name: string;
  archetype: string;
  description: string;
  startingLevel: number;
  baseAttributes: Attributes;
  startingEquipment: string[];
}

export interface ProgressionMilestone {
  id: string;
  label: string;
  level: number;
  attributes: Attributes;
  note: string;
  recordedAt: string;
  kind: 'recorded' | 'planned';
}

export interface ProgressionPlan {
  id: string;
  name: string;
  targetLevel: number;
  attributes: Attributes;
  notes: string;
  milestones: ProgressionMilestone[];
  updatedAt: string;
}

export interface EquipmentSlots {
  rightHand: [number | null, number | null, number | null];
  leftHand: [number | null, number | null, number | null];
  arrows: [number | null, number | null];
  bolts: [number | null, number | null];
  head: number | null;
  chest: number | null;
  arms: number | null;
  legs: number | null;
  talismans: [number | null, number | null, number | null, number | null];
  spells: Array<number | null>;
  quickItems: Array<number | null>;
}

export interface CharacterProfile {
  id: string;
  schemaVersion: number;
  name: string;
  startingClassId: StartingClassId;
  currentAttributes: Attributes;
  plannedAttributes: Attributes;
  targetLevel: number;
  equippedWeaponIds: number[];
  equippedSpellIds: number[];
  equipmentSlots: EquipmentSlots;
  progressionHistory: ProgressionMilestone[];
  savedPlans: ProgressionPlan[];
  activePlanId: string | null;
  notes: string;
  goals: string;
  tags: string[];
  acquiredItemKeys?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  autoSave: boolean;
  twoHandingStrengthBonus: boolean;
  defaultTargetLevel: number;
  erdbVersion: string;
}

export interface WorkspaceBackup {
  schemaVersion: number;
  exportedAt: string;
  activeCharacterId: string | null;
  settings: AppSettings;
  characters: CharacterProfile[];
}

export interface WeaponRequirements {
  strength: number;
  dexterity: number;
  intelligence: number;
  faith: number;
  arcane: number;
}

export interface WeaponScaling {
  strength: number;
  dexterity: number;
  intelligence: number;
  faith: number;
  arcane: number;
}

export interface WeaponDamage {
  physical: number;
  magic: number;
  fire: number;
  lightning: number;
  holy: number;
}

export interface WeaponGuard {
  physical: number;
  magic: number;
  fire: number;
  lightning: number;
  holy: number;
  guardBoost: number;
}

export interface WeaponItem {
  id: number;
  name: string;
  category: string;
  weight: number;
  requirements: WeaponRequirements;
  scaling: WeaponScaling;
  damage: WeaponDamage;
  guard?: WeaponGuard;
  critical?: number;
  attackAttributes?: string[];
  skillName?: string;
  skillFpCost?: number;
  upgradeMaterial: 'None' | 'Smithing Stone' | 'Somber Smithing Stone';
  allowAshOfWar: boolean;
  description: string;
  image?: string;
}

export type SpellCategory = 'Sorcery' | 'Incantation';

export interface SpellRequirements {
  intelligence: number;
  faith: number;
  arcane: number;
}

export interface SpellItem {
  id: number;
  name: string;
  category: SpellCategory;
  fpCost: number;
  fpExtra: number;
  spCost: number;
  slotsUsed: number;
  holdAction: 'None' | 'Charge' | 'Continuous';
  isWeaponBuff: boolean;
  isShieldBuff: boolean;
  isHorsebackCastable: boolean;
  requirements: SpellRequirements;
  summary: string;
  description: string;
  image?: string;
}

export type ArmorCategory = 'Head' | 'Body' | 'Arms' | 'Legs';

export interface ArmorAbsorptions {
  physical: number;
  strike: number;
  slash: number;
  pierce: number;
  magic: number;
  fire: number;
  lightning: number;
  holy: number;
}

export interface ArmorResistances {
  immunity: number;
  robustness: number;
  focus: number;
  vitality: number;
  poise: number;
}

export interface ArmorItem {
  id: number;
  name: string;
  category: ArmorCategory;
  weight: number;
  absorptions: ArmorAbsorptions;
  resistances: ArmorResistances;
  description: string;
  image?: string;
}

export interface TalismanItem {
  id: number;
  name: string;
  weight: number;
  conflictGroup: number;
  summary: string;
  description: string;
  image?: string;
}

export type AmmoCategory = 'Arrow' | 'Greatarrow' | 'Bolt' | 'Greatbolt';

export interface AmmoItem {
  id: number;
  name: string;
  category: AmmoCategory;
  damage: WeaponDamage;
  attackAttributes: string[];
  description: string;
  image?: string;
}

export interface QuickItem {
  id: number;
  name: string;
  category: string;
  fpCost: number;
  isConsumed: boolean;
  summary: string;
  description: string;
  image?: string;
}

export interface CalcCorrectGraphRow {
  id: number;
  name: string;
  stageMaxVal: [number, number, number, number, number];
  stageMaxGrowVal: [number, number, number, number, number];
  adjPtMaxGrowVal: [number, number, number, number, number];
}

export type MapMaster = 'M00' | 'M01';

export type LocationSourceKind =
  | 'treasure'
  | 'boss'
  | 'enemy'
  | 'shop'
  | 'quest'
  | 'remembrance'
  | 'event'
  | string;

export interface ItemLocationEntry {
  master: MapMaster;
  px: number;
  py: number;
  source: LocationSourceKind;
  note: string;
  area: string;
  grace?: string;
}

export interface MapRegionLabel {
  name: string;
  master: MapMaster;
  px: number;
  py: number;
}

export interface MapGracePin {
  name: string;
  area: string;
  master: MapMaster;
  px: number;
  py: number;
}

export interface ErItemLocationsData {
  version: string;
  mapSize: number;
  regions: MapRegionLabel[];
  graces: MapGracePin[];
  items: Record<string, ItemLocationEntry[]>;
}

export type MenuTab = 'status' | 'equipment' | 'map' | 'levelup' | 'overview' | 'builds';

export type AppSection =
  | 'status'
  | 'equipment'
  | 'map'
  | 'levelup'
  | 'overview'
  | 'builds'
  // Keep legacy aliases optional if needed by subviews
  | 'profiles'
  | 'create'
  | 'attributes'
  | 'progression'
  | 'weapons'
  | 'spells'
  | 'notes'
  | 'settings';
