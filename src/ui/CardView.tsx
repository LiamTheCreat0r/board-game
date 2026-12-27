import { useDraggable } from '@dnd-kit/react';
import type { CSSProperties } from 'react';
import { EFFECTS } from '../engine/effects';
import type { Card } from '../engine/types';
import { Shape, type Mood } from './Shape';

export function CardFace({ card, mood = 'normal' }: { card: Card; mood?: Mood }) {
  return (
    <span className={`card ${card.color} ${mood}`}>
      <span className="corner">
        <Shape color={card.color} />
      </span>
      <Shape color={card.color} mood={mood} />
      <span className="effect">{EFFECTS[card.effect].text}</span>
    </span>
  );
}

interface HandCardProps {
  card: Card;
  /** Position par rapport au centre de l'éventail : -2, -1, 0, 1, 2... */
  offset: number;
  disabled: boolean;
  selected: boolean;
  onSelect(): void;
}

export function HandCard({ card, offset, disabled, selected, onSelect }: HandCardProps) {
  const { ref, isDragging } = useDraggable({ id: card.id, disabled });
  // L'inclinaison est portée par la carte, pas par l'élément que dnd kit déplace.
  const fan = { '--tilt': `${offset * 5}deg`, '--drop': `${offset * offset * 5}px` } as CSSProperties;
  return (
    <button
      ref={ref}
      type="button"
      className={`hand-card${isDragging ? ' dragging' : ''}`}
      style={fan}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Carte ${card.color}`}
      onClick={onSelect}
    >
      <CardFace card={card} />
    </button>
  );
}
