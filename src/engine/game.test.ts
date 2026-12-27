import { describe, expect, it, vi } from 'vitest';
import { chooseAction, slotOdds } from './bots';
import { activeSlots, apply, createGame, dominant, step } from './game';
import { EFFECTS } from './effects';
import { emptySummary, playOut, simulateInto } from './simulate';
import { DEFAULT_CONFIG, type Card, type Color, type Config, type GameState } from './types';

const LAYOUT: Color[] = ['rouge', 'rouge', 'rouge', 'vert', 'vert', 'vert', 'bleu', 'bleu', 'bleu'];
const config = (over: Partial<Config> = {}): Config => ({
  ...DEFAULT_CONFIG,
  controllers: ['equilibre', 'equilibre', 'equilibre'],
  ...over,
});

function started(over: Partial<Config> = {}): GameState {
  const state = createGame(config(over), 1);
  while (state.phase === 'preparation') apply(state, { type: 'placer', markers: LAYOUT });
  return state;
}

/** Pose une carte de la couleur voulue, ajoutée à la main pour le test. */
let serial = 0;
function play(state: GameState, color: Color, slot: number, attack = false): void {
  const card: Card = { id: `test-${serial++}`, color, effect: 'a-definir' };
  state.players[state.current].hand.push(card);
  apply(state, { type: 'poser', cardId: card.id, slot, attack });
}

/** Remplit le plateau du joueur, sauf les emplacements donnés. */
function fill(state: GameState, player: number, except: number[]): void {
  state.players[player].board.forEach((slot, i) => {
    if (!except.includes(i)) slot.card = { id: `fill-${player}-${i}`, color: 'rouge', effect: 'a-definir' };
  });
}

describe('mise en place', () => {
  it('donne 5 cartes en main et 9 marqueurs à chacun', () => {
    const state = started();
    for (const p of state.players) {
      expect(p.hand).toHaveLength(5);
      expect(p.deck).toHaveLength(25);
      expect(p.board.map((s) => s.marker)).toEqual(LAYOUT);
    }
  });

  it('refuse une répartition autre que 3/3/3', () => {
    const state = createGame(config(), 1);
    expect(() => apply(state, { type: 'placer', markers: Array(9).fill('rouge') })).toThrow();
  });
});

describe('tour de jeu', () => {
  it('rapporte 1 point puis 2, avec le choix de continuer après chaque réussite', () => {
    const state = started();
    play(state, 'rouge', 0);
    expect([state.players[0].score, state.current, state.step]).toEqual([1, 0, 'choix']);
    play(state, 'rouge', 1);
    expect(state.players[0].score).toBe(3);
    apply(state, { type: 'passer' });
    expect(state.current).toBe(1);
  });

  it("un échec avant la réussite n'en change pas la valeur", () => {
    const state = started();
    play(state, 'bleu', 0);
    play(state, 'rouge', 1);
    expect(state.players[0].score).toBe(1);
  });

  it('un échec oblige à reposer, 3 cartes au maximum', () => {
    const state = started();
    play(state, 'bleu', 0);
    expect([state.current, state.step]).toEqual([0, 'obligatoire']);
    expect(() => apply(state, { type: 'passer' })).toThrow();
    play(state, 'bleu', 1);
    expect(state.current).toBe(0);
    play(state, 'bleu', 2);
    expect(state.current).toBe(1);
    expect(state.players[0].score).toBe(0);
    expect(state.players[0].hand).toHaveLength(5);
  });

  it('une attaque réussie retire 1 point au dominant et ne rapporte rien', () => {
    const state = started();
    state.players[2].score = 5;
    play(state, 'rouge', 0);
    play(state, 'rouge', 1, true);
    expect(state.players.map((p) => p.score)).toEqual([1, 0, 4]);
  });

  it("une attaque ratée retire 1 point à l'attaquant, qui doit reposer une carte", () => {
    const state = started();
    state.players[2].score = 5;
    play(state, 'rouge', 0);
    play(state, 'bleu', 1, true);
    expect(state.players.map((p) => p.score)).toEqual([0, 0, 5]);
    expect([state.current, state.step]).toEqual([0, 'obligatoire']);
  });

  it("on n'attaque ni avant une réussite, ni à égalité en tête, ni quand l'option est coupée", () => {
    const state = started();
    state.players[2].score = 5;
    expect(() => play(state, 'rouge', 0, true)).toThrow();
    play(state, 'rouge', 0);
    state.players[1].score = 5;
    expect(dominant(state)).toBeNull();
    expect(() => play(state, 'rouge', 1, true)).toThrow();
    const off = started({ strikesPerTurn: 0 });
    off.players[2].score = 5;
    play(off, 'rouge', 0);
    expect(() => play(off, 'rouge', 1, true)).toThrow();
  });

  it("l'effet de la carte se déclenche seulement si la couleur correspond", () => {
    const effect = vi.spyOn(EFFECTS['a-definir'], 'apply');
    const state = started();
    play(state, 'bleu', 0);
    expect(effect).not.toHaveBeenCalled();
    play(state, 'rouge', 1);
    expect(effect).toHaveBeenCalledWith(state, 0, 1);
    effect.mockRestore();
  });

  it('step ne modifie pas l’état de départ', () => {
    const state = started();
    const before = structuredClone(state);
    step(state, { type: 'poser', cardId: state.players[0].hand[0].id, slot: 0 });
    expect(state).toEqual(before);
  });
});

describe('Drames', () => {
  it('remplir son plateau finit le tour, vide le plateau et fait perdre un marqueur aux autres', () => {
    const state = started();
    fill(state, 0, [8]);
    play(state, 'rouge', 8); // échec, mais le Drame arrête le tour
    expect(state.phase).toBe('drame');
    expect(state.queue).toEqual([1, 2]);
    expect(state.drameCounter).toBe(5);
    apply(state, { type: 'retirer', slot: 0 });
    apply(state, { type: 'retirer', slot: 4 });
    expect(state.players.map((p) => activeSlots(p).length)).toEqual([9, 8, 8]);
    expect(state.players[0].board.every((s) => !s.card)).toBe(true);
    expect([state.phase, state.current]).toEqual(['jeu', 1]);
  });

  it('ne descend jamais sous 3 marqueurs', () => {
    const state = started();
    for (let i = 0; i < 6; i++) state.players[1].board[i].removed = true;
    fill(state, 0, [8]);
    play(state, 'bleu', 8);
    expect(state.queue).toEqual([2]);
  });

  it('un plateau rempli par une perte de marqueur ne provoque pas de Drame et se vide', () => {
    const state = started({ controllers: ['equilibre', 'equilibre'] });
    fill(state, 0, [8]);
    fill(state, 1, [3]);
    play(state, 'bleu', 8);
    apply(state, { type: 'retirer', slot: 3 });
    expect(state.dramesTotal).toBe(1);
    expect(state.blockedBoards).toBe(1);
    expect(state.players[1].board.every((s) => !s.card)).toBe(true);
  });
});

describe('fin de partie', () => {
  it('un joueur sans carte est éliminé et le dernier en jeu gagne malgré les points', () => {
    const state = started({ controllers: ['equilibre', 'equilibre'] });
    state.players[0].deck = [];
    state.players[0].hand = [];
    state.players[0].score = 9;
    play(state, 'rouge', 0);
    expect(state.endReason).toBe('eradication');
    expect(state.winners).toEqual([1]);
  });

  it("l'Apocalypse vide les plateaux et donne autant de cartes que d'emplacements", () => {
    const state = started({ dramesPerPlayer: 1, controllers: ['equilibre', 'equilibre'] });
    state.drameCounter = 1;
    fill(state, 0, [8]);
    play(state, 'bleu', 8);
    apply(state, { type: 'retirer', slot: 0 });
    expect(state.apocalypse).toBe(true);
    expect(state.players.map((p) => p.hand.length)).toEqual([9, 8]);
    playOut(state);
    expect(state.endReason).toBe('apocalypse');
    expect(state.dramesTotal).toBe(1);
  });

  it("l'option de fin immédiate arrête la partie à l'Apocalypse", () => {
    const state = started({ apocalypse: 'fin-immediate' });
    state.drameCounter = 1;
    fill(state, 0, [8]);
    play(state, 'bleu', 8);
    while (state.phase === 'drame') apply(state, chooseAction(state));
    expect(state.phase).toBe('fin');
    expect(state.winners).toEqual([0]);
  });
});

describe('bots', () => {
  it('déduit les couleurs restantes', () => {
    const board = LAYOUT.map((c, i) => ({ excluded: [], known: i < 6 ? c : null }));
    expect(slotOdds(board)[8]).toEqual({ rouge: 0, vert: 0, bleu: 1 });
  });

  it("ne dépend pas des marqueurs cachés : sa décision est la même s'ils changent", () => {
    const state = started();
    const swapped = structuredClone(state);
    swapped.players[0].board.forEach((s, i) => (s.marker = LAYOUT[8 - i]));
    expect(chooseAction(swapped)).toEqual(chooseAction(state));
  });

  it('termine toutes les parties sans perdre de carte ni passer sous 0 point', () => {
    for (const count of [2, 3, 4]) {
      for (const strikesPerTurn of [0, 1, 2]) {
        for (let seed = 0; seed < 25; seed++) {
          const kinds = ['equilibre', 'hasard', 'agressif', 'prudent'] as const;
          const state = playOut(createGame(config({ controllers: kinds.slice(0, count), strikesPerTurn }), seed));
          expect(state.winners.length).toBeGreaterThan(0);
          for (const p of state.players) {
            const onBoard = p.board.filter((s) => s.card).length;
            expect(p.deck.length + p.hand.length + p.discard.length + onBoard).toBe(30);
            expect(p.score).toBeGreaterThanOrEqual(0);
            expect(activeSlots(p).length).toBeGreaterThanOrEqual(3);
          }
        }
      }
    }
  });

  it('la même graine rejoue la même partie, et réfléchir bat le hasard', () => {
    expect(playOut(createGame(config(), 7))).toEqual(playOut(createGame(config(), 7)));
    const duel = config({ controllers: ['equilibre', 'hasard'] });
    const summary = emptySummary(duel);
    for (let seed = 0; seed < 100; seed++) simulateInto(summary, duel, seed);
    expect(summary.seats[0].wins).toBeGreaterThan(80);
  });
});
