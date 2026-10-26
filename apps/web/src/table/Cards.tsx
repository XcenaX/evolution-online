// Card faces: a hand card (one or two trait halves with name, food and text), a big trait card for showcases.
// Sizes scale with `--cw` (the card width), so the same face reads in the hand, enlarged and in the zoom.
import { CARD_DEFS, TRAITS, type TraitId } from '@evo/engine';
import { CardBack } from '../art/animals';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { traitLabel } from '../text';

export function TraitHalf({ trait, text = true }: { trait: TraitId; text?: boolean }) {
  const d = TRAITS[trait];
  return (
    <div className="half" style={{ ['--tc' as string]: TRAIT_COLOR[trait] }}>
      <div className="half-head">
        <span className="half-icon">
          <TraitIcon trait={trait} size={24} />
        </span>
        <span className={`half-name ${d.name.length >= 13 ? 'long' : ''}`}>{traitLabel(trait)}</span>
        {d.food > 0 && <span className="half-food">+{d.food}</span>}
      </div>
      {text && (
        <div className="half-text">
          {d.pair && <b className="half-tag">⇄ пара · </b>}
          {d.hostile && <b className="half-tag">на чужое · </b>}
          {d.text}
        </div>
      )}
    </div>
  );
}

/** A card from the hand, face up. `def` = card def id; `w` — width in px (sets the scale). */
export function CardFace({ def, compact = false, w }: { def: string; compact?: boolean; w?: number }) {
  const d = CARD_DEFS[def];
  if (!d) return <CardBack className="card-back-svg" />;
  // small cards (a shrunk hand) show the names only
  const text = !compact && (!w || w >= 100);
  return (
    <div className={`card-face ${d.traits.length > 1 ? 'two' : 'one'} ${compact ? 'compact' : ''}`} style={w ? { ['--cw' as string]: `${w}px` } : undefined}>
      <TraitHalf trait={d.traits[0]} text={text} />
      {d.traits[1] && <TraitHalf trait={d.traits[1]} text={text} />}
    </div>
  );
}

/** Big readable card of one trait: icon, name, food, text. */
export function BigTrait({ trait, caption }: { trait: TraitId; caption?: string }) {
  const d = TRAITS[trait];
  return (
    <div className="big-trait" style={{ ['--tc' as string]: TRAIT_COLOR[trait] }}>
      {caption && <div className="big-trait-cap">{caption}</div>}
      <div className="big-trait-icon">
        <TraitIcon trait={trait} size={56} />
      </div>
      <div className="big-trait-name">{d.name}</div>
      <div className="big-trait-tags">
        {d.food > 0 && <span className="tag food">+{d.food} к еде</span>}
        {d.pair && <span className="tag pair">парное</span>}
        {d.hostile && <span className="tag hostile">на чужое</span>}
      </div>
      <div className="big-trait-text">{d.text}</div>
    </div>
  );
}
