import { db } from '@/server/db';
import { bad, broadcastFallback, json, route, UUID } from '@/server/http';
import { signState } from '@/server/security';

type Body = { secret?: string; state?: { seq?: number; phase?: string; roomId?: string }; snapshot?: unknown };

/** L'écran animateur publie l'état public : le serveur le signe, le garde et le diffuse aux téléphones. */
export async function POST(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/publish'>) {
  const { roomId } = await ctx.params;
  return route<Body>(async body => {
    const state = body.state;
    if (!UUID.test(roomId) || typeof body.secret !== 'string' || !state || typeof state.seq !== 'number' || state.roomId !== roomId) bad('Requête invalide.');
    const data = JSON.stringify(state);
    if (data.length > 200_000) bad('État trop volumineux.');
    const sql = await db();
    const signature = await signState(sql, data);
    const [row] = await sql<{ stored: boolean; broadcast: boolean }[]>`
      select * from quiz.publish(${roomId}::uuid, ${body.secret}, ${state.seq}, ${String(state.phase ?? '')}, ${data}, ${signature}, ${body.snapshot ? sql.json(body.snapshot as never) : null})`;
    if (row.stored) await broadcastFallback(`quiz-${roomId}`, 'state', { d: data, s: signature }, row.broadcast);
    return json({ ok: row.stored });
  })(request);
}
