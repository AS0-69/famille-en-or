/**
 * Schéma `quiz` testé sur un vrai Postgres (PGlite, en mémoire). Realtime est simulé.
 */
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { normalizeText } from '@/features/game/matching';
import { checkNickname } from '@/features/game/nickname';
import { SCHEMA_SQL } from '@/server/schema';

const REALTIME_STUB = `
create schema realtime;
create table realtime.sent (id bigserial primary key, payload jsonb, event text, topic text, private boolean);
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
  language sql as $$ insert into realtime.sent (payload, event, topic, private) values (payload, event, topic, private) $$;
`;

let db: PGlite;
let room = '';
let pin = '';
let secret = '';
let anas = '';

const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const fails = (sql: string, params: unknown[], code: string) => expect(db.query(sql, params)).rejects.toThrow(code);
const lastSent = async () => (await q<{ payload: Record<string, unknown>; event: string; topic: string; private: boolean }>('select payload, event, topic, private from realtime.sent order by id desc limit 1'))[0];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(REALTIME_STUB);
  await db.exec(SCHEMA_SQL);
  await db.exec(SCHEMA_SQL); // idempotent
});

describe('salon', () => {
  it('crée un salon avec un PIN à 6 chiffres et un secret animateur', async () => {
    const [row] = await q<{ room_id: string; pin: string; host_secret: string }>(`select * from quiz.create_room('family-feud', 'Soirée', 2)`);
    ({ room_id: room, pin, host_secret: secret } = row);
    expect(pin).toMatch(/^[1-9]\d{5}$/);
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
  });

  it('un joueur entre ; l’écran animateur est prévenu sur son canal secret', async () => {
    const [row] = await q<{ room_id: string; player_id: string; nickname: string; broadcast: boolean }>('select * from quiz.join($1, $2, $3, null, $4)', [pin, '  Anas  ', 'lanterne', '1.2.3.4']);
    anas = row.player_id;
    expect(row).toMatchObject({ room_id: room, nickname: 'Anas', broadcast: true });
    const sent = await lastSent();
    expect(sent).toMatchObject({ event: 'action', topic: `quiz-host-${room}-${secret}`, private: false });
    expect(sent.payload).toMatchObject({ type: 'join', playerId: anas, nickname: 'Anas', avatar: 'lanterne' });
    expect(typeof sent.payload.at).toBe('number');
  });

  it('se reconnecter avec son identifiant redonne le même joueur', async () => {
    const [row] = await q<{ player_id: string }>('select * from quiz.join($1, $2, $3, $4::uuid, $5)', [pin, 'Anas', '⭐', anas, '1.2.3.4']);
    expect(row.player_id).toBe(anas);
  });

  it('refuse un PIN inconnu (sans erreur), un pseudo pris ou interdit, un salon complet', async () => {
    expect(await q('select * from quiz.join($1, $2, $3, null, $4)', ['999999', 'Bilal', 'lanterne', '1.2.3.4'])).toEqual([]);
    await fails('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'anas', 'lanterne', '1.2.3.4'], 'quiz:nickname_taken');
    await fails('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'L’Anas', 'lanterne', '1.2.3.4'], 'quiz:nickname_taken');
    await fails('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'S4l0pe', 'lanterne', '1.2.3.4'], 'quiz:nickname_invalid');
    await q('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'Bilal', '💀', '1.2.3.4']);
    expect((await q<{ avatar: string }>(`select avatar from quiz.players where nickname = 'Bilal'`))[0].avatar).toBe('lanterne');
    await fails('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'Ismail', 'lanterne', '1.2.3.4'], 'quiz:room_full');
  });

  it('transmet les actions validées et refuse les autres', async () => {
    await q(`select * from quiz.action($1::uuid, $2::uuid, 'answer', '{"choice": 2}')`, [room, anas]);
    expect((await lastSent()).payload).toMatchObject({ type: 'answer', playerId: anas, choice: 2 });
    await fails(`select * from quiz.action($1::uuid, $2::uuid, 'buzz', '{}')`, [room, anas], 'quiz:too_fast');
    await db.exec('update quiz.players set last_action_at = null');
    await q(`select * from quiz.action($1::uuid, $2::uuid, 'guess', $3)`, [room, anas, JSON.stringify({ text: ' x'.repeat(50) })]);
    expect(((await lastSent()).payload.text as string).length).toBe(60);
    await db.exec('update quiz.players set last_action_at = null');
    await fails(`select * from quiz.action($1::uuid, $2::uuid, 'score', '{}')`, [room, anas], 'quiz:bad_action');
    await fails(`select * from quiz.action($1::uuid, gen_random_uuid(), 'buzz', '{}')`, [room], 'quiz:not_member');
  });

  it('publie un état signé, ignore les états périmés et refuse un mauvais secret', async () => {
    const [ok] = await q<{ stored: boolean; broadcast: boolean }>(`select * from quiz.publish($1::uuid, $2, 5, 'ff-faceoff', '{"seq":5}', 'sig5', '{"secret":true}')`, [room, secret]);
    expect(ok).toEqual({ stored: true, broadcast: true });
    expect(await lastSent()).toMatchObject({ event: 'state', topic: `quiz-${room}`, payload: { d: '{"seq":5}', s: 'sig5' } });
    const [stale] = await q<{ stored: boolean }>(`select * from quiz.publish($1::uuid, $2, 3, 'lobby', '{"seq":3}', 'sig3', null)`, [room, secret]);
    expect(stale.stored).toBe(false);
    expect((await q('select * from quiz.room_state($1::uuid)', [room]))[0]).toEqual({ signed_state: '{"seq":5}', signature: 'sig5' });
    const [{ data }] = await q<{ data: { snapshot: { secret: boolean }; players: unknown[] } }>('select quiz.host_room($1::uuid, $2) as data', [room, secret]);
    expect(data.snapshot.secret).toBe(true);
    expect(data.players).toHaveLength(2);
    await fails(`select * from quiz.publish($1::uuid, 'mauvais', 9, 'x', '{}', 's', null)`, [room], 'quiz:not_host');
    await fails('select quiz.host_room($1::uuid, $2)', [room, 'mauvais'], 'quiz:not_host');
  });

  it('un joueur exclu ne peut plus agir ni revenir', async () => {
    await q('select quiz.kick($1::uuid, $2, $3::uuid)', [room, secret, anas]);
    await fails(`select * from quiz.action($1::uuid, $2::uuid, 'buzz', '{}')`, [room, anas], 'quiz:kicked');
    await fails('select * from quiz.join($1, $2, $3, $4::uuid, $5)', [pin, 'Anas', 'lanterne', anas, '1.2.3.4'], 'quiz:kicked');
  });

  it('limite les tentatives de PIN par adresse', async () => {
    for (let i = 0; i < 60; i++) await q('select * from quiz.join($1, $2, $3, null, $4)', ['111111', 'Test', 'lanterne', '9.9.9.9']);
    await fails('select * from quiz.join($1, $2, $3, null, $4)', [pin, 'Test', 'lanterne', '9.9.9.9'], 'quiz:too_many_attempts');
  });

  it('signale l’absence de Realtime au lieu d’échouer', async () => {
    await db.exec('drop function realtime.send(jsonb, text, text, boolean)');
    const [row] = await q<{ stored: boolean; broadcast: boolean }>(`select * from quiz.publish($1::uuid, $2, 6, 'ff-play', '{"seq":6}', 'sig6', null)`, [room, secret]);
    expect(row).toEqual({ stored: true, broadcast: false });
  });
});

describe('cohérence SQL / TypeScript', () => {
  const names = ['Youssef', 'Mohamed', 'Abdallah', 'Nabil', 'Dominique', 'Computer', 'Ali_69', 'Ilyès B.', 'L’Anas', 'Putain', 'salope42', 's4l0pe', 'FDP', 'zeb', 'x', 'La Sara', 'Kahba', 'abcdefghijklmnopq', 'Él-Hadj'];
  it.each(names)('même verdict pour « %s »', async name => {
    const [{ ok, key }] = await q<{ ok: boolean; key: string }>('select quiz.nickname_ok($1) as ok, quiz.nickname_key($1) as key', [name]);
    expect(ok).toBe(checkNickname(name).ok);
    expect(key).toBe(normalizeText(name));
  });
});

describe('télécommande', () => {
  it('relaie une commande sur le canal secret de l’écran, avec le bon secret seulement', async () => {
    const db2 = new PGlite();
    await db2.exec(REALTIME_STUB);
    await db2.exec(SCHEMA_SQL);
    const [r] = (await db2.query<{ room_id: string; host_secret: string }>(`select * from quiz.create_room('classic', 'T', 10)`)).rows;
    const [row] = (await db2.query<{ host_topic: string; broadcast: boolean }>('select * from quiz.command($1::uuid, $2, $3)', [r.room_id, r.host_secret, JSON.stringify({ type: 'next' })])).rows;
    expect(row).toEqual({ host_topic: `quiz-host-${r.room_id}-${r.host_secret}`, payload: { command: { type: 'next' } }, broadcast: true });
    await expect(db2.query('select * from quiz.command($1::uuid, $2, $3)', [r.room_id, 'faux', '{}'])).rejects.toThrow('quiz:not_host');
  });
});
