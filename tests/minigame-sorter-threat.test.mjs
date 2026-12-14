import test from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../src/minigames/sorter/ui.js';

test('右上追兵警示避开暂停按钮后，新的位置也须避开紧邻的排名榜', () => {
  const panels = [
    { left: 14, right: 288, top: 14, bottom: 88 },
    { left: 1201, right: 1426, top: 64, bottom: 285 },
    { left: 1350, right: 1426, top: 14, bottom: 52 },
  ];
  assert.equal(typeof ui.placeThreatLabel, 'function');
  const position = ui.placeThreatLabel({ x: 1380, y: 32, width: 1440, height: 810 }, 165, 34, panels);
  for (const box of panels) {
    assert.ok(position.x - 82.5 >= box.right + 4 || position.x + 82.5 <= box.left - 4 ||
      position.y - 17 >= box.bottom + 4 || position.y + 17 <= box.top - 4);
  }
  assert.ok(position.x + 82.5 <= 1440 && position.y - 17 >= 0);
  assert.ok(position.x + 82.5 >= 1390 || position.y - 17 < 45);
});

test('榜单擦到车尾时只挪进右侧空隙，近边反复进出不抖动', () => {
  const board = { left: 1201, right: 1426, top: 64, bottom: 290 };
  const tail = { left: 600, right: 1203, top: 165, bottom: 470 };
  assert.ok(ui.boxesOverlap(board, tail));
  assert.ok(!ui.boxesOverlap(board, { ...tail, right: board.left }));
  assert.ok(!ui.boxesOverlap(board, { ...tail, right: 1100 }));
});

test('右侧没有横向余量时保持右侧向下避让，左上 HUD 也能避开长车尾', () => {
  const viewport = { width: 1280, height: 650 };
  const board = { left: 1056, right: 1266, top: 64, bottom: 286 };
  const tail = { left: 550, right: 1280, top: 118, bottom: 355 };
  assert.equal(typeof ui.panelPosition, 'function');
  assert.ok(ui.boxesOverlap(board, tail));
  assert.ok(!ui.boxesOverlap(board, { ...tail, top: board.bottom }));
  const hud = { left: 14, right: 283, top: 14, bottom: 77 };
  const leftTail = { left: 0, right: 500, top: 68, bottom: 264 };
  const cleared = ui.panelPosition(hud, leftTail, viewport, [board]);
  assert.ok(hud.bottom + cleared.y < leftTail.top || hud.top + cleared.y > leftTail.bottom ||
    hud.left + cleared.x > leftTail.right);
});

test('榜单盖到玩家或对手车尾时淡化，车队离开后恢复', () => {
  const board = { left: 980, right: 1240, top: 60, bottom: 230 };
  const player = { left: 500, right: 580, top: 280, bottom: 365 };
  const rival = { left: 962, right: 984, top: 172, bottom: 200 };
  assert.equal(typeof ui.boardObscuresFleet, 'function');
  assert.ok(ui.boardObscuresFleet(board, { ...player, obstacles: [rival] }));
  assert.ok(ui.boardObscuresFleet(board, { ...rival, obstacles: [] }));
  assert.ok(!ui.boardObscuresFleet(board, { ...player, obstacles: [{ ...rival, right: 979 }] }));
});
