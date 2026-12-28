import React, { useMemo, useState } from 'react';
import { MapPin, RefreshCw, Search, ShieldAlert, Swords } from 'lucide-react';
import {
  BossRecord,
  ErItemLocationsData,
} from '../types/character';
import {
  BOSS_CATEGORY_STYLES,
  ErdbCatalogMaps,
  filterAndSortBosses,
  formatHealth,
  getBossCategories,
  getBossRegions,
} from '../utils/bossIndex';
import { BossDetailView } from './BossDetailView';
import { BossPortrait } from './BossPortrait';

interface BossDirectoryViewProps {
  bosses: BossRecord[];
  loading: boolean;
  error: string | null;
  selectedBossId: string | null;
  onSelectBoss: (bossId: string | null) => void;
  onRetry: () => void;
  catalogMaps: ErdbCatalogMaps;
  locationsData: ErItemLocationsData | null;
  onLocateItem?: (itemKey: string) => void;
  onOpenDamageCalc?: (presetId: string) => void;
}

export const BossDirectoryView: React.FC<BossDirectoryViewProps> = ({
  bosses,
  loading,
  error,
  selectedBossId,
  onSelectBoss,
  onRetry,
  catalogMaps,
  locationsData,
  onLocateItem,
  onOpenDamageCalc,
}) => {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [requirementFilter, setRequirementFilter] = useState<'all' | 'required' | 'optional'>('all');
  const [editionFilter, setEditionFilter] = useState<'all' | 'base' | 'dlc'>('all');
  const [sortOrder, setSortOrder] = useState<'alpha-asc' | 'alpha-desc'>('alpha-asc');

  const regions = useMemo(() => ['All', ...getBossRegions(bosses)], [bosses]);
  const categories = useMemo(() => ['All', ...getBossCategories(bosses)], [bosses]);

  const filteredBosses = useMemo(
    () =>
      filterAndSortBosses(bosses, {
        search,
        region: regionFilter,
        category: categoryFilter,
        requirement: requirementFilter,
        edition: editionFilter,
        sort: sortOrder,
      }),
    [bosses, search, regionFilter, categoryFilter, requirementFilter, editionFilter, sortOrder]
  );

  const selectedBoss = useMemo(
    () => (selectedBossId ? bosses.find((b) => b.id === selectedBossId) ?? null : null),
    [bosses, selectedBossId]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    regionFilter !== 'All' ||
    categoryFilter !== 'All' ||
    requirementFilter !== 'all' ||
    editionFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setRegionFilter('All');
    setCategoryFilter('All');
    setRequirementFilter('all');
    setEditionFilter('all');
  };

  if (loading) {
    return (
      <div className="er-panel p-10 text-center space-y-2">
        <div className="font-display text-base text-[#B49A62]">Loading Boss Directory</div>
        <p className="text-xs text-[#969A98]">Reading boss records and equipment references...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="er-panel p-8 text-center space-y-3 border border-[#8c4a45]">
        <div className="inline-flex items-center gap-2 font-display text-base text-[#c47a74]">
          <ShieldAlert className="w-4 h-4" />
          Unable to Load Boss Database
        </div>
        <p className="text-xs text-[#969A98]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B49A62] bg-[#34383A] text-xs text-[#DDD9CC] hover:text-[#B49A62] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (selectedBoss) {
    return (
      <BossDetailView
        boss={selectedBoss}
        catalogMaps={catalogMaps}
        locationsData={locationsData}
        onBack={() => onSelectBoss(null)}
        onLocateItem={onLocateItem}
        onOpenDamageCalc={onOpenDamageCalc}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Directory Header & Controls */}
      <div className="er-panel p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b er-divider pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl text-[#B49A62] tracking-wide">
              Boss Directory
            </h2>
            <p className="text-xs text-[#969A98] mt-0.5">
              Search encounters across the Lands Between, inspect verified stats and locations, and jump straight to linked equipment.
            </p>
          </div>
          <div className="text-xs font-mono-num text-[#969A98]">
            {filteredBosses.length} / {bosses.length} bosses
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-3">
            <Search className="w-3.5 h-3.5 text-[#969A98] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search boss name, title, or location..."
              aria-label="Search bosses"
              className="w-full pl-8 pr-3 py-1.5 bg-[#111315] border border-[#665D4B] text-xs sm:text-sm text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
            />
          </div>

          <select
            value={editionFilter}
            onChange={(e) => setEditionFilter(e.target.value as 'all' | 'base' | 'dlc')}
            aria-label="Filter Base Game or Shadow of the Erdtree DLC"
            className="lg:col-span-2 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="all">Base & DLC</option>
            <option value="base">Base Game</option>
            <option value="dlc">Shadow of the Erdtree</option>
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            aria-label="Filter by region"
            className="lg:col-span-2 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            {regions.map((region) => (
              <option key={region} value={region}>
                {region === 'All' ? 'All Regions' : region}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by boss category"
            className="lg:col-span-2 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <select
            value={requirementFilter}
            onChange={(e) =>
              setRequirementFilter(e.target.value as 'all' | 'required' | 'optional')
            }
            aria-label="Filter required or optional bosses"
            className="lg:col-span-2 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="all">Required & Optional</option>
            <option value="required">Required Only</option>
            <option value="optional">Optional Only</option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'alpha-asc' | 'alpha-desc')}
            aria-label="Sort bosses alphabetically"
            className="lg:col-span-1 px-2 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="alpha-asc">A–Z</option>
            <option value="alpha-desc">Z–A</option>
          </select>
        </div>

        {/* Category Legend & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#969A98]">
            {getBossCategories(bosses).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter((prev) => (prev === cat ? 'All' : cat))}
                className={`inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  categoryFilter === cat ? 'text-[#DDD9CC]' : 'hover:text-[#DDD9CC]'
                }`}
              >
                <span
                  className="w-2 h-2 shrink-0"
                  style={{ backgroundColor: BOSS_CATEGORY_STYLES[cat].markerColor }}
                />
                <span>{cat}</span>
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-[#B49A62] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Boss Card Grid */}
      {filteredBosses.length === 0 ? (
        <div className="er-panel p-10 text-center space-y-2">
          <div className="font-display text-base text-[#B49A62]">No Matching Bosses</div>
          <p className="text-xs text-[#969A98]">
            Try clearing your search term or relaxing the active region and category filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredBosses.map((boss) => {
            const style = BOSS_CATEGORY_STYLES[boss.category];
            const linkedCount =
              boss.associatedEquipment.length + boss.associatedSpells.length;

            return (
              <button
                key={boss.id}
                type="button"
                onClick={() => onSelectBoss(boss.id)}
                className={`group er-panel text-left overflow-hidden flex flex-col border ${style.borderClass} hover:border-[#B49A62] transition-colors cursor-pointer`}
              >
                {/* Portrait */}
                <div className="relative aspect-[16/10] w-full border-b er-divider overflow-hidden bg-[#111315]">
                  <BossPortrait
                    name={boss.name}
                    category={boss.category}
                    imageUrl={boss.image}
                    className="w-full h-full"
                    imgClassName="object-cover object-top group-hover:scale-[1.03]"
                  />

                  {/* Top Category Accent */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                    <span
                      className={`px-2 py-0.5 border text-[10px] font-display uppercase tracking-wider backdrop-blur-[2px] ${style.badgeBgClass} ${style.accentTextClass}`}
                    >
                      {boss.category}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 border text-[10px] tracking-wide backdrop-blur-[2px] ${
                        boss.optional
                          ? 'border-[#665D4B]/70 bg-[#111315]/80 text-[#969A98]'
                          : 'border-[#B49A62]/70 bg-[#1c1912]/90 text-[#DDD9CC]'
                      }`}
                    >
                      {boss.optional ? 'Optional' : 'Required'}
                    </span>
                  </div>
                </div>

                  {/* Card Metadata */}
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm sm:text-[15px] text-[#DDD9CC] group-hover:text-[#B49A62] transition-colors leading-snug">
                        {boss.name}
                      </h3>
                      {boss.isDlc && (
                        <span className="text-[10px] font-mono-num uppercase text-[#B49A62] shrink-0 pt-0.5">
                          DLC
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#969A98]">
                      <MapPin className="w-3 h-3 text-[#81745A] shrink-0" />
                      <span className="truncate">
                        {boss.region}
                        {boss.encounters.length > 1 ? ` (+${boss.encounters.length - 1})` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#81745A] truncate">
                      {boss.subLocation}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t er-divider flex items-center justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-[#969A98]">
                      HP{' '}
                      <span className={boss.health.total !== null ? 'text-[#DDD9CC]' : 'text-[#81745A]'}>
                        {formatHealth(boss.health.total)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#969A98]">
                      <Swords className="w-3 h-3 text-[#B49A62]" />
                      <span className={linkedCount > 0 ? 'text-[#DDD9CC]' : 'text-[#81745A]'}>
                        {linkedCount}
                      </span>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
