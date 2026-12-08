import React, { useRef, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  MAX_CHARACTER_LEVEL,
  STARTING_CLASSES,
  calculateLevelFromAttributes,
  getStartingClass,
} from '../data/startingClasses';
import { AppSettings, CharacterProfile, StartingClassId } from '../types/character';
import { ImportResult, parseAndValidateImportJson } from '../utils/persistence';
import { createNewCharacter } from '../utils/validation';

interface SavedBuildsViewProps {
  characters: CharacterProfile[];
  activeCharacterId: string | null;
  activeCharacter: CharacterProfile | null;
  settings: AppSettings;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  backupMeta: { exists: boolean; exportedAt: string | null; characterCount: number };
  erdbStats: {
    weapons: number;
    armor: number;
    talismans: number;
    ammo: number;
    spells: number;
    tools: number;
    repo: string;
    version: string;
  };
  onSelectCharacter: (id: string) => void;
  onCreateCharacter: (character: CharacterProfile) => void;
  onRenameCharacter: (id: string, newName: string) => void;
  onDuplicateCharacter: (id: string) => void;
  onDeleteCharacter: (id: string) => void;
  onExportCharacter: (character: CharacterProfile) => void;
  onExportWorkspace: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onManualSave: () => void;
  onCreateBackupSnapshot: () => void;
  onRestoreBackupSnapshot: () => void;
  onApplyImport: (result: ImportResult, mode: 'merge' | 'replace') => void;
  onRefreshErdb: () => void;
  onOpenStatus: (id: string) => void;
}

export const SavedBuildsView: React.FC<SavedBuildsViewProps> = ({
  characters,
  activeCharacterId,
  activeCharacter,
  settings,
  hasUnsavedChanges,
  lastSavedAt,
  backupMeta,
  erdbStats,
  onSelectCharacter,
  onCreateCharacter,
  onRenameCharacter,
  onDuplicateCharacter,
  onDeleteCharacter,
  onExportCharacter,
  onExportWorkspace,
  onUpdateSettings,
  onManualSave,
  onCreateBackupSnapshot,
  onRestoreBackupSnapshot,
  onApplyImport,
  onRefreshErdb,
  onOpenStatus,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | StartingClassId>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | 'low' | 'mid' | 'meta' | 'high'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create new character panel
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newClassId, setNewClassId] = useState<StartingClassId>('vagabond');
  const [newTargetLevel, setNewTargetLevel] = useState(settings.defaultTargetLevel);
  const [newGoals, setNewGoals] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Import/Export state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteJson, setPasteJson] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const selectedOrigin = getStartingClass(newClassId);

  const filtered = characters.filter((c) => {
    if (classFilter !== 'all' && c.startingClassId !== classFilter) return false;
    if (levelFilter !== 'all') {
      const lv = calculateLevelFromAttributes(c.currentAttributes);
      if (levelFilter === 'low' && lv > 60) return false;
      if (levelFilter === 'mid' && (lv < 61 || lv > 125)) return false;
      if (levelFilter === 'meta' && (lv < 126 || lv > 150)) return false;
      if (levelFilter === 'high' && lv < 151) return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const cls = getStartingClass(c.startingClassId);
    return (
      c.name.toLowerCase().includes(q) ||
      cls.name.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) {
      setCreateError('Enter a character name.');
      return;
    }
    if (
      !Number.isInteger(newTargetLevel) ||
      newTargetLevel < selectedOrigin.startingLevel ||
      newTargetLevel > MAX_CHARACTER_LEVEL
    ) {
      setCreateError(
        `Target level must be between ${selectedOrigin.startingLevel} and ${MAX_CHARACTER_LEVEL}.`
      );
      return;
    }
    const created = createNewCharacter({
      name: clean,
      startingClassId: newClassId,
      targetLevel: newTargetLevel,
      goals: newGoals.trim(),
    });
    onCreateCharacter(created);
    setNewName('');
    setNewGoals('');
    setCreateError(null);
    setShowCreateForm(false);
  };

  const handleImportText = (raw: string) => {
    setImportError(null);
    setImportSuccess(null);
    const result = parseAndValidateImportJson(raw);
    if (!result.ok) {
      setImportError(result.error || 'Invalid JSON save data.');
      return;
    }
    onApplyImport(result, importMode);
    const count = result.importedCharacters?.length ?? 0;
    setImportSuccess(`Imported ${count} character profile${count === 1 ? '' : 's'}.`);
    setPasteJson('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      handleImportText(text);
    } catch {
      setImportError('Failed to read JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="er-panel p-5 sm:p-6 space-y-7">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b er-divider pb-4">
        <div>
          <h2 className="font-display text-base sm:text-lg text-[#B49A62] uppercase tracking-wider">
            Saved Character Profiles ({characters.length})
          </h2>
          <p className="text-xs text-[#969A98]">
            Switch active Tarnished, create a new origin build, or export/restore local JSON saves.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter builds..."
            className="px-3 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'all' | StartingClassId)}
            aria-label="Filter builds by origin class"
            className="px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="all">All Origins</option>
            {STARTING_CLASSES.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
          <select
            value={levelFilter}
            onChange={(e) =>
              setLevelFilter(e.target.value as 'all' | 'low' | 'mid' | 'meta' | 'high')
            }
            aria-label="Filter builds by level bracket"
            className="px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="all">All Levels</option>
            <option value="low">RL 1–60</option>
            <option value="mid">RL 61–125</option>
            <option value="meta">RL 126–150</option>
            <option value="high">RL 151+</option>
          </select>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#B49A62] hover:bg-[#c5ab73] text-[#111315] text-xs font-semibold cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Character
          </button>
        </div>
      </div>

      {/* Inline Create New Character Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="border border-[#665D4B] bg-[#111315] p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b er-divider pb-2">
            <h3 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Create New Character
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label="Close new character form"
              className="text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <div>
                <label htmlFor="new-char-name" className="block text-xs text-[#969A98] mb-1">
                  Character Name
                </label>
                <input
                  id="new-char-name"
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="e.g. Carian Knight"
                  className="w-full px-3 py-1.5 bg-[#202326] border border-[#665D4B] text-sm text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
                />
              </div>

              <div>
                <label htmlFor="new-char-target" className="block text-xs text-[#969A98] mb-1">
                  Target Level ({selectedOrigin.startingLevel}–{MAX_CHARACTER_LEVEL})
                </label>
                <input
                  id="new-char-target"
                  type="number"
                  min={selectedOrigin.startingLevel}
                  max={MAX_CHARACTER_LEVEL}
                  value={newTargetLevel}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    setNewTargetLevel(Number.isNaN(v) ? selectedOrigin.startingLevel : v);
                  }}
                  className="w-28 px-3 py-1.5 bg-[#202326] border border-[#665D4B] font-mono-num text-sm text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                />
              </div>

              <div>
                <label htmlFor="new-char-goal" className="block text-xs text-[#969A98] mb-1">
                  Build Goal (optional)
                </label>
                <input
                  id="new-char-goal"
                  type="text"
                  value={newGoals}
                  onChange={(e) => setNewGoals(e.target.value)}
                  placeholder="e.g. Moonveil + Carian Slicer spellblade"
                  className="w-full px-3 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
                />
              </div>

              {createError && (
                <div className="text-xs text-[#c47a74] bg-[#202326] border border-[#8c4a45] px-3 py-2">
                  {createError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3.5 py-1.5 border border-[#665D4B] text-xs text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer"
                >
                  Create Character
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {STARTING_CLASSES.map((cls) => {
                  const selected = cls.id === newClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setNewClassId(cls.id);
                        if (newTargetLevel < cls.startingLevel) {
                          setNewTargetLevel(cls.startingLevel);
                        }
                      }}
                      className={`p-2 border text-left cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#B49A62] bg-[#34383A] text-[#DDD9CC]'
                          : 'border-[#665D4B]/70 bg-[#202326] text-[#969A98] hover:text-[#DDD9CC]'
                      }`}
                    >
                      <div className={`font-display text-xs ${selected ? 'text-[#B49A62]' : ''}`}>
                        {cls.name}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#81745A]">
                        Lv {cls.startingLevel}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border border-[#665D4B]/70 bg-[#202326] p-3.5 space-y-2 text-xs">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-sm text-[#B49A62]">{selectedOrigin.name}</span>
                  <span className="text-[#81745A]">{selectedOrigin.archetype}</span>
                </div>
                <p className="text-[#969A98]">{selectedOrigin.description}</p>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-2 border-t er-divider text-center font-mono-num">
                  {ATTRIBUTE_KEYS.map((k) => (
                    <div key={k}>
                      <div className="text-[10px] text-[#969A98]">
                        {ATTRIBUTE_METADATA[k].shortLabel}
                      </div>
                      <div className="text-sm text-[#DDD9CC]">
                        {selectedOrigin.baseAttributes[k]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Character Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((char) => {
          const cls = getStartingClass(char.startingClassId);
          const curLv = calculateLevelFromAttributes(char.currentAttributes);
          const planLv = calculateLevelFromAttributes(char.plannedAttributes);
          const isActive = char.id === activeCharacterId;
          const isEditing = editingId === char.id;
          const isDeleting = confirmDeleteId === char.id;

          return (
            <div
              key={char.id}
              className={`border p-4 space-y-3 ${
                isActive
                  ? 'border-[#B49A62] bg-[#34383A]/50'
                  : 'border-[#665D4B]/70 bg-[#111315]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && renameDraft.trim()) {
                            onRenameCharacter(char.id, renameDraft.trim());
                            setEditingId(null);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 px-2 py-1 bg-[#111315] border border-[#B49A62] text-sm text-[#DDD9CC]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (renameDraft.trim()) {
                            onRenameCharacter(char.id, renameDraft.trim());
                          }
                          setEditingId(null);
                        }}
                        aria-label="Save name"
                        className="p-1 bg-[#B49A62] text-[#111315] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-2">
                      <h3 className="font-display text-base text-[#DDD9CC] truncate">
                        {char.name}
                      </h3>
                      {isActive && <span className="text-[11px] text-[#B49A62]">[Active]</span>}
                    </div>
                  )}

                  <div className="text-xs text-[#969A98] font-mono-num">
                    {cls.name} · Lv {curLv}
                    {planLv > curLv ? ` → Planned Lv ${planLv}` : ''}
                  </div>
                </div>

                {!isActive && (
                  <button
                    type="button"
                    onClick={() => onSelectCharacter(char.id)}
                    className="px-3 py-1 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-xs text-[#B49A62] cursor-pointer shrink-0"
                  >
                    Load
                  </button>
                )}
              </div>

              <div className="grid grid-cols-8 gap-1 py-2 border-y er-divider text-center font-mono-num text-xs">
                {ATTRIBUTE_KEYS.map((k) => (
                  <div key={k}>
                    <div className="text-[10px] text-[#969A98]">
                      {ATTRIBUTE_METADATA[k].shortLabel}
                    </div>
                    <div className="text-[#DDD9CC]">{char.currentAttributes[k]}</div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenStatus(char.id)}
                  className="px-3 py-1 border border-[#665D4B] bg-[#202326] hover:bg-[#34383A] hover:border-[#B49A62] text-[#DDD9CC] cursor-pointer"
                >
                  Inspect Status
                </button>

                {isDeleting ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[#c47a74]">Delete?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCharacter(char.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1 bg-[#8c4a45] text-[#DDD9CC] cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 border border-[#665D4B] text-[#969A98] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(char.id);
                        setRenameDraft(char.name);
                      }}
                      title="Rename"
                      className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateCharacter(char.id)}
                      title="Duplicate"
                      className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportCharacter(char)}
                      title="Export JSON"
                      className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(char.id)}
                      title="Delete"
                      className="p-1.5 text-[#969A98] hover:text-[#c47a74] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Save Management, JSON Import/Export & ERDB Source */}
      <div className="border-t er-divider pt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Persistence & Backups */}
        <section className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b er-divider pb-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Save Data & Settings
            </h2>
            <button
              type="button"
              onClick={onManualSave}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {hasUnsavedChanges ? 'Save Now*' : 'Save Now'}
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2.5 text-[#DDD9CC] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => onUpdateSettings({ ...settings, autoSave: e.target.checked })}
                className="accent-[#B49A62] w-3.5 h-3.5 cursor-pointer"
              />
              <span>Auto-save changes to browser storage</span>
            </label>
            {lastSavedAt && (
              <div className="text-[#969A98]">
                Last saved: {new Date(lastSavedAt).toLocaleTimeString()}
              </div>
            )}

            <div className="p-3 border border-[#665D4B]/70 bg-[#111315] space-y-2">
              <div className="text-[#B49A62] font-medium">Device Snapshot Backup</div>
              <div className="text-[#969A98]">
                {backupMeta.exists
                  ? `${backupMeta.characterCount} profile(s) backed up on ${
                      backupMeta.exportedAt
                        ? new Date(backupMeta.exportedAt).toLocaleString()
                        : 'device'
                    }.`
                  : 'No device snapshot saved yet.'}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCreateBackupSnapshot}
                  className="px-3 py-1 border border-[#665D4B] bg-[#202326] hover:bg-[#34383A] text-[#DDD9CC] cursor-pointer"
                >
                  Create Snapshot
                </button>
                {backupMeta.exists && !confirmRestore && (
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(true)}
                    className="inline-flex items-center gap-1 px-3 py-1 border border-[#665D4B] text-[#B49A62] hover:border-[#B49A62] cursor-pointer"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    Restore
                  </button>
                )}
                {confirmRestore && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreBackupSnapshot();
                        setConfirmRestore(false);
                      }}
                      className="px-2.5 py-1 bg-[#B49A62] text-[#111315] font-semibold cursor-pointer"
                    >
                      Confirm Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestore(false)}
                      className="px-2.5 py-1 border border-[#665D4B] text-[#969A98] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="p-3 border border-[#665D4B]/70 bg-[#111315] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#B49A62] font-medium">
                  ERDB Database ({erdbStats.version})
                </span>
                <button
                  type="button"
                  onClick={onRefreshErdb}
                  className="inline-flex items-center gap-1 text-[#B49A62] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh
                </button>
              </div>
              <div className="text-[#969A98] font-mono-num">
                {erdbStats.weapons} Weapons · {erdbStats.armor} Armor · {erdbStats.talismans}{' '}
                Talismans · {erdbStats.ammo} Ammo · {erdbStats.spells} Spells · {erdbStats.tools}{' '}
                Quick Items
              </div>
            </div>

            <div className="p-3 border border-[#665D4B]/70 bg-[#111315] space-y-2">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}assets/aistudio/apexeal-logo-ashen-grace.png`}
                  alt="Apexeal Studios logo"
                  width={1666}
                  height={829}
                  className="h-7 w-auto object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[#B49A62] font-medium">Developed by Apexeal Studios.</div>
                  <div className="text-[11px] italic text-[#81745A]">Beyond Beginnings.</div>
                </div>
              </div>
              <p className="text-[#969A98] leading-relaxed">
                We are an independent development studio crafting focused software and faithful
                companion tools built to complement the worlds we explore.
              </p>
            </div>
          </div>
        </section>

        {/* JSON Export & Import */}
        <section className="lg:col-span-7 lg:border-l lg:border-[#665D4B]/50 lg:pl-8 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b er-divider pb-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              JSON Import & Export
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1 border border-[#665D4B] bg-[#111315] hover:bg-[#34383A] text-[#DDD9CC] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export All
              </button>
              {activeCharacter && (
                <button
                  type="button"
                  onClick={() => onExportCharacter(activeCharacter)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-[#B49A62] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Active
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[#969A98]">Import Mode:</span>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`px-2.5 py-1 border cursor-pointer ${
                  importMode === 'merge'
                    ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                    : 'border-[#665D4B]/70 bg-[#111315] text-[#81745A]'
                }`}
              >
                Merge
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-2.5 py-1 border cursor-pointer ${
                  importMode === 'replace'
                    ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                    : 'border-[#665D4B]/70 bg-[#111315] text-[#81745A]'
                }`}
              >
                Replace
              </button>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-[#B49A62] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload JSON File
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            value={pasteJson}
            onChange={(e) => setPasteJson(e.target.value)}
            placeholder="Paste exported JSON save here..."
            className="w-full p-2.5 bg-[#111315] border border-[#665D4B] font-mono text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!pasteJson.trim()}
              onClick={() => handleImportText(pasteJson)}
              className="px-4 py-1.5 bg-[#B49A62] text-[#111315] font-semibold disabled:opacity-35 cursor-pointer"
            >
              Validate & Import
            </button>
          </div>

          {importError && (
            <div className="p-2.5 border border-[#8c4a45] bg-[#111315] text-[#c47a74]">
              {importError}
            </div>
          )}
          {importSuccess && (
            <div className="p-2.5 border border-[#B49A62] bg-[#111315] text-[#B49A62]">
              {importSuccess}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
