import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, neon, signTex, tex } from '../../world/kit.js';

const dark = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .7, metalness: .3 });
const stone = new THREE.MeshStandardMaterial({ color: '#1d2333', roughness: .55, metalness: .2 });
const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: .35, metalness: .8 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildGallery() {
  const group = new THREE.Group(), warm = neon('#ffd193', .75);
  const cladding = new THREE.MeshStandardMaterial({ color: '#4d3942', emissive: '#302536', emissiveIntensity: .48, roughness: .62 });
  group.add(box(51, 1.8, 33, stone), box(48, 16, 30, cladding, 0, 1.8),
    box(50, .9, 32, metal, 0, 17.8), box(49, .25, 32, warm, 0, 16.6),
    box(9.5, 8, 2, dark, 0, 1.8, 15), box(10.4, .2, 2, warm, 0, 9.7, 15));
  const texture = signTex([{ text: () => t('cityPlace_gallery'), color: '#ffe2b3' }],
    { w: 512, h: 126, font: '700 88px system-ui,sans-serif', bg: '#221a23' });
  const title = new THREE.Mesh(new THREE.PlaneGeometry(19, 4.7),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, color: new THREE.Color().setScalar(1.05) }));
  title.userData = { sign: 1.05, dynamic: true };
  title.position.set(0, 13.3, 15.1);
  group.add(title);
  // 四幅画共用贴图和材质，交由城市的静态合批提交。
  const [atlas, ink] = canvas(256, 128);
  const material = new THREE.MeshBasicMaterial({ map: tex(atlas) });
  for (const [i, x] of [-18, -11, 11, 18].entries()) {
    const [art, ctx] = canvas(64, 80);
    ctx.fillStyle = ['#292e56', '#4f263a', '#21463e', '#302c4d'][i];
    ctx.fillRect(0, 0, 64, 80);
    ctx.fillStyle = ['#e8ad67', '#e68679', '#90c8a9', '#a79ad9'][i];
    ctx.beginPath();
    ctx.moveTo(0, 48 - i * 8);
    ctx.lineTo(64, 16 + i * 10);
    ctx.lineTo(64, 47 + i * 8);
    ctx.lineTo(0, 70 - i * 4);
    ctx.fill();
    ctx.strokeStyle = '#f5dec4';
    ctx.beginPath();
    ctx.arc(20 + i * 8, 30 + i * 7, 13 + i * 2, 0, Math.PI * 2);
    ctx.stroke();
    // 顶边和底边扩展到图集边缘，避免斜视时画作边缘采到透明像素。
    ink.drawImage(art, 0, 0, 64, 1, i * 64, 0, 64, 24);
    ink.drawImage(art, i * 64, 24);
    ink.drawImage(art, 0, 79, 64, 1, i * 64, 104, 64, 24);
    group.add(box(5.3, 6.7, .55, warm, x, 4.65, 15.05));
    const surface = new THREE.PlaneGeometry(4.85, 6.06);
    const uv = surface.attributes.uv;
    for (let v = 0; v < uv.count; v++) {
      uv.setXY(v, (i * 64 + .5 + 63 * uv.getX(v)) / 256, (24.5 + 79 * uv.getY(v)) / 128);
    }
    const image = new THREE.Mesh(surface, material);
    image.position.set(x, 8, 15.36);
    group.add(image);
  }
  return { group, anchor: V(0, 24, 3), hub: V(0, 7, 17) };
}

