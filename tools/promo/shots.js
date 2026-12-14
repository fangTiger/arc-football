import { RING } from '../../src/world/world.js';

const pin = venue => '.city-pin[data-place=' + venue + ']';
export const venues = ['stadium', 'mint', 'vending', 'bridge', 'agents'];
export const lookupContract = '0x934412cf3a409f009e8c4cc546a4bc03c300e51f';
const roam = [{ click: '.city-roam-entry' }, { waitFor: 'visible', selector: '.roam-hud', timeout: 18, required: true }];
const enter = barSeconds => [{ at: barSeconds, click: '.city-panel .city-primary' }];
const interior = venue => [
  { waitFor: 'scene', venue, timeout: 20 },
  { waitFor: 'event', venue, timeout: 60 },
];

const panel = '.city-panel .city-primary';
const screen = '.cinema-player video, .cinema-screen video';
const clockPanel = '.city-panel .city-cinema-episode';
const findPlacement = (venue, timeout = 12) => ({ waitFor: 'scene', venue, timeout, required: true });
const roll = at => [
  { at, key: 'r' },
  { at: at + .28, driveSample: true, expectRoll: true, recordAs: 'roll' },
  { at: at + .71, driveSample: true, expectRoll: true },
];

function cinema(slug, after = false) {
  return {
    params: { place: 'cinema', ep: slug },
    setup: [findPlacement('cinema'),
      ...(after ? [{ click: '#cinema-tab-after-class' }] : []),
      { click: `.cinema-card[data-episode="${slug}"] .cinema-select`, timeout: 8, required: true }],
    actions: [
      { at: .6, media: screen, timeout: 4 },
      { at: 2.6, waitFor: 'playing', timeout: 3.7 },
      { at: 6.7, waitFor: 'playing', timeout: .7 },
    ],
  };
}

export const shots = {
  'C0:goal': {
    seconds: 60,
    setup: [{ click: '.city-watch', timeout: 7 }, findPlacement('stadium', 22),
      { waitFor: 'pitch-ready', timeout: 26, optional: true }],
    actions: [{ at: .2, waitFor: 'goal', timeout: 59 }],
    altSetup: [{ click: '.city-watch', timeout: 7 }, findPlacement('stadium', 22),
      { waitFor: 'pitch-ready', timeout: 28, transfers: 36, optional: true }],
    // 启用第一个射门已由真实转账判定的拍摄触发点，瞄准球入网和紧随其后的闪光。
    altTrigger: { waitFor: 'scoring-shot', timeout: 48, optional: true },
    // 若等待窗口无进球，备拍仍可保留真实扑救画面和对应转账。
    altActions: [{ at: .15, waitFor: 'shot-result', timeout: 58.5 }, { at: .2, waitFor: 'goal', timeout: 59 }],
  },
  'C0:mint': {
    params: { place: 'mint' },
    seconds: 60,
    setup: [findPlacement('mint')],
    actions: [{ at: .15, waitFor: 'mint-press', timeout: 59 }],
  },
  S1: {
    boot: true,
    actions: [{ at: 4.5, waitFor: 'visible', selector: '.city-brand', timeout: 4 }],
  },
  S2: {
    actions: [
      { at: .4, drag: { selector: 'canvas#gl', from: [.49, .49], to: [.61, .49], seconds: 4, button: 'right' } },
      { at: 4, waitFor: 'broadcast', timeout: 2.2 },
      { at: 8, hover: '.city-weather-chip' },
      { at: 8.2, inspect: '天气说明', selector: '.city-weather-help:visible', timeout: 2, recordAs: 'weather' },
    ],
  },
  S3: {
    actions: [
      { at: .2, click: pin('clock') },
      { at: 2.75, hover: '.city-panel .story-art' },
      { at: 3.4, click: '.city-panel .story-art' },
      { at: 3.7, waitFor: 'visible', selector: '.story-lightbox[open]', timeout: 1.5 },
      { at: 7.4, key: 'Escape' },
      { at: 8.05, hover: clockPanel, timeout: 2 },
      { at: 8.5, inspect: '钟楼放映胶囊', selector: clockPanel, recordAs: 'clock-story' },
    ],
  },
  S4: {
    debugPose: true,
    setup: [...roam, { ringStart: { point: [0, RING.rz], heading: Math.PI / 2 } }, { camera: 'low' }],
    actions: [
      { at: .2, key: 'w', hold: 13.1 },
      { at: 2, key: 'Shift', hold: 8.6 },
      { at: 2.6, waitFor: 'visible', selector: '.roam-hud[data-boost]', timeout: 2.5 },
      { at: 6, camera: 'side' },
      ...[1, 3, 5, 7, 9, 11].map(at => ({ at, driveSample: true })),
      { at: 11.4, camera: 'low' },
      { at: 14, key: 'n' },
      { at: 14.1, waitFor: 'text', selector: '.roam-mode', pattern: 'In transit|穿梭', timeout: 2.5 },
    ],
    alternateActions: [{ at: 7.2, key: 'd', hold: .38 }, { at: 8.1, driveSample: true }],
  },
  S5: {
    debugPose: true,
    setup: [...roam, { pose: { venue: 'bridge', heading: 2.27 } }, { camera: 'low' }],
    actions: [
      { at: 0, key: 'Space', hold: 10.55 },
      { at: .1, key: 'w', hold: 19.9 },
      { at: 1.85, key: 'Shift', hold: 4.9 },
      { at: 2.55, waitFor: 'visible', selector: '.roam-altitude', timeout: 2.1 },
      { at: 6.75, camera: 'orbit' },
      ...roll(8),
      { at: 9.55, camera: 'side' },
      { at: 11.7, camera: 'orbit' },
      ...roll(12),
      { at: 13.7, camera: 'side' },
      { at: 14.15, key: 'Space', hold: 7.4 },
      { at: 15.55, key: 'a', hold: .78 },
      { at: 17.3, driveSample: true },
      { at: 18.1, camera: 'default' },
      { at: 21.3, driveSample: true },
    ],
    // 港区补拍从灯塔外侧出发，在正常飞行轨迹中擦过塔顶。
    altSetup: [...roam, { pose: { venue: 'lighthouse', altitude: 39, offset: [81, 15], heading: 4.78 } }, { camera: 'low' }],
    altActions: [
      { at: 0, key: 'Space', hold: 5.8 },
      { at: .1, key: 'w', hold: 13.8 },
      { at: 2.5, camera: 'side' },
      { at: 4.3, driveSample: true },
      { at: 6.1, camera: 'orbit' },
      ...roll(8),
      ...roll(12),
      { at: 13.8, camera: 'default' },
    ],
  },
  ...Object.fromEntries(venues.map(venue => ['S6:' + venue, {
    focus: venue,
    setup: [{ waitFor: 'visible', selector: panel, timeout: 12, required: true }],
    entry: enter,
    interior: interior(venue),
    actions: [{ at: .35, pickEvent: venue, timeout: 3.4 }],
  }])),
  'S7:cinema': cinema('ep02-transaction'),
  'S7:after': cinema('after-class-ep02-click', true),
  'S7:arcade': {
    focus: 'arcade',
    setup: [{ waitFor: 'visible', selector: panel, timeout: 12, required: true }],
    gameplay: {
      seconds: 3.2,
      ready: '.orbit-stats:visible',
      actions: [
        { at: .2, click: panel },
        { at: 2.05, waitFor: 'scene', venue: 'arcade', timeout: 1 },
        { at: 2.45, arcade: { id: 'orbit-blades' } },
      ],
    },
    actions: [
      { at: .2, click: '.orbit-world', timeout: .8 },
      { at: .4, key: 'ArrowRight', hold: .9 },
      { at: 1.05, key: 'Space' },
      { at: 1.6, key: 'ArrowUp', hold: .9 },
      { at: 2.7, key: 'ArrowLeft', hold: 1 },
      { at: 3.51, key: 'Space' },
      { at: 4.05, inspect: '真实游玩计分', selector: '.orbit-stats:visible', timeout: .55, recordAs: 'gameplay' },
    ],
  },
  S8: {
    rewind: true,
    setup: [{ waitFor: 'visible', selector: '#city-rewind-entry:enabled', timeout: 12, required: true }],
    actions: [
      { at: .25, click: '#city-rewind-entry' },
      { at: .7, waitFor: 'visible', selector: '.city-rewind-panel', timeout: 1.5 },
      { at: 1.45, drag: { selector: '.city-rewind-scrub', from: [.94, .5], to: [.18, .5], seconds: 2.2 } },
      { at: 4, jumpLargest: true, timeout: 2.5 },
    ],
  },
  'S9:venue': {
    params: { place: 'mint' },
    altParams: { place: 'exchange' },
    setup: [findPlacement('mint'), { waitFor: 'visible', selector: '.venue-feed-row, .venue-feed-list button', timeout: 24, required: true }],
    altSetup: [findPlacement('exchange'), { waitFor: 'visible', selector: '.venue-feed-row, .venue-feed-list button', timeout: 24, required: true }],
    actions: [
      { at: .2, pickEvent: 'mint', timeout: 3 },
      { at: 2.05, lookupLink: '.venue-detail [data-lookup]', timeout: 2, recordAs: 'venue-address' },
      { at: 3.12, waitFor: 'visible', selector: '#lookup .lookup-address', timeout: 3 },
      { at: 4.2, lookupFootprints: true, timeout: 3.5, recordAs: 'footprint' },
    ],
    altActions: [
      { at: .2, pickEvent: 'exchange', timeout: 3 },
      { at: 2.05, lookupLink: '.venue-detail [data-lookup]', timeout: 2, recordAs: 'venue-address' },
      { at: 3.12, waitFor: 'visible', selector: '#lookup .lookup-address', timeout: 3 },
      { at: 4.2, lookupFootprints: true, timeout: 3.5, recordAs: 'footprint' },
    ],
  },
  'S9:search': {
    verifyContract: true,
    setup: [{ queryCSS: 'html[data-promo-capture] body #lookupBtn kbd {display:grid !important}' }],
    actions: [
      { at: .35, hover: '#lookupBtn' },
      { at: .8, inspect: '快捷键键帽', selector: '#lookupBtn kbd:visible', recordAs: 'slash-hint' },
      { at: 2.04, key: '/', recordAs: 'slash' },
      { at: 2.25, waitFor: 'visible', selector: '#lookup .lookup-form input', timeout: 1.2 },
      { at: 2.51, paste: true, pasteTo: '#lookup .lookup-form input', recordAs: 'address-pasted' },
      { at: 2.81, key: 'Enter' },
      { at: 3.6, lookupFootprints: true, timeout: 2, recordAs: 'footprint' },
    ],
    alternate: { Enter: { at: 2.86 } },
  },
  S10: {
    debugPose: true,
    setup: [...roam, { pose: { venue: 'exchange', altitude: 116, heading: -.55 } }, { camera: 'front' }],
    actions: [
      { at: 0, key: 'w', hold: 11.3 },
      { at: .05, key: 'Shift', hold: 3.1 },
      { at: .15, key: 's', hold: 2.55 },
      { at: 2.95, key: 'Space', hold: 6.4 },
      { at: 3.45, camera: 'orbit' },
      ...roll(4),
      { at: 5.5, camera: 'side' },
      { at: 6.7, driveSample: true },
    ],
    alternate: { s: { at: .18, hold: 2.2 } },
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
