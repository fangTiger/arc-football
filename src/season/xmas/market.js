import { Group, Vector3 } from 'three';
import { bus } from '../../bus.js';
import { lang, t } from '../../world/i18n-city.js';
import { signLevel } from '../../world/data.js';
import { PARK } from '../../world/world.js';
import { lightPoints } from '../../world/atmos.js';
import { disposeMarket } from '../../venue/market-scene.js';
import { loadRecentSnapshot, loadVenueSnapshot } from '../../chain/recent-snapshot.js';
import { buildMarketCabins, buildMarketGateway, buildMarketPyramid, christmasMarketName, marketSign } from './market-geometry.js';
import { dressSolids, timber } from './dress-geometry.js';
import { createMarketReadings, marketSpillCount, pyramidSpeed } from './market-state.js';

function spillSites(world, place) {
  const [x, z] = place.pos;
  const distance = Math.hypot(x - PARK.cx, z - PARK.cz);
  const nx = (PARK.cz - z) / distance, nz = (x - PARK.cx) / distance;
  const sites = [];
  for (let step = 0; step < 17 && sites.length < 8; step++) {
    const ratio = .21 + step * .035;
    for (const offset of [15, -15, 29, -29]) {
      const px = x + (PARK.cx - x) * ratio + nx * offset;
      const pz = z + (PARK.cz - z) * ratio + nz * offset;
      if (sites.length >= 8 || !world.seasonSite(px, pz, 8.5) ||
          sites.some(site => Math.hypot(site.x - px, site.z - pz) < 12)) continue;
      sites.push(new Vector3(px, .6, pz));
    }
  }
  // 沿途净空不足时让剩余外摆回到市集自有前庭。
  for (const side of [-1, 1]) for (const offset of [18, 33, 47, 56]) {
    if (sites.length < 8) sites.push(place.world(new Vector3(side * offset, .6, 46)));
  }
  return sites;
}

export function createXmasMarket({ scene, world, camera, net }) {
  const place = world.places.bazaar;
  const root = new Group(), courtyard = new Group();
  root.name = 'christmas-market';
  courtyard.position.copy(place.group.position);
  courtyard.rotation.copy(place.group.rotation);
  root.add(courtyard);
  scene.add(root);
  place.setFestive(true);

  const market = createMarketReadings(), updateFan = buildMarketPyramid(courtyard, 0, 0);
  const cabins = buildMarketCabins(courtyard, 16, true);
  const outdoor = buildMarketCabins(root, 8, true);
  const festoons = [];
  for (const z of [-18, 18]) for (const start of [-41, 3]) {
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      festoons.push(start + 39 * u, 9.6 - 7 * u * (1 - u), z, 1.35, .95, .59, .67);
    }
  }
  courtyard.add(lightPoints(festoons, { maxPx: 6, twinkle: .015 }));
  const posts = dressSolids();
  for (const z of [-18, 18]) for (const x of [-41, 0, 42]) {
    posts.piece('box', [x, 5.05, z], [.58, 9.0, .58], timber);
    posts.piece('box', [x, .88, z], [1.05, .65, 1.05], '#a5977f');
  }
  posts.mount(courtyard);
  const spots = spillSites(world, place);
  const controller = new AbortController();
  let nextRead = 0, fetching = false;
  const boards = [buildMarketGateway(courtyard)];
  for (let i = 0; i < 2; i++) {
    const spot = spots[i];
    const board = marketSign(root, spot.x, spot.y + 6.8, spot.z + 2.44 * 1.34, 7.5, 1.45,
      () => i === 0 ? lang() === 'zh' ? '热红酒' : 'Glühwein' : lang() === 'zh' ? '节日挂饰' : 'Ornaments');
    boards.push(board);
  }

  function localize() {
    const pill = document.querySelector('.city-pin[data-place="bazaar"] > span');
    if (pill) pill.textContent = christmasMarketName();
    for (const board of boards) board.face.material.map.userData.localize?.();
  }
  localize();
  const offLang = bus.on('lang', localize);
  let heat = 0, count = 0, speed = 0, angle = 0, stalls = 0, spill = 6, prior = 0, refreshAt = -Infinity;
  let coveredAt = -Infinity;
  const offMarket = bus.on('season:map-sample', ({ id, sample, matched, blockSeconds }) => {
    if (id !== 'bazaar' || !sample.sampled) return;
    heat = signLevel(Math.log2(1 + sample.count));
    coveredAt = Math.max(coveredAt, sample.at);
    market.ingest({ logs: matched, at: sample.at, blockTo: sample.to, blockSeconds });
    refreshAt = -Infinity;
  });
  const readout = marketSign(courtyard, 5.7, 2.7, 15.2, 11.7, 2.9, () => '—');
  function readSnapshot(wall) {
    if (net.key !== 'mainnet' || fetching || wall < nextRead || document.hidden) return;
    const nearby = camera.position.distanceToSquared(place.group.position) < 530 ** 2;
    nextRead = wall + (nearby ? 25_000 : 6000);
    fetching = true;
    void loadVenueSnapshot(net.key, 'bazaar', {
      allowSingle: false, waitForPrefetch: true, signal: controller.signal,
    }).then(async cached => {
      const stale = (cached?.coverage.toMs ?? 0) < wall - 35_000;
      const snapshot = nearby && stale && !controller.signal.aborted
        ? await loadRecentSnapshot(net.key, 'bazaar', {
          afterBlock: cached?.coverage.toBlock, save: true, signal: controller.signal,
        }) ?? cached : cached;
      if (snapshot && !controller.signal.aborted) {
        coveredAt = Math.max(coveredAt, snapshot.coverage.toMs);
        market.snapshot(snapshot.events, Date.now());
        refreshAt = -Infinity;
      }
    }).finally(() => { fetching = false; });
  }

  function refresh(now, date) {
    const reading = market.read(now);
    count = reading.count;
    readout.paint(lang() === 'zh' ? '近一分钟观测成交' : 'Observed swaps · last minute',
      coveredAt < now - 60_000 ? '—' : String(count));
    speed = pyramidSpeed(count);
    stalls = reading.stalls.length;
    spill = marketSpillCount(heat);
    const eve = date.getMonth() === 11 && date.getDate() === 24 && date.getHours() < 18;
    cabins.clear();
    const quarter = reading.stalls;
    quarter.forEach((stall, i) => {
      const column = (i % 4 - 1.5) * 17.5;
      const row = [-25, -12, 12, 25][Math.floor(i / 4)];
      cabins.put(column, .52, row, 3.26, row > 0 ? 0 : Math.PI, i, stall.brightness, eve);
    });
    outdoor.clear();
    for (let i = 0; i < spill; i++) {
      const { x, y, z } = spots[i];
      outdoor.put(x, y, z, 2.44, 0, i, count / Math.max(1, spill), eve);
    }
  }
  return {
    center: place.group.position,
    update(now, wall, date) {
      readSnapshot(wall);
      if (wall >= refreshAt) {
        refreshAt = wall + 1000;
        refresh(wall, date);
      }
      angle = (angle + speed * Math.min(.1, Math.max(0, now - prior) / 1000)) % (2 * Math.PI);
      updateFan(angle);
      prior = now;
    },
    snapshot: () => ({ center: place.group.position.toArray(), stalls, spill, count, speed, angle }),
    dispose() {
      controller.abort();
      offMarket();
      offLang();
      place.setFestive(false);
      const pill = document.querySelector('.city-pin[data-place="bazaar"] > span');
      if (pill) pill.textContent = t('cityPlace_bazaar');
      root.removeFromParent();
      disposeMarket(root);
    },
  };
}
