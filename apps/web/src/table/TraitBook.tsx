// «?»: the reference of every trait — icon, name, extra food, pair / hostile marks and the full text.
import { useEffect } from 'react';
import { motion } from 'motion/react';
import { SETS, TRAITS, type CardSet, type TraitDef } from '@evo/engine';
import { TRAIT_COLOR, TraitIcon } from '../art/traits';

const BASICS = [
  'Животное без свойств ест 1 еду. Каждое свойство с «+1» / «+2» добавляет к этому.',
  'Голодное к фазе вымирания животное погибает. Жир (жёлтые фишки) не считается едой, пока его не потратили.',
  'Очки в конце: 2 за животное, 1 за свойство, плюс «+» свойств.',
];

export function TraitBook({ onClose, sets }: { onClose(): void; sets: CardSet[] }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const all = Object.values(TRAITS);
  const groups = (['base', 'gift'] as CardSet[]).map((s) => ({ set: s, list: all.filter((t) => t.set === s), on: sets.includes(s) }));
  return (
    <motion.div className="modal-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="book panel-parchment" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Справочник свойств">
        <button className="book-close" onClick={onClose} aria-label="Закрыть">
          ✕
        </button>
        <h2 className="book-title">Справочник свойств</h2>
        <ul className="book-basics">
          {BASICS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {groups.map((g) => (
          <section key={g.set} className={`book-group ${g.on ? '' : 'off'}`}>
            <h3>
              {SETS[g.set]} {!g.on && <small>— не в этой партии</small>}
            </h3>
            <div className="book-grid">
              {g.list.map((t) => (
                <Entry key={t.id} t={t} />
              ))}
            </div>
          </section>
        ))}
      </motion.div>
    </motion.div>
  );
}

function Entry({ t }: { t: TraitDef }) {
  return (
    <div className="book-entry" style={{ ['--tc' as string]: TRAIT_COLOR[t.id] }}>
      <span className="book-icon">
        <TraitIcon trait={t.id} size={26} />
      </span>
      <div>
        <div className="book-name">
          {t.name}
          {t.food > 0 && <span className="book-food">+{t.food} еды</span>}
          {t.pair && <span className="book-tag">парное</span>}
          {t.hostile && <span className="book-tag">на чужое</span>}
          {t.anyOwner && <span className="book-tag">на любое</span>}
        </div>
        <div className="book-text">{t.text}</div>
      </div>
    </div>
  );
}
