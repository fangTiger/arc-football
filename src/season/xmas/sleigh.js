import * as THREE from 'three';
import { bus } from '../../bus.js';
import { formatAmountDetail, formatSummaryAmount } from '../../venue/amount.js';
import { describeDetailCard } from '../../venue/hud/detail-card.js';
import { renderNode } from '../../venue/hud/nodes.js';
import { lang } from '../../world/i18n-city-common.js';
import { ROAD_SURFACE_Y } from '../../world/road-surface.js';
import { getSeasonState } from '../state.js';
import { createSleighModels } from './sleigh-model.js';
import { sleighFlight, sleighParties } from './sleigh-state.js';

const MAX_FLIGHTS = 2;
const GIFT_LIFE = 17_000;
const DEER_NAMES = ['Dasher', 'Dancer', 'Prancer', 'Vixen', 'Comet', 'Cupid', 'Donder', 'Blitzen'];
const { lerp, clamp } = THREE.MathUtils;

function flightPoint(row, u, target) {
  target.lerpVectors(row.start, row.end, u);
  target.y += row.arc * Math.sin(Math.PI * u);
  return target;
}

function markedPoint(camera, position, out) {
  out.copy(position).project(camera);
  if (out.z < -1 || out.z > 1 || Math.abs(out.x) > .97 || Math.abs(out.y) > .96) return null;
  return [(out.x + 1) * innerWidth / 2, (1 - out.y) * innerHeight / 2];
}

function makeSleighLabel(scene, parent, onOpen) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'xmas-sleigh-label city-glass';
  button.hidden = true;
  button.onclick = onOpen;
  parent.append(button);
  const name = document.createElement('span');
  name.className = 'xmas-deer-name city-glass';
  name.hidden = true;
  name.setAttribute('aria-hidden', 'true');
  parent.append(name);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { radius: { value: 3 }, fade: { value: 0 } },
    vertexShader: 'uniform float radius; void main(){vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(radius * 540. / max(1., -mv.z), 1., 6.);}',
    fragmentShader: 'uniform float fade; void main(){float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.78,.88,1.,fade * (1. - smoothstep(.15,1.,d)));}',
    transparent: true, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  return { button, name, dust };
}

function flightDetail(plan, net, close) {
  const zh = lang() === 'zh', { payload, amount, ref, block, kind } = plan;
  const { from, to } = sleighParties(kind, payload);
  const unit = payload.symbol ?? (kind === 'eurc.transfer' ? 'EURC' : 'USDC');
  const exact = formatAmountDetail(amount, payload.amountRaw ?? (kind === 'vault' ? payload.value : undefined));
  const type = {
    mint: ['铸造', 'Mint'], burn: ['销毁', 'Burn'], bridge: ['跨链转账', 'Bridge transfer'],
    'fx.settle': ['汇兑结算', 'FX settlement'], x402: ['自动付款', 'Automated payment'], vault: ['金库活动', 'Vault activity'],
  }[kind] ?? ['转账', 'Transfer'];
  return renderNode(document, describeDetailCard({
    detailTitle: zh ? '原始交易' : 'Original transaction',
    ref, block,
    fields: [
      { label: zh ? '事件' : 'Event', value: type[zh ? 0 : 1] },
      { label: kind === 'fx.settle' ? (zh ? '转出 USDC' : 'USDC out') : (zh ? '金额' : 'Amount'), value: exact + ' ' + unit },
      ...(from ? [{ label: zh ? '付款方' : 'From', value: from, address: from }] : []),
      ...(to ? [{ label: zh ? '收款方' : 'To', value: to, address: to }] : []),
      ...(payload.minter ? [{ label: zh ? '铸造者' : 'Minter', value: payload.minter, address: payload.minter }] : []),
      { label: zh ? '日志序号' : 'Log index', value: ref.logIndex },
    ],
  }, { net, close }));
}

function landingPoint(world, plan) {
  const p = new THREE.Vector3().fromArray(plan.landing.position);
  if (plan.landing.place === 'sea') return p.setY(.82);
  if (plan.landing.place === 'bridge' && world.bridgeTops[0]) return p.copy(world.bridgeTops[0]).add(new THREE.Vector3(0, .75, 0));
  const model = world.places[plan.landing.place];
  // 礼物留在对应地标的前庭边缘，避开场馆屋顶和墙体。
  const inset = model?.site?.front ?? model?.clear ?? (plan.landing.place === 'stadium' ? 116 : 35);
  if (model?.group) return model.group.localToWorld(p.set(0, ROAD_SURFACE_Y + .25, inset + 6));
  return p.setY(ROAD_SURFACE_Y + .25);
}

export function createXmasSleighs({ scene, world, camera, hud, net }) {
  const root = new THREE.Group();
  root.name = 'xmas-sleigh-effects';
  scene.add(root);
  const models = createSleighModels();
  const replaced = new WeakSet();
  const flying = [], gifts = [];
  const overlay = document.createElement('div');
  overlay.className = 'xmas-sleigh-overlay';
  const panel = document.createElement('aside');
  panel.className = 'xmas-sleigh-detail city-glass';
  panel.hidden = true;
  const marker = models.gift();
  marker.visible = false;
  root.add(marker);
  overlay.append(panel);
  hud.attachSeasonOverlay(overlay);
  const projected = new THREE.Vector3(), scratch = new THREE.Vector3(), aim = new THREE.Vector3();
  const center = new THREE.Vector3(), sphere = new THREE.Sphere();
  let picked, reduced = false;
  const sequence = [];
  const recent = new Map();

  function close() {
    const anchor = picked?.button;
    picked = undefined;
    panel.hidden = true;
    panel.replaceChildren();
    if (anchor?.isConnected && !anchor.hidden) anchor.focus();
  }
  function open(row) {
    picked = row;
    panel.replaceChildren(flightDetail(row.plan, net, close));
    panel.hidden = false;
    panel.querySelector('.venue-detail-close')?.focus();
  }
  const offLang = bus.on('lang', () => { if (picked) open(picked); });
  panel.onkeydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  };

  function announce(type, row) {
    const event = { type, amount: row.plan.amount };
    sequence.push(event);
    if (sequence.length > 12) sequence.shift();
    bus.emit('season:sleigh', event);
  }

  function positionLabel(row, point) {
    const coordinates = markedPoint(camera, point, projected);
    const zh = lang() === 'zh', landed = row.landed;
    const caption = landed ? (zh ? '落地礼物' : 'Landed gift') : (zh ? '雪橇' : 'Sleigh');
    const amount = formatSummaryAmount(row.plan.amount, zh ? 'zh' : 'en');
    const text = caption + ' · ' + amount + ' ' + (row.plan.payload.symbol ?? 'USDC');
    if (row.button.textContent !== text) {
      row.button.textContent = text;
      row.button.dataset.sleigh = landed ? 'landed' : 'flying';
    }
    row.button.hidden = hud.tv() || !coordinates;
    if (coordinates) row.button.style.transform = `translate(${coordinates[0]}px,${coordinates[1]}px) translate(-50%,-100%)`;
    row.screen = coordinates;
  }

  function releaseFlying(row) {
    row.team.group.removeFromParent();
    row.team.dispose();
    row.dust.removeFromParent();
    row.dust.geometry.dispose();
    row.dust.material.dispose();
    row.name.remove();
  }
  function releaseGift(row) {
    row.gift.removeFromParent();
    row.button.remove();
  }

  function land(row, now) {
    row.landed = true;
    row.expires = now + GIFT_LIFE;
    row.gift.position.copy(row.land);
    row.gift.visible = true;
    releaseFlying(row);
    gifts.push(row);
    announce('land', row);
  }

  function clear() {
    for (const row of flying) { releaseFlying(row); releaseGift(row); }
    for (const row of gifts) releaseGift(row);
    flying.length = gifts.length = 0;
    marker.visible = false;
    close();
  }

  function launch(show, now) {
    const plan = sleighFlight(show, getSeasonState().date, net);
    for (const [key, until] of recent) if (until <= now) recent.delete(key);
    if (!plan || flying.length >= MAX_FLIGHTS) return;
    const key = plan.ref.tx + ':' + plan.ref.logIndex;
    if (recent.has(key)) return;
    recent.set(key, now + 60 * 60_000);
    const team = models.team(plan.deer);
    const gift = models.gift();
    const land = landingPoint(world, plan);
    const start = new THREE.Vector3().fromArray(plan.origin.position);
    if (plan.deer === 1) {
      // 小雪橇在事件场所附近低飞，保留付款方向作为进场方位。
      const from = start.clone().sub(land).setY(0);
      if (from.lengthSq() < 1) from.set(-1, 0, -.55);
      start.copy(land).addScaledVector(from.normalize(), 210).y = land.y + 53;
    } else start.y += plan.origin.place === 'sea' ? 118 : 182;
    const end = land.clone().add(new THREE.Vector3(0, plan.deer === 1 ? 45 : 104, 0));
    if (start.distanceToSquared(end) < 400) start.add(new THREE.Vector3(-125, 0, -95));
    const duration = Math.min(show.until - show.at - 1000, plan.deer === 1 ? 2450 : 4150);
    const row = { plan, team, gift, land, start, end, at: now, duration,
      yaw: Math.atan2(end.x - start.x, end.z - start.z), arc: plan.deer === 1 ? 26 : 114 };
    Object.assign(row, makeSleighLabel(root, overlay, () => open(row)));
    root.add(team.group, gift);
    gift.visible = false;
    team.group.position.copy(start);
    team.group.rotation.y = row.yaw;
    team.update(0);
    flying.push(row);
    replaced.add(show);
    announce('launch', row);
    return plan;
  }

  function update(now) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const row = flying[i], age = now - row.at;
      const u = clamp(age / row.duration, 0, 1);
      if (age >= row.duration + 800) {
        flying.splice(i, 1);
        land(row, now);
        continue;
      }
      flightPoint(row, u, row.team.group.position);
      row.team.group.position.y += reduced ? 0 : 2.3 * Math.sin(age / 288);
      row.team.group.visible = age <= row.duration;
      // 末段从雪橇底部抛下实物。礼物的投影和光束目标随后共用实际落点。
      const drop = clamp((age - row.duration + 170) / 970, 0, 1);
      row.gift.visible = drop > 0;
      row.gift.position.copy(row.land).y = lerp(row.end.y, row.land.y, drop ** 2);
      row.gift.rotation.y = row.yaw + 2.1 * drop;
      row.team.group.rotation.z = reduced ? 0 : .055 * Math.sin(u * Math.PI * 4);
      row.team.update(age / 1000);
      row.team.group.updateMatrixWorld();
      const dust = row.dust.geometry.getAttribute('position');
      for (let j = 0; j < dust.count; j++) {
        const tail = j / dust.count, path = clamp(u - tail * .20, 0, 1);
        const point = flightPoint(row, path, scratch);
        dust.setXYZ(j, point.x - Math.sin(row.yaw) * 16 + Math.sin(j * 3.64) * tail * 12,
          point.y - 2 - tail * 22, point.z - Math.cos(row.yaw) * 16 + Math.cos(j * 4.78) * tail * 12);
      }
      dust.needsUpdate = true;
      row.dust.material.uniforms.fade.value = reduced ? 0 : .66 * Math.min(1, u * 8) * (1 - drop);
      row.name.hidden = true;
      if (row.plan.deer === 8 && u < 1 && !hud.tv()) {
        const index = Math.min(7, Math.floor(u * 8));
        const p = markedPoint(camera, row.team.namePoint(index, scratch), projected);
        if (p) {
          row.name.textContent = DEER_NAMES[index];
          // 名牌放在驯鹿下方：雪橇标签在上方，两者不再重叠。
          row.name.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,14px)`;
          row.name.hidden = false;
        }
      }
      scratch.copy(u < 1 ? row.team.group.position : row.gift.position).y += 18;
      positionLabel(row, scratch);
    }
    for (let i = gifts.length - 1; i >= 0; i--) {
      const row = gifts[i];
      if (now >= row.expires) { gifts.splice(i, 1); releaseGift(row); continue; }
      scratch.copy(row.land).y += 13;
      positionLabel(row, scratch);
    }
  }

  return {
    launch, update, clear,
    replaced: show => replaced.has(show),
    motion(value) { reduced = value; },
    chase(point, y) {
      marker.visible = Boolean(point);
      if (point) marker.position.set(point[0], y, point[1]);
    },
    follow() {
      const row = flying.at(-1);
      if (!row) return;
      aim.copy(row.team.group.visible ? row.team.group.position : row.gift.position);
      return { target: aim, tier: row.plan.tier ?? 'white' };
    },
    pick(ray, before) {
      let hit;
      for (const row of [...flying, ...gifts]) {
        if (row.landed || !row.team.group.visible) {
          sphere.center.copy(row.gift.position).y += 4;
          sphere.radius = 7;
        } else {
          const { group, rear, front } = row.team;
          group.localToWorld(sphere.center.set(0, 4.2, 0));
          sphere.radius = 13;
          if (!ray.intersectsSphere(sphere)) {
            group.localToWorld(sphere.center.set(0, 5.2, (rear + front) / 2));
            sphere.radius = (front - rear) * .42;
          }
        }
        const point = ray.intersectSphere(sphere, center);
        if (!point) continue;
        const distance = ray.origin.distanceTo(point);
        if (distance < before) { before = distance; hit = row; }
      }
      return hit ? () => open(hit) : null;
    },
    snapshot() {
      const describe = ({ plan, screen }) => ({ tx: plan.ref.tx, amount: plan.amount, deer: plan.deer,
        origin: plan.origin.place, landing: plan.landing.place, screen });
      return { flying: flying.map(describe), gifts: gifts.map(describe), events: sequence.slice(), tracking: flying.length > 0 };
    },
    dispose() {
      clear();
      offLang();
      overlay.remove();
      root.removeFromParent();
      models.dispose();
    },
  };
}
