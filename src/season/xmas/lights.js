import * as THREE from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../world/i18n-city-common.js';
import { DISTRICTS } from '../../world/catalog.js';
import { updateDetailLod } from '../../world/lod.js';
import { ADVENT_DISTRICTS, adventDates, adventPower, createLightTraffic, TUNNEL_SPEED, tunnelPath,
  WAVE_SLOTS, WAVE_STEP, windowShare } from './light-state.js';
import { cityDecorations, tunnelGeometry } from './light-geometry.js';

function lightMaterial(uniforms, { points, tunnel }) {
  const mode = tunnel ? `
    float slot = floor(uClock / ${WAVE_STEP / 1000} - aLight.y / ${TUNNEL_SPEED.toFixed(1)} / ${WAVE_STEP / 1000});
    float u = (mod(slot, ${WAVE_SLOTS.toFixed(1)}) + .5) / ${WAVE_SLOTS.toFixed(1)};
    float transfers = texture2D(uWave, vec2(u, .5)).r * 255.;
    float pulse = smoothstep(0., 1.8, transfers);
    float brightness = aLight.x > .5 ? .67 + pulse * 2.15 : .26 + .15 * pulse;
  ` : `
    float type = aLight.x;
    bool fuse = type == 2.;
    bool windowLight = type >= 3.;
    float live = fuse ? 1. - uPower : uPower;
    float share = type == 4. ? uApartment : uWindow;
    if (windowLight) live *= step(aLight.y, share);
    float alignment = abs(dot(aLight.yz, uFlow));
    float phase = fract(dot(position.xz, uFlow) / 88. - uTravel);
    float chase = smoothstep(.68, .89, phase) * (1. - smoothstep(.94, 1., phase));
    float flicker = 1. + .014 * sin(uClock * 1.7 + dot(position.xz, vec2(.31, .78)));
    float brightness = live * (fuse ? .48 : type == 0. ? .57 :
      windowLight ? 1.58 : uHeat * flicker * (.87 + chase * alignment * uMotion));
  `;
  return new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    ...(points ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } : {}),
    vertexShader: `
      uniform float uClock, uScale, uHeat, uPower, uWindow, uApartment, uMotion, uTravel;
      uniform vec2 uFlow;
      uniform sampler2D uWave;
      attribute vec3 aTint;
      attribute vec4 aLight;
      varying vec3 vLight;
      varying float vVisible;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        ${mode}
        vVisible = brightness;
        vLight = aTint * brightness;
        ${points ? `
          float px = aLight.w * uScale / max(1., -mvPosition.z);
          gl_PointSize = clamp(px, 1., 10.);
          vLight *= min(1., px * px);
        ` : ''}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vLight;
      varying float vVisible;
      #include <fog_pars_fragment>
      void main() {
        if (vVisible < .001) discard;
        ${points ? `
          float radius = length(gl_PointCoord - .5) * 2.;
          float fade = exp(-radius * radius * 3.4) * (1. - smoothstep(.65, 1., radius));
          #ifdef FOG_EXP2
            fade *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #endif
          gl_FragColor = vec4(vLight * fade, 1.);
        ` : `
          gl_FragColor = vec4(vLight, 1.);
          #include <fog_fragment>
        `}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const bufferSize = new THREE.Vector2();
function lodMeshes(batch, uniforms, name, center, tunnel = false) {
  const near = new THREE.Mesh(batch.mesh(), lightMaterial(uniforms, { tunnel }));
  const far = new THREE.Points(batch.points(), lightMaterial(uniforms, { tunnel, points: true }));
  near.name = name;
  far.name = name + '-points';
  far.visible = false;
  far.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uScale.value = camera.projectionMatrix.elements[5] * renderer.getDrawingBufferSize(bufferSize).y / 2;
  };
  return { near, far, update: camera => updateDetailLod(near, far, camera.position.distanceToSquared(center)),
    dispose() {
      for (const mesh of [near, far]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    } };
}

function adventSign(hud, id, edge, uniforms, initialDate) {
  const el = document.createElement('span');
  el.className = 'city-pin xmas-fuse-label';
  const card = document.createElement('span');
  const point = new THREE.Vector3(edge[0], 21, edge[2]);
  let date = initialDate;
  const localize = () => {
    const language = lang(), zh = language === 'zh';
    const day = new Intl.DateTimeFormat(language, { weekday: 'long', month: 'short', day: 'numeric' }).format(date);
    el.title = el.textContent = zh ? `${day}点灯` : `Lights on ${day}`;
  };
  const detach = hud.attachSeasonLabel({ id: 'advent-' + id, el, point, card, onLocalize: localize,
    visible: () => uniforms.uPower.value === 0 });
  return { date(next) { date = next; localize(); }, detach };
}

export function createXmasLights({ scene, world, camera, hud, net, date }) {
  const root = new THREE.Group();
  root.name = 'xmas-street-lights';
  const traffic = createLightTraffic(net);
  const roads = world.seasonStreets();
  const districts = cityDecorations(roads, world.places.apartments).map(({ id, batch, edge }, index) => {
    const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uClock: { value: 0 }, uScale: { value: 850 }, uHeat: { value: 1 },
      uPower: { value: 0 }, uWindow: { value: 0 }, uApartment: { value: 0 },
      uFlow: { value: new THREE.Vector2() }, uTravel: { value: 0 }, uMotion: { value: 0 } };
    const [x, z] = DISTRICTS[id].label;
    const lod = lodMeshes(batch, uniforms, 'xmas-garland-' + id, new THREE.Vector3(x, 0, z));
    root.add(lod.near, lod.far);
    const label = adventSign(hud, id, edge, uniforms, adventDates(date)[index]);
    return { id, lod, uniforms, label };
  });
  const gates = tunnelPath(roads.roads);
  const wave = new THREE.DataTexture(traffic.counts, WAVE_SLOTS, 1, THREE.RedFormat);
  wave.needsUpdate = true;
  const tunnelUniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uWave: { value: wave }, uClock: { value: 0 }, uScale: { value: 850 } };
  const center = gates[Math.floor(gates.length / 2)]?.point ?? [0, 0];
  const tunnel = lodMeshes(tunnelGeometry(gates), tunnelUniforms, 'xmas-light-tunnel', new THREE.Vector3(center[0], 0, center[1]), true);
  root.add(tunnel.near, tunnel.far);
  scene.add(root);
  const drawReferences = { garlands: 8, tunnel: 2 };
  if (root.children.length - 2 > drawReferences.garlands || gates.length > 40) {
    console.warn('节日街道灯饰超过渲染参考线', { meshes: root.children.length, gates: gates.length });
  }

  let time = 0, nextFlow = 0, revision = -1;
  let flows = {}, ratios = {}, apartments = 0;
  const vector = new THREE.Vector2();
  function setDate(next) {
    const power = adventPower(next), dates = adventDates(next);
    districts.forEach(({ id, uniforms, label }, i) => {
      uniforms.uPower.value = Number(power[id]);
      label.date(dates[i]);
    });
  }
  setDate(date);
  const offDate = bus.on('season:state', state => { if (state?.enabled) setDate(state.date); });
  const offEvents = bus.on('city:events', batch => traffic.ingest(batch, performance.now()));
  return {
    ingest: traffic.ingest,
    readings(heat, residents) { ratios = heat; apartments = residents; },
    update(now) {
      const dt = Math.max(0, Math.min(.1, (now - time) / 1000));
      time = now;
      if (now >= nextFlow) {
        flows = traffic.flow(now);
        nextFlow = now + 250;
      } else traffic.advance(now);
      if (revision !== traffic.revision) {
        revision = traffic.revision;
        wave.needsUpdate = true;
      }
      tunnelUniforms.uClock.value = now / 1000;
      tunnel.update(camera);
      for (const { id, lod, uniforms: u } of districts) {
        const ratio = Math.max(0, ratios[id] ?? 1);
        const [x, z] = flows[id] ?? [0, 0], magnitude = Math.hypot(x, z);
        if (magnitude > .05) u.uFlow.value.lerp(vector.set(x / magnitude, z / magnitude), Math.min(1, dt * 2.6));
        u.uMotion.value = Math.min(1, magnitude / 12);
        u.uTravel.value = (u.uTravel.value + dt * (.17 + Math.min(.52, magnitude * .018)) * Math.sqrt(ratio)) % 1;
        u.uHeat.value = .68 + Math.min(1.24, ratio * .45);
        u.uWindow.value = windowShare(ratio, false);
        u.uApartment.value = windowShare(apartments ?? 0, true);
        u.uClock.value = now / 1000;
        lod.update(camera);
      }
    },
    snapshot() {
      return { power: Object.fromEntries(districts.map(({ id, uniforms }) => [id, Boolean(uniforms.uPower.value)])),
        lod: Object.fromEntries(districts.map(({ id, lod }) => [id, lod.near.visible ? 'mesh' : 'points'])),
        directions: flows, gates: gates.length, transfers: traffic.total, firstGate: traffic.wave(time, 0),
        tunnelLod: tunnel.near.visible ? 'mesh' : 'points',
        draws: { garlands: districts.length, tunnel: 1 }, drawReferences };
    },
    dispose() {
      offDate();
      offEvents();
      root.removeFromParent();
      for (const { lod, label } of districts) { label.detach(); lod.dispose(); }
      tunnel.dispose();
      wave.dispose();
    },
  };
}
