import React, { useMemo, useState } from 'react';
import { Check, RefreshCw, Search, ShieldAlert, Swords } from 'lucide-react';
import { getScalingGrade } from '../data/startingClasses';
import { CharacterProfile, WeaponItem } from '../types/character';
import { getWeaponRequirementStatus } from '../utils/validation';

interface WeaponsArmoryViewProps {
  weapons: WeaponItem[];
  loading: boolean;
  error: string | null;
  sourceRepo: string;
  regulationVersion: string;
  onRefresh: () => void;
  activeCharacter: CharacterProfile | null;
  twoHandingStrength: boolean;
  onToggleTwoHanding: () => void;
  onToggleEquipWeapon: (weaponId: number) => void;
}

type EquippableFilter = 'all' | 'current' | 'planned' | 'tracked';

export const WeaponsArmoryView: React.FC<WeaponsArmoryViewProps> = ({
  weapons,
  loading,
  error,
  sourceRepo,
  regulationVersion,
  onRefresh,
  activeCharacter,
  twoHandingStrength,
  onToggleTwoHanding,
  onToggleEquipWeapon,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [equippableFilter, setEquippableFilter] = useState<EquippableFilter>('all');

  const categories = useMemo(() => {
    const set = new Set(weapons.map((w) => w.category));
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [weapons]);

  const filteredWeapons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weapons.filter((w) => {
      if (category !== 'All' && w.category !== category) return false;
      if (q && !w.name.toLowerCase().includes(q) && !w.category.toLowerCase().includes(q)) {
        return false;
      }
      if (activeCharacter && equippableFilter !== 'all') {
        if (equippableFilter === 'tracked') {
          return activeCharacter.equippedWeaponIds.includes(w.id);
        }
        if (equippableFilter === 'current') {
          return getWeaponRequirementStatus(
            w,
            activeCharacter.currentAttributes,
            twoHandingStrength
          ).met;
        }
        if (equippableFilter === 'planned') {
          return getWeaponRequirementStatus(
            w,
            activeCharacter.plannedAttributes,
            twoHandingStrength
          ).met;
        }
      }
      return true;
    });
  }, [weapons, category, search, activeCharacter, equippableFilter, twoHandingStrength]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262018] pb-5">
        <div>
          <div className="text-xs text-[#9e927c]">
            Source: EldenRingDatabase/erdb · Regulation {regulationVersion} ·{' '}
            <span className="font-mono-num">{weapons.length}</span> armaments
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] mt-1">
            Weapons Armory
          </h1>
          <p className="text-sm text-[#a89b84] mt-1">
            Live armament data parsed from the ERDB repository. Check stat requirements and track
            weapons for your active character.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onToggleTwoHanding}
            className={`px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              twoHandingStrength
                ? 'bg-[#251f17] border-[#c8a25a] text-[#f0d8a8]'
                : 'bg-[#14120f] border-[#2d251b] text-[#9e927c] hover:text-[#eae0cc]'
            }`}
          >
            Two-Handing (1.5x STR): {twoHandingStrength ? 'On' : 'Off'}
          </button>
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
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[220px] sm:w-64">
            <Search className="w-4 h-4 text-[#7c7160] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search weapons..."
              aria-label="Search ERDB weapons"
              className="w-full pl-9 pr-3 py-2 rounded-md bg-[#14120f] border border-[#2d251b] text-sm text-[#eae0cc] placeholder-[#6e6454] focus:outline-none focus:border-[#c8a25a]"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by weapon category"
            className="px-3 py-2 rounded-md bg-[#14120f] border border-[#2d251b] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>

        {activeCharacter && (
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#14120f] border border-[#2b241b] overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['current', 'Ready Now'],
                ['planned', 'Ready Planned'],
                ['tracked', `Tracked (${activeCharacter.equippedWeaponIds.length})`],
              ] as Array<[EquippableFilter, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setEquippableFilter(val)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  equippableFilter === val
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
                Unable to load armaments from ERDB repository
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
      {loading && weapons.length === 0 ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] divide-y divide-[#221c15]">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-48 bg-[#241f18] rounded" />
                <div className="h-3 w-32 bg-[#1c1812] rounded" />
              </div>
              <div className="h-4 w-40 bg-[#241f18] rounded hidden sm:block" />
              <div className="h-7 w-20 bg-[#241f18] rounded" />
            </div>
          ))}
        </div>
      ) : filteredWeapons.length === 0 && !error ? (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-10 text-center space-y-2">
          <Swords className="w-6 h-6 text-[#8d826e] mx-auto" />
          <div className="text-sm font-medium text-[#eae0cc]">No matching weapons found</div>
          <p className="text-xs text-[#8d826e]">
            Try clearing the search query or switching the equippable filter.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#262018] bg-[#110f0c] flex items-center justify-between text-xs text-[#8d826e]">
            <span>
              Showing <span className="font-mono-num text-[#eae0cc]">{filteredWeapons.length}</span>{' '}
              weapons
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
                  <th className="py-2.5 px-4">Weapon</th>
                  <th className="py-2.5 px-3 text-right">Wt</th>
                  <th className="py-2.5 px-3 text-center">Requirements (S / D / I / F / A)</th>
                  <th className="py-2.5 px-3 text-center hidden md:table-cell">Scaling</th>
                  <th className="py-2.5 px-3 text-right hidden lg:table-cell">Base Attack</th>
                  {activeCharacter && <th className="py-2.5 px-4 text-right">Status & Track</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#221c15] text-sm">
                {filteredWeapons.slice(0, 160).map((weapon) => {
                  const isTracked = activeCharacter
                    ? activeCharacter.equippedWeaponIds.includes(weapon.id)
                    : false;
                  const currentCheck = activeCharacter
                    ? getWeaponRequirementStatus(
                        weapon,
                        activeCharacter.currentAttributes,
                        twoHandingStrength
                      )
                    : null;
                  const plannedCheck = activeCharacter
                    ? getWeaponRequirementStatus(
                        weapon,
                        activeCharacter.plannedAttributes,
                        twoHandingStrength
                      )
                    : null;

                  const dmgParts = [
                    weapon.damage.physical > 0 ? `Phy ${weapon.damage.physical}` : null,
                    weapon.damage.magic > 0 ? `Mag ${weapon.damage.magic}` : null,
                    weapon.damage.fire > 0 ? `Fir ${weapon.damage.fire}` : null,
                    weapon.damage.lightning > 0 ? `Ltn ${weapon.damage.lightning}` : null,
                    weapon.damage.holy > 0 ? `Hol ${weapon.damage.holy}` : null,
                  ].filter(Boolean);

                  return (
                    <tr key={weapon.id} className="hover:bg-[#191612] transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#eae0cc]">{weapon.name}</div>
                        <div className="text-xs text-[#8d826e]">
                          {weapon.category} · {weapon.upgradeMaterial}
                          {weapon.allowAshOfWar ? ' · Infusable' : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num text-xs text-[#b7aa92]">
                        {weapon.weight.toFixed(1)}
                      </td>

                      <td className="py-3 px-3 text-center font-mono-num text-xs">
                        <span className="text-[#d6cbb6]">
                          {weapon.requirements.strength} / {weapon.requirements.dexterity} /{' '}
                          {weapon.requirements.intelligence} / {weapon.requirements.faith} /{' '}
                          {weapon.requirements.arcane}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center font-mono-num text-xs text-[#c8a25a] hidden md:table-cell">
                        {getScalingGrade(weapon.scaling.strength)} /{' '}
                        {getScalingGrade(weapon.scaling.dexterity)} /{' '}
                        {getScalingGrade(weapon.scaling.intelligence)} /{' '}
                        {getScalingGrade(weapon.scaling.faith)} /{' '}
                        {getScalingGrade(weapon.scaling.arcane)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num text-xs text-[#b7aa92] hidden lg:table-cell">
                        {dmgParts.join(' · ') || '—'}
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
                              onClick={() => onToggleEquipWeapon(weapon.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isTracked
                                  ? 'bg-[#262016] border-[#c8a25a] text-[#f0d8a8]'
                                  : 'bg-[#0f0d0b] border-[#332a1e] text-[#9e927c] hover:text-[#eae0cc]'
                              }`}
                            >
                              {isTracked && <Check className="w-3 h-3" />}
                              {isTracked ? 'Tracked' : 'Track'}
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
          {filteredWeapons.length > 160 && (
            <div className="px-4 py-2.5 border-t border-[#262018] text-xs text-[#8d826e] text-center">
              Showing first 160 matching armaments. Narrow your search or select a weapon category
              above to inspect specific entries.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
