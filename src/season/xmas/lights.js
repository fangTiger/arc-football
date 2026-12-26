import * as THREE from 'three';
import { bus } from '../../bus.js';
import { updateDetailLod } from '../../world/lod.js';
import { createLightTraffic, TUNNEL_SPEED, tunnelPath,
  WAVE_SLOTS, WAVE_STEP, windowShare } from './light-state.js';
import { cityDecorations, tunnelGeometry } from './light-geometry.js';

function lightMaterial(uniforms, { points, tunnel, clear = 0 }) {
  const mode = tunnel ? `
    float slot = floor(uClock / ${WAVE_STEP / 1000} - aLight.y / ${TUNNEL_SPEED.toFixed(1)} / ${WAVE_STEP / 1000});
    float u = (mod(slot, ${WAVE_SLOTS.toFixed(1)}) + .5) / ${WAVE_SLOTS.toFixed(1)};
    float transfers = texture2D(uWave, vec2(u, .5)).r * 255.;
    float pulse = smoothstep(0., 1.8, transfers);
    float brightness = aLight.x > .5 ? .67 + pulse * 2.15 : .26 + .15 * pulse;
  ` : `
    float type = aLight.x;
    bool windowLight = type >= 3.;
    float live = 1.;
    float share = type == 4. ? uApartment : uWindow;
    if (windowLight) live *= step(aLight.y, share);
    float alignment = abs(dot(aLight.yz, uFlow));
    float phase = fract(dot(position.xz, uFlow) / 88. - uTravel);
    float chase = smoothstep(.68, .89, phase) * (1. - smoothstep(.94, 1., phase));
    float flicker = 1. + .014 * sin(uClock * 1.7 + dot(position.xz, vec2(.31, .78)));
    float brightness = live * (type == 0. ? .57 :
      windowLight ? 1.58 : uHeat * flicker * (.87 + chase * alignment * uMotion));
  `;
  return new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    ...(points ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } : {}),
    vertexShader: `
      uniform float uClock, uScale, uHeat, uWindow, uApartment, uMotion, uTravel;
      uniform vec2 uFlow;
      uniform sampler2D uWave;
      attribute vec3 aTint;
      attribute vec4 aLight;
      varying vec3 vLight;
      varying float vVisible;
      varying vec3 vTwig;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        ${mode}
        vVisible = brightness;
        vTwig = ${tunnel || points ? 'vec3(0.)' : 'type == 0. ? aLight.yzw : vec3(0.)'};
        vLight = aTint * brightness;
        ${points ? `
          float px = aLight.w * uScale / max(1., -mvPosition.z);
          gl_PointSize = clamp(px, 1., 10.);
          vLight *= min(1., px * px);
          ${clear ? `vLight *= smoothstep(${clear.toFixed(1)}, ${(clear + 40).toFixed(1)}, length(mvPosition.xyz)); // 镜头附近已有灯泡网格` : ''}
        ` : ''}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vLight;
      varying float vVisible;
      varying vec3 vTwig;
      #include <fog_pars_fragment>
      float twigHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      // 一层斜生的松针：返回覆盖率，针尖长短不一
      float needles(float along, float across, float lean, float soft) {
        float row = along * 58. - abs(across) * lean, id = floor(row), side = across > 0. ? 7. : 3.;
        float length_ = .55 + .45 * twigHash(id + side * 131.), thin = .34 * (1. - .6 * abs(across) / length_);
        return clamp((thin - abs(fract(row) - .5)) / soft + .5, 0., 1.) * step(abs(across), length_);
      }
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
          vec3 shown = vLight;
          if (vTwig.z > .5) {
            float soft = max(fwidth(vTwig.x * 58.), .08), far = smoothstep(.7, 1.8, soft), across = abs(vTwig.y);
            float leaf = max(needles(vTwig.x, vTwig.y, 9., soft), needles(vTwig.x + .43, vTwig.y, 5., soft)), core = 1. - smoothstep(.10, .2, across);
            if (mix(max(leaf, core), step(across, .62), far) < .5) discard;
            // 枝条里暗、针尖亮，三只灯泡附近染上暖光
            float lamp = exp(-pow((fract(vTwig.x * 3.) - .5) * 5.2, 2.));
            shown *= mix(.42 + .95 * across + .35 * leaf * twigHash(floor(vTwig.x * 58.)), .75, far);
            shown += vec3(.34, .22, .10) * lamp * mix(.35 + .65 * across, .45, far);
          }
          gl_FragColor = vec4(shown, 1.);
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

// 彩带分块：贴地时 420 米内画松针和灯泡，再远只留整区一批光点；俯瞰时视野开阔，放宽到 1100 米
export const garlandReach = height => 420 + Math.min(680, Math.max(0, height) * 2.5);
function garlandLod({ far, tiles }, uniforms, name) {
  const group = new THREE.Group(), material = lightMaterial(uniforms, {});
  const points = new THREE.Points(far.points(), lightMaterial(uniforms, { points: true, clear: 230 }));
  points.name = name + '-points';
  points.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uScale.value = camera.projectionMatrix.elements[5] * renderer.getDrawingBufferSize(bufferSize).y / 2;
  };
  group.name = name;
  group.add(points);
  const meshes = tiles.map(({ batch, center: [x, z] }) => {
    const mesh = new THREE.Mesh(batch.mesh(), material);
    mesh.name = name + '-tile';
    mesh.visible = false;
    group.add(mesh);
    return { mesh, x, z };
  });
  return { group, detailed: () => meshes.some(({ mesh }) => mesh.visible),
    update({ position }) {
      const reach = garlandReach(position.y);
      for (const { mesh, x, z } of meshes) {
        mesh.visible = Math.hypot(position.x - x, position.y, position.z - z) < (mesh.visible ? reach + 40 : reach);
      }
    },
    dispose() {
      for (const { mesh } of meshes) mesh.geometry.dispose();
      material.dispose(); points.geometry.dispose(); points.material.dispose();
    } };
}

export function createXmasLights({ scene, world, camera, net }) {
  const root = new THREE.Group();
  root.name = 'xmas-street-lights';
  const traffic = createLightTraffic(net);
  const roads = world.seasonStreets();
  const districts = cityDecorations(roads, world.places.apartments, world.seasonSite).map(({ id, far, tiles }) => {
    const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uClock: { value: 0 }, uScale: { value: 850 }, uHeat: { value: 1 },
      uWindow: { value: 0 }, uApartment: { value: 0 },
      uFlow: { value: new THREE.Vector2() }, uTravel: { value: 0 }, uMotion: { value: 0 } };
    const lod = garlandLod({ far, tiles }, uniforms, 'xmas-garland-' + id);
    root.add(lod.group);
    return { id, lod, uniforms };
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
  // 灯饰全部静止，摆好后不再逐帧重算位置
  root.updateMatrixWorld(true);
  root.updateMatrixWorld = () => {};
  const drawReferences = { garlands: 8, tunnel: 2 };
  if (root.children.length - 2 > drawReferences.garlands || gates.length > 40) {
    console.warn('节日街道灯饰超过渲染参考线', { meshes: root.children.length, gates: gates.length });
  }

  let time = 0, nextFlow = 0, revision = -1;
  let flows = {}, ratios = {}, apartments = 0;
  const vector = new THREE.Vector2();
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
      return { power: Object.fromEntries(districts.map(({ id }) => [id, true])),
        lod: Object.fromEntries(districts.map(({ id, lod }) => [id, lod.detailed() ? 'mesh' : 'points'])),
        directions: flows, gates: gates.length, transfers: traffic.total, firstGate: traffic.wave(time, 0),
        tunnelLod: tunnel.near.visible ? 'mesh' : 'points',
        draws: { garlands: districts.length, tunnel: 1 }, drawReferences };
    },
    dispose() {
      offEvents();
      root.removeFromParent();
      for (const { lod } of districts) lod.dispose();
      tunnel.dispose();
      wave.dispose();
    },
  };
}
