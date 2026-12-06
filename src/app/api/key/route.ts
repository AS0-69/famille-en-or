import { connection } from 'next/server';
import { db } from '@/server/db';
import { json, route } from '@/server/http';
import { signingKeys } from '@/server/security';

/** Clé publique qui permet aux téléphones de vérifier que l'état vient bien du serveur. */
export const GET = async (request: Request) => {
  await connection();
  return route(async () => {
    const sql = await db();
    const { publicJwk } = await signingKeys(sql);
    return json(publicJwk);
  })(request);
};
