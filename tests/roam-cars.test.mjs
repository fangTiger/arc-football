import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { readPack } from './helpers/pack.mjs';

/** 只读位置和索引，足够检查车身是否有洞。 */
async function readCars() {
  const bytes = Buffer.from(await readPack(new URL('../public/assets/street/cars.pack', import.meta.url))), size = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + size)), start = 28 + size;
  const read = i => {
    const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[i], from = start + (json.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
    const Kind = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[componentType], length = count * (type === 'VEC3' ? 3 : 1);
    return new Kind(new Uint8Array(bytes.subarray(from, from + length * Kind.BYTES_PER_ELEMENT)).buffer);
  };
  return json.meshes.map(({ name, primitives: [{ attributes, indices }] }) => ({ name, position: read(attributes.POSITION), index: read(indices) }));
}

test('各款车的车窗都有玻璃，视线不会穿过车厢', async () => {
  const cars = await readCars();
  assert.deepEqual(cars.map(({ name }) => name).sort(), ['ambulance', 'box', 'bus', 'fire', 'hatch', 'lorry', 'pickup', 'sedan', 'suv', 'van']);
  for (const { name, position, index } of cars) {
    const at = i => new Vector3().fromArray(position, i * 3), corners = [...index].map(at), high = Math.max(...corners.map(p => p.y));
    const hit = (origin, direction) => {
      const ray = new Ray(origin, direction.normalize()), point = new Vector3();
      for (let i = 0; i < corners.length; i += 3) if (ray.intersectTriangle(corners[i], corners[i + 1], corners[i + 2], true, point)) return true;
      return false;
    };
    // 车窗高度取车高的 78%，从前后左右四面平视
    for (const [x, z] of [[.31, 9], [-.31, 9], [.31, -9], ...[9, -9].map(x => [x, name === 'lorry' ? 2 : .13])]) { // 敞篷货车的车斗没有顶，侧面看驾驶室
      const side = Math.abs(x) > 1;
      assert.ok(hit(new Vector3(x, high * .78, z), side ? new Vector3(-x, 0, 0) : new Vector3(0, 0, -z)), `${name} 车身有洞：从 ${x},${z} 可以看穿`);
    }
  }
});
