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

export type WeaponAffinityId =
  | 'standard'
  | 'heavy'
  | 'keen'
  | 'quality'
  | 'fire'
  | 'flameArt'
  | 'lightning'
  | 'sacred'
  | 'magic'
  | 'cold'
  | 'poison'
  | 'blood'
  | 'occult';

export interface WeaponUpgradeConfig {
  affinity: WeaponAffinityId;
  upgradeLevel: number;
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
  weaponConfigs?: Record<string, WeaponUpgradeConfig>;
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

export interface WeaponCorrectTypes {
  physical: number;
  magic: number;
  fire: number;
  lightning: number;
  holy: number;
  poison: number;
  blood: number;
  sleep: number;
  madness: number;
}

export interface StatusBuildupValues {
  poison?: number;
  scarletRot?: number;
  blood?: number;
  frost?: number;
  sleep?: number;
  madness?: number;
}

export interface WeaponAffinityVariant {
  id: number;
  affinity: WeaponAffinityId;
  reinforceTypeId: number;
  attackElementCorrectId: number;
  damage: WeaponDamage;
  scaling: WeaponScaling;
  correctTypes: WeaponCorrectTypes;
  spEffectIds?: [number, number, number];
}

export interface ReinforceLevelRow {
  physicsAtkRate: number;
  magicAtkRate: number;
  fireAtkRate: number;
  thunderAtkRate: number;
  darkAtkRate: number;
  correctStrengthRate: number;
  correctAgilityRate: number;
  correctMagicRate: number;
  correctFaithRate: number;
  correctLuckRate: number;
  spEffectId1: number;
  spEffectId2: number;
  spEffectId3: number;
}

export interface AttackElementCorrectRow {
  id: number;
  // Order: [physical, magic, fire, lightning, holy]
  isStrength: [boolean, boolean, boolean, boolean, boolean];
  isDexterity: [boolean, boolean, boolean, boolean, boolean];
  isIntelligence: [boolean, boolean, boolean, boolean, boolean];
  isFaith: [boolean, boolean, boolean, boolean, boolean];
  isArcane: [boolean, boolean, boolean, boolean, boolean];
  overwriteStrength?: [number, number, number, number, number];
  overwriteDexterity?: [number, number, number, number, number];
  overwriteIntelligence?: [number, number, number, number, number];
  overwriteFaith?: [number, number, number, number, number];
  overwriteArcane?: [number, number, number, number, number];
  influenceStrength?: [number, number, number, number, number];
  influenceDexterity?: [number, number, number, number, number];
  influenceIntelligence?: [number, number, number, number, number];
  influenceFaith?: [number, number, number, number, number];
  influenceArcane?: [number, number, number, number, number];
}

export interface WeaponItem {
  id: number;
  name: string;
  category: string;
  wepType?: number;
  isDualBlade?: boolean;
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
  reinforceTypeId?: number;
  attackElementCorrectId?: number;
  correctTypes?: WeaponCorrectTypes;
  spEffectIds?: [number, number, number];
  affinities?: WeaponAffinityVariant[];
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

export type BossCategory =
  | 'Shardbearer'
  | 'Demigod'
  | 'Legend'
  | 'Final Boss'
  | 'Great Enemy'
  | 'Field Boss'
  | 'Dungeon Boss';

export type BossEquipmentKind = 'weapon' | 'armor' | 'talisman' | 'spell' | 'ammo' | 'tool';

export type BossEquipmentRelation =
  | 'direct_drop'
  | 'remembrance_weapon'
  | 'remembrance_spell'
  | 'remembrance_talisman'
  | 'remembrance_tool'
  | 'boss_shop_unlock'
  | 'arena_pickup'
  | 'quest_reward';

export interface BossEquipmentRef {
  itemKey: string;
  kind: BossEquipmentKind;
  id: number;
  relation: BossEquipmentRelation;
  acquisitionNote?: string;
}

export interface BossMapCoordinates {
  master: MapMaster;
  px: number;
  py: number;
}

export interface BossWorldCoords {
  mapId: string;
  x: number;
  y: number;
  z: number;
}

export interface BossStatusResistances {
  poison: number | 'Immune' | null;
  scarletRot: number | 'Immune' | null;
  blood: number | 'Immune' | null;
  frost: number | 'Immune' | null;
  sleep: number | 'Immune' | null;
  madness: number | 'Immune' | null;
  deathBlight: number | 'Immune' | null;
}

export interface BossEncounterLocation {
  id: string;
  label: string;
  region: string;
  subLocation: string;
  nearestGrace?: string;
  isPrimary: boolean;
  notes?: string;
  coordinates?: BossMapCoordinates | null;
  worldCoords?: BossWorldCoords | null;
}

export interface BossPhaseHealth {
  phase: string;
  hp: number | null;
}

export interface BossHealthInfo {
  total: number | null;
  ngCycle: 'NG';
  note?: string;
  phases?: BossPhaseHealth[];
}

export interface BossDamageNegations {
  standard: number | null;
  slash: number | null;
  strike: number | null;
  pierce: number | null;
  magic: number | null;
  fire: number | null;
  lightning: number | null;
  holy: number | null;
}

export interface BossRewards {
  runes: number | null;
  remembrance?: string | null;
  greatRune?: string | null;
  otherDrops: string[];
}

export interface BossDataVerification {
  statsSource: 'verified_repo' | 'partial' | 'unknown';
  notes?: string;
}

export interface BossRecord {
  id: string;
  name: string;
  title?: string;
  image?: string | null;
  description: string;
  category: BossCategory;
  region: string;
  subLocation: string;
  isDlc?: boolean;
  defeatFlagId?: number;
  mapId?: string;
  optional: boolean;
  requirementNote?: string;
  prerequisites: string[];
  encounters: BossEncounterLocation[];
  health: BossHealthInfo;
  defense: number | null;
  negations: BossDamageNegations | null;
  poise?: number | null;
  statusResistances?: BossStatusResistances | null;
  damageDealt?: string[];
  resistances: string[];
  resistancesUnknown?: boolean;
  immunities: string[];
  immunitiesUnknown?: boolean;
  weaknesses: string[];
  weaknessesUnknown?: boolean;
  damageCalcPresetId?: string;
  rewards: BossRewards;
  associatedEquipment: BossEquipmentRef[];
  associatedSpells: BossEquipmentRef[];
  combatNotes: string[];
  dataVerification: BossDataVerification;
}

export interface BossDatabaseData {
  version: string;
  schemaVersion: number;
  updatedAt: string;
  bosses: BossRecord[];
}

export type MaterialCategory =
  | 'miner_bell_bearing'
  | 'glovewort_bell_bearing'
  | 'smithing_stone'
  | 'somber_stone'
  | 'other_bell_bearing';

export type MaterialSourceKind = 'map' | 'enemy' | 'event' | 'boss';

export interface MaterialLocation {
  mapId: string;
  region: string;
  subLocation: string;
  isDlc: boolean;
  source: MaterialSourceKind;
  quantity: number;
  chance: number;
  enemyName?: string;
  note?: string;
  coords3d: { x: number; y: number; z: number } | null;
}

export interface MaterialRecord {
  id: number;
  name: string;
  category: MaterialCategory;
  tier: number | null;
  isDlc: boolean;
  summary: string;
  description: string;
  locations: MaterialLocation[];
}

export interface MaterialsDatabaseData {
  version: string;
  updatedAt: string;
  items: MaterialRecord[];
}

export interface QuestlineStep {
  title: string;
  desc: string;
  near?: string;
  anchor?: string;
  reward?: string;
  warn?: string;
}

export interface QuestlineRecord {
  id: string;
  name: string;
  overview: string;
  prereq: string;
  isDlc: boolean;
  steps: QuestlineStep[];
}

export interface QuestlineDatabaseData {
  version: string;
  updatedAt: string;
  questlines: QuestlineRecord[];
}

export type MenuTab =
  | 'status'
  | 'equipment'
  | 'bosses'
  | 'materials'
  | 'damage'
  | 'map'
  | 'levelup'
  | 'overview'
  | 'builds';

export type AppSection =
  | 'status'
  | 'equipment'
  | 'bosses'
  | 'damage'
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

