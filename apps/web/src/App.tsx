// Screens: the start menu, the online lobby, the table (any GameSource).
import { useEffect, useState } from 'react';
import { localSource } from './source/local';
import type { GameSource } from './source/types';
import { OnlineLobby, roomFromUrl } from './online/OnlineLobby';
import { setUrlRoom } from './online/session';
import { StartMenu, type BotSetup } from './menu/StartMenu';
import { Table } from './table/Table';
import { director } from './director/director';

const BOT_NAMES = ['Дарвин', 'Ламарк', 'Мендель', 'Уоллес', 'Гексли', 'Докинз', 'Кювье'];

function botGame(s: BotSetup): GameSource {
  return localSource({
    me: { id: 'me', name: 'Ты' },
    bots: Array.from({ length: s.count }, (_, i) => ({ name: BOT_NAMES[i], kind: s.kind })),
    sets: s.sets,
    short: s.short,
    gambler: s.gambler,
  });
}

type Screen = { kind: 'menu' } | { kind: 'online' } | { kind: 'table'; source: GameSource; setup?: BotSetup };

export function App() {
  // an invite link (`?room=CODE`) opens the online lobby straight away
  const [screen, setScreen] = useState<Screen>(() => (roomFromUrl() ? { kind: 'online' } : { kind: 'menu' }));
  // dev only: browser checks can seat the table on a hand-made source (`__evoPlay(source)`)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __evoPlay: (source: GameSource) => setScreen({ kind: 'table', source }) });
  }, []);
  const leave = () => {
    if (screen.kind === 'table') {
      screen.source.close();
      // the invite address would seat us straight back at this table on «Онлайн»; the lobby offers to return instead
      if (screen.source.mode === 'online') setUrlRoom(null);
    }
    director.reset();
    setScreen({ kind: 'menu' });
  };
  if (screen.kind === 'online')
    return <OnlineLobby onGame={(source) => setScreen({ kind: 'table', source })} onBack={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'table') {
    const setup = screen.setup;
    return (
      <Table
        source={screen.source}
        onExit={leave}
        onRestart={
          setup
            ? () => {
                screen.source.close();
                setScreen({ kind: 'table', source: botGame(setup), setup });
              }
            : undefined
        }
      />
    );
  }
  return <StartMenu onBots={(setup) => setScreen({ kind: 'table', source: botGame(setup), setup })} onOnline={() => setScreen({ kind: 'online' })} />;
}
