import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as router from '../src/place/router.js';

test('宣传录制参数只匹配 1，保留旧截图参数', () => {
  for (const [query, enabled] of [
    ['?place=map&capture=1', true], ['', false], ['?capture', false],
    ['?capture=0', false], ['?capture=fx-lantern', false], ['?note=capture=1', false],
  ]) assert.equal(router.parse(query).capture, enabled, query);
});

test('宣传录制从场所回地图后可按原地址重载', () => {
  const query = router.serialize({ place: 'map' }, '?place=mint&capture=1&lang=en');
  assert.equal(router.parse(query).place, 'map');
  assert.equal(router.parse(query).params.get('capture'), '1');
});

test('录制参数沿用默认首页，旧截图参数和地址深链仍进入体育场', () => {
  assert.equal(router.parse('?capture=1&lang=en', { home: 'map' }).place, 'map');
  assert.equal(router.parse('?capture&lang=en', { home: 'map' }).place, 'stadium');
  assert.equal(router.parse('?capture=1&addr=0x123', { home: 'map' }).place, 'stadium');
});
