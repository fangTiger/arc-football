import {
  Box3, Raycaster, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3,
} from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { teamOfAddr } from '../../match/rules.js';
import { rng } from '../../world/kit.js';
import { PARK } from '../../world/world.js';
import { snowGLSL, snowUniforms } from '../../world/snow-cover.js';
import { adventDoor } from '../calendar.js';
import { starGeometry } from './star-geometry.js';
import { treeFreshMs } from './ledger.js';
import { preloadHouse } from './house/prefetch.js';

const lightsCount = 3000, ornamentCount = 600, height = 87;
const types = ['mint', 'burn', 'bridge', 'whale', 'x402', 'eurc.transfer', 'vault', 'sample'];
const colors = ['#d9af58', '#bb714b', '#85bbd4', '#a9dcf1', '#cbab67', '#829fde', '#cbdbe1', '#af7982'];
const amber = new Color('#ffe3b0').multiplyScalar(1.26);
const teams = [new Color('#55d6e5'), new Color('#ffa34f')];
const ornamentShapes = () => [
  new CylinderGeometry(1, 1, .25, 7).rotateX(Math.PI / 2),
  new CylinderGeometry(.46, .55, 2.3, 5).rotateZ(.58),
  new CylinderGeometry(.8, 1.2, .44, 4).rotateZ(Math.PI / 2),
  new IcosahedronGeometry(1.12, 0),
  new CylinderGeometry(.66, .66, 1.52, 4),
  starGeometry(1.48),
  new ConeGeometry(.86, 1.6, 7),
  new CylinderGeometry(.96, .96, .42, 4).rotateX(Math.PI / 2),
];

export function createLedgerTree({ scene, hud, net, openSite, onLight, ledger, enter }) {
  const x = PARK.cx + 72, z = PARK.cz - 26;
  if (!openSite(x, z, 28)) throw new Error('圣诞树落点与道路或场地重叠');
  const group = new Group();
  group.name = 'ledger-christmas-tree';
  group.position.set(x, .42, z);
  const random = rng(91983), transform = new Object3D(), color = new Color();
  const warm = new Float32Array(lightsCount);
  const lightPositions = [];
  const recent = new Map([...ledger.freshLights()].map(row => [row.index % lightsCount, row])), ornaments = [], resources = [];
  let date, paintAt = 0, changed = true, largest, lastStats, expanded = false, over = false;
  let firstGift, unlitRings, skyWithdrawal = 0, starDetached = false;
  let statsAt = 0, cardAt = 0, starChangedAt = -Infinity, midnightFlash = -Infinity;
  const invisible = new Color('#111407');
  const pine = new MeshStandardMaterial({ roughness: .93 });
  pine.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, snowUniforms());
    shader.fragmentShader = snowGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float snowTop = smoothstep(.10, .77, (vec4(normal, 0.) * viewMatrix).y);
      outgoingLight = mix(outgoingLight, snowTint(vec3(.05)), snowTop * (uSnow * .69 + uWinterFrost * .25));
      #include <opaque_fragment>`);
  };

  function batch(geometry, material, capacity) {
    const mesh = new InstancedMesh(geometry, material, capacity);
    group.add(mesh);
    resources.push(mesh, geometry, material);
    return mesh;
  }
  function set(mesh, i, x, y, z, sx, sy = sx, sz = sx, yaw = 0) {
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.y = yaw;
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
  }
  function radius(y) { return 25.6 * (1 - y / height) ** .83 + .35; }
  const trunk = batch(new CylinderGeometry(1.9, 3.4, 24, 10),
    new MeshStandardMaterial({ color: '#493427', roughness: 1 }), 1);
  set(trunk, 0, 0, 12, 0, 1);
  const branches = batch(new ConeGeometry(1, 1, 11, 2), pine, 9 + 360);
  for (let i = 0; i < 9; i++) {
    const y = 9 + i * 7.9;
    const r = radius(y);
    set(branches, i, 0, y + 9, 0, r, 22 - i * .42, r, i * .61);
    branches.setColorAt(i, color.set(i % 3 ? '#2d5847' : '#1f3b2d'));
  }
  for (let i = 9; i < branches.count; i++) {
    const y = 9 + random() * 72;
    const a = random() * Math.PI * 2, r = radius(y) * (.67 + random() * .34);
    const size = 1.2 + random() * Math.min(4.4, r * .25);
    set(branches, i, Math.cos(a) * r, y, Math.sin(a) * r, size, size * 2.4, size, a);
    branches.setColorAt(i, color.set('#32604c').multiplyScalar(.62 + random() * .53));
  }
  const platform = batch(new CylinderGeometry(1, 1.06, 1, 40),
    new MeshStandardMaterial({ color: '#38363a', roughness: .91 }), 1);
  set(platform, 0, 0, .1, 0, 26, .8, 26);
  const posts = batch(new CylinderGeometry(.23, .28, 2.8, 5),
    new MeshStandardMaterial({ color: '#7d694d', roughness: .85 }), 40);
  for (let i = 0; i < posts.count; i++) {
    const a = i * Math.PI * 2 / posts.count;
    set(posts, i, Math.cos(a) * 27, 1.4, Math.sin(a) * 27, 1);
  }
  const bulbs = batch(new IcosahedronGeometry(1, 0), new MeshBasicMaterial({ color: 'white', toneMapped: false }), lightsCount);
  for (let i = 0; i < lightsCount; i++) {
    const f = i / (lightsCount - 1), y = 9 + 75 * f;
    const a = f * Math.PI * 52 + random() * .19;
    const r = radius(y) * (1.04 + .09 * random());
    const size = .25 + random() * .28;
    warm[i] = .29 + random() * .71;
    const point = new Vector3(Math.cos(a) * r, y + random() * 2, Math.sin(a) * r);
    lightPositions.push(point.clone().add(group.position));
    set(bulbs, i, point.x, point.y, point.z, size);
    bulbs.setColorAt(i, color.copy(amber).multiplyScalar(.55 * warm[i]));
  }
  const trinkets = ornamentShapes().map((geometry, i) => {
    const mesh = batch(geometry,
      new MeshBasicMaterial({ color: colors[i], side: DoubleSide }), ornamentCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  });
  const starMaterial = new MeshBasicMaterial({ side: DoubleSide, color: '#ffd996', toneMapped: false });
  const star = batch(starGeometry(5.8), starMaterial, 2);
  set(star, 0, 0, height + 4.5, 0, 1);
  set(star, 1, 0, height + 4.5, 0, 1, 1, 1, Math.PI / 2);
  const giftBox = new MeshBasicMaterial({ color: '#c54b46' });
  const ribbon = new MeshBasicMaterial({ color: '#f6cb85' });
  const parcel = batch(new CylinderGeometry(4.8, 4.8, 5.3, 4), giftBox, 1);
  const bow = batch(new CylinderGeometry(1.35, 1.35, 5.8, 4), ribbon, 1);
  set(parcel, 0, -17, 3, 17, 1, 1, 1, Math.PI / 4);
  set(bow, 0, -17, 3.4, 17, 1, 1, 1, Math.PI / 4);
  parcel.visible = bow.visible = false;
  scene.add(group);
  group.updateMatrixWorld(true);
  const bounds = new Box3(
    new Vector3(x - 27, 0, z - 27),
    new Vector3(x + 27, height + 11, z + 27),
  );
  const sight = new Raycaster(), hits = [], entry = new Vector3(), middle = bounds.getCenter(new Vector3());
  function pick(ray, before) {
    if (!ray.intersectBox(bounds, entry)) return false;
    // 总览里大树只有十来个像素宽，逐面拾取容易从灯点之间漏过；远看时按包围盒命中。
    if (ray.origin.distanceTo(middle) > 500) return ray.origin.distanceTo(entry) <= before;
    sight.ray.copy(ray);
    sight.far = before;
    hits.length = 0;
    for (const part of [trunk, branches, star]) if (part.visible) part.raycast(sight, hits);
    return hits.length > 0;
  }

  const label = document.createElement('button');
  label.className = 'city-pin xmas-tree-label';
  label.type = 'button';
  const title = document.createElement('span');
  label.append(title);
  const card = document.createElement('aside');
  card.className = 'city-glass xmas-tree-card';
  card.id = 'xmas-tree-card';
  const heading = document.createElement('strong'), explanation = document.createElement('p');
  const today = document.createElement('p'), max = document.createElement('p'), link = document.createElement('a');
  const tag = document.createElement('button'), gift = document.createElement('button');
  tag.type = gift.type = 'button';
  tag.hidden = gift.hidden = true;
  tag.onclick = () => bus.emit('season:gift', largest);
  gift.onclick = () => bus.emit('season:gift', { ...firstGift, first: true });
  const inside = document.createElement('button');
  inside.type = 'button';
  inside.id = 'xmas-tree-enter';
  inside.className = 'city-primary';
  inside.onclick = () => {
    expanded = over = false;
    showCard();
    enter();
  };
  card.append(heading, inside, explanation, today, max, tag, link, gift);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  label.setAttribute('aria-controls', card.id);
  const detach = hud.attachSeasonLabel({ el: label, point: new Vector3(x, height + 11, z), card,
    onLocalize() { localize(); } });

  function showCard() {
    const visible = !label.hidden && (over || expanded);
    if (card.hidden && visible) preloadHouse();
    card.hidden = !visible;
    label.setAttribute('aria-expanded', String(expanded));
    if (card.hidden) return;
    const rect = label.getBoundingClientRect();
    card.style.left = Math.max(10, Math.min(innerWidth - card.offsetWidth - 10, rect.right + 10)) + 'px';
    card.style.top = Math.max(64, Math.min(innerHeight - card.offsetHeight - 14, rect.top)) + 'px';
  }
  // 卡片与标签之间留有空隙，让指针和键盘焦点都能移入卡片。
  let hideCard;
  label.onpointerenter = card.onpointerenter = label.onfocus = card.onfocusin = () => {
    clearTimeout(hideCard);
    over = true;
    showCard();
  };
  label.onpointerleave = card.onpointerleave = label.onblur = card.onfocusout = () => {
    clearTimeout(hideCard);
    hideCard = setTimeout(() => { over = false; showCard(); }, 240);
  };
  // 与常设场所的名签一致：点名签飞到大树与小屋的近景并打开场所面板，悬停仍显示灯数卡。
  label.onclick = () => {
    clearTimeout(hideCard);
    expanded = over = false;
    showCard();
    hud.focusSeasonPlace('xmas-house');
  };
  label.onkeydown = event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    expanded = over = false;
    showCard();
  };

  function localize() {
    const zh = lang() === 'zh';
    title.textContent = heading.textContent = zh ? '圣诞树' : 'Christmas Tree';
    inside.textContent = zh ? '进屋过节' : 'Step inside';
    explanation.textContent = zh ? '每盏新亮的灯都是一笔真实的 USDC 转账。' : 'Every new light is a real USDC transfer.';
    link.textContent = zh ? '查看交易' : 'View transaction';
    tag.textContent = zh ? '查看礼物签' : 'View gift tag';
    gift.textContent = zh ? '查看圣诞第一笔已观测转账' : 'First observed Christmas transfer';
    if (lastStats) paintStats(lastStats, zh);
  }
  function paintStats(stats, zh = lang() === 'zh') {
    const format = new Intl.NumberFormat(zh ? 'zh' : 'en', { maximumFractionDigits: 6 });
    const count = format.format(stats.today), fresh = format.format(stats.fresh);
    today.textContent = zh ? `本页今日点亮 ${count} 盏 · 近三分钟 ${fresh} 盏`
      : `Lights lit today on this page · ${count} · Last three minutes · ${fresh}`;
    const amount = stats.largest && format.format(stats.largest.amount);
    max.textContent = zh ? (amount ? `近一小时已观测最大额 · 一笔 ${amount} USDC 转账` : '近一小时暂无已观测转账')
      : (amount ? `Largest observed in the past hour · A ${amount} USDC transfer` : 'No transfers observed in the past hour');
    const hash = stats.largest?.hash;
    label.title = max.textContent;
    tag.hidden = !(typeof stats.largest?.payload?.amountRaw === 'bigint');
    link.hidden = !tag.hidden || !/^0x[\da-f]{64}$/i.test(hash ?? '');
    if (!link.hidden) link.href = net.tx + hash;
    else link.removeAttribute('href');
  }
  function ornament(kind, now) {
    const type = types.indexOf(kind === 'fx.settle' ? 'eurc.transfer' : kind);
    if (type < 0 || type >= adventDoor(date) - 1) return;
    const y = 13 + random() * 68, a = random() * Math.PI * 2, r = radius(y) * 1.11;
    ornaments.push({ type, now, y, a, r });
    if (ornaments.length > ornamentCount) ornaments.shift();
    changed = true;
  }
  const cutoff = () => unlitRings == null ? skyWithdrawal : unlitRings / 30;
  function renderOrnaments(now) {
    while (ornaments.length && ornaments[0].now <= now - 30 * 60_000) { ornaments.shift(); changed = true; }
    if (!changed) return;
    for (const mesh of trinkets) mesh.count = 0;
    for (const { type, y, a, r } of ornaments) {
      if (type >= adventDoor(date) - 1 || y / height < cutoff()) continue;
      const mesh = trinkets[type];
      set(mesh, mesh.count++, Math.cos(a) * r, y, Math.sin(a) * r, 1, 1, 1, a);
    }
    for (const mesh of trinkets) mesh.instanceMatrix.needsUpdate = true;
    changed = false;
  }

  return {
    pick,
    target: new Vector3(x, 49, z),
    starPoint: new Vector3(x, group.position.y + height + 4.5, z),
    get starVisible() { return !starDetached; },
    skyTransition(withdrawal, detached) {
      if (skyWithdrawal !== withdrawal) changed = true;
      skyWithdrawal = withdrawal;
      starDetached = detached;
      star.visible = !starDetached;
    },
    date(value) {
      if (adventDoor(value) !== (date && adventDoor(date))) changed = true;
      date = value;
    },
    farewell(rings) {
      if (unlitRings !== rings) { unlitRings = rings; changed = true; }
    },
    flashStar(now) { midnightFlash = now; },
    clearMidnight() { midnightFlash = -Infinity; },
    firstGift(event) {
      firstGift = event;
      parcel.visible = bow.visible = Boolean(event);
      gift.hidden = !event;
    },
    snapshot: ledger.snapshot,
    stats: () => lastStats,
    sample(count, now) {
      for (let i = 0; i < Math.min(count, ornamentCount); i++) ornament('sample', now);
    },
    events({ raw = [], compound = [] }, now) {
      for (const event of raw) {
        const row = ledger.add(event, now);
        if (row) {
          recent.set(row.index % lightsCount, row);
          onLight({ type: 'light', amount: row.amount, kind: event.kind, blockTime: event.blockTime, point: lightPositions[row.index % lightsCount] });
        }
        if (event.kind === 'eurc.transfer') ornament(event.kind, now);
      }
      for (const event of compound) ornament(event.kind, now);
    },
    update(now, wall) {
      if (now >= paintAt || changed && now >= paintAt - 70) {
        paintAt = now + 100;
        for (const [i, row] of recent) if (wall - row.received >= treeFreshMs) recent.delete(i);
        for (let i = 0; i < lightsCount; i++) {
          const row = recent.get(i);
          const enabled = i / lightsCount >= cutoff();
          color.copy(enabled ? amber : invisible).multiplyScalar(!enabled && unlitRings ? 0 : .42 + warm[i] * .63);
          if (enabled && row) {
            const freshness = Math.min(1, (treeFreshMs - (wall - row.received)) / 25000);
            color.lerp(teams[teamOfAddr(row.from ?? '') ?? 0], freshness)
              .multiplyScalar(1 + freshness * Math.min(1.6, Math.log10(1 + row.amount) * .26));
          }
          bulbs.setColorAt(i, color);
        }
        bulbs.instanceColor.needsUpdate = true;
        renderOrnaments(wall);
      }
      if (now >= statsAt) {
        statsAt = now + 550;
        lastStats = ledger.read(wall);
        const next = lastStats.largest;
        if (next && largest?.amount && next.amount > largest.amount) starChangedAt = now;
        largest = next;
        paintStats(lastStats);
      }
      const tint = date.getMonth() === 11 && date.getDate() >= 25 ? '#fff2d8' : '#ffd084';
      const spark = Math.max(0, 1 - (now - starChangedAt) / 1500);
      starMaterial.color.set(tint).multiplyScalar((largest ? 1.2 + Math.min(.75, Math.log10(1 + largest.amount) * .12) : .67) + spark * .85);
      const flash = Math.max(0, 1 - (now - midnightFlash) / 3000);
      if (flash) starMaterial.color.lerp(color.set('#fff9e7').multiplyScalar(3.2), flash);
      star.visible = !starDetached;
      if (now >= cardAt && (over || expanded)) {
        cardAt = now + 130;
        showCard();
      }
    },
    dispose() {
      clearTimeout(hideCard);
      detach();
      group.removeFromParent();
      for (const resource of resources) resource.dispose();
    },
  };
}
