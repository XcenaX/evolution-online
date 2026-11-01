// One animal on the table, as in the box: the animal card (the printed back with the green lizard, the same for
// every animal; food cubes and «1/3» on it, number and states in the corners) with its trait cards tucked under it,
// their headers sticking out ABOVE the animal — the stack grows upwards, the newest trait on top. Owner identity is
// the coloured backing around the whole stack. Right above the card lies the bridge lane: the pair card between this
// animal and its right neighbour lies there across the gap, overlapping both cards (the left neighbour's pair card
// covers the left half of the lane). A stack taller than its room first thins its headers to one line, then folds
// the oldest into «+N ещё» (hover / tap unfolds it; the loupe always shows everything). Hover opens the loupe.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { CARD_DEFS, LOC_NAMES, TRAITS, has, isFed, isOff, need, pendingAttack, type Animal, type Cid, type PlayerView, type Remnant, type TraitId } from '@evo/engine';
import { Shelter, Token } from '../art/bits';
import { ART_RIGHT, LIZARD, SpecBadge, TraitPic, headTone, traitArt, traitEn } from '../art/print';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { useDirector } from '../director/director';
import { CardFace } from './Cards';
import { colorOf } from './layout';
import { loupe } from './loupeStore';
import { traitShort } from '../text';
import type { AnimalPairs, Link } from './pairs';

export type TargetState = 'valid' | 'dim' | 'first' | undefined;
type Size = 'lg' | 'md' | 'sm';

const shortNo = (label: string) => label.split(' · ').pop() ?? '';

/** A thin (one-line) header takes this share of a full header row (CSS `--shc`). */
export const THIN = 0.66;

type StackItem = { k: 'trait'; t: Animal['traits'][number] } | { k: 'loose'; l: Link };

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
  /** Pair cards on the gaps beside it and its loose links (a row gives them; copies show every link as a header). */
  pairs?: AnimalPairs;
  /** Room for the headers above the card, in full header rows (the bridge lane included). */
  stackRows?: number;
  /** Stacking order in its row: a pair card lying over the right neighbour stays on top of it. */
  zi?: number;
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
  // a shelter token on its way
  const lessCover = useDirector((s) => live && !!s.hidden[`c${a.id}`]);
  // the attack being shown right now: its target wears the crosshair
  const aimed = useDirector((s) => {
    const e = s.current;
    if (!e) return false;
    if (e.e === 'attack') return e.target === a.id;
    if (e.e === 'redirected') return e.to === a.id;
    if (e.e === 'ambush') return e.target === a.id;
    if (e.e === 'plantAttack') return e.target === a.id;
    return false;
  });
  // an Ambush window of mine: the animal taking food wears the crosshair
  const ambushed = useDirector((s) => live && s.idle && s.legal.some((i) => i.t === 'ambush') && s.view?.pending?.kind === 'ambush' && s.view.pending.target === a.id);
  const labels = useDirector((s) => s.labels);
  const [peek, setPeek] = useState(false);
  // the folded stack unfolded (hover, or a tap on touch)
  const [unfold, setUnfold] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const n = need(a);
  const food = Math.max(0, a.food - (lessFood ? 1 : 0));
  const blue = Math.min(food, Math.max(0, a.blue - (lessFood && lessBlue ? 1 : 0)));
  // red tokens first, then blue ones (the engine counts both)
  const colorAt = (i: number) => (i < food - blue ? 'red' : 'blue');
  const fed = isFed(a);
  const pairs: AnimalPairs = props.pairs ?? { loose: view.links.filter((l) => l.a === a.id || l.b === a.id) };
  // one pair card at most on each side: the lane is one header row
  const lane = pairs.left || pairs.right ? 1 : 0;
  // from the top down: the traits, newest first, then the loose pair links
  const items: StackItem[] = [...[...a.traits].reverse().map((t) => ({ k: 'trait' as const, t })), ...pairs.loose.map((l) => ({ k: 'loose' as const, l }))];
  const room = (props.stackRows ?? Infinity) - lane;
  const mode = items.length <= room + 0.01 ? 'full' : items.length * THIN <= room + 0.01 ? 'thin' : 'fold';
  // folded: the newest headers that fit, thin, then «+N ещё» for the rest
  const shown = mode === 'fold' ? Math.max(0, Math.floor((room - THIN) / THIN + 0.01)) : items.length;
  const back = mine ? CARD_DEFS[view.cards[a.id]] : undefined;
  const lastFilledFat = lessFat ? a.traits.map((t) => (t.trait === 'fatTissue' && t.fat ? t.cid : -1)).filter((c) => c >= 0).pop() : undefined;
  const attacked = !props.still && (aimed || ambushed || pendingAttack(view)?.target === a.id);
  // «Время летать»: a revealed Anglerfish lies face up (its Carnivore is printed on the card); mine still face down
  // shows me a hint; flags of the turn
  const revealed = a.traits.some((t) => t.innate);
  const secret = mine && !revealed && view.cards[a.id] === 'anglerfish' && a.traits.length === 0 && !view.links.some((l) => l.a === a.id || l.b === a.id);
  const badge = size === 'sm' ? 12 : 15;

  const style: CSSProperties = { ['--pc' as string]: colorOf(view, a.owner) };
  if (props.zi !== undefined) (style as Record<string, string | number>)['--zi'] = props.zi;
  if (mark?.dx !== undefined) (style as Record<string, string>)['--dx'] = `${mark.dx}px`;
  if (mark?.dy !== undefined) (style as Record<string, string>)['--dy'] = `${mark.dy}px`;
  if (hidden) style.visibility = 'hidden';

  const cls = [
    'animal',
    `sz-${size}`,
    mine ? 'mine' : 'theirs',
    fed ? 'fed' : 'hungry',
    a.hibernating ? 'sleeping' : '',
    a.shelled ? 'shelled' : '',
    a.paralysed ? 'paralysed' : '',
    a.drugged ? 'drugged' : '',
    revealed ? 'angler' : '',
    props.target ? `t-${props.target}` : '',
    attacked ? 't-aimed' : '',
    props.selected ? 'selected' : '',
    props.actionable ? 'actionable' : '',
    mark ? `m-${mark.cls}` : '',
    unfold && mode === 'fold' ? 'stack-open' : '',
  ].join(' ');

  // a stack unfolded by a tap closes on any press elsewhere
  useEffect(() => {
    if (!unfold) return;
    const off = (e: PointerEvent) => {
      if (!ref.current?.querySelector('.a-traits')?.contains(e.target as Node)) setUnfold(false);
    };
    window.addEventListener('pointerdown', off, true);
    return () => window.removeEventListener('pointerdown', off, true);
  }, [unfold]);

  const slots = Math.max(n, food);
  const item = (it: StackItem, thin: boolean, bare: boolean | undefined) => {
    if (it.k === 'trait') {
      const t = it.t;
      const filled = t.trait === 'fatTissue' && t.fat && t.cid !== lastFilledFat;
      return (
        <TraitStrip
          key={t.cid}
          cid={t.cid}
          trait={t.trait}
          size={size}
          thin={thin}
          fat={t.trait === 'fatTissue' ? (filled ? 'full' : 'empty') : undefined}
          tok={tok - 3}
          bare={bare}
          off={isOff(a, t.cid) || !!a.paralysed || !!a.drugged}
          tumour={isOff(a, t.cid)}
          herd={t.trait === 'herding' ? herd : undefined}
        />
      );
    }
    const l = it.l;
    const partner = l.a === a.id ? l.b : l.a;
    return <TraitStrip key={`l${l.id}`} cid={l.cid} link={l.id} trait={l.trait} size={size} thin={thin} pair={shortNo(labels[partner] ?? '')} bare={bare} off={linkOff(view, l)} />;
  };
  // Herding: how many herding animals and predators share its location (all players)
  const herd = a.traits.some((t) => t.trait === 'herding') ? herdOf(view, a) : undefined;
  const tok = size === 'lg' ? 22 : size === 'md' ? 18 : 15;

  return (
    <div
      ref={ref}
      className={cls}
      data-animal={props.still ? undefined : a.id}
      style={style}
      onClick={props.onClick}
      onPointerEnter={(e) => {
        if (!props.still && e.pointerType !== 'touch' && ref.current && !unfold) loupe.enter(a.id, ref.current);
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
      {items.length > 0 && (
        <div className="a-traits" onPointerLeave={(e) => e.pointerType !== 'touch' && setUnfold(false)}>
          {items.slice(0, shown).map((it) => item(it, mode !== 'full', props.still))}
          {mode === 'fold' && (
            <button
              className="chip thin a-more"
              onPointerEnter={(e) => {
                if (e.pointerType === 'touch') return;
                // the unfolded stack says it all: no loupe over it
                loupe.leave(ref.current ?? undefined);
                setUnfold(true);
              }}
              onClick={(e) => {
                e.stopPropagation();
                loupe.leave(ref.current ?? undefined);
                setUnfold((u) => !u);
              }}
            >
              +{items.length - shown} ещё
            </button>
          )}
          {/* unfolded: the whole stack in full over the table, from the card up */}
          {mode === 'fold' && unfold && <div className="a-traits-pop">{items.map((it) => item(it, false, true))}</div>}
        </div>
      )}
      {lane > 0 && (
        <div className="a-lane">
          {pairs.right && <TraitStrip key={`b${pairs.right.id}`} cid={pairs.right.cid} link={pairs.right.id} trait={pairs.right.trait} size={size} bridge bare={props.still} off={linkOff(view, pairs.right)} />}
        </div>
      )}
      <div className="a-art">
        <div className="a-pic">
          {peek && back ? (
            <div className="a-peek">
              <CardFace def={view.cards[a.id]} compact />
            </div>
          ) : revealed ? (
            <img className="a-angler" src={traitArt('anglerfish')} alt="Удильщик" draggable={false} />
          ) : (
            <img className="a-liz" src={LIZARD} alt="" draggable={false} />
          )}
          {a.shelled && (
            <span className="a-shell" title="В раковине до конца хода: не атакуется, не получает еду">
              <img src={traitArt('shell')} alt="" draggable={false} />
              <b>в раковине</b>
            </span>
          )}
          {a.paralysed && (
            <span className="a-para" data-tip="Стрекательные клетки: до начала следующего хода все свойства не действуют, потребность — 1">
              <img src={traitArt('cnidocytes')} alt="" draggable={false} />
              паралич
            </span>
          )}
          {a.drugged && (
            <span className="a-para a-drug" data-tip="Лекарственное: накормлено, но до конца фазы питания свойства не действуют">
              <img src="/cards/plants/traits/officinalis.png" alt="" draggable={false} />
              дурман
            </span>
          )}
          {a.cover && !lessCover && (
            <span className="a-cover" data-tip="Убежище: до вымирания никто не может атаковать это животное">
              <Shelter size={size === 'sm' ? 22 : 28} />
            </span>
          )}
          {secret && !peek && (
            <span className="a-secret" data-tip="Это твой Удильщик: если нападут на твоё животное без свойств, его можно вскрыть">
              <img src={traitArt('anglerfish')} alt="" draggable={false} />
              Удильщик
            </span>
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
            {a.inkUsed && (
              <span className="a-badge used" data-tip="Чернильное облако уже потрачено в этом ходу">
                <img src={traitArt('inkCloud')} alt="" width={badge} height={badge} />
              </span>
            )}
            {a.intellectUsed && (
              <span className="a-badge used" data-tip="Интеллект уже потрачен в этом ходу">
                <img src={traitArt('intellect')} alt="" width={badge} height={badge} />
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
 * left, the English title in small caps over the Russian name, the trait's picture on the right. `thin`: one line,
 * the Russian name only (a crowded stack). `bridge`: the pair card lying across the gap to the right neighbour.
 * `pair`: a loose pair link (not neighbours), with the partner's number.
 */
export function TraitStrip(props: {
  cid: Cid;
  trait: TraitId;
  size: Size;
  pair?: string;
  link?: number;
  bridge?: boolean;
  thin?: boolean;
  fat?: 'full' | 'empty';
  tok?: number;
  bare?: boolean;
  /** Does not work now (under a Neoplasm, or the animal is paralysed). */
  off?: boolean;
  /** Switched off by a Neoplasm lying under it (marked «опухоль»). */
  tumour?: boolean;
  /** Herding: herding animals vs predators in the location. */
  herd?: { herd: number; preds: number; loc: string };
}) {
  const mark = useDirector((s) => (props.bare ? undefined : s.marks[`t${props.cid}`]));
  const d = TRAITS[props.trait];
  const bridge = !!props.bridge;
  const loose = props.pair !== undefined;
  const [nameRef, name] = useFitName(d.name, traitShort(props.trait), loose ? 0 : PIC_W[props.size]);
  return (
    <div
      className={`chip tone-${headTone(props.trait)} ${loose ? 'pair' : ''} ${bridge ? 'bridge' : ''} ${props.thin ? 'thin' : ''} ${name.tight ? 'tight' : ''} ${ART_RIGHT[props.trait] ? 'pic-badge' : ''} ${props.off ? 'off' : ''} ${props.tumour ? 'tumour' : ''} ${mark ? `m-${mark.cls}` : ''}`}
      data-trait={props.bare ? undefined : props.cid}
      data-link={props.bare ? undefined : props.link}
      style={{ ['--tc' as string]: TRAIT_COLOR[props.trait] }}
    >
      {d.food > 0 && <b className="chip-food">+{d.food}</b>}
      <SpecBadge trait={props.trait} />
      <span className="chip-titles">
        <span className="chip-en">
          {(loose || bridge) && <i>←</i>}
          {traitEn(props.trait)}
          {(loose || bridge) && <i>→</i>}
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
      {props.herd && (
        <span
          className={`chip-herd ${props.herd.herd >= props.herd.preds ? 'safe' : ''}`}
          data-tip={`Стадных ${props.herd.loc}: ${props.herd.herd}, хищников: ${props.herd.preds} — ${props.herd.herd >= props.herd.preds ? 'не атакуется' : 'хищников больше, защиты нет'}`}
        >
          {props.herd.herd}:{props.herd.preds}
        </span>
      )}
      {props.fat && (
        <span className="chip-fat" data-fat={props.bare ? undefined : props.fat}>
          {props.fat === 'full' ? <Token color="yellow" size={props.tok ?? 13} /> : <Token color="yellow" empty size={props.tok ?? 13} />}
        </span>
      )}
      <TraitPic trait={props.trait} className="chip-pic" />
      {/* a Trematode across the gap: +1 for the animal on each side */}
      {bridge && d.food > 0 && <b className="chip-food right">+{d.food}</b>}
    </div>
  );
}

/** A pair card does not work while one of its animals is paralysed (Cnidocytes). */
const linkOff = (view: PlayerView, l: Link) => [l.a, l.b].some((id) => view.animals[id]?.paralysed || view.animals[id]?.drugged);

const LOC_IN_SHORT: Record<string, string> = { laurasia: 'в Лавразии', gondwana: 'в Гондване', ocean: 'в Океане' };

/** Herding: herding animals and predators (working traits) in the animal's location, all players. */
function herdOf(view: PlayerView, a: Animal) {
  let herd = 0;
  let preds = 0;
  for (const o of Object.values(view.animals)) {
    if (!o || o.loc !== a.loc) continue;
    if (has(o, 'herding')) herd++;
    if (has(o, 'carnivorous')) preds++;
  }
  return { herd, preds, loc: a.loc ? LOC_IN_SHORT[a.loc] : 'здесь' };
}

/**
 * Regeneration: an eaten animal's trait cards still lying in its row, waiting for a new animal card (put under them
 * at the extinction). Their headers as on an animal; under them an empty dashed place where the animal was.
 */
export function RemnantCard({ r, view, label, size = 'md', stackRows }: { r: Remnant; view: PlayerView; label: string; size?: Size; stackRows?: number }) {
  const items = [...r.traits].reverse();
  const room = stackRows ?? Infinity;
  const mode = items.length <= room + 0.01 ? 'full' : 'thin';
  return (
    <div className={`animal remnant sz-${size}`} data-remnant={r.id} style={{ ['--pc' as string]: colorOf(view, r.owner) }} data-tip={`Съеденное животное ${label} с Регенерацией: в фазу вымирания под эти свойства ляжет новое животное`}>
      <div className="a-traits">
        {items.map((t) => (
          <TraitStrip key={t.cid} cid={t.cid} trait={t.trait} size={size} thin={mode !== 'full'} />
        ))}
      </div>
      <div className="a-art">
        <div className="a-pic">
          <img className="a-liz" src={LIZARD} alt="" draggable={false} />
          <span className="a-num">{shortNo(label)}</span>
          <span className="remnant-note">
            <img src={traitArt('regeneration')} alt="" draggable={false} />
            съеден — отрастёт
          </span>
        </div>
        <div className="a-food remnant-food">{r.loc ? LOC_NAMES[r.loc] : ''}</div>
      </div>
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
