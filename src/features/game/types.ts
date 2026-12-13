import type { ClassicQuestion, Difficulty, HadithRef, SourceRef, SurveyQuestion } from '@/features/content/types';

export type Mode = 'classic' | 'family-feud';

/** Variante d'une manche du quiz classique. */
export type Variant = 'standard' | 'rapide' | 'buzzer' | 'indices' | 'vrai-faux' | 'qui-suis-je';
/** Format choisi avant la partie (quiz classique). */
export type Format = 'standard' | 'rapide' | 'mort-subite' | 'buzzer' | 'indices' | 'mixte' | 'vrai-faux' | 'qui-suis-je';

export type ClassicPhase = 'lobby' | 'intro' | 'open' | 'reveal' | 'leaderboard' | 'podium';
export type FamilyPhase = 'lobby' | 'ff-faceoff' | 'ff-play' | 'ff-steal' | 'ff-round-end' | 'podium';
export type Phase = ClassicPhase | FamilyPhase;

export const MAX_TEAMS = 8;

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  team: number | null;
  score: number;
  joinedAt: number;
  kicked: boolean;
  /** Mort subite : éliminé après une mauvaise réponse. */
  eliminated: boolean;
}

export interface Settings {
  difficulty: Difficulty;
  /** 0 = chacun pour soi (quiz classique uniquement) ; sinon 2 à 8 équipes. */
  teamCount: number;
  teamNames: string[];
  /** Famille en or : erreurs autorisées avant le vol (0 = illimité). */
  maxStrikes: number;
  /** Famille en or : la dernière manche rapporte double. */
  finalDouble: boolean;
  format: Format;
  /** Durée imposée en secondes (null = celle du niveau de difficulté). */
  timeLimit: number | null;
  maxPlayers: number;
  /** Qui suis-je ? : indices dévoilés toutes les 10 s, ou par l'animateur seulement. */
  clueMode?: 'auto' | 'manual';
}

export const DEFAULT_TEAM_NAMES = ['Équipe Verte', 'Équipe Or', 'Équipe Bleue', 'Équipe Rouge', 'Équipe Violette', 'Équipe Turquoise', 'Équipe Grenat', 'Équipe Olive'];

/**
 * Barème, identique pour tous et affiché aux joueurs :
 * - Quiz : une bonne réponse vaut `base` si elle est immédiate, puis baisse régulièrement jusqu'à la moitié
 *   à la dernière seconde. Manche rapide : × 1,5. Indices : 3/3, 2/3 ou 1/3 du barème selon l'indice affiché.
 *   Duel de buzzers : le barème entier. Mauvaise réponse ou pas de réponse : 0. Aucun bonus caché.
 * - Une famille en or : l'équipe qui gagne la manche marque la somme des réponses trouvées (dernière manche × 2 si activé).
 */
export const DIFFICULTY_RULES: Record<Difficulty, { label: string; seconds: number; base: number; strikes: number }> = {
  facile: { label: 'Facile', seconds: 30, base: 500, strikes: 4 },
  moyen: { label: 'Moyen', seconds: 20, base: 1000, strikes: 3 },
  difficile: { label: 'Difficile', seconds: 15, base: 1500, strikes: 2 },
};

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'moyen',
  teamCount: 0,
  teamNames: DEFAULT_TEAM_NAMES.slice(0, 2),
  maxStrikes: 3,
  finalDouble: true,
  format: 'standard',
  timeLimit: null,
  maxPlayers: 150,
  clueMode: 'auto',
};

export interface ClassicAnswer {
  choice: number;
  at: number;
  /** Temps de réponse depuis l'ouverture de la question. */
  ms?: number;
  correct: boolean;
  points: number;
}

export interface Guess {
  playerId: string;
  text: string;
  result: 'hit' | 'miss';
  index: number;
}

export interface BaseState {
  roomId: string;
  pin: string;
  title: string;
  phase: Phase;
  seq: number;
  players: Record<string, Player>;
  settings: Settings;
  /** Horodatages en millisecondes, sur l'horloge du serveur. */
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  pausedRemaining: number | null;
  pausedAt: number | null;
  index: number;
}

export interface BuzzState {
  current: string | null;
  deadline: number | null;
  locked: string[];
  /** Qui suis-je ? : moment du buzz, qui fixe les points (indices déjà dévoilés). */
  at?: number | null;
}

export interface ClassicState extends BaseState {
  mode: 'classic';
  phase: ClassicPhase;
  questions: ClassicQuestion[];
  variants: Variant[];
  answers: Record<string, ClassicAnswer>;
  buzz: BuzzState;
  clueStep: number;
}

export interface FamilyState extends BaseState {
  mode: 'family-feud';
  phase: FamilyPhase;
  questions: SurveyQuestion[];
  teamScores: number[];
  revealed: boolean[];
  /** Réponses découvertes par une équipe (comptent dans les points de la manche). */
  earned: boolean[];
  strikes: number;
  control: number | null;
  buzzWinner: string | null;
  /** Équipes qui ont déjà raté le face-à-face de cette manche. */
  faceoffTried: number[];
  /** Équipe qui tente le vol. */
  stealTeam: number | null;
  /** Les buzzers des téléphones ne répondent qu'une fois ouverts par l'animateur (après la lecture de la question). */
  buzzOpen: boolean;
  lastGuess: Guess | null;
  roundWinner: number | null;
  roundPoints: number;
}

export type GameState = ClassicState | FamilyState;

/** Actions des joueurs, transmises à l'hôte avec un horodatage serveur et une identité vérifiée. */
export type PlayerAction =
  | { type: 'join'; playerId: string; nickname: string; avatar: string }
  | { type: 'answer'; playerId: string; choice: number }
  | { type: 'buzz'; playerId: string }
  | { type: 'guess'; playerId: string; text: string };

/** Commandes de l'animateur. */
export type HostCommand =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'reveal' }
  | { type: 'next-clue' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'tick' }
  | { type: 'end' }
  | { type: 'kick'; playerId: string }
  | { type: 'set-team'; playerId: string; team: number }
  | { type: 'ff-reveal'; index: number }
  | { type: 'ff-strike' }
  | { type: 'ff-open-buzzers' }
  | { type: 'ff-give-control'; team: number };

export type GameEvent = (PlayerAction | HostCommand) & { at?: number };

/* ----------------------------- Vue publique ------------------------------ */

export interface PublicPlayer {
  id: string;
  nickname: string;
  avatar: string;
  team: number | null;
  score: number;
  kicked: boolean;
  eliminated: boolean;
}

export interface PublicTeam {
  name: string;
  score: number;
  members: number;
}

export interface PublicClassic {
  index: number;
  total: number;
  variant: Variant;
  question: { prompt: string; choices: string[]; type: 'mcq' | 'true_false'; timeLimitMs: number; clues: string[]; clueCount: number } | null;
  answeredCount: number;
  answeredIds: string[];
  buzz: BuzzState;
  reveal: {
    correct: number;
    counts: number[];
    explanation?: string;
    source?: SourceRef;
    hadith?: Pick<HadithRef, 'textFr' | 'textAr' | 'translation'>;
    results: Record<string, { correct: boolean; points: number; choice: number; ms: number }>;
    eliminated: string[];
  } | null;
}

export interface PublicFamily {
  index: number;
  total: number;
  prompt: string | null;
  slots: Array<{ text: string | null; points: number | null; earned: boolean }>;
  strikes: number;
  maxStrikes: number;
  control: number | null;
  buzzWinner: string | null;
  faceoffTried: number[];
  stealTeam: number | null;
  buzzOpen: boolean;
  /** Cagnotte de la manche : somme des réponses trouvées (× multiplicateur). */
  pot: number;
  lastGuess: { playerId: string; text: string; result: 'hit' | 'miss' } | null;
  roundWinner: number | null;
  roundPoints: number;
  multiplier: number;
}

export interface PublicState {
  v: 2;
  seq: number;
  roomId: string;
  pin: string;
  title: string;
  mode: Mode;
  phase: Phase;
  phaseEndsAt: number | null;
  pausedRemaining: number | null;
  paused: boolean;
  difficulty: Difficulty;
  format: Format;
  players: PublicPlayer[];
  teams: PublicTeam[];
  classic?: PublicClassic;
  family?: PublicFamily;
}
