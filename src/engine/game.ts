import { DECK_EFFECTS, EFFECTS } from './effects';
import { shuffle } from './rng';
import {
  COLORS,
  type Action,
  type Color,
  type Config,
  type EndReason,
  type GameState,
  type LogEntry,
  type Player,
  type Slot,
} from './types';

const MARKERS_PER_COLOR = 3;
const BOT_NAMES = ['Turbo', 'Boulon', 'Pixel', 'Zinzin'];

export const markerSet = (): Color[] =>
  COLORS.flatMap((color) => Array<Color>(MARKERS_PER_COLOR).fill(color));

export function createGame(config: Config, seed: number): GameState {
  const state: GameState = {
    config,
    rng: seed | 0,
    phase: 'preparation',
    step: 'obligatoire',
    turn: 1,
    current: 0,
    cardsThisTurn: 0,
    hitsThisTurn: 0,
    strikesThisTurn: 0,
    drameCounter: config.dramesPerPlayer * config.controllers.length,
    dramesTotal: 0,
    apocalypse: false,
    queue: config.controllers.map((_, i) => i),
    players: [],
    winners: [],
    endReason: null,
    blockedBoards: 0,
    log: [],
    nextLogId: 0,
  };
  state.players = config.controllers.map((controller, id) => {
    const deck = shuffle(
      state,
      COLORS.flatMap((color) =>
        Array.from({ length: config.cardsPerColor }, (_, i) => ({
          id: `${id}-${color}-${i}`,
          color,
          effect: DECK_EFFECTS[i % DECK_EFFECTS.length],
        })),
      ),
    );
    return {
      id,
      name: controller === 'humain' ? 'Toi' : BOT_NAMES[id],
      controller,
      score: 0,
      hand: deck.splice(0, config.handSize),
      deck,
      discard: [],
      board: [],
      eliminated: false,
      stats: { played: 0, hits: 0, strikes: 0, strikeHits: 0, drames: 0 },
    };
  });
  return state;
}

// ---------- Lectures ----------

export const alive = (state: GameState): Player[] => state.players.filter((p) => !p.eliminated);
export const activeSlots = (player: Player): Slot[] => player.board.filter((s) => !s.removed);
export const isFull = (player: Player): boolean => activeSlots(player).every((s) => s.card);

export const freeSlots = (player: Player): number[] =>
  player.board.flatMap((s, i) => (!s.removed && !s.card ? [i] : []));

/** Emplacements dont le marqueur peut encore être retiré. */
export const removableSlots = (player: Player): number[] =>
  player.board.flatMap((s, i) => (s.removed ? [] : [i]));

/** Voisin à qui un joueur donne ses marqueurs. */
export const neighbour = (state: GameState, player: number): number => (player + 1) % state.players.length;

export function leaders(state: GameState): Player[] {
  const inGame = alive(state);
  const best = Math.max(...inGame.map((p) => p.score));
  return inGame.filter((p) => p.score === best);
}

/** Le dominant est seul en tête ; à égalité il n'y en a pas. */
export function dominant(state: GameState): Player | null {
  const top = leaders(state);
  return top.length === 1 ? top[0] : null;
}

/** Points que rapporterait la prochaine réussite du tour. */
export const nextHitPoints = (state: GameState): number => state.config.pointsPerHit[state.hitsThisTurn] ?? 0;

/** Dominant que le joueur en cours peut attaquer avec sa prochaine carte, s'il y en a un. */
export function attackTarget(state: GameState): Player | null {
  if (state.phase !== 'jeu' || state.step !== 'choix') return null;
  if (state.strikesThisTurn >= state.config.strikesPerTurn) return null;
  const top = dominant(state);
  return top && top.id !== state.current ? top : null;
}

/** Joueur dont on attend une action, ou null si la partie est finie. */
export function actor(state: GameState): number | null {
  if (state.phase === 'fin') return null;
  return state.phase === 'jeu' ? state.current : state.queue[0];
}

// ---------- Application des actions ----------

export function step(state: GameState, action: Action): GameState {
  const next = structuredClone(state);
  apply(next, action);
  return next;
}

/** Applique l'action en modifiant l'état (utilisé tel quel par les simulations). */
export function apply(state: GameState, action: Action): void {
  switch (action.type) {
    case 'placer':
      return placeMarkers(state, action.markers);
    case 'poser':
      return playCard(state, action.cardId, action.slot, action.attack ?? false);
    case 'passer':
      if (state.phase !== 'jeu' || state.step !== 'choix') throw new Error('Impossible de passer maintenant');
      return endTurn(state);
    case 'retirer':
      return removeMarker(state, action.slot);
  }
}

function placeMarkers(state: GameState, markers: Color[]): void {
  if (state.phase !== 'preparation') throw new Error('Les marqueurs sont déjà placés');
  if ([...markers].sort().join() !== markerSet().sort().join()) {
    throw new Error('Il faut placer 3 marqueurs de chaque couleur');
  }
  const giver = state.queue.shift()!;
  state.players[neighbour(state, giver)].board = markers.map((marker) => ({
    marker,
    removed: false,
    card: null,
    success: false,
    excluded: [],
    known: null,
  }));
  if (state.queue.length === 0) {
    state.phase = 'jeu';
    log(state, 'info', null, 'Les marqueurs sont en place, la partie commence.');
  }
}

function playCard(state: GameState, cardId: string, slotIndex: number, attack: boolean): void {
  if (state.phase !== 'jeu') throw new Error('On ne peut pas poser de carte maintenant');
  const player = state.players[state.current];
  const slot = player.board[slotIndex];
  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex < 0) throw new Error("Cette carte n'est pas en main");
  if (!slot || slot.removed || slot.card) throw new Error("Cet emplacement n'est pas libre");
  const target = attack ? attackTarget(state) : null;
  if (attack && !target) throw new Error("Il n'y a pas de dominant à attaquer");

  const [card] = player.hand.splice(cardIndex, 1);
  const success = card.color === slot.marker;
  slot.card = card;
  slot.success = success;
  if (success) slot.known = card.color;
  else if (!slot.excluded.includes(card.color)) slot.excluded.push(card.color);

  const points = nextHitPoints(state);
  state.cardsThisTurn++;
  player.stats.played++;
  if (success) {
    state.hitsThisTurn++;
    player.stats.hits++;
  }

  const where = `${card.color} en ${slotIndex + 1}`;
  if (target) {
    state.strikesThisTurn++;
    player.stats.strikes++;
    if (success) {
      target.score--;
      player.stats.strikeHits++;
      log(state, 'attaque', player.id, `${where} : attaque réussie, ${target.name} perd 1 point.`);
    } else {
      player.score--;
      log(state, 'attaque', player.id, `${where} : attaque ratée, perd 1 point.`);
    }
  } else if (success) {
    player.score += points;
    log(state, 'reussite', player.id, `${where} : réussite, +${points}.`);
  } else {
    log(state, 'echec', player.id, `${where} : échec.`);
  }
  if (success) EFFECTS[card.effect].apply(state, player.id, slotIndex);

  if (isFull(player)) {
    if (state.apocalypse) return endTurn(state);
    return startDrame(state, player);
  }
  if (state.cardsThisTurn >= state.config.maxCardsPerTurn || player.hand.length === 0) return endTurn(state);
  state.step = success ? 'choix' : 'obligatoire';
}

function startDrame(state: GameState, author: Player): void {
  author.stats.drames++;
  state.dramesTotal++;
  state.drameCounter--;
  log(state, 'drame', author.id, `remplit son plateau : Drame ! Compteur à ${state.drameCounter}.`);
  clearBoard(author);
  state.queue = alive(state)
    .filter((p) => p.id !== author.id && activeSlots(p).length > state.config.minMarkers)
    .map((p) => p.id);
  if (state.queue.length > 0) state.phase = 'drame';
  else finishDrame(state);
}

function removeMarker(state: GameState, slotIndex: number): void {
  if (state.phase !== 'drame') throw new Error("Aucun Drame n'est en cours");
  const player = state.players[state.queue[0]];
  const slot = player.board[slotIndex];
  if (!slot || slot.removed) throw new Error('Cet emplacement est déjà perdu');
  if (slot.card) player.discard.push(slot.card);
  slot.card = null;
  slot.success = false;
  slot.removed = true;
  state.queue.shift();
  log(state, 'info', player.id, `perd son emplacement ${slotIndex + 1}.`);
  if (state.queue.length === 0) finishDrame(state);
}

function finishDrame(state: GameState): void {
  state.phase = 'jeu';
  endTurn(state);
}

function endTurn(state: GameState): void {
  const player = state.players[state.current];
  if (!state.apocalypse) {
    draw(player, state.config.handSize);
    if (player.hand.length === 0) {
      player.eliminated = true;
      log(state, 'info', player.id, "n'a plus de cartes : éradiqué.");
      if (alive(state).length === 1) return finish(state, 'eradication');
    }
    if (state.drameCounter <= 0) {
      startApocalypse(state);
      if (state.config.apocalypse === 'fin-immediate') return finish(state, 'apocalypse');
    }
  }
  nextTurn(state);
}

function startApocalypse(state: GameState): void {
  state.apocalypse = true;
  log(state, 'drame', null, "Le compteur est à 0 : l'Apocalypse commence.");
  if (state.config.apocalypse === 'fin-immediate') return;
  for (const player of alive(state)) {
    clearBoard(player);
    draw(player, activeSlots(player).length);
  }
}

function nextTurn(state: GameState): void {
  const count = state.players.length;
  for (let offset = 1; offset <= count; offset++) {
    const player = state.players[(state.current + offset) % count];
    if (player.eliminated) continue;
    if (state.apocalypse && (player.hand.length === 0 || isFull(player))) continue;
    state.current = player.id;
    state.turn++;
    state.cardsThisTurn = 0;
    state.hitsThisTurn = 0;
    state.strikesThisTurn = 0;
    state.step = 'obligatoire';
    if (isFull(player)) {
      // Un Drame adverse a retiré son dernier emplacement libre : les règles ne disent pas quoi faire.
      clearBoard(player);
      state.blockedBoards++;
      log(state, 'info', player.id, 'a un plateau plein sans Drame : il le vide avant de jouer.');
    }
    return;
  }
  finish(state, 'apocalypse');
}

function finish(state: GameState, reason: EndReason): void {
  state.phase = 'fin';
  state.queue = [];
  state.endReason = reason;
  state.winners = leaders(state).map((p) => p.id);
  const names = state.winners.map((id) => state.players[id].name).join(' et ');
  if (state.winners.length > 1) log(state, 'fin', null, `${names} terminent à égalité.`);
  else if (state.players[state.winners[0]].controller === 'humain') log(state, 'fin', null, 'Tu remportes la partie !');
  else log(state, 'fin', null, `${names} remporte la partie !`);
}

function clearBoard(player: Player): void {
  for (const slot of player.board) {
    if (slot.card) player.discard.push(slot.card);
    slot.card = null;
    slot.success = false;
  }
}

function draw(player: Player, target: number): void {
  while (player.hand.length < target && player.deck.length > 0) player.hand.push(player.deck.pop()!);
}

function log(state: GameState, kind: LogEntry['kind'], player: number | null, text: string): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, player, kind, text });
}
