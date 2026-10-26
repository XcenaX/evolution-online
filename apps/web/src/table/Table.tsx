// The game table: opponents around, the centre, my animals and hand, the decision panel. Takes any GameSource.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { Animal, Cid, Intent } from '@evo/engine';
import type { GameSource } from '../source/types';
import { director, useDirector } from '../director/director';
import { FxLayer } from '../director/FxLayer';
import { ActionPopover } from './ActionPopover';
import { AnimalCard, type TargetState } from './AnimalCard';
import { CardPreview } from './CardPreview';
import { NoticeToast, useSourceStatus } from './Clock';
import { Center } from './Center';
import { Chronicle } from './Chronicle';
import { DecisionPanel } from './DecisionPanel';
import { GameOver } from './GameOver';
import { Hand } from './Hand';
import { colorOf, opponentsOf, seatSides, useViewport } from './layout';
import { LinksLayer } from './LinksLayer';
import { Seat } from './Seat';
import { actionsOf, cancel, select, targetsFor, useSel } from './select';
import { Tip } from './Tip';
import { TopBar } from './TopBar';
import { plural } from '../text';
import './table.css';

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
  const error = useDirector((s) => s.error);
  const sel = useSel((s) => s.sel);
  const logPref = useSel((s) => s.logOpen);
  const vp = useViewport();
  const [resultHidden, setResultHidden] = useState(false);
  const { status, clock } = useSourceStatus(source);
  const boardRef = useRef<HTMLElement>(null);
  // when the table does not fit, keep my animals in sight (opponents scroll away first)
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el || vp.bp === 'phone') return;
    const ro = new ResizeObserver(() => {
      if (el.scrollHeight > el.clientHeight + 2) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => ro.disconnect();
  }, [vp.bp, view === null]);

  // a new set of legal actions (or none) drops whatever was being chosen
  useEffect(() => cancel(), [legal]);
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

  const targets = useMemo(() => {
    const m = targetsFor(sel, legal);
    // defence by mimicry: the animals the attack may be redirected to are clickable too
    if (sel.kind === 'none')
      for (const i of legal) if (i.t === 'defend' && i.choice === 'mimicry') m.set(i.redirect, [i]);
    return m;
  }, [sel, legal]);
  const targetMode = sel.kind === 'trait' || sel.kind === 'attack' || sel.kind === 'piracy' || (sel.kind === 'none' && targets.size > 0);

  if (!view) return <div className="table-loading">Раскладываем карты…</div>;

  const phone = vp.bp === 'phone';
  const opps = opponentsOf(view);
  // a crowded table needs the width more than the chronicle does (it opens with the button)
  const logOpen = logPref ?? (vp.w >= 1280 && (opps.length <= 3 || vp.w >= 1600 || (opps.length === 4 && vp.h >= 820)));
  const sides = seatSides(opps, vp.bp);
  const actor = view.phase === 'gameOver' ? null : view.pending ? view.pending.who : view.players[view.current]?.id ?? null;
  const mine = view.players.find((p) => p.id === me);
  const myTurn = idle && legal.length > 0;
  const feedingMine = myTurn && view.phase === 'feeding' && !view.pending;

  const targetOf = (a: Animal): TargetState => {
    if (!targetMode) return undefined;
    // defence: the attacker and its target stay in full colour
    if (view.pending && (a.id === view.pending.attack.predator || a.id === view.pending.attack.target)) return a.id === view.pending.attack.target ? 'first' : undefined;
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
    if (feedingMine && a.owner === me) select(sel.kind === 'animal' && sel.id === a.id ? { kind: 'none' } : { kind: 'animal', id: a.id });
  };

  const playable = new Set<Cid>();
  if (myTurn && view.phase === 'development') for (const i of legal) if (i.t === 'playAnimal' || i.t === 'playTrait') playable.add(i.cid);
  const onCard = (cid: Cid) => {
    if (!playable.has(cid)) return;
    if ((sel.kind === 'card' || sel.kind === 'trait') && sel.cid === cid) cancel();
    else select({ kind: 'card', cid });
  };
  const selectedCard = sel.kind === 'card' || sel.kind === 'trait' ? sel.cid : null;
  const cardW = phone ? 62 : Math.round(Math.min(118, Math.max(70, vp.h * 0.105)));
  const myActions: Intent[] = sel.kind === 'animal' ? actionsOf(sel.id, legal) : [];
  const seat = (pid: string, side = false) => (
    <Seat key={pid} view={view} pid={pid} active={actor === pid} targetOf={targetOf} onAnimal={onAnimal} side={side} roomy={!phone && opps.length <= 2} />
  );
  const many = (mine?.animals.length ?? 0) > 6;

  return (
    <div
      className={`table bp-${vp.bp} ${opps.length <= 4 ? 'few-opps' : 'many-opps'} ${targetMode ? 'target-mode' : ''}`}
      onContextMenu={(e) => {
        if (sel.kind !== 'none') {
          e.preventDefault();
          cancel();
        }
      }}
    >
      <TopBar view={view} phase={phase} logOpen={logOpen} phone={phone} onLog={() => useSel.setState({ logOpen: !logOpen })} onExit={onExit} />
      <div className="table-body">
        <main ref={boardRef} className={`board ${sides.left.length + sides.right.length ? 'has-sides' : ''}`} onClick={() => sel.kind === 'animal' && cancel()}>
          {sides.left.length > 0 && <div className="side left">{sides.left.map((p) => seat(p, true))}</div>}
          <div className={`top-row n${sides.top.length}`} style={{ ['--n' as string]: Math.max(1, sides.top.length) }}>{sides.top.map((p) => seat(p))}</div>
          {sides.right.length > 0 && <div className="side right">{sides.right.map((p) => seat(p, true))}</div>}
          <Center view={view} phase={phase} actor={actor} me={me} idle={idle} compact={phone} />
          <section className={`my-area ${actor === me ? 'active' : ''}`} data-seat={me} style={{ ['--pc' as string]: colorOf(view, me) }}>
            <div className="my-head">
              <span className="seat-dot" />
              <b>{mine?.name ?? 'Вы'}</b>
              {view.players[view.first]?.id === me && view.phase !== 'gameOver' && (
                <span className="seat-first" data-tip="Вы ходите первым в этом ходу">
                  1
                </span>
              )}
              {mine?.passed && view.phase === 'development' && <span className="seat-pass">пас</span>}
              <span className="seat-gap" />
              <span className="my-count" data-tip="Животных">
                {mine?.animals.length ?? 0} {plural(mine?.animals.length ?? 0, 'животное', 'животных', 'животных')}
              </span>
              <span className="seat-discard" data-discard={me} data-tip={`Ваш сброс: ${mine?.discardCount ?? 0}`}>
                <span className="discard-ico">⌫</span>
                {mine?.discardCount ?? 0}
              </span>
            </div>
            <div className={`my-animals ${many ? 'many' : ''}`} data-animals={me}>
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
                    mine
                    target={targetOf(a)}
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
                <div className="my-empty">{view.phase === 'development' ? 'У вас пока нет животных — сыграйте карту рубашкой вверх' : 'Животных нет'}</div>
              )}
            </div>
          </section>
        </main>
        {logOpen && (
          <>
            {vp.w < 1280 && <div className="drawer-veil" onClick={() => useSel.setState({ logOpen: false })} />}
            <Chronicle onClose={() => useSel.setState({ logOpen: false })} />
          </>
        )}
      </div>
      <div className="dock">
        <DecisionPanel view={view} legal={legal} sel={sel} me={me} idle={idle} clock={clock} onShowResult={() => setResultHidden(false)} />
        <Hand view={view} me={me} playable={playable} selected={selectedCard} cardW={cardW} onCard={onCard} />
      </div>
      <LinksLayer view={view} />
      <FxLayer />
      <AnimatePresence>{sel.kind === 'card' && myTurn && <CardPreview key="pv" cid={sel.cid} view={view} legal={legal} />}</AnimatePresence>
      {sel.kind === 'animal' && myTurn && <ActionPopover id={sel.id} actions={myActions} />}
      {error && <div className="toast">{error}</div>}
      {status && status.conn !== 'online' && <div className="conn-lost">Нет связи — переподключаемся…</div>}
      <NoticeToast notice={status?.notice ?? null} />
      {view.result && idle && !resultHidden && <GameOver view={view} onClose={() => setResultHidden(true)} onRestart={onRestart} onExit={onExit} />}
      <Tip />
    </div>
  );
}
