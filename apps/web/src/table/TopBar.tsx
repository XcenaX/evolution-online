// Top bar: turn and phase track, playback speed / skip, chronicle toggle, exit.
import type { PlayerView } from '@evo/engine';
import { director, useDirector, type PhaseShown, type Speed } from '../director/director';
import { PhaseIcon } from './Center';

const STEPS: { id: PhaseShown; name: string }[] = [
  { id: 'development', name: 'Развитие' },
  { id: 'feeding', name: 'Питание' },
  { id: 'extinction', name: 'Вымирание' },
];

export function TopBar(props: { view: PlayerView; phase: PhaseShown; logOpen: boolean; onLog(): void; onExit(): void; phone: boolean }) {
  const speed = useDirector((s) => s.speed);
  const playing = useDirector((s) => s.playing);
  const queued = useDirector((s) => s.queued);
  const ph = props.phase === 'food' ? 'feeding' : props.phase;
  return (
    <header className="topbar">
      <span className="tb-logo">Эволюция</span>
      <span className="tb-turn">
        Ход <b>{props.view.turn}</b>
        {props.view.lastTurn && props.view.phase !== 'gameOver' && <em> · последний</em>}
      </span>
      <span className="tb-steps">
        {STEPS.map((s) => (
          <span key={s.id} className={`tb-step ${ph === s.id ? 'on' : ''}`}>
            <PhaseIcon phase={s.id} size={16} />
            {!props.phone && <span>{s.name}</span>}
          </span>
        ))}
      </span>
      <span className="tb-gap" />
      <span className="tb-speed" data-tip="Скорость показа ходов">
        {([1, 2, 4] as Speed[]).map((x) => (
          <button key={x} className={`tb-btn ${speed === x ? 'on' : ''}`} onClick={() => director.setSpeed(x)}>
            ×{x}
          </button>
        ))}
      </span>
      <button className="tb-btn skip" disabled={!playing} onClick={() => director.skip()} data-tip="Показать всё сразу">
        {props.phone ? '⏭' : 'Пропустить'}
        {playing && queued > 0 && <small> {queued}</small>}
      </button>
      <button className={`tb-btn ${props.logOpen ? 'on' : ''}`} onClick={props.onLog} data-tip="Летопись">
        {props.phone ? '☰' : 'Летопись'}
      </button>
      <button className="tb-btn exit" onClick={props.onExit} data-tip="Выйти в меню">
        ✕
      </button>
    </header>
  );
}
