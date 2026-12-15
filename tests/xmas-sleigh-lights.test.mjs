import assert from 'node:assert/strict';
import test from 'node:test';
import { REGISTRY } from '../src/city/registry.js';
import { ZERO } from '../src/config.js';
import { createAdaptiveSpectacles } from '../src/world/spectacle-cadence.js';
import { buildNetwork, PARK, distToLine } from '../src/world/world.js';
import { planVenueSites } from '../src/world/venue-sites.js';

const net = { key: 'mainnet' };
const tx = '0x' + 'ab'.repeat(32);
const wallet = '0x' + 'ac'.repeat(20);
const fx = Object.entries(REGISTRY.mainnet.contracts).find(([, row]) => row.role === 'fx')[0];
const bridge = Object.entries(REGISTRY.mainnet.bridge.contracts).find(([, row]) => row.role === 'cctp')[0];
const raw = { kind: 'usdc.transfer', hash: tx, idx: 8, block: 123,
  payload: { from: fx, to: bridge, amount: 15_000, amountRaw: 15_000_000_000n, symbol: 'USDC' } };
const late = new Date(2026, 11, 24, 18);

test('鲸级沿用灯塔档位与落点，保留原始交易字段', async () => {
  const { sleighFlight } = await import('../src/season/xmas/sleigh-state.js');
  for (const [amount, tier, deer] of [[100_000, 'blue', 4], [1_000_000, 'white', 6], [10_000_000, 'gold', 8]]) {
    const event = { ...raw, kind: 'whale', payload: { ...raw.payload, amount, amountUsd: amount, tier } };
    const cadence = createAdaptiveSpectacles();
    cadence.observe(event, 100);
    const flight = sleighFlight(cadence.take(100), new Date(2026, 11, 12), net);
    assert.equal(flight.deer, deer);
    assert.equal(flight.origin.place, 'fx');
    assert.equal(flight.landing.place, 'bridge');
    assert.equal(flight.amount, amount);
    assert.equal(flight.block, 123);
    assert.deepEqual(flight.ref, { tx, logIndex: 8 });
    assert.equal(flight.payload.amountRaw, raw.payload.amountRaw);
  }
});

test('中档在当地平安夜十八时起触发，拒绝热身、回填和无引用样本', async () => {
  const { sleighFlight } = await import('../src/season/xmas/sleigh-state.js');
  const cadence = createAdaptiveSpectacles();
  cadence.observe(raw, 100);
  const show = cadence.take(100);
  assert.equal(sleighFlight(show, new Date(+late - 1), net), null);
  assert.equal(sleighFlight(show, new Date(2026, 11, 25), net), null);
  const flight = sleighFlight(show, late, net);
  assert.equal(flight.deer, 1);
  assert.equal(flight.landing.place, 'stadium');
  assert.equal(sleighFlight({ ...show, hash: undefined }, late, net), null);
  assert.equal(sleighFlight({ ...show, mediumEligible: false }, late, net), null);
  for (const options of [{ warm: true }, {}]) {
    const ignored = createAdaptiveSpectacles();
    ignored.observe({ ...raw, backfilled: !options.warm }, 100, options);
    assert.equal(ignored.take(100), null);
  }
});

test('海面位置由哈希确定，零地址保留造币厂落点', async () => {
  const { sleighFlight } = await import('../src/season/xmas/sleigh-state.js');
  const plan = payload => sleighFlight({ entry: { ...raw, kind: 'whale', tier: 'major', place: 'lighthouse',
    payload: { ...payload, amountUsd: 1_000_000 } },
    hash: tx, idx: 0 }, late, net);
  const offshore = plan({ ...raw.payload, from: wallet, to: wallet });
  assert.equal(offshore.origin.place, 'sea');
  assert.equal(offshore.landing.place, 'sea');
  assert.deepEqual(offshore.landing.position, plan({ ...raw.payload, from: wallet, to: wallet }).landing.position);
  assert.equal(plan({ ...raw.payload, from: ZERO, to: wallet }).landing.place, 'mint');
});

test('降临城区按本地零时依次通电，跨年后保留本季进度', async () => {
  const { adventPower, windowShare } = await import('../src/season/xmas/light-state.js');
  assert.deepEqual(adventPower(new Date(2026, 11, 15)), { finance: true, harbor: true, market: true, civic: false });
  assert.equal(adventPower(new Date(2026, 11, 19, 23, 59)).civic, false);
  assert.equal(adventPower(new Date(2026, 11, 20)).civic, true);
  assert.ok(Object.values(adventPower(new Date(2027, 0, 2))).every(Boolean));
  assert.ok(windowShare(2, false) > windowShare(.4, false));
  assert.ok(windowShare(12, true) > windowShare(1, true));
});

test('真实双向资金流产生反向追光，过期和未知位置不产生方向', async () => {
  const { createLightTraffic } = await import('../src/season/xmas/light-state.js');
  const forward = createLightTraffic(net), reverse = createLightTraffic(net);
  forward.ingest({ raw: [raw, raw], compound: [] }, 100);
  reverse.ingest({ raw: [{ ...raw, payload: { ...raw.payload, from: bridge, to: fx } }], compound: [] }, 100);
  const a = forward.flow(100).finance, b = reverse.flow(100).finance;
  assert.ok(Math.hypot(...a) > 0);
  assert.ok(Math.hypot(a[0] + b[0], a[1] + b[1]) < 1e-9);
  assert.deepEqual(forward.flow(90_000).finance, [0, 0]);
  const unknown = createLightTraffic(net);
  unknown.ingest({ raw: [{ ...raw, payload: { ...raw.payload, to: wallet } }], compound: [] }, 100);
  assert.deepEqual(unknown.flow(100).finance, [0, 0]);
});

test('实时转账在现有道路上的四十道拱门以约六十米每秒推进', async () => {
  const { tunnelPath, createLightTraffic, TUNNEL_SPEED } = await import('../src/season/xmas/light-state.js');
  const { roads } = buildNetwork(planVenueSites());
  const gates = tunnelPath(roads);
  assert.equal(gates.length, 40);
  const [x, z] = gates.at(-1).point;
  assert.ok(Math.hypot(x - PARK.cx, z - PARK.cz) < 150);
  assert.ok(roads.some(road => gates.every(gate => distToLine(road.pts, ...gate.point) < .01)));
  const traffic = createLightTraffic(net);
  const batch = { raw: [raw, raw, { ...raw, hash: '0x' + 'ef'.repeat(32) },
    { ...raw, idx: 9, backfilled: true }], compound: [] };
  traffic.ingest(batch, 1200);
  assert.equal(traffic.wave(1200, 0), 2);
  assert.equal(traffic.wave(1200, TUNNEL_SPEED), 0);
  assert.equal(traffic.wave(2200, TUNNEL_SPEED), 2);
  assert.equal(traffic.wave(1200 + 30_000, 0), 0);
  assert.equal(TUNNEL_SPEED, 60);
});
