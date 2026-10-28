// Final table: places, points by animals / traits / food bonus, and every surviving animal's worth.
import { useState } from 'react';
import { motion } from 'motion/react';
import { TRAITS, isOff, type PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { AnimalCard } from './AnimalCard';
import { colorOf } from './layout';
import { SetTags } from '../menu/SetPicker';

export function GameOver({ view, onClose, onRestart, onExit }: { view: PlayerView; onClose(): void; onRestart?: () => void; onExit(): void }) {
  const r = view.result!;
  const me = useDirector((s) => s.me);
  const labels = useDirector((s) => s.labels);
  const [open, setOpen] = useState<string | null>(r.winners[0] ?? null);
  const name = (pid: string) => (pid === me ? 'Ты' : view.players.find((p) => p.id === pid)?.name ?? pid);
  const rows = [...r.scores].sort((a, b) => b.total - a.total || b.discard - a.discard);
  const won = r.winners.includes(me);
  // Continents: a column for the Ocean (+1 per animal there)
  const ocean = r.scores.some((x) => x.ocean !== undefined);
  return (
    <motion.div className="modal-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div className="modal gameover panel-wood" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }}>
        <div className="go-title">{won ? 'Твой вид победил!' : `Победа: ${r.winners.map(name).join(', ')}`}</div>
        <div className="go-sub">{won ? 'Естественный отбор на твоей стороне' : 'Эволюция бывает жестока. Ещё партию?'}</div>
        <div className="go-sets">
          <SetTags sets={view.sets ?? ['base']} short={!!view.short} gambler={!!view.gambler} />
        </div>
        <div className="go-table-wrap">
          <table className="go-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Игрок</th>
                <th data-tip="2 очка за каждое выжившее животное">Животные</th>
                <th data-tip="1 очко за каждое свойство">Свойства</th>
                <th data-tip="Доп. потребность в еде: свойства с «+1» / «+2» на шапке (Хищник, Большой, Интеллект, Трематода… Паразит +2)">Бонус</th>
                {ocean && <th data-tip="Континенты: +1 за каждое животное в Океане">Океан</th>}
                <th>Итого</th>
                <th data-tip="При равенстве очков побеждает тот, у кого больше сброс">Сброс</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={x.pid} className={`${r.winners.includes(x.pid) ? 'win' : ''} ${open === x.pid ? 'open' : ''}`} onClick={() => setOpen(open === x.pid ? null : x.pid)}>
                  <td>{i + 1}</td>
                  <td>
                    <span className="go-dot" style={{ background: colorOf(view, x.pid) }} /> {name(x.pid)}
                    {r.winners.includes(x.pid) && ' 🏆'}
                  </td>
                  <td>
                    {x.animals} <small>×2 = {x.animals * 2}</small>
                  </td>
                  <td>{x.traits}</td>
                  <td>{x.bonus}</td>
                  {ocean && <td>{x.ocean ? `+${x.ocean}` : 0}</td>}
                  <td>
                    <b>{x.total}</b>
                  </td>
                  <td>{x.discard}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {open && <Breakdown view={view} pid={open} labels={labels} title={name(open)} />}
        <div className="go-buttons">
          {onRestart && (
            <button className="btn gold big" onClick={onRestart}>
              Ещё партию
            </button>
          )}
          <button className="btn" onClick={onClose}>
            К столу
          </button>
          <button className="btn ghost" onClick={onExit}>
            В меню
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Breakdown({ view, pid, labels, title }: { view: PlayerView; pid: string; labels: Record<number, string>; title: string }) {
  const p = view.players.find((x) => x.id === pid);
  if (!p) return null;
  return (
    <div className="go-break">
      <div className="go-break-title">{title}: кто выжил</div>
      {p.animals.length === 0 && <div className="go-none">Никого не осталось…</div>}
      <div className="go-animals">
        {p.animals.map((id) => {
          const a = view.animals[id];
          if (!a) return null;
          const links = view.links.filter((l) => l.a === id);
          // (a Trematode adds +1 to each animal of its pair; a trait under a Neoplasm brings no «+N»)
          const bonus = a.traits.reduce((s, t) => s + (isOff(a, t.cid) ? 0 : TRAITS[t.trait].food), 0) + (a.pairNeed ?? 0);
          const sea = a.loc === 'ocean' ? 1 : 0;
          const pts = 2 + a.traits.length + links.length + bonus + sea;
          // the survivor as on the table: its card with every trait named, and what it brought
          return (
            <div key={id} className="go-animal">
              <AnimalCard a={a} view={view} label={labels[id] ?? ''} size="sm" still />
              <b className="go-pts" data-tip={`2 за животное + ${a.traits.length + links.length} за свойства${bonus ? ` + ${bonus} за доп. потребность в еде` : ''}${sea ? ' + 1 за Океан' : ''}`}>
                +{pts}
              </b>
              {sea > 0 && <span className="go-ocean">+1 Океан</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
