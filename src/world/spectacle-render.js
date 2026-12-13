import {
  AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry,
  Quaternion, ShaderMaterial, Vector3, DynamicDrawUsage, MathUtils,
} from 'three';

const { smoothstep, clamp } = MathUtils;
const capacity = 112;
const BEAM = 0, LAMP = 1, RING = 2, EMBER = 3, RIPPLE = 4;
export const SPECTACLE_EFFECT = { beam: 5, ring: RING, ember: EMBER, ripple: RIPPLE };
const rippleRadii = { stadium: 154, bridge: 75, lighthouse: 47, dock: 61, apartments: 62, vault: 68, gold: 60 };
// 楼群较密时从实际地块边缘向外扩，靠近前庭或楼侧空地的弧线在总览可见。
const rippleOffsets = { apartments: [-14, -27], vault: [0, 30], gold: [-10, 34] };
const noOffset = [0, 0];
const burstTimes = [210, 2040, 3910];

// 局部坐标沿外观锚点布置，合批与远景简化共用。
const styles = {
  stadium: ['#ffca83', 208],
  mint: ['#ffb460', 69, [-14, 42, -10], 72],
  bridge: ['#ffe4bd', 47],
  lighthouse: ['#ffce88', 47],
  fx: ['#ffcf8b', 76, [0, 38, 20]],
  vending: ['#f3a3c8', 78, [0, 31, 6]],
  vault: ['#ffc888', 79, null, 69],
  apartments: ['#ffce8d', 49, [0, 71, 8]],
  bazaar: ['#ffc481', 100],
  launchpad: ['#ffc482', 52],
  exchange: ['#90d6ff', 64],
  keys: ['#8ad8d6', 54],
  gold: ['#ffce7a', 68, null, 46],
  post: ['#ffd4a2', 50],
  dock: ['#a7ddd6', 67, null, 25],
  gallery: ['#fcbdde', 55, null, 6],
  agents: ['#dfd3a5', 62, null, 16],
};

const vertexShader = `
  attribute vec2 look;
  varying vec2 coords, style;
  varying vec3 hue;
  void main() {
    coords = uv;
    style = look;
    hue = instanceColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
  }
`;

const fragmentShader = `
  varying vec2 coords, style;
  varying vec3 hue;
  void main() {
    vec2 p = coords * 2. - 1.;
    float x = abs(p.x), y = coords.y;
    float alpha;
    if (style.x < .5 || style.x > 4.5) {
      float taper = x / mix(1., .52, smoothstep(.05, .97, y));
      float haze = exp(-taper * taper * 5.) * .31;
      float core = exp(-taper * taper * 23.) * (.5 + .22 * exp(-y * 7.));
      float fade = style.x > 4.5 ? smoothstep(.76, 1., y) : smoothstep(.49, .97, y);
      alpha = (haze + core) * smoothstep(0., .035, y) * (1. - fade);
    } else if (style.x < 1.5) {
      alpha = (1. - smoothstep(.44, 1., x)) * (1. - smoothstep(.45, 1., abs(p.y))) *
        (.48 * exp(-p.y * p.y * 3.) + .52 * exp(-p.y * p.y * 14.));
    } else if (style.x < 2.5) {
      float r = length(p);
      float ring = (r - .78) * (r - .78);
      alpha = .68 * exp(-ring * 1764.) + .32 * exp(-ring * 196.);
    } else if (style.x < 3.5) {
      alpha = exp(-dot(p, p) * 4.) * (1. - smoothstep(.6, 1., max(x, abs(p.y))));
    } else {
      float edge = length(p) - .78;
      float width = edge * edge;
      alpha = .76 * exp(-width * 510.) + .38 * exp(-width * 82.);
    }
    gl_FragColor = vec4(hue * (alpha * style.y), 1.);
  }
`;

export function createSpectacleRenderer(scene, places, { bridgeTops }) {
  const geometry = new PlaneGeometry(1, 1);
  const look = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
  geometry.setAttribute('look', look);
  const material = new ShaderMaterial({ vertexShader, fragmentShader, transparent: true,
    blending: AdditiveBlending, side: DoubleSide, depthWrite: false, toneMapped: false });
  const pool = new InstancedMesh(geometry, material, capacity);
  pool.instanceMatrix.setUsage(DynamicDrawUsage);
  pool.setColorAt(0, new Color());
  pool.instanceColor.setUsage(DynamicDrawUsage);
  pool.frustumCulled = false;
  // 内置拾取继续使用实例平面，包围球不随每帧实例位置重新构建。
  pool.geometry.computeBoundingSphere();
  pool.boundingSphere = pool.geometry.boundingSphere.clone();
  pool.boundingSphere.radius = Infinity;
  pool.count = 0;
  scene.add(pool);

  const designs = {};
  const axis = new Vector3(0, 1, 0), position = new Vector3(), scale = new Vector3(), projected = new Vector3();
  const matrix = new Matrix4(), facing = new Quaternion(), flat = new Quaternion();
  flat.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  const instancePlaces = new Array(capacity), instanceModes = new Uint8Array(capacity), hits = [];
  const points = new Map();
  for (const [id, [hue, width, local, lift = 0]] of Object.entries(styles)) {
    const place = places[id];
    if (!place) continue;
    const anchor = local && place.group ? place.group.localToWorld(new Vector3(...local)) : place.at.clone();
    points.set(id, new Vector3(0, -Infinity, 0));
    designs[id] = { color: new Color(hue), width, anchor, lift, yaw: place.group?.rotation.y ?? 0,
      radius: rippleRadii[id] ?? place.clear ?? width * .68 };
  }
  const tint = new Color(), rippleTint = new Color(), bridgeAccent = new Color('#b3dbec');

  function draw(id, mode, x, y, z, width, height, strength, rotation, color) {
    if (strength <= .015 || pool.count >= capacity) return;
    const i = pool.count++;
    matrix.compose(position.set(x, y, z), rotation, scale.set(width, height, 1));
    pool.setMatrixAt(i, matrix);
    pool.setColorAt(i, color);
    look.setXY(i, mode, strength);
    instancePlaces[i] = id;
    instanceModes[i] = mode;
  }

  function ripples(id, tier, age, far, design) {
    const { base } = places[id];
    const [dx, dz] = rippleOffsets[id] ?? noOffset;
    const major = tier === 'major';
    rippleTint.copy(design.color).multiplyScalar((.75 + .48 * far) * (id === 'stadium' ? .84 : 1));
    for (let i = 0; i < (major ? 3 : 1); i++) {
      const elapsed = age - i * 730;
      if (elapsed < 0 || elapsed >= 3550) continue;
      const reach = 1 + smoothstep(elapsed, 0, 2900);
      // 着色器的亮带位于平面的 .78 半径，校准到原场地尺寸。
      const diameter = design.radius * 2 / .78 * reach;
      const envelope = smoothstep(elapsed, 0, 250) * (1 - smoothstep(elapsed, 1050, 3550));
      draw(id, RIPPLE, base.x + dx, base.y + 2.4, base.z + dz, diameter, diameter * (id === 'stadium' ? .78 : 1),
        envelope * (major ? .92 : 1) * (.54 + .46 * far), flat, rippleTint);
    }
  }

  function render(show, now, camera, { low, reduced }) {
    const { place: id, tier } = show.entry;
    const design = designs[id];
    if (!design) return;
    const { anchor, width, color, lift, yaw } = design;
    const { x, y, z } = anchor;
    const age = Math.max(0, now - show.at);
    const phase = clamp(age / (show.until - show.at), 0, 1);
    const alpha = reduced ? .83 : smoothstep(age, 0, 300) * (1 - smoothstep(phase, .58, 1));
    const distance = camera.position.distanceTo(anchor);
    const far = smoothstep(distance, 180, 1350);
    const roof = places[id].at.y;
    const front = facing.setFromAxisAngle(axis, yaw);
    const strength = alpha * (.55 + .45 * far);
    tint.copy(color).multiplyScalar(.86 + far * .32);

    if (low || reduced) {
      facing.setFromAxisAngle(axis, Math.atan2(camera.position.x - x, camera.position.z - z));
      draw(id, LAMP, x, Math.max(y, roof - 9) + 2, z, width, 17, strength, facing, tint);
      return;
    }

    ripples(id, tier, age, far, design);

    if (id === 'stadium') {
      draw(id, RING, 0, 61, 0, 340 + 78 * phase, 236 + 55 * phase, strength, flat, tint);
      draw(id, RING, 0, 47, 0, 307, 211, strength * .48, flat, tint);
    } else if (id === 'apartments') {
      for (let row = 0; row < 6; row++) {
        const light = strength * smoothstep(age, 90 * row, 90 * row + 260);
        for (const col of [-1, 0, 1]) {
          draw(id, LAMP, x + col * 12 * Math.cos(yaw), y - row * 6,
            z - col * 12 * Math.sin(yaw), 10, 7.2, light * 1.28, front, tint);
        }
      }
      facing.setFromAxisAngle(axis, Math.atan2(camera.position.x - x, camera.position.z - z));
      const crown = strength * smoothstep(age, 540, 1000);
      draw(id, LAMP, x, roof - 6, z, 53, 12, crown, facing, tint);
      if (far > .1) draw(id, RING, x, roof + 28, z, 107, 73, crown * .76 * far, flat, tint);
    } else if (id === 'bridge') {
      if (tier === 'medium') tint.lerp(bridgeAccent, .58);
      for (const top of bridgeTops) {
        facing.setFromAxisAngle(axis, Math.atan2(camera.position.x - top.x, camera.position.z - top.z));
        draw(id, LAMP, top.x, top.y + 1, top.z, width, 16, strength, facing, tint);
        if (tier === 'medium') {
          draw(id, BEAM, top.x, top.y + 30, top.z, width, 133, strength * .87, facing, tint);
        }
      }
    } else {
      // 招牌和楼冠的亮带有较宽的软边，避免远景出现锯齿状细线。
      facing.setFromAxisAngle(axis, Math.atan2(camera.position.x - x, camera.position.z - z));
      const pulse = .8 + .2 * Math.sin(Math.PI * phase);
      draw(id, LAMP, x, y + 1, z, width, 17, strength * pulse, facing, tint);
      if (id === 'fx') {
        const boardX = x - 28.5 * Math.cos(yaw) + 10.3 * Math.sin(yaw);
        const boardZ = z + 28.5 * Math.sin(yaw) + 10.3 * Math.cos(yaw);
        draw(id, LAMP, boardX, 8.5, boardZ, 23, 7, strength * .83, facing, tint);
      }
      const offset = id === 'vending' ? 22 : width * .18;
      draw(id, LAMP, x + offset, y - 10, z + 12, width * .67, 13, strength * smoothstep(age, 180, 650), facing, tint);
      if (tier === 'medium' && far > .1) {
        // 总览用半透明屋顶余光保留可读性，近处仍以原建筑灯面为主。
        draw(id, RING, x, Math.max(y, roof - 8) + 3 + lift * far, z, width * 1.48, width * .91,
          strength * .72 * far, flat, tint);
        if (id === 'mint') {
          const flare = 175 * far;
          draw(id, BEAM, x, y + flare / 2, z, width * .65, flare, strength * .68 * far, facing, tint);
        }
      }
    }
    if (tier !== 'major') return;

    const sites = id === 'bridge' ? bridgeTops : [show.position ?? anchor];
    for (const [index, origin] of sites.entries()) {
      const { x, y, z } = origin;
      facing.setFromAxisAngle(axis, Math.atan2(camera.position.x - x, camera.position.z - z));
      const rise = smoothstep(age, 10, 640);
      const height = (id === 'mint' ? 955 : id === 'stadium' ? 750 : 715) * (.35 + .65 * rise) * (.44 + .56 * far);
      const beamWidth = (id === 'stadium' ? 278 : id === 'bridge' ? 160 : 224) * (.30 + .70 * far);
      const light = strength * (.42 + .43 * far) * (index ? .71 : 1);
      draw(id, BEAM, x, y + height / 2, z, beamWidth, height, light, facing, tint);
      draw(id, EMBER, x, y + 17, z, beamWidth * .46, 48, light * 1.12, facing, tint);
      if (!index && light > .05) {
        points.get(id).set(x, y + height * .48, z);
      }
      if (id !== 'mint' && id !== 'stadium') continue;
      const mint = id === 'mint';
      const burst = age >= burstTimes[2] ? 2 : age >= burstTimes[1] ? 1 : 0;
      const sparkCount = far > .8 ? 25 : 23;
      for (let i = 0; i < sparkCount; i++) {
        const travel = age - burstTimes[burst] - i % 7 * 36;
        const arc = travel / (1310 + i % 5 * 82);
        if (arc <= 0 || arc >= 1) continue;
        const angle = i * 2.39996 + burst * .89;
        const reach = (60 + i % 7 * 28) * arc * (mint ? 1.15 : 1.26);
        const lift = (mint ? 300 : 210) + i % 11 * (mint ? 41 : 27);
        const sparkY = y + lift * arc * (1.95 - arc) * (.58 + .42 * far);
        draw(id, EMBER, x + Math.cos(angle) * reach, sparkY, z + Math.sin(angle) * reach,
          11 + i % 4 * 3, 31 + i % 5 * 6, light * Math.sin(Math.PI * arc) * 1.05, facing, tint);
      }
    }
  }

  return {
    update(shows, now, camera, options, overlay) {
      const previous = pool.count;
      pool.count = 0;
      for (const point of points.values()) point.y = -Infinity;
      for (const show of shows) render(show, now, camera, options);
      overlay?.(draw, now, camera, options);
      if (previous || pool.count) {
        look.needsUpdate = pool.instanceMatrix.needsUpdate = pool.instanceColor.needsUpdate = true;
      }
    },
    pick(raycaster, before) {
      if (!pool.count) return null;
      hits.length = 0;
      pool.raycast(raycaster, hits);
      let place = null;
      for (const hit of hits) {
        const i = hit.instanceId, mode = instanceModes[i], uv = hit.uv;
        if (!instancePlaces[i] || hit.distance >= before || !uv || mode === RING || mode === RIPPLE) continue;
        const halfWidth = mode === BEAM ? .27 * (1 - .48 * smoothstep(uv.y, .05, .97)) : .42;
        if (Math.abs(uv.x - .5) > halfWidth || mode === BEAM && (uv.y < .035 || uv.y > .85)) continue;
        before = hit.distance;
        place = instancePlaces[i];
      }
      return place;
    },
    screen(id, camera, width, height) {
      const point = points.get(id);
      if (!point || !Number.isFinite(point.y)) return;
      const rayPoint = projected.copy(point).project(camera);
      if (Math.abs(rayPoint.x) > 1 || Math.abs(rayPoint.y) > 1 || Math.abs(rayPoint.z) > 1) return;
      return { x: (rayPoint.x + 1) * width / 2, y: (1 - rayPoint.y) * height / 2 };
    },
    clear() {
      pool.count = 0;
      for (const point of points.values()) point.y = -Infinity;
    },
  };
}
