// An opponent around the table: name plate, hand and discard counters, their animals (compact, face down).
import type { Animal, Cid, PlayerView } from '@evo/engine';
import { CardBack } from '../art/animals';
import { useDirector } from '../director/director';
import { AnimalCard, type TargetState } from './AnimalCard';
import { colorOf } from './layout';
import { plural } from '../text';
import { SCORE_TIP, liveScore } from './score';

export function Seat(props: {
  view: PlayerView;
  pid: string;
  active: boolean;
  targetOf: (a: Animal) => TargetState;
  onAnimal: (a: Animal) => void;
  side?: boolean;
  /** Few opponents: show their animals full size. */
  roomy?: boolean;
}) {
  const { view, pid } = props;
  const p = view.players.find((x) => x.id === pid)!;
  const labels = useDirector((s) => s.labels);
  const first = view.players[view.first]?.id === pid;
  const color = colorOf(view, pid);
  return (
    <div className={`seat ${props.active ? 'active' : ''} ${props.side ? 'side' : ''}`} data-seat={pid} style={{ ['--pc' as string]: color }}>
      <div className="seat-head">
        <span className="seat-dot" />
        <b className="seat-name" title={p.name}>
          {p.name}
        </b>
        {first && view.phase !== 'gameOver' && (
          <span className="seat-first" data-tip="Первый игрок в этом ходу">
            1
          </span>
        )}
        {p.passed && view.phase === 'development' && <span className="seat-pass">пас</span>}
        <span className="seat-gap" />
        <span className="seat-score" data-tip={SCORE_TIP}>
          ★ {liveScore(view, pid)}
        </span>
        <span className="seat-hand" data-seat-hand={pid} data-tip={`В руке ${p.handCount} ${plural(p.handCount, 'карта', 'карты', 'карт')}`}>
          <span className="mini-backs">
            {Array.from({ length: Math.min(3, p.handCount) }, (_, i) => (
              <span key={i} className="mini-back" style={{ ['--i' as string]: i }}>
                <CardBack className="card-back-svg" />
              </span>
            ))}
          </span>
          <b>{p.handCount}</b>
        </span>
        <span className="seat-discard" data-discard={pid} data-tip={`Сброс: ${p.discardCount}`}>
          <span className="discard-ico">⌫</span>
          {p.discardCount}
        </span>
      </div>
      <div className="seat-animals" data-animals={pid}>
        {p.animals.map((id: Cid) => {
          const a = view.animals[id];
          if (!a) return null;
          return <AnimalCard key={id} a={a} view={view} label={labels[id] ?? ''} compact={!props.roomy} target={props.targetOf(a)} onClick={() => props.onAnimal(a)} />;
        })}
        {p.animals.length === 0 && <span className="seat-empty">нет животных</span>}
      </div>
    </div>
  );
}
