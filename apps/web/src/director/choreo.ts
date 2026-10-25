// What each event looks like on the table. Times are ms at speed ×1 and fit `eventBeatMs` (protocol).
import { TRAITS, type Cid, type GameEvent, type PlayerView, type TraitId } from '@evo/engine';
import { TRAIT_COLOR } from '../art/traits';
import type { Beat } from './director';
import { at, centerOf, pin, rectOf, screenCenter, type Pt } from './dom';

const ownerOf = (v: PlayerView, cid: Cid): string | null => v.animals[cid]?.owner ?? null;

/** The seat anchor of a player: my own area or an opponent's seat. */
const seatOf = (pid: string) => at.seat(pid);

/** Point above an element (for tokens appearing out of thin air). */
function above(sel: string, dy = 46): Pt {
  const r = rectOf(sel);
  if (!r) return screenCenter();
  return { x: r.left + r.width / 2, y: r.top - dy };
}

/** Direction from one animal to another, as a short lunge vector. */
function lungeVec(from: Cid, to: Cid): { dx: number; dy: number } {
  const a = centerOf(at.animal(from));
  const b = centerOf(at.animal(to));
  if (!a || !b) return { dx: 0, dy: -20 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const k = Math.min(60, len * 0.35) / len;
  return { dx: dx * k, dy: dy * k };
}

const phaseTitle = { development: 'Фаза развития', feeding: 'Фаза питания', extinction: 'Вымирание' } as const;
const phaseSub = {
  development: 'Выкладываем животных и свойства',
  feeding: 'Кормимся и охотимся',
  extinction: 'Голодные не доживут до утра',
} as const;

function linkPartner(v: PlayerView, animal: Cid, trait: TraitId): Cid | null {
  const l = v.links.find((x) => x.trait === trait && (x.a === animal || x.b === animal));
  return l ? (l.a === animal ? l.b : l.a) : null;
}

export function choreograph(e: GameEvent, b: Beat): void {
  const { prev, next, me } = b;
  switch (e.e) {
    case 'turnStart': {
      b.fx({
        kind: 'banner',
        text: `Ход ${e.turn}`,
        sub: e.last ? 'Последний ход! Колода пуста' : `Первым ходит ${b.who(e.first)}`,
        tone: e.last ? 'last' : 'turn',
        ms: 1450,
      });
      return;
    }
    case 'phase': {
      if (e.phase === 'food') return;
      b.fx({ kind: 'banner', text: phaseTitle[e.phase], sub: phaseSub[e.phase], tone: 'phase', phase: e.phase, ms: 950 });
      return;
    }
    case 'animalPlayed': {
      const from = e.by === me ? pin(at.hand(e.animal), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      b.hide(`a${e.animal}`);
      b.fx({ kind: 'fly', body: 'back', from, to: at.animal(e.animal), ms: 620, size: e.by === me ? 90 : 56, endScale: 1, arc: 60 });
      b.reveal(`a${e.animal}`, 600, 'arrive');
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Новое животное', tone: 'good', ms: 800 }, 600);
      return;
    }
    case 'traitPlayed': {
      const from = e.by === me ? pin(at.hand(e.cid), at.seatHand(e.by)) : pin(at.seatHand(e.by), seatOf(e.by));
      if (e.by === me) b.hide(`h${e.cid}`);
      const pair = !!TRAITS[e.trait].pair;
      b.fx({ kind: 'showcase', trait: e.trait, from, to: at.animal(e.animal), by: e.by === me ? 'Вы' : b.who(e.by), pair, ms: 1000 });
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
      b.fx({ kind: 'dice', values: e.dice, total: e.food, label: 'Кормовая база', at: at.center, big: true, ms: 1750 });
      b.switchAt(1000);
      return;
    }
    case 'food': {
      // the view switches at once (the bank loses its token as it takes off); the token on the animal waits for it
      const target = e.fat ? at.fatEmpty(e.animal) : at.food(e.animal);
      const key = e.fat ? `y${e.animal}` : `f${e.animal}`;
      b.hide(key);
      if (e.color === 'red') {
        b.fx({ kind: 'fly', body: 'token', color: e.fat ? 'yellow' : 'red', from: pin(at.bankToken, at.bank), to: target, ms: 480, size: 22, arc: 50 });
        b.reveal(key, 470);
      } else {
        b.fx({ kind: 'fly', body: 'token', color: e.fat ? 'yellow' : 'blue', from: above(at.food(e.animal)), to: target, ms: 420, size: 22, arc: 0 });
        b.reveal(key, 410);
      }
      b.mark(`a${e.animal}`, e.fat ? 'fat' : 'eat', 380, 300);
      if (e.fat) b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'В запас!', tone: 'food', trait: 'fatTissue', ms: 700 }, 300);
      if (e.via) {
        b.fx({ kind: 'floater', at: at.animal(e.animal), text: TRAITS[e.via].name, tone: 'trait', trait: e.via, ms: 750 });
        if (e.via === 'communication' || e.via === 'cooperation') {
          const partner = linkPartner(next, e.animal, e.via);
          if (partner !== null) b.fx({ kind: 'pulse', from: at.animal(partner), to: at.animal(e.animal), color: TRAIT_COLOR[e.via], ms: 380 });
        }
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
      b.fx({ kind: 'poof', at: pin(at.bankToken, at.bank), ms: 650 }, 200);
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
      b.fx({ kind: 'fly', body: 'token', color: 'red', from: pin(at.food(e.from), at.animal(e.from)), to: at.food(e.pirate), ms: 650, size: 22, arc: 70 }, 250);
      b.fx({ kind: 'floater', at: at.animal(e.pirate), text: 'Пиратство!', tone: 'hunt', trait: 'piracy', ms: 900 });
      b.mark(`a${e.from}`, 'shake', 200, 450);
      b.switchAt(260);
      return;
    }
    case 'attack': {
      const v = lungeVec(e.predator, e.target);
      b.mark(`a${e.predator}`, 'lunge', 0, 650, v);
      b.fx({ kind: 'arrow', from: at.animal(e.predator), to: at.animal(e.target), tone: 'attack', ms: 1150 });
      b.mark(`a${e.target}`, 'shake', 450, 500);
      b.fx({ kind: 'floater', at: at.animal(e.target), text: 'Атака!', tone: 'hunt', trait: 'carnivorous', ms: 900 }, 300);
      return;
    }
    case 'redirected': {
      b.fx({ kind: 'floater', at: at.animal(e.from), text: 'Мимикрия!', tone: 'trait', trait: 'mimicry', ms: 950 });
      b.mark(`a${e.from}`, 'glow', 0, 700);
      b.fx({ kind: 'arrow', from: at.animal(e.from), to: at.animal(e.to), tone: 'mimicry', ms: 1000 }, 150);
      b.mark(`a${e.to}`, 'shake', 600, 450);
      return;
    }
    case 'ran': {
      b.fx({ kind: 'dice', values: [e.roll], label: 'Бегство: 4–6', at: at.animal(e.animal), result: e.escaped ? 'good' : 'bad', ms: 1400 });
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
      const a = prev.animals[e.animal];
      const card = a?.traits.find((t) => t.trait === e.trait)?.cid ?? prev.links.find((l) => l.trait === e.trait && (l.a === e.animal || l.b === e.animal))?.cid;
      const owner = a?.owner ?? ownerOf(next, e.animal) ?? me;
      if (card !== undefined) b.mark(`t${card}`, 'tearing', 0, 650);
      b.mark(`a${e.animal}`, 'shake', 0, 450);
      b.fx({ kind: 'floater', at: at.animal(e.animal), text: 'Хвост отброшен!', tone: 'trait', trait: 'tailLoss', ms: 1000 });
      const from = card !== undefined ? pin(at.trait(card), at.animal(e.animal)) : pin(at.animal(e.animal));
      b.fx({ kind: 'fly', body: 'trait', trait: e.trait, from, to: at.discard(owner), ms: 600, size: 70, endScale: 0.4, arc: 80 }, 600);
      b.switchAt(620);
      return;
    }
    case 'eaten': {
      const victim = pin(at.animal(e.victim));
      const owner = prev.animals[e.victim]?.owner ?? me;
      b.mark(`a${e.predator}`, 'chomp', 0, 700, lungeVec(e.predator, e.victim));
      b.fx({ kind: 'bite', at: victim, ms: 700 }, 150);
      b.mark(`a${e.victim}`, 'bitten', 150, 800);
      b.fx({ kind: 'floater', at: victim, text: 'Съеден!', tone: 'bad', trait: 'carnivorous', ms: 1100 }, 300);
      b.switchAt(850);
      b.fx({ kind: 'fly', body: 'back', from: victim, to: at.discard(owner), ms: 500, size: 50, endScale: 0.4, arc: 40 }, 850);
      return;
    }
    case 'died': {
      const where = pin(at.animal(e.animal));
      b.mark(`a${e.animal}`, 'dying', 0, 700);
      b.fx({ kind: 'floater', at: where, text: e.reason === 'poison' ? 'Яд сделал своё' : 'Голод', tone: 'bad', trait: e.reason === 'poison' ? 'poisonous' : undefined, ms: 900 });
      b.switchAt(620);
      b.fx({ kind: 'fly', body: 'back', from: where, to: at.discard(e.owner), ms: 440, size: 50, endScale: 0.4, arc: 30 }, 620);
      return;
    }
    case 'dealt': {
      const from = pin(at.deck);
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
        b.switchAt(600);
      }
      return;
    }
    case 'endTurn':
      return;
    case 'gameOver': {
      const names = e.winners.map((w) => b.who(w)).join(', ');
      b.fx({ kind: 'banner', text: 'Игра окончена', sub: e.winners.includes(me) ? 'Ваш вид выжил лучше всех!' : `Побеждает ${names}`, tone: 'end', ms: 1450 });
      return;
    }
  }
}
