import type { Controller } from '../engine/types';

const COLORS = ['#ffd23f', '#ff9ecb', '#8fe0d0', '#c3a6ff'];

const EYES: Record<Controller, React.ReactNode> = {
  humain: (
    <>
      <circle cx="24" cy="32" r="3.5" />
      <circle cx="40" cy="32" r="3.5" />
      <path className="line" d="M22 41q10 10 20 0" />
    </>
  ),
  hasard: (
    <>
      <circle cx="23" cy="33" r="6" />
      <circle cx="42" cy="32" r="3" />
      <path className="line" d="M22 45l5-4 5 4 5-4 5 4" />
    </>
  ),
  prudent: (
    <>
      <path className="line" d="M18 32h11M35 32h11M28 45h8" />
      <path d="M20 32a4 4 0 0 0 8 0ZM37 32a4 4 0 0 0 8 0Z" />
    </>
  ),
  equilibre: (
    <>
      <rect x="20" y="28" width="7" height="9" rx="3" />
      <rect x="37" y="28" width="7" height="9" rx="3" />
      <path className="line" d="M25 44h14" />
    </>
  ),
  agressif: (
    <>
      <path className="line" d="M17 25l11 5M47 25l-11 5M24 47q8-7 16 0" />
      <circle cx="24" cy="35" r="3.5" />
      <circle cx="40" cy="35" r="3.5" />
    </>
  ),
};

/** Une couleur par place, une expression par caractère de bot. */
export function Avatar({ seat, controller }: { seat: number; controller: Controller }) {
  return (
    <svg className="avatar" viewBox="0 0 64 64" aria-hidden="true">
      {controller === 'humain' ? (
        <circle className="head" cx="32" cy="34" r="25" fill={COLORS[seat]} />
      ) : (
        <>
          <path className="line" d="M32 16V8" />
          <circle cx="32" cy="7" r="4" />
          <rect className="head" x="8" y="16" width="48" height="41" rx="13" fill={COLORS[seat]} />
        </>
      )}
      {EYES[controller]}
    </svg>
  );
}
