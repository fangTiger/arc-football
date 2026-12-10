import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, neon, panel, signTex, tex } from '../../world/kit.js';
import { fbox } from '../../world/facade.js';

const dark = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .7, metalness: .3 });
const stone = new THREE.MeshStandardMaterial({ color: '#1d2333', roughness: .55, metalness: .2 });
const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: .35, metalness: .8 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildExchange() {
  const group = new THREE.Group(), ink = '#9df5ee';
  group.add(box(58, 2, 46, stone), box(54, 18, 42, dark, 0, 2, 0));
  group.add(fbox(37, 125, 30, {
    base: '#223b51', style: 1, district: 1, temp: 20, occ: .58, seed: .81,
  }, 0, 20, -2), box(37.8, 1.2, 31, metal, 0, 145, -2));
  group.add(box(54.7, 1.1, 42.7, metal, 0, 20, 0));
  const mullion = neon('#7fd9e2', .9);
  for (const side of [-1, 1]) {
    group.add(box(38, .24, .3, mullion, 0, 146.2, -2 + side * 15.4),
      box(.3, .24, 30.8, mullion, side * 18.86, 146.2, -2));
  }
  for (const x of [-18, 18]) for (const z of [-17.25, 13.25]) {
    group.add(box(.32, 126, .32, mullion, x, 20, z));
  }
  group.add(box(16, 9, 1.2, metal, 0, 2, 21.3),
    box(12, 7.7, .4, neon('#c0d8bc', .55), 0, 2.4, 22.1),
    box(.25, 7.7, .55, stone, 0, 2.4, 22.3));
  const sign = panel(signTex([{ text: () => t('cityPlace_exchange'), color: ink, blur: 0 }],
    { w: 768, h: 164, font: '720 110px system-ui,sans-serif', bg: '#0a222e', border: '#548b91' }),
  23, 4.7, 1.13);
  sign.position.set(0, 11.3, 21.8);
  group.add(sign);
  const [art, ctx] = canvas(1024, 64);
  const texture = tex(art);
  texture.wrapS = THREE.RepeatWrapping;
  const strips = [0, 1, 2, 3].map(side => {
    const short = side % 2, w = short ? 42.5 : 54.5;
    const edge = new THREE.PlaneGeometry(w, 2.65);
    const uv = edge.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 47);
    return edge.translate(0, 16.8, short ? 27.28 : 21.28).rotateY(side * Math.PI / 2);
  });
  const belt = new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ map: texture }));
  strips.forEach(strip => strip.dispose());
  belt.userData.dynamic = true;
  group.add(belt);
  let rate;
  function paint() {
    ctx.fillStyle = '#081722';
    ctx.fillRect(0, 0, 1024, 64);
    ctx.fillStyle = '#477d88';
    ctx.fillRect(0, 0, 1024, 2);
    ctx.fillRect(0, 62, 1024, 2);
    ctx.fillStyle = ink;
    ctx.font = '650 38px system-ui,sans-serif';
    ctx.textBaseline = 'middle';
    for (const x of [18, 530]) ctx.fillText(
      t('cityPlace_exchange') + '  /  ' + (rate == null ? t('cityFirstSample') : t('cityNow_exchange', { n: rate })),
      x, 32, 480);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return {
    group, anchor: V(0, 151, -2), hub: V(0, 13, 22),
    setTicker(value) { rate = value; paint(); },
    update(now, { reduced }) { texture.offset.x = reduced ? 0 : now * .16 % 1; },
  };
}
