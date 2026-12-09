import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';

test('灯室格栅在外缘结束，并留出向下的楼梯口', async () => {
  const { grateSpans } = await import('../src/venue/lighthouse/props.js');
  assert.deepEqual(grateSpans(6, 5, 0, 0, 1), []);
  assert.deepEqual(grateSpans(3, 5, 0, 0, 1), [[-4, 4]]);
  assert.deepEqual(grateSpans(0, 5, 1, 0, 1), [[-5, 0], [2, 5]]);
});

test('电台接收灯随现有光束的实时事件切换', async () => {
  const { radioSignalColor } = await import('../src/venue/lighthouse/props.js');
  assert.equal(radioSignalColor(null), '#33403a');
  assert.equal(radioSignalColor({ type: 'beam', tier: 'blue' }), '#57b8ff');
  assert.equal(radioSignalColor({ type: 'pod', tier: 'gold' }), '#ffc45c');
  assert.equal(radioSignalColor({ type: 'background', tier: 'gold' }), '#33403a');
});

test('灯室只为既有光束登记交易点击提示', async () => {
  const source = await readFile(new URL('../src/venue/lighthouse/scene.js', import.meta.url), 'utf8');
  assert.match(source, /room\.radioSignal\.color\.set\(radioSignalColor\(beam\.active\)\)/);
  assert.deepEqual([...source.matchAll(/markTransaction\(([^,]+),/g)].map(match => match[1]), ['beam.active']);
});
