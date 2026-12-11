import { lang } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { canvasTexture, localizedCanvasTexture } from '../scene-kit.js';

const groundPlane = () => new THREE.PlaneGeometry().rotateX(-Math.PI / 2);

function laneMarkings(batch, box, laneX, paint) {
  const arrow = canvasTexture(64, 128, (ctx, w, h) => {
    ctx.scale(w / 64, h / 128);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(32, 5);
    ctx.lineTo(58, 53);
    ctx.lineTo(39, 44);
    ctx.lineTo(39, 122);
    ctx.lineTo(25, 122);
    ctx.lineTo(25, 44);
    ctx.lineTo(6, 53);
    ctx.closePath();
    ctx.fill();
  }).texture;
  const marking = new THREE.MeshStandardMaterial({
    map: arrow, color: paint.color, emissiveMap: arrow, emissive: paint.emissive,
    emissiveIntensity: paint.emissiveIntensity, alphaTest: .5, roughness: .87,
  });
  const arrows = groundPlane();
  for (const x of laneX) for (const side of [-1, 1]) {
    for (const z of side > 0 ? [17, 36, 56] : [-13, -26, -41]) {
      batch(arrows, marking, x + side * 1.77, .023, z, 1.4, 1, 4.1, side < 0 ? Math.PI : 0);
    }
  }

  const stud = new THREE.MeshBasicMaterial({ color: '#b0b5a3' });
  for (let i = 0; i <= laneX.length; i++) {
    const x = laneX[0] - 3.2 + i * 6.4;
    for (let z = 9.6; z < 72; z += 4.6) box(stud, x, .04, z, .145, .05, .22);
  }
}

function roadside(batch, box, floorLights, { metal, pillar, curb }) {
  const random = rng(98);
  const turfTexture = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#29382f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4300; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(105,116,72,.17)' : 'rgba(6,15,14,.25)';
      ctx.fillRect(random() * w, random() * h, .5 + random() * 3, 1 + random() * 3);
    }
  }).texture;
  turfTexture.wrapS = turfTexture.wrapT = THREE.RepeatWrapping;
  turfTexture.repeat.set(4, 18);
  turfTexture.anisotropy = 4;
  const grass = new THREE.MeshStandardMaterial({ map: turfTexture, roughness: 1 });
  const ground = groundPlane();
  const net = canvasTexture(128, 64, (ctx, w, h) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = -64; x < w + 64; x += 16) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.moveTo(x, 0);
      ctx.lineTo(x - h, h);
    }
    ctx.stroke();
  }).texture;
  const fence = new THREE.MeshStandardMaterial({
    map: net, color: '#596a65', alphaTest: .32, side: THREE.DoubleSide, roughness: .86,
  });
  const fencePanel = new THREE.PlaneGeometry();
  const reflector = new THREE.MeshBasicMaterial({ color: '#c7a469' });
  const lampFace = new THREE.MeshBasicMaterial({ color: '#e9c690' });
  const slope = Math.atan2(3.7, 8.6);
  for (const side of [-1, 1]) {
    const edgeX = side < 0 ? -19.77 : 25.77;
    // 左侧给控制室和匝道路口留出缺口，右侧从收费站外侧连续延伸。
    const start = side < 0 ? 33 : 7;
    const end = 84, length = end - start, centerZ = (end + start) / 2;
    const fenceX = edgeX + side * 3.3;
    const bankLength = end + 6, bankZ = end - bankLength / 2;
    batch(ground, grass, edgeX + side * 2.4, -.17, bankZ, 4.8, 1, bankLength);
    batch(ground, grass, edgeX + side * 9.1, -2.02, bankZ, Math.hypot(8.6, 3.7), 1, bankLength, 0, -side * slope);
    batch(ground, grass, edgeX + side * 27.35, -3.87, bankZ, 27.9, 1, bankLength);
    box(curb, edgeX, -.11, centerZ, .36, .25, length);
    for (const y of [.44, .77]) box(metal, edgeX, y, centerZ, .16, .17, length);
    for (let z = start + 1; z < end; z += 3.5) {
      box(pillar, edgeX, .33, z, .18, .94, .18);
      box(reflector, edgeX - side * .095, .73, z, .05, .11, .32);
    }
    for (let z = start; z < end; z += 4) {
      const span = Math.min(4, end - z);
      box(metal, fenceX, .63, z, .10, 1.65, .11);
      batch(fencePanel, fence, fenceX, .62, z + span / 2, span, 1.48, 1, Math.PI / 2);
    }
    box(metal, fenceX, .63, end, .10, 1.65, .11);
    box(metal, fenceX, 1.39, centerZ, .062, .065, length);

    // 两侧交错布灯，让近处的灯杆避开车道牌的视线。
    for (let z = start + (side < 0 ? 8 : 12); z < end; z += 19) {
      const x = edgeX + side * .74;
      box(pillar, x, 2.88, z, .17, 5.96, .17);
      box(curb, x, .15, z, .42, .45, .42);
      box(metal, x - side * 1.05, 5.76, z, 2.25, .15, .20);
      box(lampFace, x - side * 2.05, 5.65, z, .59, .08, .3);
      floorLights.add(x - side * 3.2, .032, z, 10.5, 12, 0, '#ebbd86', .21);
    }
  }
}

export function addApproach(batch, box, floorLights, laneX, materials) {
  const { metal, pillar, curb, paint } = materials;
  laneMarkings(batch, box, laneX, paint);
  roadside(batch, box, floorLights, materials);

  // 龙门架放在总览机位（z=53）身后的城市一端：放在镜头前会横挡近处车道，转动视角时仍能看到。
  const z = 64;
  for (const x of [-22.2, 26.16]) {
    box(curb, x, .22, z, .95, .58, .94);
    box(pillar, x, 3.52, z, .25, 7.1, .28);
  }
  box(metal, 1.98, 7.13, z, 48.6, .21, .32);
  box(metal, 1.98, 6.57, z, 48.6, .16, .26);
  for (let x = -21.4, i = 0; x < 26; x += 1.22, i++) {
    box(pillar, x, 6.85, z, .095, 1.36, .105, 0, (i % 2 ? -1 : 1) * 1.09);
  }
  const speed = localizedCanvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#172622';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#809487';
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e1e4d0';
    ctx.font = '700 62px system-ui';
    ctx.fillText(lang() === 'zh' ? '限速 60 公里/小时' : 'SPEED LIMIT 60 km/h', w / 2, h / 2, w - 42);
  });
  box(metal, 8, 6.81, z + .185, 5.65, 1.78, .10);
  batch(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: speed }),
    8, 6.81, z + .246, 5.53, 1.66, 1);
}

export function riverBoats(scene, waterY) {
  const boats = [
    { x: -71, z: -109, speed: .27, length: 5.5 },
    { x: 52, z: -83, speed: -.23, length: 4.6 },
    { x: 88, z: -141, speed: -.32, length: 6.3 },
  ];
  const hull = new THREE.InstancedMesh(new THREE.CylinderGeometry(.34, .46, 1, 6),
    new THREE.MeshStandardMaterial({ color: '#151c24', roughness: .92 }), boats.length);
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), boats.length * 3);
  const actor = new THREE.Object3D();
  const colors = ['#ac473c', '#4f9977', '#c7c3a5'].map(color => new THREE.Color(color));
  for (let i = 0; i < lamps.count; i++) lamps.setColorAt(i, colors[i % 3]);
  for (const mesh of [hull, lamps]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  function update(time) {
    boats.forEach(({ x, z, speed, length }, index) => {
      // 航线限制在桥外的江面，往复航行时船头跟着转向。
      const phase = time * speed / 9;
      const direction = Math.sign(speed * Math.cos(phase));
      const currentX = x + 9 * Math.sin(phase);
      actor.position.set(currentX, waterY + .21, z);
      actor.scale.set(length, .65, 1.55);
      actor.updateMatrix();
      hull.setMatrixAt(index, actor.matrix);
      actor.scale.set(.21, .19, .21);
      for (const [light, along, across, y] of [[0, .23, -.51, .68], [1, .23, .51, .68], [2, -.21, 0, .88]]) {
        actor.position.set(currentX + direction * along * length, waterY + y, z + direction * across);
        actor.updateMatrix();
        lamps.setMatrixAt(index * 3 + light, actor.matrix);
      }
    });
    hull.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return update;
}
