// One animal on the table, as on a real one: the animal card (owner-colour frame, creature, number, food slots,
// states) and its trait cards tucked under it, fanned downwards — one strip with the trait name per card.
// Pair traits show a strip on both animals (joined by a connector, LinksLayer). Hover opens the loupe.
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { CARD_DEFS, TRAITS, isFed, need, type Animal, type Cid, type PlayerView, type TraitId } from '@evo/engine';
import { AnimalArt } from '../art/animals';
import { Token } from '../art/bits';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { useDirector } from '../director/director';
import { CardFace } from './Cards';
import { colorOf } from './layout';
import { loupe } from './loupeStore';
import { traitShort } from '../text';

export type TargetState = 'valid' | 'dim' | 'first' | undefined;

const shortNo = (label: string) => label.split(' · ').pop() ?? '';

export function AnimalCard(props: {
  a: Animal;
  view: PlayerView;
  label: string;
  /** lg — my animals, md — opponents, sm — crowded seats / phones. */
  size?: 'lg' | 'md' | 'sm';
  mine?: boolean;
  target?: TargetState;
  selected?: boolean;
  actionable?: boolean;
  /** No loupe / no clicks (copies in panels). */
  still?: boolean;
  /** Label of the target frame («выбрать», «под прицелом»). */
  pickLabel?: string;
  onClick?: (e: MouseEvent) => void;
}) {
  const { a, view, size = 'md', mine = false } = props;
  // copies in panels (`still`) show the animal as given: no marks, nothing held back
  const live = !props.still;
  const mark = useDirector((s) => (live ? s.marks[`a${a.id}`] : undefined));
  const hidden = useDirector((s) => live && !!s.hidden[`a${a.id}`]);
  const lessFood = useDirector((s) => live && !!s.hidden[`f${a.id}`]);
  const lessFat = useDirector((s) => live && !!s.hidden[`y${a.id}`]);
  // a blue token still in flight (`fb`) is not shown yet either
  const lessBlue = useDirector((s) => live && !!s.hidden[`fb${a.id}`]);
  // the attack being shown right now: its target wears the crosshair
  const aimed = useDirector((s) => {
    const e = s.current;
    if (!e) return false;
    if (e.e === 'attack') return e.target === a.id;
    if (e.e === 'redirected') return e.to === a.id;
    return false;
  });
  const labels = useDirector((s) => s.labels);
  const [peek, setPeek] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const n = need(a);
  const food = Math.max(0, a.food - (lessFood ? 1 : 0));
  const blue = Math.min(food, Math.max(0, a.blue - (lessFood && lessBlue ? 1 : 0)));
  // red tokens first, then blue ones (the engine counts both)
  const colorAt = (i: number) => (i < food - blue ? 'red' : 'blue');
  const fed = isFed(a);
  const links = view.links.filter((l) => l.a === a.id || l.b === a.id);
  const back = mine ? CARD_DEFS[view.cards[a.id]] : undefined;
  const lastFilledFat = lessFat ? a.traits.map((t) => (t.trait === 'fatTissue' && t.fat ? t.cid : -1)).filter((c) => c >= 0).pop() : undefined;
  const attacked = !props.still && (aimed || (!!view.pending && view.pending.attack.target === a.id));

  const style: CSSProperties = { ['--pc' as string]: colorOf(view, a.owner) };
  if (mark?.dx !== undefined) (style as Record<string, string>)['--dx'] = `${mark.dx}px`;
  if (mark?.dy !== undefined) (style as Record<string, string>)['--dy'] = `${mark.dy}px`;
  if (hidden) style.visibility = 'hidden';

  const cls = [
    'animal',
    `sz-${size}`,
    mine ? 'mine' : 'theirs',
    fed ? 'fed' : 'hungry',
    a.hibernating ? 'sleeping' : '',
    props.target ? `t-${props.target}` : '',
    attacked ? 't-aimed' : '',
    props.selected ? 'selected' : '',
    props.actionable ? 'actionable' : '',
    mark ? `m-${mark.cls}` : '',
  ].join(' ');

  const slots = Math.max(n, food);
  const tok = size === 'lg' ? 20 : size === 'md' ? 17 : 15;
  const icon = size === 'sm' ? 13 : 16;

  return (
    <div
      ref={ref}
      className={cls}
      data-animal={props.still ? undefined : a.id}
      style={style}
      onClick={props.onClick}
      onPointerEnter={(e) => {
        if (!props.still && e.pointerType !== 'touch' && ref.current) loupe.enter(a.id, ref.current);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') loupe.leave(ref.current ?? undefined);
      }}
      onPointerDown={(e) => {
        // touch: a long press opens the loupe (a tap is a click)
        if (props.still || e.pointerType !== 'touch') return;
        clearTimeout(press.current);
        const el = ref.current;
        press.current = setTimeout(() => el && loupe.enter(a.id, el, true), 450);
      }}
      onPointerUp={() => clearTimeout(press.current)}
      onPointerCancel={() => clearTimeout(press.current)}
    >
      <div className="a-art">
        <div className="a-pic">
        {peek && back ? (
          <div className="a-peek">
            <CardFace def={view.cards[a.id]} compact />
          </div>
        ) : (
          <AnimalArt cid={a.id} className="a-svg" />
        )}
        <span className="a-num">{shortNo(props.label)}</span>
        <span className="a-badges">
          {fed && !a.hibernating && <span className="a-badge fed">✓</span>}
          {a.hibernating && (
            <span className="a-badge sleep">
              <TraitIcon trait="hibernation" size={size === 'sm' ? 12 : 15} color="#dfe8ff" />
            </span>
          )}
          {a.poisoned && (
            <span className="a-badge poison">
              <TraitIcon trait="poisonous" size={size === 'sm' ? 12 : 15} color="#c6ff6a" />
            </span>
          )}
        </span>
        {back && size === 'lg' && !props.still && (
          <button
            className="a-eye"
            data-tip={`Карта этого животного: ${back.traits.map((t) => TRAITS[t].name).join(' / ')}`}
            onClick={(e) => {
              e.stopPropagation();
              setPeek((p) => !p);
            }}
          >
            ⟲
          </button>
        )}
        </div>
        <div className={`a-food ${food >= n ? 'full' : ''}`}>
          <span className="a-food-slots">
            {Array.from({ length: slots }, (_, i) =>
              i < food ? <Token key={i} color={colorAt(i)} size={tok} /> : <Token key={i} color="red" empty size={tok} />,
            )}
          </span>
          <b className="a-food-n">
            {Math.min(food, n)}/{n}
          </b>
        </div>
      </div>
      {attacked && <AimMark />}
      {props.target === 'valid' && !attacked && !props.still && <span className="a-pick">{props.pickLabel ?? 'выбрать'}</span>}
      {(a.traits.length > 0 || links.length > 0) && (
        <div className="a-traits">
          {links.map((l) => {
            const partner = l.a === a.id ? l.b : l.a;
            return <TraitStrip key={`l${l.id}`} cid={l.cid} link={l.id} trait={l.trait} icon={icon} pair={`⇄${shortNo(labels[partner] ?? '')}`} bare={props.still} />;
          })}
          {a.traits.map((t) => {
            const filled = t.trait === 'fatTissue' && t.fat && t.cid !== lastFilledFat;
            return (
              <TraitStrip
                key={t.cid}
                cid={t.cid}
                trait={t.trait}
                icon={icon}
                fat={t.trait === 'fatTissue' ? (filled ? 'full' : 'empty') : undefined}
                tok={tok - 3}
                bare={props.still}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

let measurer: CanvasRenderingContext2D | null | undefined;
const textWidths = new Map<string, number>();
/** Width of a text line in px for a CSS font (canvas, cached). */
function textWidth(text: string, font: string) {
  const key = `${font}|${text}`;
  let w = textWidths.get(key);
  if (w === undefined) {
    if (measurer === undefined) measurer = document.createElement('canvas').getContext('2d');
    if (!measurer) return 0;
    measurer.font = font;
    w = measurer.measureText(text).width;
    textWidths.set(key, w);
  }
  return w;
}

type NameFit = { label: string; fs?: number; tight?: boolean };
/**
 * The trait name that fits the strip: the full one, if need be a little smaller (down to 12.5 px), then the short
 * one (down to 12 px); on a narrow strip the icon gives up its place first (`tight`, the colour edge stays); an
 * ellipsis is the last resort. Returns the label, the font size (undefined: as styled) and `tight`.
 */
function useFitName(full: string, short: string, icon: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<NameFit>({ label: full });
  const tightRef = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // the name box takes all the room left in the strip, whatever its text: its width is the room — with the
      // icon (4 px gap) and without it, whichever is shown now
      const shown = el.clientWidth + 0.5;
      const withIcon = tightRef.current ? shown - icon - 4 : shown;
      const noIcon = tightRef.current ? shown : shown + icon + 4;
      // the strip's own font is the base (the name may be set smaller below)
      const cs = getComputedStyle(el.parentElement ?? el);
      const base = parseFloat(cs.fontSize);
      const w = (t: string) => textWidth(t, `${cs.fontWeight} ${base}px ${cs.fontFamily}`);
      const pick = (label: string, min: number, room: number, tight?: boolean): NameFit | null => {
        const fs = Math.floor(((base * room) / w(label)) * 2) / 2;
        return w(label) <= room ? { label, tight } : fs >= min ? { label, fs, tight } : null;
      };
      const next =
        pick(full, 12.5, withIcon) ??
        pick(short, 12, withIcon) ??
        pick(full, 12.5, noIcon, true) ??
        pick(short, 12, noIcon, true) ?? { label: short, fs: 12, tight: true };
      tightRef.current = !!next.tight;
      setFit((f) => (f.label === next.label && f.fs === next.fs && !!f.tight === !!next.tight ? f : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    document.fonts?.ready.then(() => ref.current && measure());
    return () => ro.disconnect();
  }, [full, short, icon]);
  return [ref, fit] as const;
}

/** One tucked trait card: the strip that sticks out under the animal. */
function TraitStrip(props: { cid: Cid; trait: TraitId; icon: number; pair?: string; link?: number; fat?: 'full' | 'empty'; tok?: number; bare?: boolean }) {
  const mark = useDirector((s) => (props.bare ? undefined : s.marks[`t${props.cid}`]));
  const d = TRAITS[props.trait];
  const [nameRef, name] = useFitName(d.name, traitShort(props.trait), props.icon);
  return (
    <div
      className={`chip ${props.pair ? 'pair' : ''} ${name.tight ? 'tight' : ''} ${mark ? `m-${mark.cls}` : ''}`}
      data-trait={props.bare ? undefined : props.cid}
      data-link={props.bare ? undefined : props.link}
      style={{ ['--tc' as string]: TRAIT_COLOR[props.trait] }}
    >
      <TraitIcon trait={props.trait} size={props.icon} />
      <span className="chip-name" ref={nameRef} title={d.name} style={name.fs ? { fontSize: name.fs } : undefined}>
        {name.label}
      </span>
      {props.pair && <span className="chip-pair" title={`В паре с ${props.pair}`}>{props.pair}</span>}
      {props.fat && (
        <span className="chip-fat" data-fat={props.bare ? undefined : props.fat}>
          {props.fat === 'full' ? <Token color="yellow" size={props.tok ?? 13} /> : <Token color="yellow" empty size={props.tok ?? 13} />}
        </span>
      )}
      {d.food > 0 && <b className="chip-food">+{d.food}</b>}
    </div>
  );
}

/** The red crosshair of an attacked animal (ЭСБМ TargetMark). */
export function AimMark() {
  return (
    <span className="aim-mark" aria-label="Цель атаки">
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="15" />
        <circle cx="24" cy="24" r="5" />
        <path d="M24 2v11M24 35v11M2 24h11M35 24h11" />
      </svg>
      <b>Цель</b>
    </span>
  );
}
