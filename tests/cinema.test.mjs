import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse, serialize } from '../src/place/router.js';
import { LAYOUT, BRIDGE } from '../src/world/catalog.js';
import { DEFAULT_MEDIA_BASE, cinemaEnabled, series, allEpisodes, episodesIn, episodeBySlug, episodeSeconds, episodesForVenue, filterEpisodes, mediaUrls, isReleased } from '../src/cinema/catalog.js';
import { lesson } from '../src/cinema/poster.js';
import { duration } from '../src/cinema/ui.js';
import { lang, setLang } from '../src/i18n.js';

const defaultMediaBase = 'https://video.captain-dock.xyz/night-school';
const afterClassSlug = 'after-class-ep01-here';
const afterClassEp2 = 'after-class-ep02-click';
const afterClassEp3 = 'after-class-ep03-stamp';
const afterClassEp4 = 'after-class-ep04-rename';
const V = '?v=2026-12-13';   // 下课以后四集重新上传后的媒体版本号

test('夜校清单与制作说明和集目一致', () => {
  const read = name => readFileSync(new URL('../docs/plans/2026-12-09-' + name + '.md', import.meta.url), 'utf8');
  const shorts = read('arc-night-school-production-guide').match(/(?<=`)ep\d\d-[a-z0-9-]+(?=`)/g).sort();
  const rows = read('arc-explainer-videos-design').split('## 3. 集目总览')[1].split('## 4.')[0]
    .split('\n').filter(line => /^\| \d+ \|/.test(line)).map(line => line.split('|').slice(1, 5).map(s => s.trim()));
  assert.deepEqual(series.map(show => show.id), ['night-school', 'after-class']);
  assert.deepEqual(series[0].seasons.map(season => season.episodes.length), [8, 8]);
  const nightSchool = episodesIn(series[0]);
  assert.equal(nightSchool.length, 16);
  assert.deepEqual(nightSchool.map(ep => ep.slug), shorts);
  assert.deepEqual(nightSchool.map(ep => [String(ep.number), ep.title.zh, ep.title.en, ep.seconds + ' 秒']), rows);
  assert.deepEqual(nightSchool.map(ep => ep.seconds), [148, 132, 122, 121, 118, 133, 129, 124, 135, 129, 126, 155, 130, 127, 157, 124]);
  const ids = new Set([...LAYOUT, BRIDGE].map(place => place.id));
  for (const ep of allEpisodes) {
    assert.ok(ep.venues.length && ep.venues.every(id => ids.has(id)));
    assert.equal(ep.status, 'released');
    assert.equal(isReleased(ep), true);
  }
});

test('下课以后第一季有四集，且都已上映', () => {
  const show = series.find(item => item.id === 'after-class');
  assert.equal(show.seasons.length, 1);
  assert.deepEqual(show.seasons[0].title, { zh: '第一季', en: 'Season 1' });
  assert.deepEqual(episodesIn(show).map(ep => ep.slug), [afterClassSlug, afterClassEp2, afterClassEp3, afterClassEp4]);
  const ep = episodeBySlug(afterClassSlug);
  assert.equal(ep.number, 1);
  assert.deepEqual(ep.title, { zh: '到！', en: '"Here!"' });
  assert.equal(ep.status, 'released');
  assert.equal(ep.dub, true);
  assert.equal(ep.releasedAt, '2026-12-11');
  assert.equal(isReleased(ep), true);
});

test('下课以后第 2 集《点一下就好》在钥匙铺上映，按语言取片和时长', () => {
  const ep = episodeBySlug(afterClassEp2);
  assert.equal(ep.number, 2);
  assert.deepEqual(ep.title, { zh: '点一下就好', en: '"Just One Click"' });
  assert.deepEqual(ep.venues, ['keys']);
  assert.equal(ep.dub, true);
  assert.equal(ep.releasedAt, '2026-12-11');
  assert.equal(isReleased(ep), true);
  assert.ok(episodesForVenue('keys').includes(ep));
  assert.equal(episodeSeconds(ep, 'zh'), 84);
  assert.equal(episodeSeconds(ep, 'en'), 86);
  const path = `${defaultMediaBase}/${afterClassEp2}/${afterClassEp2}`;
  assert.deepEqual(mediaUrls(ep, defaultMediaBase, 'zh'), { video: path + '.zh.mp4' + V, poster: path + '.zh.jpg' + V, zh: path + '.zh.vtt' + V, en: null, dub: true });
  assert.equal(lesson(ep, 'en'), 'EP. 02');
});

test('下课以后第 3 集《收到了吗？》在钟楼上映，中英片名各自本地化', () => {
  const ep = episodeBySlug(afterClassEp3);
  assert.equal(ep.number, 3);
  assert.deepEqual(ep.title, { zh: '收到了吗？', en: '"No Backsies"' });
  assert.deepEqual(ep.venues, ['clock']);
  assert.equal(ep.dub, true);
  assert.equal(ep.releasedAt, '2026-12-12');
  assert.equal(isReleased(ep), true);
  assert.ok(episodesForVenue('clock').includes(ep));
  assert.equal(episodeSeconds(ep, 'zh'), 81);
  assert.equal(episodeSeconds(ep, 'en'), 81);
  const path = `${defaultMediaBase}/${afterClassEp3}/${afterClassEp3}`;
  assert.deepEqual(mediaUrls(ep, defaultMediaBase, 'en'), { video: path + '.en.mp4' + V, poster: path + '.en.jpg' + V, zh: null, en: path + '.en.vtt' + V, dub: true });
  assert.equal(lesson(ep, 'zh'), '第 3 集');
});

test('下课以后第 4 集《这次一定——》在发射台上映，中英片名各自本地化', () => {
  const ep = episodeBySlug(afterClassEp4);
  assert.equal(ep.number, 4);
  assert.deepEqual(ep.title, { zh: '这次一定——', en: '"New Name, Who Dis?"' });
  assert.deepEqual(ep.venues, ['launchpad']);
  assert.equal(ep.dub, true);
  assert.equal(ep.releasedAt, '2026-12-12');
  assert.equal(isReleased(ep), true);
  assert.ok(episodesForVenue('launchpad').includes(ep));
  assert.equal(episodeSeconds(ep, 'zh'), 71);
  assert.equal(episodeSeconds(ep, 'en'), 68);
  const path = `${defaultMediaBase}/${afterClassEp4}/${afterClassEp4}`;
  assert.deepEqual(mediaUrls(ep, defaultMediaBase, 'zh'), { video: path + '.zh.mp4' + V, poster: path + '.zh.jpg' + V, zh: path + '.zh.vtt' + V, en: null, dub: true });
  assert.equal(lesson(ep, 'en'), 'EP. 04');
});

test('分语言配音的媒体地址只提供同语言字幕，默认使用界面语言', t => {
  const ep = episodeBySlug(afterClassSlug);
  const path = `${defaultMediaBase}/${afterClassSlug}/${afterClassSlug}`;
  const en = { video: path + '.en.mp4' + V, poster: path + '.en.jpg' + V, zh: null, en: path + '.en.vtt' + V, dub: true };
  const zh = { video: path + '.zh.mp4' + V, poster: path + '.zh.jpg' + V, zh: path + '.zh.vtt' + V, en: null, dub: true };
  assert.deepEqual(mediaUrls(ep, defaultMediaBase, 'en'), en);
  assert.deepEqual(mediaUrls(ep, defaultMediaBase, 'zh'), zh);
  const previous = lang();
  t.after(() => setLang(previous));
  setLang('zh');
  assert.deepEqual(mediaUrls(ep), zh);
  setLang('en');
  assert.deepEqual(mediaUrls(ep), en);
});

test('分语言配音按界面语言显示时长，夜校继续使用固定时长', t => {
  const ep = episodeBySlug(afterClassSlug);
  const previous = lang();
  t.after(() => setLang(previous));
  setLang('en');
  assert.equal(duration(ep), '1:23');
  setLang('zh');
  assert.equal(duration(ep), '1:27');
  assert.equal(episodeSeconds(ep, 'en'), 83);
  assert.equal(episodeSeconds(ep, 'zh'), 87);
  assert.equal(episodeSeconds(allEpisodes[0], 'zh'), 148);
});

test('集号文案按栏目区分夜校课号和下课以后集号', () => {
  assert.equal(lesson(allEpisodes[0], 'zh'), '第 1 课');
  assert.equal(lesson(allEpisodes[0], 'en'), 'LESSON 01');
  const ep = episodeBySlug(afterClassSlug);
  assert.equal(lesson(ep, 'zh'), '第 1 集');
  assert.equal(lesson(ep, 'en'), 'EP. 01');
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
  const languageUrl = new URL('../src/i18n.js', import.meta.url);
  return import(moduleUrl(source.replace('./media-config.js', configUrl).replace('../i18n.js', languageUrl.href)));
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
  assert.deepEqual(episodesForVenue('clock').map(ep => ep.slug), ['ep01-arc-basics', afterClassEp3]);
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

test('下课以后各集媒体地址带版本号，重新上传后浏览器不会继续用旧封面', () => {
  for (const slug of [afterClassSlug, afterClassEp2, afterClassEp3, afterClassEp4]) {
    const urls = mediaUrls(episodeBySlug(slug), defaultMediaBase, 'zh');
    assert.ok(urls.poster.endsWith('.zh.jpg' + V), slug + ' 封面地址应带版本号');
    assert.ok(urls.video.endsWith('.zh.mp4' + V), slug + ' 视频地址应带版本号');
  }
  const ep = episodeBySlug('ep03-usdc-mint-burn');
  assert.ok(!mediaUrls(ep, defaultMediaBase).poster.includes('?'), '没设版本号的片子地址不变');
});
