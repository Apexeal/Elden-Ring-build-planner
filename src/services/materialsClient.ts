import { MaterialsDatabaseData } from '../types/character';

function getStaticMaterialsDatabaseUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}data/er-materials.json`;
}

export async function fetchErMaterialsDatabase(
  forceRefresh = false
): Promise<MaterialsDatabaseData> {
  const res = await fetch(getStaticMaterialsDatabaseUrl(), {
    cache: forceRefresh ? 'reload' : 'default',
  });
  if (!res.ok) {
    throw new Error(`Failed to load materials database (HTTP ${res.status})`);
  }
  const data = (await res.json()) as MaterialsDatabaseData;
  if (!data || !Array.isArray(data.items)) {
    throw new Error('Materials database JSON is invalid.');
  }
  return data;
}
