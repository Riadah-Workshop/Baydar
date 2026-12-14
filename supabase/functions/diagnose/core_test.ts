import { assert, assertEquals } from 'jsr:@std/assert@1';
import { askModel, clean, invalid, userText } from './core.ts';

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

Deno.test('calls the model with the photo and a forced tool answer', async () => {
  let sent: Record<string, unknown> = {};
  const fake = (async (_u: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(init!.body as string);
    return Response.json({ content: [{ type: 'tool_use', name: 'diagnosis', input: { usable: true, causes: [{ name: 'اللفحة المبكرة', likelihood: 70, why: 'حلقات بنية' }], first_steps: ['أزل الأوراق'], prevent: [], urgent: false, report_to_authorities: false, expert: 'agronomist', summary: 'غالباً فطر' } }] });
  }) as typeof fetch;
  const { result, model } = await askModel({ subject: 'plant', image: jpeg }, { apiKey: 'k' }, fake);
  assertEquals(result.causes[0].name, 'اللفحة المبكرة');
  assertEquals(result.expert, 'agronomist');
  assertEquals(model, 'claude-sonnet-5-5');
  assertEquals((sent.tool_choice as { name: string }).name, 'diagnosis');
  const content = (sent.messages as { content: { type: string; source?: { media_type: string } }[] }[])[0].content;
  assertEquals(content[0].source?.media_type, 'image/jpeg');
});
