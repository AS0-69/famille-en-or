/** Horloge du serveur (les minuteurs de tous les écrans se calent dessus). */
export async function GET() {
  return Response.json({ now: Date.now() }, { headers: { 'cache-control': 'no-store' } });
}
