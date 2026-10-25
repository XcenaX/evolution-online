// Placeholder: the online lobby (rooms, invite links, reconnect) is built in apps/web/src/online/**.
import type { GameSource } from '../source/types';

export interface OnlineLobbyProps {
  /** A game started (or was rejoined): hand its source to the table. */
  onGame(source: GameSource): void;
  onBack(): void;
}

export function OnlineLobby({ onBack }: OnlineLobbyProps) {
  return (
    <div style={{ padding: 24 }}>
      <p>Онлайн скоро будет.</p>
      <button onClick={onBack}>Назад</button>
    </div>
  );
}
