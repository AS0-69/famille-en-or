import { db, HttpError } from '@/server/db';
import { bad, broadcastFallback, json, route, UUID } from '@/server/http';
import { checkPlayerToken } from '@/server/security';

type Body = { playerId?: string; token?: string; type?: string; data?: Record<string, unknown> };

/** Action d'un joueur (réponse, buzz, proposition) : identité vérifiée, horodatée par la base, transmise à l'écran animateur. */
export async function POST(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/action'>) {
  const { roomId } = await ctx.params;
  return route<Body>(async body => {
    if (!UUID.test(roomId) || !UUID.test(body.playerId ?? '') || !['answer', 'buzz', 'guess'].includes(body.type ?? '')) bad('Requête invalide.');
    if (!checkPlayerToken(roomId, body.playerId!, body.token)) throw new HttpError(403, 'Session de jeu invalide. Rejoins la partie à nouveau.');
    const sql = await db();
    const [row] = await sql<{ host_topic: string; payload: unknown; broadcast: boolean }[]>`
      select * from quiz.action(${roomId}::uuid, ${body.playerId!}::uuid, ${body.type!}, ${sql.json((body.data ?? {}) as never)})`;
    await broadcastFallback(row.host_topic, 'action', row.payload, row.broadcast);
    return json({ ok: true });
  })(request);
}
