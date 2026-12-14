import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';
import { createDemoBackend, DEMO_PASSWORD } from '../../src/lib/api/demoBackend';

// "Download my data" in the trial follows export_my_data() in the database: own data only.
async function as(login: string) {
  await (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
  const api = createDemoBackend();
  await api.signIn(login, DEMO_PASSWORD);
  return api;
}

describe('download my data', () => {
  it('holds the farmer’s own records and nobody else’s', async () => {
    const api = await as('963911111111');
    const d = await api.exportMyData();
    expect(d.format).toBe('baydar-export-1');
    expect((d.profile as { full_name: string }).full_name).toBe('أبو محمد');
    const lands = d.lands as { owner_id: string }[];
    expect(lands.length).toBeGreaterThan(0);
    expect(lands.every((l) => l.owner_id === 'demo-farmer')).toBe(true);
    expect((d.animals as unknown[]).length).toBeGreaterThan(0);
    expect(JSON.stringify(d)).not.toContain('أبو خالد'); // another farmer
  });

  it('a vet gets the requests they handled, not the farmer’s lands or money', async () => {
    const api = await as('963933333333');
    const d = await api.exportMyData();
    expect((d.lands as unknown[]).length).toBe(0);
    expect((d.money_entries as unknown[]).length).toBe(0);
    expect((d.service_requests as { assignee_id: string | null; requester_id: string }[])
      .every((r) => r.assignee_id === 'demo-vet' || r.requester_id === 'demo-vet')).toBe(true);
  });

  it('needs a signed-in account', async () => {
    await (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
    await expect(createDemoBackend().exportMyData()).rejects.toMatchObject({ code: 'no_session' });
  });
});
