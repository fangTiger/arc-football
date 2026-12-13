import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { createBoundsProjector, createStreetView, layoutFeedback, placeArrow } from '../src/minigames/sorter/view.js';
import { createRun, MAILBOXES } from '../src/minigames/sorter/rules.js';

test('实时箭头指向视野上方的金信时贴近屏幕边缘，给信封和标签留出空间', () => {
  for (const [w, h] of [[1440, 810], [1280, 630]]) {
    const arrow = placeArrow('gold', { left: 43, top: 25 }, { left: 51, top: 52 }, w, h);
    assert.ok(arrow.y * h >= 12 && arrow.y * h <= 24);
    assert.ok(arrow.x < .43 && arrow.angle < 0);
    const right = placeArrow('gold', { left: 75, top: 50 }, { left: 50, top: 50 }, w, h);
    assert.ok(w * (1 - right.x) >= 44.99 && w * (1 - right.x) <= 55.01);
  }
});

test('1280 与 1440 开局能看清车辆、两个邮筒，指针投影与地面互逆', () => {
  for (const [width, height] of [[1280, 650], [1440, 820]]) {
    const view = createStreetView();
    view.fit(width, height);
    const player = { x: 0, z: 0, vx: 0, vz: 0 };
    view.follow(player, player, 1);
    const center = view.project(0, 0);
    assert.ok(center.left > 35 && center.left < 65 && center.top > 30 && center.top < 70);
    const boxes = MAILBOXES.map(b => view.project(b.x, b.z, 1));
    assert.ok(boxes.filter(b => b.left > 4 && b.left < 96 && b.top > 6 && b.top < 94).length >= 2);
    for (const { bag } of MAILBOXES) {
      const state = createRun({ pool: [{ bag, at: 0, tier: 'small', live: false }] });
      const mail = state.letters[0], p = view.project(mail.x, mail.z, .5);
      assert.ok(p.left > 3 && p.left < 97 && p.top > 3 && p.top < 97, '开局第一封 ' + bag + ' 信应在画面内');
    }
    const target = view.project(3, -4);
    const steer = view.direction(target.left / 50 - 1, 1 - target.top / 50, player);
    assert.ok(Math.abs(steer.x / steer.z + .75) < 1e-6);
    // 两个物理步之间的半帧也要移动，跟拍和前视都要连续。
    const next = { ...player, x: 3, vx: 2 };
    const last = view.camera.position.x;
    view.follow(player, next, .5);
    const middle = view.camera.position.x;
    view.follow(player, next, 1);
    assert.ok(last < middle && middle < view.camera.position.x);
  }
});

test('班次横幅置于 HUD 下方的上部空位，避让转弯后延伸到上方的车尾', () => {
  const width = 1280, height = 630, hudBottom = 83;
  const banner = { width: 248, height: 46 };
  const train = { left: 660, right: 970, top: 10, bottom: 450 };
  const placed = layoutFeedback({ width, height, hudBottom, banner, train }).banner;
  const centerY = (placed.top + placed.bottom) / 2;
  assert.ok(centerY >= height * .16 && centerY <= height * .24);
  assert.ok(placed.top >= hudBottom + 6 && placed.right <= train.left - 6);
  assert.ok(placed.left >= 0 && placed.right <= width);
});

test('两条投递弹字作为一组向上避让车身，并避开同时出现的升班横幅', () => {
  const width = 1440, height = 810, hudBottom = 92;
  const train = { left: 610, right: 850, top: 267, bottom: 503 };
  const delivery = { width: 288, height: 85 };
  const centered = layoutFeedback({ width, height, hudBottom, delivery, train }).delivery;
  assert.ok(centered.bottom <= train.top - 6);
  assert.equal((centered.left + centered.right) / 2, width / 2);
  const placed = layoutFeedback({ width, height, hudBottom, delivery, train, banner: { width: 235, height: 51 } });
  const a = placed.banner, b = placed.delivery;
  assert.ok(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  assert.ok(b.right <= train.left || b.left >= train.right || b.bottom <= train.top || b.top >= train.bottom);
  assert.ok(b.top >= hudBottom + 6);
});

test('画面容不下提示时不遮挡车与长龙，下一帧有空位再出现', () => {
  const train = { left: 0, right: 320, top: 35, bottom: 240 };
  const banner = { width: 196, height: 40 }, delivery = { width: 172, height: 75 };
  const frame = { width: 320, height: 240, hudBottom: 48, banner, delivery };
  const busy = layoutFeedback({ ...frame, train });
  assert.ok(!busy.banner && !busy.delivery);
  const free = layoutFeedback({ ...frame, train: { ...train, top: 201 } });
  assert.ok(free.banner && free.delivery);
});

test('屏幕包围盒来自逐帧实例几何体的投影并合并整条车尾', () => {
  const view = createStreetView();
  view.fit(1200, 600);
  const car = { x: 0, z: 0, vx: 0, vz: 0 };
  view.follow(car, car, 1);
  const object = new InstancedMesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial(), 2);
  object.setMatrixAt(0, new Matrix4().makeScale(2, 1, 1).setPosition(0, 1, 0));
  object.setMatrixAt(1, new Matrix4().makeTranslation(-8, 1, -6));
  const projector = createBoundsProjector(view.camera);
  projector.reset();
  projector.include(object, 0);
  const body = projector.pixels(1200, 600);
  projector.include(object, 1);
  const train = projector.pixels(1200, 600);
  assert.ok(train.left < body.left && train.top < body.top);
  for (const [x, z, y] of [[2, 1, 2], [-9, -7, 2], [-7, -5, 0]]) {
    const p = view.project(x, z, y);
    assert.ok(train.left <= p.left * 12 + 1e-5 && train.right >= p.left * 12 - 1e-5);
    assert.ok(train.top <= p.top * 6 + 1e-5 && train.bottom >= p.top * 6 - 1e-5);
  }
  projector.reset();
  projector.include(object, 0);
  assert.equal(projector.pixels(1200, 600).left, body.left);
  object.geometry.dispose(); object.material.dispose(); object.dispose();
});
