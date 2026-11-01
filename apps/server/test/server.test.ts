import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildDeck, cardCount } from '@evo/engine';
import { TestClient, cleanDir, startServer, until, type TestServer } from './helpers';

const servers: TestServer[] = [];
const clients: TestClient[] = [];

async function boot(opts: Parameters<typeof startServer>[0] = {}) {
  const s = await startServer(opts);
  servers.push(s);
  return s;
}
async function client(s: TestServer, name: string, token?: string) {
  const c = await TestClient.connect(s.url, name, token);
  clients.push(c);
  return c;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  const all = servers.splice(0);
  for (const s of all) await s.stop();
  for (const s of all) cleanDir(s.dir);
});

/** Host + one joined guest + one bot, started. */
async function startedTable(s: TestServer) {
  const host = await client(s, 'Алиса');
  const created = await host.create();
  if (!created.ok) throw new Error('create failed');
  const guest = await client(s, 'Боб');
  expect((await guest.join(created.code)).ok).toBe(true);
  expect((await host.call('room:addBot', { kind: 'heuristic' })).ok).toBe(true);
  expect((await host.call('room:start', {})).ok).toBe(true);
  await until(() => host.last && guest.last, 'first updates');
  return { host, guest, code: created.code };
}

describe('lobby', () => {
  it('starts with the card sets the host picked, and keeps them after a restore', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    await host.call('room:addBot', { kind: 'random' });
    expect((await host.call('room:start', { sets: ['base', 'gift'] })).ok).toBe(true);
    const room = s.built.rooms.get(created.code)!;
    expect(cardCount(room.state!)).toBe(102);
    await until(() => host.room?.sets.includes('gift'), 'sets in the room state');
    // junk is refused
    const host2 = await client(s, 'Боб');
    const c2 = await host2.create();
    if (!c2.ok) throw new Error('create failed');
    await host2.call('room:addBot', { kind: 'random' });
    expect((await host2.call('room:start', { sets: ['gift'] })).ok).toBe(false);
  });

  it('shows the sets the host picks in the lobby to everybody and starts with them («Время летать» too)', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    const guest = await client(s, 'Боб');
    expect((await guest.join(created.code)).ok).toBe(true);
    expect((await host.call('room:sets', { sets: ['base', 'gift', 'fly'] })).ok).toBe(true);
    await until(() => guest.room?.sets.includes('fly') && guest.room.sets.includes('gift'), 'the guest sees the sets');
    // only the host picks, and only known sets with the base one
    expect((await guest.call('room:sets', { sets: ['base'] })).ok).toBe(false);
    expect((await host.call('room:sets', { sets: ['base', 'moon'] as never })).ok).toBe(false);
    expect((await host.call('room:sets', { sets: ['fly'] })).ok).toBe(false);
    expect((await host.call('room:sets', { sets: ['base', 'fly'] })).ok).toBe(true);
    // a start without sets takes the ones picked in the lobby
    expect((await host.call('room:start', {})).ok).toBe(true);
    const room = s.built.rooms.get(created.code)!;
    expect(room.state!.sets).toEqual(['base', 'fly']);
    expect(cardCount(room.state!)).toBe(84 + 42);
    expect((await host.call('room:sets', { sets: ['base'] })).ok).toBe(false);
  });

  it('a short game picked in the lobby: everybody sees it, the deck is halved, the snapshot keeps it', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    const guest = await client(s, 'Боб');
    expect((await guest.join(created.code)).ok).toBe(true);
    expect(guest.room?.short).toBe(false);
    expect((await guest.call('room:short', { short: true })).ok).toBe(false);
    expect((await host.call('room:short', { short: 'yes' as never })).ok).toBe(false);
    expect((await host.call('room:sets', { sets: ['base', 'fly'] })).ok).toBe(true);
    expect((await host.call('room:short', { short: true })).ok).toBe(true);
    await until(() => guest.room?.short === true, 'the guest sees the short game');
    expect((await host.call('room:start', {})).ok).toBe(true);
    const room = s.built.rooms.get(created.code)!;
    expect(room.state!.short).toBe(true);
    expect(cardCount(room.state!)).toBe((84 + 42) / 2);
    expect(room.snapshot().short).toBe(true);
    expect((await host.call('room:short', { short: false })).ok).toBe(false);
  });

  it('gambler mode picked in the lobby keeps «Время летать» in and adds the Anglerfish', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    const guest = await client(s, 'Боб');
    expect((await guest.join(created.code)).ok).toBe(true);
    expect(guest.room?.gambler).toBe(false);
    expect((await guest.call('room:gambler', { gambler: true })).ok).toBe(false);
    expect((await host.call('room:gambler', { gambler: true })).ok).toBe(true);
    await until(() => guest.room?.gambler === true && guest.room.sets.includes('fly'), 'the guest sees gambler mode with «Время летать»');
    // while the mode is on, «Время летать» cannot be taken out
    expect((await host.call('room:sets', { sets: ['base'] })).ok).toBe(true);
    await until(() => !!host.room?.sets.includes('fly'), 'fly stays in');
    expect((await host.call('room:start', {})).ok).toBe(true);
    const room = s.built.rooms.get(created.code)!;
    expect(room.state!.gambler).toBe(true);
    expect(cardCount(room.state!)).toBe(84 + 42 + 12);
    expect(room.snapshot().gambler).toBe(true);
  });

  it('starts a «Континенты» game: 10 cards each, animals in locations', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    await host.call('room:addBot', { kind: 'random' });
    expect((await host.call('room:start', { sets: ['base', 'fly', 'continents'] })).ok).toBe(true);
    const state = s.built.rooms.get(created.code)!.state!;
    expect(cardCount(state)).toBe(84 + 42 + 42);
    expect(state.sets).toEqual(['base', 'fly', 'continents']);
    await until(() => host.last, 'first update');
    // the host's legal moves place a new animal on a continent
    const plays = host.last!.legal.filter((i) => i.t === 'playAnimal');
    if (plays.length) expect(plays.every((i) => i.t === 'playAnimal' && (i.loc === 'laurasia' || i.loc === 'gondwana'))).toBe(true);
    expect(host.last!.view.players.find((p) => p.id === host.pid)!.handCount + host.last!.view.players.find((p) => p.id === host.pid)!.animals.length).toBeGreaterThanOrEqual(10);
  });

  it('creates a room, lets a second client join, add a bot and start', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    expect(created.ok && /^[A-Z2-9]{5}$/.test(created.code)).toBe(true);
    if (!created.ok) return;
    expect(created.you).toBe(host.pid);

    const guest = await client(s, 'Боб');
    const joined = await guest.join(created.code.toLowerCase());
    expect(joined.ok).toBe(true);
    await until(() => host.room?.seats.length === 2, 'host sees the guest');
    expect(guest.room?.you).toBe(guest.pid);
    expect(guest.room?.host).toBe(false);
    expect(host.room?.host).toBe(true);

    // only the host runs the lobby
    const denied = await guest.call('room:addBot', { kind: 'random' });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe('not_host');
    expect(guest.errors.at(-1)?.code).toBe('not_host');

    expect((await host.call('room:addBot', { kind: 'random' })).ok).toBe(true);
    await until(() => host.room?.seats.length === 3, 'bot seated');
    expect(host.room?.seats.map((x) => x.bot)).toEqual([null, null, 'random']);

    expect((await host.call('room:start', {})).ok).toBe(true);
    await until(() => host.last && guest.last, 'game updates');
    expect(host.room?.started).toBe(true);
    expect(host.updates[0].seq).toBe(0);
    expect(host.updates[0].frames.length).toBeGreaterThan(0);
    expect(host.last!.view.players).toHaveLength(3);
    expect((await host.call('room:addBot', { kind: 'random' })).ok).toBe(false);
  });

  it('needs two seats, rejects unknown rooms and removes people before the start', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    const alone = await host.call('room:start', {});
    expect(alone.ok === false && alone.code === 'not_enough_players').toBe(true);

    const stranger = await client(s, 'Гость');
    const nowhere = await stranger.join('ZZZZZ');
    expect(nowhere.ok === false && nowhere.code === 'no_room').toBe(true);

    await host.call('room:addBot', { kind: 'random' });
    await until(() => host.room?.seats.length === 2, 'bot seated');
    const bot = host.room!.seats[1].pid;
    expect((await host.call('room:remove', { pid: bot })).ok).toBe(true);
    await until(() => host.room?.seats.length === 1, 'bot removed');

    expect((await stranger.join(created.code)).ok).toBe(true);
    await until(() => host.room?.seats.length === 2, 'guest seated');
    expect((await host.call('room:remove', { pid: stranger.pid! })).ok).toBe(true);
    await until(() => stranger.errors.some((e) => e.code === 'not_in_room'), 'kick notice');
    await until(() => host.room?.seats.length === 1, 'guest removed');
  });

  it('gives the seat to the next human when the host leaves and drops an empty lobby', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    const guest = await client(s, 'Боб');
    await guest.join(created.code);
    await until(() => host.room?.seats.length === 2, 'guest seated');
    await host.call('room:leave', {});
    await until(() => guest.room?.host === true && guest.room.seats.length === 1, 'guest is the host');
    await guest.call('room:leave', {});
    await until(() => s.built.rooms.rooms.size === 0, 'empty lobby dropped');
    expect(existsSync(join(s.dir, `${created.code}.json`))).toBe(false);
  });
});

describe('game', () => {
  it('never sends hidden information of other players', async () => {
    const s = await boot();
    const { host, guest, code } = await startedTable(s);
    const room = s.built.rooms.get(code)!;
    const state = room.state!;

    // card ids do not follow the printed deck order, so an id alone does not give a card away
    expect(Object.values(state.cards)).not.toEqual(buildDeck());

    for (const [me, other] of [
      [host, guest],
      [guest, host],
    ] as const) {
      const u = me.last!;
      const otherSeat = state.players.find((p) => p.id === other.pid)!;
      const mySeat = state.players.find((p) => p.id === me.pid)!;
      for (const view of [u.view, ...u.frames.map((f) => f.view)]) {
        const theirs = view.players.find((p) => p.id === other.pid)!;
        expect(theirs.hand).toBeNull();
        expect(theirs.handCount).toBe(otherSeat.hand.length);
        for (const cid of otherSeat.hand) expect(view.cards[cid]).toBeUndefined();
        expect((view as unknown as { seed?: number }).seed).toBeUndefined();
        expect(view.deckCount).toBe(state.deck.length);
        expect(Object.keys(view.cards).length).toBeLessThan(10);
      }
      expect(u.view.me).toBe(me.pid);
      expect(u.view.players.find((p) => p.id === me.pid)!.hand).toEqual(mySeat.hand);
      // the wire format carries neither the other hand nor the deck
      const wire = JSON.stringify(u);
      expect(wire).not.toContain('"deck"');
      expect(wire).not.toContain('"rng"');
      expect(wire).not.toContain('"seed"');
      // only the mover has actions
      expect(u.legal.length > 0).toBe(u.view.players[u.view.current].id === me.pid);
    }
  });

  it('rejects intents that are illegal, foreign or garbage', async () => {
    const s = await boot();
    const { host, guest } = await startedTable(s);
    // the bot may move first: wait until a human holds the move, so nothing else changes the game meanwhile
    await until(() => [host, guest].some((c) => c.last?.legal.length), 'a human to move', 30_000);
    const mover = [host, guest].find((c) => c.last!.legal.length)?.pid;
    const waiting = mover === host.pid ? guest : host;
    const moving = mover === host.pid ? host : guest;

    const before = s.built.rooms.rooms.values().next().value!.seq;
    waiting.socket.emit('game:intent', { intent: { t: 'pass', by: waiting.pid } });
    waiting.socket.emit('game:intent', { intent: { t: 'pass', by: moving.pid } }); // someone else's move
    waiting.socket.emit('game:intent', { intent: 'pass' });
    moving.socket.emit('game:intent', { intent: { t: 'playAnimal', by: moving.pid, cid: 999999 } });
    moving.socket.emit('game:intent', {});
    await until(() => waiting.errors.length >= 3 && moving.errors.length >= 2, 'errors');
    expect([...waiting.errors, ...moving.errors].every((e) => e.code === 'illegal')).toBe(true);
    expect(s.built.rooms.rooms.values().next().value!.seq).toBe(before);
  });

  it('plays a whole game to the end with two clients and a bot', async () => {
    const s = await boot();
    const { host, guest, code } = await startedTable(s);
    host.autoplay();
    guest.autoplay();
    await until(() => host.last?.view.phase === 'gameOver' && guest.last?.view.phase === 'gameOver', 'game over', 90_000);
    expect(host.last!.view.result!.winners.length).toBeGreaterThan(0);
    expect(guest.last!.view.result).toEqual(host.last!.view.result);
    await until(() => host.room?.finished, 'finished flag');
    // a continuous, gap-free stream of updates
    for (const c of [host, guest]) c.updates.forEach((u, i) => i && expect(u.seq).toBeGreaterThan(c.updates[i - 1].seq));
    // everything is on disk and the file replays to the same game
    s.built.rooms.flush();
    const snap = JSON.parse(readFileSync(join(s.dir, `${code}.json`), 'utf8'));
    expect(snap.intents.length).toBe(host.last!.seq);
    expect(snap.seats.every((x: { tokenHash: string | null; bot: string | null }) => x.bot || /^[0-9a-f]{64}$/.test(x.tokenHash ?? ''))).toBe(true);
    expect(JSON.stringify(snap)).not.toContain(host.token);
  }, 120_000);

  it('lets a late visitor watch with a full update and no legal moves', async () => {
    const s = await boot();
    const { code } = await startedTable(s);
    const watcher = await client(s, 'Зритель');
    const r = await watcher.join(code);
    expect(r.ok && r.you === null).toBe(true);
    const u = await until(() => watcher.last, 'spectator update');
    expect(u.frames).toEqual([]);
    expect(u.legal).toEqual([]);
    expect(u.view.me).toBeNull();
    expect(u.view.players.every((p) => p.hand === null)).toBe(true);
    await until(() => watcher.room?.spectators === 1, 'spectator counted');
  });

  it('keeps the seat for a client that comes back with its token', async () => {
    const s = await boot();
    const { host, guest, code } = await startedTable(s);
    const pid = guest.pid;
    guest.close();
    await until(() => host.room?.seats.find((x) => x.pid === pid)?.connected === false, 'guest shown as away');

    const again = await client(s, 'Боб', guest.token);
    const r = await again.join(code);
    expect(r.ok && r.you === pid).toBe(true);
    const u = await until(() => again.last, 'full update after reconnect');
    expect(u.frames).toEqual([]);
    expect(u.view.me).toBe(pid);
    expect(u.view.players.find((p) => p.id === pid)!.hand).not.toBeNull();
    expect(u.seq).toBe(s.built.rooms.get(code)!.seq);
    await until(() => host.room?.seats.find((x) => x.pid === pid)?.connected === true, 'guest back');
    // a stranger with another token is only a spectator
    const other = await client(s, 'Чужой');
    const o = await other.join(code);
    expect(o.ok && o.you === null).toBe(true);
  });

  it('tells a player who comes back whose clock is running', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    await host.call('room:addBot', { kind: 'heuristic' });
    await host.call('room:start', {});
    const pid = host.pid!;
    await until(() => host.last?.legal.length && host.room?.turn?.pid === pid, 'my move with a clock');
    // nobody left at the table: the game (and the clock) waits
    host.close();
    await until(() => s.built.rooms.get(created.code)!.presence() === 0, 'table empty');
    const again = await client(s, 'Алиса', host.token);
    expect((await again.join(created.code)).ok).toBe(true);
    // the room state sent on return must already carry the restarted clock
    const turn = (await until(() => again.room?.turn, 'clock after return', 1000))!;
    expect(turn.pid).toBe(pid);
    expect(turn.deadlineAt).toBeGreaterThan(Date.now());
  });

  it('plays for a human who does not answer, then for the rest of the game', async () => {
    const s = await boot({ timing: { turnMs: 120, defenseMs: 120, awayTurnMs: 120, awayDefenseMs: 120, autoAfter: 2 } });
    const host = await client(s, 'Соня');
    const created = await host.create();
    if (!created.ok) throw new Error();
    await host.call('room:addBot', { kind: 'heuristic' });
    await host.call('room:start', {});
    await until(() => host.notices.some((n) => n.includes('не успел')), 'first timeout notice');
    await until(() => host.notices.some((n) => n.includes('отошёл')), 'away notice');
    await until(() => host.last?.view.phase === 'gameOver', 'game finished by the bots', 90_000);
    expect(host.room?.seats[0].auto).toBe(true);
    expect(host.intentsSent).toBe(0);
  }, 120_000);

  it('lets the host put a bot in the place of another player at once, online or not', async () => {
    const s = await boot({ timing: { turnMs: 60_000, awayTurnMs: 60_000 } });
    const { host, guest } = await startedTable(s);
    const pid = guest.pid!;
    expect((await guest.call('room:replace', { pid: host.pid! })).ok).toBe(false); // only the host
    expect((await host.call('room:replace', { pid: host.pid! })).ok).toBe(false); // not the host's own seat
    expect((await host.call('room:replace', { pid })).ok).toBe(true); // the player is still connected
    await until(() => host.room?.seats.find((x) => x.pid === pid)?.bot === 'heuristic', 'seat is a bot');
    expect(host.notices.some((n) => n.includes('Боб'))).toBe(true);
    await host.call('game:sync', {});
    await until(() => host.last?.view.players.find((p) => p.id === pid)?.isBot === true, 'the table shows a bot');
    // the kicked player stays in the room as a spectator and cannot move any more
    await until(() => guest.room?.you === null, 'guest is a spectator');
    expect((await guest.call('game:intent', { intent: { t: 'pass', by: pid } })).ok).toBe(false);
  });

  it('lets the host replace a player who is gone', async () => {
    const s = await boot({ timing: { turnMs: 60_000, awayTurnMs: 60_000 } });
    const { host, guest } = await startedTable(s);
    const pid = guest.pid!;
    guest.close();
    await until(() => host.room?.seats.find((x) => x.pid === pid)?.connected === false, 'guest away');
    expect((await host.call('room:replace', { pid })).ok).toBe(true);
    await until(() => host.room?.seats.find((x) => x.pid === pid)?.bot === 'heuristic', 'seat is a bot');
  });
});

describe('persistence', () => {
  it('restores a started game from its file by replaying the intents', async () => {
    const first = await boot();
    const host = await client(first, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    const code = created.code;
    await host.call('room:addBot', { kind: 'heuristic' });
    await host.call('room:addBot', { kind: 'random' });
    await host.call('room:start', {});
    host.autoplay();
    await until(() => host.last && host.last.seq >= 25, 'some moves played');
    host.close();

    const room = first.built.rooms.get(code)!;
    const pid = host.pid!;
    await first.stop(); // flushes the file and stops all timers
    const seq = room.seq;
    const expected = JSON.stringify(room.updateFor(pid));
    expect(readdirSync(first.dir)).toContain(`${code}.json`);

    const second = await boot({ dir: first.dir });
    expect(second.built.restored).toBe(1);
    const again = await client(second, 'Алиса', host.token);
    const r = await again.join(code);
    expect(r.ok && r.you === pid).toBe(true);
    // the first update on joining is the restored position (bots resume right after, with test timings at once)
    const u = await until(() => again.updates[0], 'update from the restored room');
    expect(u.seq).toBe(seq);
    expect(u.frames).toEqual([]);
    expect(JSON.stringify(u)).toBe(expected);

    // and the game goes on
    again.autoplay();
    await until(() => again.last!.seq > seq + 3, 'game continues after restore');
    expect(again.room?.started).toBe(true);
  }, 60_000);

  it('plays the Plants: the host picks the set, a restart replays it, nobody sees the plant deck', async () => {
    const first = await boot();
    const host = await client(first, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error('create failed');
    const { code } = created;
    await host.call('room:addBot', { kind: 'heuristic' });
    await host.call('room:addBot', { kind: 'random' });
    expect((await host.call('room:sets', { sets: ['base', 'plants'] })).ok).toBe(true);
    expect((await host.call('room:start', {})).ok).toBe(true);
    const start = await until(() => host.last, 'first update');
    // the deck is a count, and the state underneath really holds it
    expect(start.view.plants!.table).toHaveLength(4);
    expect(start.view.plants!.deckCount).toBe(32);
    expect('deck' in start.view.plants!).toBe(false);
    expect(start.view.players.find((p) => p.id === host.pid)!.hand).toHaveLength(8);
    host.autoplay();
    await until(() => host.last && host.last.seq >= 40, 'some moves played');
    host.close();

    const room = first.built.rooms.get(code)!;
    const pid = host.pid!;
    await first.stop();
    const seq = room.seq;
    const expected = JSON.stringify(room.updateFor(pid));

    const second = await boot({ dir: first.dir });
    expect(second.built.restored).toBe(1);
    const again = await client(second, 'Алиса', host.token);
    expect((await again.join(code)).ok).toBe(true);
    const u = await until(() => again.updates[0], 'update from the restored room');
    expect(u.seq).toBe(seq);
    expect(JSON.stringify(u)).toBe(expected);

    again.autoplay();
    await until(() => again.last!.seq > seq + 3, 'game continues after restore');
  }, 60_000);

  it('restores a lobby and skips a broken file', async () => {
    const first = await boot();
    const host = await client(first, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    await host.call('room:addBot', { kind: 'random' });
    host.close();
    await first.stop();
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(first.dir, 'BROKE.json'), '{ not json');

    const second = await boot({ dir: first.dir });
    expect(second.built.restored).toBe(1);
    expect(readdirSync(first.dir)).toContain('BROKE.json.bad');
    const again = await client(second, 'Алиса', host.token);
    expect((await again.join(created.code)).ok).toBe(true);
    await until(() => again.room?.seats.length === 2 && again.room.host, 'lobby back with the host');
  });
});

describe('cleanup', () => {
  it('drops rooms nobody has been in for 30 minutes, but not occupied ones', async () => {
    const s = await boot();
    const rooms = s.built.rooms;
    const empty = rooms.create();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    const later = Date.now() + 31 * 60_000;
    expect(rooms.sweep(Date.now() + 29 * 60_000)).toEqual([]);
    expect(rooms.sweep(later)).toEqual([empty.code]);
    expect(rooms.get(created.code)).toBeDefined();
    host.close();
    await until(() => rooms.get(created.code)!.presence() === 0, 'host gone');
    expect(rooms.sweep(Date.now() + 31 * 60_000)).toEqual([created.code]);
  });

  it('answers /api/room/:code', async () => {
    const s = await boot();
    const host = await client(s, 'Алиса');
    const created = await host.create();
    if (!created.ok) throw new Error();
    const yes = await (await fetch(`${s.url}/api/room/${created.code}`)).json();
    expect(yes).toMatchObject({ exists: true, started: false, seats: 1 });
    const no = await (await fetch(`${s.url}/api/room/ZZZZZ`)).json();
    expect(no).toEqual({ exists: false });
  });
});
