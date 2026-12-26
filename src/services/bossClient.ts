import { BossDatabaseData } from '../types/character';

function getStaticBossDatabaseUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}data/er-bosses.json`;
}

export async function fetchErBossDatabase(forceRefresh = false): Promise<BossDatabaseData> {
  const res = await fetch(getStaticBossDatabaseUrl(), {
    cache: forceRefresh ? 'reload' : 'default',
  });
  if (!res.ok) {
    throw new Error(`Failed to load boss database (HTTP ${res.status})`);
  }
  const data = (await res.json()) as BossDatabaseData;
  if (!data || !Array.isArray(data.bosses)) {
    throw new Error('Boss database JSON is invalid.');
  }
  return data;
}
