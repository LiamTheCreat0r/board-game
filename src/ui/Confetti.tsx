import { COLORS } from '../engine/types';
import { Shape } from './Shape';

export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.18}s` }}>
          <Shape color={COLORS[i % 3]} />
        </span>
      ))}
    </div>
  );
}
