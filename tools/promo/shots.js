const pin = venue => '.city-pin[data-place=' + venue + ']';
export const venues = ['stadium', 'mint', 'vending', 'bridge', 'agents'];
export const lookupContract = '0x934412cf3a409f009e8c4cc546a4bc03c300e51f';
const roam = [{ click: '.city-roam-entry' }, { waitFor: 'visible', selector: '.roam-hud', timeout: 18, required: true }];
const enter = (venue, barSeconds) => [
  { at: .05, click: pin(venue) },
  { at: barSeconds, click: '.city-panel .city-primary' },
];
const interior = venue => [
  { waitFor: 'scene', venue, timeout: 20 },
  { waitFor: 'event', venue, timeout: 60 },
];

export const shots = {
  S1: {
    boot: true,
    actions: [{ at: 4.5, waitFor: 'visible', selector: '.city-brand', timeout: 4 }],
  },
  S2: {
    actions: [
      { at: 0.4, drag: { selector: 'canvas#gl', from: [.49, .49], to: [.58, .49], seconds: 3 } },
      { at: 4, waitFor: 'broadcast', timeout: 1.6 },
      { at: 6, hover: pin('stadium') },
      { at: 6.6, waitFor: 'visible', selector: '.city-hover', timeout: 2 },
    ],
  },
  S3: {
    actions: [
      { at: 0.25, click: pin('stadium') },
      { at: 2.35, click: '.city-panel .story-art' },
      { at: 2.6, waitFor: 'visible', selector: '.story-lightbox[open]', timeout: 1.2 },
      { at: 5.35, key: 'Escape' },
      { at: 5.65, click: '.city-panel .city-cinema-episode:has-text("E2")' },
      { at: 6.25, media: '.cinema-player video, .cinema-screen video' },
      { at: 7.7, waitFor: 'playing', timeout: 2.1 },
      { at: 11.55, key: 'Escape' },
      { at: 11.7, waitFor: 'hidden', selector: '.cinema-player[open]', timeout: 1 },
    ],
  },
  S4: {
    setup: roam,
    actions: [
      { at: 0.2, key: 'w', hold: 11.3 },
      { at: 2.9, key: 'Shift', hold: 4.6 },
      { at: 4.4, waitFor: 'visible', selector: '.roam-hud[data-boost]', timeout: 2.5 },
      { at: 7.5, key: 'd', hold: 2.5 },
      { at: 12, key: 'n' },
      { at: 12.1, waitFor: 'text', selector: '.roam-mode', pattern: 'In transit|穿梭', timeout: 2.5 },
    ],
    alternate: { d: { at: 7.15, hold: 2.8 }, Shift: { at: 2.6, hold: 4.0 } },
  },
  S5: {
    setup: [...roam, { key: 'w', hold: 1.5 }],
    actions: [
      { at: 0, key: 'Space', hold: 6.2 },
      { at: 0.1, key: 'w', hold: 10.5 },
      { at: 2.6, waitFor: 'visible', selector: '.roam-altitude', timeout: 2.2 },
      { at: 4.5, key: 'a', hold: 1.8 },
      { at: 7.6, key: 'Shift', hold: 2.5 },
    ],
    alternate: { a: { at: 4.25, hold: 1.05 }, Shift: { at: 7.1, hold: 2.8 } },
  },
  ...Object.fromEntries(venues.map(venue => ['S6:' + venue, {
    entry: barSeconds => enter(venue, barSeconds),
    interior: interior(venue),
    actions: [
      { at: .35, pickEvent: venue, timeout: 4 },
    ],
  }])),
  S7: {
    setup: [{ waitFor: 'visible', selector: '#city-rewind-entry:enabled', timeout: 7 }],
    actions: [
      { at: .2, key: 't' },
      { at: .6, waitFor: 'visible', selector: '.city-rewind-panel', timeout: 3 },
      { at: 2.1, drag: { selector: '.city-rewind-scrub', from: [.94, .5], to: [.06, .5], seconds: 2.6 } },
      { at: 5.35, jumpLargest: true, timeout: 2.5 },
    ],
  },
  S8: {
    // 试录已核验：0x934412cf3a409f009e8c4cc546a4bc03c300e51f。
    // 2026-12-14 18:08（北京时间）近一小时 3060 笔，部署字节码 22816 字节，足迹为市集与体育场。
    // 后续拍摄仍按最新一小时数据排名，并在录制前重新验证足迹。
    verifyContract: true,
    actions: [
      { at: 2.1, click: '#lookupBtn' },
      { at: 2.45, fill: '#lookup .lookup-form input' },
      { at: 2.75, key: 'Enter' },
      { at: 3.05, waitFor: 'visible', selector: '#lookup [data-footprint-place]', timeout: 2, recordAs: 'footprint' },
      { at: 4.85, click: '#lookup [data-footprint-place]', timeout: 1 },
    ],
  },
  S9: {
    setup: [{ click: pin('stadium') }, { waitFor: 'hidden', selector: '.city-flying', timeout: 8 }],
    actions: [{ at: 0, key: 'Escape' }],
  },
};

export function eventSignal(venue) {
  const debug = window.__debug;
  if (venue === 'stadium') return { count: debug?.state?.().seen, source: '比赛已演出交易' };
  if (venue === 'agents') {
    const current = debug?.venue?.(venue);
    const query = current?.liveQuery;
    if (current?.backfill?.status !== 'ready' || current.backfill.retrying ||
        !query?.running || query.error || !Number.isInteger(query.cursor)) return null;
    return { count: current.score.registrations, block: query.cursor, source: '场所实时查询与登记计数' };
  }
  const counts = debug?.city?.()?.counts;
  if (!counts) return null;
  const match = {
    mint: /^(usdc|eurc)\.(mint|burn)$/,
    vending: /^x402$/,
    bridge: /^bridge\.(DepositForBurn|MintAndWithdraw|GatewayBurned|AttestationUsed)$/,
  }[venue];
  return { count: Object.entries(counts).reduce((total, [kind, count]) => total + (match.test(kind) ? count : 0), 0),
    source: '城市总线实时轮询' };
}

export function projectedEventPoint(venue) {
  if (venue === 'stadium') return window.__debug?.promoStadiumPoint?.();
  // 场所相机每帧将事件光圈投影到对应的按钮中心。
  for (const marker of document.querySelectorAll('.venue-transaction-marker:not([hidden])')) {
    const { left, top, width, height } = marker.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    if (width && height && document.elementFromPoint(x, y) === marker) {
      const event = JSON.parse(marker.dataset.promoEvent || 'null');
      if (venue === 'agents' && event?.kind !== 'agentRegistration') continue;
      return { x, y, hash: marker.dataset.promoTx, event };
    }
  }
  return null;
}
