// Phone pieces of the table (ЭСБМ refs 06/07): the header with ≡ and the journal, opponents as small plates with a
// mini strip of their animals (tap → a sheet with everything), bottom sheets and the full-screen animal zoom.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LOCS, need, pendingAttack, type Animal, type Cid, type Intent, type Loc, type PlayerView } from '@evo/engine';
import { isContinents } from './Banks';
import { Shelter } from '../art/bits';
import { LIZARD } from '../art/print';
import { TraitIcon } from '../art/traits';
import { director, useDirector, type PhaseShown, type Speed } from '../director/director';
import { ActionButtons } from './ActionPopover';
import { attackLine, defenceLine, foodLine, stateLines, traitNote } from './animalInfo';
import { AnimalCard, type TargetState } from './AnimalCard';
import { TraitLine } from './Cards';
import { PHASE_SHORT } from './Center';
import { colorOf } from './layout';
import { inviteLink } from '../online/session';
import { PlantSheetBody } from './PlantCard';
import { plantOf } from './plants';
import { Avatar, seatStatus, whoName, type QueueItem } from './players';
import { liveScore } from './score';
import { SeatDetails } from './SeatExpanded';
import type { Status } from './status';

/** A bottom sheet over the table; a tap on the backdrop closes it. */
export function Sheet({ children, onClose, title }: { children: ReactNode; onClose(): void; title?: string }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="sheet panel-wood" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span>{title}</span>
          <button className="sx-close static" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

export function PhoneHeader(p: {
  view: PlayerView;
  phase: PhaseShown;
  status: Status;
  me: string;
  code?: string;
  clock?: ReactNode;
  journalOpen: boolean;
  unread: number;
  onJournal(): void;
  onBook(): void;
  onExit(): void;
}) {
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const speed = useDirector((s) => s.speed);
  const playing = useDirector((s) => s.playing);
  const { view, me } = p;
  return (
    <header className="topbar panel-wood narrow">
      <button className="tb-icon round" onClick={() => setMenu(true)} aria-label="Меню">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </button>
      <div className={`tb-status tone-${p.status.tone}`} role="status">
        <div className="tb-round">
          <span>Ход {view.turn}</span>
          <span>{PHASE_SHORT[p.phase]}</span>
        </div>
        <div className="tb-phase">{p.status.text}</div>
        {/* online: kept empty between clocks, so the table does not jump */}
        {p.code && <div className="tb-timer">{p.clock}</div>}
      </div>
      <button className={`journal-toggle round ${p.unread > 0 && !p.journalOpen ? 'has-unread' : ''}`} onClick={p.onJournal} aria-label="Журнал">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
          <path d="M6 3h10l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M8 9h8M8 13h8M8 17h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        {p.unread > 0 && !p.journalOpen && <span className="journal-badge">{p.unread > 99 ? '99+' : p.unread}</span>}
      </button>
      <AnimatePresence>
        {menu && (
          <Sheet title="Меню" onClose={() => (setMenu(false), setLeaving(false))}>
            <div className="tbs-head">
              {p.code && (
                <button className="tb-code brass" onClick={() => navigator.clipboard?.writeText(inviteLink(p.code!))}>
                  Стол {p.code}
                </button>
              )}
              <span className="tbs-round">
                <b>Ход {view.turn}</b>
                <small>{PHASE_SHORT[p.phase]}</small>
              </span>
            </div>
            <div className="tbs-scores">
              {view.players.map((pl) => (
                <span key={pl.id} className="tbs-score" style={{ ['--pc' as string]: colorOf(view, pl.id) }}>
                  <Avatar v={view} pid={pl.id} size={24} me={me} /> {whoName(view, pl.id, me)} <b>★ {liveScore(view, pl.id)}</b>
                </span>
              ))}
            </div>
            <button
              className="tbs-item"
              onClick={() => {
                setMenu(false);
                p.onBook();
              }}
            >
              <b>?</b> Справочник свойств
            </button>
            <div className="tbs-row">
              <span className="tbs-label">Скорость</span>
              <div className="seg">
                {([1, 2, 4] as Speed[]).map((x) => (
                  <button key={x} className={speed === x ? 'on' : ''} onClick={() => director.setSpeed(x)}>
                    ×{x}
                  </button>
                ))}
              </div>
              <button className="btn secondary small" disabled={!playing} onClick={() => director.skip()}>
                Пропустить
              </button>
            </div>
            {leaving ? (
              <div className="tbs-leave">
                <b>Выйти из-за стола?</b>
                <div className="tb-leave-btns">
                  <button className="btn small" onClick={p.onExit}>
                    Выйти
                  </button>
                  <button className="btn secondary small" onClick={() => setLeaving(false)}>
                    Остаться
                  </button>
                </div>
              </div>
            ) : (
              <button className="tbs-item tbs-exit" onClick={() => setLeaving(true)}>
                ⇥ Выйти из-за стола
              </button>
            )}
          </Sheet>
        )}
      </AnimatePresence>
    </header>
  );
}

/** A tiny animal for the opponent plates: creature thumbnail and its trait icons (effects land on it too). */
function MiniAnimal({ a, view, target, onTap }: { a: Animal; view: PlayerView; target: TargetState; onTap(): void }) {
  const mark = useDirector((s) => s.marks[`a${a.id}`]);
  const hidden = useDirector((s) => !!s.hidden[`a${a.id}`]);
  const links = view.links.filter((l) => l.a === a.id || l.b === a.id);
  const aimed = pendingAttack(view)?.target === a.id;
  return (
    <button
      className={`animal mini ${target ? `t-${target}` : ''} ${aimed ? 't-aimed' : ''} ${mark ? `m-${mark.cls}` : ''}`}
      data-animal={a.id}
      style={{ visibility: hidden ? 'hidden' : undefined, ['--pc' as string]: colorOf(view, a.owner), ['--dx' as string]: `${mark?.dx ?? 0}px`, ['--dy' as string]: `${mark?.dy ?? 0}px` }}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
    >
      <span className="a-art">
        <img className="a-liz" src={LIZARD} alt="" draggable={false} />
        <span className="mini-food a-food">
          {a.hibernating ? '✓' : `${Math.min(a.food, need(a))}/${need(a)}`}
        </span>
        {a.cover && (
          <span className="a-cover">
            <Shelter size={14} />
          </span>
        )}
      </span>
      <span className="mini-traits">
        {[...links.map((l) => l.trait), ...a.traits.map((t) => t.trait)].slice(0, 8).map((t, i) => (
          <TraitIcon key={i} trait={t} size={11} />
        ))}
      </span>
    </button>
  );
}

/** Short location names for the tiny groups on a phone plate. */
const MINI_LOC: Record<Loc, string> = { laurasia: 'Лавр.', gondwana: 'Гонд.', ocean: 'Океан' };

export function OppChip(p: {
  view: PlayerView;
  pid: string;
  me: string;
  actor: string | null;
  item?: QueueItem;
  targetOf: (a: Animal) => TargetState;
  onAnimal: (a: Animal) => void;
  onOpen(): void;
}) {
  const { view, pid } = p;
  const pl = view.players.find((x) => x.id === pid)!;
  const st = seatStatus(view, pid, p.actor);
  return (
    <div className={`t-seat seat-chip panel-wood st-${st.key}`} data-seat={pid} style={{ ['--pc' as string]: colorOf(view, pid) }} onClick={p.onOpen} role="button" aria-label={`${pl.name}: подробнее`}>
      {p.item && <span className={`queue-badge seat-qbadge ${p.item.state}`}>{p.item.rank}</span>}
      <div className="sc-name">{pl.name}</div>
      <div className="sc-row">
        <Avatar v={view} pid={pid} size={26} />
        <b className="sc-score">★{liveScore(view, pid)}</b>
        <span className="sc-hand" data-seat-hand={pid}>
          ▮{pl.handCount}
        </span>
        <span className="sc-hand" data-discard={pid}>
          ⌫{pl.discardCount}
        </span>
      </div>
      <div className={`sc-status st-${st.key}`}>{st.label}</div>
      <div className={`mini-animals ${isContinents(view) ? 'by-loc' : ''}`} data-animals={pid}>
        {isContinents(view)
          ? // Continents: the animals of each location in a little tinted group with its short name
            LOCS.map((loc) => {
              const ids = pl.animals.filter((id) => view.animals[id]?.loc === loc);
              const rems = (view.remnants ?? []).filter((r) => r.owner === pid && r.loc === loc);
              if (!ids.length && !rems.length) return null;
              return (
                <span key={loc} className={`mini-loc loc-${loc}`}>
                  <small>{MINI_LOC[loc]}</small>
                  {ids.map((id) => (
                    <MiniAnimal key={id} a={view.animals[id]!} view={view} target={p.targetOf(view.animals[id]!)} onTap={() => p.onAnimal(view.animals[id]!)} />
                  ))}
                  {rems.map((r) => (
                    <span key={`r${r.id}`} className="mini-remnant" data-remnant={r.id} title="Съеденное животное с Регенерацией: отрастёт в вымирание">
                      <TraitIcon trait="regeneration" size={16} />
                    </span>
                  ))}
                </span>
              );
            })
          : pl.animals.map((id) => {
              const a = view.animals[id];
              return a ? <MiniAnimal key={id} a={a} view={view} target={p.targetOf(a)} onTap={() => p.onAnimal(a)} /> : null;
            })}
        {pl.animals.length === 0 && <span className="mini-empty">нет животных</span>}
      </div>
    </div>
  );
}

export function OppSheet({ view, pid, me, actor, item, onClose }: { view: PlayerView; pid: string; me: string; actor: string | null; item?: QueueItem; onClose(): void }) {
  return (
    <Sheet title={whoName(view, pid, me)} onClose={onClose}>
      <div className="sheet-body">
        <SeatDetails view={view} pid={pid} me={me} actor={actor} item={item} />
      </div>
    </Sheet>
  );
}

/** Phones: a plant in a sheet, its actions if any. */
export function PlantSheet({ view, id, legal, onClose }: { view: PlayerView; id: number; legal: Intent[]; onClose(): void }) {
  const name = useDirector((s) => s.plantNames[id]);
  const plant = plantOf(view, id);
  useEffect(() => {
    if (!plant) onClose();
  }, [plant, onClose]);
  if (!plant) return null;
  return (
    <Sheet title={name ?? 'Растение'} onClose={onClose}>
      <PlantSheetBody plant={plant} view={view} legal={legal} onClose={onClose} />
    </Sheet>
  );
}

/** Full-screen animal: big card, every trait's text, who may attack it; swipe to the neighbours; actions if any. */
export function AnimalZoom(p: { view: PlayerView; ids: Cid[]; start: Cid; me: string; clock?: ReactNode; actionsOf: (id: Cid) => Intent[] | null; onClose(): void }) {
  const [i, setI] = useState(Math.max(0, p.ids.indexOf(p.start)));
  const labels = useDirector((s) => s.labels);
  const plantNames = useDirector((s) => s.plantNames);
  const touch = useRef<number | null>(null);
  const id = p.ids[i];
  const a = p.view.animals[id];
  useEffect(() => {
    if (!a) p.onClose();
  }, [a, p]);
  if (!a) return null;
  const links = p.view.links.filter((l) => l.a === id || l.b === id);
  const acts = p.actionsOf(id);
  const go = (d: number) => setI((k) => Math.max(0, Math.min(p.ids.length - 1, k + d)));
  const def = defenceLine(a);
  return (
    <motion.div className="zoom-backdrop azoom" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={p.onClose}>
      <motion.div
        className="zoom-box"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => (touch.current = e.clientX)}
        onPointerUp={(e) => {
          if (touch.current === null) return;
          const dx = e.clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        {p.clock !== undefined && <div className="zoom-clock">{p.clock}</div>}
        <div className="azoom-card">
          <AnimalCard a={a} view={p.view} label={labels[id] ?? ''} size="lg" mine={a.owner === p.me} still />
        </div>
        <div className="azoom-text panel-parchment">
          <b className="azoom-name">{labels[id] ?? 'Животное'}</b>
          <div className="aloupe-food">{foodLine(a)}</div>
          <div className="aloupe-states">{stateLines(a).join(' · ')}</div>
          {[...a.traits].reverse().map((t) => (
            <TraitLine key={t.cid} trait={t.trait} note={traitNote(a, t, plantNames)} />
          ))}
          {links.map((l) => (
            <TraitLine key={`l${l.id}`} trait={l.trait} note={`⇄ ${labels[l.a === id ? l.b : l.a] ?? ''}`} />
          ))}
          <div className="aloupe-attack">{attackLine(a, p.view)}</div>
          {def && <div className="aloupe-defence">{def}</div>}
        </div>
        {p.ids.length > 1 && (
          <div className="zoom-nav">
            <button onClick={() => go(-1)} disabled={i === 0} aria-label="Назад">
              ‹
            </button>
            <span>
              {i + 1} / {p.ids.length}
              <small>листай свайпом</small>
            </span>
            <button onClick={() => go(1)} disabled={i === p.ids.length - 1} aria-label="Дальше">
              ›
            </button>
          </div>
        )}
        <div className="zoom-actions">
          {acts && <ActionButtons id={id} actions={acts} big done={p.onClose} />}
          <button className="btn secondary" onClick={p.onClose}>
            {acts ? 'Отмена' : 'Закрыть'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
