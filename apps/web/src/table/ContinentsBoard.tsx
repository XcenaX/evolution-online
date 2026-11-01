// «Континенты» on a large screen: a row per player across the three locations, so a row reads as a player and a column
// as a location. The heads hold each location's food bank, what it needs and its predators; a click opens a location
// wide, and choosing a target for a predator opens its location by itself. A row keeps to one line (a crowded cell
// overlaps its cards, long stacks fold); a hover floats that opponent over the table with every trait unfolded. The
// whole board scales to fit the window, so the text grows with the cards.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { LOCS, need, type Animal, type Loc, type PlayerView, type Remnant } from '@evo/engine';
import { useDirector } from '../director/director';
import { TraitIcon } from '../art/traits';
import { AnimalCard, type TargetState } from './AnimalCard';
import { AnimalRow } from './AnimalRow';
import { Bank } from './Banks';
import { colorOf, opponentsOf } from './layout';
import { rowPairs, type AnimalPairs } from './pairs';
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
/** A row must be hovered this long to float: passing over it with the mouse does nothing. */
const HOVER_MS = 260;
/** In a cell this much of a covered card stays in sight. */
const MIN_STEP = 14;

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
  /** I feed my animals now: my row is what I click, it does not float. */
  feeding: boolean;
  /** One of my animals, as the table draws it. */
  myCard(a: Animal, pairs: AnimalPairs, zi: number, stackRows: number): ReactNode;
  remnant(r: Remnant, stackRows: number): ReactNode;
  prompt: ReactNode;
  hint: ReactNode;
  action: ReactNode;
}

function Plate({ p, pid }: { p: BoardProps; pid: string }) {
  const { view, me, actor } = p;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pl = view.players.find((x) => x.id === pid)!;
  const st = seatStatus(view, pid, actor);
  const item = p.itemOf(pid);
  // (my hand and discard fly to the hand and the top bar)
  const anchor = pid === me ? undefined : pid;
  return (
    <>
      <div ref={ref} className={`rb-plate st-${st.key} ${open ? 'open' : ''}`} data-seat={pid} role="button" aria-label={`${pl.name}: подробнее`} onClick={() => setOpen((o) => !o)}>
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
function Cell({ p, pid, loc, float }: { p: BoardProps; pid: string; loc: Loc; float?: boolean }) {
  const { view, me } = p;
  const labels = useDirector((s) => s.labels);
  const ref = useRef<HTMLDivElement>(null);
  const mine = pid === me;
  const aw = float ? AW_FLOAT : mine ? AW_MINE : AW;
  const look = rowLook(view.players.length);
  const stack = float ? 99 : mine ? look.stack + 1 : look.stack;
  const ghost = !float && mine && p.ghost && p.ghost.loc === loc ? p.ghost.side : null;
  const n = rowPairs(view, pid, loc).ids.length + (view.remnants ?? []).filter((r) => r.owner === pid && r.loc === loc).length;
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
    <div ref={ref} className={`rb-cell loc-${loc}`} data-loc-area={float ? undefined : `${pid}:${loc}`} style={{ ['--aw' as string]: `${aw}px`, ['--art-r' as string]: float ? 0.5 : look.art, ['--g' as string]: `${gap}px` }}>
      <AnimalRow
        view={view}
        pid={pid}
        loc={loc}
        className={`rb-animals ${float ? 'free' : ''}`}
        ghost={ghost}
        remnant={float ? undefined : (r) => p.remnant(r, stack)}
        card={(a, pairs, zi) =>
          mine && !float ? (
            p.myCard(a, pairs, zi, stack)
          ) : (
            <AnimalCard key={a.id} a={a} view={view} label={labels[a.id] ?? ''} size={float ? 'md' : 'sm'} mine={mine} still={float} target={float ? undefined : p.targetOf(a)} pickLabel={p.pickLabel} pairs={pairs} zi={zi} stackRows={stack} onClick={float ? undefined : () => p.onAnimal(a)} />
          )
        }
      />
    </div>
  );
}

function Head({ view, loc, open, narrow, onClick }: { view: PlayerView; loc: Loc; open: boolean; narrow: boolean; onClick(): void }) {
  const animals = Object.values(view.animals).filter((a): a is Animal => a?.loc === loc);
  const wanted = animals.reduce((n, a) => n + (a.hibernating ? 0 : Math.max(0, need(a) - a.food)), 0);
  const hunters = animals.filter((a) => a.traits.some((t) => t.trait === 'carnivorous')).length;
  const feeding = view.phase === 'feeding';
  const food = view.feeding.banks?.[loc] ?? 0;
  return (
    <div className={`rb-head loc-${loc} ${open ? 'open' : ''} ${narrow ? 'narrow' : ''} ${feeding && view.feeding.loc === loc ? 'here' : ''}`} role="button" data-tip={open ? 'Свернуть' : 'Раскрыть континент'} onClick={onClick}>
      <Bank view={view} loc={loc} size="bar" />
      <span className="rb-stats">
        <span className={`rb-need ${feeding && wanted > food ? 'short' : ''}`} data-tip="Сколько еды нужно, чтобы наелись все животные локации (без запаса жира)">
          нужно <b>{wanted}</b>
        </span>
        <span className="rb-hunters" data-tip="Хищников в локации">
          <TraitIcon trait="carnivorous" size={15} /> {hunters}
        </span>
      </span>
    </div>
  );
}

export function ContinentsBoard(p: BoardProps) {
  const { view, me, vw, vh, hunt, picking, feeding } = p;
  const [open, setOpen] = useState<Loc | null>(null);
  const [float, setFloat] = useState<{ pid: string; top: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const zMax = Math.max(1.1, Math.min(Z_LIMIT, (vw / 1500) * rowLook(view.players.length).grow));
  const wide = hunt ?? open;
  const cols = `${PLATE_W}px ${LOCS.map((l) => (wide ? (l === wide ? '5fr' : '1fr') : '1fr')).join(' ')}`;
  const seated = view.players.some((x) => x.id === me);

  const overflows = () => !!rows.current && rows.current.scrollHeight > rows.current.clientHeight + 1;
  /** The largest scale at which all the rows fit (a binary search on the live layout). */
  const fit = () => {
    const el = root.current;
    if (!el) return;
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
  const content = `${view.links.length}|${Object.values(view.animals).map((a) => a?.traits.length ?? 0).join()}`;
  useLayoutEffect(() => {
    if (overflows()) fit();
  }, [content]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  // nothing floats over what is to be picked
  useEffect(() => {
    if (!picking && !feeding) return;
    clearTimeout(timer.current);
    setFloat((f) => (picking || f?.pid === me ? null : f));
  }, [picking, feeding, me]);
  // the panel stays on the board: from the lower rows it grows up
  useLayoutEffect(() => {
    const el = panel.current;
    const r = root.current;
    if (!el || !r || !float) return;
    const room = r.clientHeight - el.offsetHeight - 6;
    if (float.top > room) setFloat({ ...float, top: Math.max(6, room) });
  }, [float]);

  const enter = (pid: string, el: HTMLElement) => {
    clearTimeout(timer.current);
    if (picking || (feeding && pid === me)) return;
    timer.current = setTimeout(() => setFloat({ pid, top: el.offsetTop }), HOVER_MS);
  };
  const leave = () => clearTimeout(timer.current);

  const row = (pid: string) => (
    <div key={pid} className={`rb-row ${pid === me ? 'me' : ''} st-${seatStatus(view, pid, p.actor).key}`} style={{ gridTemplateColumns: cols, ['--pc' as string]: colorOf(view, pid) }} onMouseEnter={(e) => enter(pid, e.currentTarget)} onMouseLeave={leave}>
      <Plate p={p} pid={pid} />
      {LOCS.map((loc) => (
        <Cell key={loc} p={p} pid={pid} loc={loc} />
      ))}
    </div>
  );

  return (
    <div ref={root} className="rb" data-bank>
      <div className="rb-heads" style={{ gridTemplateColumns: cols }}>
        <span />
        {LOCS.map((loc) => (
          <Head key={loc} view={view} loc={loc} open={wide === loc} narrow={!!wide && wide !== loc} onClick={() => !hunt && setOpen(open === loc ? null : loc)} />
        ))}
      </div>
      <div ref={rows} className="rb-rows">
        {opponentsOf(view)
          .filter((pid) => pid !== me)
          .map(row)}
        {seated && row(me)}
      </div>
      {/* prompts and the defence panel: under the rows, they never cover what is to be picked */}
      <div className="rb-foot">
        <div className="me-prompt">{p.prompt}</div>
        {p.hint}
        <div className="my-act">{p.action}</div>
      </div>
      {float && (
        <div
          ref={panel}
          className="rb-float"
          style={{ top: float.top, ['--pc' as string]: colorOf(view, float.pid), gridTemplateColumns: `${PLATE_W}px ${LOCS.map((l) => `minmax(0, ${Math.max(rowPairs(view, float.pid, l).ids.length, 0.6)}fr)`).join(' ')}` }}
          onMouseLeave={() => setFloat(null)}
        >
          <div className="rb-float-who">
            <Avatar v={view} pid={float.pid} size={24} me={me} />
            <span>{whoName(view, float.pid, me)}</span>
          </div>
          {LOCS.map((loc) => (
            <Cell key={loc} p={p} pid={float.pid} loc={loc} float />
          ))}
        </div>
      )}
    </div>
  );
}
