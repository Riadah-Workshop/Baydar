import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' }, I18nManager: { isRTL: true } }));
vi.mock('expo-secure-store', () => ({}));
const { callFunction, uploadDiagnosisPhoto } = await import('../../src/lib/api/supabaseBackend');

const http = (status: number, body: string) => ({ name: 'FunctionsHttpError', message: 'x', context: new Response(body, { status }) });
function fakeSb(results: { data?: unknown; error?: unknown }[], refreshed = true) {
  const invoke = vi.fn(async () => results.shift() ?? { data: null, error: null });
  const refreshSession = vi.fn(async () => ({ data: { session: refreshed ? {} : null } }));
  return { sb: { functions: { invoke }, auth: { refreshSession } } as never, invoke, refreshSession };
}
const run = (sb: never) => callFunction(sb, 'diagnose', { image: 'x' }, 'تعذّر الاتصال.');

describe('calling the photo and question services', () => {
  it('returns the answer', async () => {
    const { sb } = fakeSb([{ data: { ok: 1 }, error: null }]);
    await expect(run(sb)).resolves.toEqual({ ok: 1 });
  });
  it('shows our own Arabic message from the service', async () => {
    const { sb } = fakeSb([{ error: http(429, JSON.stringify({ error: { code: 'quota', message: 'وصلت إلى حد الصور اليومي.' } })) }]);
    await expect(run(sb)).rejects.toMatchObject({ message: 'وصلت إلى حد الصور اليومي.', code: 'quota' });
  });
  it('refreshes an expired session once, then asks to sign in again', async () => {
    const ok = fakeSb([{ error: http(401, '{"code":"UNAUTHORIZED_ASYMMETRIC_JWT","message":"Invalid JWT"}') }, { data: { ok: 1 } }]);
    await expect(run(ok.sb)).resolves.toEqual({ ok: 1 });
    expect(ok.refreshSession).toHaveBeenCalledTimes(1);
    const no = fakeSb([{ error: http(401, '{"message":"Invalid JWT"}') }], false);
    await expect(run(no.sb)).rejects.toMatchObject({ code: 'no_session' });
  });
  it('names the platform problem with its code instead of "no connection"', async () => {
    const busy = fakeSb([{ error: http(546, '{"code":"WORKER_LIMIT","message":"Function failed due to not having enough compute resources"}') }]);
    await expect(run(busy.sb)).rejects.toMatchObject({ message: expect.stringContaining('WORKER_LIMIT') });
    const other = fakeSb([{ error: http(500, 'Internal Server Error') }]);
    await expect(run(other.sb)).rejects.toMatchObject({ message: expect.stringContaining('رمز 500') });
    const big = fakeSb([{ error: http(413, 'Payload Too Large') }]);
    await expect(run(big.sb)).rejects.toMatchObject({ message: expect.stringContaining('كبيرة') });
  });
  it('tries a dropped connection once more, then says why', async () => {
    const once = fakeSb([{ error: { name: 'FunctionsFetchError', message: 'x', context: new TypeError('Network request failed') } }, { data: { ok: 1 } }]);
    await expect(run(once.sb)).resolves.toEqual({ ok: 1 });
    expect(once.invoke).toHaveBeenCalledTimes(2);
    const twice = fakeSb([1, 2].map(() => ({ error: { name: 'FunctionsFetchError', message: 'x', context: new TypeError('The request timed out.') } })));
    await expect(run(twice.sb)).rejects.toMatchObject({ code: 'network', message: 'تعذّر الاتصال. (The request timed out.)' });
  });
});

describe('sending a diagnosis photo', () => {
  const owner = '00000000-0000-4000-8000-0000000000d1';
  const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0) + 'x'.repeat(2000));
  function storageSb(answer: () => Promise<{ error: unknown }>) {
    const upload = vi.fn(answer);
    return { sb: { storage: { from: () => ({ upload }) } } as never, upload };
  }
  it('uploads into the owner folder and returns the name for the server', async () => {
    const { sb, upload } = storageSb(async () => ({ error: null }));
    const path = await uploadDiagnosisPhoto(sb, owner, jpeg);
    expect(path).toMatch(new RegExp(`^${owner}/[0-9a-f-]{36}\\.jpg$`));
    const [name, bytes, opts] = upload.mock.calls[0] as unknown as [string, ArrayBuffer, { contentType: string }];
    expect(name).toBe(path);
    expect(new Uint8Array(bytes).slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(opts.contentType).toBe('image/jpeg');
  });
  it('gives up quietly when the upload is refused or never answers, so the photo is sent the old way', async () => {
    const refused = storageSb(async () => ({ error: { message: 'new row violates row-level security policy' } }));
    await expect(uploadDiagnosisPhoto(refused.sb, owner, jpeg)).resolves.toBeNull();
    const stuck = storageSb(() => new Promise(() => undefined));
    await expect(uploadDiagnosisPhoto(stuck.sb, owner, jpeg, 20)).resolves.toBeNull();
    const broken = storageSb(async () => { throw new TypeError('Load failed'); });
    await expect(uploadDiagnosisPhoto(broken.sb, owner, jpeg)).resolves.toBeNull();
  });
});
