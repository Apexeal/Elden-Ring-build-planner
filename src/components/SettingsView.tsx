import React, { useRef, useState } from 'react';
import { ArchiveRestore, Download, Save, Upload } from 'lucide-react';
import { AppSettings, CharacterProfile } from '../types/character';
import { ImportResult, parseAndValidateImportJson } from '../utils/persistence';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  onManualSave: () => void;
  onCreateBackupSnapshot: () => void;
  onRestoreBackupSnapshot: () => void;
  backupMeta: { exists: boolean; exportedAt: string | null; characterCount: number };
  onExportWorkspace: () => void;
  activeCharacter: CharacterProfile | null;
  onExportActiveCharacter: (character: CharacterProfile) => void;
  onApplyImport: (result: ImportResult, mode: 'merge' | 'replace') => void;
  erdbCount: number;
  erdbSpellCount: number;
  erdbRepo: string;
  onRefreshErdb: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  hasUnsavedChanges,
  lastSavedAt,
  onManualSave,
  onCreateBackupSnapshot,
  onRestoreBackupSnapshot,
  backupMeta,
  onExportWorkspace,
  activeCharacter,
  onExportActiveCharacter,
  onApplyImport,
  erdbCount,
  erdbSpellCount,
  erdbRepo,
  onRefreshErdb,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteJson, setPasteJson] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const handleImportText = (rawText: string) => {
    setImportError(null);
    setImportSuccess(null);
    const result = parseAndValidateImportJson(rawText);
    if (!result.ok) {
      setImportError(result.error || 'Unable to validate imported JSON save.');
      return;
    }
    onApplyImport(result, importMode);
    const count = result.importedCharacters?.length ?? 0;
    setImportSuccess(
      `Imported ${count} ${count === 1 ? 'character profile' : 'character profiles'} (${
        result.kind === 'workspace' ? 'Workspace Backup' : 'Single Profile'
      }).`
    );
    setPasteJson('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      handleImportText(text);
    } catch {
      setImportError('Failed to read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#262018] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6]">
          Settings & Save Management
        </h1>
        <p className="text-sm text-[#a89b84] mt-1">
          Configure persistence behavior, manage local backups, import/export validated JSON saves,
          and inspect the ERDB armament data source.
        </p>
      </div>

      {/* Persistence & Backup */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262018] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              Local Persistence & Backups
            </h2>
            <p className="text-xs text-[#8d826e] mt-0.5">
              All data is stored locally in your browser without requiring an account.
              {lastSavedAt && ` Last saved ${new Date(lastSavedAt).toLocaleTimeString()}.`}
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onManualSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {hasUnsavedChanges ? 'Save Now (Unsaved)' : 'Save Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => onUpdateSettings({ ...settings, autoSave: e.target.checked })}
                className="mt-1 accent-[#c8a25a] w-4 h-4 cursor-pointer"
              />
              <div>
                <div className="text-sm font-medium text-[#eae0cc]">Automatic Saving</div>
                <div className="text-xs text-[#8d826e]">
                  Automatically persist character edits, attribute changes, and milestones to local
                  storage.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.twoHandingStrengthBonus}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    twoHandingStrengthBonus: e.target.checked,
                  })
                }
                className="mt-1 accent-[#c8a25a] w-4 h-4 cursor-pointer"
              />
              <div>
                <div className="text-sm font-medium text-[#eae0cc]">
                  Default Two-Handing Strength Bonus (1.5x)
                </div>
                <div className="text-xs text-[#8d826e]">
                  Evaluate weapon Strength requirements with the 1.5x two-handed multiplier.
                </div>
              </div>
            </label>

            <div className="space-y-1.5 pt-1">
              <label htmlFor="default-rl" className="block text-xs font-medium text-[#c4b89f]">
                Default Target Level for New Characters
              </label>
              <input
                id="default-rl"
                type="number"
                min={1}
                max={713}
                value={settings.defaultTargetLevel}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onUpdateSettings({
                      ...settings,
                      defaultTargetLevel: Math.max(1, Math.min(713, val)),
                    });
                  }
                }}
                className="w-32 px-3 py-1.5 rounded-md bg-[#0d0c0a] border border-[#352d22] font-mono-num text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
          </div>

          {/* Snapshot Backup & Restore */}
          <div className="p-4 rounded-md bg-[#0f0d0b] border border-[#262018] space-y-3">
            <div className="text-sm font-medium text-[#eae0cc]">Device Backup Snapshot</div>
            <p className="text-xs text-[#8d826e]">
              {backupMeta.exists
                ? `Saved snapshot (${backupMeta.characterCount} ${
                    backupMeta.characterCount === 1 ? 'profile' : 'profiles'
                  }) from ${
                    backupMeta.exportedAt
                      ? new Date(backupMeta.exportedAt).toLocaleString()
                      : 'unknown time'
                  }.`
                : 'No local snapshot created yet. Create a snapshot before major build experiments.'}
            </p>
            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              <button
                type="button"
                onClick={onCreateBackupSnapshot}
                className="px-3 py-1.5 rounded border border-[#3d3224] bg-[#1b1610] hover:bg-[#251f17] text-xs font-medium text-[#eae0cc] cursor-pointer"
              >
                Create Snapshot
              </button>
              {backupMeta.exists && !confirmRestore && (
                <button
                  type="button"
                  onClick={() => setConfirmRestore(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#4a3b26] text-xs font-medium text-[#c8a25a] hover:bg-[#221c14] cursor-pointer"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  Restore Snapshot
                </button>
              )}
              {confirmRestore && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#e3c17a]">Overwrite current profiles?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreBackupSnapshot();
                      setConfirmRestore(false);
                    }}
                    className="px-2.5 py-1 rounded bg-[#c8a25a] text-[#110f0c] font-semibold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(false)}
                    className="px-2.5 py-1 rounded border border-[#352d22] text-[#b7aa92] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* JSON Export & Import */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-6 space-y-5">
        <div className="border-b border-[#262018] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              JSON Export & Import
            </h2>
            <p className="text-xs text-[#8d826e] mt-0.5">
              Transfer characters between browsers or archive saves. Imported JSON is strictly
              validated against Elden Ring class and level bounds.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onExportWorkspace}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3d3224] bg-[#1b1610] hover:bg-[#251f17] text-xs font-medium text-[#eae0cc] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export All (JSON)
            </button>
            {activeCharacter && (
              <button
                type="button"
                onClick={() => onExportActiveCharacter(activeCharacter)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3d3224] bg-[#1b1610] hover:bg-[#251f17] text-xs font-medium text-[#c8a25a] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Active Character
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#b7aa92]">Import Mode:</span>
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#0d0c0a] border border-[#2b241b]">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    importMode === 'merge' ? 'bg-[#251f17] text-[#f0d8a8]' : 'text-[#8d826e]'
                  }`}
                >
                  Merge Profiles
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    importMode === 'replace' ? 'bg-[#251f17] text-[#f0d8a8]' : 'text-[#8d826e]'
                  }`}
                >
                  Replace Workspace
                </button>
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#4a3c29] bg-[#1f1912] hover:bg-[#2a2218] text-xs font-medium text-[#f0d8a8] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload JSON File
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="paste-json" className="block text-xs text-[#b7aa92]">
              Or paste exported JSON directly
            </label>
            <textarea
              id="paste-json"
              rows={5}
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              placeholder='{"schemaVersion": 1, "characters": [...]}'
              className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] font-mono text-xs text-[#eae0cc] placeholder-[#5a5143] focus:outline-none focus:border-[#c8a25a]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!pasteJson.trim()}
                onClick={() => handleImportText(pasteJson)}
                className="px-4 py-1.5 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] disabled:opacity-40 disabled:cursor-not-allowed text-[#110f0c] text-xs font-semibold cursor-pointer"
              >
                Validate & Import JSON
              </button>
            </div>
          </div>

          {importError && (
            <div
              role="alert"
              className="p-3.5 rounded-md border border-[#7c352f] bg-[#2a1412] text-xs text-[#f0b4ae]"
            >
              {importError}
            </div>
          )}

          {importSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-md border border-[#3e613e] bg-[#142214] text-xs text-[#a9dca9]"
            >
              {importSuccess}
            </div>
          )}
        </div>
      </section>

      {/* ERDB Repository Source Info */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#eae0cc]">
            ERDB Game Database
          </h2>
          <p className="text-xs text-[#8d826e]">
            Repository: {erdbRepo} · Regulation {settings.erdbVersion} ·{' '}
            <span className="font-mono-num text-[#c4b89f]">{erdbCount}</span> armaments ·{' '}
            <span className="font-mono-num text-[#c4b89f]">{erdbSpellCount}</span> spells
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshErdb}
          className="px-3.5 py-2 rounded-md border border-[#3d3224] bg-[#1b1610] hover:bg-[#251f17] text-xs font-medium text-[#eae0cc] cursor-pointer whitespace-nowrap shrink-0"
        >
          Refresh ERDB Cache
        </button>
      </section>
    </div>
  );
};
