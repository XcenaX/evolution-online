// Top bar (ЭСБМ TopBar): «Ход N · Фаза», the big status line, mini plates of the players with ★, the trait
// reference «?», the ⚙ menu (playback speed), exit with a confirmation and the big yellow «ЖУРНАЛ».
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { PlayerView } from '@evo/engine';
import { director, useDirector, type PhaseShown, type Speed } from '../director/director';
import { PHASE_SHORT } from './Center';
import { ClockBar, type MoveClock } from './Clock';
import { colorOf } from './layout';
import { Avatar, whoName } from './players';
import { liveScore } from './score';
import type { Status } from './status';
import { inviteLink } from '../online/session';

/** Small dropdown: closes on an outside click / Escape (ЭСБМ Menu). */
function Menu({ label, title, children, cls = '' }: { label: ReactNode; title: string; children: (close: () => void) => ReactNode; cls?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="tb-menu" ref={ref}>
      <button className={`tb-icon ${cls} ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} title={title}>
        {label}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="tb-drop panel" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}>
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SettingsMenu({ close }: { close: () => void }) {
  const speed = useDirector((s) => s.speed);
  const playing = useDirector((s) => s.playing);
  return (
    <div className="tb-settings">
      <div className="tb-set-title">Скорость показа ходов</div>
      <div className="seg">
        {([1, 2, 4] as Speed[]).map((x) => (
          <button key={x} className={speed === x ? 'on' : ''} onClick={() => director.setSpeed(x)}>
            ×{x}
          </button>
        ))}
      </div>
      <small className="dim">×1 — как задумано; быстрее — если хочется проверить что-то</small>
      <button
        className="btn secondary small"
        disabled={!playing}
        onClick={() => {
          director.skip();
          close();
        }}
      >
        Пропустить анимации
      </button>
    </div>
  );
}

/** «Стол CODE»: a click copies the invite link (ЭСБМ tb-code). */
function TableCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="tb-code brass"
      title="Скопировать ссылку-приглашение"
      onClick={() => {
        navigator.clipboard?.writeText(inviteLink(code)).then(
          () => setCopied(true),
          () => setCopied(false),
        );
        setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? 'Скопировано!' : `Стол ${code}`}
    </button>
  );
}

export function TopBar(props: {
  view: PlayerView;
  phase: PhaseShown;
  status: Status;
  me: string;
  phone: boolean;
  clock?: MoveClock | null;
  /** Online: the room code. */
  code?: string;
  journalOpen: boolean;
  unread: number;
  onJournal(): void;
  onBook(): void;
  onExit(): void;
}) {
  const { view, me } = props;
  const ph = PHASE_SHORT[props.phase];
  return (
    <header className={`topbar panel-wood ${props.phone ? 'narrow' : ''}`}>
      {props.code && !props.phone && <TableCode code={props.code} />}
      <div className={`tb-status tone-${props.status.tone}`} role="status" aria-live="polite">
        <div className="tb-round">
          <span>Ход {view.turn}</span>
          <span>{ph}</span>
        </div>
        <div className="tb-phase">{props.status.text}</div>
        {props.clock && view.phase !== 'gameOver' && (
          <div className="tb-timer">
            <ClockBar clock={props.clock} mine={props.clock.pid === me} />
          </div>
        )}
      </div>
      <span className="spacer" />
      {!props.phone && (
        <div className="tb-medals" aria-label="Очки игроков">
          <span className="tb-medals-title" data-tip="Очки, если все животные доживут до конца">
            ★<small>очки</small>
          </span>
          {view.players.map((p) => (
            <span key={p.id} className={`tb-medal ${p.id === me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(view, p.id) }} data-tip={`${whoName(view, p.id, me)}: ${liveScore(view, p.id)} очков`}>
              <Avatar v={view} pid={p.id} size={26} me={me} />
              <span className="tb-medal-n">{liveScore(view, p.id)}</span>
            </span>
          ))}
        </div>
      )}
      <button className="tb-icon" onClick={props.onBook} title="Справочник свойств">
        ?
      </button>
      <Menu label="⚙" title="Настройки">
        {(close) => <SettingsMenu close={close} />}
      </Menu>
      <Menu label="⇥" title="Выйти из-за стола" cls="exit">
        {(close) => (
          <div className="tb-leave">
            <div>Выйти из-за стола?</div>
            <small className="dim">{view.phase === 'gameOver' ? 'Партия окончена' : 'Партия будет потеряна'}</small>
            <div className="tb-leave-btns">
              <button className="btn small" onClick={props.onExit}>
                Выйти
              </button>
              <button className="btn secondary small" onClick={close}>
                Остаться
              </button>
            </div>
          </div>
        )}
      </Menu>
      <button className={`journal-toggle ${props.journalOpen ? 'on' : ''} ${props.unread > 0 && !props.journalOpen ? 'has-unread' : ''}`} onClick={props.onJournal} aria-expanded={props.journalOpen} title="Журнал партии">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
          <path d="M6 3h10l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M8 9h8M8 13h8M8 17h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        {!props.phone && <span>Журнал</span>}
        {props.unread > 0 && !props.journalOpen && <span className="journal-badge">{props.unread > 99 ? '99+' : props.unread}</span>}
      </button>
    </header>
  );
}
