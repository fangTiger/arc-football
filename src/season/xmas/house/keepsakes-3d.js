import { TubeGeometry } from 'three/src/geometries/TubeGeometry.js';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { ExtrudeGeometry } from 'three/src/geometries/ExtrudeGeometry.js';
import { Shape } from 'three/src/extras/core/Shape.js';
import * as THREE from 'three';
import { parts, roundedBox } from './room-parts.js';
import { createYearGlass } from './tree/ornaments.js';
import { createSnow } from './keepsakes.js';
import { contour, gouge, inks, oval, paper, rng, sheet, star, type } from './print-kit.js';
import { withHouseType } from './interface.js';

export const globePlace = [-.655,1.51,-2.285];
export const boxPlace = [.292,1.51,-2.263];

export const craftYearPlace = [-2.98,.798,-1.91];

function mesh(parent, geometry, material, x = 0,y = 0,z = 0) {
  const object = new THREE.Mesh(geometry,material);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}

function lathe(parent, profile, material, y = 0, sections = 40) {
  return mesh(parent,new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x,y)),sections),material,0,y);
}

function imageSurface(canvas, surface = {}) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness:.7, ...surface });
}

function metal(materials,color,roughness) {
  const material = new THREE.MeshPhysicalMaterial({ color, metalness:.84, roughness, envMapIntensity:.46 });
  materials.onEnvironment(map => { material.envMap = map; material.needsUpdate = true; });
  return material;
}

function wood(group,materials,pieces) {
  const batch = parts(group,materials,{castShadow:false,receiveShadow:false});
  for (const geometry of pieces) batch.custom(geometry,'wood',undefined,0x775035);
  batch.bake();
}

function profile(points, depth) {
  const shape = new Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
  return new ExtrudeGeometry(shape,{ depth, bevelEnabled:false });
}

// 海湾轮廓取自不夜城的钟楼、铜顶金库、港口场桥、灯塔和节日树脚下的小屋。
function miniature(parent,materials) {
  const batch = parts(parent,materials,{castShadow:false,receiveShadow:false});
  const put = batch.local();
  const buildings = [
    [-.042,-.062,0x62758b,[[-.03,0],[-.03,.049],[-.015,.049],[-.015,.09],[0,.111],[.016,.09],[.016,.049],[.03,.049],[.03,0]]],
    [.051,-.052,0x8a5e44,[[-.041,0],[-.041,.039],[-.026,.039],[-.021,.054],[-.01,.067],[0,.071],[.013,.066],[.025,.053],[.028,.039],[.041,.039],[.041,0]]],
    [-.099,.005,0x485b71,[[-.026,0],[-.026,.07],[.032,.07],[.032,.061],[-.014,.061],[-.014,0]]],
    [.093,.013,0xb09c7e,[[-.013,0],[-.008,.062],[-.012,.062],[-.012,.076],[0,.088],[.012,.076],[.012,.062],[.008,.062],[.013,0]]],
    [.035,.051,0x955441,[[-.034,0],[-.034,.028],[-.04,.028],[-.002,.056],[.04,.028],[.033,.028],[.033,0]]],
  ];
  for (const [x,z,color,points] of buildings) {
    batch.custom(profile(points,.019).translate(x,.083,z),'matte',undefined,color);
    if (x > -.09) for (const px of [-.01,.008]) {
      put('box',0xffbd78,x+px,.108,z+.020,.005,.01,.002,0,0,0,'glow');
    }
  }
  batch.custom(profile([[-.038,.027],[0,.055],[.039,.027],[.033,.025],[0,.046],[-.033,.025]],.027)
    .translate(.035,.087,.047),'matte',undefined,0xf0e7d1);
  for (let i=0;i<5;i++) {
    const spread = .077-i*.012;
    put('cone',i%2 ? 0x527a63 : 0x264b43,-.041,.113+i*.019,.05,spread,.055,spread);
    put('cone',0xe0e8dc,-.041,.121+i*.019,.05,spread*.78,.039,spread*.78);
  }
  put('ball',0xe2c482,-.041,.233,.05,.012,.012,.012,0,0,0,true);
  for (let i=0;i<9;i++) {
    const x = (i-4)*.021, z = -.011+.018*Math.sin(i*2);
    put('rounded',0x586b78,x,.086,z,.019,.004,.013,0,0,0,'matte');
  }
  batch.bake();
}

export function makeGlobe(parent,materials) {
  const group = new THREE.Group(), shell = new THREE.Group();
  group.name = 'house-globe-details';
  group.position.fromArray(globePlace);
  group.add(shell);
  parent.add(group);
  const base = [[0,0],[.132,0],[.145,.008],[.147,.018],[.134,.025],[.131,.049],[.143,.059],[.145,.073],[.125,.081],[0,.081]];
  wood(shell,materials,[new THREE.LatheGeometry(base.map(([x,y]) => new THREE.Vector2(x,y)),48)]);
  const brass = metal(materials,0xc99651,.28);
  lathe(shell,[[.128,0],[.136,0],[.137,.007],[.129,.009]],brass,.051);
  const snowBase = new THREE.MeshStandardMaterial({color:0xe0e1d6,roughness:.86});
  lathe(shell,[[0,.078],[.114,.078],[.127,.082],[.123,.089],[.084,.094],[0,.089]],snowBase);
  const plaque = sheet(384,112), c = plaque.getContext('2d');
  const label = imageSurface(plaque,{ metalness:.47,roughness:.33,emissive:0xb58145,emissiveIntensity:.16 });
  materials.onEnvironment(map => { label.envMap = map; label.needsUpdate = true; });
  const frame = mesh(shell,roundedBox(.112,.033,.009,.003),brass,0,.033,.135);
  const engraved = mesh(shell,new THREE.PlaneGeometry(.106,.029),label,0,.033,.140);
  engraved.rotation.copy(frame.rotation);
  const engrave = () => {
    paper(c,384,112,rng(37),{tone:'#cda060',laid:true});
    type(c,'NIGHT CITY',192,72,rng(29),{size:52,align:'center',color:'#573825'});
    label.map.needsUpdate = true;
  };
  withHouseType('"IM Fell English"','NIGHT CITY',engrave);
  miniature(shell,materials);

  const glass = new THREE.MeshPhysicalMaterial({ color:0xf0f6fa, transmission:1, thickness:.4,
    roughness:.03, ior:1.45, clearcoat:.25, specularIntensity:.47, envMapIntensity:.32 });
  materials.onEnvironment(map => { glass.envMap = map; glass.needsUpdate = true; });
  const sphere = mesh(shell,new THREE.SphereGeometry(.5,48,32,0,Math.PI*2,0,Math.PI*.755),glass,0,.189,0);
  sphere.scale.setScalar(.302);
  sphere.name = 'house-transmission-glass';
  sphere.visible = false;
  // 远景只留下薄壳边缘，透射缓冲仅在实际打开特写时分配。
  const rim = new THREE.MeshPhysicalMaterial({ color:0xb2dbeb,transparent:true,opacity:.17,depthWrite:false,
    roughness:.15,metalness:.38,clearcoat:1,envMapIntensity:.88 });
  materials.onEnvironment(map => { rim.envMap = map; rim.needsUpdate = true; });
  const distant = new THREE.Mesh(sphere.geometry,rim);
  distant.position.copy(sphere.position);
  distant.scale.copy(sphere.scale);
  shell.add(distant);
  const simulation = createSnow(), flakes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshBasicMaterial({color:0xffefdb}),simulation.flakes.length);
  const fleck = new THREE.Object3D();
  flakes.frustumCulled = false;
  flakes.visible = false;
  shell.add(flakes);
  let left = 0, tilt = 0;
  return {group, anchor:sphere, focus(active) {
    sphere.visible = active;
    distant.visible = !active;
    flakes.visible = active && left > 0;
    if (!active) shell.rotation.z = 0;
  }, shake(dx) {
    const settled = left === 0;
    if (settled) simulation.shake(dx);
    else simulation.push(dx);
    tilt = THREE.MathUtils.clamp(dx*.012,-.16,.16);
    left = 12;
    flakes.visible = true;
    return settled;
  }, update(dt) {
    if (!left || !sphere.visible) return;
    left = Math.max(0,left-dt);
    tilt *= Math.exp(-dt*4);
    shell.rotation.z = tilt;
    simulation.advance(dt);
    simulation.flakes.forEach((f,i) => {
      const scale = .142/199;
      fleck.position.set((f.x-256)*scale,.189-(f.y-227)*scale,f.z*scale);
      fleck.scale.setScalar(f.size*.00081);
      fleck.rotation.set(f.x*.09,f.y*.07,f.z*.1);
      fleck.updateMatrix();
      flakes.setMatrixAt(i,fleck.matrix);
    });
    flakes.instanceMatrix.needsUpdate = true;
    flakes.visible = left > 0;
  }};
}

function lidPrint() {
  const canvas = sheet(384,216), c = canvas.getContext('2d'), random = rng(106);
  paper(c,384,216,random,{tone:inks.kraft});
  const sky = contour([[13,13],[372,15],[371,203],[14,201]],random);
  c.fillStyle = inks.blue;
  c.fill(sky);
  c.fillStyle = inks.ochre;
  c.fill(oval(270,68,34,34,random));
  for (let i=0;i<15;i++) c.fill(star(26+i*23,31+random()*99,4+random()*5,random));
  const water = contour([[14,157],[70,127],[101,142],[177,113],[264,143],[312,137],[370,152],[370,201],[14,201]],random);
  gouge(c,water,random,{bounds:[14,108,354,95],angle:.04,spacing:5,width:1.8,color:inks.kraft});
  c.fillStyle = inks.kraft;
  c.fill(contour([[97,160],[105,111],[102,111],[115,96],[127,111],[124,111],[131,160]],random));
  return canvas;
}

export function makeMusicBox(parent,materials) {
  const group = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group();
  group.name = 'house-music-box-details';
  group.position.fromArray(boxPlace);
  group.rotation.y = -.13;
  parent.add(group);
  group.add(box,lid);
  wood(box,materials,[
    roundedBox(.326,.019,.213,.008).translate(0,.012,0),
    roundedBox(.312,.050,.201,.01).translate(0,.04,0),
    roundedBox(.327,.018,.218,.005).translate(0,.069,0),
  ]);
  lid.position.set(0,.077,-.102);
  lid.rotation.x = -.27;
  wood(lid,materials,[roundedBox(.321,.190,.021,.009).translate(0,.098,0)]);
  const brass = metal(materials,0xc69a56,.27), steel = metal(materials,0xaeb8bd,.22);
  mesh(lid,new THREE.BoxGeometry(.286,.156,.003),brass,0,.099,.013);
  mesh(lid,new THREE.PlaneGeometry(.277,.149),imageSurface(lidPrint(),{emissive:0x7d522b,emissiveIntensity:.19}),0,.099,.015);
  mesh(box,roundedBox(.28,.009,.173,.003),brass,0,.082,0);
  mesh(box,new THREE.BoxGeometry(.259,.005,.154),new THREE.MeshStandardMaterial({color:0x30342e}),0,.088,0);
  const barrel = new THREE.Group();
  barrel.position.set(-.013,.111,-.028);
  box.add(barrel);
  mesh(barrel,new THREE.CylinderGeometry(.029,.029,.204,32).rotateZ(Math.PI/2),brass);
  const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0022,.0014,.007,5),steel,72);
  const temp = new THREE.Object3D();
  for (let i=0;i<pins.count;i++) {
    const a = i*2.39996;
    temp.position.set(-.097+(i%24)*.0084,.031*Math.cos(a),.031*Math.sin(a));
    temp.rotation.set(a,0,0);
    temp.updateMatrix();
    pins.setMatrixAt(i,temp.matrix);
  }
  barrel.add(pins);
  const comb = new THREE.InstancedMesh(new THREE.BoxGeometry(.005,.004,.048),steel,24);
  for (let i=0;i<comb.count;i++) comb.setMatrixAt(i,new THREE.Matrix4().makeTranslation(-.109+i*.0086,.125,.034+(i%4)*.0011));
  box.add(comb);
  mesh(box,roundedBox(.229,.012,.024,.002),brass,-.01,.126,.061);
  for (const x of [-.113,.094]) mesh(box,new THREE.CylinderGeometry(.008,.008,.009,10),steel,x,.136,.062);
  const crank = new THREE.Group();
  crank.position.set(.166,.103,-.028);
  box.add(crank);
  const shaft = new CatmullRomCurve3([[0,0,0],[.041,0,0],[.049,.007,0],[.052,.044,0],[.078,.048,0]]
    .map(point => new THREE.Vector3(...point)));
  mesh(crank,new TubeGeometry(shaft,22,.0055,8),brass);
  mesh(crank,new THREE.SphereGeometry(.013,16,10),brass,.079,.048,0);
  const anchor = new THREE.Object3D();
  anchor.position.x = .052;
  crank.add(anchor);
  return {group,anchor,wind(phase,angle) { barrel.rotation.x = phase; crank.rotation.x = angle; }};
}

export function yearStand(parent,materials,position,paint) {
  const group = new THREE.Group();
  group.position.fromArray(position);
  parent.add(group);
  const points = [[0,0],[.085,0],[.089,.007],[.078,.015],[.074,.028],[.06,.034],[.051,.027],[0,.021]];
  wood(group,materials,[new THREE.LatheGeometry(points.map(([x,y]) => new THREE.Vector2(x,y)),32)]);
  const glass = createYearGlass(group,materials,paint);
  glass.position.y = .121;
  return {group,glass};
}

export function propLight(parent,position) {
  const light = new THREE.PointLight(0xffdfba,.90,1.4,2);
  light.position.set(position[0]-.3,position[1]+.36,position[2]+.46);
  light.visible = false;
  parent.add(light);
  return light;
}
