import React, { useMemo, useState } from 'react';
import { BookMarked, Check, RefreshCw, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { CharacterProfile, SpellItem } from '../types/character';
import { getSpellRequirementStatus } from '../utils/validation';

interface SpellsCompendiumViewProps {
  spells: SpellItem[];
  loading: boolean;
  error: string | null;
  sourceRepo: string;
  regulationVersion: string;
  onRefresh: () => void;
  activeCharacter: CharacterProfile | null;
  onToggleEquipSpell: (spellId: number) => void;
}

type SpellCategoryFilter = 'All' | 'Sorcery' | 'Incantation';
type SpellReadinessFilter = 'all' | 'current' | 'planned' | 'memorized';

export const SpellsCompendiumView: React.FC<SpellsCompendiumViewProps> = ({
  spells,
  loading,
  error,
  sourceRepo,
  regulationVersion,
  onRefresh,
  activeCharacter,
  onToggleEquipSpell,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<SpellCategoryFilter>('All');
  const [readinessFilter, setReadinessFilter] = useState<SpellReadinessFilter>('all');

  const memorizedSpells = useMemo(() => {
    if (!activeCharacter) return [];
    const idSet = new Set(activeCharacter.equippedSpellIds);
    return spells.filter((s) => idSet.has(s.id));
  }, [spells, activeCharacter]);

  const totalMemorySlotsUsed = useMemo(
    () => memorizedSpells.reduce((sum, s) => sum + s.slotsUsed, 0),
    [memorizedSpells]
  );

  const filteredSpells = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spells.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.category.toLowerCase().includes(q) &&
        !s.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (activeCharacter && readinessFilter !== 'all') {
        if (readinessFilter === 'memorized') {
          return activeCharacter.equippedSpellIds.includes(s.id);
        }
        if (readinessFilter === 'current') {
          return getSpellRequirementStatus(s, activeCharacter.currentAttributes).met;
        }
        if (readinessFilter === 'planned') {
          return getSpellRequirementStatus(s, activeCharacter.plannedAttributes).met;
        }
      }
      return true;
    });
  }, [spells, category, search, activeCharacter, readinessFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262018] pb-5">
        <div>
          <div className="text-xs text-[#9e927c]">
            Source: EldenRingDatabase/erdb · Regulation {regulationVersion} ·{' '}
            <span className="font-mono-num">{spells.length}</span> spells
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] mt-1">
            Spells & Incantations
          </h1>
          <p className="text-sm text-[#a89b84] mt-1">
            Sorceries and Incantations parsed from ERDB. Track memorized spells, total memory slots,
            and INT / FAI / ARC requirements against your build.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {activeCharacter && (
            <div className="px-3.5 py-2 rounded-md border border-[#2d251b] bg-[#14120f] text-xs text-[#c4b89f] flex items-center gap-2">
              <BookMarked className="w-3.5 h-3.5 text-[#c8a25a]" />
              <span>
                Memory Slots:{' '}
                <span className="font-mono-num font-semibold text-[#eae0cc]">
                  {totalMemorySlotsUsed}
                </span>{' '}
                / 10 base ({memorizedSpells.length} memorized)
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3a3124] bg-[#14120f] hover:bg-[#1e1913] text-xs font-medium text-[#eae0cc] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync ERDB
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative flex-1 min-w-[220px] sm:w-64">
            <Search className="w-4 h-4 text-[#7c7160] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sorceries & incantations..."
              aria-label="Search ERDB spells"
              className="w-full pl-9 pr-3 py-2 rounded-md bg-[#14120f] border border-[#2d251b] text-sm text-[#eae0cc] placeholder-[#6e6454] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-md bg-[#14120f] border border-[#2b241b]">
            {(['All', 'Sorcery', 'Incantation'] as SpellCategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-[#251f17] text-[#f0d8a8]'
                    : 'text-[#9e927c] hover:text-[#eae0cc]'
                }`}
              >
                {cat === 'All' ? 'All Schools' : cat}
              </button>
            ))}
          </div>
        </div>

        {activeCharacter && (
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#14120f] border border-[#2b241b] overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['current', 'Castable Now'],
                ['planned', 'Castable Planned'],
                ['memorized', `Memorized (${activeCharacter.equippedSpellIds.length})`],
              ] as Array<[SpellReadinessFilter, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setReadinessFilter(val)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  readinessFilter === val
                    ? 'bg-[#251f17] text-[#f0d8a8]'
                    : 'text-[#9e927c] hover:text-[#eae0cc]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#7c352f] bg-[#2a1412] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#e68a82] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-medium text-[#f4c6c2]">
                Unable to load spells from ERDB repository
              </div>
              <div className="text-xs text-[#d6a29d]">
                {error} (Source: {sourceRepo})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 rounded-md bg-[#8a2e28] hover:bg-[#a63831] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            Retry Fetch
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && spells.length === 0 ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] divide-y divide-[#221c15]">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-52 bg-[#241f18] rounded" />
                <div className="h-3 w-36 bg-[#1c1812] rounded" />
              </div>
              <div className="h-4 w-32 bg-[#241f18] rounded hidden sm:block" />
              <div className="h-7 w-24 bg-[#241f18] rounded" />
            </div>
          ))}
        </div>
      ) : filteredSpells.length === 0 && !error ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-10 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-[#8d826e] mx-auto" />
          <div className="text-sm font-medium text-[#eae0cc]">No matching spells found</div>
          <p className="text-xs text-[#8d826e]">
            Try clearing the search query or changing the school/castable filter.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#262018] bg-[#110f0c] flex items-center justify-between text-xs text-[#8d826e]">
            <span>
              Showing <span className="font-mono-num text-[#eae0cc]">{filteredSpells.length}</span>{' '}
              spells
            </span>
            <span className="hidden sm:inline">
              Requirements checked against{' '}
              {activeCharacter ? `${activeCharacter.name} (Current & Planned)` : 'no active character'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262018] bg-[#110f0c] text-[11px] font-medium text-[#8d826e]">
                  <th className="py-2.5 px-4">Spell</th>
                  <th className="py-2.5 px-3 text-center">Slots</th>
                  <th className="py-2.5 px-3 text-right">FP Cost</th>
                  <th className="py-2.5 px-3 text-center">Requirements (INT / FAI / ARC)</th>
                  <th className="py-2.5 px-3 hidden lg:table-cell">Traits</th>
                  {activeCharacter && <th className="py-2.5 px-4 text-right">Status & Memorize</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#221c15] text-sm">
                {filteredSpells.map((spell) => {
                  const isMemorized = activeCharacter
                    ? activeCharacter.equippedSpellIds.includes(spell.id)
                    : false;
                  const currentCheck = activeCharacter
                    ? getSpellRequirementStatus(spell, activeCharacter.currentAttributes)
                    : null;
                  const plannedCheck = activeCharacter
                    ? getSpellRequirementStatus(spell, activeCharacter.plannedAttributes)
                    : null;

                  const traits = [
                    spell.holdAction !== 'None' ? spell.holdAction : null,
                    spell.isWeaponBuff ? 'Weapon Buff' : null,
                    spell.isShieldBuff ? 'Shield Buff' : null,
                    spell.isHorsebackCastable ? 'Horseback' : null,
                  ].filter(Boolean);

                  return (
                    <tr key={spell.id} className="hover:bg-[#191612] transition-colors">
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-[#eae0cc]">{spell.name}</div>
                        <div className="text-xs text-[#8d826e] truncate">
                          {spell.category}
                          {spell.summary ? ` · ${spell.summary}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center font-mono-num text-xs text-[#c4b89f]">
                        {spell.slotsUsed}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num text-xs text-[#b7aa92]">
                        {spell.fpCost}
                        {spell.fpExtra > 0 ? ` (+${spell.fpExtra})` : ''}
                      </td>

                      <td className="py-3 px-3 text-center font-mono-num text-xs text-[#d6cbb6]">
                        {spell.requirements.intelligence} / {spell.requirements.faith} /{' '}
                        {spell.requirements.arcane}
                      </td>

                      <td className="py-3 px-3 text-xs text-[#8d826e] hidden lg:table-cell">
                        {traits.join(' · ') || 'Standard'}
                      </td>

                      {activeCharacter && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-3 justify-end">
                            <span className="text-xs">
                              {currentCheck?.met ? (
                                <span className="text-[#78b878]">Ready</span>
                              ) : plannedCheck?.met ? (
                                <span className="text-[#d6b46e]">Planned</span>
                              ) : (
                                <span className="text-[#d96b62]">
                                  {plannedCheck?.missing
                                    .map((m) => `+${m.deficit} ${m.label}`)
                                    .join(', ')}
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleEquipSpell(spell.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isMemorized
                                  ? 'bg-[#262016] border-[#c8a25a] text-[#f0d8a8]'
                                  : 'bg-[#0f0d0b] border-[#332a1e] text-[#9e927c] hover:text-[#eae0cc]'
                              }`}
                            >
                              {isMemorized && <Check className="w-3 h-3" />}
                              {isMemorized ? 'Memorized' : 'Memorize'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
