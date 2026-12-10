import * as THREE from 'three';
import { glowTex, rng } from './kit.js';

export function buildStreetDetail({ road, lots, signs, zone, instances }) {
  const group = new THREE.Group();
  group.name = 'market-street-detail';
  const r = rng(604);
  const detail = [], pools = [], foliage = [], poles = [], { ang, c, sp } = zone;
  const angle = -ang, ca = Math.cos(angle), sa = Math.sin(angle);
  const [start] = road.pts;
  const centerX = z => start[0] + (z - start[1]) * sa / ca;
  const put = (x, y, z, w, h, d, tint) => detail.push([x, y, z, w, h, d, angle, tint]);
  const warm = new THREE.Color('#e7a95e').multiplyScalar(.32);
  const cool = new THREE.Color('#9caac9').multiplyScalar(.24);
  for (let z = 219; z < 432; z += 26) {
    const x = centerX(z);
    put(x, .465, z, road.w, .025, 26.5, '#252c39');
    for (const side of [-1, 1]) {
      const o = side * (road.w / 2 + .65);
      put(x + o * ca, .66, z - o * sa, 1.30, .26, 26.3, '#514a47');
      put(x + (o - side * .57) * ca, .81, z - (o - side * .57) * sa, .12, .14, 26.28, '#867972');
      for (const joint of [-9, -4, 1, 6, 11]) {
        put(x + o * ca + joint * sa, .794, z - o * sa + joint * ca, 1.03, .012, .036, '#393738');
      }
    }
    const side = (Math.round(z / 26) % 2) * 2 - 1;
    const px = x + (road.w * .5 + .21) * side;
    poles.push([px, 3.15, z, .16, 4.72, .16, angle, '#605862'],
      [px, 1.04, z, .38, .52, .38, angle, '#7e7165']);
    put(px - side * .53, 5.52, z, 1.19, .11, .14, '#645652');
    put(px - side * 1.02, 5.47, z, .61, .17, .35, '#62575b');
    put(px - side * 1.02, 5.36, z, .55, .08, .30, new THREE.Color('#ffc17e').multiplyScalar(1.9));
    pools.push([px - side * 1.16, .849, z, 9, 1, 13, angle, side < 0 ? warm : cool]);

    // 交叉口留空，树池沿人行道间隔摆放。
    const tz = z + 7.5, tx = centerX(tz) - side * (road.w * .5 + 1.52);
    const grid = ((tz - c[1]) * ca + (tx - c[0]) * sa) / sp;
    if (Math.abs(grid - Math.round(grid)) < .17) continue;
    put(tx, .68, tz, 1.92, .52, 2.56, '#514b49');
    put(tx, .948, tz, 1.68, .032, 2.32, '#302e2c');
    poles.push([tx, 2.38, tz, .23, 2.94, .23, angle, '#615240']);
    foliage.push([tx, 4.37, tz, 1.94, 2.55, 2.08, angle, '#364c3c'],
      [tx + .62, 4.68, tz + .49, 1.44, 1.52, 1.39, angle, '#3e594a'],
      [tx - .53, 4.15, tz + .52, 1.36, 1.57, 1.35, angle, '#304636'],
      [tx + .14, 4.19, tz - .71, 1.44, 1.68, 1.53, angle, '#394e3d'],
      [tx - .51, 5.01, tz - .32, 1.45, 1.64, 1.41, angle, '#465c47']);
  }
  // 在相邻横街间补齐路缘外的铺装。路口预留横街宽度，树池和店面立柱落在铺装上。
  const alongAt = z => (z - c[1]) * ca + (centerX(z) - c[0]) * sa;
  const firstBlock = Math.floor(alongAt(218) / sp);
  const lastBlock = Math.floor(alongAt(434) / sp);
  const joint = 7.3;
  for (let i = firstBlock; i <= lastBlock; i++) {
    const from = Math.max(alongAt(218), i * sp + joint);
    const to = Math.min(alongAt(434), (i + 1) * sp - joint);
    if (to <= from) continue;
    const z = 218 + ((from + to) * .5 - alongAt(218)) * ca;
    for (const side of [-1, 1]) {
      const o = side * (road.w * .5 + 2.94);
      put(centerX(z) + o * ca, .408, z - o * sa, 3.52, .018, to - from, '#3b3336');
      for (let at = from + 4; at < to; at += 9) {
        const pz = 218 + (at - alongAt(218)) * ca;
        pools.push([centerX(pz) + o * ca, .439, pz - o * sa, 3.9, 1, 8, angle, warm]);
      }
    }
  }
  for (const lot of lots) {
    const side = Math.sign(lot.x - centerX(lot.z));
    const edgeX = lot.x - side * lot.w * .5 * ca, edgeZ = lot.z + side * lot.w * .5 * sa;
    const exterior = (u, y, v, w, h, d, color) =>
      put(edgeX - side * u * ca + v * sa, y, edgeZ + side * u * sa + v * ca, w, h, d, color);
    const length = Math.min(14, lot.d * .84);
    const fabric = ['#7c4146', '#325963', '#6e5250', '#766446'][Math.floor(r() * 4)];
    exterior(1.11, 3.82, 0, 2.25, .24, length, fabric);
    exterior(2.23, 3.74, 0, .14, .28, length + .12, fabric);
    exterior(1.82, 3.63, 0, .12, .055, length * .92, '#f9bd83');
    const bays = Math.floor(length / 2.45), width = length / bays;
    for (let i = 0; i < bays; i++) {
      const v = (i + .5) * width - length / 2;
      exterior(1.19, 3.95, v - width * .27, 2.14, .035, .18, '#a78a73');
      exterior(2.02, 2.08, v - width / 2, .19, 3.54, .18, '#766657');
      exterior(.18, 2.02, v, .31, 2.64, width - .15, '#58433b');
      const glass = i % 3 === 1 ? '#82a8a3' : '#d8a56e';
      exterior(.355, 2.00, v, .035, 1.98, width - .39, glass);
      exterior(.384, 2.00, v, .062, 2.02, .068, '#4d423d');
      exterior(.385, 1.49, v, .067, .068, width - .34, '#4d423d');
      exterior(.406, 1.77, v + width * .22, .045, .41, .19, '#ffdcad');
      exterior(.407, 3.24, v, .062, .31, width - .33, i % 3 === 1 ? '#4a918a' : '#c07e54');
    }
    for (let y = 6.5; y < Math.min(lot.h - 1, 17); y += 3.1) {
      const v = (r() - .5) * length * .55;
      exterior(.64, y, v, 1.3, .20, length * .61, '#736462');
      exterior(1.27, y + .71, v, .08, .10, length * .61, '#a39889');
      for (let i = -2; i <= 2; i++) exterior(1.27, y + .40, v + i * length * .13, .045, .66, .056, '#82726a');
      exterior(.25, y + .89, v - .9, .51, .54, .76, '#a3a09b');
      for (let i = -1; i <= 1; i++) exterior(.518, y + .89 + i * .10, v - .9, .024, .027, .51, '#585357');
      if (r() < .69) {
        exterior(.83, y + 1.73, v + .5, 1.45, .052, .052, '#80726c');
        exterior(1.04, y + 1.38, v + .46, .57, .59, .047, r() < .5 ? '#aa7679' : '#9298aa');
        exterior(.76, y + 1.31, v + .66, .41, .69, .047, '#d1bca4');
      }
    }
  }
  const hardware = instances(new THREE.BoxGeometry(), detail);
  hardware.name = 'market-arcades-and-street';
  const poolGeo = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1 });
  const fixed = pools.filter(([, y]) => y > .8).map(([x, , z, , , , , tint]) => [x, z, 1.25, 14, tint.clone().multiplyScalar(1.4)]);
  for (const [x, , z, , , , , gain, , tint] of signs) {
    if (z < 217 || z > 435 || Math.abs(x - centerX(z)) > 6) continue;
    fixed.push([x, z, .8, 10, new THREE.Color(tint).multiplyScalar(gain * .67)]);
  }
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vLight;
      void main(){
        vUv=uv; vLight=instanceColor;
        vec3 anchor=instanceMatrix[3].xyz;
        vec2 aim=normalize(cameraPosition.xz-anchor.xz+vec2(.001));
        vec2 side=vec2(aim.y,-aim.x);
        vec2 offset=side*position.x*instanceMatrix[0].x+aim*uv.y*instanceMatrix[1].y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(anchor+vec3(offset.x,0.,offset.y),1.);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vLight;
      void main(){
        float n=sin(vUv.x*41.+1.7*sin(vUv.y*29.))*.44
          + sin(vUv.y*52.+vUv.x*7.)*.29 + sin(vUv.y*89.-vUv.x*17.)*.27;
        float edge=1.-smoothstep(.05,.5,abs(vUv.x-.5+.035*n));
        float fade=clamp(1.-vUv.y,0.,1.);
        float shine=edge*fade*fade*(.60+.40*n)*smoothstep(0.,.06,vUv.y);
        gl_FragColor=vec4(vLight*shine,1.);
      }`,
    side: THREE.DoubleSide,
  }), fixed.length);
  streaks.frustumCulled = false;
  streaks.renderOrder = 3;
  const matrix = new THREE.Matrix4();
  fixed.forEach(([x, z, w, length, tint], i) => {
    streaks.setMatrixAt(i, matrix.makeScale(w, length, 1).setPosition(x, .717, z));
    streaks.setColorAt(i, tint);
  });
  group.add(hardware, instances(poolGeo, pools, poolMat),
    instances(new THREE.IcosahedronGeometry(.5, 1), foliage),
    instances(new THREE.CylinderGeometry(.36, .5, 1, 8), poles), streaks);
  return { group, dispose() {
    group.removeFromParent();
    for (const mesh of group.children) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  } };
}
