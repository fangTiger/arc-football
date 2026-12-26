// 街灯光斑图：光斑画在灯脚下，着色器按世界坐标取样时南北不颠倒。
import assert from 'node:assert/strict';
import test from 'node:test';
import { lampMaps } from '../src/world/city.js';
import { LAMP_U } from '../src/world/facade.js';
import { lampData, streetHue } from '../src/world/world.js';

test('街灯光斑落在灯脚下，南北不颠倒', () => {
  const drawn = [], before = globalThis.document, { uLampMap, uAoMap, uLampRect } = LAMP_U, kept = [uLampMap.value, uAoMap.value, uLampRect.value.clone()];
  const context = () => new Proxy({}, {
    get: (target, key) => target[key] ?? (key === 'createRadialGradient' ? () => ({ addColorStop() {} })
      : key === 'drawImage' ? (_, x, y, w, h) => { if (w) drawn.push([x + w / 2, y + h / 2]); } : () => {}),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  globalThis.document = { createElement: () => { const g = context(); return { getContext: () => g }; } };
  try {
    // 只在北边（z 小）放一盏灯
    const lamp = { x: -60, z: -420 }, lots = [{ x: -500, z: -500, w: 9, d: 9, rot: 0 }, { x: 500, z: 500, w: 9, d: 9, rot: 0 }];
    const { size } = lampMaps([lamp.x, 5, lamp.z, 1, .6, .2, 1], 1, lots, 'low', [0, 0]), rect = uLampRect.value, map = uLampMap.value;
    const u = (lamp.x - rect.x) * rect.z, v = (lamp.z - rect.y) * rect.w; // 着色器的取样坐标
    assert.ok(drawn.length >= 1);
    for (const [x, y] of drawn) assert.ok(Math.abs(x / size - u) < .002 && Math.abs((map.flipY ? 1 - y / size : y / size) - v) < .002, '光斑不在灯脚下');
    assert.ok(!uAoMap.value.flipY, '墙脚阴影南北颠倒');
  } finally { globalThis.document = before; [uLampMap.value, uAoMap.value] = kept; uLampRect.value.copy(kept[2]); }
});

test('灯色按整条街区分：主干道保持琥珀，水边偏蓝，同一条街不跳色', () => {
  const line = { pts: [[0, 0], [600, 0]], w: 12 }, colors = road => {
    const out = lampData([{ ...line, ...road }]), list = [];
    for (let i = 0; i < out.length; i += 7) list.push(out.slice(i + 3, i + 6));
    return list;
  };
  assert.ok(streetHue({ cls: 0, name: 'shore' }, .1) === null && streetHue({ cls: 1, zone: 'mkt' }, .1) === null);
  assert.ok(colors({ cls: 1, name: 'radial' }).every(([r, , b]) => r > b * 2), '主干道应为暖色');
  const river = colors({ cls: 3, name: 'riverbank' });
  assert.ok(river.length > 5 && river.every(([r, , b]) => b > r * 3), '河岸应为蓝色');
  const ratio = river.map(([, g, b]) => g / b);
  assert.ok(Math.max(...ratio) - Math.min(...ratio) < 1e-6, '同一条街色相应一致');
});
