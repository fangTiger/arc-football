import {
  Box3, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3,
} from 'three';
import { lang, t } from '../../../i18n.js';
import { glowBillboards, panel, signTex } from '../../../world/kit.js';
import { snowGLSL, snowUniforms } from '../../../world/snow-cover.js';
import { dressSolids } from '../dress-geometry.js';
import { starGeometry } from '../star-geometry.js';
import { bulbColor, morningReady } from './state.js';
import { mountBranch } from './branch.js';
import { preloadHouse } from './prefetch.js';

const wood = '#55382d', pine = '#245543', frost = '#bdcfe2', gold = '#f7c172';
const windows = new Color('#ffd08a').multiplyScalar(1.28);
const candle = new Color('#ffd9a0').multiplyScalar(2.4);

// 用三种实例批次拼出陡坡屋顶、嵌木山墙、窗格、烛台和常青枝。
function buildCabin(group) {
  const solids = dressSolids(), glows = [];
  // 只记下需要变化的实例，雪迹、花环和七扇玻璃仍共用原有绘制批次。
  const glass = [], decorations = [], traces = [];
  const collect = list => (mesh, i, matrix) => list.push({ mesh, i, matrix });
  const pane = collect(glass), festive = collect(decorations), track = collect(traces);
  const box = (x, y, z, w, h, d, tint, tilt = 0, bind) =>
    solids.piece('box', [x, y, z], [w, h, d], tint, 0, tilt, tint === windows ? pane : bind);
  const bud = (x, y, z, r, tint, tilt = 0, stretch = 1, bind) =>
    solids.piece('sprig', [x, y, z], [r * stretch, r, r], tint, 0, tilt, bind);

  box(0, .32, 0, 14.6, .7, 9.6, '#76605a');
  box(0, 3.28, 0, 14, 5.4, 9, '#9f6350');
  for (let i = 0; i < 14; i++) {
    const y = .85 + i * .37;
    for (let j = 0; j < 14; j++) {
      const x = j - 6.7 + i % 2 * .4;
      box(x, y, 4.49, .963, .344, .065, ['#a15843', '#b1644f', '#8d4b3c'][(j * 7 + i) % 3]);
    }
  }
  for (let i = 0; i < 37; i++) {
    const x = (i - 18) * .38, h = 4.6 - Math.abs(x) * .62;
    box(x, 5.77 + h / 2, 0, .38, h, 9, i % 2 ? '#b9845c' : '#cb9064');
  }
  box(0, 5.87, 0, 14.6, .4, 9.38, wood);
  for (const side of [-1, 1]) {
    const angle = -side * .555;
    box(side * 3.92, 7.98, 0, 9.6, .48, 11.5, wood, angle);
    box(side * 3.92, 8.38, 0, 9.58, .50, 11.65, frost, angle);
    box(side * 3.92, 7.89, 5.78, 9.6, .31, .16, '#a35d3c', angle);
    box(side * 6.94, 3.25, 0, .39, 5.38, 9.3, wood);
    box(side * 6.94, 3.25, 0, .42, 5.17, 8.36, '#955a42');
    for (const z of [-2.5, 2.5]) {
      box(side * 7.18, 3.34, z, .18, 3.52, 2.9, wood);
      box(side * 7.3, 3.34, z, .12, 3.08, 2.5, windows);
      box(side * 7.4, 3.34, z, .12, 3.26, .13, wood);
      box(side * 7.4, 3.34, z, .12, .15, 2.76, wood);
      box(side * 7.4, 1.68, z, .65, .21, 3.09, frost);
    }

    // 正面大窗，玻璃与前框之间留出摆树和蜡烛的空间。
    const x = side * 4.32;
    box(x, 3.17, 4.59, 4.18, 3.92, .24, wood);
    box(x, 3.17, 4.73, 3.77, 3.49, .08, windows);
    for (const offset of [-1, 1]) box(x + offset * 1.20, 3.17, 5.15, .105, 3.6, .105, wood);
    box(x, 4.15, 5.15, 3.89, .1, .105, wood);
    box(x, 1.29, 4.99, 4.46, .31, 1, wood);
    box(x, 1.49, 5.1, 4.45, .15, .86, frost);
    for (const sign of [-1, 1]) {
      box(x + sign * 1.94, 3.17, 4.93, .21, 3.75, .58, wood);
    }
    box(x, 5.05, 4.93, 4.28, .27, .77, wood);
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const xx = side * (.27 + t * 7.42), y = 10 - Math.abs(xx) * .62;
      bud(xx, y, 5.86, .106, candle);
      if (i % 2 === 0) glows.push([gold, 1.5, xx, y, 5.96, .25]);
    }
    // 两侧雪松和台阶边的灯笼。
    for (let i = 0; i < 3; i++) {
      const r = 1.3 - .28 * i;
      solids.piece('cone', [side * 7.62, 1.55 + i, 5.02], [r, 2.4, r], pine);
      solids.piece('cone', [side * 7.62, 1.97 + i, 5.02], [r * .74, 1.7, r * .74], frost);
    }
    box(side * 2, 1, 6, .64, 1.25, .64, wood);
    box(side * 2, 1.99, 6, .51, .74, .51, candle);
    box(side * 2, 2.44, 6, .8, .16, .8, '#634834');
    glows.push([gold, 4.8, side * 2, 1.99, 6.3, .39]);
  }

  for (const x of [-5.12, -4.62, -4.07, -3.57]) {
    const h = .83 + Math.cos(x * 4) * .26;
    box(x, 1.52 + h / 2, 4.92, .24, h, .24, '#fff5d6', 0, festive);
    bud(x, 1.69 + h, 4.92, .126, candle, Math.PI / 2, 1.88, festive);
  }
  box(4.32, 1.83, 4.88, .13, .67, .16, wood, 0, festive);
  for (let i = 0; i < 3; i++) {
    solids.piece('cone', [4.32, 2.52 + .62 * i, 4.89], [1.02 - i * .235, 1.52, .145],
      i % 2 ? '#2c5543' : '#15382f', 0, 0, festive);
  }
  for (let i = 0; i < 3; i++) box(0, .17 + i * .25, 6.55 - i * .63, 4 - i * .4, .33, 1.45, '#b2a195');
  box(0, 3.1, 4.6, 3.22, 4.94, .46, wood);
  for (let i = 0; i < 7; i++) box((i - 3) * .385, 3.04, 4.85, .365, 4.35, .19, i % 2 ? '#842f3b' : '#973844');
  bud(1.02, 2.52, 5.04, .15, gold);
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * i / 11, x = .78 * Math.cos(a), y = 3.56 + .78 * Math.sin(a);
    bud(x, y, 5.05, .18, i % 2 ? pine : '#367653', a + .9, 1.69, festive);
    if (i % 3 === 0) bud(x, y, 5.26, .092, i % 2 ? '#ca4550' : gold, 0, 1, festive);
  }
  for (const side of [-1, 1]) {
    bud(side * .18, 2.84, 5.28, .15, '#d74544', side * .34, 1.8, festive);
    box(side * .12, 2.59, 5.27, .13, .59, .08, '#d74544', side * .39, festive);
  }
  // 山墙阁楼小窗、砖烟囱与收口雪帽。
  for (const [r, z, tint] of [[1.16, 4.59, wood], [.94, 4.74, windows]]) {
    solids.piece('sprig', [0, 7.74, z], [r, r, .12], tint, 0, 0, tint === windows ? pane : undefined);
  }
  box(0, 7.74, 4.86, .13, 1.94, .13, wood);
  box(0, 7.74, 4.86, 1.94, .13, .13, wood);
  box(-4.63, 9.33, -1.22, 1.63, 4.75, 1.62, '#693a36');
  for (let i = 0; i < 10; i++) {
    box(-4.63, 8.09 + .38 * i, -1.22, 1.7, .335, 1.69, i % 2 ? '#944a40' : '#ab5a42');
  }
  box(-4.63, 11.88, -1.22, 2.16, .39, 2.15, wood);
  box(-4.63, 12.15, -1.22, 2.24, .23, 2.24, frost);
  // 屋脊东坡两道平行滑痕，凹槽两侧是滑板推起的薄雪。
  for (const center of [2.65, 4.46]) {
    for (const edge of [-1, 0, 1]) {
      const x = center + edge * .16;
      const y = 8.38 + .25 / Math.cos(.555) - (x - 3.92) * Math.tan(.555);
      box(x, y + .025, .14, edge ? .082 : .31, edge ? .105 : .036, 10.64,
        edge ? '#e0edf9' : '#56738e', -.555, track);
    }
  }
  // 门前的雪被压实成一串左右交替的靴印，脚跟朝外。
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1, x = side * .33 + .033 * i * i, z = 7.84 + i * 1.18;
    const yaw = side * .11 + i * .049;
    for (const offset of [-.15, .34]) {
      const dx = Math.sin(yaw) * offset, dz = Math.cos(yaw) * offset;
      for (const rim of [true, false]) {
        const width = rim ? .286 : .22, depth = (offset < 0 ? .324 : .131) + (rim ? .071 : 0);
        solids.piece('sprig', [x + dx, rim ? .008 : .039, z + dz], [width, .024, depth],
          rim ? '#c4d6df' : '#39465a', yaw, 0, track);
      }
    }
  }
  solids.mount(group);
  const material = group.children[0].material;
  // 给同批次的侧面和底面压暗，沿用城市低多边形的明暗层次，不新增灯光。
  material.vertexColors = true;
  for (const { geometry } of group.children) {
    const normal = geometry.attributes.normal, shading = [];
    for (let i = 0; i < normal.count; i++) {
      const k = .72 + normal.getY(i) * .24 + normal.getZ(i) * .26;
      shading.push(k, k, k);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(shading, 3));
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, snowUniforms());
    shader.fragmentShader = snowGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (diffuseColor.b > diffuseColor.r && diffuseColor.b > .4) {
        outgoingLight = mix(snowTint(vec3(.16)), outgoingLight, .24 + uSnow * .49 + uWinterFrost * .18);
      }
      #include <opaque_fragment>`);
  };
  const sign = panel(signTex('built on Arc', { bg: '#42291f', border: gold, glow: 0,
    w: 512, h: 116, font: 'italic 68px Georgia, serif' }), 2.42, .55, 1);
  sign.position.set(0, 5.56, 5.03);
  group.add(sign, glowBillboards(glows));
  const hide = new Matrix4().makeScale(0, 0, 0);
  function visible(list, show) {
    for (const { mesh, i, matrix } of list) {
      mesh.setMatrixAt(i, show ? matrix : hide);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const dark = new Color('#213146'), tint = new Color();
  let morning, packed, fading, level;
  function sync(label, tracks, takenDown, now) {
    if (morning !== tracks) {
      morning = tracks;
      visible(traces, morning);
      label.dataset.tracks = morning ? 'on' : 'off';
    }
    if (packed !== takenDown) {
      fading = packed === false && takenDown ? now : undefined;
      packed = takenDown;
      visible(decorations, !packed);
      label.dataset.wreath = packed ? 'off' : 'on';
    }
    if (fading == null && level !== undefined && level === Number(packed)) return;
    level = fading == null ? Number(packed) : Math.min(1, (now - fading) / 2900);
    if (level === 1) fading = undefined;
    label.dataset.windows = fading != null ? 'fading' : packed ? 'dark' : 'lit';
    tint.copy(windows).lerp(dark, level);
    for (const { mesh, i } of glass) {
      mesh.setColorAt(i, tint);
      mesh.instanceColor.needsUpdate = true;
    }
  }
  return { material, sign, sync };
}

function windowTree(group) {
  const bulbs = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial(), 17);
  bulbs.name = 'house-window-lights';
  const transform = new Matrix4();
  const star = starGeometry(.363), spire = new ConeGeometry(.157, .72, 6);
  const topper = new Mesh(star, new MeshBasicMaterial({ side: DoubleSide }));
  topper.position.set(4.32, 4.51, 5.03);
  group.add(bulbs, topper);
  let previous;
  return {
    sync({ lights, topper: selection, litAt, bulbFixed, on, takenDownAt }) {
      const style = lights.style;
      bulbs.visible = Boolean(!takenDownAt && litAt && bulbFixed && on);
      topper.visible = Boolean(!takenDownAt && selection);
      topper.geometry = selection?.style === 'glass' ? spire : star;
      topper.rotation.z = selection?.tilt ?? 0;
      topper.material.color.set(selection?.style === 'tin' ? '#b5c6d4' : gold)
        .multiplyScalar(bulbs.visible ? 1.7 : .56);
      if (style === previous) return;
      previous = style;
      for (let i = 0; i < bulbs.count; i++) {
        const t = i / bulbs.count, x = (.77 - t * .55) * Math.sin(t * Math.PI * 5.5 - 1);
        transform.makeScale(.076, style === 'bubble' ? .152 : .094, .056);
        bulbs.setMatrixAt(i, transform.setPosition(4.32 + x, 1.99 + t * 2.22, 5.067));
        bulbs.setColorAt(i, new Color(bulbColor(style, i)).multiplyScalar(2.45));
      }
      bulbs.instanceMatrix.needsUpdate = bulbs.instanceColor.needsUpdate = true;
    },
    dispose() { (topper.geometry === star ? spire : star).dispose(); },
  };
}

function chimney(group) {
  const smoke = new InstancedMesh(new IcosahedronGeometry(1, 0),
    new MeshBasicMaterial({ color: '#c8c1be', transparent: true, opacity: .112, depthWrite: false }), 18);
  smoke.name = 'house-chimney-smoke';
  smoke.frustumCulled = false;
  group.add(smoke);
  const matrix = new Matrix4();
  return (now, banked) => {
    smoke.visible = !banked;
    if (banked) return;
    for (let i = 0; i < smoke.count; i++) {
      const t = (now / 6600 + i / smoke.count) % 1;
      const size = (.54 + 1.25 * t) * Math.min(1, 4 * (1 - t));
      const shift = t * t * 6 + Math.sin(t * 12 + now * .001) * t;
      matrix.makeScale(size, size * .78, size);
      smoke.setMatrixAt(i, matrix.setPosition(-4.63 + shift, 12.3 + t * 10, -1.22 + t * .8));
    }
    smoke.instanceMatrix.needsUpdate = true;
  };
}

export function mountExterior({ scene, camera, world, places, hud, tree, enter, read }) {
  // 避开树座、东南侧礼物堆和西侧雪人场。
  const group = new Group(), { x, z } = tree.target;
  group.name = 'xmas-house';
  group.position.set(x - 10, .4, z + 44);
  if (!world.seasonSite(group.position.x, group.position.z, 12)) throw new Error('小屋落点与道路或场地重叠');
  const { material, sign, sync } = buildCabin(group);
  const cottage = group.children[0];
  const proxy = windowTree(group), drift = chimney(group);
  const branch = mountBranch({ scene, group, camera, hud, tree });
  let saved = read();
  branch.sync(saved);
  proxy.sync(saved);
  drift(0, saved.bankedAt);
  scene.add(group);
  group.updateMatrixWorld(true);

  const label = document.createElement('button'), title = document.createElement('span');
  const card = document.createElement('aside'), heading = document.createElement('strong');
  const inside = document.createElement('button');
  label.className = 'city-pin xmas-house-label';
  label.type = inside.type = 'button';
  card.id = 'xmas-house-card';
  card.className = 'city-glass xmas-house-card';
  inside.className = 'city-primary';
  label.setAttribute('aria-controls', card.id);
  label.append(title);
  card.append(heading, inside);
  const at = group.position.clone().add(new Vector3(0, 11.3, 0));
  const detach = hud.attachSeasonLabel({
    id: group.name, el: label, point: at, card,
    visible: () => camera.position.distanceToSquared(at) < 520 ** 2,
    onLocalize() {
      const zh = lang() === 'zh';
      title.textContent = heading.textContent = zh ? '圣诞小屋' : 'The Christmas House';
      inside.textContent = zh ? '进屋过节' : 'Step inside';
    },
  });
  let hideTimer;
  function close() {
    clearTimeout(hideTimer);
    card.hidden = true;
    material.color.setScalar(1);
    label.setAttribute('aria-expanded', 'false');
  }
  function hover(pointer) {
    clearTimeout(hideTimer);
    if (!pointer) { hideTimer = setTimeout(close, 270); return; }
    if (!card.hidden) return;
    preloadHouse();
    card.hidden = false;
    label.setAttribute('aria-expanded', 'true');
    material.color.setRGB(1.31, 1.22, 1.1);
    const rect = label.getBoundingClientRect();
    const left = pointer.clientX ?? rect.right, top = pointer.clientY ?? rect.top;
    card.style.left = Math.max(10, Math.min(innerWidth - card.offsetWidth - 10, left + 14)) + 'px';
    card.style.top = Math.max(10, Math.min(innerHeight - card.offsetHeight - 10, top - 16)) + 'px';
  }
  label.onpointerenter = label.onfocus = card.onpointerenter = card.onfocusin = hover;
  label.onpointerleave = label.onblur = card.onpointerleave = card.onfocusout = () => hover(null);
  label.onkeydown = card.onkeydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  };
  const focus = () => hud.focusSeasonPlace(group.name);
  inside.onclick = () => { close(); enter(); };
  // 名签和其他场所一样先飞到近景，悬停卡里的按钮仍可直接进屋。
  label.onclick = () => { close(); focus(); };
  const bounds = new Box3().setFromObject(cottage);
  const sight = new Raycaster(), hits = [];
  const base = group.position.clone().add(new Vector3(0, 0, 5.8));
  const place = {
    base, id: group.name, district: 'park', status: 'live', clear: 12, hover,
    tourView: { pos: [base.x + 10, 14, base.z + 22], target: [base.x, 5, base.z - 5.8], fov: 40 },
    view: { pos: [x + 88, 64, z + 147], target: [x - 24, 42, z + 21], fov: 42 },
    panelTitle: 'cityPanel_xmas-house',
    panelActions(root, button) {
      const inside = button(t('cityHouseEnter'), () => enter(), 'city-primary');
      const fireside = button(t('cityHouseFireside'), () => enter(true));
      for (const action of [inside, fireside]) action.onpointerenter = action.onfocus = preloadHouse;
      root.append(inside, fireside);
    },
    hit(ray, before) {
      if (place.pick(ray, before)) return { open: focus, season: place };
      if (tree.pick?.(ray, before)) return { open: focus };
    },
    pick(ray, before) {
      if (!ray.intersectsBox(bounds)) return false;
      sight.ray.copy(ray);
      sight.far = before;
      hits.length = 0;
      cottage.raycast(sight, hits);
      return hits.length > 0;
    },
  };
  // 不参与常设场所的热度、交易、导览卡枚举。
  Object.defineProperty(places, group.name, { value: place, configurable: true });
  let refresh = 0, tracks = morningReady(saved);
  sync(label, tracks, !!saved.takenDownAt, 0);
  return {
    update(now) {
      if (now >= refresh) {
        refresh = now + 450;
        saved = read();
        tracks = morningReady(saved);
        branch.sync(saved);
        proxy.sync(saved);
      }
      sync(label, tracks, !!saved.takenDownAt, now);
      drift(now, saved.bankedAt || saved.takenDownAt);
    },
    dispose() {
      close();
      detach();
      if (places[group.name] === place) delete places[group.name];
      group.removeFromParent();
      proxy.dispose();
      branch.dispose();
      sign.material.map.dispose();
      const materials = new Set();
      for (const object of group.children) {
        object.dispose?.();
        object.geometry.dispose();
        materials.add(object.material);
      }
      for (const mat of materials) mat.dispose();
    },
  };
}
