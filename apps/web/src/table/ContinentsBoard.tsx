// «Континенты» on a large screen: the whole table is split into the three locations. Every location is a column with
// its food bank, what it needs and its predators; inside it the animals lie in groups by player, mine at the bottom of
// each column. The player plates stand in a strip on top (a hover lights that player's animals, a click opens their
// card). The others' animals with no traits lie as small tiles — all of them, so the size never gives away an
// Anglerfish. The columns scale as a whole to fit the window, so the text grows with the cards.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { LOCS, need, type Animal, type Loc, type PlayerView, type Remnant } from '@evo/engine';
import { useDirector } from '../director/director';
import { TraitIcon } from '../art/traits';
import { AnimalCard, type TargetState } from './AnimalCard';
import { AnimalRow } from './AnimalRow';
import { Bank } from './Banks';
import { colorOf, opponentsOf } from './layout';
import type { AnimalPairs } from './pairs';
import { rowPairs } from './pairs';
import { Avatar, seatStatus, whoName, type QueueItem } from './players';
import { MiniAnimal } from './Phone';
import { SCORE_TIP, liveScore } from './score';
import { DiscardCount, HandFan } from './Seat';
import { SeatExpanded } from './SeatExpanded';

/** Card widths at scale 1 (full trait names fit from 136 px). */
const AW = 140;
const AW_MINE = 156;
/** Below this the text is too small to read: the columns scroll instead. */
const Z_MIN = 0.74;
const Z_LIMIT = 2.4;
/** Trait headers shown above an opponent's card before the stack folds. */
const STACK_ROWS = 5;

/** Is the window large enough for three columns? (A smaller one keeps the table of player zones.) */
export const boardFits = (w: number, h: number) => w >= 1600 && h >= 800;
/** The bar, the plates and the hand keep up with a window larger than Full HD (a zoomed-out browser). */
export const uiScale = (w: number) => Math.max(1, Math.min(1.8, w / 1920));

const isBare = (view: PlayerView, a: Animal) => a.traits.length === 0 && !view.links.some((l) => l.a === a.id || l.b === a.id);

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
  /** One of my animals, as the table draws it. */
  myCard(a: Animal, pairs: AnimalPairs, zi: number): ReactNode;
  remnant(r: Remnant): ReactNode;
  prompt: ReactNode;
  hint: ReactNode;
  action: ReactNode;
}

function Plate({ p, pid, onHover }: { p: BoardProps; pid: string; onHover(pid: string): void }) {
  const { view, me, actor } = p;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pl = view.players.find((x) => x.id === pid)!;
  const st = seatStatus(view, pid, actor);
  const item = p.itemOf(pid);
  // (my hand and discard fly to the hand column and the top bar)
  const anchor = pid === me ? undefined : pid;
  return (
    <>
      <div ref={ref} className={`cb-plate st-${st.key} ${open ? 'open' : ''}`} data-seat={pid} style={{ ['--pc' as string]: colorOf(view, pid) }} role="button" aria-label={`${pl.name}: подробнее`} onMouseEnter={() => onHover(pid)} onClick={() => setOpen((o) => !o)}>
        {item && <span className={`queue-badge seat-qbadge ${item.state}`} data-tip={`${item.rank}-й в очереди хода`}>{item.rank}</span>}
        <Avatar v={view} pid={pid} size={30} me={me} />
        <span className="cb-who">
          <span className="cb-name" title={pl.name}>
            {whoName(view, pid, me)}
          </span>
          <span className={`cb-state st-${st.key}`}>{st.label}</span>
        </span>
        <b className="cb-score" data-tip={SCORE_TIP}>
          ★{liveScore(view, pid)}
        </b>
        <HandFan n={pl.handCount} pid={anchor} small />
        <DiscardCount n={pl.discardCount} pid={anchor} />
      </div>
      <AnimatePresence>{open && <SeatExpanded view={view} pid={pid} me={me} actor={actor} item={item} anchor={ref} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

function Group({ p, pid, loc, focus }: { p: BoardProps; pid: string; loc: Loc; focus: string | null }) {
  const { view, me } = p;
  const labels = useDirector((s) => s.labels);
  const mine = pid === me;
  const ghost = mine && p.ghost && p.ghost.loc === loc ? p.ghost.side : null;
  return (
    <div className={`cb-group ${mine ? 'mine' : ''} ${focus && focus !== pid ? 'dim' : ''}`} data-loc-area={`${pid}:${loc}`} style={{ ['--pc' as string]: colorOf(view, pid), ['--aw' as string]: `${mine ? AW_MINE : AW}px`, ['--art-r' as string]: 0.62 }}>
      <div className="cb-tag">
        <Avatar v={view} pid={pid} size={18} />
        <span>{whoName(view, pid, me)}</span>
      </div>
      <AnimalRow
        view={view}
        pid={pid}
        loc={loc}
        className="cb-row"
        ghost={ghost}
        remnant={p.remnant}
        card={(a, pairs, zi) => {
          if (mine) return p.myCard(a, pairs, zi);
          if (isBare(view, a)) return <MiniAnimal key={a.id} a={a} view={view} target={p.targetOf(a)} no={(labels[a.id] ?? '').split(' · ').pop()} onTap={() => p.onAnimal(a)} />;
          return <AnimalCard key={a.id} a={a} view={view} label={labels[a.id] ?? ''} size="md" target={p.targetOf(a)} pickLabel={p.pickLabel} pairs={pairs} zi={zi} stackRows={STACK_ROWS} onClick={() => p.onAnimal(a)} />;
        }}
      />
    </div>
  );
}

function Column({ p, loc, focus }: { p: BoardProps; loc: Loc; focus: string | null }) {
  const { view, me } = p;
  const has = (pid: string) => rowPairs(view, pid, loc).ids.length > 0 || (view.remnants ?? []).some((r) => r.owner === pid && r.loc === loc);
  const sitting = view.players.some((x) => x.id === me);
  const animals = Object.values(view.animals).filter((a): a is Animal => a?.loc === loc);
  const wanted = animals.reduce((n, a) => n + (a.hibernating ? 0 : Math.max(0, need(a) - a.food)), 0);
  const hunters = animals.filter((a) => a.traits.some((t) => t.trait === 'carnivorous')).length;
  const feeding = view.phase === 'feeding';
  const food = view.feeding.banks?.[loc] ?? 0;
  const here = feeding && view.feeding.loc === loc;
  return (
    <section className={`cb-col loc-${loc} ${here ? 'here' : ''}`}>
      <header className="cb-head">
        <Bank view={view} loc={loc} size="bar" />
        <span className="cb-stats">
          <span className={`cb-need ${feeding && wanted > food ? 'short' : ''}`} data-tip="Сколько еды нужно, чтобы наелись все животные локации (без запаса жира)">
            нужно <b>{wanted}</b>
          </span>
          <span className="cb-hunters" data-tip="Хищников в локации">
            <TraitIcon trait="carnivorous" size={16} /> {hunters}
          </span>
        </span>
      </header>
      <div className="cb-others">
        {opponentsOf(view)
          .filter((pid) => pid !== me && has(pid))
          .map((pid) => (
            <Group key={pid} p={p} pid={pid} loc={loc} focus={focus} />
          ))}
      </div>
      {sitting && <div className="cb-mine">{has(me) || p.ghost?.loc === loc ? <Group p={p} pid={me} loc={loc} focus={focus} /> : <span className="cb-none">Твоих здесь нет</span>}</div>}
    </section>
  );
}

export function ContinentsBoard(p: BoardProps) {
  const { view, vw, vh } = p;
  const [focus, setFocus] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const zMax = Math.max(1.1, Math.min(Z_LIMIT, vw / 1500));

  const overflows = () => Array.from(body.current?.querySelectorAll<HTMLElement>('.cb-col') ?? []).some((c) => c.scrollHeight > c.clientHeight + 1);
  /** The largest scale at which every column fits (a binary search on the live layout). */
  const fit = () => {
    const el = body.current;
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

  return (
    <div className="cb" data-bank>
      <div className="cb-plates" onMouseLeave={() => setFocus(null)}>
        {view.players.map((x) => (
          <Plate key={x.id} p={p} pid={x.id} onHover={setFocus} />
        ))}
      </div>
      {/* prompts and the defence panel: above the columns, they never cover what is to be picked */}
      <div className="me-prompt">{p.prompt}</div>
      <div ref={body} className="cb-cols">
        {LOCS.map((loc) => (
          <Column key={loc} p={p} loc={loc} focus={focus} />
        ))}
      </div>
      <div className="cb-foot">
        {p.hint}
        <div className="my-act">{p.action}</div>
      </div>
    </div>
  );
}
