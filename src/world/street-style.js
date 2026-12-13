import { lang } from './i18n-city-common.js';
import * as THREE from 'three';
import { canvas, rng, tex } from './kit.js';
import { distToLine, onLand, ZONES, zoneOf } from './world.js';
import { marketCrossing } from './market-crossing.js';

const signs = [
  ['酒樓', '#ff947c', '#4c1b2f', '#ffd3bb', 'RESTAURANT'],
  ['茶餐廳', '#f8b24e', '#4e3024', '#ffe8ac', 'TEA CAFE'],
  ['找換', '#83edd6', '#153943', '#b2e5e2', 'CHANGE'],
  ['冰室', '#779cf0', '#1b284b', '#ceddff', 'ICE CAFE'],
  ['食店', '#d4d07d', '#393d24', '#f8e9ab', 'EATS'],
  ['當舖', '#ef83c5', '#43254b', '#ffd0e4', 'PAWN SHOP'],
];

// 用网格 UV 取图集切片，招牌正反面各自朝向行人。
export function signAtlas() {
  const cell = 160, height = 320;
  const [image, ctx] = canvas(signs.length * cell, height * 2);
  const texture = tex(image);
  texture.userData.signCount = signs.length;
  function paint() {
    const zh = lang() === 'zh';
    for (const [i, [word, edge, background, text, english]] of signs.entries()) {
      for (const horizontal of [false, true]) {
        ctx.save();
        ctx.translate(i * cell, horizontal ? height : 0);
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, cell, height);
        ctx.strokeStyle = edge;
        ctx.shadowColor = edge;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3;
        ctx.strokeRect(9, 10, cell - 18, height - 20);
        ctx.lineWidth = 1;
        ctx.strokeRect(16, 18, cell - 32, height - 36);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = text;
        const lines = zh ? [...word] : horizontal ? [english] : english.split(' ');
        for (const [j, glyph] of lines.entries()) {
          const delta = j - (lines.length - 1) / 2;
          ctx.save();
          if (horizontal) {
            ctx.translate(cell / 2 + delta * 39, height / 2);
            ctx.scale(.46, 3.05);
            ctx.font = '600 83px "PingFang TC", "Heiti TC", sans-serif';
            ctx.fillText(glyph, 0, 0, (cell - 36) / .46);
          } else {
            ctx.font = zh ? '700 79px "PingFang TC", "Heiti TC", sans-serif' : '750 48px system-ui';
            ctx.fillText(glyph, cell / 2, height / 2 + delta * (zh ? 82 : 63), 118);
          }
          ctx.restore();
        }
        ctx.restore();
      }
    }
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return texture;
}

export function residentialStyle(lot) {
  const zone = zoneOf(lot.x, lot.z);
  if (zone === 'mkt' && lot.h >= 12) return 8;
  if (zone === 'civ' && lot.h >= 18 && lot.style === 0) return 9;
  return lot.style;
}

function instances(geometry, specs, material = new THREE.MeshBasicMaterial()) {
  geometry.clearGroups();
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color(), scale = new THREE.Vector3();
  for (const [i, [x, y, z, w, h, d, angle, tint]] of specs.entries()) {
    matrix.makeRotationY(angle).scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(tint));
  }
  return mesh;
}

function nearbyDetail(scene, load, build) {
  let detail, pending, wanted = false, failed = false;
  function show(enabled) {
    wanted = enabled;
    if (!wanted) failed = false;
    if (detail) detail.group.visible = wanted;
    if (!wanted || detail || pending || failed) return;
    const request = load();
    pending = request;
    request.then(module => {
      if (pending !== request) return;
      if (wanted) {
        detail = build(module);
        scene.add(detail.group);
      }
      pending = null;
    }).catch(error => {
      if (pending !== request) return;
      pending = null;
      failed = wanted;
      console.warn('近景细节加载失败', error);
    });
  }
  return {
    show,
    update(time) { if (detail?.group.visible) detail.update?.(time); },
    updateView(position, radius) { if (detail?.group.visible) detail.updateView?.(position, radius); },
    release() {
      wanted = failed = false;
      pending = null;
      detail?.dispose();
      detail = null;
    },
  };
}

const nearDistance = 245;
const marketCenter = [995, 320];
const near = (position, [x, z]) => Math.hypot(position.x - x, position.y, position.z - z) < nearDistance;

export function buildStreetStyle(scene, roads, lots, quality, places, plazaTrees, clearance = () => Infinity) {
  const r = rng(603), mounts = [], panels = [], hosts = new Set(), arcadeLots = [];
  const signTime = { value: 0 }, neonPanels = [];
  const { ang, c, sp } = ZONES.mkt;
  const sin = Math.sin(ang), cos = Math.cos(ang);
  const streets = roads.filter(road => road.zone === 'mkt' && road.axis === 0 && Math.hypot(road.pts.at(-1)[0] - road.pts[0][0], road.pts.at(-1)[1] - road.pts[0][1]) >= 80);
  const marketLots = lots.filter(lot => residentialStyle(lot) === 8 && Math.abs(lot.rot + ang) < .01);
  for (const road of streets) {
    const [a, b] = [road.pts[0], road.pts.at(-1)];
    const tangent = [-sin, cos];
    for (const lot of marketLots) {
      if (hosts.has(lot)) continue;
      const across = (lot.x - a[0]) * cos + (lot.z - a[1]) * sin;
      const along = (lot.x - a[0]) * tangent[0] + (lot.z - a[1]) * tangent[1];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const block = ((lot.z - c[1]) * cos - (lot.x - c[0]) * sin) / sp;
      const gap = Math.abs(across) - lot.w / 2 - road.w / 2;
      if (gap < .1 || gap > 8.5 || along < 6 || along > length - 6 || Math.abs(block - Math.round(block)) < .13) continue;
      // 市集主街的灯箱稍密，其余街道只留零星几个。
      const mainStreet = road.line === 1 && lot.z > 235 && lot.z < 445;
      if (!mainStreet && r() > (quality === 'low' ? .09 : .21)) continue;
      const side = Math.sign(across);
      const edgeX = lot.x - side * lot.w / 2 * cos, edgeZ = lot.z - side * lot.w / 2 * sin;
      const addSign = (y, w, h, offset, layout) => {
        const reach = gap + road.w * (.14 + r() * .12);
        const shift = reach + w * .12;
        const x = edgeX - side * shift * cos + tangent[0] * offset;
        const z = edgeZ - side * shift * sin + tangent[1] * offset;
        const tile = Math.floor(r() * signs.length);
        const gain = .55 + r() * .38;
        panels.push([x, y, z, w, h, tile, layout, gain, r(), signs[tile][1]]);
        mounts.push([x + side * shift * cos * .5, y + h * .31, z + side * shift * sin * .5, shift, .12, .13, -ang, '#635052']);
        mounts.push([x, y, z, w + .19, h + .18, .22, -ang, '#392c41']);
      };
      const w = 1.37 + r() * 1.22;
      addSign(Math.min(lot.h - 3, 7.2 + r() * 6.2), w, w * (2.35 + r() * .54), 0, 0);
      if (mainStreet) {
        arcadeLots.push(lot);
        if (quality !== 'low') neonPanels.push([lot, edgeX, edgeZ, side, gap]);
      }
      if (r() < (mainStreet ? .87 : .30)) addSign(5.45 + r() * 2.1, 2.6 + r() * 2.35, .82 + r() * .77, (r() - .5) * lot.d * .70, 1);
      hosts.add(lot);
    }
  }
  // 商铺转角少量横向灯箱沿用同一图集与支架批次。
  const neonTiles = [2, 5, 3, 5, 2];
  for (const [i, tile] of neonTiles.entries()) {
    const site = neonPanels[Math.floor((i + .5) * neonPanels.length / neonTiles.length)];
    if (!site || neonPanels.length < neonTiles.length) break;
    const [lot, edgeX, edgeZ, side, gap] = site;
    const offset = lot.d * .30, reach = gap + 1.4;
    const x = edgeX - side * reach * cos - sin * offset, z = edgeZ - side * reach * sin + cos * offset;
    const y = Math.min(lot.h - 2.5, 8.5), w = 6.8, h = 2.4;
    panels.push([x, y, z, w, h, tile, 1, .78, 0, signs[tile][1]]);
    mounts.push([x + side * reach * cos * .5, y + h * .31, z + side * reach * sin * .5,
      reach, .12, .13, -ang, '#635052']);
    mounts.push([x, y, z, w + .19, h + .18, .22, -ang, '#392c41']);
  }
  const hardware = instances(new THREE.BoxGeometry(), mounts);
  hardware.name = 'market-sign-mounts';
  scene.add(hardware);
  const atlas = panels.length ? signAtlas() : null;
  if (atlas) {
    const geometry = new THREE.PlaneGeometry();
    const mat = new THREE.MeshBasicMaterial({ map: atlas });
    const faces = new THREE.InstancedMesh(geometry, mat, panels.length * 2);
    faces.name = 'market-signs';
    const tiles = new THREE.InstancedBufferAttribute(new Float32Array(panels.length * 8), 4);
    geometry.setAttribute('signData', tiles);
    const matrix = new THREE.Matrix4();
    panels.forEach(([x, y, z, w, h, tile, layout, gain, phase], i) => {
      [-1, 1].forEach((side, j) => {
        const angle = -ang + (side < 0 ? Math.PI : 0);
        matrix.makeRotationY(angle).scale(new THREE.Vector3(w, h, 1))
          .setPosition(x - side * sin * .12, y, z + side * cos * .12);
        faces.setMatrixAt(i * 2 + j, matrix);
        tiles.setXYZW(i * 2 + j, tile, layout, gain, phase);
      });
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uSignTime = signTime;
      shader.vertexShader = 'attribute vec4 signData; varying vec4 vSign; varying vec2 vSignUv;\n'
        + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
          vSign = signData; vSignUv = vMapUv;
          vMapUv = vec2((signData.x + mix(.022, .978, vMapUv.x)) / ${signs.length}.0,
            (1. - signData.y + mix(.012, .988, vMapUv.y)) * .5);`);
      shader.fragmentShader = 'uniform float uSignTime; varying vec4 vSign; varying vec2 vSignUv;\n'
        + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float swing = sin(uSignTime * 4.6 + vSign.w * 29.);
          float flicker = 1. - step(.78, vSign.w) * .24 * smoothstep(.85, 1., swing);
          vec2 edge = min(vSignUv, 1. - vSignUv);
          float border = 1. - smoothstep(.06, .16, min(edge.x, edge.y));
          float bulbs = smoothstep(.57, .87, sin((vSignUv.x + vSignUv.y) * 42. - uSignTime * 6. + vSign.w * 18.));
          // 保留灯箱底色，只有彩色边条与文字跨过泛光阈值。
          vec3 ink = diffuseColor.rgb;
          float brightInk = smoothstep(.12, .69, max(ink.r, max(ink.g, ink.b)));
          float saturation = max(ink.r, max(ink.g, ink.b)) - min(ink.r, min(ink.g, ink.b));
          float tube = brightInk * (.25 + .40 * saturation + .41 * border);
          diffuseColor.rgb *= (vSign.z + 1.85 * tube) * flicker
            * (1. + step(.64, vSign.w) * border * bulbs * .20);`);
    };
    scene.add(faces);
  }
  const road = streets.find(item => item.line === 1 && item.pts[0][1] < 220 && item.pts.at(-1)[1] > 432);
  const street = nearbyDetail(scene, () => import('./street-detail.js'), ({ buildStreetDetail }) =>
    buildStreetDetail({ road, lots: arcadeLots, signs: panels, zone: ZONES.mkt, instances }));
  const walkers = nearbyDetail(scene, () => import('./pedestrians.js'), ({ buildPedestrians }) =>
    buildPedestrians({ roads, places, plazaTrees, marketRoad: road, crossing: road && marketCrossing(road), distToLine, onLand, clearance }));
  let pedestrianCenters;
  return {
    hosts,
    localize: () => atlas?.userData.localize(),
    update(time, reduced) {
      signTime.value = reduced ? 0 : time % 1000;
      walkers.update(reduced ? 0 : time);
    },
    updateDetails(position, enabled) {
      const allow = enabled && quality !== 'low';
      street.show(Boolean(allow && road && near(position, marketCenter)));
      pedestrianCenters ??= [marketCenter, [0, 0], ...Object.values(places).filter(p => (p.clear || p.frontage) && p.hub).map(p => p.pos)];
      walkers.show(Boolean(allow && pedestrianCenters.some(center => near(position, center))));
      walkers.updateView(position, nearDistance);
    },
    releaseDetails() {
      street.release();
      walkers.release();
    },
  };
}
