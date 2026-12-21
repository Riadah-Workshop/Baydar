// Calls to the Anthropic Messages API from the server functions, with failures that say what went wrong.
// The short code goes into the farmer's message in brackets, e.g. "(model 401 authentication)", so a
// screenshot is enough to tell a wrong key, an empty balance, a wrong model name or a busy service apart.

export class ModelError extends Error {
  constructor(readonly code: string, detail: string) {
    super(detail);
    this.name = 'ModelError';
  }
}

/** The bracket code for a failed answer: status and error type, "credit" for an empty balance. */
export async function modelError(r: Response): Promise<ModelError> {
  let type = '', message = '';
  try {
    const j = (await r.json()) as { error?: { type?: string; message?: string } };
    type = j.error?.type ?? '';
    message = j.error?.message ?? '';
  } catch { /* not JSON */ }
  if (/credit balance|billing/i.test(message)) return new ModelError(`${r.status} credit`, message.slice(0, 200));
  return new ModelError(`${r.status}${type ? ' ' + type.replace(/_error$/, '') : ''}`, message.slice(0, 200));
}

/** The bracket code for anything thrown while asking the model. */
export function modelCode(e: unknown): string {
  if (e instanceof ModelError) return e.code;
  const name = (e as Error)?.name;
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout';
  if (e instanceof TypeError) return 'network';
  return 'other';
}

const busy = (status: number) => status === 429 || status === 500 || status === 529;

/** POST to the Messages API; a busy service (429, 500, 529) is tried once more after a short wait. */
export async function postMessages(url: string, init: { headers: Record<string, string>; body: string; timeoutMs: number }, f: typeof fetch = fetch, waitMs = 1500): Promise<Response> {
  const send = () => f(url, { method: 'POST', headers: init.headers, body: init.body, signal: AbortSignal.timeout(init.timeoutMs) });
  const r = await send();
  if (!busy(r.status)) return r;
  await r.body?.cancel();
  await new Promise((done) => setTimeout(done, waitMs));
  return send();
}
