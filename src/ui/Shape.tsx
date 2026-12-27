import type { CardColor } from '../engine/types';

const BODIES: Record<CardColor, React.ReactNode> = {
  rouge: <rect x="7" y="7" width="50" height="50" rx="9" />,
  bleu: <circle cx="32" cy="32" r="27" />,
  vert: <path d="M32 9 58 54H6Z" />,
  // Trois secteurs, un par couleur.
  joker: (
    <>
      <path fill="var(--rouge)" d="M32 32V5A27 27 0 0 1 55.4 45.5Z" />
      <path fill="var(--vert)" d="M32 32 55.4 45.5A27 27 0 0 1 8.6 45.5Z" />
      <path fill="var(--bleu)" d="M32 32 8.6 45.5A27 27 0 0 1 32 5Z" />
    </>
  ),
};

export type Mood = 'normal' | 'content' | 'ko';

function Face({ mood, y }: { mood: Mood; y: number }) {
  if (mood === 'ko') {
    return (
      <path className="line" d={`M20 ${y - 4}l7 7m0-7-7 7M37 ${y - 4}l7 7m0-7-7 7M27 ${y + 13}q5-5 10 0`} />
    );
  }
  return (
    <>
      <g className="eyes">
        <circle cx="24" cy={y} r="5.5" fill="#fff" />
        <circle cx="40" cy={y} r="5.5" fill="#fff" />
        <circle cx="25" cy={y + 1} r="2.8" fill="#1f1a33" />
        <circle cx="39" cy={y + 1} r="2.8" fill="#1f1a33" />
      </g>
      <path className="line" d={mood === 'content' ? `M24 ${y + 9}q8 10 16 0Z` : `M27 ${y + 11}q5 4 10 0`} />
    </>
  );
}

/** Une forme par couleur, comme les pions du plateau : carré rouge, cercle bleu, triangle vert. */
export function Shape({ color, mood }: { color: CardColor; mood?: Mood }) {
  return (
    <svg className={`shape ${color}`} viewBox="0 0 64 64" role="img" aria-label={color}>
      {BODIES[color]}
      {mood && <Face mood={mood} y={color === 'vert' ? 36 : 28} />}
    </svg>
  );
}
