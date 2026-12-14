import test from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../src/minigames/sorter/ui.js';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { createBoundsProjector, createStreetView, layoutFeedback, nameplateBottom, placeArrow } from '../src/minigames/sorter/view.js';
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

test('轮换横幅置于 HUD 下方的上部空位，避让转弯后延伸到上方的车尾', () => {
  const width = 1280, height = 630, hudBottom = 83;
  const banner = { width: 248, height: 46 };
  const train = { left: 660, right: 970, top: 10, bottom: 450 };
  const placed = layoutFeedback({ width, height, hudBottom, banner, train }).banner;
  const centerY = (placed.top + placed.bottom) / 2;
  assert.ok(centerY >= height * .16 && centerY <= height * .24);
  assert.ok(placed.top >= hudBottom + 6 && placed.right <= train.left - 6);
  assert.ok(placed.left >= 0 && placed.right <= width);
});

test('两条投递弹字作为一组向上避让车身，并避开同时出现的击翻横幅', () => {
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

test('威胁箭头即使对手在画面内也贴边，左侧留出文字宽度', () => {
  const left = placeArrow('threat', { left: 46, top: 51 }, { left: 50, top: 51 }, 1440, 810);
  assert.ok(left.x * 1440 >= 68 && left.x * 1440 < 103);
  assert.ok(Math.abs(left.angle - Math.PI) < .001);
});

test('开局全景容得下八车，并为右侧排名榜留出空间', () => {
  const s = createRun();
  for (const [w, h] of [[1280, 650], [1440, 820]]) {
    const view = createStreetView();
    view.fit(w, h);
    view.follow(s.player, s.player, 1, 1);
    for (const car of [s.player, ...s.rivals]) {
      const p = view.project(car.x, car.z, .7);
      assert.ok(p.left >= 4 && p.left <= 82 && p.top >= 8 && p.top <= 94,
        '全景内应能找到 ' + car.name);
    }
  }
});

test('两张车头名牌靠得很近时沿垂直方向错开，远车的牌保持原位', () => {
  const placed = [{ left: 440, right: 560, top: 180, bottom: 200 }];
  assert.equal(nameplateBottom(455, 540, 205, 20, placed), 176);
  assert.equal(nameplateBottom(100, 170, 205, 20, placed), 205);
});

test('投递与截胡弹字居中于上部提示带，追车转弯时横幅同时绕开右榜', () => {
  const width = 1440, height = 810;
  const train = { left: 580, right: 1090, top: 390, bottom: 560 };
  const frame = { width, height, train, hudBottom: 78, delivery: { width: 270, height: 68 } };
  const { delivery } = layoutFeedback(frame);
  const center = (delivery.top + delivery.bottom) / (2 * height);
  assert.ok(center >= .16 && center <= .24);
  const ranking = { left: 1100, right: 1440, top: 0, bottom: 430 };
  const blocked = { ...train, left: 230, top: 80 };
  const { banner } = layoutFeedback({ ...frame, train: blocked, ranking, banner: { width: 198, height: 38 } });
  assert.ok(banner && banner.right <= blocked.left - 6);
  const covered = layoutFeedback({ ...frame, train: { ...blocked, left: 0 }, ranking, banner: { width: 198, height: 38 } });
  assert.ok(!covered.banner, '唯一的空位落入积分板时不应显示横幅');
});

test('横幅避开画面上部的对手车身和名牌', () => {
  const car = { left: 510, right: 730, top: 50, bottom: 178 };
  const train = { left: 560, right: 680, top: 260, bottom: 360, obstacles: [car] };
  const layout = layoutFeedback({ width: 1280, height: 650, hudBottom: 70,
    train, banner: { width: 250, height: 44 } });
  assert.ok(layout.banner && (layout.banner.right < car.left || layout.banner.left > car.right));
  const cramped = layoutFeedback({ width: 1280, height: 650, hudBottom: 70,
    train: { ...train, obstacles: [{ left: 0, right: 1280, top: 0, bottom: 650 }] }, banner: { width: 250, height: 44 } });
  assert.ok(cramped.banner && cramped.banner.bottom < train.top, '拥挤时优先保留横幅，并避开玩家');
});


test('横幅按事件先后各显示 1.4 秒，跳过多帧仍能准时切换', () => {
  const out = { type: 'kill', text: '击翻 截胡王！' };
  const final = { type: 'rush', text: '收工冲刺' };
  const first = ui.updateBannerQueue([], 100, out);
  const queue = ui.updateBannerQueue(first, 100, final);
  assert.equal(first.length, 1);
  assert.equal(ui.updateBannerQueue(queue, 183)[0].text, out.text);
  assert.equal(ui.updateBannerQueue(queue, 184)[0].text, final.text);
  assert.equal(ui.updateBannerQueue(queue, 267)[0].text, final.text);
  assert.equal(ui.updateBannerQueue(queue, 268).length, 0);
});

test('第四条横幅入队时丢弃最早一条，其余按序各显示完整时长', () => {
  let queue = [];
  for (const [tick, text] of ['甲', '乙', '丙', '丁'].entries()) {
    queue = ui.updateBannerQueue(queue, tick, { text });
  }
  assert.deepEqual(queue.map(entry => entry.text), ['乙', '丙', '丁']);
  assert.equal(ui.updateBannerQueue(queue, 87)[0].text, '丙');
  assert.equal(ui.updateBannerQueue(queue, 171)[0].text, '丁');
  assert.equal(ui.updateBannerQueue(queue, 255).length, 0);
});

test('热门与预告邮筒在屏内由邮筒标识，屏外才显示边缘箭头', () => {
  const player = { left: 50, top: 50 };
  for (const kind of ['mailbox', 'preview']) {
    assert.equal(placeArrow(kind, { left: 10, top: 40 }, player, 1280, 650), null);
    const point = placeArrow(kind, { left: -20, top: 41 }, player, 1280, 650);
    assert.ok(point.x > 0 && point.x < .11);
  }
});
