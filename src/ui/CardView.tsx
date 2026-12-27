import { useDraggable } from '@dnd-kit/react';
import type { CSSProperties } from 'react';
import { cardText, cardTitle } from '../engine/cards';
import type { Card } from '../engine/types';
import { Shape, type Mood } from './Shape';

export function CardFace({ card, mood = 'normal' }: { card: Card; mood?: Mood }) {
  return (
    <span className={`card ${card.color} ${mood}`} title={`${cardTitle(card)} : ${cardText(card)}`}>
      <Shape color={card.color} mood={mood} />
      <b className="title">{cardTitle(card)}</b>
      <span className="effect">{cardText(card)}</span>
    </span>
  );
}

interface HandCardProps {
  card: Card;
  /** Position par rapport au centre de l'éventail : -2, -1, 0, 1, 2... */
  offset: number;
  handSize: number;
  disabled: boolean;
  draggable: boolean;
  selected: boolean;
  onSelect(): void;
}

export function HandCard({ card, offset, handSize, disabled, draggable, selected, onSelect }: HandCardProps) {
  const { ref, isDragging } = useDraggable({ id: card.id, disabled: !draggable });
  const tilt = handSize > 5 ? 12 / handSize ** 1.5 : 5;
  // L'inclinaison est portée par la carte, pas par l'élément que dnd kit déplace.
  const fan = { '--tilt': `${offset * tilt}deg`, '--drop': `${offset * offset * tilt}px` } as CSSProperties;
  return (
    <button
      ref={ref}
      type="button"
      className={`hand-card${isDragging ? ' dragging' : ''}`}
      style={fan}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`${cardTitle(card)}, ${card.color} : ${cardText(card)}`}
      onClick={onSelect}
    >
      <CardFace card={card} />
    </button>
  );
}
