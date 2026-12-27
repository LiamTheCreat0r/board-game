import { actor, attackTarget, freeSlots, markerSet, nextHitPoints, removableSlots } from './game';
import { pick, random, shuffle, type HasRng } from './rng';
import { COLORS, type Action, type BotKind, type Card, type Color, type GameState, type Slot } from './types';

/** Ce qu'un joueur sait d'un de ses emplacements : jamais la couleur du marqueur. */
type SlotKnowledge = Pick<Slot, 'excluded' | 'known'>;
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

/** Probabilité de chaque couleur sur chaque emplacement, d'après les essais passés. */
export function slotOdds(board: SlotKnowledge[]): Odds[] {
  const allowed = board.map((slot) =>
    slot.known ? bit(slot.known) : slot.excluded.reduce((mask, color) => mask & ~bit(color), 0b111),
  );
  // counts[emplacement * 5 + bit de la couleur]
  const counts = new Uint16Array(9 * 5);
  let total = 0;
  layouts: for (const layout of LAYOUTS) {
    for (let i = 0; i < 9; i++) if ((layout[i] & allowed[i]) === 0) continue layouts;
    total++;
    for (let i = 0; i < 9; i++) counts[i * 5 + layout[i]]++;
  }
  return board.map((_, i) => ({
    rouge: counts[i * 5 + bit('rouge')] / total,
    vert: counts[i * 5 + bit('vert')] / total,
    bleu: counts[i * 5 + bit('bleu')] / total,
  }));
}

/** Chance de réussite minimale pour rejouer après une réussite, alors qu'on pourrait s'arrêter. */
const CONTINUE_THRESHOLD: Record<Exclude<BotKind, 'hasard'>, number> = {
  prudent: 0.7,
  equilibre: 0.4,
  agressif: 0.3,
};

interface Move {
  card: Card;
  slot: number;
  chance: number;
}

function bestMove(source: HasRng, hand: Card[], board: SlotKnowledge[], free: number[]): Move {
  const odds = slotOdds(board);
  const moves = free.flatMap((slot) => hand.map((card): Move => ({ card, slot, chance: odds[slot][card.color] })));
  const best = Math.max(...moves.map((m) => m.chance));
  return pick(source, moves.filter((m) => m.chance >= best - 1e-9));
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

  if (state.phase === 'drame') {
    const slots = removableSlots(player);
    if (kind === 'hasard') return { type: 'retirer', slot: pick(state, slots) };
    // Garder les emplacements déjà connus et sacrifier le plus incertain.
    const odds = slotOdds(player.board);
    const certainty = (slot: number) => Math.max(...COLORS.map((c) => odds[slot][c]));
    const lowest = Math.min(...slots.map(certainty));
    return { type: 'retirer', slot: pick(state, slots.filter((s) => certainty(s) <= lowest + 1e-9)) };
  }

  const free = freeSlots(player);
  const target = attackTarget(state);
  if (kind === 'hasard') {
    if (state.step === 'choix' && random(state) < 0.5) return { type: 'passer' };
    const attack = target !== null && random(state) < 0.5;
    return { type: 'poser', cardId: pick(state, player.hand).id, slot: pick(state, free), attack };
  }

  const { card, slot, chance } = bestMove(state, player.hand, player.board, free);
  const forPoints = chance * nextHitPoints(state);
  const forAttack = target ? chance - (1 - chance) : -Infinity;
  const attack = target !== null && (kind === 'agressif' || forAttack > forPoints);
  if (state.step === 'choix') {
    const worthwhile = kind === 'agressif' || Math.max(forPoints, forAttack) > 0;
    if (chance < CONTINUE_THRESHOLD[kind] || !worthwhile) return { type: 'passer' };
  }
  return { type: 'poser', cardId: card.id, slot, attack };
}
