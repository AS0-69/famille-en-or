import { z } from 'zod';
import { USE_SUPABASE } from '@/features/backend/config';
import { demoQuestions } from '@/features/content/server';

const Selection = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('classic'), quizId: z.string().max(80), count: z.number().int().positive().max(100).nullable(), shuffle: z.boolean() }),
  z.object({ mode: z.literal('family-feud'), categories: z.array(z.string().max(40)).max(20), rounds: z.number().int().min(1).max(30) }),
]);

/** Questions jouables du mode démo (POST pour ne pas exposer les réponses dans une URL en cache). */
export async function POST(request: Request) {
  if (USE_SUPABASE) return Response.json({ error: 'not_found' }, { status: 404 });
  const parsed = Selection.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'bad_request' }, { status: 400 });
  return Response.json(demoQuestions(parsed.data));
}
