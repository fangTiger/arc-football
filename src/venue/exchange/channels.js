const router = Object.freeze({ type: 'router', basis: Object.freeze({
  zh: '多个发起地址调用。',
  en: 'Called by multiple originating addresses.',
}) });
const aggregator = Object.freeze({ type: 'aggregator', basis: Object.freeze({
  zh: '同一笔交易里有聚合器的兑换完成和佣金记录事件。',
  en: 'The same transaction records both a completed aggregator swap and a commission.',
}) });
const bot = Object.freeze({ type: 'bot', basis: Object.freeze({
  zh: '抽样交易均由同一个地址发起，入口是专用合约。',
  en: 'All sampled transactions originated from the same address and used a dedicated contract.',
}) });
const other = Object.freeze({ type: 'other', basis: Object.freeze({
  zh: '该地址未收录在人工核实的入口地址表中。',
  en: 'This address is outside the manually verified entry address list.',
}) });

const channels = new Map([
  ['0x4fca4a51ab4f23a7447b3284fbd7d73289a89fb1', router],
  ['0x8702463e73f74d0b6765abceb314ef07acb92650', router],
  ['0x09ad820aac5779683b481c4674208a4e1b024afa', aggregator],
  ['0x42170295f1173c9e5874ea9d00c6d137e1a4f53d', aggregator],
  ['0x5064f75c4507ce3cc93fffe5b30c2362d56e163b', bot],
  ['0x031dbf964fc94b639912f334440845687e92cb8d', bot],
  ['0x0a2668e8043c08830f1d200f3e58c0889c8ca959', bot],
  ['0xdd58bbe596b96f9370720318dca71110bea5a05c', bot],
  ['0xc7cfa4615df80908b2319683a50e2edaa26bbf04', bot],
  ['0x495a8ef8a8e6a24df7183e1a164933f8f369ef14', bot],
  ['0xbebe034f6b1322665c46ff99d69a0ce5eb81bec5', bot],
  ['0xf540b0e1c3df9fc47386eb33cf553581b7ac0b36', bot],
  ['0x53dea4f7783c1de84cecc5c989bc37a557154827', bot],
]);

export function channelOf(sender) {
  return (typeof sender === 'string' && channels.get(sender.toLowerCase())) || other;
}
