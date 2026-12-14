import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  CURRENT_SCHEMA_VERSION,
  MAX_ATTRIBUTE_VALUE,
  MAX_CHARACTER_LEVEL,
  STARTING_CLASS_MAP,
  calculateLevelFromAttributes,
} from '../data/startingClasses';
import {
  AttributeKey,
  Attributes,
  CharacterProfile,
  EquipmentSlots,
  ProgressionMilestone,
  ProgressionPlan,
  SpellItem,
  StartingClassId,
  WeaponItem,
  WorkspaceBackup,
} from '../types/character';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function isValidStartingClassId(value: unknown): value is StartingClassId {
  return typeof value === 'string' && value in STARTING_CLASS_MAP;
}

export function validateAttributesObject(
  attrs: unknown,
  label = 'Attributes'
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!attrs || typeof attrs !== 'object') {
    return { valid: false, errors: [`${label} must be an object.`] };
  }
  const record = attrs as Record<string, unknown>;
  for (const key of ATTRIBUTE_KEYS) {
    const val = record[key];
    if (typeof val !== 'number' || !Number.isInteger(val)) {
      errors.push(`${label}: ${ATTRIBUTE_METADATA[key].label} must be an integer.`);
    } else if (val < 1 || val > MAX_ATTRIBUTE_VALUE) {
      errors.push(
        `${label}: ${ATTRIBUTE_METADATA[key].label} must be between 1 and ${MAX_ATTRIBUTE_VALUE}.`
      );
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateCurrentAttributesAgainstClass(
  startingClassId: StartingClassId,
  attrs: Attributes
): ValidationResult {
  const errors: string[] = [];
  const cls = STARTING_CLASS_MAP[startingClassId];
  if (!cls) {
    return { valid: false, errors: [`Unknown starting class "${startingClassId}".`] };
  }

  for (const key of ATTRIBUTE_KEYS) {
    const value = attrs[key];
    const base = cls.baseAttributes[key];
    if (!Number.isInteger(value)) {
      errors.push(`${ATTRIBUTE_METADATA[key].label} must be a whole number.`);
      continue;
    }
    if (value < base) {
      errors.push(
        `${ATTRIBUTE_METADATA[key].label} (${value}) cannot be lower than ${cls.name}'s base ${base}.`
      );
    }
    if (value > MAX_ATTRIBUTE_VALUE) {
      errors.push(
        `${ATTRIBUTE_METADATA[key].label} (${value}) cannot exceed the hard cap of ${MAX_ATTRIBUTE_VALUE}.`
      );
    }
  }

  const level = calculateLevelFromAttributes(attrs);
  if (level < cls.startingLevel || level > MAX_CHARACTER_LEVEL) {
    errors.push(
      `Computed character level (${level}) is outside valid bounds [${cls.startingLevel}, ${MAX_CHARACTER_LEVEL}].`
    );
  }

  return { valid: errors.length === 0, errors };
}

export function validatePlannedAttributes(
  startingClassId: StartingClassId,
  currentAttributes: Attributes,
  plannedAttributes: Attributes,
  targetLevel?: number
): ValidationResult {
  const baseCheck = validateCurrentAttributesAgainstClass(startingClassId, plannedAttributes);
  const errors = [...baseCheck.errors];

  for (const key of ATTRIBUTE_KEYS) {
    if (plannedAttributes[key] < currentAttributes[key]) {
      errors.push(
        `Planned ${ATTRIBUTE_METADATA[key].label} (${plannedAttributes[key]}) cannot be lower than current (${currentAttributes[key]}).`
      );
    }
  }

  const plannedLevel = calculateLevelFromAttributes(plannedAttributes);
  if (typeof targetLevel === 'number' && plannedLevel > targetLevel) {
    errors.push(
      `Planned level (${plannedLevel}) exceeds target level cap (${targetLevel}) by ${plannedLevel - targetLevel} points.`
    );
  }

  return { valid: errors.length === 0, errors };
}

export function canAdjustAttribute(
  startingClassId: StartingClassId,
  currentAttributes: Attributes,
  plannedAttributes: Attributes,
  mode: 'current' | 'planned',
  key: AttributeKey,
  delta: number,
  targetLevel?: number
): { allowed: boolean; reason?: string; nextValue: number } {
  const cls = STARTING_CLASS_MAP[startingClassId];
  const source = mode === 'current' ? currentAttributes : plannedAttributes;
  const nextValue = source[key] + delta;

  if (!Number.isInteger(nextValue)) {
    return { allowed: false, reason: 'Attribute value must be a whole number.', nextValue };
  }

  const minAllowed =
    mode === 'current'
      ? cls.baseAttributes[key]
      : Math.max(cls.baseAttributes[key], currentAttributes[key]);

  if (nextValue < minAllowed) {
    return {
      allowed: false,
      reason:
        mode === 'current'
          ? `Cannot go below ${cls.name}'s starting ${ATTRIBUTE_METADATA[key].label} (${cls.baseAttributes[key]}).`
          : `Planned ${ATTRIBUTE_METADATA[key].label} cannot drop below current (${currentAttributes[key]}).`,
      nextValue,
    };
  }

  if (nextValue > MAX_ATTRIBUTE_VALUE) {
    return {
      allowed: false,
      reason: `${ATTRIBUTE_METADATA[key].label} cannot exceed ${MAX_ATTRIBUTE_VALUE}.`,
      nextValue,
    };
  }

  if (mode === 'planned' && typeof targetLevel === 'number' && delta > 0) {
    const nextAttrs = { ...plannedAttributes, [key]: nextValue };
    const nextLevel = calculateLevelFromAttributes(nextAttrs);
    if (nextLevel > targetLevel) {
      return {
        allowed: false,
        reason: `No available attribute points remaining for target level ${targetLevel}.`,
        nextValue,
      };
    }
  }

  return { allowed: true, nextValue };
}

export function getAvailableAttributePoints(
  plannedAttributes: Attributes,
  targetLevel: number
): number {
  const plannedLevel = calculateLevelFromAttributes(plannedAttributes);
  return targetLevel - plannedLevel;
}

export function getWeaponRequirementStatus(
  weapon: WeaponItem,
  attributes: Attributes,
  twoHandingStrength = false
): {
  met: boolean;
  effectiveStrength: number;
  missing: Array<{ key: AttributeKey; label: string; required: number; current: number; deficit: number }>;
} {
  const effectiveStrength = twoHandingStrength
    ? Math.floor(attributes.strength * 1.5)
    : attributes.strength;

  const checks: Array<{ key: AttributeKey; label: string; required: number; current: number }> = [
    { key: 'strength', label: 'STR', required: weapon.requirements.strength, current: effectiveStrength },
    { key: 'dexterity', label: 'DEX', required: weapon.requirements.dexterity, current: attributes.dexterity },
    { key: 'intelligence', label: 'INT', required: weapon.requirements.intelligence, current: attributes.intelligence },
    { key: 'faith', label: 'FAI', required: weapon.requirements.faith, current: attributes.faith },
    { key: 'arcane', label: 'ARC', required: weapon.requirements.arcane, current: attributes.arcane },
  ];

  const missing = checks
    .filter((c) => c.required > c.current)
    .map((c) => ({ ...c, deficit: c.required - c.current }));

  return {
    met: missing.length === 0,
    effectiveStrength,
    missing,
  };
}

export function getSpellRequirementStatus(
  spell: SpellItem,
  attributes: Attributes
): {
  met: boolean;
  missing: Array<{ key: AttributeKey; label: string; required: number; current: number; deficit: number }>;
} {
  const checks: Array<{ key: AttributeKey; label: string; required: number; current: number }> = [
    { key: 'intelligence', label: 'INT', required: spell.requirements.intelligence, current: attributes.intelligence },
    { key: 'faith', label: 'FAI', required: spell.requirements.faith, current: attributes.faith },
    { key: 'arcane', label: 'ARC', required: spell.requirements.arcane, current: attributes.arcane },
  ];

  const missing = checks
    .filter((c) => c.required > c.current)
    .map((c) => ({ ...c, deficit: c.required - c.current }));

  return {
    met: missing.length === 0,
    missing,
  };
}

function validateMilestone(item: unknown, label: string): string[] {
  if (!item || typeof item !== 'object') {
    return [`${label} must be an object.`];
  }
  const m = item as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof m.id !== 'string' || !m.id.trim()) errors.push(`${label}: missing id.`);
  if (typeof m.label !== 'string' || !m.label.trim()) errors.push(`${label}: missing label.`);
  if (typeof m.level !== 'number' || !Number.isInteger(m.level)) {
    errors.push(`${label}: level must be an integer.`);
  }
  const attrRes = validateAttributesObject(m.attributes, `${label} attributes`);
  errors.push(...attrRes.errors);
  return errors;
}

function validatePlan(item: unknown, startingClassId: StartingClassId, label: string): string[] {
  if (!item || typeof item !== 'object') {
    return [`${label} must be an object.`];
  }
  const p = item as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof p.id !== 'string' || !p.id.trim()) errors.push(`${label}: missing plan id.`);
  if (typeof p.name !== 'string' || !p.name.trim()) errors.push(`${label}: missing plan name.`);
  if (typeof p.targetLevel !== 'number' || !Number.isInteger(p.targetLevel)) {
    errors.push(`${label}: targetLevel must be an integer.`);
  }
  const attrRes = validateAttributesObject(p.attributes, `${label} attributes`);
  if (!attrRes.valid) {
    errors.push(...attrRes.errors);
  } else {
    const classRes = validateCurrentAttributesAgainstClass(startingClassId, p.attributes as Attributes);
    errors.push(...classRes.errors);
  }
  if (Array.isArray(p.milestones)) {
    p.milestones.forEach((m, idx) => {
      errors.push(...validateMilestone(m, `${label} milestone #${idx + 1}`));
    });
  }
  return errors;
}

export function validateCharacterProfile(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Character data must be a valid JSON object.'] };
  }

  const profile = input as Partial<CharacterProfile>;

  if (typeof profile.id !== 'string' || profile.id.trim().length === 0) {
    errors.push('Character is missing a valid id.');
  }
  if (typeof profile.name !== 'string' || profile.name.trim().length === 0) {
    errors.push('Character name cannot be empty.');
  }
  if (!isValidStartingClassId(profile.startingClassId)) {
    errors.push(`Invalid starting class "${String(profile.startingClassId)}".`);
    return { valid: false, errors };
  }

  const currentShape = validateAttributesObject(profile.currentAttributes, 'Current attributes');
  if (!currentShape.valid) {
    errors.push(...currentShape.errors);
  } else {
    const currentBounds = validateCurrentAttributesAgainstClass(
      profile.startingClassId,
      profile.currentAttributes as Attributes
    );
    errors.push(...currentBounds.errors);
  }

  const plannedShape = validateAttributesObject(profile.plannedAttributes, 'Planned attributes');
  if (!plannedShape.valid) {
    errors.push(...plannedShape.errors);
  } else if (currentShape.valid) {
    const plannedBounds = validatePlannedAttributes(
      profile.startingClassId,
      profile.currentAttributes as Attributes,
      profile.plannedAttributes as Attributes
    );
    errors.push(...plannedBounds.errors);
  }

  if (
    typeof profile.targetLevel !== 'number' ||
    !Number.isInteger(profile.targetLevel) ||
    profile.targetLevel < STARTING_CLASS_MAP[profile.startingClassId].startingLevel ||
    profile.targetLevel > MAX_CHARACTER_LEVEL
  ) {
    errors.push('Target level is outside valid Elden Ring character level bounds.');
  }

  if (profile.progressionHistory !== undefined) {
    if (!Array.isArray(profile.progressionHistory)) {
      errors.push('progressionHistory must be an array.');
    } else {
      profile.progressionHistory.forEach((m, idx) => {
        errors.push(...validateMilestone(m, `History entry #${idx + 1}`));
      });
    }
  }

  if (profile.savedPlans !== undefined) {
    if (!Array.isArray(profile.savedPlans)) {
      errors.push('savedPlans must be an array.');
    } else {
      profile.savedPlans.forEach((p, idx) => {
        errors.push(...validatePlan(p, profile.startingClassId!, `Saved plan #${idx + 1}`));
      });
    }
  }

  if (profile.tags !== undefined && !Array.isArray(profile.tags)) {
    errors.push('tags must be an array of strings.');
  }

  if (
    profile.equippedSpellIds !== undefined &&
    (!Array.isArray(profile.equippedSpellIds) ||
      profile.equippedSpellIds.some((id) => typeof id !== 'number' || !Number.isInteger(id)))
  ) {
    errors.push('equippedSpellIds must be an array of integers.');
  }

  return { valid: errors.length === 0, errors };
}

export function validateWorkspaceBackup(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Save file is not a valid JSON object.'] };
  }

  const data = input as Partial<WorkspaceBackup>;
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > CURRENT_SCHEMA_VERSION) {
    errors.push(
      `Unsupported save schema version (${String(data.schemaVersion)}). Expected version ${CURRENT_SCHEMA_VERSION}.`
    );
  }

  if (!Array.isArray(data.characters)) {
    errors.push('Save file must contain a "characters" array.');
    return { valid: false, errors };
  }

  data.characters.forEach((char, idx) => {
    const res = validateCharacterProfile(char);
    if (!res.valid) {
      errors.push(`Character #${idx + 1}: ${res.errors.join(' ')}`);
    }
  });

  return { valid: errors.length === 0, errors };
}

export function createEmptyEquipmentSlots(): EquipmentSlots {
  return {
    rightHand: [null, null, null],
    leftHand: [null, null, null],
    arrows: [null, null],
    bolts: [null, null],
    head: null,
    chest: null,
    arms: null,
    legs: null,
    talismans: [null, null, null, null],
    spells: Array(10).fill(null),
    quickItems: Array(10).fill(null),
  };
}

export function normalizeEquipmentSlots(
  rawSlots: Partial<EquipmentSlots> | undefined,
  fallbackWeaponIds: number[] = [],
  fallbackSpellIds: number[] = []
): EquipmentSlots {
  const empty = createEmptyEquipmentSlots();
  const toSlot = (val: unknown): number | null =>
    typeof val === 'number' && Number.isInteger(val) ? val : null;

  if (!rawSlots || typeof rawSlots !== 'object') {
    fallbackWeaponIds.slice(0, 3).forEach((id, i) => {
      empty.rightHand[i] = id;
    });
    fallbackWeaponIds.slice(3, 6).forEach((id, i) => {
      empty.leftHand[i] = id;
    });
    fallbackSpellIds.slice(0, 10).forEach((id, i) => {
      empty.spells[i] = id;
    });
    return empty;
  }

  const rightHand: [number | null, number | null, number | null] = [
    toSlot(rawSlots.rightHand?.[0]),
    toSlot(rawSlots.rightHand?.[1]),
    toSlot(rawSlots.rightHand?.[2]),
  ];
  const leftHand: [number | null, number | null, number | null] = [
    toSlot(rawSlots.leftHand?.[0]),
    toSlot(rawSlots.leftHand?.[1]),
    toSlot(rawSlots.leftHand?.[2]),
  ];
  const hasNoWeapons =
    !rightHand.some((id) => id !== null) && !leftHand.some((id) => id !== null);
  if (hasNoWeapons && fallbackWeaponIds.length > 0) {
    fallbackWeaponIds.slice(0, 3).forEach((id, i) => {
      rightHand[i] = id;
    });
    fallbackWeaponIds.slice(3, 6).forEach((id, i) => {
      leftHand[i] = id;
    });
  }

  const spells: Array<number | null> = Array.from({ length: 10 }, (_, i) =>
    toSlot(rawSlots.spells?.[i])
  );
  const hasNoSpells = !spells.some((id) => id !== null);
  if (hasNoSpells && fallbackSpellIds.length > 0) {
    fallbackSpellIds.slice(0, 10).forEach((id, i) => {
      spells[i] = id;
    });
  }

  return {
    rightHand,
    leftHand,
    arrows: [toSlot(rawSlots.arrows?.[0]), toSlot(rawSlots.arrows?.[1])],
    bolts: [toSlot(rawSlots.bolts?.[0]), toSlot(rawSlots.bolts?.[1])],
    head: toSlot(rawSlots.head),
    chest: toSlot(rawSlots.chest),
    arms: toSlot(rawSlots.arms),
    legs: toSlot(rawSlots.legs),
    talismans: [
      toSlot(rawSlots.talismans?.[0]),
      toSlot(rawSlots.talismans?.[1]),
      toSlot(rawSlots.talismans?.[2]),
      toSlot(rawSlots.talismans?.[3]),
    ],
    spells,
    quickItems: Array.from({ length: 10 }, (_, i) => toSlot(rawSlots.quickItems?.[i])),
  };
}

export function syncEquippedIdsFromSlots(slots: EquipmentSlots): {
  equippedWeaponIds: number[];
  equippedSpellIds: number[];
} {
  const weaponIds = Array.from(
    new Set(
      [...slots.rightHand, ...slots.leftHand].filter((id): id is number => id !== null)
    )
  );
  const spellIds = Array.from(
    new Set(slots.spells.filter((id): id is number => id !== null))
  );
  return { equippedWeaponIds: weaponIds, equippedSpellIds: spellIds };
}

export function normalizeCharacterProfile(
  raw: Partial<CharacterProfile> & { name: string; startingClassId: StartingClassId }
): CharacterProfile {
  const cls = STARTING_CLASS_MAP[raw.startingClassId];
  const now = new Date().toISOString();
  const currentAttributes: Attributes = raw.currentAttributes
    ? { ...raw.currentAttributes }
    : { ...cls.baseAttributes };
  const plannedAttributes: Attributes = raw.plannedAttributes
    ? { ...raw.plannedAttributes }
    : { ...currentAttributes };
  const currentLevel = calculateLevelFromAttributes(currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(plannedAttributes);

  const fallbackWeapons = Array.isArray(raw.equippedWeaponIds) ? raw.equippedWeaponIds : [];
  const fallbackSpells = Array.isArray(raw.equippedSpellIds) ? raw.equippedSpellIds : [];
  const equipmentSlots = normalizeEquipmentSlots(
    raw.equipmentSlots,
    fallbackWeapons,
    fallbackSpells
  );
  const synced = raw.equipmentSlots
    ? syncEquippedIdsFromSlots(equipmentSlots)
    : {
        equippedWeaponIds: fallbackWeapons,
        equippedSpellIds: fallbackSpells,
      };

  return {
    id: raw.id || `char_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name: raw.name.trim(),
    startingClassId: raw.startingClassId,
    currentAttributes,
    plannedAttributes,
    targetLevel: Math.max(plannedLevel, raw.targetLevel ?? Math.max(currentLevel, 150)),
    equippedWeaponIds: synced.equippedWeaponIds,
    equippedSpellIds: synced.equippedSpellIds,
    equipmentSlots,
    progressionHistory: Array.isArray(raw.progressionHistory) ? raw.progressionHistory : [],
    savedPlans: Array.isArray(raw.savedPlans) ? raw.savedPlans : [],
    activePlanId: raw.activePlanId ?? null,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    goals: typeof raw.goals === 'string' ? raw.goals : '',
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
      : [],
    acquiredItemKeys: Array.isArray(raw.acquiredItemKeys)
      ? raw.acquiredItemKeys.map((k) => String(k).trim()).filter(Boolean)
      : [],
    weaponConfigs:
      raw.weaponConfigs && typeof raw.weaponConfigs === 'object' ? raw.weaponConfigs : undefined,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
  };
}

export function createNewCharacter(params: {
  name: string;
  startingClassId: StartingClassId;
  notes?: string;
  goals?: string;
  tags?: string[];
  targetLevel?: number;
}): CharacterProfile {
  const cls = STARTING_CLASS_MAP[params.startingClassId];
  const now = new Date().toISOString();
  const initialMilestone: ProgressionMilestone = {
    id: `ms_init_${Date.now()}`,
    label: `Created as ${cls.name}`,
    level: cls.startingLevel,
    attributes: { ...cls.baseAttributes },
    note: params.goals?.trim() || `Initial ${cls.name} starting configuration.`,
    recordedAt: now,
    kind: 'recorded',
  };

  return normalizeCharacterProfile({
    name: params.name,
    startingClassId: params.startingClassId,
    currentAttributes: { ...cls.baseAttributes },
    plannedAttributes: { ...cls.baseAttributes },
    targetLevel: Math.max(cls.startingLevel, params.targetLevel ?? 150),
    progressionHistory: [initialMilestone],
    savedPlans: [],
    notes: params.notes ?? '',
    goals: params.goals ?? '',
    tags: params.tags ?? [],
    createdAt: now,
    updatedAt: now,
  });
}

export function cloneCharacterProfile(source: CharacterProfile, newName?: string): CharacterProfile {
  const now = new Date().toISOString();
  return {
    ...structuredClone(source),
    id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: newName?.trim() || `${source.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildProgressionPlanFromCurrent(
  profile: CharacterProfile,
  planName: string,
  notes = ''
): ProgressionPlan {
  const plannedLevel = calculateLevelFromAttributes(profile.plannedAttributes);
  return {
    id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: planName.trim(),
    targetLevel: Math.max(profile.targetLevel, plannedLevel),
    attributes: { ...profile.plannedAttributes },
    notes,
    milestones: [...profile.progressionHistory],
    updatedAt: new Date().toISOString(),
  };
}
