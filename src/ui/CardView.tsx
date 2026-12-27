import { useDraggable } from '@dnd-kit/react';
import { EFFECTS } from '../engine/effects';
import type { Card } from '../engine/types';
import { Shape } from './Pawn';

export function CardFace({ card }: { card: Card }) {
  return (
    <span className={`card ${card.color}`}>
      <Shape color={card.color} size={26} />
      <span className="effect">{EFFECTS[card.effect].text}</span>
    </span>
  );
}

interface HandCardProps {
  card: Card;
  disabled: boolean;
  selected: boolean;
  onSelect(): void;
}

export function HandCard({ card, disabled, selected, onSelect }: HandCardProps) {
  const { ref, isDragging } = useDraggable({ id: card.id, disabled });
  return (
    <button
      ref={ref}
      type="button"
      className={`hand-card${isDragging ? ' dragging' : ''}`}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Carte ${card.color}`}
      onClick={onSelect}
    >
      <CardFace card={card} />
    </button>
  );
}
