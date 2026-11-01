// Everything that flies, floats and flashes over the table. Positions are resolved when an effect mounts.
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LizardBack, TraitPic } from '../art/print';
import { DieFace, Shelter, Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import { PlantSideCard, TraitCard } from '../table/Cards';
import { AnimalCard } from '../table/AnimalCard';
import { plantArt } from '../table/plants';
import { useDirector, type Fx } from './director';
import { CenterPanel } from './Panels';
import { rectOf, resolve, screenCenter, type Pt, type Target } from './dom';
import './director.css';

type FxOf<K extends Fx['kind']> = Extract<Fx, { kind: K }>;

/** Resolve targets once, right after the effect mounted (the table under it is already rendered). */
function usePoints(...ts: Target[]): Pt[] | null {
  const [pts, setPts] = useState<Pt[] | null>(null);
  useLayoutEffect(() => {
    setPts(ts.map((t) => resolve(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return pts;
}

function Flight({ f }: { f: FxOf<'fly'> }) {
  const pts = usePoints(f.from, f.to);
  if (!pts) return null;
  const [a, b] = pts;
  const d = f.ms / 1000;
  const size = f.size ?? 40;
  const lift = f.arc ?? Math.min(90, Math.hypot(b.x - a.x, b.y - a.y) * 0.25);
  let body: ReactNode;
  if (f.body === 'token') body = f.color === 'green' ? <Shelter size={size} /> : <Token color={f.color ?? 'red'} size={size} />;
  else if (f.body === 'plant' && f.plant)
    body = (
      <div className="fly-plant" style={{ width: size }}>
        <img src={plantArt(f.plant)} alt="" draggable={false} />
      </div>
    );
  else if (f.body === 'trait' && f.trait)
    body = (
      <div className="fly-trait" style={{ width: size }}>
        <TraitPic trait={f.trait} />
      </div>
    );
  else
    body = (
      <div className="fly-back" style={{ width: size, height: size * 1.4 }}>
        <LizardBack />
      </div>
    );
  const s1 = f.endScale ?? 1;
  return (
    <motion.div
      className={`fx-fly fx-fly-${f.body}`}
      style={{ left: 0, top: 0 }}
      initial={{ x: a.x, y: a.y, opacity: 0, scale: 0.8, rotate: f.body === 'back' ? -8 : 0 }}
      animate={{
        x: [a.x, (a.x + b.x) / 2, b.x],
        y: [a.y, (a.y + b.y) / 2 - lift, b.y],
        opacity: [0, 1, 1],
        scale: [0.8, Math.max(1, s1) * 1.08, s1],
        rotate: f.body === 'back' ? [-8, 6, 0] : 0,
      }}
      transition={{ duration: d, ease: 'easeInOut', times: [0, 0.5, 1] }}
    >
      <div className="fx-center">{body}</div>
    </motion.div>
  );
}

const TONE_CLASS: Record<FxOf<'floater'>['tone'], string> = { info: 'info', good: 'good', bad: 'bad', hunt: 'hunt', food: 'food', trait: 'trait' };

function Floater({ f, index }: { f: FxOf<'floater'>; index: number }) {
  const [p] = useState<Pt>(() => {
    if (typeof f.at !== 'string') return f.at;
    const r = rectOf(f.at);
    return r ? { x: r.left + r.width / 2, y: r.top + Math.min(24, r.height / 3) } : screenCenter();
  });
  const d = f.ms / 1000;
  return (
    <motion.div
      className={`fx-floater ${TONE_CLASS[f.tone]}`}
      style={{ left: Math.max(70, Math.min(innerWidth - 70, p.x)), top: Math.max(30, p.y - index * 30) }}
      initial={{ opacity: 0, y: 8, scale: 0.7, x: '-50%' }}
      animate={{ opacity: [0, 1, 1, 0], y: [8, -10, -18, -30], scale: [0.7, 1.08, 1, 1], x: '-50%' }}
      transition={{ duration: d, times: [0, 0.2, 0.75, 1] }}
    >
      {f.trait && <TraitIcon trait={f.trait} size={18} />}
      {f.text}
    </motion.div>
  );
}

function Banner({ f }: { f: FxOf<'banner'> }) {
  const c = screenCenter();
  return (
    <motion.div
      className={`fx-banner ${f.tone}`}
      style={{ left: '50%', top: Math.max(90, Math.min(innerHeight * 0.45, c.y)) }}
      initial={{ opacity: 0, scale: 0.7, x: '-50%', y: '-50%' }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.7, 1, 1, 1.08], x: '-50%', y: '-50%' }}
      transition={{ duration: f.ms / 1000, times: [0, 0.15, 0.8, 1] }}
    >
      <span className="fx-banner-text">{f.text}</span>
      {f.sub && <small>{f.sub}</small>}
    </motion.div>
  );
}

function DiceFx({ f }: { f: FxOf<'dice'> }) {
  const pts = usePoints(f.at);
  if (!pts) return null;
  const p = pts[0];
  const size = f.big ? (innerWidth < 760 ? 40 : 54) : 34;
  const d = f.ms / 1000;
  return (
    <motion.div
      className={`fx-dice ${f.big ? 'big' : ''} ${f.result ?? ''}`}
      style={{ left: Math.max(90, Math.min(innerWidth - 90, p.x)), top: Math.max(60, p.y) }}
      initial={{ opacity: 0, scale: 0.6, x: '-50%', y: '-50%' }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 1, 1, 0.9], x: '-50%', y: '-50%' }}
      transition={{ duration: d, times: [0, 0.12, 0.85, 1] }}
    >
      <div className="fx-dice-label">{f.label}</div>
      <div className="fx-dice-row">
        {f.values.map((v, i) => (
          <motion.div
            key={i}
            initial={{ rotate: -540, x: -50, y: -30, scale: 0.3 }}
            animate={{ rotate: 0, x: 0, y: 0, scale: 1 }}
            transition={{ duration: Math.min(0.7, d * 0.4), delay: i * 0.08, ease: 'easeOut' }}
          >
            <DieFace value={v} size={size} tone={f.result === 'bad' ? 'red' : 'light'} />
          </motion.div>
        ))}
        {f.total !== undefined && (
          <motion.span className="fx-dice-total" initial={{ opacity: 0, scale: 2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(0.75, d * 0.45) }}>
            = {f.total}
          </motion.span>
        )}
      </div>
    </motion.div>
  );
}

const ARROW_COLOR = { attack: '#ff4a3a', mimicry: '#b48cff', steal: '#ffb347' } as const;

function Arrow({ f }: { f: FxOf<'arrow'> }) {
  const pts = usePoints(f.from, f.to);
  if (!pts) return null;
  const [a, b] = pts;
  return <ArrowPath a={a} b={b} color={ARROW_COLOR[f.tone]} ms={f.ms} />;
}

/** A curved arrow from a to b (stops short of the target centre). */
export function ArrowPath({ a, b, color, ms, still = false }: { a: Pt; b: Pt; color: string; ms?: number; still?: boolean }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = b.x - ux * 26;
  const by = b.y - uy * 26;
  const nx = -uy;
  const ny = ux;
  const bend = Math.min(80, len * 0.22);
  const cx = (a.x + bx) / 2 + nx * bend;
  const cy = (a.y + by) / 2 + ny * bend;
  const d = `M${a.x},${a.y} Q${cx},${cy} ${bx},${by}`;
  // arrow head along the end tangent
  const tx = bx - cx;
  const ty = by - cy;
  const tl = Math.hypot(tx, ty) || 1;
  const hx = tx / tl;
  const hy = ty / tl;
  const head = `M${bx + hx * 14},${by + hy * 14} L${bx - hy * 9},${by + hx * 9} L${bx + hy * 9},${by - hx * 9} Z`;
  const dur = (ms ?? 800) / 1000;
  return (
    <svg className="fx-svg">
      <motion.path
        d={d}
        stroke={color}
        strokeWidth={6}
        fill="none"
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        initial={still ? false : { pathLength: 0, opacity: 0.9 }}
        animate={still ? { opacity: [0.55, 1, 0.55] } : { pathLength: 1, opacity: [0.9, 1, 1, 0] }}
        transition={still ? { duration: 1.4, repeat: Infinity } : { duration: dur, times: [0, 0.3, 0.8, 1] }}
      />
      <motion.path
        d={head}
        fill={color}
        initial={still ? false : { opacity: 0 }}
        animate={still ? { opacity: 1 } : { opacity: [0, 1, 1, 0] }}
        transition={still ? undefined : { duration: dur, times: [0, 0.3, 0.8, 1] }}
      />
    </svg>
  );
}

function Showcase({ f }: { f: FxOf<'showcase'> }) {
  const pts = usePoints(f.to);
  if (!pts) return null;
  const to = pts[0];
  const c = screenCenter();
  const mid = { x: Math.max(130, Math.min(innerWidth - 130, c.x)), y: Math.max(170, Math.min(innerHeight - 170, c.y)) };
  const d = f.ms / 1000;
  return (
    <motion.div
      className="fx-showcase"
      style={{ left: 0, top: 0 }}
      initial={{ x: f.from.x, y: f.from.y, scale: 0.25, opacity: 0, rotate: -6 }}
      animate={{
        x: [f.from.x, mid.x, mid.x, to.x],
        y: [f.from.y, mid.y, mid.y, to.y],
        scale: [0.25, 1, 1, 0.18],
        opacity: [0, 1, 1, 0.6],
        rotate: [-6, 0, 0, 4],
      }}
      transition={{ duration: d, times: [0, 0.18, 0.7, 1], ease: 'easeInOut' }}
    >
      <div className="fx-center">
        {f.side ? <PlantSideCard side={f.side} caption={`${f.by}: на растение`} /> : <TraitCard trait={f.trait!} caption={`${f.by}: ${f.pair ? 'парное свойство' : 'свойство'}`} />}
      </div>
    </motion.div>
  );
}

function Poof({ f }: { f: FxOf<'poof'> }) {
  const pts = usePoints(f.at);
  if (!pts) return null;
  const p = pts[0];
  const d = f.ms / 1000;
  return (
    <div className="fx-poof" style={{ left: p.x, top: p.y }}>
      <motion.div className="fx-poof-ring" initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: d }} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const ang = (i / 6) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="fx-poof-bit"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(ang) * 34, y: Math.sin(ang) * 34, opacity: 0, scale: 0.4 }}
            transition={{ duration: d, ease: 'easeOut' }}
          />
        );
      })}
    </div>
  );
}

/** Ink cloud: dark violet puffs swell over the animal and drift apart. */
function InkCloud({ f }: { f: FxOf<'ink'> }) {
  const pts = usePoints(f.at);
  if (!pts) return null;
  const p = pts[0];
  const d = f.ms / 1000;
  const puffs = [
    [0, 0, 46],
    [-30, -12, 34],
    [28, -16, 36],
    [-22, 20, 30],
    [26, 18, 32],
    [0, -30, 28],
  ];
  return (
    <div className="fx-ink" style={{ left: p.x, top: p.y }}>
      {puffs.map(([x, y, r], i) => (
        <motion.span
          key={i}
          className="fx-ink-puff"
          style={{ width: r * 2, height: r * 2, marginLeft: -r, marginTop: -r }}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
          animate={{ x: [0, x, x * 1.8], y: [0, y, y * 1.8 - 14], scale: [0.2, 1.15, 1.5], opacity: [0, 0.95, 0] }}
          transition={{ duration: d, delay: i * 0.04, times: [0, 0.35, 1], ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

function Vanish({ f }: { f: FxOf<'vanish'> }) {
  return (
    <motion.div
      className="fx-fly fx-fly-token"
      style={{ left: f.at.x, top: f.at.y }}
      initial={{ y: 0, opacity: 1, scale: 1 }}
      animate={{ y: -34, opacity: [1, 1, 0], scale: [1, 1.15, 0.6] }}
      transition={{ duration: f.ms / 1000, ease: 'easeOut', times: [0, 0.35, 1] }}
    >
      <div className="fx-center">
        {f.color === 'green' ? <Shelter size={18} /> : <Token color={f.color} size={15} />}
      </div>
    </motion.div>
  );
}

function Bite({ f }: { f: FxOf<'bite'> }) {
  const p = typeof f.at === 'string' ? resolve(f.at) : f.at;
  const d = f.ms / 1000;
  return (
    <div className="fx-bite" style={{ left: p.x, top: p.y }}>
      <motion.svg viewBox="0 0 80 40" className="jaw top" initial={{ y: -40, opacity: 0 }} animate={{ y: [-40, -4, -10], opacity: [0, 1, 0] }} transition={{ duration: d, times: [0, 0.45, 1] }}>
        <path d="M2 4h76L70 14l-6 18-6-18-6 14-6-14-6 14-6-14-6 14-6-14-6 18-6-18z" fill="#fff" stroke="#600" strokeWidth="2" />
      </motion.svg>
      <motion.svg viewBox="0 0 80 40" className="jaw bottom" initial={{ y: 40, opacity: 0 }} animate={{ y: [40, 4, 10], opacity: [0, 1, 0] }} transition={{ duration: d, times: [0, 0.45, 1] }}>
        <path d="M2 36h76L70 26l-6-18-6 18-6-14-6 14-6-14-6 14-6-14-6 14-6-18-6 18z" fill="#fff" stroke="#600" strokeWidth="2" />
      </motion.svg>
    </div>
  );
}

function Pulse({ f }: { f: FxOf<'pulse'> }) {
  const pts = usePoints(f.from, f.to);
  if (!pts) return null;
  const [a, b] = pts;
  return (
    <motion.div
      className="fx-pulse"
      style={{ left: 0, top: 0, background: f.color, boxShadow: `0 0 14px 6px ${f.color}` }}
      initial={{ x: a.x, y: a.y, opacity: 0, scale: 0.6 }}
      animate={{ x: b.x, y: b.y, opacity: [0, 1, 1, 0], scale: [0.6, 1.2, 1, 0.6] }}
      transition={{ duration: f.ms / 1000, ease: 'easeInOut' }}
    />
  );
}

/** An animal copy (with its trait headers) sliding from where it lay to its new place, bottom centre to bottom centre. */
function Slide({ f }: { f: FxOf<'slide'> }) {
  const [to, setTo] = useState<Pt | null>(null);
  useLayoutEffect(() => {
    const r = typeof f.to === 'string' ? rectOf(f.to) : null;
    setTo(r ? { x: r.left + r.width / 2, y: r.bottom } : typeof f.to === 'string' ? resolve(f.to) : f.to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!to) return null;
  const a = f.from;
  const lift = Math.min(70, Math.hypot(to.x - a.x, to.y - a.y) * 0.18);
  return (
    <motion.div
      className="fx-slide"
      style={{ left: 0, top: 0 }}
      initial={{ x: a.x, y: a.y, scale: 1, opacity: 1 }}
      animate={{ x: [a.x, (a.x + to.x) / 2, to.x], y: [a.y, (a.y + to.y) / 2 - lift, to.y], scale: [1, 1.06, 1], opacity: [1, 1, 1] }}
      transition={{ duration: f.ms / 1000, ease: 'easeInOut', times: [0, 0.5, 1] }}
    >
      <div className="fx-slide-in" style={{ ['--aw' as string]: `${f.w}px`, ['--art-r' as string]: f.r }}>
        <AnimalCard a={f.animal} view={f.view} label={f.label} size={f.size} mine={f.mine} still />
      </div>
    </motion.div>
  );
}

export function FxLayer() {
  const fx = useDirector((s) => s.fx);
  const floaters = fx.filter((f) => f.kind === 'floater');
  return (
    <div className="fx-layer" aria-hidden>
      {fx.map((f) => {
        switch (f.kind) {
          case 'fly':
            return <Flight key={f.id} f={f} />;
          case 'floater':
            return <Floater key={f.id} f={f} index={floaters.filter((x) => x.at === f.at && x.id < f.id).length} />;
          case 'dice':
            return <DiceFx key={f.id} f={f} />;
          case 'arrow':
            return <Arrow key={f.id} f={f} />;
          case 'showcase':
            return <Showcase key={f.id} f={f} />;
          case 'poof':
            return <Poof key={f.id} f={f} />;
          case 'ink':
            return <InkCloud key={f.id} f={f} />;
          case 'bite':
            return <Bite key={f.id} f={f} />;
          case 'vanish':
            return <Vanish key={f.id} f={f} />;
          case 'pulse':
            return <Pulse key={f.id} f={f} />;
          case 'slide':
            return <Slide key={f.id} f={f} />;
          case 'banner':
          case 'panel':
            return null;
        }
      })}
      <AnimatePresence>
        {fx
          .filter((f): f is FxOf<'banner'> => f.kind === 'banner')
          .slice(-1)
          .map((f) => (
            <Banner key={f.id} f={f} />
          ))}
      </AnimatePresence>
      <AnimatePresence>
        {fx
          .filter((f): f is FxOf<'panel'> => f.kind === 'panel')
          .slice(-1)
          .map((f) => (
            <CenterPanel key={f.id} f={f} />
          ))}
      </AnimatePresence>
    </div>
  );
}
