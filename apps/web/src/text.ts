// Russian texts: animal labels and the event log.
import { TRAITS, type Cid, type GameEvent, type PlayerView } from '@evo/engine';

/** Stable per-owner names: «Ламарк · 2». Built from the log, so dead animals keep their name. */
export function animalLabels(v: PlayerView): Map<Cid, string> {
  const names = new Map(v.players.map((p) => [p.id, p.name]));
  const counters = new Map<string, number>();
  const out = new Map<Cid, string>();
  for (const e of v.log) {
    if (e.e !== 'animalPlayed') continue;
    const n = (counters.get(e.by) ?? 0) + 1;
    counters.set(e.by, n);
    out.set(e.animal, `${names.get(e.by)} · ${n}`);
  }
  return out;
}

const trait = (t: string) => TRAITS[t as keyof typeof TRAITS]?.name ?? t;

export function describe(e: GameEvent, v: PlayerView, label: Map<Cid, string>): string | null {
  const who = (pid: string) => v.players.find((p) => p.id === pid)?.name ?? pid;
  const an = (cid: Cid) => label.get(cid) ?? 'животное';
  switch (e.e) {
    case 'turnStart':
      return `— Ход ${e.turn}${e.last ? ' (последний!)' : ''}. Первым ходит ${who(e.first)}`;
    case 'phase':
      return e.phase === 'extinction' ? 'Фаза вымирания' : e.phase === 'feeding' ? 'Фаза питания' : e.phase === 'development' ? 'Фаза развития' : null;
    case 'animalPlayed':
      return `${who(e.by)}: новое животное (${an(e.animal)})`;
    case 'traitPlayed':
      return `${who(e.by)}: «${trait(e.trait)}» → ${an(e.animal)}${e.animal2 ? ` и ${an(e.animal2)}` : ''}`;
    case 'passed':
      return `${who(e.by)}: пас`;
    case 'foodRolled':
      return `Кубики: ${e.dice.join(' + ')} → в кормовой базе ${e.food}`;
    case 'food':
      return `${an(e.animal)} ${e.fat ? 'запасает жир' : e.color === 'red' ? 'берёт еду' : 'получает синюю'}${e.via ? ` («${trait(e.via)}»)` : ''}`;
    case 'fatUsed':
      return `${an(e.animal)} тратит жир (${e.count})`;
    case 'grazed':
      return `${an(e.animal)} топчет фишку еды`;
    case 'hibernated':
      return `${an(e.animal)} впадает в спячку`;
    case 'stolen':
      return `${an(e.pirate)} ворует еду у ${an(e.from)}`;
    case 'attack':
      return `${an(e.predator)} нападает на ${an(e.target)}!`;
    case 'redirected':
      return `Мимикрия: атака переходит на ${an(e.to)}`;
    case 'ran':
      return `${an(e.animal)} убегает: выпало ${e.roll} — ${e.escaped ? 'спаслось' : 'не вышло'}`;
    case 'tailLost':
      return `${an(e.animal)} отбрасывает «${trait(e.trait)}» и выживает`;
    case 'eaten':
      return `${an(e.predator)} съедает ${an(e.victim)}`;
    case 'died':
      return `${an(e.animal)} ${e.reason === 'poison' ? 'погибает от яда' : 'вымирает от голода'}`;
    case 'dealt':
      return `${who(e.to)} берёт карт: ${e.count}`;
    case 'endTurn':
      return null;
    case 'gameOver':
      return `Игра окончена! Победа: ${e.winners.map(who).join(', ')}`;
  }
}
