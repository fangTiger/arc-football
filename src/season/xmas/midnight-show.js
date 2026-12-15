import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { newYearRelay, seasonWindow } from '../calendar.js';
import { boundaryProbe, changeRinging, fireworkCount, localShow, midnightBoundary, relayMidnights } from './clock-rules.js';
import { createCeremonyCountdown } from './countdown.js';
import { createFireworks } from './fireworks.js';

const copy = (zh, en) => lang() === 'zh' ? zh : en;
const clamp = value => Math.max(0, Math.min(value, 1));
const hour = 3_600_000, replayDrop = 10_000;
const historyByScene = new WeakMap();

function createTowerDisplay(clock) {
  const group = new THREE.Group();
  clock.group.add(group);
  const brass = new THREE.MeshStandardMaterial({ color: '#d7a66e', roughness: .43, metalness: .4 });
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3a3', toneMapped: false });
  const stemGeometry = new THREE.CylinderGeometry(.3, .3, 25, 8);
  const ballGeometry = new THREE.IcosahedronGeometry(3.6, 2);
  const stem = new THREE.Mesh(stemGeometry, brass), ball = new THREE.Mesh(ballGeometry, glow);
  stem.position.y = clock.hub.y + 30;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  const faceTexture = new THREE.CanvasTexture(canvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  const faceGeometry = new THREE.PlaneGeometry(28.6, 24);
  const faceMaterial = new THREE.MeshBasicMaterial({ map: faceTexture, color: '#ffffff', toneMapped: false });
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(faceGeometry, faceMaterial);
    face.position.set(0, clock.hub.y, side * 1.55);
    face.rotation.set(side === 1 ? -.23 : .23, side === 1 ? 0 : Math.PI, 0);
    group.add(face);
  }
  group.add(stem, ball);
  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 384;
  plaqueCanvas.height = 100;
  const plaqueInk = plaqueCanvas.getContext('2d');
  const plaqueTexture = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTexture.colorSpace = THREE.SRGBColorSpace;
  const plaqueGeometry = new THREE.PlaneGeometry(25, 6.5);
  const plaqueMaterial = new THREE.MeshBasicMaterial({ map: plaqueTexture });
  const plaques = new THREE.Group();
  for (const side of [1, -1]) {
    const plaque = new THREE.Mesh(plaqueGeometry, plaqueMaterial);
    plaque.position.set(0, clock.hub.y - 18, side * 4.5);
    plaque.rotation.y = side < 0 ? Math.PI : 0;
    plaques.add(plaque);
  }
  clock.group.add(plaques);
  plaques.visible = false;
  let last;
  return {
    paint(show, seconds, descent) {
      group.visible = show;
      if (!show) return;
      ball.position.y = clock.hub.y + 42 - clamp(descent) * 22;
      if (last === seconds) return;
      last = seconds;
      context.fillStyle = '#1b1317';
      context.fillRect(0, 0, 256, 192);
      context.strokeStyle = '#b48659';
      context.beginPath();
      context.arc(128, 96, 85, 0, Math.PI * 2);
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = '64px monospace';
      context.fillStyle = '#ffe4b3';
      context.fillText(seconds, 128, 100);
      faceTexture.needsUpdate = true;
    },
    plaques(lines) {
      plaques.visible = Boolean(lines.length);
      if (!plaques.visible) return;
      const gradient = plaqueInk.createLinearGradient(0, 0, 384, 100);
      gradient.addColorStop(0, '#c78751');
      gradient.addColorStop(.42, '#ffdc9c');
      gradient.addColorStop(1, '#a1663f');
      plaqueInk.fillStyle = gradient;
      plaqueInk.fillRect(0, 0, 384, 100);
      plaqueInk.strokeStyle = '#614023';
      plaqueInk.strokeRect(4, 4, 376, 92);
      plaqueInk.fillStyle = '#322318';
      plaqueInk.textAlign = 'center';
      plaqueInk.textBaseline = 'middle';
      plaqueInk.font = '24px Georgia, serif';
      lines.forEach((line, i) => plaqueInk.fillText(line, 192, lines.length === 1 ? 50 : 31 + i * 38, 365));
      plaqueTexture.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      plaques.removeFromParent();
      for (const resource of [brass, glow, stemGeometry, ballGeometry, faceTexture, faceGeometry, faceMaterial,
        plaqueTexture, plaqueGeometry, plaqueMaterial]) resource.dispose();
    },
  };
}

export function createMidnightShow({ scene, world, hud, tree, advent, net, feed, preview, allowed, storage, data, flakes, stopOpening, signal }) {
  const effects = createFireworks(scene, world.places.launchpad.group.position);
  const tower = createTowerDisplay(world.places.clock);
  const overlay = document.createElement('section');
  overlay.className = 'xmas-midnight';
  const title = document.createElement('strong'), numeral = document.createElement('span'), caption = document.createElement('p');
  numeral.className = 'xmas-midnight-number';
  const city = document.createElement('p');
  city.className = 'xmas-midnight-relay';
  overlay.append(title, numeral, caption, city);
  overlay.hidden = true;
  document.body.append(overlay);
  const canvas = document.getElementById('gl');
  if (!historyByScene.has(scene)) historyByScene.set(scene, new Map());
  const almanac = historyByScene.get(scene);
  let anchor, previousPreview, flags, relay, rounds, relayYear, boundary, currentDate, paintKey, lastHead, bellHeight;
  let firstGift, nextGift = 0, renderedMotion;

  function reset() {
    effects.reset();
    flags = relay = boundary = paintKey = undefined;
    tree.clearMidnight();
    tree.firstGift(undefined);
    firstGift = undefined;
    nextGift = 0;
    bus.emit('season:midnight', { type: 'end' });
  }

  function plate(kind, block) {
    const year = new Date(boundary.at).getFullYear();
    const labels = {
      christmas: copy('圣诞第一块', 'First block of Christmas'),
      last: copy(`${year - 1} 年最后一块`, `Last block of ${year - 1}`),
      first: copy(`${year} 年第一块`, `First block of ${year}`),
    };
    const info = document.createElement('details'), label = document.createElement('summary');
    label.textContent = labels[kind] + ' · #' + block.height.toLocaleString(lang());
    const meta = document.createElement('p'), link = document.createElement('a');
    meta.textContent = new Date(block.at).toLocaleString(lang()) + ' · ' +
      copy(`${block.transactions} 笔交易 · 提议者 `, `${block.transactions} transactions · Proposer `) + block.proposer;
    info.append(label, meta);
    if (net.tx) {
      link.href = new URL('/block/' + block.height, net.tx);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = copy('查看区块', 'View block');
      info.append(link);
    }
    return info;
  }

  function paintPlates() {
    const node = advent.plaques;
    node.replaceChildren();
    if (!boundary) { tower.plaques([]); return; }
    const { verified, kind } = boundary;
    if (verified) {
      const { first, last } = verified;
      if (kind === 'new-year') {
        node.append(plate('last', last), plate('first', first));
        hud.broadcast.greeting?.('new-year-block', { block: first.height, year: new Date(boundary.at).getFullYear() });
      }
      else node.append(plate('christmas', first));
      tower.plaques([...node.querySelectorAll('summary')].map(summary => summary.textContent));
    } else {
      tower.plaques([]);
      const message = document.createElement('p');
      message.className = 'xmas-plaque-pending';
      message.textContent = kind === 'christmas' ? copy('圣诞第一块 · 等待区块边界核实', 'First block of Christmas · Boundary pending')
        : copy('跨年区块 · 等待区块边界核实', 'New Year blocks · Boundary pending');
      node.append(message);
    }
  }

  function readBoundary(at, kind) {
    const id = net.key + ':' + at;
    if (boundary?.at !== at) {
      const saved = storage.midnight(new Date(at), id);
      const headers = [saved?.last, saved?.first].filter(block => Number.isSafeInteger(block?.height) &&
        Number.isFinite(block?.at) && Number.isInteger(block?.transactions) && /^0x[\da-f]{40}$/i.test(block?.proposer));
      if (!almanac.has(id)) {
        almanac.set(id, { at, kind, headers, verified: midnightBoundary(headers, at), tried: new Set() });
        if (almanac.size > 8) almanac.delete(almanac.keys().next().value);
      }
      boundary = almanac.get(id);
      paintPlates();
    }
    const record = boundary;
    const head = feed()?.head;
    if (record.verified || record.pending || record.tried.size >= 3 || !Number.isSafeInteger(head) || head < 1) return;
    const candidate = boundaryProbe({ head, at, seconds: feed()?.blockTime,
      anchor: data.anchor(at), headers: record.headers, tried: record.tried });
    if (candidate == null) return;
    record.tried.add(candidate);
    record.pending = true;
    void data.header(candidate).then(block => {
      if (!block || signal.aborted) return;
      record.headers.push(block);
      record.verified = midnightBoundary(record.headers, at);
      if (record.verified) {
        storage.markMidnight(new Date(at), id, record.verified);
        if (record === boundary) {
          paintPlates();
        }
      }
    }).catch(() => {
      // 区块头不可用时铜牌继续显示待核实状态。
    }).finally(() => { record.pending = false; });
  }

  function ring(head, quiet) {
    if (head === lastHead || !Number.isSafeInteger(head)) return;
    const previous = lastHead;
    lastHead = head;
    const milestone = Math.floor(head / 1000) * 1000;
    if (quiet || !previous || milestone <= previous || milestone <= (bellHeight ?? 0)) return;
    bellHeight = milestone;
    void data.header(milestone).then(block => {
      if (signal.aborted || milestone !== bellHeight || flags?.show) return;
      const rows = changeRinging(block?.hash);
      if (!rows) return;
      advent.ring(block);
      bus.emit('season:midnight', { type: 'ring', rows });
    }).catch(() => {});
  }

  function startRound(now, date) {
    if (!newYearRelay(date)) { relay = undefined; effects.visible(false); return; }
    effects.visible(true);
    const year = date.getUTCFullYear() - Number(date.getUTCMonth() === 0);
    if (year !== relayYear) { relayYear = year; rounds = relayMidnights(year); }
    const round = rounds.find(item => date >= item.at && date < item.at + 20_000);
    if (!round) { relay = undefined; return; }
    if (relay?.at === round.at) return;
    const entry = relay = { ...round };
    hud.broadcast.greeting?.('relay', { city: [round.zh, round.city] });
    void data.ready('lighthouse').then(() => {
      if (signal.aborted || relay !== entry) return;
      const rows = data.observed(round.at - hour, round.at);
      entry.count = fireworkCount(rows.length);
      if (allowed()) effects.shoot(entry.count, rows.map(event => event.color));
    });
  }

  function newYearPlan(show) {
    const sampleEnd = show.at;
    const rows = data.observed(sampleEnd - 60_000, sampleEnd);
    const launches = data.launches(show.at - 1);
    const total = fireworkCount(rows.length, launches?.count ?? 0);
    flags.count = show.replay ? Math.min(total, 350) : total;
    flags.launches = launches;
    flags.mix = [...Array(Math.min(600, launches?.count ?? 0)).fill('launch'), ...rows.map(event => event.color)];
  }

  function fireMainShow() {
    if (allowed()) effects.shoot(flags.count, flags.mix, true);
  }

  function christmasCount(show, now, head) {
    if (show?.kind !== 'christmas' || show.elapsed >= 0) return;
    const feedState = feed();
    const estimated = Math.ceil(-show.elapsed / (1000 * (feedState?.blockTime || .55)));
    if (!flags.countdown && estimated <= 10 && feedState?.rpcOk && head > 0) {
      flags.offset = 10 - estimated;
      flags.countdown = createCeremonyCountdown({ head, now, connected: true });
    }
    if (!flags.countdown) return;
    flags.countdown.feed(feedState ?? {}, now);
    const tick = flags.countdown.next(now);
    if (tick?.block) flags.tick = tick;
    if (flags.countdown.seconds || !flags.tick) return;
    return { seconds: Math.max(1, flags.tick.n - flags.offset), block: flags.tick.block };
  }

  function paint(show, now, elapsed, head) {
    const replay = show?.replay && flags?.replayAt != null;
    const replayTime = replay ? now - flags.replayAt : Infinity;
    const playing = show && !show.replay;
    const counting = playing && elapsed < 0;
    const newYear = show?.kind === 'new-year';
    const ball = playing && newYear && elapsed < 3000 || replayTime < replayDrop + 3000;
    const wallSeconds = Math.max(0, Math.ceil(-elapsed / 1000));
    const descending = ball && flags.startHead > 0 && head >= flags.startHead
      ? (flags.initialProgress + (head - flags.startHead) / flags.expectedBlocks)
      : 1 - wallSeconds / 60;
    if (counting && flags.startHead == null && head > 0) {
      flags.startHead = head;
      flags.initialProgress = clamp((60_000 + elapsed) / 60_000);
    }
    const tick = christmasCount(show, now, head);
    const seconds = tick?.seconds ?? wallSeconds;

    const dim = allowed() && playing ? clamp((elapsed + 10_000) / 10_000) * (1 - clamp(elapsed / 3000)) : 0;
    if (dim > 0) canvas?.style.setProperty('--xmas-city-filter', `brightness(${1 - dim * .9})`);
    else canvas?.style.removeProperty('--xmas-city-filter');
    flakes.midnight(1 - dim * .92);
    const face = replay ? Math.max(0, Math.ceil((replayDrop - replayTime) / 1000)) : wallSeconds;
    tower.paint(allowed() && Boolean(ball), face >= 60 ? '1:00' : '0:' + String(face).padStart(2, '0'),
      replay ? replayTime / replayDrop : counting ? Math.min(.99, descending) : 1);
    const active = allowed() && (playing || replay || relay);
    overlay.hidden = !active;
    if (!active) return;
    const stage = counting ? 'countdown' : playing ? 'midnight' : replay ? 'replay' : 'relay';
    const key = [stage, show?.kind, relay?.city, relay?.count, seconds, face, tick?.block, flags?.count, lang()].join('/');
    if (key === paintKey) return;
    paintKey = key;
    overlay.dataset.show = show?.kind ?? '';
    overlay.dataset.stage = stage;
    if (relay) overlay.dataset.relay = relay.city;
    else delete overlay.dataset.relay;
    title.textContent = playing || replay ? newYear ? copy('跨年倒数', 'New Year Countdown')
      : copy('平安夜 · 静夜', 'Silent Night') : lang() === 'zh' ? relay.zh : relay.city;
    numeral.textContent = counting ? (wallSeconds >= 60 ? '1:00' : String(seconds).padStart(2, '0'))
      : replay && face ? String(face).padStart(2, '0') : '';
    const launchScope = flags?.launches?.daily ? copy('发射台日读数', 'Launchpad daily readout')
      : flags?.launches ? copy('发射台近期快照', 'Recent Launchpad snapshot') : copy('暂无发射读数', 'Launch count unavailable');
    const shellCount = flags?.count == null ? '' : copy(`${flags.count} 弹 · ${launchScope}`, `${flags.count} shells · ${launchScope}`);
    city.textContent = relay && (playing || replay) ? copy(relay.zh + '迎来午夜', 'Midnight in ' + relay.city) : '';
    city.hidden = !city.textContent;
    caption.textContent = counting ? (tick ? copy('确认区块', 'Confirmed block') + ' #' + tick.block.toLocaleString(lang()) : copy('距离本地午夜 · 整秒', 'To local midnight · Seconds'))
      : replay ? copy('元旦回放', 'New Year replay') + ' · ' + shellCount
      : playing ? newYear ? copy('新年快乐 · Night City', 'Happy New Year · Night City')
        : copy('圣诞快乐 · Night City', 'Merry Christmas · Night City')
      : relay.count == null ? copy('正在读取近期观测', 'Reading recent activity')
      : copy(`过去一小时已观测转账 · ${relay.count} 弹`, `Transfers observed in the previous hour · ${relay.count} shells`);
    if (playing && !counting && newYear && shellCount) caption.textContent += ' · ' + shellCount;
  }

  function update(now, wall) {
    const override = preview();
    if (override !== previousPreview) {
      previousPreview = override;
      anchor = now;
      if (currentDate) reset();
    }
    // 调试参数固定起点。午夜窗重演真实速度，普通日期仍保持原时间。
    const replayClock = override != null && (localShow(new Date(override)) || newYearRelay(new Date(override)));
    currentDate = new Date(override == null ? wall : override + (replayClock ? now - anchor : 0));
    const date = currentDate;
    const feedState = feed();
    const head = feedState?.head;
    const motion = allowed();
    if (renderedMotion && !motion) {
      effects.reset();
      bus.emit('season:midnight', { type: 'end' });
    }
    renderedMotion = motion;
    const show = localShow(date);
    const elapsed = show?.elapsed ?? 0;
    if (show && flags?.at !== show.at) {
      const expectedBlocks = Math.ceil(60 / Math.max(.12, feedState?.blockTime || .55));
      flags = { at: show.at, startHead: head, initialProgress: clamp((60_000 + elapsed) / 60_000), expectedBlocks };
    }
    if (show && !show.replay && elapsed < 0 && elapsed >= -10_000 && !flags.quiet) {
      flags.quiet = true;
      stopOpening();
      if (motion) bus.emit('season:midnight', { type: 'quiet' });
    }
    if (show && !show.replay && elapsed >= 0 && !flags.fired) {
      flags.fired = true;
      stopOpening();
      if (motion) bus.emit('season:midnight', { type: show.kind });
      if (show.kind === 'christmas') tree.flashStar(now);
      else {
        const run = flags;
        void data.ready('launchpad', 'lighthouse').then(() => {
          if (signal.aborted || run !== flags || run.finished) return;
          newYearPlan(show);
          fireMainShow();
        });
      }
    }
    if (show?.replay && !flags.fired && !flags.loadingReplay && flags.replayAt === undefined && motion) {
      const run = flags;
      run.loadingReplay = true;
      void data.ready('launchpad', 'lighthouse').then(() => {
        if (signal.aborted || run !== flags || !allowed()) { run.loadingReplay = false; return; }
        run.replayAt = performance.now();
        newYearPlan(show);
      });
    }
    if (flags?.replayAt != null) {
      if (now - flags.replayAt >= replayDrop && !flags.replayFired) {
        flags.replayFired = true;
        fireMainShow();
      }
      if (now - flags.replayAt >= 30_000) flags.replayAt = null;
    }
    if ((flags?.fired || flags?.quiet) && (!show || show.replay) && !flags.finished) {
      flags.finished = true;
      bus.emit('season:midnight', { type: 'end' });
    }
    if (show?.kind === 'new-year' || newYearRelay(date)) {
      data.snapshot('launchpad');
      data.snapshot('lighthouse');
    }
    startRound(now, date);
    if (show?.kind === 'new-year' && (elapsed >= 0 || flags.replayAt != null)) effects.visible(true);
    const { year } = seasonWindow(date);
    const christmas = +new Date(year, 11, 25), newYear = +new Date(year + 1, 0, 1);
    if (date >= christmas && date < new Date(year, 11, 26)) {
      readBoundary(christmas, 'christmas');
      if (!firstGift && date < christmas + hour && now >= nextGift) {
        nextGift = now + 1500;
        firstGift = data.observed(christmas, +date).filter(event => event.kind === 'usdc.transfer' &&
          Number.isFinite(event.blockTime) && typeof event.payload.amountRaw === 'bigint')
          .sort((a, b) => a.block - b.block || a.idx - b.idx)[0];
        if (firstGift) tree.firstGift(firstGift);
      }
    } else if (date >= newYear && date < new Date(year + 1, 0, 2)) readBoundary(newYear, 'new-year');
    else if (boundary) {
      boundary = undefined;
      paintPlates();
      tree.firstGift(undefined);
      firstGift = undefined;
    }
    ring(head, Boolean(show && !show.replay) || !motion);
    if (flags) flags.show = Boolean(show && !show.replay);
    effects.update(now);
    paint(show, now, elapsed, head);
    return date;
  }

  const off = bus.on('lang', paintPlates);
  return {
    update,
    get active() { return Boolean(currentDate && (localShow(currentDate) || relay)); },
    dispose() {
      off();
      reset();
      effects.dispose();
      tower.dispose();
      overlay.remove();
      canvas?.style.removeProperty('--xmas-city-filter');
      flakes.midnight(1);
    },
  };
}
