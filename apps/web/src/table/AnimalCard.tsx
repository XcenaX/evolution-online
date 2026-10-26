// One animal on the table, as in the box: the animal card (the printed back with the green lizard, the same for
// every animal; food cubes and «1/3» on it, number and states in the corners) with its trait cards tucked under it,
// their headers sticking out ABOVE the animal — the stack grows upwards, the newest trait on top. Owner identity is
// the coloured backing around the whole stack. Pair traits sit right above the card, on the same lane on both
// animals; side by side, one header lies across both (LinksLayer bridges them), elsewhere a connector joins them.
// Hover opens the loupe.
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { CARD_DEFS, TRAITS, isFed, need, type Animal, type Cid, type PlayerView, type TraitId } from '@evo/engine';
import { Token } from '../art/bits';
import { ART_RIGHT, LIZARD, TraitPic, headTone, traitEn } from '../art/print';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { useDirector } from '../director/director';
import { CardFace } from './Cards';
import { colorOf } from './layout';
import { loupe } from './loupeStore';
import { traitShort } from '../text';

export type TargetState = 'valid' | 'dim' | 'first' | undefined;
type Size = 'lg' | 'md' | 'sm';
type Link = PlayerView['links'][number];

const shortNo = (label: string) => label.split(' · ').pop() ?? '';

const lanesCache = new WeakMap<PlayerView, Map<number, number>>();
/**
 * The lane of each pair link between neighbours (animals next to each other in their owner's row): the header row
 * right above the card (0) and up, the same on both animals, so the headers line up and one can lie across both.
 * A link that would leave a hole in either stack, or joins animals that are not neighbours, gets no lane (-1): its
 * headers simply stack above the lanes and a connector joins them.
 */
export function linkLanes(view: PlayerView): Map<number, number> {
  let m = lanesCache.get(view);
  if (m) return m;
  m = new Map();
  const used = new Map<Cid, number>();
  const at = (id: Cid) => view.players.find((p) => p.id === view.animals[id]?.owner)?.animals.indexOf(id) ?? -1;
  for (const l of [...view.links].sort((x, y) => x.id - y.id)) {
    const ia = at(l.a);
    const ib = at(l.b);
    const k = used.get(l.a) ?? 0;
    if (ia >= 0 && ib >= 0 && Math.abs(ia - ib) === 1 && k === (used.get(l.b) ?? 0)) {
      used.set(l.a, k + 1);
      used.set(l.b, k + 1);
      m.set(l.id, k);
    } else m.set(l.id, -1);
  }
  lanesCache.set(view, m);
  return m;
}

/** The pair links of an animal in stack order from the card up: its lanes, then the links without one. */
function linksUp(view: PlayerView, id: Cid): Link[] {
  const lanes = linkLanes(view);
  const mine = view.links.filter((l) => l.a === id || l.b === id);
  const laned = mine.filter((l) => (lanes.get(l.id) ?? -1) >= 0).sort((x, y) => lanes.get(x.id)! - lanes.get(y.id)!);
  return [...laned, ...mine.filter((l) => (lanes.get(l.id) ?? -1) < 0)];
}

/** Header rows above an animal: its traits and its pair links. */
export function stackRows(view: PlayerView, id: Cid): number {
  return (view.animals[id]?.traits.length ?? 0) + view.links.filter((l) => l.a === id || l.b === id).length;
}

export function AnimalCard(props: {
  a: Animal;
  view: PlayerView;
  label: string;
  /** lg — my animals, md — opponents, sm — crowded seats / phones. */
  size?: Size;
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
  const laneRows = linksUp(view, a.id);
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
      {attacked && <AimMark />}
      {props.target === 'valid' && !attacked && !props.still && <span className="a-pick">{props.pickLabel ?? 'выбрать'}</span>}
      {(a.traits.length > 0 || laneRows.length > 0) && (
        <div className="a-traits">
          {/* the newest trait sticks out highest; the pair lanes lie right above the card */}
          {[...a.traits].reverse().map((t) => {
            const filled = t.trait === 'fatTissue' && t.fat && t.cid !== lastFilledFat;
            return (
              <TraitStrip
                key={t.cid}
                cid={t.cid}
                trait={t.trait}
                size={size}
                fat={t.trait === 'fatTissue' ? (filled ? 'full' : 'empty') : undefined}
                tok={tok - 3}
                bare={props.still}
              />
            );
          })}
          {laneRows
            .map((l) => {
              const partner = l.a === a.id ? l.b : l.a;
              return <TraitStrip key={`l${l.id}`} cid={l.cid} link={l.id} trait={l.trait} size={size} pair={shortNo(labels[partner] ?? '')} bare={props.still} />;
            })
            .reverse()}
        </div>
      )}
      <div className="a-art">
        <div className="a-pic">
          {peek && back ? (
            <div className="a-peek">
              <CardFace def={view.cards[a.id]} compact />
            </div>
          ) : (
            <img className="a-liz" src={LIZARD} alt="" draggable={false} />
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
 * The trait name that fits the header: the full one, if need be a little smaller (down to 12.5 px), then the short
 * one (down to 12 px); on a narrow header the picture gives up its place first (`tight`); an ellipsis is the last
 * resort. Returns the label, the font size (undefined: as styled) and `tight`. `pic` — the room the picture takes.
 */
function useFitName(full: string, short: string, pic: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<NameFit>({ label: full });
  const tightRef = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // the name box takes all the room left in the header, whatever its text: its width is the room — with the
      // picture and without it, whichever is shown now
      const shown = el.clientWidth + 0.5;
      const withPic = tightRef.current ? shown - pic : shown;
      const noPic = tightRef.current ? shown : shown + pic;
      // the titles box sets the base size (the name may be set smaller below)
      const cs = getComputedStyle(el.parentElement ?? el);
      const base = parseFloat(cs.fontSize);
      const w = (t: string) => textWidth(t, `${getComputedStyle(el).fontWeight} ${base}px ${cs.fontFamily}`);
      const pick = (label: string, min: number, room: number, tight?: boolean): NameFit | null => {
        const fs = Math.floor(((base * room) / w(label)) * 2) / 2;
        return w(label) <= room ? { label, tight } : fs >= min ? { label, fs, tight } : null;
      };
      const next =
        pick(full, 12.5, withPic) ??
        pick(short, 12, withPic) ??
        pick(full, 12.5, noPic, true) ??
        pick(short, 12, noPic, true) ?? { label: short, fs: 12, tight: true };
      tightRef.current = !!next.tight;
      setFit((f) => (f.label === next.label && f.fs === next.fs && !!f.tight === !!next.tight ? f : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    document.fonts?.ready.then(() => ref.current && measure());
    return () => ro.disconnect();
  }, [full, short, pic]);
  return [ref, fit] as const;
}

/** Room a header picture takes (its box plus the gap) by animal size. */
const PIC_W: Record<Size, number> = { lg: 34, md: 30, sm: 26 };

/**
 * One tucked trait card: its header sticking out above the animal, as printed — the trait's colour, «+N» on the
 * left, the English title in small caps over the Russian name, the trait's picture on the right.
 */
function TraitStrip(props: { cid: Cid; trait: TraitId; size: Size; pair?: string; link?: number; fat?: 'full' | 'empty'; tok?: number; bare?: boolean }) {
  const mark = useDirector((s) => (props.bare ? undefined : s.marks[`t${props.cid}`]));
  const d = TRAITS[props.trait];
  const [nameRef, name] = useFitName(d.name, traitShort(props.trait), PIC_W[props.size]);
  return (
    <div
      className={`chip tone-${headTone(props.trait)} ${props.pair !== undefined ? 'pair' : ''} ${name.tight ? 'tight' : ''} ${ART_RIGHT[props.trait] ? 'pic-badge' : ''} ${mark ? `m-${mark.cls}` : ''}`}
      data-trait={props.bare ? undefined : props.cid}
      data-link={props.bare ? undefined : props.link}
      style={{ ['--tc' as string]: TRAIT_COLOR[props.trait] }}
    >
      {d.food > 0 && <b className="chip-food">+{d.food}</b>}
      <span className="chip-titles">
        <span className="chip-en">
          {props.pair !== undefined && <i>←</i>}
          {traitEn(props.trait)}
          {props.pair !== undefined && <i>→</i>}
        </span>
        <span className="chip-name" ref={nameRef} title={d.name} style={name.fs ? { fontSize: name.fs } : undefined}>
          {name.label}
        </span>
      </span>
      {props.pair !== undefined && (
        <span className="chip-pair" title={`В паре с животным ${props.pair}`}>
          ⇄{props.pair}
        </span>
      )}
      {props.fat && (
        <span className="chip-fat" data-fat={props.bare ? undefined : props.fat}>
          {props.fat === 'full' ? <Token color="yellow" size={props.tok ?? 13} /> : <Token color="yellow" empty size={props.tok ?? 13} />}
        </span>
      )}
      <TraitPic trait={props.trait} className="chip-pic" />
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
