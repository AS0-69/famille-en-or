import 'server-only';
import postgres from 'postgres';
import { DATABASE_URL } from './env';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema';

type Sql = ReturnType<typeof postgres>;

let client: Sql | null = null;
let ready: Promise<void> | null = null;

function sql(): Sql {
  if (!DATABASE_URL) throw new HttpError(503, 'Base de données non configurée.');
  // prepare: false → compatible avec le pooler Supabase (mode transaction).
  client ??= postgres(DATABASE_URL, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} });
  return client;
}

/** Version installée (0 si le schéma n'existe pas encore). Ne lève jamais d'erreur SQL. */
async function installedVersion(db: Sql): Promise<number> {
  const [{ exists }] = await db<{ exists: boolean }[]>`select to_regclass('quiz.meta') is not null as exists`;
  if (!exists) return 0;
  const rows = await db<{ value: string }[]>`select value from quiz.meta where key = 'version'`;
  return Number(rows[0]?.value ?? 0);
}

/** Crée ou met à jour le schéma au premier appel de chaque instance (sous verrou, idempotent). */
async function ensureSchema(db: Sql) {
  if ((await installedVersion(db)) >= SCHEMA_VERSION) return;
  await db.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtext('quiz-cimg-schema'))`;
    if ((await installedVersion(tx as unknown as Sql)) >= SCHEMA_VERSION) return;
    await tx.unsafe(SCHEMA_SQL);
    await tx`insert into quiz.meta (key, value) values ('version', ${String(SCHEMA_VERSION)}) on conflict (key) do update set value = excluded.value`;
  });
}

export async function db(): Promise<Sql> {
  const s = sql();
  ready ??= ensureSchema(s).catch(e => {
    ready = null;
    throw e;
  });
  await ready;
  return s;
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

/** Traduit les erreurs « quiz:<code> » levées par les fonctions SQL. */
export function sqlError(e: unknown): HttpError {
  if (e instanceof HttpError) return e;
  const message = (e as Error)?.message ?? '';
  const known: Record<string, [number, string]> = {
    'quiz:room_closed': [410, 'Cette partie est terminée.'],
    'quiz:room_full': [409, 'La partie est complète.'],
    'quiz:kicked': [403, 'Tu as été retiré de cette partie par l’animateur.'],
    'quiz:nickname_taken': [409, 'Ce pseudo est déjà pris dans cette partie.'],
    'quiz:nickname_invalid': [422, 'Ce pseudo n’est pas autorisé. Choisis-en un autre.'],
    'quiz:too_many_attempts': [429, 'Trop de tentatives. Patiente une minute.'],
    'quiz:too_fast': [429, 'Doucement ! Une action à la fois.'],
    'quiz:not_host': [403, 'Accès réservé à l’écran animateur de cette partie.'],
    'quiz:not_member': [403, 'Tu ne fais pas partie de cette partie.'],
    'quiz:bad_action': [400, 'Action non reconnue.'],
    'quiz:no_pin_available': [503, 'Aucun code disponible, réessaie.'],
  };
  const key = Object.keys(known).find(k => message.includes(k));
  if (key) return new HttpError(known[key][0], known[key][1], key);
  console.error('Erreur base de données :', message);
  return new HttpError(500, 'Erreur du serveur. Réessaie dans un instant.');
}
