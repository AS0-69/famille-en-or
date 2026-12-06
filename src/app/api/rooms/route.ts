import { z } from 'zod';
import { db, HttpError } from '@/server/db';
import { bad, json, route } from '@/server/http';
import { checkHostToken } from '@/server/security';

const Body = z.object({ hostToken: z.string().optional(), mode: z.enum(['classic', 'family-feud']), title: z.string().min(1).max(80), maxPlayers: z.number().int().min(1).max(500).default(150) });

/** Crée un salon : PIN à 6 chiffres + secret de l'écran animateur. */
export const POST = route(async (raw: unknown) => {
  const parsed = Body.safeParse(raw);
  if (!parsed.success) bad('Requête invalide.');
  if (!checkHostToken(parsed.data.hostToken)) throw new HttpError(401, 'Code animateur requis.');
  const sql = await db();
  const [row] = await sql<{ room_id: string; pin: string; host_secret: string }[]>`select * from quiz.create_room(${parsed.data.mode}, ${parsed.data.title}, ${parsed.data.maxPlayers})`;
  return json({ roomId: row.room_id, pin: row.pin, hostSecret: row.host_secret });
});
