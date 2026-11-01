// Players around the table: colour avatars, names, turn queue and the status word of a seat (ЭСБМ seatStatus).
import type { PlayerView } from '@evo/engine';
import { colorOf } from './layout';

export type P = PlayerView['players'][number];

/** «Ты» for me, the name for everybody else. */
export const whoName = (v: PlayerView, pid: string, me: string) => (pid === me ? 'Ты' : v.players.find((p) => p.id === pid)?.name ?? pid);

/** A colour circle with the first letter of the name (no portraits: original art only). */
export function Avatar({ v, pid, size = 40, me }: { v: PlayerView; pid: string; size?: number; me?: string }) {
  const p = v.players.find((x) => x.id === pid);
  const name = pid === me ? 'Ты' : p?.name ?? '?';
  const c = colorOf(v, pid);
  return (
    <span className="avatar" style={{ width: size, height: size, ['--pc' as string]: c, fontSize: Math.max(12, Math.round(size * 0.46)) }} aria-hidden>
      <span className="avatar-letter">{name.trim().charAt(0).toUpperCase() || '?'}</span>
      {p?.isBot && (
        <svg className="avatar-bot" viewBox="0 0 24 24" width={Math.max(12, size * 0.36)} height={Math.max(12, size * 0.36)}>
          <rect x="4" y="7" width="16" height="12" rx="3" fill="#2b1a0e" stroke="#f0dca4" strokeWidth="1.6" />
          <circle cx="9.5" cy="13" r="1.8" fill="#ffd23a" />
          <circle cx="14.5" cy="13" r="1.8" fill="#ffd23a" />
          <path d="M12 7V3.5" stroke="#f0dca4" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

export interface QueueItem {
  pid: string;
  rank: number;
  state: 'done' | 'active' | 'next';
}

/** Turn order this turn: from the first player around the table; passed players (development) are done. */
export function turnQueue(v: PlayerView): QueueItem[] {
  if (v.phase === 'gameOver') return [];
  const n = v.players.length;
  const out: QueueItem[] = [];
  const actor = v.pending ? v.pending.who : v.players[v.current]?.id;
  for (let k = 0; k < n; k++) {
    const p = v.players[(v.first + k) % n];
    const state = p.id === actor ? 'active' : v.phase === 'development' && p.passed ? 'done' : 'next';
    out.push({ pid: p.id, rank: k + 1, state });
  }
  return out;
}

export interface SeatStatus {
  key: 'active' | 'defend' | 'pass' | 'wait' | 'winner' | 'out';
  label: string;
  tip: string;
}

export function seatStatus(v: PlayerView, pid: string, actor: string | null): SeatStatus {
  const p = v.players.find((x) => x.id === pid);
  if (v.phase === 'gameOver') {
    return v.result?.winners.includes(pid)
      ? { key: 'winner', label: 'Победа', tip: 'Больше всех очков' }
      : { key: 'out', label: 'Финиш', tip: 'Игра окончена' };
  }
  if (v.pending && v.pending.who === pid)
    return v.pending.kind === 'ambush'
      ? { key: 'defend', label: 'В засаде', tip: 'Решает, напасть ли из засады на того, кто берёт еду' }
      : v.pending.kind === 'follow'
        ? { key: 'active', label: 'Прилипала', tip: 'Решает, последуют ли его Прилипалы за мигрантом' }
        : v.pending.kind === 'regenerate'
          ? { key: 'active', label: 'Регенерация', tip: 'Выбирает карту: она станет новым животным под свойствами съеденного' }
          : v.pending.kind === 'counter'
            ? { key: 'active', label: 'Контратака', tip: 'Выбирает, какое свойство растение не заметит' }
            : v.pending.kind === 'honey'
              ? { key: 'active', label: 'Медонос', tip: 'Выбирает, у кого вытянуть карту' }
              : v.pending.kind === 'growFirst'
                ? { key: 'active', label: 'Рост', tip: 'Выбирает, с какого континента начнут расти новые растения' }
                : { key: 'defend', label: 'Защищается', tip: 'На его животное напали: выбирает защиту' };
  if (actor === pid) return { key: 'active', label: 'Ходит', tip: v.phase === 'development' ? 'Выкладывает карты' : 'Кормится или охотится' };
  if (v.phase === 'development' && p?.passed) return { key: 'pass', label: 'Пас', tip: 'В этом ходу больше не выкладывает карты' };
  return { key: 'wait', label: 'Ждёт', tip: 'Ждёт своей очереди' };
}
