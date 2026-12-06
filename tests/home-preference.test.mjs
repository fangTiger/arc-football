import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as preference from '../src/place/router.js';

test('首页偏好只读 arc.home，并忽略其他取值', () => {
  for (const [value, expected] of [['stadium', 'stadium'], ['map', 'map'], ['other', null], [null, null]]) {
    assert.equal(preference.readHomePreference(() => ({
      getItem(key) { assert.equal(key, 'arc.home'); return value; },
    })), expected);
  }
});

test('体育场之外的场景写入地图偏好', () => {
  const writes = [];
  const storage = () => ({ setItem: (...args) => writes.push(args) });
  preference.writeHomePreference('mint', storage);
  assert.deepEqual(writes, [['arc.home', 'map']]);
});

test('存储对象、读取和写入不可用时均忽略偏好', () => {
  const unavailable = () => { throw new Error('禁用存储'); };
  const storage = () => ({ getItem: unavailable, setItem: unavailable });
  assert.equal(preference.readHomePreference(unavailable), null);
  assert.equal(preference.readHomePreference(storage), null);
  assert.doesNotThrow(() => preference.writeHomePreference('stadium', unavailable));
  assert.doesNotThrow(() => preference.writeHomePreference('map', storage));
});
