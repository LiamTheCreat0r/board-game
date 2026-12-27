import { chooseAction } from './bots';
import { apply, createGame } from './game';
import type { BotKind, Config, GameState } from './types';

export function playOut(state: GameState): GameState {
  while (state.phase !== 'fin') apply(state, chooseAction(state));
  return state;
}

export interface SeatSummary {
  controller: BotKind;
  /** Une égalité à n joueurs compte 1/n victoire. */
  wins: number;
  score: number;
  played: number;
  hits: number;
  strikes: number;
  strikeHits: number;
  drames: number;
  eliminated: number;
}

export interface Summary {
  games: number;
  turns: number;
  drames: number;
  ties: number;
  apocalypses: number;
  blockedBoards: number;
  seats: SeatSummary[];
}

/** Les sièges humains sont remplacés par le bot équilibré. */
export const botsOnly = (config: Config): Config => ({
  ...config,
  controllers: config.controllers.map((c) => (c === 'humain' ? 'equilibre' : c)),
});

export function emptySummary(config: Config): Summary {
  return {
    games: 0,
    turns: 0,
    drames: 0,
    ties: 0,
    apocalypses: 0,
    blockedBoards: 0,
    seats: botsOnly(config).controllers.map((controller) => ({
      controller: controller as BotKind,
      wins: 0,
      score: 0,
      played: 0,
      hits: 0,
      strikes: 0,
      strikeHits: 0,
      drames: 0,
      eliminated: 0,
    })),
  };
}

/** Joue une partie complète et l'ajoute au résumé. Le premier joueur tourne d'une partie à l'autre. */
export function simulateInto(summary: Summary, config: Config, seed: number): void {
  const game = createGame(botsOnly(config), seed);
  game.current = summary.games % game.players.length;
  playOut(game);
  summary.games++;
  summary.turns += game.turn;
  summary.drames += game.dramesTotal;
  summary.blockedBoards += game.blockedBoards;
  if (game.winners.length > 1) summary.ties++;
  if (game.endReason === 'apocalypse') summary.apocalypses++;
  game.players.forEach((player, i) => {
    const seat = summary.seats[i];
    if (game.winners.includes(i)) seat.wins += 1 / game.winners.length;
    seat.score += player.score;
    seat.played += player.stats.played;
    seat.hits += player.stats.hits;
    seat.strikes += player.stats.strikes;
    seat.strikeHits += player.stats.strikeHits;
    seat.drames += player.stats.drames;
    if (player.eliminated) seat.eliminated++;
  });
}
