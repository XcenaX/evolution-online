// The row table of a large screen: a row per player. With «Континенты» it runs across the three locations, so a row reads
// as a player and a column as a location; without them a row is one wide cell and the head holds the one food bank. The heads hold each location's food bank, what it needs and its predators; a click opens a location
// wide, and choosing a target for a predator opens its location by itself. A row keeps to one line (a crowded cell
// overlaps its cards, long stacks fold); a click floats that player over the table with every trait unfolded, a hover on
// a card there shows the loupe. The whole board scales to fit the window, so the text grows with the cards.
// A phone on its side (`land`) uses the same board with one location in sight: every row holds the three locations on a
// sliding track (all the cards stay laid out, effects keep finding them), tabs and a swipe move the track. Without the
// Continents the track is one page: rows at full width. There it never scales: rows that do not fit scroll.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { LOCS, LOC_NAMES, need, type Animal, type Loc, type PlayerView, type Remnant } from '@evo/engine';
import { useDirector } from '../director/director';
import { Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import { AnimalCard, type TargetState } from './AnimalCard';
import { AnimalRow } from './AnimalRow';
import { Bank, FoodBank, isContinents } from './Banks';
import { PlantRow, type PlantUi } from './PlantCard';
import { foodOn, isPlants, plantsOf } from './plants';
import { colorOf, opponentsOf } from './layout';
import { loupe } from './loupeStore';
import { rowCards, rowPairs, type AnimalPairs } from './pairs';
import { Avatar, seatStatus, whoName, type QueueItem } from './players';
import { SCORE_TIP, liveScore } from './score';
import { DiscardCount, HandFan } from './Seat';
import { SeatExpanded } from './SeatExpanded';

/** Card widths at scale 1. */
const AW = 112;
const AW_MINE = 136;
const AW_FLOAT = 140;
/** How a row of the table is drawn: the fewer rows, the taller the cards and the more traits show unfolded. */
const rowLook = (rows: number) => (rows <= 3 ? { art: 0.85, stack: 6, grow: 1.35 } : rows === 4 ? { art: 0.72, stack: 4, grow: 1.2 } : rows === 5 ? { art: 0.6, stack: 3, grow: 1.1 } : { art: 0.5, stack: 2, grow: 1 });
/** Below this the text is too small to read: the rows scroll instead. */
const Z_MIN = 0.62;
const Z_LIMIT = 2.4;
const PLATE_W = 132;
/** A phone on its side: the compact plate, the gap between rows, the rows in sight before they scroll. */
const PLATE_LAND = 54;
const ROW_GAP_LAND = 3;
const ROWS_LAND = 4;
/** Over that many rows: about this many in sight, the cut one says there is more. */
const ROWS_SCROLL = 3.4;
const AW_LAND = 100;
const AW_MINE_LAND = 112;
const AW_FLOAT_LAND = 120;
/** A swipe this long turns the page; shorter ones spring back. */
const SWIPE = 44;
/** In a cell this much of a covered card stays in sight. */
const MIN_STEP = 14;

interface RowLook {
  art: number;
  stack: number;
  grow: number;
  aw?: number;
  awMine?: number;
  rowH?: number;
}

/** A row on a phone on its side: what the height under the tabs leaves it, the art lowered before the headers fold. */
function landLook(rows: number, room: number): RowLook {
  const shown = rows <= ROWS_LAND ? rows : ROWS_SCROLL;
  const rowH = Math.max(72, Math.floor((room - ROW_GAP_LAND * (Math.ceil(shown) - 1)) / shown));
  // the frame, the food row and the cell's padding
  const art = Math.max(24, Math.min(58, Math.round(rowH * 0.34) - 2));
  const stack = Math.max(0.66, (rowH - 36 - art) / 25);
  return { art: art / (AW_LAND - 6), stack, grow: 1, aw: AW_LAND, awMine: AW_MINE_LAND, rowH };
}

/** Is the window large enough for this table? (A smaller one keeps the table of player zones.) */
export const boardFits = (w: number, h: number) => w >= 1600 && h >= 800;
/** The bar and the hand keep up with a window larger than Full HD (a zoomed-out browser). */
export const uiScale = (w: number) => Math.max(1, Math.min(1.8, w / 1920));

export interface BoardProps {
  view: PlayerView;
  me: string;
  actor: string | null;
  vw: number;
  vh: number;
  itemOf(pid: string): QueueItem | undefined;
  targetOf(a: Animal): TargetState;
  onAnimal(a: Animal): void;
  pickLabel: string;
  ghost: { side: 'left' | 'right'; loc: Loc | null } | null;
  /** The location opened by itself (a predator choosing its target). */
  hunt: Loc | null;
  /** Something on the table is to be picked: nothing floats over it. */
  picking: boolean;
  /** «Растения»: how the plants look and answer now. */
  plantUi: PlantUi;
  /** One of my animals, as the table draws it. */
  myCard(a: Animal, pairs: AnimalPairs, zi: number, stackRows: number): ReactNode;
  remnant(r: Remnant, stackRows: number): ReactNode;
  prompt: ReactNode;
  hint: ReactNode;
  action: ReactNode;
  /** A phone on its side: one location in sight. */
  land?: boolean;
  /** The location a decision of mine is about: it comes into sight by itself. */
  focus?: Loc | null;
  /** How many targets (or animals with something to do) each location holds. */
  marks?: Partial<Record<Loc, number>>;
  /** The piles, in the strip of the tabs. */
  bar?: ReactNode;
}

/** In a row a click on the plate opens the row like anywhere else; on the open row it opens the player's card. */
function Plate({ p, pid, float }: { p: BoardProps; pid: string; float?: boolean }) {
  const { view, me, actor } = p;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pl = view.players.find((x) => x.id === pid)!;
  const st = seatStatus(view, pid, actor);
  const item = p.itemOf(pid);
  // (my hand and discard fly to the hand and the top bar)
  const anchor = pid === me || float ? undefined : pid;
  // a phone on its side: avatar and score, the rest is in the row opened by a tap (cards still fly to and from the plate)
  if (p.land && !float)
    return (
      <div className={`rb-plate tiny st-${st.key}`} data-seat={pid} data-seat-hand={anchor} data-discard={anchor} role="button" aria-label={`${pl.name}: подробнее`}>
        {item && <span className={`queue-badge seat-qbadge ${item.state}`}>{item.rank}</span>}
        <Avatar v={view} pid={pid} size={26} me={me} />
        <b>★{liveScore(view, pid)}</b>
      </div>
    );
  return (
    <>
      <div ref={ref} className={`rb-plate st-${st.key} ${open ? 'open' : ''}`} data-seat={float ? undefined : pid} data-tip={float ? 'Карточка игрока' : undefined} role="button" aria-label={`${pl.name}: подробнее`} onClick={float ? () => setOpen((o) => !o) : undefined}>
        {item && <span className={`queue-badge seat-qbadge ${item.state}`} data-tip={`${item.rank}-й в очереди хода`}>{item.rank}</span>}
        <div className="rb-who">
          <Avatar v={view} pid={pid} size={24} me={me} />
          <span title={pl.name}>{whoName(view, pid, me)}</span>
        </div>
        <div className="rb-nums">
          <b data-tip={SCORE_TIP}>★{liveScore(view, pid)}</b>
          <HandFan n={pl.handCount} pid={anchor} small />
          <DiscardCount n={pl.discardCount} pid={anchor} />
        </div>
        <span className={`rb-state st-${st.key}`}>{st.label}</span>
      </div>
      <AnimatePresence>{open && <SeatExpanded view={view} pid={pid} me={me} actor={actor} item={item} anchor={ref} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

/** One player in one location. In a row the cards keep to one line and overlap when crowded. */
function Cell({ p, pid, loc, look, float }: { p: BoardProps; pid: string; loc: Loc | null; look: RowLook; float?: boolean }) {
  const { view, me } = p;
  const labels = useDirector((s) => s.labels);
  const ref = useRef<HTMLDivElement>(null);
  const mine = pid === me;
  const aw = float ? (p.land ? AW_FLOAT_LAND : AW_FLOAT) : mine ? (look.awMine ?? AW_MINE) : (look.aw ?? AW);
  const stack = float ? 99 : mine && !p.land ? look.stack + 1 : look.stack;
  const ghost = !float && mine && p.ghost && p.ghost.loc === loc ? p.ghost.side : null;
  const n = rowCards(view, pid, loc ?? undefined);
  const [gap, setGap] = useState(8);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || float) return;
    const measure = () => setGap(n > 1 ? Math.max(MIN_STEP - aw, Math.min(8, Math.floor((el.clientWidth - 12 - n * aw) / (n - 1)))) : 8);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [n, aw, float]);
  return (
    <div ref={ref} className={`rb-cell ${loc ? `loc-${loc}` : 'loc-all'}`} data-loc-area={float || !loc ? undefined : `${pid}:${loc}`} style={{ ['--aw' as string]: `${aw}px`, ['--art-r' as string]: float ? 0.5 : mine && p.land ? look.art * ((AW_LAND - 6) / (aw - 6)) : look.art, ['--g' as string]: `${gap}px` }}>
      <AnimalRow
        view={view}
        pid={pid}
        loc={loc ?? undefined}
        className={`rb-animals ${float ? 'free' : ''}`}
        ghost={ghost}
        remnant={float ? undefined : (r) => p.remnant(r, stack)}
        card={(a, pairs, zi) => {
          if (float)
            return (
              <div key={a.id} className="rb-float-card" onClick={p.land ? () => p.onAnimal(a) : undefined} onPointerEnter={(e) => loupe.enter(a.id, e.currentTarget)} onPointerLeave={(e) => loupe.leave(e.currentTarget)}>
                <AnimalCard a={a} view={view} label={labels[a.id] ?? ''} size="md" mine={mine} still pairs={pairs} zi={zi} stackRows={stack} />
              </div>
            );
          if (mine) return p.myCard(a, pairs, zi, stack);
          return (
            <AnimalCard
              key={a.id}
              a={a}
              view={view}
              label={labels[a.id] ?? ''}
              size="sm"
              target={p.targetOf(a)}
              pickLabel={p.pickLabel}
              pairs={pairs}
              zi={zi}
              stackRows={stack}
              onClick={(e) => {
                // (a phone: an animal opens by itself, not its row)
                if (p.land) e.stopPropagation();
                p.onAnimal(a);
              }}
            />
          );
        }}
      />
    </div>
  );
}

/** A location's head; `loc` null: the table without locations (no way to open it). */
function Head({ view, loc, open, narrow, mark, onClick }: { view: PlayerView; loc: Loc | null; open: boolean; narrow: boolean; mark?: number; onClick?(): void }) {
  const animals = Object.values(view.animals).filter((a): a is Animal => !!a && (!loc || a.loc === loc));
  const wanted = animals.reduce((n, a) => n + (a.hibernating ? 0 : Math.max(0, need(a) - a.food)), 0);
  const hunters = animals.filter((a) => a.traits.some((t) => t.trait === 'carnivorous')).length;
  const feeding = view.phase === 'feeding';
  // with the Plants the food of a continent lies on its plants (only the Ocean keeps its bank)
  const onPlants = isPlants(view) && loc !== 'ocean';
  const food = onPlants ? foodOn(view, loc) : loc ? (view.feeding.banks?.[loc] ?? 0) : view.feeding.food;
  const here = feeding && !!loc && view.feeding.loc === loc;
  const name = loc ? LOC_NAMES[loc] : 'Растения';
  const tone = loc ? `loc-${loc}` : 'loc-all one';
  return (
    <div className={`rb-head ${tone} ${open ? 'open' : ''} ${narrow ? 'narrow' : ''} ${here ? 'here' : ''}`} role={loc ? 'button' : undefined} onClick={onClick}>
      {onPlants ? (
        <div className={`lbank ${tone} on ${here ? 'here' : ''}`} data-tip={`${name}: на растениях ${food} еды`}>
          <small className="lbank-name">{name}</small>
          <span className="lbank-body">
            <Token color="red" size={14} />
            <b className="bank-count">{food}</b>
          </span>
        </div>
      ) : loc ? (
        <Bank view={view} loc={loc} size="bar" />
      ) : (
        <FoodBank view={view} />
      )}
      <span className="rb-stats">
        <span className={`rb-need ${feeding && wanted > food ? 'short' : ''}`} data-tip="Сколько еды нужно, чтобы наелись все животные локации (без запаса жира)">
          нужно <b>{wanted}</b>
        </span>
        <span className="rb-hunters" data-tip="Хищников в локации">
          <TraitIcon trait="carnivorous" size={15} /> {hunters}
        </span>
      </span>
      {loc && (
        <span className="rb-wide">
          <small>{open ? 'Свернуть' : 'Раскрыть'}</small>
          <b aria-hidden>{open ? '⤡' : '⤢'}</b>
        </span>
      )}
      {!!mark && (
        <i className="rb-mark" aria-label={`Здесь можно выбрать: ${mark}`}>
          {mark}
        </i>
      )}
    </div>
  );
}

export function ContinentsBoard(p: BoardProps) {
  const { view, me, vw, vh, hunt, picking, land = false, focus = null, marks = {} } = p;
  const [open, setOpen] = useState<Loc | null>(null);
  const cont = isContinents(view);
  // the location in sight on a phone on its side
  const [page, setPage] = useState<Loc>(() => hunt ?? focus ?? view.feeding.loc ?? 'laurasia');
  const [room, setRoom] = useState(0);
  const [float, setFloat] = useState<{ pid: string; top: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const swiped = useRef(false);
  const zMax = Math.max(1.1, Math.min(Z_LIMIT, (vw / 1500) * rowLook(view.players.length).grow));
  const wide = hunt ?? open;
  const cols = land ? `${PLATE_LAND}px minmax(0, 1fr)` : !cont ? `${PLATE_W}px minmax(0, 1fr)` : `${PLATE_W}px ${LOCS.map((l) => (wide ? (l === wide ? '5fr' : '1fr') : '1fr')).join(' ')}`;
  const look: RowLook = land ? landLook(view.players.length, room) : rowLook(view.players.length);
  const locs: (Loc | null)[] = cont ? LOCS : [null];
  const pageIx = Math.max(0, locs.indexOf(page));
  const seated = view.players.some((x) => x.id === me);

  const overflows = () => !!rows.current && rows.current.scrollHeight > rows.current.clientHeight + 1;
  /** The largest scale at which all the rows fit (a binary search on the live layout). */
  const fit = () => {
    const el = root.current;
    if (!el || land) return;
    let lo = Z_MIN;
    let hi = zMax;
    for (let i = 0; i < 8; i++) {
      const z = (lo + hi) / 2;
      el.style.zoom = String(z);
      if (overflows()) hi = z;
      else lo = z;
    }
    el.style.zoom = String(lo);
  };
  // a new window or turn may grow the table back; within a turn it only shrinks: it does not breathe with every card
  useLayoutEffect(() => {
    fit();
    void document.fonts?.ready.then(fit);
  }, [vw, vh, view.turn]);
  const plants = view.plants?.table ?? [];
  const content = `${view.links.length}|${Object.values(view.animals).map((a) => a?.traits.length ?? 0).join()}|${plants.length}|${plants.map((x) => x.traits.length).join()}|${view.plants?.links.length ?? 0}`;
  useLayoutEffect(() => {
    if (overflows()) fit();
  }, [content]);

  // a phone on its side: what the rows may take
  useLayoutEffect(() => {
    const el = rows.current;
    if (!land || !el) return;
    const measure = () => setRoom(el.clientHeight);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [land]);
  // a predator choosing its target and a decision of mine bring their location into sight, once: then I may look around
  useEffect(() => {
    if (land && hunt) setPage(hunt);
  }, [land, hunt]);
  useEffect(() => {
    if (land && focus) setPage(focus);
  }, [land, focus]);
  // targets all elsewhere: go to the first location that has them (the tabs tell about the others)
  const marked = LOCS.map((l) => marks[l] ?? 0).join();
  useEffect(() => {
    if (land && cont && picking && !hunt) setPage((pg) => (marks[pg] ? pg : (LOCS.find((l) => marks[l]) ?? pg)));
  }, [land, cont, picking, hunt, marked]);
  // ...and rows that scroll bring it down to the row: what is to be picked or is under attack comes into sight
  const aim = picking || (!!focus && !!view.pending);
  useEffect(() => {
    const r = rows.current;
    if (!land || !aim || !r) return;
    const el = r.querySelector(`${cont ? `.rb-cell.loc-${page} ` : ''}.animal:is(.t-valid, .t-aimed)`);
    if (!el) return;
    const a = r.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    // (my row stays in sight at the bottom: the others scroll under it)
    const floor = el.closest('.rb-row.me') ? a.bottom : (r.querySelector('.rb-row.me')?.getBoundingClientRect().top ?? a.bottom);
    if (b.top < a.top) r.scrollBy({ top: b.top - a.top - 4, behavior: 'smooth' });
    else if (b.bottom > floor) r.scrollBy({ top: b.bottom - floor + 4, behavior: 'smooth' });
  }, [land, aim, cont, page, marked]);

  useEffect(() => {
    if (!open && !float) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (float) setFloat(null);
      else setOpen(null);
    };
    // a click anywhere else closes the open row (the player's card opens from it and belongs to it)
    const out = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!float || panel.current?.contains(t) || t.closest('.seatx-card, .azoom') || (t.closest('.rb-row') as HTMLElement | null)?.dataset.pid === float.pid) return;
      setFloat(null);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', out, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', out, true);
    };
  }, [open, float]);

  // nothing floats over what is to be picked
  useEffect(() => {
    if (picking) setFloat(null);
  }, [picking]);
  // the panel stays on the board: from the lower rows it grows up
  useLayoutEffect(() => {
    const el = panel.current;
    const r = root.current;
    if (!el || !r || !float) return;
    const room = r.clientHeight - el.offsetHeight - 6;
    if (float.top > room) setFloat({ ...float, top: Math.max(land ? (rows.current?.offsetTop ?? 6) : 6, room) });
  }, [float]);

  const toggle = (pid: string, el: HTMLElement) => {
    if (!picking) setFloat((f) => (f?.pid === pid ? null : { pid, top: el.offsetTop - (land ? (rows.current?.scrollTop ?? 0) : 0) }));
  };

  /** A horizontal drag moves the track under the finger; a vertical one is left to the browser (it scrolls the rows). */
  const endSwipe = (go: number) => {
    const el = root.current;
    swipe.current = null;
    el?.classList.remove('rb-drag');
    el?.style.removeProperty('--drag');
    if (go) setPage(LOCS[Math.max(0, Math.min(LOCS.length - 1, pageIx + go))]);
  };
  const gestures =
    land && cont
      ? {
          onPointerDown: (e: ReactPointerEvent) => {
            swiped.current = false;
            swipe.current = e.button ? null : { x: e.clientX, y: e.clientY, on: false };
          },
          onPointerMove: (e: ReactPointerEvent) => {
            const s = swipe.current;
            if (!s) return;
            const dx = e.clientX - s.x;
            const dy = e.clientY - s.y;
            if (!s.on) {
              if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
              s.on = true;
              root.current?.classList.add('rb-drag');
            }
            // the ends give way only a little
            const stop = (pageIx === 0 && dx > 0) || (pageIx === LOCS.length - 1 && dx < 0);
            root.current?.style.setProperty('--drag', `${stop ? dx / 4 : dx}px`);
          },
          onPointerUp: (e: ReactPointerEvent) => {
            const s = swipe.current;
            if (!s?.on) return endSwipe(0);
            swiped.current = true;
            const dx = e.clientX - s.x;
            endSwipe(Math.abs(dx) < SWIPE ? 0 : dx < 0 ? 1 : -1);
          },
          onPointerCancel: () => endSwipe(0),
          // the tap that ends a drag opens nothing
          onClickCapture: (e: { stopPropagation(): void }) => {
            if (swiped.current) e.stopPropagation();
            swiped.current = false;
          },
        }
      : undefined;

  /** What slides: the locations of a row, one in sight. */
  const track = (cells: ReactNode) => (
    <div className="rb-view">
      <div className="rb-track">{cells}</div>
    </div>
  );

  const cell = (pid: string) => (loc: Loc | null) => <Cell key={loc ?? 'all'} p={p} pid={pid} loc={loc} look={look} />;
  const row = (pid: string) => (
    <div key={pid} className={`rb-row ${pid === me ? 'me' : ''} st-${seatStatus(view, pid, p.actor).key}`} data-pid={pid} style={{ gridTemplateColumns: cols, ['--pc' as string]: colorOf(view, pid) }} onClick={(e) => toggle(pid, e.currentTarget)}>
      <Plate p={p} pid={pid} />
      {land ? track(locs.map(cell(pid))) : locs.map(cell(pid))}
    </div>
  );
  const plantCell = (loc: Loc | null) => (
    <div key={loc ?? 'all'} className={`rb-plant-cell ${loc ? `loc-${loc}` : 'loc-all'}`}>
      {loc === 'ocean' ? <span className="pg-empty">в Океане растений нет</span> : <PlantRow view={view} plants={plantsOf(view, loc)} ui={p.plantUi} max={land ? 92 : undefined} empty={<span className="pg-empty">нет растений</span>} />}
    </div>
  );
  // (without locations the head's bank is the anchor of the food, unless there is none: the Plants)
  const bankHere = cont || isPlants(view);

  return (
    <div
      ref={root}
      className={`rb ${land ? 'rb-land' : ''} ${isPlants(view) ? 'with-plants' : ''}`}
      {...(bankHere ? { 'data-bank': true } : {})}
      style={land ? { ['--page' as string]: pageIx, ['--pages' as string]: locs.length, ['--row-h' as string]: `${look.rowH}px` } : undefined}
      {...gestures}
    >
      {land ? (
        <div className="rb-heads">
          {locs.map((loc) => (
            <Head key={loc ?? 'all'} view={view} loc={loc} open={!loc || page === loc} narrow={false} mark={loc ? marks[loc] : undefined} onClick={loc ? () => setPage(loc) : undefined} />
          ))}
          {p.bar}
          <div className="my-act">{p.action}</div>
        </div>
      ) : (
        <div className="rb-heads" style={{ gridTemplateColumns: cols }}>
          <span />
          {locs.map((loc) => (
            <Head key={loc ?? 'all'} view={view} loc={loc} open={!!loc && wide === loc} narrow={!!wide && wide !== loc} onClick={loc ? () => !hunt && setOpen(open === loc ? null : loc) : undefined} />
          ))}
        </div>
      )}
      {/* the plants of each location in its column; they are nobody's: no plate */}
      {isPlants(view) &&
        (land ? (
          <div className="rb-plants">{track(locs.map(plantCell))}</div>
        ) : (
          <div className="rb-plants" style={{ gridTemplateColumns: cols }}>
            <span />
            {locs.map(plantCell)}
          </div>
        ))}
      <div ref={rows} className="rb-rows">
        {opponentsOf(view)
          .filter((pid) => pid !== me)
          .map(row)}
        {seated && row(me)}
      </div>
      {/* prompts and the defence panel: under the rows, they never cover what is to be picked */}
      {!land && (
        <div className="rb-foot">
          <div className="me-prompt">{p.prompt}</div>
          {p.hint}
          <div className="my-act">{p.action}</div>
        </div>
      )}
      {float && (
        <div
          ref={panel}
          className="rb-float"
          style={{
            top: float.top,
            ['--pc' as string]: colorOf(view, float.pid),
            maxHeight: land ? `calc(100% - ${rows.current?.offsetTop ?? 0}px)` : undefined,
            gridTemplateColumns: land || !cont ? `${PLATE_W}px minmax(0, 1fr)` : `${PLATE_W}px ${LOCS.map((l) => `minmax(0, ${Math.max(rowPairs(view, float.pid, l).ids.length, 0.6)}fr)`).join(' ')}`,
          }}
        >
          <button type="button" className="sx-close rb-float-x" onClick={() => setFloat(null)} aria-label="Закрыть" title="Закрыть (Esc)">
            ✕
          </button>
          <Plate p={p} pid={float.pid} float />
          {(land && cont ? [page] : locs).map((loc) => (
            <Cell key={loc ?? 'all'} p={p} pid={float.pid} loc={loc} look={look} float />
          ))}
        </div>
      )}
    </div>
  );
}
