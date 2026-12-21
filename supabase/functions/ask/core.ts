// "Ask Baydar": a short spoken-style answer in Arabic to a farming question (fetch injected for tests).
import { ModelError, modelError, postMessages } from '../_shared/model.ts';
import places from '../_shared/places.json' with { type: 'json' };

export type AskContext = { country?: string | null; governorate?: string | null; farms?: boolean; livestock?: boolean; poultry?: boolean };
const countryName = (code?: string | null) => (places as { code: string; name: string }[]).find((c) => c.code === code)?.name ?? 'سوريا';

export function systemPrompt(ctx: AskContext, now = new Date()) {
  const what = [ctx.farms && 'يزرع', ctx.livestock && 'يربي مواشي', ctx.poultry && 'يملك مدجنة'].filter(Boolean).join(' و') || 'مزارع';
  return `You are "Baydar", a friendly farm adviser in a free Arabic app for small farmers and livestock keepers.
The person is in ${countryName(ctx.country)}${ctx.governorate ? `, ${ctx.governorate}` : ''}; they ${what}. Today is ${now.toISOString().slice(0, 10)}.

Answer rules:
- Answer in simple Modern Standard Arabic, the way a good extension officer talks. Your answer is often read aloud: no markdown, no tables, no symbols; at most 6 short sentences, or a few numbered short steps.
- Be practical and local: the region's climate and season, local crops, breeds and practices.
- If you are not sure, say so plainly. Never invent numbers.
- Never give doses for medicines, hormones or pesticides; say to follow the product label and ask a vet or agronomist.
- If an animal or bird seems sick, or many die, advise isolating them and calling a vet today. If a notifiable or zoonotic disease is possible (avian influenza, Newcastle, foot-and-mouth, PPR, sheep pox, lumpy skin, anthrax, brucellosis, rabies), say to avoid bare-hand contact and inform the veterinary directorate.
- Questions outside farming, livestock, poultry, food from the farm, weather for farming or rural life: answer in one sentence that Baydar helps with farming, and invite a farming question.
- End, when useful, with one line suggesting the in-app request to a vet or agronomist, or a photo diagnosis.`;
}

export const clean = (s: unknown) =>
  (typeof s === 'string' ? s : '').replace(/[*#_`>|]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);

export function invalid(body: unknown): string | null {
  const b = (body ?? {}) as { question?: unknown; spoken?: unknown };
  if (typeof b.question !== 'string' || b.question.trim().length < 2) return 'اكتب سؤالك أو قله.';
  if (b.question.length > 600) return 'السؤال طويل. اختصره.';
  return null;
}

export async function askModel(question: string, ctx: AskContext, env: { apiKey: string; model?: string; base?: string; waitMs?: number }, f: typeof fetch = fetch) {
  const model = env.model ?? 'claude-haiku-5-5';
  const r = await postMessages(`${env.base ?? 'https://api.anthropic.com'}/v1/messages`, {
    headers: { 'x-api-key': env.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    // room for a model that thinks before it answers (the prompt keeps the answer itself short)
    body: JSON.stringify({ model, max_tokens: 2000, system: systemPrompt(ctx), messages: [{ role: 'user', content: question.trim() }] }),
    timeoutMs: 30_000,
  }, f, env.waitMs);
  if (!r.ok) throw await modelError(r);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const answer = clean((j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n'));
  if (!answer) throw new ModelError(`empty ${(j as { stop_reason?: string }).stop_reason ?? ''}`.trim(), 'no text in the answer');
  return { answer, model };
}
