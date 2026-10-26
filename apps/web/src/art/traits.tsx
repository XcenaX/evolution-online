// Original placeholder icons for the traits (24×24, drawn with currentColor). Not publisher art.
import type { TraitId } from '@evo/engine';
import type { ReactNode } from 'react';
import { traitArt } from './print';

/** Accent colour of a trait: hunting — red, food — amber/green, defence — blue, pair traits — violet. */
export const TRAIT_COLOR: Record<TraitId, string> = {
  carnivorous: '#d9473a',
  fatTissue: '#e2a923',
  big: '#9a6b3f',
  swimming: '#2f8fd6',
  running: '#3aa8a0',
  mimicry: '#7a6bd6',
  scavenger: '#8b8f5a',
  symbiosis: '#b25bd1',
  piracy: '#c2553a',
  tailLoss: '#4f9e58',
  communication: '#a35cd6',
  grazing: '#7c9a2e',
  parasite: '#b8406e',
  hibernation: '#5a6fb0',
  poisonous: '#69b31f',
  cooperation: '#c45cc0',
  burrowing: '#8a6a45',
  camouflage: '#4b8f3f',
  sharpVision: '#d68a1f',
  shy: '#8fb3a8',
  rStrategy: '#d1739a',
  homeothermy: '#e0662e',
  // «Время летать»: the accents follow the header tones (art/print.tsx)
  viviparous: '#d98aa6',
  ambush: '#3f9a3a',
  intellect: '#e0609a',
  metamorphose: '#3f9e8f',
  flight: '#3b97dd',
  shell: '#c39a5a',
  specA: '#c98f2a',
  specB: '#9a8f2a',
  trematode: '#9a6fd0',
  anglerfish: '#1f4f7a',
  inkCloud: '#5a4a9a',
  // «Континенты»: the accents follow the printed cards (Neoplasm lilac, Aedificator sand) and the trait's picture
  herding: '#a0814a',
  migration: '#3f8fb8',
  suckerfish: '#2f8f8f',
  regeneration: '#4fae5f',
  cnidocytes: '#d05fa8',
  recombination: '#9f5fc8',
  aedificator: '#c39a5a',
  neoplasm: '#8f4fa8',
};

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const F = { fill: 'currentColor' } as const;

const ICONS = {
  carnivorous: <path {...F} d="M2.5 6.5Q12 2.5 21.5 6.5L19 9l-1.6 5.5L15.3 9.3 12 16.5 8.7 9.3 6.6 14.5 5 9z" />,
  fatTissue: (
    <>
      <path {...F} d="M12 2.8S5 10.6 5 15a7 7 0 0 0 14 0c0-4.4-7-12.2-7-12.2z" />
      <path d="M9 15.5a3 3 0 0 0 3 3" stroke="#fff8" strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </>
  ),
  big: (
    <>
      <path {...S} d="M8.5 8.5a3.5 3.5 0 0 1 7 0" />
      <path {...F} d="M5.5 9.5h13l2.2 10.5H3.3z" />
      <path d="M8 16h8" stroke="#fff8" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  swimming: <path {...S} d="M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 6 0M2 13c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 6 0M2 18c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 6 0" />,
  running: (
    <>
      <path {...F} d="M13 4.5a2.2 2.2 0 1 1 0 .1zM10 9l4-1.5 2.5 3.5 3 1-1 1.8-3.8-1.2-1.2-1.4-1.3 3.4 2.6 2.6-.6 5.3h-2.1l.3-4.2-3.4-2.8-1.7 3.6-4.3.9-.4-2 3.1-.8z" />
      <path {...S} d="M2 8h4M1.5 12h3.5M2.5 16h2.5" strokeWidth={1.6} />
    </>
  ),
  mimicry: (
    <>
      <path {...F} d="M3 6c3-1.5 6-1.6 9 .4 3-2 6-1.9 9-.4 0 6-2.4 11.5-7 12-1.2-1.6-1.4-3-2-3s-.8 1.4-2 3C5.4 17.5 3 12 3 6z" />
      <ellipse cx="8.2" cy="10" rx="2" ry="1.4" fill="#0007" />
      <ellipse cx="15.8" cy="10" rx="2" ry="1.4" fill="#0007" />
    </>
  ),
  scavenger: <path {...F} d="M6.2 4.2a2.3 2.3 0 0 1 3.4 2.6l7.6 7.6a2.3 2.3 0 1 1 2.6 3.4 2.3 2.3 0 1 1-3.4 2.6 2.3 2.3 0 0 1-2.6-3.4L6.2 9.4a2.3 2.3 0 0 1-3.4-2.6 2.3 2.3 0 1 1 3.4-2.6z" />,
  symbiosis: (
    <>
      <circle {...S} cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" fill="currentColor" opacity={0.55} />
      <circle {...S} cx="15" cy="12" r="6" />
    </>
  ),
  piracy: (
    <>
      <path {...S} d="M5 21V3" />
      <path {...F} d="M6 4h12l-2.5 4L18 12H6z" />
      <path d="M10 6.2l4 3.6M14 6.2l-4 3.6" stroke="#0008" strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  tailLoss: (
    <>
      <path {...S} d="M3 6c4 0 6 2 6 5s2 5 5 5" />
      <path {...S} d="M17 16c2 0 3 1 4 3" strokeDasharray="2 2.6" />
      <path {...S} d="M14 12.5l2.5 1.2M13.6 19.4l2.6-1.4" strokeWidth={1.6} />
    </>
  ),
  communication: (
    <>
      <circle {...F} cx="5" cy="12" r="2.6" />
      <circle {...F} cx="19" cy="12" r="2.6" />
      <path {...S} d="M9 8.5a5 5 0 0 1 6 0M9.5 15.5a4 4 0 0 0 5 0M7.5 5.5a8 8 0 0 1 9 0" strokeWidth={1.7} />
    </>
  ),
  grazing: <path {...F} d="M5 20c-1.3-5 0-11 4.5-13 1.4 3.5 1.6 9 .6 13zM19 20c1.3-5 0-11-4.5-13-1.4 3.5-1.6 9-.6 13zM9 4.5l1.5-2M15 4.5l-1.5-2" stroke="currentColor" strokeWidth={1.4} />,
  parasite: (
    <>
      <ellipse {...F} cx="12" cy="13.5" rx="5" ry="6" />
      <circle {...F} cx="12" cy="6" r="2.4" />
      <path {...S} d="M7.5 10L3 8M7 13.5H2.5M7.5 17L3 19.5M16.5 10L21 8M17 13.5h4.5M16.5 17l4.5 2.5" strokeWidth={1.6} />
    </>
  ),
  hibernation: (
    <>
      <path {...F} d="M13.5 3.5a8.5 8.5 0 1 0 7 12.8A7 7 0 0 1 13.5 3.5z" />
      <path {...S} d="M15 4h4l-4 4.5h4" strokeWidth={1.6} />
    </>
  ),
  poisonous: (
    <>
      <path {...F} d="M12 3c-4.4 0-7.5 3-7.5 7 0 2.4 1.1 4 2.6 5v3h9.8v-3c1.5-1 2.6-2.6 2.6-5 0-4-3.1-7-7.5-7z" />
      <circle cx="9.2" cy="10.4" r="1.8" fill="#0009" />
      <circle cx="14.8" cy="10.4" r="1.8" fill="#0009" />
      <path d="M10 18v2.5M12 18v2.5M14 18v2.5" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  cooperation: (
    <>
      <rect {...S} x="2.5" y="8.5" width="11" height="7" rx="3.5" />
      <rect {...S} x="10.5" y="8.5" width="11" height="7" rx="3.5" />
    </>
  ),
  burrowing: (
    <>
      <path {...F} d="M1.5 19c2-6 5.5-9 10.5-9s8.5 3 10.5 9z" />
      <ellipse cx="12" cy="17" rx="4" ry="2.4" fill="#000a" />
    </>
  ),
  camouflage: (
    <>
      <path {...F} d="M4 20C3 11 8 4 20 4c0 11-6 16-16 16z" />
      <path d="M5 19C9 14 12 11 16 8" stroke="#0006" strokeWidth={1.5} fill="none" strokeLinecap="round" />
    </>
  ),
  sharpVision: (
    <>
      <path {...F} d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" />
      <circle cx="12" cy="12" r="3.6" fill="#0009" />
      <circle cx="13.2" cy="10.8" r="1.1" fill="#fffc" />
    </>
  ),
  // gift set
  shy: (
    <>
      <path {...F} d="M8 2.5c1.6 0 2.4 3 2.4 7.5h-3C7 6 6.6 2.5 8 2.5zM16 2.5c1.4 0 1 3.5.6 7.5h-3c0-4.5.8-7.5 2.4-7.5z" />
      <ellipse {...F} cx="12" cy="15" rx="6.5" ry="5.8" />
      <circle cx="9.6" cy="14.2" r="1" fill="#0008" />
      <circle cx="14.4" cy="14.2" r="1" fill="#0008" />
    </>
  ),
  rStrategy: (
    <>
      <ellipse {...F} cx="7" cy="15.5" rx="3.6" ry="4.4" />
      <ellipse {...F} cx="17" cy="15.5" rx="3.6" ry="4.4" />
      <ellipse {...F} cx="12" cy="8" rx="3.6" ry="4.4" />
    </>
  ),
  homeothermy: (
    <>
      <path {...S} d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" />
      <circle {...F} cx="12" cy="17.6" r="2.2" />
      <path {...S} d="M12 9v6.5M17.5 6h3M17.5 9.5h2" strokeWidth={1.6} />
    </>
  ),
} as Record<TraitId, ReactNode>;

// «Время летать» and «Континенты» have no drawn glyphs: these traits show their picture from the rules instead
const ART_ICON = new Set<TraitId>([
  'viviparous', 'ambush', 'intellect', 'metamorphose', 'flight', 'shell', 'specA', 'specB', 'trematode', 'anglerfish', 'inkCloud',
  'herding', 'migration', 'suckerfish', 'regeneration', 'cnidocytes', 'recombination', 'aedificator', 'neoplasm',
]);

export function TraitIcon({ trait, size = 18, color }: { trait: TraitId; size?: number; color?: string }) {
  if (ART_ICON.has(trait)) return <img className="trait-icon art" src={traitArt(trait)} width={size} height={size} alt="" draggable={false} style={{ flex: 'none', objectFit: 'contain' }} />;
  return (
    <svg className="trait-icon" width={size} height={size} viewBox="0 0 24 24" style={{ color: color ?? TRAIT_COLOR[trait], flex: 'none' }} aria-hidden>
      {ICONS[trait]}
    </svg>
  );
}
