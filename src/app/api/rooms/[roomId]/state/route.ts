import { db } from '@/server/db';
import { bad, json, route, UUID } from '@/server/http';

/** Dernier état public signé (après une coupure ou une mise en veille du téléphone). */
export async function GET(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/state'>) {
  const { roomId } = await ctx.params;
  return route(async () => {
    if (!UUID.test(roomId)) bad('Requête invalide.');
    const sql = await db();
    const [row] = await sql<{ signed_state: string | null; signature: string | null }[]>`select * from quiz.room_state(${roomId}::uuid)`;
    return json(row?.signed_state ? { d: row.signed_state, s: row.signature } : null);
  })(request);
}
