import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';
import { BossDirectoryView } from './components/BossDirectoryView';
import { BuildOverviewView } from './components/BuildOverviewView';
import { DamageCalculatorView } from './components/DamageCalculatorView';
import { EldenRingAssistant } from './components/EldenRingAssistant';
import { EquipmentSlotMenuView } from './components/EquipmentSlotMenuView';
import { LevelUpMenuView } from './components/LevelUpMenuView';
import { MaterialsGuideView } from './components/MaterialsGuideView';
import { SavedBuildsView } from './components/SavedBuildsView';
import { StatusMenuView } from './components/StatusMenuView';
import { WorldMapView } from './components/WorldMapView';
import { calculateLevelFromAttributes, getStartingClass } from './data/startingClasses';
import { fetchErBossDatabase } from './services/bossClient';
import { fetchErdbCatalog, fetchErItemLocations } from './services/erdbClient';
import { fetchErMaterialsDatabase } from './services/materialsClient';
import { fetchErQuestlines } from './services/questlinesClient';
import {
  AmmoItem,
  AppSettings,
  ArmorItem,
  AttackElementCorrectRow,
  Attributes,
  BossRecord,
  CalcCorrectGraphRow,
  CharacterProfile,
  EquipmentSlots,
  ErItemLocationsData,
  MaterialRecord,
  MenuTab,
  ProgressionMilestone,
  ProgressionPlan,
  QuestlineRecord,
  QuickItem,
  ReinforceLevelRow,
  SpellItem,
  StatusBuildupValues,
  TalismanItem,
  WeaponItem,
  WeaponUpgradeConfig,
  WorkspaceBackup,
} from './types/character';
import { ErdbCatalogMaps, buildBossesByItemKeyMap } from './utils/bossIndex';
import { DEFAULT_CALC_GRAPHS } from './utils/derivedStats';
import {
  ImportResult,
  createEmptyWorkspace,
  exportCharacterToJson,
  exportWorkspaceToJson,
  getBackupSnapshotMeta,
  loadWorkspace,
  restoreBackupSnapshot,
  saveBackupSnapshot,
  saveWorkspace,
} from './utils/persistence';
import {
  cloneCharacterProfile,
  createNewCharacter,
  syncEquippedIdsFromSlots,
} from './utils/validation';

function downloadJsonFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const MENU_TABS: Array<{ id: MenuTab; label: string }> = [
  { id: 'status', label: 'Status' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'bosses', label: 'Bosses' },
  { id: 'materials', label: 'Materials' },
  { id: 'damage', label: 'Damage Calc' },
  { id: 'map', label: 'Map' },
  { id: 'levelup', label: 'Level Up' },
  { id: 'overview', label: 'Build Overview' },
  { id: 'builds', label: 'Saved Builds' },
];

function parseBossHash(hash: string): { tab: 'bosses'; bossId: string | null } | null {
  const cleaned = hash.replace(/^#/, '');
  if (cleaned === 'bosses' || cleaned === 'bosses/') {
    return { tab: 'bosses', bossId: null };
  }
  if (cleaned.startsWith('bosses/')) {
    const id = decodeURIComponent(cleaned.slice('bosses/'.length).trim());
    return { tab: 'bosses', bossId: id || null };
  }
  return null;
}

export default function App() {
  const initialLoad = useMemo(() => loadWorkspace(), []);
  const [workspace, setWorkspace] = useState<WorkspaceBackup>(() => {
    if (initialLoad.workspace.characters.length > 0 || initialLoad.error) {
      return initialLoad.workspace;
    }
    const starter = createNewCharacter({
      name: 'Tarnished Knight',
      startingClassId: 'vagabond',
      targetLevel: 150,
      goals: 'Balanced Strength / Faith knight build for Leyndell and beyond.',
      notes: 'Prioritize 40 Vigor early, then build Strength and Faith toward 150.',
      tags: ['Strength', 'Faith', 'PvE'],
    });
    const seeded: WorkspaceBackup = {
      ...createEmptyWorkspace(),
      activeCharacterId: starter.id,
      characters: [starter],
    };
    saveWorkspace(seeded);
    return seeded;
  });

  const initialBossHash = useMemo(
    () => (typeof window !== 'undefined' ? parseBossHash(window.location.hash) : null),
    []
  );
  const [activeTab, setActiveTab] = useState<MenuTab>(initialBossHash ? 'bosses' : 'equipment');
  const [selectedBossId, setSelectedBossId] = useState<string | null>(
    initialBossHash?.bossId ?? null
  );
  const [focusedDamagePresetId, setFocusedDamagePresetId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    initialLoad.workspace.exportedAt || null
  );
  const [storageError, setStorageError] = useState<string | null>(initialLoad.error);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [backupMeta, setBackupMeta] = useState(() => getBackupSnapshotMeta());

  // Full ERDB catalog state
  const [weapons, setWeapons] = useState<WeaponItem[]>([]);
  const [armor, setArmor] = useState<ArmorItem[]>([]);
  const [talismans, setTalismans] = useState<TalismanItem[]>([]);
  const [ammo, setAmmo] = useState<AmmoItem[]>([]);
  const [spells, setSpells] = useState<SpellItem[]>([]);
  const [tools, setTools] = useState<QuickItem[]>([]);
  const [calcGraphs, setCalcGraphs] =
    useState<Record<number, CalcCorrectGraphRow>>(DEFAULT_CALC_GRAPHS);
  const [reinforceParams, setReinforceParams] = useState<Record<number, ReinforceLevelRow>>({});
  const [attackElementCorrect, setAttackElementCorrect] = useState<
    Record<number, AttackElementCorrectRow>
  >({});
  const [statusEffects, setStatusEffects] = useState<Record<number, StatusBuildupValues>>({});
  const [erdbLoading, setErdbLoading] = useState(true);
  const [erdbError, setErdbError] = useState<string | null>(null);
  const [erdbRepo, setErdbRepo] = useState('https://github.com/EldenRingDatabase/erdb');
  const [erdbVersion, setErdbVersion] = useState('1.10.0');

  // Map locations state
  const [locationsData, setLocationsData] = useState<ErItemLocationsData | null>(null);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState<string | null>(null);
  const [focusedMapItemKey, setFocusedMapItemKey] = useState<string | null>(null);

  // Boss database state
  const [bosses, setBosses] = useState<BossRecord[]>([]);
  const [bossesLoading, setBossesLoading] = useState(true);
  const [bossesError, setBossesError] = useState<string | null>(null);

  // Materials & Bell Bearings database state
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [materialsError, setMaterialsError] = useState<string | null>(null);

  // NPC questlines database state (used by Elden Ring Assistant)
  const [questlines, setQuestlines] = useState<QuestlineRecord[]>([]);

  const activeCharacter = useMemo(
    () =>
      workspace.characters.find((c) => c.id === workspace.activeCharacterId) ||
      workspace.characters[0] ||
      null,
    [workspace.characters, workspace.activeCharacterId]
  );

  const loadErdbData = useCallback(async (forceRefresh = false) => {
    setErdbLoading(true);
    setErdbError(null);
    try {
      const catalog = await fetchErdbCatalog(forceRefresh);
      setWeapons(catalog.weapons);
      setArmor(catalog.armor);
      setTalismans(catalog.talismans);
      setAmmo(catalog.ammo);
      setSpells(catalog.spells);
      setTools(catalog.tools);
      if (catalog.calcGraphs && Object.keys(catalog.calcGraphs).length > 0) {
        setCalcGraphs(catalog.calcGraphs);
      }
      if (catalog.reinforceParams) setReinforceParams(catalog.reinforceParams);
      if (catalog.attackElementCorrect) setAttackElementCorrect(catalog.attackElementCorrect);
      if (catalog.statusEffects) setStatusEffects(catalog.statusEffects);
      setErdbRepo(catalog.sourceRepo);
      setErdbVersion(catalog.regulationVersion);
    } catch (err) {
      setErdbError(
        err instanceof Error ? err.message : 'Unable to fetch data from ERDB repository.'
      );
    } finally {
      setErdbLoading(false);
    }
  }, []);

  const loadBossData = useCallback(async (forceRefresh = false) => {
    setBossesLoading(true);
    setBossesError(null);
    try {
      const db = await fetchErBossDatabase(forceRefresh);
      setBosses(db.bosses);
    } catch (err) {
      setBossesError(
        err instanceof Error ? err.message : 'Unable to load boss database.'
      );
    } finally {
      setBossesLoading(false);
    }
  }, []);

  const loadMaterialsData = useCallback(async (forceRefresh = false) => {
    setMaterialsLoading(true);
    setMaterialsError(null);
    try {
      const db = await fetchErMaterialsDatabase(forceRefresh);
      setMaterials(db.items);
    } catch (err) {
      setMaterialsError(
        err instanceof Error ? err.message : 'Unable to load materials database.'
      );
    } finally {
      setMaterialsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadErdbData(false);
    loadBossData(false);
    loadMaterialsData(false);
    fetchErQuestlines(false)
      .then((data) => setQuestlines(data.questlines))
      .catch(() => {
        // Non-fatal: assistant still works with bosses, materials, gear, and active build.
      });
    setLocationsLoading(true);
    fetchErItemLocations()
      .then((data) => {
        setLocationsData(data);
        setLocationsError(null);
      })
      .catch((err) => {
        setLocationsError(err instanceof Error ? err.message : 'Unable to load map coordinates.');
      })
      .finally(() => setLocationsLoading(false));
  }, [loadErdbData, loadBossData, loadMaterialsData]);

  // Keep #bosses and #bosses/<id> synced for direct links and Back/Forward navigation.
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseBossHash(window.location.hash);
      if (parsed) {
        setActiveTab('bosses');
        setSelectedBossId(parsed.bossId);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectBoss = useCallback((bossId: string | null) => {
    setSelectedBossId(bossId);
    setActiveTab('bosses');
    if (typeof window !== 'undefined') {
      const targetHash = bossId ? `#bosses/${encodeURIComponent(bossId)}` : '#bosses';
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  }, []);

  const handleSelectTab = useCallback((tab: MenuTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      if (tab === 'bosses') {
        const targetHash = selectedBossId
          ? `#bosses/${encodeURIComponent(selectedBossId)}`
          : '#bosses';
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, '', targetHash);
        }
      } else if (parseBossHash(window.location.hash)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, [selectedBossId]);

  const catalogMaps = useMemo<ErdbCatalogMaps>(
    () => ({
      weaponsById: new Map(weapons.map((w) => [w.id, w])),
      armorById: new Map(armor.map((a) => [a.id, a])),
      talismansById: new Map(talismans.map((t) => [t.id, t])),
      spellsById: new Map(spells.map((s) => [s.id, s])),
      ammoById: new Map(ammo.map((a) => [a.id, a])),
      toolsById: new Map(tools.map((q) => [q.id, q])),
    }),
    [weapons, armor, talismans, spells, ammo, tools]
  );

  const bossesByItemKey = useMemo(
    () => buildBossesByItemKeyMap(bosses),
    [bosses]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const commitWorkspaceUpdate = useCallback(
    (updater: (prev: WorkspaceBackup) => WorkspaceBackup) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (next.settings.autoSave) {
          const res = saveWorkspace(next);
          if (res.ok) {
            setLastSavedAt(res.savedAt);
            setHasUnsavedChanges(false);
            setStorageError(null);
          } else {
            setHasUnsavedChanges(true);
            setStorageError(res.error || 'Auto-save failed.');
          }
        } else {
          setHasUnsavedChanges(true);
        }
        return next;
      });
    },
    []
  );

  const handleManualSave = useCallback(() => {
    const res = saveWorkspace(workspace);
    if (res.ok) {
      setLastSavedAt(res.savedAt);
      setHasUnsavedChanges(false);
      setStorageError(null);
      showToast('Character profiles saved locally.');
    } else {
      setStorageError(res.error || 'Failed to save workspace.');
    }
  }, [workspace, showToast]);

  const updateActiveCharacter = useCallback(
    (transform: (char: CharacterProfile) => CharacterProfile) => {
      if (!activeCharacter) return;
      commitWorkspaceUpdate((prev) => ({
        ...prev,
        characters: prev.characters.map((c) =>
          c.id === activeCharacter.id
            ? { ...transform(c), updatedAt: new Date().toISOString() }
            : c
        ),
      }));
    },
    [activeCharacter, commitWorkspaceUpdate]
  );

  const handleSelectCharacter = (id: string) => {
    commitWorkspaceUpdate((prev) => ({ ...prev, activeCharacterId: id }));
  };

  const handleCreateCharacter = (character: CharacterProfile) => {
    commitWorkspaceUpdate((prev) => ({
      ...prev,
      activeCharacterId: character.id,
      characters: [character, ...prev.characters],
    }));
    setActiveTab('status');
    showToast(`Created "${character.name}".`);
  };

  const handleRenameCharacter = (id: string, newName: string) => {
    commitWorkspaceUpdate((prev) => ({
      ...prev,
      characters: prev.characters.map((c) =>
        c.id === id ? { ...c, name: newName, updatedAt: new Date().toISOString() } : c
      ),
    }));
    showToast(`Renamed character to "${newName}".`);
  };

  const handleDuplicateCharacter = (id: string) => {
    const source = workspace.characters.find((c) => c.id === id);
    if (!source) return;
    const copy = cloneCharacterProfile(source);
    commitWorkspaceUpdate((prev) => ({
      ...prev,
      activeCharacterId: copy.id,
      characters: [copy, ...prev.characters],
    }));
    showToast(`Duplicated "${source.name}".`);
  };

  const handleDeleteCharacter = (id: string) => {
    commitWorkspaceUpdate((prev) => {
      const remaining = prev.characters.filter((c) => c.id !== id);
      const nextActive =
        prev.activeCharacterId === id ? remaining[0]?.id ?? null : prev.activeCharacterId;
      return {
        ...prev,
        activeCharacterId: nextActive,
        characters: remaining,
      };
    });
    showToast('Deleted character profile.');
  };

  const handleUpdateAttributes = (
    nextCurrent: Attributes,
    nextPlanned: Attributes,
    nextTargetLevel: number
  ) => {
    updateActiveCharacter((char) => ({
      ...char,
      currentAttributes: nextCurrent,
      plannedAttributes: nextPlanned,
      targetLevel: nextTargetLevel,
    }));
  };

  const handleCommitLevelUp = (label: string, note: string) => {
    updateActiveCharacter((char) => {
      const nextLevel = calculateLevelFromAttributes(char.plannedAttributes);
      const milestone: ProgressionMilestone = {
        id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label,
        level: nextLevel,
        attributes: { ...char.plannedAttributes },
        note,
        recordedAt: new Date().toISOString(),
        kind: 'recorded',
      };
      return {
        ...char,
        currentAttributes: { ...char.plannedAttributes },
        targetLevel: Math.max(char.targetLevel, nextLevel),
        progressionHistory: [...char.progressionHistory, milestone],
      };
    });
  };

  const handleUpdateEquipmentSlots = (nextSlots: EquipmentSlots) => {
    const synced = syncEquippedIdsFromSlots(nextSlots);
    updateActiveCharacter((char) => ({
      ...char,
      equipmentSlots: nextSlots,
      equippedWeaponIds: synced.equippedWeaponIds,
      equippedSpellIds: synced.equippedSpellIds,
    }));
  };

  const handleRecordMilestone = (milestone: ProgressionMilestone, applyToCurrent: boolean) => {
    updateActiveCharacter((char) => ({
      ...char,
      currentAttributes: applyToCurrent ? { ...milestone.attributes } : char.currentAttributes,
      progressionHistory: [...char.progressionHistory, milestone],
    }));
  };

  const handleUpdateMilestoneNote = (milestoneId: string, note: string) => {
    updateActiveCharacter((char) => ({
      ...char,
      progressionHistory: char.progressionHistory.map((m) =>
        m.id === milestoneId ? { ...m, note } : m
      ),
    }));
  };

  const handleSavePlan = (plan: ProgressionPlan) => {
    updateActiveCharacter((char) => ({
      ...char,
      savedPlans: [plan, ...char.savedPlans],
      activePlanId: plan.id,
    }));
  };

  const handleLoadPlan = (plan: ProgressionPlan) => {
    updateActiveCharacter((char) => {
      const clampedPlanned: Attributes = { ...char.plannedAttributes };
      (Object.keys(clampedPlanned) as Array<keyof Attributes>).forEach((k) => {
        clampedPlanned[k] = Math.max(char.currentAttributes[k], plan.attributes[k]);
      });
      const lvl = calculateLevelFromAttributes(clampedPlanned);
      return {
        ...char,
        plannedAttributes: clampedPlanned,
        targetLevel: Math.max(plan.targetLevel, lvl),
        activePlanId: plan.id,
      };
    });
  };

  const handleDeletePlan = (planId: string) => {
    updateActiveCharacter((char) => ({
      ...char,
      savedPlans: char.savedPlans.filter((p) => p.id !== planId),
      activePlanId: char.activePlanId === planId ? null : char.activePlanId,
    }));
  };

  const handleUpdateNotesAndTags = (updates: {
    goals: string;
    notes: string;
    tags: string[];
  }) => {
    updateActiveCharacter((char) => ({
      ...char,
      goals: updates.goals,
      notes: updates.notes,
      tags: updates.tags,
    }));
  };

  const handleToggleAcquiredItem = (itemKey: string) => {
    updateActiveCharacter((char) => {
      const existing = char.acquiredItemKeys || [];
      const next = existing.includes(itemKey)
        ? existing.filter((k) => k !== itemKey)
        : [...existing, itemKey];
      return {
        ...char,
        acquiredItemKeys: next,
      };
    });
  };

  const handleUpdateWeaponConfig = (weaponId: number, config: WeaponUpgradeConfig) => {
    updateActiveCharacter((char) => ({
      ...char,
      weaponConfigs: {
        ...(char.weaponConfigs || {}),
        [String(weaponId)]: config,
      },
    }));
  };

  const handleUpdateSettings = (nextSettings: AppSettings) => {
    commitWorkspaceUpdate((prev) => ({ ...prev, settings: nextSettings }));
  };

  const handleCreateBackupSnapshot = () => {
    const res = saveBackupSnapshot(workspace);
    if (res.ok) {
      setBackupMeta(getBackupSnapshotMeta());
      showToast('Created device backup snapshot.');
    } else {
      setStorageError(res.error || 'Failed to create backup snapshot.');
    }
  };

  const handleRestoreBackupSnapshot = () => {
    const res = restoreBackupSnapshot();
    if (res.error || !res.workspace) {
      setStorageError(res.error || 'Could not restore backup.');
      return;
    }
    const restored = res.workspace;
    setWorkspace(restored);
    const saveRes = saveWorkspace(restored);
    if (saveRes.ok) {
      setLastSavedAt(saveRes.savedAt);
      setHasUnsavedChanges(false);
    }
    setStorageError(null);
    showToast('Restored workspace from device snapshot.');
  };

  const handleExportWorkspace = () => {
    const json = exportWorkspaceToJson(workspace);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(`tarnished-ledger-backup-${dateStamp}.json`, json);
  };

  const handleExportCharacter = (character: CharacterProfile) => {
    const safeName = character.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'character';
    downloadJsonFile(`${safeName}.eldenring.json`, exportCharacterToJson(character));
  };

  const handleApplyImport = (result: ImportResult, mode: 'merge' | 'replace') => {
    const incoming = result.importedCharacters || [];
    if (incoming.length === 0) return;

    commitWorkspaceUpdate((prev) => {
      if (mode === 'replace') {
        return {
          ...prev,
          settings: result.importedSettings || prev.settings,
          characters: incoming,
          activeCharacterId: incoming[0].id,
        };
      }

      const existingIds = new Set(prev.characters.map((c) => c.id));
      const deduped = incoming.map((c) =>
        existingIds.has(c.id) ? cloneCharacterProfile(c, `${c.name} (Imported)`) : c
      );
      return {
        ...prev,
        characters: [...deduped, ...prev.characters],
        activeCharacterId: deduped[0].id,
      };
    });
    showToast(`Imported ${incoming.length} character profile(s).`);
  };

  const activeClass = activeCharacter ? getStartingClass(activeCharacter.startingClassId) : null;
  const activeCurrentLv = activeCharacter
    ? calculateLevelFromAttributes(activeCharacter.currentAttributes)
    : null;
  const activeTabLabel = MENU_TABS.find((t) => t.id === activeTab)?.label ?? 'Status';

  return (
    <div className="min-h-screen er-menu-backdrop text-[#DDD9CC] flex flex-col">
      {/* Top Elden Ring Menu Header — Ashen Grace */}
      <header className="border-b er-divider bg-[#202326]/90 backdrop-blur-[2px] sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-4">
          {/* Left: Menu Crest + Active Section Heading */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-7 h-7 border border-[#665D4B] bg-[#111315] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 32 32" fill="none" className="w-4 h-4 text-[#B49A62]" aria-hidden="true">
                <circle cx="16" cy="14" r="7" stroke="currentColor" strokeWidth="1.5" />
                <path d="M16 4v24M10 19c4 2.5 8 2.5 12 0" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>
            <div>
              <h1 className="font-display text-base sm:text-lg text-[#B49A62] tracking-wide leading-tight">
                {activeTabLabel}
              </h1>
              {activeCharacter && activeClass && (
                <div className="text-[11px] text-[#969A98] font-mono-num">
                  {activeCharacter.name} · {activeClass.name} · Lv {activeCurrentLv}
                </div>
              )}
            </div>
          </div>

          {/* Center: Compact Elden Ring Menu Navigation */}
          <nav aria-label="Elden Ring Menu Navigation" className="flex items-center gap-0.5 overflow-x-auto">
            {MENU_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs sm:text-[13px] font-display tracking-wide transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
                    active
                      ? 'border-[#B49A62] text-[#DDD9CC] bg-[#34383A]/85'
                      : 'border-transparent text-[#81745A] hover:text-[#DDD9CC] hover:bg-[#34383A]/40'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Active Build Switcher + Save */}
          <div className="flex items-center gap-2 shrink-0">
            {workspace.characters.length > 1 && (
              <select
                value={activeCharacter?.id ?? ''}
                onChange={(e) => handleSelectCharacter(e.target.value)}
                aria-label="Switch active character"
                className="hidden sm:block px-2.5 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
              >
                {workspace.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Lv {calculateLevelFromAttributes(c.currentAttributes)})
                  </option>
                ))}
              </select>
            )}

            <BackgroundMusicPlayer />

            <button
              type="button"
              onClick={handleManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-1 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-xs text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#B49A62]" />
              {hasUnsavedChanges ? 'Save*' : 'Save'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Menu Body */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-5 space-y-4">
        {storageError && (
          <div
            role="alert"
            className="border border-[#8c4a45] bg-[#202326] px-4 py-2 text-xs text-[#DDD9CC] flex items-center justify-between gap-4"
          >
            <span>{storageError}</span>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              className="text-[#B49A62] underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {erdbError && (
          <div
            role="alert"
            className="border border-[#8c4a45] bg-[#202326] px-4 py-2 text-xs text-[#DDD9CC] flex items-center justify-between gap-4"
          >
            <span>ERDB Database Error: {erdbError}</span>
            <button
              type="button"
              onClick={() => loadErdbData(true)}
              className="text-[#B49A62] underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="border border-[#665D4B] bg-[#202326] px-4 py-1.5 text-xs text-[#B49A62]"
          >
            {toastMessage}
          </div>
        )}

        {!activeCharacter &&
        activeTab !== 'builds' &&
        activeTab !== 'bosses' &&
        activeTab !== 'materials' ? (
          <div className="er-panel p-8 text-center space-y-3">
            <div className="font-display text-base text-[#B49A62]">No Active Character Selected</div>
            <p className="text-xs text-[#969A98]">
              Create or select a character profile in Saved Builds to inspect Status, Equipment, and
              Level Up menus.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('builds')}
              className="px-4 py-1.5 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer"
            >
              Open Saved Builds
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'status' && activeCharacter && (
              <StatusMenuView
                character={activeCharacter}
                weapons={weapons}
                armor={armor}
                talismans={talismans}
                calcGraphs={calcGraphs}
                reinforceParams={reinforceParams}
                attackElementCorrect={attackElementCorrect}
                statusEffects={statusEffects}
                twoHandingStrength={workspace.settings.twoHandingStrengthBonus}
                onToggleTwoHanding={() =>
                  handleUpdateSettings({
                    ...workspace.settings,
                    twoHandingStrengthBonus: !workspace.settings.twoHandingStrengthBonus,
                  })
                }
              />
            )}

            {activeTab === 'equipment' && activeCharacter && (
              <EquipmentSlotMenuView
                character={activeCharacter}
                weapons={weapons}
                armor={armor}
                talismans={talismans}
                ammo={ammo}
                spells={spells}
                tools={tools}
                calcGraphs={calcGraphs}
                twoHandingStrength={workspace.settings.twoHandingStrengthBonus}
                onToggleTwoHanding={() =>
                  handleUpdateSettings({
                    ...workspace.settings,
                    twoHandingStrengthBonus: !workspace.settings.twoHandingStrengthBonus,
                  })
                }
                onUpdateEquipmentSlots={handleUpdateEquipmentSlots}
                onLocateItem={(itemKey) => {
                  setFocusedMapItemKey(itemKey);
                  handleSelectTab('map');
                }}
                bossesByItemKey={bossesByItemKey}
                onOpenBoss={(bossId) => handleSelectBoss(bossId)}
                loadingErdb={erdbLoading}
              />
            )}

            {activeTab === 'bosses' && (
              <BossDirectoryView
                bosses={bosses}
                loading={bossesLoading}
                error={bossesError}
                selectedBossId={selectedBossId}
                onSelectBoss={handleSelectBoss}
                onRetry={() => loadBossData(true)}
                catalogMaps={catalogMaps}
                locationsData={locationsData}
                onLocateItem={(itemKey) => {
                  setFocusedMapItemKey(itemKey);
                  handleSelectTab('map');
                }}
                onOpenDamageCalc={(presetId) => {
                  setFocusedDamagePresetId(presetId);
                  handleSelectTab('damage');
                }}
              />
            )}

            {activeTab === 'materials' && (
              <MaterialsGuideView
                items={materials}
                loading={materialsLoading}
                error={materialsError}
                onRetry={() => loadMaterialsData(true)}
              />
            )}

            {activeTab === 'damage' && activeCharacter && (
              <DamageCalculatorView
                character={activeCharacter}
                weapons={weapons}
                talismans={talismans}
                ammo={ammo}
                spells={spells}
                calcGraphs={calcGraphs}
                reinforceParams={reinforceParams}
                attackElementCorrect={attackElementCorrect}
                statusEffects={statusEffects}
                twoHandingStrength={workspace.settings.twoHandingStrengthBonus}
                onToggleTwoHanding={() =>
                  handleUpdateSettings({
                    ...workspace.settings,
                    twoHandingStrengthBonus: !workspace.settings.twoHandingStrengthBonus,
                  })
                }
                onUpdateWeaponConfig={handleUpdateWeaponConfig}
                focusedTargetPresetId={focusedDamagePresetId}
                onClearFocusedTargetPreset={() => setFocusedDamagePresetId(null)}
                loadingErdb={erdbLoading}
              />
            )}

            {activeTab === 'map' && activeCharacter && (
              <WorldMapView
                character={activeCharacter}
                weapons={weapons}
                armor={armor}
                talismans={talismans}
                ammo={ammo}
                spells={spells}
                tools={tools}
                locationsData={locationsData}
                locationsLoading={locationsLoading}
                locationsError={locationsError}
                focusedItemKey={focusedMapItemKey}
                onClearFocusedItem={() => setFocusedMapItemKey(null)}
                onToggleAcquiredItem={handleToggleAcquiredItem}
                onOpenEquipment={() => setActiveTab('equipment')}
              />
            )}

            {activeTab === 'levelup' && activeCharacter && (
              <LevelUpMenuView
                character={activeCharacter}
                weapons={weapons}
                armor={armor}
                talismans={talismans}
                spells={spells}
                calcGraphs={calcGraphs}
                twoHandingStrength={workspace.settings.twoHandingStrengthBonus}
                onUpdateAttributes={handleUpdateAttributes}
                onCommitLevelUp={handleCommitLevelUp}
                onSavePlan={handleSavePlan}
              />
            )}

            {activeTab === 'overview' && activeCharacter && (
              <BuildOverviewView
                character={activeCharacter}
                weapons={weapons}
                armor={armor}
                talismans={talismans}
                ammo={ammo}
                spells={spells}
                tools={tools}
                calcGraphs={calcGraphs}
                twoHandingStrength={workspace.settings.twoHandingStrengthBonus}
                onUpdateNotesAndTags={handleUpdateNotesAndTags}
                onRecordMilestone={handleRecordMilestone}
                onUpdateMilestoneNote={handleUpdateMilestoneNote}
                onSavePlan={handleSavePlan}
                onLoadPlan={handleLoadPlan}
                onDeletePlan={handleDeletePlan}
                onOpenEquipment={() => setActiveTab('equipment')}
              />
            )}

            {activeTab === 'builds' && (
              <SavedBuildsView
                characters={workspace.characters}
                activeCharacterId={activeCharacter?.id ?? null}
                activeCharacter={activeCharacter}
                settings={workspace.settings}
                hasUnsavedChanges={hasUnsavedChanges}
                lastSavedAt={lastSavedAt}
                backupMeta={backupMeta}
                erdbStats={{
                  weapons: weapons.length,
                  armor: armor.length,
                  talismans: talismans.length,
                  ammo: ammo.length,
                  spells: spells.length,
                  tools: tools.length,
                  repo: erdbRepo,
                  version: erdbVersion,
                }}
                onSelectCharacter={handleSelectCharacter}
                onCreateCharacter={handleCreateCharacter}
                onRenameCharacter={handleRenameCharacter}
                onDuplicateCharacter={handleDuplicateCharacter}
                onDeleteCharacter={handleDeleteCharacter}
                onExportCharacter={handleExportCharacter}
                onExportWorkspace={handleExportWorkspace}
                onUpdateSettings={handleUpdateSettings}
                onManualSave={handleManualSave}
                onCreateBackupSnapshot={handleCreateBackupSnapshot}
                onRestoreBackupSnapshot={handleRestoreBackupSnapshot}
                onApplyImport={handleApplyImport}
                onRefreshErdb={() => loadErdbData(true)}
                onOpenStatus={(id) => {
                  handleSelectCharacter(id);
                  setActiveTab('status');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom In-Game Action Legend Strip */}
      <footer className="border-t er-divider bg-[#111315]/95 px-4 sm:px-8 py-2 text-[11px] text-[#969A98]">
        <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span>Select slot to inspect · Click active slot or double-click to equip</span>
            <span className="hidden sm:inline text-[#81745A]">Esc: Close Selection</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono-num">
            <span>
              {erdbLoading
                ? 'Loading ERDB Regulation 1.10.0...'
                : `ERDB Reg ${erdbVersion} · ${weapons.length} Armaments · ${armor.length} Armor · ${talismans.length} Talismans · ${spells.length} Spells`}
            </span>
            <span className="inline-flex items-center gap-2 font-sans text-[#81745A]">
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/apexeal-logo-ashen-grace.png`}
                alt="Apexeal Studios"
                width={1666}
                height={829}
                className="h-3.5 w-auto object-contain shrink-0 opacity-90"
              />
              <span>Developed by Apexeal Studios.</span>
            </span>
          </div>
        </div>
      </footer>

      {/* Movable Floating Elden Ring-Only Assistant */}
      <EldenRingAssistant
        bosses={bosses}
        materials={materials}
        questlines={questlines}
        weapons={weapons}
        armor={armor}
        talismans={talismans}
        spells={spells}
        ammo={ammo}
        tools={tools}
        locationsData={locationsData}
        activeCharacter={activeCharacter}
      />
    </div>
  );
}
