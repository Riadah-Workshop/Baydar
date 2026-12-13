// Delivery logic for verification codes, kept free of Deno APIs so it can be unit-tested in Node.
// WhatsApp: Meta Cloud API, approved AUTHENTICATION template with a copy-code button.
// SMS fallback: Infobip SMS API v3 (it delivers to Syria; Twilio stopped in 2025).

export type Channel = 'whatsapp' | 'sms';

export type OtpEnv = {
  waToken?: string;        // WHATSAPP_TOKEN (permanent system-user token)
  waPhoneId?: string;      // WHATSAPP_PHONE_NUMBER_ID
  waTemplate?: string;     // WHATSAPP_TEMPLATE (default baydar_code)
  waLang?: string;         // WHATSAPP_TEMPLATE_LANG (default ar)
  waApiVersion?: string;   // WHATSAPP_API_VERSION (default v23.0)
  waBase?: string;         // WHATSAPP_API_BASE (default https://graph.facebook.com; tests point it elsewhere)
  ibBaseUrl?: string;      // INFOBIP_BASE_URL, e.g. xxxx.api.infobip.com
  ibKey?: string;          // INFOBIP_API_KEY
  ibSender?: string;       // INFOBIP_SENDER (default Baydar)
};

export type Attempt = { channel: Channel; ok: boolean; detail: string };
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export const smsText = (otp: string) => `رمز بيدر: ${otp} — لا تشاركه مع أحد`;

/** Phone as Supabase stores it ("963911111111" or "+963…") → digits only, as both APIs expect. */
export function digits(phone: string) {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.length < 8 || d.length > 15) throw new Error('bad phone');
  return d;
}

export const hasWhatsApp = (e: OtpEnv) => !!(e.waToken && e.waPhoneId);
export const hasSms = (e: OtpEnv) => !!(e.ibBaseUrl && e.ibKey);

export function whatsappRequest(phone: string, otp: string, e: OtpEnv) {
  const v = e.waApiVersion || 'v23.0';
  return {
    url: `${(e.waBase || 'https://graph.facebook.com').replace(/\/+$/, '')}/${v}/${e.waPhoneId}/messages`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${e.waToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: digits(phone),
        type: 'template',
        template: {
          name: e.waTemplate || 'baydar_code',
          language: { code: e.waLang || 'ar' },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: otp }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
          ],
        },
      }),
    },
  };
}

export function smsRequest(phone: string, otp: string, e: OtpEnv) {
  const raw = (e.ibBaseUrl || '').replace(/\/+$/, '');
  const base = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
  return {
    url: `${base}/sms/3/messages`,
    init: {
      method: 'POST',
      headers: { Authorization: `App ${e.ibKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        messages: [{ sender: e.ibSender || 'Baydar', destinations: [{ to: digits(phone) }], content: { text: smsText(otp) } }],
      }),
    },
  };
}

async function attempt(channel: Channel, req: { url: string; init: { method: string; headers: Record<string, string>; body: string } }, fetchFn: Fetch, timeoutMs: number): Promise<Attempt> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchFn(req.url, { ...req.init, signal: ctl.signal });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (channel === 'whatsapp') {
      const id = (j.messages as { id?: string }[] | undefined)?.[0]?.id;
      if (r.ok && id) return { channel, ok: true, detail: 'accepted' };
      const err = j.error as { code?: number; message?: string } | undefined;
      return { channel, ok: false, detail: `whatsapp ${r.status} ${err?.code ?? ''}`.trim() };
    }
    const msg = (j.messages as { status?: { groupName?: string } }[] | undefined)?.[0];
    const group = msg?.status?.groupName;
    if (r.ok && msg && group !== 'REJECTED' && group !== 'UNDELIVERABLE') return { channel, ok: true, detail: group ?? 'accepted' };
    return { channel, ok: false, detail: `sms ${r.status} ${group ?? ''}`.trim() };
  } catch (e) {
    return { channel, ok: false, detail: (e as Error).name === 'AbortError' ? `${channel} timeout` : `${channel} network` };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Sends the code on the preferred channel, then the other one if the first is refused right away.
 * WhatsApp's "not on WhatsApp" result arrives later by webhook, so that case is covered by the resend,
 * which the database routes to SMS (otp_next_channel).
 */
export async function deliver(phone: string, otp: string, preferred: Channel, e: OtpEnv, fetchFn: Fetch, timeoutMs = 2000): Promise<Attempt[]> {
  if (!/^\d{4,10}$/.test(otp)) throw new Error('bad otp');
  const order: Channel[] = preferred === 'sms' ? ['sms', 'whatsapp'] : ['whatsapp', 'sms'];
  const tried: Attempt[] = [];
  for (const ch of order) {
    if (ch === 'whatsapp' && !hasWhatsApp(e)) continue;
    if (ch === 'sms' && !hasSms(e)) continue;
    const req = ch === 'whatsapp' ? whatsappRequest(phone, otp, e) : smsRequest(phone, otp, e);
    const a = await attempt(ch, req, fetchFn, timeoutMs);
    tried.push(a);
    if (a.ok) break;
  }
  return tried;
}

/** Salted SHA-256 of the phone digits, hex. The salt keeps the stored hashes from being matched to numbers. */
export async function phoneHash(phone: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${digits(phone)}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
