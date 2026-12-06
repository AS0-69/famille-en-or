import { db } from '@/server/db';
import { bad, json, route, UUID } from '@/server/http';

export async function POST(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/kick'>) {
  const { roomId } = await ctx.params;
  return route<{ secret?: string; playerId?: string }>(async body => {
    if (!UUID.test(roomId) || typeof body.secret !== 'string' || !UUID.test(body.playerId ?? '')) bad('Requête invalide.');
    const sql = await db();
    await sql`select quiz.kick(${roomId}::uuid, ${body.secret}, ${body.playerId!}::uuid)`;
    return json({ ok: true });
  })(request);
}
