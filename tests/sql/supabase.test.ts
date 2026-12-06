/**
 * Tests de la migration Supabase sur un vrai Postgres (PGlite, en mémoire).
 * Les schémas `auth` et `realtime` de Supabase sont simulés au minimum nécessaire.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkNickname } from '@/features/game/nickname';
import { normalizeText } from '@/features/game/matching';

const STUBS = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, is_anonymous boolean default false);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create schema realtime;
create table realtime.messages (id bigserial primary key, topic text, extension text, payload jsonb);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
create table realtime.sent (id bigserial primary key, payload jsonb, event text, topic text, private boolean);
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
  language sql security definer as $$ insert into realtime.sent (payload, event, topic, private) values (payload, event, topic, private) $$;
grant usage on schema realtime to authenticated;
grant execute on function realtime.topic() to authenticated;
grant select on realtime.messages to authenticated;
`;

const ADMIN = '00000000-0000-4000-8000-000000000001';
const HOST = '00000000-0000-4000-8000-000000000002';
const P1 = '00000000-0000-4000-8000-0000000000a1';
const P2 = '00000000-0000-4000-8000-0000000000a2';
const STRANGER = '00000000-0000-4000-8000-0000000000ff';

let db: PGlite;

/** Exécute une requête en tant qu'utilisateur connecté (rôle authenticated). */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
  await db.exec('set role authenticated');
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}
async function fails(uid: string | null, sql: string, params: unknown[], code: string) {
  await expect(as(uid, sql, params)).rejects.toThrow(code);
}
const lastSent = async () => (await db.query<{ payload: Record<string, unknown>; event: string; topic: string }>('select payload, event, topic from realtime.sent order by id desc limit 1')).rows[0];

let roomId = '';
let pin = '';
let p1Id = '';

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync('supabase/migrations/20261206000000_quiz_init.sql', 'utf8'));
  await db.exec(readFileSync('supabase/seed.sql', 'utf8'));
  await db.exec(`insert into auth.users (id, email, is_anonymous) values
    ('${ADMIN}', 'admin@cimg.fr', false), ('${HOST}', 'animateur@cimg.fr', false),
    ('${P1}', null, true), ('${P2}', null, true), ('${STRANGER}', null, true)`);
});

describe('comptes et rôles', () => {
  it('crée un profil « en attente » pour les comptes e-mail, pas pour les anonymes', async () => {
    const rows = (await db.query<{ id: string; role: string }>('select id, role from public.profiles order by id')).rows;
    expect(rows).toEqual([{ id: ADMIN, role: 'pending' }, { id: HOST, role: 'pending' }]);
  });

  it('un compte en attente ne peut ni charger les réponses ni créer de partie', async () => {
    expect((await as(HOST, 'select public.can_host() as ok'))[0]).toEqual({ ok: false });
    await fails(HOST, `select * from public.create_room('classic', 'Test', '{}')`, [], 'quiz:not_host');
    await fails(P1, `select public.host_load_questions('classic', array['culture-generale-demo'])`, [], 'quiz:not_host');
  });

  it('les tables ne sont pas lisibles directement', async () => {
    await db.exec(`update public.profiles set role = 'host' where id = '${HOST}'`);
    for (const table of ['content_questions', 'content_collections', 'rooms', 'players']) {
      await expect(as(P1, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
  });
});

describe('contenu', () => {
  it('le catalogue compte les questions jouables et en relecture', async () => {
    const [{ c }] = await as<{ c: Array<{ id: string; playable: number; pending: number }> }>(HOST, 'select public.list_catalog() as c');
    const byId = Object.fromEntries(c.map(e => [e.id, e]));
    expect(byId['religion']).toMatchObject({ playable: 0, pending: 15 });
    expect(byId['hadiths-essentiels']).toMatchObject({ playable: 0, pending: 8 });
    expect(byId['general']).toMatchObject({ playable: 15, pending: 0 });
  });

  it('ne donne à l’animateur que des questions validées', async () => {
    const [{ r }] = await as<{ r: { title: string; questions: unknown[] } }>(HOST, `select public.host_load_questions('family-feud', array['religion','animaux']) as r`);
    expect(r.title).toBe('Une famille en or');
    expect(r.questions).toHaveLength(10);
  });

  it('refuse de valider une question religieuse sans nom de relecteur', async () => {
    await expect(db.query(`update public.content_questions set review_status = 'approved' where id = 'ff-religion-03'`)).rejects.toThrow(/religious_needs_reviewer/);
    await db.query(`update public.content_questions set review_status = 'approved', reviewed_by = 'Imam X', reviewed_at = now() where id = 'ff-religion-03'`);
    const [{ r }] = await as<{ r: { questions: Array<{ id: string; review: { status: string; reviewedBy: string } }> } }>(HOST, `select public.host_load_questions('family-feud', array['religion']) as r`);
    expect(r.questions.map(q => q.id)).toEqual(['ff-religion-03']);
    expect(r.questions[0].review).toMatchObject({ status: 'approved', reviewedBy: 'Imam X' });
  });

  it('le seed ne rétrograde pas une validation si le texte n’a pas changé', async () => {
    await db.exec(readFileSync('supabase/seed.sql', 'utf8'));
    const { rows } = await db.query<{ review_status: string }>(`select review_status from public.content_questions where id = 'ff-religion-03'`);
    expect(rows[0].review_status).toBe('approved');
  });
});

describe('salon', () => {
  it('crée un salon avec un PIN à 6 chiffres', async () => {
    const [row] = await as<{ room_id: string; pin: string }>(HOST, `select * from public.create_room('family-feud', 'Soirée', '{"maxPlayers": 2}')`);
    roomId = row.room_id;
    pin = row.pin;
    expect(pin).toMatch(/^[1-9]\d{5}$/);
  });

  it('un joueur anonyme rejoint ; l’animateur est prévenu avec un horodatage serveur', async () => {
    const [row] = await as<{ room_id: string; player_id: string; nickname: string }>(P1, 'select * from public.join_room($1, $2, $3)', [pin, '  Amina  ', '🌙']);
    p1Id = row.player_id;
    expect(row).toMatchObject({ room_id: roomId, nickname: 'Amina' });
    const sent = await lastSent();
    expect(sent.topic).toBe(`room:${roomId}:host`);
    expect(sent.payload).toMatchObject({ type: 'join', playerId: p1Id, nickname: 'Amina', avatar: '🌙' });
    expect(typeof sent.payload.at).toBe('number');
  });

  it('se reconnecter avec la même session redonne le même joueur', async () => {
    const [row] = await as<{ player_id: string }>(P1, 'select * from public.join_room($1, $2, $3)', [pin, 'Amina', '⭐']);
    expect(row.player_id).toBe(p1Id);
  });

  it('refuse un mauvais PIN, un pseudo pris ou interdit, et un salon complet', async () => {
    expect(await as(P2, 'select * from public.join_room($1, $2, $3)', ['999999', 'Bilal', '🌙'])).toEqual([]);
    await fails(P2, 'select * from public.join_room($1, $2, $3)', [pin, 'amina', '🌙'], 'quiz:nickname_taken');
    await fails(P2, 'select * from public.join_room($1, $2, $3)', [pin, 'L’Amina', '🌙'], 'quiz:nickname_taken');
    await fails(P2, 'select * from public.join_room($1, $2, $3)', [pin, 'S4l0pe', '🌙'], 'quiz:nickname_invalid');
    await as(P2, 'select * from public.join_room($1, $2, $3)', [pin, 'Bilal', '💀']);
    const { rows } = await db.query<{ avatar: string }>(`select avatar from public.players where user_id = '${P2}'`);
    expect(rows[0].avatar).toBe('🌙'); // avatar hors galerie remplacé
    await fails(STRANGER, 'select * from public.join_room($1, $2, $3)', [pin, 'Chaima', '🌙'], 'quiz:room_full');
  });

  it('accès aux canaux : membres sur le canal du salon, animateur seul sur le sien', async () => {
    const check = async (uid: string, topic: string) => (await as<{ ok: boolean }>(uid, 'select public.can_access_topic($1) as ok', [topic]))[0].ok;
    expect(await check(P1, `room:${roomId}`)).toBe(true);
    expect(await check(P1, `room:${roomId}:host`)).toBe(false);
    expect(await check(HOST, `room:${roomId}:host`)).toBe(true);
    expect(await check(STRANGER, `room:${roomId}`)).toBe(false);
    expect(await check(P1, 'autre-canal')).toBe(false);
  });

  it('transmet les actions validées à l’animateur et refuse les autres', async () => {
    await as(P1, `select public.player_action($1, 'answer', '{"choice": 2}')`, [roomId]);
    expect((await lastSent()).payload).toMatchObject({ type: 'answer', playerId: p1Id, choice: 2 });
    await fails(P1, `select public.player_action($1, 'buzz', '{}')`, [roomId], 'quiz:too_fast');
    await db.exec(`update public.players set last_action_at = null`);
    await as(P1, `select public.player_action($1, 'guess', $2)`, [roomId, JSON.stringify({ text: '  x'.repeat(50) })]);
    expect(((await lastSent()).payload.text as string).length).toBe(60);
    await db.exec(`update public.players set last_action_at = null`);
    await fails(P1, `select public.player_action($1, 'score', '{}')`, [roomId], 'quiz:bad_action');
    await fails(STRANGER, `select public.player_action($1, 'buzz', '{}')`, [roomId], 'quiz:not_member');
  });

  it('l’animateur publie l’état ; les états périmés sont ignorés ; un joueur ne peut pas publier', async () => {
    await as(HOST, 'select public.host_publish($1, $2, $3)', [roomId, JSON.stringify({ seq: 5, phase: 'ff-faceoff' }), JSON.stringify({ secret: true })]);
    expect(await lastSent()).toMatchObject({ event: 'state', topic: `room:${roomId}`, payload: { seq: 5 } });
    await as(HOST, 'select public.host_publish($1, $2, null)', [roomId, JSON.stringify({ seq: 3, phase: 'lobby' })]);
    const [{ s }] = await as<{ s: { seq: number } }>(P1, 'select public.get_room_state($1) as s', [roomId]);
    expect(s.seq).toBe(5);
    const [{ r }] = await as<{ r: { snapshot: { secret: boolean } } }>(HOST, 'select public.host_get_room($1) as r', [roomId]);
    expect(r.snapshot.secret).toBe(true);
    await fails(P1, 'select public.host_publish($1, $2, null)', [roomId, JSON.stringify({ seq: 9 })], 'quiz:not_host');
    await fails(P1, 'select public.host_get_room($1)', [roomId], 'quiz:not_host');
  });

  it('un joueur exclu perd l’accès et ne peut pas revenir', async () => {
    await as(HOST, 'select public.host_kick($1, $2)', [roomId, p1Id]);
    expect((await as<{ ok: boolean }>(P1, 'select public.can_access_topic($1) as ok', [`room:${roomId}`]))[0].ok).toBe(false);
    await fails(P1, 'select * from public.join_room($1, $2, $3)', [pin, 'Amina', '🌙'], 'quiz:kicked');
    await fails(P1, `select public.player_action($1, 'buzz', '{}')`, [roomId], 'quiz:kicked');
  });

  it('limite les tentatives de PIN', async () => {
    for (let i = 0; i < 20; i++) await as(STRANGER, 'select * from public.join_room($1, $2, $3)', ['111111', 'Test', '🌙']).catch(() => {});
    await fails(STRANGER, 'select * from public.join_room($1, $2, $3)', [pin, 'Test', '🌙'], 'quiz:too_many_attempts');
  });
});

describe('cohérence SQL / TypeScript', () => {
  const names = ['Yasmine', 'Mohamed', 'Abdallah', 'Nabil', 'Dominique', 'Computer', 'Ali_69', 'Inès B.', 'Putain', 'salope42', 's4l0pe', 'FDP', 'zeb', 'x', 'La Sara', 'Kahba', 'abcdefghijklmnopq', 'Él-Hadj'];
  it.each(names)('même verdict pour « %s »', async name => {
    const [{ ok, key }] = (await db.query<{ ok: boolean; key: string }>('select public.nickname_ok($1) as ok, public.nickname_key($1) as key', [name])).rows;
    expect(ok).toBe(checkNickname(name).ok);
    expect(key).toBe(normalizeText(name));
  });
});
