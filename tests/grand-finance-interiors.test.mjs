import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Scene } from 'three';
import { buildHall as buildVaultHall } from '../src/venue/vault/hall.js';
import { buildHall as buildMintHall } from '../src/venue/mint/workshop.js';

function canvasDocument(t) {
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  globalThis.document = { createElement() {
    const canvas = {};
    const callbacks = {
      createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4) }; },
      getImageData(...args) { return this.createImageData(args[2], args[3]); },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return this.createLinearGradient(); },
      measureText(text) { return { width: String(text).length * 18 }; },
    };
    const context = new Proxy(callbacks, { get: (target, key) => target[key] ?? (() => {}) });
    canvas.getContext = () => context;
    return canvas;
  } };
}

test('金库和造币厂的高厅在真实场景中保留高跨布景及数据设施', t => {
  canvasDocument(t);
  const vault = new Scene();
  const { facilities, door } = buildVaultHall(vault);
  assert.ok(new Box3().setFromObject(vault).max.y >= 16, '金库大厅至少为双层高度');
  assert.ok(new Box3().setFromObject(door.root).getSize(door.root.position.clone()).y > 11, '巨门的原有表盘随门体增大');
  assert.deepEqual(facilities.map(([id]) => id), ['door', 'deposit', 'dispatch']);

  const mint = new Scene();
  const { crane } = buildMintHall(mint);
  assert.ok(new Box3().setFromObject(mint).max.y >= 24, '造币车间有高跨屋架');
  assert.ok(crane?.isGroup && crane.position.y > 2, '桥架在上层吊轨运行');
});
