import { freeSlots, removableSlots } from './board';
import { effectTargets } from './effects';
import { actor, attackTarget, markerSet, nextHitPoints } from './game';
import { pick, random, shuffle, type HasRng } from './rng';
import {
  COLORS,
  type Action,
  type BotKind,
  type Card,
  type CardKind,
  type Color,
  type GameState,
  type Player,
  type Slot,
  type Target,
} from './types';

/** Ce qu'un joueur sait d'un de ses emplacements : jamais la couleur du marqueur. */
type SlotKnowledge = Pick<Slot, 'excluded' | 'known' | 'foreign'>;
type Odds = Record<Color, number>;

/**
 * Toutes les façons de répartir 3 rouges, 3 verts et 3 bleus sur 9 emplacements (1680).
 * Chaque emplacement vaut 1, 2 ou 4 (un bit par couleur) pour filtrer vite en simulation.
 */
const LAYOUTS: Uint8Array[] = (() => {
  const out: Uint8Array[] = [];
  const left = COLORS.map(() => 3);
  const current = new Uint8Array(9);
  const visit = (slot: number) => {
    if (slot === 9) {
      out.push(current.slice());
      return;
    }
    left.forEach((count, color) => {
      if (count === 0) return;
      left[color]--;
      current[slot] = 1 << color;
      visit(slot + 1);
      left[color]++;
    });
  };
  visit(0);
  return out;
})();

const bit = (color: Color): number => 1 << COLORS.indexOf(color);

/**
 * Probabilité de chaque couleur sur chaque emplacement, d'après les essais passés.
 * Les 9 marqueurs d'origine comptent 3 de chaque couleur ; ceux partis par échange sont visibles.
 */
export function slotOdds(board: SlotKnowledge[], departed: Color[] = []): Odds[] {
  const native = board.flatMap((slot, i) => (slot.foreign ? [] : [i]));
  const allowed = [
    ...native.map((i) => {
      const { known, excluded } = board[i];
      return known ? bit(known) : excluded.reduce((mask, color) => mask & ~bit(color), 0b111);
    }),
    ...departed.map(bit),
  ];
  // counts[marqueur d'origine * 5 + bit de la couleur]
  const counts = new Uint16Array(9 * 5);
  let total = 0;
  layouts: for (const layout of LAYOUTS) {
    for (let i = 0; i < 9; i++) if ((layout[i] & allowed[i]) === 0) continue layouts;
    total++;
    for (let i = 0; i < 9; i++) counts[i * 5 + layout[i]]++;
  }
  return board.map((slot, i) => {
    const n = native.indexOf(i);
    const odds = (color: Color) => (n < 0 ? Number(slot.known === color) : counts[n * 5 + bit(color)] / total);
    return { rouge: odds('rouge'), vert: odds('vert'), bleu: odds('bleu') };
  });
}

/** Chance de réussite minimale pour rejouer après une réussite, alors qu'on pourrait s'arrêter. */
const CONTINUE_THRESHOLD: Record<Exclude<BotKind, 'hasard'>, number> = {
  prudent: 0.7,
  equilibre: 0.4,
  agressif: 0.3,
};

/** Intérêt de chaque effet, pour départager des cartes aux chances proches. */
const EFFECT_WEIGHT: Record<CardKind, number> = {
  detruire: 1,
  infliger: 2,
  recuperer: 3,
  reveler: 3,
  piocher: 2,
  reparer: 2,
  echanger: 2,
  annihiler: 2,
  inverser: 1,
  'joker-echange': 1,
  'joker-rejouer': 4,
  'joker-tricolore': 4,
};

interface Move {
  card: Card;
  slot: number;
  chance: number;
  appeal: number;
}

const certainty = (odds: Odds): number => Math.max(...COLORS.map((c) => odds[c]));

/** Garde les éléments au meilleur score, puis en tire un au hasard. */
function pickBest<T>(source: HasRng, items: T[], score: (item: T) => number): T {
  const scores = items.map(score);
  const best = Math.max(...scores);
  return pick(source, items.filter((_, i) => scores[i] >= best - 1e-9));
}

function bestMove(state: GameState, player: Player, free: number[]): Move {
  const odds = slotOdds(player.board, player.departed);
  const moves = free.flatMap((slot) =>
    player.hand.map((card): Move => {
      const joker = card.color === 'joker';
      const chance = joker || player.board[slot].tricolor ? 1 : odds[slot][card.color as Color];
      // Un joker se garde pour un emplacement incertain.
      const cost = joker ? 0.1 + certainty(odds[slot]) / 10 : 0;
      return { card, slot, chance, appeal: chance * (1 + EFFECT_WEIGHT[card.kind] / 40) - cost };
    }),
  );
  return pickBest(state, moves, (m) => m.appeal);
}

/** Choisit une cible avec les seules informations visibles par le joueur. */
function chooseEffectTarget(state: GameState, player: Player): Target {
  const targets = effectTargets(state);
  const kind = state.effect!.kind;
  const odds = slotOdds(player.board, player.departed);
  const slotOf = (t: Target) => state.players[t.player].board[t.slot!];
  const score = (t: Target): number => {
    const owner = state.players[t.player];
    const rival = owner.score;
    if (t.cardId !== undefined) {
      const card = [...owner.hand, ...owner.discard, ...owner.destroyed].find((c) => c.id === t.cardId)!;
      const worth = EFFECT_WEIGHT[card.kind] + (card.color === 'joker' ? 5 : 0);
      return kind === 'infliger' ? -worth : worth;
    }
    switch (kind) {
      case 'reveler':
        return (slotOf(t).card ? 0 : 1) - certainty(odds[t.slot!]);
      case 'joker-tricolore':
        return -certainty(odds[t.slot!]);
      case 'annihiler':
        return rival + (slotOf(t).known ? 0.5 : 0);
      case 'echanger':
        // Recevoir un marqueur visible à la place d'un inconnu.
        return owner.id === player.id ? 1000 - certainty(odds[t.slot!]) : -rival;
      case 'inverser':
        if (owner.id === player.id) return owner.discard.length > owner.hand.length + 3 ? 1000 : -1000;
        return owner.hand.length - owner.discard.length;
      default:
        return rival;
    }
  };
  return pickBest(state, targets, score);
}

/**
 * Choisit l'action du joueur attendu. Un siège humain (partie terminée automatiquement)
 * est joué par le bot équilibré. Modifie seulement le générateur aléatoire de l'état.
 */
export function chooseAction(state: GameState): Action {
  const id = actor(state);
  if (id === null) throw new Error('La partie est finie');
  const player = state.players[id];
  const kind: BotKind = player.controller === 'humain' ? 'equilibre' : player.controller;

  if (state.phase === 'preparation') return { type: 'placer', markers: shuffle(state, markerSet()) };

  if (state.phase === 'effet') {
    const target = kind === 'hasard' ? pick(state, effectTargets(state)) : chooseEffectTarget(state, player);
    return { type: 'cibler', target };
  }

  if (state.phase === 'drame') {
    const slots = removableSlots(player);
    if (kind === 'hasard') return { type: 'retirer', slot: pick(state, slots) };
    // Garder les emplacements déjà connus et sacrifier le plus incertain.
    const odds = slotOdds(player.board, player.departed);
    const value = (slot: number) => (player.board[slot].tricolor ? 2 : certainty(odds[slot]));
    return { type: 'retirer', slot: pickBest(state, slots, (slot) => -value(slot)) };
  }

  const free = freeSlots(player);
  const target = attackTarget(state);
  if (kind === 'hasard') {
    if (state.step === 'choix' && random(state) < 0.5) return { type: 'passer' };
    const attack = target !== null && random(state) < 0.5;
    return { type: 'poser', cardId: pick(state, player.hand).id, slot: pick(state, free), attack };
  }

  const { card, slot, chance } = bestMove(state, player, free);
  const forPoints = chance * nextHitPoints(state);
  const forAttack = target ? chance - (1 - chance) : -Infinity;
  const attack = target !== null && (kind === 'agressif' || forAttack > forPoints);
  if (state.step === 'choix') {
    const worthwhile = kind === 'agressif' || Math.max(forPoints, forAttack) > 0;
    if (chance < CONTINUE_THRESHOLD[kind] || !worthwhile) return { type: 'passer' };
  }
  return { type: 'poser', cardId: card.id, slot, attack };
}
