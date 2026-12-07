import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  MAX_CHARACTER_LEVEL,
  STARTING_CLASSES,
  getStartingClass,
  sumAttributes,
} from '../data/startingClasses';
import { CharacterProfile, StartingClassId } from '../types/character';
import { createNewCharacter } from '../utils/validation';

interface CharacterCreationViewProps {
  defaultTargetLevel: number;
  onCreateCharacter: (character: CharacterProfile) => void;
  onCancel: () => void;
}

const TARGET_LEVEL_PRESETS = [90, 125, 138, 150, 200];

export const CharacterCreationView: React.FC<CharacterCreationViewProps> = ({
  defaultTargetLevel,
  onCreateCharacter,
  onCancel,
}) => {
  const [name, setName] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<StartingClassId>('vagabond');
  const [targetLevel, setTargetLevel] = useState<number>(defaultTargetLevel);
  const [goals, setGoals] = useState('');
  const [notes, setNotes] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedClass = getStartingClass(selectedClassId);
  const attributeSum = sumAttributes(selectedClass.baseAttributes);

  const handleAddTag = () => {
    const clean = tagInput.trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a character name before creating the profile.');
      return;
    }
    if (
      !Number.isInteger(targetLevel) ||
      targetLevel < selectedClass.startingLevel ||
      targetLevel > MAX_CHARACTER_LEVEL
    ) {
      setError(
        `Target level must be between ${selectedClass.startingLevel} and ${MAX_CHARACTER_LEVEL} for ${selectedClass.name}.`
      );
      return;
    }

    const created = createNewCharacter({
      name: trimmedName,
      startingClassId: selectedClassId,
      targetLevel,
      goals: goals.trim(),
      notes: notes.trim(),
      tags,
    });
    onCreateCharacter(created);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#262018] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] text-balance">
          Character Creation
        </h1>
        <p className="text-sm text-[#a89b84] mt-1">
          Choose an origin class, inspect verified starting attributes, and establish your target build goals.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left: Identity, Notes, Goals, Target Level */}
        <div className="xl:col-span-5 space-y-6 rounded-lg border border-[#2b241b] bg-[#14120f] p-6">
          <div className="space-y-2">
            <label htmlFor="char-name" className="block text-xs font-medium text-[#c4b89f]">
              Character Name
            </label>
            <input
              id="char-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Ranni's Blade, Crucible Herald"
              maxLength={48}
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="target-level" className="block text-xs font-medium text-[#c4b89f]">
                Planned Target Level
              </label>
              <span className="font-mono-num text-xs text-[#8d826e]">
                Range: {selectedClass.startingLevel}–{MAX_CHARACTER_LEVEL}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                id="target-level"
                type="number"
                min={selectedClass.startingLevel}
                max={MAX_CHARACTER_LEVEL}
                value={targetLevel}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  setTargetLevel(Number.isNaN(val) ? selectedClass.startingLevel : val);
                }}
                className="w-28 px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] font-mono-num text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
              {TARGET_LEVEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTargetLevel(preset)}
                  className={`px-2.5 py-1.5 rounded text-xs font-mono-num transition-colors cursor-pointer ${
                    targetLevel === preset
                      ? 'bg-[#262017] text-[#e3c17a] border border-[#5a472d]'
                      : 'bg-[#191612] text-[#9e927c] border border-[#2b241b] hover:text-[#eae0cc]'
                  }`}
                >
                  RL {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="char-goals" className="block text-xs font-medium text-[#c4b89f]">
              Personal Build Goals
            </label>
            <input
              id="char-goals"
              type="text"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              placeholder="e.g. Dual Uchigatana Dex/Arcane bleed before Mountaintops"
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="char-notes" className="block text-xs font-medium text-[#c4b89f]">
              Initial Character Notes
            </label>
            <textarea
              id="char-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Talismans to collect, spells, upgrade priorities, or quest checkpoints..."
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] focus:outline-none focus:border-[#c8a25a] resize-y"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="char-tag-input" className="block text-xs font-medium text-[#c4b89f]">
              Custom Tags
            </label>
            <div className="flex items-center gap-2">
              <input
                id="char-tag-input"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="e.g. PvE, Faith, Bleed"
                className="flex-1 px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] focus:outline-none focus:border-[#c8a25a]"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="px-3 py-2 rounded-md border border-[#3d3224] bg-[#1d1812] text-xs font-medium text-[#eae0cc] hover:bg-[#272018] cursor-pointer whitespace-nowrap shrink-0"
              >
                Add Tag
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap pt-1 text-xs text-[#c4b89f]">
                {tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1">
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="text-[#8d826e] hover:text-[#d96b62] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-md border border-[#7c352f] bg-[#2a1412] text-xs text-[#f0b4ae]"
            >
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-md border border-[#352d22] text-sm font-medium text-[#b7aa92] hover:text-[#eae0cc] hover:bg-[#1b1712] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Create Profile
            </button>
          </div>
        </div>

        {/* Right: Starting Class Selection & Verified Stat Sheet */}
        <div className="xl:col-span-7 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {STARTING_CLASSES.map((cls) => {
              const selected = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    setSelectedClassId(cls.id);
                    if (targetLevel < cls.startingLevel) {
                      setTargetLevel(cls.startingLevel);
                    }
                  }}
                  className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#221c14] border-[#c8a25a] text-[#f3ead6]'
                      : 'bg-[#14120f] border-[#2b241b] text-[#b7aa92] hover:border-[#463a2b] hover:text-[#eae0cc]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-sm font-semibold truncate">{cls.name}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#c8a25a] shrink-0" />}
                  </div>
                  <div className="font-mono-num text-xs text-[#8d826e] mt-1">
                    Lv {cls.startingLevel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Class Verified Breakdown */}
          <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#262018] pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#f0d8a8]">
                  {selectedClass.name}
                </h2>
                <div className="text-xs text-[#9e927c] mt-0.5">
                  {selectedClass.archetype} · Starting Level {selectedClass.startingLevel} · Stat Total {attributeSum}
                </div>
              </div>
              <div className="font-mono-num text-xs text-[#8d826e]">
                Available Points to RL {targetLevel}:{' '}
                <span className="text-[#c8a25a] font-semibold">
                  {Math.max(0, targetLevel - selectedClass.startingLevel)}
                </span>
              </div>
            </div>

            <p className="text-sm text-[#c4b89f] leading-relaxed">{selectedClass.description}</p>

            {/* Starting Attributes Table */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {ATTRIBUTE_KEYS.map((key) => {
                const meta = ATTRIBUTE_METADATA[key];
                const val = selectedClass.baseAttributes[key];
                return (
                  <div
                    key={key}
                    className="p-3 rounded-md bg-[#0f0d0b] border border-[#262018] flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs text-[#9e927c]">{meta.label}</div>
                      <div className="text-[11px] text-[#6d6354]">{meta.shortLabel}</div>
                    </div>
                    <div className="font-mono-num text-lg font-semibold text-[#eae0cc]">{val}</div>
                  </div>
                );
              })}
            </div>

            {/* Starting Equipment */}
            <div className="pt-2 border-t border-[#262018] text-xs text-[#9e927c]">
              <span className="text-[#c4b89f] font-medium">Starting Gear: </span>
              {selectedClass.startingEquipment.join(' · ')}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
