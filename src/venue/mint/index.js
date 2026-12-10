import { ROLES } from '../../city/registry.js';
import { createMintBackfill, MINT_SHIFT_MS } from './config.js';
import { mintHud } from './hud.js';
import { reasonForAction, reasonKey } from './reasons.js';
import { createMintRules } from './rules.js';
import { createInterior as buildScene } from './scene.js';
import './mint.css';

const readBackfill = createMintBackfill();

export function configureMint(net) {
  const roles = ROLES[net.key] ?? {};
  const merges = new Map();
  const runtime = {
    mergeActions(tail, action, group) {
      merges.set(reasonKey(tail), group);
      merges.set(reasonKey(action), group);
      while (merges.size > 500) merges.delete(merges.keys().next().value);
    },
  };

  return {
    createInterior: context => {
      runtime.report = undefined;
      return buildScene({ ...context, runtime });
    },
    desktopSnapshot(events, { coverage, defer }) {
      if (events.length) defer('reason', signal => readBackfill({ net, fromBlock: coverage.fromBlock,
        head: coverage.toBlock, now: coverage.toMs, signal }).then(result => result.events));
      return events;
    },
    rules: createMintRules({ net, roles }),
    period: { lengthMs: MINT_SHIFT_MS },
    backfill: (_, _retained, options) => readBackfill({ net, ...options }),
    hud: data => mintHud(data, { ...runtime, roles, reasonFor: action => reasonForAction(action, data.state), merged: action => merges.get(reasonKey(action))?.actions }),
    animationStats: () => runtime.animation?.(),
    interiorStats: () => runtime.interiorStats?.(),
  };
}
