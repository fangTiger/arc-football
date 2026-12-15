import { bus } from '../../bus.js';
import { loadVenueSnapshot } from '../../chain/recent-snapshot.js';
import { parseGold } from '../../venue/gold/rules.js';
import { parsePost } from '../../venue/post/rules.js';
import { getSeasonState } from '../state.js';
import { localDay, seasonPhase, seasonWindow } from '../calendar.js';
import { readClockHeader } from './clock-data.js';
import { readBoxingDay } from './days-boxing.js';
import { createChristmasGifts } from './days-gifts.js';
import { createDaysRecap, createTwelfthFarewell } from './days-recap.js';
import { daysMoment, createEveObservations, transferRef } from './days-rules.js';
import { createDaysScenery } from './days-scenery.js';
import { createSleighTracker, dayCopy } from './tracker.js';
import { twelveEvent } from './twelve-data.js';
import { createTwelveModels } from './twelve-models.js';
import './days.css';

const page = new WeakMap();
const snapshotScopes = ['lighthouse', 'bridge', 'fx', 'post', 'gold', 'mint', 'dock', 'vending', 'launchpad'];
const minDay = { lighthouse: 1, bridge: 2, fx: 3, post: 4, gold: 5, mint: 6, dock: 7, vending: 8, launchpad: 10 };
const snapshotKinds = { gold: 'gold', post: 'post', dock: 'dock' };

function savedGifts(key) {
  try {
    const rows = JSON.parse(sessionStorage.getItem(key));
    return Array.isArray(rows) ? rows.slice(0, 120).flatMap(row => {
      if (!/^0x[\da-f]{64}$/i.test(row.hash) || !/^\d{1,78}$/.test(row.payload?.amountRaw) ||
          !/^0x[\da-f]{40}$/i.test(row.payload?.from) || !/^0x[\da-f]{40}$/i.test(row.payload?.to)) return [];
      return [{ ...row, payload: { ...row.payload, amountRaw: BigInt(row.payload.amountRaw) } }];
    }) : [];
  } catch { return []; }
}

export function mountXmasDays({ scene, world, hud, net, tree, winter, feed, storage,
  preview, allowed, nextSpectacle }) {
  let local = page.get(scene);
  if (!local) page.set(scene, local = { eve: createEveObservations(), classified: new Map(), recap: createDaysRecap(storage) });
  const { eve, classified, recap } = local;
  const tracker = createSleighTracker(hud);
  const gifts = createChristmasGifts({ scene, hud, target: tree.target });
  const hooks = world.seasonDays = { pick: gifts.pick };
  const scenery = createDaysScenery(scene, world, hud, tree);
  const twelve = createTwelveModels(scene, world, tree);
  const farewell = createTwelfthFarewell({ tree, hud, recap, preview });
  const controller = new AbortController(), seen = new Set(), addresses = new Map();
  const { signal } = controller;
  const stadium = world.places.stadium;
  let head, dayKey, boxing, boxingPending, nextRead = 0, nextPaint = 0, nextSave = 0;
  const ledRows = [];
  let led, ledCount, transfers = 0, greeted = 0, greetUntil = 0, sessionKey, restoredSession, persisted = '';
  let currentDate = getSeasonState().date, moment = daysMoment(currentDate);
  const recordSeason = () => seasonPhase(currentDate) !== 'off' && !document.documentElement.hasAttribute('data-promo-capture');
  const tr = () => performance.now();

  function process(event, timestamp, now) {
    if (!moment.twelve || !Number.isFinite(timestamp) || timestamp > +currentDate ||
        localDay(new Date(timestamp)) !== dayKey) return;
    const id = transferRef(event) ?? event.id;
    const key = id && event.kind + ':' + id;
    if (key && seen.has(key)) return;
    if (key) {
      seen.add(key);
      if (seen.size > 30_000) seen.delete(seen.values().next().value);
    }
    for (let day = 1; day <= moment.twelve; day++) {
      const lane = twelveEvent(day, event);
      if (lane == null || day === 1 && event.animate !== false) continue;
      twelve.trigger(day, lane, now, event.payload?.amount);
      if (day === 3 || day === 4 || day === 11 || day === 12) bus.emit('season:twelve-note', day);
    }
    if (event.kind === 'usdc.transfer' && timestamp >= +currentDate - 60_000) {
      for (const address of [event.payload.from, event.payload.to]) if (/^0x[\da-f]{40}$/i.test(address ?? '')) addresses.set(address, timestamp);
    }
  }

  function ingest({ raw = [], compound = [], ranges }) {
    const now = tr();
    readDate();
    const record = recordSeason();
    if (moment.eve || moment.christmas) {
      eve.live(raw.map(event => event.blockTime == null && preview() == null ? { ...event, at: +currentDate } : event), currentDate);
    }
    for (const event of raw) {
      if (event.kind === 'usdc.transfer') {
        if (record) recap.observe(transferRef(event), event, net.key, ranges?.primary);
        if (!event.backfilled && event.animate !== false) {
          transfers++;
          if (Number.isFinite(event.payload?.amount)) {
            ledRows.unshift(dayCopy(`一笔 ${event.payload.amount.toLocaleString('zh')} USDC 转账`,
              `A ${event.payload.amount.toLocaleString('en')} USDC transfer`));
            if (ledRows.length > 5) ledRows.pop();
          }
        }
      }
      process(event, event.blockTime ?? (preview() == null ? +currentDate : undefined), now);
    }
    for (const event of compound) process(event, event.blockTime ?? (preview() == null ? +currentDate : undefined), now);
    if (record) recap.advance(net.key, ranges?.primary);
  }

  const off = [
    bus.on('city:events', ingest),
    bus.on('season:startup-raw', ({ events }) => ingest(events)),
    bus.on('season:qualified', event => {
      if (!moment.tracking && !moment.christmas) return;
      const key = transferRef(event);
      if (key) classified.set(key, event.ribbon ?? event.kind);
      if (classified.size > 30_000) classified.delete(classified.keys().next().value);
    }),
    bus.on('season:tree', event => {
      if (!moment.twelve || !event.point || !dated(event.blockTime)) return;
      twelve.trigger(1, 0, tr(), event.amount, event.point);
    }),
    bus.on('season:sleigh', ({ type, amount }) => { if (type === 'launch' && recordSeason()) recap.sleigh(amount); }),
    bus.on('season:sample', ({ id, sample, matched }) => {
      if (!moment.twelve || !sample.sampled || !matched?.length) return;
      if (id === 'gold' && moment.twelve >= 5) {
        for (const log of matched) {
          const trade = parseGold(log, { now: sample.at });
          if (trade?.kind === 'price') process({ ...trade, kind: 'gold' }, trade.at, tr());
        }
      }
      if (id === 'post' && moment.twelve >= 4) {
        for (const log of matched) {
          const mail = parsePost(log, sample.at);
          if (mail && mail.kind !== 'account') process({ ...mail, kind: 'post', payload: { currency: mail.currency } }, mail.at, tr());
        }
      }
    }),
    bus.on('goal', () => { if (moment.boxing) showLed(dayCopy('节礼日赛', 'Boxing Day Fixture')); }),
  ];
  function dated(at) {
    return Number.isFinite(at) ? localDay(new Date(at)) === dayKey && at <= +currentDate : preview() == null;
  }
  function showLed(text, rows = ledRows) {
    if (text === led && ledCount === transfers && rows === ledRows) return;
    led = text;
    ledCount = transfers;
    stadium.festiveLed(text, rows);
  }

  function readSnapshots(now) {
    if (net.key !== 'mainnet' || now < nextRead || !moment.tracking && !moment.christmas && !moment.twelve) return;
    nextRead = now + 20_000;
    for (const scope of snapshotScopes) {
      if (scope === 'lighthouse' ? !moment.eve && !moment.christmas : moment.twelve < minDay[scope]) continue;
      void loadVenueSnapshot(net.key, scope, { waitForPrefetch: true, allowSingle: false, signal }).then(snapshot => {
        if (!snapshot || signal.aborted) return;
        if (scope === 'lighthouse') eve.snapshot(snapshot.events, currentDate);
        for (const event of snapshot.events) {
          if (scope === 'post' && event.kind === 'account' || scope === 'gold' && event.kind !== 'price') continue;
          const kind = snapshotKinds[scope] ?? event.kind;
          process(kind === event.kind ? event : { ...event, kind, payload: { currency: event.currency } },
            event.blockTime ?? event.at, tr());
        }
      }).catch(() => {});
    }
  }

  function storeGifts(rows) {
    const current = [...rows].filter(event => event.kind === 'whale' || classified.has(event.id))
      .sort((a, b) => b.payload.amount - a.payload.amount).slice(0, 120);
    const ids = current.map(row => row.id).join(',');
    if (!ids || ids === persisted) return;
    persisted = ids;
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(current, (_, item) => typeof item === 'bigint' ? item.toString() : item));
    } catch { /* 同页观测仍可展示。 */ }
  }

  function readDate() {
    currentDate = getSeasonState().date;
    moment = daysMoment(currentDate);
    const key = localDay(currentDate);
    if (key !== dayKey) {
      dayKey = key;
      seen.clear();
      addresses.clear();
      nextPaint = nextRead = 0;
      boxing = undefined;
      boxingPending = false;
      if (recordSeason()) recap.visit(currentDate);
      sessionKey = 'arc-xmas-eve:' + net.key + ':' + seasonWindow(currentDate).year;
      if (moment.christmas && restoredSession !== sessionKey) {
        restoredSession = sessionKey;
        const present = savedGifts(sessionKey);
        for (const row of present) classified.set(row.id, row.kind);
        eve.live(present, currentDate);
      }
      if (!moment.christmas && !moment.eve) { try { sessionStorage.removeItem(sessionKey); } catch {} }
    }
  }

  function update(now, wall) {
    readDate();
    winter.daylight = moment.newYear && currentDate.getHours() < 10;
    winter.fresh = moment.morning;
    if (!document.body.classList.contains('xmas-staging')) farewell.update(moment, currentDate, now, allowed());
    for (const [address, at] of addresses) if (at < +currentDate - 60_000) addresses.delete(address);
    twelve.update(moment.twelve, now, addresses.size);
    const state = feed();
    if (state?.head > 0 && state.head !== head) {
      const previous = head;
      head = state.head;
      if (preview() == null || Math.abs(+currentDate - wall) < 60_000) {
        process({ kind: 'block', id: 'block:' + head, payload: { height: head } }, +currentDate, now);
        const crossed = head - head % 12;
        if (moment.twelve === 12 && crossed > previous && crossed !== head) {
          twelve.trigger(12, -1, now);
          bus.emit('season:twelve-note', 12);
        }
      }
    }
    if (moment.boxing && !boxingPending && head > 0 && state?.rpcOk !== false) {
      boxingPending = true;
      const requestDay = dayKey;
      void readBoxingDay(currentDate, net.key, head, height => readClockHeader(net, signal, height), { signal }).then(value => {
        if (!signal.aborted && dayKey === requestDay) boxing = value ?? null;
      });
    }

    if (now < nextPaint) return;
    nextPaint = now + 400;
    readSnapshots(now);
    if (now >= nextSave) { nextSave = now + 5000; recap.save(); }
    const data = eve.read(currentDate);
    tracker.update(moment, data, nextSpectacle?.());
    gifts.update(moment, data.records, classified);
    if (moment.eve) storeGifts(eve.read(currentDate).records);
    const flights = moment.morning ? [...eve.read(currentDate).records].filter(row => row.payload.amount >= 100_000).length : 0;
    scenery.update(moment, boxing, flights);
    if (greeted + 5 <= transfers) { greeted = transfers - transfers % 5; greetUntil = now + 4500; }
    const festive = moment.boxing ? dayCopy('节礼日赛', 'Boxing Day Fixture')
      : now < greetUntil ? dayCopy('体育场祝您节日快乐', 'Season’s Greetings from the Stadium') : undefined;
    showLed(festive);
    if (window.__cityE2E) window.__debug.xmasDays = () => ({ moment, blocks: boxing, transfers: data.count, through: moment.twelve });
  }

  const flush = () => recap.save();
  addEventListener('pagehide', flush);
  return {
    update,
    dispose() {
      controller.abort();
      flush();
      removeEventListener('pagehide', flush);
      for (const stop of off) stop();
      tracker.dispose();
      gifts.dispose();
      scenery.dispose();
      if (world.seasonDays === hooks) delete world.seasonDays;
      twelve.dispose();
      farewell.dispose();
      showLed(undefined, []);
      if (window.__cityE2E) delete window.__debug.xmasDays;
    },
  };
}
