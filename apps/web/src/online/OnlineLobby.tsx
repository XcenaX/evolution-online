// Online lobby: name, create / join a room (also from an invite link), seats, host controls. When the game starts
// (or a seat is rejoined mid-game) it hands an online `GameSource` to the table through `onGame`.
import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_NAME_LENGTH, normalizeRoomCode, type NetBotKind, type RoomState } from '@evo/protocol';
import type { GameSource } from '../source/types';
import { onlineSource } from '../source/online';
import { SetPicker, normalSets } from '../menu/SetPicker';
import {
  OnlineSession,
  inviteLink,
  peekRoom,
  roomFromUrl,
  saveName,
  savedName,
  savedRoom,
  setUrlRoom,
  type ConnState,
  type Notice,
} from './session';
import './lobby.css';

export interface OnlineLobbyProps {
  /** A game started (or was rejoined): hand its source to the table. */
  onGame(source: GameSource): void;
  onBack(): void;
}

export { roomFromUrl } from './session';

const BOT_LABEL: Record<NetBotKind, string> = { heuristic: 'умный бот', random: 'случайный бот' };

export function OnlineLobby({ onGame, onBack }: OnlineLobbyProps) {
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [conn, setConn] = useState<ConnState>('connecting');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resume, setResume] = useState<string | null>(null);
  const invited = useRef(roomFromUrl()).current;
  const handed = useRef(false);
  const onGameRef = useRef(onGame);
  onGameRef.current = onGame;

  // one session per mount; it is closed with the lobby unless the table took it over
  useEffect(() => {
    const s = new OnlineSession();
    setSession(s);
    setConn(s.conn);
    const offs = [
      s.onRoom((r) => setRoom(r)),
      s.onConn(setConn),
      s.onNotice(() => setNotices([...s.notices])),
      s.onError((e) => setError(e.message)),
      s.onKicked(() => setRoom(null)),
      s.onGameStart(() => {
        handed.current = true;
        onGameRef.current(onlineSource(s));
      }),
    ];
    return () => {
      offs.forEach((off) => off());
      if (!handed.current) s.close();
    };
  }, []);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const cleanName = name.replace(/\s+/g, ' ').trim();

  const enter = useCallback(
    async (act: (s: OnlineSession, n: string) => Promise<{ ok: boolean; message?: string }>, n: string) => {
      if (!session) return;
      setBusy(true);
      setError(null);
      saveName(n);
      const r = await act(session, n);
      setBusy(false);
      if (!r.ok) {
        setError(r.message ?? 'Не получилось');
        if (invited) setUrlRoom(null);
      }
    },
    [session, invited],
  );

  const create = () => enter((s, n) => s.create(n), cleanName);
  const join = (c: string) => enter((s, n) => s.join(c, n), cleanName);

  // an invite link joins at once when the name is already known
  const autoJoined = useRef(false);
  useEffect(() => {
    if (!session || autoJoined.current || !invited || !savedName().trim()) return;
    autoJoined.current = true;
    void enter((s, n) => s.join(invited, n), savedName().trim());
  }, [session, invited, enter]);

  // a game of this browser that is still running on the server
  useEffect(() => {
    const last = savedRoom();
    if (!last || last === invited) return;
    let alive = true;
    void peekRoom(last).then((p) => alive && p.exists && !p.finished && setResume(last));
    return () => {
      alive = false;
    };
  }, [invited]);

  const leave = async () => {
    await session?.leave();
    setRoom(null);
    setCopied(false);
  };

  const copy = async () => {
    if (!room) return;
    const link = inviteLink(room.code);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Не вышло скопировать — выделите ссылку и скопируйте вручную');
    }
  };

  const act = async (p: Promise<{ ok: boolean; message?: string }> | undefined) => {
    const r = await p;
    if (r && !r.ok) setError(r.message ?? 'Не получилось');
  };

  const link = (
    <div className={`olb-conn ${conn}`} role="status">
      {conn === 'online' ? 'на связи' : conn === 'connecting' ? 'подключаемся…' : 'нет связи — пробуем снова'}
    </div>
  );

  if (!room) {
    const needName = cleanName.length === 0;
    return (
      <div className="olb">
        <h1>Онлайн</h1>
        {link}
        <label className="olb-field">
          Ваше имя
          <input value={name} maxLength={MAX_NAME_LENGTH} placeholder="Как вас зовут?" onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        {invited && !busy && (
          <div className="olb-card">
            <p>
              Вас позвали в комнату <b>{invited}</b>.
            </p>
            <button className="olb-primary" disabled={needName || busy || !session} onClick={() => join(invited)}>
              Войти в комнату
            </button>
          </div>
        )}
        {resume && (
          <div className="olb-card">
            <p>
              Ваша партия ещё идёт в комнате <b>{resume}</b>.
            </p>
            <button className="olb-primary" disabled={needName || busy || !session} onClick={() => join(resume)}>
              Вернуться за стол
            </button>
          </div>
        )}
        <div className="olb-card">
          <button className="olb-primary" disabled={needName || busy || !session} onClick={create}>
            Создать комнату
          </button>
          <div className="olb-or">или войти по коду</div>
          <form
            className="olb-row"
            onSubmit={(e) => {
              e.preventDefault();
              const c = normalizeRoomCode(code);
              if (!c) setError('Код — пять букв и цифр, например K7M2Q');
              else void join(c);
            }}
          >
            <input className="olb-code" value={code} maxLength={5} placeholder="КОД" onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="submit" disabled={needName || busy || code.trim().length < 5 || !session}>
              Войти
            </button>
          </form>
        </div>
        {error && <p className="olb-error">{error}</p>}
        <button className="olb-back" onClick={onBack}>
          Назад
        </button>
      </div>
    );
  }

  const full = room.seats.length >= room.maxSeats;
  const ready = room.seats.length >= room.minSeats;
  return (
    <div className="olb">
      <h1>
        Комната <span className="olb-code-big">{room.code}</span>
      </h1>
      {link}
      <div className="olb-card">
        <div className="olb-row">
          <input className="olb-link" readOnly value={inviteLink(room.code)} onFocus={(e) => e.currentTarget.select()} />
          <button onClick={copy}>{copied ? 'Скопировано' : 'Скопировать ссылку'}</button>
        </div>
        <p className="olb-hint">Отправьте ссылку друзьям — они попадут прямо в эту комнату.</p>
      </div>

      <ul className="olb-seats">
        {room.seats.map((s) => (
          <li key={s.pid} className={s.pid === room.you ? 'me' : ''}>
            <span className={`olb-dot ${s.connected ? 'on' : 'off'}`} title={s.connected ? 'в сети' : 'не в сети'} />
            <span className="olb-name">{s.name}</span>
            {s.pid === room.you && <span className="olb-tag">вы</span>}
            {s.host && <span className="olb-tag host">хозяин</span>}
            {s.bot && <span className="olb-tag">{BOT_LABEL[s.bot]}</span>}
            {!s.bot && !s.connected && <span className="olb-tag away">не в сети</span>}
            {room.host && !s.host && !room.started && (
              <button className="olb-x" title="Убрать" aria-label={`Убрать ${s.name}`} onClick={() => act(session?.remove(s.pid))}>
                ×
              </button>
            )}
          </li>
        ))}
        {Array.from({ length: Math.max(0, room.minSeats - room.seats.length) }, (_, i) => (
          <li key={`empty${i}`} className="empty">
            ждём игрока…
          </li>
        ))}
      </ul>

      {room.host ? (
        <div className="olb-card">
          <div className="olb-row">
            <button disabled={full} onClick={() => act(session?.addBot('heuristic'))}>
              + Умный бот
            </button>
            <button disabled={full} onClick={() => act(session?.addBot('random'))}>
              + Случайный бот
            </button>
          </div>
          <div className="olb-sets">
            <span className="olb-label">Части</span>
            <SetPicker
              sets={normalSets(room.sets)}
              onChange={(sets) => act(session?.setSets(sets))}
              short={room.short}
              onShort={(short) => act(session?.setShort(short))}
              gambler={room.gambler}
              onGambler={(gambler) => act(session?.setGambler(gambler))}
            />
          </div>
          <button className="olb-primary" disabled={!ready} onClick={() => act(session?.start())}>
            Начать игру
          </button>
          {!ready && <p className="olb-hint">Нужно хотя бы {room.minSeats} игрока — позовите друга или добавьте бота.</p>}
        </div>
      ) : (
        <div className="olb-card">
          <div className="olb-sets">
            <span className="olb-label">Части (выбирает хозяин)</span>
            <SetPicker sets={normalSets(room.sets)} short={room.short} gambler={room.gambler} readOnly />
          </div>
          <p className="olb-hint">Ждём, пока хозяин начнёт игру…</p>
        </div>
      )}

      {notices.length > 0 && (
        <ul className="olb-notices">
          {notices.slice(-3).map((n) => (
            <li key={n.at + n.text}>{n.text}</li>
          ))}
        </ul>
      )}
      {error && <p className="olb-error">{error}</p>}
      <button
        className="olb-back"
        onClick={async () => {
          await leave();
          onBack();
        }}
      >
        Выйти из комнаты
      </button>
    </div>
  );
}
