// The printed look of the «Эволюция» cards, after the rules scans: every animal is the same card back (cream, dark
// green frame, the big green lizard); a trait card has a header (English title in caps, Russian under it) in its
// print colour and a picture from the rules' trait pages. Art files: public/cards (tools/extract_card_art.py).
import { TRAITS, type TraitId } from '@evo/engine';

export const LIZARD = '/cards/lizard.png';
export const traitArt = (t: TraitId) => `/cards/traits/${t}.png`;

/** Header colours as printed: Carnivorous red, Parasite lilac, Fat tissue yellow, Swimming light blue, the rest cream. */
export type HeadTone = 'red' | 'lilac' | 'yellow' | 'blue' | 'cream';
const TONE: Partial<Record<TraitId, HeadTone>> = { carnivorous: 'red', parasite: 'lilac', fatTissue: 'yellow', swimming: 'blue' };
export const headTone = (t: TraitId): HeadTone => TONE[t] ?? 'cream';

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
