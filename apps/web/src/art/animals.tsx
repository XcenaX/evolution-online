// Original animal art: 16 cartoon creatures on 8 bright backdrops, picked by the card id so the table varies.
// Drawn in a 100×70 box (ground at y≈62). Owner identity is the card frame, not the art. Not publisher art.
import type { ReactNode } from 'react';

const INK = '#2b1a0e';
const O = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** A cartoon eye: white, pupil looking a little forward, highlight. */
function Eye({ x, y, r = 5, look = 1 }: { x: number; y: number; r?: number; look?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" {...O} strokeWidth={1.3} />
      <circle cx={x + look * r * 0.3} cy={y + r * 0.1} r={r * 0.52} fill={INK} />
      <circle cx={x + look * r * 0.3 - r * 0.18} cy={y - r * 0.15} r={r * 0.18} fill="#fff" />
    </g>
  );
}

interface Creature {
  name: string;
  body: ReactNode;
}

const CREATURES: Creature[] = [
  {
    name: 'frog',
    body: (
      <>
        <ellipse cx="24" cy="58" rx="9" ry="4" fill="#3fae3c" {...O} />
        <ellipse cx="76" cy="58" rx="9" ry="4" fill="#3fae3c" {...O} />
        <ellipse cx="50" cy="45" rx="29" ry="18" fill="#5fd35a" {...O} />
        <ellipse cx="50" cy="52" rx="17" ry="9" fill="#d4f7a0" />
        <circle cx="37" cy="27" r="10" fill="#5fd35a" {...O} />
        <circle cx="63" cy="27" r="10" fill="#5fd35a" {...O} />
        <Eye x={37} y={27} r={6.5} look={-0.4} />
        <Eye x={63} y={27} r={6.5} look={0.4} />
        <path d="M37 44 Q50 53 63 44" fill="none" {...O} strokeWidth={2} />
        <circle cx="30" cy="42" r="2.4" fill="#2f8f2f" />
        <circle cx="70" cy="40" r="2" fill="#2f8f2f" />
        <circle cx="66" cy="49" r="1.6" fill="#2f8f2f" />
      </>
    ),
  },
  {
    name: 'lizard',
    body: (
      <>
        <path d="M8 46 C2 30 16 22 22 34 C24 40 18 42 16 38" fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
        <path d="M8 46 C2 30 16 22 22 34 C24 40 18 42 16 38" fill="none" stroke="#ff9a3c" strokeWidth={5.4} strokeLinecap="round" />
        <path d="M20 48 C26 38 44 36 58 38 L74 36 C86 34 94 40 94 46 C94 52 86 55 76 54 L58 54 C44 56 28 56 20 48 Z" fill="#ff9a3c" {...O} />
        <path d="M34 41 l3 13 M46 39 l2 16 M58 38 l1 16" stroke="#e0661c" strokeWidth={3} strokeLinecap="round" />
        <path d="M30 54 l-6 8 h7 M50 56 l-2 7 h7 M66 54 l4 8 h7" fill="none" {...O} strokeWidth={2.2} />
        <Eye x={82} y={42} r={4.6} />
        <path d="M94 47 l5 1 l-2 2 m2 -2 l-1 3" fill="none" stroke="#e8304a" strokeWidth={1.6} strokeLinecap="round" />
      </>
    ),
  },
  {
    name: 'beetle',
    body: (
      <>
        <path d="M30 50 l-10 10 M50 56 v8 M70 50 l10 10 M30 38 l-12 -6 M70 38 l12 -6" stroke={INK} strokeWidth={3} strokeLinecap="round" />
        <circle cx="50" cy="22" r="10" fill="#26345e" {...O} />
        <path d="M44 14 C40 6 34 6 32 8 M56 14 C60 6 66 6 68 8" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <ellipse cx="50" cy="44" rx="24" ry="19" fill="#3f8cff" {...O} />
        <path d="M50 26 V63" stroke={INK} strokeWidth={1.8} />
        <circle cx="40" cy="38" r="3.4" fill="#ffd23a" />
        <circle cx="61" cy="36" r="3" fill="#ffd23a" />
        <circle cx="40" cy="52" r="2.6" fill="#ffd23a" />
        <circle cx="59" cy="51" r="3.4" fill="#ffd23a" />
        <ellipse cx="42" cy="32" rx="5" ry="2.4" fill="#fff" opacity="0.5" />
        <Eye x={45} y={21} r={3.4} look={-0.5} />
        <Eye x={55} y={21} r={3.4} look={0.5} />
      </>
    ),
  },
  {
    name: 'bird',
    body: (
      <>
        <path d="M44 58 v6 m-4 0 h8 M56 58 v6 m-4 0 h8" stroke="#ff8a1a" strokeWidth={2.6} strokeLinecap="round" />
        <path d="M26 40 C14 34 10 40 8 44 C16 44 20 46 26 46 Z" fill="#c8303a" {...O} />
        <circle cx="50" cy="40" r="20" fill="#ff5d5d" {...O} />
        <ellipse cx="54" cy="47" rx="11" ry="10" fill="#ffe3c2" />
        <path d="M38 38 C34 46 40 54 48 52 C44 46 44 42 38 38 Z" fill="#c8303a" {...O} strokeWidth={1.2} />
        <path d="M68 36 L82 40 L68 45 Z" fill="#ffc22a" {...O} />
        <path d="M46 20 C46 12 52 10 54 14 M52 20 C54 13 60 12 60 16" fill="none" stroke="#c8303a" strokeWidth={2.4} strokeLinecap="round" />
        <Eye x={59} y={33} r={6} />
      </>
    ),
  },
  {
    name: 'hedgehog',
    body: (
      <>
        <path d="M14 54 L18 40 L12 36 L22 32 L20 22 L30 26 L34 16 L42 24 L48 14 L54 24 L62 16 L64 28 L74 26 L72 38 L80 44 L76 54 Z" fill="#8a5a32" {...O} />
        <ellipse cx="72" cy="48" rx="15" ry="11" fill="#f2cf9a" {...O} />
        <circle cx="86" cy="49" r="3.2" fill={INK} />
        <path d="M24 56 v6 M38 57 v6 M58 57 v6 M70 57 v6" stroke={INK} strokeWidth={3.4} strokeLinecap="round" />
        <path d="M14 54 Q46 62 76 54" fill="#6a4020" {...O} />
        <circle cx="70" cy="53" r="2.6" fill="#ff9aa8" opacity="0.8" />
        <Eye x={74} y={43} r={4.4} />
      </>
    ),
  },
  {
    name: 'snail',
    body: (
      <>
        <path d="M8 60 C10 50 30 50 50 50 L74 50 C80 44 80 34 84 28 L88 28 C90 38 88 52 82 58 C70 62 30 62 8 60 Z" fill="#c9e86a" {...O} />
        <path d="M80 30 L76 14 M86 29 L90 14" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <Eye x={76} y={13} r={3.6} look={-0.3} />
        <Eye x={90} y={13} r={3.6} look={0.3} />
        <circle cx="46" cy="36" r="22" fill="#ff7eb6" {...O} />
        <path d="M46 36 m-3 0 a3 3 0 1 1 6 0 a7 7 0 1 1 -14 0 a11 11 0 1 1 22 0 a15 15 0 1 1 -30 0" fill="none" stroke="#c8307a" strokeWidth={2.4} strokeLinecap="round" />
        <path d="M80 48 Q84 50 86 47" fill="none" {...O} />
      </>
    ),
  },
  {
    name: 'dino',
    body: (
      <>
        <path d="M30 34 l4 -10 l5 9 l4 -11 l5 10 l5 -10 l4 10 l5 -8 l2 10" fill="#ff9a2a" {...O} />
        <path d="M6 50 C18 50 26 40 40 34 C54 30 66 34 72 30 C76 18 92 16 94 28 C96 36 88 40 80 40 C76 48 70 54 60 56 L60 63 L52 63 L50 56 L38 56 L38 63 L30 63 L30 54 C20 54 12 54 6 50 Z" fill="#9b6bff" {...O} />
        <ellipse cx="54" cy="48" rx="12" ry="5" fill="#c8b0ff" />
        <path d="M84 34 L86 37 L88 34 L90 37" fill="none" stroke="#fff" strokeWidth={1.4} />
        <Eye x={84} y={25} r={4.6} />
      </>
    ),
  },
  {
    name: 'mole',
    body: (
      <>
        <ellipse cx="48" cy="44" rx="30" ry="19" fill="#8f86a8" {...O} />
        <ellipse cx="48" cy="50" rx="18" ry="9" fill="#b9b0d0" />
        <path d="M18 54 c-6 2 -8 6 -6 9 c3 0 6 -2 8 -5 M78 54 c6 2 8 6 6 9 c-3 0 -6 -2 -8 -5" fill="#ff9ab8" {...O} />
        <path d="M76 38 C84 34 92 38 94 42" fill="#8f86a8" {...O} />
        <circle cx="94" cy="42" r="4.6" fill="#ff6fa0" {...O} />
        <path d="M86 40 l-8 -2 M86 43 l-8 1" stroke={INK} strokeWidth={1} />
        <path d="M68 32 q3 -3 6 0" fill="none" {...O} strokeWidth={2.2} />
        <path d="M58 32 q3 -3 6 0" fill="none" {...O} strokeWidth={2.2} />
      </>
    ),
  },
  {
    name: 'axolotl',
    body: (
      <>
        <path d="M8 40 C14 30 24 34 28 40" fill="#ff9ec7" {...O} />
        <path d="M24 44 C30 34 50 32 62 36 C70 38 74 46 70 52 C60 58 38 58 26 52 Z" fill="#ff9ec7" {...O} />
        <circle cx="72" cy="38" r="15" fill="#ffb3d4" {...O} />
        <path d="M60 28 l-8 -6 M60 33 l-10 -2 M61 38 l-10 2 M84 28 l8 -6 M84 33 l10 -2 M83 38 l10 2" stroke="#e8306a" strokeWidth={3} strokeLinecap="round" />
        <path d="M66 44 Q72 49 78 44" fill="none" {...O} strokeWidth={1.8} />
        <circle cx="66" cy="35" r="2.6" fill={INK} />
        <circle cx="78" cy="35" r="2.6" fill={INK} />
        <circle cx="62" cy="42" r="2.2" fill="#ff6fa0" />
        <circle cx="82" cy="42" r="2.2" fill="#ff6fa0" />
        <path d="M34 56 l-3 7 M56 56 l3 7" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      </>
    ),
  },
  {
    name: 'turtle',
    body: (
      <>
        <ellipse cx="26" cy="58" rx="7" ry="4.5" fill="#a8d84a" {...O} />
        <ellipse cx="66" cy="58" rx="7" ry="4.5" fill="#a8d84a" {...O} />
        <path d="M78 44 C82 34 94 34 95 42 C96 50 88 52 80 50 Z" fill="#a8d84a" {...O} />
        <path d="M12 54 C12 30 30 18 46 18 C64 18 80 30 80 54 Z" fill="#2fa860" {...O} />
        <path d="M46 24 l9 6 v10 l-9 6 l-9 -6 v-10 Z M28 44 l9 -4 M64 44 l-9 -4 M46 46 v8" fill="#5fd38a" stroke="#1d7a44" strokeWidth={1.6} />
        <path d="M10 54 H82" {...O} strokeWidth={2.4} />
        <Eye x={88} y={41} r={3.8} />
      </>
    ),
  },
  {
    name: 'crab',
    body: (
      <>
        <path d="M28 52 l-12 8 M32 56 l-8 8 M72 52 l12 8 M68 56 l8 8" stroke={INK} strokeWidth={3} strokeLinecap="round" />
        <path d="M26 40 C18 34 14 26 18 18" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <path d="M74 40 C82 34 86 26 82 18" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <path d="M18 18 C8 14 8 4 18 6 C14 10 16 12 22 12 C24 16 22 18 18 18 Z" fill="#ff4e3a" {...O} />
        <path d="M82 18 C92 14 92 4 82 6 C86 10 84 12 78 12 C76 16 78 18 82 18 Z" fill="#ff4e3a" {...O} />
        <ellipse cx="50" cy="46" rx="26" ry="15" fill="#ff4e3a" {...O} />
        <path d="M42 33 V24 M58 33 V24" stroke={INK} strokeWidth={2.2} />
        <Eye x={42} y={22} r={4.4} look={-0.4} />
        <Eye x={58} y={22} r={4.4} look={0.4} />
        <path d="M42 48 Q50 54 58 48" fill="none" {...O} strokeWidth={1.8} />
        <circle cx="34" cy="44" r="2" fill="#ffb09a" />
        <circle cx="66" cy="44" r="2" fill="#ffb09a" />
      </>
    ),
  },
  {
    name: 'snake',
    body: (
      <>
        <path d="M10 56 C24 66 36 46 50 54 C62 62 66 44 74 36" fill="none" stroke={INK} strokeWidth={14} strokeLinecap="round" />
        <path d="M10 56 C24 66 36 46 50 54 C62 62 66 44 74 36" fill="none" stroke="#ffd23a" strokeWidth={11} strokeLinecap="round" />
        <path d="M20 58 l4 -4 l4 4 l-4 4 Z M42 51 l4 -4 l4 4 l-4 4 Z M60 52 l4 -4 l4 4 l-4 4 Z" fill="#e07a14" />
        <ellipse cx="80" cy="30" rx="13" ry="10" fill="#ffd23a" {...O} />
        <path d="M92 32 l6 2 m-6 -2 l5 4" stroke="#e8304a" strokeWidth={1.6} strokeLinecap="round" />
        <Eye x={82} y={26} r={4.4} />
        <path d="M84 35 Q88 37 91 34" fill="none" {...O} strokeWidth={1.4} />
      </>
    ),
  },
  {
    name: 'owl',
    body: (
      <>
        <path d="M38 60 l-2 4 m4 -4 v4 M58 60 v4 m4 -4 l2 4" stroke="#ff8a1a" strokeWidth={2.4} strokeLinecap="round" />
        <path d="M28 16 L34 26 L66 26 L72 16 L62 22 L38 22 Z" fill="#b8742a" {...O} />
        <ellipse cx="50" cy="40" rx="22" ry="22" fill="#d9923a" {...O} />
        <ellipse cx="50" cy="48" rx="13" ry="12" fill="#ffe0a8" />
        <path d="M44 46 l2 2 M52 50 l2 2 M48 54 l2 2" stroke="#b8742a" strokeWidth={1.6} strokeLinecap="round" />
        <circle cx="41" cy="34" r="8.5" fill="#ffc22a" {...O} />
        <circle cx="59" cy="34" r="8.5" fill="#ffc22a" {...O} />
        <Eye x={41} y={34} r={5.6} look={0} />
        <Eye x={59} y={34} r={5.6} look={0} />
        <path d="M47 40 L50 46 L53 40 Z" fill="#ff8a1a" {...O} strokeWidth={1.2} />
        <path d="M28 36 C22 44 24 54 30 58 M72 36 C78 44 76 54 70 58" fill="none" stroke="#9a5a1a" strokeWidth={3} strokeLinecap="round" />
      </>
    ),
  },
  {
    name: 'rabbit',
    body: (
      <>
        <path d="M58 26 C54 10 56 2 62 4 C66 8 66 18 64 26 Z M68 26 C70 10 76 4 80 8 C82 14 76 22 72 28 Z" fill="#f4e6d0" {...O} />
        <path d="M60 22 C58 12 60 8 62 8 M72 22 C74 14 77 10 78 12" stroke="#ffa8c0" strokeWidth={3} strokeLinecap="round" />
        <ellipse cx="44" cy="48" rx="24" ry="15" fill="#f4e6d0" {...O} />
        <circle cx="20" cy="44" r="6" fill="#fff" {...O} />
        <circle cx="68" cy="36" r="13" fill="#f4e6d0" {...O} />
        <ellipse cx="54" cy="60" rx="9" ry="3.6" fill="#e8d4b4" {...O} />
        <ellipse cx="34" cy="60" rx="7" ry="3.4" fill="#e8d4b4" {...O} />
        <circle cx="80" cy="38" r="2.4" fill="#ff7aa0" />
        <path d="M80 40 l6 -1 M80 41 l6 2" stroke={INK} strokeWidth={0.9} />
        <Eye x={71} y={33} r={4.2} />
      </>
    ),
  },
  {
    name: 'hippo',
    body: (
      <>
        <path d="M22 56 v7 h8 v-7 M60 56 v7 h8 v-7" fill="#7c9ac8" {...O} />
        <ellipse cx="46" cy="42" rx="32" ry="20" fill="#8fb0e0" {...O} />
        <ellipse cx="44" cy="50" rx="20" ry="8" fill="#b8cff2" />
        <ellipse cx="80" cy="44" rx="15" ry="12" fill="#a8c4ee" {...O} />
        <circle cx="76" cy="40" r="1.8" fill={INK} />
        <circle cx="86" cy="40" r="1.8" fill={INK} />
        <path d="M74 50 v4 M84 50 v4" stroke="#fff" strokeWidth={2.4} />
        <circle cx="66" cy="22" r="4" fill="#8fb0e0" {...O} />
        <Eye x={70} y={28} r={4.6} />
        <circle cx="60" cy="40" r="2.6" fill="#ff9ab8" opacity="0.7" />
      </>
    ),
  },
  {
    name: 'bat',
    body: (
      <>
        <path d="M50 34 C38 22 22 18 6 22 C12 28 12 34 10 40 C18 36 22 40 24 46 C30 40 38 42 42 46 Z" fill="#6a4ab0" {...O} />
        <path d="M50 34 C62 22 78 18 94 22 C88 28 88 34 90 40 C82 36 78 40 76 46 C70 40 62 42 58 46 Z" fill="#6a4ab0" {...O} />
        <path d="M40 22 L42 10 L48 20 M60 22 L58 10 L52 20" fill="#8c6ad6" {...O} />
        <ellipse cx="50" cy="38" rx="13" ry="16" fill="#8c6ad6" {...O} />
        <ellipse cx="50" cy="44" rx="7" ry="8" fill="#c0a8f0" />
        <Eye x={45} y={30} r={4.6} look={-0.2} />
        <Eye x={55} y={30} r={4.6} look={0.2} />
        <path d="M46 38 Q50 41 54 38 M47 38 l1 3 M53 38 l-1 3" fill="none" stroke={INK} strokeWidth={1.3} />
        <path d="M46 54 v6 M54 54 v6" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      </>
    ),
  },
];

/** Backdrops: [top, bottom, ground]. */
const BACKS: [string, string, string][] = [
  ['#c9ecff', '#86ccf2', '#8fd36a'],
  ['#fff0bf', '#ffc77a', '#e0b25e'],
  ['#d8f8e4', '#98e0b8', '#62bc84'],
  ['#ece2ff', '#c0aaf4', '#9c88da'],
  ['#ffe6dc', '#ffbca6', '#e89c7e'],
  ['#fff8cc', '#ffe58a', '#c8c060'],
  ['#d0f4f2', '#7cd4cc', '#4cac9e'],
  ['#ffdcee', '#ffa8cc', '#dc80ac'],
];

const hash = (cid: number, k: number) => (Math.imul(cid * 7 + k, 2654435761) >>> 13) & 0xffff;
export const animalVariant = (cid: number) => ({ creature: CREATURES[hash(cid, 3) % CREATURES.length], back: BACKS[hash(cid, 11) % BACKS.length] });

/** The face-down side of an animal card: a creature on a bright backdrop. */
export function AnimalArt({ cid, className }: { cid: number; className?: string }) {
  const { creature, back } = animalVariant(cid);
  const gid = `ag${cid}`;
  return (
    <svg className={className} viewBox="0 0 100 70" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={back[0]} />
          <stop offset="100%" stopColor={back[1]} />
        </linearGradient>
      </defs>
      <rect width="100" height="70" fill={`url(#${gid})`} />
      <circle cx="84" cy="12" r="14" fill="#fff" opacity="0.28" />
      <path d="M0 60 C20 55 40 58 60 56 C76 55 90 57 100 55 V70 H0 Z" fill={back[2]} />
      <path d="M0 64 C30 61 60 63 100 61 V70 H0 Z" fill="#000" opacity="0.08" />
      {creature.body}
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
