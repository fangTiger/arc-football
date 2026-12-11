import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHost } from '../src/place/host.js';

function fixture({ deviceMemory, mobile, search = '?place=stadium', onlyStadium, transition, keepTicking, onRoute, mapLease, routeOptions, storage, mapInterval } = {}) {
  let time = 0;
  const frames = [], log = [], events = new EventTarget();
  const location = { pathname: '/play', search, hash: '#page' };
  const history = {
    state: { shared: true },
    replaceState(state) { log.push(['replace', state]); history.state = state; },
    pushState(state, _, url) {
      log.push(['push', state, url]);
      history.state = state;
      location.search = new URL(url, 'https://example.test').search;
    },
  };
  function scene(id) {
    return {
      id, scene: id, camera: {},
      get retained() { return id === 'map' && mapLease?.(); },
      get frameInterval() { return id === 'map' ? mapInterval?.() : 0; },
      keepTicking: keepTicking && id === 'stadium',
      onRoute: id === "map" ? onRoute : undefined,
      mount: ctx => { mounted = ctx; log.push(['mount', id]); },
      suspend: () => log.push(['suspend', id]),
      resume: () => log.push(['resume', id]),
      dispose: () => log.push(['dispose', id]),
      update: (dt, now) => log.push(['update', id, dt, now]),
      tick: (dt, now) => log.push(['tick', id, dt, now]),
    };
  }
  let mounted;
  const host = createHost({
    scenes: [scene('stadium'), ...(onlyStadium ? [] : [scene('map')])],
    engine: { setView: id => log.push(['view', id]), render: t => log.push(['render', t]), stats: () => ({ calls: 1 }) },
    now: () => time, raf: cb => frames.push(cb), location, history, events, deviceMemory, mobile, transition, routeOptions, storage,
  });
  return {
    host, log, frames,
    get place() { return mounted.place; },
    frame(at) { time = at; frames.shift()(at); },
    pop(search, state = { shared: true }) {
      location.search = search;
      history.state = state;
      events.dispatchEvent(new Event('popstate'));
    },
    hide() { events.dispatchEvent(new Event('pagehide')); },
    replaceSearch(search) { location.search = search; },
  };
}

test('小游戏暂停渲染时保留场所生命周期，恢复后的首帧不补算暂停时间', () => {
  const app = fixture();
  app.frame(0);
  app.host.go('map');
  app.frame(16);
  const release = app.place.pauseRendering();
  const before = app.log.length;
  app.frame(100);
  app.frame(10_000);
  assert.deepEqual(app.log.slice(before).filter(([type]) => type !== 'tick'), []);
  assert.equal(app.host.stats().current, 'map');
  release();
  release();
  app.frame(10_016);
  assert.deepEqual(app.log.slice(before).filter(([type]) => type !== 'tick'), [
    ['update', 'map', 0, 10_016], ['render', .016],
  ]);
});

test('宿主只排一个 RAF，切换后只更新并渲染激活场景', () => {
  const { host, frame, frames, log } = fixture();
  frame(0);
  assert.deepEqual(log, [['mount', 'stadium'], ['view', 'stadium'], ['update', 'stadium', 0, 0], ['render', 0]]);
  host.go('map');
  frame(16);
  assert.equal(frames.length, 1);
  assert.deepEqual(host.stats().scenes, { stadium: 'suspended', map: 'active' });
  assert.deepEqual(log.filter(([type]) => type === 'update').map(([, id]) => id), ['stadium', 'map']);
  host.go('stadium');
  assert.equal(log.filter(([type]) => type === 'resume').length, 1);
  assert.deepEqual(host.stats().render, { calls: 1 });
});

test('夜景降低绘制频率但保留经过的时间，退出立即恢复逐帧渲染', () => {
  let interval = 1000 / 30;
  const { frame, log } = fixture({ search: '?place=map', mapInterval: () => interval });
  for (const at of [0, 16, 32, 48, 64, 80, 96]) frame(at);
  interval = 0;
  frame(112);
  assert.deepEqual(log.filter(([type]) => type === 'update'), [
    ['update', 'map', 0, 0], ['update', 'map', .032, 32], ['update', 'map', .032, 64],
    ['update', 'map', .032, 96], ['update', 'map', .016, 112],
  ]);
  assert.equal(log.filter(([type]) => type === 'render').length, 5);
});

test('挂起场景每 250 毫秒 tick，收到实际经过的秒数', () => {
  const { host, frame, log } = fixture();
  host.go('map');
  for (const at of [249, 250, 400, 525, 750]) frame(at);
  assert.deepEqual(log.filter(([type]) => type === 'tick'), [
    ['tick', 'stadium', 0.25, 250], ['tick', 'stadium', 0.275, 525], ['tick', 'stadium', 0.225, 750],
  ]);
});

for (const [label, options, timeout] of [
  ['低内存', { deviceMemory: 4 }, 60_000],
  ['移动端', { deviceMemory: 8, mobile: true }, 60_000],
  ['桌面', { deviceMemory: 8 }, 300_000],
]) {
  test(label + '到期释放一次，再次进入重新挂载', () => {
    const { host, frame, log } = fixture(options);
    host.go('map');
    frame(timeout - 1);
    assert.equal(host.stats().scenes.stadium, 'suspended');
    frame(timeout);
    frame(timeout + 250);
    assert.equal(host.stats().scenes.stadium, 'disposed');
    assert.equal(log.filter(([type]) => type === 'dispose').length, 1);
    host.go('stadium');
    assert.equal(host.stats().scenes.stadium, 'active');
    assert.equal(log.filter(([type, id]) => type === 'mount' && id === 'stadium').length, 2);
    assert.equal(log.filter(([type]) => type === 'resume').length, 0);
  });
}

test('城市资源借出期间跨过挂起超时仍保留，归还后可释放', () => {
  let borrowed = true;
  const { host, frame, log } = fixture({ deviceMemory: 4, mapLease: () => borrowed });
  host.go('map');
  host.go('stadium');
  frame(60_000);
  assert.equal(host.stats().scenes.map, 'suspended');
  borrowed = false;
  frame(60_020);
  assert.equal(host.stats().scenes.map, 'disposed');
  assert.equal(log.filter(([type, id]) => type === 'dispose' && id === 'map').length, 1);
});

test('切换写入历史并保留全局参数，popstate 只恢复场景和路由', () => {
  const { host, log, pop } = fixture({ search: '?addr=0x123&view=full&lang=en' });
  assert.equal(log.some(([type]) => type === 'push'), false);
  host.go('map', { focus: 'fx' });
  assert.deepEqual(log.find(([type]) => type === 'push'), ['push', { shared: true, arcPlace: 'map' }, '/play?lang=en&focus=fx#page']);
  pop('?addr=0x123&view=full&lang=en');
  assert.equal(host.stats().current, 'stadium');
  assert.equal(host.stats().route.params.get('addr'), '0x123');
  pop('?lang=en&place=map&focus=fx');
  assert.equal(host.stats().current, 'map');
  assert.equal(host.stats().route.focus, 'fx');
  assert.equal(log.filter(([type]) => type === 'push').length, 1);
});

test('阶段 A 缺少地图场景时直达球场，原始查询不写入历史', () => {
  const { host, log } = fixture({ onlyStadium: true, search: '?place=map&tv' });
  assert.equal(host.stats().current, 'stadium');
  assert.equal(host.stats().route.place, 'stadium');
  assert.equal(host.stats().route.params.get('place'), 'map');
  assert.equal(log.some(([type]) => type === 'push'), false);
});

test('过渡钩子收到切换双方和目标路由', () => {
  const hooks = [];
  const { host } = fixture({ transition: (from, to, route) => hooks.push([from.id, to.id, route.focus]) });
  host.go('map', { focus: 'fx' });
  assert.deepEqual(hooks, [['stadium', 'map', 'fx']]);
});

test('保留 CPU 比赛状态的场景在释放显存后仍继续 tick', () => {
  const { host, log, frame } = fixture({ deviceMemory: 4, keepTicking: true });
  host.go('map');
  frame(60_000);
  frame(60_250);
  assert.equal(host.stats().scenes.stadium, 'disposed');
  assert.deepEqual(log.filter(([type]) => type === 'tick').at(-1), ['tick', 'stadium', 0.25, 60_250]);
});

test('地图内路由变化更新取景，且过渡进度可调试', () => {
  const routed = [];
  const { host, frame } = fixture({ onRoute: route => routed.push(route.focus),
    transition: () => ({ update: () => {}, progress: () => ({ progress: .5 }) }) });
  host.go('map');
  frame(16);
  assert.deepEqual(host.stats().transition, { progress: .5 });
  host.go('map', { focus: 'fx' });
  assert.deepEqual(routed, ['fx']);
});

test('长时间后台恢复时先结束过渡，再释放过期的场景', () => {
  let running = true;
  const { host, frame, log } = fixture({ mobile: true, transition: () => ({
    progress: () => running ? { progress: .4 } : null,
    update() { log.push(['finish-transition']); running = false; },
  }) });
  host.go('map');
  frame(60_000);
  const finish = log.findIndex(([type]) => type === 'finish-transition');
  const dispose = log.findIndex(([type]) => type === 'dispose');
  assert.ok(finish >= 0 && dispose > finish);
});

test('过渡中按后退时把已播放的进度交给反向过渡', () => {
  const calls = [];
  const { host, pop } = fixture({ transition: (from, to, route, options) => {
    calls.push(options?.interrupted);
    return { progress: () => ({ from: from.id, to: to.id, progress: .4 }) };
  } });
  host.go('map');
  pop('?place=stadium');
  assert.deepEqual(calls, [undefined, { from: 'stadium', to: 'map', progress: .4 }]);
});

test('切到无 place 的地图仍可前进后退，即使首页偏好为球场', () => {
  const { host, pop, log } = fixture({ search: '', routeOptions: { preference: 'stadium' } });
  assert.equal(host.stats().current, 'stadium');
  host.go('map');
  assert.equal(host.stats().current, 'map');
  const [, entry, url] = log.find(([type]) => type === 'push');
  assert.equal(url, '/play#page');
  pop('');
  assert.equal(host.stats().current, 'stadium');
  pop('', entry);
  assert.equal(host.stats().current, 'map');
});

test('仅在 pagehide 按激活场景写入唯一的首页偏好键', () => {
  const values = new Map();
  const { host, hide } = fixture({ storage: () => ({ setItem: (key, value) => values.set(key, value) }) });
  assert.equal(values.size, 0);
  hide();
  assert.deepEqual([...values], [['arc.home', 'stadium']]);
  host.go('map');
  assert.equal(values.get('arc.home'), 'stadium');
  hide();
  assert.deepEqual([...values], [['arc.home', 'map']]);
});

test('地址面板改成无参数地址后，从地图后退仍回到原先的体育场', () => {
  const { host, log, pop, replaceSearch } = fixture({ search: '?addr=0x123' });
  assert.equal(host.stats().current, 'stadium');
  // 地址面板关闭时只修改地址栏。
  replaceSearch('');
  host.go('map');
  const entry = log.find(([type]) => type === 'replace')?.[1];
  pop('', entry);
  assert.equal(host.stats().current, 'stadium');
});

test('从场所查地址将目标和地址一同写入历史，离开后前进可恢复', () => {
  const { host, log, pop } = fixture({ search: '?focus=vault&lang=zh&net=testnet' });
  const addr = '0x' + 'a'.repeat(40);
  host.go('stadium', { addr });
  const target = '?lang=zh&net=testnet&place=stadium&addr=' + addr;
  assert.equal(log.find(([type]) => type === 'push')[2], '/play' + target + '#page');
  assert.equal(host.stats().route.params.get('addr'), addr);
  host.go('map', { focus: 'vault' });
  assert.equal(host.stats().route.params.get('addr'), null);
  pop(target);
  assert.equal(host.stats().current, 'stadium');
  assert.equal(host.stats().route.params.get('addr'), addr);
});
