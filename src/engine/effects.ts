import { activeSlots, alive, log, slotIndexes, takeCard, takeTop } from './board';
import { cardTitle } from './cards';
import { random } from './rng';
import type { Card, CardKind, GameState, PendingEffect, Player, Slot, Target } from './types';

/**
 * Effets des cartes. Un effet agit tout de suite (`now`), ou demande des cibles une par une :
 * `targets` liste les choix possibles et `hit` applique le choix du joueur.
 */
type Effect =
  | { now(state: GameState, player: Player): void }
  | {
      /** Nombre de cibles pour une valeur `n`. */
      picks(n: number): number;
      targets(state: GameState, effect: PendingEffect): Target[];
      hit(state: GameState, effect: PendingEffect, target: Target): void;
    };

const tiles = (player: Player, test: (slot: Slot) => boolean): Target[] =>
  slotIndexes(player, (s) => !s.removed && test(s)).map((slot) => ({ player: player.id, slot }));

const opponents = (state: GameState, effect: PendingEffect): Player[] =>
  alive(state).filter((p) => p.id !== effect.player);

const cards = (player: Player, pile: Card[]): Target[] => pile.map((c) => ({ player: player.id, cardId: c.id }));

/** Sort une carte précise d'une pile. */
function takeFrom(pile: Card[], id: string): Card {
  return pile.splice(pile.findIndex((c) => c.id === id), 1)[0];
}

const slotAt = (state: GameState, target: Target): Slot => state.players[target.player].board[target.slot!];

const withDeck = (state: GameState, effect: PendingEffect): Target[] =>
  opponents(state, effect)
    .filter((p) => p.deck.length > 0)
    .map((p) => ({ player: p.id }));

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export const adjacent = (a: number, b: number): boolean =>
  Math.abs((a % 3) - (b % 3)) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3)) === 1;

/** Échange deux marqueurs. Chacun voyait déjà celui de l'autre : le marqueur reçu est donc connu. */
function swapTiles(state: GameState, a: Target, b: Target): void {
  const [first, second] = [slotAt(state, a), slotAt(state, b)];
  const pick = (s: Slot) => ({
    marker: s.marker,
    tricolor: s.tricolor,
    known: s.known,
    excluded: s.excluded,
    foreign: s.foreign,
  });
  const [fromFirst, fromSecond] = [pick(first), pick(second)];
  if (a.player !== b.player) {
    for (const [target, slot] of [[a, first], [b, second]] as const) {
      if (!slot.foreign) state.players[target.player].departed.push(slot.marker);
    }
    for (const tile of [fromFirst, fromSecond]) {
      Object.assign(tile, { known: tile.marker, excluded: [], foreign: true });
    }
  }
  Object.assign(first, fromSecond);
  Object.assign(second, fromFirst);
}

const swapEffect = (candidates: (state: GameState, effect: PendingEffect) => Player[], twoPlayers: boolean): Effect => ({
  picks: () => 2,
  targets(state, effect) {
    const all = candidates(state, effect).flatMap((p) => tiles(p, () => true));
    const [first] = effect.chosen;
    if (!first) return all;
    return all.filter((t) => (twoPlayers ? t.player !== first.player : t.player !== first.player || t.slot !== first.slot));
  },
  hit(state, effect, target) {
    const [first] = effect.chosen;
    if (!first) return;
    swapTiles(state, first, target);
    const name = (t: Target) => `${state.players[t.player].name} ${t.slot! + 1}`;
    log(state, 'effet', effect.player, `échange les tuiles ${name(first)} et ${name(target)}.`);
  },
});

const EFFECTS: Record<CardKind, Effect> = {
  detruire: {
    picks: () => 1,
    targets: withDeck,
    hit(state, effect, target) {
      const victim = state.players[target.player];
      const lost = takeTop(victim, effect.value);
      victim.destroyed.push(...lost);
      log(state, 'effet', effect.player, `détruit ${plural(lost.length, 'carte')} de la pioche de ${victim.name}.`);
    },
  },
  infliger: {
    picks: (n) => 1 + n,
    targets(state, effect) {
      const [victim] = effect.chosen;
      if (victim) return cards(state.players[victim.player], state.players[victim.player].hand);
      return opponents(state, effect)
        .filter((p) => p.hand.length > 0)
        .map((p) => ({ player: p.id }));
    },
    hit(state, effect, target) {
      const victim = state.players[target.player];
      if (target.cardId === undefined) {
        effect.chooser = victim.id;
        log(state, 'effet', effect.player, `oblige ${victim.name} à défausser ${plural(effect.value, 'carte')}.`);
        return;
      }
      const card = takeFrom(victim.hand, target.cardId);
      victim.discard.push(card);
      log(state, 'effet', victim.id, `défausse ${cardTitle(card)}.`);
    },
  },
  recuperer: {
    picks: (n) => n,
    targets: (state, effect) => cards(state.players[effect.player], state.players[effect.player].discard),
    hit(state, effect, target) {
      const player = state.players[effect.player];
      const card = takeFrom(player.discard, target.cardId!);
      player.hand.push(card);
      log(state, 'effet', player.id, `reprend ${cardTitle(card)} de sa défausse.`);
    },
  },
  reveler: {
    picks: (n) => n,
    targets: (state, effect) => tiles(state.players[effect.player], (s) => !s.known && !s.tricolor),
    hit(state, effect, target) {
      const slot = slotAt(state, target);
      slot.known = slot.marker;
      log(state, 'effet', effect.player, `révèle son marqueur ${target.slot! + 1} : ${slot.marker}.`);
    },
  },
  piocher: {
    picks: () => 1,
    // Plus personne ne pioche après l'Apocalypse.
    targets: (state, effect) => (state.apocalypse ? [] : withDeck(state, effect)),
    hit(state, effect, target) {
      const victim = state.players[target.player];
      const stolen = takeTop(victim, effect.value);
      state.players[effect.player].hand.push(...stolen);
      log(state, 'effet', effect.player, `prend ${plural(stolen.length, 'carte')} dans la pioche de ${victim.name}.`);
    },
  },
  reparer: {
    picks: (n) => n,
    targets: (state, effect) => cards(state.players[effect.player], state.players[effect.player].destroyed),
    hit(state, effect, target) {
      const player = state.players[effect.player];
      const card = takeFrom(player.destroyed, target.cardId!);
      player.hand.push(card);
      log(state, 'effet', player.id, `reprend ${cardTitle(card)} de sa pile détruite.`);
    },
  },
  echanger: swapEffect(alive, true),
  'joker-echange': swapEffect(opponents, false),
  annihiler: {
    picks: () => 1,
    targets: (state, effect) =>
      opponents(state, effect)
        .filter((p) => activeSlots(p).length > state.config.minMarkers)
        .flatMap((p) => tiles(p, () => true)),
    hit(state, effect, target) {
      const victim = state.players[target.player];
      const slot = slotAt(state, target);
      takeCard(victim, slot);
      slot.removed = true;
      log(state, 'effet', effect.player, `annihile l'emplacement ${target.slot! + 1} de ${victim.name}.`);
    },
  },
  inverser: {
    picks: () => 1,
    targets: (state) => alive(state).map((p) => ({ player: p.id })),
    hit(state, effect, target) {
      const chosen = state.players[target.player];
      [chosen.hand, chosen.discard] = [chosen.discard, chosen.hand];
      log(state, 'effet', effect.player, `inverse la main et la défausse de ${chosen.name}.`);
    },
  },
  'joker-rejouer': {
    now(state, player) {
      state.extraTurn = true;
      log(state, 'effet', player.id, 'rejouera un tour.');
    },
  },
  'joker-tricolore': {
    picks: () => 2,
    targets(state, effect) {
      const own = tiles(state.players[effect.player], (s) => !s.tricolor);
      const [first] = effect.chosen;
      if (first) return own.filter((t) => adjacent(t.slot!, first.slot!));
      return own.filter((t) => own.some((other) => adjacent(t.slot!, other.slot!)));
    },
    hit(state, effect, target) {
      slotAt(state, target).tricolor = true;
      log(state, 'effet', effect.player, `rend son emplacement ${target.slot! + 1} tricolore.`);
    },
  },
};

/** Déclenche l'effet d'une carte réussie. S'il faut des cibles, `state.effect` est rempli. */
export function triggerEffect(state: GameState, player: Player, card: Card): void {
  const effect = EFFECTS[card.kind];
  const value = card.value === 'aleatoire' ? 1 + Math.floor(random(state) * 3) : (card.value ?? 1);
  if (card.value === 'aleatoire') log(state, 'effet', player.id, `tire une valeur au hasard : ${value}.`);
  if ('now' in effect) return effect.now(state, player);
  state.effect = { kind: card.kind, player: player.id, chooser: player.id, value, left: effect.picks(value), chosen: [] };
  settle(state);
}

export function effectTargets(state: GameState): Target[] {
  if (!state.effect) return [];
  const effect = EFFECTS[state.effect.kind];
  return 'now' in effect ? [] : effect.targets(state, state.effect);
}

export function chooseTarget(state: GameState, target: Target): void {
  const pending = state.effect;
  if (!pending) throw new Error("Aucun effet n'est en cours");
  const effect = EFFECTS[pending.kind];
  const valid = effectTargets(state).some((t) => t.player === target.player && t.slot === target.slot && t.cardId === target.cardId);
  if ('now' in effect || !valid) throw new Error('Cette cible est impossible');
  effect.hit(state, pending, target);
  pending.chosen.push(target);
  pending.left--;
  settle(state);
}

/** L'effet s'arrête quand toutes les cibles sont choisies ou qu'il n'en reste aucune. */
function settle(state: GameState): void {
  if (state.effect && (state.effect.left === 0 || effectTargets(state).length === 0)) state.effect = null;
}
