// 测试样本脱敏：把真实用户的钱包地址、交易哈希、区块哈希、链下单号换成确定性的假值。
// 同一原值始终映射到同一假值，日志与收据之间的对应关系不变；合约、代币和运营账户地址保留。
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// FundsManagement 出入账事件：data 前两个字段是链下交易单号和子操作单号
const FUNDS_TOPICS = new Set([
  '0x3b82ed17e636ef640e09686b7ce8c33e66435a7881426bf859c95b838108ac42',
  '0x9f767eb2dcbb0e39d85424879fb9d0820808be50b2b1035f150d672fbfaa1be0',
]);
const digest = (tag, value) => createHash('sha256').update(tag + ':' + String(value).toLowerCase()).digest('hex');

export function anonymize(fixture, keep) {
  const kept = new Set([...keep].map(a => a.toLowerCase()));
  for (const log of [...(fixture.outgoing ?? []), ...(fixture.incoming ?? []), ...(fixture.accounts ?? []), ...(fixture.intents ?? [])]) {
    kept.add(log.address.toLowerCase());
  }
  for (const receipt of fixture.receipts ?? []) for (const log of receipt.logs ?? []) kept.add(log.address.toLowerCase());
  const address = a => kept.has(a.toLowerCase()) ? a.toLowerCase() : '0x' + digest('address', a).slice(0, 40);
  const hash = h => '0x' + digest('hash', h);
  // 32 字节字段：前 24 位为 0 且数值 ≥ 2^144 的视为地址（金额不可能这么大）
  const word = w => /^0{24}[0-9a-f]{40}$/i.test(w) && !/^0000/.test(w.slice(24)) ? '0'.repeat(24) + address('0x' + w.slice(24)).slice(2) : w;
  const data = (d, uuidWords = 0) => '0x' + (d.slice(2).match(/.{64}/g) ?? []).map((w, i) =>
    i < uuidWords ? digest('uuid', w).slice(0, 32) + '0'.repeat(32) : word(w)).join('');
  const scrub = (log, uuidWords) => ({
    ...log,
    topics: log.topics.map((topic, i) => i === 0 ? topic : '0x' + word(topic.slice(2))),
    data: data(log.data, uuidWords),
    transactionHash: hash(log.transactionHash), blockHash: hash(log.blockHash),
  });
  // 委托单 id（topic[1]）也换掉，避免据此回查
  const intent = log => { const out = scrub(log); out.topics[1] = hash(log.topics[1]); return out; };
  return {
    ...fixture, anonymized: true,
    outgoing: fixture.outgoing.map(log => scrub(log, 2)),
    incoming: fixture.incoming.map(log => scrub(log, 2)),
    accounts: fixture.accounts.map(log => scrub(log)),
    intents: fixture.intents.map(intent),
    receipts: fixture.receipts.map(r => ({
      ...r, from: address(r.from), to: r.to && address(r.to), logsBloom: '0x' + '0'.repeat(512),
      transactionHash: hash(r.transactionHash), blockHash: hash(r.blockHash),
      logs: r.logs.map(log => scrub(log, FUNDS_TOPICS.has(log.topics[0]) ? 2 : 0)),
    })),
  };
}

// 保留名单：邮局源码与注册表里出现的合约、代币地址，加上 Wirex 记账 oracle（运营账户）
export function projectKeep() {
  const sources = ['../src/venue/post/filters.js', '../src/venue/post/config.js', '../src/venue/post/rules.js', '../src/city/registry.js']
    .map(p => { try { return readFileSync(new URL(p, import.meta.url), 'utf8'); } catch { return ''; } }).join('\n');
  // 源码里的地址有带 0x 和不带 0x 两种写法
  const keep = new Set((sources.match(/(?<![0-9a-fA-Fx])(?:0x)?[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) ?? []).map(a => '0x' + a.replace(/^0x/, '').toLowerCase()));
  keep.add('0x467f3acd346a3aa56f612820367023b94dc73d3f');
  return keep;
}

// 直接运行时：对现有邮局样本原地脱敏（已脱敏的跳过）
if (import.meta.url === `file://${process.argv[1]}`) {
  const file = new URL('../tests/fixtures/city/post.json', import.meta.url);
  const fixture = JSON.parse(readFileSync(file, 'utf8'));
  if (fixture.anonymized) console.log('邮局样本已脱敏，跳过');
  else {
    const keep = projectKeep();
    writeFileSync(file, JSON.stringify(anonymize(fixture, keep), null, 2) + '\n');
    console.log('邮局样本已脱敏');
  }
}
