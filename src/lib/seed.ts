import { apiPost } from './api.ts';

export async function seedSampleSeason3(): Promise<void> {
  await apiPost<{ ok: boolean }>('/api/seed-demo', {});
}
