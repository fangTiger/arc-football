// 进门镜头：写实画面就绪前停在门口，就绪后再淡入室内；离场和已就绪时不停。
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { startVenueTransition } from '../src/venue/transition.js';

globalThis.innerWidth = 1280; globalThis.innerHeight = 720;

/** 搭一套最小的城市、场所和引擎，记录每帧淡入比例。 */
function setup(entering, firstFestiveFrame) {
  const camera = () => new PerspectiveCamera(50, 16 / 9, .1, 2000), mixes = [];
  const engine = {
    renderer: { getRenderTarget: () => null, setRenderTarget() {}, compileAsync: async () => {} },
    setDual() {}, setView() {}, setGrade() {}, lerpGrade: (from, to, mix) => { mixes.push(mix); },
  };
  const city = {
    id: 'map', scene: new Scene(), camera: camera(), lookTarget: () => new Vector3(), setTransition() {}, aimCamera() {},
    venueView: () => ({ view: { pos: [80, 40, 80], target: [0, 10, 0] }, place: { base: new Vector3() } }),
  };
  city.camera.position.set(300, 200, 300);
  const venue = { id: 'lending', scene: new Scene(), camera: camera(), grade: {}, firstFestiveFrame };
  const t0 = performance.now(), travel = startVenueTransition(engine, city, venue, entering);
  return { travel, mixes, at: ms => travel.update(t0 + ms) };
}
const flush = () => new Promise(done => setImmediate(done));

test('写实画面没好时停在门口，不露出室内', async () => {
  let ready;
  const { travel, mixes, at } = setup(true, () => new Promise(done => { ready = done; }));
  await flush();
  for (let ms = 0; ms <= 6000; ms += 100) at(ms);
  assert.ok(travel.progress(), '还没进门');
  assert.ok(mixes.every(mix => mix === 0), '等待期间室内不应淡入');
  const held = travel.progress().progress;
  assert.ok(held > .7 && held < .73, '应停在门口，实际 ' + held);
  ready(); await flush();
  at(6200);
  assert.ok(travel.progress().progress > held, '就绪后继续前进');
  at(6700);
  assert.equal(travel.progress(), null, '就绪后走完剩下的一段');
});

test('写实画面已就绪、没有写实层或离场时不停留', async () => {
  for (const [entering, wait] of [[true, async () => {}], [true, () => null], [true, undefined], [false, () => new Promise(() => {})]]) {
    const { travel, at } = setup(entering, wait);
    await flush();
    at(1000); assert.ok(travel.progress());
    at(1800); assert.equal(travel.progress(), null);
  }
});
