import { useMemo, useState } from 'react';
import {
  CARD_DEFS,
  TRAITS,
  isFed,
  legalActions,
  need,
  viewFor,
  type Animal,
  type Cid,
  type Intent,
  type PlayerView,
  type TraitId,
} from '@evo/engine';
import type { BotKind } from '@evo/bots';
import { ME, useGame, type Selection } from './store';
import { animalLabels, describe } from './text';

export function App() {
  const game = useGame((s) => s.game);
  return game ? <Table /> : <Start />;
}

function Start() {
  const start = useGame((s) => s.start);
  const [bots, setBots] = useState(2);
  const [kind, setKind] = useState<BotKind>('heuristic');
  return (
    <div className="start">
      <h1>Эволюция</h1>
      <p className="sub">Комбинируйте свойства, кормите животных и переживите соперников.</p>
      <label>
        Соперников-ботов:
        <div className="seg">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button key={n} className={n === bots ? 'on' : ''} onClick={() => setBots(n)}>
              {n}
            </button>
          ))}
        </div>
      </label>
      <label>
        Боты:
        <div className="seg">
          <button className={kind === 'heuristic' ? 'on' : ''} onClick={() => setKind('heuristic')}>
            думающие
          </button>
          <button className={kind === 'random' ? 'on' : ''} onClick={() => setKind('random')}>
            случайные
          </button>
        </div>
      </label>
      <button className="big" onClick={() => start(bots, kind)}>
        Начать партию
      </button>
      <p className="hint">Пока только базовый набор: 84 карты, 19 свойств.</p>
    </div>
  );
}

const PHASE: Record<string, string> = { development: 'Развитие', feeding: 'Питание', gameOver: 'Конец игры' };

function Table() {
  const g = useGame((s) => s.game)!;
  const { sel, select, act, quit, error } = useGame();
  const v = useMemo(() => viewFor(g, ME), [g]);
  const legal = useMemo(() => legalActions(g, ME), [g]);
  const labels = useMemo(() => animalLabels(v), [v]);
  const meIdx = v.players.findIndex((p) => p.id === ME);
  const order = [...v.players.slice(meIdx + 1), ...v.players.slice(0, meIdx)];
  const me = v.players[meIdx];
  const actorId = v.pending ? v.pending.who : v.players[v.current].id;
  const myTurn = legal.length > 0;

  // which animals are clickable targets for the current selection
  const targets = useMemo(() => targetsFor(sel, legal), [sel, legal]);

  const onAnimal = (a: Animal) => {
    const t = targets.get(a.id);
    if (t) return t.length === 1 ? act(t[0]) : select({ ...(sel as Extract<Selection, { kind: 'trait' }>), first: a.id });
    if (v.phase === 'feeding' && a.owner === ME && myTurn && !v.pending) select({ kind: 'animal', id: a.id });
  };

  return (
    <div className="table">
      <header>
        <b>Ход {v.turn}</b>
        <span className="phase">{PHASE[v.phase]}</span>
        {v.lastTurn && v.phase !== 'gameOver' && <span className="last">последний ход</span>}
        <span>Колода: {v.deckCount}</span>
        {v.phase === 'feeding' && (
          <span className="bank">
            Кормовая база: <Tokens n={v.feeding.food} color="red" /> {v.feeding.food === 0 && 'пусто'}
            <small> (кубики {v.feeding.dice.join('+')})</small>
          </span>
        )}
        <span className="turn">{v.phase !== 'gameOver' && (actorId === ME ? 'Ваш ход' : `Ходит ${v.players.find((p) => p.id === actorId)?.name}`)}</span>
        <button onClick={quit}>Выйти</button>
      </header>

      <main>
        <section className="board">
          {order.map((p) => (
            <PlayerRow key={p.id} v={v} pid={p.id} labels={labels} targets={targets} onAnimal={onAnimal} active={actorId === p.id} />
          ))}
          <PlayerRow v={v} pid={ME} labels={labels} targets={targets} onAnimal={onAnimal} active={actorId === ME} selected={sel.kind === 'animal' ? sel.id : undefined} />
          <ActionBar v={v} legal={legal} labels={labels} />
          {error && <div className="error">{error}</div>}
          <div className="hand">
            {me.hand!.map((cid) => (
              <HandCard key={cid} cid={cid} v={v} legal={legal} />
            ))}
            {me.hand!.length === 0 && <span className="muted">В руке пусто</span>}
          </div>
        </section>
        <Log v={v} labels={labels} />
      </main>
      {v.pending && v.pending.who === ME && <Defense v={v} legal={legal} labels={labels} />}
      {v.result && <GameOver v={v} />}
    </div>
  );
}

function targetsFor(sel: Selection, legal: Intent[]): Map<Cid, Intent[]> {
  const m = new Map<Cid, Intent[]>();
  const add = (id: Cid, i: Intent) => m.set(id, [...(m.get(id) ?? []), i]);
  for (const i of legal) {
    if (sel.kind === 'trait' && i.t === 'playTrait' && i.cid === sel.cid && i.side === sel.side) {
      if (i.target2 === undefined) add(i.target, i);
      else if (sel.first === undefined) add(i.target, i);
      else if (i.target === sel.first) add(i.target2, i);
    }
    if (sel.kind === 'attack' && i.t === 'attack' && i.predator === sel.predator) add(i.target, i);
    if (sel.kind === 'piracy' && i.t === 'piracy' && i.pirate === sel.pirate) add(i.target, i);
  }
  // a pair trait needs a second click: collapse to a single «choose first» marker
  if (sel.kind === 'trait' && sel.first === undefined) for (const [k, v] of m) if (v[0].t === 'playTrait' && v[0].target2 !== undefined) m.set(k, [v[0], v[0]]);
  return m;
}

function PlayerRow(props: {
  v: PlayerView;
  pid: string;
  labels: Map<Cid, string>;
  targets: Map<Cid, Intent[]>;
  onAnimal: (a: Animal) => void;
  active: boolean;
  selected?: Cid;
}) {
  const { v, pid } = props;
  const p = v.players.find((x) => x.id === pid)!;
  const first = v.players[v.first].id === pid;
  return (
    <div className={`row ${pid === ME ? 'mine' : ''} ${props.active ? 'active' : ''}`}>
      <div className="who">
        <b>{p.name}</b>
        {first && <span title="первый игрок">①</span>}
        {p.passed && v.phase === 'development' && <span className="muted">пас</span>}
        <small>
          рука {p.handCount} · снос {p.discardCount}
        </small>
      </div>
      <div className="animals">
        {p.animals.map((id) => (
          <AnimalCard key={id} v={v} a={v.animals[id]} label={props.labels.get(id) ?? ''} target={props.targets.has(id)} selected={props.selected === id} onClick={() => props.onAnimal(v.animals[id])} labels={props.labels} />
        ))}
        {p.animals.length === 0 && <span className="muted">нет животных</span>}
      </div>
    </div>
  );
}

function AnimalCard(props: { v: PlayerView; a: Animal; label: string; target: boolean; selected: boolean; onClick: () => void; labels: Map<Cid, string> }) {
  const { v, a } = props;
  const n = need(a);
  const fed = isFed(a);
  const links = v.links.filter((l) => l.a === a.id || l.b === a.id);
  return (
    <div className={`animal ${props.target ? 'target' : ''} ${props.selected ? 'selected' : ''} ${fed ? 'fed' : ''}`} onClick={props.onClick}>
      <div className="atop">
        <span className="lizard">🦎</span>
        <span className="alabel">{props.label}</span>
      </div>
      <div className="food" title={`еда ${a.food} из ${n}`}>
        {Array.from({ length: Math.max(n, a.food) }, (_, i) => (
          <i key={i} className={i < a.food ? 'full' : ''} />
        ))}
        {a.hibernating && <span title="спячка">💤</span>}
        {a.poisoned && <span title="отравлен">☠</span>}
      </div>
      <div className="traits">
        {a.traits.map((t) => (
          <span key={t.cid} className={`chip t-${t.trait}`} title={TRAITS[t.trait].text}>
            {TRAITS[t.trait].food > 0 && <b>+{TRAITS[t.trait].food} </b>}
            {TRAITS[t.trait].name}
            {t.trait === 'fatTissue' && <i className={`fat ${t.fat ? 'full' : ''}`} />}
          </span>
        ))}
        {links.map((l) => (
          <span key={l.id} className={`chip pair t-${l.trait}`} title={TRAITS[l.trait].text}>
            ⇄ {TRAITS[l.trait].name}
            {l.trait === 'symbiosis' && (l.a === a.id ? ' (симбионт)' : ' (под защитой)')}
            <small> с {props.labels.get(l.a === a.id ? l.b : l.a)}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

function TraitSide({ t }: { t: TraitId }) {
  const d = TRAITS[t];
  return (
    <div className={`side t-${t}`}>
      <b>
        {d.food > 0 && <em>+{d.food} </em>}
        {d.name}
      </b>
      <small>{d.text}</small>
    </div>
  );
}

function HandCard({ cid, v, legal }: { cid: Cid; v: PlayerView; legal: Intent[] }) {
  const { sel, select } = useGame();
  const def = CARD_DEFS[v.cards[cid]];
  const playable = legal.some((i) => (i.t === 'playAnimal' || i.t === 'playTrait') && i.cid === cid);
  const on = (sel.kind === 'card' || sel.kind === 'trait') && sel.cid === cid;
  return (
    <div className={`card ${playable ? 'playable' : ''} ${on ? 'on' : ''}`} onClick={() => playable && select({ kind: 'card', cid })}>
      <TraitSide t={def.traits[0]} />
      {def.traits[1] && <TraitSide t={def.traits[1]} />}
    </div>
  );
}

function ActionBar({ v, legal, labels }: { v: PlayerView; legal: Intent[]; labels: Map<Cid, string> }) {
  const { sel, select, act } = useGame();
  if (!legal.length || v.pending) return <div className="actions muted">{v.phase === 'gameOver' ? '' : 'Ждём соперников…'}</div>;
  const cancel = <button onClick={() => select({ kind: 'none' })}>Отмена</button>;

  if (v.phase === 'development') {
    const pass = legal.find((i) => i.t === 'pass')!;
    if (sel.kind === 'card') {
      const def = CARD_DEFS[v.cards[sel.cid]];
      const asAnimal = legal.find((i) => i.t === 'playAnimal' && i.cid === sel.cid);
      return (
        <div className="actions">
          {asAnimal && <button onClick={() => act(asAnimal)}>🦎 Сыграть животным</button>}
          {def.traits.map((t, side) =>
            legal.some((i) => i.t === 'playTrait' && i.cid === sel.cid && i.side === side) ? (
              <button key={t} onClick={() => select({ kind: 'trait', cid: sel.cid, side: side as 0 | 1 })}>
                Свойство «{TRAITS[t].name}»
              </button>
            ) : (
              <button key={t} disabled title="некуда сыграть">
                «{TRAITS[t].name}»
              </button>
            ),
          )}
          {cancel}
        </div>
      );
    }
    if (sel.kind === 'trait') {
      const t = CARD_DEFS[v.cards[sel.cid]].traits[sel.side]!;
      const pair = TRAITS[t].pair;
      const hint = pair
        ? sel.first === undefined
          ? t === 'symbiosis'
            ? 'Выберите симбионта (того, кто защищает)'
            : 'Выберите первое животное пары'
          : `Выберите второе животное (первое: ${labels.get(sel.first)})`
        : TRAITS[t].hostile
          ? 'Выберите чужое животное'
          : 'Выберите своё животное';
      return (
        <div className="actions">
          <span>«{TRAITS[t].name}»: {hint}</span>
          {cancel}
        </div>
      );
    }
    return (
      <div className="actions">
        <span>Сыграйте карту из руки — животным или свойством.</span>
        <button onClick={() => act(pass)}>Пас</button>
      </div>
    );
  }

  // feeding
  const end = legal.find((i) => i.t === 'endTurn');
  if (sel.kind === 'attack' || sel.kind === 'piracy')
    return (
      <div className="actions">
        <span>{sel.kind === 'attack' ? 'Кого атакуем?' : 'У кого крадём?'}</span>
        {cancel}
      </div>
    );
  const forAnimal = sel.kind === 'animal' ? legal.filter((i) => 'animal' in i ? i.animal === sel.id : 'predator' in i ? i.predator === sel.id : 'pirate' in i ? i.pirate === sel.id : false) : [];
  return (
    <div className="actions">
      {sel.kind !== 'animal' && <span>Выберите своё животное, чтобы покормить или поохотиться.</span>}
      {sel.kind === 'animal' && <span>{labels.get(sel.id)}:</span>}
      {forAnimal.some((i) => i.t === 'takeFood') && <button onClick={() => act(forAnimal.find((i) => i.t === 'takeFood')!)}>🍖 Взять еду</button>}
      {forAnimal.some((i) => i.t === 'attack') && sel.kind === 'animal' && <button onClick={() => select({ kind: 'attack', predator: sel.id })}>🦷 Атаковать…</button>}
      {forAnimal
        .filter((i) => i.t === 'useFat')
        .map((i) => (
          <button key={i.t + (i as { count: number }).count} onClick={() => act(i)}>
            🟡 Жир → еда ×{(i as { count: number }).count}
          </button>
        ))}
      {forAnimal.some((i) => i.t === 'piracy') && sel.kind === 'animal' && <button onClick={() => select({ kind: 'piracy', pirate: sel.id })}>🏴‍☠️ Пиратство…</button>}
      {forAnimal.some((i) => i.t === 'graze') && <button onClick={() => act(forAnimal.find((i) => i.t === 'graze')!)}>🦶 Топотун</button>}
      {forAnimal.some((i) => i.t === 'hibernate') && <button onClick={() => act(forAnimal.find((i) => i.t === 'hibernate')!)}>💤 Спячка</button>}
      {sel.kind === 'animal' && forAnimal.length === 0 && <span className="muted">этому животному сейчас нечего делать</span>}
      {end ? <button className="end" onClick={() => act(end)}>Завершить ход</button> : <span className="muted">(нужно взять еду)</span>}
    </div>
  );
}

function Defense({ v, legal, labels }: { v: PlayerView; legal: Intent[]; labels: Map<Cid, string> }) {
  const act = useGame((s) => s.act);
  const atk = v.pending!.attack;
  const traitName = (cid: Cid) => {
    const a = v.animals[atk.target];
    const t = a.traits.find((x) => x.cid === cid)?.trait ?? v.links.find((l) => l.cid === cid)?.trait;
    return t ? TRAITS[t].name : '?';
  };
  return (
    <div className="modal">
      <div className="box">
        <h3>
          {labels.get(atk.predator)} нападает на {labels.get(atk.target)}!
        </h3>
        <div className="col">
          {legal.map((i, k) => {
            if (i.t !== 'defend') return null;
            const text =
              i.choice === 'running'
                ? '🏃 Убегать (бросок 4–6)'
                : i.choice === 'mimicry'
                  ? `🎭 Мимикрия → ${labels.get(i.redirect)}`
                  : i.choice === 'tailLoss'
                    ? `🦎 Отбросить «${traitName(i.card)}»`
                    : '😵 Смириться';
            return (
              <button key={k} onClick={() => act(i)}>
                {text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GameOver({ v }: { v: PlayerView }) {
  const { start, quit, bots } = useGame();
  const r = v.result!;
  const name = (pid: string) => v.players.find((p) => p.id === pid)!.name;
  return (
    <div className="modal">
      <div className="box">
        <h2>{r.winners.includes(ME) ? 'Ваш вид победил! 🏆' : `Победа: ${r.winners.map(name).join(', ')}`}</h2>
        <table>
          <thead>
            <tr>
              <th>Игрок</th>
              <th>Животные ×2</th>
              <th>Свойства</th>
              <th>Бонус</th>
              <th>Итого</th>
              <th>Снос</th>
            </tr>
          </thead>
          <tbody>
            {[...r.scores].sort((a, b) => b.total - a.total || b.discard - a.discard).map((x) => (
              <tr key={x.pid} className={r.winners.includes(x.pid) ? 'win' : ''}>
                <td>{name(x.pid)}</td>
                <td>
                  {x.animals} <small>({x.animals * 2})</small>
                </td>
                <td>{x.traits}</td>
                <td>{x.bonus}</td>
                <td>
                  <b>{x.total}</b>
                </td>
                <td>{x.discard}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row-buttons">
          <button className="big" onClick={() => start(bots.length, bots[0] ?? 'heuristic')}>
            Ещё партию
          </button>
          <button onClick={quit}>В меню</button>
        </div>
      </div>
    </div>
  );
}

function Log({ v, labels }: { v: PlayerView; labels: Map<Cid, string> }) {
  const lines = useMemo(() => v.log.map((e) => describe(e, v, labels)).filter(Boolean).slice(-80).reverse(), [v, labels]);
  return (
    <aside className="log">
      <h4>Летопись</h4>
      {lines.map((l, i) => (
        <div key={i} className={l!.startsWith('—') ? 'turnline' : ''}>
          {l}
        </div>
      ))}
    </aside>
  );
}

function Tokens({ n, color }: { n: number; color: 'red' | 'blue' }) {
  return (
    <span className="tokens">
      {Array.from({ length: Math.min(n, 30) }, (_, i) => (
        <i key={i} className={color} />
      ))}
    </span>
  );
}
