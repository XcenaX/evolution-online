// The big status line of the top bar (ЭСБМ StatusBlock): what I must do now, or what is happening on the table.
import { CARD_DEFS, TRAITS, pendingAttack, type Cid, type GameEvent, type Intent, type PlayerView } from '@evo/engine';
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
}): Status {
  const { view, legal, sel, me, idle } = a;
  const who = (pid: string) => (pid === me ? 'Ты' : view.players.find((p) => p.id === pid)?.name ?? pid);
  const an = (cid: Cid) => a.labels[cid] ?? 'животное';
  if (!idle) {
    if (!a.current) return { text: 'Смотрим…', tone: 'watch' };
    const line = describe(a.current, { who, an });
    return { text: line?.text ?? 'Смотрим…', tone: 'watch' };
  }
  if (view.phase === 'gameOver') {
    const w = view.result?.winners ?? [];
    return { text: w.includes(me) ? 'Игра окончена — твой вид победил!' : `Игра окончена. Победа: ${w.map(who).join(', ')}`, tone: 'end' };
  }
  if (!legal.length) {
    if (view.pending)
      return {
        text: view.pending.kind === 'defense' ? `${who(view.pending.who)} решает, как защитить ${an(view.pending.attack.target)}…` : `${who(view.pending.who)} решает, напасть ли из засады…`,
        tone: 'wait',
      };
    const cur = view.players[view.current]?.id;
    return { text: `${view.phase === 'development' ? 'Развитие' : 'Питание'}: ходит ${cur ? who(cur) : '…'}`, tone: 'wait' };
  }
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
    if (sel.kind === 'card') return { text: 'Как сыграть карту? Животным или одним из свойств', tone: 'me' };
    return { text: 'Твой ход: сыграй карту из руки — животным или свойством. Или «Пас»', tone: 'me' };
  }
  // feeding
  const end = legal.find((i) => i.t === 'endTurn');
  if (sel.kind === 'attack') return { text: `Кого атакует ${an(sel.predator)}? Ткни в цель`, tone: 'me' };
  if (sel.kind === 'piracy') return { text: `У кого крадёт ${an(sel.pirate)}? Ткни в цель`, tone: 'me' };
  if (sel.kind === 'intellect') return { text: `Интеллект: что ${an(sel.predator)} не заметит у ${an(sel.target)}?`, tone: 'me' };
  if (sel.kind === 'shell') return { text: 'Раковина: ткни в своё животное, которое её займёт (Esc — отмена)', tone: 'me' };
  if (sel.kind === 'animal') return { text: `${an(sel.id)}: выбери действие над карточкой`, tone: 'me' };
  if (!end) return { text: 'Твой ход: нажми на своё животное и возьми еду', tone: 'must' };
  if (view.feeding.mainDone) return { text: 'Еда взята. Можно применить свойства или «Завершить ход»', tone: 'me' };
  return { text: 'Твой ход: нажми на своё животное — еда, охота, свойства', tone: 'me' };
}
