import { CITY_WHALE_THRESHOLDS } from '../../config.js';

export const STEP = 1 / 60;
export const EDGE = 60;
export const MAX_AI = 15;
export const MAX_KNIVES = 54;
const GROUND_LIMIT = 144;
export const MAX_DROPS = GROUND_LIMIT + 96;
export const DASH_COOLDOWN = 2.2;
export const CAMERA_TILT = 55 * Math.PI / 180;
export const CAMERA_DISTANCE = 37;
export const cameraZoom = knives => 1 + Math.min(.4, Math.max(0, knives - 4) * .0055);
export const PERSONALITIES = ['timid', 'aggressive', 'hunter'];
const TAU = Math.PI * 2;
const WINDOW = 38;
const CLASH = .65 ** 2;
const BODY = .94 ** 2;
const limit = value => Math.max(1 - EDGE, Math.min(EDGE - 1, value));
const square = (x, z) => x * x + z * z;

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

export const orbitRadius = count => 2.15 + .075 * count;
export const arenaScore = (time, peak, kills) => Math.floor(time * 12) + peak * 45 + kills * 250;
export function transferReward(amount) {
  const { blue, white, gold } = CITY_WHALE_THRESHOLDS;
  return amount >= gold ? 96 : amount >= white ? 64 : amount >= blue ? 7 : amount > 0 ? 1 : 0;
}

function aim(out, x, z) {
  const length = Math.hypot(x, z) || 1;
  out.x = x / length;
  out.z = z / length;
}

export function decide(actor, actors, drops, count, personality, out) {
  let nearest, threat, prey;
  let near = Infinity, danger = Infinity, hunt = Infinity;
  for (const other of actors) {
    if (other === actor || !other.active) continue;
    const dist = square(other.x - actor.x, other.z - actor.z);
    if (dist < near) { nearest = other; near = dist; }
    if (other.knives > actor.knives && dist < danger) { threat = other; danger = dist; }
    if (other.knives < actor.knives && dist < hunt) { prey = other; hunt = dist; }
  }
  const timid = personality === 'timid';
  if (threat && ((timid && actor.knives <= 12 && danger < 18 ** 2)
    || (personality === 'hunter' && danger < 12 ** 2))) {
    aim(out, actor.x - threat.x, actor.z - threat.z);
    // 将逃跑方向向场内偏转，避免贴边原地踏步。
    if ((Math.abs(actor.x) > 54 && actor.x * out.x > 0) || (Math.abs(actor.z) > 54 && actor.z * out.z > 0)) {
      aim(out, -actor.x * .6 - out.z * 40, -actor.z * .6 + out.x * 40);
    }
    return;
  }
  let target = personality === 'aggressive' ? nearest : personality === 'hunter' && hunt < 54 ** 2 ? prey : null;
  if (!target && actor.knives < MAX_KNIVES) {
    let closest = Infinity;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      if (drop.wait > 0 || drop.owner) continue;
      const dist = square(drop.x - actor.x, drop.z - actor.z);
      if (dist >= closest) continue;
      closest = dist;
      target = drop;
    }
  }
  target ??= nearest;
  aim(out, (target?.x ?? 0) - actor.x, (target?.z ?? 0) - actor.z);
}

function makeActor(id) {
  return { id, x: 0, z: 0, vx: 0, vz: 0, angle: 0, knives: 0, active: false, flash: 0, shield: 0, rethink: 0, patrolLeft: 0,
    intent: { x: 0, z: 0 }, personality: PERSONALITIES[(id - 1) % 3],
    bx: new Float32Array(MAX_KNIVES), bz: new Float32Array(MAX_KNIVES) };
}

function layOrbit(actor) {
  const spacing = TAU / actor.knives;
  const radius = actor.radius = orbitRadius(actor.knives);
  for (let i = 0; i < actor.knives; i++) {
    const angle = actor.angle + i * spacing;
    actor.bx[i] = actor.x + Math.cos(angle) * radius;
    actor.bz[i] = actor.z + Math.sin(angle) * radius;
  }
}

function disarm(actor, i) {
  actor.knives--;
  actor.bx[i] = actor.bx[actor.knives];
  actor.bz[i] = actor.bz[actor.knives];
}

export function createArena(seed, event = () => {}) {
  const actors = Array.from({ length: MAX_AI + 1 }, (_, i) => makeActor(i));
  const [player, threat, weak] = actors;
  const drops = Array.from({ length: MAX_DROPS }, () => ({}));
  const game = { actors, player, drops, start, step, collide, hit, finish, transfer, cluster,
    phase: 'intro', dropCount: 0, practiceStage: 0, cooldown: 0, time: 0, kills: 0, combo: 0,
    peak: 0, wave: 0, rains: 0, get score() { return arenaScore(game.time, game.peak, game.kills); } };
  let regularDrops, random, dashLeft, dx, dz, facingX, facingZ, nextSupply, nextWave, nextQuiet, comboLeft, escapeTime, practiceHarvested;

  function place(actor, x, z, knives) {
    actor.x = x;
    actor.z = z;
    actor.vx = actor.vz = 0;
    actor.knives = knives;
    actor.angle = random() * TAU;
    actor.flash = actor.shield = 0;
    actor.intent.x = actor.intent.z = 0;
    actor.rethink = actor.patrolLeft = 0;
    actor.active = true;
    layOrbit(actor);
  }

  function spawn(actor) {
    // 按最宽纵向视角及最远镜头留出余量，覆盖跟随滞后及 AI 头顶名牌。
    const distance = CAMERA_DISTANCE * cameraZoom(MAX_KNIVES);
    const outside = z => {
      const offset = z - player.z;
      const dz = offset - Math.sign(offset) * 2;
      const y = dz < 0 ? 0 : 2.55;
      const depth = distance - y * Math.sin(CAMERA_TILT) - dz * Math.cos(CAMERA_TILT);
      const vertical = y * Math.cos(CAMERA_TILT) - dz * Math.sin(CAMERA_TILT);
      return Math.abs(vertical) > depth * Math.tan(21 * Math.PI / 180) * 1.08;
    };
    let x = player.x, z = player.z + (player.z < 0 ? 45 : -45);
    const first = random() * TAU;
    for (let i = 0; i < 24; i++) {
      const angle = first + i * TAU / 24, radius = 25 + random() * 20;
      const candidateX = player.x + Math.cos(angle) * radius;
      const candidateZ = player.z + Math.sin(angle) * radius;
      if (limit(candidateX) !== candidateX || limit(candidateZ) !== candidateZ || !outside(candidateZ)) continue;
      if (actors.some(other => other.active && square(other.x - candidateX, other.z - candidateZ) < 5 ** 2)) continue;
      x = candidateX;
      z = candidateZ;
      break;
    }
    place(actor, x, z, Math.min(20, 2 + Math.floor(random() * 6) + game.wave * 2));
  }

  function patrol(actor) {
    const x = actor.x - player.x, z = actor.z - player.z;
    const distance = Math.hypot(x, z);
    const aggressive = actor.personality === 'aggressive';
    const hunter = actor.personality === 'hunter';
    if (actor.patrolLeft <= 0) {
      actor.patrolLeft = 1.25 + random() * 1.5;
      actor.stayNear = random() < .78;
      actor.patrolRadius = (aggressive ? 9 : hunter ? 10 : 12) + random() * 7;
    }
    if (actor.stayNear || (aggressive || hunter) && distance > 19) {
      const angle = Math.atan2(z, x) + (actor.id % 2 ? .63 : -.63);
      const radius = hunter && actor.knives + 5 < player.knives ? actor.patrolRadius + 3 : actor.patrolRadius;
      aim(actor.intent, limit(player.x + Math.cos(angle) * radius) - actor.x,
        limit(player.z + Math.sin(angle) * radius) - actor.z);
    } else decide(actor, actors, drops, game.dropCount, actor.personality, actor.intent);
  }

  function mergeDrop(x, z, count, temporary, preferResting = false) {
    let closest, distance = Infinity;
    for (let i = 0; i < game.dropCount; i++) {
      const item = drops[i];
      if (item.temporary !== temporary) continue;
      const occupied = item.owner ? EDGE ** 2 : preferResting && item.wait > 0 ? 8 ** 2 : 0;
      const score = square(item.x - x, item.z - z) + occupied;
      if (score >= distance) continue;
      closest = item;
      distance = score;
    }
    closest.count += count;
    closest.age = 0;
    return closest;
  }

  function removeDrop(index, item) {
    if (!item.temporary) regularDrops--;
    drops[index] = drops[--game.dropCount];
    drops[game.dropCount] = item;
  }

  function drop(x, z, vx, vz, wait, height, { count = 1, temporary = false, scatter = false } = {}) {
    x = limit(x);
    z = limit(z);
    if (temporary ? game.dropCount - regularDrops >= MAX_DROPS - GROUND_LIMIT : regularDrops >= GROUND_LIMIT) {
      const item = mergeDrop(x + vx * .15, z + vz * .15, count, temporary, wait > 0);
      if (wait > 0 && item.wait <= 0 && !item.owner) {
        Object.assign(item, { x, z, vx, vz, wait, height, scatter, falling: height > 0 });
      }
      return;
    }
    if (!temporary) regularDrops++;
    Object.assign(drops[game.dropCount++], {
      x, z, vx, vz, wait, height, count, temporary, scatter, falling: height > 0, owner: null, age: 0, rainAge: 0,
    });
  }

  function scatter(x, z, count) {
    for (let i = 0; i < count; i++) {
      const angle = (i + random() * .65) * TAU / count, speed = 7 + random() * 17;
      drop(x, z, Math.cos(angle) * speed, Math.sin(angle) * speed, .32, 0, { scatter: true });
    }
  }

  function cluster(x, z, count, radius = 5, falling = false, temporary = false) {
    for (let i = 0; i < count; i++) {
      const angle = random() * TAU, span = Math.sqrt(random()) * radius;
      drop(x + Math.cos(angle) * span, z + Math.sin(angle) * span, 0, 0,
        falling ? .65 : 0, falling ? 6 + random() * 8 : 0, { temporary });
    }
  }

  function start(practice) {
    random = seeded(seed);
    game.phase = practice ? 'practice' : 'playing';
    game.time = game.kills = game.combo = game.wave = game.rains = game.dropCount = game.practiceStage = game.cooldown = 0;
    regularDrops = 0;
    game.peak = practice ? 0 : 4;
    dashLeft = dx = comboLeft = escapeTime = 0;
    dz = facingZ = -1;
    facingX = 0;
    practiceHarvested = false;
    nextSupply = 1.4;
    nextWave = 12;
    nextQuiet = 30;
    for (const actor of actors) actor.active = false;
    place(player, 0, 0, practice ? 3 : 4);
    if (practice) {
      place(threat, 6, -4, 12);
      place(weak, -11, -4, 2);
      drop(2.18, 0, 0, 0, 0, 0);
      cluster(4, 3, 6, 2);
    } else {
      place(threat, .8, -6.7, 1);
      place(weak, -13, -17, 5);
      place(actors[3], 12, 10, 4);
      for (let i = 4; i <= 12; i++) spawn(actors[i]);
      for (let i = 0; i < 8; i++) drop((i % 3 - 1) * 1.6, -2 - i * .95, 0, 0, 0, 0);
      cluster(-10, 4, 10);
      cluster(0, 0, 112, 70);
    }
    event('start');
  }

  function finish() {
    if (game.phase !== 'playing') return;
    game.phase = 'over';
    event('over', player.x, player.z);
  }

  function hit(attacker, target) {
    if (!attacker.active || !target.active || target.shield > 0) return;
    target.flash = .12;
    if (game.phase === 'practice' && target === player) {
      target.shield = 1.4;
      escapeTime = 0;
      event('warning', target.x, target.z);
      return;
    }
    if (game.phase === 'practice' && target === threat) {
      target.shield = .75;
      return;
    }
    const count = target.knives;
    scatter(target.x, target.z, count);
    target.active = false;
    target.knives = 0;
    if (attacker === player) {
      if (target === weak && game.phase === 'practice' && game.practiceStage === 2) practiceHarvested = true;
      game.kills++;
      game.combo++;
      comboLeft = 5;
    }
    event('burst', target.x, target.z, count, attacker === player);
    if (target === player) finish();
  }

  function collide() {
    for (const actor of actors) if (actor.active) layOrbit(actor);
    for (let a = 0; a < actors.length; a++) {
      const one = actors[a];
      if (!one.active) continue;
      for (let b = a + 1; b < actors.length && one.active; b++) {
        const two = actors[b];
        if (!two.active) continue;
        const distance = square(one.x - two.x, one.z - two.z);
        if (distance > (one.radius + two.radius + .65) ** 2) continue;
        for (let i = one.knives - 1; i >= 0; i--) {
          for (let j = two.knives - 1; j >= 0; j--) {
            const x = one.bx[i], z = one.bz[i];
            if (square(x - two.bx[j], z - two.bz[j]) > CLASH) continue;
            const midX = (x + two.bx[j]) * .5, midZ = (z + two.bz[j]) * .5;
            disarm(one, i);
            disarm(two, j);
            scatter(midX, midZ, 2);
            event('clash', midX, midZ, 2, a === 0);
            break;
          }
        }
        if (distance <= (one.radius + 1.25) ** 2) {
          for (let i = 0; i < one.knives; i++) {
            if (square(one.bx[i] - two.x, one.bz[i] - two.z) > BODY) continue;
            hit(one, two);
            break;
          }
        }
        if (two.active && distance <= (two.radius + 1.25) ** 2) {
          for (let i = 0; i < two.knives; i++) {
            if (square(two.bx[i] - one.x, two.bz[i] - one.z) > BODY) continue;
            hit(two, one);
            break;
          }
        }
      }
    }
  }

  function move(actor, x, z, scale) {
    const speed = scale * 10.5 / (1 + .015 * actor.knives);
    actor.vx = x * speed;
    actor.vz = z * speed;
    actor.x = limit(actor.x + actor.vx * STEP);
    actor.z = limit(actor.z + actor.vz * STEP);
    actor.angle = (actor.angle + STEP * (1.65 + .042 * actor.knives)) % TAU;
    actor.flash = Math.max(0, actor.flash - STEP);
    actor.shield = Math.max(0, actor.shield - STEP);
  }

  function collect() {
    for (let i = game.dropCount - 1; i >= 0; i--) {
      const item = drops[i];
      item.age += STEP;
      if (item.temporary && (item.rainAge += STEP) >= 5.5) {
        if (regularDrops >= GROUND_LIMIT) {
          mergeDrop(item.x, item.z, item.count, false);
          removeDrop(i, item);
          continue;
        }
        item.temporary = false;
        regularDrops++;
      }
      item.x = limit(item.x + item.vx * STEP);
      item.z = limit(item.z + item.vz * STEP);
      item.vx *= .92;
      item.vz *= .92;
      item.height = Math.max(0, item.height - 24 * STEP);
      item.wait -= STEP;
      if (item.wait > 0) continue;
      const owner = item.owner;
      if (owner?.active && owner.knives < MAX_KNIVES) {
        item.x += (owner.x - item.x) * .34;
        item.z += (owner.z - item.z) * .34;
        if (square(owner.x - item.x, owner.z - item.z) > .42 ** 2 && item.wait > -.24) continue;
        const before = owner.knives;
        const picked = Math.min(item.count, MAX_KNIVES - before);
        owner.knives += picked;
        if (owner === player) {
          game.peak = Math.max(game.peak, player.knives);
          event('pickup', owner.x, owner.z, picked);
          for (const milestone of [10, 20, 30]) {
            if (before < milestone && owner.knives >= milestone) event('milestone', owner.x, owner.z, milestone);
          }
          if (game.phase === 'practice' && game.practiceStage === 0) game.practiceStage = 1;
        }
        item.count -= picked;
        if (item.count > 0) {
          item.owner = null;
          continue;
        }
      } else {
        item.owner = null;
        if (item.age < 65) {
          for (const actor of actors) {
            if (!actor.active || actor.knives >= MAX_KNIVES || square(actor.x - item.x, actor.z - item.z) > 1.65 ** 2) continue;
            item.owner = actor;
            item.wait = 0;
            break;
          }
          continue;
        }
      }
      removeDrop(i, item);
    }
  }

  function transfer(amount) {
    if (game.phase !== 'playing') return;
    const count = transferReward(amount);
    if (!count) return;
    if (count >= 64) {
      game.rains++;
      for (let i = 0; i < 8; i++) {
        const angle = TAU * i / 8;
        cluster(Math.cos(angle) * 39, Math.sin(angle) * 39, count / 8 - 2, 18, true, true);
      }
      cluster(player.x, player.z, 16, 15, true, true);
      event('whale', player.x, player.z, count);
    } else {
      drop((random() - .5) * 104, (random() - .5) * 104, 0, 0, .65, 12, { count });
      if (count > 1) event('bundle');
    }
  }

  function pressure(offline) {
    if (game.time >= nextWave) {
      if (nextWave > 12) game.wave++;
      cluster(player.x + 10, player.z - 8, 24 + Math.min(24, game.wave * 4), 9, true);
      nextWave = WINDOW * (game.wave + 1);
      event('wave', player.x, player.z, game.wave + 1);
    }
    if (game.time >= nextQuiet) {
      cluster(player.x, player.z, 16, 10);
      nextQuiet += WINDOW;
      event('quiet');
    }
    if (game.time >= nextSupply) {
      nextSupply = game.time + 1.4;
      if (offline) {
        cluster((random() - .5) * 107, (random() - .5) * 107, 5, 9);
        if (Math.floor(game.time / 1.4) % 3 === 0) cluster(player.x + 6, player.z - 7, 3, 4);
      }
    }
  }

  function step(x, z, dash = false, offline = true) {
    if (game.phase !== 'playing' && game.phase !== 'practice') return;
    const practice = game.phase === 'practice';
    if (!practice) {
      game.time += STEP;
      pressure(offline);
    }
    if (game.combo && (comboLeft -= STEP) <= 0) game.combo = 0;
    game.cooldown = Math.max(0, game.cooldown - STEP);
    const length = Math.hypot(x, z);
    if (length > 0) {
      facingX = x / length;
      facingZ = z / length;
    }
    if (dash && game.cooldown === 0) {
      game.cooldown = DASH_COOLDOWN;
      dashLeft = .2;
      dx = facingX;
      dz = facingZ;
      event('dash', player.x, player.z);
    }
    if (dashLeft > 0) {
      move(player, dx, dz, 2.6);
      dashLeft -= STEP;
    } else move(player, x / Math.max(1, length), z / Math.max(1, length), 1);
    const population = practice ? 2 : Math.min(MAX_AI, 12 + game.wave);
    const segment = game.time % WINDOW;
    const intensity = segment >= 25 && segment < 32 ? .68 : Math.min(1.32, .86 + game.wave * .08 + segment * .006);
    for (let i = 1; i <= population; i++) {
      const actor = actors[i];
      if (!actor.active) {
        if (!practice) spawn(actor);
        else if (actor === weak && !practiceHarvested) {
          place(weak, limit(player.x + (player.x > 42 ? -8 : 8)), limit(player.z - 4), 2);
        }
        continue;
      }
      actor.patrolLeft -= STEP;
      if ((actor.rethink -= STEP) <= 0) {
        actor.rethink = .17 + actor.id * .004;
        if (practice && actor === threat) aim(actor.intent, player.x - actor.x, player.z - actor.z);
        else if (!practice && actor === threat && game.time < 9 && actor.knives < player.knives) {
          const x = player.x - actor.x, z = player.z - actor.z;
          if (square(x, z) > 6 ** 2) aim(actor.intent, x, z);
          else aim(actor.intent, z * .65 - x * .35, -x * .65 - z * .35);
        } else if (practice) decide(actor, actors, drops, game.dropCount, 'timid', actor.intent);
        else patrol(actor);
      }
      const nearby = square(actor.x - player.x, actor.z - player.z) < 14 ** 2;
      const pace = practice ? .31 : actor === threat && game.time < 9 ? .38 : intensity * (nearby ? .82 : 1);
      move(actor, actor.intent.x, actor.intent.z, pace);
    }
    collect();
    collide();
    if (practice && game.practiceStage === 1) {
      const safe = square(player.x - threat.x, player.z - threat.z) > 8 ** 2;
      if (length > 0 && safe) escapeTime += STEP;
      else if (!safe) escapeTime = 0;
      if (escapeTime >= .65) {
        game.practiceStage = 2;
        place(weak, limit(player.x + (player.x > 42 ? -8 : 8)), limit(player.z - 4), 2);
        event('goal');
      }
    }
    if (practiceHarvested) start(false);
  }

  return game;
}
