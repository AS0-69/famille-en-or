import { connection } from 'next/server';
import { HOST_CODE, SERVER_ONLINE } from '@/server/env';

/** État de la configuration (sans secret) : utile à l'écran animateur pour guider la mise en service. */
export async function GET() {
  await connection();
  return Response.json({ online: SERVER_ONLINE, hostCodeRequired: Boolean(HOST_CODE) }, { headers: { 'cache-control': 'no-store' } });
}
