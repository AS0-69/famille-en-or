/** Supabase est utilisé dès que ses variables d'environnement sont présentes ; sinon, mode démo. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const USE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);
