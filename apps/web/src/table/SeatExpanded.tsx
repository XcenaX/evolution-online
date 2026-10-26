// The expanded card of a player (ЭСБМ SeatExpanded): avatar, score, number tiles and every animal with the full
// text of its traits, its food and who may attack it. Opens from the seat plate; Esc / a click outside closes it.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { TRAITS, type PlayerView } from '@evo/engine';
import { AnimalArt } from '../art/animals';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';
import { useDirector } from '../director/director';
import { attackLine, foodLine, stateLines } from './animalInfo';
import { Avatar, seatStatus, type QueueItem } from './players';
import { liveScore } from './score';

const cardW = () => Math.min(460, window.innerWidth - 16);

export function SeatExpanded(props: { view: PlayerView; pid: string; me: string; actor: string | null; item?: QueueItem; anchor: RefObject<HTMLElement | null>; onClose(): void }) {
  const { view, pid, anchor, onClose } = props;
  const p = view.players.find((x) => x.id === pid);
  const labels = useDirector((s) => s.labels);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number; ox: number; oy: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const placeIt = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const W = cardW();
      const vh = window.innerHeight;
      const left = Math.max(8, Math.min(window.innerWidth - W - 8, a.left + a.width / 2 - W / 2));
      const h = el.scrollHeight;
      // below the plate when it is in the upper half, above it otherwise
      const top = a.top < vh / 2 ? Math.min(a.top, Math.max(8, vh - h - 8)) : Math.max(8, a.bottom - h);
      const next = { left, top: Math.max(8, top), maxH: vh - Math.max(8, top) - 8, ox: a.left + a.width / 2 - left, oy: a.top + a.height / 2 - top };
      setPos((o) => (o && o.left === next.left && o.top === next.top && o.maxH === next.maxH ? o : next));
    };
    placeIt();
    const ro = new ResizeObserver(placeIt);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => ro.disconnect();
  }, [anchor]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const out = (e: PointerEvent) => {
      const n = e.target as Node;
      if (ref.current?.contains(n) || anchor.current?.contains(n)) return;
      onClose();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', out, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', out, true);
    };
  }, [onClose, anchor]);

  if (!p) return null;
  const st = seatStatus(view, pid, props.actor);
  const name = pid === props.me ? 'Ты' : p.name;
  return createPortal(
    <motion.div
      ref={ref}
      className="seatx-card panel-wood"
      role="dialog"
      aria-label={`Игрок ${name}`}
      style={{ width: cardW(), left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxHeight: pos?.maxH, transformOrigin: pos ? `${pos.ox}px ${pos.oy}px` : '50% 0' }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={pos ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
      exit={{ opacity: 0, scale: 0.6 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
    >
      <button type="button" className="sx-close" onClick={onClose} aria-label="Закрыть" title="Закрыть (Esc)">
        ✕
      </button>
      <SeatDetails view={view} pid={pid} me={props.me} actor={props.actor} item={props.item} />
    </motion.div>,
    document.body,
  );
}

/** Everything about a player: avatar, status, tiles, every animal with the full trait texts (the card and the phone sheet). */
export function SeatDetails(props: { view: PlayerView; pid: string; me: string; actor: string | null; item?: QueueItem }) {
  const { view, pid } = props;
  const p = view.players.find((x) => x.id === pid);
  const labels = useDirector((s) => s.labels);
  if (!p) return null;
  const st = seatStatus(view, pid, props.actor);
  const name = pid === props.me ? 'Ты' : p.name;
  return (
    <>
    <div className="sx-head">
      <Avatar v={view} pid={pid} size={64} me={props.me} />
      <div className="sx-id">
        <div className="sx-name">{name}</div>
        <span className={`seat-status st-${st.key}`}>{st.label}</span>
        {props.item && (
          <div className="sx-queue">
            <b>{props.item.rank}</b>-й в очереди хода
          </div>
        )}
      </div>
    </div>
    <div className="sx-tiles">
      <div className="sx-tile" title="Очки, если все животные доживут до конца игры">
        <b>★ {liveScore(view, pid)}</b>
        <small>очки</small>
      </div>
      <div className="sx-tile">
        <b>{p.animals.length}</b>
        <small>животных</small>
      </div>
      <div className="sx-tile">
        <b>{p.handCount}</b>
        <small>в руке</small>
      </div>
      <div className="sx-tile" title="При равных очках побеждает тот, у кого больше сброс">
        <b>{p.discardCount}</b>
        <small>сброс</small>
      </div>
    </div>
    <div className="sx-body">
      {p.animals.length === 0 && <div className="sx-empty">Животных пока нет.</div>}
      {p.animals.map((id) => {
        const a = view.animals[id];
        if (!a) return null;
        const links = view.links.filter((l) => l.a === id || l.b === id);
        return (
          <div key={id} className="sx-animal">
            <div className="sx-animal-art">
              <AnimalArt cid={id} className="a-svg" />
              <span className="a-num">{(labels[id] ?? '').split(' · ').pop()}</span>
            </div>
            <div className="sx-animal-body">
              <div className="sx-animal-head">
                <b>{labels[id] ?? 'Животное'}</b>
                <span>{foodLine(a)}</span>
              </div>
              <div className="sx-animal-state">{stateLines(a).join(' · ')}</div>
              {links.map((l) => {
                const partner = l.a === id ? l.b : l.a;
                return (
                  <div key={`l${l.id}`} className="sx-trait" style={{ ['--tc' as string]: TRAIT_COLOR[l.trait] }}>
                    <TraitIcon trait={l.trait} size={16} />
                    <b>{TRAITS[l.trait].name}</b> <i>⇄ {labels[partner] ?? ''}</i> — {TRAITS[l.trait].text}
                  </div>
                );
              })}
              {a.traits.map((t) => (
                <div key={t.cid} className="sx-trait" style={{ ['--tc' as string]: TRAIT_COLOR[t.trait] }}>
                  <TraitIcon trait={t.trait} size={16} />
                  <b>{TRAITS[t.trait].name}</b>
                  {TRAITS[t.trait].food > 0 && <em> +{TRAITS[t.trait].food}</em>} — {TRAITS[t.trait].text}
                </div>
              ))}
              {a.traits.length + links.length === 0 && <div className="sx-trait none">Без свойств</div>}
              <div className="sx-attack">{attackLine(a, view)}</div>
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}
