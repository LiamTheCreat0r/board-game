import type { ReactNode } from 'react';
import type { CardColor } from '../engine/types';
import { Shape } from './Shape';

/**
 * Le plateau 3D vu de dessus, en millimètres : 227 x 344, trois rangées emboîtées en queue d'aronde,
 * un creux de 65 x 90 par carte, des encoches pour les doigts et un pion devant chaque carte.
 */
const WIDTH = 227;
const ROW = 114.8;
const HEIGHT = ROW * 3;
const COLUMN = 77;
const thirds = [0, 1, 2];

/** Bord entre deux rangées, avec ses deux tenons. */
const seam = (y: number) =>
  `M0 ${y}H68l-2.5-7h18l-2.5 7H145l-2.5-7h18l-2.5 7H${WIDTH}`;

export function Tray({ cell }: { cell(index: number): ReactNode }) {
  return (
    <div className="tray">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
        <rect className="plate" width={WIDTH} height={HEIGHT} rx="9" />
        {thirds.map((row) => (
          <g key={row} transform={`translate(0 ${row * ROW})`}>
            {/* Encoches entre les cartes, à mi-hauteur. */}
            {[-2, 75, 152, 229].map((x) => (
              <circle key={x} className="notch" cx={Math.min(WIDTH, Math.max(0, x))} cy="49" r="14" />
            ))}
            {thirds.map((column) => (
              <g key={column} transform={`translate(${column * COLUMN} 0)`}>
                <rect className="well" x="4" y="4" width="65" height="90" rx="4" />
                <rect className="hole" x="21" y="101" width="31" height="11" rx="2" />
              </g>
            ))}
          </g>
        ))}
        <path className="seam" d={seam(ROW) + seam(ROW * 2)} />
      </svg>
      {Array.from({ length: 9 }, (_, i) => (
        <div
          key={i}
          className="cell"
          style={{
            left: `${(100 * COLUMN * (i % 3)) / WIDTH}%`,
            top: `${(100 * Math.floor(i / 3)) / 3}%`,
          }}
        >
          {cell(i)}
        </div>
      ))}
    </div>
  );
}

/** Pion crème : le symbole est de l'autre côté pour le joueur qui le reçoit. */
export function Pawn({ color }: { color: CardColor | null }) {
  return <span className="pawn">{color ? <Shape color={color} /> : '?'}</span>;
}
