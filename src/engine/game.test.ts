import { describe, expect, it } from 'vitest';
import { activeSlots, dominant } from './board';
import { chooseAction, slotOdds } from './bots';
import { buildDeck } from './cards';
import { actor, apply, createGame, step } from './game';
import { emptySummary, playOut, simulateInto } from './simulate';
import {
  COLORS,
  DEFAULT_CONFIG,
  type Card,
  type CardColor,
  type CardKind,
  type CardValue,
  type Color,
  type Config,
  type GameState,
} from './types';

const LAYOUT: Color[] = ['rouge', 'rouge', 'rouge', 'vert', 'vert', 'vert', 'bleu', 'bleu', 'bleu'];
const config = (over: Partial<Config> = {}): Config => ({
  ...DEFAULT_CONFIG,
  controllers: ['equilibre', 'equilibre', 'equilibre'],
  effects: false,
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
  const card: Card = { id: `test-${serial++}`, color, kind: 'piocher', value: 1 };
  state.players[state.current].hand.push(card);
  apply(state, { type: 'poser', cardId: card.id, slot, attack });
}

/** Remplit le plateau du joueur, sauf les emplacements donnés. */
function fill(state: GameState, player: number, except: number[]): void {
  state.players[player].board.forEach((slot, i) => {
    if (!except.includes(i)) slot.card = { id: `fill-${player}-${i}`, color: 'rouge', kind: 'piocher', value: 1 };
  });
}

describe('mise en place', () => {
  it('donne 5 cartes en main et 9 marqueurs à chacun', () => {
    const state = started();
    for (const p of state.players) {
      expect(p.hand).toHaveLength(5);
      expect(p.deck).toHaveLength(37);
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
    const board = LAYOUT.map((c, i) => ({ excluded: [], foreign: false, known: i < 6 ? c : null }));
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
      for (const effects of [true, false]) {
        for (let seed = 0; seed < 40; seed++) {
          const kinds = ['equilibre', 'hasard', 'agressif', 'prudent'] as const;
          const state = playOut(createGame(config({ controllers: kinds.slice(0, count), effects }), seed));
          expect(state.winners.length).toBeGreaterThan(0);
          const ids = state.players.flatMap((p) =>
            [...p.deck, ...p.hand, ...p.discard, ...p.destroyed, ...p.board.flatMap((s) => s.card ?? [])].map((c) => c.id),
          );
          expect(ids).toHaveLength(42 * count);
          expect(new Set(ids).size).toBe(42 * count);
          for (const p of state.players) {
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

describe('paquet', () => {
  it('contient 13 cartes par couleur et 3 jokers', () => {
    const deck = buildDeck(0);
    const count = (color: CardColor) => deck.filter((c) => c.color === color).length;
    expect(deck).toHaveLength(42);
    expect([...COLORS.map(count), count('joker')]).toEqual([13, 13, 13, 3]);
  });

  it('Détruire : valeur 3 bleue, aucune bleue dans les valeurs 2', () => {
    const family = buildDeck(0).filter((c) => c.kind === 'detruire');
    const colors = (value: CardValue) => family.filter((c) => c.value === value).map((c) => c.color);
    expect(colors(1)).toEqual(['rouge', 'vert', 'bleu']);
    expect(colors(2)).toEqual(['rouge', 'vert']);
    expect(colors(3)).toEqual(['bleu']);
  });
});

describe('effets', () => {
  /** Le joueur 0 réussit la carte voulue sur l'emplacement 0 (rouge). */
  function trigger(state: GameState, kind: CardKind, value: CardValue = null, color: CardColor = 'rouge'): void {
    const card: Card = { id: `test-${serial++}`, kind, value, color };
    state.players[0].hand.push(card);
    apply(state, { type: 'poser', cardId: card.id, slot: 0 });
  }
  const aim = (state: GameState, player: number, slot?: number) =>
    apply(state, { type: 'cibler', target: { player, slot } });
  const aimCard = (state: GameState, player: number, card: Card) =>
    apply(state, { type: 'cibler', target: { player, cardId: card.id } });
  const withEffects = (over: Partial<Config> = {}) => started({ effects: true, ...over });

  it('Détruire envoie le dessus de la pioche adverse dans sa pile détruite', () => {
    const state = withEffects();
    trigger(state, 'detruire', 2);
    expect(state.phase).toBe('effet');
    expect(() => aim(state, 0)).toThrow();
    aim(state, 1);
    expect([state.players[1].deck.length, state.players[1].destroyed.length]).toEqual([35, 2]);
    expect([state.phase, state.step, state.current]).toEqual(['jeu', 'choix', 0]);
  });

  it("Infliger : l'adversaire choisit ses cartes et ne peut pas refuser", () => {
    const state = withEffects();
    trigger(state, 'infliger', 2);
    aim(state, 2);
    expect(actor(state)).toBe(2);
    expect(() => apply(state, { type: 'passer' })).toThrow();
    const [first, , third] = state.players[2].hand;
    aimCard(state, 2, third);
    aimCard(state, 2, first);
    expect(state.players[2].discard).toEqual([third, first]);
    expect([state.phase, actor(state)]).toEqual(['jeu', 0]);
  });

  it('un effet sans cible possible est ignoré, et on peut renoncer à un effet', () => {
    const state = withEffects();
    trigger(state, 'recuperer', 1);
    expect(state.phase).toBe('jeu');
    const other = withEffects();
    trigger(other, 'infliger', 3);
    apply(other, { type: 'passer' });
    expect([other.phase, other.current]).toEqual(['jeu', 0]);
  });

  it('un échec ne déclenche rien', () => {
    const state = withEffects();
    trigger(state, 'piocher', 3, 'bleu');
    expect(state.players[0].hand).toHaveLength(5);
  });

  it('Récupérer et Réparer reprennent en main les cartes choisies', () => {
    for (const [kind, pile] of [['recuperer', 'discard'], ['reparer', 'destroyed']] as const) {
      const state = withEffects();
      const player = state.players[0];
      player[pile] = player.deck.splice(0, 4);
      const [, second, , fourth] = player[pile];
      trigger(state, kind, 2);
      aimCard(state, 0, fourth);
      aimCard(state, 0, second);
      expect(player.hand.slice(-2)).toEqual([fourth, second]);
      expect(player[pile]).toHaveLength(2);
      expect(state.phase).toBe('jeu');
    }
  });

  it("Piocher prend le dessus de la pioche d'un adversaire", () => {
    const state = withEffects();
    const top = state.players[1].deck.slice(-3);
    trigger(state, 'piocher', 3);
    aim(state, 1);
    expect(state.players[0].hand.slice(-3)).toEqual(top);
    expect(state.players[1].deck).toHaveLength(34);
  });

  it('Révéler montre la couleur', () => {
    const state = withEffects();
    trigger(state, 'reveler', 1);
    aim(state, 0, 4);
    expect(state.players[0].board[4].known).toBe('vert');
  });

  it('Échanger croise deux marqueurs, que chacun connaît alors', () => {
    const state = withEffects();
    trigger(state, 'echanger');
    aim(state, 0, 1);
    expect(() => aim(state, 0, 2)).toThrow();
    aim(state, 1, 8);
    expect(state.players[0].board[1]).toMatchObject({ marker: 'bleu', known: 'bleu' });
    expect(state.players[1].board[8]).toMatchObject({ marker: 'rouge', known: 'rouge' });
    const odds = slotOdds(state.players[0].board, state.players[0].departed);
    expect(odds[1].bleu).toBe(1);
    expect(odds.every((o) => Math.abs(o.rouge + o.vert + o.bleu - 1) < 1e-9)).toBe(true);
    // Emplacement 0 trouvé et marqueur 1 parti : il reste 1 rouge pour 7 emplacements.
    expect(odds[2].rouge).toBeCloseTo(1 / 7);
  });

  it('Annihiler respecte le minimum de 3 marqueurs', () => {
    const state = withEffects();
    for (let i = 0; i < 6; i++) state.players[1].board[i].removed = true;
    trigger(state, 'annihiler');
    expect(() => aim(state, 1, 8)).toThrow();
    aim(state, 2, 8);
    expect(state.players[2].board[8].removed).toBe(true);
  });

  it('Inverser une défausse vide fait repiocher au tour suivant', () => {
    const state = withEffects();
    trigger(state, 'inverser');
    aim(state, 1);
    expect(state.players[1].hand).toHaveLength(0);
    apply(state, { type: 'passer' });
    expect(state.current).toBe(1);
    expect(state.players[1].hand).toHaveLength(5);
  });

  it('les jokers réussissent partout, sans révéler le marqueur', () => {
    const state = withEffects();
    trigger(state, 'joker-rejouer', null, 'joker');
    expect(state.players[0].score).toBe(1);
    expect(state.players[0].board[0].known).toBeNull();
    apply(state, { type: 'passer' });
    expect([state.current, state.turn, state.cardsThisTurn]).toEqual([0, 2, 0]);
    play(state, 'rouge', 1);
    apply(state, { type: 'passer' }); // renonce à l'effet de Piocher
    apply(state, { type: 'passer' });
    expect(state.current).toBe(1);
  });

  it('le joker tricolore ouvre deux tuiles voisines à toutes les couleurs', () => {
    const state = withEffects();
    trigger(state, 'joker-tricolore', null, 'joker');
    aim(state, 0, 4);
    expect(() => aim(state, 0, 8)).toThrow();
    aim(state, 0, 5);
    play(state, 'rouge', 4);
    expect(state.players[0].score).toBe(3);
  });

  it("une carte à usage unique est détruite après son effet, pas après un échec", () => {
    const state = withEffects();
    trigger(state, 'echanger');
    apply(state, { type: 'passer' });
    const player = state.players[0];
    fill(state, 0, [0, 8]);
    player.board[1].card = { id: 'rate', kind: 'annihiler', color: 'vert', value: null };
    state.current = 0;
    play(state, 'rouge', 8);
    expect(player.destroyed.map((c) => c.kind)).toEqual(['echanger']);
    expect(player.discard.map((c) => c.id)).toContain('rate');
  });

  it("l'effet de la carte qui remplit le plateau se résout avant le Drame", () => {
    const state = withEffects();
    fill(state, 0, [0]);
    trigger(state, 'detruire', 1);
    expect(state.phase).toBe('effet');
    aim(state, 1);
    expect(state.phase).toBe('drame');
  });
});
