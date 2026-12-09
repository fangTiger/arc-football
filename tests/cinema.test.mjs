import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse, serialize } from '../src/place/router.js';
import { LAYOUT, BRIDGE } from '../src/world/catalog.js';
import { series, allEpisodes, episodesForVenue, filterEpisodes, mediaUrls, isReleased } from '../src/cinema/catalog.js';

test('夜校清单与制作说明和集目一致', () => {
  const read = name => readFileSync(new URL('../docs/plans/2026-12-09-' + name + '.md', import.meta.url), 'utf8');
  const shorts = read('arc-night-school-production-guide').match(/(?<=`)ep\d\d-[a-z0-9-]+(?=`)/g).sort();
  const rows = read('arc-explainer-videos-design').split('## 3. 集目总览')[1].split('## 4.')[0]
    .split('\n').filter(line => /^\| \d+ \|/.test(line)).map(line => line.split('|').slice(1, 5).map(s => s.trim()));
  assert.deepEqual(series.map(show => show.id), ['night-school', 'after-class']);
  assert.deepEqual(series[0].seasons.map(season => season.episodes.length), [8, 8]);
  assert.equal(series[1].seasons.length, 0);
  assert.equal(allEpisodes.length, 16);
  assert.deepEqual(allEpisodes.map(ep => ep.slug), shorts);
  assert.deepEqual(allEpisodes.map(ep => [String(ep.number), ep.title.zh, ep.title.en, '约 ' + ep.seconds + ' 秒']), rows);
  const ids = new Set([...LAYOUT, BRIDGE].map(place => place.id));
  for (const ep of allEpisodes) {
    assert.ok(ep.venues.length && ep.venues.every(id => ids.has(id)));
    assert.equal(ep.status, 'coming');
  }
});

test('媒体根地址和上映状态共同决定所有媒体地址', () => {
  const ep = { ...allEpisodes[2], status: 'released' };
  assert.equal(isReleased(ep, ''), false);
  assert.equal(mediaUrls(ep, ''), null);
  assert.equal(mediaUrls(allEpisodes[2], 'https://example.test'), null);
  assert.deepEqual(mediaUrls(ep, 'https://example.test/night-school///'), {
    video: 'https://example.test/night-school/ep03-usdc-mint-burn.mp4',
    zh: 'https://example.test/night-school/ep03-usdc-mint-burn.zh.vtt',
    en: 'https://example.test/night-school/ep03-usdc-mint-burn.en.vtt',
    poster: 'https://example.test/night-school/ep03-usdc-mint-burn.jpg',
  });
});

test('按场所与双语标题筛选集目', () => {
  assert.deepEqual(episodesForVenue('mint').map(ep => ep.number), [3]);
  assert.deepEqual(episodesForVenue('clock').map(ep => ep.number), [1]);
  assert.deepEqual(episodesForVenue('stadium').map(ep => ep.number), [2]);
  assert.deepEqual(episodesForVenue('newsstand'), []);
  assert.deepEqual(filterEpisodes(allEpisodes, { venue: 'mint', query: '  USdc ' }).map(ep => ep.number), [3]);
  assert.deepEqual(filterEpisodes(allEpisodes, { query: '智能账户' }).map(ep => ep.number), [11]);
  assert.deepEqual(filterEpisodes(allEpisodes, { venue: 'mint', query: 'Arc?' }), []);
});

test('放映厅深链直接进入场景并保留选集参数，兼容原有 lesson 链接', () => {
  const options = { cityEnabled: true, home: 'map' };
  const ep = allEpisodes[2].slug;
  for (const key of ['ep', 'lesson']) {
    const route = parse('?place=cinema&' + key + '=' + ep, options);
    assert.equal(route.place, 'cinema');
    assert.equal(route.params.get(key), ep);
  }
  const search = serialize({ place: 'cinema', lesson: ep }, '?lang=zh', options);
  assert.equal(new URLSearchParams(search).get('ep'), ep);
  assert.equal(serialize({ place: 'map' }, search, options), '?lang=zh');
});
