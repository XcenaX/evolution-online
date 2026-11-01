// The game table, laid out like ЭСБМ: the top bar, the oak table (opponents along the top and the sides, the centre,
// my animals at the bottom) and my hand in the dark dock under it. Takes any GameSource.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { pendingAttack, type Animal, type Cid, type Intent, type Loc, type Plant, type PlayerView } from '@evo/engine';
import type { GameSource } from '../source/types';
import { director, useDirector } from '../director/director';
import { FxLayer } from '../director/FxLayer';
import { ActionPopover } from './ActionPopover';
import { AnimalCard, RemnantCard, type TargetState } from './AnimalCard';
import { PlayerRows } from './AnimalRow';
import { playerRows, rowCards, type AnimalPairs } from './pairs';
import { isContinents } from './Banks';
import { AnimalLoupe } from './AnimalLoupe';
import { Candles } from './Candles';
import { ContinentsBoard, boardFits, uiScale } from './ContinentsBoard';
import { CardPreview } from './CardPreview';
import { ClockBar, NoticeToast, useSourceStatus } from './Clock';
import { Center, CenterBar } from './Center';
import { DecisionPanel, MainAction } from './DecisionPanel';
import { GameOver } from './GameOver';
import { Hand } from './Hand';
import { Journal } from './Journal';
import { CARD_GAP, MIN_AW, MIN_PLATE, MIN_ZOOM, boardPlan, colorOf, locExtra, opponentsOf, seatRowsOf, seatSpan, useViewport } from './layout';
import { AttackArrow } from './LinksLayer';
import { loupe } from './loupeStore';
import { Avatar, seatStatus, turnQueue } from './players';
import { DiscardCount, HandFan, Seat } from './Seat';
import { PlantBand, PlantLoupe, PlantPopover, type PlantUi } from './PlantCard';
import { isPlants, plantOf } from './plants';
import { actionsOf, cancel, plantActions, plantTargetsFor, select, targetsFor, useSel } from './select';
import { statusLine } from './status';
import { Tip } from './Tip';
import { TopBar } from './TopBar';
import { TraitBook } from './TraitBook';
import { AnimalZoom, OppChip, OppSheet, PhoneHeader, PlantSheet } from './Phone';
import { KickContext } from './SeatExpanded';

import './table.css';
import './fly.css';
import './continents.css';
import './plants.css';
import { SCORE_TIP, liveScore } from './score';

const clamp = (lo: number, x: number, hi: number) => Math.max(lo, Math.min(hi, x));
/** A crowded row's cards overlap, each still showing this much of itself. */
const MIN_STEP = 12;
/** The column of the hint, my plate and the main button on the left of my animals, at its tallest. */
const MY_SIDE_H = 320;
/** The mouse this close to the right edge of the window brings the hand out. */
const HAND_EDGE = 6;
/** The hand column of a phone on its side. */
const HAND_LAND = 118;

/** The location a decision waiting for a player is about. */
function decisionLoc(v: PlayerView): Loc | null {
  const d = v.pending;
  if (!d) return null;
  if (d.kind === 'regenerate') return v.remnants?.find((r) => r.id === d.remnant)?.loc ?? null;
  const id = d.kind === 'defense' ? d.attack.target : d.kind === 'ambush' || d.kind === 'counter' ? d.target : d.kind === 'follow' ? d.migrant : d.kind === 'honey' ? d.animal : null;
  return (id !== null && v.animals[id]?.loc) || null;
}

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
  const plantNames = useDirector((s) => s.plantNames);
  const current = useDirector((s) => s.current);
  const error = useDirector((s) => s.error);
  const logLen = useDirector((s) => s.log.length);
  const sel = useSel((s) => s.sel);
  const journalOpen = useSel((s) => s.journal);
  const ghost = useSel((s) => s.ghost);
  const ghostLoc = useSel((s) => s.ghostLoc);
  const vp = useViewport();
  const [resultHidden, setResultHidden] = useState(false);
  const [book, setBook] = useState(false);
  // phones: the opponent whose sheet is open, the animal shown full screen
  const [oppSheet, setOppSheet] = useState<string | null>(null);
  const [zoomAnimal, setZoomAnimal] = useState<Cid | null>(null);
  const [plantSheet, setPlantSheet] = useState<number | null>(null);
  const [seen, setSeen] = useState(0);
  // the hand over a large table: open or folded by the player (null: as the moment asks)
  const [handPref, setHandPref] = useState<boolean | null>(null);
  const handShown = useRef(false);
  const { status, clock } = useSourceStatus(source);
  const boardRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [boardW, setBoardW] = useState(1200);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  // measured (unzoomed): the room inside the board, the height of everything above my zone, of the centre strip and of
  // the band of plants
  const [meas, setMeas] = useState({ avail: 0, upper: 0, centre: 0, plants: 0 });
  const seats = view?.players.length ?? 0;
  // 6+ players on a tall board, or a table two rows cannot hold: three rows of opponents instead of two; what still
  // does not fit is laid out wider and scaled down
  const { scale, three: tall } = view ? boardPlan(view, vp.bp, boardW, meas.avail) : { scale: 1, three: false };
  // a large window: a row per player (with the Continents across the three locations) instead of the players' zones
  const deskRows = !!view && vp.bp !== 'phone' && boardFits(vp.w, vp.h);
  // a phone on its side: that table with one location in sight
  const land = !!view && vp.land;
  const rowBoard = deskRows || land;

  // the sizes below are chosen to fit (tall stacks thin and fold their headers); when even that does not fit, the
  // whole table is scaled down (CSS zoom) to the height under the top bar, like ЭСБМ fits its stage; below MIN_ZOOM it
  // scrolls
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
        // the top row spans the board; the side seats (5+ players) sit under it, beside the centre and my zone
        const top = h('.top-row');
        const mid = Array.from(inner.querySelectorAll(':scope > .mid-row')).reduce((m, row) => m + row.getBoundingClientRect().height / z + gap, 0);
        const centre = (inner.querySelector(':scope > .center-cell > .center')?.getBoundingClientRect().height ?? 0) / z;
        const plants = h('.plant-band');
        const upper = plants + (plants ? gap : 0) + top + (top ? gap : 0) + mid + centre;
        const natural = upper + gap + h('.my-zone') + pad;
        next = Math.max(MIN_ZOOM, Math.min(scale, el.clientHeight / natural));
        const avail = el.clientHeight - pad;
        setMeas((m) => (Math.abs(m.avail - avail) > 2 || Math.abs(m.upper - upper) > 2 || Math.abs(m.centre - centre) > 2 || Math.abs(m.plants - plants) > 2 ? { avail, upper, centre, plants } : m));
      }
      if (Math.abs(next - z) > 0.012 || z > scale) {
        zoomRef.current = next;
        setZoom(next);
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    for (const c of Array.from(inner.children)) ro.observe(c);
    fit();
    return () => ro.disconnect();
  }, [vp.bp, view === null, seats, tall, scale, deskRows, land]);

  useEffect(() => {
    if (view?.phase === 'development') setHandPref(null);
  }, [view?.phase]);
  // the mouse at the very right edge brings the hand out, and it stays until a click outside it
  useEffect(() => {
    if (!deskRows) return;
    const move = (e: MouseEvent) => {
      if (e.clientX >= window.innerWidth - HAND_EDGE && e.clientY > 60 * uiScale(window.innerWidth)) setHandPref(true);
    };
    const down = (e: PointerEvent) => {
      if (handShown.current && !(e.target as Element).closest('.hand-dock, .hand-tab, .hpeek, .zoom-backdrop')) setHandPref(false);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('pointerdown', down, true);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('pointerdown', down, true);
    };
  }, [deskRows]);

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
  const plantTargets = useMemo(() => plantTargetsFor(sel, legal), [sel, legal]);
  const plantPicking = sel.kind === 'plantPick' || sel.kind === 'plantTrait' || sel.kind === 'specPlant';
  const targetMode = sel.kind === 'trait' || sel.kind === 'attack' || sel.kind === 'piracy' || sel.kind === 'shell' || sel.kind === 'plantAttack' || plantPicking || (sel.kind === 'none' && targets.size > 0);

  if (!view) return <div className="table-loading">Раскладываем карты…</div>;

  const phone = vp.bp === 'phone';
  const opps = opponentsOf(view);
  const actor = view.phase === 'gameOver' ? null : view.pending ? view.pending.who : view.players[view.current]?.id ?? null;
  const mine = view.players.find((p) => p.id === me);
  const myTurn = idle && legal.length > 0;
  const feedingMine = myTurn && view.phase === 'feeding' && !view.pending;
  const queue = turnQueue(view);
  const itemOf = (pid: string) => queue.find((q) => q.pid === pid);

  const targetOf = (a: Animal): TargetState => {
    if (!targetMode) return undefined;
    // defence: the attacker and its target stay in full colour
    const atk = pendingAttack(view);
    if (atk && (a.id === atk.predator || a.id === atk.target)) return undefined;
    if (sel.kind === 'trait' && sel.first === a.id) return 'first';
    if ((sel.kind === 'attack' && sel.predator === a.id) || (sel.kind === 'piracy' && sel.pirate === a.id)) return 'first';
    if ((sel.kind === 'plantPick' && sel.animal === a.id) || (sel.kind === 'specPlant' && sel.target === a.id)) return 'first';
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
      // Specialization with the Plants: the animal is picked, now its plant
      if (sel.kind === 'trait' && t.every((x) => x.t === 'playTrait' && x.plant !== undefined)) {
        select({ kind: 'specPlant', cid: sel.cid, side: sel.side, target: a.id });
        return;
      }
      if (t.length === 1) {
        cancel();
        director.send(i);
      } else if (sel.kind === 'attack' && t.every((x) => x.t === 'attack')) {
        // Intellect: one target, several ways to attack it (which trait to ignore) — ask
        select({ kind: 'intellect', predator: sel.predator, target: a.id });
      }
      return;
    }
    if (targetMode) return;
    // phones: a tap shows the animal full screen (with its actions when it is mine to feed)
    if (vp.bp === 'phone') return setZoomAnimal(a.id);
    if (feedingMine && a.owner === me) select(sel.kind === 'animal' && sel.id === a.id ? { kind: 'none' } : { kind: 'animal', id: a.id });
  };

  // «Растения»: a plant among the targets, a click on one
  const plantUi: PlantUi = {
    targetOf: (p: Plant) => {
      if (sel.kind === 'plantAttack' && sel.plant === p.id) return 'first';
      if (sel.kind === 'plantTrait' && sel.first === p.id) return 'first';
      if (!plantPicking) return undefined;
      return plantTargets.has(p.id) ? 'valid' : 'dim';
    },
    // what picking this plant means: a carnivorous plant strikes back at the first who eats from it; a plant in reach
    // only through Intellect spends it
    pickOf: (p) => {
      if (sel.kind !== 'plantPick' || sel.mode !== 'food') return undefined;
      const t = plantTargets.get(p.id);
      if (t?.length === 1 && t[0].t === 'takePlantFood' && t[0].ignore) return 'Интеллект';
      return p.kind === 'carnivorous' && !p.struck ? 'контратака!' : undefined;
    },
    selected: sel.kind === 'plant' ? sel.id : null,
    actionable: (p) => feedingMine && !targetMode && sel.kind !== 'plant' && plantActions(p.id, legal).length > 0,
    onPlant: (p) => {
      const t = plantTargets.get(p.id);
      if (t?.length) {
        if (sel.kind === 'plantPick' && sel.mode === 'food' && t.length > 1) return select({ kind: 'plantIgnore', animal: sel.animal, plant: p.id });
        // Mycorrhiza: both plants are clicked
        if (sel.kind === 'plantTrait' && t[0].t === 'playPlantTrait' && t[0].plant2 !== undefined && sel.first === undefined) return select({ ...sel, first: p.id });
        cancel();
        director.send(t[0]);
        return;
      }
      if (targetMode) return;
      if (vp.bp === 'phone') return setPlantSheet(p.id);
      if (feedingMine && plantActions(p.id, legal).length) select(sel.kind === 'plant' && sel.id === p.id ? { kind: 'none' } : { kind: 'plant', id: p.id });
    },
  };

  // sizes: the hand, my animals and the opponents' animals
  // a computer holds the hand in a column on the right of the table; phones keep a row of cards in the bottom dock
  const handN = mine?.hand?.length ?? 0;
  const handW = land ? HAND_LAND : phone ? 0 : Math.round(clamp(150, vp.w * 0.125, 196));
  const cardW = land ? handW - 18 : phone ? (vp.h < 500 ? 54 : 78) : handW - 22;
  // a short window (the common 1280×720 / 1366×768 laptops): thinner wood margins and strips
  const short = !phone && vp.h < 820;
  const cc = !phone;
  const dockH = !phone || land ? 0 : handN === 0 ? 40 : Math.round(cardW * 1.38) + 12;
  // trait headers above the animals (CSS --sh: lg 32 / md 28 / sm 25, short tables 29 / 26 / 24)
  const stripMe = short ? 29 : 32;
  const stripOf = (aw: number) => (aw >= 136 ? (short ? 26 : 28) : short ? 24 : 25);
  const plateW = 150;
  // Continents: a zone splits into three location areas (Laurasia, Gondwana, the Ocean), each with a little padding,
  // a name band under its row and, when empty, a narrow labelled slot
  const cont = isContinents(view);
  const LOC_BAND = cont ? (short ? 18 : 20) : 0;
  const extraOf = (pid: string) => locExtra(view, pid, 64, 6);
  const animalsOf = (pid: string) => (cont ? rowCards(view, pid) : Math.max(1, rowCards(view, pid)));
  // header rows above a player's animals: traits, loose pair links and the bridge lane
  const rowsOf = (pid: string) => playerRows(view, pid);
  // the room inside the board: measured once laid out, estimated before
  const avail = (meas.avail || vp.h - (phone ? 120 : 54) - dockH - (short ? 16 : 28) - (short ? 12 : 22)) / scale;
  // the band of plants across the top of the table (measured when known)
  const bandH = isPlants(view) && !phone && !deskRows ? (meas.plants || 112) + 8 : 0;
  // ...and across it: scaled down, the table is laid out that much wider
  const layoutW = boardW / scale;
  // a computer has the centre (piles, food bank, queue) in the top bar; phones keep it on the table
  const centreH = phone ? meas.centre || 64 : 0;
  const gaps = 16;
  /**
   * A zone's card width and art height ratio: as wide as the row allows, the art lowered from 100:70 down to 1:2
   * when height is short (a wide card keeps whole trait names), narrower only when even that does not fit. With
   * room to spare my animals grow taller (`maxR`), closer to the portrait printed card.
   */
  const fitCard = (byW: number, artRoom: number, lo: number, hi: number, maxR = 0.7) => {
    const aw = Math.round(clamp(lo, Math.min(byW, artRoom / 0.5), hi));
    // (rounded down: the art never takes more than its room)
    return { aw, r: Math.floor(clamp(0.5, artRoom / (aw - 6), maxR) * 100) / 100 };
  };
  /** Header rows that fit above a card of `aw`×`r` in `room` px (food row, frame, a little slack). */
  const rowsFit = (room: number, aw: number, r: number, food: number, strip: number) => Math.max(0, (room - (aw - 6) * r - food - 6 - 4) / strip);
  const seatRows = seatRowsOf(opps, vp.bp, tall);
  // each row gets up to ~42 % of the height (two rows ~29 % each, three ~22 %); a tall stack thins and folds its
  // headers rather than shrinking the cards below a readable size
  const rowBudget = (avail - bandH - centreH - gaps * seatRows.length) * [0.42, 0.29, 0.22][seatRows.length - 1];
  const layoutRow = (pids: string[]) => {
    const cap = pids.length <= 3 ? 176 : 136;
    // all the seats of a row share one card size, each seat as wide as its animals (a seat with many animals gets
    // more of the row); the plates sit left of the animals while the cards stay readable (≥ 100 px), else on top
    const n = pids.reduce((m, pid) => m + animalsOf(pid), 0);
    // (a few px of slack: rounding never pushes the last animal of a seat onto a second row)
    const rowW = layoutW - 28 - 6 - 14 * Math.max(0, pids.length - 1);
    const extras = pids.reduce((m, pid) => m + extraOf(pid), 0);
    const inline = !phone && (rowW - extras - pids.length * (plateW + 10)) / Math.max(1, n) - 8 >= 100;
    const hdrRows = Math.max(0, ...pids.map(rowsOf));
    // a plate on top wants ~360 px for one line; seats with few animals get that much, the rest share what is left;
    // when the cards would get narrower than 100 px, those plates give up width first
    const stacked = (() => {
      let plate = Math.min(360, Math.floor(rowW / Math.max(1, pids.length)));
      let fixed = new Set<string>();
      let aw = (rowW - extras) / Math.max(1, pids.reduce((m, pid) => m + Math.max(1.4, animalsOf(pid)), 0)) - 8;
      const span = (pid: string, w: number) => seatSpan(view, pid, w);
      for (let k = 0; k < 4; k++) {
        const free = pids.filter((pid) => !fixed.has(pid));
        const m = free.reduce((x, pid) => x + animalsOf(pid), 0);
        if (!m) break;
        aw = (rowW - fixed.size * plate + 8 * free.length - free.reduce((x, pid) => x + extraOf(pid), 0)) / m - 8;
        const next = new Set(pids.filter((pid) => span(pid, aw) < plate));
        if (next.size === fixed.size) break;
        fixed = next;
      }
      if (aw < 100 && fixed.size) {
        const freeW = pids.filter((pid) => !fixed.has(pid)).reduce((m, pid) => m + span(pid, 100), 0);
        plate = Math.max(150, Math.floor((rowW - freeW) / fixed.size));
        aw = 100;
      }
      // the seats as laid out (each as wide as its plate or its cards) must fit the row: else the cards get
      // narrower (down to MIN_AW), then overlap, never a second line of animals
      const total = (w: number, g?: number) => pids.reduce((m, pid) => m + Math.max(plate, seatSpan(view, pid, w, g)), 0);
      aw = Math.max(MIN_AW, aw);
      while (aw > MIN_AW && total(aw) > rowW) aw -= 1;
      if (total(aw) > rowW) plate = Math.max(MIN_PLATE, plate - Math.ceil((total(aw) - rowW) / Math.max(1, pids.length)));
      let gap = CARD_GAP;
      while (gap > MIN_STEP - aw && total(aw, gap) > rowW) gap -= 1;
      return { aw, plate, gap };
    })();
    const plateTop = inline ? 0 : short ? 42 : 48;
    const byW = inline ? (rowW - extras - pids.length * (plateW + 10)) / Math.max(1, n) - 8 : stacked.aw;
    const cardRoom = rowBudget - plateTop - 26 - 12 - LOC_BAND;
    // (a crowded row goes down to MIN_AW cards: the short trait names still fit; the row never wraps)
    const fit = fitCard(byW, Math.max(cardRoom - hdrRows * stripOf(Math.min(cap, byW)), cardRoom * 0.32), Math.min(100, Math.max(MIN_AW, Math.floor(byW))), cap);
    // (fitCard may round the width up: never past what the row allows)
    if (!inline) fit.aw = Math.min(fit.aw, Math.max(MIN_AW, Math.floor(byW)));
    const card = phone ? { aw: 100, r: 0.7 } : fit;
    const stackRows = rowsFit(rowBudget - plateTop - LOC_BAND, fit.aw, fit.r, 26, stripOf(fit.aw));
    const gap = inline ? CARD_GAP : stacked.gap;
    // a seat is exactly as wide as its row of animals (plus the plate on the left), so plates never push it wider
    const zoneW = (pid: string) => {
      const cards = seatSpan(view, pid, fit.aw, gap);
      return inline ? plateW + 10 + cards : Math.max(stacked.plate, cards);
    };
    const h = Math.max(
      0,
      ...pids.map((pid) => {
        const hh = (card.aw - 6) * card.r + 26 + 12 + LOC_BAND + Math.min(rowsOf(pid), stackRows) * stripOf(card.aw);
        return inline ? Math.max(112, hh) : plateTop + hh;
      }),
    );
    return { inline, card, stackRows, zoneW, gap, h };
  };
  const rowLay = seatRows.map(layoutRow);
  const layOf = (pid: string) => rowLay[Math.max(0, seatRows.findIndex((r) => r.includes(pid)))];
  const topH = rowLay.reduce((t, r) => t + r.h, 0) + (gaps / 2) * (rowLay.length - 1);
  const nMine = cont ? rowCards(view, me) : Math.max(1, mine?.animals.length ?? 1);
  const myExtra = locExtra(view, me, 96, 10);
  // my animals: everything under the opponents (measured when known), pinned to the bottom, as wide as the row
  // allows (with a little slack at the ends for the ghost slot of a new animal); my plate and the main button stand
  // on the left of the row; a tall stack thins and folds rather than shrinking the cards
  const upper = meas.upper || bandH + topH + gaps / 2 + centreH;
  const myRowW = layoutW - 28;
  const byWMine = (w: number) => (w - myExtra) / (nMine + 0.5) - 12;
  const plateRoom = (short ? 160 : 176) + 16;
  // a very crowded row would squeeze my cards under ~110 px, or a table scaled down leaves less height than the column
  // of the hint, my plate and the main button: my plate goes on top of the row instead
  const myPlateTop = !phone && (byWMine(myRowW - plateRoom) < 110 || (scale < 1 && avail - upper - gaps / 2 < MY_SIDE_H));
  const myZoneH = avail - upper - gaps / 2 - (myPlateTop ? 62 : 0) - LOC_BAND;
  const myFull = rowsOf(me) * stripMe;
  const myCard = phone
    ? { aw: Math.round(clamp(96, (vp.w - 36 - (cont ? 16 : 0)) / Math.max(1, Math.min(nMine, vp.w > vp.h ? 5 : 3)) - 8, 150)), r: 0.7 }
    : fitCard(byWMine(myPlateTop ? myRowW : myRowW - plateRoom), Math.max(myZoneH - 30 - 10 - myFull, myZoneH * 0.3), 100, 236, 0.92);
  const myStackRows = phone ? Math.max(4, (vp.h * 0.42) / 25) : rowsFit(myZoneH, myCard.aw, myCard.r, 30, stripMe);
  const awMe = myCard.aw;

  const selectedCard = sel.kind === 'card' || sel.kind === 'trait' ? sel.cid : null;
  const myActions: Intent[] = sel.kind === 'animal' ? actionsOf(sel.id, legal, view) : [];
  const st = statusLine({ view, legal, sel, me, idle, current, labels, plantNames });
  const myStatus = seatStatus(view, me, actor);
  const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const seat = (pid: string) => {
    const L = layOf(pid);
    return (
      <Seat
        key={pid}
        view={view}
        pid={pid}
        me={me}
        actor={actor}
        item={itemOf(pid)}
        targetOf={targetOf}
        onAnimal={onAnimal}
        aw={L.card.aw}
        artR={L.card.r}
        stacked={!L.inline}
        zoneW={phone ? undefined : L.zoneW(pid)}
        cardGap={L.gap}
        pickLabel={pickLabel}
        stackRows={phone ? undefined : L.stackRows}
      />
    );
  };
  const unread = Math.max(0, logLen - seen);
  const myPlate = (
    <div className={`my-plate panel-wood st-${myStatus.key}`}>
      {itemOf(me) && <span className={`queue-badge seat-qbadge ${itemOf(me)!.state}`}>{itemOf(me)!.rank}</span>}
      <div className="seat-top">
        <Avatar v={view} pid={me} size={phone ? 34 : short ? 38 : 46} me={me} />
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
  );
  const decision = <DecisionPanel view={view} legal={legal} sel={sel} me={me} idle={idle} clock={clock} />;
  const mainAction = <MainAction view={view} legal={legal} sel={sel} idle={idle} onShowResult={() => setResultHidden(false)} />;
  // what to do now and the online move clock: a computer shows them in a strip at the top of my zone, a phone in the
  // header; target prompts and the defence panel take their place and show the clock themselves
  const showHint = !targetMode && sel.kind !== 'intellect' && sel.kind !== 'plantIgnore' && !(view.pending && view.pending.who === me) && view.phase !== 'gameOver';
  const clockBar = showHint && idle && clock ? <ClockBar clock={clock} mine={clock.pid === me} /> : null;
  const hint = showHint && !phone ? (
    <div className={`me-hint tone-${st.tone}`} role="status" aria-live="polite">
      <span className="me-hint-text">{st.text}</span>
      {clockBar && <span className="me-hint-clock">{clockBar}</span>}
    </div>
  ) : null;
  // the zooms cover the header: online they carry the clock themselves (an empty row between clocks, so they do not jump)
  const zoomClock = status?.code ? clockBar : undefined;
  const pickLabel = sel.kind === 'attack' || sel.kind === 'piracy' || sel.kind === 'plantAttack' ? 'под прицелом' : 'выбрать';
  const kicks = source.kick && status?.kickable.length ? { pids: status.kickable, kick: source.kick } : null;
  const ui = deskRows ? uiScale(vp.w) : 1;
  // a predator choosing its target: its location opens by itself
  const hunter = sel.kind === 'attack' || sel.kind === 'intellect' ? sel.predator : sel.kind === 'piracy' ? sel.pirate : sel.kind === 'plantPick' ? sel.animal : sel.kind === 'specPlant' ? sel.target : null;
  const hunt = (hunter !== null && view.animals[hunter]?.loc) || (sel.kind === 'plantAttack' && plantOf(view, sel.plant)?.loc) || null;
  // the hand comes when it is what I play from, and leaves when the table is to be picked from
  const handAuto = view.phase === 'development' && !!mine && !mine.passed;
  const handOpen = !rowBoard || (sel.kind !== 'trait' && !targetMode && (handPref ?? handAuto));
  handShown.current = deskRows && handOpen;
  // a phone on its side shows one location: what I must decide comes into sight, the tabs tell where else to look
  const focus = !land ? null : view.pending?.who === me ? decisionLoc(view) : feedingMine ? (view.feeding.loc ?? null) : null;
  const marks: Partial<Record<Loc, number>> = {};
  if (land) {
    const mark = (loc?: Loc) => {
      if (loc) marks[loc] = (marks[loc] ?? 0) + 1;
    };
    for (const id of targets.keys()) mark(view.animals[id]?.loc);
    for (const id of plantTargets.keys()) mark(plantOf(view, id)?.loc);
    if (feedingMine && !targetMode) for (const id of mine?.animals ?? []) if (actionsOf(id, legal, view).length) mark(view.animals[id]?.loc);
  }
  const myAnimal = (a: Animal, pairs: AnimalPairs, zi: number, stackRows: number, size: 'md' | 'lg' = 'lg') => {
    const id = a.id;
    const acts = feedingMine ? actionsOf(id, legal, view).length > 0 : false;
    return (
      <AnimalCard
        key={id}
        a={a}
        view={view}
        label={labels[id] ?? ''}
        size={size}
        mine
        target={targetOf(a)}
        pickLabel={pickLabel}
        pairs={pairs}
        zi={zi}
        stackRows={stackRows}
        selected={sel.kind === 'animal' && sel.id === id}
        actionable={acts && !targetMode && !(sel.kind === 'animal' && sel.id === id)}
        onClick={(e) => {
          // (on the large table a click with nothing to do opens my row)
          if (!deskRows || feedingMine || targetMode) e.stopPropagation();
          onAnimal(a);
        }}
      />
    );
  };

  return (
    <KickContext.Provider value={kicks}>
    <div
      className={`table bp-${vp.bp} ${short ? 'short' : ''} ${cc ? 'cc' : ''} ${targetMode ? 'target-mode' : ''} ${rowBoard ? 'loc-board' : ''} ${land ? 'land' : ''} ${land && handOpen ? 'hand-out' : ''}`}
      style={{ ['--dock-h' as string]: `${dockH}px`, ['--hand-w' as string]: `${Math.round(handW * ui)}px`, ['--ui' as string]: ui }}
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
          clock={clockBar}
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
        center={<CenterBar view={view} me={me} banks={!deskRows} />}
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
        <main ref={boardRef} className="board" data-stage onClick={() => (sel.kind === 'animal' || sel.kind === 'plant') && cancel()}>
          {rowBoard ? (
            <ContinentsBoard
              view={view}
              me={me}
              actor={actor}
              vw={vp.w}
              vh={vp.h}
              itemOf={itemOf}
              targetOf={targetOf}
              onAnimal={onAnimal}
              pickLabel={pickLabel}
              ghost={ghost ? { side: ghost, loc: ghostLoc } : null}
              hunt={hunt}
              picking={targetMode}
              plantUi={plantUi}
              myCard={(a, pairs, zi, stackRows) => myAnimal(a, pairs, zi, stackRows, 'md')}
              remnant={(r, stackRows) => <RemnantCard key={`r${r.id}`} r={r} view={view} label={labels[r.id] ?? ''} size="sm" stackRows={stackRows} />}
              prompt={land ? null : decision}
              hint={hint}
              action={mainAction}
              land={land}
              focus={focus}
              marks={marks}
              bar={<CenterBar view={view} me={me} banks={false} />}
            />
          ) : (
          <div
            ref={innerRef}
            className={`board-in ${isPlants(view) ? 'with-plants' : ''}`}
            // zoomed, the board keeps its planned width (a table scaled further is centred): the layout never depends
            // on the measured zoom
            style={zoom < 1 ? { zoom, width: layoutW, marginInline: 'auto' } : undefined}
          >
          {isPlants(view) && !phone && <PlantBand view={view} ui={plantUi} />}
          {phone ? (
            <div className="chips">
              {opps.map((pid) => (
                <OppChip key={pid} view={view} pid={pid} me={me} actor={actor} item={itemOf(pid)} targetOf={targetOf} onAnimal={onAnimal} onOpen={() => setOppSheet(pid)} />
              ))}
            </div>
          ) : (
            <div className={`top-row n${seatRows[0].length}`}>{seatRows[0].map(seat)}</div>
          )}
          {/* 5+ players: the other rows of opponents in the middle of the table */}
          {seatRows.slice(1).map((pids, i) => (
            <div key={i} className={`mid-row n${pids.length} ${i ? 'second' : ''}`}>
              {pids.map(seat)}
            </div>
          ))}
          {phone ? (
            <div className="center-cell">
              <Center view={view} phase={phase} me={me} compact action={mainAction} />
              {isPlants(view) && <PlantBand view={view} ui={plantUi} strip />}
              {decision}
            </div>
          ) : (
            // prompts and the defence panel open at the top of my zone, between the opponents above and my animals
            // below, so they never cover what is to be picked
            <div className="me-prompt">{decision}</div>
          )}
          {mine && (
          <section className={`my-zone st-${myStatus.key} ${myPlateTop ? 'plate-top' : ''}`} data-seat={me} style={{ ['--pc' as string]: colorOf(view, me), ['--aw' as string]: `${awMe}px`, ['--art-r' as string]: myCard.r }}>
            {phone ? (
              myPlate
            ) : (
              // what to do now stands above my plate: it never lands on my animals' trait stacks
              <div className="my-side">
                {hint}
                {myPlate}
                <div className="my-act">{mainAction}</div>
              </div>
            )}
            <PlayerRows
              view={view}
              pid={me}
              className="my-animals"
              ghost={ghost ? { side: ghost, loc: ghostLoc } : null}
              empty={<div className="my-empty">{view.phase === 'development' ? 'У тебя пока нет животных — сыграй карту из руки «животным»' : 'Животных нет'}</div>}
              emptyLoc={<span className="loc-empty">{view.phase === 'development' ? 'пусто' : 'никого'}</span>}
              remnant={(r) => <RemnantCard key={`r${r.id}`} r={r} view={view} label={labels[r.id] ?? ''} size="lg" stackRows={myStackRows} />}
              card={(a, pairs, zi) => myAnimal(a, pairs, zi, myStackRows)}
            />
          </section>
          )}
          </div>
          )}
        </main>
        <div className="tavern-rim" />
      </div>
      {/* a phone on its side: prompts take the place of the header, decisions a column beside the rows */}
      {land && <div className="land-prompt">{decision}</div>}
      {handOpen && (
      <div className="hand-dock">
        {mine ? (
          <Hand view={view} me={me} legal={myTurn && view.phase === 'development' ? legal : []} selected={selectedCard} cardW={cardW} touch={touch || phone} row={phone && !land} />
        ) : (
          <div className="hand-spectator">Ты смотришь партию со стороны</div>
        )}
      </div>
      )}
      {rowBoard && mine && (
        // folded, the tab is where cards fly to and from
        <button type="button" className={`hand-tab ${handOpen ? 'open' : ''}`} data-seat-hand={handOpen ? undefined : me} data-tip={handOpen ? 'Свернуть руку' : 'Показать руку'} onClick={() => setHandPref(!handOpen)}>
          <i aria-hidden>{handOpen ? '›' : '‹'}</i>
          <b>{mine.handCount}</b>
          <span>Рука</span>
        </button>
      )}
      {!legal.some((i) => i.t === "defend") && <AttackArrow view={view} />}
      <FxLayer />
      {/* the animal that is acting (its actions lie on it, or it is choosing a target) opens no loupe over the table */}
      {!phone && (
        <AnimalLoupe
          view={view}
          me={me}
          except={sel.kind === 'animal' ? sel.id : sel.kind === 'attack' || sel.kind === 'intellect' ? sel.predator : sel.kind === 'piracy' ? sel.pirate : sel.kind === 'trait' ? sel.first : sel.kind === 'plantPick' ? sel.animal : undefined}
        />
      )}
      {!phone && isPlants(view) && <PlantLoupe view={view} />}
      <AnimatePresence>{phone && oppSheet && <OppSheet key="os" view={view} pid={oppSheet} me={me} actor={actor} item={itemOf(oppSheet)} onClose={() => setOppSheet(null)} />}</AnimatePresence>
      <AnimatePresence>
        {phone && zoomAnimal !== null && view.animals[zoomAnimal] && (
          <AnimalZoom
            key="az"
            view={view}
            me={me}
            clock={zoomClock}
            ids={view.players.find((p) => p.id === view.animals[zoomAnimal]!.owner)?.animals ?? [zoomAnimal]}
            start={zoomAnimal}
            actionsOf={(id) => (feedingMine && view.animals[id]?.owner === me ? actionsOf(id, legal, view) : null)}
            onClose={() => setZoomAnimal(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{phone && plantSheet !== null && <PlantSheet key="ps" view={view} id={plantSheet} legal={feedingMine ? legal : []} onClose={() => setPlantSheet(null)} />}</AnimatePresence>
      <AnimatePresence>{journalOpen && <Journal key="j" onClose={() => useSel.setState({ journal: false })} />}</AnimatePresence>
      <AnimatePresence>{book && <TraitBook key="b" sets={view.sets ?? ['base']} onClose={() => setBook(false)} />}</AnimatePresence>
      <AnimatePresence>{sel.kind === 'card' && <CardPreview key="pv" cid={sel.cid} view={view} legal={myTurn && view.phase === 'development' ? legal : []} gallery={mine?.hand ?? undefined} clock={zoomClock} />}</AnimatePresence>
      {sel.kind === 'animal' && myTurn && !phone && <ActionPopover id={sel.id} actions={myActions} />}
      {sel.kind === 'plant' && myTurn && !phone && <PlantPopover id={sel.id} legal={legal} />}
      {error && <div className="toast">{error}</div>}
      {status && status.conn !== 'online' && <div className="conn-lost">Нет связи — переподключаемся…</div>}
      <NoticeToast notice={status?.notice ?? null} />
      {view.result && idle && !resultHidden && <GameOver view={view} onClose={() => setResultHidden(true)} onRestart={onRestart} onExit={onExit} />}
      <Tip />
    </div>
    </KickContext.Provider>
  );
}
