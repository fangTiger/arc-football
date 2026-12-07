import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { makeLetter } from '../src/venue/post/letter.js';

test('纸纹仅在选择开启时绘制，只有实时信件使用金纸', t => {
  const colors = [];
  const ctx = new Proxy({}, { get(target, key) {
    if (key === 'fillRect') return () => colors.push(target.fillStyle);
    if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
    return () => {};
  } });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.document; });
  const scene = new Scene();
  function paint(options, action) {
    colors.length = 0;
    makeLetter(scene, options).paint(action, true);
    return { paper: colors[0], dots: colors.filter(color => color === '#986d4a18').length };
  }
  const action = { category: 'pos', currency: 'EUR' };
  assert.deepEqual(paint(undefined, action), { paper: '#f4dfb4', dots: 0 });
  assert.deepEqual(paint({ textureScale: .5, paper: true }, action), { paper: '#f4dfb4', dots: 360 });
  assert.deepEqual(paint({ paper: true }, { ...action, live: true }), { paper: '#e8aa3d', dots: 360 });
});
