// My hand in the dark dock along the bottom (ЭСБМ Hand): big cards with both halves readable. Hovering a card
// enlarges it in place with the buttons «Сыграть животным», «Как «…»» and «Крупно»; a click opens the zoom.
import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { director, useDirector } from '../director/director';
import { CardFace } from './Cards';
import { chooseSide } from './CardPreview';
import { cancel, select } from './select';

export function Hand(props: { view: PlayerView; me: string; legal: Intent[]; selected: Cid | null; cardW: number; touch: boolean; row?: boolean; tucked?: boolean }) {
  const { view, cardW, legal } = props;
  const me = view.players.find((p) => p.id === props.me);
  const hidden = useDirector((s) => s.hidden);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [peek, setPeek] = useState<Cid | null>(null);
  const leaveT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const cards = me?.hand ?? [];
  const n = cards.length;
  const cardH = Math.round(cardW * 1.38);
  const step = n > 1 ? Math.max(cardW * 0.3, Math.min(cardW + 10, (w - 16 - cardW) / (n - 1))) : 0;
  const total = cardW + step * Math.max(0, n - 1);
  const x0 = Math.max(8, (w - total) / 2);
  const peekW = Math.round(Math.min(250, Math.max(210, cardW * 1.75)));

  const enter = (cid: Cid) => {
    clearTimeout(leaveT.current);
    setPeek(cid);
  };
  const leave = (cid: Cid) => {
    clearTimeout(leaveT.current);
    leaveT.current = setTimeout(() => setPeek((c) => (c === cid ? null : c)), 80);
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
          const playable = legal.some((x) => (x.t === 'playAnimal' || x.t === 'playTrait') && x.cid === cid);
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
    <div className={`hand ${props.tucked ? 'tucked' : ''}`} ref={ref} style={{ height: props.tucked ? undefined : n ? cardH + 8 : 30 }} data-seat-hand={props.me}>
      {n === 0 && <div className="hand-empty">{view.phase === 'gameOver' ? 'Игра окончена' : 'В руке пусто — новые карты придут в конце хода'}</div>}
      {cards.map((cid, i) => {
        const def = CARD_DEFS[view.cards[cid]];
        const asAnimal = legal.find((x) => x.t === 'playAnimal' && x.cid === cid);
        const sides = def ? def.traits.map((t, side) => ({ t, side: side as 0 | 1, ok: legal.some((x) => x.t === 'playTrait' && x.cid === cid && x.side === side) })) : [];
        const playable = !!asAnimal || sides.some((s) => s.ok);
        const sel = props.selected === cid;
        const open = peek === cid && !props.touch;
        const off = i - (n - 1) / 2;
        return (
          <div
            key={cid}
            className={`hand-card ${playable ? 'playable' : ''} ${sel ? 'selected' : ''} ${open ? 'open' : ''} ${hidden[`h${cid}`] ? 'is-hidden' : ''}`}
            data-hand-card={cid}
            style={{ left: x0 + i * step, width: cardW, height: cardH, zIndex: open ? 60 : sel ? 50 : i + 1, ['--rot' as string]: `${n > 1 ? off * Math.min(1.6, 9 / n) : 0}deg` }}
            onPointerEnter={(e) => e.pointerType !== 'touch' && enter(cid)}
            onPointerLeave={(e) => e.pointerType !== 'touch' && leave(cid)}
          >
            <div className="hand-face" onClick={() => zoom(cid)} title={def ? def.traits.map((t) => TRAITS[t].name).join(' / ') : ''}>
              {view.cards[cid] && <CardFace def={view.cards[cid]} w={cardW} />}
            </div>
            <AnimatePresence>
              {open && def && (
                <motion.div
                  className="hpeek"
                  style={{ width: peekW, marginLeft: -peekW / 2 }}
                  initial={{ opacity: 0, y: 30, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.9 }}
                  transition={{ duration: 0.14 }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    zoom(cid);
                  }}
                >
                  <div className="hpeek-card" onClick={() => zoom(cid)} style={{ height: Math.round(peekW * 1.38) }}>
                    <CardFace def={view.cards[cid]} w={peekW} />
                  </div>
                  <div className="hpeek-btns">
                    {asAnimal && (
                      <button
                        className="btn hpeek-btn"
                        onClick={() => {
                          cancel();
                          setPeek(null);
                          director.send(asAnimal);
                        }}
                      >
                        Сыграть животным
                      </button>
                    )}
                    {sides
                      .filter((s) => s.ok)
                      .map((s) => (
                        <button
                          key={s.side}
                          className="btn hpeek-btn"
                          onClick={() => {
                            setPeek(null);
                            chooseSide(cid, s.side, legal);
                          }}
                        >
                          Как «{TRAITS[s.t].name}»
                        </button>
                      ))}
                    <button className="btn secondary small hpeek-zoom" onClick={() => zoom(cid)}>
                      Крупно
                    </button>
                  </div>
                  {!playable && <div className="hpeek-hint">{view.phase === 'development' ? 'Сейчас не твой ход' : 'Карты играют в фазе развития'}</div>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
