import { z } from 'zod';
import { db } from '@/server/db';
import { bad, broadcastFallback, json, route, UUID } from '@/server/http';

const Command = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['start', 'next', 'reveal', 'next-clue', 'pause', 'resume', 'end', 'ff-strike', 'ff-open-buzzers']) }),
  z.object({ type: z.literal('ff-reveal'), index: z.number().int().min(0).max(20) }),
  z.object({ type: z.literal('ff-give-control'), team: z.number().int().min(0).max(7) }),
]);

/** Télécommande de l'animateur : la commande est relayée à l'écran de la salle, qui l'applique. */
export async function POST(request: Request, ctx: RouteContext<'/api/rooms/[roomId]/command'>) {
  const { roomId } = await ctx.params;
  return route<{ secret?: string; command?: unknown }>(async body => {
    const command = Command.safeParse(body.command);
    if (!UUID.test(roomId) || typeof body.secret !== 'string' || !command.success) bad('Commande invalide.');
    const sql = await db();
    const [row] = await sql<{ host_topic: string; payload: unknown; broadcast: boolean }[]>`
      select * from quiz.command(${roomId}::uuid, ${body.secret}, ${sql.json(command.data as never)})`;
    await broadcastFallback(row.host_topic, 'command', row.payload, row.broadcast);
    return json({ ok: true });
  })(request);
}
