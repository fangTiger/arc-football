import { node } from './nodes.js';

export function describeScoreboard(title, metrics = [], { coverage, loading, quiet } = {}) {
  return {
    ...node('header', null, [
      { ...node('h2', title), className: 'venue-hud-heading' },
      ...((loading || coverage) ? [{ ...node('p', loading || coverage), className: 'venue-score-scope', live: 'polite' }] : []),
      node('dl', null, metrics.flatMap(({ label, value }) => [node('dt', label), node('dd', value)])),
      { ...node('p', quiet ?? ''), className: 'venue-score-quiet' },
    ]),
    className: 'venue-scoreboard',
  };
}
