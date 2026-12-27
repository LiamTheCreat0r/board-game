import { CARD_INFO } from './cards';
import type { Card, GameState, LogEntry, Player, Slot } from './types';

export const alive = (state: GameState): Player[] => state.players.filter((p) => !p.eliminated);
export const activeSlots = (player: Player): Slot[] => player.board.filter((s) => !s.removed);
export const isFull = (player: Player): boolean => activeSlots(player).every((s) => s.card);

export const slotIndexes = (player: Player, test: (slot: Slot) => boolean): number[] =>
  player.board.flatMap((slot, i) => (test(slot) ? [i] : []));

export const freeSlots = (player: Player): number[] => slotIndexes(player, (s) => !s.removed && !s.card);

/** Emplacements dont le marqueur peut encore être retiré. */
export const removableSlots = (player: Player): number[] => slotIndexes(player, (s) => !s.removed);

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

/** Enlève la carte d'un emplacement : en défausse, ou détruite si son usage unique a servi. */
export function takeCard(player: Player, slot: Slot): void {
  if (slot.card) {
    const used = slot.success && CARD_INFO[slot.card.kind].once;
    (used ? player.destroyed : player.discard).push(slot.card);
  }
  slot.card = null;
  slot.success = false;
}

export function clearBoard(player: Player): void {
  for (const slot of player.board) takeCard(player, slot);
}

/** Retire les cartes du dessus de la pioche. */
export const takeTop = (player: Player, count: number): Card[] =>
  player.deck.splice(Math.max(0, player.deck.length - count));

export function drawUpTo(player: Player, target: number): void {
  player.hand.push(...takeTop(player, Math.max(0, target - player.hand.length)));
}

export function log(state: GameState, kind: LogEntry['kind'], player: number | null, text: string): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, player, kind, text });
}
