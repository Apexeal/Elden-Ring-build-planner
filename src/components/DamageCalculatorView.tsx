import React, { useEffect, useMemo, useState } from 'react';
import {
  AFFINITY_LABEL_MAP,
  ATTACK_MOTION_PRESETS,
  AttackActionKind,
  DAMAGE_ELEMENT_KEYS,
  DAMAGE_MODIFIERS,
  DamageCatalogTables,
  DamageElementKey,
  ENEMY_TARGET_PRESETS,
  EnemyTargetProfile,
  calculateHitDamage,
  calculateSpellCastDamage,
  calculateWeaponAttack,
  compareWeaponAffinities,
  detectEquippedModifierIds,
  getDefaultUpgradeLevel,
  getWeaponAvailableAffinities,
  getWeaponMaxUpgrade,
  rankWeaponsForBuild,
} from '../utils/damageCalculator';
import { ATTRIBUTE_KEYS, ATTRIBUTE_METADATA, calculateLevelFromAttributes } from '../data/startingClasses';
import {
  AmmoItem,
  AttackElementCorrectRow,
  AttributeKey,
  Attributes,
  CalcCorrectGraphRow,
  CharacterProfile,
  ReinforceLevelRow,
  SpellItem,
  StatusBuildupValues,
  TalismanItem,
  WeaponAffinityId,
  WeaponItem,
  WeaponUpgradeConfig,
} from '../types/character';
import { ItemSilhouetteIcon } from './ItemSilhouetteIcon';

interface DamageCalculatorViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  spells: SpellItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  reinforceParams: Record<number, ReinforceLevelRow>;
  attackElementCorrect: Record<number, AttackElementCorrectRow>;
  statusEffects: Record<number, StatusBuildupValues>;
  twoHandingStrength: boolean;
  onToggleTwoHanding: () => void;
  onUpdateWeaponConfig: (weaponId: number, config: WeaponUpgradeConfig) => void;
  focusedTargetPresetId?: string | null;
  onClearFocusedTargetPreset?: () => void;
  loadingErdb: boolean;
}

const ELEMENT_LABELS: Record<DamageElementKey, string> = {
  physical: 'Physical',
  magic: 'Magic',
  fire: 'Fire',
  lightning: 'Lightning',
  holy: 'Holy',
};

const COMMON_SPELL_MULTIPLIERS: Array<{ label: string; mv: number; element: DamageElementKey; category: 'Sorcery' | 'Incantation'; charged?: boolean }> = [
  { label: 'Glintstone Pebble (1.60x)', mv: 1.6, element: 'magic', category: 'Sorcery' },
  { label: 'Night Comet (2.56x / 3.04x)', mv: 2.56, element: 'magic', category: 'Sorcery' },
  { label: 'Comet — Charged (3.30x)', mv: 3.3, element: 'magic', category: 'Sorcery', charged: true },
  { label: 'Carian Slicer (1.80x)', mv: 1.8, element: 'magic', category: 'Sorcery' },
  { label: 'Rock Sling — Total (3x 1.10x Phys)', mv: 3.3, element: 'physical', category: 'Sorcery' },
  { label: 'Lightning Spear (2.15x)', mv: 2.15, element: 'lightning', category: 'Incantation' },
  { label: 'Lightning Spear — Charged (2.75x)', mv: 2.75, element: 'lightning', category: 'Incantation', charged: true },
  { label: 'Black Flame (1.85x + HP DoT)', mv: 1.85, element: 'fire', category: 'Incantation' },
  { label: 'Catch Flame (1.92x)', mv: 1.92, element: 'fire', category: 'Incantation' },
  { label: 'Discus of Light — Out + Return (2x 1.40x)', mv: 2.8, element: 'holy', category: 'Incantation' },
  { label: 'Pest Threads — Multi-Hit Est. (3.20x)', mv: 3.2, element: 'physical', category: 'Incantation' },
];

export const DamageCalculatorView: React.FC<DamageCalculatorViewProps> = ({
  character,
  weapons,
  talismans,
  ammo,
  spells,
  calcGraphs,
  reinforceParams,
  attackElementCorrect,
  statusEffects,
  twoHandingStrength,
  onToggleTwoHanding,
  onUpdateWeaponConfig,
  focusedTargetPresetId,
  onClearFocusedTargetPreset,
  loadingErdb,
}) => {
  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);
  const ammoById = useMemo(() => new Map(ammo.map((a) => [a.id, a])), [ammo]);

  const equippedSlotWeapons = useMemo(() => {
    const entries: Array<{ slotLabel: string; weapon: WeaponItem }> = [];
    character.equipmentSlots.rightHand.forEach((id, i) => {
      const w = id !== null ? weaponsById.get(id) : undefined;
      if (w) entries.push({ slotLabel: `R${i + 1}`, weapon: w });
    });
    character.equipmentSlots.leftHand.forEach((id, i) => {
      const w = id !== null ? weaponsById.get(id) : undefined;
      if (w) entries.push({ slotLabel: `L${i + 1}`, weapon: w });
    });
    return entries;
  }, [character.equipmentSlots.rightHand, character.equipmentSlots.leftHand, weaponsById]);

  const [statMode, setStatMode] = useState<'current' | 'planned' | 'sandbox'>('current');
  const [sandboxAttrs, setSandboxAttrs] = useState<Attributes>(() => ({
    ...character.currentAttributes,
  }));

  useEffect(() => {
    if (statMode === 'current') {
      setSandboxAttrs({ ...character.currentAttributes });
    } else if (statMode === 'planned') {
      setSandboxAttrs({ ...character.plannedAttributes });
    }
  }, [character.id, statMode, character.currentAttributes, character.plannedAttributes]);

  const activeAttrs =
    statMode === 'current'
      ? character.currentAttributes
      : statMode === 'planned'
        ? character.plannedAttributes
        : sandboxAttrs;
  const activeLevel = calculateLevelFromAttributes(activeAttrs);

  const [selectedWeaponId, setSelectedWeaponId] = useState<number | null>(
    () => equippedSlotWeapons[0]?.weapon.id ?? weapons[0]?.id ?? null
  );

  // Sync default weapon once ERDB finishes loading
  useEffect(() => {
    if (selectedWeaponId === null || !weaponsById.has(selectedWeaponId)) {
      const fallback = equippedSlotWeapons[0]?.weapon.id ?? weapons[0]?.id ?? null;
      if (fallback !== null) setSelectedWeaponId(fallback);
    }
  }, [selectedWeaponId, weaponsById, equippedSlotWeapons, weapons]);

  const selectedWeapon = useMemo(
    () => (selectedWeaponId !== null ? weaponsById.get(selectedWeaponId) : undefined),
    [selectedWeaponId, weaponsById]
  );

  const [weaponSearch, setWeaponSearch] = useState('');
  const [weaponCategoryFilter, setWeaponCategoryFilter] = useState('All');

  const weaponCategories = useMemo(
    () => ['All', ...Array.from(new Set(weapons.map((w) => w.category))).sort()],
    [weapons]
  );

  const filteredCatalogWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return weapons.filter((w) => {
      if (weaponCategoryFilter !== 'All' && w.category !== weaponCategoryFilter) return false;
      if (q && !w.name.toLowerCase().includes(q) && !w.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [weapons, weaponCategoryFilter, weaponSearch]);

  const [affinity, setAffinity] = useState<WeaponAffinityId>('standard');
  const [upgradeLevel, setUpgradeLevel] = useState<number>(25);

  // Sync saved weaponConfig when switching selected weapon
  useEffect(() => {
    if (!selectedWeapon) return;
    const saved = character.weaponConfigs?.[String(selectedWeapon.id)];
    const available = getWeaponAvailableAffinities(selectedWeapon);
    const maxUpg = getWeaponMaxUpgrade(selectedWeapon);
    const nextAffinity =
      saved && available.includes(saved.affinity) ? saved.affinity : 'standard';
    const nextUpgrade =
      saved && Number.isInteger(saved.upgradeLevel)
        ? Math.max(0, Math.min(maxUpg, saved.upgradeLevel))
        : getDefaultUpgradeLevel(selectedWeapon);
    setAffinity(nextAffinity);
    setUpgradeLevel(nextUpgrade);
  }, [selectedWeapon, character.id, character.weaponConfigs]);

  const handleChangeAffinity = (nextAff: WeaponAffinityId) => {
    setAffinity(nextAff);
    if (selectedWeapon) {
      onUpdateWeaponConfig(selectedWeapon.id, { affinity: nextAff, upgradeLevel });
    }
  };

  const handleChangeUpgrade = (nextUpg: number) => {
    if (!selectedWeapon) return;
    const clamped = Math.max(0, Math.min(getWeaponMaxUpgrade(selectedWeapon), nextUpg));
    setUpgradeLevel(clamped);
    onUpdateWeaponConfig(selectedWeapon.id, { affinity, upgradeLevel: clamped });
  };

  const [selectedAmmoId, setSelectedAmmoId] = useState<number | null>(
    () => character.equipmentSlots.arrows[0] ?? character.equipmentSlots.bolts[0] ?? null
  );
  const isBowOrCrossbow = Boolean(
    selectedWeapon &&
      ['Light Bow', 'Bow', 'Greatbow', 'Crossbow', 'Ballista'].includes(selectedWeapon.category)
  );
  const activeAmmo = useMemo(() => {
    if (!isBowOrCrossbow || selectedAmmoId === null) return undefined;
    return ammoById.get(selectedAmmoId);
  }, [isBowOrCrossbow, selectedAmmoId, ammoById]);

  const [motionPresetId, setMotionPresetId] = useState<AttackActionKind>('lightR1_1h');
  const [customMvPercent, setCustomMvPercent] = useState<number>(100);

  const [activeModifierIds, setActiveModifierIds] = useState<string[]>(() =>
    detectEquippedModifierIds(character.equipmentSlots.talismans, talismansById)
  );

  // Re-sync detected talismans when talismans finish loading
  useEffect(() => {
    if (talismansById.size === 0) return;
    setActiveModifierIds((prev) => {
      if (prev.length > 0) return prev;
      return detectEquippedModifierIds(character.equipmentSlots.talismans, talismansById);
    });
  }, [talismansById, character.equipmentSlots.talismans]);

  const toggleModifier = (modId: string) => {
    const def = DAMAGE_MODIFIERS.find((m) => m.id === modId);
    setActiveModifierIds((prev) => {
      if (prev.includes(modId)) {
        return prev.filter((id) => id !== modId);
      }
      // Enforce Elden Ring Aura & Body buff exclusivity
      let filtered = prev;
      if (def?.slot === 'aura' || def?.slot === 'body') {
        const sameSlotIds = new Set(
          DAMAGE_MODIFIERS.filter((m) => m.slot === def.slot).map((m) => m.id)
        );
        filtered = prev.filter((id) => !sameSlotIds.has(id));
      }
      return [...filtered, modId];
    });
  };

  const [targetPresetId, setTargetPresetId] = useState<string>('pvp_150');
  const [customTarget, setCustomTarget] = useState<EnemyTargetProfile>(() => ({
    ...ENEMY_TARGET_PRESETS[1],
    id: 'custom',
    name: 'Custom Target',
    note: 'User-defined enemy defenses and elemental absorptions.',
  }));

  const activeTarget = useMemo<EnemyTargetProfile>(() => {
    if (targetPresetId === 'custom') return customTarget;
    return ENEMY_TARGET_PRESETS.find((t) => t.id === targetPresetId) ?? ENEMY_TARGET_PRESETS[0];
  }, [targetPresetId, customTarget]);

  const handleSelectTargetPreset = (id: string) => {
    setTargetPresetId(id);
    const preset = ENEMY_TARGET_PRESETS.find((t) => t.id === id);
    if (preset) {
      setCustomTarget({
        ...preset,
        id: 'custom',
        name: `Custom (${preset.name})`,
        defense: { ...preset.defense },
        absorption: { ...preset.absorption },
      });
    }
  };

  useEffect(() => {
    if (!focusedTargetPresetId) return;
    if (ENEMY_TARGET_PRESETS.some((p) => p.id === focusedTargetPresetId)) {
      handleSelectTargetPreset(focusedTargetPresetId);
    }
    onClearFocusedTargetPreset?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedTargetPresetId]);

  const tables: DamageCatalogTables = useMemo(
    () => ({
      calcGraphs,
      reinforceParams,
      attackElementCorrect,
      statusEffects,
    }),
    [calcGraphs, reinforceParams, attackElementCorrect, statusEffects]
  );

  const attackResult = useMemo(() => {
    if (!selectedWeapon) return null;
    return calculateWeaponAttack(selectedWeapon, activeAttrs, {
      affinity,
      upgradeLevel,
      twoHanding: twoHandingStrength,
      ammoDamage: activeAmmo?.damage,
      ...tables,
    });
  }, [selectedWeapon, activeAttrs, affinity, upgradeLevel, twoHandingStrength, activeAmmo, tables]);

  const hitResult = useMemo(() => {
    if (!attackResult) return null;
    return calculateHitDamage({
      attack: attackResult,
      weapon: selectedWeapon,
      target: activeTarget,
      motionPresetId,
      customMvPercent,
      activeModifierIds,
    });
  }, [attackResult, selectedWeapon, activeTarget, motionPresetId, customMvPercent, activeModifierIds]);

  // Sub-panel tabs: Affinity Comparison / Build Weapon Ranker / Enemy Target / Spell Estimator
  const [inspectorTab, setInspectorTab] = useState<'affinities' | 'ranker' | 'target' | 'spells'>(
    'affinities'
  );

  useEffect(() => {
    if (attackResult?.isCatalyst && inspectorTab === 'affinities') {
      setInspectorTab('spells');
    } else if (attackResult && !attackResult.isCatalyst && inspectorTab === 'spells') {
      setInspectorTab('affinities');
    }
  }, [attackResult?.isCatalyst]);

  const affinityComparison = useMemo(() => {
    if (!selectedWeapon || inspectorTab !== 'affinities') return [];
    return compareWeaponAffinities({
      weapon: selectedWeapon,
      attributes: activeAttrs,
      upgradeLevel,
      twoHanding: twoHandingStrength,
      target: activeTarget,
      motionPresetId,
      customMvPercent,
      activeModifierIds,
      tables,
    });
  }, [
    selectedWeapon,
    inspectorTab,
    activeAttrs,
    upgradeLevel,
    twoHandingStrength,
    activeTarget,
    motionPresetId,
    customMvPercent,
    activeModifierIds,
    tables,
  ]);

  const [rankerCategory, setRankerCategory] = useState<string>('All');
  const [rankerMetOnly, setRankerMetOnly] = useState<boolean>(true);
  const rankedWeapons = useMemo(() => {
    if (inspectorTab !== 'ranker') return [];
    return rankWeaponsForBuild({
      weapons,
      attributes: activeAttrs,
      category: rankerCategory,
      twoHanding: twoHandingStrength,
      onlyMetRequirements: rankerMetOnly,
      target: activeTarget,
      motionPresetId,
      customMvPercent,
      activeModifierIds,
      tables,
      limit: 25,
    });
  }, [
    inspectorTab,
    weapons,
    activeAttrs,
    rankerCategory,
    twoHandingStrength,
    rankerMetOnly,
    activeTarget,
    motionPresetId,
    customMvPercent,
    activeModifierIds,
    tables,
  ]);

  // Spell estimator state
  const [selectedSpellPresetIdx, setSelectedSpellPresetIdx] = useState<number>(0);
  const [customSpellMv, setCustomSpellMv] = useState<number>(2.15);
  const [customSpellElement, setCustomSpellElement] = useState<DamageElementKey>('magic');
  const [spellSchoolBonusPct, setSpellSchoolBonusPct] = useState<number>(0);
  const [spellCharged, setSpellCharged] = useState<boolean>(false);

  const equippedSpellNames = useMemo(
    () =>
      character.equipmentSlots.spells
        .map((id) => (id !== null ? spells.find((s) => s.id === id) : undefined))
        .filter((s): s is SpellItem => Boolean(s)),
    [character.equipmentSlots.spells, spells]
  );

  const spellDamagePreview = useMemo(() => {
    if (!attackResult?.isCatalyst || attackResult.spellBuff === null) return null;
    // Detect equipped Graven/Canvas talismans
    const equippedTalismanNames = new Set(
      character.equipmentSlots.talismans
        .map((id) => (id !== null ? talismansById.get(id)?.name : undefined))
        .filter((n): n is string => Boolean(n))
    );
    let passiveMult = 1 + spellSchoolBonusPct / 100;
    if (attackResult.catalystKind === 'Sorcery') {
      if (equippedTalismanNames.has('Graven-Mass Talisman')) passiveMult *= 1.08;
      if (equippedTalismanNames.has('Graven-School Talisman')) passiveMult *= 1.04;
    } else if (attackResult.catalystKind === 'Incantation') {
      if (equippedTalismanNames.has("Flock's Canvas Talisman")) passiveMult *= 1.08;
      if (equippedTalismanNames.has("Faithful's Canvas Talisman")) passiveMult *= 1.04;
    }
    return calculateSpellCastDamage({
      spellBuff: attackResult.spellBuff,
      spellMultiplier: customSpellMv,
      element: customSpellElement,
      target: activeTarget,
      activeModifierIds,
      spellCategory: attackResult.catalystKind ?? 'Sorcery',
      isCharged: spellCharged,
      extraPassivesMultiplier: passiveMult,
    });
  }, [
    attackResult,
    character.equipmentSlots.talismans,
    talismansById,
    spellSchoolBonusPct,
    customSpellMv,
    customSpellElement,
    activeTarget,
    activeModifierIds,
    spellCharged,
  ]);

  const maxUpgrade = selectedWeapon ? getWeaponMaxUpgrade(selectedWeapon) : 0;
  const availableAffinities = selectedWeapon
    ? getWeaponAvailableAffinities(selectedWeapon)
    : (['standard'] as WeaponAffinityId[]);

  const adjustSandboxStat = (key: AttributeKey, delta: number) => {
    setStatMode('sandbox');
    setSandboxAttrs((prev) => ({
      ...prev,
      [key]: Math.max(1, Math.min(99, prev[key] + delta)),
    }));
  };

  if (loadingErdb && weapons.length === 0) {
    return (
      <div className="er-panel p-8 text-center text-sm text-[#969A98]">
        Loading ERDB Regulation 1.10.0 weapon scaling parameters...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Stat Basis, Two-Handing, Quick Target Selector */}
      <div className="er-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs uppercase tracking-wider text-[#B49A62]">Attribute Spread</span>
          <div className="flex items-center border border-[#665D4B] bg-[#111315] text-xs">
            <button
              type="button"
              onClick={() => setStatMode('current')}
              className={`px-3 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                statMode === 'current'
                  ? 'bg-[#34383A] text-[#B49A62]'
                  : 'text-[#81745A] hover:text-[#DDD9CC]'
              }`}
            >
              Current (Lv {calculateLevelFromAttributes(character.currentAttributes)})
            </button>
            <button
              type="button"
              onClick={() => setStatMode('planned')}
              className={`px-3 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                statMode === 'planned'
                  ? 'bg-[#34383A] text-[#B49A62]'
                  : 'text-[#81745A] hover:text-[#DDD9CC]'
              }`}
            >
              Planned (Lv {calculateLevelFromAttributes(character.plannedAttributes)})
            </button>
            <button
              type="button"
              onClick={() => setStatMode('sandbox')}
              className={`px-3 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                statMode === 'sandbox'
                  ? 'bg-[#34383A] text-[#B49A62]'
                  : 'text-[#81745A] hover:text-[#DDD9CC]'
              }`}
            >
              Sandbox (Lv {activeLevel})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={twoHandingStrength}
              onChange={onToggleTwoHanding}
              className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
            />
            <span>Two-Handed (1.5x STR)</span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-[#969A98]">Target:</span>
            <select
              value={targetPresetId}
              onChange={(e) => handleSelectTargetPreset(e.target.value)}
              aria-label="Target defense preset"
              className="px-2.5 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
            >
              {ENEMY_TARGET_PRESETS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value="custom">Custom Defense / Absorption</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Three-Column Calculator Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (4 cols): Weapon Selector, Affinity, Upgrade & Stat Sandbox */}
        <div className="lg:col-span-4 space-y-4">
          <div className="er-panel p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b er-divider pb-2">
              <span className="font-display text-sm text-[#B49A62]">Armament & Infusion</span>
              <span className="text-[11px] text-[#969A98]">ERDB Reg 1.10.0</span>
            </div>

            {/* Equipped Weapons Quick Switcher */}
            {equippedSlotWeapons.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#969A98]">Equipped Slots</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {equippedSlotWeapons.map(({ slotLabel, weapon }) => {
                    const active = selectedWeapon?.id === weapon.id;
                    return (
                      <button
                        key={`${slotLabel}-${weapon.id}`}
                        type="button"
                        onClick={() => setSelectedWeaponId(weapon.id)}
                        className={`px-2 py-1.5 text-left text-xs border transition-colors cursor-pointer truncate ${
                          active
                            ? 'border-[#B49A62] bg-[#34383A] text-[#DDD9CC]'
                            : 'border-[#665D4B]/70 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC] hover:border-[#81745A]'
                        }`}
                        title={weapon.name}
                      >
                        <span className="font-mono-num text-[#B49A62] mr-1.5">{slotLabel}</span>
                        <span>{weapon.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Catalog Search + Category + Selector */}
            <div className="space-y-2">
              <div className="text-[11px] text-[#969A98]">Browse All Armaments ({weapons.length})</div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={weaponCategoryFilter}
                  onChange={(e) => setWeaponCategoryFilter(e.target.value)}
                  aria-label="Filter armaments by category"
                  className="px-2 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                >
                  {weaponCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={weaponSearch}
                  onChange={(e) => setWeaponSearch(e.target.value)}
                  placeholder="Search weapon..."
                  aria-label="Search weapon"
                  className="px-2 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
                />
              </div>

              <select
                value={selectedWeapon?.id ?? ''}
                onChange={(e) => setSelectedWeaponId(Number(e.target.value))}
                aria-label="Select weapon"
                className="w-full px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
              >
                {filteredCatalogWeapons.length === 0 ? (
                  <option value="">No matching armaments</option>
                ) : (
                  filteredCatalogWeapons.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.category})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Selected Weapon Affinity + Upgrade Level */}
            {selectedWeapon && (
              <div className="pt-2 border-t er-divider space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 er-slot p-1 flex items-center justify-center shrink-0">
                    <ItemSilhouetteIcon
                      kind="rightHand"
                      category={selectedWeapon.category}
                      equipped
                      imageUrl={selectedWeapon.image}
                      alt={selectedWeapon.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm text-[#DDD9CC] truncate">
                      {affinity !== 'standard'
                        ? `${AFFINITY_LABEL_MAP[affinity]} ${selectedWeapon.name}`
                        : selectedWeapon.name}{' '}
                      {maxUpgrade > 0 && (
                        <span className="text-[#B49A62] font-mono-num">+{upgradeLevel}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#969A98]">
                      {selectedWeapon.category} · {selectedWeapon.upgradeMaterial}
                      {selectedWeapon.isDualBlade ? ' · Paired' : ''}
                    </div>
                  </div>
                </div>

                {/* Affinity Buttons */}
                {selectedWeapon.allowAshOfWar && availableAffinities.length > 1 && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#969A98]">Affinity</div>
                    <div className="grid grid-cols-4 gap-1">
                      {availableAffinities.map((affId) => {
                        const active = affinity === affId;
                        return (
                          <button
                            key={affId}
                            type="button"
                            onClick={() => handleChangeAffinity(affId)}
                            className={`px-1.5 py-1 text-[11px] border transition-colors cursor-pointer truncate ${
                              active
                                ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                                : 'border-[#665D4B]/60 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                            }`}
                          >
                            {AFFINITY_LABEL_MAP[affId]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Upgrade Level Slider + Presets */}
                {maxUpgrade > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#969A98]">Upgrade Level</span>
                      <span className="font-mono-num text-[#B49A62]">
                        +{upgradeLevel} / +{maxUpgrade}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxUpgrade}
                      value={upgradeLevel}
                      onChange={(e) => handleChangeUpgrade(Number(e.target.value))}
                      aria-label="Weapon upgrade level"
                      className="w-full accent-[#B49A62] cursor-pointer"
                    />
                    <div className="flex items-center gap-1">
                      {(maxUpgrade === 25 ? [0, 8, 12, 18, 24, 25] : [0, 4, 6, 9, 10]).map(
                        (lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => handleChangeUpgrade(lvl)}
                            className={`flex-1 py-0.5 text-[11px] font-mono-num border transition-colors cursor-pointer ${
                              upgradeLevel === lvl
                                ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                                : 'border-[#665D4B]/60 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                            }`}
                          >
                            +{lvl}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Bow / Crossbow Ammo Selector */}
                {isBowOrCrossbow && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#969A98]">Loaded Ammunition</div>
                    <select
                      value={selectedAmmoId ?? ''}
                      onChange={(e) =>
                        setSelectedAmmoId(e.target.value ? Number(e.target.value) : null)
                      }
                      aria-label="Select ammunition"
                      className="w-full px-2 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      <option value="">None (+0)</option>
                      {ammo.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.category})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Attribute Sandbox / Inspector */}
          <div className="er-panel p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b er-divider pb-2">
              <span className="font-display text-sm text-[#B49A62]">
                Scaling Attributes {statMode === 'sandbox' ? '(Sandbox)' : ''}
              </span>
              {statMode === 'sandbox' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatMode('current');
                    setSandboxAttrs({ ...character.currentAttributes });
                  }}
                  className="text-[11px] text-[#969A98] hover:text-[#B49A62] underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              {(['strength', 'dexterity', 'intelligence', 'faith', 'arcane'] as AttributeKey[]).map(
                (key) => {
                  const val = activeAttrs[key];
                  const isStr2H =
                    key === 'strength' &&
                    twoHandingStrength &&
                    !selectedWeapon?.isDualBlade;
                  const effVal = isStr2H ? Math.floor(val * 1.5) : val;
                  return (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span className="text-[#DDD9CC] w-24">
                        {ATTRIBUTE_METADATA[key].label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => adjustSandboxStat(key, -5)}
                          className="px-1.5 py-0.5 bg-[#111315] border border-[#665D4B]/70 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer font-mono-num"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustSandboxStat(key, -1)}
                          className="px-1.5 py-0.5 bg-[#111315] border border-[#665D4B]/70 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer font-mono-num"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={val}
                          onChange={(e) => {
                            const next = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                            setStatMode('sandbox');
                            setSandboxAttrs((prev) => ({ ...prev, [key]: next }));
                          }}
                          aria-label={`${ATTRIBUTE_METADATA[key].label} value`}
                          className="w-11 text-center py-0.5 bg-[#111315] border border-[#665D4B] font-mono-num text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                        />
                        <button
                          type="button"
                          onClick={() => adjustSandboxStat(key, 1)}
                          className="px-1.5 py-0.5 bg-[#111315] border border-[#665D4B]/70 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer font-mono-num"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustSandboxStat(key, 5)}
                          className="px-1.5 py-0.5 bg-[#111315] border border-[#665D4B]/70 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer font-mono-num"
                        >
                          +5
                        </button>
                      </div>
                      <span className="w-12 text-right font-mono-num text-[11px] text-[#969A98]">
                        {isStr2H ? `${effVal} 2H` : ''}
                      </span>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* Attack Motion & Buffs */}
          <div className="er-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b er-divider pb-2">
              <span className="font-display text-sm text-[#B49A62]">Attack & Buff Modifiers</span>
              <button
                type="button"
                onClick={() =>
                  setActiveModifierIds(
                    detectEquippedModifierIds(character.equipmentSlots.talismans, talismansById)
                  )
                }
                className="text-[11px] text-[#969A98] hover:text-[#B49A62] underline cursor-pointer"
              >
                Sync Talismans
              </button>
            </div>

            {/* Attack Type / Motion Value */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#969A98]">Attack Action</span>
                <span className="font-mono-num text-[#B49A62]">
                  MV {hitResult ? Math.round(hitResult.effectiveMotionValue) : 100}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={motionPresetId}
                  onChange={(e) => setMotionPresetId(e.target.value as AttackActionKind)}
                  aria-label="Attack motion preset"
                  className="px-2 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                >
                  {ATTACK_MOTION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {motionPresetId === 'custom' ? (
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={customMvPercent}
                    onChange={(e) =>
                      setCustomMvPercent(Math.max(10, Number(e.target.value) || 100))
                    }
                    aria-label="Custom motion value percentage"
                    className="px-2 py-1 bg-[#111315] border border-[#665D4B] text-xs font-mono-num text-[#DDD9CC]"
                  />
                ) : (
                  <div className="px-2 py-1 bg-[#111315]/60 border border-[#665D4B]/40 text-[11px] text-[#969A98] truncate flex items-center">
                    {ATTACK_MOTION_PRESETS.find((p) => p.id === motionPresetId)?.note}
                  </div>
                )}
              </div>
            </div>

            {/* Buff Toggles Grouped */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
              {(['aura', 'body', 'tear', 'talisman', 'weapon'] as const).map((slotGroup) => {
                const groupMods = DAMAGE_MODIFIERS.filter((m) => m.slot === slotGroup);
                const groupLabel =
                  slotGroup === 'aura'
                    ? 'Aura Buffs (Exclusive)'
                    : slotGroup === 'body'
                      ? 'Body Buffs (Exclusive)'
                      : slotGroup === 'tear'
                        ? 'Wondrous Physick Tears'
                        : slotGroup === 'talisman'
                          ? 'Damage Talismans'
                          : 'Weapon Consumables';
                return (
                  <div key={slotGroup} className="space-y-1">
                    <div className="text-[11px] text-[#81745A]">{groupLabel}</div>
                    <div className="space-y-1">
                      {groupMods.map((mod) => {
                        const checked = activeModifierIds.includes(mod.id);
                        return (
                          <label
                            key={mod.id}
                            className={`flex items-center justify-between gap-2 px-2 py-1 border cursor-pointer transition-colors ${
                              checked
                                ? 'border-[#B49A62]/80 bg-[#34383A]/70 text-[#DDD9CC]'
                                : 'border-[#665D4B]/40 bg-[#111315]/70 text-[#969A98] hover:text-[#DDD9CC]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModifier(mod.id)}
                                className="accent-[#B49A62] w-3 h-3 shrink-0 cursor-pointer"
                              />
                              <span className="truncate">{mod.name}</span>
                            </span>
                            <span className="text-[10px] text-[#81745A] shrink-0">
                              {mod.summary}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CENTER + RIGHT COLUMNS (8 cols): AR Breakdown, Hit Damage & Comparison Matrix */}
        <div className="lg:col-span-8 space-y-4">
          {/* Primary Output Summary Panel */}
          {attackResult && hitResult && (
            <div className="er-panel p-5 space-y-4">
              {/* Top Metric Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b er-divider pb-4">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#969A98]">
                    Total Attack Rating
                  </div>
                  <div className="font-mono-num text-2xl sm:text-3xl text-[#DDD9CC] mt-0.5">
                    {attackResult.displayAr}
                    {Math.round(hitResult.totalBuffedAr) > attackResult.displayAr && (
                      <span className="text-sm text-[#B49A62] ml-2">
                        → {Math.floor(hitResult.totalBuffedAr)} buffed
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono-num text-[#969A98] mt-0.5">
                    {Math.floor(attackResult.baseTotal)} Base +{' '}
                    <span className="text-[#B49A62]">
                      {Math.floor(attackResult.scalingTotal)} Scaling
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#969A98]">
                    {attackResult.isCatalyst ? `${attackResult.catalystKind} Scaling` : 'Estimated Hit Damage'}
                  </div>
                  {attackResult.isCatalyst ? (
                    <>
                      <div className="font-mono-num text-2xl sm:text-3xl text-[#B49A62] mt-0.5">
                        {attackResult.spellBuff}
                      </div>
                      <div className="text-xs font-mono-num text-[#969A98] mt-0.5">
                        Spell Buff ({attackResult.spellBuffRaw?.toFixed(2)})
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-mono-num text-2xl sm:text-3xl text-[#B49A62] mt-0.5">
                        {hitResult.totalDamage}
                      </div>
                      <div className="text-xs font-mono-num text-[#969A98] mt-0.5">
                        vs {activeTarget.name} ·{' '}
                        {Math.round(hitResult.defenseMitigationRatio * 100)}% of raw MV
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#969A98]">
                    Attribute Requirements
                  </div>
                  <div
                    className={`font-display text-base mt-1 ${
                      attackResult.requirementsMet ? 'text-[#DDD9CC]' : 'text-[#c47a74]'
                    }`}
                  >
                    {attackResult.requirementsMet ? 'Requirements Met' : 'Unmet (-40% Base, 0 Scale)'}
                  </div>
                  {!attackResult.requirementsMet ? (
                    <div className="text-xs text-[#c47a74] font-mono-num mt-0.5">
                      Needs{' '}
                      {attackResult.missingRequirements
                        .map((m) => `${m.label} ${m.required} (${m.current})`)
                        .join(', ')}
                    </div>
                  ) : (
                    <div className="text-xs text-[#969A98] mt-0.5">
                      {attackResult.twoHandingApplied
                        ? `2H Effective STR: ${attackResult.effectiveStrength}`
                        : `1H Effective STR: ${attackResult.effectiveStrength}`}
                    </div>
                  )}
                </div>
              </div>

              {/* Elemental AR & Hit Damage Table */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-7 space-y-2">
                  <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                    Damage Type Breakdown
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b er-divider text-[#969A98] text-left">
                        <th className="py-1 font-normal">Type</th>
                        <th className="py-1 font-normal text-right">Base</th>
                        <th className="py-1 font-normal text-right">Scaling</th>
                        <th className="py-1 font-normal text-right">AR</th>
                        <th className="py-1 font-normal text-right">Buffed</th>
                        <th className="py-1 font-normal text-right">Hit Dmg</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono-num">
                      {DAMAGE_ELEMENT_KEYS.map((key) => {
                        const el = attackResult.elements[key];
                        const buffed = hitResult.buffedAr[key];
                        const hitDmg = hitResult.damageByElement[key];
                        const inactive = el.total === 0 && buffed === 0;
                        return (
                          <tr
                            key={key}
                            className={`border-b border-[#665D4B]/25 ${
                              inactive ? 'text-[#81745A]/60' : 'text-[#DDD9CC]'
                            }`}
                          >
                            <td className="py-1.5 font-sans">{ELEMENT_LABELS[key]}</td>
                            <td className="py-1.5 text-right">{el.base.toFixed(1)}</td>
                            <td className="py-1.5 text-right text-[#B49A62]">
                              {el.scaling > 0 ? `+${el.scaling.toFixed(1)}` : '0.0'}
                            </td>
                            <td className="py-1.5 text-right font-semibold">
                              {Math.floor(el.total)}
                            </td>
                            <td className="py-1.5 text-right">{Math.floor(buffed)}</td>
                            <td className="py-1.5 text-right text-[#B49A62]">
                              {Math.floor(hitDmg)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Per-Stat Scaling Contribution & Status Buildup */}
                <div className="md:col-span-5 space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                      Attribute Scaling (+{upgradeLevel})
                    </div>
                    <div className="space-y-1 text-xs">
                      {(
                        [
                          ['strength', 'Strength'],
                          ['dexterity', 'Dexterity'],
                          ['intelligence', 'Intelligence'],
                          ['faith', 'Faith'],
                          ['arcane', 'Arcane'],
                        ] as const
                      ).map(([statKey, label]) => {
                        const grade = attackResult.scalingGrades[statKey];
                        const coeff = attackResult.effectiveScaling[statKey];
                        const totalStatContrib = DAMAGE_ELEMENT_KEYS.reduce(
                          (sum, ek) => sum + attackResult.elements[ek].byStat[statKey],
                          0
                        );
                        return (
                          <div
                            key={statKey}
                            className="flex items-center justify-between py-0.5 border-b border-[#665D4B]/20"
                          >
                            <span className="text-[#969A98]">{label}</span>
                            <div className="flex items-center gap-3 font-mono-num">
                              <span className="text-[11px] text-[#81745A]">
                                {(coeff * 100).toFixed(0)}
                              </span>
                              <span
                                className={`w-4 text-center font-semibold ${
                                  grade === '-' ? 'text-[#81745A]' : 'text-[#B49A62]'
                                }`}
                              >
                                {grade}
                              </span>
                              <span className="w-16 text-right text-[#DDD9CC]">
                                {totalStatContrib > 0 ? `+${totalStatContrib.toFixed(1)}` : '-'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Status Buildup */}
                  <div className="space-y-1.5">
                    <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                      Passive Status Buildup
                    </div>
                    {(() => {
                      const activeStatuses = (
                        [
                          ['blood', 'Hemorrhage (Bleed)'],
                          ['frost', 'Frostbite'],
                          ['poison', 'Poison'],
                          ['scarletRot', 'Scarlet Rot'],
                          ['sleep', 'Sleep'],
                          ['madness', 'Madness'],
                        ] as const
                      ).filter(([k]) => attackResult.statusBuildup[k] > 0);
                      if (activeStatuses.length === 0) {
                        return <div className="text-xs text-[#81745A]">None</div>;
                      }
                      return (
                        <div className="space-y-1 text-xs">
                          {activeStatuses.map(([k, label]) => (
                            <div key={k} className="flex items-center justify-between">
                              <span className="text-[#DDD9CC]">{label}</span>
                              <span className="font-mono-num text-[#B49A62] font-semibold">
                                {attackResult.statusBuildup[k]}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Interactive Workbench Tabs */}
          <div className="er-panel p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b er-divider pb-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'affinities', label: 'Affinity Optimizer' },
                    { id: 'ranker', label: 'Best Weapons for Build' },
                    { id: 'target', label: 'Target Defense & Absorption' },
                    { id: 'spells', label: 'Spell Damage Estimator' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorTab(tab.id)}
                    className={`px-3 py-1 text-xs font-display tracking-wide border-b-2 transition-colors cursor-pointer ${
                      inspectorTab === tab.id
                        ? 'border-[#B49A62] text-[#DDD9CC] bg-[#34383A]/80'
                        : 'border-transparent text-[#81745A] hover:text-[#DDD9CC]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#969A98]">
                {inspectorTab === 'affinities' &&
                  `Comparing all infusions at +${upgradeLevel} vs ${activeTarget.name}`}
                {inspectorTab === 'ranker' && 'Top max-upgrade weapons for active stats'}
                {inspectorTab === 'target' && activeTarget.note}
                {inspectorTab === 'spells' && 'Estimates Sorcery / Incantation hit damage'}
              </span>
            </div>

            {/* TAB 1: Affinity Comparison Matrix */}
            {inspectorTab === 'affinities' && selectedWeapon && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b er-divider text-[#969A98] text-left">
                      <th className="py-1.5 font-normal">Affinity</th>
                      <th className="py-1.5 font-normal">Scaling</th>
                      <th className="py-1.5 font-normal text-right">Phys</th>
                      <th className="py-1.5 font-normal text-right">Elem</th>
                      <th className="py-1.5 font-normal text-right">Total AR</th>
                      <th className="py-1.5 font-normal text-right">Status</th>
                      <th className="py-1.5 font-normal text-right">Hit Dmg</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-num">
                    {affinityComparison.map((row) => {
                      const isCurrent = row.affinity === affinity;
                      const physAr = Math.floor(row.attack.elements.physical.total);
                      const elemAr = Math.floor(
                        row.attack.elements.magic.total +
                          row.attack.elements.fire.total +
                          row.attack.elements.lightning.total +
                          row.attack.elements.holy.total
                      );
                      const statusSummary = [
                        row.attack.statusBuildup.blood > 0
                          ? `Bld ${row.attack.statusBuildup.blood}`
                          : '',
                        row.attack.statusBuildup.frost > 0
                          ? `Frst ${row.attack.statusBuildup.frost}`
                          : '',
                        row.attack.statusBuildup.poison > 0
                          ? `Psn ${row.attack.statusBuildup.poison}`
                          : '',
                        row.attack.statusBuildup.scarletRot > 0
                          ? `Rot ${row.attack.statusBuildup.scarletRot}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' / ');
                      const gradeSummary = (
                        [
                          ['S', row.attack.scalingGrades.strength],
                          ['D', row.attack.scalingGrades.dexterity],
                          ['I', row.attack.scalingGrades.intelligence],
                          ['F', row.attack.scalingGrades.faith],
                          ['A', row.attack.scalingGrades.arcane],
                        ] as const
                      )
                        .filter(([, g]) => g !== '-')
                        .map(([k, g]) => `${k}:${g}`)
                        .join(' ');
                      return (
                        <tr
                          key={row.affinity}
                          onClick={() => handleChangeAffinity(row.affinity)}
                          className={`border-b border-[#665D4B]/25 cursor-pointer transition-colors ${
                            isCurrent
                              ? 'bg-[#34383A]/85 text-[#DDD9CC]'
                              : 'text-[#DDD9CC] hover:bg-[#34383A]/40'
                          }`}
                        >
                          <td className="py-1.5 font-sans">
                            <span className={isCurrent ? 'text-[#B49A62] font-semibold' : ''}>
                              {row.label}
                            </span>
                          </td>
                          <td className="py-1.5 text-[11px] text-[#969A98]">
                            {gradeSummary || '-'}
                          </td>
                          <td className="py-1.5 text-right">{physAr}</td>
                          <td className="py-1.5 text-right text-[#969A98]">{elemAr || '-'}</td>
                          <td className="py-1.5 text-right font-semibold">
                            {row.attack.displayAr}
                          </td>
                          <td className="py-1.5 text-right text-[11px] text-[#969A98]">
                            {statusSummary || '-'}
                          </td>
                          <td className="py-1.5 text-right text-[#B49A62] font-semibold">
                            {row.hitDamage}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 2: Build Weapon / Catalyst Ranker */}
            {inspectorTab === 'ranker' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[#969A98]">Category:</span>
                    <select
                      value={rankerCategory}
                      onChange={(e) => setRankerCategory(e.target.value)}
                      aria-label="Ranker category"
                      className="px-2 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                    >
                      {weaponCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rankerMetOnly}
                      onChange={(e) => setRankerMetOnly(e.target.checked)}
                      className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Only Weapons Meeting Requirements</span>
                  </label>
                </div>

                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[#202326]">
                      <tr className="border-b er-divider text-[#969A98] text-left">
                        <th className="py-1.5 font-normal">#</th>
                        <th className="py-1.5 font-normal">Armament</th>
                        <th className="py-1.5 font-normal">Best Affinity</th>
                        <th className="py-1.5 font-normal text-right">AR / Buff</th>
                        <th className="py-1.5 font-normal text-right">Hit Dmg</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono-num">
                      {rankedWeapons.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center font-sans text-[#969A98]">
                            No armaments in this category meet your current attributes.
                          </td>
                        </tr>
                      ) : (
                        rankedWeapons.map((row, idx) => (
                          <tr
                            key={`${row.weapon.id}-${row.bestAffinity}`}
                            onClick={() => {
                              setSelectedWeaponId(row.weapon.id);
                              setAffinity(row.bestAffinity);
                              setUpgradeLevel(getWeaponMaxUpgrade(row.weapon));
                              onUpdateWeaponConfig(row.weapon.id, {
                                affinity: row.bestAffinity,
                                upgradeLevel: getWeaponMaxUpgrade(row.weapon),
                              });
                            }}
                            className="border-b border-[#665D4B]/25 text-[#DDD9CC] hover:bg-[#34383A]/50 cursor-pointer transition-colors"
                          >
                            <td className="py-1.5 text-[#81745A]">{idx + 1}</td>
                            <td className="py-1.5 font-sans">
                              <span>{row.weapon.name}</span>
                              <span className="text-[11px] text-[#969A98] ml-2">
                                {row.weapon.category} +{row.attack.maxUpgradeLevel}
                              </span>
                            </td>
                            <td className="py-1.5 font-sans text-[#969A98]">
                              {row.bestAffinityLabel}
                            </td>
                            <td className="py-1.5 text-right">
                              {row.attack.isCatalyst
                                ? `${row.attack.spellBuff} SB`
                                : row.attack.displayAr}
                            </td>
                            <td className="py-1.5 text-right text-[#B49A62] font-semibold">
                              {row.attack.isCatalyst ? '-' : row.hitDamage}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: Enemy Defense & Absorption Editor */}
            {inspectorTab === 'target' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {ENEMY_TARGET_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectTargetPreset(preset.id)}
                      className={`px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                        targetPresetId === preset.id
                          ? 'border-[#B49A62] bg-[#34383A] text-[#DDD9CC]'
                          : 'border-[#665D4B]/60 bg-[#111315] text-[#969A98] hover:text-[#DDD9CC]'
                      }`}
                    >
                      <div className="font-medium text-[#DDD9CC] truncate">{preset.name}</div>
                      <div className="text-[10px] text-[#81745A] truncate mt-0.5">
                        Def {preset.defense.physical} · Phys {preset.absorption.physical}%
                      </div>
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t er-divider">
                  <div className="text-[#969A98] mb-2">
                    Fine-tune Enemy Defense & Absorption % (switches to Custom Target)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {DAMAGE_ELEMENT_KEYS.map((key) => (
                      <div
                        key={key}
                        className="p-2 bg-[#111315] border border-[#665D4B]/60 space-y-1.5"
                      >
                        <div className="text-[#B49A62] font-medium">{ELEMENT_LABELS[key]}</div>
                        <label className="flex items-center justify-between gap-2 text-[11px] text-[#969A98]">
                          <span>Defense</span>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={activeTarget.defense[key]}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setTargetPresetId('custom');
                              setCustomTarget((prev) => ({
                                ...prev,
                                defense: { ...prev.defense, [key]: val },
                              }));
                            }}
                            className="w-14 px-1.5 py-0.5 bg-[#202326] border border-[#665D4B] font-mono-num text-[#DDD9CC] text-right"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-[11px] text-[#969A98]">
                          <span>Absorb %</span>
                          <input
                            type="number"
                            min={-100}
                            max={100}
                            value={activeTarget.absorption[key]}
                            onChange={(e) => {
                              const val = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
                              setTargetPresetId('custom');
                              setCustomTarget((prev) => ({
                                ...prev,
                                absorption: { ...prev.absorption, [key]: val },
                              }));
                            }}
                            className="w-14 px-1.5 py-0.5 bg-[#202326] border border-[#665D4B] font-mono-num text-[#DDD9CC] text-right"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Spell Damage Estimator */}
            {inspectorTab === 'spells' && (
              <div className="space-y-3 text-xs">
                {!attackResult?.isCatalyst ? (
                  <div className="py-4 space-y-2 text-[#969A98]">
                    <div>
                      Select a <span className="text-[#DDD9CC]">Glintstone Staff</span> or{' '}
                      <span className="text-[#DDD9CC]">Sacred Seal</span> on the left to calculate
                      Sorcery / Incantation Spell Buff and spell hit damage.
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {weapons
                        .filter(
                          (w) => w.category === 'Glintstone Staff' || w.category === 'Sacred Seal'
                        )
                        .slice(0, 6)
                        .map((catW) => (
                          <button
                            key={catW.id}
                            type="button"
                            onClick={() => setSelectedWeaponId(catW.id)}
                            className="px-2.5 py-1 bg-[#111315] border border-[#665D4B] hover:border-[#B49A62] text-[#DDD9CC] cursor-pointer"
                          >
                            {catW.name}
                          </button>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <label className="space-y-1">
                        <span className="text-[#969A98]">Spell Motion Preset</span>
                        <select
                          value={selectedSpellPresetIdx}
                          onChange={(e) => {
                            const idx = Number(e.target.value);
                            setSelectedSpellPresetIdx(idx);
                            const preset = COMMON_SPELL_MULTIPLIERS[idx];
                            if (preset) {
                              setCustomSpellMv(preset.mv);
                              setCustomSpellElement(preset.element);
                              setSpellCharged(Boolean(preset.charged));
                            }
                          }}
                          className="w-full px-2 py-1 bg-[#111315] border border-[#665D4B] text-[#DDD9CC]"
                        >
                          {COMMON_SPELL_MULTIPLIERS.map((sp, i) => (
                            <option key={sp.label} value={i}>
                              {sp.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[#969A98]">Spell Multiplier (x Spell Buff)</span>
                        <input
                          type="number"
                          step={0.05}
                          min={0.2}
                          max={20}
                          value={customSpellMv}
                          onChange={(e) =>
                            setCustomSpellMv(Math.max(0.2, Number(e.target.value) || 1))
                          }
                          className="w-full px-2 py-1 bg-[#111315] border border-[#665D4B] font-mono-num text-[#DDD9CC]"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-[#969A98]">Spell Element</span>
                        <select
                          value={customSpellElement}
                          onChange={(e) =>
                            setCustomSpellElement(e.target.value as DamageElementKey)
                          }
                          className="w-full px-2 py-1 bg-[#111315] border border-[#665D4B] text-[#DDD9CC]"
                        >
                          {DAMAGE_ELEMENT_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {ELEMENT_LABELS[k]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[#969A98]">School / Offhand Bonus %</span>
                        <select
                          value={spellSchoolBonusPct}
                          onChange={(e) => setSpellSchoolBonusPct(Number(e.target.value))}
                          className="w-full px-2 py-1 bg-[#111315] border border-[#665D4B] text-[#DDD9CC]"
                        >
                          <option value={0}>None (+0%)</option>
                          <option value={10}>+10% (Godslayer / Golden Order)</option>
                          <option value={15}>+15% (Gravel Stone / Dragon / Carian)</option>
                          <option value={20}>+20% (Giant&apos;s Seal / Azur)</option>
                          <option value={30}>+30% (Meteorite / Staff of Loss)</option>
                        </select>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 p-3 bg-[#111315] border border-[#665D4B]/70">
                      <div className="space-y-0.5">
                        <div className="text-[#969A98]">
                          Active Catalyst:{' '}
                          <span className="text-[#DDD9CC]">{selectedWeapon?.name}</span> ·{' '}
                          <span className="font-mono-num text-[#B49A62]">
                            {attackResult.spellBuff} Spell Buff
                          </span>
                        </div>
                        {equippedSpellNames.length > 0 && (
                          <div className="text-[11px] text-[#81745A]">
                            Memorized: {equippedSpellNames.map((s) => s.name).join(', ')}
                          </div>
                        )}
                      </div>

                      {spellDamagePreview && (
                        <div className="text-right font-mono-num">
                          <div className="text-[11px] text-[#969A98]">
                            Raw Spell Power: {spellDamagePreview.rawPower}
                          </div>
                          <div className="text-xl text-[#B49A62] font-semibold">
                            {spellDamagePreview.mitigatedDamage} Dmg{' '}
                            <span className="text-xs font-sans font-normal text-[#969A98]">
                              vs {activeTarget.name}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
