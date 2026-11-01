// Full-screen zoom of a hand card (ЭСБМ zoom overlay): the card big, the ways to play it as big buttons.
import { useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { CARD_DEFS, LOC_NAMES, TRAITS, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { director } from '../director/director';
import { CardFace, TraitButton } from './Cards';
import { plantSideArt, plantSideName, plantSideTone, type PlantSide } from './plants';
import { cancel, select, setGhost } from './select';

/**
 * The buttons to play a card as an animal: with animals on the table, «← Животным слева» and «Животным справа →»
 * (pair traits go between neighbours, so the end matters; hovering one shows the empty slot there), otherwise one
 * «Сыграть животным». Continents: a continent with animals offers «← Слева» and «Справа →», an empty one its name.
 */
export function AnimalButtons({ cid, legal, className, onDone }: { cid: Cid; legal: Intent[]; className: string; onDone?: () => void }) {
  const right = legal.find((i) => i.t === 'playAnimal' && i.cid === cid && i.side === undefined);
  const left = legal.find((i) => i.t === 'playAnimal' && i.cid === cid && i.side === 'left');
  const play = (i: Intent) => {
    setGhost(null);
    cancel();
    onDone?.();
    director.send(i);
  };
  // Continents: a new animal goes to Laurasia or Gondwana, to the left or right end of that row — one row of buttons
  // per continent, in its colour (hovering one shows the empty slot there)
  const places = (['laurasia', 'gondwana'] as const)
    .map((loc) => ({
      loc,
      right: legal.find((i) => i.t === 'playAnimal' && i.cid === cid && i.loc === loc && i.side === undefined),
      left: legal.find((i) => i.t === 'playAnimal' && i.cid === cid && i.loc === loc && i.side === 'left'),
    }))
    .filter((x) => x.right);
  if (places.length)
    return (
      <div className="loc-place" role="group" aria-label="Куда положить животное">
        <span className="loc-place-title">Животным:</span>
        {places.map((x) => (
          <div key={x.loc} className={`loc-place-row loc-${x.loc}`}>
            {x.left && (
              <>
                <span className="lp-name">{LOC_NAMES[x.loc]}</span>
                <button
                  className={`${className} lp-btn as-animal left`}
                  title={`${LOC_NAMES[x.loc]}: в начало ряда`}
                  aria-label={`${LOC_NAMES[x.loc]}, слева`}
                  onPointerEnter={() => setGhost('left', x.loc)}
                  onPointerLeave={() => setGhost(null)}
                  onClick={() => play(x.left!)}
                >
                  ← Слева
                </button>
              </>
            )}
            <button
              className={`${className} lp-btn as-animal right`}
              title={x.left ? `${LOC_NAMES[x.loc]}: в конец ряда` : `Новое животное — ${LOC_NAMES[x.loc]}`}
              aria-label={x.left ? `${LOC_NAMES[x.loc]}, справа` : undefined}
              onPointerEnter={() => setGhost('right', x.loc)}
              onPointerLeave={() => setGhost(null)}
              onClick={() => play(x.right!)}
            >
              {x.left ? 'Справа →' : LOC_NAMES[x.loc]}
            </button>
          </div>
        ))}
      </div>
    );
  const btn = (i: Intent, end: 'left' | 'right', label: string) => (
    <button
      key={end}
      className={`${className} as-animal ${end}`}
      onPointerEnter={() => setGhost(end)}
      onPointerLeave={() => setGhost(null)}
      onClick={() => play(i)}
    >
      {label}
    </button>
  );
  if (left && right) return [btn(left, 'left', '← Животным слева'), btn(right, 'right', 'Животным справа →')];
  if (right) return btn(right, 'right', 'Сыграть животным');
  return null;
}

/** Play a hand card as one of its traits: a single possible target is played at once, otherwise pick on the table. */
export function chooseSide(cid: Cid, side: 0 | 1, legal: Intent[]) {
  const opts = legal.filter((i): i is Extract<Intent, { t: 'playTrait' }> => i.t === 'playTrait' && i.cid === cid && i.side === side);
  if (opts.length === 1 && opts[0].target2 === undefined) {
    cancel();
    director.send(opts[0]);
    return;
  }
  select({ kind: 'trait', cid, side });
}

/** The button of a card's plant side: in its print colour with its picture, as the buttons of trait sides are. */
export function PlantButton({ cid, side, legal, className, onDone }: { cid: Cid; side?: PlantSide; legal: Intent[]; className: string; onDone?: () => void }) {
  if (!side || !legal.some((i) => i.t === 'playPlantTrait' && i.cid === cid)) return null;
  return (
    <button
      className={`${className} plant-btn tone-${plantSideTone(side)}`}
      onClick={() => {
        onDone?.();
        // the plant is clicked on the table, even when only one is possible
        select({ kind: 'plantTrait', cid });
      }}
    >
      <img className="btn-pic" src={plantSideArt(side)} alt="" draggable={false} />
      <span className="btn-label">{side === 'mycorrhiza' ? 'Микориза: на два растения' : side === 'parasitic' ? 'Паразит: на растение' : `На растение: «${plantSideName(side)}»`}</span>
    </button>
  );
}

/** `gallery`: the hand, to swipe through (ЭСБМ zoom «1/8 листай свайпом»). `clock`: online, null between clocks. */
export function CardPreview({ cid: start, view, legal, gallery, clock }: { cid: Cid; view: PlayerView; legal: Intent[]; gallery?: Cid[]; clock?: ReactNode }) {
  const list = gallery && gallery.includes(start) ? gallery : [start];
  const [i, setI] = useState(list.indexOf(start));
  const swipe = useRef<number | null>(null);
  const cid = list[Math.max(0, Math.min(list.length - 1, i))];
  const go = (d: number) => setI((k) => Math.max(0, Math.min(list.length - 1, k + d)));
  const def = CARD_DEFS[view.cards[cid]];
  if (!def) return null;
  const asAnimal = legal.find((i) => i.t === 'playAnimal' && i.cid === cid);
  const sideOk = (side: number) => legal.some((i) => i.t === 'playTrait' && i.cid === cid && i.side === side);
  // a low landscape window: the card on the left, the buttons on the right
  const land = window.innerHeight < 500 && window.innerWidth > window.innerHeight;
  // Continents: a row of placing buttons per continent and their title take more room than one row
  const locRows = new Set(legal.filter((i) => i.t === 'playAnimal' && i.cid === cid && i.loc).map((i) => (i.t === 'playAnimal' ? i.loc : ''))).size;
  const more = locRows ? 52 * (locRows - 1) : 0;
  const clockH = clock !== undefined ? 40 : 0;
  // a phone stacks the buttons, «слева» and «справа» sharing a row: each row past the third takes room from the card
  const ends = !locRows && legal.some((i) => i.t === 'playAnimal' && i.cid === cid && i.side === 'left');
  const onPlant = legal.some((i) => i.t === 'playPlantTrait' && i.cid === cid);
  const rows = (asAnimal ? 1 : 0) + def.traits.filter((_, s) => sideOk(s)).length + (onPlant ? 1 : 0) + 1;
  const stack = window.innerWidth <= 760 ? Math.max(0, rows - 3) * 52 + 10 : 0;
  // (the phone zoom scrolls: a card stays readable even when its buttons do not fit a small screen)
  const w = land ? Math.round((window.innerHeight - 30) / 1.38) : Math.min(360, window.innerWidth - 40, Math.max(190, Math.round((window.innerHeight - (list.length > 1 ? 260 : 190) - more - clockH - stack) / 1.38)));
  const any = !!asAnimal || onPlant || def.traits.some((_, s) => sideOk(s));
  return (
    <motion.div className="zoom-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={cancel} onContextMenu={(e) => (e.preventDefault(), cancel())}>
      <motion.div
        className={`zoom-box ${land ? "land" : ""}`}
        initial={{ scale: 0.85, y: 30 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          if (swipe.current === null) return;
          const dx = e.clientX - swipe.current;
          swipe.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        {clock !== undefined && <div className="zoom-clock">{clock}</div>}
        <div className="zoom-card" style={{ width: w, height: Math.round(w * 1.38) }}>
          <CardFace def={view.cards[cid]} w={w} />
        </div>
        {list.length > 1 && (
          <div className="zoom-nav">
            <button onClick={() => go(-1)} disabled={i === 0} aria-label="Назад">
              ‹
            </button>
            <span>
              {i + 1} / {list.length}
              <small>листай свайпом</small>
            </span>
            <button onClick={() => go(1)} disabled={i === list.length - 1} aria-label="Дальше">
              ›
            </button>
          </div>
        )}
        <div className={`zoom-actions ${ends ? 'ends' : ''}`}>
          <AnimalButtons cid={cid} legal={legal} className="btn" />
          <PlantButton cid={cid} side={def.plant} legal={legal} className="btn" />
          {def.traits.map((t, side) =>
            sideOk(side) ? (
              <TraitButton key={side} trait={t} className="btn" onClick={() => chooseSide(cid, side as 0 | 1, legal)}>
                Как «{TRAITS[t].name}»
              </TraitButton>
            ) : null,
          )}
          <button className="btn secondary" onClick={cancel}>
            {any ? 'Отмена' : 'Закрыть'}
          </button>
        </div>
        {!any && <div className="zoom-hint">Сейчас эту карту сыграть нельзя</div>}
      </motion.div>
    </motion.div>
  );
}
