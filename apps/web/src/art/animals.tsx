// Original placeholder animal art: a few silhouettes on coloured backs, picked by the card id so the table varies.
import type { ReactNode } from 'react';

interface Variant {
  bg: [string, string];
  ink: string;
  body: ReactNode;
}

// Silhouettes are drawn in a 100×70 box, ground line at y≈60.
const LIZARD = (
  <>
    <path d="M14 46c6-8 18-11 30-10l18 1c8 0 14 3 18 8 3 3 7 4 11 3-3 4-8 6-13 5-6 0-9-2-15-2H44c-10 0-18 2-24 5-5 2-9 1-6-10z" />
    <path d="M14 46c-5-1-9 0-11 3 3 1 6 1 8 0z" />
    <path d="M28 49l-6 10h5l6-9zM50 50l-2 10h5l3-10zM62 47l5 10h5l-5-11z" />
    <circle cx="80" cy="43" r="1.6" fill="#fff" />
  </>
);
const BEETLE = (
  <>
    <ellipse cx="50" cy="40" rx="24" ry="17" />
    <circle cx="77" cy="38" r="8" />
    <path d="M83 33l9-8M83 36l11-3" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    <path d="M36 53l-8 9M50 56v8M64 53l8 9M34 30l-9-7M50 24v-7M66 30l9-7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    <path d="M50 24v32" stroke="#fff3" strokeWidth="2" />
  </>
);
const FROG = (
  <>
    <path d="M22 52c0-16 12-28 28-28s28 12 28 28c0 5-6 8-28 8S22 57 22 52z" />
    <circle cx="36" cy="25" r="8" />
    <circle cx="64" cy="25" r="8" />
    <circle cx="36" cy="24" r="3.4" fill="#fff" />
    <circle cx="64" cy="24" r="3.4" fill="#fff" />
    <circle cx="36.5" cy="24.5" r="1.6" />
    <circle cx="64.5" cy="24.5" r="1.6" />
    <path d="M22 54c-8 0-12 3-14 7h16zM78 54c8 0 12 3 14 7H76z" />
  </>
);
const BIRD = (
  <>
    <ellipse cx="46" cy="38" rx="22" ry="17" />
    <circle cx="68" cy="22" r="9" />
    <path d="M75 20l13 4-13 4z" />
    <path d="M26 34c-8-2-14 0-18 4 6 1 12 2 18 1z" />
    <path d="M42 54l-3 8M52 54l3 8M36 62h8M51 62h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <circle cx="70" cy="20" r="1.6" fill="#fff" />
  </>
);
const HEDGEHOG = (
  <>
    <path d="M16 54c0-14 14-26 32-26 14 0 24 8 28 16l12 6c-2 4-8 6-14 6H20c-3 0-4-1-4-2z" />
    <path d="M20 44l-6-6 9 1-3-9 8 5 1-10 6 8 4-10 4 9 6-8 1 10 7-6-1 9 8-3-4 8" />
    <circle cx="80" cy="48" r="1.6" fill="#fff" />
    <path d="M30 56l-2 6M44 56v6M60 56l2 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </>
);
const SNAIL = (
  <>
    <path d="M12 58c8-2 14-4 22-4h44c6 0 10 1 12 4z" />
    <circle cx="50" cy="36" r="20" />
    <path d="M50 36m-4 0a4 4 0 1 1 8 0a9 9 0 1 1-17 0a14 14 0 1 1 27 0" stroke="#fff4" strokeWidth="2.4" fill="none" />
    <path d="M76 54c2-8 4-14 4-22M84 54c0-8 2-12 6-18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="80" cy="31" r="2.6" />
    <circle cx="90" cy="35" r="2.6" />
  </>
);
const DINO = (
  <>
    <path d="M10 40c10 2 20 0 30-4 8-3 14-4 20-2l10-12c4-4 12-4 16 0l4 4-6 4H76l-6 10c-2 6-6 10-12 12l2 10h-6l-3-8h-8l-1 8h-6l-1-10C26 50 16 46 10 40z" />
    <circle cx="83" cy="25" r="1.6" fill="#fff" />
    <path d="M66 36l6 4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </>
);
const MOLE = (
  <>
    <path d="M14 54c0-14 12-24 30-24 12 0 22 4 30 12l14 6c-2 4-6 6-12 6H18c-3 0-4-0-4 0z" />
    <path d="M76 50l6 6h-8zM32 54l-6 7h9l3-7zM56 54l4 7h8l-6-7z" />
    <circle cx="74" cy="44" r="1.4" fill="#fff" />
    <path d="M88 47l6-2M88 50h7M88 53l6 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </>
);

const VARIANTS: Variant[] = [
  { bg: ['#8fc27a', '#3f7d45'], ink: '#1d3b1f', body: LIZARD },
  { bg: ['#d6b26a', '#8a6230'], ink: '#3d2a10', body: BEETLE },
  { bg: ['#7cc4b8', '#2f7a70'], ink: '#123c37', body: FROG },
  { bg: ['#e3a07a', '#a3542e'], ink: '#4a2010', body: BIRD },
  { bg: ['#b9a6d9', '#6b569a'], ink: '#2b2045', body: HEDGEHOG },
  { bg: ['#d7d08a', '#8c8640'], ink: '#3b3814', body: SNAIL },
  { bg: ['#9cb5df', '#4a6aa6'], ink: '#1a2a4a', body: DINO },
  { bg: ['#c9a389', '#7a5640'], ink: '#33221a', body: MOLE },
];

export const animalVariant = (cid: number) => VARIANTS[(Math.imul(cid + 3, 2654435761) >>> 16) % VARIANTS.length];

/** The face-down side of an animal card: a silhouette on a coloured back. */
export function AnimalArt({ cid, className }: { cid: number; className?: string }) {
  const v = animalVariant(cid);
  const gid = `ag${cid}`;
  return (
    <svg className={className} viewBox="0 0 100 70" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <radialGradient id={gid} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor={v.bg[0]} />
          <stop offset="100%" stopColor={v.bg[1]} />
        </radialGradient>
      </defs>
      <rect width="100" height="70" fill={`url(#${gid})`} />
      <path d="M0 61h100v9H0z" fill="#0002" />
      <g fill={v.ink} color={v.ink}>
        {v.body}
      </g>
    </svg>
  );
}

/** Back of a card in hand / in the deck (the same for every card). */
export function CardBack({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 60 84" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="cb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f6b3a" />
          <stop offset="1" stopColor="#173b20" />
        </linearGradient>
        <pattern id="cb-p" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path d="M0 5h10" stroke="#ffffff10" strokeWidth="3" />
        </pattern>
      </defs>
      <rect width="60" height="84" rx="6" fill="url(#cb-g)" />
      <rect width="60" height="84" rx="6" fill="url(#cb-p)" />
      <rect x="4" y="4" width="52" height="76" rx="4" fill="none" stroke="#e8d79a" strokeWidth="1.4" opacity="0.8" />
      {/* a spiral sprout: the game's «evolution» mark */}
      <path d="M30 60c-9 0-13-7-13-13 0-8 7-12 12-12 6 0 9 4 9 8 0 4-3 6-6 6s-4-2-4-4" fill="none" stroke="#e8d79a" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M30 60V24c0-6 5-9 10-9-1 6-5 9-10 9" fill="none" stroke="#e8d79a" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
