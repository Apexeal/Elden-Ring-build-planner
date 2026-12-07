import React, { useState } from 'react';
import { Copy, Download, Edit3, Plus, Shield, Trash2, Check, X } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  getStartingClass,
} from '../data/startingClasses';
import { CharacterProfile } from '../types/character';

interface CharacterProfilesViewProps {
  characters: CharacterProfile[];
  activeCharacterId: string | null;
  onSelectCharacter: (id: string) => void;
  onOpenCreate: () => void;
  onRenameCharacter: (id: string, newName: string) => void;
  onDuplicateCharacter: (id: string) => void;
  onDeleteCharacter: (id: string) => void;
  onExportCharacter: (character: CharacterProfile) => void;
  onNavigateAttributes: (id: string) => void;
}

export const CharacterProfilesView: React.FC<CharacterProfilesViewProps> = ({
  characters,
  activeCharacterId,
  onSelectCharacter,
  onOpenCreate,
  onRenameCharacter,
  onDuplicateCharacter,
  onDeleteCharacter,
  onExportCharacter,
  onNavigateAttributes,
}) => {
  const [bannerFailed, setBannerFailed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('All');

  const allTags = Array.from(
    new Set(characters.flatMap((c) => c.tags))
  ).sort((a, b) => a.localeCompare(b));

  const filteredCharacters = characters.filter((char) => {
    const cls = getStartingClass(char.startingClassId);
    const matchesSearch =
      !searchTerm.trim() ||
      char.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
      cls.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
      char.tags.some((t) => t.toLowerCase().includes(searchTerm.trim().toLowerCase()));
    const matchesTag = selectedTag === 'All' || char.tags.includes(selectedTag);
    return matchesSearch && matchesTag;
  });

  const startRename = (char: CharacterProfile) => {
    setEditingId(char.id);
    setRenameDraft(char.name);
    setConfirmDeleteId(null);
  };

  const commitRename = (id: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed.length > 0) {
      onRenameCharacter(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-8">
      {/* Atmospheric Header Banner */}
      <section className="relative overflow-hidden rounded-lg border border-[#2d251b] bg-[#14120f] min-h-[200px] flex items-center">
        {!bannerFailed && (
          <img
            src="/src/assets/images/er_banner_roundtable_1796612030899.jpg"
            alt="Roundtable chamber illuminated by golden embers"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0d0c0a] via-[#0d0c0a]/85 to-[#0d0c0a]/35"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-3">
          <div className="text-xs font-medium text-[#c8a25a]">
            Roundtable Roster · {characters.length} {characters.length === 1 ? 'Profile' : 'Profiles'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] tracking-wide text-balance">
            Character Profiles
          </h1>
          <p className="text-sm text-[#c4b89f] leading-relaxed">
            Manage multiple Elden Ring builds from starting class through endgame milestones. Select
            any Tarnished to adjust attributes, verify weapon requirements, or plan future levels.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create New Character
            </button>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      {characters.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#262018]">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedTag('All')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedTag === 'All'
                  ? 'bg-[#251f17] text-[#f0d8a8] border border-[#4a3c29]'
                  : 'text-[#9e927c] hover:text-[#eae0cc] border border-transparent'
              }`}
            >
              All Profiles ({characters.length})
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTag === tag
                    ? 'bg-[#251f17] text-[#f0d8a8] border border-[#4a3c29]'
                    : 'text-[#9e927c] hover:text-[#eae0cc] border border-transparent'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by name, class, or tag..."
              aria-label="Filter character profiles"
              className="w-full px-3 py-2 rounded-md bg-[#14120f] border border-[#2d251b] text-sm text-[#eae0cc] placeholder-[#6e6454] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>
        </div>
      )}

      {/* Empty State */}
      {characters.length === 0 ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-md bg-[#1d1914] border border-[#332a1e] flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6 text-[#c8a25a]" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              No Character Profiles Yet
            </h2>
            <p className="text-sm text-[#9c907b]">
              Begin by choosing one of the 10 starting classes and recording your initial build goals,
              or import an existing JSON save from Settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Character
          </button>
        </div>
      ) : filteredCharacters.length === 0 ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-8 text-center text-sm text-[#9c907b]">
          No profiles match "{searchTerm}"{selectedTag !== 'All' ? ` in tag "${selectedTag}"` : ''}.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filteredCharacters.map((char) => {
            const cls = getStartingClass(char.startingClassId);
            const currentLvl = calculateLevelFromAttributes(char.currentAttributes);
            const plannedLvl = calculateLevelFromAttributes(char.plannedAttributes);
            const runesNeeded = calculateCumulativeRuneCost(currentLvl, plannedLvl);
            const isActive = char.id === activeCharacterId;
            const isEditing = editingId === char.id;
            const isConfirmingDelete = confirmDeleteId === char.id;

            return (
              <article
                key={char.id}
                className={`rounded-lg border p-5 transition-colors flex flex-col justify-between gap-5 ${
                  isActive
                    ? 'bg-[#171410] border-[#6b5635]'
                    : 'bg-[#14120f] border-[#2b241b] hover:border-[#3f3527]'
                }`}
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(char.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            aria-label="New character name"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#0d0c0a] border border-[#c8a25a] text-sm text-[#eae0cc] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(char.id)}
                            aria-label="Confirm rename"
                            className="p-1.5 rounded bg-[#c8a25a] text-[#110f0c] hover:bg-[#d6b46e] cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="p-1.5 rounded border border-[#3a3124] text-[#b7aa92] hover:text-[#eae0cc] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <h2 className="font-display text-lg font-semibold text-[#eae0cc] truncate">
                          {char.name}
                        </h2>
                      )}

                      {/* Unboxed Metadata Line */}
                      <div className="flex items-center gap-2 text-xs text-[#9e927c] flex-wrap">
                        <span>{cls.name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          Current Lv {currentLvl}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-[#c8a25a]">
                          Planned Lv {plannedLvl} / {char.targetLevel}
                        </span>
                        {isActive && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#d6b46e] font-medium">Active</span>
                          </>
                        )}
                      </div>
                    </div>

                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectCharacter(char.id)}
                        className="px-3 py-1.5 rounded-md border border-[#4a3c29] text-xs font-medium text-[#eae0cc] hover:bg-[#231d15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Select
                      </button>
                    )}
                  </div>

                  {/* Compact 8-Attribute Strip */}
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 py-3 border-y border-[#262018]">
                    {ATTRIBUTE_KEYS.map((key) => {
                      const curr = char.currentAttributes[key];
                      const plan = char.plannedAttributes[key];
                      const hasDelta = plan > curr;
                      return (
                        <div key={key} className="text-center">
                          <div className="text-[11px] text-[#8d826e]">
                            {ATTRIBUTE_METADATA[key].shortLabel}
                          </div>
                          <div className="font-mono-num text-sm font-semibold text-[#eae0cc]">
                            {curr}
                            {hasDelta && (
                              <span className="text-xs text-[#c8a25a]">→{plan}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Goals / Notes / Tags */}
                  <div className="space-y-1.5 text-xs">
                    {char.goals && (
                      <p className="text-[#c4b89f] line-clamp-2">
                        <span className="text-[#8d826e]">Goal: </span>
                        {char.goals}
                      </p>
                    )}
                    <div className="flex items-center gap-2 text-[#8d826e] flex-wrap">
                      <span>{char.progressionHistory.length} milestones</span>
                      <span aria-hidden="true">·</span>
                      <span>{char.savedPlans.length} saved plans</span>
                      <span aria-hidden="true">·</span>
                      <span>{char.equippedWeaponIds.length} weapons</span>
                      <span aria-hidden="true">·</span>
                      <span>{char.equippedSpellIds.length} spells</span>
                      {runesNeeded > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {runesNeeded.toLocaleString()} runes to planned
                          </span>
                        </>
                      )}
                    </div>
                    {char.tags.length > 0 && (
                      <div className="text-[#a89b84] pt-0.5">
                        Tags: {char.tags.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Profile Actions */}
                <div className="pt-2 border-t border-[#262018] flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onNavigateAttributes(char.id)}
                    className="px-3.5 py-1.5 rounded-md bg-[#231d15] hover:bg-[#2e261c] border border-[#3d3224] text-xs font-medium text-[#f0d8a8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Attributes
                  </button>

                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#d96b62]">Delete profile?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCharacter(char.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1 rounded bg-[#8a2e28] hover:bg-[#a63831] text-white font-medium cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded border border-[#3a3124] text-[#b7aa92] hover:text-[#eae0cc] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startRename(char)}
                        title="Rename profile"
                        className="p-2 rounded-md text-[#9e927c] hover:text-[#eae0cc] hover:bg-[#1f1b16] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateCharacter(char.id)}
                        title="Duplicate profile"
                        className="p-2 rounded-md text-[#9e927c] hover:text-[#eae0cc] hover:bg-[#1f1b16] transition-colors cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportCharacter(char)}
                        title="Export profile JSON"
                        className="p-2 rounded-md text-[#9e927c] hover:text-[#eae0cc] hover:bg-[#1f1b16] transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(char.id)}
                        title="Delete profile"
                        className="p-2 rounded-md text-[#9e927c] hover:text-[#d96b62] hover:bg-[#1f1b16] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
