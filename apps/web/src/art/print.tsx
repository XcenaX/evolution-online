// The printed look of the «Эволюция» cards, after the rules scans: every animal is the same card back (cream, dark
// green frame, the big green lizard); a trait card has a header (English title in caps, Russian under it) in its
// print colour and a picture from the rules' trait pages. Art files: public/cards (tools/extract_card_art.py).
import { TRAITS, type TraitId } from '@evo/engine';

export const LIZARD = '/cards/lizard.png';
// both Specializations share one picture (the A/B card of the rules)
const ART: Partial<Record<TraitId, string>> = { specA: 'specialization', specB: 'specialization' };
export const traitArt = (t: TraitId) => `/cards/traits/${ART[t] ?? t}.png`;

/**
 * Header colours as printed: Carnivorous red, Parasite lilac, Fat tissue yellow, Swimming light blue, the rest cream.
 * «Время летать» in the same language: Trematode lilac (a parasite), Anglerfish dark sea, Flight sky, Shell sand,
 * Ink cloud ink violet, Ambush grass green, Intellect pink; the rest cream. «Континенты» as printed: Neoplasm lilac
 * (it lives on someone else's animal, like the Parasite), Aedificator sand (with its two red cubes); the rest cream.
 */
export type HeadTone = 'red' | 'lilac' | 'yellow' | 'blue' | 'cream' | 'sea' | 'sky' | 'sand' | 'ink' | 'grass' | 'pink';
const TONE: Partial<Record<TraitId, HeadTone>> = {
  carnivorous: 'red',
  parasite: 'lilac',
  fatTissue: 'yellow',
  swimming: 'blue',
  trematode: 'lilac',
  anglerfish: 'sea',
  flight: 'sky',
  shell: 'sand',
  inkCloud: 'ink',
  ambush: 'grass',
  intellect: 'pink',
  neoplasm: 'lilac',
  aedificator: 'sand',
};
export const headTone = (t: TraitId): HeadTone => TONE[t] ?? 'cream';

/** Specialization A / B: the big letter badge of its header (Latin «A» / «B», as printed: «типам (А и B)»). */
export const specLetter = (t: TraitId): string | null => (t === 'specA' ? 'A' : t === 'specB' ? 'B' : null);

/** The letter badge of a Specialization (nothing for other traits). */
export function SpecBadge({ trait, className }: { trait: TraitId; className?: string }) {
  const l = specLetter(trait);
  return l ? <b className={`spec-badge ${className ?? ''}`}>{l}</b> : null;
}

/** Header pictures that sit at the right end of the header, as printed (the fangs, the little animal). */
export const ART_RIGHT: Partial<Record<TraitId, true>> = { carnivorous: true, fatTissue: true };

// titles the cards print differently from the short English names
const EN: Partial<Record<TraitId, string>> = { big: 'High body weight', hibernation: 'Hibernation ability' };
/** The English title as printed on the card (caps). */
export const traitEn = (t: TraitId) => (EN[t] ?? TRAITS[t].en).toUpperCase();

/** The face-down side of every card: the animal back with the lizard (deck, discard, animals). */
export function LizardBack({ className }: { className?: string }) {
  return (
    <span className={`liz-back ${className ?? ''}`} aria-hidden>
      <img src={LIZARD} alt="" draggable={false} />
    </span>
  );
}

/** A trait picture from the rules (transparent PNG). */
export function TraitPic({ trait, className }: { trait: TraitId; className?: string }) {
  return <img className={`trait-pic ${className ?? ''}`} src={traitArt(trait)} alt="" draggable={false} />;
}
