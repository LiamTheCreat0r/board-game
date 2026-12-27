import type { Color } from '../engine/types';

const SHAPES: Record<Color, React.ReactNode> = {
  rouge: <rect x="4" y="4" width="16" height="16" rx="2" />,
  bleu: <circle cx="12" cy="12" r="9" />,
  vert: <path d="M12 3 22 20H2Z" strokeLinejoin="round" />,
};

/** Une forme par couleur, comme les pions du plateau : carré rouge, cercle bleu, triangle vert. */
export function Shape({ color, size = 20 }: { color: Color; size?: number }) {
  return (
    <svg className={`shape ${color}`} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={color}>
      {SHAPES[color]}
    </svg>
  );
}

export function Pawn({ color }: { color: Color | null }) {
  return <span className="pawn">{color ? <Shape color={color} size={18} /> : '?'}</span>;
}
