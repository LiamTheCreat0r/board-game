export const COLORS = ['rouge', 'vert', 'bleu'] as const;
export type Color = (typeof COLORS)[number];

export type BotKind = 'hasard' | 'prudent' | 'equilibre' | 'agressif';
export type Controller = 'humain' | BotKind;

/** Tout ce qui n'est pas fixé par les règles écrites est réglable ici. */
export interface Config {
  controllers: Controller[];
  /** Si faux, les cartes ne servent qu'à leur couleur : utile pour comparer. */
  effects: boolean;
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
  effects: true,
  handSize: 5,
  maxCardsPerTurn: 3,
  pointsPerHit: [1, 2, 2],
  strikesPerTurn: 1,
  dramesPerPlayer: 2,
  minMarkers: 3,
  apocalypse: 'derniere-manche',
};

export type CardColor = Color | 'joker';
export type CardValue = 1 | 2 | 3 | 'aleatoire' | null;
export type CardKind =
  | 'detruire'
  | 'infliger'
  | 'recuperer'
  | 'reveler'
  | 'piocher'
  | 'reparer'
  | 'echanger'
  | 'annihiler'
  | 'inverser'
  | 'joker-echange'
  | 'joker-rejouer'
  | 'joker-tricolore';

export interface Card {
  id: string;
  kind: CardKind;
  color: CardColor;
  value: CardValue;
}

/** Cible d'un effet : un joueur, un de ses emplacements ou une de ses cartes. */
export interface Target {
  player: number;
  slot?: number;
  cardId?: string;
}

/** Effet en attente des choix du joueur. */
export interface PendingEffect {
  kind: CardKind;
  player: number;
  /** Qui choisit la prochaine cible : l'adversaire choisit ce qu'il défausse. */
  chooser: number;
  value: number;
  left: number;
  chosen: Target[];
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
  /** Accepte toutes les couleurs. */
  tricolor: boolean;
  /** Marqueur venu d'un autre joueur par un échange. */
  foreign: boolean;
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
  /** Pile de destruction : cartes détruites et cartes à usage unique déjà utilisées. */
  destroyed: Card[];
  /** Marqueurs d'origine partis chez un adversaire, donc visibles. */
  departed: Color[];
  board: Slot[];
  eliminated: boolean;
  stats: PlayerStats;
}

export type Phase = 'preparation' | 'jeu' | 'effet' | 'drame' | 'fin';

/** obligatoire : il faut poser une carte. choix : on vient de réussir, on peut continuer ou s'arrêter. */
export type Step = 'obligatoire' | 'choix';

export type EndReason = 'eradication' | 'apocalypse';

export interface LogEntry {
  id: number;
  turn: number;
  player: number | null;
  kind: 'reussite' | 'echec' | 'attaque' | 'effet' | 'drame' | 'info' | 'fin';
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
  effect: PendingEffect | null;
  /** La carte posée a rempli le plateau : le Drame suit son effet. */
  boardFilled: boolean;
  extraTurn: boolean;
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
  /** Terminer son tour, ou renoncer à la suite d'un effet. */
  | { type: 'passer' }
  | { type: 'cibler'; target: Target }
  | { type: 'retirer'; slot: number };
