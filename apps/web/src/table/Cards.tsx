// Card faces as printed (rules scans, the traits sheet): a cream card with a dark green frame; each trait has its
// header (the «+N» plate, the English title in caps, the Russian name) in the trait's print colour, the picture
// from the rules in the middle and the text under it. A two-trait card shows the second trait as the bottom half
// with its own header (upright here, not upside down as in the box), split by «или».
// Sizes scale with `--cw` (the card width), so the same face reads in the hand, enlarged and in the zoom.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CARD_DEFS, TRAITS, type TraitId } from '@evo/engine';
import { ART_RIGHT, LizardBack, SpecBadge, TraitPic, headTone, traitEn } from '../art/print';
import { plantSideArt, plantSideEn, plantSideName, plantSidePrint, plantSideText, plantSideTone, type PlantSide } from './plants';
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

/** The header of a card's plant side: the dark field of the print with its light text. */
export function PlantHead({ side }: { side: PlantSide }) {
  const name = plantSideName(side);
  return (
    <div className={`pc-head tone-${plantSideTone(side)}`}>
      <span className="pc-titles">
        <span className="pc-en">{plantSideEn(side)}</span>
        <span className={`pc-ru ${name.length >= 13 ? 'long' : ''}`}>{name}</span>
      </span>
    </div>
  );
}

/** The plant side of a card, as printed: a picture on a dark field and the text. */
export function PlantHalf({ side, text = true, art = true }: { side: PlantSide; text?: boolean; art?: boolean }) {
  return (
    <div className={`pc-half pc-plant tone-${plantSideTone(side)}`}>
      <PlantHead side={side} />
      {art && (
        <div className="pc-art">
          <img className="trait-pic" src={plantSideArt(side)} alt="" draggable={false} />
        </div>
      )}
      {text && <div className="pc-text">{plantSideText(side)}</div>}
    </div>
  );
}

/** A card from the hand, face up. `def` = card def id; `w` — width in px (sets the scale). */
export function CardFace({ def, compact = false, w }: { def: string; compact?: boolean; w?: number }) {
  const d = CARD_DEFS[def];
  if (!d) return <LizardBack className="pc-back" />;
  const side = d.plant;
  // the first half (a plant side goes first, as printed) and what lies under «или»
  const second = side ? d.traits[0] : d.traits[1];
  // large enough to read: the whole printed card, where the rules have it
  const print = side && !compact && w && w >= 180 ? plantSidePrint(side) : null;
  if (print)
    return (
      <div className="pc-print" style={{ ['--cw' as string]: `${w}px` }}>
        <img src={print} alt={plantSideName(side!)} draggable={false} />
      </div>
    );
  // small cards (a shrunk hand) show the headers and pictures only; a two-trait card needs a little more room
  const two = !!second;
  const text = !compact && (!w || w >= (two ? 120 : 90));
  const size = w && w >= 180 ? 'big' : w && w >= 124 ? 'md' : 'sm';
  return (
    <div className={`pc ${two ? 'two' : 'one'} ${compact ? 'compact' : ''} ${size}`} style={w ? { ['--cw' as string]: `${w}px` } : undefined}>
      {side ? <PlantHalf side={side} text={text} art={!compact} /> : <TraitHalf trait={d.traits[0]} text={text} art={!compact} />}
      {second && (
        <>
          <div className="pc-or">
            <span>или</span>
          </div>
          <TraitHalf trait={second} text={text} art={false} />
        </>
      )}
    </div>
  );
}

/** A plant side as one printed card: the played card over the table, the reference. */
export function PlantSideCard({ side, caption, w = 200 }: { side: PlantSide; caption?: string; w?: number }) {
  return (
    <div className="trait-card" style={{ ['--cw' as string]: `${w}px`, width: w }}>
      {caption && <div className="trait-card-cap">{caption}</div>}
      <div className={`pc one solo ${w >= 180 ? 'big' : w >= 124 ? 'md' : ''}`}>
        <PlantHalf side={side} />
      </div>
    </div>
  );
}

/** A plant side in a list (the plant's loupe, the phone sheet): its picture, name, note and text. */
export function PlantSideLine({ side, note }: { side: PlantSide; note?: ReactNode }) {
  return (
    <div className={`tline tone-${plantSideTone(side)}`}>
      <img className="tline-pic trait-pic" src={plantSideArt(side)} alt="" draggable={false} />
      <div className="tline-body">
        <div className="tline-head">
          <b className="tline-name">{plantSideName(side)}</b>
          <small className="tline-en">{plantSideEn(side)}</small>
          {note && <span className="tline-note">{note}</span>}
        </div>
        <p className="tline-text">{plantSideText(side)}</p>
      </div>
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
