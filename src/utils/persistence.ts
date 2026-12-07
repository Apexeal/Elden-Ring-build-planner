import { CURRENT_SCHEMA_VERSION } from '../data/startingClasses';
import { AppSettings, CharacterProfile, WorkspaceBackup } from '../types/character';
import {
  normalizeCharacterProfile,
  validateCharacterProfile,
  validateWorkspaceBackup,
} from './validation';

export const WORKSPACE_STORAGE_KEY = 'tarnished_ledger_workspace_v1';
export const BACKUP_SNAPSHOT_KEY = 'tarnished_ledger_backup_snapshot_v1';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoSave: true,
  twoHandingStrengthBonus: false,
  defaultTargetLevel: 150,
  erdbVersion: '1.10.0',
};

export function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function getBrowserStorage(): StorageAdapter | null {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

export function createEmptyWorkspace(): WorkspaceBackup {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    activeCharacterId: null,
    settings: { ...DEFAULT_APP_SETTINGS },
    characters: [],
  };
}

export function loadWorkspace(
  storage: StorageAdapter | null = getBrowserStorage()
): { workspace: WorkspaceBackup; error: string | null } {
  if (!storage) {
    return { workspace: createEmptyWorkspace(), error: null };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(WORKSPACE_STORAGE_KEY);
  } catch (err) {
    return {
      workspace: createEmptyWorkspace(),
      error: `Unable to read local storage: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }

  if (!raw) {
    return { workspace: createEmptyWorkspace(), error: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      workspace: createEmptyWorkspace(),
      error: 'Saved data is corrupted (invalid JSON). You can restore from a backup snapshot or import a JSON file.',
    };
  }

  const validation = validateWorkspaceBackup(parsed);
  if (!validation.valid) {
    return {
      workspace: createEmptyWorkspace(),
      error: `Saved workspace failed validation: ${validation.errors.slice(0, 3).join(' ')}`,
    };
  }

  const data = parsed as WorkspaceBackup;
  const normalizedCharacters = data.characters.map((c) => normalizeCharacterProfile(c));
  const activeId =
    data.activeCharacterId && normalizedCharacters.some((c) => c.id === data.activeCharacterId)
      ? data.activeCharacterId
      : normalizedCharacters[0]?.id ?? null;

  return {
    workspace: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: data.exportedAt || new Date().toISOString(),
      activeCharacterId: activeId,
      settings: {
        ...DEFAULT_APP_SETTINGS,
        ...(data.settings || {}),
      },
      characters: normalizedCharacters,
    },
    error: null,
  };
}

export function saveWorkspace(
  workspace: WorkspaceBackup,
  storage: StorageAdapter | null = getBrowserStorage()
): { ok: boolean; savedAt: string; error?: string } {
  const validation = validateWorkspaceBackup(workspace);
  if (!validation.valid) {
    return {
      ok: false,
      savedAt: new Date().toISOString(),
      error: `Cannot save invalid workspace: ${validation.errors.join(' ')}`,
    };
  }

  if (!storage) {
    return { ok: false, savedAt: new Date().toISOString(), error: 'Local storage is unavailable.' };
  }

  const savedAt = new Date().toISOString();
  const payload: WorkspaceBackup = {
    ...workspace,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: savedAt,
  };

  try {
    storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      savedAt,
      error: `Failed to write to local storage: ${err instanceof Error ? err.message : 'Quota exceeded'}`,
    };
  }
}

export function saveBackupSnapshot(
  workspace: WorkspaceBackup,
  storage: StorageAdapter | null = getBrowserStorage()
): { ok: boolean; timestamp: string; error?: string } {
  if (!storage) {
    return { ok: false, timestamp: new Date().toISOString(), error: 'Local storage unavailable.' };
  }
  const timestamp = new Date().toISOString();
  const payload: WorkspaceBackup = {
    ...workspace,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: timestamp,
  };
  try {
    storage.setItem(BACKUP_SNAPSHOT_KEY, JSON.stringify(payload));
    return { ok: true, timestamp };
  } catch (err) {
    return {
      ok: false,
      timestamp,
      error: `Could not create backup snapshot: ${err instanceof Error ? err.message : 'Storage error'}`,
    };
  }
}

export function getBackupSnapshotMeta(
  storage: StorageAdapter | null = getBrowserStorage()
): { exists: boolean; exportedAt: string | null; characterCount: number } {
  if (!storage) return { exists: false, exportedAt: null, characterCount: 0 };
  try {
    const raw = storage.getItem(BACKUP_SNAPSHOT_KEY);
    if (!raw) return { exists: false, exportedAt: null, characterCount: 0 };
    const parsed = JSON.parse(raw) as Partial<WorkspaceBackup>;
    if (!Array.isArray(parsed.characters)) {
      return { exists: false, exportedAt: null, characterCount: 0 };
    }
    return {
      exists: true,
      exportedAt: parsed.exportedAt ?? null,
      characterCount: parsed.characters.length,
    };
  } catch {
    return { exists: false, exportedAt: null, characterCount: 0 };
  }
}

export function restoreBackupSnapshot(
  storage: StorageAdapter | null = getBrowserStorage()
): { workspace: WorkspaceBackup | null; error: string | null } {
  if (!storage) {
    return { workspace: null, error: 'Local storage is unavailable.' };
  }
  const raw = storage.getItem(BACKUP_SNAPSHOT_KEY);
  if (!raw) {
    return { workspace: null, error: 'No backup snapshot found on this device.' };
  }
  try {
    const parsed = JSON.parse(raw);
    const validation = validateWorkspaceBackup(parsed);
    if (!validation.valid) {
      return {
        workspace: null,
        error: `Backup snapshot is invalid: ${validation.errors.join(' ')}`,
      };
    }
    const data = parsed as WorkspaceBackup;
    return {
      workspace: {
        ...data,
        characters: data.characters.map((c) => normalizeCharacterProfile(c)),
      },
      error: null,
    };
  } catch {
    return { workspace: null, error: 'Backup snapshot contains malformed JSON.' };
  }
}

export function exportWorkspaceToJson(workspace: WorkspaceBackup): string {
  return JSON.stringify(
    {
      ...workspace,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export function exportCharacterToJson(character: CharacterProfile): string {
  return JSON.stringify(character, null, 2);
}

export interface ImportResult {
  ok: boolean;
  kind?: 'workspace' | 'character';
  importedCharacters?: CharacterProfile[];
  importedSettings?: AppSettings;
  error?: string;
}

export function parseAndValidateImportJson(jsonText: string): ImportResult {
  if (!jsonText.trim()) {
    return { ok: false, error: 'The provided JSON file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse file.'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Imported JSON must represent a workspace backup or character profile.' };
  }

  // Case 1: Full workspace backup
  if ('characters' in parsed) {
    const check = validateWorkspaceBackup(parsed);
    if (!check.valid) {
      return {
        ok: false,
        error: `Workspace backup validation failed: ${check.errors.join(' ')}`,
      };
    }
    const backup = parsed as WorkspaceBackup;
    return {
      ok: true,
      kind: 'workspace',
      importedCharacters: backup.characters.map((c) => normalizeCharacterProfile(c)),
      importedSettings: backup.settings
        ? { ...DEFAULT_APP_SETTINGS, ...backup.settings }
        : undefined,
    };
  }

  // Case 2: Single character profile
  const charCheck = validateCharacterProfile(parsed);
  if (!charCheck.valid) {
    return {
      ok: false,
      error: `Character profile validation failed: ${charCheck.errors.join(' ')}`,
    };
  }

  return {
    ok: true,
    kind: 'character',
    importedCharacters: [normalizeCharacterProfile(parsed as CharacterProfile)],
  };
}
