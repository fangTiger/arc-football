import { startSeason } from '../season/state.js';
import { prefetchXmas } from '../season/prefetch.js';
import { formatFxRate, formatSummaryAmount } from '../venue/amount.js';
import { BufferAttribute, BufferGeometry, Color, MathUtils, PerspectiveCamera, Points, PointsMaterial, Scene, Vector3, AdditiveBlending } from 'three';
import { bus } from '../bus.js';
import { lendingMapRecord } from '../venue/lending/map-record.js';
import { councilMapRecord } from '../venue/council/map-record.js';
import { activeKeyHint } from '../venue/key-hints.js';
import { pickNet } from '../config.js';
import { t } from '../world/i18n-city.js';
import { lang } from '../world/i18n-city-common.js';
import { rpc } from '../chain/rpc.js';
import { getNetworkBucket } from '../city/budget.js';
import { REGISTRY } from '../city/registry.js';
import { watchPlace } from '../city/footprint.js';
import { idleFrame, warmStadium } from '../place/stadium-warm.js';
import { CITY_GRADE, createStadiumTransition } from '../place/transition.js';
import { buildCity, LAYOUT } from '../world/city.js';
import { BRIDGE } from '../world/catalog.js';
import { createCityControls } from '../world/controls.js';
import { createAmbientEntry } from '../world/ambient/entry.js';
import { admitPoint, districtHeat, fogLevel, occupancy, placeForKind, signLevel } from '../world/data.js';
import { classifySpectacle, createSpectacleSchedule, createVolumeRecord, sampleSpecimen } from '../world/spectacle-events.js';
import { createAdaptiveSpectacles, SPECTACLE_WINDOW_MS } from '../world/spectacle-cadence.js';
import { createSpectacleRenderer } from '../world/spectacle-render.js';
import { cityRewind, recordRewindSample, recordRewindShow } from '../world/rewind-source.js';
import { recentCityActivity, recentCityObservations } from '../chain/recent-city-activity.js';
import { FEE_METER_INTERVAL, isFeeMeterActive, shouldPollFeeMeter, summarizeFeeHistory } from '../world/fee-meter.js';
import { glowTex } from '../world/kit.js';
import { DISTRICT_INDEX, FACADE_U, LAMP_U } from '../world/facade.js';
import { createCityHud } from '../world/labels.js';
import { blockSeconds } from '../world/readouts.js';
import { createTowerClock } from '../world/tower-clock.js';
import { CITY_FOG_SCALE } from '../world/look.js';
import { FOG_A, fogDensity } from '../world/atmos.js';
import { createLighthouseRules } from '../venue/lighthouse/rules.js';
import '../world/hud-common.css';
import '../ui/hud-scroll.css';
import '../world/hud.css';
import '../world/story-art.css';
import '../world/rewind-i18n.js';

const fogFactors = [1, 1.9, 3.3];
const signBrightness = [.42, .62, .83, 1.02, 1.22];
const pointLife = 2100;
const fogInterval = 60_000;

export function createCityScene(engine, { openedAt, feedStatus, cityStatus, stadiumScene, exteriors, createNewsMapSample }) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, innerWidth / innerHeight, 3, 30_000);
  const net = pickNet(location.search);
  const contracts = REGISTRY[net.key]?.contracts ?? {};
  const compact = matchMedia('(pointer: coarse), (max-width: 650px)');
  const phone = compact.matches;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const boot = document.getElementById('city-boot');
  const reduced = motion.matches;
  const towerClock = createTowerClock();
  const season = startSeason();
  let seasonStorage;
  const storageReady = import('../season/storage.js').then(module => {
    seasonStorage = module.seasonStorage;
    seasonStorage.prune();
  });
  // 季外只有过期清理会用到它。季内的加载失败由下方外景挂载统一处理。
  storageReady.catch(() => {});
  let houseLoading;
  let festive, xmas, xmasLoad, xmasWarm, xmasPrefetch, unsubscribeSeason, weatherLoad, skylineLoad, skyline, nightMarket;
  let festiveEnabled = season.get().enabled, pendingXmasEvents = [];
  const midnightAllowed = () => !motion.matches && !hud?.tv() && !visit?.capture && !visit?.params?.has('tv');
  const canMountXmas = () => world && active && !switching && !loan && season.get().enabled;

  function paintFestive() {
    if (!festive) return;
    const { enabled, eligible, locked } = season.get();
    festive.hidden = !eligible;
    festive.disabled = locked;
    festive.textContent = lang() === 'zh' ? '节日' : 'Festive';
    festive.setAttribute('aria-pressed', String(enabled));
    hud.seasonGuide(enabled);
  }

  function syncXmas() {
    paintFestive();
    const state = season.get();
    festiveEnabled = state.enabled;
    if (!state.enabled) {
      pendingXmasEvents = [];
      xmasPrefetch?.abort();
      xmasPrefetch = null;
      xmas?.dispose();
      xmas = xmasWarm = null;
      if (active && visit?.focus === 'xmas-house') changeScene('map', { replace: true });
      return;
    }
    xmas?.date(state.date);
    if (xmas || xmasLoad || !canMountXmas()) return;
    const mounted = world;
    xmasLoad = Promise.all([import('../season/xmas/index.js'), import('../season/xmas/clock-midnights.js'), storageReady])
      .then(([{ mountXmas }, { mountXmasClock }]) => {
        if (world !== mounted || !canMountXmas()) return;
        xmas = mountXmas({ scene, camera, world, hud, net, date: season.get().date, recording,
          feed: () => feed, getWeather: () => weather }, mountXmasClock, {
          storage: seasonStorage, preview: () => season.preview,
          allowed: () => midnightAllowed() && !rewind && !loan,
          readouts: () => ({ feed, status, settle, samples }),
          focusSeasonPoint: (point, distance) => controls.focusSeasonPoint(point, distance),
          nextSpectacle: () => spectacles.nextPlace(performance.now(), hud.broadcast.canHighlight),
          house: {
            engine, places, go: changeScene,
            canOpen: () => canMountXmas() && !lookup && !roam && !rewind && !visit?.capture,
          },
        });
        houseLoading = xmas.houseLoading;
        if (visit?.focus === 'xmas-house') controls.route(visit, true);
        for (const { events, at } of pendingXmasEvents) {
          xmas.events(events, at);
          bus.emit('season:startup-raw', { events, at });
          world.seasonStreetEffects?.ingest(events, Math.max(0, performance.now() - (Date.now() - at)));
        }
        pendingXmasEvents = [];
        const seasonScene = xmas;
        if (bazaarSeasonSample) bus.emit('season:map-sample', bazaarSeasonSample);
        if (!document.hidden) xmasWarm = idleFrame().then(() => {
          if (xmas !== seasonScene || !active || switching || document.hidden) return;
          const { renderer, sceneTarget } = engine;
          const previous = renderer.getRenderTarget();
          try {
            renderer.setRenderTarget(sceneTarget);
            return seasonScene.warm(renderer, camera);
          } finally { renderer.setRenderTarget(previous); }
        }).catch(error => console.warn('节日装束预热失败：', error));
      }).catch(error => {
        console.warn('节日外景加载失败：', error);
      }).finally(() => {
        xmasLoad = null;
        if (world !== mounted && canMountXmas()) syncXmas();
      });
  }

  const lighthouseRules = createLighthouseRules({ net });
  let lighthouseState, loan, parked;
  const running = () => active || Boolean(loan);
  let visit, changeScene, recentPlace, nextClock = 0;
  let world, controls, hud, travel, active = false, switching = false, idle;
  let lookup, ambient, rewind, rewindEntry, rewindFrame, rewindShows;
  let rewindCurveRequest, weather, weatherFog = 0;
  let rewindLoading = false, rewindFailed = false;
  let rewindBursts = [], rewindLastPoint = {};
  const recording = cityRewind();
  let roam, roamEntry, roamLabel, restoreRoamControls;
  const chaseSession = {};
  let roamLoading = false, roamFailed = false;
  let transitionCamera = false;
  if (phone) engine.onDegrade(low => { if (low) world?.appearance.disableEffects(); });
  let places, points, signMeshes, signTextures, dust, sampler;
  let bazaarSeasonSample;
  const samples = {};
  const newsSample = createNewsMapSample(publishSample);
  let heat = {}, heatMap = districtHeat(heat), status, feed, fog;
  let beatAt = -Infinity, fxAt = -Infinity, spectacleRenderer;
  const spectacles = createAdaptiveSpectacles(), recentSpectacles = new Map();
  const showSpectacles = () => active && !switching && !loan && !roam && !document.hidden;
  let settle, settleAt, lastPoint = {}, bursts = [], panelDirty = true, targetOcc;
  let nextFog = 0, pendingFog, epoch = 0, navigation = 0;
  let nextMeter = 0, pendingMeter, meterActive = false;
  const meterStats = { requests: 0, bytes: 0, last: null };

  function setHeat(next, now = performance.now()) {
    heat = next;
    heatMap = districtHeat(heat);
    targetOcc = { start: now, from: [...FACADE_U.uOcc.value], to: Object.keys(DISTRICT_INDEX).map(key => occupancy(heatMap.districts[key])) };
    panelDirty = true;
  }

  const volumeRecord = createVolumeRecord();
  let feedAt, mapSampleBaseline;
  function setFeed(next) {
    const firstHead = !feed?.head && next?.head;
    mapSampleBaseline ??= next?.head || undefined;
    if (next?.rpcOk && next.lastBlock) feedAt = Date.now();
    feed = next;
    if (!running() || document.hidden) towerClock.update(feed, performance.now(), status?.interval, true);
    panelDirty = true;
    if (firstHead) prioritizeSample();
  }

  function setStatus(next) {
    status = next;
    syncFeeMeter();
    if (next.lastSettle) {
      settle = next.lastSettle;
      settleAt = next.heat?.['fx.settle']?.lastAt ?? settleAt;
    }
    panelDirty = true;
  }

  function addEvents(events) {
    const { raw, compound } = events;
    if (festiveEnabled && (raw.length || compound.length)) {
      const at = Date.now();
      if (xmas) xmas.events(events, at);
      else if (running()) {
        pendingXmasEvents.push({ events, at });
        if (pendingXmasEvents.length > 8) pendingXmasEvents.shift();
      }
    }
    if (!running() || document.hidden) return;
    const now = performance.now();
    const overview = showSpectacles();
    bursts = bursts.filter(p => now - p.at < pointLife);
    if (overview) hud.broadcast.events(compound, now);
    world.bridgeTraffic.add(compound);
    let ambientWhales;
    const whaleLandings = new Map();
    const whales = compound.filter(event => event.kind === 'whale');
    const exteriorBeam = overview && !motion.matches && !phone;
    if (whales.length && (loan || exteriorBeam || ambient?.running)) {
      const result = lighthouseRules.reduce(lighthouseState, { events: whales, now: Date.now() });
      // 地图只保留配对窗口。图鉴、记分和航海日志由灯塔场所维护。
      lighthouseState = { ...lighthouseRules.initialState, pairs: result.state.pairs };
      if (ambient?.running) ambientWhales = result.actions;
      const merged = new Set(result.actions.flatMap(action => action.members?.map(member => member.ref) ?? []));
      for (const action of loan || exteriorBeam ? result.actions : []) {
        if (world.seasonStreetEffects && !loan && !ambient?.running) continue;
        if (merged.has(action.ref) && action.type !== 'pod') continue;
        const { landing } = action;
        const model = world.places[landing.place];
        const hit = landing.place === 'bridge' ? world.bridgeTops[0] : model?.world(model.beamTarget ?? model.hub);
        if (hit && action.type === 'beam') whaleLandings.set(action.ref.tx + ':' + action.ref.logIndex, hit);
        world.places.lighthouse.beam.enqueue(hit ? { ...action, landing: { ...landing, position: hit.toArray() } } : action);
      }
    }
    if (ambient?.running) ambient.events(compound, ambientWhales ?? []);
    if (!overview && !roam) return;
    const compoundHashes = new Set(compound.filter(item => classifySpectacle(item)).map(item => item.hash));
    for (const item of [...compound, ...raw]) {
      const id = placeForKind(item.kind);
      if (overview && !motion.matches && admitPoint(id, now, lastPoint, bursts.length)) {
        lastPoint[id] = now;
        bursts.push({ id, at: now });
      }
      if (overview && item.kind === 'fx.settle') fxAt = now;
      const transfer = item.kind === 'usdc.transfer' || item.kind === 'eurc.transfer';
      if (transfer && item.hash && compoundHashes.has(item.hash)) continue;
      const place = item.kind === 'usdc.transfer' ? watchPlace(item.payload?.to, item.payload?.from, net) : undefined;
      const position = item.kind === 'whale' ? whaleLandings.get(item.hash + ':' + item.idx) : undefined;
      const classified = spectacles.observe(item, now, { place, position });
      if (festiveEnabled && classified && item.hash) {
        bus.emit('season:qualified', item);
        if (!transfer) for (const leg of raw) {
          if (leg.kind === 'usdc.transfer' && leg.hash === item.hash) {
            bus.emit('season:qualified', { ...leg, ribbon: item.kind });
          }
        }
      }
    }
    const record = feed?.rpcOk && volumeRecord.update(now, raw);
    if (record) {
      recordRewindShow(Date.now(), record);
      spectacles.observe(record, now);
      if (xmas) bus.emit('season:volume-record', record);
    }
  }

  function warmSpectacles() {
    const wall = Date.now(), now = performance.now();
    for (const event of [...bus.history({ sinceMs: wall - SPECTACLE_WINDOW_MS }), ...recentCityObservations()]) {
      const at = event.seenAt ?? event.blockTime;
      if (Number.isFinite(at)) spectacles.observe(event, now, { warm: true, at: now - Math.max(0, wall - at) });
    }
  }

  function rememberWeatherShow(show) {
    const { entry } = show;
    if (entry.tier !== 'major') return;
    if (show.hash || show.sampleRef) recordRewindShow(show.eventAt ?? Date.now(), entry, show);
    weather?.major();
  }

  function startSpectacle(now) {
    if (roam && !document.hidden) {
      const chase = spectacles.take(now, roam.acceptsChase, { roam: true, scheduled: Boolean(world.seasonStreetEffects) });
      if (chase) {
        const flight = world.seasonStreetEffects?.launch(chase, now);
        roam.offerChase(chase.entry, now, flight?.landing);
        rememberWeatherShow(chase);
      }
      return;
    }
    if (!showSpectacles()) return;
    const show = spectacles.take(now, hud.broadcast.canHighlight);
    if (!show) return;
    const { entry } = show;
    if (!rewind && world.seasonStreetEffects?.launch(show, now)) show.sleigh = true;
    hud.broadcast.highlight(entry, now, show);
    rememberWeatherShow(show);
    recentSpectacles.set(entry.place, { entry, at: Date.now() });
  }

  function recentActivity(id, now) {
    const record = recentSpectacles.get(id);
    return record && now >= record.at && now - record.at < 60_000 ? record : recentCityActivity(id, now);
  }

  function clearSpectacles() {
    spectacles.clear();
    volumeRecord.clear();
    hud?.broadcast.clearHighlight();
    hud?.spectacles([], performance.now());
    spectacleRenderer?.clear();
    world?.seasonStreetEffects?.clear();
    world?.places.lighthouse.beam.clear();
    fxAt = -Infinity;
    bursts = [];
    lastPoint = {};
    points?.geometry.setDrawRange(0, 0);
  }

  function motionChanged() {
    if (rewind) document.body.classList.toggle('city-rewind-scan', !phone && !motion.matches);
    if (motion.matches) {
      if (active && !loan) world.places.lighthouse.beam.clear();
    }
  }

  function visibilityChanged() {
    if (document.hidden && active) {
      cancelVenuePrefetch();
      if (idle != null) clearTimeout(idle);
      idle = null;
      rewind?.close();
      clearSpectacles();
    } else if (active) {
      prefetchStarted = false;
      warmSoon();
    }
    syncFeeMeter();
  }

  bus.on('feed:status', setFeed);
  bus.on('city:heat', setHeat);
  bus.on('city:status', setStatus);
  bus.on('city:events', addEvents);
  bus.on('tv', value => {
    if (value) { stopRoam(); rewind?.close(); }
    syncRewindEntry();
    syncFeeMeter();
  });
  bus.on('lookup:open', async addr => {
    if (!active || switching || loan || roam || ambient?.running) return;
    const { signal } = placeContext;
    try {
      const { getSharedLookup } = await import('../ui/lookup.js');
      if (signal.aborted || !active || switching || hud.tv() || ambient?.running) return;
      lookup ??= getSharedLookup(net, {
        context: 'venue',
        goToPlace: id => controls.enterPlace(id, true),
        onOpenStadium: address => changeScene('stadium', { addr: address }),
        onOpen() {
          rewind?.close();
          hud.setLookupOpen(true);
          controls.lock(true);
        },
        onClose() {
          lookup = undefined;
          hud.setLookupOpen(false);
          controls.lock(switching);
        },
      });
      await lookup.open(addr);
    } catch (error) {
      if (!signal.aborted) lookup?.close();
      console.warn('查地址面板打开失败：', error);
    }
  });
  bus.on('goal', payload => {
    const event = { kind: 'goal', payload };
    const entry = classifySpectacle(event);
    if (entry) recordRewindShow(Date.now(), entry);
    if (showSpectacles()) spectacles.observe(event, performance.now());
  });
  bus.on('lang', () => {
    hud?.localize();
    weather?.localize();
    paintFestive();
    ambient?.localize();
    localizeRoamEntry();
    syncRewindEntry();
    rewind?.localize();
    world?.localizeStreet();
    for (const texture of signTextures ?? []) texture.userData.localize();
    panelDirty = true;
  });

  function updateFog(ratios) {
    fog = fogLevel(ratios);
    syncFogDensity();
    panelDirty = true;
  }

  const meterState = () => ({
    open: !ambient?.running && hud?.panelFocus() === 'clock',
    hidden: document.hidden,
    level: status?.level,
    running: running() && !switching,
  });

  function syncFeeMeter() {
    const enabled = isFeeMeterActive(meterState());
    if (enabled === meterActive) return;
    meterActive = enabled;
    nextFog = performance.now() + fogInterval;
    if (enabled) pendingFog?.abort();
    else pendingMeter?.abort();
  }

  async function pollFeeMeter(now) {
    if (!shouldPollFeeMeter({ ...meterState(), now, next: nextMeter, pending: Boolean(pendingMeter) })) return;
    const mapEpoch = epoch;
    pendingMeter = new AbortController();
    const { signal } = pendingMeter;
    const allowed = () => !signal.aborted && epoch === mapEpoch && isFeeMeterActive(meterState());
    nextMeter = now + FEE_METER_INTERVAL;
    try {
      await getNetworkBucket(net.key).acquire('ambient', signal);
      if (!allowed()) return;
      nextMeter = performance.now() + FEE_METER_INTERVAL;
      meterStats.requests++;
      const result = await rpc(net.rpc, 'eth_feeHistory', ['0x78', 'latest', [50, 90]], undefined,
        bytes => { meterStats.bytes += bytes; }, undefined, signal);
      if (!allowed()) return;
      const summary = summarizeFeeHistory(result);
      if (!summary) return;
      meterStats.last = Date.now();
      hud.meter(summary);
      if (summary.bars.length >= 10) updateFog(summary.bars.slice(-10));
    } catch {
      // 电表请求失败时保留上次结果，等下一轮再读。
    } finally {
      pendingMeter = null;
    }
  }

  async function pollFog(now) {
    if (meterActive) {
      nextFog = now + fogInterval;
      return;
    }
    if (pendingFog || !running() || document.hidden || status?.level > 0 || !feed?.lastBlock || now < nextFog) return;
    const mapEpoch = epoch;
    pendingFog = new AbortController();
    const { signal } = pendingFog;
    const allowed = () => !signal.aborted && !meterActive && running() && epoch === mapEpoch &&
      !document.hidden && !(status?.level > 0);
    nextFog = now + fogInterval;
    try {
      await getNetworkBucket(net.key).acquire('ambient', signal);
      if (!allowed()) return;
      nextFog = performance.now() + fogInterval;
      const result = await rpc(net.rpc, 'eth_feeHistory', ['0xa', 'latest', []], undefined, undefined, undefined, signal);
      if (allowed()) updateFog(result?.gasUsedRatio);
    } catch {
      // 氛围请求失败时沿用上一轮雾量，避免干扰主轮询。
    } finally {
      pendingFog = null;
    }
  }

  function updateTower(beat) {
    const height = towerClock.height;
    hud.head(height, Boolean(feed?.lastBlock));
    world.places.clock.setHead(height, t('cityHead'), blockSeconds(feed), beat);
  }

  function publishSample(id, sample, logs, matched) {
    recordRewindSample(id, sample, logs, matched);
    if (id === 'bazaar' || id === 'dock') {
      const observation = { id, sample, logs, matched, blockSeconds: blockSeconds(feed) };
      if (id === 'bazaar') bazaarSeasonSample = observation;
      if (xmas) bus.emit('season:map-sample', observation);
    }
    if (xmas) {
      const specimen = sampleSpecimen(id, sample);
      if (specimen?.sample.count) xmas.sample(specimen.sample.count, Date.now());
    }
    if (id === 'exchange') {
      const perMinute = 60 * sample.count / (sample.blocks * (feed?.blockTime || .55));
      sample = { ...sample, perMinute };
      if (!rewind) world.places.exchange.setTicker(sample);
    }
    samples[id] = sample;
    if (festiveEnabled) bus.emit('season:sample', { id, sample, matched });
    if (showSpectacles()) {
      if (sample.count) hud.broadcast.sample(id, sample);
    }
    if (showSpectacles() || roam && !document.hidden) spectacles.sample(id, sample, performance.now());
    panelDirty = true;
  }

  function prioritizeSample() {
    const id = visit?.focus;
    if (active && id && Object.prototype.propertyIsEnumerable.call(places, id)) sampler?.prioritize(id, samples[id]);
  }

  function updateReadouts() {
    if (rewindFrame) {
      hud.data({ rewind: rewindFrame, heatMap: { places: rewindFrame.ratios }, low: phone });
      panelDirty = false;
      return;
    }
    hud.data({ heat, heatMap, feed, feedAt, status, settle, settleAt, fog, samples, low: phone });
    const rate = formatFxRate(settle?.rate);
    const head = feed?.head;
    world.places.fx.setRate(rate, net.key === 'testnet' ? t('cityTestnet') : '');
    world.screens.paint?.({
      strip: [t('cityVolume'), feed?.lastBlock ? formatSummaryAmount(feed.window.volume) + ' USDC' : t('cityStats')],
      block: [t('cityHead'), head ? '#' + head.toLocaleString() : t('cityStats')],
      fx: [t('cityPlace_fx'), rate],
      mint: [t('cityMintLabel'), Number.isFinite(heat.mint?.rate) ? t('cityMintRate', { n: heat.mint.rate.toFixed(1) }) : t('cityStats')],
    });
    panelDirty = false;
  }

  function addPoints() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(120 * 3), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(120 * 3), 3));
    geometry.setDrawRange(0, 0);
    const material = new PointsMaterial({ size: 11, map: glowTex(), vertexColors: true, transparent: true,
      depthWrite: false, blending: AdditiveBlending, fog: false });
    points = new Points(geometry, material);
    points.frustumCulled = false;
    dust = new Color('#8fe3ff');
    scene.add(points);
  }

  function updatePoints(now) {
    bursts = bursts.filter(p => now - p.at < pointLife);
    const pos = points.geometry.getAttribute('position'), color = points.geometry.getAttribute('color');
    const visible = rewindFrame ? rewindBursts : bursts;
    visible.forEach((point, i) => {
      const { base } = places[point.id];
      const phase = Math.max(0, now - point.at) / pointLife;
      pos.setXYZ(i, base.x + phase * 58, base.y + 10 + Math.sin(phase * Math.PI) * 40, base.z + phase * 32);
      const alpha = Math.sin(phase * Math.PI);
      color.setXYZ(i, dust.r * alpha, dust.g * alpha * 1.8, dust.b * alpha * 2);
    });
    points.geometry.setDrawRange(0, visible.length);
    pos.needsUpdate = color.needsUpdate = true;
  }

  function updateLights(dt, now, viewCamera, shows) {
    if (rewindFrame) {
      rewindFrame.occupancy.forEach((value, i) => { FACADE_U.uOcc.value[i] = value; });
    } else if (targetOcc) {
      const u = MathUtils.smoothstep(now - targetOcc.start, 0, 3000);
      targetOcc.to.forEach((n, i) => { FACADE_U.uOcc.value[i] = MathUtils.lerp(targetOcc.from[i], n, u); });
    }
    const wallTime = Date.now();
    const fxHint = !rewindFrame && activeKeyHint('fx', wallTime);
    const bazaarHint = !rewindFrame && activeKeyHint('bazaar', wallTime);
    const flash = hint => hint ? (1 - (wallTime - hint.at) / 10_000) * (.48 + .52 * Math.abs(Math.cos(now / 260))) : 0;
    world.places.fx.approvalHint(fxHint ? t('cityHintFx') : '', flash(fxHint));
    for (const [id, signs] of Object.entries(signMeshes)) {
      const count = samples[id]?.count;
      const ratio = rewindFrame ? rewindFrame.ratios[id] ?? 0
        : count == null ? heatMap.places[id] ?? 0 : Math.log2(1 + count);
      const glow = signBrightness[signLevel(ratio)] * (ratio > 2 && !reduced ? 1 + .14 * Math.sin(now / 350) : 1)
        + (id === 'bazaar' ? flash(bazaarHint) * 1.35 : 0);
      world.places[id].activity?.(glow);
      for (const { material, userData } of signs) {
        if (userData.signColor) material.color.copy(userData.signColor).multiplyScalar(userData.sign * glow);
        else material.color.setScalar(userData.sign * glow);
      }
    }
    const staticMotion = motion.matches;
    const stadiumShow = staticMotion || phone ? null : shows.find(show => show.entry.place === 'stadium');
    const festive = world.seasonStreetEffects;
    festive?.readings(heatMap.districts, samples.apartments?.count);
    festive?.motion(staticMotion);
    const exteriorShows = festive && !rewind ? shows.filter(show => !festive.replaced(show)) : shows;
    spectacleRenderer.update(exteriorShows, now, viewCamera, { low: phone, reduced: staticMotion }, roam?.paintChase);
    points.visible = !staticMotion;
    if (rewindFrame) rewindBursts = rewindBursts.filter(point => now - point.at < pointLife);
    updatePoints(now);
    world.update(now / 1000, {
      camera: transitionCamera ? undefined : viewCamera, reduced,
      quality: phone ? 'low' : 'high',
      trafficBodies: !loan,
      trafficReplay: rewindFrame?.total,
      lighthouseFollow: !rewind && !loan ? festive?.follow() : undefined,
      streetDetails: active && !switching && !loan && !phone,
      led: signBrightness[signLevel((rewindFrame?.ratios ?? heatMap.places).stadium ?? 0)],
      mintHeat: signLevel(rewindFrame ? rewindFrame.ratios.mint ?? 0 : heat.mint?.ratio ?? 0),
      beatAge: rewindFrame ? Infinity : (now - beatAt) / 1000,
      eventPhase: stadiumShow ? (now - stadiumShow.at) / (stadiumShow.until - stadiumShow.at) : 1,
      eventTier: stadiumShow?.entry.tier === 'major' ? 'gold' : undefined,
      fx: staticMotion ? 0 : rewindFrame ? Number(shows.some(show => show.entry.kind === 'fx.settle'))
        : Math.max(0, 1 - (now - fxAt) / 3600),
    });
    if (!loan && !switching && !document.hidden && !ambient?.running) engine.watch(dt, !roam);
  }

  function stadiumTransition() {
    const stadium = stadiumScene();
    if (stadium.mounted) return travel ??= createStadiumTransition(engine, city, stadium, world.places.stadium, () => phone || reduced);
  }

  let warming, warmed = false, prefetchStarted = false, assetIdle, assetPrefetch, assetVisit, hintedVenue, resumePrefetch;

  function startVenuePrefetch() {
    const session = assetVisit = {};
    void import('../place/venue-asset-prefetch.js').then(({ browserVenueAssetPrefetch }) => {
      if (assetVisit !== session) return;
      assetPrefetch ??= browserVenueAssetPrefetch();
      assetPrefetch.start();
      assetPrefetch.hint(hintedVenue === 'stadium' ? null : hintedVenue);
      // 先让城市首屏和既有体育场预热完成，再加入常用场所队列。
      assetIdle = setTimeout(() => assetPrefetch.enableDefaults(), 5000);
    }).catch(() => {});
  }

  function cancelVenuePrefetch() {
    assetVisit = hintedVenue = resumePrefetch = null;
    clearTimeout(assetIdle);
    assetPrefetch?.stop();
  }

  function pauseVenuePrefetch() {
    cancelVenuePrefetch();
    prefetchStarted = true;
    // 等路由完成。如果仍留在城市（取消或失败），下一帧重新续上预取。
    const resume = () => requestAnimationFrame(() => {
      if (resumePrefetch !== resume) return;
      resumePrefetch = null;
      prefetchStarted = false;
    });
    resumePrefetch = resume;
    return resume;
  }

  function hintVenue(id) {
    if (hintedVenue === id) return;
    hintedVenue = id;
    if (id === 'stadium' && !warming && !warmed && boot.dataset.phase === 'ready') warmSoon(120);
    assetPrefetch?.hint(id === 'stadium' ? null : id);
  }

  function prewarm() {
    if (warming) return warming;
    const stadium = stadiumScene();
    const current = epoch;
    const allowed = () => active && !switching && !roam && !roamLoading && !document.hidden && current === epoch;
    warming = (async () => {
      if ((!stadium.mounted && !warmed) || stadium.winterPending) {
        if (await warmStadium(engine, stadium, allowed)) warmed = true;
      }
      if (allowed() && stadium.mounted) await stadiumTransition().prewarm();
    })().catch(error => console.warn('场景预热失败：', error)).finally(() => { warming = null; });
    return warming;
  }

  function warmSoon(delay = 3000) {
    clearTimeout(idle);
    idle = setTimeout(() => {
      idle = null;
      if (active && !switching && !roam && !roamLoading && !document.hidden && boot.dataset.phase === 'ready') void prewarm();
    }, delay);
  }

  let placeContext;
  function canOpenRewind() {
    return active && !switching && !loan && !roam && !roamLoading && !hud?.tv() &&
      !lookup && !ambient?.running && !controls?.touring;
  }

  function syncRewindEntry() {
    if (!rewindEntry) return;
    const range = recording.playbackBounds();
    const ready = recording.available();
    rewindEntry.hidden = !canOpenRewind();
    rewindEntry.disabled = !ready || rewindLoading;
    rewindEntry.textContent = t('cityRewindEntry');
    rewindEntry.title = t(rewindLoading ? 'cityRewindLoading' : rewindFailed ? 'cityRewindRetry'
      : ready ? 'cityRewindCoverage' : 'cityRewindWait', { n: Math.floor((range.to - range.from) / 60_000) });
    rewindEntry.setAttribute('aria-expanded', String(Boolean(rewind)));
    rewindEntry.setAttribute('aria-label', rewindEntry.textContent + ' · ' + rewindEntry.title);
  }

  function clearRewindEffects() {
    weather?.reset();
    rewindShows?.clear();
    rewindBursts = [];
    rewindLastPoint = {};
    spectacleRenderer.clear();
    world.seasonStreetEffects?.clear();
  }

  function showRewindFrame(at, counts, playback) {
    const ratios = Object.fromEntries(Object.entries(counts).map(([id, count]) => [id, Math.log2(1 + count)]));
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const districts = {};
    for (const [id, ratio] of Object.entries(ratios)) {
      const district = places[id]?.district;
      districts[district] = Math.max(districts[district] ?? 0, ratio);
    }
    weather?.replay(at, playback);
    rewindFrame = { at, counts, ratios, total,
      occupancy: Object.keys(DISTRICT_INDEX).map(key => occupancy(districts[key] ?? 0)) };
    if (!motion.matches) {
      const now = performance.now();
      for (const [id, count] of Object.entries(counts)) {
        if (!admitPoint(id, now, rewindLastPoint, rewindBursts.length)) continue;
        rewindLastPoint[id] = now;
        const points = Math.min(5, count, 120 - rewindBursts.length);
        for (let i = 0; i < points; i++) {
          rewindBursts.push({ id, at: now - i * 85 });
        }
      }
    }
    updateReadouts();
  }

  function restoreLive() {
    clearRewindEffects();
    rewind = rewindFrame = rewindShows = null;
    weather?.replay();
    document.body.classList.remove('city-rewinding', 'city-rewind-scan');
    const now = performance.now();
    hud.broadcast.rewind(undefined, false);
    hud.broadcast.update(now);
    if (targetOcc) {
      targetOcc.to.forEach((value, i) => { FACADE_U.uOcc.value[i] = value; });
      targetOcc = null;
    }
    if (samples.exchange) world.places.exchange.setTicker(samples.exchange);
    updateTower(false);
    updateReadouts();
    syncRewindEntry();
  }

  async function toggleRewind() {
    if (rewind) { rewind.close(true); return; }
    if (!canOpenRewind() || rewindLoading || !recording.available()) return;
    const current = epoch, request = navigation;
    rewindLoading = true;
    rewindFailed = false;
    syncRewindEntry();
    try {
      const { createRewindPanel } = await import('../world/rewind-panel.js');
      if (current !== epoch || request !== navigation || roamLoading || !canOpenRewind()) return;
      rewindShows = createSpectacleSchedule(undefined, { replay: true });
      const playback = recording.playback();
      rewind = createRewindPanel(playback, {
        attach: hud.attachRewind,
        focus: id => controls.select(id, { useSnapshot: true }),
        frame: (at, counts) => showRewindFrame(at, counts, playback),
        show: ({ entry }) => {
          rewindShows.start({ ...entry, rewind: true }, performance.now());
          if (entry.tier === 'major') weather?.major();
        },
        reset: clearRewindEffects,
        restore: restoreLive,
        returnFocus: value => { if (value) rewindEntry.focus({ preventScroll: true }); },
      });
      document.body.classList.add('city-rewinding');
      hud.dismissGuide();
      document.body.classList.toggle('city-rewind-scan', !phone && !motion.matches);
      hud.broadcast.rewind(undefined, true);
    } catch (error) {
      if (rewindFrame) restoreLive();
      rewindFailed = true;
      console.warn('城市时光机加载失败：', error);
    } finally {
      rewindLoading = false;
      syncRewindEntry();
    }
  }

  function rewindKeys(event) {
    if (document.querySelector('dialog[open]')) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.target?.closest?.('input:not(.city-rewind-scrub), textarea, select, [contenteditable]')) return;
    if (event.key.toLowerCase() === 't' && canOpenRewind()) {
      if (!event.repeat) void toggleRewind();
    } else if (!rewind?.key(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function localizeRoamEntry() {
    if (roamLabel) roamLabel.textContent = t(roamLoading ? 'cityRoamLoading' : roamFailed ? 'cityRoamRetry' : 'cityRoam');
  }

  function canStartRoam() {
    return !compact.matches && active && !switching && !loan && !lookup && !ambient?.running && !rewind && !visit?.focus && controls?.canRoam;
  }

  let roamAssets;
  /** 下载漫游素材。鼠标移上按钮就先开始，点击时接着用；一分钟内没有点就释放。 */
  function fetchRoam() {
    if (roamAssets) return roamAssets;
    const fetching = roamAssets = import('../world/roam/index.js').then(async module => ({ module, assets: await module.loadRoamAssets({ streets: !phone }) }));
    fetching.catch(() => { if (roamAssets === fetching) roamAssets = null; });
    setTimeout(() => { if (roamAssets === fetching && !roamLoading) dropRoam(); }, 60_000);
    return fetching;
  }
  function dropRoam() {
    roamAssets?.then(({ assets }) => assets.dispose()).catch(() => {});
    roamAssets = null;
  }

  async function startRoam() {
    if (!canStartRoam() || roamLoading || roam) return;
    const current = epoch, request = navigation, button = roamEntry;
    roamLoading = button.disabled = true;
    roamFailed = false;
    localizeRoamEntry();
    let assets;
    try {
      const loaded = await fetchRoam(), { createRoam, warmRoamCity } = loaded.module;
      ({ assets } = loaded);
      roamAssets = null;
      if (current !== epoch || request !== navigation || !canStartRoam()) return;
      warmRoamCity(scene, camera, engine, world);
      restoreRoamControls = controls.pauseForAmbient();
      roam = createRoam({ scene, camera, engine, world, places, motion, assets, net, chaseSession,
        canEnter: controls.canEnter,
        readouts: () => ({ heat, heatMap, feed, feedAt, status, settle, settleAt, fog, samples }),
        exit: () => stopRoam(true),
        enter: id => { stopRoam(); controls.enterPlace(id); },
        openDetail: (id, render) => {
          stopRoam();
          controls.select(id, { useSnapshot: true });
          hud.inspect(id, render);
        },
      });
      assets = null;
      clearSpectacles();
      hud.dismissGuide();
      hud.show(false);
      syncFogDensity();
    } catch (error) {
      if (button === roamEntry) {
        restoreRoamControls?.();
        restoreRoamControls = null;
        roamFailed = true;
      }
      console.warn('道路漫游加载失败：', error);
    } finally {
      assets?.dispose();
      if (button === roamEntry) {
        roamLoading = button.disabled = false;
        localizeRoamEntry();
      }
    }
  }

  function stopRoam(focusEntry = false) {
    if (!roam) return;
    roam.dispose();
    roam = null;
    restoreRoamControls();
    restoreRoamControls = null;
    syncFogDensity();
    if (active && !loan) {
      hud.show(true);
      world.updateView(camera);
      warmSoon();
      if (focusEntry) roamEntry.focus({ preventScroll: true });
    }
  }

  function prepare(ctx, opening) {
    if (world) return;
    if (boot.dataset.phase !== 'ready' && season.get().enabled) {
      xmasPrefetch = new AbortController();
      prefetchXmas(xmasPrefetch.signal, boot);
    }
    world = buildCity(scene, { quality: phone ? 'low' : 'high', exteriors, renderer: engine.renderer, opening });
    places = {};
    signMeshes = {};
    signTextures = new Set();
    const newSigns = ['gold', 'apartments', 'dock', ...Object.keys(exteriors)];
    for (const item of LAYOUT) {
      const model = world.places[item.id];
      places[item.id] = { ...item, group: model.group, base: model.group.position.clone(), at: model.world(model.anchor) };
      const signs = signMeshes[item.id] = [];
      model.group.traverse(object => {
        const map = object.material?.map;
        if (map?.userData?.localize) signTextures.add(map);
        if (!object.userData.sign) return;
        signs.push(object);
        // 新招牌会在飞行机位中进入视锥，和地图一并上传，避免切换场所时才分配纹理。
        if (newSigns.includes(item.id) && map) engine.renderer.initTexture(map);
      });
    }
    const bridge = world.bridgeTops[0];
    places.bridge = { ...BRIDGE, at: bridge.clone(), base: bridge.clone().setY(0) };
    addPoints();
    spectacleRenderer = createSpectacleRenderer(scene, places, world);
    hud = createCityHud({ places, recentActivity, contracts, low: phone, reduced, quietBrand: phone, openedAt, onPanelChange: syncFeeMeter,
      openCinema(ep, autoplay) {
        const place = placeContext, signal = place.signal;
        void import('../cinema/open.js').then(({ openEpisodeRoute }) => {
          if (!signal.aborted) openEpisodeRoute(ep.slug, { go: changeScene, place, autoplay });
        }).catch(error => console.warn('放映入口加载失败：', error));
      },
    });
    festive = document.createElement('button');
    festive.type = 'button';
    festive.className = 'city-festive-toggle';
    festive.onclick = () => season.toggle();
    hud.attachWeather(festive);
    paintFestive();
    unsubscribeSeason = bus.on('season:state', syncXmas);
    const mountedWorld = world;
    weatherLoad = import('../world/city-weather.js').then(({ createCityWeather }) => {
      if (world !== mountedWorld) return;
      weather = createCityWeather({ scene, world, recording, attach: hud.attachWeather,
        apply(style) {
          weatherFog = style.fog;
          syncFogDensity();
          engine.bloom.strength = (roam ? .35 : CITY_GRADE.bloom[0]) + style.bloom;
          engine.grade.uniforms.contrast.value = CITY_GRADE.contrast - Math.max(0, style.fog - .6) * .045;
          roam?.weather(style.wetness);
        },
      });
      if (rewindFrame) weather.replay(rewindFrame.at);
      window.__debug.weather = weather.force;
    }).catch(error => console.warn('城市天气加载失败：', error));
    skylineLoad = phone ? null : import('../world/skyline/index.js').then(({ createSkyline }) => {
      if (world === mountedWorld) skyline = createSkyline({ scene, engine, world, roaming: () => roam, lent: () => loan });
    }).catch(error => console.warn('俯瞰写实层加载失败：', error));
    if (!phone) void import('../world/night-market.js').then(({ dressNightMarket }) => dressNightMarket({ place: mountedWorld.places.bazaar, renderer: engine.renderer, alive: () => world === mountedWorld })).then(dressed => {
      if (!dressed) return;
      nightMarket = dressed;
      signMeshes.bazaar.push(dressed.sign);
      signTextures.add(dressed.sign.material.map);
    }).catch(error => console.warn('夜市写实外景加载失败，沿用原模型：', error));
    document.addEventListener('visibilitychange', visibilityChanged);
    motion.addEventListener('change', motionChanged);
    function go(id, opts) {
      const request = ++navigation;
      if (id !== 'stadium' || (warmed && !stadiumScene().mounted && !stadiumScene().winterPending)) return ctx.go(id, opts);
      const resume = pauseVenuePrefetch();
      void prewarm().then(() => {
        requestAnimationFrame(() => {
          if (active && request === navigation) ctx.go(id, opts);
          resume();
        });
      });
    }
    controls = createCityControls({ camera, scene, engine, hud, places, go, low: phone, motion, hintVenue,
      pickSpectacle: spectacleRenderer.pick,
      pickSeason: (ray, before) => world.seasonDays?.pick(ray, before) ?? world.seasonStreetEffects?.pick(ray, before),
      closeLookup: () => lookup?.escape(),
    });
    if (!phone) ambient = createAmbientEntry({ camera, controls, motion, placeForKind, places, hud,
      getSpectacles: spectacles.update,
      canStart: () => active && !switching && !loan && !lookup && !roam && !rewind,
    });
    roamEntry = document.createElement('button');
    roamEntry.type = 'button';
    roamEntry.className = 'city-roam-entry';
    roamEntry.hidden = !canStartRoam();
    roamEntry.onclick = startRoam;
    // 只是路过按钮不算，停留片刻才开始下载
    let hovering;
    roamEntry.onpointerenter = () => { hovering = setTimeout(() => { if (canStartRoam() && !navigator.connection?.saveData) void fetchRoam(); }, 120); };
    roamEntry.onpointerleave = () => clearTimeout(hovering);
    roamLabel = document.createElement('span');
    roamEntry.append(roamLabel);
    localizeRoamEntry();
    hud.attachRoamEntry(roamEntry);
    rewindEntry = document.createElement('button');
    rewindEntry.id = 'city-rewind-entry';
    rewindEntry.type = 'button';
    rewindEntry.hidden = true;
    rewindEntry.setAttribute('aria-keyshortcuts', 'T');
    rewindEntry.onclick = toggleRewind;
    document.getElementById('lookupBtn').before(rewindEntry);
    window.addEventListener('keydown', rewindKeys, true);
    if (window.__cityE2E) {
      window.__debug.rewindSeed = (minutes, options) => {
        void import('../world/rewind-debug.js').then(({ seedRewind }) => {
          seedRewind(recording, minutes, options);
          syncRewindEntry();
        });
      };
      window.__debug.roam = () => roam?.snapshot() ?? {
        camera: camera.position.toArray(), fov: camera.fov, stats: engine.stats(),
      };
      window.__debug.roamChase = (place, { tier = 'major', amount = 999.98 } = {}) =>
        roam?.offerChase({ place, tier, amount, kind: 'usdc.transfer',
          payload: { amount, symbol: 'USDC' }, eventAt: Date.now() }, performance.now());
      window.__debug.roamChaseMove = (id, options) => roam?.debugChaseMove(id, options);
    }
    controls.route({ focus: null }, true);
    window.__debug.placeScreen = id => controls.screenOf(id);
    window.__debug.marketMap = () => ({
      samples: { ...samples }, fxHint: activeKeyHint('fx'), bazaarHint: activeKeyHint('bazaar'),
    });
    if (window.__cityE2E) {
      window.__debug.spectacles = () => showSpectacles() ? spectacles.update(performance.now()).map(({ entry }) => ({
        place: entry.place, tier: entry.tier, point: spectacleRenderer.screen(entry.place, camera, innerWidth, innerHeight),
      })) : [];
      window.__debug.injectSpectacle = event => {
        if (event.raw) { bus.emit('city:events', event); return; }
        if (event.sample) { publishSample(event.place, event.sample, event.logs, event.matched); return; }
        if (event.kind === 'record.volume') { if (xmas) bus.emit('season:volume-record', event); return; }
        if (event.kind === 'goal') { bus.emit('goal', event.payload); return; }
        bus.emit('city:events', event.kind === 'usdc.transfer' ? { raw: [event], compound: [] } : { raw: [], compound: [event] });
      };
      window.__debug.xmasView = (position, target) => {
        if (!xmas || !controls.atOverview) return;
        camera.position.fromArray(position);
        controls.target.fromArray(target);
        camera.lookAt(controls.target);
      };
    }
    window.__debug.meter = () => ({ active: isFeeMeterActive(meterState()), ...meterStats });
    const initialStatus = cityStatus();
    setHeat(initialStatus.heat);
    setStatus(initialStatus);
    setFeed(feedStatus());
    hud.show(false);
    if (!phone && net.key === 'mainnet') {
      const mounted = world;
      void import('../venue/city-samples.js').then(({ createCitySampler }) => {
        if (world !== mounted) return;
        sampler = createCitySampler({
          net, head: () => feed?.head, baseline: () => mapSampleBaseline,
          publish: publishSample,
        });
        if (active) sampler.start();
        prioritizeSample();
      }).catch(error => console.warn('地图抽样加载失败：', error.message));
    }
  }

  function syncFogDensity() {
    const scale = loan ? 1 : CITY_FOG_SCALE;
    const density = FOG_A * fogFactors[fog ?? 0] * scale;
    scene.fog.density = fogDensity.value = (roam ? Math.max(density, .00023) : density) * (1 + weatherFog);
  }

  function stepWorld(dt, now, viewCamera, mapHud, shows = spectacles.update(now)) {
    const previousHeight = towerClock.height;
    const beat = towerClock.update(feed, now, status?.interval, motion.matches || document.hidden);
    if (beat) {
      beatAt = now;
      if (mapHud) hud.beat();
    }
    if (!rewindFrame && (towerClock.height !== previousHeight || (panelDirty && !switching))) updateTower(beat);
    if (panelDirty && !switching && !rewindFrame) updateReadouts();
    updateLights(dt, now, viewCamera, shows);
    syncFeeMeter();
    if (!switching) {
      if (meterActive) void pollFeeMeter(now);
      void pollFog(now);
    }
  }

  function parkMap(preserve) {
    cancelVenuePrefetch();
    rewind?.close();
    weather?.suspend();
    syncRewindEntry();
    stopRoam();
    clearSpectacles();
    ambient?.stop();
    parked = preserve;
    bus.emit('watch:map');
    world.releaseStreetDetails();
    hud.show(false);
    document.body.classList.remove('city-active');
    controls.suspend({ preserve });
    if (idle != null) {
      clearTimeout(idle);
      idle = null;
    }
  }

  function showMap() {
    hud.show(true);
    document.body.classList.add('city-active');
    world.appearance.setEnabled(true);
    syncFogDensity();
    engine.setGrade(CITY_GRADE);
    controls.activate();
    syncXmas();
    syncRewindEntry();
  }

  let drawFirst;
  /**
   * 俯瞰写实层、天气和节日外景都会改动材质，加载画面也要等它们挂好才收起。
   * 等到齐再画第一帧，着色器只编译一遍；写实层一到就先开始编译，与搭节日灯饰同时进行。路面图也在后台画，一并等它。
   */
  async function holdFirstFrame(release) {
    drawFirst = release;
    const compile = () => {
      const { renderer, sceneTarget } = engine, target = renderer.getRenderTarget();
      renderer.setRenderTarget(sceneTarget);
      try { renderer.compile(scene, camera); } finally { renderer.setRenderTarget(target); }
    };
    try {
      await Promise.race([new Promise(done => setTimeout(done, 5000)), Promise.all([skylineLoad?.then(compile), weatherLoad, xmasLoad, world.roadsReady])]);
    } catch (error) { console.warn('首帧预编译失败：', error); } finally { release(); }
  }

  const city = {
    id: 'map', scene, camera, lowQuality: phone,
    async firstFestiveFrame() {
      const { params } = visit;
      await skylineLoad;
      if (season.get().enabled) {
        await Promise.all([xmasLoad, weatherLoad]);
        await xmasWarm;
      }
      if (active && visit.params === params && (params.has('yule') || params.get('place') === 'xmas-house')) {
        city.openHouseLink(params.has('yule'));
      }
    },
    mount(ctx) {
      const opening = !world && boot.dataset.phase !== 'ready' && Boolean(ctx.place);
      prepare(ctx, opening);
      city.resume(ctx);
      if (opening) void holdFirstFrame(ctx.place.pauseRendering());
    },
    beamState() {
      if (world) return { ...world.places.lighthouse.beam.snapshot(), halo: spectacles.update(performance.now()).some(({ entry }) => entry.place === 'stadium' && entry.tier === 'major') ? 'gold' : null };
    },
    get retained() { return Boolean(loan || parked); },
    houseEnabled: () => season.get().enabled,
    coverNavigation(next, previous, go) {
      if (next.place === 'xmas-house' && previous.place !== next.place) {
        // 小屋会暂停城市绘制，先放行首帧，否则开屏图一直盖着加载提示
        drawFirst?.();
        return houseLoading?.(() => go('map', { focus: previous.focus, replace: true }), next, engine, go);
      }
    },
    async loadHouse() {
      await xmasLoad;
      if (!houseLoading) throw new Error('圣诞小屋尚未开放');
      const { loadHouse } = await import('../season/xmas/house/index.js');
      return loadHouse(city);
    },
    houseContext: () => ({ storage: seasonStorage, target: xmas?.target, focus: visit?.focus, radio: xmas?.radio }),
    openHouseLink(fireside) {
      const url = new URL(location.href);
      url.searchParams.set('place', 'map');
      url.searchParams.delete('yule');
      history.replaceState({ ...history.state, arcPlace: 'map' }, '', url);
      if (season.get().enabled && xmas) changeScene('xmas-house', { fireside });
      else hud.notice('house-closed');
    },
    parkedFocus() { return parked ? visit?.focus : null; },
    borrowScene({ camera: borrowerCamera = camera, go = changeScene } = {}) {
      if (loan) throw new Error('城市场景已经借出');
      prepare({ go });
      if (active) parkMap(true);
      const landmark = world.places.lighthouse;
      const token = {};
      loan = token;
      world.appearance.setEnabled(false);
      syncFogDensity();
      landmark.setRoomOpen(true);
      return {
        scene, landmark, quality: phone ? 'low' : 'high',
        update(dt, now) { if (loan === token) stepWorld(dt, now, borrowerCamera, false); },
        release() {
          if (loan !== token) return;
          loan = null;
          landmark.beam.clear();
          landmark.setRoomOpen(false);
          if (active) {
            showMap();
            parked = false;
          }
        },
      };
    },
    resume({ route, go, from, place, useSnapshot }) {
      prefetchStarted = false;
      if (place) placeContext = place;
      if (route.focus === 'xmas-house' && !season.get().enabled) route.focus = null;
      const restore = parked && route.focus === visit?.focus && (from === 'xmas-house' || from === 'lighthouse');
      parked = false;
      visit = route;
      changeScene = go;
      towerClock.update(feed, performance.now(), status?.interval, true);
      beatAt = -Infinity;
      active = true;
      warmSpectacles();
      epoch++;
      showMap();
      if (!rewindCurveRequest && net.key === 'mainnet') {
        const request = rewindCurveRequest = new AbortController();
        void import('../world/rewind-curve.js').then(({ warmRewindCurve }) =>
          warmRewindCurve(recording, net.key, request.signal)).then(syncRewindEntry).catch(() => {});
      }
      samples.council = councilMapRecord();
      samples.lending = lendingMapRecord(net);
      sampler?.start();
      newsSample.start();
      if (!useSnapshot) prioritizeSample();
      if (!restore) controls.route(route, true);
      recentPlace = from !== 'xmas-house' && !phone && !route.focus && places[from] ? from : null;
      panelDirty = true;
      warmSoon();
      bus.emit('watch:map');
    },
    onRoute(route, options) {
      resumePrefetch?.();
      stopRoam();
      ambient?.stop();
      lookup?.close();
      hud.clearInspection();
      visit = route;
      navigation++;
      controls.route(route);
      if (!options?.useSnapshot) prioritizeSample();
    },
    suspend({ to } = {}) {
      navigation++;
      active = false;
      if (to && to !== 'map') hud.dismissGuide();
      lookup?.close();
      hud.clearInspection();
      epoch++;
      pendingFog?.abort();
      sampler?.stop();
      newsSample.stop();
      recentPlace = null;
      parkMap(to === 'lighthouse' || to === 'xmas-house');
      if (parked) return;
      world.bridgeTraffic.clear();
    },
    dispose() {
      rewindCurveRequest?.abort();
      rewind?.close();
      rewindEntry?.remove();
      rewindEntry = null;
      window.removeEventListener('keydown', rewindKeys, true);
      stopRoam();
      if (!roamLoading) dropRoam();
      roamEntry = roamLabel = null;
      roamLoading = roamFailed = false;
      document.removeEventListener('visibilitychange', visibilityChanged);
      motion.removeEventListener('change', motionChanged);
      pendingMeter?.abort();
      pendingFog?.abort();
      sampler?.stop();
      sampler = null;
      world.releaseStreetDetails();
      ambient?.dispose();
      ambient = null;
      controls.dispose();
      travel?.dispose();
      hud.dispose();
      unsubscribeSeason?.();
      xmasPrefetch?.abort();
      xmas?.dispose();
      xmas = festive = xmasWarm = xmasPrefetch = null;
      weather?.dispose();
      weather = null;
      delete window.__debug.weather;
      skyline?.dispose();
      nightMarket?.dispose();
      skyline = nightMarket = null;
      world.appearance.dispose();
      const resources = new Set([world.places.stadium.maskDisk.geometry, world.places.stadium.maskDisk.material]);
      scene.traverse(object => {
        if (object.isInstancedMesh) resources.add(object);
        if (object.geometry && !object.isSprite) resources.add(object.geometry);
        for (const mat of [].concat(object.material ?? [])) {
          resources.add(mat);
          for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
          for (const uniform of Object.values(mat.uniforms ?? {})) if (uniform.value?.isTexture) resources.add(uniform.value);
        }
      });
      for (const uniform of Object.values(LAMP_U)) if (uniform.value?.isTexture) resources.add(uniform.value);
      for (const resource of resources) resource.dispose();
      scene.clear();
      scene.fog = null;
      parked = false;
      engine.renderer.renderLists.dispose();
      world = controls = hud = travel = places = points = spectacleRenderer = signMeshes = signTextures = null;
      syncFeeMeter();
    },
    get frameInterval() { return ambient?.running ? 1000 / 30 : 0; },
    update(dt, now) {
      if (loan) return;
      if (now >= nextClock) {
        season.refresh();
        nextClock = now + 1000;
        hud.clock();
        syncRewindEntry();
      }
      if (recentPlace && !switching) {
        hud.recent(recentPlace);
        recentPlace = null;
      }
      startSpectacle(now);
      if (rewind && !canOpenRewind()) rewind.close();
      rewind?.update(dt);
      const shows = rewindShows ? rewindShows.update(now) : spectacles.update(now);
      if (rewind) {
        const entry = shows.findLast(show => show.entry.tier === 'major')?.entry ?? shows.at(-1)?.entry;
        hud.broadcast.rewind(entry, true);
      }
      hud.spectacles(shows, now);
      if (roamEntry) roamEntry.hidden = !canStartRoam();
      if (roam) roam.update(dt, now);
      else {
        hud.syncGuide(controls.atOverview && !rewind && !lookup && !ambient?.running && !hud.tv() &&
          boot.dataset.phase === 'ready');
        ambient?.update(now);
        if (!ambient?.running) controls.update(dt, now, roamLoading);
      }
      hud.broadcast.update(now);
      if (!switching) weather?.tick(now, Date.now(), camera, {
        feed, status, heat, openedAt, roam: Boolean(roam), low: phone, reduced: motion.matches,
      });
      if (!switching) xmas?.update(now, Date.now());
      stepWorld(dt, now, camera, true, shows);
      if (!prefetchStarted && !switching && !document.hidden && boot.dataset.phase === 'ready') {
        prefetchStarted = true;
        if (!warming && !warmed && (idle == null || hintedVenue === 'stadium')) warmSoon(hintedVenue === 'stadium' ? 120 : 3000);
        if (import.meta.env.PROD) startVenuePrefetch();
      }
    },
    pauseVenuePrefetch,
    get hover() { return controls?.hover; },
    watchView: () => active && !loan && hud && {
      attach: hud.attachWatch, focused: hud.panelFocus, scene, camera, places, reduced,
      placeName: id => t('cityPlace_' + id),
    },
    renderStats() { return world && { lod: world.lodStats(), roadSurface: world.roadSurface }; },
    lookTarget() { return controls.target; },
    venueView(id) { return { view: controls.pose(id), place: places[id] }; },
    aimCamera(camera) { world.updateView(camera); world.seasonStreetEffects?.aim(camera); },
    setTransition(value, usesFlightCamera = false) {
      if (value) { rewind?.close(); stopRoam(); weather?.suspend(); }
      switching = value;
      syncRewindEntry();
      if (value && active) clearSpectacles();
      transitionCamera = value && usesFlightCamera;
      syncFeeMeter();
      controls.lock(value);
      document.body.classList.toggle('city-transition', value);
      if (!value && active) {
        syncXmas();
        world.updateView(camera);
        warmSoon();
      }
    },
    transition(from, to) {
      // 从地图首次进场直接切镜头，避免在飞行首帧编译刚挂载的体育场。
      return travel?.start(from, to);
    },
  };
  return city;
}
