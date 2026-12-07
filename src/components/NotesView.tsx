import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { getStartingClass } from '../data/startingClasses';
import { CharacterProfile } from '../types/character';

interface NotesViewProps {
  character: CharacterProfile;
  onUpdateNotesAndTags: (updates: { goals: string; notes: string; tags: string[] }) => void;
}

export const NotesView: React.FC<NotesViewProps> = ({ character, onUpdateNotesAndTags }) => {
  const [tagInput, setTagInput] = useState('');
  const startingClass = getStartingClass(character.startingClassId);

  const handleAddTag = () => {
    const clean = tagInput.trim();
    if (!clean || character.tags.includes(clean)) {
      setTagInput('');
      return;
    }
    onUpdateNotesAndTags({
      goals: character.goals,
      notes: character.notes,
      tags: [...character.tags, clean],
    });
    setTagInput('');
  };

  const handleRemoveTag = (tag: string) => {
    onUpdateNotesAndTags({
      goals: character.goals,
      notes: character.notes,
      tags: character.tags.filter((t) => t !== tag),
    });
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#262018] pb-5">
        <div className="text-xs text-[#9e927c]">
          {character.name} · {startingClass.name}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] mt-1">
          Notes & Build Journal
        </h1>
        <p className="text-sm text-[#a89b84] mt-1">
          Keep track of build objectives, talisman slots, quest checkpoints, and custom profile
          tags.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6 rounded-lg border border-[#2b241b] bg-[#14120f] p-6">
          <div className="space-y-2">
            <label htmlFor="notes-goals" className="block text-xs font-medium text-[#c4b89f]">
              Primary Build Goal
            </label>
            <input
              id="notes-goals"
              type="text"
              value={character.goals}
              onChange={(e) =>
                onUpdateNotesAndTags({
                  goals: e.target.value,
                  notes: character.notes,
                  tags: character.tags,
                })
              }
              placeholder="e.g. Reach 60 Vigor and 80 Faith for Erdtree Seal scaling"
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="notes-body" className="block text-xs font-medium text-[#c4b89f]">
              Personal Notes & Checklist
            </label>
            <textarea
              id="notes-body"
              rows={12}
              value={character.notes}
              onChange={(e) =>
                onUpdateNotesAndTags({
                  goals: character.goals,
                  notes: e.target.value,
                  tags: character.tags,
                })
              }
              placeholder="Record spells, talismans, Wondrous Physick tears, smithing stone routes, or NPC quest reminders..."
              className="w-full px-3.5 py-3 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] placeholder-[#655b4c] leading-relaxed focus:outline-none focus:border-[#c8a25a] resize-y"
            />
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          {/* Custom Tags */}
          <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#eae0cc]">Custom Tags</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag..."
                aria-label="Add custom tag"
                className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="p-2 rounded-md border border-[#3d3224] bg-[#1d1812] text-[#eae0cc] hover:bg-[#272018] cursor-pointer"
                aria-label="Add tag"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {character.tags.length === 0 ? (
              <p className="text-xs text-[#8d826e]">
                No tags assigned yet. Tags make filtering profiles easier.
              </p>
            ) : (
              <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#c4b89f]">
                {character.tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1.5">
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

          {/* Milestone Notes Digest */}
          <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#eae0cc]">
              Milestone Notes
            </h2>
            {character.progressionHistory.filter((m) => m.note.trim().length > 0).length === 0 ? (
              <p className="text-xs text-[#8d826e]">
                Notes added to progression milestones will appear here for quick reference.
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[#221c15]">
                {[...character.progressionHistory]
                  .reverse()
                  .filter((m) => m.note.trim().length > 0)
                  .map((ms) => (
                    <li key={ms.id} className="pt-2.5 first:pt-0 text-xs space-y-1">
                      <div className="text-[#e3c17a] font-medium">
                        {ms.label} · <span className="font-mono-num">RL {ms.level}</span>
                      </div>
                      <div className="text-[#b7aa92]">{ms.note}</div>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
