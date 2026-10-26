// The game table, laid out like ЭСБМ: the top bar, the oak table (opponents along the top and the sides, the centre,
// my animals at the bottom) and my hand in the dark dock under it. Takes any GameSource.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { Animal, Cid, Intent } from '@evo/engine';
import type { GameSource } from '../source/types';
import { director, useDirector } from '../director/director';
import { FxLayer } from '../director/FxLayer';
import { ActionPopover } from './ActionPopover';
import { AnimalCard, type TargetState } from './AnimalCard';
import { AnimalLoupe } from './AnimalLoupe';
import { Candles } from './Candles';
import { CardPreview } from './CardPreview';
import { NoticeToast, useSourceStatus } from './Clock';
import { Center } from './Center';
import { DecisionPanel, MainAction } from './DecisionPanel';
import { GameOver } from './GameOver';
import { Hand } from './Hand';
import { Journal } from './Journal';
import { colorOf, opponentsOf, seatSides, useViewport } from './layout';
import { AttackArrow, PairLinks } from './LinksLayer';
import { loupe } from './loupeStore';
import { Avatar, seatStatus, turnQueue } from './players';
import { DiscardCount, HandFan, Seat } from './Seat';
import { actionsOf, cancel, select, targetsFor, useSel } from './select';
import { statusLine } from './status';
import { Tip } from './Tip';
import { TopBar } from './TopBar';
import { TraitBook } from './TraitBook';
import { AnimalZoom, OppChip, OppSheet, PhoneHeader } from './Phone';
import './table.css';
import { SCORE_TIP, liveScore } from './score';

const clamp = (lo: number, x: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function Table({ source, onExit, onRestart }: { source: GameSource; onExit(): void; onRestart?: () => void }) {
  useEffect(() => {
    director.attach(source);
    return () => director.detach();
  }, [source]);

  const view = useDirector((s) => s.view);
  const legal = useDirector((s) => s.legal);
  const idle = useDirector((s) => s.idle);
  const phase = useDirector((s) => s.phase);
  const me = useDirector((s) => s.me);
  const labels = useDirector((s) => s.labels);
  const current = useDirector((s) => s.current);
  const error = useDirector((s) => s.error);
  const logLen = useDirector((s) => s.log.length);
  const sel = useSel((s) => s.sel);
  const journalOpen = useSel((s) => s.journal);
  const vp = useViewport();
  const [resultHidden, setResultHidden] = useState(false);
  const [book, setBook] = useState(false);
  // phones: the opponent whose sheet is open, the animal shown full screen
  const [oppSheet, setOppSheet] = useState<string | null>(null);
  const [zoomAnimal, setZoomAnimal] = useState<Cid | null>(null);
  const [seen, setSeen] = useState(0);
  const { status, clock } = useSourceStatus(source);
  const boardRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [boardW, setBoardW] = useState(1200);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const seats = view?.players.length ?? 0;

  // the whole table is scaled down (CSS zoom) to fit the height between the top bar and the hand, like ЭСБМ fits
  // its stage; below 0.68 it scrolls instead
  useLayoutEffect(() => {
    const el = boardRef.current;
    const inner = innerRef.current;
    if (!el || !inner) return;
    const fit = () => {
      setBoardW(el.clientWidth);
      const z = zoomRef.current;
      let next = 1;
      if (vp.bp !== 'phone') {
        const h = (sel: string) => (inner.querySelector(`:scope > ${sel}`)?.getBoundingClientRect().height ?? 0) / z;
        const cs = getComputedStyle(inner);
        const gap = parseFloat(cs.rowGap) || 0;
        const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
        const upper = Math.max(h('.top-row') + gap + h('.center-cell'), h('.side.left'), h('.side.right'));
        const natural = upper + gap + h('.my-zone') + pad;
        next = Math.max(0.68, Math.min(1, el.clientHeight / natural));
      }
      if (Math.abs(next - z) > 0.012) {
        zoomRef.current = next;
        setZoom(next);
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    for (const c of Array.from(inner.children)) ro.observe(c);
    fit();
    return () => ro.disconnect();
  }, [vp.bp, view === null, seats]);

  // a new set of legal actions drops whatever was being chosen (a card zoom just for reading stays)
  useEffect(() => {
    const s = useSel.getState().sel;
    if (s.kind === 'card' && !legal.some((i) => i.t === 'playAnimal' || i.t === 'playTrait')) return;
    cancel();
  }, [legal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => director.clearError(), 2200);
    return () => clearTimeout(t);
  }, [error]);
  useEffect(() => {
    if (journalOpen) setSeen(logLen);
  }, [journalOpen, logLen]);
  // the loupe never outlives the table
  useEffect(() => () => loupe.close(), []);

  const targets = useMemo(() => {
    const m = targetsFor(sel, legal);
    // defence by mimicry: the animals the attack may be redirected to are clickable too
    if (sel.kind === 'none') for (const i of legal) if (i.t === 'defend' && i.choice === 'mimicry') m.set(i.redirect, [i]);
    return m;
  }, [sel, legal]);
  const targetMode = sel.kind === 'trait' || sel.kind === 'attack' || sel.kind === 'piracy' || (sel.kind === 'none' && targets.size > 0);

  if (!view) return <div className="table-loading">Раскладываем карты…</div>;

  const phone = vp.bp === 'phone';
  const opps = opponentsOf(view);
  const sides = seatSides(opps, vp.bp);
  const actor = view.phase === 'gameOver' ? null : view.pending ? view.pending.who : view.players[view.current]?.id ?? null;
  const mine = view.players.find((p) => p.id === me);
  const myTurn = idle && legal.length > 0;
  const feedingMine = myTurn && view.phase === 'feeding' && !view.pending;
  const queue = turnQueue(view);
  const itemOf = (pid: string) => queue.find((q) => q.pid === pid);

  const targetOf = (a: Animal): TargetState => {
    if (!targetMode) return undefined;
    // defence: the attacker and its target stay in full colour
    if (view.pending && (a.id === view.pending.attack.predator || a.id === view.pending.attack.target)) return undefined;
    if (sel.kind === 'trait' && sel.first === a.id) return 'first';
    if ((sel.kind === 'attack' && sel.predator === a.id) || (sel.kind === 'piracy' && sel.pirate === a.id)) return 'first';
    return targets.has(a.id) ? 'valid' : 'dim';
  };
  const onAnimal = (a: Animal) => {
    const t = targets.get(a.id);
    if (t && t.length) {
      const i = t[0];
      if (sel.kind === 'trait' && i.t === 'playTrait' && i.target2 !== undefined && sel.first === undefined) {
        select({ ...sel, first: a.id });
        return;
      }
      if (t.length === 1) {
        cancel();
        director.send(i);
      }
      return;
    }
    if (targetMode) return;
    // phones: a tap shows the animal full screen (with its actions when it is mine to feed)
    if (vp.bp === 'phone') return setZoomAnimal(a.id);
    if (feedingMine && a.owner === me) select(sel.kind === 'animal' && sel.id === a.id ? { kind: 'none' } : { kind: 'animal', id: a.id });
  };

  // sizes: the hand dock, my animals and the opponents' animals
  // the hand is played in development; the rest of the turn it shrinks (its cards still enlarge on hover)
  const handN = mine?.hand?.length ?? 0;
  const fullW = phone ? (vp.h < 500 ? 54 : 78) : Math.round(clamp(96, vp.h * 0.15, 136));
  const cardW = view.phase === 'development' ? fullW : Math.round(Math.max(phone ? 60 : 74, fullW * 0.62));
  const dockH = handN === 0 ? 40 : Math.round(cardW * 1.38) + (phone ? 12 : 34);
  const sideW = sides.left.length + sides.right.length ? Math.round(clamp(230, boardW * 0.2, 330)) : 0;
  const midW = boardW - sideW * (sides.left.length && sides.right.length ? 2 : sides.left.length || sides.right.length ? 1 : 0);
  const plateW = 150;
  const seatW = midW / Math.max(1, sides.top.length) - 24;
  const animalsOf = (pid: string) => Math.max(1, view.players.find((p) => p.id === pid)?.animals.length ?? 1);
  // strips under an animal: its traits and pair links
  const rowsOf = (pid: string) =>
    Math.max(0, ...(view.players.find((p) => p.id === pid)?.animals ?? []).map((id) => (view.animals[id]?.traits.length ?? 0) + view.links.filter((l) => l.a === id || l.b === id).length));
  /** Height of an animal card with its strips. */
  const animalH = (aw: number, rows: number, lg: boolean) => aw * 0.7 + (lg ? 30 : 26) + 6 + rows * (lg ? 28 : 25) + 6;
  // the board between the top bar and the hand: the centre block, the opponents, then all the rest for my animals
  const boardH = vp.h - 54 - dockH - 28 - 22 - 16;
  const room = boardH - (vp.h < 780 ? 96 : 112);
  const capTop = sides.top.length <= 3 ? 164 : 128;
  // the plate sits left of the animals while they stay readable (≥ 100 px), otherwise it becomes a header over them
  const inlineTop = (pid: string) => !phone && (seatW - plateW - 12) / animalsOf(pid) - 8 >= 100;
  const awTop = (pid: string) => {
    if (phone) return 100;
    const byW = (inlineTop(pid) ? seatW - plateW - 12 : seatW) / animalsOf(pid) - 8;
    // the opponents take at most ~40 % of the height
    const byH = (room * 0.4 - (inlineTop(pid) ? 0 : 48) - 32 - rowsOf(pid) * 25 - 6) / 0.7;
    return Math.round(clamp(100, Math.min(byW, byH), capTop));
  };
  const awSide = (pid: string) => {
    const n = Math.max(1, view.players.find((p) => p.id === pid)?.animals.length ?? 1);
    return Math.round(clamp(100, (sideW - 24) / Math.min(n, 2) - 8, 124));
  };
  const nMine = Math.max(1, mine?.animals.length ?? 1);
  const topH = Math.max(0, ...sides.top.map((pid) => (inlineTop(pid) ? Math.max(112, animalH(awTop(pid), rowsOf(pid), false)) : 48 + animalH(awTop(pid), rowsOf(pid), false))));
  const freeH = room - topH - 36 - rowsOf(me) * 28 - 12;
  const awMe = phone ? Math.round(clamp(96, (vp.w - 36) / Math.min(nMine, vp.w > vp.h ? 5 : 3) - 8, 150)) : Math.round(clamp(110, Math.min(220, (midW - 220) / nMine - 14, freeH / 0.7), 220));

  const selectedCard = sel.kind === 'card' || sel.kind === 'trait' ? sel.cid : null;
  const myActions: Intent[] = sel.kind === 'animal' ? actionsOf(sel.id, legal) : [];
  const st = statusLine({ view, legal, sel, me, idle, current, labels });
  const myStatus = seatStatus(view, me, actor);
  const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const seat = (pid: string, stacked: boolean) => (
    <Seat key={pid} view={view} pid={pid} me={me} actor={actor} item={itemOf(pid)} targetOf={targetOf} onAnimal={onAnimal} aw={stacked ? awSide(pid) : awTop(pid)} stacked={stacked || !inlineTop(pid)} pickLabel={pickLabel} />
  );
  const unread = Math.max(0, logLen - seen);
  const pickLabel = sel.kind === 'attack' || sel.kind === 'piracy' ? 'под прицелом' : 'выбрать';

  return (
    <div
      className={`table bp-${vp.bp} ${targetMode ? 'target-mode' : ''}`}
      style={{ ['--dock-h' as string]: `${dockH}px`, ['--side-w' as string]: `${sideW}px` }}
      onContextMenu={(e) => {
        if (sel.kind !== 'none') {
          e.preventDefault();
          cancel();
        }
      }}
    >
      {phone ? (
        <PhoneHeader
          view={view}
          phase={phase}
          status={st}
          me={me}
          code={status?.code}
          journalOpen={journalOpen}
          unread={unread}
          onJournal={() => useSel.setState({ journal: !journalOpen })}
          onBook={() => setBook(true)}
          onExit={onExit}
        />
      ) : (
      <TopBar
        view={view}
        phase={phase}
        status={st}
        me={me}
        phone={phone}
        clock={idle ? clock : null}
        code={status?.code}
        journalOpen={journalOpen}
        unread={unread}
        onJournal={() => useSel.setState({ journal: !journalOpen })}
        onBook={() => setBook(true)}
        onExit={onExit}
      />
      )}
      <div className="table-region tavern-table">
        <div className="tavern-vignette" />
        <Candles />
        <PairLinks view={view} />
        <main ref={boardRef} className="board" onClick={() => sel.kind === 'animal' && cancel()}>
          <div
            ref={innerRef}
            className={`board-in ${sides.left.length ? 'has-left' : ''} ${sides.right.length ? 'has-right' : ''}`}
            style={zoom < 1 ? { zoom } : undefined}
          >
          {sides.left.length > 0 && <div className="side left">{sides.left.map((p) => seat(p, true))}</div>}
          {phone ? (
            <div className="chips">
              {opps.map((pid) => (
                <OppChip key={pid} view={view} pid={pid} me={me} actor={actor} item={itemOf(pid)} targetOf={targetOf} onAnimal={onAnimal} onOpen={() => setOppSheet(pid)} />
              ))}
            </div>
          ) : (
            <div className={`top-row n${sides.top.length}`}>{sides.top.map((p) => seat(p, false))}</div>
          )}
          {sides.right.length > 0 && <div className="side right">{sides.right.map((p) => seat(p, true))}</div>}
          <div className="center-cell">
            <Center view={view} phase={phase} me={me} compact={phone || vp.h < 760} action={<MainAction view={view} legal={legal} sel={sel} idle={idle} onShowResult={() => setResultHidden(false)} />} />
            <DecisionPanel view={view} legal={legal} sel={sel} me={me} idle={idle} clock={clock} />
          </div>
          {mine && (
          <section className={`my-zone st-${myStatus.key}`} data-seat={me} style={{ ['--pc' as string]: colorOf(view, me), ['--aw' as string]: `${awMe}px` }}>
            <div className={`my-plate panel-wood st-${myStatus.key}`}>
              {itemOf(me) && <span className={`queue-badge seat-qbadge ${itemOf(me)!.state}`}>{itemOf(me)!.rank}</span>}
              <div className="seat-top">
                <Avatar v={view} pid={me} size={phone ? 34 : 46} me={me} />
                <div className="seat-id">
                  <span className="my-who">Ты</span>
                  {mine && mine.name !== 'Ты' && <span className="seat-name">{mine.name}</span>}
                </div>
              </div>
              <span className="my-score" data-tip={SCORE_TIP}>
                ★ {liveScore(view, me)}
              </span>
              <div className="seat-stats">
                <HandFan n={mine?.handCount ?? 0} />
                <DiscardCount n={mine?.discardCount ?? 0} />
              </div>
              <div className={`seat-status st-${myStatus.key}`}>{myStatus.key === 'active' ? 'Твой ход' : myStatus.label}</div>
            </div>
            <div className="my-animals" data-animals={me}>
              {mine?.animals.map((id) => {
                const a = view.animals[id];
                if (!a) return null;
                const acts = feedingMine ? actionsOf(id, legal).length > 0 : false;
                return (
                  <AnimalCard
                    key={id}
                    a={a}
                    view={view}
                    label={labels[id] ?? ''}
                    size="lg"
                    short={phone || awMe < 150}
                    mine
                    target={targetOf(a)}
                    pickLabel={pickLabel}
                    selected={sel.kind === 'animal' && sel.id === id}
                    actionable={acts && !targetMode && !(sel.kind === 'animal' && sel.id === id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAnimal(a);
                    }}
                  />
                );
              })}
              {(mine?.animals.length ?? 0) === 0 && (
                <div className="my-empty">{view.phase === 'development' ? 'У тебя пока нет животных — сыграй карту из руки «животным»' : 'Животных нет'}</div>
              )}
            </div>
          </section>
          )}
          </div>
        </main>
        <div className="tavern-rim" />
      </div>
      <div className="hand-dock">
        {mine ? (
          <Hand view={view} me={me} legal={myTurn && view.phase === 'development' ? legal : []} selected={selectedCard} cardW={cardW} touch={touch || phone} row={phone} />
        ) : (
          <div className="hand-spectator">Ты смотришь партию со стороны</div>
        )}
      </div>
      {!legal.some((i) => i.t === "defend") && <AttackArrow view={view} />}
      <FxLayer />
      {!phone && <AnimalLoupe view={view} me={me} except={sel.kind === 'animal' ? sel.id : undefined} />}
      <AnimatePresence>{phone && oppSheet && <OppSheet key="os" view={view} pid={oppSheet} me={me} actor={actor} item={itemOf(oppSheet)} onClose={() => setOppSheet(null)} />}</AnimatePresence>
      <AnimatePresence>
        {phone && zoomAnimal !== null && view.animals[zoomAnimal] && (
          <AnimalZoom
            key="az"
            view={view}
            me={me}
            ids={view.players.find((p) => p.id === view.animals[zoomAnimal]!.owner)?.animals ?? [zoomAnimal]}
            start={zoomAnimal}
            actionsOf={(id) => (feedingMine && view.animals[id]?.owner === me ? actionsOf(id, legal) : null)}
            onClose={() => setZoomAnimal(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{journalOpen && <Journal key="j" onClose={() => useSel.setState({ journal: false })} />}</AnimatePresence>
      <AnimatePresence>{book && <TraitBook key="b" sets={view.sets ?? ['base']} onClose={() => setBook(false)} />}</AnimatePresence>
      <AnimatePresence>{sel.kind === 'card' && <CardPreview key="pv" cid={sel.cid} view={view} legal={myTurn && view.phase === 'development' ? legal : []} gallery={mine?.hand ?? undefined} />}</AnimatePresence>
      {sel.kind === 'animal' && myTurn && !phone && <ActionPopover id={sel.id} actions={myActions} />}
      {error && <div className="toast">{error}</div>}
      {status && status.conn !== 'online' && <div className="conn-lost">Нет связи — переподключаемся…</div>}
      <NoticeToast notice={status?.notice ?? null} />
      {view.result && idle && !resultHidden && <GameOver view={view} onClose={() => setResultHidden(true)} onRestart={onRestart} onExit={onExit} />}
      <Tip />
    </div>
  );
}
