import {
  BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshPhysicalMaterial, SphereGeometry, Vector3,
} from 'three';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { TubeGeometry } from 'three/src/geometries/TubeGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasSurface, mulberry32 } from './room-materials.js';
import { parts, plane, radialTexture } from './room-parts.js';

// 纸圈上剪出三角尖，纸冠在猫头和家庭相框共用同一造型。
export function paperCrown(parent, x, y, z) {
  const crown = new Group(), vertices = [], uv = [], triangles = [];
  parent.add(crown);
  crown.position.set(x,y,z);
  // 薄纸条剪出八个不齐的尖角，末端绕过接口形成叠色。
  const steps = 56;
  for (let i=0;i<=steps+3;i++) {
    const a = i*2*Math.PI/steps, radius = .081+Math.sin(i*1.29)*.0014 + (i>steps ? .001 : 0);
    const peak = 1-Math.abs(2*(i%7)/7-1);
    const height = .039+.042*peak + .002*Math.sin(i*2.19);
    for (const h of [0,height]) {
      vertices.push(radius*Math.sin(a),h,radius*Math.cos(a));
      uv.push(i/steps,h/.085);
    }
    if (i) triangles.push(2*i-2,2*i,2*i-1,2*i,2*i+1,2*i-1);
  }
  const strip = new BufferGeometry();
  strip.setAttribute('position',new Float32BufferAttribute(vertices,3));
  strip.setAttribute('uv',new Float32BufferAttribute(uv,2));
  strip.setIndex(triangles);
  strip.computeVertexNormals();
  const paper = new MeshPhysicalMaterial({color:0xffffff,roughness:.93,side:DoubleSide,transparent:true,opacity:.81});
  crown.add(new Mesh(strip,paper));
  crown.visible = false;
  return crown;
}

function cardboardBox(root, body, materials) {
  const box = new Group(), batch = parts(box, materials, { castShadow: false }), put = batch.local();
  root.add(box);
  box.position.copy(body.position);
  box.rotation.y = body.rotation.y;
  box.name = 'tabby-box';
  box.visible = false;
  put('box', 0x8f5434, 0, .015, 0, .728, .03, .51, 0, 0, 0, 'paper');
  for (const side of [-1, 1]) {
    put('box', 0xc58950, .36*side, .095, 0, .016, .19, .51, 0, 0, 0, 'paper');
    put('box', 0xdeaa69, .413*side, .164, 0, .136, .013, .51, -.43*side, 0, 0, 'paper');
    put('box', 0xab673f, 0, .071, .255*side, .73, .142, .013, 0, 0, 0, 'paper');
    put('box', 0xcf8d51, 0, .112, .316*side, .73, .013, .135, 0, .44*side, 0, 'paper');
  }
  put('box', 0xffdda2, -.14, .066, .263, .18, .075, .005, .077, 0, 0, 'paper');
  batch.bake();
  return box;
}

function tabbyTexture(materials) {
  function* draw(ctx) {
    for (let i = 0; i < 11; i++) {
      const x = 22 + i * 46;
      ctx.beginPath();
      ctx.moveTo(x, -4);
      ctx.bezierCurveTo(x + 35, 103, x - 36, 306, x + 12, 514);
      ctx.strokeStyle = i % 2 ? '#4b4542' : '#5a5551';
      ctx.lineWidth = 12 + i % 3 * 4;
      ctx.stroke();
    }
    const random = mulberry32(581985);
    for (let i = 0; i < 5400; i++) {
      const x = random() * 512, y = random() * 512, reach = 2 + random() * 5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + reach * .43, y + reach);
      ctx.strokeStyle = i % 2 ? '#dabfa738' : '#332f2b32';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (i % 130 === 129) yield;
    }
  }
  if (materials?.deferTexture) return materials.deferTexture(512, 512, '#8a8580', draw);
  const surface = canvasSurface(512, 512, '#8a8580');
  if (!surface) return null;
  for (const _ of draw(surface.ctx)) { /* 无调度器时同步生成。 */ }
  return materials?.own(surface.map) ?? surface.map;
}

function felt(options = {}) {
  const material = new MeshPhysicalMaterial({
    roughness: 1, sheen: .7, sheenColor: 0xd9cfc0, sheenRoughness: .81, ...options,
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float tabbyFuzz = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
      outgoingLight += tabbyFuzz * vec3(1.0, 0.60, 0.32) * (0.028 + dot(totalDiffuse, vec3(0.2126, 0.7152, 0.0722)) * 0.22);
      #include <opaque_fragment>
    `);
  };
  return material;
}

function softSphere(x, y, z, a, b, c, segments = 16, rings = 12) {
  return new SphereGeometry(1, segments, rings).scale(a, b, c).translate(x, y, z);
}

function curvedStroke(points, thickness, count = 10) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), count, thickness, 6, false);
}

function feltShapes(parent, material, forms) {
  const color = new Color();
  const pieces = forms.map(([geometry, tone]) => {
    color.set(tone);
    const pointCount = geometry.attributes.position.count;
    const data = new Float32Array(pointCount * 3);
    for (let i = 0; i < pointCount; i++) color.toArray(data, i * 3);
    geometry.setAttribute('color', new Float32BufferAttribute(data, 3));
    return geometry;
  });
  const mesh = new Mesh(mergeGeometries(pieces), material);
  for (const p of pieces) p.dispose();
  parent.add(mesh);
  return mesh;
}

function tabbyTail() {
  const points = [[-.25,.083,-.10],[-.32,.059,-.02],[-.31,.058,.104],[-.19,.058,.18],
    [-.051,.055,.19],[.051,.061,.169],[.119,.074,.135]];
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  const tail = new TubeGeometry(path, 24, .025, 8, false);
  const position = tail.attributes.position;
  const offset = new Vector3(), color = new Color();
  const colors = new Float32Array(position.count * 3);
  for (let k = 0; k <= 24; k++) {
    const t = k / 24, center = path.getPointAt(t);
    const radius = 1 - t * .5;
    color.set(k >= 22 ? 0xe7dfd2 : k % 6 < 2 ? 0x514b48 : 0x8a837c);
    for (let i = k * 9; i < (k + 1) * 9; i++) {
      offset.fromBufferAttribute(position, i).sub(center).multiplyScalar(radius).add(center);
      position.setXYZ(i, offset.x, offset.y, offset.z);
      color.toArray(colors, i * 3);
    }
  }
  tail.setAttribute('color', new Float32BufferAttribute(colors, 3));
  tail.computeVertexNormals();
  return tail;
}

export function createCat(root, materials) {
  const body = new Group(), head = new Group(), paw = new Group();
  body.name = 'sleeping-tabby';
  head.name = 'tabby-head';
  paw.name = 'tabby-paw';
  body.position.set(.29, .031, -.96);
  body.rotation.y = -.22;
  body.add(head, paw);
  root.add(body);
  head.position.set(.155, .13, .094);
  head.rotation.z = -.14;
  const fur = 0x8a8580, cream = 0xefe8dc, stripe = 0x4b4542;
  const skin = felt({ vertexColors: true });
  const map = tabbyTexture(materials);
  const torso = softSphere(0, 0, 0, 1, 1, 1, 32, 20);
  const { position, uv } = torso.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    uv.setXY(i, x * .49 + .5, uv.getY(i));
    position.setXYZ(i, -.062 + .281 * x, .139 + .131 * y * (1 - .17 * x), -.017 + .198 * z + .05 * x * x);
  }
  torso.computeVertexNormals();
  const torsoMesh = new Mesh(torso, felt({ color: map ? 0xf3ece6 : fur, map, bumpMap: map, bumpScale: .003 }));
  torsoMesh.name = 'tabby-torso';
  body.add(torsoMesh);

  feltShapes(body, skin, [
    [softSphere(.064, .087, .09, .124, .066, .095), cream],
    [softSphere(-.176, .054, .084, .070, .044, .052), fur],
    [softSphere(-.193, .046, -.114, .066, .037, .049), fur],
    [softSphere(.22, .049, .118, .050, .033, .044), cream],
  ]);
  body.add(new Mesh(tabbyTail(), skin));
  const face = [[softSphere(0, 0, 0, .117, .101, .098), fur]];
  for (const side of [-1, 1]) {
    const x = k => k * side;
    face.push(
      [softSphere(x(.038), -.037, .081, .045, .041, .035), cream],
      [curvedStroke([[x(.018), .003, .099], [x(.039), -.005, .104], [x(.064), .002, .088]], .0046), 0x2b2420],
      [curvedStroke([[x(.01), .043, .093], [x(.027), .073, .07], [x(.042), .054, .073],
        [x(.064), .074, .048]], .005), stripe],
      [curvedStroke([[x(.091), -.009, .067], [x(.076), -.014, .077], [x(.064), -.018, .087]], .0043), stripe],
    );
    for (const angle of [-.12, .09, .22]) face.push([curvedStroke([
      [x(.038), -.03, .114], [x(.089), -.03 + .035 * angle, .123],
      [x(.126), -.03 + angle * .106, .12],
    ], .0019), 0xe0d7cd]);
  }
  face.push([softSphere(0, -.018, .113, .016, .010, .008), 0x987270],
    [curvedStroke([[-.026,-.055,.109],[0,-.043,.113],[.024,-.054,.11]], .003), stripe]);
  feltShapes(head, skin, face);

  const ears = [-1, 1].map(side => {
    const ear = new Group();
    ear.position.set(side * .079, .078, -.012);
    ear.rotation.z = -side * .39;
    const outer = new ConeGeometry(.043, .074, 12, 3).scale(1, 1, .75).translate(0, .031, 0);
    const pos = outer.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > .064) pos.setY(i, pos.getY(i) - .011);
    }
    outer.computeVertexNormals();
    const inner = new ConeGeometry(.029, .047, 12).scale(1, 1, .32).translate(0, .036, .023);
    feltShapes(ear, skin, [[outer, 0x706964], [inner, 0xc9a29a]]);
    head.add(ear);
    return ear;
  });
  feltShapes(paw, skin, [[softSphere(.084, 0, 0, .089, .030, .038), fur],
    [softSphere(.15, .001, .002, .040, .035, .042), cream]]);

  const shadeMap = radialTexture();
  materials?.own(shadeMap);
  const contact = plane(root, shadeMap, .29, .031, -.96, .71, .46, {
    color: 0x120b09, transparent: true, opacity: .48, depthWrite: false,
  });
  contact.name = 'tabby-contact';
  contact.rotation.x = -Math.PI / 2;
  const box = cardboardBox(root, body, materials), hat = paperCrown(head, 0, .117, 0);
  hat.name = 'tabby-crown';
  hat.rotation.z = -.12;
  let swipe = 1, wake = 1, flight = 4, shake = 1, nextTwitch, twitchCount = 0;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  function morning(active) {
    box.visible = active;
    if (!active) { hat.visible = false; flight = 4; shake = 1; }
  }
  function crown(color) {
    hat.visible = box.visible && !!color;
    if (!hat.visible) shake = 1;
    else {
      hat.children[0].material.color.set(color);
      shake = 0;
    }
  }
  function update(dt, now) {
    swipe = Math.min(1, swipe + dt / .78);
    wake = Math.min(1, wake + dt / .94);
    const reach = Math.sin(Math.PI * swipe), lift = Math.sin(Math.PI * wake);
    // 在猫躲起来时选了纸冠，等它回到纸箱才开始甩头。
    const homeTime = Math.max(0, dt - (4 - flight));
    flight = Math.min(4, flight + dt);
    shake = Math.min(1, shake + homeTime / .8);
    // 起跳、沿茶几后侧跑进沙发下、匍匐等候、折返。
    const t = Math.min(1, Math.max(0, (flight - .12) / .75), (4 - flight) / .85);
    const run = t * t * (3 - 2 * t);
    const jump = flight < .4 ? Math.sin(Math.PI * flight / .4) : 0;
    body.position.copy(box.position);
    body.position.x -= 3.22 * run;
    body.position.z += 1.16 * run * run * run;
    body.position.y += jump * .34 + (box.visible ? .044 * (1 - run) : 0);
    body.rotation.y = box.rotation.y + (flight < 2 ? -1.22 : 1.24) * Math.min(1, t * 8);
    const breathing = reduced?.matches ? 1 : 1 + Math.sin(now * .0007 * Math.PI) * .015;
    body.scale.y = breathing * (1 - .69 * run);
    body.scale.z = breathing;
    contact.position.x = body.position.x;
    contact.position.z = body.position.z;
    contact.material.opacity = .48 - .33 * jump - (box.visible ? .11 : 0);
    nextTwitch ??= now + 9700;
    if (!reduced?.matches && now >= nextTwitch) {
      const phase = (now - nextTwitch) / 380;
      if (phase < 1) ears[twitchCount % 2].rotation.x = Math.sin(phase * Math.PI) * Math.sin(phase * 12) * .27;
      else {
        ears[twitchCount++ % 2].rotation.x = 0;
        nextTwitch = now + 8000 + (twitchCount * 3779) % 7000;
      }
    }
    paw.position.set(.161 + .077 * reach, .046 + .123 * reach, .102);
    paw.rotation.z = reach * 1.08;
    head.position.y = .13 + lift * .06;
    head.rotation.x = .17 - .49 * lift;
    head.rotation.y = .38 + lift * .43 + Math.sin(shake * 4 * Math.PI) * (1 - shake) * .49;
  }
  update(0, 0);
  return { update, morning, crown, startle() { flight = 0; }, paw() { swipe = wake = 0; }, nod() { wake = 0; } };
}
