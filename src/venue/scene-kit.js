// 室内基础件由场景持有，纹理和几何体随室内一起释放。
import * as THREE from 'three';
import { createHumanRig, HUMAN_PARTS, poseHuman } from '../render/players.js';
import { canvas, rng } from '../render/textures.js';

export const VENUE_GRADE = { exposure: 1, bloom: [.42, .5, .82], vig: .95, contrast: 1.08, toe: .01, grain: 0 };

export function addInteriorLights(scene) {
  const ambient = new THREE.HemisphereLight(0xcbdcee, 0x615246, 1.65);
  const fill = new THREE.DirectionalLight(0x9eb9d6, .78);
  fill.position.set(7, 4, 8);
  scene.add(ambient, fill);
}

export function canvasTexture(width, height, paint) {
  const [image, context] = canvas(width, height);
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const redraw = painter => { painter(context, width, height); texture.needsUpdate = true; };
  if (paint) redraw(paint);
  return { texture, redraw };
}

export function localizedCanvasTexture(width, height, paint) {
  const { texture, redraw } = canvasTexture(width, height, paint);
  texture.userData.localize = () => redraw(paint);
  return texture;
}

export function createGlow(color, { size = 1, opacity = .35 } = {}) {
  const { texture } = canvasTexture(64, 64, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(.23, 'rgba(255,255,255,0.32)');
    gradient.addColorStop(.57, 'rgba(255,255,255,0.08)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

export function createWorker({ clothing, helmet, seed = 23, casual = false, skinColor, hairStyle = 0, tie }) {
  const actor = createHumanRig(rng(seed));
  const cloth = new THREE.MeshStandardMaterial({ color: clothing, roughness: .86 });
  const trousers = new THREE.MeshStandardMaterial({ color: '#343c40', roughness: .86 });
  const skin = new THREE.MeshStandardMaterial({ color: skinColor ?? actor.skin, roughness: .75 });
  const boots = new THREE.MeshStandardMaterial({ color: '#242426', roughness: .8 });
  const cap = new THREE.MeshStandardMaterial({ color: helmet, roughness: .46 });
  const vest = new THREE.MeshStandardMaterial({ color: '#d1c395', roughness: .7 });
  const geometry = new Map();
  const parts = { torso: cloth, sleeve: cloth, upper: cloth, fore: cloth, shortsWaist: trousers,
    shortsLeg: trousers, thigh: trousers, sock: trousers, boot: boots, neck: skin, hand: skin, head: skin };

  function part(parent, name, meshGeometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(meshGeometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  for (const slot of actor.slots) {
    const name = slot.userData.part;
    if (!parts[name]) continue;
    // 副本归室内释放，保留球场共享部件和实例属性。
    if (!geometry.has(name)) geometry.set(name, HUMAN_PARTS[name].geo.clone());
    const mesh = part(slot, name, geometry.get(name), parts[name]);
    if (name === 'thigh') mesh.scale.set(1.3, 1, 1.3);
    if (name === 'sock') {
      mesh.scale.set(1.3, 1.22, 1.3);
      mesh.position.y = .057;
    }
    if (name === 'fore') mesh.scale.set(1.12, 1, 1.12);
    if (!casual && name === 'torso') for (const side of [-1, 1]) {
      const strip = part(slot, 'vest-stripe', new THREE.BoxGeometry(.019, .36, .042), vest, .131, .348, side * .083);
      strip.rotation.x = -side * .11;
    }
    if (tie && name === 'torso') {
      const shirt = new THREE.BufferGeometry();
      shirt.setAttribute('position', new THREE.Float32BufferAttribute([.161, .29, 0, .157, .55, -.081, .157, .55, .081], 3));
      shirt.computeVertexNormals();
      part(slot, 'shirt', shirt, new THREE.MeshStandardMaterial({ color: '#ebe0ce' }));
      const necktie = part(slot, 'tie', new THREE.BoxGeometry(.035, .28, .052),
        new THREE.MeshStandardMaterial({ color: tie }), .153, .432);
      necktie.rotation.x = .055;
    }
    if (casual && name === 'head') {
      part(slot, 'hair', HUMAN_PARTS['hair' + hairStyle].geo.clone(), new THREE.MeshStandardMaterial({ color: actor.hair }), 0, .034, 0);
      if (tie) {
        const eye = new THREE.SphereGeometry(.013, 8, 5);
        const iris = new THREE.MeshStandardMaterial({ color: '#261d1b' });
        for (const side of [-1, 1]) part(slot, 'eye', eye, iris, .112, .009, side * .047);
        part(slot, 'nose', new THREE.SphereGeometry(.027, 8, 6).scale(.65, 1.06, .58), skin, .118, -.023, 0);
      }
    } else if (name === 'head') {
      slot.children.filter(node => node.userData.part?.startsWith('hair')).forEach(node => { node.visible = false; });
      part(slot, 'helmet', new THREE.SphereGeometry(.153, 16, 8, 0, Math.PI * 2, 0, Math.PI * .58), cap, 0, .058);
      const brim = part(slot, 'helmet-brim', new THREE.CylinderGeometry(.171, .17, .016, 16), cap, .018, .023);
      brim.scale.x = 1.12;
    }
  }

  if (casual) { cap.dispose(); vest.dispose(); }
  actor.idleSeed = seed % 6;
  return {
    root: actor.root,
    update: (dt, time, speed, context) => poseHuman(actor, dt, time, speed, context),
    reach(amount) {
      actor.shR.rotation.z = THREE.MathUtils.lerp(actor.shR.rotation.z, -1.28, amount);
      actor.elR.rotation.z = THREE.MathUtils.lerp(actor.elR.rotation.z, -.37, amount);
    },
    write(time) {
      actor.body.position.y = -.35 * actor.body.scale.y;
      actor.chest.rotation.z = -.18;
      actor.neck.rotation.z = -.27;
      for (const side of ['L', 'R']) {
        actor['hp' + side].rotation.z = 1.42;
        actor['kn' + side].rotation.z = -1.48;
        actor['sh' + side].rotation.z = .81;
        actor['el' + side].rotation.z = 1.05 + (side === 'R' ? .08 * Math.sin(time * 4) : 0);
      }
    },
  };
}
