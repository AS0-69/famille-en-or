import 'server-only';

/** Connexion Postgres fournie par l'intégration Vercel × Supabase (ou saisie à la main). */
export const DATABASE_URL = process.env.POSTGRES_URL ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL_NON_POOLING ?? '';
export const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
/** Clé secrète, utilisée seulement si la diffusion depuis la base échoue (secours REST). */
export const SUPABASE_SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
/** Code animateur facultatif : sans lui, tout le monde peut créer une partie. */
export const HOST_CODE = (process.env.HOST_CODE ?? '').trim();

export const SERVER_ONLINE = Boolean(DATABASE_URL);
