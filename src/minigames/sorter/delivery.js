import { distance2, MAILBOXES } from './world.js';
import { STEP, updateTail } from './vehicles.js';

export const multiplier = n => n >= 40 ? 3 : n >= 20 ? 2 : n >= 10 ? 1.5 : 1;

export function finishOrder(s, car, events) {
  const order = car.delivering;
  if (!order) return;
  if (order.count) {
    const { box, count, score, multiplier, hot } = order;
    events.push({ type: 'deliver', id: car.id, box, count, score, multiplier, hot, x: MAILBOXES[box].x, z: MAILBOXES[box].z });
    const best = s.stats.biggest;
    if (!car.id && (order.count > best.count || order.count === best.count && order.score > best.score))
      s.stats = { ...s.stats, biggest: { count: order.count, score: order.score } };
  }
  car.delivering = null;
}

export function vacuum(s, car, events) {
  const box = car.cargo.length && MAILBOXES.find(b => distance2(car, b) <= b.radius * b.radius);
  if (car.delivering && car.delivering.box !== box?.id) finishOrder(s, car, events);
  if (!box) return;
  const order = car.delivering ? { ...car.delivering } :
    { box: box.id, count: 0, multiplier: 1, base: 0, score: 0, credit: 0, hot: false };
  car.delivering = order;
  order.credit += STEP * 25;
  if (order.credit < 1 - 1e-9) return;
  order.credit -= 1;
  order.count++;
  order.multiplier = multiplier(order.count);
  const hot = box.id === s.hotBox;
  order.hot ||= hot;
  // 每封按吸入当时的热门/冲刺加权，跨档时整单补齐倍数。
  order.base += 10 * (hot ? 2 : 1) * (s.rush ? 1.5 : 1);
  const score = order.base * order.multiplier;
  car.banked += score - order.score;
  order.score = score;
  car.cargo = car.cargo.slice(1);
  updateTail(car);
  events.push({ type: 'vacuum', id: car.id, box: box.id, count: order.count, multiplier: order.multiplier, hot });
  if (!car.cargo.length) finishOrder(s, car, events);
}
