import 'server-only';
import { createHash, createHmac, timingSafeEqual, webcrypto } from 'node:crypto';
import { DATABASE_URL, HOST_CODE } from './env';
import type { db as getDb } from './db';

/** Clé HMAC dérivée de la connexion à la base (aucun secret supplémentaire à configurer). */
const SECRET = process.env.QUIZ_SECRET || createHash('sha256').update(`quiz-cimg|${DATABASE_URL || 'demo'}`).digest('hex');

function hmac(data: string): string {
  return createHmac('sha256', SECRET).update(data).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function playerToken(roomId: string, playerId: string): string {
  return hmac(`player|${roomId}|${playerId}`);
}

export function checkPlayerToken(roomId: string, playerId: string, token: unknown): boolean {
  return typeof token === 'string' && safeEqual(token, playerToken(roomId, playerId));
}

const HOST_TTL_MS = 1000 * 60 * 60 * 24 * 30;

export function hostToken(now = Date.now()): string {
  const exp = String(now + HOST_TTL_MS);
  return `${exp}.${hmac(`host|${exp}`)}`;
}

/** Sans HOST_CODE, l'animation est ouverte à tous. */
export function checkHostToken(token: unknown): boolean {
  if (!HOST_CODE) return true;
  if (typeof token !== 'string') return false;
  const [exp, sig] = token.split('.');
  return Number(exp) > Date.now() && !!sig && safeEqual(sig, hmac(`host|${exp}`));
}

export function checkHostCode(code: unknown): boolean {
  if (!HOST_CODE) return true;
  return typeof code === 'string' && safeEqual(createHash('sha256').update(code.trim()).digest('hex'), createHash('sha256').update(HOST_CODE).digest('hex'));
}

/* --------- Signature des états diffusés (ECDSA P-256, clé créée et gardée en base) --------- */

type Keys = { privateKey: CryptoKey; publicJwk: JsonWebKey };
let keys: Promise<Keys> | null = null;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;

async function loadKeys(sql: Awaited<ReturnType<typeof getDb>>): Promise<Keys> {
  let [row] = await sql<{ private_jwk: JsonWebKey; public_jwk: JsonWebKey }[]>`select private_jwk, public_jwk from quiz.keys where id = 1`;
  if (!row) {
    const pair = (await webcrypto.subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
    const privateJwk = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
    const publicJwk = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
    await sql`insert into quiz.keys (id, private_jwk, public_jwk) values (1, ${sql.json(privateJwk as never)}, ${sql.json(publicJwk as never)}) on conflict (id) do nothing`;
    [row] = await sql<{ private_jwk: JsonWebKey; public_jwk: JsonWebKey }[]>`select private_jwk, public_jwk from quiz.keys where id = 1`;
  }
  const privateKey = await webcrypto.subtle.importKey('jwk', row.private_jwk, ALG, false, ['sign']);
  const { kty, crv, x, y } = row.public_jwk;
  return { privateKey, publicJwk: { kty, crv, x, y } };
}

export function signingKeys(sql: Awaited<ReturnType<typeof getDb>>): Promise<Keys> {
  keys ??= loadKeys(sql).catch(e => {
    keys = null;
    throw e;
  });
  return keys;
}

export async function signState(sql: Awaited<ReturnType<typeof getDb>>, data: string): Promise<string> {
  const { privateKey } = await signingKeys(sql);
  const sig = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, new TextEncoder().encode(data));
  return Buffer.from(sig).toString('base64');
}
