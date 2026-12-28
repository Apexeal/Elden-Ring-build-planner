import React, { useMemo, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Gem,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  MaterialCategory,
  MaterialLocation,
  MaterialRecord,
  MaterialSourceKind,
} from '../types/character';

interface MaterialsGuideViewProps {
  items: MaterialRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  miner_bell_bearing: "Miner's Bell Bearings",
  glovewort_bell_bearing: "Glovewort Bell Bearings",
  smithing_stone: 'Smithing Stones',
  somber_stone: 'Somber Smithing Stones',
  other_bell_bearing: 'Other Bell Bearings',
};

const SOURCE_LABELS: Record<MaterialSourceKind, string> = {
  map: 'World Pickup',
  enemy: 'Enemy Drop',
  event: 'Event / Chest',
  boss: 'Boss Drop',
};

export const MaterialsGuideView: React.FC<MaterialsGuideViewProps> = ({
  items,
  loading,
  error,
  onRetry,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>('all');
  const [regionFilter, setRegionFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | MaterialSourceKind>('all');
  const [editionFilter, setEditionFilter] = useState<'all' | 'base' | 'dlc'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(
    () => new Set([8950, 8951, 8952, 8953, 8954, 8955])
  );

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      for (const loc of item.locations) {
        if (loc.region) set.add(loc.region);
      }
    }
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .map((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return null;

        const matchingLocations = item.locations.filter((loc: MaterialLocation) => {
          if (editionFilter === 'base' && loc.isDlc) return false;
          if (editionFilter === 'dlc' && !loc.isDlc) return false;
          if (regionFilter !== 'All' && loc.region !== regionFilter) return false;
          if (sourceFilter !== 'all' && loc.source !== sourceFilter) return false;
          if (q) {
            const hay = [
              item.name,
              item.summary,
              loc.region,
              loc.subLocation,
              loc.enemyName || '',
              loc.note || '',
            ]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (matchingLocations.length === 0) return null;
        return {
          ...item,
          locations: matchingLocations,
          totalLocations: item.locations.length,
        };
      })
      .filter((x): x is MaterialRecord & { totalLocations: number } => x !== null);
  }, [items, search, categoryFilter, regionFilter, sourceFilter, editionFilter]);

  const totalMatchingLocations = useMemo(
    () => filteredItems.reduce((sum, item) => sum + item.locations.length, 0),
    [filteredItems]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    categoryFilter !== 'all' ||
    regionFilter !== 'All' ||
    sourceFilter !== 'all' ||
    editionFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setRegionFilter('All');
    setSourceFilter('all');
    setEditionFilter('all');
  };

  const toggleExpanded = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAllVisible = () => {
    setExpandedIds(new Set(filteredItems.map((i) => i.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  if (loading) {
    return (
      <div className="er-panel p-10 text-center space-y-2">
        <div className="font-display text-base text-[#B49A62]">Loading Materials & Bell Bearings</div>
        <p className="text-xs text-[#969A98]">Reading upgrade stone and Bell Bearing locations...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="er-panel p-8 text-center space-y-3 border border-[#8c4a45]">
        <div className="inline-flex items-center gap-2 font-display text-base text-[#c47a74]">
          <ShieldAlert className="w-4 h-4" />
          Unable to Load Materials Database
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

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="er-panel p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b er-divider pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl text-[#B49A62] tracking-wide">
              Smithing Stones & Bell Bearings
            </h2>
            <p className="text-xs text-[#969A98] mt-0.5">
              Datamined base-game and Shadow of the Erdtree locations for Smithing Stones, Somber Smithing Stones, and Bell Bearings.
            </p>
          </div>
          <div className="text-xs font-mono-num text-[#969A98]">
            {filteredItems.length} items · {totalMatchingLocations} locations
          </div>
        </div>

        {/* Category Quick Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All'],
              ['miner_bell_bearing', "Miner's Bell Bearings"],
              ['glovewort_bell_bearing', 'Glovewort Bell Bearings'],
              ['smithing_stone', 'Smithing Stones'],
              ['somber_stone', 'Somber Stones'],
              ['other_bell_bearing', 'Other Bell Bearings'],
            ] as const
          ).map(([id, label]) => {
            const active = categoryFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setCategoryFilter(id)}
                className={`px-2.5 py-1 text-xs font-display tracking-wide border transition-colors cursor-pointer ${
                  active
                    ? 'border-[#B49A62] bg-[#2a261c] text-[#DDD9CC]'
                    : 'border-[#665D4B]/60 bg-[#1a1d1f] text-[#969A98] hover:text-[#DDD9CC] hover:border-[#B49A62]/60'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Search & Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="w-3.5 h-3.5 text-[#969A98] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stone, bell bearing, dungeon, or enemy..."
              aria-label="Search upgrade materials and bell bearings"
              className="w-full pl-8 pr-3 py-1.5 bg-[#111315] border border-[#665D4B] text-xs sm:text-sm text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
            />
          </div>

          <select
            value={editionFilter}
            onChange={(e) => setEditionFilter(e.target.value as 'all' | 'base' | 'dlc')}
            aria-label="Filter Base Game or DLC locations"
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
            className="lg:col-span-3 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            {regions.map((region) => (
              <option key={region} value={region}>
                {region === 'All' ? 'All Regions' : region}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | MaterialSourceKind)}
            aria-label="Filter by source type"
            className="lg:col-span-3 px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
          >
            <option value="all">All Sources</option>
            <option value="map">World Pickup</option>
            <option value="event">Event / Chest</option>
            <option value="enemy">Enemy Drop</option>
            <option value="boss">Boss Drop</option>
          </select>
        </div>

        {/* Actions Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#969A98]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={expandAllVisible}
              className="hover:text-[#B49A62] cursor-pointer"
            >
              Expand all
            </button>
            <span className="text-[#665D4B]">·</span>
            <button
              type="button"
              onClick={collapseAll}
              className="hover:text-[#B49A62] cursor-pointer"
            >
              Collapse all
            </button>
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

      {/* Results List */}
      {filteredItems.length === 0 ? (
        <div className="er-panel p-10 text-center space-y-2">
          <div className="font-display text-base text-[#B49A62]">No Matching Locations</div>
          <p className="text-xs text-[#969A98]">
            Try broadening your search term or clearing the active region and source filters.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const isOpen = expandedIds.has(item.id);
            const isBell = item.category.includes('bell_bearing');

            return (
              <section key={item.id} className="er-panel overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleExpanded(item.id)}
                  aria-expanded={isOpen}
                  className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#34383A]/35 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#B49A62] shrink-0">
                      {isBell ? <Bell className="w-4 h-4" /> : <Gem className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="font-display text-sm sm:text-base text-[#DDD9CC]">
                          {item.name}
                        </h3>
                        <span className="text-[11px] text-[#81745A]">
                          {CATEGORY_LABELS[item.category]}
                        </span>
                        {item.isDlc && (
                          <span className="text-[10px] font-mono-num uppercase text-[#B49A62]">
                            DLC
                          </span>
                        )}
                      </div>
                      {item.summary && (
                        <div className="text-xs text-[#969A98] truncate mt-0.5">
                          {item.summary}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-num text-xs text-[#B49A62]">
                      {item.locations.length}
                      {item.locations.length !== item.totalLocations
                        ? ` / ${item.totalLocations}`
                        : ''}{' '}
                      loc{item.locations.length === 1 ? '' : 's'}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#81745A]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#81745A]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t er-divider divide-y divide-[#2f3235] bg-[#141618]/60">
                    {item.locations.map((loc, idx) => (
                      <div
                        key={`${item.id}-${loc.mapId}-${idx}`}
                        className="px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <MapPin className="w-3 h-3 text-[#B49A62] shrink-0" />
                            <span className="text-[#DDD9CC] font-medium">{loc.subLocation}</span>
                            <span className="text-[#665D4B]">·</span>
                            <span className="text-[#969A98]">{loc.region}</span>
                            {loc.isDlc && (
                              <span className="text-[10px] font-mono-num uppercase text-[#B49A62]">
                                DLC
                              </span>
                            )}
                          </div>
                          {(loc.enemyName || loc.note) && (
                            <div className="pl-5 text-[11px] text-[#969A98] leading-snug">
                              {loc.enemyName ? `Dropped by: ${loc.enemyName}` : ''}
                              {loc.enemyName && loc.note ? ' — ' : ''}
                              {loc.note || ''}
                            </div>
                          )}
                        </div>

                        <div className="pl-5 sm:pl-0 flex flex-wrap items-center sm:justify-end gap-x-3 gap-y-1 shrink-0 font-mono-num text-[11px]">
                          <span className="text-[#B49A62]">{SOURCE_LABELS[loc.source]}</span>
                          {loc.quantity > 1 && (
                            <span className="text-[#DDD9CC]">×{loc.quantity}</span>
                          )}
                          {loc.chance < 1 && (
                            <span className="text-[#969A98]">
                              {Math.round(loc.chance * 1000) / 10}% drop
                            </span>
                          )}
                          {loc.coords3d && (
                            <span className="text-[#81745A]">
                              {loc.mapId} ({loc.coords3d.x}, {loc.coords3d.y}, {loc.coords3d.z})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
