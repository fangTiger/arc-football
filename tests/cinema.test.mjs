import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse, serialize } from '../src/place/router.js';
import { LAYOUT, BRIDGE } from '../src/world/catalog.js';
import { DEFAULT_MEDIA_BASE, cinemaEnabled, series, allEpisodes, episodeBySlug, episodesForVenue, filterEpisodes, mediaUrls, isReleased } from '../src/cinema/catalog.js';

const defaultMediaBase = 'https://video.captain-dock.xyz/night-school';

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
  assert.deepEqual(allEpisodes.map(ep => [String(ep.number), ep.title.zh, ep.title.en, ep.seconds + ' 秒']), rows);
  assert.deepEqual(allEpisodes.map(ep => ep.seconds), [148, 132, 122, 121, 118, 133, 129, 124, 135, 129, 126, 155, 130, 127, 157, 124]);
  const ids = new Set([...LAYOUT, BRIDGE].map(place => place.id));
  for (const ep of allEpisodes) {
    assert.ok(ep.venues.length && ep.venues.every(id => ids.has(id)));
    assert.equal(ep.status, 'released');
    assert.equal(isReleased(ep), true);
  }
});

test('媒体根地址和上映状态共同决定所有媒体地址', () => {
  const ep = allEpisodes[2];
  assert.equal(isReleased(ep, ''), false);
  assert.equal(mediaUrls(ep, ''), null);
  assert.equal(mediaUrls({ ...ep, status: 'coming' }, 'https://example.test'), null);
  assert.equal(ep.media, ep.slug);
  assert.deepEqual(mediaUrls(ep, 'https://example.test/night-school///'), {
    video: 'https://example.test/night-school/ep03-usdc-mint-burn/ep03-usdc-mint-burn.mp4',
    zh: 'https://example.test/night-school/ep03-usdc-mint-burn/ep03-usdc-mint-burn.zh.vtt',
    en: 'https://example.test/night-school/ep03-usdc-mint-burn/ep03-usdc-mint-burn.en.vtt',
    poster: 'https://example.test/night-school/ep03-usdc-mint-burn/ep03-usdc-mint-burn.jpg',
  });
});

test('默认媒体根地址使用成片目录并保留深链短名', () => {
  assert.equal(DEFAULT_MEDIA_BASE, defaultMediaBase);
  assert.equal(cinemaEnabled(), true);
  for (const [slug, dir] of [
    ['ep13-token-launch', 'ep13-launch'],
    ['ep15-assets-nft', 'ep15-assets'],
    ['ep16-card-payments', 'ep16-cards'],
  ]) {
    const ep = episodeBySlug(slug);
    assert.equal(ep.media, dir);
    const path = `${defaultMediaBase}/${dir}/${dir}`;
    assert.deepEqual(mediaUrls(ep), { video: path + '.mp4', zh: path + '.zh.vtt', en: path + '.en.vtt', poster: path + '.jpg' });
  }
});

// 为 Node 加载的清单提供浏览器构建使用的 import.meta.env。
function catalogWithMediaEnv(mediaBase) {
  const source = readFileSync(new URL('../src/cinema/catalog.js', import.meta.url), 'utf8');
  const config = readFileSync(new URL('../src/cinema/media-config.js', import.meta.url), 'utf8');
  const env = JSON.stringify({ VITE_CINEMA_MEDIA_BASE: mediaBase });
  const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
  const configUrl = moduleUrl(`import.meta.env = ${env};\n${config}`);
  return import(moduleUrl(source.replace('./media-config.js', configUrl)));
}

test('构建环境变量覆盖默认媒体根地址，显式空字符串关闭媒体', async () => {
  const overridden = await catalogWithMediaEnv('https://example.test/lessons/');
  assert.equal(overridden.mediaUrls(overridden.allEpisodes[12])?.video, 'https://example.test/lessons/ep13-launch/ep13-launch.mp4');
  assert.equal(overridden.cinemaEnabled(), true);
  const closed = await catalogWithMediaEnv('');
  assert.equal(closed.cinemaEnabled(), false);
  for (const ep of closed.allEpisodes) {
    assert.equal(closed.isReleased(ep), false);
    assert.equal(closed.mediaUrls(ep), null);
  }
});

test('离线放映夹具优先于构建配置并限定可播放样片', async t => {
  const overridden = await catalogWithMediaEnv('https://example.test/lessons');
  const ep = overridden.allEpisodes[12];
  t.after(() => { delete globalThis.__cityE2E; });
  globalThis.__cityE2E = { cinema: { mediaBase: '' } };
  assert.equal(overridden.mediaUrls(ep), null);
  assert.equal(overridden.cinemaEnabled(), true);
  globalThis.__cityE2E.cinema = { mediaBase: '/cinema-fixture', released: [ep.slug] };
  assert.equal(overridden.mediaUrls(ep)?.video, '/cinema-fixture/ep13-launch/ep13-launch.mp4');
  assert.equal(overridden.mediaUrls(overridden.allEpisodes[0]), null);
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
