import type { CatalogEntry } from '@/features/content/types';
import type { ContentSelection } from '@/features/content/catalog';
import type { JoinCheck } from '@/features/game/engine';
import type { GameState, PlayerAction, PublicState, Settings } from '@/features/game/types';

export type Unsubscribe = () => void;

/** Action d'un joueur telle que l'hôte la reçoit : identité vérifiée, horodatage serveur. */
export type ReceivedAction = PlayerAction & { at: number };

export interface HostSession {
  readonly roomId: string;
  readonly pin: string;
  /** Horloge du serveur (ms). */
  now(): number;
  onAction(cb: (action: ReceivedAction) => void): Unsubscribe;
  /** Mode démo : répond immédiatement au téléphone qui demande à entrer. */
  setJoinValidator(fn: (playerId: string, nickname: string) => JoinCheck): void;
  /** Diffuse l'état public ; `snapshot` (état complet) sert à reprendre la partie après un rechargement. */
  publish(pub: PublicState, snapshot?: GameState): Promise<void>;
  kick(playerId: string): Promise<void>;
  close(): void;
}

export interface PlayerSession {
  readonly roomId: string;
  readonly pin: string;
  readonly playerId: string;
  readonly nickname: string;
  readonly avatar: string;
  now(): number;
  onState(cb: (state: PublicState) => void): Unsubscribe;
  answer(choice: number): Promise<void>;
  buzz(): Promise<void>;
  guess(text: string): Promise<void>;
  close(): void;
}

export type JoinResult = { ok: true; session: PlayerSession } | { ok: false; reason: string };

export interface CreateRoomInput {
  selection: ContentSelection;
  settings: Partial<Settings>;
}

export interface HostAccess {
  /** Le serveur est-il relié à la base (mode en ligne opérationnel) ? */
  serverReady: boolean;
  codeRequired: boolean;
  allowed: boolean;
}

export interface Backend {
  readonly kind: 'demo' | 'online';
  /* Animateur */
  getHostAccess(): Promise<HostAccess>;
  unlockHost(code: string): Promise<{ ok: true } | { ok: false; reason: string }>;
  getCatalog(): Promise<CatalogEntry[]>;
  createRoom(input: CreateRoomInput): Promise<{ roomId: string; pin: string }>;
  /** Lecture seule de l'état complet (fiche animateur). */
  readSnapshot(roomId: string, secret?: string): Promise<GameState>;
  /** Lien de la fiche animateur, ouvrable sur un autre appareil (contient le secret de l'écran). */
  sheetUrl(roomId: string): string;
  openHost(roomId: string): Promise<{ session: HostSession; snapshot: GameState; pendingJoins?: ReceivedAction[] }>;
  /* Joueur */
  join(pin: string, nickname: string, avatar: string): Promise<JoinResult>;
  resume(pin: string): Promise<PlayerSession | null>;
}
