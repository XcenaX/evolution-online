// Loupe of an animal (ЭСБМ Loupe): the animal enlarged next to a parchment panel with every trait's full text,
// food and fat, its states and, in plain words, who may attack it. Shown on hover (long press on touch).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CARD_DEFS, TRAITS, type PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { attackLine, defenceLine, foodLine, stateLines, traitNote } from './animalInfo';
import { AnimalCard } from './AnimalCard';
import { TraitLine } from './Cards';
import { colorOf } from './layout';
import { loupe, useLoupe } from './loupeStore';

const SHOW_MS = 260;
const SWITCH_MS = 80;

interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Side facing the screen centre, not covering the animal if possible, clamped to the window (ЭСБМ placeLoupe). */
export function place(card: RectLike, vw: number, vh: number, w: number, h: number, margin = 8, gap = 12) {
  const cx = (card.left + card.right) / 2;
  const cy = (card.top + card.bottom) / 2;
  const dx = vw / 2 - cx;
  const dy = vh / 2 - cy;
  const vert = dy >= 0 ? (['below', 'above'] as const) : (['above', 'below'] as const);
  const horiz = dx >= 0 ? (['right', 'left'] as const) : (['left', 'right'] as const);
  const order = [...horiz, ...vert];
  const clampX = (x: number) => Math.min(Math.max(margin, x), Math.max(margin, vw - w - margin));
  const clampY = (y: number) => Math.min(Math.max(margin, y), Math.max(margin, vh - h - margin));
  const at = (side: (typeof order)[number]) => {
    switch (side) {
      case 'above':
        return { left: clampX(cx - w / 2), top: card.top - gap - h };
      case 'below':
        return { left: clampX(cx - w / 2), top: card.bottom + gap };
      case 'left':
        return { left: card.left - gap - w, top: clampY(cy - h / 2) };
      case 'right':
        return { left: card.right + gap, top: clampY(cy - h / 2) };
    }
  };
  for (const side of order) {
    const p = at(side);
    if (p.left >= margin && p.top >= margin && p.left + w <= vw - margin && p.top + h <= vh - margin) return p;
  }
  const p = at(order[0]);
  return { left: clampX(p.left), top: clampY(p.top) };
}

export function AnimalLoupe({ view, me, except }: { view: PlayerView; me: string; except?: number }) {
  const target = useLoupe((s) => s.target);
  const labels = useDirector((s) => s.labels);
  const plantNames = useDirector((s) => s.plantNames);
  const [shown, setShown] = useState<{ id: number; rect: DOMRect } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const visible = useRef(false);
  visible.current = shown !== null;

  useEffect(() => {
    if (!target) {
      setShown(null);
      return;
    }
    const ms = target.immediate ? 0 : visible.current ? SWITCH_MS : SHOW_MS;
    const t = setTimeout(() => setShown({ id: target.id, rect: target.el.getBoundingClientRect() }), ms);
    return () => clearTimeout(t);
  }, [target]);

  // the animal may leave the table while hovered (eaten): React fires no pointerleave then
  useEffect(() => {
    if (!shown || !target) return;
    let raf = 0;
    const tick = () => {
      if (!target.el.isConnected) return loupe.leave();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shown?.id, target]);
  useEffect(() => {
    const off = (e: Event) => {
      // a touch long press opens it: that press itself does not close it
      if (e.type === 'pointerdown' && (e as PointerEvent).pointerType === 'touch' && useLoupe.getState().target?.immediate) return;
      loupe.close();
    };
    window.addEventListener('blur', off);
    window.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', off, true);
    return () => {
      window.removeEventListener('blur', off);
      window.removeEventListener('pointerdown', off, true);
      window.removeEventListener('keydown', off, true);
    };
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !shown) return setPos(null);
    const r = el.getBoundingClientRect();
    setPos(place(shown.rect, window.innerWidth, window.innerHeight, r.width, r.height));
  }, [shown]);

  const a = shown ? view.animals[shown.id] : undefined;
  if (!shown || !a || a.id === except) return null;
  const links = view.links.filter((l) => l.a === a.id || l.b === a.id);
  const mine = a.owner === me;
  const face = mine ? CARD_DEFS[view.cards[a.id]] : undefined;
  const defence = defenceLine(a);
  const phone = window.innerWidth < 760;
  // a long list of traits goes in two columns, so the loupe stays within the window
  const many = !phone && a.traits.length + links.length > 5;
  return (
    <div
      ref={box}
      className={`aloupe ${phone ? 'phone' : ''}`}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, ['--pc' as string]: colorOf(view, a.owner) }}
      aria-hidden
    >
      {!phone && (
        <div className="aloupe-card">
          {/* the copy folds a tall stack like the table does: the panel beside it lists every trait */}
          <AnimalCard a={a} view={view} label={labels[a.id] ?? ''} size="lg" mine={mine} still stackRows={many ? 7 : undefined} />
        </div>
      )}
      <div className={`aloupe-panel panel-parchment ${many ? 'many' : ''}`}>
        <div className="aloupe-head">
          <span className="aloupe-dot" />
          <b>{labels[a.id] ?? 'Животное'}</b>
          {mine && <small>твоё</small>}
        </div>
        <div className="aloupe-food">{foodLine(a)}</div>
        <div className="aloupe-states">
          {stateLines(a).map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <div className="aloupe-traits">
          {a.traits.length + links.length === 0 && <div className="aloupe-none">Свойств нет — просто зверь. Ест 1 еду.</div>}
          {[...a.traits].reverse().map((t) => (
            <TraitLine key={t.cid} trait={t.trait} note={traitNote(a, t, plantNames)} />
          ))}
          {links.map((l) => {
            const partner = l.a === a.id ? l.b : l.a;
            const role = l.trait === 'symbiosis' ? (l.a === a.id ? ' (симбионт)' : ' (под защитой)') : '';
            return <TraitLine key={`l${l.id}`} trait={l.trait} note={`⇄ в паре с ${labels[partner] ?? 'животным'}${role}`} />;
          })}
        </div>
        <div className="aloupe-attack">{attackLine(a, view)}</div>
        {defence && <div className="aloupe-defence">{defence}</div>}
        {face && <div className="aloupe-face">Карта под ним: {face.traits.map((t) => `«${TRAITS[t].name}»`).join(' / ')}</div>}
      </div>
    </div>
  );
}
