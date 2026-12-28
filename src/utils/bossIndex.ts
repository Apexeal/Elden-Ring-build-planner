import {
  AmmoItem,
  ArmorItem,
  BossCategory,
  BossEquipmentKind,
  BossEquipmentRef,
  BossEquipmentRelation,
  BossRecord,
  ErItemLocationsData,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';

export interface BossEquipmentSourceLink {
  bossId: string;
  bossName: string;
  bossCategory: BossCategory;
  region: string;
  relation: BossEquipmentRelation;
  acquisitionNote?: string;
}

export interface BossCategoryStyle {
  label: string;
  borderClass: string;
  accentTextClass: string;
  badgeBgClass: string;
  markerColor: string;
  order: number;
}

export const BOSS_CATEGORY_STYLES: Record<BossCategory, BossCategoryStyle> = {
  'Final Boss': {
    label: 'Final Boss',
    borderClass: 'border-[#DDD9CC]/70',
    accentTextClass: 'text-[#DDD9CC]',
    badgeBgClass: 'bg-[#34383A]/90 border-[#DDD9CC]/50',
    markerColor: '#DDD9CC',
    order: 0,
  },
  Shardbearer: {
    label: 'Shardbearer',
    borderClass: 'border-[#B49A62]/80',
    accentTextClass: 'text-[#B49A62]',
    badgeBgClass: 'bg-[#2a261c]/90 border-[#B49A62]/70',
    markerColor: '#B49A62',
    order: 1,
  },
  Demigod: {
    label: 'Demigod',
    borderClass: 'border-[#B49A62]/75',
    accentTextClass: 'text-[#B49A62]',
    badgeBgClass: 'bg-[#2a261c]/85 border-[#B49A62]/60',
    markerColor: '#B49A62',
    order: 2,
  },
  Legend: {
    label: 'Legend',
    borderClass: 'border-[#C49F59]/65',
    accentTextClass: 'text-[#C49F59]',
    badgeBgClass: 'bg-[#26231c]/90 border-[#C49F59]/55',
    markerColor: '#C49F59',
    order: 3,
  },
  'Great Enemy': {
    label: 'Great Enemy',
    borderClass: 'border-[#8E7B57]/60',
    accentTextClass: 'text-[#c9b78f]',
    badgeBgClass: 'bg-[#202326]/95 border-[#8E7B57]/55',
    markerColor: '#8E7B57',
    order: 4,
  },
  'Field Boss': {
    label: 'Field Boss',
    borderClass: 'border-[#665D4B]/70',
    accentTextClass: 'text-[#969A98]',
    badgeBgClass: 'bg-[#1a1d1f]/95 border-[#665D4B]/65',
    markerColor: '#969A98',
    order: 5,
  },
  'Dungeon Boss': {
    label: 'Dungeon Boss',
    borderClass: 'border-[#55595c]/80',
    accentTextClass: 'text-[#969A98]',
    badgeBgClass: 'bg-[#17191b]/95 border-[#55595c]/75',
    markerColor: '#777b7e',
    order: 6,
  },
};

export const BOSS_RELATION_LABELS: Record<BossEquipmentRelation, string> = {
  direct_drop: 'Boss Drop',
  remembrance_weapon: 'Remembrance',
  remembrance_spell: 'Remembrance Spell',
  remembrance_talisman: 'Remembrance Talisman',
  remembrance_tool: 'Remembrance Tool',
  boss_shop_unlock: 'Enia Shop Unlock',
  arena_pickup: 'Arena Pickup',
  quest_reward: 'Post-Boss Quest',
};

/**
 * Normalizes item keys across the app ("quickItem:<id>" and "tool:<id>" refer to the same ERDB tools).
 */
export function normalizeItemKey(itemKey: string): string {
  if (itemKey.startsWith('quickItem:')) {
    return `tool:${itemKey.slice('quickItem:'.length)}`;
  }
  return itemKey;
}

export function buildCanonicalItemKey(kind: BossEquipmentKind | 'quickItem', id: number): string {
  const normalizedKind = kind === 'quickItem' ? 'tool' : kind;
  return `${normalizedKind}:${id}`;
}

export function buildBossesByItemKeyMap(
  bosses: BossRecord[]
): Map<string, BossEquipmentSourceLink[]> {
  const map = new Map<string, BossEquipmentSourceLink[]>();
  for (const boss of bosses) {
    const refs = [...boss.associatedEquipment, ...boss.associatedSpells];
    for (const ref of refs) {
      const key = normalizeItemKey(ref.itemKey);
      const list = map.get(key) || [];
      list.push({
        bossId: boss.id,
        bossName: boss.name,
        bossCategory: boss.category,
        region: boss.region,
        relation: ref.relation,
        acquisitionNote: ref.acquisitionNote,
      });
      map.set(key, list);
    }
  }
  return map;
}

export function getBossSourcesForItem(
  itemKey: string,
  index: Map<string, BossEquipmentSourceLink[]>
): BossEquipmentSourceLink[] {
  return index.get(normalizeItemKey(itemKey)) || [];
}

export interface BossDirectoryFilters {
  search: string;
  region: string;
  category: string;
  requirement: 'all' | 'required' | 'optional';
  edition?: 'all' | 'base' | 'dlc';
  sort: 'alpha-asc' | 'alpha-desc';
}

export function getBossRegions(bosses: BossRecord[]): string[] {
  const set = new Set<string>();
  for (const b of bosses) {
    if (b.region) set.add(b.region);
    for (const enc of b.encounters) {
      if (enc.region) set.add(enc.region);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getBossCategories(bosses: BossRecord[]): BossCategory[] {
  const set = new Set<BossCategory>();
  for (const b of bosses) {
    set.add(b.category);
  }
  return Array.from(set).sort(
    (a, b) => BOSS_CATEGORY_STYLES[a].order - BOSS_CATEGORY_STYLES[b].order
  );
}

export function filterAndSortBosses(
  bosses: BossRecord[],
  filters: BossDirectoryFilters
): BossRecord[] {
  const q = filters.search.trim().toLowerCase();
  const edition = filters.edition ?? 'all';
  const filtered = bosses.filter((boss) => {
    if (q) {
      const matchesName = boss.name.toLowerCase().includes(q);
      const matchesTitle = boss.title?.toLowerCase().includes(q) ?? false;
      const matchesSub = boss.subLocation.toLowerCase().includes(q);
      const matchesRegion = boss.region.toLowerCase().includes(q);
      if (!matchesName && !matchesTitle && !matchesSub && !matchesRegion) {
        return false;
      }
    }

    if (edition === 'base' && boss.isDlc) return false;
    if (edition === 'dlc' && !boss.isDlc) return false;

    if (filters.region !== 'All') {
      const inPrimary = boss.region === filters.region;
      const inEncounters = boss.encounters.some((enc) => enc.region === filters.region);
      if (!inPrimary && !inEncounters) return false;
    }

    if (filters.category !== 'All' && boss.category !== filters.category) {
      return false;
    }

    if (filters.requirement === 'required' && boss.optional) return false;
    if (filters.requirement === 'optional' && !boss.optional) return false;

    return true;
  });

  filtered.sort((a, b) =>
    filters.sort === 'alpha-asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
  );
  return filtered;
}

export interface ErdbCatalogMaps {
  weaponsById: Map<number, WeaponItem>;
  armorById: Map<number, ArmorItem>;
  talismansById: Map<number, TalismanItem>;
  spellsById: Map<number, SpellItem>;
  ammoById: Map<number, AmmoItem>;
  toolsById: Map<number, QuickItem>;
}

export interface ResolvedBossItem {
  ref: BossEquipmentRef;
  canonicalKey: string;
  name: string;
  categoryLabel: string;
  statSummary: string;
  image?: string;
  hasMapLocation: boolean;
  foundInCatalog: boolean;
}

export function resolveBossEquipmentRef(
  ref: BossEquipmentRef,
  maps: ErdbCatalogMaps,
  locationsData?: ErItemLocationsData | null
): ResolvedBossItem {
  const canonicalKey = normalizeItemKey(ref.itemKey);
  const hasMapLocation = Boolean(
    locationsData?.items &&
      (locationsData.items[canonicalKey]?.length || locationsData.items[ref.itemKey]?.length)
  );

  switch (ref.kind) {
    case 'weapon': {
      const w = maps.weaponsById.get(ref.id);
      if (!w) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Armament (#${ref.id})`,
          categoryLabel: 'Armament',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      return {
        ref,
        canonicalKey,
        name: w.name,
        categoryLabel: w.category,
        statSummary: `Wt ${w.weight.toFixed(1)} · ${w.upgradeMaterial === 'Somber Smithing Stone' ? 'Somber' : w.upgradeMaterial === 'Smithing Stone' ? 'Smithing' : 'Unique'}`,
        image: w.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
    case 'armor': {
      const a = maps.armorById.get(ref.id);
      if (!a) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Armor (#${ref.id})`,
          categoryLabel: 'Armor',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      return {
        ref,
        canonicalKey,
        name: a.name,
        categoryLabel: `${a.category} Armor`,
        statSummary: `Wt ${a.weight.toFixed(1)} · Poise ${a.resistances.poise}`,
        image: a.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
    case 'talisman': {
      const t = maps.talismansById.get(ref.id);
      if (!t) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Talisman (#${ref.id})`,
          categoryLabel: 'Talisman',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      return {
        ref,
        canonicalKey,
        name: t.name,
        categoryLabel: 'Talisman',
        statSummary: t.summary || `Wt ${t.weight.toFixed(1)}`,
        image: t.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
    case 'spell': {
      const s = maps.spellsById.get(ref.id);
      if (!s) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Spell (#${ref.id})`,
          categoryLabel: 'Spell',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      const reqParts: string[] = [];
      if (s.requirements.intelligence > 0) reqParts.push(`INT ${s.requirements.intelligence}`);
      if (s.requirements.faith > 0) reqParts.push(`FAI ${s.requirements.faith}`);
      if (s.requirements.arcane > 0) reqParts.push(`ARC ${s.requirements.arcane}`);
      return {
        ref,
        canonicalKey,
        name: s.name,
        categoryLabel: s.category,
        statSummary: `${s.fpCost} FP · ${s.slotsUsed} Slot${s.slotsUsed === 1 ? '' : 's'}${reqParts.length ? ` · ${reqParts.join(' / ')}` : ''}`,
        image: s.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
    case 'ammo': {
      const a = maps.ammoById.get(ref.id);
      if (!a) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Ammo (#${ref.id})`,
          categoryLabel: 'Ammo',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      return {
        ref,
        canonicalKey,
        name: a.name,
        categoryLabel: a.category,
        statSummary: a.attackAttributes.join('/') || a.category,
        image: a.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
    case 'tool': {
      const q = maps.toolsById.get(ref.id);
      if (!q) {
        return {
          ref,
          canonicalKey,
          name: `Unknown Item (#${ref.id})`,
          categoryLabel: 'Tool',
          statSummary: 'Not found in loaded ERDB catalog',
          hasMapLocation,
          foundInCatalog: false,
        };
      }
      return {
        ref,
        canonicalKey,
        name: q.name,
        categoryLabel: q.category,
        statSummary: q.summary || (q.fpCost > 0 ? `${q.fpCost} FP` : 'Reusable Tool'),
        image: q.image,
        hasMapLocation,
        foundInCatalog: true,
      };
    }
  }
}

export function mapBossKindToSlotIconKind(kind: BossEquipmentKind) {
  switch (kind) {
    case 'weapon':
      return 'rightHand' as const;
    case 'armor':
      return 'chest' as const;
    case 'talisman':
      return 'talisman' as const;
    case 'spell':
      return 'spell' as const;
    case 'ammo':
      return 'arrows' as const;
    case 'tool':
      return 'quickItem' as const;
  }
}

export function formatRunes(runes: number | null): string {
  if (runes === null || !Number.isFinite(runes)) return 'Unknown';
  return runes.toLocaleString('en-US');
}

export function formatHealth(hp: number | null): string {
  if (hp === null || !Number.isFinite(hp)) return 'Unknown';
  return hp.toLocaleString('en-US');
}
