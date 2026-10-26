// Bots choose among engine.legalActions(); they never touch the state directly.
import {
  TRAITS,
  apply,
  filledFat,
  canReceiveFood,
  cardTraits,
  has,
  isFed,
  legalActions,
  need,
  type Animal,
  type GameState,
  type Intent,
  type Pid,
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

const PROTECTION = ['camouflage', 'big', 'swimming', 'burrowing', 'running', 'tailLoss', 'mimicry', 'poisonous', 'flight', 'shell', 'inkCloud'] as const;
const protectedScore = (a: Animal) => PROTECTION.filter((t) => has(a, t)).length;

function expectedFood(s: GameState): number {
  const n = s.players.length;
  const table: Record<number, number> = { 2: 5.5, 3: 7, 4: 9, 5: 12.5, 6: 14.5, 7: 16, 8: 18 };
  return (table[n] ?? 8) / n;
}

function scoreDevelopment(s: GameState, pid: Pid, a: Intent): number {
  const me = s.players.find((p) => p.id === pid)!;
  const mine = me.animals.map((id) => s.animals[id]);
  const myNeed = mine.reduce((x, an) => x + need(an), 0);
  const share = expectedFood(s) + 1;
  if (a.t === 'pass') return me.hand.length <= 1 ? 2.5 : 1;
  if (a.t === 'playAnimal') {
    if (s.lastTurn) return 0.5;
    if (mine.length < 2) return 6;
    return myNeed + 1 <= share + 1 ? 4 : 1.5;
  }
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
  return v;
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
      if (isFed(pred) && s.feeding.food > 0) return 0.5;
      let v = preyScore(s, pid, t, a.ignore);
      if (s.feeding.food === 0) v += 2;
      return v;
    }
    case 'specialize':
      // food out of nowhere: as good as the bank, and the bank stays for the others… and for us
      return 3.3 + hunger(s, s.animals[a.animal]);
    case 'metamorphose': {
      const an = s.animals[a.animal];
      const t = an.traits.find((x) => x.cid === a.card);
      const loss = !t ? 1 : t.trait === 'fatTissue' && t.fat ? 1.5 : (PROTECTION as readonly string[]).includes(t.trait) ? 1.2 : 0.5;
      return (s.feeding.food === 0 ? 3.5 : 1) + hunger(s, an) * 0.5 - loss;
    }
    case 'takeShell': {
      const an = s.animals[a.animal];
      return protectedScore(an) === 0 ? 2.8 : 1.5;
    }
    case 'takeFood':
      return 3 + hunger(s, s.animals[a.animal]);
    case 'useFat': {
      const an = s.animals[a.animal];
      return s.feeding.food === 0 || !canReceiveFood(s, an) ? 3 + a.count : 0.2;
    }
    case 'piracy':
      return 3.5;
    case 'graze': {
      const mine = s.players.find((p) => p.id === pid)!.animals.map((id) => s.animals[id]);
      const left = mine.reduce((x, an) => x + Math.max(0, need(an) - an.food), 0);
      return s.feeding.food > left ? 2.5 : -1;
    }
    case 'hibernate':
      return s.feeding.food === 0 ? 3 : 0.2;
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
      if (isFed(a)) pv += 6 + a.traits.length + a.traits.reduce((x, t) => x + TRAITS[t.trait].food, 0);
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
