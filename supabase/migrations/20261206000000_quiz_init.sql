-- Quiz CIMG : schéma initial.
-- Principe : les tables ne sont jamais lues ni écrites directement par les clients (RLS activée,
-- aucune politique). Tout passe par les fonctions ci-dessous, qui vérifient l'identité,
-- horodatent côté serveur et préviennent les écrans par Realtime (canaux privés).

/* ------------------------------------------------------------------ */
/* Profils et rôles                                                    */
/* ------------------------------------------------------------------ */

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  role text not null default 'pending' check (role in ('pending', 'host', 'reviewer', 'admin')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "chacun lit son profil" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- Un profil « en attente » est créé pour chaque compte non anonyme ; un admin le passe en « host ».
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.is_anonymous, false) = false then
    insert into public.profiles (id, display_name)
    values (new.id, split_part(coalesce(new.email, ''), '@', 1))
    on conflict (id) do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create function public.can_host() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('host', 'admin'));
$$;

/* ------------------------------------------------------------------ */
/* Contenu (copie du dossier content, chargée par supabase/seed.sql)  */
/* ------------------------------------------------------------------ */

create table public.content_collections (
  id text primary key,
  mode text not null check (mode in ('classic', 'family-feud')),
  title text not null,
  description text not null default '',
  emoji text not null default '',
  religious boolean not null default false,
  position int not null default 0
);

create table public.content_questions (
  id text primary key,
  collection_id text not null references public.content_collections (id) on delete cascade,
  position int not null,
  religious boolean not null,
  review_status text not null check (review_status in ('approved', 'pending', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  data jsonb not null,
  -- Règle CIMG : une question religieuse n'est validée qu'avec le nom de son relecteur.
  constraint religious_needs_reviewer check (not (religious and review_status = 'approved' and coalesce(reviewed_by, '') = ''))
);
create index content_questions_collection on public.content_questions (collection_id, position);

alter table public.content_collections enable row level security;
alter table public.content_questions enable row level security;

/* ------------------------------------------------------------------ */
/* Parties                                                             */
/* ------------------------------------------------------------------ */

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  host_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('classic', 'family-feud')),
  title text not null,
  settings jsonb not null default '{}',
  status text not null default 'active' check (status in ('active', 'ended')),
  phase text not null default 'lobby',
  seq bigint not null default -1,
  public_state jsonb,
  host_state jsonb,
  max_players int not null default 150 check (max_players between 1 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 hours'
);
create unique index rooms_active_pin on public.rooms (pin) where status = 'active';

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null,
  nickname_key text not null,
  avatar text not null,
  is_kicked boolean not null default false,
  last_action_at timestamptz,
  joined_at timestamptz not null default now(),
  unique (room_id, user_id)
);
create unique index players_unique_nickname on public.players (room_id, nickname_key) where not is_kicked;

create table public.join_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index join_attempts_user on public.join_attempts (user_id, at);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.join_attempts enable row level security;

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

create function public.epoch_ms() returns bigint
language sql volatile set search_path = '' as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

create function public.server_time() returns bigint
language sql volatile set search_path = '' as $$
  select public.epoch_ms();
$$;

-- Même normalisation que normalizeText() côté TypeScript (src/features/game/matching.ts).
create function public.nickname_key(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  words text[];
  stop text[] := array['le','la','les','l','un','une','des','du','de','d','au','aux','en'];
begin
  p := translate(lower(coalesce(p, '')), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaaceeeeiiiinooooouuuuyyoa');
  p := regexp_replace(p, '[’''`´]', ' ', 'g');
  p := regexp_replace(p, '[^a-z0-9[:space:]-]', ' ', 'g');
  p := replace(p, '-', ' ');
  words := array_remove(regexp_split_to_array(trim(p), '\s+'), '');
  while coalesce(array_length(words, 1), 0) > 1 and words[1] = any (stop) loop
    words := words[2:];
  end loop;
  return coalesce(array_to_string(words, ''), '');
end $$;

-- Même règle que checkNickname() côté TypeScript (src/features/game/nickname.ts).
create function public.nickname_ok(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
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
    w := public.nickname_key(w);
    continue when w = '';
    foreach b in array blocked loop
      if w = b or (char_length(b) >= 5 and left(w, char_length(b)) = b) then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

create function public.allowed_avatar(p text) returns text
language sql immutable set search_path = '' as $$
  select case when p = any (array['🌙','⭐','🌴','🐪','🌹','🍯','🌿','🍇','🫒','🌻','🐎','🦅','🐢','🦋','🌊','⛰️']) then p else '🌙' end;
$$;

-- Accès aux canaux Realtime privés : « room:<id> » (membres) et « room:<id>:host » (animateur).
create function public.can_access_topic(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_room uuid;
begin
  if p_topic ~ '^room:[0-9a-f-]{36}:host$' then
    v_room := substr(p_topic, 6, 36)::uuid;
    return exists (select 1 from public.rooms r where r.id = v_room and r.host_id = auth.uid());
  elsif p_topic ~ '^room:[0-9a-f-]{36}$' then
    v_room := substr(p_topic, 6, 36)::uuid;
    return exists (select 1 from public.rooms r where r.id = v_room and r.host_id = auth.uid())
        or exists (select 1 from public.players p where p.room_id = v_room and p.user_id = auth.uid() and not p.is_kicked);
  end if;
  return false;
end $$;

create policy "membres du salon : recevoir" on realtime.messages for select to authenticated
using (public.can_access_topic((select realtime.topic())) and realtime.messages.extension in ('broadcast', 'presence'));

create policy "membres du salon : présence" on realtime.messages for insert to authenticated
with check (public.can_access_topic((select realtime.topic())) and realtime.messages.extension = 'presence');

/* ------------------------------------------------------------------ */
/* Catalogue et contenu (animateurs)                                   */
/* ------------------------------------------------------------------ */

create function public.list_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'mode', c.mode, 'title', c.title, 'description', c.description, 'emoji', c.emoji, 'religious', c.religious,
    'playable', (select count(*) from public.content_questions q where q.collection_id = c.id and q.review_status = 'approved'),
    'pending', (select count(*) from public.content_questions q where q.collection_id = c.id and q.review_status = 'pending')
  ) order by c.mode, c.position), '[]'::jsonb)
  from public.content_collections c;
$$;

-- Les réponses ne sortent de la base que pour un animateur validé.
create function public.host_load_questions(p_mode text, p_content text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_title text;
  v_questions jsonb;
begin
  if not public.can_host() then raise exception 'quiz:not_host'; end if;
  select case when count(*) = 1 then min(c.title) else 'Une famille en or' end into v_title
  from public.content_collections c where c.mode = p_mode and c.id = any (p_content);
  select coalesce(jsonb_agg(
           q.data || jsonb_build_object('review', coalesce(q.data -> 'review', '{}'::jsonb)
             || jsonb_build_object('status', q.review_status, 'reviewedBy', q.reviewed_by))
           order by c.position, q.position), '[]'::jsonb)
    into v_questions
  from public.content_questions q
  join public.content_collections c on c.id = q.collection_id
  where c.mode = p_mode and c.id = any (p_content) and q.review_status = 'approved';
  return jsonb_build_object('title', coalesce(v_title, 'Quiz'), 'questions', v_questions);
end $$;

/* ------------------------------------------------------------------ */
/* Parties : animateur                                                 */
/* ------------------------------------------------------------------ */

create function public.create_room(p_mode text, p_title text, p_settings jsonb default '{}')
returns table (room_id uuid, pin text)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pin text;
  v_id uuid;
  v_max int := least(greatest(coalesce((p_settings ->> 'maxPlayers')::int, 150), 1), 500);
begin
  if not public.can_host() then raise exception 'quiz:not_host'; end if;
  -- Ménage : salons expirés libérés, données de plus de 24 h supprimées.
  update public.rooms set status = 'ended' where status = 'active' and expires_at < now();
  delete from public.rooms where created_at < now() - interval '24 hours';
  delete from public.join_attempts where at < now() - interval '1 hour';
  for i in 1..30 loop
    v_pin := (100000 + floor(random() * 900000))::int::text;
    begin
      insert into public.rooms (pin, host_id, mode, title, settings, max_players)
      values (v_pin, auth.uid(), p_mode, left(coalesce(p_title, 'Quiz'), 80), coalesce(p_settings, '{}'), v_max)
      returning id into v_id;
      return query select v_id, v_pin;
      return;
    exception when unique_violation then
      -- PIN déjà utilisé par un salon actif : on en tire un autre.
    end;
  end loop;
  raise exception 'quiz:no_pin_available';
end $$;

create function public.host_publish(p_room uuid, p_public jsonb, p_snapshot jsonb default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_seq bigint := coalesce((p_public ->> 'seq')::bigint, 0);
begin
  if pg_column_size(p_public) > 262144 then raise exception 'quiz:payload_too_large'; end if;
  update public.rooms
     set public_state = p_public,
         seq = v_seq,
         phase = coalesce(p_public ->> 'phase', phase),
         host_state = coalesce(p_snapshot, host_state)
   where id = p_room and host_id = auth.uid() and status = 'active' and v_seq >= seq;
  if not found then
    if not exists (select 1 from public.rooms where id = p_room and host_id = auth.uid()) then
      raise exception 'quiz:not_host';
    end if;
    return; -- état plus ancien que le dernier publié : ignoré
  end if;
  perform realtime.send(p_public, 'state', 'room:' || p_room::text, true);
end $$;

create function public.host_get_room(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rooms where id = p_room and host_id = auth.uid()) then
    raise exception 'quiz:not_host';
  end if;
  return (
    select jsonb_build_object(
      'snapshot', r.host_state,
      'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'is_kicked', p.is_kicked) order by p.joined_at)
                           from public.players p where p.room_id = r.id), '[]'::jsonb))
    from public.rooms r where r.id = p_room
  );
end $$;

create function public.host_kick(p_room uuid, p_player uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rooms where id = p_room and host_id = auth.uid()) then
    raise exception 'quiz:not_host';
  end if;
  update public.players set is_kicked = true where id = p_player and room_id = p_room;
end $$;

/* ------------------------------------------------------------------ */
/* Parties : joueurs                                                   */
/* ------------------------------------------------------------------ */

create function public.join_room(p_pin text, p_nickname text, p_avatar text)
returns table (room_id uuid, player_id uuid, nickname text)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_player public.players;
  v_nick text := regexp_replace(trim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  v_key text;
  v_avatar text := public.allowed_avatar(p_avatar);
begin
  if v_uid is null then raise exception 'quiz:auth_required'; end if;
  if (select count(*) from public.join_attempts a where a.user_id = v_uid and a.at > now() - interval '1 minute') >= 20 then
    raise exception 'quiz:too_many_attempts';
  end if;
  insert into public.join_attempts (user_id) values (v_uid);

  select * into v_room from public.rooms r
   where r.pin = p_pin and r.status = 'active' and r.expires_at > now();
  -- Pas d'exception ici : la tentative doit rester enregistrée (limite anti-balayage des PIN).
  if not found then return; end if;
  if v_room.phase = 'podium' then raise exception 'quiz:room_closed'; end if;

  if not public.nickname_ok(v_nick) then raise exception 'quiz:nickname_invalid'; end if;
  v_key := public.nickname_key(v_nick);

  select * into v_player from public.players p where p.room_id = v_room.id and p.user_id = v_uid;
  if found then
    if v_player.is_kicked then raise exception 'quiz:kicked'; end if;
    if exists (select 1 from public.players p where p.room_id = v_room.id and p.nickname_key = v_key and p.id <> v_player.id and not p.is_kicked) then
      raise exception 'quiz:nickname_taken';
    end if;
    update public.players set nickname = v_nick, nickname_key = v_key, avatar = v_avatar where id = v_player.id returning * into v_player;
  else
    if (select count(*) from public.players p where p.room_id = v_room.id and not p.is_kicked) >= v_room.max_players then
      raise exception 'quiz:room_full';
    end if;
    begin
      insert into public.players (room_id, user_id, nickname, nickname_key, avatar)
      values (v_room.id, v_uid, v_nick, v_key, v_avatar)
      returning * into v_player;
    exception when unique_violation then
      raise exception 'quiz:nickname_taken';
    end;
  end if;

  perform realtime.send(
    jsonb_build_object('type', 'join', 'playerId', v_player.id, 'nickname', v_player.nickname, 'avatar', v_player.avatar, 'at', public.epoch_ms()),
    'action', 'room:' || v_room.id::text || ':host', true);
  return query select v_room.id, v_player.id, v_player.nickname;
end $$;

create function public.get_room_state(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_access_topic('room:' || p_room::text) then raise exception 'quiz:not_member'; end if;
  return (select public_state from public.rooms where id = p_room);
end $$;

create function public.player_action(p_room uuid, p_type text, p_data jsonb default '{}') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_player public.players;
  v_payload jsonb;
  v_choice int;
  v_text text;
begin
  select * into v_player from public.players p where p.room_id = p_room and p.user_id = auth.uid();
  if not found then raise exception 'quiz:not_member'; end if;
  if v_player.is_kicked then raise exception 'quiz:kicked'; end if;
  if not exists (select 1 from public.rooms r where r.id = p_room and r.status = 'active') then raise exception 'quiz:room_closed'; end if;
  if v_player.last_action_at is not null and v_player.last_action_at > clock_timestamp() - interval '200 milliseconds' then
    raise exception 'quiz:too_fast';
  end if;

  v_payload := jsonb_build_object('type', p_type, 'playerId', v_player.id, 'at', public.epoch_ms());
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

  update public.players set last_action_at = clock_timestamp() where id = v_player.id;
  perform realtime.send(v_payload, 'action', 'room:' || p_room::text || ':host', true);
end $$;

/* ------------------------------------------------------------------ */
/* Droits d'exécution : utilisateurs connectés (y compris anonymes)    */
/* ------------------------------------------------------------------ */

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.server_time(), public.can_host(), public.list_catalog(), public.host_load_questions(text, text[]),
  public.create_room(text, text, jsonb), public.host_publish(uuid, jsonb, jsonb), public.host_get_room(uuid),
  public.host_kick(uuid, uuid), public.join_room(text, text, text), public.get_room_state(uuid),
  public.player_action(uuid, text, jsonb), public.can_access_topic(text)
to authenticated;
