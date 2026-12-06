import { catalog } from '@/features/content/server';

/** Catégories et nombre de questions par niveau (sans les réponses). */
export async function GET() {
  return Response.json(catalog());
}
