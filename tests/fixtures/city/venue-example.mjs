// 仅测试用：记录样本中的 ERC-20 铸造日志。
import { USDC } from '../../../src/config.js';
import { REGISTRY } from '../../../src/city/registry.js';

export function exampleVenueReducer(state = { count: 0 }, { events }) {
  const actions = events
    .filter(event => event.address === USDC && REGISTRY.mainnet.events[event.topics[0]] === 'Mint')
    .map(event => ({
      type: 'record',
      ref: { tx: event.transactionHash, logIndex: Number(event.logIndex) },
      reason: { contract: event.address, topic: event.topics[0] },
    }));
  return { state: { count: state.count + actions.length }, actions };
}
