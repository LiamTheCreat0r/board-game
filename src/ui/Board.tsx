import { useId } from 'react';
import { useDroppable } from '@dnd-kit/react';
import type { Player, Slot } from '../engine/types';
import { CardFace } from './CardView';
import { Pawn, Shape } from './Pawn';

interface SlotViewProps {
  slot: Slot;
  index: number;
  /** Identifiant de dépôt, ou null si on ne peut rien poser ici. */
  dropId: string | null;
  hideMarker: boolean;
  onClick?: () => void;
  actionLabel?: string;
}

function SlotView({ slot, index, dropId, hideMarker, onClick, actionLabel }: SlotViewProps) {
  const fallbackId = useId();
  const { ref, isDropTarget } = useDroppable({ id: dropId ?? fallbackId, disabled: !dropId });
  if (slot.removed) return <div className="slot removed">Perdu</div>;
  const content = (
    <>
      <span className="place">
        {slot.card ? (
          <CardFace card={slot.card} />
        ) : (
          <>
            <span className="number">{index + 1}</span>
            {!slot.known && slot.excluded.length > 0 && (
              <span className="excluded" title="Couleurs déjà essayées ici sans succès">
                {slot.excluded.map((c) => (
                  <Shape key={c} color={c} size={14} />
                ))}
              </span>
            )}
          </>
        )}
        {slot.card && <span className={`result ${slot.success ? 'hit' : 'miss'}`}>{slot.success ? '✓' : '✕'}</span>}
      </span>
      <Pawn color={hideMarker ? slot.known : slot.marker} />
    </>
  );
  const className = `slot${isDropTarget ? ' target' : ''}${onClick ? ' active' : ''}`;
  return onClick ? (
    <button ref={ref} type="button" className={className} onClick={onClick} aria-label={`${actionLabel} ${index + 1}`}>
      {content}
    </button>
  ) : (
    <div ref={ref} className={className}>
      {content}
    </div>
  );
}

interface BoardProps {
  player: Player;
  hideMarkers: boolean;
  isTurn: boolean;
  isDominant: boolean;
  isWinner: boolean;
  subtitle: string;
  /** Emplacements sur lesquels le joueur humain peut agir. */
  activeSlots: number[];
  droppable: boolean;
  actionLabel?: string;
  onSlot?: (slot: number) => void;
}

export function Board(props: BoardProps) {
  const { player, activeSlots, droppable, onSlot } = props;
  const state = props.isWinner ? ' winner' : player.eliminated ? ' out' : props.isTurn ? ' turn' : '';
  return (
    <section className={`board${state}`} aria-label={`Plateau de ${player.name}`}>
      <header>
        <div>
          <h2>{player.name}</h2>
          <p>{props.subtitle}</p>
        </div>
        <div className="score">
          <strong>{player.score}</strong> {Math.abs(player.score) > 1 ? 'points' : 'point'}
        </div>
      </header>
      <div className="slots">
        {player.board.map((slot, i) => {
          const active = activeSlots.includes(i);
          return (
            <SlotView
              key={i}
              slot={slot}
              index={i}
              dropId={active && droppable ? `slot-${i}` : null}
              hideMarker={props.hideMarkers}
              onClick={active ? () => onSlot?.(i) : undefined}
              actionLabel={props.actionLabel}
            />
          );
        })}
      </div>
      <footer>
        <span>Main {player.hand.length}</span>
        <span>Pioche {player.deck.length}</span>
        <span>Défausse {player.discard.length}</span>
        {props.isWinner ? <b>Gagnant</b> : player.eliminated ? <b>Éradiqué</b> : props.isDominant && <b>Dominant</b>}
      </footer>
    </section>
  );
}
