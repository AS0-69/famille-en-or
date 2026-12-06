import { HttpError } from '@/server/db';
import { json, route } from '@/server/http';
import { checkHostCode, checkHostToken, hostToken } from '@/server/security';

/** Vérifie le code animateur et renvoie un jeton valable 30 jours (ou confirme un jeton existant). */
export const POST = route<{ code?: unknown; token?: unknown }>(async body => {
  if (body.token !== undefined) return json({ ok: checkHostToken(body.token) });
  if (!checkHostCode(body.code)) throw new HttpError(401, 'Code animateur incorrect.');
  return json({ ok: true, token: hostToken() });
});
