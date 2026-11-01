// Start menu: a game against bots (1–7, thinking or random) or the online lobby.
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { BotKind } from '@evo/bots';
import { LizardBack, TraitPic } from '../art/print';
import type { CardSet, TraitId } from '@evo/engine';
import { SetPicker, normalSets, withGambler } from './SetPicker';
import './menu.css';

export interface BotSetup {
  count: number;
  kind: BotKind;
  /** Card sets of the deck (the base one always among them). */
  sets: CardSet[];
  /** Short game: half of every kind of card. */
  short: boolean;
  /** Gambler mode: lots of Anglerfish, each guarding only itself. */
  gambler: boolean;
}

const KEY = 'evo.bots';
export function savedSetup(): BotSetup {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (v && v.count >= 1 && v.count <= 7 && (v.kind === 'heuristic' || v.kind === 'random'))
      // (older saves had a «gift» flag instead of the list of sets)
      return {
        count: v.count,
        kind: v.kind,
        sets: withGambler(normalSets(v.sets ?? (v.gift ? ['base', 'gift'] : ['base'])), v.gambler === true),
        short: v.short === true,
        gambler: v.gambler === true,
      };
  } catch {
    /* nothing saved */
  }
  return { count: 3, kind: 'heuristic', sets: ['base'], short: false, gambler: false };
}

const PARADE: TraitId[] = ['carnivorous', 'swimming', 'running', 'mimicry', 'fatTissue', 'symbiosis', 'camouflage', 'sharpVision', 'poisonous'];

export function StartMenu({ onBots, onOnline }: { onBots(s: BotSetup): void; onOnline(): void }) {
  const [setup, setSetup] = useState<BotSetup>(savedSetup);
  // the choice is remembered at once, not only when a game starts
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(setup));
    } catch {
      /* private mode */
    }
  }, [setup]);
  const start = () => onBots(setup);
  return (
    <div className="menu">
      <div className="menu-parade" aria-hidden>
        {[1, 2, 3, 4, 6].map((cid, i) => (
          <motion.div key={cid} className="menu-animal" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 + i * 0.08 }}>
            <LizardBack />
          </motion.div>
        ))}
      </div>
      <motion.h1 className="menu-title" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        Эволюция
      </motion.h1>
      <p className="menu-sub">Выводи виды, раздавай свойства, корми — и переживи соперников.</p>
      <div className="menu-icons" aria-hidden>
        {PARADE.map((t) => (
          <TraitPic key={t} trait={t} />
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
          <span>Части</span>
          <SetPicker
            sets={setup.sets}
            onChange={(sets) => setSetup({ ...setup, sets })}
            short={setup.short}
            onShort={(short) => setSetup({ ...setup, short })}
            gambler={setup.gambler}
            onGambler={(gambler) => setSetup({ ...setup, gambler, sets: withGambler(setup.sets, gambler) })}
          />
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
      <p className="menu-foot">Базовый набор, подарочные карты, «Время летать», «Континенты» и «Растения». Арт — из правил.</p>
    </div>
  );
}
