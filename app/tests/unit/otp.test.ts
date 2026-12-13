import { describe, expect, it } from 'vitest';
import { deliver, digits, hasSms, hasWhatsApp, phoneHash, smsRequest, whatsappRequest, type Fetch } from '../../../supabase/functions/send-otp/core';

const both = { waToken: 't', waPhoneId: '42', ibBaseUrl: 'abc.api.infobip.com', ibKey: 'k' };
type Call = { url: string; body: any };
function fakeFetch(handler: (url: string) => { status: number; json: unknown } | 'hang' | 'throw') {
  const calls: Call[] = [];
  const f: Fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const h = handler(url);
    if (h === 'throw') throw new TypeError('network');
    if (h === 'hang') {
      return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    }
    return { ok: h.status < 300, status: h.status, json: async () => h.json };
  };
  return { f, calls };
}
const waOk = { status: 200, json: { messages: [{ id: 'wamid.1' }] } };
const smsOk = { status: 200, json: { messages: [{ status: { groupName: 'PENDING' } }] } };

describe('phone and requests', () => {
  it('keeps digits only and rejects nonsense', () => {
    expect(digits('+963 911-111-111')).toBe('963911111111');
    expect(() => digits('12')).toThrow();
  });

  it('builds the WhatsApp template message with the code in body and copy button', () => {
    const r = whatsappRequest('963911111111', '123456', both);
    expect(r.url).toBe('https://graph.facebook.com/v23.0/42/messages');
    const b = JSON.parse(r.init.body);
    expect(b.template).toMatchObject({ name: 'baydar_code', language: { code: 'ar' } });
    expect(b.template.components[1]).toMatchObject({ type: 'button', sub_type: 'url', index: '0' });
    expect(r.init.headers.Authorization).toBe('Bearer t');
  });

  it('builds the Infobip v3 SMS request', () => {
    const r = smsRequest('963911111111', '123456', both);
    expect(r.url).toBe('https://abc.api.infobip.com/sms/3/messages');
    expect(r.init.headers.Authorization).toBe('App k');
    expect(JSON.parse(r.init.body).messages[0].content.text).toContain('123456');
  });

  it('knows which channels are configured', () => {
    expect(hasWhatsApp({})).toBe(false);
    expect(hasSms({ ibBaseUrl: 'x' })).toBe(false);
    expect(hasWhatsApp(both) && hasSms(both)).toBe(true);
  });
});

describe('delivery order and fallback', () => {
  it('uses WhatsApp only when it accepts', async () => {
    const { f, calls } = fakeFetch(() => waOk);
    const t = await deliver('963911111111', '123456', 'whatsapp', both, f);
    expect(t).toEqual([{ channel: 'whatsapp', ok: true, detail: 'accepted' }]);
    expect(calls).toHaveLength(1);
  });

  it('falls back to SMS on a WhatsApp error, timeout or network failure', async () => {
    for (const bad of [{ status: 400, json: { error: { code: 132001 } } }, 'hang' as const, 'throw' as const]) {
      const { f, calls } = fakeFetch((u) => (u.includes('graph.facebook.com') ? bad : smsOk));
      const t = await deliver('963911111111', '123456', 'whatsapp', both, f, 50);
      expect(t.map((a) => `${a.channel}:${a.ok}`)).toEqual(['whatsapp:false', 'sms:true']);
      expect(calls).toHaveLength(2);
    }
  });

  it('starts with SMS when asked (quick resend) and treats rejected SMS as failure', async () => {
    const { f } = fakeFetch((u) => (u.includes('infobip') ? { status: 200, json: { messages: [{ status: { groupName: 'REJECTED' } }] } } : waOk));
    const t = await deliver('963911111111', '123456', 'sms', both, f);
    expect(t.map((a) => `${a.channel}:${a.ok}`)).toEqual(['sms:false', 'whatsapp:true']);
  });

  it('works with WhatsApp alone, and reports nothing when nothing is configured', async () => {
    const { f } = fakeFetch(() => waOk);
    expect((await deliver('963911111111', '123456', 'sms', { waToken: 't', waPhoneId: '1' }, f)).map((a) => a.channel)).toEqual(['whatsapp']);
    expect(await deliver('963911111111', '123456', 'whatsapp', {}, f)).toEqual([]);
  });

  it('refuses a malformed code', async () => {
    const { f } = fakeFetch(() => waOk);
    await expect(deliver('963911111111', '12ab', 'whatsapp', both, f)).rejects.toThrow();
  });
});

describe('privacy', () => {
  it('stores a salted hash, never the number', async () => {
    const h = await phoneHash('+963911111111', 'salt');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(await phoneHash('963911111111', 'salt'));
    expect(h).not.toBe(await phoneHash('963911111111', 'other'));
  });
});
