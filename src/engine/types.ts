import type { EffectId } from './effects';

export const COLORS = ['rouge', 'vert', 'bleu'] as const;
export type Color = (typeof COLORS)[number];

export type BotKind = 'hasard' | 'prudent' | 'equilibre' | 'agressif';
export type Controller = 'humain' | BotKind;

/** Tout ce qui n'est pas fixé par les règles écrites est réglable ici. */
export interface Config {
  controllers: Controller[];
  /** Cartes de chaque couleur dans le paquet de chaque joueur. */
  cardsPerColor: number;
  handSize: number;
  maxCardsPerTurn: number;
  /** Points de la 1re, 2e, 3e réussite d'un même tour. */
  pointsPerHit: number[];
  /** Attaques possibles contre le dominant dans un même tour. */
  strikesPerTurn: number;
  /** Compteur de Drames au départ = cette valeur x nombre de joueurs. */
  dramesPerPlayer: number;
  /** En dessous de ce nombre de marqueurs, un joueur n'en perd plus. */
  minMarkers: number;
  apocalypse: 'derniere-manche' | 'fin-immediate';
}

export const DEFAULT_CONFIG: Config = {
  controllers: ['humain', 'equilibre', 'prudent'],
  cardsPerColor: 10,
  handSize: 5,
  maxCardsPerTurn: 3,
  pointsPerHit: [1, 2, 2],
  strikesPerTurn: 1,
  dramesPerPlayer: 2,
  minMarkers: 3,
  apocalypse: 'derniere-manche',
};

export interface Card {
  id: string;
  color: Color;
  effect: EffectId;
}

export interface Slot {
  /** Couleur du marqueur. Le propriétaire du plateau ne doit jamais la lire. */
  marker: Color;
  removed: boolean;
  card: Card | null;
  success: boolean;
  /** Couleurs essayées ici sans succès : information publique. */
  excluded: Color[];
  /** Couleur trouvée ici : information publique. */
  known: Color | null;
}

export interface PlayerStats {
  played: number;
  hits: number;
  strikes: number;
  strikeHits: number;
  drames: number;
}

export interface Player {
  id: number;
  name: string;
  controller: Controller;
  score: number;
  deck: Card[];
  hand: Card[];
  discard: Card[];
  board: Slot[];
  eliminated: boolean;
  stats: PlayerStats;
}

export type Phase = 'preparation' | 'jeu' | 'drame' | 'fin';

/** obligatoire : il faut poser une carte. choix : on vient de réussir, on peut continuer ou s'arrêter. */
export type Step = 'obligatoire' | 'choix';

export type EndReason = 'eradication' | 'apocalypse';

export interface LogEntry {
  id: number;
  turn: number;
  player: number | null;
  kind: 'reussite' | 'echec' | 'attaque' | 'drame' | 'info' | 'fin';
  text: string;
}

export interface GameState {
  config: Config;
  rng: number;
  phase: Phase;
  step: Step;
  turn: number;
  current: number;
  cardsThisTurn: number;
  hitsThisTurn: number;
  strikesThisTurn: number;
  drameCounter: number;
  dramesTotal: number;
  apocalypse: boolean;
  /** Joueurs qui doivent encore agir (préparation ou Drame). */
  queue: number[];
  players: Player[];
  winners: number[];
  endReason: EndReason | null;
  /** Plateaux pleins sans Drame, vidés d'office (cas absent des règles). */
  blockedBoards: number;
  log: LogEntry[];
  nextLogId: number;
}

export type Action =
  | { type: 'placer'; markers: Color[] }
  /** attack : la carte vise le dominant au lieu de rapporter des points. */
  | { type: 'poser'; cardId: string; slot: number; attack?: boolean }
  | { type: 'passer' }
  | { type: 'retirer'; slot: number };
