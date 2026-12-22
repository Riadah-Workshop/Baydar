import { assert, assertEquals } from 'jsr:@std/assert@1';
import { answerOf, askModel, clean, invalid, modelOptions, ownPhoto, photoProblem, systemPrompt, toBase64, userText } from './core.ts';

const jpeg = '/9j/' + 'A'.repeat(2000);

Deno.test('rejects bad requests before any cost', () => {
  assertEquals(invalid({ subject: 'plant', image: jpeg }), null);
  assert(invalid({ subject: 'rock', image: jpeg }));
  assert(invalid({ subject: 'plant', image: 'iVBORw0KGgo' + 'A'.repeat(2000) })); // PNG
  assert(invalid({ subject: 'plant', image: '/9j/' + 'A'.repeat(6_000_000) })); // too big
  assert(invalid({ subject: 'animal', image: jpeg, note: 'x'.repeat(501) }));
});

Deno.test('cleans the answer: clamps, sorts, trims, and always sends sick animals to a vet', () => {
  const r = clean({
    usable: true,
    causes: [{ name: 'جدري الأغنام', likelihood: 140, why: 'بثور' }, { name: 'جرب', likelihood: 30, why: '' }, { name: '', likelihood: 50 }, { name: 'a', likelihood: 1 }, { name: 'b', likelihood: 1 }],
    first_steps: ['اعزل', '', 'اتصل بالطبيب', 'x', 'y', 'z'],
    prevent: 'not a list',
    urgent: false, report_to_authorities: true, expert: null, summary: 'ملخص',
  }, 'animal');
  assertEquals(r.causes.map((c) => c.name), ['جدري الأغنام', 'جرب', 'a']); // at most 3, empty dropped
  assertEquals(r.causes[0].likelihood, 95); // never 100%: it is a photo, not a test
  assertEquals(r.first_steps.length, 4);
  assertEquals(r.prevent, []);
  assertEquals(r.expert, 'vet');
  assert(r.urgent, 'a notifiable disease is always urgent');
  assertEquals(clean({ usable: false }, 'plant').retake_tip?.length! > 0, true);
  assertEquals(clean({ expert: 'vet' }, 'plant').expert, null); // plants go to an agronomist or no one
});

Deno.test('prompt carries the farmer context', () => {
  const t = userText({ subject: 'plant', label: 'البندورة', note: 'بقع بنية', governorate: 'درعا', image: jpeg });
  assert(t.includes('البندورة') && t.includes('درعا') && t.includes('بقع بنية'));
});

Deno.test('calls the model with the photo and the tool offered, not forced', async () => {
  let sent: Record<string, unknown> = {};
  const fake = (async (_u: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(init!.body as string);
    return Response.json({ content: [{ type: 'tool_use', name: 'diagnosis', input: { usable: true, causes: [{ name: 'اللفحة المبكرة', likelihood: 70, why: 'حلقات بنية' }], first_steps: ['أزل الأوراق'], prevent: [], urgent: false, report_to_authorities: false, expert: 'agronomist', summary: 'غالباً فطر' } }] });
  }) as typeof fetch;
  const { result, model } = await askModel({ subject: 'plant', image: jpeg }, { apiKey: 'k' }, fake);
  assertEquals(result.causes[0].name, 'اللفحة المبكرة');
  assertEquals(result.expert, 'agronomist');
  assertEquals(model, 'claude-sonnet-5-5');
  assertEquals(sent.tool_choice, undefined, 'Sonnet 5.5 rejects a forced tool_choice');
  assertEquals((sent.tools as { name: string }[])[0].name, 'diagnosis');
  assertEquals(sent.thinking, { type: 'between_tools' });
  assertEquals(sent.output_config, { effort: 'medium' });
  assertEquals(sent.max_tokens, 4096);
  const content = (sent.messages as { content: { type: string; source?: { media_type: string } }[] }[])[0].content;
  assertEquals(content[0].source?.media_type, 'image/jpeg');
});

Deno.test('accepts the name of a photo the app stored, only in the owner folder', () => {
  const me = '00000000-0000-4000-8000-0000000000d1';
  const path = `${me}/7a1c2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.jpg`;
  assertEquals(invalid({ subject: 'plant', photo_path: path }), null);
  assert(invalid({ subject: 'plant', photo_path: '../../etc/passwd' }));
  assert(invalid({ subject: 'plant', photo_path: `${me}/x.png` }));
  assert(invalid({ subject: 'plant', photo_path: 42 }));
  assert(invalid({ subject: 'plant' }), 'no photo at all');
  assert(ownPhoto(path, me));
  assert(!ownPhoto(path, '00000000-0000-4000-8000-0000000000d2'), 'someone else\'s photo');
});

Deno.test('checks a stored photo and turns it into base64 like the app did', () => {
  const jpg = new Uint8Array(100_000).map((_, i) => (i * 7) & 255);
  jpg.set([0xff, 0xd8, 0xff], 0);
  assertEquals(photoProblem(jpg), null);
  assert(photoProblem(new Uint8Array(100)), 'too small');
  assert(photoProblem(new Uint8Array(5 * 1024 * 1024).fill(0xff)), 'too big');
  const png = jpg.slice(); png.set([0x89, 0x50, 0x4e], 0);
  assert(photoProblem(png), 'not a JPEG');
  const b64 = toBase64(jpg);
  assert(b64.startsWith('/9j/'));
  assertEquals(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), jpg);
});

// What the Anthropic API documents for Claude Sonnet 5.5: each of these returns 400 invalid_request_error.
function sonnet55Rules(body: Record<string, unknown>): string[] {
  const errs: string[] = [];
  const choice = (body.tool_choice as { type?: string } | undefined)?.type;
  if (choice === 'any' || choice === 'tool') errs.push('tool_choice: type "tool" and "any" are not supported for this model.');
  const thinking = body.thinking as { type?: string; budget_tokens?: number } | undefined;
  if (thinking?.type === 'disabled' || thinking?.type === 'enabled') errs.push('thinking type not supported; use between_tools');
  const effort = (body.output_config as { effort?: string } | undefined)?.effort;
  if (thinking?.type === 'between_tools' && (effort === 'xhigh' || effort === 'max')) errs.push('between_tools needs effort low, medium or high');
  for (const k of ['temperature', 'top_p', 'top_k']) if (k in body) errs.push(`${k} is not supported`);
  const msgs = body.messages as { role: string }[];
  if (msgs[msgs.length - 1].role === 'assistant') errs.push('prefill is not supported');
  return errs;
}

Deno.test('the request is one Claude Sonnet 5.5 accepts', async () => {
  let errs: string[] = ['not sent'];
  const fake = (async (_u: string | URL | Request, init?: RequestInit) => {
    errs = sonnet55Rules(JSON.parse(init!.body as string));
    if (errs.length) return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: errs.join('; ') } }, { status: 400 });
    return Response.json({ content: [{ type: 'tool_use', name: 'diagnosis', input: { usable: true, causes: [], first_steps: [], prevent: [], urgent: false, report_to_authorities: false, expert: null, summary: 'سليمة' } }] });
  }) as typeof fetch;
  await askModel({ subject: 'plant', image: jpeg }, { apiKey: 'k' }, fake);
  assertEquals(errs, []);
});

Deno.test('other models get no Sonnet 5.5 settings', () => {
  assertEquals(modelOptions('claude-haiku-5-5'), { max_tokens: 4096 });
  assertEquals(modelOptions('claude-opus-5-5'), { max_tokens: 4096 });
});

Deno.test('takes the answer from the tool call, or from JSON written as text', () => {
  const input = { usable: true, causes: [{ name: 'صدأ', likelihood: 50, why: 'بقع' }] };
  assertEquals(answerOf([{ type: 'text', text: 'سأستخدم الأداة.' }, { type: 'tool_use', name: 'diagnosis', input }]), input);
  assertEquals(answerOf([{ type: 'text', text: 'الجواب:\n' + JSON.stringify(input) + '\nانتهى' }]), input);
  assertEquals(answerOf([{ type: 'text', text: 'لا أستطيع رؤية الصورة بوضوح.' }]), null);
  assertEquals(answerOf([{ type: 'text', text: '{"note": "no causes"}' }]), null);
  assertEquals(answerOf(undefined), null);
});

Deno.test('an answer cut off before the diagnosis says so', async () => {
  const fake = (() => Promise.resolve(Response.json({ content: [{ type: 'thinking', thinking: '...' }], stop_reason: 'max_tokens' }))) as typeof fetch;
  const e = await askModel({ subject: 'plant', image: jpeg }, { apiKey: 'k' }, fake).catch((x) => x);
  assertEquals(e.code, 'empty max_tokens');
});

Deno.test('plants get what the land can give, how, and how long; animals do not', () => {
  const raw = { usable: true, causes: [], first_steps: [], prevent: [], urgent: false, report_to_authorities: false, expert: null, summary: '',
    land_uses: [{ what: 'شعير بعل', how: 'ازرعه بعد أول مطرة جيدة.', duration: '120–160 يوماً' }, { what: '', how: 'بلا اسم', duration: 'x' }, 'كلام'] };
  const plant = clean(raw, 'plant');
  assertEquals(plant.land_uses, [{ what: 'شعير بعل', how: 'ازرعه بعد أول مطرة جيدة.', duration: '120–160 يوماً' }]);
  assertEquals(clean(raw, 'animal').land_uses, []);
  assertEquals(clean({}, 'plant').land_uses, []);
});

Deno.test('the field details reach the model when the photo is from a land', () => {
  const t = userText({ subject: 'plant', image: 'x', land: { area_dunam: 40, irrigation: 'rainfed', soil_ph: 7.8, soil_ec: 2.1, organic_matter: 1.2, texture: 'clay', previous_crops: ['wheat'] } });
  for (const bit of ['المساحة 40 دونم', 'بعلي', 'تربة طينية', 'pH 7.8', 'ملوحة التربة 2.1', 'مادة عضوية 1.2%', 'wheat']) assert(t.includes(bit), bit);
  assert(!userText({ subject: 'plant', image: 'x' }).includes('الأرض:'));
  assert(systemPrompt().includes('land_uses'));
});
