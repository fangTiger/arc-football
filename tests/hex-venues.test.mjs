import assert from 'node:assert/strict';
import test from 'node:test';
import { NETS, USDC } from '../src/config.js';
import { describeDetailCard } from '../src/venue/hud/detail-card.js';
import { agentRow } from '../src/venue/agents/hud.js';
import { apartmentRow } from '../src/venue/apartments/hud.js';
import { describeTrade } from '../src/venue/bazaar/hud.js';
import { describeBridgeAction } from '../src/venue/bridge/hud.js';
import { blockRow } from '../src/venue/council/hud.js';
import { dockRow } from '../src/venue/dock/hud.js';
import { exchangeRow } from '../src/venue/exchange/hud.js';
import { fxHud } from '../src/venue/fx/hud.js';
import { galleryRow } from '../src/venue/gallery/hud.js';
import { goldRow } from '../src/venue/gold/hud.js';
import { describeApproval } from '../src/venue/keys/hud.js';
import { launchpadHud } from '../src/venue/launchpad/hud.js';
import { launchpadInitial } from '../src/venue/launchpad/rules.js';
import { lendingRow } from '../src/venue/lending/hud.js';
import { lighthouseHud } from '../src/venue/lighthouse/hud.js';
import { vaultHud } from '../src/venue/vault/hud.js';
import { describeSale, vendingHud } from '../src/venue/vending/hud.js';
import { workshopHud } from '../src/venue/workshop/hud.js';
import { workshopInitial } from '../src/venue/workshop/rules.js';
import { find, installDom } from './helpers/dom.mjs';

const from = '0x1234' + '0'.repeat(32) + 'abcd';
const to = '0xabcd' + '1'.repeat(32) + '1234';
const hash = '0xabcdef' + '2'.repeat(54) + '1234';
const digest = '0x654321' + '3'.repeat(54) + 'dcba';
const net = NETS.mainnet;
const base = { at: Date.now(), block: 10, ref: { tx: hash, logIndex: 0 } };
const period = { start: base.at - 1, end: base.at + 1 };
const backfill = { status: 'done' };
const pair = { token0: USDC, token1: to };
const sale = { ...base, payer: from, payee: to, amount: 0.5, amountRaw: 500_000n, machine: 0, nonce: digest };

function checkDetail(action, full, { transaction = true } = {}) {
  const all = [describeDetailCard(action, { net, search: '?lang=zh' })];
  for (const node of all) all.push(...(node.children ?? []));
  for (const node of all) assert.doesNotMatch(node.text ?? '', /0x[0-9a-f]{40,}/i);
  assert.ok(all.some(node => node.title === full), '样例完整值应保留在 title 中');
  if (transaction) assert.ok(all.some(node => node.href === net.tx + hash && node.title === hash));
  return all;
}

test('售货机售卖和机器页均折叠地址，保留可查询的付款方和收款方', () => {
  const details = checkDetail(describeSale(sale, from), to);
  for (const address of [from, to]) {
    assert.ok(details.some(node => node.href?.endsWith('addr=' + address) && node.text === undefined));
  }
  const state = { machines: [{ machine: 0, payee: to, recent: [sale], sales: [sale] }], sales: [sale],
    recent: [sale], start: base.at + 1 };
  installDom();
  const machine = vendingHud({ state, period, backfill }, {}, { peek: () => from }).tabs[0].draw(document, () => {});
  assert.doesNotMatch(machine.textContent, /0x[0-9a-f]{40,}/i);
  assert.ok(find(machine, node => node.title === to));
  assert.ok(find(machine, node => node.href?.endsWith('addr=' + to)));
});

const examples = [
  ['金库', () => vaultHud({ state: { rows: new Map([[hash, { ...base, type: 'batch', sender: from,
    batchHash: digest, topic2: digest, token: to }]]), supply: new Map() }, period, backfill }, {}, net).actions[0], digest],
  ['汇兑所', () => {
    const trade = { id: 1, quoteId: digest, rate: 1.2, maker: from, taker: to,
      steps: { recorded: { block: base.block, tx: hash, idx: 0 } },
      takerLeg: { from: to, to: from, amount: 1, raw: 1_000_000n, symbol: 'EURC' } };
    return fxHud({ state: { settlements: [], transfers: [], trades: new Map([[1, trade]]) }, period, backfill }, {})
      .describeAction({ ...base, tradeId: 1 });
  }, digest],
  ['交易所', () => exchangeRow({ ...base, kind: 'listing', version: 'v4', pool: digest, pair, sender: from, recipient: to }), digest],
  ['夜市', () => describeTrade({ ...base, version: 'v4', pool: digest, pair, sender: from,
    amount0: 5n, amount1: 7n, volumeUsdc: 5 }), digest],
  ['钥匙铺', () => describeApproval({ ...base, owner: from, spender: to, token: USDC,
    type: 'grind', amount: 5n, tokenLabel: 'USDC' }), to],
  ['事务所', () => agentRow({ ...base, type: 'registration', owner: from, registry: to, agentId: 123n },
    { senders: new Map([[hash, from]]) }), from],
  ['金店', () => goldRow({ ...base, type: 'transfer', from, to, amount: 10n }), to],
  ['公寓楼', () => apartmentRow({ ...base, type: 'deploy', sender: from, paymaster: to, factory: to, userOpHash: digest }), digest],
  ['发射台', () => launchpadHud({ state: launchpadInitial, backfill }, {
    names: new Map(), senders: new Map([[hash, from]]),
  }).describeAction({ ...base, address: to, evidence: { tx: hash, address: to } }), to],
  ['画廊', () => galleryRow({ ...base, recipient: from, series: to, tokenId: 5n }), to],
  ['码头', () => dockRow({ ...base, type: 'add', version: 'v4', pool: digest, pair, owner: from, amount0: 5n, amount1: 7n }), digest],
  ['借贷行', () => lendingRow({ ...base, kind: 'lendingBorrow', market: digest, actor: from, raw: 5n },
    { markets: new Map() }), digest],
  ['工坊', () => workshopHud({ state: workshopInitial, backfill }, { names: new Map() })
    .describeAction({ ...base, kind: 'workshopEstablish', address: from, implementation: to,
      contracts: [{ address: from, evidence: { tx: hash, address: from } }] }), to],
  ['灯塔', () => lighthouseHud({ state: { recentActions: [], totals: { amountUsd: 0 }, whales: new Map() }, period }, { net })
    .describeAction({ ...base, from, to, landing: { place: 'sea' }, tier: 'blue', symbol: 'USDC', amount: 5 }), to],
  ['议事厅', () => blockRow({ height: 5, at: base.at, proposer: from, transactions: 1, interval: 0.5, gasUsed: 1n }), from, false],
  ['跨链桥', () => describeBridgeAction({ ...base, direction: 'out', domain: 5, protocol: 'cctp', vehicle: 'van',
    sender: { address: from }, recipient: { address: digest, nonEvm: true }, amount: 1, amountRaw: 1_000_000n }), digest],
];
for (const [venue, describe, full, transaction = true] of examples) {
  test(venue + '详情的所有可见节点文字使用缩写', () => checkDetail(describe(), full, { transaction }));
}
