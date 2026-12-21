// Photo diagnosis core: prompt, answer shape, and the call to the vision model (fetch injected for tests).
import { ModelError, modelError, postMessages } from '../_shared/model.ts';

export type Subject = 'plant' | 'animal' | 'poultry';
export type DiagnoseRequest = {
  subject: Subject;
  label?: string | null; // crop or species chosen by the farmer
  note?: string | null; // what the farmer noticed, in their words
  governorate?: string | null;
  image: string; // JPEG, base64 without the data: prefix
};
export type Cause = { name: string; likelihood: number; why: string };
export type DiagnosisResult = {
  usable: boolean; // false when the photo does not show the problem clearly
  retake_tip: string | null;
  causes: Cause[];
  first_steps: string[];
  prevent: string[];
  urgent: boolean;
  report_to_authorities: boolean; // notifiable disease suspected
  expert: 'vet' | 'agronomist' | null;
  summary: string;
};

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const SUBJECT_AR: Record<Subject, string> = { plant: 'نبات أو شجرة', animal: 'حيوان (مواشي)', poultry: 'دواجن' };

export function systemPrompt() {
  return `You help small farmers and livestock keepers in Syria and nearby Arab countries through the free app "Baydar".
The farmer sends one photo of a sick plant, animal or bird, with a short note. Look carefully and give the most likely causes.

Rules:
- Write every text field in clear, simple Modern Standard Arabic that a farmer with little schooling understands. Use names farmers in Syria use, with the scientific name in brackets only when it helps.
- These are possibilities, not a diagnosis. Give 1 to 3 causes with an honest likelihood (0-100). If the photo is unclear, too far, dark or does not show the problem, set usable=false, explain how to retake it, and keep likelihoods low.
- Think about the region and season: Mediterranean and semi-arid climate, common local crops (wheat, barley, olive, tomato, potato, cotton, pistachio, grapes, citrus), Awassi sheep, Shami goats, local and Holstein cattle, layers and broilers.
- First steps must be safe and practical: isolate the sick animal or plant, remove and burn infected leaves, improve ventilation, water hygiene, call a specialist. Never give doses for antibiotics, hormones or pesticides; say to follow the product label and a vet or agronomist. Never suggest banned pesticides.
- Animals and birds: when an animal looks sick, set expert="vet". Set urgent=true for high fever signs, many deaths, bleeding, nervous signs, sudden death, bloat or difficult birth.
- Set report_to_authorities=true and urgent=true when a notifiable or zoonotic disease is plausible: avian influenza, Newcastle disease, foot-and-mouth disease, peste des petits ruminants, sheep pox, lumpy skin disease, anthrax, brucellosis, rabies. Say in first_steps to avoid touching with bare hands and to tell the veterinary directorate.
- Plants: set expert="agronomist" when the cause is uncertain, the field is large, or spraying is needed.
- Keep it short: summary one sentence; each list at most 4 items, each item one short sentence.
- Always answer by calling the tool "diagnosis" exactly once, with no other text.`;
}

export function userText(r: DiagnoseRequest) {
  const parts = [`نوع الصورة: ${SUBJECT_AR[r.subject]}`];
  if (r.label) parts.push(`المحصول أو النوع: ${r.label}`);
  if (r.governorate) parts.push(`المكان: محافظة ${r.governorate}`);
  parts.push(`الشهر: ${new Date().toLocaleDateString('ar-SY', { month: 'long' })}`);
  if (r.note) parts.push(`ملاحظة المزارع: ${r.note}`);
  return parts.join('\n');
}

export const TOOL = {
  name: 'diagnosis',
  description: 'The structured answer shown to the farmer.',
  input_schema: {
    type: 'object',
    properties: {
      usable: { type: 'boolean' },
      retake_tip: { type: ['string', 'null'] },
      causes: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, likelihood: { type: 'integer' }, why: { type: 'string' } }, required: ['name', 'likelihood', 'why'] } },
      first_steps: { type: 'array', items: { type: 'string' } },
      prevent: { type: 'array', items: { type: 'string' } },
      urgent: { type: 'boolean' },
      report_to_authorities: { type: 'boolean' },
      expert: { type: ['string', 'null'], enum: ['vet', 'agronomist', null] },
      summary: { type: 'string' },
    },
    required: ['usable', 'causes', 'first_steps', 'prevent', 'urgent', 'report_to_authorities', 'expert', 'summary'],
  },
};

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

/** Never trust the model's shape: clamp, trim and fill in. Animals and birds that look sick always point to a vet. */
export function clean(raw: unknown, subject: Subject): DiagnosisResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  const causes = (Array.isArray(r.causes) ? r.causes : []).map((c) => {
    const x = (c ?? {}) as Record<string, unknown>;
    const l = Math.round(Number(x.likelihood));
    return { name: str(x.name, 80), likelihood: Number.isFinite(l) ? Math.max(0, Math.min(95, l)) : 0, why: str(x.why, 240) };
  }).filter((c) => c.name).sort((a, b) => b.likelihood - a.likelihood).slice(0, 3);
  const usable = r.usable !== false;
  const report = r.report_to_authorities === true;
  const expert = subject === 'plant' ? (r.expert === 'agronomist' ? 'agronomist' : null) : 'vet';
  return {
    usable,
    retake_tip: usable ? null : str(r.retake_tip, 240) || 'صوّر من قريب في ضوء النهار، بحيث تظهر الإصابة بوضوح.',
    causes,
    first_steps: list(r.first_steps, 4, 200),
    prevent: list(r.prevent, 4, 200),
    urgent: r.urgent === true || report,
    report_to_authorities: report,
    expert: expert as DiagnosisResult['expert'],
    summary: str(r.summary, 240),
  };
}

export type ModelEnv = { apiKey: string; model?: string; base?: string; waitMs?: number };

/**
 * Request settings that depend on the model. Claude Sonnet 5.5 rejects a forced tool_choice (400 invalid_request)
 * and thinks before answering by default, which counts against max_tokens and adds waiting time. So the tool is
 * offered with the default tool_choice (auto) and the prompt asks for it; on Sonnet 5.5 up-front thinking is off
 * (between_tools) at medium effort, like the earlier models this prompt was written for.
 */
export function modelOptions(model: string): Record<string, unknown> {
  const opts: Record<string, unknown> = { max_tokens: 4096 };
  if (/^claude-sonnet-5-5/.test(model)) Object.assign(opts, { thinking: { type: 'between_tools' }, output_config: { effort: 'medium' } });
  return opts;
}

type Block = { type: string; name?: string; input?: unknown; text?: string };

/** The answer: the tool call, or (if the model wrote it as text instead) the first JSON object in the text. */
export function answerOf(content: Block[] | undefined): unknown {
  const use = content?.find((c) => c.type === 'tool_use' && c.name === TOOL.name);
  if (use) return use.input;
  const text = (content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const j = JSON.parse(text.slice(start, end + 1));
    return j && typeof j === 'object' && Array.isArray((j as { causes?: unknown }).causes) ? j : null;
  } catch {
    return null;
  }
}

export async function askModel(req: DiagnoseRequest, env: ModelEnv, f: typeof fetch = fetch): Promise<{ result: DiagnosisResult; model: string }> {
  const model = env.model ?? 'claude-sonnet-5-5';
  const r = await postMessages(`${env.base ?? 'https://api.anthropic.com'}/v1/messages`, {
    headers: { 'x-api-key': env.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      ...modelOptions(model),
      system: systemPrompt(),
      tools: [TOOL],
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: req.image } },
        { type: 'text', text: userText(req) },
      ] }],
    }),
    timeoutMs: 60_000,
  }, f, env.waitMs);
  if (!r.ok) throw await modelError(r);
  const j = (await r.json()) as { content?: Block[]; stop_reason?: string };
  const answer = answerOf(j.content);
  if (!answer) throw new ModelError(`empty ${j.stop_reason ?? ''}`.trim(), 'no diagnosis in the answer');
  return { result: clean(answer, req.subject), model };
}

/** Checks the request from the app before spending money on it. Returns an Arabic reason, or null if fine. */
/** The photo's name in Storage: the owner's folder, then a random id (the app makes both). */
export const PHOTO_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
export const ownPhoto = (path: string, userId: string) => PHOTO_PATH.test(path) && path.startsWith(`${userId.toLowerCase()}/`);

/** The request: the photo's name in Storage (the app uploads it first), or the photo itself (older app builds). */
export function invalid(body: unknown): string | null {
  const b = (body ?? {}) as Partial<DiagnoseRequest> & { photo_path?: unknown };
  if (b.subject !== 'plant' && b.subject !== 'animal' && b.subject !== 'poultry') return 'نوع الصورة غير معروف.';
  if (b.photo_path != null) {
    if (typeof b.photo_path !== 'string' || !PHOTO_PATH.test(b.photo_path)) return 'لم تصل الصورة.';
  } else {
    if (typeof b.image !== 'string' || b.image.length < 1000) return 'لم تصل الصورة.';
    if (b.image.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return 'الصورة كبيرة جداً.';
    if (!b.image.startsWith('/9j/')) return 'الصورة يجب أن تكون JPEG.';
  }
  if (b.note != null && (typeof b.note !== 'string' || b.note.length > 500)) return 'الملاحظة طويلة.';
  if (b.label != null && (typeof b.label !== 'string' || b.label.length > 60)) return 'اسم المحصول طويل.';
  return null;
}

/** A photo read back from Storage: a JPEG of a sensible size, or the reason it cannot be used. */
export function photoProblem(bytes: Uint8Array): string | null {
  if (bytes.length < 750) return 'لم تصل الصورة. حاول مرة أخرى.';
  if (bytes.length > MAX_IMAGE_BYTES) return 'الصورة كبيرة جداً.';
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return 'الصورة يجب أن تكون JPEG.';
  return null;
}

/** Bytes to base64 in slices (one huge String.fromCharCode call would overflow the stack). */
export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
