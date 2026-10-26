// Start menu: a game against bots (1–7, thinking or random) or the online lobby.
import { useState } from 'react';
import { motion } from 'motion/react';
import type { BotKind } from '@evo/bots';
import { AnimalArt } from '../art/animals';
import { TraitIcon } from '../art/traits';
import type { TraitId } from '@evo/engine';
import './menu.css';

export interface BotSetup {
  count: number;
  kind: BotKind;
  /** Add the 18 gift-set cards. */
  gift?: boolean;
}

const KEY = 'evo.bots';
export function savedSetup(): BotSetup {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (v && v.count >= 1 && v.count <= 7 && (v.kind === 'heuristic' || v.kind === 'random')) return v;
  } catch {
    /* nothing saved */
  }
  return { count: 3, kind: 'heuristic' };
}

const PARADE: TraitId[] = ['carnivorous', 'swimming', 'running', 'mimicry', 'fatTissue', 'symbiosis', 'camouflage', 'sharpVision', 'poisonous'];

export function StartMenu({ onBots, onOnline }: { onBots(s: BotSetup): void; onOnline(): void }) {
  const [setup, setSetup] = useState<BotSetup>(savedSetup);
  const start = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(setup));
    } catch {
      /* private mode */
    }
    onBots(setup);
  };
  return (
    <div className="menu">
      <div className="menu-parade" aria-hidden>
        {[1, 2, 3, 4, 6].map((cid, i) => (
          <motion.div key={cid} className="menu-animal" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 + i * 0.08 }}>
            <AnimalArt cid={cid} className="a-svg" />
          </motion.div>
        ))}
      </div>
      <motion.h1 className="menu-title" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        Эволюция
      </motion.h1>
      <p className="menu-sub">Выводи виды, раздавай свойства, корми — и переживи соперников.</p>
      <div className="menu-icons" aria-hidden>
        {PARADE.map((t) => (
          <TraitIcon key={t} trait={t} size={22} />
        ))}
      </div>

      <div className="menu-card">
        <div className="menu-card-title">Играть с ботами</div>
        <div className="menu-field">
          <span>Соперников</span>
          <div className="seg">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button key={n} className={n === setup.count ? 'on' : ''} onClick={() => setSetup({ ...setup, count: n })}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="menu-field">
          <span>Боты</span>
          <div className="seg">
            <button className={setup.kind === 'heuristic' ? 'on' : ''} onClick={() => setSetup({ ...setup, kind: 'heuristic' })}>
              думающие
            </button>
            <button className={setup.kind === 'random' ? 'on' : ''} onClick={() => setSetup({ ...setup, kind: 'random' })}>
              случайные
            </button>
          </div>
        </div>
        <div className="menu-field">
          <span>Карты</span>
          <div className="seg">
            <button className={!setup.gift ? 'on' : ''} onClick={() => setSetup({ ...setup, gift: false })}>
              база
            </button>
            <button className={setup.gift ? 'on' : ''} onClick={() => setSetup({ ...setup, gift: true })} title="Пугливое, r-Стратегия, Теплокровность">
              + подарочные
            </button>
          </div>
        </div>
        <button className="btn gold big" onClick={start}>
          Начать партию
        </button>
      </div>

      <div className="menu-card">
        <div className="menu-card-title">Онлайн</div>
        <p className="menu-note">Комната с друзьями по ссылке.</p>
        <button className="btn big" onClick={onOnline}>
          Онлайн
        </button>
      </div>
      <p className="menu-foot">Базовый набор (84 карты) и 18 подарочных карт. Арт временный.</p>
    </div>
  );
}
