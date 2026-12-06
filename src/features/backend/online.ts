/**
 * Mode en ligne : le serveur Next.js (routes /api) parle à Postgres ; Supabase Realtime
 * ne sert qu'à diffuser. Les téléphones vérifient la signature de chaque état reçu,
 * ce qui empêche quiconque d'injecter un faux état sur le canal public.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { CatalogEntry } from '@/features/content/types';
import type { GameState, HostCommand, PublicState } from '@/features/game/types';
import { buildContent, initialState, readJson, writeJson } from './bootstrap';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Backend, CreateRoomInput, HostSession, JoinResult, PlayerSession, ReceivedAction, RemoteSession } from './types';

let client: SupabaseClient | null = null;
function realtime(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? 'Le serveur ne répond pas. Vérifie la connexion.');
  return data as T;
}

/* ------------------------------- Horloge serveur ------------------------------- */

let clockOffset: number | null = null;
async function syncClock(): Promise<void> {
  if (clockOffset !== null) return;
  const samples: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const data = await api<{ now: number }>('/api/time').catch(() => null);
    const t1 = Date.now();
    if (data) samples.push(data.now - (t0 + t1) / 2);
  }
  samples.sort((a, b) => a - b);
  clockOffset = samples.length ? samples[Math.floor(samples.length / 2)] : 0;
}
const serverNow = () => Date.now() + (clockOffset ?? 0);

/* ------------------------------- Signatures ------------------------------- */

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function importKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
}

async function verified(key: CryptoKey, msg: { d?: unknown; s?: unknown } | null): Promise<PublicState | null> {
  if (!msg || typeof msg.d !== 'string' || typeof msg.s !== 'string') return null;
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, base64ToBytes(msg.s), new TextEncoder().encode(msg.d)).catch(() => false);
  return ok ? (JSON.parse(msg.d) as PublicState) : null;
}

/* ------------------------------- Stockage local ------------------------------- */

const HOST_TOKEN_KEY = 'cimg-quiz:host-token';
const hostSecretKey = (roomId: string) => `cimg-quiz:host:${roomId}`;
const playerKey = (pin: string) => `cimg-quiz:player:${pin}`;
type SavedPlayer = { roomId: string; playerId: string; token: string; nickname: string; avatar: string };

function hostToken(): string | null {
  return typeof localStorage === 'undefined' ? null : localStorage.getItem(HOST_TOKEN_KEY);
}

function waitSubscribed(channel: RealtimeChannel): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 6000);
    channel.subscribe(status => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

/* --------------------------------- Animateur --------------------------------- */

class OnlineHostSession implements HostSession {
  private listeners = new Set<(a: ReceivedAction) => void>();
  private commands = new Set<(c: HostCommand) => void>();

  constructor(readonly roomId: string, readonly pin: string, private secret: string, private channel: RealtimeChannel) {
    channel.on('broadcast', { event: 'action' }, ({ payload }) => {
      const a = payload as ReceivedAction;
      this.listeners.forEach(l => l(a));
    });
    // Commandes de la télécommande : le canal n'est connu que par qui détient le secret de la partie.
    channel.on('broadcast', { event: 'command' }, ({ payload }) => {
      const c = (payload as { command?: HostCommand })?.command;
      if (c) this.commands.forEach(l => l(c));
    });
  }

  onCommand(cb: (c: HostCommand) => void) {
    this.commands.add(cb);
    return () => this.commands.delete(cb);
  }

  now() {
    return serverNow();
  }
  onAction(cb: (a: ReceivedAction) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  setJoinValidator() {
    /* la base valide déjà les entrées */
  }
  async publish(pub: PublicState, snapshot?: GameState) {
    await api(`/api/rooms/${this.roomId}/publish`, { secret: this.secret, state: pub, snapshot }).catch(e => console.error('Publication :', (e as Error).message));
  }
  async kick(playerId: string) {
    await api(`/api/rooms/${this.roomId}/kick`, { secret: this.secret, playerId }).catch(() => {});
  }
  close() {
    this.listeners.clear();
    this.commands.clear();
    void realtime().removeChannel(this.channel);
  }
}

/* -------------------------------- Télécommande -------------------------------- */

class OnlineRemoteSession implements RemoteSession {
  private listeners = new Set<(s: PublicState) => void>();
  private seq = -1;
  private latest: PublicState | null = null;

  constructor(readonly snapshot: GameState, private roomId: string, private secret: string, private key: CryptoKey, private channel: RealtimeChannel) {
    channel.on('broadcast', { event: 'state' }, ({ payload }) => void verified(this.key, payload).then(st => this.accept(st)));
  }

  private accept(state: PublicState | null) {
    if (!state || state.roomId !== this.roomId || state.seq <= this.seq) return;
    this.seq = state.seq;
    this.latest = state;
    this.listeners.forEach(l => l(state));
  }

  async refresh() {
    const msg = await api<{ d: string; s: string } | null>(`/api/rooms/${this.roomId}/state`).catch(() => null);
    this.accept(await verified(this.key, msg));
  }

  onState(cb: (s: PublicState) => void) {
    this.listeners.add(cb);
    if (this.latest) cb(this.latest);
    return () => this.listeners.delete(cb);
  }

  async send(command: HostCommand) {
    await api(`/api/rooms/${this.roomId}/command`, { secret: this.secret, command });
  }

  close() {
    this.listeners.clear();
    void realtime().removeChannel(this.channel);
  }
}

/* ---------------------------------- Joueur ---------------------------------- */

class OnlinePlayerSession implements PlayerSession {
  private listeners = new Set<(s: PublicState) => void>();
  private seq = -1;
  private latest: PublicState | null = null;
  private onVisible = () => document.visibilityState === 'visible' && void this.refresh();

  constructor(private saved: SavedPlayer, readonly pin: string, private key: CryptoKey, private channel: RealtimeChannel) {
    channel.on('broadcast', { event: 'state' }, ({ payload }) => void verified(this.key, payload).then(s => this.accept(s)));
    document.addEventListener('visibilitychange', this.onVisible);
  }

  get roomId() {
    return this.saved.roomId;
  }
  get playerId() {
    return this.saved.playerId;
  }
  get nickname() {
    return this.saved.nickname;
  }
  get avatar() {
    return this.saved.avatar;
  }

  private accept(state: PublicState | null) {
    if (!state || state.roomId !== this.roomId || state.seq <= this.seq) return;
    this.seq = state.seq;
    this.latest = state;
    this.listeners.forEach(l => l(state));
  }

  async refresh() {
    const msg = await api<{ d: string; s: string } | null>(`/api/rooms/${this.roomId}/state`).catch(() => null);
    this.accept(await verified(this.key, msg));
  }

  now() {
    return serverNow();
  }
  onState(cb: (s: PublicState) => void) {
    this.listeners.add(cb);
    if (this.latest) cb(this.latest);
    return () => this.listeners.delete(cb);
  }
  private act(type: string, data: Record<string, unknown>) {
    return api(`/api/rooms/${this.roomId}/action`, { playerId: this.playerId, token: this.saved.token, type, data }).then(() => undefined);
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
    document.removeEventListener('visibilitychange', this.onVisible);
    void realtime().removeChannel(this.channel);
  }
}

async function connectPlayer(pin: string, nickname: string, avatar: string, previous: SavedPlayer | null): Promise<JoinResult> {
  await syncClock();
  let data: { roomId: string; playerId: string; nickname: string; token: string; publicKey: JsonWebKey };
  try {
    data = await api('/api/join', { pin, nickname, avatar, resume: previous ? { roomId: previous.roomId, playerId: previous.playerId, token: previous.token } : undefined });
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
  const saved: SavedPlayer = { roomId: data.roomId, playerId: data.playerId, token: data.token, nickname: data.nickname, avatar };
  writeJson(localStorage, playerKey(pin), saved);
  const key = await importKey(data.publicKey);
  const channel = realtime().channel(`quiz-${data.roomId}`);
  const session = new OnlinePlayerSession(saved, pin, key, channel);
  await waitSubscribed(channel);
  await session.refresh();
  return { ok: true, session };
}

/* --------------------------------- Backend --------------------------------- */

export function createOnlineBackend(): Backend {
  return {
    kind: 'online',
    async getHostAccess() {
      const config = await api<{ online: boolean; hostCodeRequired: boolean }>('/api/config').catch(() => ({ online: false, hostCodeRequired: false }));
      if (!config.hostCodeRequired) return { serverReady: config.online, codeRequired: false, allowed: true };
      const token = hostToken();
      const check = token ? await api<{ ok: boolean }>('/api/host/login', { token }).catch(() => ({ ok: false })) : { ok: false };
      return { serverReady: config.online, codeRequired: true, allowed: check.ok };
    },
    async unlockHost(code) {
      try {
        const { token } = await api<{ token: string }>('/api/host/login', { code });
        localStorage.setItem(HOST_TOKEN_KEY, token);
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: (e as Error).message };
      }
    },
    async getCatalog(): Promise<CatalogEntry[]> {
      return api('/api/catalog');
    },
    async createRoom(input: CreateRoomInput) {
      const { selection, settings } = input;
      await syncClock();
      const { title, questions, variants } = await buildContent(input, hostToken());
      const room = await api<{ roomId: string; pin: string; hostSecret: string }>('/api/rooms', { hostToken: hostToken() ?? undefined, mode: selection.mode, title, maxPlayers: settings.maxPlayers ?? 150 });
      localStorage.setItem(hostSecretKey(room.roomId), room.hostSecret);
      const state = initialState({ roomId: room.roomId, pin: room.pin, title, selection, questions, variants, settings, now: serverNow() });
      const { toPublic } = await import('@/features/game/engine');
      await api(`/api/rooms/${room.roomId}/publish`, { secret: room.hostSecret, state: toPublic(state), snapshot: state });
      return { roomId: room.roomId, pin: room.pin };
    },
    remoteUrl(roomId: string) {
      const secret = localStorage.getItem(hostSecretKey(roomId)) ?? '';
      return `/animer/salon/${roomId}/telecommande#k=${secret}`;
    },
    async openRemote(roomId: string, secret?: string) {
      const key = secret || localStorage.getItem(hostSecretKey(roomId));
      if (!key) throw new Error('Ouvre la télécommande en scannant le QR code affiché sur l’écran de la salle.');
      const data = await api<{ snapshot: GameState | null }>(`/api/rooms/${roomId}/host`, { secret: key });
      if (!data.snapshot) throw new Error('Partie introuvable.');
      const publicKey = await importKey(await api<JsonWebKey>('/api/key'));
      const channel = realtime().channel(`quiz-${roomId}`);
      const session = new OnlineRemoteSession(data.snapshot, roomId, key, publicKey, channel);
      await waitSubscribed(channel);
      await session.refresh();
      return session;
    },
    async openHost(roomId: string) {
      await syncClock();
      const secret = localStorage.getItem(hostSecretKey(roomId));
      if (!secret) throw new Error('Cette partie a été créée sur un autre appareil.');
      const data = await api<{ snapshot: GameState | null; players: Array<{ id: string; nickname: string; avatar: string; is_kicked: boolean }> }>(`/api/rooms/${roomId}/host`, { secret });
      if (!data.snapshot) throw new Error('Partie introuvable.');
      const snapshot = data.snapshot;
      const channel = realtime().channel(`quiz-host-${roomId}-${secret}`);
      const session = new OnlineHostSession(roomId, snapshot.pin, secret, channel);
      await waitSubscribed(channel);
      // Joueurs arrivés pendant que l'écran était fermé : on les réintègre.
      const pendingJoins: ReceivedAction[] = data.players
        .filter(p => !p.is_kicked && !snapshot.players[p.id])
        .map(p => ({ type: 'join', playerId: p.id, nickname: p.nickname, avatar: p.avatar, at: serverNow() }));
      return { session, snapshot, pendingJoins };
    },
    async join(pin, nickname, avatar) {
      return connectPlayer(pin, nickname, avatar, readJson<SavedPlayer>(localStorage, playerKey(pin)));
    },
    async resume(pin) {
      const saved = readJson<SavedPlayer>(localStorage, playerKey(pin));
      if (!saved) return null;
      const result = await connectPlayer(pin, saved.nickname, saved.avatar, saved);
      return result.ok ? result.session : null;
    },
  };
}
