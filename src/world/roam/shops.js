// 沿街细节仅随漫游模块加载。用城市自己的道路和楼体平面选址，同一批次复用附近实例。
import * as THREE from 'three';
import { LAMP_GLSL, LAMP_U } from '../facade.js';
import { rng } from '../kit.js';
import { ROAD_SURFACE_Y } from '../road-surface.js';
import { along, projectPoint, segmentsOf } from '../road-topology.js';
import { inSite } from '../site-footprint.js';
import { signAtlas } from '../street-style.js';
import { inDark, onLand } from '../world.js';

const TILE = 64;
const RANGE = 250;
const CELL = 96;
const VERGE_BANDS = [[1.02, 8.6, false], [8.55, 20, true], [19.95, 31, true]];
const VERGE_POINTS = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1], [0, 1], [0, -1]];
const tileKey = (x, z) => x + ',' + z;

function spatialIndex() {
  const buckets = new Map();
  const visit = (x0, z0, x1, z1, run) => {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) run(tileKey(x, z));
    }
  };
  return {
    add(item, x0, z0, x1 = x0, z1 = z0) {
      visit(x0, z0, x1, z1, key => {
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      });
    },
    query(x0, z0, x1, z1) {
      const result = new Set();
      visit(x0, z0, x1, z1, key => {
        for (const item of buckets.get(key) ?? []) result.add(item);
      });
      return result;
    },
  };
}

export function chooseShopFace(lot, roads) {
  const { x, z, w, d, rot = 0, h } = lot;
  if (h < 5.2 || w < 6 || d < 6) return null;
  let best = null, score = Infinity;
  for (const side of [-1, 1]) for (const wide of [true, false]) {
    const yaw = rot + (wide ? 0 : Math.PI / 2) + (side < 0 ? Math.PI : 0);
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    const depth = (wide ? d : w) * .5;
    const face = { x: x + nx * depth, z: z + nz * depth, nx, nz, yaw, width: wide ? w : d };
    const origin = [face.x, face.z];
    for (const road of roads) {
      const { a, b } = road;
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < .1 || Math.abs((dx * nx + dz * nz) / length) > .48) continue;
      const progress = projectPoint(origin, a, b);
      const [px, pz] = along(a, b, progress);
      const vx = px - face.x, vz = pz - face.z;
      const front = vx * nx + vz * nz;
      const sideways = Math.abs(vx * nz - vz * nx);
      const gap = front - road.w * .5;
      if (gap < .85 || gap > 19 || sideways > Math.max(3, gap * .55)) continue;
      const rank = gap + sideways * .8 + (road.cls < 3 ? 0 : 5);
      if (rank >= score) continue;
      score = rank;
      best = { ...face, gap };
    }
  }
  return best;
}

function roadGap([x, z], { a, b, w }) {
  const [px, pz] = along(a, b, projectPoint([x, z], a, b));
  return Math.hypot(px - x, pz - z) - w * .5;
}

// 每个片段在道路外沿展宽。若靠近另一车道、楼脚、场所或水面，优先缩短或移除。
export function planVerge(road, [x, z], length, nearbyRoads, free) {
  const { a, b, w } = road;
  const norm = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (norm < .1) return [];
  const tx = (b[0] - a[0]) / norm, tz = (b[1] - a[1]) / norm;
  const yaw = -Math.atan2(tz, tx), result = [];
  const otherRoads = nearbyRoads.filter(other => other !== road &&
    (!road.route || road.route !== other.route) && roadGap([x, z], other) < w * .5 + 39);
  const nearCorner = otherRoads.some(other => {
    const dx = other.b[0] - other.a[0], dz = other.b[1] - other.a[1];
    return Math.abs(tz * dx - tx * dz) > .48 * Math.hypot(dx, dz) && roadGap([x, z], other) < 13;
  });
  const clearPatch = (cx, cz, width, depth) => VERGE_POINTS.every(([u, v]) => {
    const along = u * width * .49, cross = v * depth * .49;
    const p = [cx + tx * along - tz * cross, cz + tz * along + tx * cross];
    return otherRoads.every(other => roadGap(p, other) > 1.13) && free(...p);
  });
  for (const side of [-1, 1]) for (const [inner, outer, green] of VERGE_BANDS) {
    let fitted;
    // 贴着楼脚时优先保留一条窄铺装，空出来的第二、三层布置绿化。
    band: for (const across of green ? [1, .60] : [1, .60, .33, .18]) {
      const depth = (outer - inner) * across;
      const offset = w * .5 + inner + depth * .5;
      const cx = x - tz * offset * side, cz = z + tx * offset * side;
      if (!free(cx, cz) || otherRoads.some(other => roadGap([cx, cz], other) <= 1.13)) continue;
      for (const width of [length, length * .67, length * .42]) {
        if (!clearPatch(cx, cz, width, depth)) continue;
        fitted = { x: cx, z: cz, width, depth, yaw, green };
        result.push(fitted);
        break band;
      }
    }
    if (!nearCorner || green || fitted?.width === length && fitted.depth === outer - inner) continue;
    // 转角的整块铺装有时要避让楼脚或另一条路，用较小的地砖补齐露出的条带。
    const columns = Math.ceil(length / 2.4), step = length / columns, rows = 4;
    const depth = (outer - inner) / rows;
    for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
      const u = (column + .5) * step - length * .5, v = inner + (row + .5) * depth;
      if (fitted && Math.abs(u) + step * .45 < fitted.width * .5 && v - inner + depth * .45 < fitted.depth) continue;
      const offset = (w * .5 + v) * side;
      const cx = x + tx * u - tz * offset, cz = z + tz * u + tx * offset;
      if (clearPatch(cx, cz, step, depth)) result.push({ x: cx, z: cz, width: step, depth, yaw, infill: true });
    }
  }
  return result;
}

function surroundings(roads, lots, clearance, places) {
  const street = spatialIndex(), parcels = spatialIndex(), strips = spatialIndex();
  for (const lot of lots) parcels.add(lot, lot.x, lot.z);
  for (const road of roads) {
    if (road.y || road.zone === 'sub' || road.zone === 'port') continue;
    for (const { a, b, minX, minZ, maxX, maxZ } of segmentsOf(road.pts)) {
      const segment = { a, b, w: road.w, cls: road.cls ?? 3, route: road };
      street.add(segment, minX - 26, minZ - 26, maxX + 26, maxZ + 26);
      if (road.site || road.name === 'site-link') continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.max(1, Math.ceil(length / 16));
      const width = length / count;
      if (width < 3.8) continue;
      for (let i = 0; i < count; i++) {
        const point = along(a, b, (i + .5) / count);
        strips.add({ point, width, segment }, ...point);
      }
    }
  }
  const sites = Object.values(places).flatMap(place => place.site ? [place.site] : []);
  const free = (x, z) => clearance(x, z) > .18 && onLand(x, z, 2) &&
    !sites.some(site => inSite(site, x, z, 2.3)) && !inDark(x, z, 1.6);
  return function* bakeTile(tx, tz) {
    const x0 = tx * TILE, z0 = tz * TILE, x1 = x0 + TILE, z1 = z0 + TILE;
    const local = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
    const faces = [], pavement = [];
    let count = 0;
    for (const lot of parcels.query(x0, z0, x1, z1)) {
      if (!local(lot.x, lot.z)) continue;
      const nearby = street.query(lot.x - 36, lot.z - 36, lot.x + 36, lot.z + 36);
      const face = chooseShopFace(lot, nearby);
      if (face) faces.push(face);
      if (++count % 8 === 0) yield;
    }
    count = 0;
    for (const { point, width, segment } of strips.query(x0, z0, x1, z1)) {
      if (!local(...point)) continue;
      const [x, z] = point;
      const nearby = street.query(x - 36, z - 36, x + 36, z + 36);
      pavement.push(...planVerge(segment, point, width, [...nearby], free));
      if (++count % 3 === 0) yield;
    }
    return { faces, pavement };
  };
}

function shopWindows(capacity) {
  const geometry = new THREE.PlaneGeometry();
  geometry.setAttribute('shopData', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec3 shopData;
      varying vec2 vUv; varying vec3 vShop;
      void main() {
        vUv = uv; vShop = shopData;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vShop;
      float box(vec2 p, vec2 a, vec2 b) {
        return step(a.x,p.x) * step(a.y,p.y) * step(p.x,b.x) * step(p.y,b.y);
      }
      float noise(float v) { return fract(sin(v * 127.1) * 43758.5453); }
      void main() {
        vec2 uv = vUv;
        float cafe = step(1.5,vShop.x);
        float exchange = step(.5,vShop.x) * (1.-cafe);
        float doorX = mix(mix(.50,.79,exchange),.18,cafe);
        float doorWidth = mix(.105,.078,cafe);
        float door = box(uv,vec2(doorX-doorWidth,.08),vec2(doorX+doorWidth,.90));
        float window = box(uv,vec2(.035,.19+.12*cafe),vec2(.965,.87));
        float glass = max(window,door);
        float count = 3. + vShop.x;
        vec2 p = vec2(uv.x * count,uv.y);
        float bay = floor(p.x);
        float mullion = 1. - smoothstep(.018,.033,abs(fract(p.x)-.5));
        float shelf = box(uv,vec2(.05,.26),vec2(.95,.29)) + box(uv,vec2(.05,.47),vec2(.95,.496));
        float row = step(.40,uv.y);
        float slot = floor(uv.x * 28.);
        float height = .035 + .095 * noise(slot + row * 28. + vShop.y * 101.);
        float bottle = box(vec2(fract(uv.x * 28.), uv.y - row * .21),vec2(.19,.287),vec2(.81,.287+height));
        float table = box(vec2(fract(uv.x * 5.), uv.y),vec2(.15,.35),vec2(.85,.371)) +
          box(vec2(fract(uv.x * 5.), uv.y),vec2(.46,.26),vec2(.54,.35));
        vec2 globe = vec2(fract(uv.x * 5.) - .5,(uv.y-.71)*3.2);
        float pendant = 1. - smoothstep(.08,.11,length(globe));
        float overhead = 1. - smoothstep(.02,.10,abs(uv.y-.80));
        float person = 0.;
        vec2 guy = vec2(.31 + .36 * vShop.y,.49);
        vec2 body = (uv - guy) / vec2(.044,.215);
        vec2 head = (uv - guy - vec2(0.,.175)) / vec2(.022,.068);
        if (vShop.y > .37) person = 1. - smoothstep(.88,1.05,min(dot(body,body),dot(head,head)));
        vec3 plaster = mix(vec3(.10,.055,.025),vec3(.26,.13,.052), vShop.z);
        vec3 light = mix(vec3(.56,.257,.088),vec3(1.28,.77,.35),vShop.z);
        light *= mix(vec3(1.14,.85,.73),vec3(.73,.93,1.13),exchange);
        light = mix(light,vec3(.98,.67,.43),cafe);
        vec3 interior = plaster + light * (.22 + .57 * overhead + .19 * noise(bay + vShop.y));
        float furniture = mix(shelf*.86+bottle*.68,table*.81,cafe);
        interior *= mix(1.,.19,clamp(furniture+person*.86,0.,1.)*(1.-door));
        interior += vec3(.78,.48,.22) * pendant * cafe * (1.-door);
        interior = mix(interior, interior * mix(.30,.54,cafe), door);
        interior += vec3(.035,.07,.10) * (1. - smoothstep(.003,.018,abs(uv.y - .85 + .07 * sin(uv.x * 15.))));
        float edge = max(mullion * (1.-door),box(uv,vec2(doorX+.04,.39),vec2(doorX+.06,.47))*.72);
        vec3 frame = mix(vec3(.038,.029,.034),vec3(.12,.077,.047),step(.5,vShop.z));
        gl_FragColor = vec4(mix(frame, mix(interior,frame,edge),glass),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.InstancedMesh(geometry, material, capacity);
}

function shopSigns(capacity, atlas) {
  const geometry = new THREE.PlaneGeometry();
  geometry.setAttribute('shopTile', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
  const material = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color().setScalar(1.65) });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float shopTile;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vMapUv = vec2((shopTile + mix(.022,.978,vMapUv.x)) / ${atlas.userData.signCount}.0,mix(.013,.987,vMapUv.y)*.5);
    `);
  };
  return new THREE.InstancedMesh(geometry, material, capacity);
}

function groundMaterial() {
  const material = new THREE.MeshBasicMaterial();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, LAMP_U);
    shader.vertexShader = 'varying vec3 vRoamPaving;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      vRoamPaving = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader = 'varying vec3 vRoamPaving;\n' + LAMP_GLSL + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = vRoamPaving.xz;
      float stone = step(diffuseColor.g,diffuseColor.r*1.12);
      vec2 joint = min(fract(p/vec2(1.35,.88)),1.-fract(p/vec2(1.35,.88)));
      float mm = min(joint.x,joint.y);
      float seam = (1.-smoothstep(.015,.037 + length(fwidth(p))*.12,mm))*stone;
      float variation = fract(sin(dot(floor(p*3.),vec2(12.9898,78.233))) * 43758.5453);
      diffuseColor.rgb *= (.42+variation*.095) * (1.-seam*.26);
      diffuseColor.rgb += lampAt(p) * (.42-seam*.075);
    `);
  };
  return material;
}

export function createRoamShops({ scene, roads, lots = [], clearance = () => Infinity, places = {}, skip = () => false }) {
  const atlas = signAtlas();
  const group = new THREE.Group();
  group.name = 'roam-street-shops';
  group.visible = false;
  const batches = {
    windows: shopWindows(180),
    signs: shopSigns(180, atlas),
    props: new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1080),
    paving: new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), groundMaterial(), 920),
  };
  for (const [name, mesh] of Object.entries(batches)) {
    mesh.name = 'roam-street-' + name;
    mesh.geometry.clearGroups();
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  scene.add(group);

  const bakeTile = surroundings(roads, lots, clearance, places);
  const cache = new Map();
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
  let wanted = [], pending = [], origin = [Infinity, Infinity], dirty = false, frames = 0;
  let shopCount = 0, pavingCount = 0;

  function place(mesh, x, y, z, w, h, d, yaw, style) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    matrix.makeRotationY(yaw).scale(scale.set(w, h, d)).setPosition(x, y, z);
    const i = mesh.count++;
    mesh.setMatrixAt(i, matrix);
    if (style) mesh.setColorAt(i, color.set(style));
  }

  function display(face) {
    const { nx, nz, x, z, yaw, width, gap } = face;
    const random = rng(Math.imul(x * 109 | 0, 197) ^ Math.imul(z * 307 | 0, 537));
    const variant = random();
    const seed = random(), warm = .27 + random() * .67;
    const widthScale = Math.min(width - .92, 12 + random() * 3.6);
    const shift = width > widthScale + 2 ? (random() - .5) * (width - widthScale - 1.1) : 0;
    const tile = Math.floor(random() * atlas.userData.signCount);
    const kind = [0, 2, 1, 2, 0, 1][tile];
    const floor = ROAD_SURFACE_Y;
    const mounted = (mesh, u, n, y, w, h, d, style) =>
      place(mesh, x + nz * u + nx * n, floor + y, z - nx * u + nz * n, w, h, d, yaw, style);
    const local = value => shift + value;
    const panel = batches.windows;
    const i = panel.count;
    mounted(panel, local(0), .043, 1.65, widthScale, 2.85, 1);
    if (panel.count > i) panel.geometry.attributes.shopData.setXYZ(i, kind, seed, warm);

    const sign = batches.signs, signWidth = widthScale * [.60, .49, .72][kind];
    const s = sign.count;
    mounted(sign, local(kind === 1 ? widthScale * .16 : 0), .30, 3.39, signWidth, [.66,.79,.59][kind], 1);
    if (s < sign.count) sign.geometry.attributes.shopTile.setX(s, tile);

    const props = batches.props;
    mounted(props, local(0), .15, 3.38, widthScale + .12, .80, .26, ['#584335','#484047','#35464c'][kind]);
    const overhang = Math.min(gap * .60, [1.25, .66, 1.56][kind]);
    mounted(props, local(0), .35 + overhang * .5, 2.98, widthScale + .15, .14, overhang, ['#93473d','#394951','#2d725f'][kind]);
    mounted(props, local(0), .39 + overhang, 2.96, widthScale + .18, .09, .07, ['#ab8864','#b2916e','#659488'][kind]);
    if (kind === 2) {
      const stripes = variant > .5 ? 4 : 5;
      for (let j = 0; j < stripes; j++) {
        const u = (j + .5) / stripes - .5;
        mounted(props, local(u * widthScale), .37 + overhang * .5, 2.981,
          widthScale * .44 / stripes, .153, overhang + .092, '#bda675');
      }
    }
    mounted(props, local(0), .36, .10, widthScale + .15, .20, .66, '#7b6a59');
    if (kind === 1) {
      for (const side of [-1, 1]) {
        mounted(props, local(side * widthScale * .501), .12, 1.65, .14, 2.96, .25, '#826950');
      }
    }
  }

  function refresh(point) {
    for (const mesh of Object.values(batches)) mesh.count = 0;
    const dist = item => (point[0] - item.x) ** 2 + (point[1] - item.z) ** 2;
    const show = list => wanted.flatMap(tile => cache.get(tile.key)?.[list] ?? [])
      .filter(item => dist(item) < RANGE ** 2 && !skip(item)).sort((a, b) => dist(a) - dist(b));
    const faces = show('faces');
    for (const face of faces.slice(0, batches.windows.instanceMatrix.count)) display(face);
    const pavement = show('pavement');
    for (const [i, p] of pavement.slice(0, batches.paving.instanceMatrix.count).entries()) {
      const { x, z, green, width, depth, yaw } = p;
      const varied = Math.abs((x * 7.3 + z * 5.7) % 4);
      const grass = green && varied > .72;
      // 高度按最终颜色分层：草色总在上；绿化带里涂成铺装色的块与普通铺装同层。
      // 否则相邻绿化块重叠处同高异色，会随视角在绿、黄之间来回闪。
      place(batches.paving, x, ROAD_SURFACE_Y + (grass ? .022 : p.infill ? .004 : .012), z,
        width, 1, depth, yaw, grass ? '#465840' : '#8a816e');
      if (grass && i % 3 === 0 && width >= 6) {
        place(batches.props, x, ROAD_SURFACE_Y + .16, z, Math.min(width * .52, 5.3),
          .32, 1.4, yaw, '#77705d');
        place(batches.props, x, ROAD_SURFACE_Y + .47, z, Math.min(width * .47, 4.9),
          .38, 1.14, yaw, varied > 2.9 ? '#60704a' : '#425744');
      }
    }
    shopCount = batches.windows.count;
    pavingCount = batches.paving.count;
    for (const mesh of Object.values(batches)) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    batches.windows.geometry.attributes.shopData.needsUpdate = true;
    batches.signs.geometry.attributes.shopTile.needsUpdate = true;
    dirty = false;
  }

  function requestTiles(point) {
    const [px, pz] = point;
    const x0 = Math.floor((px - RANGE) / TILE), x1 = Math.floor((px + RANGE) / TILE);
    const z0 = Math.floor((pz - RANGE) / TILE), z1 = Math.floor((pz + RANGE) / TILE);
    wanted = [];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const d = (px - (x + .5) * TILE) ** 2 + (pz - (z + .5) * TILE) ** 2;
      if (d < (RANGE + TILE * .65) ** 2) wanted.push({ x, z, d, key: tileKey(x, z) });
    }
    wanted.sort((a, b) => a.d - b.d);
    pending = wanted.filter(tile => !cache.has(tile.key));
    const nearbyKeys = new Set(wanted.map(tile => tile.key));
    for (const key of cache.keys()) {
      if (cache.size <= 150) break;
      if (!nearbyKeys.has(key)) cache.delete(key);
    }
    origin = [...point];
    dirty = true;
  }

  return {
    update(point, height = 0) {
      group.visible = height < 110;
      if (!group.visible) return;
      if ((point[0] - origin[0]) ** 2 + (point[1] - origin[1]) ** 2 > 32 ** 2) requestTiles(point);
      const until = performance.now() + 1.3;
      // 最近几个街区先显示，每帧划定少量 CPU 时间生成后续分块。
      for (let i = 0; pending.length && i < 18 && (i === 0 || performance.now() < until); i++) {
        const tile = pending[0];
        tile.iterator ??= bakeTile(tile.x, tile.z);
        const step = tile.iterator.next();
        if (step.done) {
          cache.set(tile.key, step.value);
          pending.shift();
          dirty = true;
        }
      }
      if (dirty && (++frames % 4 === 1 || pending.length === 0)) refresh(point);
    },
    localize() { atlas.userData.localize(); },
    stats() { return { shops: group.visible ? shopCount : 0, paving: group.visible ? pavingCount : 0, pending: pending.length }; },
    dispose() {
      group.removeFromParent();
      for (const mesh of Object.values(batches)) {
        mesh.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      atlas.dispose();
      cache.clear();
    },
  };
}
