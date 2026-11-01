// Bots choose among engine.legalActions(); they never touch the state directly.
import {
  CARD_DEFS,
  CONTINENTS_FOOD,
  PLANTS,
  TRAITS,
  apply,
  canEatFrom,
  continentsGame,
  filledFat,
  foodAt,
  canReceiveFood,
  cardTraits,
  has,
  isFed,
  legalActions,
  need,
  plantBars,
  plantById,
  plantsAt,
  traitCount,
  type Animal,
  type GameState,
  type Intent,
  type Loc,
  type Pid,
  type Plant,
} from '@evo/engine';

export type BotKind = 'random' | 'heuristic';

export interface Bot {
  kind: BotKind;
  choose(s: GameState, pid: Pid, rand: () => number): Intent;
}

export function actor(s: GameState): Pid | null {
  if (s.phase === 'gameOver') return null;
  return s.pending ? s.pending.who : s.players[s.current].id;
}

const pick = <T>(xs: T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)];

export const randomBot: Bot = {
  kind: 'random',
  choose(s, pid, rand) {
    const acts = legalActions(s, pid);
    // random play passes too eagerly otherwise; prefer doing something
    const busy = acts.filter((a) => a.t !== 'pass' && a.t !== 'endTurn');
    return busy.length && rand() < 0.85 ? pick(busy, rand) : pick(acts, rand);
  },
};

const PROTECTION = ['camouflage', 'big', 'swimming', 'burrowing', 'running', 'tailLoss', 'mimicry', 'poisonous', 'flight', 'shell', 'inkCloud', 'herding', 'cnidocytes'] as const;
const protectedScore = (a: Animal) => PROTECTION.filter((t) => has(a, t)).length;

/** Average food of a location's bank per turn (Continents). */
function locFood(s: GameState, loc: Loc): number {
  const t = CONTINENTS_FOOD[s.players.length];
  return loc === 'ocean' ? t.ocean : t[loc][0] * 3.5 + t[loc][1];
}

/** Food in reach of a location: its bank, and with the Plants what lies on the plants there. */
const foodNear = (s: GameState, loc: Loc | undefined): number => foodAt(s, loc) + plantsAt(s, loc).reduce((x, p) => x + p.food, 0);

function expectedFood(s: GameState): number {
  const n = s.players.length;
  if (s.plants) return s.plants.table.reduce((x, p) => x + PLANTS[p.kind].max, 0) / n;
  if (continentsGame(s)) return (locFood(s, 'laurasia') + locFood(s, 'gondwana') + locFood(s, 'ocean')) / n;
  const table: Record<number, number> = { 2: 5.5, 3: 7, 4: 9, 5: 12.5, 6: 14.5, 7: 16, 8: 18 };
  return (table[n] ?? 8) / n;
}

/** Continents: how roomy a location is — its average food per animal living there (one more counted). */
const roominess = (s: GameState, loc: Loc) => locFood(s, loc) / (1 + Object.values(s.animals).filter((a) => a.loc === loc).length);

function scoreDevelopment(s: GameState, pid: Pid, a: Intent): number {
  const me = s.players.find((p) => p.id === pid)!;
  const mine = me.animals.map((id) => s.animals[id]);
  const myNeed = mine.reduce((x, an) => x + need(an), 0);
  const share = expectedFood(s) + 1;
  if (a.t === 'pass') return me.hand.length <= 1 ? 2.5 : 1;
  if (a.t === 'playAnimal') {
    // Continents: a roomier continent is better
    const room = a.loc ? Math.min(1, roominess(s, a.loc) * 0.15) : 0;
    if (s.lastTurn) return 0.5 + room;
    if (mine.length < 2) return 6 + room;
    return (myNeed + 1 <= share + 1 ? 4 : 1.5) + room;
  }
  if (a.t === 'playPlantTrait') return scorePlantPlay(s, pid, a);
  if (a.t !== 'playTrait') return 0;
  const trait = cardTraits(s, a.cid)[a.side]!;
  const target = s.animals[a.target];
  const extra = TRAITS[trait].food;
  let v = 1.5 + (s.lastTurn ? 1.5 + extra : 0); // traits are points
  if (trait === 'parasite') return 6 + target.traits.length * 0.3;
  // a Trematode burdens two of their animals at once
  if (trait === 'trematode') return 6.5;
  if (trait === 'intellect' || trait === 'ambush') v += has(target, 'carnivorous') ? 1.5 : -1;
  if (trait === 'specA' || trait === 'specB' || trait === 'viviparous') v += 0.6;
  if (trait === 'metamorphose') v += 0.3;
  if (extra > 0 && myNeed + extra > share + 1) v -= 2;
  if ((PROTECTION as readonly string[]).includes(trait)) v += protectedScore(target) === 0 ? 2.5 : 0.5;
  if (trait === 'carnivorous') v += mine.some((x) => has(x, 'carnivorous')) ? 0 : 2;
  if (trait === 'sharpVision') v += has(target, 'carnivorous') ? 1.5 : -1;
  if (trait === 'fatTissue') v += 0.8;
  if (trait === 'cooperation' || trait === 'communication') v += 0.7;
  if (trait === 'scavenger' || trait === 'piracy') v += 0.6;
  // «Континенты»
  if (trait === 'neoplasm') return target.traits.length <= 1 ? 5.5 : 4 - target.traits.length * 0.4;
  if (trait === 'aedificator') v += 1.5;
  if (trait === 'migration' || trait === 'recombination') v += 0.3;
  if (trait === 'regeneration') v += 0.8;
  // Swimming takes the animal to the Ocean: steady food, a point at the end
  if (trait === 'swimming' && continentsGame(s)) v += roominess(s, 'ocean') > 1 ? 1 : -0.5;
  return v;
}

/** How much a plant serves me rather than the others, by who can eat from it now. */
function plantShare(s: GameState, pid: Pid, p: Plant): number {
  const here = Object.values(s.animals).filter((a) => a.loc === p.loc && plantBars(a, p)?.length === 0);
  return here.filter((a) => a.owner === pid).length - here.filter((a) => a.owner !== pid).length / Math.max(1, s.players.length - 1);
}

/** A card on a plant scores nothing by itself: it is worth what it does to the table. */
function scorePlantPlay(s: GameState, pid: Pid, a: Extract<Intent, { t: 'playPlantTrait' }>): number {
  const p = plantById(s, a.plant)!;
  const side = CARD_DEFS[s.cards[a.cid]].plant!;
  const share = plantShare(s, pid, p);
  switch (side) {
    case 'aquatic':
    case 'tree':
    case 'rootVegetable':
      // a bar is good on a plant that feeds the others
      return 2 - share * 0.6;
    case 'proteinRich':
    case 'honey':
      return 2.2 + share * 0.6;
    case 'spiky':
      return 2;
    case 'officinalis':
      return 1.2 - share * 0.4;
    case 'mycorrhiza':
      return p.food + plantById(s, a.plant2!)!.food <= 3 ? 2.2 : 1;
    case 'parasitic':
      return p.food > 2 ? 2 : 1;
  }
}

/** Something on the table can bite this animal: a predator or a Carnivorous plant that has not struck. */
function threatened(s: GameState, pid: Pid, a: Animal): boolean {
  if (plantsAt(s, a.loc).some((p) => p.kind === 'carnivorous' && !p.struck)) return true;
  return Object.values(s.animals).some((x) => x.owner !== pid && x.loc === a.loc && has(x, 'carnivorous'));
}

function hunger(s: GameState, a: Animal): number {
  if (isFed(a)) return a.traits.some((t) => t.trait === 'fatTissue' && !t.fat) ? 0.3 : 0;
  return need(a) - a.food + 1;
}

/** How tempting a victim is for one of our predators (`ignore`: the trait Intellect switches off). */
function preyScore(s: GameState, pid: Pid, target: Animal, ignore?: string): number {
  let v = target.owner === pid ? -3 : 4 + target.traits.length * 0.4;
  if (has(target, 'poisonous') && ignore !== 'poisonous') v -= 5;
  if (has(target, 'running') && ignore !== 'running') v -= 1.5;
  if (has(target, 'tailLoss') && ignore !== 'tailLoss') v -= 1;
  if (has(target, 'inkCloud') && !target.inkUsed && ignore !== 'inkCloud') v -= 1.5;
  if (has(target, 'shell') && ignore !== 'shell') v -= 1.5;
  // gambler: any bare animal may be an Anglerfish (only what everybody sees, no peeking at the card)
  if (s.gambler && target.owner !== pid && traitCount(s, target) === 0) v -= 2;
  return v;
}

function scoreFeeding(s: GameState, pid: Pid, a: Intent): number {
  switch (a.t) {
    case 'ambush': {
      if (a.predator === null) return 1;
      const d = s.pending as Extract<GameState['pending'], { kind: 'ambush' }>;
      // eating out of turn costs nothing but the predator's hunt
      return preyScore(s, pid, s.animals[d.target], a.ignore) + 1;
    }
    case 'defend':
      // a face-down Anglerfish turns the hunt around
      if (a.choice === 'angler') return 6;
      if (a.choice === 'ink') return 5.5;
      if (a.choice === 'shell') return 4.5;
      if (a.choice === 'running') return 5;
      if (a.choice === 'mimicry') {
        const r = s.animals[a.redirect];
        return 4 - r.traits.length * 0.3;
      }
      if (a.choice === 'tailLoss') {
        const atk = (s.pending as Extract<GameState['pending'], { kind: 'defense' }>).attack;
        const victim = s.animals[atk.target];
        const t = victim.traits.find((x) => x.cid === a.card);
        if (!t) return 2.5; // a pair trait
        if (t.trait === 'parasite') return 4.5;
        if (t.trait === 'fatTissue' && !t.fat) return 4;
        return 3 - TRAITS[t.trait].food;
      }
      return 0;
    case 'attack': {
      const pred = s.animals[a.predator];
      const t = s.animals[a.target];
      const food = foodNear(s, pred.loc);
      if (isFed(pred) && food > 0) return 0.5;
      let v = preyScore(s, pid, t, a.ignore);
      if (food === 0) v += 2;
      return v;
    }
    case 'migrate': {
      // worth the whole sub-turn only for a hungry animal whose bank is empty, towards food (or to the Ocean at the end)
      const an = s.animals[a.animal];
      const from = foodAt(s, an.loc);
      const to = foodAt(s, a.to);
      let v = !isFed(an) && from === 0 && to > 0 ? 2.5 + hunger(s, an) : -1;
      if (s.lastTurn && a.to === 'ocean' && isFed(an)) v += 2;
      return v;
    }
    case 'follow': {
      if (a.animal === null) return 1;
      const d = s.pending as Extract<GameState['pending'], { kind: 'follow' }>;
      const an = s.animals[a.animal];
      return !isFed(an) && foodAt(s, d.to) > foodAt(s, d.from) ? 2 : 0;
    }
    case 'recombine':
      // the lookahead sees what the swap does to the food needs; swap only for a reason
      return -0.5;
    case 'specialize':
      // food out of nowhere: as good as the bank, and the bank stays for the others… and for us
      return 3.3 + hunger(s, s.animals[a.animal]);
    case 'metamorphose': {
      const an = s.animals[a.animal];
      const t = an.traits.find((x) => x.cid === a.card);
      const loss = !t ? 1 : t.trait === 'fatTissue' && t.fat ? 1.5 : (PROTECTION as readonly string[]).includes(t.trait) ? 1.2 : 0.5;
      return (foodNear(s, an.loc) === 0 ? 3.5 : 1) + hunger(s, an) * 0.5 - loss;
    }
    case 'takeShell': {
      const an = s.animals[a.animal];
      return protectedScore(an) === 0 ? 2.8 : 1.5;
    }
    case 'takeFood':
      return 3 + hunger(s, s.animals[a.animal]);
    case 'takePlantFood': {
      const an = s.animals[a.animal];
      const p = plantById(s, a.plant)!;
      // the last token of a plant lets it die; Intellect is better kept for a hunt; a strike may be coming
      const last = p.food === 1 && !PLANTS[p.kind].hardy ? 0.5 : 0;
      const risk = p.kind === 'carnivorous' && !p.struck && a.ignore !== 'counter' ? 1.5 : 0;
      return 3 + hunger(s, an) - last - risk - (a.ignore ? 0.3 : 0);
    }
    case 'takeCover': {
      const an = s.animals[a.animal];
      return threatened(s, pid, an) ? 2 + (isFed(an) ? 1 : 0) : 0.4;
    }
    case 'plantAttack':
      return preyScore(s, pid, s.animals[a.target]);
    case 'parasiteFeed':
      return 0.3;
    case 'counterIgnore':
    case 'honeyFrom':
    case 'growFirst':
      return 1;
    case 'useFat': {
      const an = s.animals[a.animal];
      return foodNear(s, an.loc) === 0 || !canReceiveFood(s, an) ? 3 + a.count : 0.2;
    }
    case 'piracy':
      return 3.5;
    case 'graze': {
      const loc = s.animals[a.animal].loc;
      const mine = s.players.find((p) => p.id === pid)!.animals.map((id) => s.animals[id]).filter((an) => an.loc === loc);
      const left = mine.reduce((x, an) => x + Math.max(0, need(an) - an.food), 0);
      return foodNear(s, loc) > left ? 2.5 : -1;
    }
    case 'hibernate': {
      const an = s.animals[a.animal];
      return s.plants ? (plantsAt(s, an.loc).some((p) => canEatFrom(s, an, p)) ? 0.2 : 3) : foodAt(s, an.loc) === 0 ? 3 : 0.2;
    }
    case 'endTurn':
      return 1;
    default:
      return 0;
  }
}

/** How good the table looks for `pid`: fed animals with traits are worth a lot, hungry ones little. */
export function evalState(s: GameState, pid: Pid): number {
  let v = 0;
  for (const p of s.players) {
    let pv = 0;
    for (const id of p.animals) {
      const a = s.animals[id];
      const n = need(a);
      // (an Ocean animal scores one more point at the end)
      if (isFed(a)) pv += 6 + a.traits.length + a.traits.reduce((x, t) => x + TRAITS[t.trait].food, 0) + (a.loc === 'ocean' ? 1 : 0);
      else pv += (3 * a.food) / n;
      pv += filledFat(a) * 0.8;
      if (a.poisoned) pv -= 9;
    }
    v += p.id === pid ? pv : -pv / Math.max(1, s.players.length - 1);
  }
  return v;
}

export const heuristicBot: Bot = {
  kind: 'heuristic',
  choose(s, pid, rand) {
    const acts = legalActions(s, pid);
    if (s.phase === 'development' && !s.pending) {
      let best = acts[0];
      let bestV = -Infinity;
      for (const a of acts) {
        const v = scoreDevelopment(s, pid, a) + rand() * 0.3;
        if (v > bestV) (bestV = v), (best = a);
      }
      return best;
    }
    // feeding and defence: one-step lookahead on the resulting table, the hand-tuned score breaks ties
    let best = acts[0];
    let bestV = -Infinity;
    for (const a of acts) {
      const next = apply(s, a);
      const v = evalState(next, pid) + 0.25 * scoreFeeding(s, pid, a) + rand() * 0.05;
      if (v > bestV) (bestV = v), (best = a);
    }
    return best;
  },
};

export const BOTS: Record<BotKind, Bot> = { random: randomBot, heuristic: heuristicBot };
