// 双语字典测试：中英键一致、占位替换、默认英文、非法语言忽略
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DICT, t, lang, setLang } from '../src/i18n.js';

// 界面模块会顺带引入样式；Node 不认识 .css，按空模块处理。
registerHooks({ load: (url, context, next) => new URL(url).pathname.endsWith('.css')
  ? { format: 'module', source: '', shortCircuit: true } : next(url, context) });

test('中英字典键完全一致，且没有空文案', () => {
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.zh).sort());
  for (const l of ['en', 'zh']) for (const [k, v] of Object.entries(DICT[l])) assert.ok(v.length > 0, `${l}.${k} 为空`);
});

test('两种语言的占位符一致', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(DICT.en)) assert.equal(ph(DICT.en[k]), ph(DICT.zh[k]), `键 ${k} 的占位符不一致`);
});

test('默认英文，占位替换，切换与忽略非法值', () => {
  assert.equal(lang(), 'en');
  assert.equal(t('matchN', { n: 3 }), 'Match 3');
  setLang('zh'); assert.equal(t('matchN', { n: 3 }), '第 3 场');
  setLang('fr'); assert.equal(lang(), 'zh');
  setLang('en'); assert.equal(t('nope'), 'nope');
});

test('球场入口先提供双语，地图和场所字典加载后跟随当前语言', async () => {
  assert.equal(t('cityEntry'), '← City Map');
  assert.equal(t('cityPlace_cinema'), 'cityPlace_cinema');
  assert.equal(t('venueEvidence'), 'venueEvidence');
  try {
    setLang('zh');
    assert.equal(t('cityEntry'), '← 城市地图');
    await import('../src/world/i18n-city.js');
    assert.equal(t('cityPlace_cinema'), '放映厅');
    assert.equal(t('venueEvidence'), '证据日志');
    setLang('en');
    assert.equal(t('cityPlace_cinema'), 'Screening Room');
    assert.equal(t('venueEvidence'), 'Evidence logs');
    assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.zh).sort());
  } finally {
    setLang('en');
  }
});

test('地图总览、场所和独立游戏的标签页标题始终为英文', async () => {
  const { placeTitle } = await import('../src/i18n.js');
  const { pageTitle } = await import('../src/page-title.js');
  const { playableCabinets } = await import('../src/venue/arcade/catalog.js');
  await import('../src/world/i18n-city-common.js');
  const game = playableCabinets().find(entry => entry.id === 'chain-beat');

  const { LAYOUT, BRIDGE } = await import('../src/world/catalog.js');
  try {
    for (const language of ['en', 'zh']) {
      setLang(language);
      assert.equal(placeTitle('map'), 'Night City · built on Arc');
      assert.equal(placeTitle('cinema'), 'Screening Room · Night City');
      assert.equal(placeTitle('stadium'), 'Central Stadium · Night City');
      assert.equal(placeTitle('launchpad'), 'Meme Launchpad · Night City');
      for (const { id } of [...LAYOUT, BRIDGE]) {
        assert.match(placeTitle(id), /^.+ · Night City$/);
        assert.doesNotMatch(placeTitle(id), /\p{Script=Han}/u);
      }
      assert.equal(pageTitle(game.name.en), 'Chain Beat · Night City');
    }
  } finally {
    setLang('en');
  }
});

const source = new URL('../src/', import.meta.url);

function checkTable(label, { en, zh }) {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort(), label + ' 中英文键不一致');
  assert.ok(Object.keys(en).length, label + ' 缺少翻译');
  for (const key of Object.keys(en)) {
    assert.doesNotMatch(en[key], /\p{Script=Han}/u, label + ' ' + key);
    for (const text of [en[key], zh[key]]) {
      assert.equal(typeof text, 'string', label + ' ' + key);
      assert.ok(text.trim(), label + ' ' + key + ' 为空');
    }
  }
}

test('主表及各分块的中英文翻译键一一对应且非空', async () => {
  checkTable('i18n.js', DICT);
  // 每次只保留当前分块的注册结果，避免其它分块的同名键掩盖缺漏。
  const base = { ...DICT };
  try {
    for (const file of (await readdir(source, { recursive: true })).sort()) {
      if (!file.endsWith('.js') || file === 'i18n.js') continue;
      const url = new URL(file, source);
      if (!/\bregisterTranslations\s*\(/.test(await readFile(url, 'utf8'))) continue;
      DICT.en = {};
      DICT.zh = {};
      await import(new URL(file + '?i18n-audit', source));
      checkTable(file, DICT);
    }
  } finally {
    Object.assign(DICT, base);
  }
});

test('地图悬停数据显示活动量或核实状态', async () => {
  const { placeSummary } = await import('../src/world/readouts.js');
  const data = { feed: { lastBlock: 100 }, status: { counts: { vault: 2 } } };
  assert.match(placeSummary({ id: 'vending' }, data), /0\.0 micropayments\/min/);
  assert.match(placeSummary({ id: 'vault' }, data), /2/);
  assert.match(placeSummary({ id: 'post', status: 'live' }, data), /Waiting for first sample/);
  assert.match(placeSummary({ id: 'future', status: 'planned' }, data), /Planned/);
});
