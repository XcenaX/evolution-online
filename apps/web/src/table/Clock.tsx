// Online: the move clock (the server plays the move with a bot when it runs out), notices and the connection state.
import { useEffect, useState } from 'react';
import type { GameSource, SourceStatus } from '../source/types';

/** A server deadline tied to the browser's monotonic clock at receipt (wall-clock jumps do not matter). */
export interface MoveClock {
  pid: string;
  deadlineAt: number;
  serverNow: number;
  receivedAt: number;
  /** Time left when the clock was first seen (the bar is relative to it). */
  total: number;
}

export function useSourceStatus(source: GameSource) {
  const [status, setStatus] = useState<SourceStatus | null>(null);
  const [clock, setClock] = useState<MoveClock | null>(null);
  useEffect(() => {
    if (!source.onStatus) return;
    return source.onStatus((s) => {
      setStatus(s);
      const t = s.turn;
      setClock((old) =>
        !t
          ? null
          : old && old.pid === t.pid && old.deadlineAt === t.deadlineAt
            ? old
            : { ...t, receivedAt: performance.now(), total: Math.max(1000, t.deadlineAt - t.serverNow) },
      );
    });
  }, [source]);
  return { status, clock };
}

const leftOf = (c: MoveClock) => Math.max(0, c.deadlineAt - (c.serverNow + (performance.now() - c.receivedAt)));

/** Seconds left on the move clock, with a bar that turns yellow and red near the end. */
export function ClockBar({ clock, mine }: { clock: MoveClock; mine: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(h);
  }, [clock]);
  const left = leftOf(clock);
  // the clock starts after the animation of what just happened: until then it is full
  const frac = Math.min(1, left / clock.total);
  const secs = Math.ceil(left / 1000);
  const label = secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : `${secs} с`;
  const level = left < 10_000 ? 'crit' : left < 25_000 ? 'warn' : '';
  return (
    <div
      className={`clock ${level} ${mine ? 'mine' : ''}`}
      role="timer"
      data-tip={mine ? 'Не успеете — за вас походит бот' : 'Время на ход'}
      aria-label={`Осталось ${label}`}
    >
      <span className="clock-ico" aria-hidden>
        ⏱
      </span>
      <span className="clock-bar">
        <span className="clock-fill" style={{ width: `${frac * 100}%` }} />
      </span>
      <span className="clock-label">{label}</span>
    </div>
  );
}

/** Room notices pop up over the table for a few seconds. */
export function NoticeToast({ notice }: { notice: SourceStatus['notice'] }) {
  const [shown, setShown] = useState<SourceStatus['notice']>(null);
  useEffect(() => {
    // the source passes only notices that arrived while the table is open
    if (!notice) return;
    setShown(notice);
    const t = setTimeout(() => setShown(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  if (!shown) return null;
  return (
    <div className="notice-toast" role="status">
      {shown.text}
    </div>
  );
}
