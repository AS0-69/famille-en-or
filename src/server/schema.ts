/**
 * Schéma de la base, appliqué automatiquement par le serveur au premier appel (voir db.ts).
 * Tout vit dans le schéma `quiz`, qui n'est pas exposé par l'API publique de Supabase :
 * seuls les appels serveur (connexion Postgres) y ont accès.
 * Le script est idempotent ; incrémenter SCHEMA_VERSION à chaque modification.
 */
export const SCHEMA_VERSION = 3;

export const SCHEMA_SQL = /* sql */ `
create schema if not exists quiz;

create table if not exists quiz.meta (key text primary key, value text not null);

create table if not exists quiz.keys (
  id int primary key default 1 check (id = 1),
  private_jwk jsonb not null,
  public_jwk jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists quiz.rooms (
  id uuid primary key default gen_random_uuid(),
  pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  host_secret text not null,
  mode text not null check (mode in ('classic', 'family-feud')),
  title text not null,
  status text not null default 'active' check (status in ('active', 'ended')),
  phase text not null default 'lobby',
  seq bigint not null default -1,
  signed_state text,
  signature text,
  host_state jsonb,
  max_players int not null default 150 check (max_players between 1 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '8 hours'
);
create unique index if not exists rooms_active_pin on quiz.rooms (pin) where status = 'active';

create table if not exists quiz.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references quiz.rooms (id) on delete cascade,
  nickname text not null,
  nickname_key text not null,
  avatar text not null,
  is_kicked boolean not null default false,
  last_action_at timestamptz,
  joined_at timestamptz not null default now()
);
create unique index if not exists players_unique_nickname on quiz.players (room_id, nickname_key) where not is_kicked;
create index if not exists players_room on quiz.players (room_id);

create table if not exists quiz.join_attempts (ip text not null, at timestamptz not null default now());
create index if not exists join_attempts_ip on quiz.join_attempts (ip, at);

alter table quiz.meta enable row level security;
alter table quiz.keys enable row level security;
alter table quiz.rooms enable row level security;
alter table quiz.players enable row level security;
alter table quiz.join_attempts enable row level security;

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema quiz from %I', r);
    end if;
  end loop;
end $$;

create or replace function quiz.epoch_ms() returns bigint language sql volatile as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

-- Même normalisation que normalizeText() (src/features/game/matching.ts).
create or replace function quiz.nickname_key(p text) returns text language plpgsql immutable as $$
declare
  words text[];
  stop text[] := array['le','la','les','l','un','une','des','du','de','d','au','aux','en'];
begin
  p := translate(lower(coalesce(p, '')), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaaceeeeiiiinooooouuuuyyoa');
  p := regexp_replace(p, '[’''\`´]', ' ', 'g');
  p := regexp_replace(p, '[^a-z0-9[:space:]-]', ' ', 'g');
  p := replace(p, '-', ' ');
  words := array_remove(regexp_split_to_array(trim(p), '\\s+'), '');
  while coalesce(array_length(words, 1), 0) > 1 and words[1] = any (stop) loop
    words := words[2:];
  end loop;
  return coalesce(array_to_string(words, ''), '');
end $$;

-- Même règle que checkNickname() (src/features/game/nickname.ts).
create or replace function quiz.nickname_ok(p text) returns boolean language plpgsql immutable as $$
declare
  blocked text[] := array[
    'merde','putain','pute','salope','connard','connasse','encule','batard','bite','couille','couilles',
    'nique','niquer','ntm','fdp','pd','tapette','bougnoul','negro','nazi','hitler','nichon','chatte',
    'zeb','zebi','kahba','qahba','kehba','charmouta','sharmuta','nikmok','tabon','tboun','zamel','hmar',
    'fuck','fucker','shit','bitch','dick','porn','porno','sexe','sex'];
  lowered text;
  w text;
  b text;
begin
  if p is null or char_length(p) < 2 or char_length(p) > 16 then return false; end if;
  if p !~ '^[[:alnum:] ._''’-]+$' then return false; end if;
  lowered := translate(lower(p), '013457@$', 'oieastas');
  foreach w in array (regexp_split_to_array(lowered, '[[:space:]._''’-]+') || array[lowered]) loop
    w := quiz.nickname_key(w);
    continue when w = '';
    foreach b in array blocked loop
      if w = b or (char_length(b) >= 5 and left(w, char_length(b)) = b) then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

create or replace function quiz.allowed_avatar(p text) returns text language sql immutable as $$
  select case when p = any (array['lanterne','croissant','coupole','minaret','palmier','tulipe','grenade','olivier','the','dallah','boussole','montagne']) then p else 'lanterne' end;
$$;

-- Diffusion Realtime (canal public). Renvoie false si Realtime n'est pas disponible :
-- le serveur bascule alors sur l'API REST de diffusion.
create or replace function quiz.broadcast(p_topic text, p_event text, p_payload jsonb) returns boolean language plpgsql volatile as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, false);
  return true;
exception when others then
  return false;
end $$;

create or replace function quiz.cleanup() returns void language sql volatile as $$
  update quiz.rooms set status = 'ended' where status = 'active' and expires_at < now();
  delete from quiz.rooms where created_at < now() - interval '24 hours';
  delete from quiz.join_attempts where at < now() - interval '1 hour';
$$;

create or replace function quiz.create_room(p_mode text, p_title text, p_max int default 150)
returns table (room_id uuid, pin text, host_secret text) language plpgsql volatile as $$
declare
  v_pin text;
  v_id uuid;
  v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform quiz.cleanup();
  for i in 1..40 loop
    v_pin := (100000 + floor(random() * 900000))::int::text;
    begin
      insert into quiz.rooms (pin, host_secret, mode, title, max_players)
      values (v_pin, v_secret, p_mode, left(coalesce(p_title, 'Quiz'), 80), least(greatest(coalesce(p_max, 150), 1), 500))
      returning id into v_id;
      return query select v_id, v_pin, v_secret;
      return;
    exception when unique_violation then
      -- PIN déjà pris par un salon actif : on en tire un autre.
    end;
  end loop;
  raise exception 'quiz:no_pin_available';
end $$;

create or replace function quiz.publish(p_room uuid, p_secret text, p_seq bigint, p_phase text, p_signed text, p_signature text, p_snapshot jsonb default null)
returns table (stored boolean, broadcast boolean) language plpgsql volatile as $$
begin
  update quiz.rooms
     set seq = p_seq, phase = p_phase, signed_state = p_signed, signature = p_signature,
         host_state = coalesce(p_snapshot, host_state)
   where id = p_room and host_secret = p_secret and status = 'active' and p_seq >= seq;
  if not found then
    if not exists (select 1 from quiz.rooms where id = p_room and host_secret = p_secret) then
      raise exception 'quiz:not_host';
    end if;
    return query select false, false;
    return;
  end if;
  return query select true, quiz.broadcast('quiz-' || p_room::text, 'state', jsonb_build_object('d', p_signed, 's', p_signature));
end $$;

create or replace function quiz.host_room(p_room uuid, p_secret text) returns jsonb language plpgsql stable as $$
begin
  if not exists (select 1 from quiz.rooms where id = p_room and host_secret = p_secret) then
    raise exception 'quiz:not_host';
  end if;
  return (
    select jsonb_build_object(
      'snapshot', r.host_state,
      'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'is_kicked', p.is_kicked) order by p.joined_at)
                           from quiz.players p where p.room_id = r.id), '[]'::jsonb))
    from quiz.rooms r where r.id = p_room
  );
end $$;

create or replace function quiz.kick(p_room uuid, p_secret text, p_player uuid) returns void language plpgsql volatile as $$
begin
  if not exists (select 1 from quiz.rooms where id = p_room and host_secret = p_secret) then
    raise exception 'quiz:not_host';
  end if;
  update quiz.players set is_kicked = true where id = p_player and room_id = p_room;
end $$;

-- Entrée d'un joueur. Pas d'exception pour un PIN inconnu : la tentative doit rester comptée.
create or replace function quiz.join(p_pin text, p_nickname text, p_avatar text, p_player uuid, p_ip text)
returns table (room_id uuid, player_id uuid, nickname text, host_topic text, payload jsonb, broadcast boolean)
language plpgsql volatile as $$
declare
  v_room quiz.rooms;
  v_player quiz.players;
  v_nick text := regexp_replace(trim(coalesce(p_nickname, '')), '\\s+', ' ', 'g');
  v_key text;
  v_avatar text := quiz.allowed_avatar(p_avatar);
  v_topic text;
  v_payload jsonb;
begin
  if (select count(*) from quiz.join_attempts a where a.ip = coalesce(p_ip, '?') and a.at > now() - interval '1 minute') >= 60 then
    raise exception 'quiz:too_many_attempts';
  end if;
  insert into quiz.join_attempts (ip) values (coalesce(p_ip, '?'));

  select * into v_room from quiz.rooms r where r.pin = p_pin and r.status = 'active' and r.expires_at > now();
  if not found then return; end if;
  if v_room.phase = 'podium' then raise exception 'quiz:room_closed'; end if;
  if not quiz.nickname_ok(v_nick) then raise exception 'quiz:nickname_invalid'; end if;
  v_key := quiz.nickname_key(v_nick);

  if p_player is not null then
    select * into v_player from quiz.players p where p.id = p_player and p.room_id = v_room.id;
  end if;
  if v_player.id is not null then
    if v_player.is_kicked then raise exception 'quiz:kicked'; end if;
    if exists (select 1 from quiz.players p where p.room_id = v_room.id and p.nickname_key = v_key and p.id <> v_player.id and not p.is_kicked) then
      raise exception 'quiz:nickname_taken';
    end if;
    update quiz.players set nickname = v_nick, nickname_key = v_key, avatar = v_avatar where id = v_player.id returning * into v_player;
  else
    if (select count(*) from quiz.players p where p.room_id = v_room.id and not p.is_kicked) >= v_room.max_players then
      raise exception 'quiz:room_full';
    end if;
    begin
      insert into quiz.players (room_id, nickname, nickname_key, avatar) values (v_room.id, v_nick, v_key, v_avatar) returning * into v_player;
    exception when unique_violation then
      raise exception 'quiz:nickname_taken';
    end;
  end if;

  v_topic := 'quiz-host-' || v_room.id::text || '-' || v_room.host_secret;
  v_payload := jsonb_build_object('type', 'join', 'playerId', v_player.id, 'nickname', v_player.nickname, 'avatar', v_player.avatar, 'at', quiz.epoch_ms());
  return query select v_room.id, v_player.id, v_player.nickname, v_topic, v_payload, quiz.broadcast(v_topic, 'action', v_payload);
end $$;

create or replace function quiz.action(p_room uuid, p_player uuid, p_type text, p_data jsonb default '{}')
returns table (host_topic text, payload jsonb, broadcast boolean) language plpgsql volatile as $$
declare
  v_player quiz.players;
  v_room quiz.rooms;
  v_payload jsonb;
  v_choice int;
  v_text text;
  v_topic text;
begin
  select * into v_player from quiz.players p where p.id = p_player and p.room_id = p_room;
  if not found then raise exception 'quiz:not_member'; end if;
  if v_player.is_kicked then raise exception 'quiz:kicked'; end if;
  select * into v_room from quiz.rooms r where r.id = p_room and r.status = 'active';
  if not found then raise exception 'quiz:room_closed'; end if;
  if v_player.last_action_at is not null and v_player.last_action_at > clock_timestamp() - interval '150 milliseconds' then
    raise exception 'quiz:too_fast';
  end if;
  v_payload := jsonb_build_object('type', p_type, 'playerId', v_player.id, 'at', quiz.epoch_ms());
  if p_type = 'answer' then
    v_choice := (p_data ->> 'choice')::int;
    if v_choice is null or v_choice < 0 or v_choice > 9 then raise exception 'quiz:bad_action'; end if;
    v_payload := v_payload || jsonb_build_object('choice', v_choice);
  elsif p_type = 'guess' then
    v_text := left(trim(coalesce(p_data ->> 'text', '')), 60);
    if v_text = '' then raise exception 'quiz:bad_action'; end if;
    v_payload := v_payload || jsonb_build_object('text', v_text);
  elsif p_type <> 'buzz' then
    raise exception 'quiz:bad_action';
  end if;
  update quiz.players set last_action_at = clock_timestamp() where id = v_player.id;
  v_topic := 'quiz-host-' || p_room::text || '-' || v_room.host_secret;
  return query select v_topic, v_payload, quiz.broadcast(v_topic, 'action', v_payload);
end $$;

-- Commande de la télécommande, relayée à l'écran de la salle (secret de la partie exigé).
create or replace function quiz.command(p_room uuid, p_secret text, p_command jsonb)
returns table (host_topic text, payload jsonb, broadcast boolean) language plpgsql volatile as $$
declare
  v_topic text;
  v_payload jsonb := jsonb_build_object('command', p_command);
begin
  if not exists (select 1 from quiz.rooms where id = p_room and host_secret = p_secret and status = 'active') then
    raise exception 'quiz:not_host';
  end if;
  v_topic := 'quiz-host-' || p_room::text || '-' || p_secret;
  return query select v_topic, v_payload, quiz.broadcast(v_topic, 'command', v_payload);
end $$;

create or replace function quiz.room_state(p_room uuid) returns table (signed_state text, signature text) language sql stable as $$
  select r.signed_state, r.signature from quiz.rooms r where r.id = p_room;
$$;
`;
