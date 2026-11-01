// My hand. On a computer it is a column on the right of the table: the cards overlap like a fanned stack held
// upright, each showing its header(s) (both trait names of a two-trait card), the last one whole. Hovering a card
// enlarges it to the LEFT of the column with the buttons «← Животным слева» / «Животным справа →», «Как «…»» and
// «Крупно»; a click opens the zoom. A long hand thins the headers to one line, then scrolls. Phones keep a row of
// cards in the dock at the bottom (a tap opens the zoom).
import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { CardFace, CardHead, PlantHead, TraitButton } from './Cards';
import { AnimalButtons, PlantButton, chooseSide } from './CardPreview';
import { plantSideName } from './plants';
import { select } from './select';

export function Hand(props: { view: PlayerView; me: string; legal: Intent[]; selected: Cid | null; cardW: number; touch: boolean; row?: boolean }) {
  const { view, cardW, legal } = props;
  const me = view.players.find((p) => p.id === props.me);
  const hidden = useDirector((s) => s.hidden);
  const listRef = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState<Cid | null>(null);
  // a long hand: one-line headers (`thin`) once the full ones do not fit the column
  const [thin, setThin] = useState<{ on: boolean; n: number; h: number }>({ on: false, n: 0, h: 0 });
  const leaveT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cards = me?.hand ?? [];
  const n = cards.length;
  const cardH = Math.round(cardW * 1.38);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || props.row) return;
    const measure = () => {
      const h = el.clientHeight;
      // the last card shrinks to fit first; squeezed below ~60 % (or still too long), the headers thin
      const last = el.querySelector<HTMLElement>('.hand-card.last');
      const squeezed = !!last && last.offsetHeight < cardH * 0.6;
      setThin((t) => {
        // back to full headers when the hand got shorter or the column taller than when they were thinned
        if (t.on && (n < t.n || h > t.h + 40)) return { on: false, n, h };
        if (!t.on && (el.scrollHeight > h + 1 || squeezed)) return { on: true, n, h };
        return t;
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [n, thin.on, props.row, cardH]);

  const enter = (cid: Cid) => {
    clearTimeout(leaveT.current);
    setPeek(cid);
  };
  const leave = (cid: Cid) => {
    clearTimeout(leaveT.current);
    leaveT.current = setTimeout(() => setPeek((c) => (c === cid ? null : c)), 90);
  };
  const zoom = (cid: Cid) => {
    setPeek(null);
    select({ kind: 'card', cid });
  };

  if (props.row)
    return (
      <div className="hand row" data-seat-hand={props.me}>
        {n === 0 && <div className="hand-empty">{view.phase === 'gameOver' ? 'Игра окончена' : 'В руке пусто'}</div>}
        {cards.map((cid) => {
          const playable = legal.some((x) => (x.t === 'playAnimal' || x.t === 'playTrait' || x.t === 'playPlantTrait') && x.cid === cid);
          return (
            <div
              key={cid}
              className={`hand-card ${playable ? 'playable' : ''} ${props.selected === cid ? 'selected' : ''} ${hidden[`h${cid}`] ? 'is-hidden' : ''}`}
              data-hand-card={cid}
              style={{ width: cardW, height: cardH }}
              onClick={() => zoom(cid)}
            >
              {view.cards[cid] && <CardFace def={view.cards[cid]} w={cardW} />}
            </div>
          );
        })}
      </div>
    );
  return (
    <div className={`hand col ${thin.on ? 'thin' : ''}`} data-seat-hand={props.me} style={{ ['--cw' as string]: `${cardW}px` }}>
      <div className="hand-head">
        Рука <b>{n}</b>
      </div>
      <div className="hand-list" ref={listRef}>
        {n === 0 && <div className="hand-empty">{view.phase === 'gameOver' ? 'Игра окончена' : 'В руке пусто — новые карты придут в конце хода'}</div>}
        {cards.map((cid, i) => {
          const def = CARD_DEFS[view.cards[cid]];
          const playable = legal.some((x) => (x.t === 'playAnimal' || x.t === 'playTrait' || x.t === 'playPlantTrait') && x.cid === cid);
          const sel = props.selected === cid;
          const open = peek === cid && !props.touch;
          const last = i === n - 1;
          return (
            <div
              key={cid}
              className={`hand-card ${last ? 'last' : 'top'} ${playable ? 'playable' : ''} ${sel ? 'selected' : ''} ${open ? 'open' : ''} ${hidden[`h${cid}`] ? 'is-hidden' : ''}`}
              data-hand-card={cid}
              style={{ zIndex: open ? 60 : i + 1, height: last ? cardH : undefined }}
              onPointerEnter={(e) => e.pointerType !== 'touch' && enter(cid)}
              onPointerLeave={(e) => e.pointerType !== 'touch' && leave(cid)}
            >
              <div className="hand-face" onClick={() => zoom(cid)} title={def ? [...(def.plant ? [plantSideName(def.plant)] : []), ...def.traits.map((t) => TRAITS[t].name)].join(' / ') : ''}>
                {!def ? null : last ? (
                  <CardFace def={view.cards[cid]} w={cardW} />
                ) : (
                  // a card under the next one: only its top shows — the header and, for two traits, the second one
                  <div className={`pc ctop ${(def.plant ? def.traits[0] : def.traits[1]) ? 'two' : 'one'} ${cardW >= 124 ? 'md' : 'sm'}`}>
                    {def.plant ? <PlantHead side={def.plant} /> : <CardHead trait={def.traits[0]} />}
                    {(def.plant ? def.traits[0] : def.traits[1]) && (
                      <>
                        <div className="pc-or">
                          <span>или</span>
                        </div>
                        <CardHead trait={def.plant ? def.traits[0] : def.traits[1]} />
                      </>
                    )}
                  </div>
                )}
              </div>
              <AnimatePresence>{open && def && <Peek cid={cid} view={view} legal={legal} playable={playable} onZoom={() => zoom(cid)} onDone={() => setPeek(null)} />}</AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The enlarged card left of the column, at the height of the hovered card, with the ways to play it. */
function Peek(p: { cid: Cid; view: PlayerView; legal: Intent[]; playable: boolean; onZoom(): void; onDone(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const def = CARD_DEFS[p.view.cards[p.cid]]!;
  const sides = def.traits.map((t, side) => ({ t, side: side as 0 | 1, ok: p.legal.some((x) => x.t === 'playTrait' && x.cid === p.cid && x.side === side) }));
  const animalWays = p.legal.filter((x) => x.t === 'playAnimal' && x.cid === p.cid);
  // (Continents: one row of buttons per continent with its name above, plus their title)
  const animalRows = animalWays.some((x) => x.t === 'playAnimal' && x.loc) ? new Set(animalWays.map((x) => (x.t === 'playAnimal' ? x.loc : ''))).size * 1.4 + 0.5 : animalWays.length;
  const onPlant = p.legal.some((x) => x.t === 'playPlantTrait' && x.cid === p.cid) ? 1 : 0;
  const nBtn = sides.filter((s) => s.ok).length + animalRows + onPlant + 1;
  // as big as the window allows: the card and its buttons stay on screen at 1280×720
  const peekW = Math.round(Math.max(190, Math.min(260, (innerHeight - 70 - nBtn * 46 - 24) / 1.38)));
  useLayoutEffect(() => {
    const el = ref.current;
    const card = el?.parentElement;
    const col = el?.closest('.hand-dock');
    if (!el || !card || !col) return;
    // (layout height, not the animated one; the face's pictures may still grow it: placed again then)
    const place = () => {
      const r = card.getBoundingClientRect();
      const h = el.offsetHeight;
      const top = Math.max(62, Math.min(innerHeight - h - 8, r.top + Math.min(r.height, 60) / 2 - h / 3));
      const right = innerWidth - col.getBoundingClientRect().left + 10;
      setPos((q) => (q && Math.abs(q.top - top) < 0.5 && q.right === right ? q : { top, right }));
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    place();
    return () => ro.disconnect();
  }, [p.cid]);
  return (
    <motion.div
      ref={ref}
      className="hpeek"
      style={{ width: peekW, top: pos?.top ?? -9999, right: pos?.right ?? 0 }}
      initial={{ opacity: 0, x: 30, scale: 0.9 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 20, scale: 0.92 }}
      transition={{ duration: 0.14 }}
      onContextMenu={(e) => {
        e.preventDefault();
        p.onZoom();
      }}
    >
      <div className="hpeek-card" onClick={p.onZoom} style={{ height: Math.round(peekW * 1.38) }}>
        <CardFace def={p.view.cards[p.cid]} w={peekW} />
      </div>
      <div className="hpeek-btns">
        <AnimalButtons cid={p.cid} legal={p.legal} className="btn hpeek-btn" onDone={p.onDone} />
        <PlantButton cid={p.cid} side={def.plant} legal={p.legal} className="btn hpeek-btn" onDone={p.onDone} />
        {sides
          .filter((s) => s.ok)
          .map((s) => (
            <TraitButton
              key={s.side}
              trait={s.t}
              className="btn hpeek-btn"
              onClick={() => {
                p.onDone();
                chooseSide(p.cid, s.side, p.legal);
              }}
            >
              Как «{TRAITS[s.t].name}»
            </TraitButton>
          ))}
        <button className="btn secondary small hpeek-zoom" onClick={p.onZoom}>
          Крупно
        </button>
      </div>
      {!p.playable && <div className="hpeek-hint">{p.view.phase === 'development' ? 'Сейчас не твой ход' : 'Карты играют в фазе развития'}</div>}
    </motion.div>
  );
}
