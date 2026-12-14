import { assert, assertEquals } from 'jsr:@std/assert@1';
import { askModel, clean, invalid, systemPrompt } from './core.ts';

Deno.test('rejects empty or long questions', () => {
  assert(invalid({ question: ' ' }));
  assert(invalid({ question: 'x'.repeat(601) }));
  assertEquals(invalid({ question: 'متى أزرع القمح؟' }), null);
});

Deno.test('prompt knows the place and activities', () => {
  const s = systemPrompt({ country: 'JO', governorate: 'إربد', livestock: true });
  assert(s.includes('الأردن') && s.includes('إربد') && s.includes('يربي مواشي'));
  assert(s.includes('Never give doses'));
});

Deno.test('answers are plain text, safe to read aloud', () => {
  assertEquals(clean('**ازرع** في #تشرين\n\n\n\nالثاني'), 'ازرع في تشرين\n\nالثاني');
});

Deno.test('calls the model with the question', async () => {
  let sent: { messages: { content: string }[]; model: string } | null = null;
  const fake = (async (_u: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(init!.body as string);
    return Response.json({ content: [{ type: 'text', text: 'ازرع القمح من منتصف تشرين الثاني بعد أول مطرة جيدة.' }] });
  }) as typeof fetch;
  const r = await askModel(' متى أزرع القمح؟ ', { country: 'SY' }, { apiKey: 'k' }, fake);
  assert(r.answer.startsWith('ازرع'));
  assertEquals(sent!.messages[0].content, 'متى أزرع القمح؟');
  assertEquals(sent!.model, 'claude-haiku-5-5');
});
