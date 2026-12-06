import { USE_SUPABASE } from '@/features/backend/config';
import { demoCatalog } from '@/features/content/server';

/** Catalogue du mode démo. Désactivé quand Supabase est configuré (le contenu vient alors de la base). */
export async function GET() {
  if (USE_SUPABASE) return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json(demoCatalog());
}
