// The bodies of the «ТВОЙ ВЫБОР» panel: the defence (with the «Время летать» reactions — the shell, the ink cloud,
// turning up an Anglerfish), the Ambush window and the Intellect choice. Every trait choice is a button in the
// trait's colour with its picture; the ignore choices show the traits of the animal they are about.
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { LOC_NAMES, PLANT_TRAITS, TRAITS, pendingAttack, type Cid, type Intent, type PlantBar, type PlantIgnore, type PlayerView, type TraitId } from '@evo/engine';
import { director } from '../director/director';
import { TraitPic } from '../art/print';
import { AnimalCard } from './AnimalCard';
import { LOC_IN, LOC_TO } from './Banks';
import { CardFace, TraitButton } from './Cards';
import { PlantCard } from './PlantCard';
import { plantOf } from './plants';
import { Avatar, whoName } from './players';
import { cancel } from './select';

export const act = (i: Intent) => {
  cancel();
  director.send(i);
};

/** Which trait to ignore (Intellect, the Anglerfish strike); `null` among the options — a plain button `none`. */
function IgnorePick(p: { options: (TraitId | null)[]; none: string; onPick(ig: TraitId | null): void }) {
  return (
    <>
      {p.options.map((ig) =>
        ig ? (
          <TraitButton key={ig} trait={ig} onClick={() => p.onPick(ig)} data-tip={TRAITS[ig].text}>
            Игнорировать «{TRAITS[ig].name}»
          </TraitButton>
        ) : (
          <button key="none" className="btn secondary" onClick={() => p.onPick(null)}>
            {p.none}
          </button>
        ),
      )}
    </>
  );
}

const traitless = (view: PlayerView, id: Cid) => {
  const a = view.animals[id];
  return !!a && a.traits.length === 0 && !view.links.some((l) => l.a === id || l.b === id);
};

type DefendIntent = Extract<Intent, { t: 'defend' }>;
type Props = { view: PlayerView; legal: Intent[]; me: string; label: (c: Cid) => string; clock: ReactNode };

const ORDER: DefendIntent['choice'][] = ['angler', 'anglerPlant', 'running', 'mimicry', 'shell', 'ink', 'tailLoss', 'accept'];

/** How long «защититься нечем» waits before it answers itself. */
export const AUTO_MS = 2500;

/** The head of a decision: who attacks whom (two small cards), the kicker, the title and the question. */
function Head(p: { view: PlayerView; me: string; from?: Cid; to?: Cid; avatar?: string; kicker: string; title: string; prompt: string; label: (c: Cid) => string }) {
  const a = p.from !== undefined ? p.view.animals[p.from] : undefined;
  const b = p.to !== undefined ? p.view.animals[p.to] : undefined;
  // a carnivorous plant is the attacker: `from` is minus its id
  const plant = p.from !== undefined && p.from < 0 ? plantOf(p.view, -p.from) : undefined;
  return (
    <div className="dp-head">
      <div className="dp-identity">
        {p.avatar && <Avatar v={p.view} pid={p.avatar} size={44} me={p.me} />}
        <div className="dp-duel">
          {a && <AnimalCard a={a} view={p.view} label={p.label(a.id)} size="sm" mine={a.owner === p.me} still />}
          {plant && <PlantCard plant={plant} view={p.view} still />}
          <span className="dp-duel-arrow">➜</span>
          {b && <AnimalCard a={b} view={p.view} label={p.label(b.id)} size="sm" mine={b.owner === p.me} still />}
        </div>
      </div>
      <div className="dp-text">
        <div className="dp-turn-label">{p.kicker}</div>
        <h2 className="dp-action">{p.title}</h2>
        <div className="dp-prompt">{p.prompt}</div>
      </div>
    </div>
  );
}

export function Defence(props: Props) {
  const { view, legal, label } = props;
  const atk = pendingAttack(view)!;
  const pred = view.animals[atk.predator];
  const target = view.animals[atk.target];
  // the Anglerfish chosen to turn up, whose strike still needs a trait to ignore
  const [angler, setAngler] = useState<Cid | null>(null);
  const traitOf = (cid: Cid) => target?.traits.find((x) => x.cid === cid)?.trait ?? view.links.find((l) => l.cid === cid)?.trait;
  const defs = legal.filter((i): i is DefendIntent => i.t === 'defend');
  const tails = defs.filter((i): i is Extract<DefendIntent, { choice: 'tailLoss' }> => i.choice === 'tailLoss');
  const anglerIntents = defs.filter((i): i is Extract<DefendIntent, { choice: 'angler' }> => i.choice === 'angler');
  // a plant attacks: the Anglerfish reaches for its token, ignoring a bar of the plant
  const reachIntents = defs.filter((i): i is Extract<DefendIntent, { choice: 'anglerPlant' }> => i.choice === 'anglerPlant');
  const anglers = [...new Set([...anglerIntents, ...reachIntents].map((i) => i.angler))];
  const accept = defs.find((i) => i.choice === 'accept');
  const mimic = defs.some((i) => i.choice === 'mimicry');
  // «Время летать»: an attack on an animal without traits always waits for its owner (so nobody can tell where the
  // Anglerfish are) — with nothing to do, a compact notice that answers itself after a moment
  const bluff = (view.sets ?? []).includes('fly') && traitless(view, atk.target);
  const byPlant = atk.plant !== undefined;
  const auto = bluff && !!accept && defs.length === 1;
  useEffect(() => {
    if (!auto || !accept) return;
    const t = setTimeout(() => act(accept), AUTO_MS);
    return () => clearTimeout(t);
  }, [auto, accept]);
  const reveal = (id: Cid) => {
    const opts = [...anglerIntents, ...reachIntents].filter((i) => i.angler === id);
    if (opts.length === 1) act(opts[0]);
    else setAngler(id);
  };
  const anglerName = (id: Cid) => (id === atk.target ? 'Вскрыть Удильщика!' : anglers.length > 1 ? `Вскрыть Удильщика (${label(id)})` : 'Вскрыть Удильщика');
  const head = (title: string, prompt: string) => (
    <Head view={view} me={props.me} from={atk.predator} to={atk.target} avatar={pred?.owner} kicker="Твой выбор" title={title} prompt={prompt} label={label} />
  );
  const anglerButtons = anglers.map((id) => (
    <TraitButton key={`a${id}`} trait="anglerfish" onClick={() => reveal(id)} data-tip={TRAITS.anglerfish.text}>
      {anglerName(id)}
    </TraitButton>
  ));

  // the Anglerfish turns up: which trait of the predator its strike ignores
  if (angler !== null) {
    const opts = anglerIntents.filter((i) => i.angler === angler);
    return (
      <>
        {head('Удильщик!', `Удильщик бросается на ${label(atk.predator)}. Какое свойство хищника он не заметит?`)}
        {props.clock && <div className="dp-countdown">{props.clock}</div>}
        <div className="dp-buttons">
          <IgnorePick options={opts.map((i) => i.ignore ?? null)} none="Ничего не игнорировать" onPick={(ig) => act(opts.find((i) => (i.ignore ?? null) === ig)!)} />
          <button className="btn secondary small" onClick={() => setAngler(null)}>
            Назад
          </button>
        </div>
      </>
    );
  }

  // an animal without traits: the same compact notice whether or not there is an Anglerfish (only its button differs)
  if (bluff && defs.every((i) => i.choice === 'accept' || i.choice === 'angler' || i.choice === 'anglerPlant')) {
    const self = anglers.includes(atk.target) && !accept;
    return (
      <>
        {head(
          self ? 'На Удильщика напали!' : 'На тебя напали',
          self ? `${label(atk.predator)} атакует твоего Удильщика — пора показаться` : `${label(atk.predator)} атакует ${label(atk.target)} — защититься нечем`,
        )}
        <div className="dp-buttons">
          {anglerButtons}
          {accept && (
            <button className={`btn secondary ${auto ? 'dp-auto' : ''}`} onClick={() => act(accept)}>
              Ясно
              {auto && <i style={{ animationDuration: `${AUTO_MS}ms` }} />}
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {head('На тебя напали!', `${label(atk.predator)} атакует ${label(atk.target)}. Как защищаешься?`)}
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {anglerButtons}
        {/* the escapes first, then the cards to give up, «Смириться» last */}
        {[...defs].sort((x, y) => ORDER.indexOf(x.choice) - ORDER.indexOf(y.choice)).map((i, k) => {
          switch (i.choice) {
            case 'running':
              return (
                <TraitButton key={k} trait="running" onClick={() => act(i)}>
                  Бежать (4–6 — спасся)
                </TraitButton>
              );
            case 'mimicry':
              return (
                <TraitButton key={k} trait="mimicry" onClick={() => act(i)}>
                  Мимикрия → {label(i.redirect)}
                </TraitButton>
              );
            case 'shell':
              return (
                <TraitButton key={k} trait="shell" onClick={() => act(i)} data-tip="Не съедят, но до конца хода оно не получит еду">
                  Спрятаться в раковину
                </TraitButton>
              );
            case 'ink':
              return (
                <TraitButton key={k} trait="inkCloud" onClick={() => act(i)} data-tip="Уйти от хищника (раз за ход)">
                  Чернильное облако
                </TraitButton>
              );
            case 'anglerPlant':
              return null;
            case 'tailLoss': {
              // each choice in the colour and with the picture of the trait it gives up
              const t = traitOf(i.card) ?? 'tailLoss';
              return (
                <Fragment key={k}>
                  {i === tails[0] && <div className="dp-step-title dp-shed-title">Какое свойство отбросить?</div>}
                  <TraitButton trait={t} className="btn dp-shed" onClick={() => act(i)} data-tip={TRAITS[t].text}>
                    <span className="dp-shed-verb">Отбросить </span>«{TRAITS[t].name}»
                  </TraitButton>
                </Fragment>
              );
            }
            case 'accept':
              return (
                <button key={k} className="btn secondary" onClick={() => act(i)}>
                  Смириться
                </button>
              );
            default:
              return null;
          }
        })}
      </div>
      {(mimic || tails.length > 0) && (
        <div className="dp-hint">
          {mimic ? 'Мимикрия: можно ткнуть в подсвеченное животное на столе. ' : ''}
          {tails.length > 0 ? (byPlant ? 'Отбросив свойство, животное выживет, а растение получит 1 красную фишку.' : 'Отбросив свойство, животное выживет, а хищник получит 1 синюю фишку.') : ''}
        </div>
      )}
    </>
  );
}

type AmbushIntent = Extract<Intent, { t: 'ambush' }>;

/** «X берёт еду — напасть Засадой?»: my Ambush predators that may attack it, and a clear «Не нападать». */
export function Ambush(props: Props) {
  const { view, legal, label } = props;
  const [step, setStep] = useState<Cid | null>(null);
  const d = view.pending?.kind === 'ambush' ? view.pending : null;
  if (!d) return null;
  const intents = legal.filter((i): i is AmbushIntent => i.t === 'ambush');
  const decline = intents.find((i) => i.predator === null);
  const preds = [...new Set(intents.filter((i) => i.predator !== null).map((i) => i.predator!))];
  const go = (id: Cid) => {
    const opts = intents.filter((i) => i.predator === id);
    if (opts.length === 1) act(opts[0]);
    else setStep(id);
  };
  const owner = view.animals[d.target]?.owner;
  return (
    <>
      <Head
        view={view}
        me={props.me}
        from={step ?? preds[0]}
        to={d.target}
        avatar={owner}
        kicker="Твой выбор · засада"
        title={step === null ? 'Засада?' : 'Интеллект'}
        prompt={step === null ? `${label(d.target)} берёт еду — напасть Засадой?` : `Что ${label(step)} не заметит у ${label(d.target)}?`}
        label={label}
      />
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {step === null ? (
          <>
            {preds.map((id) => (
              <TraitButton key={id} trait="ambush" onClick={() => go(id)} data-tip={TRAITS.ambush.text}>
                {preds.length > 1 ? `Напасть: ${label(id)}` : 'Напасть из засады'}
              </TraitButton>
            ))}
            {decline && (
              <button className="btn secondary" onClick={() => act(decline)}>
                Не нападать
              </button>
            )}
          </>
        ) : (
          <>
            <IgnorePick
              options={intents.filter((i) => i.predator === step).map((i) => i.ignore ?? null)}
              none="Не тратить Интеллект"
              onPick={(ig) => act(intents.find((i) => i.predator === step && (i.ignore ?? null) === ig)!)}
            />
            <button className="btn secondary small" onClick={() => setStep(null)}>
              Назад
            </button>
          </>
        )}
      </div>
      <div className="dp-hint">Съешь — фишка останется в кормовой базе. Норное и Раковина от засады не спасают.</div>
    </>
  );
}

type FollowIntent = Extract<Intent, { t: 'follow' }>;

/** Continents: an animal migrates out of a location where my Suckerfish lives — follow it, one at a time, or stay. */
export function Follow(props: Props) {
  const { view, legal, label } = props;
  const d = view.pending?.kind === 'follow' ? view.pending : null;
  if (!d) return null;
  const intents = legal.filter((i): i is FollowIntent => i.t === 'follow');
  const stay = intents.find((i) => i.animal === null);
  const go = intents.filter((i): i is FollowIntent & { animal: Cid } => i.animal !== null);
  const owner = view.animals[d.migrant]?.owner;
  return (
    <>
      <Head
        view={view}
        me={props.me}
        from={go[0]?.animal}
        to={d.migrant}
        avatar={owner}
        kicker="Твой выбор · прилипала"
        title="Прилипала"
        prompt={`${label(d.migrant)} уходит: ${LOC_NAMES[d.from]} → ${LOC_NAMES[d.to]}. Последовать за ним ${LOC_TO[d.to]}?`}
        label={label}
      />
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {go.map((i) => (
          <TraitButton key={i.animal} trait="suckerfish" onClick={() => act(i)} data-tip={TRAITS.suckerfish.text}>
            {go.length > 1 ? `Последовать: ${label(i.animal)}` : `Последовать ${LOC_TO[d.to]}`}
          </TraitButton>
        ))}
        {stay && (
          <button className="btn secondary" onClick={() => act(stay)}>
            {go.length > 1 ? 'Больше никто' : 'Остаться'}
          </button>
        )}
      </div>
      <div className="dp-hint">Прилипала переходит вместе с мигрантом. Парные свойства с теми, кто остался, уйдут в снос.</div>
    </>
  );
}

/** Continents: Regeneration at the extinction — which hand card becomes the new animal under the eaten one's traits. */
export function Regenerate(props: Props) {
  const { view, legal, label } = props;
  const d = view.pending?.kind === 'regenerate' ? view.pending : null;
  if (!d) return null;
  const intents = legal.filter((i): i is Extract<Intent, { t: 'regenerate' }> => i.t === 'regenerate');
  const rem = (view.remnants ?? []).find((r) => r.id === d.remnant);
  const w = intents.length > 6 ? 76 : 92;
  return (
    <>
      <div className="dp-head">
        <span className="dp-icon">
          <TraitPic trait="regeneration" className="dp-pic" />
        </span>
        <div className="dp-text">
          <div className="dp-turn-label">Твой выбор · вымирание</div>
          <h2 className="dp-action">Регенерация</h2>
          <div className="dp-prompt">
            Съеденное {label(d.remnant)} отрастает{rem?.loc ? ` ${LOC_IN[rem.loc]}` : ''}: какая карта из руки станет новым животным?
          </div>
        </div>
      </div>
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-cards">
        {intents.map((i) => (
          <button key={i.cid} className="dp-card-pick" style={{ width: w, height: Math.round(w * 1.38) }} onClick={() => act(i)} title="Положить этой картой">
            {view.cards[i.cid] && <CardFace def={view.cards[i.cid]} w={w} compact />}
          </button>
        ))}
      </div>
      <div className="dp-hint">Карта ляжет рубашкой вверх под свойства съеденного: её свойства в игре не участвуют.</div>
    </>
  );
}

/** A carnivorous plant strikes back: I am the player to the right, which defence of the animal does it ignore? */
export function CounterPick(props: Props) {
  const { view, legal, label } = props;
  const d = view.pending?.kind === 'counter' ? view.pending : null;
  if (!d) return null;
  const intents = legal.filter((i): i is Extract<Intent, { t: 'counterIgnore' }> => i.t === 'counterIgnore');
  return (
    <>
      <Head view={view} me={props.me} from={-d.plant} to={d.target} avatar={view.animals[d.target]?.owner} kicker="Твой выбор · ты справа" title="Контратака" prompt={`${label(-d.plant)} бьёт ${label(d.target)}. Какое свойство оно не заметит?`} label={label} />
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        <IgnorePick options={intents.map((i) => i.trait)} none="" onPick={(ig) => act(intents.find((i) => i.trait === ig)!)} />
      </div>
    </>
  );
}

/** Honey plant: several players hold more cards than I do: whose hand I draw a random card from. */
export function HoneyPick(props: Props) {
  const { view, legal } = props;
  const intents = legal.filter((i): i is Extract<Intent, { t: 'honeyFrom' }> => i.t === 'honeyFrom');
  return (
    <>
      <div className="dp-head">
        <span className="dp-icon">
          <img className="trait-pic dp-pic" src="/cards/plants/traits/honey.png" alt="" draggable={false} />
        </span>
        <div className="dp-text">
          <div className="dp-turn-label">Твой выбор · питание</div>
          <h2 className="dp-action">{PLANT_TRAITS.honey.name}</h2>
          <div className="dp-prompt">У кого вытянуть случайную карту?</div>
        </div>
      </div>
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {intents.map((i) => (
          <button key={i.from} className="btn dp-who" onClick={() => act(i)}>
            <Avatar v={view} pid={i.from} size={26} me={props.me} /> {whoName(view, i.from, props.me)} · {view.players.find((p) => p.id === i.from)?.handCount}
          </button>
        ))}
      </div>
    </>
  );
}

/** Plants with the Continents: both continents hold as many plants, the First player says where new ones start. */
export function GrowFirst(props: Props) {
  const intents = props.legal.filter((i): i is Extract<Intent, { t: 'growFirst' }> => i.t === 'growFirst');
  return (
    <>
      <div className="dp-head">
        <div className="dp-text">
          <div className="dp-turn-label">Твой выбор · фаза роста</div>
          <h2 className="dp-action">Новые растения</h2>
          <div className="dp-prompt">На континентах растений поровну. С какого начать?</div>
        </div>
      </div>
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {intents.map((i) => (
          <button key={i.loc} className={`btn loc-btn loc-${i.loc}`} onClick={() => act(i)}>
            {LOC_NAMES[i.loc]}
          </button>
        ))}
      </div>
    </>
  );
}

const BAR_NAME: Record<PlantBar, string> = { noFruit: 'нет яблока', aquatic: PLANT_TRAITS.aquatic.name, tree: PLANT_TRAITS.tree.name, rootVegetable: PLANT_TRAITS.rootVegetable.name };
/** The button of what an animal ignores on a plant. */
const ignoreLabel = (w: PlantIgnore) => (w === 'officinalis' ? `Без действия «${PLANT_TRAITS.officinalis.name}»` : w === 'counter' ? 'Без контратаки' : `Обойти: ${BAR_NAME[w]}`);

/** Intellect or Specialization: the plant is picked; the ways this animal may take its token. */
export function PlantIgnoreStep(props: Props & { animal: Cid; plant: number }) {
  const { view, label } = props;
  const opts = props.legal.filter((i): i is Extract<Intent, { t: 'takePlantFood' }> => i.t === 'takePlantFood' && i.animal === props.animal && i.plant === props.plant);
  const bound = view.animals[props.animal]?.traits.some((t) => t.plant !== undefined);
  const p = plantOf(view, props.plant);
  return (
    <>
      <div className="dp-head">
        <div className="dp-identity">{p && <PlantCard plant={p} view={view} still />}</div>
        <div className="dp-text">
          <div className="dp-turn-label">Твой ход · питание</div>
          <h2 className="dp-action">{bound ? 'Специализация' : 'Интеллект'}</h2>
          <div className="dp-prompt">Как {label(props.animal)} берёт еду?{bound ? '' : ' Раз за ход'}</div>
        </div>
      </div>
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {opts.map((i) =>
          i.ignore ? (
            <TraitButton key={i.ignore} trait={bound ? 'specA' : 'intellect'} onClick={() => act(i)}>
              {ignoreLabel(i.ignore)}
            </TraitButton>
          ) : (
            <button key="plain" className="btn secondary" onClick={() => act(i)}>
              {bound ? 'Как обычно' : 'Не тратить Интеллект'}
            </button>
          ),
        )}
        <button className="btn secondary small" onClick={cancel}>
          Отмена
        </button>
      </div>
    </>
  );
}

/** Intellect: the target is picked; which of its traits the predator ignores (or keep Intellect for later). */
export function IntellectStep(props: Props & { predator: Cid; target: Cid }) {
  const { view, label } = props;
  const opts = props.legal.filter((i): i is Extract<Intent, { t: 'attack' }> => i.t === 'attack' && i.predator === props.predator && i.target === props.target);
  return (
    <>
      <Head
        view={view}
        me={props.me}
        from={props.predator}
        to={props.target}
        kicker="Твой ход · охота"
        title="Интеллект"
        prompt={`Что ${label(props.predator)} не заметит у ${label(props.target)}? Раз за ход`}
        label={label}
      />
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        <IgnorePick options={opts.map((i) => i.ignore ?? null)} none="Не тратить Интеллект" onPick={(ig) => act(opts.find((i) => (i.ignore ?? null) === ig)!)} />
        <button className="btn secondary small" onClick={cancel}>
          Отмена
        </button>
      </div>
    </>
  );
}
