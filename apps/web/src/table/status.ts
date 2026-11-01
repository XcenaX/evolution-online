// The big status line of the top bar (ЭСБМ StatusBlock): what I must do now, or what is happening on the table.
import { CARD_DEFS, TRAITS, pendingAttack, type Cid, type GameEvent, type Intent, type PlayerView } from '@evo/engine';
import { LOC_IN } from './Banks';
import { plantSideName } from './plants';
import { describe } from '../text';
import type { Selection } from './select';

export interface Status {
  text: string;
  tone: 'me' | 'must' | 'watch' | 'wait' | 'end';
}

export function statusLine(a: {
  view: PlayerView;
  legal: Intent[];
  sel: Selection;
  me: string;
  idle: boolean;
  current: GameEvent | null;
  labels: Record<Cid, string>;
  plantNames: Record<number, string>;
}): Status {
  const { view, legal, sel, me, idle } = a;
  const who = (pid: string) => (pid === me ? 'Ты' : view.players.find((p) => p.id === pid)?.name ?? pid);
  const pl = (id: number) => a.plantNames[id] ?? 'растение';
  // (in a plant's attack the predator is minus the plant's id)
  const an = (cid: Cid) => (cid < 0 ? pl(-cid) : (a.labels[cid] ?? 'животное'));
  if (!idle) {
    if (!a.current) return { text: 'Смотрим…', tone: 'watch' };
    const line = describe(a.current, { who, an, pl });
    return { text: line?.text ?? 'Смотрим…', tone: 'watch' };
  }
  if (view.phase === 'gameOver') {
    const w = view.result?.winners ?? [];
    return { text: w.includes(me) ? 'Игра окончена — твой вид победил!' : `Игра окончена. Победа: ${w.map(who).join(', ')}`, tone: 'end' };
  }
  if (!legal.length) {
    const d = view.pending;
    if (d)
      return {
        text:
          d.kind === 'defense'
            ? `${who(d.who)} решает, как защитить ${an(d.attack.target)}…`
            : d.kind === 'follow'
              ? `${who(d.who)} решает, последуют ли Прилипалы за ${an(d.migrant)}…`
              : d.kind === 'regenerate'
                ? `${who(d.who)} выбирает карту для Регенерации…`
                : d.kind === 'counter'
                  ? `${who(d.who)} выбирает, что контратака не заметит у ${an(d.target)}…`
                  : d.kind === 'honey'
                    ? `${who(d.who)} выбирает, у кого вытянуть карту…`
                    : d.kind === 'growFirst'
                      ? `${who(d.who)} решает, где начнут расти новые растения…`
                      : `${who(d.who)} решает, напасть ли из засады…`,
        tone: 'wait',
      };
    const cur = view.players[view.current]?.id;
    const where = view.phase === 'feeding' && view.feeding.loc ? ` ${LOC_IN[view.feeding.loc]}` : '';
    return { text: `${view.phase === 'development' ? 'Развитие' : 'Питание'}: ходит ${cur ? who(cur) : '…'}${where}`, tone: 'wait' };
  }
  if (legal.some((i) => i.t === 'follow') && view.pending?.kind === 'follow')
    return { text: `${an(view.pending.migrant)} мигрирует — Прилипала может последовать`, tone: 'must' };
  if (legal.some((i) => i.t === 'counterIgnore') && view.pending?.kind === 'counter')
    return { text: `${pl(view.pending.plant)} контратакует ${an(view.pending.target)}: что оно не заметит?`, tone: 'must' };
  if (legal.some((i) => i.t === 'honeyFrom')) return { text: 'Медонос: выбери, у кого вытянуть карту', tone: 'must' };
  if (legal.some((i) => i.t === 'growFirst')) return { text: 'Новые растения: с какого континента начать?', tone: 'must' };
  if (legal.some((i) => i.t === 'regenerate')) return { text: 'Регенерация: выбери карту из руки — она станет новым животным', tone: 'must' };
  if (legal.some((i) => i.t === 'defend')) {
    const atk = pendingAttack(view)!;
    return { text: `${an(atk.predator)} нападает на твоё животное ${an(atk.target)}! Выбери защиту`, tone: 'must' };
  }
  if (legal.some((i) => i.t === 'ambush') && view.pending?.kind === 'ambush')
    return { text: `${an(view.pending.target)} берёт еду — можно напасть из засады`, tone: 'must' };
  if (view.phase === 'development') {
    if (sel.kind === 'trait') {
      const t = CARD_DEFS[view.cards[sel.cid]].traits[sel.side]!;
      const d = TRAITS[t];
      const what = d.pair ? (sel.first === undefined ? 'выбери первое животное пары' : 'теперь второе животное') : d.hostile ? 'выбери чужое животное' : t === 'rStrategy' ? 'выбери любое животное' : 'выбери своё животное';
      return { text: `«${d.name}»: ${what} (Esc — отмена)`, tone: 'me' };
    }
    if (sel.kind === 'plantTrait') {
      const side = CARD_DEFS[view.cards[sel.cid]].plant!;
      const what = side === 'mycorrhiza' ? (sel.first === undefined ? 'выбери первое растение' : `теперь второе (первое — ${pl(sel.first)})`) : 'выбери растение';
      return { text: `«${plantSideName(side)}»: ${what} (Esc — отмена)`, tone: 'me' };
    }
    if (sel.kind === 'specPlant') return { text: `Специализация: с какого растения ест ${an(sel.target)}? (Esc — отмена)`, tone: 'me' };
    if (sel.kind === 'card') return { text: 'Как сыграть карту? Животным или одним из свойств', tone: 'me' };
    return { text: 'Твой ход: сыграй карту из руки — животным или свойством. Или «Пас»', tone: 'me' };
  }
  // feeding (Continents: the first action fixes the location of the sub-turn)
  const end = legal.find((i) => i.t === 'endTurn');
  if (view.feeding.migrating && sel.kind === 'none') return { text: 'Миграция: можно переселить ещё своих животных или «Завершить ход»', tone: 'me' };
  const here = view.feeding.loc && !view.feeding.migrating ? `Ход ${LOC_IN[view.feeding.loc]}. ` : '';
  if (sel.kind === 'attack') return { text: `Кого атакует ${an(sel.predator)}? Ткни в цель`, tone: 'me' };
  if (sel.kind === 'piracy') return { text: `У кого крадёт ${an(sel.pirate)}? Ткни в цель`, tone: 'me' };
  if (sel.kind === 'intellect') return { text: `Интеллект: что ${an(sel.predator)} не заметит у ${an(sel.target)}?`, tone: 'me' };
  if (sel.kind === 'shell') return { text: 'Раковина: ткни в своё животное, которое её займёт (Esc — отмена)', tone: 'me' };
  if (sel.kind === 'plantPick') return { text: `${sel.mode === 'cover' ? 'Откуда взять убежище' : 'С какого растения есть'} ${an(sel.animal)}? (Esc — отмена)`, tone: 'me' };
  if (sel.kind === 'plantIgnore') return { text: `${pl(sel.plant)}: что ${an(sel.animal)} не заметит?`, tone: 'me' };
  if (sel.kind === 'plantAttack') return { text: `Кого атакует ${pl(sel.plant)}? Ткни в цель`, tone: 'me' };
  if (sel.kind === 'plant') return { text: `${pl(sel.id)}: выбери действие`, tone: 'me' };
  if (sel.kind === 'animal') return { text: `${an(sel.id)}: выбери действие над карточкой`, tone: 'me' };
  if (!end && !legal.some((i) => i.t === 'takeFood' || i.t === 'takePlantFood')) return { text: `${here}Твой ход: нажми на своё животное и возьми убежище`, tone: 'must' };
  if (!end) return { text: `${here}Твой ход: нажми на своё животное и возьми еду`, tone: 'must' };
  if (view.feeding.mainDone) return { text: `${here}Еда взята. Можно применить свойства или «Завершить ход»`, tone: 'me' };
  if (here) return { text: `${here}Можно ещё применить свойства здесь или «Завершить ход»`, tone: 'me' };
  return { text: 'Твой ход: нажми на своё животное — еда, охота, свойства', tone: 'me' };
}
