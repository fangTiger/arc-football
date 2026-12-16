import { bus } from '../../bus.js';
import { recentCityObservations } from '../../chain/recent-city-activity.js';
import { loadVenueSnapshot } from '../../chain/recent-snapshot.js';
import { createWeatherReplay } from '../../world/city-weather-state.js';
import { createTreeLedger } from './ledger.js';
import { createSnowCover } from './snow.js';
import { createSnowflakes } from './snowflakes.js';
import { createLedgerTree } from './tree.js';
import { soundControls } from '../../ui/sound.js';
import { getSeasonState } from '../state.js';
import { startCarol } from './audio/index.js';
import { mountXmasStreetEffects } from './street-effects.js';
import { mountXmasMarketParkSky } from './market-park-sky.js';
import { mountXmasDays } from './days.js';
import { recordGalleryHeat } from './venues/venue-readings.js';
import { mountHouseEntry } from './house/entry.js';
import { mountExterior } from './house/exterior.js';
import { readHouse } from './house/save.js';
import { showHouseLoading } from './house/loading.js';
import './xmas.css';

// 城市情绪天气 → 颂歌速度（霜/小雪/中雪/暴风雪）。
const CAROL_WEATHER = { clear: 'frost', fog: 'frost', wet: 'light', rain: 'medium', storm: 'blizzard' };

// 关闭后重新开启，同一页面已观测的转账和计数继续保留。
const ledgers = new WeakMap();

export function mountXmas({ scene, camera, world, hud, net, date, recording, feed, getWeather }, mountClock, clockOptions) {
  let ledger = ledgers.get(scene);
  if (!ledger) ledgers.set(scene, ledger = createTreeLedger());
  const entry = mountHouseEntry(clockOptions.house);
  const tree = createLedgerTree({ enter: () => entry.enter(), scene, hud, net, openSite: world.seasonSite, ledger,
    onLight: event => bus.emit('season:tree', event) });
  tree.date(date);
  const offHeat = recordGalleryHeat(net.key, clockOptions.readouts?.());
  const exterior = mountExterior({ scene, camera, world, hud, tree, places: clockOptions.house.places,
    enter: entry.enter, read: () => readHouse(clockOptions.storage, getSeasonState().date) });
  let marquee, marqueeDate = date, removed = false;
  const loadMarquee = () => {
    if (removed) return;
    void import('../../venue/cinema/holiday-marquee.js').then(({ mountHolidayMarquee }) => {
      if (!removed) marquee = mountHolidayMarquee({ group: world.places.cinema.group,
        scene, camera, engine: clockOptions.house.engine, date: marqueeDate });
    }).catch(error => { if (!removed) console.warn('节日门头加载失败：', error); });
  };
  if (globalThis.requestIdleCallback) requestIdleCallback(loadMarquee);
  else setTimeout(loadMarquee, 90);
  const carol = startCarol({ audio: soundControls, initialState: getSeasonState() });
  const streets = mountXmasStreetEffects({ scene, camera, world, hud, net, date });
  const marketParkSky = mountXmasMarketParkSky({ scene, camera, world, hud, net, date, tree, feed, carol, ...clockOptions });
  let carolWeather;
  const winter = {
    flakes: createSnowflakes(scene),
    cover: createSnowCover(),
  };
  let weather, snapshotAt = 0, nextRead = 0, historyStart, idleSeed;
  const clock = mountClock({ scene, camera, world, hud, net, tree, feed, flakes: winter.flakes, ...clockOptions });
  const days = mountXmasDays({ scene, camera, world, hud, net, tree, winter, feed, ...clockOptions });
  function seedHistory() {
    const playback = recording.playback();
    const { from } = playback.bounds();
    if (historyStart != null && from >= historyStart - 1000 || idleSeed != null) return;
    const run = () => {
      idleSeed = undefined;
      if (snapshotSignal.signal.aborted) return;
      historyStart = from;
      winter.cover.seed(createWeatherReplay(playback).timeline);
    };
    idleSeed = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 100);
  }
  const snapshotSignal = new AbortController();
  function readSnapshot(wall) {
    if (wall < nextRead || net.key !== 'mainnet') return;
    nextRead = wall + 20_000;
    // 共享合并快照可能晚于首帧，后续继续读缓存，无需另开轮询。
    void loadVenueSnapshot(net.key, 'lighthouse', {
      waitForPrefetch: true, allowSingle: false, signal: snapshotSignal.signal,
    }).then(snapshot => { if (snapshot && !snapshotSignal.signal.aborted) tree.snapshot(snapshot.events); });
  }
  return {
    houseLoading: showHouseLoading,
    radio: carol.radio,
    warm: streets.warm,
    target: tree.target,
    date(next) { marqueeDate = next; marquee?.date(next); tree.date(next); },
    events: tree.events,
    sample: tree.sample,
    update(now, wall) {
      entry.update(now);
      exterior.update(now);
      marquee?.update(now);
      const latest = getWeather();
      if (latest !== weather) {
        weather = latest;
        weather?.winter(winter);
      }
      const tempo = CAROL_WEATHER[weather?.current?.()];
      if (tempo && tempo !== carolWeather) carol.setWeather(carolWeather = tempo);
      if (wall >= snapshotAt) {
        snapshotAt = wall + 5000;
        tree.snapshot(recentCityObservations());
        const transfers = recording.entries({ from: wall - 3_600_000, to: wall })
          .filter(({ entry }) => entry.kind === 'usdc.transfer')
          .map(({ at, entry }) => ({ ...entry, at, id: entry.ref }));
        tree.snapshot(transfers);
        readSnapshot(wall);
        seedHistory();
      }
      clock.update(now, wall);
      days.update(now, wall);
      tree.update(now, wall);
      streets.update(now);
      marketParkSky.update(now, wall);
    },
    dispose() {
      removed = true;
      entry.dispose();
      exterior.dispose();
      marquee?.dispose();
      offHeat();
      days.dispose();
      clock.dispose();
      carol.dispose({ preservePosition: getSeasonState().enabled });
      snapshotSignal.abort();
      if (idleSeed != null) {
        if (window.cancelIdleCallback) window.cancelIdleCallback(idleSeed);
        else clearTimeout(idleSeed);
      }
      weather?.winter(undefined);
      winter.flakes.dispose();
      tree.dispose();
      streets.dispose();
      marketParkSky.dispose();
    },
  };
}
