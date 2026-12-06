import { loadQuestions } from '@/features/content/server';
import { HttpError } from '@/server/db';
import { SERVER_ONLINE } from '@/server/env';
import { bad, json, route } from '@/server/http';
import { SelectionSchema } from '@/server/schemas';
import { checkHostToken } from '@/server/security';

/** Questions d'une partie (avec réponses) : réservé à l'écran animateur. POST pour ne rien laisser en cache. */
export const POST = route<{ selection?: unknown; hostToken?: unknown }>(async body => {
  if (SERVER_ONLINE && !checkHostToken(body.hostToken)) throw new HttpError(401, 'Code animateur requis.');
  const parsed = SelectionSchema.safeParse(body.selection);
  if (!parsed.success) bad('Sélection invalide.');
  const loaded = loadQuestions(parsed.data);
  if (!loaded.questions.length) bad('Aucune question dans cette sélection.');
  return json(loaded);
});
