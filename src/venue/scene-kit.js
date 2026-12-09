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

// 低模人形保留关节。少量共享原型可按每个关节的矩阵实例化。
const workerShapes = {
  torso: ['round', .30, .64, .46, .32],
  neck: ['round', .13, .12, .13, 0],
  head: ['ball', .26, .30, .25, 0],
  upper: ['round', .14, .32, .15, -.145],
  fore: ['round', .11, .29, .12, -.135],
  hand: ['ball', .08, .12, .094, 0],
  shortsWaist: ['round', .25, .18, .35, 0],
  thigh: ['round', .18, .435, .19, -.205],
  sock: ['round', .127, .39, .137, -.215],
  boot: ['box', .24, .095, .114, -.012, .05],
};
const workerPrimitives = {
  round: () => new THREE.CylinderGeometry(.5, .46, 1, 6),
  ball: () => new THREE.SphereGeometry(.5, 8, 5),
  box: () => new THREE.BoxGeometry(),
};

export function createWorker({ clothing, helmet, seed = 23, casual = false, skinColor, hairColor, hairStyle = 0, tie, lowPoly = false,
  capBrim = false, faceDetails = false, hoodie = false, headphones = false, hairBack = false, collar, collaredShirt = false }) {
  const actor = createHumanRig(rng(seed));
  const cloth = new THREE.MeshStandardMaterial({ color: clothing, roughness: .86 });
  const trim = collar && new THREE.MeshStandardMaterial({ color: collar, roughness: .86 });
  const trousers = new THREE.MeshStandardMaterial({ color: '#343c40', roughness: .86 });
  const skin = new THREE.MeshStandardMaterial({ color: skinColor ?? actor.skin, roughness: .75 });
  const boots = new THREE.MeshStandardMaterial({ color: '#242426', roughness: .8 });
  const eyes = faceDetails && new THREE.MeshStandardMaterial({ color: '#292623' });
  const cap = casual ? null : new THREE.MeshStandardMaterial({ color: helmet, roughness: .46 });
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

  function addShape(slot, name, shape, material) {
    const [kind, w, h, d, y, x = 0] = shape;
    if (!geometry.has(kind)) geometry.set(kind, workerPrimitives[kind]());
    const mesh = part(slot, name, geometry.get(kind), material, x, y);
    mesh.userData.primitive = kind;
    mesh.scale.set(w, h, d);
    mesh.castShadow = false;
  }

  for (const slot of actor.slots) {
    const name = slot.userData.part;
    if (!parts[name]) continue;
    if (lowPoly) {
      if (workerShapes[name]) addShape(slot, name, workerShapes[name], parts[name]);
      if (name === 'torso') {
        if (hoodie) {
          addShape(slot, 'hood', ['ball', .165, .24, .33, .51, -.148], cloth);
          addShape(slot, 'pocket', ['box', .031, .10, .22, .15, .143], cloth);
        }
        if (trim) addShape(slot, 'collar', ['round', .18, collaredShirt ? .091 : .042, .23, .645], trim);
        if (collaredShirt) addShape(slot, 'yoke', ['box', .041, .038, .36, .505, -.117], trim);
      }
      if (name === 'head') {
        const hair = casual ? new THREE.MeshStandardMaterial({ color: hairColor ?? actor.hair }) : cap;
        const hairShapes = [
          ['round', .278, .09, .276, .104],
          ['ball', .28, .17, .29, .09],
          ['round', .20, .11, .27, .135, -.026],
          ['ball', .31, .23, .31, .075, -.025],
          ['ball', .29, .13, .34, .114, -.045],
        ];
        addShape(slot, casual ? 'hair' : 'helmet',
          casual ? (hairShapes[hairStyle] ?? hairShapes[0]) : ['round', .278, .123, .276, .104], hair);
        if (casual && hairBack) addShape(slot, 'hair', ['ball', .245, .255, .252, .022, -.042], hair);
        if (!casual && capBrim) {
          const shape = hairShapes[hairStyle] ?? hairShapes[0];
          addShape(slot, 'hair', [shape[0], .229, shape[2] * .7, .244, .042, -.042],
            new THREE.MeshStandardMaterial({ color: hairColor ?? actor.hair }));
          addShape(slot, 'helmet', ['round', .34, .029, .294, .062, .053], cap);
        }
        if (faceDetails) {
          addShape(slot, 'nose', ['ball', .045, .056, .043, -.028, .119], skin);
          for (const side of [-1, 1]) {
            addShape(slot, 'eye', ['ball', .024, .021, .027, .006, .114], eyes);
            slot.children.at(-1).position.z = side * .046;
          }
        }
        if (headphones) {
          addShape(slot, 'headband', ['box', .067, .027, .226, .177, -.024], boots);
          for (const side of [-1, 1]) {
            addShape(slot, 'headband', ['box', .067, .098, .031, .132, -.024], boots);
            const band = slot.children.at(-1);
            band.position.z = side * .124;
            band.rotation.x = -side * .33;
            addShape(slot, 'earcup', ['ball', .128, .146, .079, .04, -.024], boots);
            slot.children.at(-1).position.z = side * .132;
          }
        }
      }
      continue;
    }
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
      part(slot, 'hair', HUMAN_PARTS['hair' + hairStyle].geo.clone(), new THREE.MeshStandardMaterial({ color: hairColor ?? actor.hair }), 0, .034, 0);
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

  if (casual || lowPoly) vest.dispose();
  actor.idleSeed = seed % 6;
  return {
    root: actor.root, hand: actor.handR,
    update: (dt, time, speed, context) => poseHuman(actor, dt, time, speed, context),
    ambientPose(action, time, dt) {
      const mix = Math.min(1, dt * 12);
      const wave = Math.sin(time * 4.8);
      if (action === 'wait' || action === 'walk') return;
      if (action === 'type') {
        const phase = THREE.MathUtils.clamp((time % 28 - 25.9) / 2.1, 0, 1);
        const stretch = Math.sin(Math.PI * phase) ** 2;
        actor.body.position.set(0, -.624, 0);
        actor.body.rotation.x = actor.hips.rotation.z = actor.hips.rotation.y = actor.chest.rotation.y = 0;
        actor.chest.rotation.z = .06 * stretch;
        actor.neck.rotation.z = -.12 + .21 * stretch + .04 * Math.sin(time * 1.6);
        for (const side of ['L', 'R']) {
          const tap = Math.sin(time * 11 + (side === 'L' ? 0 : Math.PI));
          actor['hp' + side].rotation.z = Math.PI / 2;
          actor['kn' + side].rotation.z = -Math.PI / 2;
          actor['ank' + side].rotation.z = 0;
          actor['sh' + side].rotation.set((side === 'L' ? .55 : -.55) * (1 - stretch), 0, .49 + 1.84 * stretch);
          actor['el' + side].rotation.z = 1.30 - stretch + .027 * tap * (1 - stretch);
        }
        return;
      }
      if (action === 'sit' || action === 'deliberate') {
        actor.body.position.y = action === 'deliberate' ? -.55 : -.39;
        actor.hpL.rotation.z = actor.hpR.rotation.z = 1.48;
        actor.knL.rotation.z = actor.knR.rotation.z = -1.48;
        if (action === 'deliberate') {
          const reading = .5 + .5 * Math.sin(time * 1.45);
          actor.chest.rotation.y += .16 * Math.sin(time * 1.15);
          actor.neck.rotation.z = -.32 * reading;
          actor.shR.rotation.z = .32 + .52 * reading;
          actor.elR.rotation.z = .63 + .55 * reading;
          return;
        }
      }
      if (action === 'gavel') {
        actor.shR.rotation.z = .72;
        actor.elR.rotation.z = 1.08;
        return;
      }
      if (action === 'read' || action === 'sip' || action === 'lookout') {
        const lookout = action === 'lookout';
        const sip = action === 'sip';
        const lift = sip ? .67 + .43 * Math.max(0, Math.sin(time * 1.5)) : lookout ? 1.23 : .60;
        actor.shR.rotation.z = lift;
        actor.elR.rotation.z = sip || lookout ? 1.62 : 1.02;
        actor.shL.rotation.z = sip ? .15 : lift - .12;
        actor.elL.rotation.z = sip ? .3 : actor.elR.rotation.z;
        actor.neck.rotation.z = action === 'read' ? -.30 : lookout ? .13 : .04;
        return;
      }
      if (action === 'stamp') {
        actor.shR.rotation.z = .82 + .28 * Math.max(0, Math.sin(time * 2.8)) ** 4;
        actor.elR.rotation.z = .65;
        return;
      }
      if (action === 'sort') {
        actor.shR.rotation.z = .94 + .65 * wave;
        actor.elR.rotation.z = .78 - .34 * wave;
        actor.shR.rotation.x = .33 * Math.cos(time * 4.8);
        actor.shL.rotation.z = .54 + .21 * wave;
        actor.elL.rotation.z = .8;
        return;
      }
      const press = action === 'operate';
      const carry = action === 'carry';
      const push = action === 'push';
      const wipe = action === 'wipe';
      for (const side of ['L', 'R']) {
        const shoulder = actor['sh' + side];
        const elbow = actor['el' + side];
        const right = side === 'R';
        const lift = carry ? .5 : push ? .85 : press ? .68 + .26 * wave :
          wipe ? .84 + .13 * wave : .64 + (right ? .05 * wave : 0);
        shoulder.rotation.z = THREE.MathUtils.lerp(shoulder.rotation.z, lift, mix);
        shoulder.rotation.x = (right ? 1 : -1) * (wipe && right ? .22 + wave * .34 : .09);
        elbow.rotation.z = THREE.MathUtils.lerp(elbow.rotation.z,
          carry ? 1.12 : push ? .38 : .84 + (right ? .13 * wave : 0), mix);
      }
    },
    reach(amount, direction = -1) {
      actor.shR.rotation.z = THREE.MathUtils.lerp(actor.shR.rotation.z, direction * 1.28, amount);
      actor.elR.rotation.z = THREE.MathUtils.lerp(actor.elR.rotation.z, direction * .37, amount);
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
