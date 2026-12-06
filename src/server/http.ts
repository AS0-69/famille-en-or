import 'server-only';
import { HttpError, sqlError } from './db';
import { SUPABASE_SECRET, SUPABASE_URL } from './env';

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

/** Enveloppe une route : erreurs « quiz: » traduites, corps JSON lu prudemment. */
export function route<T>(handler: (body: T, request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      const body = request.method === 'GET' ? ({} as T) : ((await request.json().catch(() => ({}))) as T);
      return await handler(body, request);
    } catch (e) {
      const err = sqlError(e);
      return json({ error: err.message, code: err.code }, err.status);
    }
  };
}

export function bad(message: string): never {
  throw new HttpError(400, message);
}

export function clientIp(request: Request): string {
  return (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '?').trim().slice(0, 64);
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Secours si la diffusion depuis Postgres n'est pas disponible : API REST de Supabase Realtime. */
export async function broadcastFallback(topic: string, event: string, payload: unknown, sent: boolean) {
  if (sent || !SUPABASE_URL || !SUPABASE_SECRET) return;
  await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_SECRET, authorization: `Bearer ${SUPABASE_SECRET}` },
    body: JSON.stringify({ messages: [{ topic, event, payload, private: false }] }),
  }).catch(e => console.error('Diffusion REST impossible :', (e as Error).message));
}
