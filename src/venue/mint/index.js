import { rpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { ROLES } from '../../city/registry.js';
import { createMintBackfill, MINT_SHIFT_MS } from './config.js';
import { mintHud } from './hud.js';
import { classifyReason, createReasonQueue } from './reasons.js';
import { createMintRules } from './rules.js';
import { createInterior as buildScene } from './scene.js';
import './mint.css';

const readBackfill = createMintBackfill();
const keyFor = ({ ref }) => ref.tx + ':' + ref.logIndex;

export function configureMint(net) {
  const roles = ROLES[net.key] ?? {};
  const reasons = createReasonQueue({
    bucket: getNetworkBucket(net.key),
    rpc: tx => rpc(net.rpc, 'eth_getTransactionReceipt', [tx]),
  });
  const merges = new Map();
  const runtime = {
    reasonFor(action) {
      const receipt = reasons.peek(action.ref.tx);
      return receipt ? classifyReason(action.type === 'press' ? 'mint' : 'burn', receipt.logs, roles)
        : { reason: action.supplyReason, evidence: [] };
    },
    request(action, options) {
      if (reasons.peek(action.ref.tx)) return;
      void reasons.request(action.ref.tx, options).then(() => runtime.refresh?.(), () => {});
    },
    mergeActions(tail, action, group) {
      merges.set(keyFor(tail), group);
      merges.set(keyFor(action), group);
      while (merges.size > 500) merges.delete(merges.keys().next().value);
    },
  };

  return {
    createInterior: context => {
      runtime.report = undefined;
      return buildScene({ ...context, runtime });
    },
    rules: createMintRules({ net, roles }),
    period: { lengthMs: MINT_SHIFT_MS },
    backfill: () => readBackfill({ net }),
    hud: data => mintHud(data, { ...runtime, roles, merged: action => merges.get(keyFor(action))?.actions }),
    reasonStats: reasons.stats,
    animationStats: () => runtime.animation?.(),
  };
}
