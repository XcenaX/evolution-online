import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { Intent } from '@evo/engine';
import type { Ack, C2S, C2SAck, C2SName, GameUpdate, Joined, NetError, RoomState } from '@evo/protocol';
import { buildApp } from '../src/app';
import type { Timing } from '../src/room';

/** Bots and timers without any waiting: games run as fast as the messages go. */
export const FAST: Partial<Timing> = { beatScale: 0, thinkMinMs: 0, thinkMaxMs: 0 };

export interface TestServer {
  url: string;
  dir: string;
  built: Awaited<ReturnType<typeof buildApp>>;
  stop(): Promise<void>;
}

export async function startServer(opts: { dir?: string; timing?: Partial<Timing> } = {}): Promise<TestServer> {
  const dir = opts.dir ?? mkdtempSync(join(tmpdir(), 'evo-rooms-'));
  const built = await buildApp({ webDir: join(dir, 'no-web'), rooms: { dir, maxEventsPerSecond: 100_000, timing: { ...FAST, ...opts.timing } } });
  await built.app.listen({ port: 0, host: '127.0.0.1' });
  const port = (built.app.server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    dir,
    built,
    async stop() {
      await built.app.close();
    },
  };
}

export const cleanDir = (dir: string) => rmSync(dir, { recursive: true, force: true });

export async function until<T>(fn: () => T | undefined | false, what: string, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timeout waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** A player in tests: a socket plus everything the server sent it. */
export class TestClient {
  readonly socket: Socket;
  token = randomBytes(12).toString('hex');
  pid: string | null = null;
  code = '';
  room: RoomState | null = null;
  updates: GameUpdate[] = [];
  errors: NetError[] = [];
  notices: string[] = [];
  private playing = false;
  intentsSent = 0;

  constructor(
    readonly url: string,
    readonly name: string,
    token?: string,
  ) {
    if (token) this.token = token;
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.on('room', (r: RoomState) => (this.room = r));
    this.socket.on('game', (u: GameUpdate) => {
      this.updates.push(u);
      if (this.playing) this.answer(u);
    });
    this.socket.on('error', (e: NetError) => this.errors.push(e));
    this.socket.on('notice', (n: { text: string }) => this.notices.push(n.text));
  }

  static async connect(url: string, name: string, token?: string): Promise<TestClient> {
    const c = new TestClient(url, name, token);
    await new Promise<void>((res, rej) => {
      c.socket.once('connect', () => res());
      c.socket.once('connect_error', rej);
    });
    return c;
  }

  get last(): GameUpdate | undefined {
    return this.updates[this.updates.length - 1];
  }

  call<K extends C2SName>(ev: K, payload: C2S[K]): Promise<C2SAck[K]> {
    return new Promise((res) => this.socket.emit(ev, payload, (r: C2SAck[K]) => res(r)));
  }

  async create(): Promise<Ack<Joined>> {
    const r = await this.call('room:create', { name: this.name, token: this.token });
    if (r.ok) {
      this.pid = r.you;
      this.code = r.code;
    }
    return r;
  }

  async join(code: string): Promise<Ack<Joined>> {
    const r = await this.call('room:join', { code, name: this.name, token: this.token });
    if (r.ok) {
      this.pid = r.you;
      this.code = r.code;
    }
    return r;
  }

  /** Answer every update in which it is this player's move with the first legal non-pass intent. */
  autoplay() {
    this.playing = true;
    if (this.last) this.answer(this.last);
  }

  private answer(u: GameUpdate) {
    if (!u.legal.length) return;
    const pick: Intent = u.legal.find((i) => i.t !== 'pass' && i.t !== 'endTurn') ?? u.legal[0];
    this.intentsSent++;
    this.socket.emit('game:intent', { intent: pick });
  }

  close() {
    this.socket.close();
  }
}
