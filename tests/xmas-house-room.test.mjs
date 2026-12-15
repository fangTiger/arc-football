import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Texture, Vector3 } from 'three';
import { createRoom } from '../src/season/xmas/house/scene.js';

function makeRoom(options) {
  const scene = new Scene(), camera = new PerspectiveCamera(50, 16 / 9);
  const windowTexture = new Texture(), fireTexture = new Texture();
  const room = createRoom({ scene, camera, windowTexture, fireTexture, ...options });
  const project = y => room.treeRoot.localToWorld(new Vector3(0, y, 0)).project(camera);
  return { scene, camera, windowTexture, fireTexture, room, project };
}

test('只在启用收音机时布置机身，刻度灯随播放变亮', () => {
  const closed = makeRoom({ radioEnabled: false });
  assert.ok(!closed.scene.getObjectByName('house-radio'));
  closed.room.dispose();
  const { room, scene } = makeRoom({ radioEnabled: true });
  const dial = scene.getObjectByName('house-radio-dial');
  assert.ok(scene.getObjectByName('house-radio') && dial);
  const dim = dial.material.emissiveIntensity;
  room.update(.8, 800, { radioPlaying: true });
  assert.ok(dial.material.emissiveIntensity > dim);
  room.update(.8, 1600, { radioPlaying: false });
  assert.ok(Math.abs(dial.material.emissiveIntensity - dim) < .01);
  room.dispose();
});

test('窄屏客厅能点到整个收音机正面', () => {
  const { room, camera } = makeRoom({ radioEnabled: true });
  camera.aspect = 320 / 844;
  room.update(1, 1000, {});
  for (const [x, y] of [[-.31, .415], [.31, .015]]) {
    const point = room.radioModel.localToWorld(new Vector3(x, y, .175)).project(camera);
    assert.ok(Math.abs(point.x) < .95 && Math.abs(point.y) < .95, '收音机边缘应位于屏幕内');
  }
  room.dispose();
});

test('客厅可拾取树和五个站点，绕灯时全树可见，举高后树尖接近中央', () => {
  const { camera, room, project } = makeRoom();
  room.update(0, 0, {});
  assert.ok(room.pick(project(1)) === 1, '从门口点击树能进入装树机位');
  const box = room.treeRoot.localToWorld(new Vector3(.98, .15, .66)).project(camera);
  assert.ok(room.pick(box) === 1, '门口点击纸箱外侧也应进入装树机位');
  for (let id = 1; id <= 5; id++) {
    const from = camera.position.clone();
    room.station(id);
    room.update(.4, 400, {});
    const middle = camera.position.clone();
    room.update(.4, 800, {});
    assert.ok(from.distanceTo(middle) > .05 && camera.position.distanceTo(middle) > .05, '平滑移动到站点');
    assert.ok(room.pick({ x: 0, y: 0 }) === id, '镜头中央对准站点 ' + id);
    if (id === 1) {
      const height = (project(2.2).y - project(0).y) / 2;
      assert.ok(height > .63 && height < .71, '树高应占画面约三分之二');
      room.update(.5, 1300, { lift: 1 });
      assert.ok(Math.abs(project(2.2).y) < .24, '对准树尖');
    }
  }
  room.dispose();
});

test('睡猫抬头拨爪，灯光变化，炉边贴图和窗景归创建方所有', () => {
  const { scene, windowTexture, fireTexture, room } = makeRoom();
  const paw = scene.getObjectByName('tabby-paw'), head = scene.getObjectByName('tabby-head');
  const before = paw.position.y, tilt = head.rotation.x;
  room.paw();
  room.nod();
  room.update(.33, 330, { lit: true, heat: .93, dim: true, pickle: true });
  assert.ok(paw.position.y > before && head.rotation.x !== tilt, '猫响应装树');
  room.update(1.2, 1530, { morning: true });
  assert.ok(Math.abs(paw.position.y - before) < .001, '拨爪结束');
  let disposed = 0, points = 0;
  for (const map of [windowTexture, fireTexture]) map.addEventListener('dispose', () => disposed++);
  scene.traverse(o => { if (o.isPointLight) points++; });
  assert.ok(points <= 4);
  room.dispose();
  assert.ok(scene.children.length === 0 && disposed === 0, '只释放室内持有的资源');
});

test('炉边机位同时看得到睡猫、火焰与钟', () => {
  const { room, scene, camera } = makeRoom();
  room.station(6);
  room.update(.8, 800, {});
  const cat = scene.getObjectByName('tabby-head').getWorldPosition(new Vector3());
  const flame = scene.getObjectByName('hearth-flame').getWorldPosition(new Vector3());
  const clock = new Vector3(-.51, 1.721, -2.18);
  for (const point of [cat, flame, clock]) {
    point.project(camera);
    assert.ok(Math.abs(point.y) < .9 && Math.abs(point.x) < .9, '主体留出画面边距');
  }
  room.dispose();
});

test('平安夜窗外雪变密，清晨窗景加蓝白雾层，夜晚恢复', () => {
  const { scene, room } = makeRoom();
  const mist = scene.getObjectByName('dawn-mist'), snow = scene.getObjectByName('window-snow');
  assert.ok(mist && snow && !mist.visible);
  const flakes = snow.geometry.drawRange.count;
  room.update(.2, 500, { eve: true });
  assert.ok(snow.geometry.drawRange.count > flakes);
  room.update(.2, 700, { morning: true });
  assert.ok(mist.visible && mist.material.opacity > .2);
  room.update(.2, 900, {});
  assert.ok(!mist.visible);
  room.dispose();
});

test('竖屏壁炉能操作两端挂钩和拨火棍，炉边模式不截掉长袜', () => {
  const { camera, room } = makeRoom();
  camera.aspect = 390 / 844;
  for (const id of [2, 6]) {
    room.station(id);
    room.update(1, 1000, {});
    for (const x of [-1.76, -1.432, .413]) {
      const pt = new Vector3(x, 1.312, -2.03).project(camera);
      assert.ok(Math.abs(pt.x) < .92, '竖屏机位 ' + id + ' 截掉了挂钩或拨火棍');
    }
  }
  room.dispose();
});
