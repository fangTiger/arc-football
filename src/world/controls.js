import { MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Ray, RingGeometry, Vector3 } from 'three';
import { DISTRICTS } from './catalog.js';
import { PORT } from './world.js';
import { aimPointerRay, createNavigation } from './navigation.js';

// 悬停城区时光环圈住的实体范围；没写的城区按成员场所外扩。
const DISTRICT_AREA = { harbor: PORT };

export const OVERVIEW = { pos: [1150, 1550, 1800], target: [-180, 0, -330], fov: 47 };
export const FLY = { minDur: 1.2, maxDur: 1.8, durPerM: 1 / 5000, liftK: .28, liftMin: 120, liftMax: 900,
  blur: .27, vig: .25, nearK: .3, nearMax: 250, idle: 20, tvSpeed: .35, pause: 3 };

const FRAME = { stadium: [30, 500], gold: [40, 480],
  bazaar: [20, 620], vending: [15, 330], keys: [15, 420],
  clock: [40, 560], apartments: [30, 450] };
const TOUR = [
  ['stadium', { pos: [420, 330, 560], target: [0, 15, 0], fov: 38 }],
  ['finance', { pos: [-380, 300, 60], target: [-860, 110, -440], fov: 36 }],
  ['bridge', { pos: [260, 300, -640], target: [-260, 60, -1320], fov: 38 }],
  ['market', { pos: [1420, 430, 720], target: [900, 0, 120], fov: 38 }],
  ['arcade'],
];
const ease = u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
const vector = a => new Vector3(...a);

export function createCityControls({ camera, scene, engine, hud, places, go, low, reduced }) {
  const dom = engine.renderer.domElement;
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
  const portPool = scene.getObjectByName('portPool'), portCenter = vector([820, 0, -900]);
  const scratch = new Vector3(), lo = vector([-2400, 0, -1500]), hi = vector([2200, 160, 1700]);
  let district, hoveredDistrict, labelPlace, hovered, pendingEscape;
  let listeners, lastInput = performance.now(), focus, flight, tour, pointer, down, frame = 0, locked = false;
  const overview = low ? { pos: [260, 1810, 2180], target: [-85, 0, -270], fov: 55 } : OVERVIEW;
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
    for (let object = hit?.object; object; object = object.parent) {
      if (object.userData.place) return object.userData.place;
    }
    return null;
  }

  function showHover(place, at) {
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
    hud.hover(place, at, !low && place === focus && canEnter(place));
  }

  function clearHover() {
    labelPlace = null;
    showHover(null);
  }

  function hoverLabel(place, event) {
    if (locked || flight || hud.tv()) return;
    if (!place && !labelPlace) return;
    pointer = null;
    labelPlace = place;
    showHover(place, event);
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

  function markInput() {
    lastInput = performance.now();
    controls.autoRotate = false;
    stopTour();
  }

  function select(id) {
    if (locked) return;
    markInput();
    if (id === 'stadium') go('stadium');
    else if (id == null && district) {
      district = null;
      flyTo(overview, null);
    } else go('map', { focus: id });
  }

  function pickPlace(id) {
    if (locked || hud.tv()) return;
    if (!low && id === (flight ? flight.id : focus?.id)) {
      const place = places[id];
      if (!canEnter(place)) return;
      markInput();
      if (flight) flight.enter = true;
      else go(id);
    } else if (!flight) select(id);
  }

  function pose(id) {
    if (!places[id] || hud.tv()) return overview;
    if (id === 'bridge') return TOUR[2][1];
    if (id === 'arcade') {
      const base = places.arcade.base;
      return { pos: base.clone().add(vector([14, 23, 65])).toArray(),
        target: base.clone().add(vector([1, 8, 3])).toArray(), fov: 42 };
    }
    if (id === 'dock') {
      const base = places.dock.base;
      return { pos: base.clone().add(vector([126, 166, 235])).toArray(),
        target: base.clone().add(vector([0, 0, -28])).toArray(), fov: 43 };
    }
    if (id === 'lighthouse') {
      // 从外海看向港口，机位同时容纳航标和往城区展开的光束。
      return { pos: [1710, 450, -2050], target: [440, 35, -850], fov: 42 };
    }
    if (id === 'fx') {
      const base = places.fx.base;
      return { pos: base.clone().add(vector([24, 35, 64])).toArray(),
        target: base.clone().add(vector([0, 17, 11])).toArray(), fov: 42 };
    }
    if (id === 'bazaar' || id === 'keys') {
      const base = places[id].base;
      const market = id === 'bazaar';
      return { pos: base.clone().add(vector(market ? [39, 61, 122] : [15, 23, 53])).toArray(),
        target: base.clone().add(vector(market ? [0, 11, 7] : [0, 8, 3])).toArray(), fov: 43 };
    }
    if (id === 'post') {
      const base = places.post.base;
      return { pos: base.clone().add(vector([17, 36, 45])).toArray(),
        target: base.clone().add(vector([1, 8, 1])).toArray(), fov: 42 };
    }
    if (id === 'gold' || id === 'apartments') {
      const base = places[id].base;
      const shop = id === 'gold';
      return { pos: base.clone().add(vector(shop ? [12, 15, 52] : [12, 31, 74])).toArray(),
        target: base.clone().add(vector(shop ? [0, 8, 4] : [0, 24, 5])).toArray(), fov: 42 };
    }
    if (id === 'exchange') {
      const base = places.exchange.base;
      return { pos: base.clone().add(vector([-62, 215, 97])).toArray(),
        target: base.clone().add(vector([0, 78, 0])).toArray(), fov: 47 };
    }
    if (id === 'vault') {
      const base = places.vault.base;
      return { pos: base.clone().add(vector([7, 33, 54])).toArray(),
        target: base.clone().add(vector([0, 12, 11])).toArray(), fov: 42 };
    }
    if (id === 'mint') {
      const base = places.mint.base;
      const pos = base.clone().add(vector([29, 38, 56]));
      const target = base.clone().add(vector([0, 18, 1]));
      return { pos: pos.toArray(), target: target.toArray(), fov: 47 };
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
    const view = id === 'harbor' ? { pos: [460, 1140, -120], target: [390, 20, -1100], fov: 53 }
      : id === 'finance' ? TOUR[1][1] : id === 'market' ? TOUR[3][1]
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
    controls.minDistance = ({ exchange: 48, vault: 32, gold: 38, apartments: 56, post: 48 })[id] ?? 120;
    controls.enabled = !locked && !hud.tv() && Boolean(listeners);
    engine.grade.uniforms.zoom.value = 0;
    engine.grade.uniforms.vig.value = .8;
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

  function nextStop() {
    const stop = TOUR[tour.index++];
    if (!stop) {
      stopTour();
      const id = new URLSearchParams(location.search).get('focus');
      flyTo(pose(id), id);
      return;
    }
    tour.until = Infinity;
    flyTo(stop[1] ?? pose(stop[0]), stop[0]);
  }

  hud.interact({ select, pickPlace, flyToDistrict, hoverLabel, hoverDistrict, enter: id => { if (!locked) go(id); }, tour() {
    if (tour) {
      stopTour();
      const id = new URLSearchParams(location.search).get('focus');
      flyTo(pose(id), id);
    } else {
      tour = { index: 0, until: Infinity };
      hud.touring(true);
      nextStop();
    }
  } });

  return {
    route, pose,
    target: controls.target,
    get hover() { return hovered?.id ?? hoveredDistrict ?? null; },
    /** 调试用：场所地面中心在屏幕上的像素位置（e2e 在飞行中点击建筑）。 */
    screenOf(id) {
      const p = places[id] && new Vector3().copy(places[id].base).setY(20).project(camera);
      return p && { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    },
    lock(value) {
      locked = value;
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
      lastInput = performance.now();
      const on = (target, event, fn, options) => target.addEventListener(event, fn, { ...options, signal: listeners.signal });
      on(dom, 'pointerdown', e => { if (e.isPrimary) down = [e.clientX, e.clientY]; else down = null; markInput(); });
      on(dom, 'pointermove', e => { if (e.pointerType === 'mouse') pointer = e; });
      on(dom, 'pointerleave', () => { pointer = null; clearHover(); });
      on(dom, 'pointercancel', () => { down = null; });
      on(dom, 'wheel', markInput, { passive: true });
      on(dom, 'pointerup', e => {
        const start = down; down = null;
        if (hud.tv() || locked || (low && flight) || !start || e.button !== 0 ||
            Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
        const hit = pick(e.clientX, e.clientY);
        if (hit) pickPlace(hit.id);
      });
      on(window, 'keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented || !(focus || flight || tour || district)) return;
        if (locked) pendingEscape = true;
        else select(null);
      });
    },
    suspend({ preserve = false } = {}) {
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
    update(dt, now) {
      if (locked) return;
      const tv = hud.tv();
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
        controls.autoRotate = !reduced && !tour && (tv || now - lastInput > FLY.idle * 1000);
        controls.update(Math.min(.05, dt));
        scratch.copy(controls.target);
        controls.target.clamp(lo, hi);
        camera.position.sub(scratch.sub(controls.target)); // 目标受限时保持镜头距离
        if (tour && now > tour.until) nextStop();
      }
      near();
      camera.updateMatrixWorld();
      if (portPool) portPool.material.opacity = .35 + .65 * MathUtils.smoothstep(camera.position.distanceTo(portCenter), 700, 1900);
      if (pointer && !labelPlace && !flight && !tv && frame++ % 3 === 0) {
        showHover(pick(pointer.clientX, pointer.clientY), pointer);
      }
      hud.labels(camera, { focus, district, near: camera.position.distanceTo(controls.target) < 1000, flight: Boolean(flight) });
    },
  };
}
