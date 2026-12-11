import assert from 'node:assert/strict';
import { same } from './helpers/same.mjs';
import test from 'node:test';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/catalog.js';
import { portYard } from '../src/world/port-yard.js';

test('堆场光池与高杆灯共用坐标，箱垛与设备各用一个实例批次', () => {
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
    }) }),
  };
  try {
    const dock = LAYOUT.find(place => place.id === 'dock').pos;
    for (const low of [false, true]) {
      const scene = new THREE.Scene(), lights = [];
      const count = portYard(scene, lights, dock, low);
      const pools = scene.getObjectByName('portPool');
      assert.ok(pools.isInstancedMesh, '高杆灯光池应合为一个实例批次');
      const boxes = scene.getObjectByName('port-containers');
      assert.equal(boxes.count, count);
      assert.equal(boxes.geometry.index.count, 30);
      assert.equal(boxes.material.emissive.getHex(), 0);
      const matrix = new THREE.Matrix4();
      const apron = scene.getObjectByName('dock-apron');
      assert.ok(apron?.isMesh, '码头门楼与集卡道之间应铺设通道');
      assert.equal(apron.position.x, dock[0]);
      assert.ok(apron.position.z - apron.geometry.parameters.height / 2 <= dock[1] + 22);
      const tiers = new Set();
      for (let i = 0; i < boxes.count; i++) {
        boxes.getMatrixAt(i, matrix);
        tiers.add(matrix.elements[5]);
        const [x, , z] = matrix.elements.slice(12, 15);
        assert.ok(Math.abs(x - apron.position.x) >= 18.5 ||
          Math.abs(z - apron.position.z) >= apron.geometry.parameters.height / 2 + 1.45, '箱垛不能占据码头通道');
      }
      assert.deepEqual([...tiers].sort(), [1, 2, 3, 4]);
      const polePositions = new Set();
      for (let i = 0; i < lights.length; i += 7) {
        if (lights[i + 1] === 34) polePositions.add(lights[i] + ':' + lights[i + 2]);
      }
      assert.equal(pools.count, polePositions.size);
      for (let i = 0; i < pools.count; i++) {
        pools.getMatrixAt(i, matrix);
        assert.ok(polePositions.delete(matrix.elements[12] + ':' + matrix.elements[14]));
        assert.ok(matrix.elements[13] > .4, '光池必须在城市地表上方');
      }
      for (const name of ['port-gantries', 'port-trucks']) {
        const equipment = scene.getObjectByName(name);
        assert.ok(equipment.isInstancedMesh);
        same(equipment.parent, scene, '设备应挂在场景根上');
        assert.ok(equipment.count > 0);
      }
      assert.equal(scene.children.length, low ? 6 : 7);
    }
  } finally {
    globalThis.document = previousDocument;
  }
});
