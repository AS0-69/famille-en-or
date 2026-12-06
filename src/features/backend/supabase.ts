/**
 * Production : Supabase (Postgres + Realtime + Auth).
 * - Les joueurs ont une session anonyme ; leurs actions passent par des fonctions SQL
 *   qui vérifient l'identité et ajoutent l'horodatage du serveur avant de prévenir l'hôte.
 * - L'hôte (compte animateur validé) applique les règles et publie l'état public,
 *   que la base diffuse à tout le salon sur un canal privé.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { CatalogEntry, ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import type { GameState, PublicState } from '@/features/game/types';
import { initialState } from './bootstrap';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Backend, CreateRoomInput, HostSession, JoinResult, PlayerSession, ReceivedAction } from './types';

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

/** Décalage entre l'horloge locale et celle du serveur, mesuré une fois par page. */
let clockOffset: number | null = null;
async function syncClock(): Promise<number> {
  if (clockOffset !== null) return clockOffset;
  const samples: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const { data, error } = await sb().rpc('server_time');
    const t1 = Date.now();
    if (error || typeof data !== 'number') continue;
    samples.push(data - (t0 + t1) / 2);
  }
  samples.sort((a, b) => a - b);
  clockOffset = samples.length ? samples[Math.floor(samples.length / 2)] : 0;
  return clockOffset;
}
const serverNow = () => Date.now() + (clockOffset ?? 0);

async function ensureAnonymous(): Promise<string> {
  const { data } = await sb().auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await sb().auth.signInAnonymously();
  if (error || !signed.user) throw new Error('Connexion impossible. Vérifie ta connexion internet.');
  return signed.user.id;
}

async function privateChannel(topic: string): Promise<RealtimeChannel> {
  await sb().realtime.setAuth();
  return sb().channel(topic, { config: { private: true } });
}

/** Messages d'erreur SQL (préfixés « quiz: ») traduits pour l'utilisateur. */
function friendly(error: { message?: string } | null, fallback: string): string {
  const m = error?.message ?? '';
  const known: Record<string, string> = {
    'quiz:room_not_found': 'Aucune partie trouvée avec ce code.',
    'quiz:room_closed': 'Cette partie est terminée.',
    'quiz:room_full': 'La partie est complète.',
    'quiz:kicked': 'Tu as été retiré de cette partie par l’animateur.',
    'quiz:nickname_taken': 'Ce pseudo est déjà pris dans cette partie.',
    'quiz:nickname_invalid': 'Ce pseudo n’est pas autorisé. Choisis-en un autre.',
    'quiz:too_many_attempts': 'Trop de tentatives. Patiente une minute.',
    'quiz:not_host': 'Ce compte n’est pas encore autorisé à animer. Demande à un administrateur.',
  };
  const key = Object.keys(known).find(k => m.includes(k));
  return key ? known[key] : fallback;
}

const playerKey = (pin: string) => `cimg-quiz:sb-player:${pin}`;

class SupabaseHostSession implements HostSession {
  private listeners = new Set<(a: ReceivedAction) => void>();

  constructor(readonly roomId: string, readonly pin: string, private channel: RealtimeChannel) {
    channel.on('broadcast', { event: 'action' }, ({ payload }) => {
      const a = payload as ReceivedAction;
      this.listeners.forEach(l => l(a));
    });
  }

  now() {
    return serverNow();
  }
  onAction(cb: (a: ReceivedAction) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  setJoinValidator() {
    /* la base valide déjà les entrées (fonction join_room) */
  }
  async publish(pub: PublicState, snapshot?: GameState) {
    const { error } = await sb().rpc('host_publish', { p_room: this.roomId, p_public: pub, p_snapshot: snapshot ?? null });
    if (error) console.error('host_publish', error.message);
  }
  async kick(playerId: string) {
    await sb().rpc('host_kick', { p_room: this.roomId, p_player: playerId });
  }
  close() {
    this.listeners.clear();
    void sb().removeChannel(this.channel);
  }
}

class SupabasePlayerSession implements PlayerSession {
  private listeners = new Set<(s: PublicState) => void>();
  private seq = -1;
  private latest: PublicState | null = null;

  constructor(readonly roomId: string, readonly pin: string, readonly playerId: string, readonly nickname: string, readonly avatar: string, private channel: RealtimeChannel) {
    channel.on('broadcast', { event: 'state' }, ({ payload }) => this.accept(payload as PublicState));
  }

  accept(state: PublicState | null) {
    if (!state || state.seq <= this.seq) return;
    this.seq = state.seq;
    this.latest = state;
    this.listeners.forEach(l => l(state));
  }

  /** Relit l'état complet (au démarrage, ou après une coupure). */
  async refresh() {
    const { data } = await sb().rpc('get_room_state', { p_room: this.roomId });
    this.accept(data as PublicState | null);
  }

  now() {
    return serverNow();
  }
  onState(cb: (s: PublicState) => void) {
    this.listeners.add(cb);
    if (this.latest) cb(this.latest);
    return () => this.listeners.delete(cb);
  }
  private async act(type: string, data: Record<string, unknown>) {
    const { error } = await sb().rpc('player_action', { p_room: this.roomId, p_type: type, p_data: data });
    if (error) throw new Error(friendly(error, 'Action non envoyée, réessaie.'));
  }
  answer(choice: number) {
    return this.act('answer', { choice });
  }
  buzz() {
    return this.act('buzz', {});
  }
  guess(text: string) {
    return this.act('guess', { text });
  }
  close() {
    this.listeners.clear();
    void sb().removeChannel(this.channel);
  }
}

async function connectPlayer(pin: string, nickname: string, avatar: string): Promise<JoinResult> {
  await ensureAnonymous();
  await syncClock();
  const { data, error } = await sb().rpc('join_room', { p_pin: pin, p_nickname: nickname, p_avatar: avatar });
  const row = Array.isArray(data) ? data[0] : data;
  if (error) return { ok: false, reason: friendly(error, 'Impossible de rejoindre la partie.') };
  if (!row) return { ok: false, reason: 'Aucune partie trouvée avec ce code.' };
  const channel = await privateChannel(`room:${row.room_id}`);
  const session = new SupabasePlayerSession(row.room_id, pin, row.player_id, row.nickname, avatar, channel);
  await new Promise<void>(resolve => {
    channel.subscribe(status => {
      if (status === 'SUBSCRIBED') void session.refresh();
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve();
    });
  });
  // Après une mise en veille du téléphone, on relit l'état.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void session.refresh();
    });
  }
  localStorage.setItem(playerKey(pin), JSON.stringify({ nickname: row.nickname, avatar }));
  return { ok: true, session };
}

export function createSupabaseBackend(): Backend {
  return {
    kind: 'supabase',
    async getHostIdentity() {
      const { data } = await sb().auth.getUser();
      const user = data.user;
      if (!user || user.is_anonymous) return { signedIn: false, canHost: false };
      const { data: canHost } = await sb().rpc('can_host');
      return { signedIn: true, email: user.email ?? undefined, canHost: Boolean(canHost) };
    },
    async signIn(email, password) {
      const { error } = await sb().auth.signInWithPassword({ email, password });
      return error ? { ok: false, reason: 'E-mail ou mot de passe incorrect.' } : { ok: true };
    },
    async signOut() {
      await sb().auth.signOut();
    },
    async getCatalog(): Promise<CatalogEntry[]> {
      const { data, error } = await sb().rpc('list_catalog');
      if (error) throw new Error('Catalogue indisponible.');
      return data as CatalogEntry[];
    },
    async createRoom({ selection, settings }: CreateRoomInput) {
      await syncClock();
      const content = selection.mode === 'classic' ? [selection.quizId] : selection.categories;
      const { data: loaded, error: loadError } = await sb().rpc('host_load_questions', { p_mode: selection.mode, p_content: content });
      if (loadError) throw new Error(friendly(loadError, 'Impossible de charger les questions.'));
      let questions = (loaded?.questions ?? []) as Array<ClassicQuestion | SurveyQuestion>;
      const { shuffle } = await import('@/features/content/catalog');
      if (selection.mode === 'classic') {
        if (selection.shuffle) questions = shuffle(questions);
        if (selection.count) questions = questions.slice(0, selection.count);
      } else {
        questions = shuffle(questions).slice(0, selection.rounds);
      }
      if (!questions.length) throw new Error('Aucune question jouable dans cette sélection.');
      const { data, error } = await sb().rpc('create_room', { p_mode: selection.mode, p_title: loaded.title, p_settings: settings });
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) throw new Error(friendly(error, 'Impossible de créer la partie.'));
      const state = initialState({ roomId: row.room_id, pin: row.pin, title: loaded.title, selection, questions: questions as ClassicQuestion[] | SurveyQuestion[], settings, now: serverNow() });
      const { toPublic } = await import('@/features/game/engine');
      await sb().rpc('host_publish', { p_room: row.room_id, p_public: toPublic(state), p_snapshot: state });
      return { roomId: row.room_id, pin: row.pin };
    },
    async readSnapshot(roomId: string) {
      const { data, error } = await sb().rpc('host_get_room', { p_room: roomId });
      if (error || !data?.snapshot) throw new Error(friendly(error, 'Partie introuvable.'));
      return data.snapshot as GameState;
    },
    async openHost(roomId: string) {
      await syncClock();
      const { data, error } = await sb().rpc('host_get_room', { p_room: roomId });
      if (error || !data?.snapshot) throw new Error(friendly(error, 'Partie introuvable.'));
      const snapshot = data.snapshot as GameState;
      const channel = await privateChannel(`room:${roomId}:host`);
      const session = new SupabaseHostSession(roomId, snapshot.pin, channel);
      await new Promise<void>(resolve => channel.subscribe(status => (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && resolve()));
      // Joueurs arrivés pendant que l'écran hôte était fermé : on les réintègre.
      const players = (data.players ?? []) as Array<{ id: string; nickname: string; avatar: string; is_kicked: boolean }>;
      const pendingJoins: ReceivedAction[] = players
        .filter(p => !p.is_kicked && !snapshot.players[p.id])
        .map(p => ({ type: 'join', playerId: p.id, nickname: p.nickname, avatar: p.avatar, at: serverNow() }));
      return { session, snapshot, pendingJoins };
    },
    async join(pin, nickname, avatar) {
      return connectPlayer(pin, nickname, avatar);
    },
    async resume(pin) {
      const raw = localStorage.getItem(playerKey(pin));
      if (!raw) return null;
      const { data } = await sb().auth.getSession();
      if (!data.session) return null;
      const saved = JSON.parse(raw) as { nickname: string; avatar: string };
      const result = await connectPlayer(pin, saved.nickname, saved.avatar);
      return result.ok ? result.session : null;
    },
  };
}
