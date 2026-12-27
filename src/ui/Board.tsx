import { useDroppable } from '@dnd-kit/react';
import { useId } from 'react';
import type { Player, Slot } from '../engine/types';
import { Avatar } from './Avatar';
import { CardFace } from './CardView';
import { Shape } from './Shape';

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
  if (slot.removed) return <div className="slot removed" role="img" aria-label="Emplacement perdu" />;
  const marker = slot.tricolor ? 'joker' : hideMarker ? slot.known : slot.marker;
  const content = (
    <>
      {slot.card ? (
        <CardFace card={slot.card} mood={slot.success ? 'content' : 'ko'} />
      ) : (
        !slot.known &&
        !slot.tricolor &&
        slot.excluded.length > 0 && (
          <span className="excluded" title="Couleurs déjà essayées ici sans succès">
            {slot.excluded.map((color) => (
              <Shape key={color} color={color} />
            ))}
          </span>
        )
      )}
      <span className="pawn">{marker ? <Shape color={marker} /> : '?'}</span>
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
  /** Présent quand le joueur lui-même peut être la cible d'un effet. */
  onChoose?: () => void;
}

export function Board(props: BoardProps) {
  const { player, activeSlots, droppable, onSlot } = props;
  const state = props.isWinner ? ' winner' : player.eliminated ? ' out' : props.isTurn ? ' turn' : '';
  const badge = props.isWinner ? 'Gagnant' : player.eliminated ? 'Éradiqué' : props.isDominant ? 'Dominant' : null;
  return (
    <section className={`board${state}`} aria-label={`Plateau de ${player.name}`}>
      <header>
        <Avatar seat={player.id} controller={player.controller} />
        <div className="who">
          <h2>{player.name}</h2>
          <p>{props.subtitle}</p>
        </div>
        {/* La clé relance l'animation à chaque changement de score. */}
        <strong key={player.score} className="score" aria-label={`Score ${player.score}`}>
          {player.score}
        </strong>
        {badge && <b className="badge">{badge}</b>}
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
      {props.onChoose && (
        <button type="button" className="primary choose" onClick={props.onChoose}>
          Choisir {player.name}
        </button>
      )}
      <footer>
        {player.controller !== 'humain' && <span>Main {player.hand.length}</span>}
        <span>Pioche {player.deck.length}</span>
        <span>Défausse {player.discard.length}</span>
        <span>Détruites {player.destroyed.length}</span>
      </footer>
    </section>
  );
}
