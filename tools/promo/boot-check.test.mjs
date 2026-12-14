import assert from 'node:assert/strict';
import test from 'node:test';
import { bootFinished, requireCleanTake } from './boot-check.mjs';

test('加载页进入 ready 但仍在淡出时，不允许开录', () => {
  const root = { dataset: { phase: 'ready' } };
  assert.equal(bootFinished(root, { visibility: 'visible', opacity: '0.3', display: 'grid' }), false);
  assert.equal(bootFinished(root, { visibility: 'visible', opacity: '0', display: 'grid' }), false);
  assert.equal(bootFinished(root, { visibility: 'hidden', opacity: '0', display: 'grid' }), true);
  assert.equal(bootFinished(null), true);
  assert.equal(bootFinished({ dataset: { phase: 'failed' } }, { display: 'none' }), false);
});

test('合成只接受已完成交接并等待 1.5 秒的素材，S1 可保留开屏', () => {
  assert.doesNotThrow(() => requireCleanTake('S1'));
  assert.doesNotThrow(() => requireCleanTake('S2', { id: 'S2', bootHiddenAt: 1000, recordingStartedAt: 2500 }));
  for (const meta of [undefined, { id: 'S2' }, { id: 'S2', bootHiddenAt: 1000, recordingStartedAt: 2499 },
    { id: 'S3', bootHiddenAt: 1000, recordingStartedAt: 3000 }, { id: 'S2', bootHiddenAt: 3000, recordingStartedAt: 1000 }]) {
    assert.throws(() => requireCleanTake('S2', meta), /S2.*加载页/);
  }
});

test('查地址面板预检关闭后，还需给浏览器 1.5 秒提交总览帧', () => {
  const id = 'S9:search';
  const meta = { id, bootHiddenAt: 1000, recordingStartedAt: 4500 };
  assert.throws(() => requireCleanTake(id, meta), /S9:search.*面板/);
  assert.throws(() => requireCleanTake(id, { ...meta, startViewReadyAt: 4400 }), /S9:search.*面板/);
  assert.doesNotThrow(() => requireCleanTake(id, { ...meta, startViewReadyAt: 3000 }));
  assert.doesNotThrow(() => requireCleanTake('S8', { ...meta, id: 'S8' }));
});
