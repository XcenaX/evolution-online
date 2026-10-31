// An opponent's zone: the ЭСБМ-style plate (colour avatar, name, ★ score, hand, discard, status, place in the
// queue) and their animals with readable trait strips. A click on the plate opens the expanded card.
import { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { Animal, PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { AnimalCard, RemnantCard, type TargetState } from './AnimalCard';
import { PlayerRows } from './AnimalRow';
import { colorOf } from './layout';
import { Avatar, seatStatus, type QueueItem } from './players';
import { SCORE_TIP, liveScore } from './score';
import { SeatExpanded } from './SeatExpanded';
import { plural } from '../text';

/** Three little card backs + the number of cards (ЭСБМ HandFan). */
export function HandFan({ n, pid, small }: { n: number; pid?: string; small?: boolean }) {
  return (
    <span className={`hand-fan ${small ? 'sm' : ''}`} data-seat-hand={pid} data-tip={`В руке ${n} ${plural(n, 'карта', 'карты', 'карт')}`}>
      <span className="hand-fan-cards">
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ left: i * (small ? 3 : 5), rotate: `${(i - 1) * 5}deg` }} />
        ))}
      </span>
      <b>{n}</b>
    </span>
  );
}

export function DiscardCount({ n, pid }: { n: number; pid?: string }) {
  return (
    <span className="seat-discard" data-discard={pid} data-tip={`Сброс: ${n} — при равных очках побеждает больший`}>
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden>
        <rect x="5" y="4" width="13" height="17" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2" />
        <path d="M9 10l5 5M14 10l-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <b>{n}</b>
    </span>
  );
}

export function Seat(props: {
  view: PlayerView;
  pid: string;
  me: string;
  actor: string | null;
  item?: QueueItem;
  targetOf: (a: Animal) => TargetState;
  onAnimal: (a: Animal) => void;
  /** Width of each animal card in px. */
  aw: number;
  /** Art height / width (0.5…0.7): lower when the row is short of height. */
  artR?: number;
  /** Exact width of the seat (top row): its animals in one row. */
  zoneW?: number;
  /** Gap between the cards in px: negative when a crowded row overlaps them. */
  cardGap?: number;
  /** Plate above the animals (side seats, phones) instead of to the left. */
  stacked?: boolean;
  pickLabel?: string;
  /** Room for the trait headers above a card, in full header rows. */
  stackRows?: number;
}) {
  const { view, pid } = props;
  const p = view.players.find((x) => x.id === pid)!;
  const labels = useDirector((s) => s.labels);
  const [open, setOpen] = useState(false);
  const plateRef = useRef<HTMLDivElement>(null);
  const st = seatStatus(view, pid, props.actor);
  const color = colorOf(view, pid);
  // narrow cards use the short trait names (the loupe has the full ones)
  const size = props.aw >= 136 ? 'md' : 'sm';
  const overlap = (props.cardGap ?? 0) < 0;
  return (
    <div className={`seat-zone ${props.stacked ? 'stacked' : ''} ${overlap ? 'overlap' : ''} st-${st.key}`} data-seat={pid} style={{ ['--pc' as string]: color, ['--aw' as string]: `${props.aw}px`, ['--art-r' as string]: props.artR ?? 0.7, ['--card-gap' as string]: props.cardGap === undefined ? undefined : `${props.cardGap}px`, width: props.zoneW, flex: props.zoneW ? '0 1 auto' : undefined }}>
      <div
        ref={plateRef}
        className={`t-seat panel-wood st-${st.key} ${open ? 'expanded' : ''}`}
        role="button"
        aria-expanded={open}
        aria-label={`${p.name}: подробнее`}
        onClick={() => setOpen((o) => !o)}
      >
        {props.item && <span className={`queue-badge seat-qbadge ${props.item.state}`} data-tip={`${props.item.rank}-й в очереди хода`}>{props.item.rank}</span>}
        <div className="seat-top">
          <Avatar v={view} pid={pid} size={props.stacked ? 34 : 40} />
          <div className="seat-id">
            <span className="seat-name" title={p.name}>
              {p.name}
            </span>
            <span className="seat-score" data-tip={SCORE_TIP}>
              ★ {liveScore(view, pid)}
            </span>
          </div>
        </div>
        <div className="seat-stats">
          <HandFan n={p.handCount} pid={pid} />
          <DiscardCount n={p.discardCount} pid={pid} />
          <span className="seat-count" data-tip="Животных на столе">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
              <path d="M4 15c2-4 6-6 10-5l4-3 2 2-2 3c1 3 0 6-3 7H7c-2 0-3-2-3-4z" fill="currentColor" />
            </svg>
            <b>{p.animals.length}</b>
          </span>
        </div>
        <div className={`seat-status st-${st.key}`} data-tip={st.tip}>
          {st.label}
        </div>
      </div>
      <PlayerRows
        view={view}
        pid={pid}
        className="seat-animals"
        empty={<span className="seat-empty">Пока пусто</span>}
        emptyLoc={<span className="loc-empty" />}
        remnant={(r) => <RemnantCard key={`r${r.id}`} r={r} view={view} label={labels[r.id] ?? ''} size={size} stackRows={props.stackRows} />}
        card={(a, pairs, zi) => (
          <AnimalCard
            key={a.id}
            a={a}
            view={view}
            label={labels[a.id] ?? ''}
            size={size}
            target={props.targetOf(a)}
            pickLabel={props.pickLabel}
            pairs={pairs}
            zi={zi}
            stackRows={props.stackRows}
            onClick={() => props.onAnimal(a)}
          />
        )}
      />
      <AnimatePresence>{open && <SeatExpanded view={view} pid={pid} me={props.me} actor={props.actor} item={props.item} anchor={plateRef} onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  );
}
