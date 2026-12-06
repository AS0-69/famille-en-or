import { z } from 'zod';
import { db } from '@/server/db';
import { bad, broadcastFallback, clientIp, json, route, UUID } from '@/server/http';
import { checkPlayerToken, playerToken, signingKeys } from '@/server/security';

const Body = z.object({
  pin: z.string().regex(/^\d{6}$/),
  nickname: z.string().max(40),
  avatar: z.string().max(16),
  resume: z.object({ roomId: z.string().regex(UUID), playerId: z.string().regex(UUID), token: z.string() }).optional(),
});

/** Entrée d'un joueur : la base valide le PIN et le pseudo ; le serveur remet un jeton signé. */
export const POST = route(async (raw: unknown, request) => {
  const parsed = Body.safeParse(raw);
  if (!parsed.success) bad('Code ou pseudo invalide.');
  const { pin, nickname, avatar, resume } = parsed.data;
  const previous = resume && checkPlayerToken(resume.roomId, resume.playerId, resume.token) ? resume.playerId : null;
  const sql = await db();
  const [row] = await sql<{ room_id: string; player_id: string; nickname: string; host_topic: string; payload: unknown; broadcast: boolean }[]>`
    select * from quiz.join(${pin}, ${nickname}, ${avatar}, ${previous}::uuid, ${clientIp(request)})`;
  if (!row) return json({ error: 'Aucune partie trouvée avec ce code.' }, 404);
  await broadcastFallback(row.host_topic, 'action', row.payload, row.broadcast);
  const { publicJwk } = await signingKeys(sql);
  return json({ roomId: row.room_id, playerId: row.player_id, nickname: row.nickname, token: playerToken(row.room_id, row.player_id), publicKey: publicJwk });
});
