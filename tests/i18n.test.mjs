// 双语字典测试：中英键一致、占位替换、默认英文、非法语言忽略
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DICT, t, lang, setLang } from '../src/i18n.js';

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
  assert.equal(t('cityEntry'), 'Arc Night City →');
  assert.equal(t('cityName'), 'cityName');
  assert.equal(t('venueEvidence'), 'venueEvidence');
  try {
    setLang('zh');
    assert.equal(t('cityEntry'), 'Arc 不夜城 →');
    await import('../src/world/i18n-city.js');
    assert.equal(t('cityName'), 'Arc 不夜城');
    assert.equal(t('venueEvidence'), '证据日志');
    setLang('en');
    assert.equal(t('cityName'), 'Arc Night City');
    assert.equal(t('venueEvidence'), 'Evidence logs');
    assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.zh).sort());
  } finally {
    setLang('en');
  }
});
