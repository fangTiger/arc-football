import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group,
  Mesh, MeshBasicMaterial, ShaderMaterial, Sprite, SpriteMaterial, Vector3,
} from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { formatSummaryAmount } from '../../ui/format.js';
import { glowTex } from '../../world/kit.js';
import { AURORA_LABEL, createAurora } from './sky-aurora.js';
import { createSkyTimeline, EPIPHANY_TRAVEL_MS } from './sky-state.js';
import { starGeometry } from './star-geometry.js';

const starTint = '#ffe3b0';
const trailSpans = 24;
const txHash = /^0x[0-9a-f]{64}$/i;
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));

function createSkyMarker(hud, { id, point, color, focusPlace, text, title, link }) {
  const el = document.createElement(link ? 'a' : 'div');
  const card = document.createElement('aside');
  el.className = 'city-pin';
  el.dataset.seasonSky = id;
  el.style.setProperty('--district', color);
  el.style.borderTopColor = color + '95';
  el.style.pointerEvents = link ? 'auto' : 'none';
  if (link) {
    el.href = link;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
  }
  const name = document.createElement('span');
  el.append(name);
  return hud.attachSeasonLabel({
    id: 'xmas-sky-' + id, el, card, point, focusPlace,
    onLocalize() {
      const zh = lang() === 'zh';
      name.textContent = text(zh);
      if (title) {
        el.title = title(zh);
        el.setAttribute('aria-label', el.title);
      }
    },
  });
}

function createGoldStar() {
  const group = new Group();
  group.name = 'xmas-three-kings-star';
  const geometry = starGeometry(5.8);
  const material = new MeshBasicMaterial({ color: starTint, side: DoubleSide, toneMapped: false });
  const star = new Mesh(geometry, material);
  const side = new Mesh(geometry, material);
  side.rotation.y = Math.PI / 2;
  const glowMaterial = new SpriteMaterial({
    map: glowTex(), color: '#ffbd5b', blending: AdditiveBlending,
    opacity: .52, depthWrite: false, toneMapped: false, fog: false,
  });
  const halo = new Sprite(glowMaterial);
  halo.scale.set(48, 48, 1);
  group.add(star, side, halo);
  return {
    group,
    update(scale) { group.scale.setScalar(scale); },
    dispose() { group.removeFromParent(); geometry.dispose(); material.dispose(); glowMaterial.dispose(); },
  };
}

function createMeteor(path, camera) {
  const group = new Group();
  group.name = 'xmas-meteor';
  const headMaterial = new SpriteMaterial({
    map: glowTex(), color: '#ffdc9e', blending: AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false,
  });
  const head = new Sprite(headMaterial);
  head.scale.set(30, 30, 1);
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array((trailSpans + 1) * 6), 3);
  geometry.setAttribute('position', position.setUsage(DynamicDrawUsage));
  const uv = [], indices = [];
  for (let i = 0; i <= trailSpans; i++) {
    const at = i / trailSpans;
    uv.push(at, 0, at, 1);
    if (i < trailSpans) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  const material = new ShaderMaterial({
    transparent: true, side: DoubleSide, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float middle = abs(vUv.y*2.0 - 1.0);
        float strength = (1.0 - smoothstep(.09, 1.0, middle)) * pow(vUv.x, 1.8);
        vec3 color = mix(vec3(.37, .57, 1.0), vec3(1.0, .76, .37), vUv.x);
        gl_FragColor = vec4(color, strength*uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const tail = new Mesh(geometry, material);
  tail.frustumCulled = false;
  group.add(tail, head);
  const point = new Vector3(), tangent = new Vector3(), side = new Vector3();
  return {
    group,
    point: head.position,
    update({ progress }, reduced) {
      const distance = reduced ? .75 : progress;
      const opacity = Math.min(1, (1 - progress) * 8);
      head.position.copy(path.point(distance, point));
      headMaterial.opacity = opacity;
      tail.visible = !reduced;
      if (reduced) return;
      const length = Math.min(distance, .29);
      for (let i = 0; i <= trailSpans; i++) {
        const along = i / trailSpans;
        const at = distance - (1 - along) * length;
        path.point(at, point);
        path.tangent(at, tangent);
        side.copy(camera.position).sub(point).cross(tangent).normalize().multiplyScalar((1 + along * 6) * opacity);
        position.setXYZ(i * 2, point.x - side.x, point.y - side.y, point.z - side.z);
        position.setXYZ(i * 2 + 1, point.x + side.x, point.y + side.y, point.z + side.z);
      }
      position.needsUpdate = true;
      material.uniforms.uOpacity.value = opacity;
    },
    dispose() { group.removeFromParent(); geometry.dispose(); material.dispose(); headMaterial.dispose(); },
  };
}

export function createXmasSky({ scene, camera, world, hud, tree, net, preview }) {
  const origin = tree.starPoint;
  const [goldX, goldZ] = world.places.gold.pos;
  const [lighthouseX, lighthouseZ] = world.places.lighthouse.pos;
  const gold = new Vector3(goldX, 177, goldZ);
  const crown = new Vector3(origin.x, 249, origin.z);
  const landing = new Vector3(lighthouseX, 106, lighthouseZ);
  const arc = origin.clone().lerp(landing, .45).add(new Vector3(0, 133, 0));
  const rise = arc.clone().sub(origin), fall = landing.clone().sub(arc);
  const meteorPath = {
    point(t, out) { return out.copy(origin).multiplyScalar((1 - t) ** 2)
      .addScaledVector(arc, 2 * t * (1 - t)).addScaledVector(landing, t * t); },
    tangent(t, out) { return out.copy(rise).lerp(fall, t).normalize(); },
  };
  const timeline = createSkyTimeline();
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const markerPoint = { aurora: AURORA_LABEL, meteor: new Vector3(), epiphany: new Vector3() };
  let aurora, goldStar, meteor, auroraMarker, goldMarker, meteorMarker, lastAuroraAmount, lastMeteor;
  let frame, previousPreview, previewAt;
  const unsubscribe = bus.on('season:volume-record', event => timeline.record(event, performance.now()));

  function effectiveDate(now, date) {
    const stamp = preview?.();
    if (stamp !== previousPreview) {
      previousPreview = stamp;
      previewAt = now;
    }
    if (stamp == null) return date;
    // 午夜附近的固定预览从输入时刻按实际速度运行金星移动。
    if (date.getMonth() === 0 && date.getDate() === 6 &&
        +date - +new Date(date.getFullYear(), 0, 6) < EPIPHANY_TRAVEL_MS) {
      return new Date(stamp + now - previewAt);
    }
    return date;
  }

  function paintAurora(view, reduced) {
    if (!view) {
      aurora?.dispose();
      auroraMarker?.();
      aurora = auroraMarker = undefined;
      lastAuroraAmount = undefined;
      return;
    }
    if (!aurora) {
      aurora = createAurora();
      scene.add(aurora.mesh);
    }
    aurora.update(view, reduced);
    if (view.amount !== lastAuroraAmount) {
      auroraMarker?.();
      lastAuroraAmount = view.amount;
      auroraMarker = createSkyMarker(hud, {
        id: 'aurora', point: markerPoint.aurora, color: '#5cf2b0',
        text: zh => (zh ? '单分钟新纪录 · ' : 'New one-minute record · ') + formatSummaryAmount(view.amount, zh ? 'zh' : 'en') + ' USDC',
        title: zh => (zh ? '观测期单分钟 USDC 转账量 · ' : 'Observed one-minute USDC transfer volume · ') +
          view.amount.toLocaleString(zh ? 'zh' : 'en', { maximumFractionDigits: 6 }) + ' USDC',
      });
    }
  }

  function paintMeteor(view, reduced) {
    if (!view) {
      meteor?.dispose();
      meteorMarker?.();
      meteor = meteorMarker = lastMeteor = undefined;
      return;
    }
    if (!meteor) {
      meteor = createMeteor(meteorPath, camera);
      scene.add(meteor.group);
    }
    meteor.update(view, reduced);
    markerPoint.meteor.copy(meteor.point).y += 13;
    if (lastMeteor !== view.transfer) {
      lastMeteor = view.transfer;
      meteorMarker?.();
      const link = net?.tx && txHash.test(view.transfer.hash ?? '') ? net.tx + view.transfer.hash : undefined;
      meteorMarker = createSkyMarker(hud, {
        id: 'meteor', point: markerPoint.meteor, color: '#ffe3b0', focusPlace: 'lighthouse', link,
        text: zh => {
          const amount = formatSummaryAmount(view.transfer.amount, zh ? 'zh' : 'en');
          return zh ? `一笔 ${amount} USDC 转账` : `A ${amount} USDC transfer`;
        },
        title: zh => zh ? '前一颗树顶星代表的原始转账' : 'Original transfer represented by the previous tree star',
      });
    }
  }

  function paintGold(view) {
    if (!view) {
      goldStar?.dispose();
      goldMarker?.();
      goldStar = goldMarker = undefined;
      return;
    }
    if (!goldStar) {
      goldStar = createGoldStar();
      scene.add(goldStar.group);
      goldMarker = createSkyMarker(hud, {
        id: 'epiphany', point: markerPoint.epiphany, color: '#ffc979', focusPlace: 'gold',
        text: zh => zh ? '三王金星' : 'Three Kings’ Star',
        title: zh => zh ? '主显节 · 三王金星' : 'Epiphany · Three Kings’ Star',
      });
    }
    const point = goldStar.group.position;
    if (view.phase === 'rise') point.copy(origin).lerp(crown, view.progress);
    else {
      point.copy(crown).lerp(gold, view.progress);
      point.y += Math.sin(view.progress * Math.PI) * 38;
    }
    const scale = clamp(1 + (point.y - origin.y) / 140, 1, 2.05);
    goldStar.update(scale);
    markerPoint.epiphany.copy(point).y += 13 * scale;
  }

  return {
    update(now, wall, date = new Date(wall)) {
      const reduced = motion?.matches;
      frame = timeline.update(now, effectiveDate(now, date), tree.stats()?.largest, { reduced, starVisible: tree.starVisible });
      tree.skyTransition(frame.withdrawal, Boolean(frame.epiphany));
      paintAurora(frame.aurora, reduced);
      paintMeteor(frame.meteor, reduced);
      paintGold(frame.epiphany);
    },
    snapshot() {
      const { aurora, meteor: flight, epiphany } = frame ?? {};
      return {
        aurora: aurora ? { amount: aurora.amount, remainingMs: aurora.remainingMs, point: AURORA_LABEL.toArray() } : null,
        meteor: flight ? { amount: flight.transfer.amount, hash: flight.transfer.hash, point: meteor.point.toArray() } : null,
        epiphany: epiphany ? { phase: epiphany.phase, point: goldStar.group.position.toArray() } : null,
      };
    },
    dispose() {
      unsubscribe();
      paintAurora(null);
      paintMeteor(null);
      paintGold(null);
      tree.skyTransition(0, false);
      frame = undefined;
    },
  };
}
