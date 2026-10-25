// Card faces: a hand card (one or two trait halves), a big trait card for showcases and previews.
import { CARD_DEFS, TRAITS, type TraitId } from '@evo/engine';
import { CardBack } from '../art/animals';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';

export function TraitHalf({ trait, compact = false }: { trait: TraitId; compact?: boolean }) {
  const d = TRAITS[trait];
  return (
    <div className="half" style={{ ['--tc' as string]: TRAIT_COLOR[trait] }}>
      <TraitIcon trait={trait} size={compact ? 18 : 24} />
      <span className={`half-name ${d.name.length >= 12 && !d.name.includes(' ') ? 'long' : ''}`}>{d.name}</span>
      {d.food > 0 && <span className="half-food">+{d.food}</span>}
      {d.pair && <span className="half-pair" title="Парное свойство">⇄</span>}
    </div>
  );
}

/** A card from the hand, face up. `def` = card def id. */
export function CardFace({ def, compact = false }: { def: string; compact?: boolean }) {
  const d = CARD_DEFS[def];
  if (!d) return <CardBack className="card-back-svg" />;
  return (
    <div className={`card-face ${d.traits.length > 1 ? 'two' : 'one'}`}>
      <TraitHalf trait={d.traits[0]} compact={compact} />
      {d.traits[1] && <TraitHalf trait={d.traits[1]} compact={compact} />}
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
