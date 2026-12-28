import { QuestlineDatabaseData } from '../types/character';

function getStaticQuestlinesUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}data/er-questlines.json`;
}

export async function fetchErQuestlines(
  forceRefresh = false
): Promise<QuestlineDatabaseData> {
  const res = await fetch(getStaticQuestlinesUrl(), {
    cache: forceRefresh ? 'reload' : 'default',
  });
  if (!res.ok) {
    throw new Error(`Failed to load questlines database (HTTP ${res.status})`);
  }
  const data = (await res.json()) as QuestlineDatabaseData;
  if (!data || !Array.isArray(data.questlines)) {
    throw new Error('Questlines database JSON is invalid.');
  }
  return data;
}
