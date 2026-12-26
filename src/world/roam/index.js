import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bus } from '../../bus.js';
import { t } from '../../i18n.js';
import { soundControls } from '../../ui/sound.js';
import { portRoamSurfaces } from '../port-yard.js';
import { name, placeSummary, stats } from '../readouts.js';
import { createStoryArt } from '../story-art.js';
import { ZONES } from '../world.js';
import { arrivalDiagnostics, createArrivalFraming, flightArchitecture } from './arrival.js';
import { loadRoamAsphalt } from './asphalt.js';
import { createRoamAudio } from './audio.js';
import { createRoamChase } from './chase.js';
import { createDrive, indexRoads, makeStops, roadSurfaceBelow, roadSurfaceHeight } from './drive.js';
import { createFlight } from './flight.js';
import { createJetGround } from './jet-ground.js';
import { createPromoCamera } from './promo-camera.js';
import { createTailThrust, flightThrust } from './propulsion.js';
import { createRoamReflection } from './reflection.js';
import { createRoamRoll } from './roll.js';
import { createRoamShops } from './shops.js';
import { createThrust } from './thrust.js';
import { loadRoamVehicle } from './vehicle.js';
import { buildRoamCar } from './visuals.js';
import { makeWarp, sampleWarp, WARP_MS } from './warp.js';
import './i18n.js';
import './roam.css';
import './chase.css';
import '../story-art.css';

const FOV = 54;
const ZERO_RCS = [0, 0, 0, 0];
// 包住本岸城区、港口和近岸桥头，远山、外海及远郊仅作夜景背景。
const FLIGHT_BOUNDS = { minX: -1690, maxX: 1580, minZ: -1660, maxZ: 1400 };
const keysByAction = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'], boost: ['ShiftLeft', 'ShiftRight'], lift: ['Space'], horn: ['KeyH'], roll: ['KeyR'],
};
const driveKeys = new Set(Object.values(keysByAction).flat());

function element(tag, className, parent) {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

export async function loadRoamAssets({ streets: wanted = true } = {}) {
  const replies = await Promise.allSettled([loadRoamVehicle(), loadRoamAsphalt(), 
    // 街景单独分块，只在进入漫游时加载。模型加载器由这里传入，避免两个分块共享模块而合并。
    wanted ? import('./streets/index.js').then(module => module.loadStreets(new GLTFLoader())) : null]);
  for (const reply of replies) if (reply.status === 'rejected') console.warn('漫游画质资源加载失败：', reply.reason);
  const [vehicle, asphalt, streets] = replies.map(reply => reply.status === 'fulfilled' ? reply.value : null);
  return { vehicle, asphalt, streets, dispose() { vehicle?.dispose(); asphalt?.dispose(); streets?.dispose(); } };
}

const warmedWorlds = new WeakSet();
export function warmRoamCity(scene, camera, engine, world) {
  if (warmedWorlds.has(world)) return;
  const { renderer, sceneTarget } = engine;
  const target = renderer.getRenderTarget(), { environment } = scene;
  scene.environment = world.appearance.roamEnvironment();
  renderer.setRenderTarget(sceneTarget);
  try {
    // 同时预热场所近、远档，避免首次穿梭编译反射版本，也避免卸载后仍轮询材质。
    renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(target);
    scene.environment = environment;
  }
  warmedWorlds.add(world);
}

function applyRoamLight(scene, engine, world) {
  const { renderer, bloom } = engine;
  const { environment, environmentIntensity } = scene;
  const exposure = renderer.toneMappingExposure;
  const bloomValues = [bloom.strength, bloom.radius, bloom.threshold];
  scene.environment = world.appearance.roamEnvironment();
  scene.environmentIntensity = .78;
  renderer.toneMappingExposure = 1.075;
  [bloom.strength, bloom.radius, bloom.threshold] = [.35, .4, .95];
  return () => {
    scene.environment = environment;
    scene.environmentIntensity = environmentIntensity;
    renderer.toneMappingExposure = exposure;
    [bloom.strength, bloom.radius, bloom.threshold] = bloomValues;
  };
}

export function createRoam({ scene, camera, engine, world, places, motion, readouts, canEnter, enter, exit,
  assets, net, chaseSession, openDetail }) {
  const { roads, clearance, roadMesh, streetLights, lightCount, shopLots, flightLots, heroTowers } = world.roamRoads();
  const index = indexRoads([...roads, ...portRoamSurfaces(places.dock.pos)]);
  const stops = makeStops(index, places, world.places, clearance);
  const drive = createDrive(index, stops, clearance);
  const frameArrival = createArrivalFraming(world.places, world.bridgeTops, clearance);
  const restoreLight = applyRoamLight(scene, engine, world);
  // 街景先于镜面和店面建立：两者都要读取替换后的楼体。
  const streets = assets.streets ? assets.streets.create({ scene, camera, engine, lots: shopLots }) : null;
  const obstacles = [...flightLots, ...(streets?.lots ?? []), ...flightArchitecture(world.places, heroTowers, world.bridgeTops)];
  const { c: [cbdX, cbdZ], r: cbdRadius } = ZONES.cbd;
  const ceiling = obstacles.reduce((top, lot) => (lot.x - cbdX) ** 2 + (lot.z - cbdZ) ** 2 <= cbdRadius ** 2
    ? Math.max(top, (lot.y ?? 0) + lot.h) : top, 0) + 24;
  const flight = createFlight({ graph: index, lots: obstacles, ceiling, bounds: FLIGHT_BOUNDS, clearance });
  const roll = createRoamRoll(), tail = createTailThrust();
  const promoCamera = createPromoCamera(document.documentElement.dataset.promoCapture === '');
  const reflection = assets.asphalt ? createRoamReflection({
    scene, camera, engine, streetLights, lightCount, places: world.places, streets,
  }) : null;
  assets.asphalt?.mount(roadMesh, reflection.uniforms, streets);
  const car = buildRoamCar(scene, assets.vehicle);
  const plumes = createThrust({ car: car.group });
  const jetGround = createJetGround({ scene });
  const audio = createRoamAudio({ getOutput: unlock => soundControls?.citySfxOutput(unlock) });
  // 镜面初始化在店面之前，只复用已存在的城市光源和外墙。
  const shops = createRoamShops({ scene, roads, lots: shopLots, clearance, places: world.places, skip: streets?.covers });
  const zoom = engine.grade.uniforms.zoom;
  const origin = { position: camera.position.clone(), quaternion: camera.quaternion.clone(),
    near: camera.near, far: camera.far, fov: camera.fov, zoom: zoom.value };
  const root = element('section', 'roam-hud', document.body);
  root.tabIndex = -1;
  const paintWarp = makeWarp(root);
  const quiet = () => motion.matches || scene.userData.disableMSAA || engine.degraded;
  const hunt = createRoamChase({ root, net, session: chaseSession, stops, camera, audio, quiet, openDetail,
    festive: () => world.seasonStreetEffects });
  const header = element('header', 'roam-header', root);
  const mode = element('span', 'roam-mode roam-glass', header);
  const departureArt = createStoryArt('roam');
  if (departureArt) {
    departureArt.button.classList.add('roam-departure');
    root.append(departureArt.button);
  }
  const station = element('aside', 'roam-station roam-glass', root);
  station.setAttribute('aria-live', 'polite');
  const stationName = element('strong', '', station);
  const stationLine = element('span', '', station);
  const footer = element('div', 'roam-console', root);
  const gauge = element('div', 'roam-gauge roam-glass', footer);
  const speed = element('output', '', gauge);
  speed.setAttribute('aria-live', 'off');
  const unit = element('span', '', gauge);
  unit.textContent = 'km/h';
  const altimeter = element('span', 'roam-altitude', gauge);
  const altLabel = element('span', '', altimeter);
  const altitude = element('output', '', altimeter);
  altitude.setAttribute('aria-live', 'off');
  element('span', '', altimeter).textContent = 'm';
  altimeter.hidden = true;
  const junction = element('p', 'roam-junction roam-glass', footer);
  junction.hidden = true;
  junction.setAttribute('role', 'status');
  const hint = element('p', 'roam-keys roam-glass', footer);
  // 车模按 CC BY 4.0 署名：作品名、作者、许可链接，并注明已修改。
  const credit = element('small', 'roam-credit', root);
  const creditLead = document.createTextNode('');
  const creditLink = (href, text) => {
    const link = element('a', '', credit);
    Object.assign(link, { href, target: '_blank', rel: 'noopener noreferrer', textContent: text });
    return link;
  };
  credit.append(creditLead);
  creditLink('https://sketchfab.com/3d-models/tesla-roadster-2020-1fbf29e297bd4a17ac39a00a378441d8', 'Tesla Roadster 2020');
  const creditBy = document.createTextNode('');
  credit.append(creditBy);
  creditLink('https://sketchfab.com/metarex.4d', 'metarex.4d');
  credit.append(document.createTextNode(' · '));
  creditLink('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0');
  const creditNote = document.createTextNode('');
  credit.append(creditNote);
  const driveLabel = document.createTextNode('');
  const boostLabel = document.createTextNode('');
  const liftLabel = document.createTextNode('');
  const rollLabel = document.createTextNode('');
  const hornLabel = document.createTextNode('');
  const chaseLabel = document.createTextNode('');
  const flightHint = element('span', 'roam-flight-hint', hint);
  const diveLabel = document.createTextNode('');
  const cap = (key, parent) => { element('kbd', '', parent).textContent = key; };
  const groundHint = element('span', '', hint);
  cap('WASD / ↑ ↓ ← →', groundHint);
  groundHint.append(driveLabel);
  cap('W / A D', flightHint);
  const flightDriveLabel = document.createTextNode('');
  flightHint.append(flightDriveLabel);
  cap('S', flightHint);
  flightHint.append(diveLabel);
  flightHint.hidden = true;
  cap('Shift', hint);
  hint.append(boostLabel);
  const spaceKey = element('kbd', '', hint);
  hint.append(liftLabel);
  cap('R', hint);
  hint.append(rollLabel);
  cap('H', hint);
  hint.append(hornLabel);
  cap('G', hint);
  hint.append(chaseLabel);

  function button(parent, label, key, action, className = '') {
    const node = element('button', 'roam-glass ' + className, parent);
    node.type = 'button';
    const text = document.createTextNode('');
    node.append(text);
    if (key) {
      cap(key, node);
      node.lastElementChild.setAttribute('aria-hidden', 'true');
      node.setAttribute('aria-keyshortcuts', key === 'Esc' ? 'Escape' : key);
    }
    node.onclick = action;
    return { node, localize: (params) => {
      const localized = t(label, params);
      if (text.nodeValue !== localized) text.nodeValue = localized;
    } };
  }
  const back = button(header, 'roamBack', 'Esc', exit);
  const next = button(footer, 'roamNext', 'N', nextStop);
  next.node.classList.add('roam-next');
  const enterButton = button(station, 'roamEnter', '', enterStop, 'roam-enter');
  const keys = new Set(), events = new AbortController();
  const eye = new Vector3(), target = new Vector3(), aim = new Vector3(), previousCar = new Vector3(), viewOffset = new Vector3();
  let stopIndex = 0, warp, amount = 0, nextHud = 0, selected, cameraFov = FOV, arrival, framedStop;
  const nextIndex = () => (stopIndex + 1) % stops.length;
  let arrivalHold = Infinity;
  let cameraHeading = 0;
  let landingTime = 0, liftBlocked = false, diveBlocked = false;
  let flightAge = 0, time = 0, landingPower = 0, listening = true;
  let jets = { thrust: 0, lift: 0, rcs: ZERO_RCS };
  const unitPower = value => Math.max(0, Math.min(1, value));

  camera.near = .35;
  camera.far = 5200;
  document.body.classList.add('city-roaming');

  function localize() {
    const flying = Boolean(flight.state);
    mode.textContent = t(warp ? 'roamWarp' : flying ? 'roamFlight' : 'roamMode');
    groundHint.hidden = flying;
    flightHint.hidden = !flying;
    driveLabel.nodeValue = ' ' + t('roamDrive');
    boostLabel.nodeValue = ' ' + t('roamBoost');
    spaceKey.textContent = t('roamSpace');
    liftLabel.nodeValue = ' ' + t(flying ? 'roamClimb' : 'roamTakeoff');
    rollLabel.nodeValue = ' ' + t('roamRoll');
    hornLabel.nodeValue = ' ' + t('roamHorn');
    chaseLabel.nodeValue = ' ' + t(hunt.enabled ? 'chaseOn' : 'chaseOff');
    diveLabel.nodeValue = ' ' + t('roamDive');
    flightDriveLabel.nodeValue = ' ' + t('roamSteer');
    altLabel.textContent = t('roamAltitude');
    creditLead.nodeValue = t('roamCreditLead');
    creditBy.nodeValue = ' ' + t('roamCreditBy') + ' ';
    creditNote.nodeValue = t('roamCreditNote');
    for (const item of [back, enterButton]) item.localize();
    departureArt?.localize();
    localizeNext();
    nextHud = 0;
  }
  function localizeNext() {
    next.localize({ place: name(stops[warp?.destination ?? nextIndex()].id) });
  }
  const offLang = bus.on('lang', () => { localize(); shops.localize(); });

  function nextStop(event) {
    if (warp) return;
    departureArt?.button.remove();
    warp = { start: performance.now(), destination: nextIndex(), arrived: false, reduced: motion.matches };
    hunt.beginWarp(stops[warp.destination].id, warp.start);
    liftBlocked = keys.has('Space');
    roll.reset();
    tail.reset();
    plumes.reset();
    audio.stop();
    if (event?.isTrusted) audio.engage();
    audio.warp();
    jetGround.reset();
    selected = null;
    station.hidden = true;
    next.node.disabled = true;
    root.focus({ preventScroll: true });
    localize();
  }

  function enterStop() {
    if (selected && !warp && !flight.state && canEnter(selected.id)) enter(selected.id);
  }

  function handleKey(event) {
    const { code, repeat, type } = event;
    if (code === 'Space' && !keys.has(code) && event.target instanceof HTMLButtonElement) return;
    if (driveKeys.has(code)) {
      if (type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (type === 'keyup') {
        keys.delete(code);
        if (code === 'KeyH') audio.horn(false);
        if (code === 'Space') liftBlocked = false;
        if (!pressed('back')) diveBlocked = false;
      } else {
        departureArt?.button.remove();
        keys.add(code);
        if (code === 'Space' && warp) liftBlocked = true;
        if (!repeat && !warp) {
          if (event.isTrusted) audio.engage();
          if (['forward', 'back', 'boost'].some(action => keysByAction[action].includes(code))) hunt.dismiss();
          if (code === 'KeyH') audio.horn(true);
          if (code === 'KeyR') {
            const air = flight.state;
            const clearance = air ? air.y - roadSurfaceBelow(index, air.point, air.y) : 0;
            if (roll.start({ air, clearance, steer: pressed('right') - pressed('left') })) audio.roll();
          }
        }
      }
      return;
    }
    if (type !== 'keydown' || !['Escape', 'KeyN', 'KeyG', 'Enter'].includes(code)) return;
    if (code === 'Enter' && event.target instanceof HTMLButtonElement && event.target !== enterButton.node) return;
    if (code === 'KeyG' && (event.metaKey || event.ctrlKey || event.altKey)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (repeat) return;
    if (code === 'Escape') exit();
    if (code === 'KeyN') nextStop(event);
    if (code === 'KeyG') { hunt.toggle(performance.now()); localize(); }
    if (code === 'Enter') enterStop();
  }
  const on = { capture: true, signal: events.signal };
  window.addEventListener('keydown', handleKey, on);
  window.addEventListener('keyup', handleKey, on);
  const releaseKeys = () => { keys.clear(); liftBlocked = diveBlocked = false; listening = false; audio.stop(); };
  window.addEventListener('blur', releaseKeys, on);
  window.addEventListener('focus', () => { listening = true; }, on);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseKeys();
    else listening = document.hasFocus();
  }, on);
  document.getElementById('soundBtn')?.addEventListener('click', () => root.focus({ preventScroll: true }), { signal: events.signal });
  const pressed = action => Number(keysByAction[action].some(key => keys.has(key)));

  function chase(dt, frame, immediate = false, altitude = 0) {
    const air = flight.state, pose = air ?? drive;
    const smoothing = immediate ? 1 : 1 - Math.exp(-dt * 8.5);
    const headingDiff = pose.heading - cameraHeading;
    cameraHeading += Math.atan2(Math.sin(headingDiff), Math.cos(headingDiff)) * smoothing;
    const [x, z] = pose.point;
    const dx = Math.sin(cameraHeading), dz = Math.cos(cameraHeading);
    const height = pose.y;
    const elevated = air ? Math.min(1, air.alt / 235) : 0;
    const airborne = air ? Math.min(1, air.alt / 14) : 0;
    // 起降时稍抬高取景范围，让车底喷口和地面尘环留在车身下方。
    const groundView = motion.matches ? 0 : air ? Math.min(1, flightAge * 16) * (1 - Math.min(1, altitude / 8)) : landingTime / .42;
    const distance = 9.9 + 1.8 * amount + (frame?.dolly ?? 0) + 1.9 * airborne + 3.2 * elevated + 2.2 * groundView;
    const nudge = !motion.matches && landingTime > 0 ? .38 * Math.sin(landingTime * Math.PI / .42) : 0;
    const pitch = !motion.matches ? air?.pitch ?? 0 : 0;
    eye.set(x - dx * distance + dz * 2.5 * groundView, height + 4.95 - 1.7 * (streets?.near() ?? 0) + 3.3 * elevated - 2.2 * pitch - nudge,
      z - dz * distance - dx * 2.5 * groundView);
    aim.set(x + dx * 22, height + 1.25 - .85 * airborne - 11 * elevated + pitch * 5 - 6.6 * groundView, z + dz * 22);
    const promoView = !warp && promoCamera?.sample(dt, Boolean(air), Boolean(roll.state));
    if (promoView) {
      const { side, forward, height: lift, lead, targetHeight } = promoView;
      eye.set(x + dx * forward + dz * side, height + lift, z + dz * forward - dx * side);
      aim.set(x + dx * lead, height + targetHeight, z + dz * lead);
    }
    if (arrival && !promoView) {
      eye.copy(arrival.view.eye);
      aim.copy(arrival.view.target);
      if (frame?.dolly) eye.addScaledVector(viewOffset.subVectors(eye, aim).normalize(), frame.dolly);
    } else if (!immediate) {
      // 平滑转角与镜头相对座驾的偏移。跟随前进量，避免高速时车身被落在远处。
      const moveX = x - previousCar.x, moveZ = z - previousCar.z;
      camera.position.x += moveX;
      camera.position.z += moveZ;
      target.x += moveX;
      target.z += moveZ;
      if (air) {
        camera.position.y += height - previousCar.y;
        target.y += height - previousCar.y;
      }
    }
    previousCar.set(x, height, z);
    camera.position.lerp(eye, smoothing);
    if (air || promoView) camera.position.fromArray(flight.cameraPosition([x, height + 1.4, z], camera.position.toArray()));
    target.lerp(aim, smoothing);
    if (frame?.shakeX || frame?.shakeY) {
      aim.copy(target);
      aim.x += dz * frame.shakeX;
      aim.y += frame.shakeY;
      aim.z -= dx * frame.shakeX;
      camera.lookAt(aim);
    } else camera.lookAt(target);
    const baseFov = promoView?.fov ?? arrival?.view.fov ?? FOV + 6 * airborne;
    cameraFov += (Math.min(111, baseFov + 11 * amount + 27 * (frame?.rush ?? 0)) - cameraFov)
      * (immediate ? 1 : 1 - Math.exp(-dt * (frame ? 22 : 10)));
    camera.fov = cameraFov;
    // 近裁剪面随飞行高度后移：铺装、草地与路面只差几厘米，固定 0.35 米时高空深度精度不够会闪烁。
    // 镜头离车身至少约 8 米，2.4 米以内不会切到车。
    camera.near = air ? Math.min(promoView ? .9 : 2.4, .35 + air.alt * .012) : .35;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function park(index, now, departure = false) {
    flight.reset();
    roll.reset();
    tail.reset();
    landingTime = landingPower = flightAge = 0;
    plumes.reset();
    jetGround.reset();
    stopIndex = index;
    const stop = stops[index];
    arrival = null;
    if (departure) {
      // 首次上车顺着东侧放射路起步，开出体育场后有一段连续主路可试加速。
      const approach = makeStopsForDeparture();
      drive.reset(approach ? { ...stop, ...approach } : stop);
    } else {
      const view = frameArrival(stop, camera.aspect);
      arrival = { view, stop, aspect: camera.aspect };
      drive.reset(stop, view.heading);
    }
    arrivalHold = now + 180;
    car.reset();
    car.update(drive);
    cameraHeading = drive.heading;
    chase(0, null, true);
  }

  function makeStopsForDeparture() {
    const segment = index.nearby([227, 7]).find(({ road }) => road.name === 'stub' && road.pts.some(([x]) => x > 250));
    if (!segment) return null;
    const point = segment.a.map((value, axis) => value + (segment.b[axis] - value) * .32);
    return { point, road: segment.road, heading: Math.PI / 2, y: 0 };
  }

  function paintHud(now) {
    if (now < nextHud) return;
    nextHud = now + 110;
    const air = flight.state;
    const reading = Math.round(Math.abs((air ?? drive).speed) * 3.6);
    speed.value = String(reading);
    speed.setAttribute('aria-label', t('roamSpeed', { n: reading }));
    altimeter.hidden = !air || Boolean(warp);
    if (air) {
      const metres = Math.round(air.alt);
      altitude.value = String(metres);
      altitude.setAttribute('aria-label', t('roamHeightReading', { n: metres }));
    }
    const choices = warp || arrival || air ? null : drive.junction;
    junction.hidden = !choices;
    hint.hidden = Boolean(choices);
    if (choices) {
      const arrows = [choices.left && '←', choices.right && '→'].filter(Boolean).join('  ');
      const label = t('roamJunction', { arrows });
      if (junction.textContent !== label) junction.textContent = label;
    }
    const stop = air ? null : drive.near;
    if (stop) stopIndex = stops.findIndex(item => item.id === stop.id);
    localizeNext();
    selected = warp ? null : stop;
    station.hidden = !selected;
    if (!selected) return;
    const data = readouts();
    const label = name(selected.id);
    const line = selected.id === 'clock' && !data.feed?.head
      ? t('cityNow_clock', { height: '—' }) : placeSummary(selected.place, data) || stats();
    if (stationName.textContent !== label) stationName.textContent = label;
    if (stationLine.textContent !== line) stationLine.textContent = line;
    station.dataset.place = selected.id;
    enterButton.node.hidden = !canEnter(selected.id);
  }

  park(0, performance.now(), true);
  assets.asphalt?.update(drive.point, drive.heading);
  reflection?.update(drive);
  shops.update(drive.point, 0);
  localize();
  paintHud(performance.now());
  root.focus({ preventScroll: true });
  const api = {
    weather(wetness) { reflection?.weather(wetness); streets?.weather(wetness); assets.vehicle?.weather(wetness); },
    acceptsChase: (entry, now) => !warp && hunt.accepts(entry, now),
    offerChase: (entry, now, landing) => !warp && hunt.offer(entry, now, flight.state ?? drive, landing),
    paintChase: hunt.paint,
    debugChaseMove(id, { heading, altitude = 0, offset } = {}) {
      const index = stops.findIndex(stop => stop.id === id);
      if (warp || index < 0) return false;
      park(index, performance.now());
      if (heading != null || altitude || offset) {
        const stop = stops[index];
        const point = offset ? stop.point.map((coord, axis) => coord + offset[axis]) : stop.point;
        arrival = null;
        drive.reset({ ...stop, point }, heading ?? drive.heading);
        framedStop = stop;
        const air = altitude && flight.launch(drive);
        if (air) { air.y += altitude; air.alt = altitude; air.airborne = true; }
        cameraHeading = drive.heading;
        car.update(air || drive, 0, air || undefined);
        chase(0, null, true, altitude);
        localize();
      }
      return true;
    },
    update(dt, now) {
      dt *= hunt.frameScale(now);
      time += dt;
      landingTime = Math.max(0, landingTime - dt);
      landingPower = Math.max(0, landingPower - dt * 2.5);
      const previous = flight.state ?? drive;
      const previousSpeed = Math.abs(previous.speed), previousHeading = previous.heading;
      const forward = pressed('forward'), reverse = pressed('back');
      const steer = pressed('right') - pressed('left');
      const lift = !liftBlocked && pressed('lift'), boost = pressed('boost');
      const powered = Boolean((forward || boost) && !reverse);
      let impact = 0;
      let frame;
      if (warp) {
        frame = sampleWarp(now - warp.start, warp.reduced);
        warp.elapsed = frame.elapsed;
        if (frame.arrive && !warp.arrived) {
          warp.arrived = true;
          park(warp.destination, now);
          hunt.arriveWarp(now, Math.max(now, warp.start + WARP_MS));
        }
        if (frame.done) {
          warp = null;
          next.node.disabled = false;
          paintWarp(null);
          localize();
        } else {
          paintWarp(frame);
        }
      } else if (now >= arrivalHold) {
        const throttle = Number(forward || (boost && !reverse)) - Number(!diveBlocked && reverse);
        if (!flight.state && lift && flight.launch(drive)) {
          arrival = framedStop = null;
          flightAge = 0;
          localize();
        }
        if (flight.state) {
          flightAge += dt;
          const air = flight.step(dt, { lift, throttle: forward, steer, boost, dive: reverse, rolling: Boolean(roll.state) });
          if (air.landed) {
            drive.land(air.landed, air.speed);
            impact = air.landed.impact;
            landingPower = unitPower(impact / 6);
            flight.reset();
            roll.reset();
            landingTime = .42;
            diveBlocked = Boolean(reverse);
            liftBlocked = Boolean(lift);
            localize();
          }
        } else {
          if (throttle || steer) arrival = framedStop = null;
          drive.update(dt, throttle, steer, boost);
          if (!arrival && !throttle && !steer && drive.near && drive.near !== framedStop && Math.abs(drive.speed) < .1 &&
            Math.hypot(drive.point[0] - drive.near.point[0], drive.point[1] - drive.near.point[1]) <= 4) {
            framedStop = drive.near;
            const stop = { ...drive.near, point: drive.point, y: drive.y };
            const view = frameArrival(stop, camera.aspect, drive.heading);
            if (!view.blocked) arrival = { view, stop, aspect: camera.aspect };
          }
        }
      }
      if (arrival && arrival.aspect !== camera.aspect) {
        arrival.aspect = camera.aspect;
        arrival.view = frameArrival(arrival.stop, camera.aspect, drive.heading);
      }

      const air = flight.state, pose = air ?? drive;
      const boosting = Boolean(!warp && now >= arrivalHold && (air ? air.boosting : boost && powered));
      const boostDetails = !quiet();
      const boostStrength = Math.max(0, Math.min(1, (pose.speed - 19) / 40));
      amount += ((boosting && boostDetails ? boostStrength : 0) - amount) * (1 - Math.exp(-dt * 9));
      root.toggleAttribute('data-boost', boosting);
      zoom.value = amount * .83 + (frame?.rush ?? 0) * .44;
      roll.update(dt);
      const rotation = roll.state;
      car.update(pose, dt, air, impact, rotation?.angle ?? 0);
      const speed = Math.abs(pose.speed);
      const acceleration = dt > 0 && !impact ? (speed - previousSpeed) / dt : 0;
      const groundHeight = air && air.y < 80 ? roadSurfaceBelow(index, air.point, air.y) : roadSurfaceHeight(drive);
      const altitude = air ? Math.max(0, air.y - groundHeight) : 0;
      const firing = Boolean(!warp && air && lift && !reverse);
      const landingLift = air?.landingLift ?? 0;
      const rollLift = air?.rollLift ?? 0;
      jets = air && !warp ? flightThrust({ age: flightAge, firing, boosting: boosting && boostDetails,
        steer: altitude > .4 ? steer : 0, strafe: rotation?.strafe ?? 0,
        verticalSpeed: air.verticalSpeed, landingLift }) : { thrust: 0, lift: 0, rcs: ZERO_RCS };
      if (!warp) jets.lift = Math.max(jets.lift, unitPower(rollLift * 1.4));
      const exhaust = tail.update(dt, !warp ? { speed, throttle: powered, acceleration,
        boost: boosting, boostDetails, flightPower: jets.thrust } : undefined);
      jets.thrust = exhaust.strength;
      const boostGlow = plumes.update({ ...jets, liftClip: altitude + .16, time, dt, boost: boosting, boostDetails });
      jetGround.update(dt, { point: pose.point, height: groundHeight, altitude, heading: pose.heading,
        lift: jets.lift, boost: boostGlow, touchdown: impact > 0, impact, landing: landingPower });
      if (!warp && listening) {
        const angle = pose.heading - previousHeading;
        const tireSlip = !air && !impact && dt > 0 ? unitPower(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * speed / (dt * 60)) : 0;
        audio.update(dt, { mode: air ? 'ascent' : 'drive', speedKmh: speed * 3.6,
          throttle: Number(forward || boosting), brake: Number(reverse || acceleration < -4), jet: firing, tireSlip,
          lift: Math.max(Number(firing), Math.max(...jets.rcs) * .45, Math.max(landingLift, rollLift) * .60),
          boost: exhaust.sound, accel: unitPower(acceleration / 34) });
        if (impact > 0) audio.landing(landingPower);
      }
      assets.asphalt?.update(pose.point, pose.heading);
      reflection?.update(drive, !air);
      shops.update(pose.point, air?.y ?? 0);
      chase(dt, frame, false, altitude);
      hunt.update(now, pose, Boolean(air), Boolean(warp));
      paintHud(now);
    },
    snapshot() {
      const air = flight.state, pose = air ?? drive;
      return { point: [...pose.point], heading: pose.heading, speed: pose.speed, camera: camera.position.toArray(),
        cameraBank: camera.matrixWorld.elements[1], roll: roll.state,
        fov: camera.fov, near: selected?.id, stop: stops[stopIndex]?.id, warping: Boolean(warp),
        warpProgress: warp && (warp.elapsed ?? 0) / WARP_MS, stats: engine.stats(),
        junction: drive.junction ?? null, assets: { vehicle: Boolean(assets.vehicle), asphalt: Boolean(assets.asphalt) },
        reflection: reflection?.stats(), streets: streets?.stats(),
        flight: air && { altitude: air.alt, y: air.y, ceiling, pitch: air.pitch, verticalSpeed: air.verticalSpeed, hit: air.hit, hits: air.hits },
        landing: landingTime > 0, suspension: car.suspension, shops: shops.stats(), lod: world.lodStats(),
        propulsion: { ...jets, ground: jetGround.snapshot(), audio: audio.snapshot() },
        ...(promoCamera && { cameraPreset: promoCamera.preset }),
        chase: hunt.snapshot(performance.now()),
        framing: arrival && arrivalDiagnostics(arrival.view, camera) };
    },
    dispose() {
      if (promoCamera) {
        delete window.__debug.promoCamera;
        delete window.__debug.promoRoam;
      }
      hunt.cancel(performance.now());
      events.abort();
      offLang();
      root.remove();
      document.body.classList.remove('city-roaming');
      plumes.dispose();
      jetGround.dispose();
      audio.dispose();
      shops.dispose();
      car.dispose();
      streets?.dispose();
      assets.dispose();
      reflection?.dispose();
      restoreLight();
      camera.position.copy(origin.position);
      camera.quaternion.copy(origin.quaternion);
      camera.near = origin.near;
      camera.far = origin.far;
      camera.fov = origin.fov;
      zoom.value = origin.zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
  if (promoCamera) {
    window.__debug.promoCamera = promoCamera.select;
    window.__debug.promoRoam = api.snapshot;
  }
  return api;
}
