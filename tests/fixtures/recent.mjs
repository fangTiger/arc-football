import { readFileSync } from 'node:fs';

import { recentSources } from '../../server/recent-sources.js';
import { TRANSFER_TOPIC, USDC, ZERO } from '../../src/config.js';
import { BRIDGE, REGISTRY } from '../../src/city/registry.js';
import { APPROVAL } from '../../src/venue/keys/filters.js';
import { CIRBTC } from '../../src/venue/gold/filters.js';
import { ENTRY_POINT, USER_OPERATION } from '../../src/venue/apartments/filters.js';
import { WORKSHOP_TOPICS } from '../../src/venue/workshop/filters.js';
import { LENDING_CONTRACT } from '../../src/venue/lending/filters.js';
import { AGENT_REGISTRIES, AGENT_TOPICS } from '../../src/venue/agents/filters.js';
import { swapLog } from './exchange/logs.mjs';

const { incoming: [letter] } = JSON.parse(readFileSync(new URL('./city/post.json', import.meta.url)));

export function postIn(block, at, index = 0) {
  return {
    ...letter, blockNumber: '0x' + block.toString(16), blockTimestamp: '0x' + Math.floor(at / 1000).toString(16),
    transactionHash: '0x' + block.toString(16).padStart(64, '0'), logIndex: '0x' + index.toString(16),
    data: letter.data.slice(0, -64) + at.toString(16).padStart(64, '0'),
  };
}

export function tenMinuteCoverage(toMs, toBlock = 2000) {
  return { fromBlock: toBlock - 1199, toBlock, fromMs: toMs - 600_000, toMs, minutes: 10 };
}

const word = value => '0x' + BigInt(value).toString(16).padStart(64, '0');
const encoded = (...values) => '0x' + values.map(value => word(value).slice(2)).join('');
const actor = '0x' + '5a'.repeat(20);
const recipient = '0x' + '6b'.repeat(20);
const actorTopic = word(actor), recipientTopic = word(recipient);
const eventTopic = name => Object.keys(REGISTRY.mainnet.events).find(topic => REGISTRY.mainnet.events[topic] === name);

export function extendedRecentFixtures(block, at) {
  const base = { blockNumber: '0x' + block.toString(16), blockTimestamp: '0x' + Math.floor(at / 1000).toString(16),
    transactionHash: word(block), logIndex: '0x0' };
  const log = (address, topics, data = '0x') => ({ ...base, address, topics, data });
  const gateway = Object.keys(BRIDGE.contracts).find(key => BRIDGE.contracts[key].name === 'GatewayWallet');
  const deposit = Object.keys(BRIDGE.events).find(key => BRIDGE.events[key].name === 'Deposited');
  const fx = Object.keys(REGISTRY.mainnet.contracts).find(key => REGISTRY.mainnet.contracts[key].role === 'fx');
  const transfer = log(USDC, [TRANSFER_TOPIC, actorTopic, recipientTopic], word(6000));
  const scenarios = [
    ['mint', '造币厂', ['actions'], [
      log(USDC, [eventTopic('Mint'), actorTopic, recipientTopic], word(1_000_000)),
      { ...log(USDC, [eventTopic('Burn'), actorTopic], word(500_000)), logIndex: '0x1' },
    ]],
    ['vault', '金库', ['actions'], [log(gateway, [deposit, word(USDC), actorTopic, recipientTopic], word(1_000_000))]],
    ['fx', '汇兑所', ['tradeCount'], [log(fx, [eventTopic('TradeRecorded'), word(1), word(2)])]],
    ['lighthouse', '灯塔', ['watch', 'count'], [{ ...transfer, data: word(123_000_000_000) }]],
    ['vending', '售货机巷', ['totals', 'sales'], [
      log(USDC, [eventTopic('AuthorizationUsed'), actorTopic, word(42)]), { ...transfer, logIndex: '0x1' },
    ]],
    ['bazaar', '夜市', ['score', 'count'], [swapLog(block, 0, at)]],
    ['keys', '钥匙铺', ['score', 'made'], [log(USDC, [APPROVAL, actorTopic, recipientTopic], word(5))]],
    ['gold', '金店', ['score', 'mints'], [log(CIRBTC, [eventTopic('Mint'), actorTopic, recipientTopic], word(1_000_000))]],
    ['apartments', '公寓楼', ['score', 'operations'], [
      log(ENTRY_POINT, [USER_OPERATION, word(3), actorTopic, word(ZERO)], encoded(0, 1, 100, 10)),
    ]],
    ['workshop', '开发者工坊', ['score', 'launches'], [log(actor, [WORKSHOP_TOPICS.init8], word(1))]],
    ['lending', '借贷行', ['score', 'count'], [
      log(LENDING_CONTRACT, ['0xedf8870433c83823eb071d3df1caa8d008f12f6440918c20d75a3602cda30fe0', word(3), actorTopic, recipientTopic], encoded(100, 10)),
    ]],
    ['agents', '代理人事务所', ['score', 'registrations'], [
      log(AGENT_REGISTRIES.identity, [AGENT_TOPICS.Registered, word(2), actorTopic]),
    ]],
    ['gallery', '链上画廊', ['score', 'count'], [log(actor, [TRANSFER_TOPIC, word(ZERO), recipientTopic, word(3)])]],
  ];
  return scenarios.map(([id, title, stat, logs]) => ({
    id, title, stat, logs,
    events: JSON.parse(JSON.stringify(recentSources[id].adapt(logs, () => at, block),
      (_key, value) => typeof value === 'bigint' ? value.toString() : value)),
  }));
}
