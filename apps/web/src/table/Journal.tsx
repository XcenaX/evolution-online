// The journal: a parchment drawer over the table under the top bar (ЭСБМ Chat, tab «Игра»). Closed by default;
// lines are the events already shown on the table (accumulated by the director).
import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useDirector } from '../director/director';

export function Journal({ onClose }: { onClose(): void }) {
  const log = useDirector((s) => s.log);
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [log.length]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <motion.aside className="journal panel-parchment" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.18 }}>
      <div className="journal-tabs">
        <span className="journal-tab on">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden>
            <path d="M6 3h10l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          </svg>
          Ход игры
        </span>
        <button className="journal-close" onClick={onClose} aria-label="Закрыть журнал">
          ✕
        </button>
      </div>
      <div
        className="journal-list"
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {log.length === 0 && <div className="journal-empty">Здесь появится всё, что происходит за столом.</div>}
        {log.map((l) => (
          <div key={l.id} className={`journal-line k-${l.kind}`}>
            {l.text}
          </div>
        ))}
      </div>
    </motion.aside>
  );
}
