// 比赛引擎：上场队列 → 动作动画 → 比分/统计/时钟/场次；球的一切位移都在动作动画里完成（不再瞬移）
import { buildReport } from './report.js';
import { classify, ShotHistory } from './rules.js';
import { QUEUE_MAX, MATCH_SECONDS, FULLTIME_PAUSE, CELEBRATE_SECONDS, pickNet } from '../config.js';
import { bus } from '../bus.js';

const BALL_R = 0.35;
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const freshStats = () => ({ score: [0, 0], passes: [0, 0], steals: 0, shots: 0, volume: 0, biggest: 0 });

const freshReport = () => ({ goals: [], touches: new Map(), links: new Map(), firstBlock: null, lastBlock: null, startedAt: Date.now() });

/**
 * @param {(team:number, idx:number)=>{x:number,z:number}} getPos 球员当前位置
 */
export function createMatch(getPos, { net = pickNet(globalThis.location?.search ?? '').key } = {}) {
  const S = { ...freshStats(), ...freshReport(), seen: 0, match: 1, start: 0, possession: 0, holder: null, phase: 'play', minute: 0, lastKickoff: null };
  const queue = [], hist = new ShotHistory();
  const ball = v3(0, BALL_R, 0), ballVel = v3();
  let anim = null, phaseT = 0, clockStarted = false, lastGoalTeam = 0, lastNow = 0, endPending = false, endedAt = null;
  const feet = (t, i) => { const p = getPos(t, i); return v3(p.x + (t ? -0.7 : 0.7), BALL_R, p.z); };

  bus.on('picked', (evs) => { queue.push(...evs); while (queue.length > QUEUE_MAX) queue.shift(); });

  // 开始一个动作：from/to 都是三维点；h 为抛物线高度；onEnd 在落地时调用
  function play(kind, to, { h = 0.3, speed = 22, ev = null, cls = null, onEnd = null, minDur = 0.35 } = {}) {
    const from = v3(ball.x, ball.y, ball.z), d = dist(from, to);
    const rush = 1 + queue.length / 4;
    anim = { kind, from, to, t: 0, dur: Math.max(minDur, d / speed / (ev ? rush : 1)), h, ev, cls, onEnd };
  }

  function startEvent(ev) {
    const prevMax = hist.max(), histSize = hist.size;
    const cls = classify(ev, hist), { kind, from, to } = cls;
    let target, h, speed = 22;
    if (kind === 'throw') {
      // 界外球：球从边线外飞进来，交给接收方
      const p = getPos(to.team, to.idx);
      ball.x = p.x; ball.z = p.z > 0 ? 35 : -35; ball.y = 1.6;
      target = feet(to.team, to.idx);
    } else if (kind === 'out') {
      const p = from ? getPos(from.team, from.idx) : v3();
      if (from && dist(ball, v3(p.x, BALL_R, p.z)) > 25) Object.assign(ball, feet(from.team, from.idx));
      target = v3(ball.x + (Math.random() - 0.5) * 10, BALL_R, ball.z >= 0 ? 40 : -40);
    } else {
      const p = getPos(from.team, from.idx);
      if (dist(ball, v3(p.x, BALL_R, p.z)) > 25) Object.assign(ball, feet(from.team, from.idx)); // 球太远时从出脚球员脚下起
      if (kind === 'shot') {
        const gx = from.team === 0 ? 52.5 : -52.5;
        target = cls.goal ? v3(gx + Math.sign(gx) * 1.4, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 5.6)
          : v3(gx - Math.sign(gx) * 0.6, 1.2 + Math.random(), (Math.random() - 0.5) * 4);
        speed = 38;
      } else target = feet(to.team, to.idx);
    }
    const d = dist(ball, target);
    h = kind === 'shot' ? 1.6 : Math.min(9, Math.max(0.2, Math.log10(ev.amount + 1) * 1.6 - 1)) * Math.min(1, d / 25);
    const info = { ev, kind, cls };
    ev.kind = kind; ev.goal = cls.goal; ev.reasonArgs = { prevMax, histSize, goal: cls.goal }; // 原因文字在详情卡里按当前语言生成
    // 战报仅记录实际开始上场的转账，零地址不触球。
    for (const [addr, slot] of [[ev.from, from], [ev.to, to]]) {
      if (!slot) continue;
      const key = addr.toLowerCase(), x = S.touches.get(key) ?? { ...slot, count: 0, amount: 0 };
      x.count++; x.amount += ev.amount; S.touches.set(key, x);
    }
    if (kind === 'pass' || kind === 'steal') {
      const key = `${from.team}:${from.idx}>${to.team}:${to.idx}`;
      S.links.set(key, (S.links.get(key) ?? 0) + 1);
    }
    S.firstBlock = S.firstBlock == null ? ev.block : Math.min(S.firstBlock, ev.block);
    S.lastBlock = S.lastBlock == null ? ev.block : Math.max(S.lastBlock, ev.block);
    // 统计
    S.seen++; S.volume += ev.amount; S.biggest = Math.max(S.biggest, ev.amount);
    if (kind === 'pass') S.passes[from.team]++;
    if (kind === 'steal') { S.steals++; S.passes[from.team]++; }
    if (kind === 'shot') S.shots++;
    play(kind, target, { h, speed, ev, cls, onEnd: () => finishEvent(info) });
    bus.emit('action:start', { ...info, dur: anim.dur, target });
  }

  function finishEvent({ ev, kind, cls }) {
    const { from, to } = cls;
    if (kind === 'pass' || kind === 'steal' || kind === 'throw') { S.holder = to; S.possession = to.team; }
    if (kind === 'out') S.holder = null;
    bus.emit('action:end', { ev, kind, cls });
    if (kind === 'shot') {
      const def = 1 - from.team;
      if (cls.goal) {
        S.score[from.team]++;
        S.goals.push({ minute: S.minute, ...from, addr: ev.from.toLowerCase(), amount: ev.amount, hash: ev.hash, id: ev.id });
        S.holder = null; lastGoalTeam = from.team;
        if (S.phase === 'play') { S.phase = 'celebrate'; phaseT = CELEBRATE_SECONDS; } // 终场哨后落地的进球不再开球
        bus.emit('goal', { team: from.team, ev, score: [...S.score] });
        if (S.phase === 'fulltime') bus.emit('report:update', buildReport(S, { net, endedAt }));
      } else {
        bus.emit('save', { team: def, ev });
        // 扑出：球弹给守方门将
        play('keeper', feet(def, 0), { h: 2.5, speed: 16, onEnd: () => { S.holder = { team: def, idx: 0 }; S.possession = def; } });
      }
    }
  }

  // 进球庆祝结束：球被送回中圈，由失球方开球
  function kickoff(team) {
    bus.emit('kickoff', { team });
    S.lastKickoff = team;
    Object.assign(ball, v3(team === 0 ? 52 : -52, 0.6, 0)); // 从球网里捡出来
    play('kickoff', v3(0, BALL_R, 0), { h: 6, speed: 30, onEnd: () => { S.holder = { team, idx: 9 }; S.possession = team; } });
  }

  function resetMatch(now) {
    Object.assign(S, freshStats(), freshReport(), { seen: 0, minute: 0, lastKickoff: null, start: now, match: S.match + 1, possession: 0, holder: null, phase: 'play' });
    endedAt = null;
    hist.clear(); anim = null; Object.assign(ball, v3(0, BALL_R, 0));
    bus.emit('match:reset', { match: S.match });
  }

  function update(dt, now) {
    lastNow = now;
    if (!clockStarted) { S.start = now - (endPending ? MATCH_SECONDS * 1000 : 0); clockStarted = true; }
    const el = (now - S.start) / 1000;
    S.minute = Math.min(90, Math.floor((el / MATCH_SECONDS) * 90));
    if (S.minute >= 90 && S.phase !== 'fulltime') { S.phase = 'fulltime'; endedAt = Date.now(); bus.emit('fulltime', { score: [...S.score], match: S.match, report: buildReport(S, { net, endedAt }) }); }
    if (S.phase === 'fulltime' && el > MATCH_SECONDS + FULLTIME_PAUSE) resetMatch(now);
    if (S.phase === 'celebrate' && S.minute < 90) {
      phaseT -= dt;
      if (phaseT <= 0) { S.phase = 'play'; kickoff(1 - lastGoalTeam); }
    }
    if (!anim && queue.length && S.phase === 'play') startEvent(queue.shift());
    const prev = v3(ball.x, ball.y, ball.z);
    if (anim) {
      anim.t += dt / anim.dur; const u = Math.min(1, anim.t);
      ball.x = anim.from.x + (anim.to.x - anim.from.x) * u;
      ball.z = anim.from.z + (anim.to.z - anim.from.z) * u;
      ball.y = anim.from.y + (anim.to.y - anim.from.y) * u + Math.sin(Math.PI * u) * anim.h;
      if (u >= 1) { const a = anim; anim = null; a.onEnd?.(); }
    } else if (S.holder && S.phase === 'play') {
      // 持球：球跟在持球人脚下
      const f = feet(S.holder.team, S.holder.idx), k = Math.min(1, dt * 9);
      ball.x += (f.x - ball.x) * k; ball.z += (f.z - ball.z) * k; ball.y += (BALL_R - ball.y) * k;
    }
    const idt = dt > 0 ? 1 / dt : 0;
    ballVel.x = (ball.x - prev.x) * idt; ballVel.y = (ball.y - prev.y) * idt; ballVel.z = (ball.z - prev.z) * idt;
  }

  return {
    S, queue, ball, ballVel, hist, update,
    // 仅供测试：拨动比赛时钟，下一次 update 仍走真实终场流程。
    endMatch() { if (!clockStarted) endPending = true; S.start = lastNow - MATCH_SECONDS * 1000; },
    get anim() { return anim; },
    trimQueue(n) { queue.splice(0, Math.max(0, queue.length - n)); },
  };
}
