import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stories from '../src/world/story-art-data.js';

const expected = {
  guide: ['01-Hong-Kong', 'Hong Kong'],
  bazaar: ['02-Night-Market', 'Night Market'],
  stadium: ['03-Match-Day', 'Match Day'],
  arcade: ['04-Arcade', 'Arcade'],
  workshop: ['05-Builders', 'Builders'],
  dock: ['06-Harbour', 'Harbour'],
  roam: ['07-After-Dark', 'After Dark'],
  about: ['08-Night-City', 'Night City'],
  fx: ['09-Night-FX', 'Night FX'],
  mint: ['10-The-Mint', 'The Mint'],
  vault: ['11-The-Vault', 'The Vault'],
  exchange: ['12-Exchange-Floor', 'Exchange Floor'],
  lending: ['13-Lending-Hall', 'Lending Hall'],
  gold: ['14-Gold-Shop', 'Gold Shop'],
  lighthouse: ['15-Lighthouse', 'Lighthouse'],
  bridge: ['16-Cross-Chain-Bridge', 'Cross-Chain Bridge'],
  launchpad: ['17-Meme-Launchpad', 'Meme Launchpad'],
  vending: ['18-Vending-Alley', 'Vending Alley'],
  keys: ['19-Key-Shop', 'Key Shop'],
  gallery: ['20-Gallery', 'Gallery'],
  clock: ['21-Clock-Tower', 'Clock Tower'],
  post: ['22-Post-Office', 'Post Office'],
  apartments: ['23-Apartments', 'Apartments'],
  council: ['24-Council-Hall', 'Council Hall'],
  agents: ['25-Agents-Bureau', 'Agents Bureau'],
  cinema: ['26-Cinema', 'Cinema'],
  newsstand: ['27-Newsstand', 'Newsstand'],
  'xmas-house': ['28-Christmas-House', 'Christmas House'],
};

test('二十八张插画对应各自的入口', () => {
  assert.deepEqual(Object.keys(stories.storyArt).sort(), Object.keys(expected).sort());
  for (const [key, [file, title]] of Object.entries(expected)) {
    const art = stories.storyArt[key];
    assert.equal(art.file, file, key);
    assert.equal(art.title, title, key);
    assert.ok(art.focus >= 0 && art.focus <= 100, key + ' 裁切焦点');
    assert.ok(art.pan >= 0 && art.pan <= 100 && art.pan !== art.focus, key + ' 平移终点');
  }
});

test('两档题图均为 3:1 WebP，并符合像素及字节预算', () => {
  for (const [file] of Object.values(expected)) {
    for (const [width, limit] of [[720, 60_000], [1800, 250_000]]) {
      const filename = file + '-' + width + '.webp';
      const image = readFileSync(new URL('../public/stories/' + filename, import.meta.url));
      assert.ok(image.length <= limit, filename + ' 字节数 ' + image.length);
      assert.equal(image.toString('ascii', 0, 4), 'RIFF', filename);
      assert.equal(image.toString('ascii', 8, 12), 'WEBP', filename);
      const kind = image.toString('ascii', 12, 16);
      // 带色彩配置的 WebP 会先写扩展头，简单有损档直接写 VP8 关键帧。
      assert.ok(kind === 'VP8X' || kind === 'VP8 ', filename + ' ' + kind);
      const actual = kind === 'VP8X'
        ? [image.readUIntLE(24, 3) + 1, image.readUIntLE(27, 3) + 1]
        : [image.readUInt16LE(26) & 0x3fff, image.readUInt16LE(28) & 0x3fff];
      assert.deepEqual(actual, [width, width / 3], filename);
    }
  }
});
