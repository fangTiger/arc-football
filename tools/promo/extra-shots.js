const watchAddress = '0x934412cf3a409f009e8c4cc546a4bc03c300e51f';
const canvas = 'canvas#gl';
const cityDetails = '.city-panel h2';
const weather = '.city-weather-chip';
const quietMap = 'body.city-active :is(.city-panel,.city-broadcast,.city-pulse,.city-labels,.city-brand,.city-disclaimer,#tools) { visibility:hidden }';
const quietVenue = 'body[data-audio-place] :is(.venue-hud,.venue-drawer,.venue-exit,#tools) { visibility:hidden !important }';
const quietRoam = '.roam-hud { visibility:hidden } #tools { visibility:hidden }';

export const quickPlaces = Object.freeze([
  'fx', 'exchange', 'lending', 'gold', 'vault', 'launchpad', 'gallery', 'post',
  'apartments', 'keys', 'workshop', 'council', 'clock', 'newsstand', 'dock', 'bazaar',
]);

function slide(at, from, to, seconds, button = 'left') {
  return { at, drag: { selector: canvas, from, to, seconds, button } };
}

const overviewPlaces = Object.fromEntries(quickPlaces.map((place, index) => [
  'Q:' + place,
  {
    focus: place,
    setup: [{ waitFor: 'visible', selector: cityDetails, timeout: 8, required: true }],
    actions: [
      { at: .03, inspect: 'venue-name', selector: cityDetails },
      slide(.2, [.49, .52], [index % 2 ? .515 : .465, .52], 1.55),
    ],
    altActions: [
      { at: .03, inspect: 'venue-name', selector: cityDetails },
      slide(.2, [.49, .52], [index % 2 ? .465 : .515, .542], 1.5),
    ],
  },
]));

export const extraShots = {
  N: {
    setup: [{ waitFor: 'visible', selector: '#city-ambient-toggle', timeout: 8, required: true }],
    actions: [
      { at: .1, hover: '#city-ambient-toggle' },
      { at: 2, key: 'n' },
      { at: 2.05, waitFor: 'visible', selector: '.city-ambient-overlay', timeout: 1.7, recordAs: 'night-mode' },
    ],
  },
  'L:street': {
    focus: 'bazaar',
    setup: [
      { waitFor: 'visible', selector: cityDetails, timeout: 8, required: true },
      { inspect: 'weather', selector: weather },
      { queryCSS: quietMap },
      { wheel: -570, atPoint: [.53, .62] },
    ],
    actions: [slide(.1, [.51, .5], [.57, .465], 3.65)],
    altParams: { place: 'bazaar' },
    altSetup: [
      { waitFor: 'scene', venue: 'bazaar', timeout: 15, required: true },
      { queryCSS: quietVenue },
    ],
    altActions: [{ at: .2, worldProbe: true, recordAs: 'street-life' }],
  },
  'L:harbor': {
    focus: 'dock',
    setup: [
      { waitFor: 'visible', selector: cityDetails, timeout: 8, required: true },
      { inspect: 'weather', selector: weather },
      { queryCSS: quietMap },
    ],
    actions: [slide(.1, [.44, .49], [.53, .53], 3.65)],
    altParams: { place: 'dock' },
    altSetup: [
      { waitFor: 'scene', venue: 'dock', timeout: 15, required: true },
      { queryCSS: quietVenue },
    ],
    altActions: [{ at: .2, worldProbe: true, recordAs: 'harbor-life' }],
  },
  'L:traffic': {
    setup: [
      { inspect: 'weather', selector: weather },
      { click: '.city-roam-entry' },
      { waitFor: 'visible', selector: '.roam-hud', timeout: 18, required: true },
      { camera: 'low' },
      { queryCSS: quietRoam },
    ],
    actions: [
      { at: .12, key: 'w', hold: 3.65 },
      { at: 2.3, driveSample: true },
    ],
    altActions: [
      { at: .12, key: 'w', hold: 3.65 },
      { at: 1, camera: 'side' },
      { at: 2.3, driveSample: true },
    ],
  },
  'S6:football': {
    football: true,
    seconds: 64,
    setup: [{ waitFor: 'visible', selector: '.city-watch', timeout: 12, required: true }],
    altSetup: [
      { click: '.city-watch:visible' },
      { waitFor: 'scene', venue: 'stadium', timeout: 22, required: true },
    ],
    actions: [
      { at: .3, click: '.city-watch:visible' },
      { at: .4, waitFor: 'scene', venue: 'stadium', timeout: 22, required: true },
      { at: .5, waitFor: 'goal', timeout: 60 },
    ],
    altActions: [{ at: .05, waitFor: 'goal', timeout: 60 }],
  },
  ...overviewPlaces,
  'S8:spectacle': {
    rewind: true,
    setup: [
      { waitFor: 'visible', selector: '#city-rewind-entry:enabled', timeout: 12, required: true },
      { key: 't' },
      { waitFor: 'visible', selector: '.city-rewind-panel', timeout: 8, required: true },
    ],
    actions: [
      { at: .2, jumpLargest: true, timeout: 2.5 },
      { at: 3, inspect: 'replay-indicator', selector: '.city-rewind-badge' },
    ],
  },
  'S9:watch': {
    seconds: 16,
    setup: [
      { click: '#lookupBtn' },
      { fill: '#lookup .lookup-form input', value: watchAddress },
      { key: 'Enter' },
      { waitFor: 'visible', selector: '#lookup .lookup-watch-star', timeout: 15, required: true },
    ],
    actions: [
      { at: .35, hover: '#lookup .lookup-watch-star' },
      { at: 2, click: '#lookup .lookup-watch-star[aria-pressed="false"]' },
      { at: 2.25, waitFor: 'visible', selector: '#lookup .lookup-watch-address', timeout: 2.5, recordAs: 'watchlist' },
      { at: 2.45, inspect: 'star-selected', selector: '#lookup .lookup-watch-star[aria-pressed="true"]' },
      { at: 5.1, click: '#lookup .lookup-close' },
      { at: 5.3, waitFor: 'visible', selector: '.watch-live', timeout: 9.5, recordAs: 'watch-alert' },
      { at: 5.3, inspect: 'watch-alert-text', selector: '.watch-live p', timeout: .5, optional: true },
    ],
  },
  'T:tour': {
    setup: [{ waitFor: 'visible', selector: '.city-tour', timeout: 8, required: true }],
    actions: [
      { at: .06, click: '.city-tour' },
      { at: .35, inspect: 'tour-running', selector: '.city-tour' },
    ],
  },
  'T:tv': {
    params: { tv: '' },
    setup: [{ waitFor: 'visible', selector: 'body.tv canvas#gl', timeout: 8, required: true }],
    actions: [{ at: .1, inspect: 'tv-active', selector: 'body.tv' }],
  },
};
