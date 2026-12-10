import { STEP, SPEED, LIMIT, WHALE_WARNING, VIEW_DISTANCE, SHIELD_LINE, BOSS_POSITION, BOMB_RUSH, VISIBLE_SOLDIERS, ENEMIES, WEAPONS, clamp, createRandom, difficulty, squadDps, gateOptions,
  chooseGate, runScore, transferDensity, whaleTier, formationCenter, formationSlot, formationSpacing, pool } from './rules.js';

const GRID_X = 10, GRID_Z = 31, CELL = 2.5;
const cellX = x => clamp(Math.floor(x / CELL) + 5, 0, GRID_X - 1);
const cellZ = z => clamp(Math.floor(z / CELL) + 1, 0, GRID_Z - 1);
const NOTICE_PRIORITY = { warning: 4, whale: 3, boss: 3, clear: 3, upgrade: 2, dodge: 1.5 };
const big = kind => kind === 'boss' || kind === 'whale';

export function createGame({ seed = 713, intro = false, record, emit = () => {} } = {}) {
  const enemies = pool(LIMIT.enemies), shots = pool(LIMIT.shots);
  for (const shot of shots.items) shot.hitIds = new Uint32Array(15);
  const heads = new Int16Array(GRID_X * GRID_Z), links = new Int16Array(LIMIT.enemies);
  const seenWhales = new Set(), whales = [], notices = [];
  const formation = {};
  const game = { enemies, shots, best: record?.get() ?? 0, rate: undefined, move, step, spawn,
    start, restart, finish, togglePause, offerWhale, showIntro };
  let random, aim, elapsed, waveDebt, nextBrutes, nextGate, gateIndex, nextCrate, nextBoss, volley, lastKill, serial, pausedFrom;
  let wave, whaleCooldown, pendingWhale, rehearsal, shooter, volleys, activeNotice;
  restart(intro ? 'intro' : 'playing');

  function restart(phase = 'playing') {
    random = createRandom(seed);
    aim = elapsed = waveDebt = gateIndex = volley = serial = lastKill = 0;
    nextGate = 0;
    nextBrutes = 8.7;
    nextCrate = .55;
    nextBoss = 320;
    whaleCooldown = shooter = volleys = 0;
    if (pendingWhale) whales.unshift(pendingWhale);
    pendingWhale = null;
    wave = difficulty(0, 0);
    activeNotice = null;
    notices.length = 0;
    enemies.clear();
    shots.clear();
    Object.assign(game, { phase, x: 0, distance: 0, time: 0, coins: 7, weapon: 0, fireRate: 1,
      damage: 0, pierce: 0, spread: 0, viewingGuide: false, kills: 0, killPoints: 0, score: 0, combo: 0,
      density: 1, whaleWarningUntil: 0, gate: null, boss: null, notice: '', noticeDetail: null, result: null, firing: 0, rest: false });
    rehearsal = phase === 'practice';
    if (rehearsal || phase === 'playing') {
      spawn('scout', 0, 11, 2);
      spawn('scout', -.7, 14, 2);
      spawn('scout', .7, 16, 2);
    }
    emit('reset');
  }

  function showIntro() {
    if (game.phase !== 'paused') return;
    game.viewingGuide = true;
    game.phase = 'intro';
  }

  function start() {
    if (game.phase !== 'intro') return;
    if (game.viewingGuide) {
      game.phase = pausedFrom;
      game.viewingGuide = false;
    } else restart('practice');
  }

  function togglePause() {
    if (game.phase === 'playing' || game.phase === 'practice') {
      pausedFrom = game.phase;
      game.phase = 'paused';
      aim = game.x;
    } else if (game.phase === 'paused') game.phase = pausedFrom;
  }

  function finish() {
    if (game.phase !== 'playing') return;
    game.coins = 0;
    game.phase = 'over';
    game.result = record?.submit(game.score) ?? { best: game.score, gap: 0, isNew: true };
    game.best = game.result.best;
    emit('finish');
  }

  function showNotice(notice) {
    activeNotice = notice;
    game.notice = notice?.key ?? '';
    game.noticeDetail = notice?.detail ?? null;
    if (notice) notice.until = elapsed + notice.remaining;
  }

  function announce(key, remaining = 2, detail = null) {
    const priority = NOTICE_PRIORITY[key] ?? 1;
    const notice = { key, remaining, detail, priority };
    if (activeNotice?.key === key && activeNotice.detail === detail) {
      showNotice(notice);
      return;
    }
    if (!activeNotice || priority > activeNotice.priority) {
      if (activeNotice && activeNotice.until > elapsed) {
        activeNotice.remaining = activeNotice.until - elapsed;
        notices.unshift(activeNotice);
      }
      showNotice(notice);
    } else if (!notices.some(item => item.key === key && item.detail === detail)) {
      notices.push(notice);
    }
    notices.sort((a, b) => b.priority - a.priority);
  }

  function move(x) { aim = clamp(x, -LIMIT.x, LIMIT.x); }

  function offerWhale({ key, amount }) {
    const tier = whaleTier(amount);
    if (!tier || typeof key !== 'string' || !key || seenWhales.has(key)) return;
    seenWhales.add(key);
    if (seenWhales.size > 800) seenWhales.delete(seenWhales.values().next().value);
    if (whales.length + Number(Boolean(pendingWhale)) >= 5) whales.shift();
    whales.push({ amount, tier });
  }

  function spawn(kind, x, z, hp) {
    if (!ENEMIES[kind]) return null;
    if (!big(kind) && enemies.count >= LIMIT.enemies - 1) return null;
    const enemy = enemies.take();
    if (!enemy) return null;
    const data = ENEMIES[kind];
    enemy.kind = kind;
    enemy.id = ++serial;
    enemy.x = x;
    enemy.z = z;
    enemy.born = elapsed;
    enemy.hp = enemy.maxHp = hp ?? Math.ceil(data.hp * (kind === 'crate' ? 1 + game.distance / 520 : wave.health));
    enemy.radius = data.radius;
    enemy.flash = 0;
    enemy.shieldFlash = 0;
    enemy.rushing = false;
    enemy.amount = 0;
    enemy.tier = null;
    enemy.points = data.points;
    enemy.speed = data.speed * (kind === 'crate' ? 1 : rehearsal ? .68 : wave.speed);
    if (big(kind)) {
      enemy.attack = 'approach';
      enemy.attackAt = Infinity;
      enemy.summonAt = Infinity;
      enemy.attackX = 0;
      game.boss = enemy;
    }
    return enemy;
  }

  function spawnWave() {
    if (elapsed < .65) return;
    const practiceRush = elapsed >= 10 && elapsed < 14;
    const openingRush = !rehearsal && elapsed >= 7.5 && elapsed < 11.5;
    const rate = openingRush ? 6.4 : rehearsal ? (practiceRush ? 5.5 : 1.05) : wave.rate * game.density * (game.boss ? .54 : 1);
    waveDebt += rate * STEP;
    while (waveDebt >= 1) {
      waveDebt--;
      const roll = random();
      const kind = !rehearsal && game.distance > 140 && roll < .19 ? 'bomb'
        : !rehearsal && game.distance > 70 && roll < .43 ? 'brute' : 'scout';
      const x = (random() - .5) * (openingRush ? 5 : rehearsal ? 7.5 : 12.7);
      spawn(openingRush ? 'scout' : kind, x, (rehearsal ? 26 : openingRush ? 35 : VIEW_DISTANCE - 9) + random() * 9,
        openingRush || rehearsal ? 2 : undefined);
    }
    // 肉盾结队从雾里推进，持续火力不足时会冲进队伍。
    if (!rehearsal && elapsed >= nextBrutes && !wave.rest) {
      nextBrutes = elapsed + 18;
      const center = clamp(game.x, -4, 4);
      for (const offset of [-2.35, 0, 2.35]) {
        const brute = spawn('brute', center + offset, VIEW_DISTANCE - 7 + Math.abs(offset));
        if (brute) brute.hp = brute.maxHp = Math.ceil(brute.maxHp * 1.55);
      }
    }
  }

  function schedule() {
    if (!game.gate && elapsed >= nextGate) {
      game.gate = { z: gateIndex ? 31 : 21, options: gateOptions(game.distance, gateIndex++, seed) };
      nextGate = elapsed + (rehearsal ? 8 : 6.2);
      if (rehearsal && gateIndex === 1) announce('gate', 4.7);
    }
    if (elapsed >= nextCrate) {
      spawn('crate', elapsed < 1 ? -.8 : (random() - .5) * 8, elapsed < 1 ? 19 : 35,
        rehearsal || elapsed < 1 ? 9 : undefined);
      nextCrate = elapsed + (wave.rest ? 7 : 14);
    }
    if (!rehearsal && !game.boss) {
      if (pendingWhale) {
        if (elapsed + 1e-8 < game.whaleWarningUntil) return;
        const enemy = spawn('whale', 0, VIEW_DISTANCE - 9);
        if (enemy) {
          const { amount, tier } = pendingWhale;
          pendingWhale = null;
          game.whaleWarningUntil = 0;
          enemy.amount = amount;
          enemy.tier = tier;
          enemy.hp = enemy.maxHp = Math.ceil(enemy.maxHp * (tier === 'gold' ? 1.75 : tier === 'white' ? 1.35 : 1));
          whaleCooldown = elapsed + 30;
          announce('whale', 3);
          emit('boss', enemy.x, enemy.z, 'whale');
        }
      } else if (whales.length && elapsed + 1e-8 >= Math.max(whaleCooldown, 2.5)) {
        pendingWhale = whales.shift();
        game.whaleWarningUntil = elapsed + WHALE_WARNING;
        announce('warning', WHALE_WARNING);
        emit('warning');
      } else if (game.distance >= nextBoss) {
        if (spawn('boss', 0, VIEW_DISTANCE - 8)) {
          nextBoss += 320;
          announce('boss', 3);
          emit('boss', 0, VIEW_DISTANCE - 8, 'boss');
        }
      }
    }
  }

  function applyGate() {
    const gate = game.gate;
    if (!gate) return;
    gate.z -= SPEED * STEP;
    if (gate.z > 0) return;
    const { kind, value } = chooseGate(gate.options, game.x);
    if (kind === 'coins') game.coins = clamp(game.coins + value, rehearsal ? 1 : 0, LIMIT.coins);
    if (kind === 'rate') game.fireRate = clamp(game.fireRate * value, .55, 3.2);
    if (kind === 'damage') game.damage += value;
    if (kind === 'pierce') game.pierce = Math.min(10, game.pierce + value);
    if (kind === 'spread') game.spread = Math.min(3, game.spread + value);
    emit('gate', game.x, 0, kind, value, gate.options);
    game.gate = null;
    if (game.coins === 0) {
      game.score = runScore(game.distance, game.killPoints);
      finish();
    }
  }

  function fire() {
    volley -= STEP;
    if (volley > 0) return;
    const weapon = WEAPONS[game.weapon];
    volley += weapon.period / game.fireRate;
    game.firing = elapsed + .10;
    const pellets = weapon.pellets + game.spread;
    const criticalVolley = ++volleys % 5 === 0;
    let target = null, best = Infinity;
    for (let i = 0; i < enemies.count; i++) {
      const enemy = enemies.items[i];
      if (enemy.z < 0 || enemy.hp <= 0) continue;
      const cost = enemy.z + Math.abs(enemy.x - game.x) * 7;
      if (cost < best) { best = cost; target = enemy; }
    }
    const center = formationCenter(game.x), spacing = formationSpacing(game.coins);
    const visible = Math.min(VISIBLE_SOLDIERS, game.coins - 1);
    volleyShots: for (let i = 0; i < game.coins; i++) {
      const index = (i + shooter) % game.coins;
      if (index === 0) {
        formation.x = game.x;
        formation.z = .4;
      } else {
        formationSlot((index - 1) % visible, visible, formation);
        formation.x = center + formation.x * spacing;
        formation.z *= spacing;
      }
      for (let j = 0; j < pellets; j++) {
        const shot = shots.take();
        if (!shot) {
          // 从第一个未完全开火的队员开始下一轮，池满时也能轮到后排。
          shooter = j === 0 ? index : (index + 1) % game.coins;
          break volleyShots;
        }
        const offset = j - (pellets - 1) / 2;
        shot.x = formation.x + offset * .17;
        shot.z = formation.z;
        shot.dx = offset * (game.weapon === 2 ? 4.8 : 2.4);
        shot.v = weapon.velocity;
        shot.critical = criticalVolley && index === 0;
        shot.damage = Math.round((weapon.damage + game.damage) * (shot.critical ? 1.5 : 1));
        shot.prevX = shot.midX = shot.x;
        shot.prevZ = shot.midZ = shot.z;
        shot.pierce = weapon.pierce + game.pierce;
        shot.kind = game.weapon;
        // 大队伍仍全员结算命中，画面只显示老师和抽样的前排射线。
        shot.visible = index === 0 || index <= visible &&
          (game.coins <= 24 || index % (game.weapon === 4 ? 4 : 3) === 1);
        shot.hits = 0;
        shot.target = target;
        shot.targetId = target?.id;
        if (target && Math.abs(target.x - shot.x) < 2.4) {
          shot.dx += clamp((target.x - shot.x) / Math.max(2, target.z - shot.z) * shot.v, -5, 5);
        }
      }
    }
    emit('shoot', game.x, 1, game.weapon);
  }

  function advanceEnemies() {
    heads.fill(-1);
    for (let i = 0; i < enemies.count; i++) {
      const enemy = enemies.items[i];
      enemy.rushing = enemy.kind === 'bomb' && enemy.z < BOMB_RUSH;
      if (enemy.kind === 'bomb' && enemy.z < 22) {
        enemy.x += clamp(game.x - enemy.x, -3.9 * STEP, 3.9 * STEP);
      }
      if (big(enemy.kind)) advanceBoss(enemy);
      else enemy.z -= enemy.speed * STEP * (enemy.rushing ? 1.55 : 1);
      enemy.flash = Math.max(0, enemy.flash - STEP);
      enemy.shieldFlash = Math.max(0, enemy.shieldFlash - STEP);
      const cell = cellX(enemy.x) + cellZ(enemy.z) * GRID_X;
      links[i] = heads[cell];
      heads[cell] = i;
    }
  }

  function advanceBoss(enemy) {
    const whale = enemy.kind === 'whale';
    const attack = enemy.attack;
    if (attack === 'approach' || attack === 'return') {
      enemy.z += clamp(BOSS_POSITION - enemy.z, -17 * STEP, 14 * STEP);
      if (enemy.z !== BOSS_POSITION) return;
      enemy.attack = 'hover';
      enemy.attackAt = elapsed + (attack === 'approach' ? 2.4 : 2.8);
      if (attack === 'approach' && whale) enemy.summonAt = elapsed + .9;
    } else if (attack === 'hover') {
      enemy.x += clamp(game.x * (whale ? .18 : .48) - enemy.x, -2 * STEP, 2 * STEP);
      if (elapsed >= enemy.attackAt) {
        enemy.attack = 'windup';
        enemy.attackAt = elapsed + .72;
        enemy.attackX = game.x;
        emit('charge', enemy.attackX, enemy.z, enemy.kind);
      }
    } else if (attack === 'windup') {
      enemy.x += clamp(enemy.attackX - enemy.x, -12 * STEP, 12 * STEP);
      if (elapsed >= enemy.attackAt) enemy.attack = 'charge';
    } else {
      enemy.z = Math.max(1.8, enemy.z - (whale ? 26 : 23) * STEP);
      if (enemy.z === 1.8) {
        if (Math.abs(enemy.attackX - game.x) < (whale ? 2.75 : 1.9)) contact(enemy);
        enemy.attack = 'return';
      }
    }
    if (whale && enemy.attack === 'hover' && elapsed >= enemy.summonAt) {
      enemy.summonAt = elapsed + 4.2;
      emit('summon', enemy.x, enemy.z, enemy.kind);
      for (const offset of [-3.8, -1.9, 1.9, 3.8]) {
        spawn(Math.abs(offset) < 2 ? 'scout' : 'brute', clamp(enemy.x + offset, -6, 6), enemy.z - 2);
      }
    }
  }

  const shielded = enemy => enemy.kind !== 'crate' && enemy.z > SHIELD_LINE;

  function contact(enemy) {
    if (rehearsal) { announce('dodge'); emit('practice', game.x, 0); return; }
    const limit = big(enemy.kind) ? Math.min(ENEMIES[enemy.kind].loss, Math.ceil(game.coins * .26)) : ENEMIES[enemy.kind].loss;
    const loss = Math.min(game.coins, limit);
    game.coins -= loss;
    game.combo = 0;
    emit('hurt', game.x, 0, enemy.kind, loss);
  }

  function kill(enemy) {
    if (enemy.kind === 'crate') {
      if (game.weapon < WEAPONS.length - 1) {
        game.weapon++;
        emit('upgrade', enemy.x, enemy.z, game.weapon);
        announce('upgrade', 2, game.weapon);
      } else {
        game.coins = Math.min(LIMIT.coins, game.coins + 12);
        emit('reward', enemy.x, enemy.z, 'coins', 12);
      }
      return;
    }
    game.kills++;
    game.killPoints += enemy.points;
    game.combo = elapsed - lastKill < 2.2 ? game.combo + 1 : 1;
    lastKill = elapsed;
    emit('kill', enemy.x, enemy.z, enemy.kind, enemy.points);
    if (enemy.kind === 'bomb') {
      for (let i = 0; i < enemies.count; i++) {
        const other = enemies.items[i];
        if (other.hp <= 0 || shielded(other) || (other.x - enemy.x) ** 2 + (other.z - enemy.z) ** 2 > 3.8 ** 2) continue;
        other.hp -= 35 + game.damage * 2;
        other.flash = .11;
        if (other.hp <= 0) kill(other);
      }
    }
    if (big(enemy.kind)) {
      let count = enemy.kind === 'whale' ? 32 : 20;
      if (enemy.tier === 'white') count += 10;
      if (enemy.tier === 'gold') count += 20;
      if (enemy.kind === 'boss' && game.weapon < 4 && random() < .5) {
        game.weapon++;
        emit('upgrade', enemy.x, enemy.z, game.weapon);
        announce('upgrade', 2, game.weapon);
      } else {
        game.coins = Math.min(LIMIT.coins, game.coins + count);
        emit('reward', enemy.x, enemy.z, 'coins', count);
      }
      announce('clear', 2.6);
      game.boss = null;
    }
  }

  function collide(shot, fromX, fromZ) {
    const radius = (game.boss?.radius ?? 1.03) + .14;
    const minX = cellX(Math.min(shot.x, fromX) - radius), maxX = cellX(Math.max(shot.x, fromX) + radius);
    const minZ = cellZ(fromZ - radius), maxZ = cellZ(shot.z + radius);
    const dz = shot.z - fromZ;
    let first = null, closest = Infinity;
    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        for (let i = heads[cx + cz * GRID_X]; i >= 0; i = links[i]) {
          const enemy = enemies.items[i];
          if (enemy.hp <= 0 || enemy.z <= 0 || enemy.z >= closest) continue;
          const at = clamp((enemy.z - fromZ) / dz, 0, 1);
          const dx = enemy.x - (fromX + (shot.x - fromX) * at);
          const gap = enemy.z - (fromZ + dz * at);
          if (dx * dx + gap * gap > (enemy.radius + .14) ** 2) continue;
          const previous = shot.hitIds.indexOf(enemy.id);
          if (previous >= 0 && previous < shot.hits) continue;
          first = enemy;
          closest = enemy.z;
        }
      }
    }
    if (!first) return false;
    shot.hitIds[shot.hits++] = first.id;
    if (shielded(first)) {
      if (first.shieldFlash <= 0) emit('shield', first.x, first.z, first.kind);
      first.shieldFlash = .12;
      return true;
    }
    first.hp -= shot.damage;
    first.flash = .095;
    emit('hit', first.x, first.z, first.kind, shot.damage, first.id, shot.critical);
    if (first.hp <= 0) kill(first);
    return shot.pierce-- <= 0;
  }

  function advanceShots() {
    for (let i = shots.count - 1; i >= 0; i--) {
      const shot = shots.items[i], fromX = shot.x, fromZ = shot.z;
      const target = shot.target;
      if (shot.kind === 4 && target?.id === shot.targetId && target?.hp > 0 && target.z > shot.z) {
        const desired = clamp((target.x - shot.x) * 9, -24, 24);
        shot.dx += (desired - shot.dx) * .19;
      }
      if (shot.kind === 4) {
        shot.prevX += (shot.midX - shot.prevX) * .43;
        shot.prevZ += (shot.midZ - shot.prevZ) * .43;
        shot.midX += (fromX - shot.midX) * .67;
        shot.midZ += (fromZ - shot.midZ) * .67;
      }
      shot.x += shot.dx * STEP;
      shot.z += shot.v * STEP;
      if (shot.z > 74 || Math.abs(shot.x) > 11 || collide(shot, fromX, fromZ)) shots.remove(i);
    }
  }

  function resolveContacts() {
    for (let i = enemies.count - 1; i >= 0; i--) {
      const enemy = enemies.items[i];
      if (enemy.hp <= 0) { enemies.remove(i); continue; }
      if (big(enemy.kind)) continue;
      if (enemy.z <= .33 && enemy.kind !== 'crate'
        && Math.abs(enemy.x - game.x) < enemy.radius + (enemy.kind === 'bomb' ? 1.48 : .75 + Math.min(1.9, game.coins / 37))) {
        if (enemy.z >= -2.4 && game.coins > 0) contact(enemy);
        enemies.remove(i);
      } else if (enemy.z < -2.4) enemies.remove(i);
    }
  }

  function step() {
    if (game.phase !== 'practice' && game.phase !== 'playing') return;
    elapsed += STEP;
    if (rehearsal && elapsed >= 30 - 1e-8) {
      restart();
      announce('start', 2.5);
      emit('start');
      return;
    }
    game.time = elapsed;
    if (!rehearsal) {
      game.distance += SPEED * STEP;
      // 曲线按十分之一秒采样，避免每个模拟步分配对象。
      if (Math.floor(elapsed * 10) !== Math.floor((elapsed - STEP) * 10)) wave = difficulty(game.distance, elapsed, squadDps(game));
    }
    game.rest = wave.rest;
    game.density += (transferDensity(game.rate, seed, elapsed) - game.density) * STEP / 3.3;
    game.x += clamp(aim - game.x, -14 * STEP, 14 * STEP);
    if (activeNotice && elapsed + 1e-8 >= activeNotice.until) showNotice(notices.shift());
    if (elapsed - lastKill > 2.2) game.combo = 0;
    schedule();
    spawnWave();
    applyGate();
    if (game.phase === 'over') return;
    fire();
    advanceEnemies();
    if (game.coins > 0) advanceShots();
    resolveContacts();
    if (!rehearsal) {
      game.score = runScore(game.distance, game.killPoints);
      if (game.coins === 0) finish();
    }
  }

  return game;
}
