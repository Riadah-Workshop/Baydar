import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';
import { createDemoBackend, DEMO_PASSWORD } from '../../src/lib/api/demoBackend';

// The trial follows the database rules of migration 21: reports go to the admins, blocks are private and cut both ways.
const clear = () => (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
async function as(login: string) {
  const api = createDemoBackend();
  await api.signIn(login, DEMO_PASSWORD);
  return api;
}

describe('report and block', () => {
  it('a farmer reports a shop once, and the admin sees and closes it', async () => {
    await clear();
    const farmer = await as('963911111111');
    const input = { reported_id: 'demo-seller', context: 'shop' as const, request_id: null, reason: 'fraud' as const, details: 'باع بذوراً مغشوشة' };
    await farmer.reportUser(input);
    await farmer.reportUser(input); // tapping twice makes one report
    await expect(farmer.adminListReports()).rejects.toMatchObject({ code: 'forbidden' });
    expect(((await farmer.exportMyData()).abuse_reports as unknown[]).length).toBe(1);
    const admin = await as('963900000000');
    const open = await admin.adminListReports();
    expect(open.length).toBe(1);
    expect(open[0].reported_name).toBeTruthy();
    await admin.adminResolveReport(open[0].id);
    expect((await admin.adminListReports()).length).toBe(0);
  });

  it('nobody can report a person they never met', async () => {
    await clear();
    const farmer = await as('963911111111');
    await expect(farmer.reportUser({ reported_id: 'demo-vet', context: 'request', request_id: 'no-such-request', reason: 'abuse', details: null }))
      .rejects.toMatchObject({ code: 'forbidden' });
    await expect(farmer.reportUser({ reported_id: 'demo-farmer', context: 'shop', request_id: null, reason: 'abuse', details: null }))
      .rejects.toMatchObject({ code: 'forbidden' });
  });

  it('a blocked shop disappears for the blocker only, and comes back when unblocked', async () => {
    await clear();
    const farmer = await as('963911111111');
    const before = (await farmer.listShops({})).length;
    await farmer.blockUser('demo-seller');
    await farmer.blockUser('demo-seller');
    expect((await farmer.listBlocked()).map((b) => b.blocked_id)).toEqual(['demo-seller']);
    expect((await farmer.listShops({})).length).toBe(before - 1);
    expect(await farmer.getShop('demo-seller')).toBeNull();
    const vet = await as('963933333333');
    expect((await vet.listShops({})).length).toBe(before);
    expect((await vet.listBlocked()).length).toBe(0);
    const again = await as('963911111111');
    await again.unblockUser('demo-seller');
    expect((await again.listShops({})).length).toBe(before);
  });

  it('a blocked vet no longer sees or takes the farmer’s open requests', async () => {
    await clear();
    const farmer = await as('963911111111');
    const r = await farmer.createRequest({ kind: 'vet', urgent: false, animal_id: null, land_id: null, description: 'نعجة تعرج منذ يومين' });
    await farmer.blockUser('demo-vet');
    const vet = await as('963933333333');
    expect((await vet.listRequests()).some((x) => x.id === r.id)).toBe(false);
    await expect(vet.acceptRequest(r.id)).rejects.toMatchObject({ code: 'not_found' });
  });
});
