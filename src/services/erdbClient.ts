import {
  AmmoItem,
  ArmorItem,
  AttackElementCorrectRow,
  CalcCorrectGraphRow,
  ErItemLocationsData,
  QuickItem,
  ReinforceLevelRow,
  SpellItem,
  StatusBuildupValues,
  TalismanItem,
  WeaponItem,
} from '../types/character';

export interface ErdbWeaponsResponse {
  ok: boolean;
  sourceRepo: string;
  regulationVersion: string;
  fetchedAt?: string;
  totalCount?: number;
  categories?: string[];
  weapons: WeaponItem[];
  error?: string;
}

export interface ErdbSpellsResponse {
  ok: boolean;
  sourceRepo: string;
  regulationVersion: string;
  fetchedAt?: string;
  totalCount?: number;
  categories?: string[];
  spells: SpellItem[];
  error?: string;
}

export interface ErdbCatalogResponse {
  ok: boolean;
  sourceRepo: string;
  regulationVersion: string;
  fetchedAt: string;
  weapons: WeaponItem[];
  spells: SpellItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  tools: QuickItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  reinforceParams?: Record<number, ReinforceLevelRow>;
  attackElementCorrect?: Record<number, AttackElementCorrectRow>;
  statusEffects?: Record<number, StatusBuildupValues>;
  error?: string;
}

function getStaticCatalogUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}data/erdb-catalog-1.10.0.json`;
}

function shouldPreferStaticCatalog(): boolean {
  if (import.meta.env.VITE_STATIC_PAGES === 'true') return true;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
    return true;
  }
  return false;
}

async function fetchStaticCatalog(forceRefresh = false): Promise<ErdbCatalogResponse> {
  const res = await fetch(getStaticCatalogUrl(), {
    cache: forceRefresh ? 'reload' : 'default',
  });
  if (!res.ok) {
    throw new Error(`Failed to load static ERDB catalog (HTTP ${res.status})`);
  }
  const data = (await res.json()) as ErdbCatalogResponse;
  if (!data || !Array.isArray(data.weapons)) {
    throw new Error('Static ERDB catalog JSON is invalid.');
  }
  return { ...data, ok: true };
}

export async function fetchErdbCatalog(forceRefresh = false): Promise<ErdbCatalogResponse> {
  if (shouldPreferStaticCatalog()) {
    return fetchStaticCatalog(forceRefresh);
  }

  const url = forceRefresh ? '/api/erdb/catalog?refresh=1' : '/api/erdb/catalog';
  try {
    const res = await fetch(url);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as ErdbCatalogResponse;
      if (data.ok) {
        return data;
      }
    }
  } catch {
    // Fall back to static catalog when running without Express API (e.g. static host / GitHub Pages)
  }

  return fetchStaticCatalog(forceRefresh);
}

export async function fetchErdbWeapons(forceRefresh = false): Promise<ErdbWeaponsResponse> {
  if (!shouldPreferStaticCatalog()) {
    const url = forceRefresh ? '/api/erdb/weapons?refresh=1' : '/api/erdb/weapons';
    try {
      const res = await fetch(url);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as ErdbWeaponsResponse;
        if (data.ok) return data;
      }
    } catch {
      // Fall back to static catalog
    }
  }

  const catalog = await fetchStaticCatalog(forceRefresh);
  const categories = Array.from(new Set(catalog.weapons.map((w) => w.category))).sort();
  return {
    ok: true,
    sourceRepo: catalog.sourceRepo,
    regulationVersion: catalog.regulationVersion,
    fetchedAt: catalog.fetchedAt,
    totalCount: catalog.weapons.length,
    categories,
    weapons: catalog.weapons,
  };
}

export async function fetchErdbSpells(forceRefresh = false): Promise<ErdbSpellsResponse> {
  if (!shouldPreferStaticCatalog()) {
    const url = forceRefresh ? '/api/erdb/spells?refresh=1' : '/api/erdb/spells';
    try {
      const res = await fetch(url);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as ErdbSpellsResponse;
        if (data.ok) return data;
      }
    } catch {
      // Fall back to static catalog
    }
  }

  const catalog = await fetchStaticCatalog(forceRefresh);
  return {
    ok: true,
    sourceRepo: catalog.sourceRepo,
    regulationVersion: catalog.regulationVersion,
    fetchedAt: catalog.fetchedAt,
    totalCount: catalog.spells.length,
    categories: ['Sorcery', 'Incantation'],
    spells: catalog.spells,
  };
}

export async function fetchErItemLocations(): Promise<ErItemLocationsData> {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const res = await fetch(`${normalizedBase}data/er-item-locations.json`);
  if (!res.ok) {
    throw new Error(`Failed to load item map coordinates (HTTP ${res.status})`);
  }
  const data = (await res.json()) as ErItemLocationsData;
  if (!data || !data.items) {
    throw new Error('Item location data is invalid.');
  }
  return data;
}
