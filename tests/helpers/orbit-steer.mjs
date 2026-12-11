// 用同一套拾刀与避险策略驱动模拟单测和浏览器自然局。
export function steer({ actors, drops }) {
  const [player] = actors;
  const rivals = actors.slice(1).filter(actor => actor.knives > 0 && distance(actor, player) < 29);
  let best, score = Infinity;
  for (const drop of drops) {
    const travel = distance(drop, player);
    if (travel < .65 || travel > 30) continue;
    const cost = travel + risk(drop) + distance(drop, { x: 0, z: 0 }) * .22 - Math.min(3, drop.count - 1) * 1.4;
    if (cost < score) { best = drop; score = cost; }
  }

  if (score <= 11 || !rivals.some(actor => distance(actor, player) < reach(actor) + 3)) {
    return best ?? { x: 0, z: 0 };
  }

  let safest = { x: 0, z: 0 }, danger = Infinity;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const point = {
      x: Math.max(-57, Math.min(57, player.x + 9 * Math.cos(angle))),
      z: Math.max(-57, Math.min(57, player.z + 9 * Math.sin(angle))),
    };
    const cost = risk(point) - distance(point, player) * .4 + distance(point, { x: 0, z: 0 }) * .12;
    if (cost < danger) { safest = point; danger = cost; }
  }
  return { ...safest, dash: danger < 105 && rivals.some(actor => distance(actor, player) < reach(actor) + 1) };

  function reach(actor) {
    return 6.5 + actor.knives * .075 + (actor.knives >= player.knives ? 1.6 : 0);
  }

  function risk(target) {
    const x = target.x - player.x, z = target.z - player.z;
    const length = x * x + z * z;
    let cost = 0;
    for (const actor of rivals) {
      const relativeX = actor.x + actor.vx * .42 - player.x;
      const relativeZ = actor.z + actor.vz * .42 - player.z;
      const t = Math.max(.25, Math.min(1, (relativeX * x + relativeZ * z) / Math.max(1, length)));
      const clearance = Math.hypot(relativeX - x * t, relativeZ - z * t);
      cost += Math.max(0, reach(actor) - clearance) ** 2 * 4;
    }
    return cost;
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// 沿目标方向把指针推过满速距离，给两次更新之间的移动留出余量。
export function steerPointer(center, target) {
  const x = target.x - center.x, y = target.y - center.y;
  const length = Math.hypot(x, y);
  const scale = length ? Math.max(1, 90 / length) : 1;
  return { x: center.x + x * scale, y: center.y + y * scale, held: true };
}
