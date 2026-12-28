import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STARTING_CLASSES,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  calculateNextLevelRuneCost,
  getStartingClass,
} from '../src/data/startingClasses';
import {
  buildProgressionPlanFromCurrent,
  canAdjustAttribute,
  cloneCharacterProfile,
  createEmptyEquipmentSlots,
  createNewCharacter,
  getAvailableAttributePoints,
  getSpellRequirementStatus,
  getWeaponRequirementStatus,
  normalizeEquipmentSlots,
  syncEquippedIdsFromSlots,
  validateCharacterProfile,
  validatePlannedAttributes,
} from '../src/utils/validation';
import { calculateDerivedStats } from '../src/utils/derivedStats';
import {
  BACKUP_SNAPSHOT_KEY,
  WORKSPACE_STORAGE_KEY,
  createEmptyWorkspace,
  createMemoryStorage,
  exportCharacterToJson,
  exportWorkspaceToJson,
  loadWorkspace,
  parseAndValidateImportJson,
  restoreBackupSnapshot,
  saveBackupSnapshot,
  saveWorkspace,
} from '../src/utils/persistence';
import { ArmorItem, SpellItem, WeaponItem } from '../src/types/character';
import {
  matchesArmorFilters,
  matchesSpellFilters,
  matchesWeaponFilters,
} from '../src/utils/itemFilters';

test('Starting classes satisfy Elden Ring exact stat-to-level invariant (sum === 79 + level)', () => {
  assert.equal(STARTING_CLASSES.length, 10);
  for (const cls of STARTING_CLASSES) {
    const computedLevel = calculateLevelFromAttributes(cls.baseAttributes);
    assert.equal(
      computedLevel,
      cls.startingLevel,
      `${cls.name} computed level ${computedLevel} should match ${cls.startingLevel}`
    );
  }
});

test('Character creation initializes accurate starting stats and initial milestone', () => {
  const char = createNewCharacter({
    name: 'Vyke of the Roundtable',
    startingClassId: 'vagabond',
    goals: 'Reach Leyndell at RL 90',
    tags: ['Faith', 'Spear'],
    targetLevel: 125,
  });

  const vagabond = getStartingClass('vagabond');
  assert.equal(char.name, 'Vyke of the Roundtable');
  assert.equal(calculateLevelFromAttributes(char.currentAttributes), vagabond.startingLevel);
  assert.deepEqual(char.currentAttributes, vagabond.baseAttributes);
  assert.deepEqual(char.plannedAttributes, vagabond.baseAttributes);
  assert.equal(char.targetLevel, 125);
  assert.equal(char.progressionHistory.length, 1);
  assert.equal(char.progressionHistory[0].level, 9);
  assert.deepEqual(char.tags, ['Faith', 'Spear']);

  const validation = validateCharacterProfile(char);
  assert.equal(validation.valid, true);
});

test('Attribute changes enforce starting class floor, 99 cap, planned >= current, and available points', () => {
  const char = createNewCharacter({
    name: 'Sellen Apprentice',
    startingClassId: 'astrologer',
    targetLevel: 10,
  });

  // Astrologer starts at level 6 with 9 Vigor and 16 Intelligence
  const belowBase = canAdjustAttribute(
    char.startingClassId,
    char.currentAttributes,
    char.plannedAttributes,
    'current',
    'vigor',
    -1
  );
  assert.equal(belowBase.allowed, false);

  // Level up current Intelligence +2 (level 6 -> 8)
  const validCurrent = canAdjustAttribute(
    char.startingClassId,
    char.currentAttributes,
    char.plannedAttributes,
    'current',
    'intelligence',
    2
  );
  assert.equal(validCurrent.allowed, true);
  assert.equal(validCurrent.nextValue, 18);

  const updatedCurrent = { ...char.currentAttributes, intelligence: 18 };
  const invalidPlanned = validatePlannedAttributes(
    char.startingClassId,
    updatedCurrent,
    { ...updatedCurrent, intelligence: 17 },
    10
  );
  assert.equal(invalidPlanned.valid, false);

  // Check available attribute points for targetLevel 10 when planned is level 8
  assert.equal(getAvailableAttributePoints(updatedCurrent, 10), 2);

  // Check 99 cap
  const nearCap = { ...updatedCurrent, intelligence: 99 };
  const overCap = canAdjustAttribute(
    char.startingClassId,
    updatedCurrent,
    nearCap,
    'planned',
    'intelligence',
    1
  );
  assert.equal(overCap.allowed, false);
});

test('Rune cost calculation matches Elden Ring progression math', () => {
  assert.equal(calculateNextLevelRuneCost(1), 673);
  assert.equal(calculateNextLevelRuneCost(9), 811);
  assert.equal(calculateCumulativeRuneCost(10, 10), 0);
  assert.ok(calculateCumulativeRuneCost(9, 50) > 0);
});

test('Progression plans and weapon requirements work accurately', () => {
  const char = createNewCharacter({
    name: 'Moonveil Duelist',
    startingClassId: 'samurai',
    targetLevel: 150,
  });

  char.plannedAttributes = {
    ...char.currentAttributes,
    vigor: 50,
    dexterity: 55,
    intelligence: 50,
  };

  const plan = buildProgressionPlanFromCurrent(char, 'RL 150 Moonveil', 'Endgame PvE setup');
  assert.equal(plan.name, 'RL 150 Moonveil');
  assert.equal(plan.attributes.intelligence, 50);

  const cloned = cloneCharacterProfile(char, 'Moonveil Variant');
  assert.notEqual(cloned.id, char.id);
  assert.equal(cloned.name, 'Moonveil Variant');

  const moonveil: WeaponItem = {
    id: 9050000,
    name: 'Moonveil',
    category: 'Katana',
    weight: 6.5,
    requirements: { strength: 12, dexterity: 18, intelligence: 23, faith: 0, arcane: 0 },
    scaling: { strength: 0.25, dexterity: 0.9, intelligence: 1.0, faith: 0, arcane: 0 },
    damage: { physical: 73, magic: 87, fire: 0, lightning: 0, holy: 0 },
    upgradeMaterial: 'Somber Smithing Stone',
    allowAshOfWar: false,
    description: 'Katana forged of glintstone.',
  };

  const unmet = getWeaponRequirementStatus(moonveil, char.currentAttributes, false);
  assert.equal(unmet.met, false);
  assert.equal(unmet.missing.length, 2); // Dex 15 vs 18, Int 9 vs 23

  const met = getWeaponRequirementStatus(moonveil, char.plannedAttributes, false);
  assert.equal(met.met, true);

  // Two-handing 1.5x Strength check
  const heavyWeapon: WeaponItem = {
    ...moonveil,
    id: 4000000,
    name: 'Greatsword',
    requirements: { strength: 31, dexterity: 12, intelligence: 0, faith: 0, arcane: 0 },
  };
  const str21 = { ...char.currentAttributes, strength: 21 }; // 21 * 1.5 = 31.5 -> 31
  assert.equal(getWeaponRequirementStatus(heavyWeapon, str21, false).met, false);
  assert.equal(getWeaponRequirementStatus(heavyWeapon, str21, true).met, true);
});

test('Persistence layer handles save, load, backup snapshot, export/import, and corrupted data errors', () => {
  const storage = createMemoryStorage();
  const workspace = createEmptyWorkspace();
  const hero = createNewCharacter({ name: 'Godfrey Kin', startingClassId: 'hero' });
  workspace.characters = [hero];
  workspace.activeCharacterId = hero.id;

  const saveRes = saveWorkspace(workspace, storage);
  assert.equal(saveRes.ok, true);

  const loaded = loadWorkspace(storage);
  assert.equal(loaded.error, null);
  assert.equal(loaded.workspace.characters.length, 1);
  assert.equal(loaded.workspace.characters[0].name, 'Godfrey Kin');

  // Backup snapshot & restore
  const snapRes = saveBackupSnapshot(workspace, storage);
  assert.equal(snapRes.ok, true);
  assert.ok(storage.getItem(BACKUP_SNAPSHOT_KEY));

  // Corrupt live workspace storage and verify clear error message
  storage.setItem(WORKSPACE_STORAGE_KEY, '{not valid json');
  const corruptedLoad = loadWorkspace(storage);
  assert.ok(corruptedLoad.error?.includes('corrupted'));

  const restored = restoreBackupSnapshot(storage);
  assert.equal(restored.error, null);
  assert.equal(restored.workspace?.characters[0].name, 'Godfrey Kin');

  // JSON Export & Import (both workspace and single character)
  const exportedWorkspace = exportWorkspaceToJson(workspace);
  const importedWorkspace = parseAndValidateImportJson(exportedWorkspace);
  assert.equal(importedWorkspace.ok, true);
  assert.equal(importedWorkspace.kind, 'workspace');
  assert.equal(importedWorkspace.importedCharacters?.length, 1);

  const exportedChar = exportCharacterToJson(hero);
  const importedChar = parseAndValidateImportJson(exportedChar);
  assert.equal(importedChar.ok, true);
  assert.equal(importedChar.kind, 'character');

  // Reject invalid character stats on import
  const badImport = parseAndValidateImportJson(
    JSON.stringify({
      ...hero,
      currentAttributes: { ...hero.currentAttributes, strength: 1 }, // Hero min Str is 16
    })
  );
  assert.equal(badImport.ok, false);
  assert.ok(badImport.error?.includes('Hero'));
});

test('Spell requirement checking and equippedSpellIds persistence work accurately', () => {
  const astrologer = createNewCharacter({
    name: 'Lusat Disciple',
    startingClassId: 'astrologer',
  });

  const cometAzur: SpellItem = {
    id: 4000,
    name: 'Comet Azur',
    category: 'Sorcery',
    fpCost: 40,
    fpExtra: 0,
    spCost: 30,
    slotsUsed: 3,
    holdAction: 'Continuous',
    isWeaponBuff: false,
    isShieldBuff: false,
    isHorsebackCastable: false,
    requirements: { intelligence: 60, faith: 0, arcane: 0 },
    summary: 'Fires a tremendous comet in a torrent of starry magic.',
    description: '',
  };

  const dragonice: SpellItem = {
    id: 7060,
    name: 'Dragonice',
    category: 'Incantation',
    fpCost: 28,
    fpExtra: 0,
    spCost: 25,
    slotsUsed: 1,
    holdAction: 'Continuous',
    isWeaponBuff: false,
    isShieldBuff: false,
    isHorsebackCastable: true,
    requirements: { intelligence: 0, faith: 15, arcane: 12 },
    summary: 'Channels dragon breath to spew icy mist.',
    description: '',
  };

  const unmetSorcery = getSpellRequirementStatus(cometAzur, astrologer.currentAttributes);
  assert.equal(unmetSorcery.met, false);
  assert.equal(unmetSorcery.missing[0].label, 'INT');
  assert.equal(unmetSorcery.missing[0].deficit, 44); // 60 - 16

  const unmetIncant = getSpellRequirementStatus(dragonice, astrologer.currentAttributes);
  assert.equal(unmetIncant.met, false);
  assert.equal(unmetIncant.missing.length, 2); // FAI 7 vs 15, ARC 9 vs 12

  const highCaster = {
    ...astrologer.currentAttributes,
    intelligence: 60,
    faith: 15,
    arcane: 12,
  };
  assert.equal(getSpellRequirementStatus(cometAzur, highCaster).met, true);
  assert.equal(getSpellRequirementStatus(dragonice, highCaster).met, true);

  astrologer.equippedSpellIds = [cometAzur.id, dragonice.id];
  const parsed = parseAndValidateImportJson(exportCharacterToJson(astrologer));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.importedCharacters?.[0].equippedSpellIds, [4000, 7060]);
});

test('Derived stats match Elden Ring Vagabond baseline and multiplicative armor negation', () => {
  const vagabond = getStartingClass('vagabond');
  const slots = createEmptyEquipmentSlots();
  const helm: ArmorItem = {
    id: 1001,
    name: 'Vagabond Knight Helm',
    category: 'Head',
    weight: 4.4,
    absorptions: {
      physical: 4.8,
      strike: 4.2,
      slash: 5.0,
      pierce: 4.8,
      magic: 3.4,
      fire: 3.8,
      lightning: 2.8,
      holy: 3.4,
    },
    resistances: { immunity: 18, robustness: 28, focus: 12, vitality: 12, poise: 8 },
    description: '',
  };
  const chest: ArmorItem = {
    id: 1002,
    name: 'Vagabond Knight Armor',
    category: 'Body',
    weight: 10.6,
    absorptions: {
      physical: 12.9,
      strike: 11.4,
      slash: 13.5,
      pierce: 12.9,
      magic: 8.6,
      fire: 10.1,
      lightning: 7.4,
      holy: 8.6,
    },
    resistances: { immunity: 38, robustness: 60, focus: 26, vitality: 26, poise: 22 },
    description: '',
  };
  slots.head = helm.id;
  slots.chest = chest.id;

  const derived = calculateDerivedStats({
    attributes: vagabond.baseAttributes,
    slots,
    armorById: new Map([
      [helm.id, helm],
      [chest.id, chest],
    ]),
  });

  // Vagabond: Vigor 15 -> 522 HP, Endurance 11 -> 49.8 Equip Load, Arcane 7 -> 107.0 Discovery
  assert.equal(derived.hp, 522);
  assert.equal(derived.equipLoadMax, 49.8);
  assert.equal(derived.discovery, 107);
  assert.equal(derived.equipLoadCurrent, 15);
  assert.equal(derived.equipLoadTier, 'Med. Load'); // 15 / 49.8 = 0.301 >= 0.3
  assert.equal(derived.poise, 30);
  // Multiplicative physical negation: 1 - (1 - 0.048) * (1 - 0.129) = 17.0808% -> 17.1
  assert.equal(derived.negation.physical, 17.1);
});

test('Equipment slot normalization and ID sync keep legacy arrays consistent', () => {
  const normalized = normalizeEquipmentSlots(undefined, [101, 102, 103, 201], [5001, 5002]);
  assert.deepEqual(normalized.rightHand, [101, 102, 103]);
  assert.deepEqual(normalized.leftHand, [201, null, null]);
  assert.equal(normalized.spells[0], 5001);
  assert.equal(normalized.spells[1], 5002);
  assert.equal(normalized.spells.length, 10);

  const synced = syncEquippedIdsFromSlots(normalized);
  assert.deepEqual(synced.equippedWeaponIds, [101, 102, 103, 201]);
  assert.deepEqual(synced.equippedSpellIds, [5001, 5002]);
});

test('Item requirement, scaling, damage, and armor filters work accurately', () => {
  const moonveil: WeaponItem = {
    id: 901,
    name: 'Moonveil',
    category: 'Katana',
    weight: 6.5,
    requirements: { strength: 12, dexterity: 18, intelligence: 23, faith: 0, arcane: 0 },
    scaling: { strength: 0.25, dexterity: 0.72, intelligence: 0.95, faith: 0, arcane: 0 },
    damage: { physical: 73, magic: 87, fire: 0, lightning: 0, holy: 0 },
    upgradeMaterial: 'Somber Smithing Stone',
    allowAshOfWar: false,
    description: '',
  };
  const carianSword: WeaponItem = {
    id: 902,
    name: "Carian Knight's Sword",
    category: 'Straight Sword',
    weight: 4.0,
    requirements: { strength: 10, dexterity: 10, intelligence: 18, faith: 0, arcane: 0 },
    scaling: { strength: 0.45, dexterity: 0.45, intelligence: 0.65, faith: 0, arcane: 0 },
    damage: { physical: 88, magic: 88, fire: 0, lightning: 0, holy: 0 },
    upgradeMaterial: 'Somber Smithing Stone',
    allowAshOfWar: false,
    description: '',
  };
  const broadsword: WeaponItem = {
    id: 903,
    name: 'Broadsword',
    category: 'Straight Sword',
    weight: 4.0,
    requirements: { strength: 10, dexterity: 10, intelligence: 0, faith: 0, arcane: 0 },
    scaling: { strength: 0.52, dexterity: 0.36, intelligence: 0, faith: 0, arcane: 0 },
    damage: { physical: 117, magic: 0, fire: 0, lightning: 0, holy: 0 },
    upgradeMaterial: 'Smithing Stone',
    allowAshOfWar: true,
    description: '',
  };

  // INT <= 20 filter allows Carian Sword (18) and Broadsword (0), excludes Moonveil (23)
  const intLe20 = [moonveil, carianSword, broadsword].filter((w) =>
    matchesWeaponFilters(w, {
      statBounds: { intelligence: { max: 20 } },
      damageElement: 'all',
      scalingStat: 'all',
      minScalingGrade: 'any',
      upgradeFilter: 'all',
    })
  );
  assert.deepEqual(
    intLe20.map((w) => w.name),
    ["Carian Knight's Sword", 'Broadsword']
  );

  // Exclude 0-req with INT <= 20 leaves only Carian Knight's Sword
  const int1To20 = [moonveil, carianSword, broadsword].filter((w) =>
    matchesWeaponFilters(w, {
      statBounds: { intelligence: { max: 20 } },
      requireNonZeroOnBounded: true,
      damageElement: 'all',
      scalingStat: 'all',
      minScalingGrade: 'any',
      upgradeFilter: 'all',
    })
  );
  assert.deepEqual(
    int1To20.map((w) => w.name),
    ["Carian Knight's Sword"]
  );

  // Scaling filter: INT B+ matches Moonveil (0.95 -> B), excludes Carian (0.65 -> C)
  assert.equal(
    matchesWeaponFilters(moonveil, {
      statBounds: {},
      damageElement: 'magic',
      scalingStat: 'intelligence',
      minScalingGrade: 'B',
      upgradeFilter: 'somber',
      maxWeight: 7,
    }),
    true
  );
  assert.equal(
    matchesWeaponFilters(carianSword, {
      statBounds: {},
      damageElement: 'magic',
      scalingStat: 'intelligence',
      minScalingGrade: 'B',
      upgradeFilter: 'somber',
    }),
    false
  );

  const scholarArmament: SpellItem = {
    id: 950,
    name: 'Scholar Armament',
    category: 'Sorcery',
    fpCost: 20,
    fpExtra: 0,
    spCost: 22,
    slotsUsed: 1,
    holdAction: 'None',
    isWeaponBuff: true,
    isShieldBuff: false,
    isHorsebackCastable: true,
    requirements: { intelligence: 12, faith: 0, arcane: 0 },
    summary: '',
    description: '',
  };
  assert.equal(
    matchesSpellFilters(scholarArmament, {
      statBounds: { intelligence: { max: 20 } },
      requireNonZeroOnBounded: true,
      maxFpCost: 20,
      slotsFilter: '1',
      propertyFilter: 'weaponBuff',
    }),
    true
  );

  const bullGoatHelm: ArmorItem = {
    id: 980,
    name: 'Bull-Goat Helm',
    category: 'Head',
    weight: 11.3,
    absorptions: {
      physical: 7.5,
      strike: 6.8,
      slash: 7.5,
      pierce: 7.2,
      magic: 5.0,
      fire: 5.2,
      lightning: 4.8,
      holy: 5.0,
    },
    resistances: { immunity: 30, robustness: 40, focus: 20, vitality: 20, poise: 15 },
    description: '',
  };
  assert.equal(
    matchesArmorFilters(bullGoatHelm, { maxWeight: 12, minPoise: 15, minPhysicalNegation: 7 }),
    true
  );
  assert.equal(
    matchesArmorFilters(bullGoatHelm, { maxWeight: 10, minPoise: 15 }),
    false
  );
});

import fs from 'node:fs';
import path from 'node:path';
import {
  ENEMY_TARGET_PRESETS,
  calculateHitDamage,
  calculateWeaponAttack,
  compareWeaponAffinities,
  mitigateByDefense,
  rankWeaponsForBuild,
} from '../src/utils/damageCalculator';
import { ErdbCatalogResponse } from '../src/services/erdbClient';

test('Damage calculator matches Regulation 1.10.0 AR, Spell Buff, Status Buildup, and 5-tier defense curve', () => {
  const catalogPath = path.resolve(process.cwd(), 'public/data/erdb-catalog-1.10.0.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')) as ErdbCatalogResponse;
  const tables = {
    calcGraphs: catalog.calcGraphs,
    reinforceParams: catalog.reinforceParams,
    attackElementCorrect: catalog.attackElementCorrect,
    statusEffects: catalog.statusEffects,
  };
  const byName = new Map(catalog.weapons.map((w) => [w.name, w]));

  const baseAttrs = {
    vigor: 40,
    mind: 20,
    endurance: 25,
    strength: 10,
    dexterity: 10,
    intelligence: 10,
    faith: 10,
    arcane: 10,
  };

  // Moonveil +10 at 12 STR / 18 DEX / 50 INT -> 224 Phys + 397 Mag = 622 total AR
  const moonveil = byName.get('Moonveil')!;
  const moonveilRes = calculateWeaponAttack(
    moonveil,
    { ...baseAttrs, strength: 12, dexterity: 18, intelligence: 50 },
    { upgradeLevel: 10, ...tables }
  );
  assert.equal(moonveilRes.requirementsMet, true);
  assert.equal(Math.floor(moonveilRes.elements.physical.total), 224);
  assert.equal(Math.floor(moonveilRes.elements.magic.total), 397);
  assert.equal(moonveilRes.displayAr, 622);

  // Unmet requirements apply -40% base penalty and 0 scaling
  const moonveilUnmet = calculateWeaponAttack(
    moonveil,
    { ...baseAttrs, strength: 10, dexterity: 10, intelligence: 10 },
    { upgradeLevel: 10, ...tables }
  );
  assert.equal(moonveilUnmet.requirementsMet, false);
  assert.equal(moonveilUnmet.scalingTotal, 0);
  assert.ok(moonveilUnmet.displayAr < 300);

  // Longsword [Heavy] +25 2H at 54 STR -> 546 AR
  const longsword = byName.get('Longsword')!;
  const heavyLongsword = calculateWeaponAttack(
    longsword,
    { ...baseAttrs, strength: 54, dexterity: 10 },
    { affinity: 'heavy', upgradeLevel: 25, twoHanding: true, ...tables }
  );
  assert.equal(heavyLongsword.twoHandingApplied, true);
  assert.equal(heavyLongsword.effectiveStrength, 81);
  assert.equal(heavyLongsword.displayAr, 546);

  // Paired weapon (Starscourge Greatsword) does not gain 1.5x 2H strength bonus
  const starscourge = byName.get('Starscourge Greatsword')!;
  const starRes = calculateWeaponAttack(
    starscourge,
    { ...baseAttrs, strength: 54, dexterity: 12, intelligence: 15 },
    { upgradeLevel: 10, twoHanding: true, ...tables }
  );
  assert.equal(starRes.twoHandingApplied, false);
  assert.equal(starRes.effectiveStrength, 54);

  // Uchigatana [Occult] +25 @ 80 ARC -> 584 AR, 88 Bleed
  const uchi = byName.get('Uchigatana')!;
  const occultUchi = calculateWeaponAttack(
    uchi,
    { ...baseAttrs, strength: 11, dexterity: 15, arcane: 80 },
    { affinity: 'occult', upgradeLevel: 25, ...tables }
  );
  assert.equal(occultUchi.displayAr, 584);
  assert.equal(occultUchi.statusBuildup.blood, 88);

  // Uchigatana [Blood] +25 @ 45 ARC -> 361 AR, 108 Bleed
  const bloodUchi = calculateWeaponAttack(
    uchi,
    { ...baseAttrs, strength: 11, dexterity: 15, arcane: 45 },
    { affinity: 'blood', upgradeLevel: 25, ...tables }
  );
  assert.equal(bloodUchi.displayAr, 361);
  assert.equal(bloodUchi.statusBuildup.blood, 108);

  // Catalysts Spell Buff
  const carian = byName.get('Carian Regal Scepter')!;
  const carianRes = calculateWeaponAttack(
    carian,
    { ...baseAttrs, strength: 8, dexterity: 10, intelligence: 80 },
    { upgradeLevel: 10, ...tables }
  );
  assert.equal(carianRes.isCatalyst, true);
  assert.equal(carianRes.spellBuff, 373);

  const dragonSeal = byName.get('Dragon Communion Seal')!;
  const dragonRes = calculateWeaponAttack(
    dragonSeal,
    { ...baseAttrs, faith: 30, arcane: 45 },
    { upgradeLevel: 10, ...tables }
  );
  assert.equal(dragonRes.spellBuff, 318);

  const goldenOrder = byName.get('Golden Order Seal')!;
  const goldenRes = calculateWeaponAttack(
    goldenOrder,
    { ...baseAttrs, intelligence: 45, faith: 45 },
    { upgradeLevel: 10, ...tables }
  );
  assert.equal(goldenRes.spellBuff, 338);

  // 5-tier defense curve boundary checks
  assert.equal(mitigateByDefense(10, 100), 1); // r = 0.1 < 0.125 -> 10%
  assert.equal(Math.round(mitigateByDefense(100, 100) * 10) / 10, 40); // r = 1 -> 40%
  assert.equal(Math.round(mitigateByDefense(250, 100) * 10) / 10, 175); // r = 2.5 -> 70%
  assert.equal(Math.round(mitigateByDefense(800, 100) * 10) / 10, 720); // r = 8 -> 90%

  // Hit damage calculation + Affinity comparison + Weapon ranker
  const pvpTarget = ENEMY_TARGET_PRESETS.find((t) => t.id === 'pvp_150')!;
  const hit = calculateHitDamage({
    attack: heavyLongsword,
    weapon: longsword,
    target: pvpTarget,
    motionPresetId: 'lightR1_2h',
    activeModifierIds: ['golden_vow', 'fgms'],
  });
  assert.ok(hit.totalBuffedAr > heavyLongsword.totalAr);
  assert.ok(hit.totalDamage > 350 && hit.totalDamage < hit.totalBuffedAr);

  const affComp = compareWeaponAffinities({
    weapon: longsword,
    attributes: { ...baseAttrs, strength: 54, dexterity: 10 },
    upgradeLevel: 25,
    twoHanding: true,
    target: pvpTarget,
    motionPresetId: 'lightR1_2h',
    activeModifierIds: [],
    tables,
  });
  assert.equal(affComp[0].affinity, 'heavy');

  const topStaves = rankWeaponsForBuild({
    weapons: catalog.weapons,
    attributes: { ...baseAttrs, strength: 10, dexterity: 12, intelligence: 80 },
    category: 'Glintstone Staff',
    twoHanding: false,
    onlyMetRequirements: true,
    target: pvpTarget,
    motionPresetId: 'lightR1_1h',
    activeModifierIds: [],
    tables,
    limit: 3,
  });
  assert.equal(topStaves[0].weapon.name, "Lusat's Glintstone Staff");
});

import { BossDatabaseData } from '../src/types/character';
import {
  buildBossesByItemKeyMap,
  filterAndSortBosses,
  getBossSourcesForItem,
  resolveBossEquipmentRef,
} from '../src/utils/bossIndex';

test('Boss database references real ERDB catalog items and supports bidirectional lookup and filtering', () => {
  const catalogPath = path.resolve(process.cwd(), 'public/data/erdb-catalog-1.10.0.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')) as ErdbCatalogResponse;
  const bossPath = path.resolve(process.cwd(), 'public/data/er-bosses.json');
  const bossDb = JSON.parse(fs.readFileSync(bossPath, 'utf-8')) as BossDatabaseData;

  assert.ok(bossDb.bosses.length >= 30);

  const catalogMaps = {
    weaponsById: new Map(catalog.weapons.map((w) => [w.id, w])),
    armorById: new Map(catalog.armor.map((a) => [a.id, a])),
    talismansById: new Map(catalog.talismans.map((t) => [t.id, t])),
    spellsById: new Map(catalog.spells.map((s) => [s.id, s])),
    ammoById: new Map(catalog.ammo.map((a) => [a.id, a])),
    toolsById: new Map(catalog.tools.map((q) => [q.id, q])),
  };

  // Every boss ID is unique, has >= 1 encounter, and every linked item/spell resolves to ERDB.
  const seenIds = new Set<string>();
  for (const boss of bossDb.bosses) {
    assert.equal(seenIds.has(boss.id), false, `Duplicate boss ID: ${boss.id}`);
    seenIds.add(boss.id);
    assert.ok(boss.encounters.length >= 1, `${boss.id} should have at least one encounter`);
    for (const ref of [...boss.associatedEquipment, ...boss.associatedSpells]) {
      const resolved = resolveBossEquipmentRef(ref, catalogMaps, null);
      assert.equal(
        resolved.foundInCatalog,
        true,
        `Broken ERDB reference ${ref.itemKey} on boss ${boss.id}`
      );
    }
  }

  // Bidirectional reverse lookup (including quickItem <-> tool normalization)
  const index = buildBossesByItemKeyMap(bossDb.bosses);
  const moonveil = catalog.weapons.find((w) => w.name === 'Moonveil')!;
  const moonveilSources = getBossSourcesForItem(`weapon:${moonveil.id}`, index);
  assert.ok(moonveilSources.some((s) => s.bossId === 'magma-wyrm-gael-tunnel'));

  const gideonScepter = catalog.weapons.find((w) => w.name === 'Scepter of the All-Knowing')!;
  const scepterSources = getBossSourcesForItem(`weapon:${gideonScepter.id}`, index);
  assert.ok(scepterSources.some((s) => s.bossId === 'sir-gideon-ofnir'));

  const omenBairn = catalog.tools.find((t) => t.name === 'Regal Omen Bairn')!;
  const bairnFromQuickKey = getBossSourcesForItem(`quickItem:${omenBairn.id}`, index);
  assert.ok(bairnFromQuickKey.some((s) => s.bossId === 'morgott-the-omen-king'));

  // Secondary encounter region filter includes Black Blade Kindred in Forbidden Lands
  const forbidden = filterAndSortBosses(bossDb.bosses, {
    search: '',
    region: 'Forbidden Lands',
    category: 'All',
    requirement: 'all',
    sort: 'alpha-asc',
  });
  assert.ok(forbidden.some((b) => b.id === 'black-blade-kindred'));

  // Required vs Optional & category filtering
  const requiredFinal = filterAndSortBosses(bossDb.bosses, {
    search: '',
    region: 'All',
    category: 'Final Boss',
    requirement: 'required',
    sort: 'alpha-asc',
  });
  assert.deepEqual(
    requiredFinal.map((b) => b.id),
    ['elden-beast', 'radagon-of-the-golden-order']
  );

  // Reverse alphabetical sorting
  const rev = filterAndSortBosses(requiredFinal, {
    search: '',
    region: 'All',
    category: 'All',
    requirement: 'all',
    sort: 'alpha-desc',
  });
  assert.deepEqual(
    rev.map((b) => b.id),
    ['radagon-of-the-golden-order', 'elden-beast']
  );

  // Expanded boss roster covers Base Game + Shadow of the Erdtree DLC with exact PvE stats
  assert.ok(bossDb.bosses.length >= 200, `Expected >=200 bosses, got ${bossDb.bosses.length}`);
  const dlcBosses = filterAndSortBosses(bossDb.bosses, {
    search: '',
    region: 'All',
    category: 'All',
    requirement: 'all',
    edition: 'dlc',
    sort: 'alpha-asc',
  });
  assert.ok(dlcBosses.length >= 40, `Expected >=40 DLC bosses, got ${dlcBosses.length}`);
  const malenia = bossDb.bosses.find((b) => b.id === 'malenia-blade-of-miquella')!;
  assert.equal(malenia.negations?.slash, 10);
  assert.equal(malenia.negations?.strike, 10);
  assert.equal(malenia.negations?.pierce, 10);
  assert.equal(malenia.statusResistances?.madness, 'Immune');
});

test('Materials database includes Smithing Stones, Somber Stones, and Miner/Glovewort Bell Bearings', () => {
  const matPath = path.resolve(process.cwd(), 'public/data/er-materials.json');
  const matDb = JSON.parse(fs.readFileSync(matPath, 'utf-8')) as {
    items: Array<{ name: string; category: string; locations: unknown[] }>;
  };

  assert.ok(matDb.items.length >= 70, `Expected >=70 material items, got ${matDb.items.length}`);
  const totalLocs = matDb.items.reduce((s, item) => s + item.locations.length, 0);
  assert.ok(totalLocs >= 900, `Expected >=900 locations, got ${totalLocs}`);

  const byName = new Map(matDb.items.map((i) => [i.name, i]));
  for (let i = 1; i <= 4; i++) {
    assert.ok(byName.has(`Smithing-Stone Miner's Bell Bearing [${i}]`));
  }
  for (let i = 1; i <= 5; i++) {
    assert.ok(byName.has(`Somberstone Miner's Bell Bearing [${i}]`));
  }
  for (let i = 1; i <= 3; i++) {
    assert.ok(byName.has(`Glovewort Picker's Bell Bearing [${i}]`));
    assert.ok(byName.has(`Ghost-Glovewort Picker's Bell Bearing [${i}]`));
  }
  assert.ok(byName.has('Ancient Dragon Smithing Stone'));
  assert.ok(byName.has('Somber Ancient Dragon Smithing Stone'));
});

import { MaterialRecord, QuestlineDatabaseData } from '../src/types/character';
import {
  STRICT_REFUSAL_MESSAGE,
  checkEldenRingRelevance,
  generateInstantAnswer,
  retrieveEldenRingContext,
} from '../src/utils/assistantEngine';

test('Aurell strictly refuses off-topic prompts, remembers chat context, and answers directly', () => {
  const catalog = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/erdb-catalog-1.10.0.json'), 'utf-8')
  ) as ErdbCatalogResponse;
  const bossDb = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/er-bosses.json'), 'utf-8')
  ) as BossDatabaseData;
  const matDb = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/er-materials.json'), 'utf-8')
  ) as { items: MaterialRecord[] };
  const questDb = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/er-questlines.json'), 'utf-8')
  ) as QuestlineDatabaseData;

  assert.ok(questDb.questlines.length >= 30);

  const datasets = {
    bosses: bossDb.bosses,
    materials: matDb.items,
    questlines: questDb.questlines,
    weapons: catalog.weapons,
    armor: catalog.armor,
    talismans: catalog.talismans,
    spells: catalog.spells,
    ammo: catalog.ammo,
    tools: catalog.tools,
    locationsData: null,
  };

  const hero = createNewCharacter({
    name: 'Moonveil Test',
    startingClassId: 'vagabond',
    targetLevel: 120,
  });

  // Aurell identity check
  assert.equal(checkEldenRingRelevance('Who are you?', datasets, hero, false).allowed, true);
  assert.equal(
    checkEldenRingRelevance('Who are you?', datasets, hero, false).reason,
    'identity'
  );
  assert.ok(STRICT_REFUSAL_MESSAGE.includes('Aurell'));

  // Strict refusals (including greeting disguises and other games)
  const blocked = [
    'Write a Python script to sort a list',
    'What is the weather in Tokyo today?',
    'Hi, what is the capital of France?',
    'How do I beat Dark Souls 3?',
    'Give me a pasta recipe',
  ];
  for (const q of blocked) {
    const decision = checkEldenRingRelevance(q, datasets, hero, true);
    assert.equal(decision.allowed, false, `Should strictly refuse: "${q}"`);
    if (!decision.allowed) assert.equal(decision.refusal, STRICT_REFUSAL_MESSAGE);
  }

  // Standalone follow-up without prior valid turn is refused; allowed with prior turn
  assert.equal(checkEldenRingRelevance('What about phase 2?', datasets, hero, true).allowed, true);
  assert.equal(checkEldenRingRelevance('What about phase 2?', datasets, hero, false).allowed, false);
  assert.equal(checkEldenRingRelevance('What is she weak to?', datasets, hero, true).allowed, true);
  assert.equal(checkEldenRingRelevance('What does she drop?', datasets, hero, true).allowed, true);

  // Multi-turn boss conversation with pronoun context continuity
  const t1 = retrieveEldenRingContext('How do I beat Malenia with my build?', datasets, hero);
  assert.ok(t1.matchedBosses.some((b) => b.id === 'malenia-blade-of-miquella'));
  assert.equal(t1.includesBuildContext, true);
  assert.ok(t1.contextText.includes('33,251'));
  assert.equal(t1.nextMemory.lastTopicLabel, 'Malenia, Blade of Miquella');

  const t1Ans = generateInstantAnswer('How do I beat Malenia with my build?', t1, hero, datasets);
  assert.ok(t1Ans.content.includes('Best angle:'));

  // Turn 2: Pronoun follow-up stays on Malenia and focuses on weaknesses
  const t2 = retrieveEldenRingContext('What is she weak to?', datasets, hero, t1.nextMemory);
  assert.equal(t2.usedPriorContext, true);
  assert.ok(t2.matchedBosses.some((b) => b.id === 'malenia-blade-of-miquella'));
  const t2Ans = generateInstantAnswer('What is she weak to?', t2, hero, datasets, t1.nextMemory);
  assert.ok(t2Ans.content.includes('Malenia, Blade of Miquella'));
  assert.ok(t2Ans.content.includes('negation'));

  // Turn 3: Phase 2 follow-up stays on Malenia
  const t3 = retrieveEldenRingContext('What about phase 2?', datasets, hero, t2.nextMemory);
  assert.equal(t3.usedPriorContext, true);
  assert.ok(t3.matchedBosses.some((b) => b.id === 'malenia-blade-of-miquella'));
  const t3Ans = generateInstantAnswer('What about phase 2?', t3, hero, datasets, t2.nextMemory);
  assert.ok(t3Ans.content.toLowerCase().includes('phase 2') || t3Ans.content.toLowerCase().includes('rot'));

  // Turn 4: Drops follow-up stays on Malenia
  const t4 = retrieveEldenRingContext('What does she drop?', datasets, hero, t3.nextMemory);
  assert.equal(t4.usedPriorContext, true);
  const t4Ans = generateInstantAnswer('What does she drop?', t4, hero, datasets, t3.nextMemory);
  assert.ok(t4Ans.content.toLowerCase().includes('remembrance') || t4Ans.content.toLowerCase().includes('runes'));

  // Turn 5: Recap remembers Malenia
  const t5 = retrieveEldenRingContext('What were we talking about?', datasets, hero, t4.nextMemory);
  const t5Ans = generateInstantAnswer('What were we talking about?', t5, hero, datasets, t4.nextMemory);
  assert.ok(t5Ans.content.includes('Malenia, Blade of Miquella'));

  // Bell Bearing location answers directly
  const bellRag = retrieveEldenRingContext(
    "Where is Somberstone Miner's Bell Bearing [1]?",
    datasets,
    hero
  );
  const bellAns = generateInstantAnswer(
    "Where is Somberstone Miner's Bell Bearing [1]?",
    bellRag,
    hero,
    datasets
  );
  assert.ok(bellAns.content.includes('Sellia Crystal Tunnel'));

  // Questline multi-turn step continuity
  const q1 = retrieveEldenRingContext("Walk me through Ranni's questline", datasets, hero);
  assert.ok(q1.matchedQuestlines.some((q) => q.id === 'ranni'));
  const q2 = retrieveEldenRingContext("What's next?", datasets, hero, q1.nextMemory);
  assert.equal(q2.usedPriorContext, true);
  assert.ok(q2.matchedQuestlines.some((q) => q.id === 'ranni'));
  const q2Ans = generateInstantAnswer("What's next?", q2, hero, datasets, q1.nextMemory);
  assert.ok(q2Ans.content.includes('step 4'));
});
