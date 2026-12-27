import { DragDropProvider, PointerSensor } from '@dnd-kit/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { chooseAction } from '../engine/bots';
import { dominant, freeSlots, removableSlots } from '../engine/board';
import { CARD_INFO, cardText } from '../engine/cards';
import { effectTargets } from '../engine/effects';
import { actor, apply, attackTarget, canDecline, neighbour, nextHitPoints, step } from '../engine/game';
import { playOut } from '../engine/simulate';
import type { Action, Card, GameState, PendingEffect } from '../engine/types';
import { Board } from './Board';
import { CardFace, HandCard } from './CardView';
import { Confetti } from './Confetti';
import { CONTROLLER_LABEL } from './labels';
import { MarkerSetup } from './MarkerSetup';

const SPEEDS = [
  { label: 'Lent', delay: 1400 },
  { label: 'Normal', delay: 700 },
  { label: 'Rapide', delay: 180 },
  { label: 'Très rapide', delay: 25 },
];

const SLOT_ACTION: Partial<Record<GameState['phase'], string>> = {
  jeu: "Poser sur l'emplacement",
  drame: "Perdre l'emplacement",
  effet: "Choisir l'emplacement",
};

const waitsForHuman = (state: GameState): boolean => {
  const id = actor(state);
  return id !== null && state.players[id].controller === 'humain';
};

function advance(state: GameState, scope: 'action' | 'tour' | 'partie'): GameState {
  if (state.phase === 'fin') return state;
  const next = structuredClone(state);
  if (scope === 'partie') return playOut(next);
  do {
    if (waitsForHuman(next)) break;
    apply(next, chooseAction(next));
  } while (scope === 'tour' && next.phase !== 'fin' && next.turn === state.turn);
  return next;
}

/** Ce que le joueur humain doit choisir pour l'effet en cours. */
function effectPrompt(effect: PendingEffect): string {
  const more = effect.left > 1 ? ` (encore ${effect.left})` : '';
  switch (effect.kind) {
    case 'detruire':
      return `choisis à qui détruire ${effect.value} carte${effect.value > 1 ? 's' : ''} de pioche`;
    case 'infliger':
      return effect.chosen.length > 0 ? `choisis une carte à défausser${more}` : `choisis qui défausse ${effect.value}`;
    case 'piocher':
      return `choisis à qui prendre ${effect.value} carte${effect.value > 1 ? 's' : ''}`;
    case 'recuperer':
    case 'reparer':
      return `choisis une carte à reprendre${more}`;
    case 'reveler':
      return `choisis un de tes marqueurs à regarder${more}`;
    case 'inverser':
      return 'choisis qui échange sa main et sa défausse';
    case 'annihiler':
      return 'choisis la tuile adverse à supprimer';
    default:
      return effect.chosen.length > 0 ? 'choisis la deuxième tuile' : 'choisis la première tuile';
  }
}

function statusText(state: GameState, human: boolean): string {
  if (state.phase === 'fin') return state.log.at(-1)!.text;
  const name = state.players[actor(state)!].name;
  if (state.phase === 'preparation') return human ? 'Place tes marqueurs.' : `${name} place ses marqueurs.`;
  if (state.phase === 'drame') {
    return human ? 'Drame ! Choisis un de tes emplacements à perdre.' : `Drame ! ${name} doit perdre un emplacement.`;
  }
  if (state.effect) {
    const { name: card } = CARD_INFO[state.effect.kind];
    return human ? `${card} : ${effectPrompt(state.effect)}.` : `${name} choisit : ${card}.`;
  }
  if (!human) return `C'est à ${name}.`;
  if (state.step === 'choix') return 'Réussite ! Tu peux poser une autre carte ou terminer ton tour.';
  return state.cardsThisTurn === 0 ? 'À toi : pose une carte sur ton plateau.' : 'Raté : tu dois poser une autre carte.';
}

interface TableProps {
  game: GameState;
  onChange: React.Dispatch<React.SetStateAction<GameState>>;
  onNewGame(): void;
}

export function Table({ game, onChange, onNewGame }: TableProps) {
  const humanSeat = game.players.findIndex((p) => p.controller === 'humain');
  const human = humanSeat >= 0 ? game.players[humanSeat] : null;
  const [playing, setPlaying] = useState(human !== null);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [attack, setAttack] = useState(false);

  const over = game.phase === 'fin';
  const humanActs = waitsForHuman(game);
  const target = humanActs ? attackTarget(game) : null;
  const top = dominant(game);

  useEffect(() => {
    if (!playing || over || humanActs) return;
    const timer = setTimeout(() => onChange((g) => advance(g, 'action')), SPEEDS[speed].delay);
    return () => clearTimeout(timer);
  }, [game, playing, speed, over, humanActs, onChange]);

  const act = (action: Action) => {
    onChange((g) => step(g, action));
    setSelected(null);
    setAttack(false);
  };
  const canPlay = humanActs && game.phase === 'jeu';
  const playOn = (cardId: string, slot: number) => act({ type: 'poser', cardId, slot, attack: attack && target !== null });

  const targets = humanActs ? effectTargets(game) : [];

  const activeSlotsOf = (id: number): number[] => {
    if (game.phase === 'effet') return targets.flatMap((t) => (t.player === id && t.slot !== undefined ? [t.slot] : []));
    if (!humanActs || id !== humanSeat) return [];
    return game.phase === 'drame' ? removableSlots(game.players[id]) : freeSlots(game.players[id]);
  };

  // Cartes à choisir pour un effet : dans une pile, ou dans la main si on subit Infliger.
  const pickable = new Set(targets.flatMap((t) => t.cardId ?? []));
  const pile = human && [...human.discard, ...human.destroyed].filter((c) => pickable.has(c.id));
  const showPile = pile !== null && pile.length > 0;
  const shown: Card[] = showPile ? pile : (human?.hand ?? []);
  const crowded = shown.length > 5;
  const selectedCard = shown.find((c) => c.id === selected);
  const clickCard = (card: Card) => {
    if (pickable.has(card.id)) act({ type: 'cibler', target: { player: humanSeat, cardId: card.id } });
    else setSelected(selected === card.id ? null : card.id);
  };

  const inSetup = humanActs && game.phase === 'preparation';
  const drameTotal = game.config.dramesPerPlayer * game.players.length;

  return (
    <div className="game">
      <div className="controls">
        <button type="button" className="primary" disabled={over} onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Lecture'}
        </button>
        <button type="button" disabled={over || humanActs} onClick={() => onChange((g) => advance(g, 'action'))}>
          Action suivante
        </button>
        <button type="button" disabled={over || humanActs} onClick={() => onChange((g) => advance(g, 'tour'))}>
          Tour suivant
        </button>
        <button type="button" disabled={over} onClick={() => onChange((g) => advance(g, 'partie'))}>
          Finir la partie
        </button>
        <select aria-label="Vitesse" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {SPEEDS.map((s, i) => (
            <option key={s.label} value={i}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={onNewGame}>
          Nouvelle partie
        </button>
      </div>

      <div className={`status${game.phase === 'drame' ? ' alert' : ''}${over ? ' over' : ''}`} role="status">
        <strong>{statusText(game, humanActs)}</strong>
        <span className="countdown">
          {game.apocalypse ? 'Apocalypse !' : `Apocalypse dans ${game.drameCounter} Drame${game.drameCounter > 1 ? 's' : ''}`}
          {drameTotal <= 12 && (
            <span className="fuse" aria-hidden="true">
              {Array.from({ length: drameTotal }, (_, i) => (
                <i key={i} className={i < game.drameCounter ? '' : 'spent'} />
              ))}
            </span>
          )}
        </span>
      </div>

      {inSetup ? (
        <MarkerSetup
          target={game.players[neighbour(game, humanSeat)].name}
          onDone={(markers) => act({ type: 'placer', markers })}
        />
      ) : (
        <DragDropProvider
          sensors={[PointerSensor]}
          onDragEnd={({ canceled, operation }) => {
            if (canceled || !operation.source || !operation.target) return;
            playOn(String(operation.source.id), Number(String(operation.target.id).slice('slot-'.length)));
          }}
        >
          <div className={`boards ${human ? 'with-me' : 'watching'} players-${game.players.length}`}>
            {game.players.map((player) => (
              <div key={player.id} className={player.id === humanSeat ? 'seat me' : `seat p${player.id}`}>
                <Board
                  player={player}
                  hideMarkers={player.id === humanSeat && !over}
                  isTurn={actor(game) === player.id}
                  isDominant={top?.id === player.id}
                  isWinner={game.winners.includes(player.id)}
                  subtitle={player.id === humanSeat ? (over ? 'Marqueurs révélés' : 'Devine tes marqueurs') : CONTROLLER_LABEL[player.controller]}
                  activeSlots={activeSlotsOf(player.id)}
                  droppable={canPlay}
                  actionLabel={SLOT_ACTION[game.phase]}
                  onChoose={
                    targets.some((t) => t.player === player.id && t.slot === undefined && t.cardId === undefined)
                      ? () => act({ type: 'cibler', target: { player: player.id } })
                      : undefined
                  }
                  onSlot={(slot) => {
                    if (game.phase === 'effet') act({ type: 'cibler', target: { player: player.id, slot } });
                    else if (game.phase === 'drame') act({ type: 'retirer', slot });
                    else if (selected) playOn(selected, slot);
                  }}
                />
                {!human && (
                  <div className="mini-hand" aria-label={`Main de ${player.name}`}>
                    {player.hand.map((card) => (
                      <CardFace key={card.id} card={card} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {human && !over && (
            <section className={`hand${canPlay || pickable.size > 0 ? ' ready' : ''}${showPile || crowded ? ' wide' : ''}`} aria-label={showPile ? 'Cartes à reprendre' : 'Ta main'}>
              {canPlay && game.step === 'choix' && (
                <div className="choice">
                  {target && (
                    <div className="segmented" role="group" aria-label="But de la prochaine carte">
                      <button type="button" aria-pressed={!attack} onClick={() => setAttack(false)}>
                        Marquer +{nextHitPoints(game)}
                      </button>
                      <button type="button" aria-pressed={attack} onClick={() => setAttack(true)}>
                        Attaquer {target.name}
                      </button>
                    </div>
                  )}
                  <button type="button" className="primary" onClick={() => act({ type: 'passer' })}>
                    Terminer mon tour
                  </button>
                </div>
              )}
              {humanActs && canDecline(game) && (
                <div className="choice">
                  <button type="button" onClick={() => act({ type: 'passer' })}>
                    Passer l'effet
                  </button>
                </div>
              )}
              {selectedCard && <p className="hint">{cardText(selectedCard)}</p>}
              <div className={`hand-cards${showPile ? ' pile' : crowded ? ' many' : ''}`} style={{ '--n': shown.length } as CSSProperties}>
                {shown.map((card, i) => (
                  <HandCard
                    key={card.id}
                    card={card}
                    offset={i - (shown.length - 1) / 2}
                    handSize={shown.length}
                    disabled={!canPlay && !pickable.has(card.id)}
                    draggable={canPlay}
                    selected={selected === card.id}
                    onSelect={() => clickCard(card)}
                  />
                ))}
              </div>
            </section>
          )}
        </DragDropProvider>
      )}
      {over && <Confetti />}

      {game.log.length > 0 && (
        <details className="log">
          <summary>Journal de la partie</summary>
          <ol>
            {game.log
              .slice(-80)
              .reverse()
              .map((entry) => (
                <li key={entry.id} className={entry.kind}>
                  <span>{entry.turn}</span>
                  <p>
                    {entry.player !== null && <b>{game.players[entry.player].name} </b>}
                    {entry.text}
                  </p>
                </li>
              ))}
          </ol>
        </details>
      )}
    </div>
  );
}
