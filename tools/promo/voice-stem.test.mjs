import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ffmpeg } from './common.mjs';
import { writeVoiceStem } from './narration.mjs';

test('不同起点的语音按采样号混入，间隙保持静音', () => {
  const dir = mkdtempSync(join(tmpdir(), 'promo-voice-stem-'));
  try {
    const wav = join(dir, 'n1.wav');
    ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=420:duration=0.12:sample_rate=48000', '-c:a', 'pcm_s24le', wav]);
    const pcm = readFileSync(writeVoiceStem([{ id: 'n1', start: .25, dur: .12 }], dir, dir, .5));
    assert.equal(pcm.length, 24_000 * 4);
    const start = .25 * 48_000 * 4;
    const end = .37 * 48_000 * 4;
    assert.ok(pcm.subarray(0, start).every(value => value === 0));
    assert.ok(pcm.subarray(start, end).some(value => value !== 0));
    assert.ok(pcm.subarray(end).every(value => value === 0));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
