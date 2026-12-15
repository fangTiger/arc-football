import assert from 'node:assert/strict';
import test from 'node:test';
import { rng, rough, register } from '../src/season/xmas/house/print-kit.js';

test('固定种子的墨版可复现', () => {
  const first = rng(25), second = rng(25);
  assert.deepEqual(Array.from({length:12}, first), Array.from({length:12}, second));
});

test('刻刀以最大指定步长细分封闭边缘', () => {
  const square = [[0,0],[12,0],[12,12],[0,12]];
  const edge = rough(square, rng(5), {amp:0, step:3});
  assert.equal(edge.length, 16);
  assert.deepEqual(edge[5], [12,3]);
});

test('套印误差与旋转受限且底版对齐', () => {
  const plates = register(24, rng(77), {max:1.5});
  assert.deepEqual(plates[0], {x:0,y:0,angle:0});
  assert.equal(plates.length,24);
  assert.ok(plates.every(({x,y,angle}) => Math.max(Math.abs(x),Math.abs(y)) <= 1.5 && Math.abs(angle) <= Math.PI/1200));
});
