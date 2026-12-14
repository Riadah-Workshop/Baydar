import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';
import { createDemoBackend, DEMO_CODE, DEMO_PASSWORD } from '../../src/lib/api/demoBackend';

// The trial backend follows the same rules as Supabase's secure email change:
// password first, then a code from the old address and one from the new address.
async function emailUser() {
  await (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
  const api = createDemoBackend();
  await api.signIn('sami@baydar.tech', DEMO_PASSWORD);
  return api;
}

describe('changing the sign-in email', () => {
  it('needs the current password', async () => {
    const api = await emailUser();
    await expect(api.requestEmailChange('sami@baydar.tech', 'wrong', 'sami.new@baydar.tech')).rejects.toMatchObject({ code: 'invalid_credentials' });
  });

  it('refuses an address that belongs to another account', async () => {
    const api = await emailUser();
    await expect(api.requestEmailChange('sami@baydar.tech', DEMO_PASSWORD, '963911111111')).rejects.toMatchObject({ code: 'exists' });
  });

  it('changes nothing until both codes are right', async () => {
    const api = await emailUser();
    await api.requestEmailChange('sami@baydar.tech', DEMO_PASSWORD, 'sami.new@baydar.tech');
    await expect(api.confirmEmailChange('sami@baydar.tech', '000000', 'sami.new@baydar.tech', DEMO_CODE)).rejects.toMatchObject({ code: 'bad_otp' });
    expect((await api.getMyProfile())?.email).toBe('sami@baydar.tech');
  });

  it('then signs in with the new address only', async () => {
    const api = await emailUser();
    await api.requestEmailChange('sami@baydar.tech', DEMO_PASSWORD, 'sami.new@baydar.tech');
    await api.confirmEmailChange('sami@baydar.tech', DEMO_CODE, 'sami.new@baydar.tech', DEMO_CODE);
    expect((await api.getMyProfile())?.email).toBe('sami.new@baydar.tech');
    await api.signOut();
    await expect(api.signIn('sami@baydar.tech', DEMO_PASSWORD)).rejects.toMatchObject({ code: 'invalid_credentials' });
    await api.signIn('sami.new@baydar.tech', DEMO_PASSWORD);
    expect((await api.getMyProfile())?.full_name).toBe('سامي');
  });
});
