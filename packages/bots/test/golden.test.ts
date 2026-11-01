// Games without the Plants must not change by a single byte. If this fails, the engine (or a bot) changed an old game:
// fix the code. Never regenerate these files to make the test pass.
import { describe, expect, it } from 'vitest';
import { apply, createGame } from '@evo/engine';
import { HASHES, SAVES, play, readJson, specs, stateHash, type Save } from './golden';

describe('golden replays', () => {
  const hashes = readJson<Record<string, string>>(HASHES);

  it('covers every recorded game', () => {
    expect(specs().map((x) => x.key).sort()).toEqual(Object.keys(hashes).sort());
  });

  it.each(specs().map((sp) => [sp.key, sp] as const))('bots play %s the same', (key, sp) => {
    expect(stateHash(play(sp).state)).toBe(hashes[key]);
  }, 60000);

  it.each(readJson<Save[]>(SAVES).map((x) => [(x.opts.sets ?? []).join('+'), x] as const))('a saved room with %s replays', (_k, save) => {
    let s = createGame(save.opts);
    for (const i of save.intents) s = apply(s, i);
    expect(stateHash(s)).toBe(save.hash);
  }, 60000);
});
