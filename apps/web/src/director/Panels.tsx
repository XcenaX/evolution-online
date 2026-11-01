// Big explaining panels in the middle of the table (ЭСБМ «КТО ХОДИТ ПЕРВЫМ», director/OrderShow.tsx): the start of
// a turn, the food bank roll, an attack and its outcome, the extinction, the end of the game. They live for the
// event's beat (protocol eventBeatMs) and can be skipped.
import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { FOOD_TABLE, LOCS, LOC_NAMES, TRAITS, type Animal } from '@evo/engine';
import { DieFace, Token } from '../art/bits';
import { bankRule } from '../table/Banks';
import { TraitPic } from '../art/print';
import { TraitIcon } from '../art/traits';
import { AnimalCard } from '../table/AnimalCard';
import { defenceLine } from '../table/animalInfo';
import { PlantCard } from '../table/PlantCard';
import { isPlants } from '../table/plants';
import { colorOf } from '../table/layout';
import { Avatar, whoName } from '../table/players';
import { plural } from '../text';
import { director, type Fx, type Panel } from './director';
import { screenCenter } from './dom';

type FxPanel = Extract<Fx, { kind: 'panel' }>;

function Mini({ a, p, caption }: { a: Animal; p: Panel & { labels: Record<number, string> }; caption?: string }) {
  return (
    <div className="cp-animal">
      {caption && <div className="cp-cap">{caption}</div>}
      <AnimalCard a={a} view={p.view} label={p.labels[a.id] ?? ''} size="md" mine={a.owner === p.me} still />
      <div className="cp-name" style={{ ['--pc' as string]: colorOf(p.view, a.owner) }}>
        {p.labels[a.id] ?? 'животное'}
      </div>
    </div>
  );
}

function Body({ p }: { p: Panel }): { title: string; tone: string; sub?: ReactNode; body?: ReactNode; foot?: ReactNode } {
  const who = (pid: string) => whoName(p.view, pid, p.me);
  switch (p.t) {
    case 'turn': {
      const n = p.view.players.length;
      const start = p.view.players.findIndex((x) => x.id === p.first);
      const order = Array.from({ length: n }, (_, k) => p.view.players[(start + k) % n]);
      return {
        title: p.last ? `Ход ${p.turn} — последний!` : `Ход ${p.turn}`,
        tone: p.last ? 'warn' : 'turn',
        sub: p.last ? 'Колода пуста: после этого хода — подсчёт очков' : 'Кто ходит первым — по кругу, каждый ход следующий',
        body: (
          <div className="cp-rows">
            {order.map((pl, k) => (
              <div key={pl.id} className={`cp-row ${k === 0 ? 'first' : ''} ${pl.id === p.me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(p.view, pl.id) }}>
                <span className="cp-rank">{k + 1}</span>
                <Avatar v={p.view} pid={pl.id} size={30} me={p.me} />
                <b>{who(pl.id)}</b>
                <span className="cp-note">{k === 0 ? 'ходит первым' : `${k + 1}-й`}</span>
              </div>
            ))}
          </div>
        ),
        foot: !p.last && <span>В колоде {p.view.deckCount} {plural(p.view.deckCount, 'карта', 'карты', 'карт')}</span>,
      };
    }
    case 'food': {
      const n = p.view.players.length;
      if (p.banks && isPlants(p.view))
        // the food of the continents lies on plants: only the Ocean has a bank, and no dice
        return {
          title: 'Корм Океана',
          tone: 'food',
          sub: 'В Океане нет растений: животные Океана едят из своего банка',
          body: (
            <div className="cp-dice">
              <motion.b className="cp-total" initial={{ opacity: 0, scale: 2 }} animate={{ opacity: 1, scale: 1 }}>
                {p.food}
              </motion.b>
              <Token color="red" size={38} />
            </div>
          ),
        };
      if (p.banks) {
        // Continents: one roll per location — Laurasia's coloured die, Gondwana's white ones, the Ocean's fixed tokens
        const banks = p.banks;
        const line = LOCS.map((loc) => `${LOC_NAMES[loc]} ${loc === 'ocean' ? banks.ocean : `${bankRule(n, loc).text} = ${banks[loc]}`}`).join(', ');
        return {
          title: 'Кормовая база',
          tone: 'food',
          sub: 'У каждой локации свой корм: еду берут только из банка своей локации',
          body: (
            <div className="cp-banks">
              {LOCS.map((loc, k) => {
                const dice = loc === 'ocean' ? [] : (p.diceAt?.[loc] ?? []);
                const bonus = bankRule(n, loc).bonus;
                return (
                  <div key={loc} className={`cp-bank loc-${loc}`}>
                    <div className="cp-bank-name">{LOC_NAMES[loc]}</div>
                    <div className="cp-bank-roll">
                      {dice.map((d, i) => (
                        <motion.span key={i} initial={{ rotate: -540, y: -40, scale: 0.3 }} animate={{ rotate: 0, y: 0, scale: 1 }} transition={{ duration: 0.7, delay: k * 0.25 + i * 0.1, ease: 'easeOut' }}>
                          <DieFace value={d} size={44} tone={loc === 'laurasia' ? 'red' : 'light'} />
                        </motion.span>
                      ))}
                      {loc !== 'ocean' && bonus > 0 && <span className="cp-plus">+ {bonus}</span>}
                      {loc === 'ocean' && <span className="cp-bank-fixed">всегда</span>}
                    </div>
                    <motion.b className="cp-bank-total" initial={{ opacity: 0, scale: 2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 + k * 0.25 }}>
                      {banks[loc]}
                      <Token color="red" size={22} />
                    </motion.b>
                  </div>
                );
              })}
            </div>
          ),
          foot: (
            <span className="cp-formula">
              {n} {plural(n, 'игрок', 'игрока', 'игроков')}: {line}
            </span>
          ),
        };
      }
      const [k, bonus] = FOOD_TABLE[n] ?? [p.dice.length, p.food - p.dice.reduce((s, d) => s + d, 0)];
      return {
        title: 'Кормовая база',
        tone: 'food',
        sub: 'Бросок кубиков: столько красных фишек еды на всех',
        body: (
          <div className="cp-dice">
            {p.dice.map((d, i) => (
              <motion.span key={i} initial={{ rotate: -540, y: -40, scale: 0.3 }} animate={{ rotate: 0, y: 0, scale: 1 }} transition={{ duration: 0.7, delay: i * 0.1, ease: 'easeOut' }}>
                <DieFace value={d} size={64} />
              </motion.span>
            ))}
            {bonus > 0 && <span className="cp-plus">+ {bonus}</span>}
            <motion.b className="cp-total" initial={{ opacity: 0, scale: 2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 }}>
              = {p.food}
            </motion.b>
          </div>
        ),
        foot: (
          <span className="cp-formula">
            {n} {plural(n, 'игрок', 'игрока', 'игроков')}: {k} {plural(k, 'кубик', 'кубика', 'кубиков')}
            {bonus > 0 ? ` + ${bonus}` : ''} = {p.food}
          </span>
        ),
      };
    }
    case 'attack': {
      const def = defenceLine(p.target);
      return {
        title: p.via === 'ambush' ? 'Атака из засады!' : p.via === 'anglerfish' ? 'Удильщик атакует!' : 'Атака!',
        tone: 'hunt',
        sub: `${p.labels[p.predator.id] ?? 'Хищник'} нападает на ${p.labels[p.target.id] ?? 'животное'}`,
        body: (
          <div className="cp-duel">
            <Mini a={p.predator} p={p} caption="Хищник" />
            <span className="cp-vs">
              <TraitPic trait="carnivorous" className="cp-fangs" />
            </span>
            <Mini a={p.target} p={p} caption="Жертва" />
          </div>
        ),
        foot: <span className={def ? 'cp-def' : ''}>{def ?? 'Защиты нет — спастись нечем'}</span>,
      };
    }
    case 'plantAttack': {
      const def = defenceLine(p.target);
      const who = p.labels[p.target.id] ?? 'животное';
      return {
        title: p.counter ? 'Контратака!' : 'Растение нападает!',
        tone: 'hunt',
        sub: p.counter ? `${p.name} бьёт ${who}: еда на нём не даётся даром` : `${p.name} нападает на ${who}`,
        body: (
          <div className="cp-duel">
            <div className="cp-animal">
              <div className="cp-cap">Хищное</div>
              <PlantCard plant={p.plant} view={p.view} still />
            </div>
            <span className="cp-vs">
              <TraitPic trait="carnivorous" className="cp-fangs" />
            </span>
            <Mini a={p.target} p={p} caption="Жертва" />
          </div>
        ),
        foot: <span className={def ? 'cp-def' : ''}>{p.ignore ? `«${TRAITS[p.ignore].name}» не в счёт` : (def ?? 'Защиты нет — спастись нечем')}</span>,
      };
    }
    case 'ambush':
      return {
        title: 'Засада!',
        tone: 'ambush',
        sub: `${p.labels[p.target.id] ?? 'Животное'} берёт еду — а ${p.labels[p.predator.id] ?? 'хищник'} уже тут как тут`,
        body: (
          <div className="cp-duel">
            <Mini a={p.predator} p={p} caption="Из засады" />
            <span className="cp-vs">
              <TraitPic trait="ambush" className="cp-fangs" />
            </span>
            <Mini a={p.target} p={p} caption="Берёт еду" />
          </div>
        ),
        foot: <span>Съест — фишка останется в кормовой базе. Норное и Раковина не спасают</span>,
      };
    case 'angler':
      return {
        title: 'Удильщик!',
        tone: 'angler',
        sub: `${p.labels[p.angler.id] ?? 'Животное'} оказалось Удильщиком и бросается на ${p.labels[p.predator.id] ?? 'хищника'}`,
        body: (
          <div className="cp-duel">
            <Mini a={p.angler} p={p} caption="Удильщик" />
            <span className="cp-vs">
              <TraitPic trait="anglerfish" className="cp-fangs" />
            </span>
            <Mini a={p.predator} p={p} caption="Был охотником" />
          </div>
        ),
        foot: <span>Атака сорвалась: хищник остаётся голодным и больше в этот ход не охотится</span>,
      };
    case 'outcome': {
      const t = p.labels[p.target.id] ?? 'животное';
      const res = {
        eaten: { title: 'Съедено!', tone: 'hunt', sub: p.plant ? `${p.plantName} съедает ${t} и получает 2 красные фишки` : `${p.predator ? p.labels[p.predator.id] : 'Хищник'} съедает ${t} и получает 2 синие фишки` },
        escaped: { title: 'Убежало!', tone: 'good', sub: `Выпало ${p.roll}: ${t} спасается бегством` },
        caught: { title: 'Не убежало', tone: 'hunt', sub: `Выпало ${p.roll}, а нужно 4–6` },
        tail: { title: 'Хвост отброшен!', tone: 'good', sub: `${t} сбрасывает «${p.trait ? TRAITS[p.trait].name : 'свойство'}» и выживает. Хищнику — 1 синяя` },
        mimicry: { title: 'Мимикрия!', tone: 'trait', sub: `Атака переходит с ${t} на ${p.to ? p.labels[p.to.id] : 'другое животное'}` },
        shell: { title: 'В раковине!', tone: 'good', sub: `${t} прячется: не съедено, но до конца хода не получит еду. Хищник больше не охотится` },
        ink: { title: 'Чернильное облако!', tone: 'good', sub: `${t} уходит в чернилах. Хищник может попробовать снова в свой следующий ход` },
      }[p.result];
      return {
        ...res,
        body: (
          <div className="cp-duel small">
            {p.result === 'eaten' && p.predator && <Mini a={p.predator} p={p} />}
            {p.result === 'eaten' && p.plant && <PlantCard plant={p.plant} view={p.view} still />}
            {p.result === 'eaten' && <span className="cp-vs">➜</span>}
            <div className={p.result === 'eaten' ? 'cp-gone' : ''}>
              <Mini a={p.target} p={p} />
            </div>
            {p.result === 'mimicry' && p.to && (
              <>
                <span className="cp-vs">➜</span>
                <Mini a={p.to} p={p} />
              </>
            )}
          </div>
        ),
      };
    }
    case 'extinction': {
      const shown = p.dead.slice(0, 8);
      return {
        title: 'Вымирание',
        tone: 'warn',
        sub: p.dead.length ? `Не доживут до утра: ${p.dead.length}` : 'Все сыты — никто не вымирает',
        body: p.dead.length ? (
          <div className="cp-rows two">
            {shown.map((d) => (
              <div key={d.animal.id} className="cp-row" style={{ ['--pc' as string]: colorOf(p.view, d.animal.owner) }}>
                <span className="cp-dot" />
                <b>{p.labels[d.animal.id] ?? 'животное'}</b>
                <span className={`cp-reason ${d.reason}`}>
                  {d.reason === 'poison' ? (
                    <>
                      <TraitIcon trait="poisonous" size={14} color="currentColor" /> яд
                    </>
                  ) : (
                    'голод'
                  )}
                </span>
              </div>
            ))}
            {p.dead.length > shown.length && <div className="cp-more">и ещё {p.dead.length - shown.length}</div>}
          </div>
        ) : undefined,
        foot: <span>{isPlants(p.view) ? 'Голодные и отравленные погибают. Еда на растениях остаётся' : 'Остатки корма пропадают. Голодные и отравленные погибают'}</span>,
      };
    }
    case 'end': {
      const r = p.view.result;
      const rows = r ? [...r.scores].sort((a, b) => b.total - a.total || b.discard - a.discard) : [];
      const won = p.winners.includes(p.me);
      return {
        title: won ? 'Твой вид победил!' : 'Игра окончена',
        tone: 'end',
        sub: won ? 'Естественный отбор на твоей стороне' : `Побеждает ${p.winners.map(who).join(', ')}`,
        body: (
          <div className="cp-rows">
            {rows.map((x, k) => (
              <div key={x.pid} className={`cp-row ${p.winners.includes(x.pid) ? 'first' : ''} ${x.pid === p.me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(p.view, x.pid) }}>
                <span className="cp-rank">{k + 1}</span>
                <Avatar v={p.view} pid={x.pid} size={30} me={p.me} />
                <b>{who(x.pid)}</b>
                <span className="cp-note">
                  {x.animals}×2 + {x.traits}
                  {x.bonus ? ` + ${x.bonus}` : ''}
                  {x.ocean ? ` + ${x.ocean} океан` : ''}
                </span>
                <span className="cp-score">★ {x.total}</span>
              </div>
            ))}
          </div>
        ),
      };
    }
  }
}

export function CenterPanel({ f }: { f: FxPanel }) {
  const c = screenCenter();
  const w = Math.min(660, innerWidth - 20);
  const x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, c.x));
  const y = Math.max(200, Math.min(innerHeight - 200, c.y));
  const b = Body({ p: f.panel });
  return (
    <motion.div
      className={`cpanel tone-${b.tone}`}
      style={{ left: x, top: y, width: w }}
      initial={{ opacity: 0, scale: 0.85, x: '-50%', y: '-50%' }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.85, 1, 1, 0.97], x: '-50%', y: '-50%' }}
      transition={{ duration: f.ms / 1000, times: [0, 0.1, 0.9, 1] }}
    >
      <div className="cp-title">{b.title}</div>
      {b.sub && <div className="cp-sub">{b.sub}</div>}
      {b.body}
      <div className="cp-foot">
        {b.foot}
        <button className="cp-skip" onClick={() => director.skip()}>
          Пропустить ›
        </button>
      </div>
    </motion.div>
  );
}
