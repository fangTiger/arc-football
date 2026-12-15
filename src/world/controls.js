import { MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Ray, RingGeometry, Vector3 } from 'three';
import { DISTRICTS } from './catalog.js';
import { PORT } from './world.js';
import { aimPointerRay, canIdleOrbit, createNavigation, idleOrbitAngle } from './navigation.js';

// 悬停城区时光环圈住的实体范围；没写的城区按成员场所外扩。
const DISTRICT_AREA = { harbor: PORT };

export const OVERVIEW = { pos: [1150, 1550, 1800], target: [-180, 0, -330], fov: 47 };
export const FLY = { minDur: 1.2, maxDur: 1.8, durPerM: 1 / 5000, liftK: .28, liftMin: 120, liftMax: 900,
  blur: .27, vig: .25, nearK: .3, nearMax: 250, tvSpeed: .35, pause: 3 };

const FRAME = { stadium: [30, 500], clock: [40, 560] };
const APPROACH = {
  lending: [[28, 62, 120], [14, 17, 9], 43],
  council: [[-30, 55, 118], [15, 22, 13], 43],
  // 从左前方略抬高机位，绕开右侧沿街楼，露出门厅、台阶和屋顶信标。
  agents: [[-33, 75, 126], [14, 25, 0], 43],
  cinema: [[32, 59, 150], [11, 19, 12], 45],
  // 沿柱廊东南侧街口避开近处楼体，收进台阶、展墙和灯笼厅。
  gallery: [[35, 74, 122], [13, 15, 25], 43],
  // 取景从前广场到屋顶灯环，主体偏左给介绍卡留出空间。
  arcade: [[17, 58, 117], [14, 17, 1], 43],
  // 从发射圈前方同时收进左侧火箭、塔顶和右边机库。
  launchpad: [[27, 56, 135], [15, 20, 0], 43],
  // 向东偏转，同时看到独立的龙门吊和锯齿屋顶的暖光窗。
  workshop: [[53, 60, 148], [23, 21, 9], 43],
  // 越过箱垛看双塔、门下通道和登记厅，门楼置于介绍卡左侧。
  dock: [[-4, 77, 151], [34, 19, 0], 43],
  fx: [[3, 127, 192], [23, 24, 21], 43],
  bazaar: [[39, 75, 144], [19, 12, 10], 43],
  // 从前上方同时收进门阶、两层拱窗和屋顶钥匙，向右偏置取景中心。
  keys: [[18, 70, 136], [11, 17, 11], 43],
  // 沿巷口往里看，抬高机位越过横梁看到售货墙和巷尾主机塔。
  vending: [[61, 84, 228], [16.5, 17, -1], 43],
  // 从东南侧街口绕过沿街楼体，收进八角铺装和穹顶。
  newsstand: [[54, 43, 76], [9, 8, 0], 43],
  // 从东南侧收进石阶、双层拱窗和塔亭，右侧留给介绍卡。
  post: [[33, 58, 138], [12, 21, 1], 43],
  // 焦点落在塔身中段，把台阶和穹顶尖一同收入画面。
  gold: [[-16, 91, 163], [11, 26, 8], 44],
  apartments: [[26, 78, 169], [9, 36, 9], 44],
  // 交易所：从左前方同时收进转角幕墙、入口广场与错层楼冠，右侧留给介绍卡。
  exchange: [[-206, 245, 318], [41, 110, 0], 51],
  vault: [[12, 56, 123], [14, 20, 5], 43],
  // 抬高并后移厂区镜头，门卫岗与对街的人行道一并入画。
  mint: [[24, 102, 145], [20, 20, 10], 43],
};
// 窄屏可用横幅较小，保留宽取景机位以收进前庭和建筑两翼。
const NARROW_APPROACH = {
  exchange: [[-202, 254, 405], [26, 105, 1], 51],
  fx: [[-10, 139, 205], [31, 20, 23], 47],
  gallery: [[35, 184, 213], [14.5, 15, 20], 43],
  launchpad: [[30, 109, 287], [16.8, 17, 3], 43],
  workshop: [[38, 128, 277], [19, 17, 4], 43],
  dock: [[42, 197, 358], [28, 18, 6], 43],
};
// 手机把介绍卡放在下方，镜头朝向前庭外缘，把地标留在画面上半部。
const DRAWER_APPROACH = {
  vault: [[4, 105, 151], [0, 1, 46], 68],
  mint: [[8, 149, 193], [0, 4, 58], 76],
  lending: [[9, 111, 156], [0, 1, 44], 72],
  fx: [[-24, 168, 218], [-5, 2, 84], 85],
  exchange: [[-190, 310, 430], [-46, 52, 105], 85],
};
const TOUR = [
  ['stadium', { pos: [420, 330, 560], target: [0, 15, 0], fov: 38 }],
  ['finance', { pos: [-875, 745, -105], target: [-913, 37, -382], fov: 38 }],
  ['bridge', { pos: [260, 300, -640], target: [-260, 60, -1320], fov: 38 }],
  ['market', { pos: [1420, 430, 720], target: [900, 0, 120], fov: 38 }],
  ['arcade'],
];
const ease = u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
const vector = a => new Vector3(...a);
const ORBIT_AXIS = new Vector3(0, 1, 0);

export function createCityControls({ camera, scene, engine, hud, places, go, low, motion, closeLookup, pickSpectacle, pickSeason, hintVenue }) {
  const dom = engine.renderer.domElement;
  const reduced = motion.matches;
  // 自动验收默认固定机位，专门的环绕用例可配置闲置阈值。
  const orbitWait = window.__cityE2E?.idleOrbitMs;
  const orbitEnabled = !window.__cityE2E || Number.isFinite(orbitWait) && orbitWait >= 0;
  const controls = createNavigation(camera, dom, FLY.tvSpeed);
  const ring = new Mesh(new RingGeometry(.91, 1, 64).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#8fe3ff', transparent: true, opacity: .8, depthWrite: false, fog: false }));
  ring.visible = false;
  scene.add(ring);
  const bridge = places.bridge;
  const bridgePick = new Mesh(new PlaneGeometry(130, 1070).rotateX(-Math.PI / 2), new MeshBasicMaterial());
  bridgePick.position.copy(bridge.base).add(new Vector3(0, 24, -240));
  bridgePick.updateMatrixWorld();
  bridgePick.userData.place = bridge;
  const groups = [bridgePick];
  for (const p of Object.values(places)) {
    if (!p.group) continue;
    p.group.userData.place = p;
    groups.push(p.group);
  }

  const raycaster = { ray: new Ray(), near: camera.near, far: camera.far };
  const hits = [];
  const scratch = new Vector3(), lo = vector([-2400, 0, -1500]), hi = vector([2200, 160, 1700]);
  let district, hoveredDistrict, labelPlace, hovered, pendingEscape, hoveredSeason;
  let listeners, lastInput = performance.now(), focus, flight, tour, pointer, down, frame = 0, locked = false;
  const overview = low ? { pos: [260, 1810, 2180], target: [-85, 0, -270], fov: 55 } : OVERVIEW;
  const heldPointers = new Set(), heldKeys = new Set();
  let touchHeld = false;
  const canEnter = place => place && place.id !== 'clock' && place.status !== 'planned';

  function pick(x, y) {
    aimPointerRay(raycaster.ray, { x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, camera);
    raycaster.near = camera.near;
    hits.length = 0;
    for (const group of groups) group.traverseVisible(object => {
      if (object.isMesh && !object.userData.bigGlow && (object.material?.depthWrite !== false || object.userData.pickable)) {
        object.raycast(raycaster, hits);
      }
    });
    const hit = hits.reduce((best, current) => !best || current.distance < best.distance ? current : best, null);
    // 大事件光柱优先：雪橇礼物会落在光柱处，先命中光柱才能保留原有的事件悬停卡和聚焦。
    const spectacle = pickSpectacle?.(raycaster, hit?.distance ?? Infinity);
    if (spectacle) return { place: places[spectacle], spectacle: true };
    // 季节地标在控制器启动后才挂载，不能缓存到常设建筑批次。
    const house = places['xmas-house'];
    if (house?.pick(raycaster.ray, hit?.distance ?? Infinity)) return { open: house.enter, season: house };
    const open = pickSeason?.(raycaster.ray, hit?.distance ?? Infinity);
    if (open) return { open };
    for (let object = hit?.object; object; object = object.parent) {
      if (object.userData.place) return { place: object.userData.place };
    }
    return null;
  }

  function showHover(place, at, grace, spectacle = false, season) {
    if (hoveredSeason !== season) {
      hoveredSeason?.hover(null);
      hoveredSeason = season;
      season?.hover(at);
    }
    hintVenue?.(!spectacle && canEnter(place) ? place.id : null);
    hovered = place;
    hoveredDistrict = null;
    ring.visible = Boolean(place);
    dom.style.cursor = place && !labelPlace ? 'pointer' : '';
    if (place) {
      const radius = place.id === 'stadium' ? 150 : (place.clear || 60) * 1.3;
      ring.position.copy(place.base).setY(place.id === 'clock' ? 2.4 : 1.2);
      ring.material.color.set(place.id === 'clock' ? '#c6f6ff' : '#8fe3ff');
      ring.material.opacity = place.id === 'clock' ? 1 : .8;
      ring.scale.set(place.id === 'stadium' ? radius * 1.3 : radius, 1, radius);
    }
    hud.hover(place, at, !spectacle && !low && place === focus && canEnter(place), grace);
  }

  function clearHover(grace) {
    labelPlace = null;
    showHover(null, undefined, grace);
  }

  function hoverLabel(place, event) {
    if (locked || flight || hud.tv()) return;
    if (!place && !labelPlace) return;
    pointer = null;
    labelPlace = place;
    showHover(place, event, true);
  }

  function hoverDistrict(id) {
    if (locked || flight || hud.tv() || (!id && !hoveredDistrict)) return;
    pointer = null;
    clearHover();
    if (!id) return;
    const area = DISTRICT_AREA[id];
    if (area) {
      // 有实体范围的城区只圈自身：港口区的成员（跨链桥、灯塔）一东一西相距很远，按成员外扩会罩住整片海湾。
      const { x0, x1, z0, z1 } = area;
      ring.position.set((x0 + x1) / 2, 2, (z0 + z1) / 2);
      ring.scale.set((x1 - x0) * .55 + 30, 1, (z1 - z0) * .55 + 30);
    } else {
      const members = Object.values(places).filter(place => place.district === id).map(place => place.base);
      const xs = members.map(point => point.x), zs = members.map(point => point.z);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      ring.position.set((x0 + x1) / 2, 2, (z0 + z1) / 2);
      ring.scale.set((x1 - x0) * .65 + 120, 1, (z1 - z0) * .65 + 120);
    }
    ring.material.color.set(DISTRICTS[id].color);
    ring.material.opacity = .42;
    ring.visible = true;
    hoveredDistrict = id;
  }

  function stopTour() {
    tour = null;
    hud.touring(false);
  }

  function resetIdle() {
    lastInput = performance.now();
  }

  function clearHeldInput() {
    controls.stop();
    heldPointers.clear();
    heldKeys.clear();
    touchHeld = false;
    down = null;
    resetIdle();
  }

  function markInput() {
    resetIdle();
    controls.autoRotate = false;
    stopTour();
  }

  function select(id, options) {
    if (locked) return;
    markInput();
    // 体育场与其他场所一致：第一次点击先聚焦并弹出介绍卡，再点一次或点“进入比赛”才进场。
    if (id == null && district) {
      district = null;
      flyTo(overview, null);
    } else go('map', { ...options, focus: id });
  }

  function pickPlace(id) {
    if (locked || hud.tv()) return;
    if (!low && id === (flight ? flight.id : focus?.id)) enterPlace(id);
    else if (!flight) select(id);
  }

  function enterPlace(id, approach = false) {
    if (locked || hud.tv() || !canEnter(places[id])) return;
    markInput();
    if (approach && (flight ? flight.id !== id : focus?.id !== id)) flyTo(pose(id), id);
    if (flight?.id === id) flight.enter = true;
    else go(id);
  }

  function pose(id, { ambient = false } = {}) {
    if (!places[id] || !ambient && hud.tv()) return overview;
    if (places[id].view) return places[id].view;
    if (id === 'bridge') return TOUR[2][1];
    if (id === 'lighthouse') {
      // 从外海看向港口，抬起栈道和塔芯，同时保留光束扫向港区的空间。
      return { pos: [1560, 195, -1530], target: [1291, 18, -1190], fov: 47 };
    }
    if (APPROACH[id]) {
      const width = globalThis.innerWidth ?? 1440;
      const drawer = width <= 767 || (width <= 900 && camera.aspect <= 1);
      const available = camera.aspect * (drawer ? 1 : (width - 362) / width);
      const [from, aim, fov] = (drawer && DRAWER_APPROACH[id]) ||
        (available < .83 && NARROW_APPROACH[id]) || APPROACH[id];
      const { base } = places[id];
      return { pos: base.clone().add(vector(from)).toArray(), target: base.clone().add(vector(aim)).toArray(), fov };
    }
    const [height, distance] = FRAME[id];
    const target = places[id].base.clone().setY(height);
    const direction = camera.position.clone().sub(target).setY(0);
    if (direction.lengthSq() < 1) direction.set(.6, 0, .8);
    const pos = target.clone().addScaledVector(direction.normalize(), distance * Math.cos(.62));
    pos.y = height + distance * Math.sin(.62);
    return { pos: pos.toArray(), target: target.toArray(), fov: 38 };
  }

  function flyToDistrict(id) {
    if (locked) return;
    markInput();
    if (focus || flight?.id) go('map', { focus: null });
    district = id;
    const [x, z] = DISTRICTS[id].label;
    const finance = TOUR[1][1];
    const view = id === 'harbor' ? { pos: [460, 1140, -120], target: [390, 20, -1100], fov: 53 }
      : id === 'finance' ? { ...finance, fov: camera.aspect < .8 ? 69 : finance.fov } : id === 'market' ? TOUR[3][1]
      : { pos: [x + 380, 510, z + 540], target: [x, 35, z], fov: 38 };
    flyTo(view, null);
  }

  function near() {
    camera.near = Math.max(3, Math.min(FLY.nearMax, camera.position.distanceTo(controls.target) * FLY.nearK));
    camera.updateProjectionMatrix();
  }

  function arrive(id) {
    const enter = flight?.id === id && flight?.enter;
    flight = null;
    focus = places[id] ?? null;
    controls.minDistance = ({ keys: 36, vending: 55, newsstand: 23, cinema: 35, lending: 48, workshop: 39, launchpad: 34, council: 58, agents: 34, gallery: 35, exchange: 48, vault: 48, mint: 55, gold: 38, apartments: 56, post: 48 })[id] ?? 120;
    controls.enabled = !locked && !hud.tv() && Boolean(listeners);
    engine.grade.uniforms.zoom.value = 0;
    engine.grade.uniforms.vig.value = .8;
    resetIdle();
    hud.flying(false);
    hud.panel(focus);
    hud.overview(Boolean(focus || district));
    if (tour) tour.until = performance.now() + FLY.pause * 1000;
    if (enter) go(id);
  }

  function setPose(view, id) {
    flight = null;
    clearHover();
    camera.position.set(...view.pos);
    camera.fov = view.fov;
    controls.target.set(...view.target);
    camera.lookAt(controls.target);
    near();
    arrive(id);
  }

  function flyTo(view, id) {
    clearHover();
    if (reduced) { setPose(view, id); return; }
    const from = camera.position.clone(), target = controls.target.clone();
    const to = vector(view.pos), goal = vector(view.target);
    const distance = from.distanceTo(to) + target.distanceTo(goal) * .5;
    flight = { from, to, target, goal, fov: camera.fov, nextFov: view.fov, id, start: performance.now(),
      duration: Math.min(FLY.maxDur, FLY.minDur + distance * FLY.durPerM),
      lift: MathUtils.clamp(distance * FLY.liftK, FLY.liftMin, FLY.liftMax) };
    controls.enabled = false;
    controls.stop();
    hud.panel(null);
    hud.flying(true, id);
  }

  function route(route, immediate = false) {
    stopTour();
    district = null;
    const view = pose(route.focus);
    if (immediate) setPose(view, route.focus);
    else if (flight || (focus?.id ?? null) !== route.focus) flyTo(view, route.focus);
    hud.notice(route.notice);
  }

  const routeFocus = () => new URLSearchParams(location.search).get('focus');

  function nextStop() {
    const index = tour.index++;
    const stop = TOUR[index] ?? (index === TOUR.length && places['xmas-house'] && [null, places['xmas-house'].view]);
    if (!stop) {
      stopTour();
      const id = routeFocus();
      flyTo(pose(id), id);
      return;
    }
    tour.until = Infinity;
    flyTo(stop[1] ?? pose(stop[0]), stop[0]);
  }

  hud.interact({ select, pickPlace, flyToDistrict, hoverLabel, hoverDistrict, enter: enterPlace, hintVenue, tour() {
    if (tour) {
      stopTour();
      const id = routeFocus();
      flyTo(pose(id), id);
    } else {
      tour = { index: 0, until: Infinity };
      hud.touring(true);
      nextStop();
    }
  } });

  return {
    route, pose, select, enterPlace,
    focusSeasonPoint(point, distance = 1) {
      if (locked || hud.tv()) return;
      markInput();
      district = null;
      flyTo({ pos: [point.x + 100 * distance, point.y + 88 * distance, point.z + 115 * distance], target: point.toArray(), fov: 40 }, null);
    },
    canEnter: id => canEnter(places[id]),
    get canRoam() { return !locked && !flight && !tour && !hud.tv(); },
    get atOverview() { return !focus && !district && !flight && !tour && !locked; },
    target: controls.target,
    get touring() { return Boolean(tour); },
    pauseForAmbient() {
      const start = performance.now();
      const zoom = engine.grade.uniforms.zoom;
      const previousZoom = zoom.value;
      zoom.value = 0;
      controls.enabled = false;
      clearHeldInput();
      pointer = null;
      clearHover();
      return () => {
        const elapsed = performance.now() - start;
        if (flight) flight.start += elapsed;
        if (tour) tour.until += elapsed;
        zoom.value = previousZoom;
        controls.enabled = !locked && !hud.tv() && Boolean(listeners) && !flight;
        resetIdle();
      };
    },
    get hover() { return hovered?.id ?? hoveredDistrict ?? null; },
    /** 调试用：场所地面中心在屏幕上的像素位置（e2e 在飞行中点击建筑）。 */
    screenOf(id) {
      const p = places[id] && new Vector3().copy(places[id].base).setY(20).project(camera);
      return p && { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    },
    lock(value) {
      locked = value;
      if (value) clearHover();
      resetIdle();
      controls.enabled = !value && !hud.tv() && Boolean(listeners) && !flight;
      if (!value && pendingEscape) {
        pendingEscape = false;
        if (listeners) select(null);
      }
    },
    activate() {
      listeners = new AbortController();
      controls.connect();
      controls.enabled = !locked && !hud.tv();
      resetIdle();
      const on = (target, event, fn, options) => target.addEventListener(event, fn, { ...options, signal: listeners.signal });
      on(dom, 'pointerdown', e => { if (e.isPrimary) down = [e.clientX, e.clientY]; else down = null; markInput(); });
      on(dom, 'pointermove', e => { if (e.pointerType === 'mouse') pointer = e; });
      if (orbitEnabled) {
        // 在捕获阶段监听，覆盖地图画布和 HUD 上的输入。
        const capture = { capture: true, passive: true };
        on(window, 'pointerdown', e => {
          heldPointers.add(e.pointerId);
          resetIdle();
        }, capture);
        for (const type of ['pointerup', 'pointercancel']) on(window, type, e => {
          heldPointers.delete(e.pointerId);
          resetIdle();
        }, capture);
        on(window, 'keydown', e => { heldKeys.add(e.code || e.key); resetIdle(); }, capture);
        on(window, 'keyup', e => { heldKeys.delete(e.code || e.key); resetIdle(); }, capture);
        for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) on(window, type, e => {
          touchHeld = e.touches.length > 0;
          resetIdle();
        }, capture);
        for (const type of ['pointermove', 'wheel', 'click', 'input']) on(window, type, resetIdle, capture);
        on(window, 'blur', clearHeldInput);
        on(document, 'visibilitychange', clearHeldInput);
      }
      on(dom, 'pointerleave', () => { pointer = null; clearHover(true); });
      on(dom, 'pointercancel', () => { down = null; });
      on(dom, 'wheel', markInput, { passive: true });
      on(dom, 'pointerup', e => {
        const start = down; down = null;
        if (hud.tv() || locked || (low && flight) || !start || e.button !== 0 ||
            Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
        const hit = pick(e.clientX, e.clientY);
        if (hit?.open) hit.open();
        else if (hit?.spectacle) { if (!flight) select(hit.place.id); }
        else if (hit) pickPlace(hit.place.id);
      });
      on(window, 'keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        if (closeLookup?.()) { e.preventDefault(); return; }
        if (hud.escapeGuide()) { e.preventDefault(); return; }
        if (!(focus || flight || tour || district)) return;
        if (locked) pendingEscape = true;
        else select(null);
      });
    },
    suspend({ preserve = false } = {}) {
      clearHeldInput();
      listeners?.abort(); listeners = null;
      pendingEscape = false;
      controls.disconnect();
      controls.enabled = false;
      pointer = down = null;
      if (!preserve) stopTour();
      clearHover();
    },
    dispose() {
      controls.disconnect();
      bridgePick.geometry.dispose();
      bridgePick.material.dispose();
    },
    update(dt, now, roamLoading) {
      if (locked) return;
      const tv = hud.tv();
      let orbiting = false;
      if (tv && hovered) clearHover();
      if (flight) {
        const f = flight;
        const u = Math.min(1, (now - f.start) / 1000 / f.duration), e = ease(u), wave = Math.sin(Math.PI * u);
        camera.position.lerpVectors(f.from, f.to, e);
        camera.position.y += f.lift * Math.sin(Math.PI * e ** .75);
        controls.target.lerpVectors(f.target, f.goal, ease(Math.min(1, u * 1.15)));
        camera.fov = MathUtils.lerp(f.fov, f.nextFov, e);
        camera.lookAt(controls.target);
        engine.grade.uniforms.zoom.value = FLY.blur * wave;
        engine.grade.uniforms.vig.value = .8 + FLY.vig * wave;
        if (u === 1) arrive(f.id);
      } else {
        controls.enabled = !tv;
        controls.autoRotate = !motion.matches && !tour && tv;
        // 只在树脚附近放宽总览的缩放下限，使门口机位可停留和拾取。
        if (!focus) {
          const house = places['xmas-house'];
          controls.minDistance = house ? MathUtils.clamp(controls.target.distanceTo(house.base) - 14, 18, 120) : 120;
        }
        controls.update(Math.min(.05, dt));
        scratch.copy(controls.target);
        controls.target.clamp(lo, hi);
        camera.position.sub(scratch.sub(controls.target)); // 目标受限时保持镜头距离
        if (tour && now > tour.until) nextStop();
        if (orbitEnabled) {
          const editor = document.activeElement;
          const editing = editor?.isContentEditable || editor?.matches('textarea, input:not([type=range])');
          if (canIdleOrbit({ enabled: orbitEnabled, reduced: motion.matches, paused: roamLoading || document.hidden,
            flight, tour, tv, pointerHeld: touchHeld || heldPointers.size, dragging: controls.dragging, keyHeld: heldKeys.size, editing })) {
            const angle = idleOrbitAngle(now - lastInput, dt * 1000, orbitWait);
            if (angle > 0) {
              // 围绕当前目标的竖轴转动，保留原有距离和俯仰角。
              camera.position.sub(controls.target).applyAxisAngle(ORBIT_AXIS, angle).add(controls.target);
              camera.lookAt(controls.target);
              orbiting = true;
            }
          } else lastInput = now;
        }
      }
      near();
      camera.updateMatrixWorld();
      if (pointer && !labelPlace && !flight && !tv && frame++ % 3 === 0) {
        const hit = pick(pointer.clientX, pointer.clientY);
        showHover(hit?.place, pointer, true, hit?.spectacle, hit?.season);
        if (hit?.open) dom.style.cursor = 'pointer';
      }
      hud.labels(camera, { focus, district, near: camera.position.distanceTo(controls.target) < 1000, flight: Boolean(flight), orbiting });
    },
  };
}
