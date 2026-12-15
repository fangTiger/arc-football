import assert from 'node:assert/strict';
import test from 'node:test';

test('24 格图案各不相同，绘制不污染相邻图格，来历卡材质均有音效', async () => {
  const { drawHeirloom } = await import('../src/season/xmas/house/tree/ornaments.js');
  const { heirlooms } = await import('../src/season/xmas/house/data/heirlooms.js');
  const designs = new Set();
  for (let id = 1; id <= 24; id++) {
    const trace = [];
    let depth = 0;
    // 纹理图集与说明卡共用同一套坐标，记录路径，避免依赖浏览器截图。
    const ctx = new Proxy({
      save() { depth++; }, restore() { depth--; },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
    }, {
      get(target, name) {
        return target[name] ?? ((...args) => {
          if (name === 'moveTo' || name === 'lineTo' || name === 'bezierCurveTo' || name === 'quadraticCurveTo') {
            assert.ok(args.every(v => v >= 0 && v <= 128), '第 ' + id + ' 格坐标越界');
          }
          trace.push([name, ...args]);
        });
      },
    });
    drawHeirloom(ctx, id);
    assert.ok(trace.length > 12, '第 ' + id + ' 格应有可见图案');
    assert.equal(depth, 0);
    designs.add(JSON.stringify(trace));
    assert.ok(['glass', 'wood', 'metal', 'straw'].includes(heirlooms[id - 1].sound));
  }
  assert.equal(designs.size, 24);
});
