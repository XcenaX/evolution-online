// What each event looks like on the table. Times are ms at speed ×1 and fit `eventBeatMs` (protocol).
import { LOC_NAMES, PLANTS, TRAITS, isFed, type Cid, type GameEvent, type PlayerView, type TraitId } from '@evo/engine';
import { LOC_TO } from '../table/Banks';
import { plantIgnoreName } from '../text';
import { plantOf, plantSideName } from '../table/plants';
import { TRAIT_COLOR } from '../art/traits';
import type { Beat } from './director';
import { at, centerOf, elOf, pin, rectOf, screenCenter, type Pt } from './dom';

const ownerOf = (v: PlayerView, cid: Cid): string | null => v.animals[cid]?.owner ?? null;

/** The seat anchor of a player: my own area or an opponent's seat. */
const seatOf = (pid: string) => at.seat(pid);

/** Point above an element (for tokens appearing out of thin air). */
function above(sel: string, dy = 46): Pt {
  const r = rectOf(sel);
  if (!r) return screenCenter();
  return { x: r.left + r.width / 2, y: r.top - dy };
}

/** Direction from one animal to another, as a short lunge vector (`reach`: up to this many px, `share` of the way). */
function lungeVec(from: Cid, to: Cid, reach = 60, share = 0.35): { dx: number; dy: number } {
  const a = centerOf(at.animal(from));
  const b = centerOf(at.animal(to));
  if (!a || !b) return { dx: 0, dy: -20 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const k = Math.min(reach, len * share) / len;
  return { dx: dx * k, dy: dy * k };
}

/** The card of a trait an animal carries (its own trait, else a pair card beside it), as of `v`. */
function traitCard(v: PlayerView, animal: Cid, trait: TraitId): Cid | undefined {
  return v.animals[animal]?.traits.find((t) => t.trait === trait)?.cid ?? v.links.find((l) => l.trait === trait && (l.a === animal || l.b === animal))?.cid;
}

const phaseTitle = { development: 'Фаза развития', feeding: 'Фаза питания', extinction: 'Вымирание', growth: 'Фаза роста' } as const;
const phaseSub = {
  development: 'Выкладываем животных и свойства',
  feeding: 'Кормимся и охотимся',
  extinction: 'Голодные не доживут до утра',
  growth: 'Растения разрастаются, появляются новые',
} as const;

/** Where an animal that has just left the table (eaten) lay: its blue tokens still fly from there. */
const ghosts = new Map<Cid, Pt>();

/** The point a token given by an animal starts from: its food row, or where it lay before it was eaten. */
function sourceOf(cid: Cid): Pt | null {
  return centerOf(at.food(cid)) ?? centerOf(at.animal(cid)) ?? ghosts.get(cid) ?? null;
}

/** Red/blue tokens lying on an animal right now (screen points), for the end-of-turn clean-up. */
function tokensOn(cid: Cid): { p: Pt; color: 'red' | 'blue' | 'green' }[] {
  const el = elOf(at.animal(cid));
  if (!el) return [];
  const out: { p: Pt; color: 'red' | 'blue' | 'green' }[] = [];
  el.querySelectorAll('.a-cover').forEach((t) => {
    const r = t.getBoundingClientRect();
    if (r.width > 0) out.push({ p: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, color: 'green' });
  });
  el.querySelectorAll('.a-food .token:not(.empty)').forEach((t) => {
    const r = t.getBoundingClientRect();
    if (r.width > 0) out.push({ p: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, color: t.classList.contains('blue') ? 'blue' : 'red' });
  });
  return out;
}

/** The first frame after the extinction takes the food and the shelters off the animals: they float away, not blink out. */
function tokensLeave(b: Beat, at0: number) {
  const { prev, next } = b;
  const leaving = Object.values(next.animals).filter((a) => (prev.animals[a.id]?.food ?? 0) > a.food || (prev.animals[a.id]?.cover && !a.cover));
  let k = 0;
  for (const a of leaving) for (const t of tokensOn(a.id)) b.fx({ kind: 'vanish', at: t.p, color: t.color, ms: 650 }, at0 + Math.min(300, k++ * 20));
}

/** Where a red token for this animal comes from: its location's bank (Continents), else the food bank. */
function bankOf(v: PlayerView, cid: Cid): string[] {
  const loc = v.animals[cid]?.loc;
  return loc ? [at.bankTokenAt(loc), at.bankAt(loc), at.bank] : [at.bankToken, at.bank];
}

/** Labels of a few animals as of now (a panel keeps them even after the animals leave the table). */
function labelsOf(b: Beat, ids: Cid[]): Record<Cid, string> {
  const out: Record<Cid, string> = {};
  for (const id of ids) out[id] = b.label(id);
  return out;
}

export function choreograph(e: GameEvent, b: Beat): void {
  const { prev, next, me } = b;
  switch (e.e) {
    case 'turnStart': {
      ghosts.clear();
      b.fx({ kind: 'panel', panel: { view: next, me, t: 'turn', turn: e.turn, last: e.last, first: e.first }, ms: 2300 });
      return;
    }
    case 'phase': {
      if (e.phase === 'food') return;
      const long = e.phase === 'extinction';
      if (!long) b.fx({ kind: 'banner', text: phaseTitle[e.phase], sub: phaseSub[e.phase], tone: 'phase', phase: e.phase, ms: 950 });
      else {
        // who dies and why, as a panel in the middle of the table
        const dead = Object.values(next.animals)
          .filter((a) => !isFed(a) || a.poisoned)
          .map((a) => ({ animal: a, reason: (a.poisoned ? 'poison' : 'hunger') as 'hunger' | 'poison' }));
        b.fx({ kind: 'panel', panel: { view: next, me, t: 'extinction', dead, labels: labelsOf(b, dead.map((d) => d.animal.id)) }, ms: 2500 });
      }
      if (long) {
        // who is about to die and why, before they go one by one
        for (const a of Object.values(next.animals)) {
          const hungry = !isFed(a);
          if (!hungry && !a.poisoned) continue;
          b.mark(`a${a.id}`, 'hungry', 150, 1300);
          b.fx({ kind: 'floater', at: at.animal(a.id), text: hungry ? 'Голодает' : 'Отравлено', tone: 'bad', trait: hungry ? undefined : 'poisonous', ms: 1150 }, 250);
        }
        if (next.feeding.food > 0) b.fx({ kind: 'floater', at: at.bank, text: 'Остатки корма пропадают', tone: 'info', ms: 1200 }, 300);
      }
      return;
    }
    case 'animalPlayed': {
      // (Continents: a player left with nothing gets two animals straight from the deck)
      const from = e.via === 'newStart' ? pin(at.deck) : e.by === me ? pin(at.hand(e.animal), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      b.hide(`a${e.animal}`);
      b.fx({ kind: 'fly', body: 'back', from, to: at.animal(e.animal), ms: 620, size: e.by === me ? 90 : 56, endScale: 1, arc: 60 });
      b.reveal(`a${e.animal}`, 600, 'arrive');
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: e.loc ? `Новое животное: ${LOC_NAMES[e.loc]}` : 'Новое животное', tone: 'good', ms: 800 }, 600);
      return;
    }
    case 'traitPlayed': {
      const from = e.by === me ? pin(at.hand(e.cid), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      if (e.by === me) b.hide(`h${e.cid}`);
      const pair = !!TRAITS[e.trait].pair;
      // (Specialization with the Plants names its plant)
      const bound = next.animals[e.animal]?.traits.find((t) => t.cid === e.cid)?.plant;
      if (bound !== undefined) b.fx({ kind: 'pulse', from: at.plant(bound), to: at.animal(e.animal), color: TRAIT_COLOR[e.trait], ms: 500 }, 900);
      b.fx({ kind: 'showcase', trait: e.trait, from, to: at.animal(e.animal), by: e.by === me ? 'Ты' : b.who(e.by), pair, ms: 1000 });
      b.switchAt(960);
      b.mark(`a${e.animal}`, 'gain', 960, 400);
      if (e.animal2 !== undefined) {
        b.mark(`a${e.animal2}`, 'gain', 960, 400);
        b.fx({ kind: 'pulse', from: at.animal(e.animal), to: at.animal(e.animal2), color: TRAIT_COLOR[e.trait], ms: 400 }, 700);
      }
      return;
    }
    case 'passed': {
      b.fx({ kind: 'floater', at: seatOf(e.by), text: 'Пас', tone: 'info', ms: 900 });
      return;
    }
    case 'foodRolled': {
      // Continents: the three banks, each with its own roll (the Plants: the Ocean's bank only, nothing to roll)
      b.fx({ kind: 'panel', panel: { view: next, me, t: 'food', dice: e.dice, food: e.food, banks: e.banks, diceAt: e.diceAt }, ms: e.banks && e.dice.length ? 3100 : e.banks ? 1500 : 2500 });
      b.switchAt(e.dice.length ? 1300 : 300);
      return;
    }
    case 'food': {
      // the view switches at once (the bank loses its token as it takes off); the token on the animal waits for it
      const target = e.fat ? at.fatEmpty(e.animal) : at.food(e.animal);
      const key = e.fat ? `y${e.animal}` : `f${e.animal}`;
      const blueKey = !e.fat && e.color === 'blue' ? `fb${e.animal}` : null;
      b.hide(key);
      if (blueKey) b.hide(blueKey);
      const land = (ms: number) => {
        b.reveal(key, ms);
        if (blueKey) b.reveal(blueKey, ms);
      };
      if (e.via === 'piracy') {
        // the token has just flown over from the victim in the `stolen` beat: it only lands now
        land(120);
        b.mark(`a${e.animal}`, e.fat ? 'fat' : 'eat', 100, 300);
        if (e.fat) b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'В запас!', tone: 'food', trait: 'fatTissue', ms: 600 }, 100);
        return;
      }
      // red tokens always come from the food bank; a blue one from the animal that gave it (partner, prey)
      const src = e.color === 'blue' && e.from !== undefined ? sourceOf(e.from) : null;
      const color = e.fat ? 'yellow' : e.color;
      if (e.plant !== undefined) {
        // from a plant: its last token goes (a blue one of Protein rich comes out of the plant all the same)
        b.fx({ kind: 'fly', body: 'token', color, from: e.color === 'red' ? pin(at.plantToken(e.plant), at.plantFood(e.plant), at.plant(e.plant)) : pin(at.plantFood(e.plant), at.plant(e.plant)), to: target, ms: 480, size: 22, arc: 50 });
        land(470);
      }
      // (Specialization gives a red token that does not come from the bank)
      else if (e.color === 'red' && e.via !== 'specA' && e.via !== 'specB') {
        const [tok, ...rest] = bankOf(prev.animals[e.animal] ? prev : next, e.animal);
        b.fx({ kind: 'fly', body: 'token', color, from: pin(tok, ...rest), to: target, ms: 480, size: 22, arc: 50 });
        land(470);
      } else if (src) {
        b.fx({ kind: 'fly', body: 'token', color, from: src, to: target, ms: 480, size: 22, arc: 60 });
        land(470);
      } else {
        b.fx({ kind: 'fly', body: 'token', color, from: above(at.food(e.animal)), to: target, ms: 420, size: 22, arc: 0 });
        land(410);
      }
      b.mark(`a${e.animal}`, e.fat ? 'fat' : 'eat', 380, 300);
      if (e.fat) b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'В запас!', tone: 'food', trait: 'fatTissue', ms: 700 }, 300);
      if (e.via) {
        b.fx({ kind: 'floater', at: at.animal(e.animal), text: TRAITS[e.via].name, tone: 'trait', trait: e.via, ms: 750 });
        // the link fires from the partner that was fed
        if ((e.via === 'communication' || e.via === 'cooperation') && e.from !== undefined && next.animals[e.from])
          b.fx({ kind: 'pulse', from: at.animal(e.from), to: at.animal(e.animal), color: TRAIT_COLOR[e.via], ms: 380 });
      }
      return;
    }
    case 'fatUsed': {
      b.mark(`a${e.animal}`, 'fatflip', 0, 700);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Жир → еда ×${e.count}`, tone: 'food', trait: 'fatTissue', ms: 850 });
      b.switchAt(500);
      return;
    }
    case 'grazed': {
      b.mark(`a${e.animal}`, 'stomp', 0, 500);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Топ-топ!', tone: 'trait', trait: 'grazing', ms: 800 });
      const [tok, ...rest] = e.plant !== undefined ? [at.plantToken(e.plant), at.plant(e.plant)] : bankOf(prev, e.animal);
      b.fx({ kind: 'poof', at: pin(tok, ...rest), ms: 650 }, 200);
      b.switchAt(420);
      return;
    }
    case 'hibernated': {
      b.mark(`a${e.animal}`, 'sleep-in', 0, 900);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Спячка… хр-р', tone: 'trait', trait: 'hibernation', ms: 900 });
      b.switchAt(250);
      return;
    }
    case 'stolen': {
      b.fx({ kind: 'arrow', from: at.animal(e.pirate), to: at.animal(e.from), tone: 'steal', ms: 900 });
      b.fx({ kind: 'fly', body: 'token', color: e.color, from: pin(at.food(e.from), at.animal(e.from)), to: at.food(e.pirate), ms: 650, size: 22, arc: 70 }, 250);
      b.fx({ kind: 'floater', at: at.animal(e.pirate), text: 'Пиратство!', tone: 'hunt', trait: 'piracy', ms: 900 });
      b.mark(`a${e.from}`, 'shake', 200, 450);
      b.switchAt(260);
      return;
    }
    case 'attack': {
      const v = lungeVec(e.predator, e.target);
      const pa = prev.animals[e.predator] ?? next.animals[e.predator];
      const ta = prev.animals[e.target] ?? next.animals[e.target];
      if (pa && ta) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'attack', predator: pa, target: ta, labels: labelsOf(b, [pa.id, ta.id]), via: e.via }, ms: 1900 });
      b.mark(`a${e.predator}`, 'lunge', 0, 650, v);
      b.fx({ kind: 'arrow', from: at.animal(e.predator), to: at.animal(e.target), tone: 'attack', ms: 1150 });
      b.mark(`a${e.target}`, 'shake', 450, 500);
      b.fx({ kind: 'floater', at: at.animal(e.target), text: 'Атака!', tone: 'hunt', trait: 'carnivorous', ms: 900 }, 300);
      return;
    }
    case 'redirected': {
      b.fx({ kind: 'floater', at: at.animal(e.from), text: 'Мимикрия!', tone: 'trait', trait: 'mimicry', ms: 950 });
      const fa = prev.animals[e.from];
      const toa = prev.animals[e.to];
      if (fa && toa) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'outcome', result: 'mimicry', target: fa, to: toa, labels: labelsOf(b, [fa.id, toa.id]) }, ms: 1600 });
      b.mark(`a${e.from}`, 'glow', 0, 700);
      b.fx({ kind: 'arrow', from: at.animal(e.from), to: at.animal(e.to), tone: 'mimicry', ms: 1000 }, 150);
      b.mark(`a${e.to}`, 'shake', 600, 450);
      return;
    }
    case 'ran': {
      b.fx({ kind: 'dice', values: [e.roll], label: 'Бегство: 4–6', at: at.animal(e.animal), result: e.escaped ? 'good' : 'bad', ms: 1400 });
      const ra = prev.animals[e.animal] ?? next.animals[e.animal];
      if (ra) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'outcome', result: e.escaped ? 'escaped' : 'caught', target: ra, roll: e.roll, labels: labelsOf(b, [ra.id]) }, ms: 1300 }, 650);
      if (e.escaped) {
        b.mark(`a${e.animal}`, 'jump', 750, 600);
        b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Убежало!', tone: 'good', trait: 'running', ms: 750 }, 700);
      } else {
        b.mark(`a${e.animal}`, 'shake', 750, 500);
        b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Не убежало…', tone: 'bad', trait: 'running', ms: 750 }, 700);
      }
      return;
    }
    case 'tailLost': {
      const owner = prev.animals[e.animal]?.owner ?? ownerOf(next, e.animal) ?? me;
      b.mark(`t${e.card}`, 'tearing', 0, 650);
      b.mark(`a${e.animal}`, 'shake', 0, 450);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Хвост отброшен!', tone: 'trait', trait: 'tailLoss', ms: 1000 });
      const la = prev.animals[e.animal];
      if (la) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'outcome', result: 'tail', target: la, trait: e.trait, labels: labelsOf(b, [la.id]) }, ms: 1700 });
      // the chip of the dropped card (a pair card shows a chip on this animal too)
      const from = pin(`[data-animal="${e.animal}"] ${at.trait(e.card)}`, at.trait(e.card), at.animal(e.animal));
      b.fx({ kind: 'fly', body: 'trait', trait: e.trait, from, to: at.discard(owner), ms: 600, size: 70, endScale: 0.4, arc: 80 }, 600);
      b.switchAt(620);
      return;
    }
    case 'eaten': {
      const victim = pin(at.animal(e.victim));
      ghosts.set(e.victim, victim);
      const owner = prev.animals[e.victim]?.owner ?? me;
      const va = prev.animals[e.victim];
      const pr = prev.animals[e.predator];
      const eater = e.plant !== undefined ? plantOf(prev, e.plant) : undefined;
      if (va) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'outcome', result: 'eaten', predator: pr, plant: eater, plantName: e.plant !== undefined ? b.plant(e.plant) : undefined, target: va, labels: labelsOf(b, [va.id, ...(pr ? [pr.id] : [])]) }, ms: 1900 });
      if (e.plant !== undefined) b.mark(`p${e.plant}`, 'chomp', 0, 700);
      else b.mark(`a${e.predator}`, 'chomp', 0, 700, lungeVec(e.predator, e.victim));
      b.fx({ kind: 'bite', at: victim, ms: 700 }, 150);
      b.mark(`a${e.victim}`, 'bitten', 150, 800);
      b.fx({ kind: 'floater', at: victim, text: 'Съеден!', tone: 'bad', trait: 'carnivorous', ms: 1100 }, 300);
      b.switchAt(850);
      b.fx({ kind: 'fly', body: 'back', from: victim, to: at.discard(owner), ms: 500, size: 50, endScale: 0.4, arc: 40 }, 850);
      // Continents: Regeneration — the eaten animal's traits stay in its row
      if (e.remnant) b.fx({ kind: 'floater', at: victim, text: 'Регенерация: свойства остаются', tone: 'trait', trait: 'regeneration', ms: 1000 }, 950);
      return;
    }
    case 'died': {
      const where = pin(at.animal(e.animal));
      ghosts.set(e.animal, where);
      b.mark(`a${e.animal}`, 'dying', 0, 700);
      const why = e.reason === 'poison' ? 'Яд сделал своё' : e.reason === 'neoplasm' ? 'Неоплазия: нечего выключать' : 'Голод';
      b.fx({ kind: 'floater', at: where, text: why, tone: 'bad', trait: e.reason === 'poison' ? 'poisonous' : e.reason === 'neoplasm' ? 'neoplasm' : undefined, ms: 900 });
      b.switchAt(620);
      b.fx({ kind: 'fly', body: 'back', from: where, to: at.discard(e.owner), ms: 440, size: 50, endScale: 0.4, arc: 30 }, 620);
      return;
    }
    case 'dealt': {
      const from = pin(at.deck);
      const switchAt = e.to === me ? 0 : 600;
      tokensLeave(b, switchAt);
      if (e.to === me) {
        const had = new Set(prev.players.find((p) => p.id === me)?.hand ?? []);
        const fresh = (next.players.find((p) => p.id === me)?.hand ?? []).filter((c) => !had.has(c));
        const step = Math.min(90, 240 / Math.max(1, fresh.length));
        fresh.forEach((cid, i) => {
          b.hide(`h${cid}`);
          b.fx({ kind: 'fly', body: 'back', from, to: at.hand(cid), ms: 420, size: 64, endScale: 1.2, arc: 40 }, i * step);
          b.reveal(`h${cid}`, i * step + 410, 'arrive');
        });
      } else {
        const n = Math.min(e.count, 6);
        const step = Math.min(90, 240 / n);
        for (let i = 0; i < n; i++) b.fx({ kind: 'fly', body: 'back', from, to: at.seatHand(e.to), ms: 420, size: 40, endScale: 0.6, arc: 30 }, i * step);
        b.switchAt(switchAt);
      }
      return;
    }
    case 'endTurn':
      return;
    case 'gameOver': {
      b.fx({ kind: 'panel', panel: { view: next, me, t: 'end', winners: e.winners }, ms: 2900 });
      return;
    }
    // ------------------------------------------------------------------------------- «Время летать»
    case 'ambush': {
      // the predator leaps out of its row onto the animal taking food; the attack itself follows
      const pa = prev.animals[e.predator];
      const ta = prev.animals[e.target];
      if (pa && ta) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'ambush', predator: pa, target: ta, labels: labelsOf(b, [pa.id, ta.id]) }, ms: 1650 });
      b.mark(`a${e.predator}`, 'leap', 80, 1000, lungeVec(e.predator, e.target, 150, 0.6));
      b.fx({ kind: 'arrow', from: at.animal(e.predator), to: at.animal(e.target), tone: 'attack', ms: 1100 }, 200);
      b.fx({ kind: 'floater', at: at.animal(e.predator), text: 'Засада!', tone: 'hunt', trait: 'ambush', ms: 1000 });
      b.mark(`a${e.target}`, 'shake', 650, 500);
      return;
    }
    case 'ignored': {
      // the ignored header flashes and stays grey with «игнор» while the attack lasts
      const cid = traitCard(prev, e.target, e.trait) ?? traitCard(next, e.target, e.trait);
      if (cid !== undefined) b.mark(`t${cid}`, 'ignored', 0, 4200);
      const who = e.via === 'intellect' ? 'Интеллект' : 'Удильщик';
      b.fx({ kind: 'floater', at: at.animal(e.target), text: `${who}: «${TRAITS[e.trait].name}» не в счёт`, tone: 'trait', trait: e.via === 'intellect' ? 'intellect' : 'anglerfish', ms: 1250 });
      b.mark(`a${e.predator}`, 'glow', 0, 800);
      return;
    }
    case 'anglerRevealed': {
      // the face-down card flips: it is an Anglerfish (a Carnivore printed on the card); the attack on it is off
      const an = next.animals[e.animal];
      const pr = next.animals[e.predator] ?? prev.animals[e.predator];
      b.mark(`a${e.animal}`, 'flip', 0, 700);
      b.switchAt(350);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Удильщик!', tone: 'hunt', trait: 'anglerfish', ms: 1100 }, 300);
      if (an && pr) b.fx({ kind: 'panel', panel: { view: next, me, t: 'angler', angler: an, predator: pr, labels: labelsOf(b, [an.id, pr.id]) }, ms: 2000 }, 380);
      b.mark(`a${e.predator}`, 'shake', 900, 500);
      return;
    }
    case 'shellHidden': {
      b.mark(`a${e.animal}`, 'shell-in', 0, 700);
      b.switchAt(250);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'В раковину!', tone: 'good', trait: 'shell', ms: 1000 });
      const sa = next.animals[e.animal];
      if (sa) b.fx({ kind: 'panel', panel: { view: next, me, t: 'outcome', result: 'shell', target: sa, labels: labelsOf(b, [sa.id, e.predator]) }, ms: 1550 }, 120);
      return;
    }
    case 'ink': {
      b.fx({ kind: 'ink', at: at.animal(e.animal), ms: 1300 });
      b.mark(`a${e.animal}`, 'ink', 0, 900);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Чернила — и след простыл!', tone: 'good', trait: 'inkCloud', ms: 1100 }, 200);
      const ia = next.animals[e.animal];
      if (ia) b.fx({ kind: 'panel', panel: { view: next, me, t: 'outcome', result: 'ink', target: ia, labels: labelsOf(b, [ia.id, e.predator]) }, ms: 1450 }, 220);
      b.switchAt(300);
      return;
    }
    case 'shellFreed': {
      // the dead animal's shell goes to the middle of the table and waits for a new tenant
      const from = ghosts.get(e.from) ?? pin(at.animal(e.from));
      b.fx({ kind: 'fly', body: 'trait', trait: 'shell', from, to: at.shells, ms: 650, size: 64, endScale: 0.5, arc: 70 }, 60);
      b.fx({ kind: 'floater', at: at.shells, text: 'Раковина ждёт хозяина', tone: 'info', trait: 'shell', ms: 850 }, 50);
      return;
    }
    case 'shellTaken': {
      b.fx({ kind: 'fly', body: 'trait', trait: 'shell', from: pin(at.shells), to: at.animal(e.animal), ms: 650, size: 64, endScale: 0.6, arc: 70 });
      b.switchAt(640);
      b.mark(`a${e.animal}`, 'gain', 640, 400);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Новая раковина', tone: 'trait', trait: 'shell', ms: 800 }, 600);
      return;
    }
    case 'metamorphosed': {
      const owner = prev.animals[e.animal]?.owner ?? ownerOf(next, e.animal) ?? me;
      b.mark(`t${e.card}`, 'tearing', 0, 650);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Метаморфоза: прощай, «${TRAITS[e.trait].name}»`, tone: 'trait', trait: 'metamorphose', ms: 1100 });
      const from = pin(`[data-animal="${e.animal}"] ${at.trait(e.card)}`, at.trait(e.card), at.animal(e.animal));
      b.fx({ kind: 'fly', body: 'trait', trait: e.trait, from, to: at.discard(owner), ms: 560, size: 70, endScale: 0.4, arc: 80 }, 560);
      b.switchAt(600);
      return;
    }
    case 'specialized': {
      b.mark(`a${e.animal}`, 'glow', 0, 700);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Специализация ${e.trait === 'specA' ? 'A' : 'B'}`, tone: 'trait', trait: e.trait, ms: 850 });
      return;
    }
    case 'born': {
      // the top card of the deck becomes a new animal next to its parent, fed this turn
      b.fx({ kind: 'floater', at: at.animal(e.parent), text: 'Живорождение!', tone: 'good', trait: 'viviparous', ms: 1000 });
      b.mark(`a${e.parent}`, 'born', 0, 600);
      b.hide(`a${e.animal}`);
      b.fx({ kind: 'fly', body: 'back', from: pin(at.deck), to: at.animal(e.animal), ms: 620, size: e.by === me ? 80 : 56, endScale: 1, arc: 60 }, 150);
      b.reveal(`a${e.animal}`, 760, 'arrive');
      b.mark(`a${e.animal}`, 'born', 800, 600);
      if (e.last) b.fx({ kind: 'banner', text: 'Колода кончилась!', sub: 'Этот ход — последний', tone: 'last', ms: 1300 }, 850);
      return;
    }
    // ------------------------------------------------------------------------------- «Растения»
    case 'plantNew': {
      // a new plant card comes from the plant deck
      b.hide(`p${e.plant}`);
      b.fx({ kind: 'fly', body: 'plant', plant: e.kind, from: pin(at.plantDeck, at.deck), to: at.plant(e.plant), ms: 500, size: 74, arc: 40 });
      b.reveal(`p${e.plant}`, 490, 'arrive');
      return;
    }
    case 'plantPlayed': {
      const from = e.by === me ? pin(at.hand(e.cid), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      if (e.by === me) b.hide(`h${e.cid}`);
      // (a new Parasite is not on the table yet: its card lands on the host)
      b.fx({ kind: 'showcase', side: e.trait ?? 'parasitic', from, to: at.plant(e.plant), by: e.by === me ? 'Ты' : b.who(e.by), pair: false, ms: 1000 });
      b.switchAt(960);
      b.mark(`p${e.plant}`, 'gain', 960, 400);
      if (e.plant2 !== undefined) {
        b.mark(`p${e.plant2}`, 'gain', 960, 400);
        b.fx({ kind: 'pulse', from: at.plant(e.plant), to: at.plant(e.plant2), color: '#9fe07a', ms: 400 }, 700);
      }
      if (e.parasite !== undefined) b.mark(`p${e.parasite}`, 'arrive', 960, 450);
      return;
    }
    case 'plantGrew': {
      // the table of the card moved its food: up, or down after a rich harvest
      const up = e.to > e.from;
      b.mark(`p${e.plant}`, up ? 'grow' : 'wilt', 0, 340);
      b.fx({ kind: 'floater', at: at.plant(e.plant), text: `${up ? '+' : '−'}${Math.abs(e.to - e.from)}`, tone: up ? 'good' : 'bad', ms: 420 });
      return;
    }
    case 'plantFood': {
      // the tokens arrive out of the air over the plant; a meal shows in the panel before it
      const why = { fungi: 'Гриб растёт', meal: 'Съело!', tail: 'Хвост', rescue: 'Спасено', aedificator: 'Эдификатор', parasite: 'Паразит' }[e.via];
      b.fx({ kind: 'fly', body: 'token', color: 'red', from: above(at.plant(e.plant), 40), to: pin(at.plantFood(e.plant), at.plant(e.plant)), ms: 320, size: 20, arc: 0 });
      b.fx({ kind: 'floater', at: at.plant(e.plant), text: `${why}: +${e.count}`, tone: 'food', ms: 480 }, 40);
      b.mark(`p${e.plant}`, 'grow', 280, 220);
      b.switchAt(300);
      return;
    }
    case 'plantCovers': {
      b.mark(`p${e.plant}`, 'gain', 0, 240);
      return;
    }
    case 'plantDied': {
      const where = pin(at.plant(e.plant));
      const why = e.reason === 'food' ? 'Нет еды' : e.reason === 'host' ? 'Хозяин погиб' : 'Съело ядовитое';
      tokensLeave(b, 0);
      b.mark(`p${e.plant}`, 'wither', 0, 720);
      b.fx({ kind: 'floater', at: where, text: `${PLANTS[e.kind].name}: ${why}`, tone: 'bad', ms: 800 });
      b.switchAt(700);
      b.fx({ kind: 'fly', body: 'plant', plant: e.kind, from: where, to: pin(at.plantDeck, at.deck), ms: 240, size: 60, endScale: 0.4, arc: 20 }, 680);
      return;
    }
    case 'specDropped': {
      const owner = prev.animals[e.animal]?.owner ?? me;
      b.mark(`t${e.card}`, 'tearing', 0, 600);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `«${TRAITS[e.trait].name}» — в снос: растения нет`, tone: 'info', trait: e.trait, ms: 850 });
      b.fx({ kind: 'fly', body: 'trait', trait: e.trait, from: pin(at.trait(e.card), at.animal(e.animal)), to: at.discard(owner), ms: 480, size: 60, endScale: 0.4, arc: 60 }, 360);
      b.switchAt(420);
      return;
    }
    case 'cover': {
      // the green token goes from the plant to the animal
      b.hide(`c${e.animal}`);
      b.fx({ kind: 'fly', body: 'token', color: 'green', from: pin(at.plantCover(e.plant), at.plant(e.plant)), to: at.animalArt(e.animal), ms: 560, size: 28, arc: 60 });
      b.reveal(`c${e.animal}`, 550);
      b.mark(`a${e.animal}`, 'gain', 540, 240);
      return;
    }
    case 'plantIgnored': {
      b.mark(`a${e.animal}`, 'glow', 0, 800);
      b.mark(`p${e.plant}`, 'gain', 0, 400);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Не замечает: ${plantIgnoreName(e.what)}`, tone: 'trait', trait: next.animals[e.animal]?.traits.some((t) => t.plant !== undefined) ? 'specA' : 'intellect', ms: 850 });
      return;
    }
    case 'plantAttack': {
      const pl = plantOf(prev, e.plant) ?? plantOf(next, e.plant);
      const ta = prev.animals[e.target] ?? next.animals[e.target];
      if (pl && ta) b.fx({ kind: 'panel', panel: { view: prev, me, t: 'plantAttack', plant: pl, name: b.plant(e.plant), target: ta, counter: e.counter, ignore: e.ignore, labels: labelsOf(b, [ta.id]) }, ms: 1900 });
      b.mark(`p${e.plant}`, 'lunge', 0, 650);
      b.fx({ kind: 'arrow', from: at.plantArt(e.plant), to: at.animal(e.target), tone: 'attack', ms: 1150 });
      b.mark(`a${e.target}`, 'shake', 450, 500);
      b.fx({ kind: 'floater', at: at.animal(e.target), text: e.counter ? 'Контратака!' : 'Атака!', tone: 'hunt', trait: 'carnivorous', ms: 900 }, 300);
      if (e.ignore) {
        const cid = traitCard(prev, e.target, e.ignore);
        if (cid !== undefined) b.mark(`t${cid}`, 'ignored', 0, 2000);
      }
      return;
    }
    case 'drugged': {
      b.mark(`a${e.animal}`, 'glow', 0, 800);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `${plantSideName('officinalis')}: свойства уснули`, tone: 'trait', ms: 950 });
      return;
    }
    case 'honey': {
      // a card goes from the fuller hand: mine lands on its place, the others' only say how many
      const from = pin(at.seatHand(e.from), seatOf(e.from));
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Медонос: карта!', tone: 'good', ms: 800 });
      if (e.by === me) {
        const had = new Set(prev.players.find((p) => p.id === me)?.hand ?? []);
        const fresh = (next.players.find((p) => p.id === me)?.hand ?? []).filter((c) => !had.has(c));
        for (const cid of fresh) {
          b.hide(`h${cid}`);
          b.fx({ kind: 'fly', body: 'back', from, to: at.hand(cid), ms: 520, size: 60, endScale: 1.1, arc: 50 }, 200);
          b.reveal(`h${cid}`, 710, 'arrive');
        }
      } else b.fx({ kind: 'fly', body: 'back', from, to: at.seatHand(e.by), ms: 520, size: 44, endScale: 0.7, arc: 50 }, 200);
      return;
    }
    case 'parasiteFed': {
      b.fx({ kind: 'fly', body: 'token', color: 'red', from: pin(at.plantToken(e.host), at.plant(e.host)), to: at.plantFood(e.plant), ms: 520, size: 20, arc: 40 });
      b.switchAt(500);
      b.mark(`p${e.plant}`, 'grow', 480, 240);
      return;
    }
    case 'anglerPlant': {
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: e.ok ? 'Удильщик хватает фишку!' : 'Не дотянулся', tone: e.ok ? 'good' : 'bad', trait: 'anglerfish', ms: 1200 });
      b.mark(`p${e.plant}`, e.ok ? 'gain' : 'lunge', 200, 500);
      return;
    }
    // ------------------------------------------------------------------------------- «Континенты»
    case 'aedificator': {
      // two red cubes fly from the animal into the bank of its location
      const loc = e.loc ?? next.animals[e.animal]?.loc;
      const src = pin(at.animal(e.animal));
      b.mark(`a${e.animal}`, 'glow', 0, 800);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Эдификатор: +${e.count} в корм`, tone: 'food', trait: 'aedificator', ms: 950 });
      for (let i = 0; i < e.count; i++) b.fx({ kind: 'fly', body: 'token', color: 'red', from: src, to: loc ? at.bankAt(loc) : at.bank, ms: 520, size: 20, arc: 60 }, 150 + i * 130);
      b.switchAt(150 + e.count * 130 + 420);
      return;
    }
    case 'migration': {
      b.fx({ kind: 'floater', at: seatOf(e.by), text: 'Миграция!', tone: 'trait', trait: 'migration', ms: 900 });
      return;
    }
    case 'moved': {
      // the animal slides with all its cards from its place to the right end of the other location's row
      const a = prev.animals[e.animal] ?? next.animals[e.animal];
      const el = elOf(at.animal(e.animal));
      const r = el?.getBoundingClientRect();
      const owner = a?.owner ?? me;
      const what = { swimming: 'Водоплавающее', migration: 'Миграция', flight: 'Полёт', suckerfish: 'Прилипала' }[e.via];
      const trait: TraitId = e.via === 'swimming' ? 'swimming' : e.via;
      b.fx({ kind: 'floater', at: r ? { x: r.left + r.width / 2, y: r.top + 20 } : at.animal(e.animal), text: `${what}: ${LOC_TO[e.to]}`, tone: 'trait', trait, ms: 1000 });
      if (el && r && r.width > 0 && el.classList.contains('mini')) {
        // a phone plate's tiny animal: a small card back flies over
        b.hide(`a${e.animal}`);
        b.fx({ kind: 'fly', body: 'back', from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, to: at.animal(e.animal), ms: 800, size: 30, endScale: 1, arc: 30 }, 80);
        b.reveal(`a${e.animal}`, 900, 'arrive');
      } else if (a && el && r && r.width > 0) {
        const size = el.classList.contains('sz-lg') ? 'lg' : el.classList.contains('sz-sm') ? 'sm' : 'md';
        const ratio = parseFloat(getComputedStyle(el).getPropertyValue('--art-r')) || 0.7;
        b.hide(`a${e.animal}`);
        b.fx({ kind: 'slide', animal: a, view: prev, label: b.label(e.animal), mine: a.owner === me, size, w: r.width, r: ratio, from: { x: r.left + r.width / 2, y: r.bottom }, to: at.animal(e.animal), ms: 900 }, 80);
        b.reveal(`a${e.animal}`, 980, 'arrive');
      }
      // going to the Ocean the Swimming card goes to the discard; leaving it, one comes back from the discard
      if (e.card !== undefined && e.swim === 'dropped')
        b.fx({ kind: 'fly', body: 'trait', trait: 'swimming', from: pin(at.trait(e.card), at.animal(e.animal)), to: at.discard(owner), ms: 600, size: 60, endScale: 0.4, arc: 60 }, 200);
      if (e.card !== undefined && e.swim === 'taken')
        b.fx({ kind: 'fly', body: 'trait', trait: 'swimming', from: pin(at.discard(owner)), to: at.animal(e.animal), ms: 600, size: 60, endScale: 0.5, arc: 60 }, 700);
      return;
    }
    case 'pairDropped': {
      // the pair card lying between animals that went apart goes to its owner's discard
      const owner = prev.links.find((l) => l.cid === e.card)?.owner ?? ownerOf(prev, e.a) ?? me;
      const from = pin(at.trait(e.card), at.animal(e.a), at.animal(e.b));
      b.mark(`t${e.card}`, 'tearing', 0, 600);
      b.fx({ kind: 'floater', at: from, text: `«${TRAITS[e.trait].name}» — в снос: разошлись`, tone: 'info', trait: e.trait, ms: 1000 });
      b.fx({ kind: 'fly', body: 'trait', trait: e.trait, from, to: at.discard(owner), ms: 600, size: 64, endScale: 0.4, arc: 70 }, 350);
      b.switchAt(420);
      return;
    }
    case 'neoplasm': {
      // the Neoplasm climbs over one more trait: that one stops working
      b.mark(`t${e.card}`, 'tumour-in', 0, 1100);
      b.mark(`a${e.animal}`, 'shake', 350, 450);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: `Неоплазия: «${TRAITS[e.trait].name}» не действует`, tone: 'bad', trait: 'neoplasm', ms: 1150 });
      b.switchAt(450);
      return;
    }
    case 'paralysed': {
      // the stinging cells strike back at the predator
      const src = sourceOf(e.by);
      if (src) b.fx({ kind: 'pulse', from: src, to: at.animal(e.animal), color: TRAIT_COLOR.cnidocytes, ms: 420 });
      b.mark(`a${e.animal}`, 'zap', 300, 850);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Паралич до следующего хода!', tone: 'bad', trait: 'cnidocytes', ms: 1000 }, 250);
      b.switchAt(420);
      return;
    }
    case 'recombined': {
      // the two cards swap places crosswise; a duplicate one goes to the discard
      const ca = prev.animals[e.a]?.traits.find((t) => t.trait === e.traitA)?.cid;
      const cb = prev.animals[e.b]?.traits.find((t) => t.trait === e.traitB)?.cid;
      b.fx({ kind: 'floater', at: at.animal(e.a), text: 'Рекомбинация!', tone: 'trait', trait: 'recombination', ms: 1000 });
      b.mark(`a${e.a}`, 'glow', 0, 900);
      b.mark(`a${e.b}`, 'glow', 0, 900);
      if (ca !== undefined) b.mark(`t${ca}`, 'tearing', 100, 500);
      if (cb !== undefined) b.mark(`t${cb}`, 'tearing', 100, 500);
      b.fx({ kind: 'fly', body: 'trait', trait: e.traitA, from: pin(ca !== undefined ? at.trait(ca) : at.animal(e.a), at.animal(e.a)), to: at.animal(e.b), ms: 700, size: 58, arc: 80 }, 200);
      b.fx({ kind: 'fly', body: 'trait', trait: e.traitB, from: pin(cb !== undefined ? at.trait(cb) : at.animal(e.b), at.animal(e.b)), to: at.animal(e.a), ms: 700, size: 58, arc: 30 }, 200);
      b.switchAt(880);
      b.mark(`a${e.a}`, 'gain', 880, 400);
      b.mark(`a${e.b}`, 'gain', 880, 400);
      for (const d of e.dropped ?? []) {
        const owner = next.animals[d.animal]?.owner ?? me;
        b.fx({ kind: 'floater', at: at.animal(d.animal), text: `«${TRAITS[d.trait].name}» — дубль, в снос`, tone: 'info', trait: d.trait, ms: 700 }, 900);
        b.fx({ kind: 'fly', body: 'trait', trait: d.trait, from: at.animal(d.animal), to: at.discard(owner), ms: 500, size: 50, endScale: 0.4, arc: 50 }, 950);
      }
      return;
    }
    case 'regenerated': {
      // a card from the hand (or the deck) slides under the eaten animal's traits: it lives again
      const src = e.fromDeck ? pin(at.deck) : e.by === me ? pin(at.hand(e.animal), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      b.hide(`a${e.animal}`);
      b.fx({ kind: 'fly', body: 'back', from: src, to: at.remnant(e.from), ms: 620, size: e.by === me ? 80 : 56, endScale: 1, arc: 60 });
      b.fx({ kind: 'floater', at: at.remnant(e.from), text: 'Регенерация!', tone: 'good', trait: 'regeneration', ms: 1000 }, 100);
      b.switchAt(640);
      b.reveal(`a${e.animal}`, 660, 'arrive');
      b.mark(`a${e.animal}`, 'born', 700, 600);
      return;
    }
  }
}
