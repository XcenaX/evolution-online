// Card faces as printed (rules scans, the traits sheet): a cream card with a dark green frame; each trait has its
// header (the «+N» plate, the English title in caps, the Russian name) in the trait's print colour, the picture
// from the rules in the middle and the text under it. A two-trait card shows the second trait as the bottom half
// with its own header (upright here, not upside down as in the box), split by «или».
// Sizes scale with `--cw` (the card width), so the same face reads in the hand, enlarged and in the zoom.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CARD_DEFS, TRAITS, type TraitId } from '@evo/engine';
import { ART_RIGHT, LizardBack, SpecBadge, TraitPic, headTone, traitEn } from '../art/print';
import { traitLabel } from '../text';

/** The header of a printed trait card. */
export function CardHead({ trait, className }: { trait: TraitId; className?: string }) {
  const d = TRAITS[trait];
  return (
    <div className={`pc-head tone-${headTone(trait)} ${className ?? ''}`}>
      {d.food > 0 && <b className="pc-plus">+{d.food}</b>}
      <SpecBadge trait={trait} className="pc-spec" />
      <span className="pc-titles">
        <span className="pc-en">
          {d.pair && <i className="pc-arrow">←</i>}
          {traitEn(trait)}
          {d.pair && <i className="pc-arrow">→</i>}
        </span>
        <span className={`pc-ru ${d.name.length >= 13 ? 'long' : ''}`}>{traitLabel(trait)}</span>
      </span>
      {ART_RIGHT[trait] && <TraitPic trait={trait} className="pc-head-pic" />}
    </div>
  );
}

/** The card text without what the tags already say (an animal-only card opens with «Только животное.»). */
const bodyText = (trait: TraitId) => (TRAITS[trait].animalOnly ? TRAITS[trait].text.replace(/^Только животное\.\s*/, '') : TRAITS[trait].text);

function Tags({ trait }: { trait: TraitId }) {
  const d = TRAITS[trait];
  return (
    <>
      {d.animalOnly && <b className="pc-tag">только животным · </b>}
      {d.pair && d.hostile && <b className="pc-tag">на пару чужих · </b>}
      {d.pair && !d.hostile && <b className="pc-tag">на пару · </b>}
      {d.hostile && !d.pair && <b className="pc-tag">на чужое · </b>}
      {d.anyOwner && <b className="pc-tag">на любое · </b>}
    </>
  );
}

export function TraitHalf({ trait, text = true, art = true }: { trait: TraitId; text?: boolean; art?: boolean }) {
  const d = TRAITS[trait];
  return (
    <div className={`pc-half tone-${headTone(trait)}`}>
      <CardHead trait={trait} />
      {art && (
        <div className="pc-art">
          <TraitPic trait={trait} />
        </div>
      )}
      {text && (
        <div className="pc-text">
          <Tags trait={trait} />
          {bodyText(trait)}
        </div>
      )}
    </div>
  );
}

/** A card from the hand, face up. `def` = card def id; `w` — width in px (sets the scale). */
export function CardFace({ def, compact = false, w }: { def: string; compact?: boolean; w?: number }) {
  const d = CARD_DEFS[def];
  if (!d) return <LizardBack className="pc-back" />;
  // small cards (a shrunk hand) show the headers and pictures only; a two-trait card needs a little more room
  const two = d.traits.length > 1;
  const text = !compact && (!w || w >= (two ? 120 : 90));
  const size = w && w >= 180 ? 'big' : w && w >= 124 ? 'md' : 'sm';
  return (
    <div className={`pc ${d.traits.length > 1 ? 'two' : 'one'} ${compact ? 'compact' : ''} ${size}`} style={w ? { ['--cw' as string]: `${w}px` } : undefined}>
      <TraitHalf trait={d.traits[0]} text={text} art={!compact} />
      {d.traits[1] && (
        <>
          <div className="pc-or">
            <span>или</span>
          </div>
          <TraitHalf trait={d.traits[1]} text={text} art={false} />
        </>
      )}
    </div>
  );
}

/**
 * A trait in a list (the loupe, an expanded seat, the phone zoom): a little printed card — the picture, the name in
 * the header colour with the English title, «+N», a note (pair partner, fat), and the text.
 */
export function TraitLine({ trait, note }: { trait: TraitId; note?: ReactNode }) {
  const d = TRAITS[trait];
  return (
    <div className={`tline tone-${headTone(trait)}`}>
      <TraitPic trait={trait} className="tline-pic" />
      <div className="tline-body">
        <div className="tline-head">
          {d.food > 0 && <b className="tline-plus">+{d.food}</b>}
          <SpecBadge trait={trait} className="tline-spec" />
          <b className="tline-name">{d.name}</b>
          <small className="tline-en">{traitEn(trait)}</small>
          {note && <span className="tline-note">{note}</span>}
        </div>
        <p className="tline-text">{d.text}</p>
      </div>
    </div>
  );
}

/**
 * A button that stands for a trait (play it, drop it, use it): the trait's picture and its card colour, the same
 * colour language as the headers — Хищник red, Паразит lilac, Жировой запас yellow, Водоплавающее light blue, the
 * rest cream with green text. Same size as a plain button of the same class.
 */
export function TraitButton({ trait, className = 'btn', children, ...rest }: { trait: TraitId; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`${className} trait-btn tone-${headTone(trait)}`}>
      <TraitPic trait={trait} className="btn-pic" />
      <span className="btn-label">{children}</span>
    </button>
  );
}

/** One trait as a printed card (showcase of a played trait, the reference): header, picture, the full text. */
export function TraitCard({ trait, caption, w = 200 }: { trait: TraitId; caption?: string; w?: number }) {
  const d = TRAITS[trait];
  return (
    <div className="trait-card" style={{ ['--cw' as string]: `${w}px`, width: w }}>
      {caption && <div className="trait-card-cap">{caption}</div>}
      <div className={`pc one solo ${w >= 180 ? 'big' : w >= 124 ? 'md' : ''}`}>
        <div className={`pc-half tone-${headTone(trait)}`}>
          <CardHead trait={trait} />
          <div className="pc-art">
            <TraitPic trait={trait} />
          </div>
          <div className="pc-text">
            <Tags trait={trait} />
            {bodyText(trait)}
          </div>
        </div>
      </div>
    </div>
  );
}
