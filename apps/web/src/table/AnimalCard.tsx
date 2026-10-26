// One animal on the table: art (the face-down card), food / need, fat, traits and links, temporary marks.
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { CARD_DEFS, TRAITS, isFed, need, type Animal, type Cid, type PlayerView } from '@evo/engine';
import { AnimalArt } from '../art/animals';
import { Token } from '../art/bits';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { useDirector } from '../director/director';
import { CardFace } from './Cards';

export type TargetState = 'valid' | 'dim' | 'first' | undefined;

const shortLabel = (label: string) => label.split(' · ').pop() ?? '';

export function AnimalCard(props: {
  a: Animal;
  view: PlayerView;
  label: string;
  compact?: boolean;
  mine?: boolean;
  target?: TargetState;
  selected?: boolean;
  actionable?: boolean;
  onClick?: (e: MouseEvent) => void;
}) {
  const { a, view, compact = false, mine = false } = props;
  const mark = useDirector((s) => s.marks[`a${a.id}`]);
  const hidden = useDirector((s) => !!s.hidden[`a${a.id}`]);
  const lessFood = useDirector((s) => !!s.hidden[`f${a.id}`]);
  const lessFat = useDirector((s) => !!s.hidden[`y${a.id}`]);
  // a blue token still in flight (`fb`) is not shown yet either
  const lessBlue = useDirector((s) => !!s.hidden[`fb${a.id}`]);
  const labels = useDirector((s) => s.labels);
  const [peek, setPeek] = useState(false);

  const n = need(a);
  const food = Math.max(0, a.food - (lessFood ? 1 : 0));
  const blue = Math.min(food, Math.max(0, a.blue - (lessFood && lessBlue ? 1 : 0)));
  // red tokens first, then blue ones (the engine counts both)
  const colorAt = (i: number) => (i < food - blue ? 'red' : 'blue');
  const fed = isFed(a);
  const links = view.links.filter((l) => l.a === a.id || l.b === a.id);
  const back = mine ? CARD_DEFS[view.cards[a.id]] : undefined;
  const lastFilledFat = lessFat ? a.traits.map((t) => (t.trait === 'fatTissue' && t.fat ? t.cid : -1)).filter((c) => c >= 0).pop() : undefined;

  const style: CSSProperties = {};
  if (mark?.dx !== undefined) (style as Record<string, string>)['--dx'] = `${mark.dx}px`;
  if (mark?.dy !== undefined) (style as Record<string, string>)['--dy'] = `${mark.dy}px`;
  if (hidden) style.visibility = 'hidden';

  const cls = [
    'animal',
    compact ? 'compact' : 'large',
    mine ? 'mine' : 'theirs',
    fed ? 'fed' : '',
    a.hibernating ? 'sleeping' : '',
    props.target ? `t-${props.target}` : '',
    props.selected ? 'selected' : '',
    props.actionable ? 'actionable' : '',
    mark ? `m-${mark.cls}` : '',
  ].join(' ');

  const tip = `${props.label}\nЕда: ${a.food} из ${n}${a.hibernating ? ' (спячка)' : ''}${fed ? ' — сыто' : ''}${a.poisoned ? '\nОтравлено: погибнет в вымирание' : ''}`;

  return (
    <div className={cls} data-animal={a.id} style={style} onClick={props.onClick}>
      <div className="a-art" data-tip={tip}>
        {peek && back ? (
          <div className="a-peek">
            <CardFace def={view.cards[a.id]} compact />
          </div>
        ) : (
          <AnimalArt cid={a.id} className="a-svg" />
        )}
        <span className="a-num">{shortLabel(props.label)}</span>
        {fed && !a.hibernating && <span className="a-fed" title="Накормлено">✓</span>}
        {a.hibernating && (
          <span className="a-sleep">
            <TraitIcon trait="hibernation" size={compact ? 18 : 26} color="#cfe0ff" />
          </span>
        )}
        {a.poisoned && (
          <span className="a-poison" title="Отравлено">
            <TraitIcon trait="poisonous" size={compact ? 14 : 18} color="#b6ff5c" />
          </span>
        )}
        {back && !compact && (
          <button
            className="a-eye"
            data-tip={`Оборот карты: ${back.traits.map((t) => TRAITS[t].name).join(' / ')}`}
            onClick={(e) => {
              e.stopPropagation();
              setPeek((p) => !p);
            }}
          >
            ⟲
          </button>
        )}
      </div>
      <div className="a-food" data-tip={`Еда ${food} из ${n}`}>
        {Array.from({ length: Math.max(n, food) }, (_, i) =>
          i < food ? <Token key={i} color={colorAt(i)} size={compact ? 10 : 15} /> : <Token key={i} color="red" empty size={compact ? 10 : 15} />,
        )}
      </div>
      <div className="a-traits">
        {a.traits.map((t) => {
          const d = TRAITS[t.trait];
          const filled = t.trait === 'fatTissue' && t.fat && t.cid !== lastFilledFat;
          return (
            <TraitChip
              key={t.cid}
              cid={t.cid}
              trait={t.trait}
              compact={compact || !mine}
              big={!compact && !mine}
              tip={`${d.name}${d.food ? ` (+${d.food} к еде)` : ''}\n${d.text}`}
              extra={t.trait === 'fatTissue' ? <span data-fat={filled ? 'full' : 'empty'}>{filled ? <Token color="yellow" size={compact ? 9 : 13} /> : <Token color="yellow" empty size={compact ? 9 : 13} />}</span> : null}
            />
          );
        })}
        {links.map((l) => {
          const d = TRAITS[l.trait];
          const partner = l.a === a.id ? l.b : l.a;
          const role = l.trait === 'symbiosis' ? (l.a === a.id ? ' (симбионт)' : ' (под защитой)') : '';
          return (
            <TraitChip
              key={`l${l.id}`}
              cid={l.cid}
              trait={l.trait}
              compact={compact || !mine}
              big={!compact && !mine}
              pair={`${shortLabel(labels[partner] ?? '')}`}
              tip={`${d.name}${role} — в паре с ${labels[partner] ?? 'животным'}\n${d.text}`}
            />
          );
        })}
      </div>
    </div>
  );
}

function TraitChip(props: { big?: boolean; cid: Cid; trait: keyof typeof TRAITS; compact: boolean; tip: string; extra?: ReactNode; pair?: string }) {
  const mark = useDirector((s) => s.marks[`t${props.cid}`]);
  const d = TRAITS[props.trait];
  return (
    <span
      className={`chip ${props.pair !== undefined ? 'pair' : ''} ${mark ? `m-${mark.cls}` : ''}`}
      data-trait={props.cid}
      data-tip={props.tip}
      style={{ ['--tc' as string]: TRAIT_COLOR[props.trait] }}
    >
      <TraitIcon trait={props.trait} size={props.big ? 16 : props.compact ? 13 : 16} />
      {!props.compact && <span className="chip-name">{d.name}</span>}
      {d.food > 0 && <b className="chip-food">+{d.food}</b>}
      {props.pair !== undefined && <span className="chip-pair">⇄{props.pair}</span>}
      {props.extra}
    </span>
  );
}
