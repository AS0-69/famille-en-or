/**
 * Mode démo : aucun serveur. L'écran hôte et les « téléphones » sont des onglets du même
 * navigateur qui communiquent par BroadcastChannel. Idéal pour essayer ou développer ;
 * en salle, il faut Supabase pour que de vrais téléphones se connectent.
 */
import type { CatalogEntry } from '@/features/content/types';
import type { GameState, HostCommand, PublicState } from '@/features/game/types';
import type { JoinCheck } from '@/features/game/engine';
import { buildContent, initialState, randomId, randomPin, readJson, writeJson } from './bootstrap';
import type { Backend, CreateRoomInput, HostSession, JoinResult, PlayerSession, ReceivedAction, RemoteSession } from './types';

type Message =
  | { kind: 'hello'; from: string }
  | { kind: 'state'; state: PublicState }
  | { kind: 'join-request'; requestId: string; playerId: string; nickname: string; avatar: string }
  | { kind: 'join-reply'; requestId: string; ok: boolean; reason?: string; nickname?: string }
  | { kind: 'command'; command: HostCommand }
  | { kind: 'action'; action: { type: 'answer'; playerId: string; choice: number } | { type: 'buzz'; playerId: string } | { type: 'guess'; playerId: string; text: string } };

const channelName = (pin: string) => `cimg-quiz:${pin}`;
const snapshotKey = (pin: string) => `cimg-quiz:room:${pin}`;
const playerKey = (pin: string) => `cimg-quiz:player:${pin}`;


class LocalHostSession implements HostSession {
  private channel: BroadcastChannel;
  private listeners = new Set<(a: ReceivedAction) => void>();
  private commands = new Set<(c: HostCommand) => void>();
  private validator: (playerId: string, nickname: string) => JoinCheck = () => ({ ok: false, reason: 'Partie pas encore prête.' });
  private last: PublicState | null = null;

  constructor(readonly roomId: string, readonly pin: string) {
    this.channel = new BroadcastChannel(channelName(pin));
    this.channel.onmessage = (ev: MessageEvent<Message>) => this.handle(ev.data);
  }

  now() {
    return Date.now();
  }

  private handle(msg: Message) {
    if (msg.kind === 'hello' && this.last) this.channel.postMessage({ kind: 'state', state: this.last } satisfies Message);
    if (msg.kind === 'join-request') {
      const check = this.validator(msg.playerId, msg.nickname);
      this.channel.postMessage({ kind: 'join-reply', requestId: msg.requestId, ok: check.ok, reason: check.ok ? undefined : check.reason, nickname: check.ok ? check.nickname : undefined } satisfies Message);
      if (check.ok) this.emit({ type: 'join', playerId: msg.playerId, nickname: msg.nickname, avatar: msg.avatar, at: this.now() });
    }
    if (msg.kind === 'action') this.emit({ ...msg.action, at: this.now() });
    if (msg.kind === 'command') this.commands.forEach(l => l(msg.command));
  }

  private emit(a: ReceivedAction) {
    this.listeners.forEach(l => l(a));
  }

  onAction(cb: (a: ReceivedAction) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onCommand(cb: (c: HostCommand) => void) {
    this.commands.add(cb);
    return () => this.commands.delete(cb);
  }

  setJoinValidator(fn: (playerId: string, nickname: string) => JoinCheck) {
    this.validator = fn;
  }

  async publish(pub: PublicState, snapshot?: GameState) {
    this.last = pub;
    this.channel.postMessage({ kind: 'state', state: pub } satisfies Message);
    if (snapshot) writeJson(localStorage, snapshotKey(this.pin), snapshot);
  }

  async kick() {
    /* l'état publié suffit : le téléphone voit qu'il est exclu */
  }

  close() {
    this.channel.close();
    this.listeners.clear();
    this.commands.clear();
  }
}

class LocalRemoteSession implements RemoteSession {
  private channel: BroadcastChannel;
  private listeners = new Set<(s: PublicState) => void>();
  private seq = -1;

  constructor(readonly snapshot: GameState) {
    this.channel = new BroadcastChannel(channelName(snapshot.pin));
    this.channel.onmessage = (ev: MessageEvent<Message>) => {
      if (ev.data.kind === 'state' && ev.data.state.seq > this.seq) {
        this.seq = ev.data.state.seq;
        const state = ev.data.state;
        this.listeners.forEach(l => l(state));
      }
    };
  }

  onState(cb: (s: PublicState) => void) {
    this.listeners.add(cb);
    this.channel.postMessage({ kind: 'hello', from: 'remote' } satisfies Message);
    return () => this.listeners.delete(cb);
  }

  async send(command: HostCommand) {
    this.channel.postMessage({ kind: 'command', command } satisfies Message);
  }

  close() {
    this.channel.close();
    this.listeners.clear();
  }
}

class LocalPlayerSession implements PlayerSession {
  private channel: BroadcastChannel;
  private listeners = new Set<(s: PublicState) => void>();
  private seq = -1;

  constructor(readonly pin: string, readonly playerId: string, readonly nickname: string, readonly avatar: string) {
    this.channel = new BroadcastChannel(channelName(pin));
    this.channel.onmessage = (ev: MessageEvent<Message>) => {
      if (ev.data.kind === 'state' && ev.data.state.seq > this.seq) {
        this.seq = ev.data.state.seq;
        const state = ev.data.state;
        this.listeners.forEach(l => l(state));
      }
    };
    this.channel.postMessage({ kind: 'hello', from: playerId } satisfies Message);
  }

  get roomId() {
    return this.pin;
  }

  now() {
    return Date.now();
  }

  onState(cb: (s: PublicState) => void) {
    this.listeners.add(cb);
    this.channel.postMessage({ kind: 'hello', from: this.playerId } satisfies Message);
    return () => this.listeners.delete(cb);
  }

  private send(action: Extract<Message, { kind: 'action' }>['action']) {
    this.channel.postMessage({ kind: 'action', action } satisfies Message);
    return Promise.resolve();
  }

  answer(choice: number) {
    return this.send({ type: 'answer', playerId: this.playerId, choice });
  }
  buzz() {
    return this.send({ type: 'buzz', playerId: this.playerId });
  }
  guess(text: string) {
    return this.send({ type: 'guess', playerId: this.playerId, text });
  }
  close() {
    this.channel.close();
    this.listeners.clear();
  }
}

function requestJoin(pin: string, playerId: string, nickname: string, avatar: string): Promise<JoinResult> {
  return new Promise(resolve => {
    const channel = new BroadcastChannel(channelName(pin));
    const requestId = randomId();
    const timer = setTimeout(() => {
      channel.close();
      resolve({ ok: false, reason: 'Aucune partie trouvée avec ce code. En mode démo, l’écran animateur doit être ouvert dans ce même navigateur.' });
    }, 2500);
    channel.onmessage = (ev: MessageEvent<Message>) => {
      const msg = ev.data;
      if (msg.kind !== 'join-reply' || msg.requestId !== requestId) return;
      clearTimeout(timer);
      channel.close();
      if (!msg.ok) return resolve({ ok: false, reason: msg.reason ?? 'Impossible de rejoindre.' });
      const finalName = msg.nickname ?? nickname;
      writeJson(sessionStorage, playerKey(pin), { playerId, nickname: finalName, avatar });
      resolve({ ok: true, session: new LocalPlayerSession(pin, playerId, finalName, avatar) });
    };
    channel.postMessage({ kind: 'join-request', requestId, playerId, nickname, avatar } satisfies Message);
  });
}

export function createLocalBackend(): Backend {
  return {
    kind: 'demo',
    async getHostAccess() {
      return { serverReady: true, codeRequired: false, allowed: true };
    },
    async unlockHost() {
      return { ok: true };
    },
    async getCatalog(): Promise<CatalogEntry[]> {
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error('Catalogue indisponible.');
      return res.json();
    },
    async createRoom(input: CreateRoomInput) {
      const { selection, settings } = input;
      const { title, questions, variants } = await buildContent(input);
      const pin = randomPin();
      const state = initialState({ roomId: pin, pin, title, selection, questions, variants, settings, now: Date.now() });
      writeJson(localStorage, snapshotKey(pin), state);
      return { roomId: pin, pin };
    },
    remoteUrl(roomId: string) {
      return `/animer/salon/${roomId}/telecommande`;
    },
    async openRemote(roomId: string) {
      const snapshot = readJson<GameState>(localStorage, snapshotKey(roomId));
      if (!snapshot) throw new Error('En mode démo, la télécommande s’ouvre dans le même navigateur que l’écran de la salle.');
      return new LocalRemoteSession(snapshot);
    },
    async openHost(roomId: string) {
      const snapshot = readJson<GameState>(localStorage, snapshotKey(roomId));
      if (!snapshot) throw new Error('Partie introuvable sur cet appareil.');
      return { session: new LocalHostSession(roomId, snapshot.pin), snapshot };
    },
    async join(pin, nickname, avatar) {
      const existing = readJson<{ playerId: string }>(sessionStorage, playerKey(pin));
      return requestJoin(pin, existing?.playerId ?? randomId(), nickname, avatar);
    },
    async resume(pin) {
      const saved = readJson<{ playerId: string; nickname: string; avatar: string }>(sessionStorage, playerKey(pin));
      if (!saved) return null;
      const result = await requestJoin(pin, saved.playerId, saved.nickname, saved.avatar);
      return result.ok ? result.session : null;
    },
  };
}
