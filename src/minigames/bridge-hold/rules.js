import { CITY_WHALE_THRESHOLDS } from '../../config.js';

export const STEP = 1 / 60;
export const SPEED = 9;
export const WHALE_WARNING = 1.5;
export const VIEW_DISTANCE = 58;
export const THREAT_LINE = VIEW_DISTANCE * .2;
export const SHIELD_LINE = VIEW_DISTANCE * .55;
export const BOSS_POSITION = VIEW_DISTANCE * .40;
export const BOMB_RUSH = 13;
export const VISIBLE_SOLDIERS = 60;
export const LIMIT = { x: 6, coins: 120, enemies: 216, shots: 1080, particles: 540 };
export const lerp = (from, to, alpha) => from + (to - from) * alpha;
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function threatVignette(enemies, alpha, opacity, dt) {
  let nearest = THREAT_LINE;
  for (let i = 0; i < enemies.count; i++) {
    const { kind, hp, prevZ, z } = enemies.items[i];
    if (kind === 'crate' || hp <= 0) continue;
    const depth = lerp(prevZ, z, alpha);
    if (depth >= 0 && depth < nearest) nearest = depth;
  }
  const target = .64 * (1 - nearest / THREAT_LINE) ** 1.35;
  return Math.max(target, opacity - dt * 1.3);
}

export const gateVisibility = z => clamp((z - 1) / 8, 0, 1) ** 1.25;

export const ENEMIES = {
  scout: { hp: 4, speed: 8, radius: .51, loss: 1, points: 12 },
  brute: { hp: 42, speed: 4.1, radius: .89, loss: 3, points: 28 },
  bomb: { hp: 14, speed: 9.8, radius: .66, loss: 4, points: 35 },
  boss: { hp: 680, speed: 5, radius: 2.25, loss: 14, points: 250 },
  whale: { hp: 940, speed: 4.2, radius: 4.7, loss: 19, points: 500 },
  crate: { hp: 23, speed: SPEED, radius: 1.03, loss: 0, points: 0 },
};

export const WEAPONS = [
  { period: .44, damage: 2, pellets: 1, velocity: 39, pierce: 0 },
  { period: .39, damage: 2, pellets: 2, velocity: 47, pierce: 0 },
  { period: .53, damage: 3, pellets: 3, velocity: 34, pierce: 0 },
  { period: .34, damage: 5, pellets: 1, velocity: 95, pierce: 3 },
  { period: .31, damage: 8, pellets: 1, velocity: 43, pierce: 1 },
];

export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

export function squadDps({ coins, weapon, fireRate, damage, spread }) {
  const gun = WEAPONS[weapon];
  return coins * (gun.pellets + spread) * (gun.damage + damage) * fireRate / gun.period;
}

export function difficulty(distance, seconds, dps = 45) {
  const cycle = seconds % 36;
  const rest = cycle >= 29;
  const pressure = rest ? .24 : .64 + .66 * (cycle / 29);
  const power = Math.log2(Math.max(.62, dps / 45));
  return {
    rest,
    rate: (2.3 + Math.min(16, distance / 115) + clamp(power * .78, -.45, 8)) * pressure,
    health: (1 + distance / 570 + (distance / 2300) ** 2) * (1 + power * .31),
    speed: 1 + Math.min(1.45, distance / 1750),
  };
}

export function gateOptions(distance, index, seed) {
  const stage = Math.floor(distance / 160);
  if (index === 0) return [{ kind: 'coins', value: 3 + Math.min(25, stage) }, { kind: 'rate', value: 1.25 }];
  const random = createRandom((seed >>> 0) ^ Math.imul(index, 2739139));
  const coins = { kind: 'coins', value: 4 + Math.min(24, stage * 2) };
  const upgrades = [
    { kind: 'rate', value: 1.2 + Math.min(.55, stage * .055) },
    { kind: 'damage', value: 1 + Math.min(12, stage) },
    { kind: 'pierce', value: 1 + Math.min(3, Math.floor(stage / 3)) },
    { kind: 'spread', value: 1 + Math.min(2, Math.floor(stage / 4)) },
  ];
  const a = index % 5 === 4 ? { kind: 'coins', value: -Math.min(20, stage + 3) } : coins;
  const b = index % 7 === 6 ? { kind: 'rate', value: .7 } : upgrades[Math.floor(random() * upgrades.length)];
  return random() < .5 ? [a, b] : [b, a];
}

export const chooseGate = (options, x) => options[x < 0 ? 0 : 1];
export const runScore = (distance, killPoints) => Math.floor(distance) + killPoints;

export function transferDensity(rate, seed, seconds) {
  if (Number.isFinite(rate) && rate > 0) return clamp(.70 + Math.log2(1 + rate) * .15, .75, 1.4);
  return 1 + .16 * Math.sin(seconds * .29 + (seed >>> 0) % 41) + .09 * Math.sin(seconds * .65);
}

export function whaleTier(amount) {
  if (!Number.isFinite(amount) || amount < CITY_WHALE_THRESHOLDS.blue) return null;
  if (amount >= CITY_WHALE_THRESHOLDS.gold) return 'gold';
  return amount >= CITY_WHALE_THRESHOLDS.white ? 'white' : 'blue';
}

// 先填老师两翼，再往身后排，每行从队伍中心向外填。
export const formationCenter = x => clamp(x, -4.45, 4.45);
export const formationSpacing = coins => 1 - Math.max(0, coins - VISIBLE_SOLDIERS) / 400;

export function formationSlot(index, count, slot) {
  const columns = Math.max(3, Math.min(12, Math.ceil(Math.sqrt(count * 1.9))));
  const wings = Math.min(columns, 4);
  const row = index < wings ? -1 : Math.floor((index - wings) / columns);
  const column = index < wings ? index : (index - wings) % columns;
  const side = column % 2 ? 1 : -1;
  const lateral = Math.floor(column / 2);
  slot.x = side * (row < 0 ? .98 + lateral * .48 : (lateral + .5) * .48);
  slot.z = row < 0 ? -.15 : -1.02 - row * .49;
}

export const DAMAGE_LABEL_LIFE = .72;

export function createDamageLabels() {
  const labels = pool(12);
  return Object.assign(labels, {
    hit(id, kind, damage, critical, x, z) {
      for (let i = 0; i < labels.count; i++) {
        const label = labels.items[i];
        if (label.id !== id) continue;
        label.damage += damage;
        label.x = x;
        label.z = z;
        label.life = DAMAGE_LABEL_LIFE;
        label.critical ||= critical;
        return;
      }
      if (!critical && (kind === 'scout' || kind === 'bomb')) return;
      const label = labels.take();
      if (label) Object.assign(label, { id, damage, critical, x, z, life: DAMAGE_LABEL_LIFE });
    },
    advance(dt) {
      for (let i = labels.count - 1; i >= 0; i--) {
        if ((labels.items[i].life -= dt) <= 0) labels.remove(i);
      }
    },
  });
}

export function pool(capacity) {
  const items = Array.from({ length: capacity }, () => ({}));
  return {
    items, count: 0,
    take() { return this.count < capacity ? items[this.count++] : null; },
    remove(index) {
      const last = --this.count;
      const value = items[index];
      items[index] = items[last];
      items[last] = value;
    },
    clear() { this.count = 0; },
  };
}
