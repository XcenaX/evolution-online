// The chronicle: lines of the events already shown on the table (accumulated by the director).
import { useEffect, useRef } from 'react';
import { useDirector } from '../director/director';

export function Chronicle({ onClose }: { onClose(): void }) {
  const log = useDirector((s) => s.log);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);
  return (
    <aside className="chronicle">
      <div className="chron-head">
        <b>Летопись</b>
        <button className="btn ghost small" onClick={onClose} aria-label="Свернуть летопись">
          ✕
        </button>
      </div>
      <div className="chron-list" ref={ref}>
        {log.length === 0 && <div className="chron-empty">Пока тихо…</div>}
        {log.map((l) => (
          <div key={l.id} className={`chron-line k-${l.kind}`}>
            {l.text}
          </div>
        ))}
      </div>
    </aside>
  );
}
