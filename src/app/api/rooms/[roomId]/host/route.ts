import { db } from '@/server/db';
import { bad, json, UUID } from '@/server/http';
import { route } from '@/server/http';

/** Reprise de l'écran animateur (ou fiche animateur) : état complet + joueurs inscrits. */
export async function POST(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/host'>) {
  const { roomId } = await ctx.params;
  return route<{ secret?: string }>(async body => {
    if (!UUID.test(roomId) || typeof body.secret !== 'string') bad('Requête invalide.');
    const sql = await db();
    const [row] = await sql<{ data: unknown }[]>`select quiz.host_room(${roomId}::uuid, ${body.secret}) as data`;
    return json(row.data);
  })(request);
}
