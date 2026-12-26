// 动态光影：座驾大灯照亮街道并投出真实影子；路灯下的人和车在地面投出轮廓影子。
import {
  AdditiveBlending, Color, CylinderGeometry, DepthTexture, DoubleSide, InstancedMesh, LinearFilter, Matrix4, Mesh, PerspectiveCamera,
  Scene, ShaderMaterial, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { SKIN_GLSL } from './people.js';

// three.js 的常量值。全站只有这里用到，直接写值可避免首屏共用包为它们增加导出
const RED_FORMAT = 1028, LESS_EQUAL = 515, NO_BLENDING = 0, CUSTOM_BLENDING = 5, MAX_EQUATION = 104, ONE_FACTOR = 201;
const REACH = 62;                 // 大灯照射距离（米）
const BEAM_SIZE = [1024, 384];    // 大灯阴影图
const FLOOR_SIZE = 1024, FLOOR_SPAN = 64; // 地面影子图的分辨率与覆盖边长（米）
const LAMP_HEIGHT = 8.9, LAMP_REACH = 26;

/** 大灯和路灯影子用到的参数，与街面光照放在同一组里。 */
export const beamUniforms = () => ({
  uBeamMatrix: { value: new Matrix4() }, uBeamCast: { value: new Matrix4() }, uBeamAt: { value: new Vector4() }, uBeamDepth: { value: null },
  uFloorMap: { value: null }, uFloorRect: { value: new Vector4(0, 0, 1 / FLOOR_SPAN, 0) },
});

/** 地面影子图：每个投影物按最近两盏路灯各画一次，取较深的一份。 */
const lampProject = `
  uniform float uWhich; uniform vec4 uFloorAt; varying float vDark;
  vec4 castFrom(vec3 p, vec4 lamps) {
    vec2 lamp = uWhich < .5 ? lamps.xy : lamps.zw;
    float rise = clamp(p.y - .71, 0., 5.), far = distance(p.xz, lamp);
    vec2 floorAt = lamp + (p.xz - lamp) * ${LAMP_HEIGHT} / (${LAMP_HEIGHT} - rise);
    // 越靠近灯影子越实；头顶位置离地高，边缘更淡
    float near = 1. - smoothstep(${(LAMP_REACH * .3).toFixed(1)}, ${LAMP_REACH.toFixed(1)}, far);
    vDark = near * near * (uWhich < .5 ? 1. : .8) * (1. - .16 * rise);
    return vec4((floorAt - uFloorAt.xy) * uFloorAt.z * 2. - 1., 0., 1.);
  }`;

function casterMaterial(kind, which, pose) {
  const person = kind === 'person', floor = which >= 0;
  return new ShaderMaterial({
    side: DoubleSide, colorWrite: floor, depthTest: !floor, depthWrite: !floor,
    // 掠射的墙面容易把影子投到自己身上，写深度时稍稍后移
    polygonOffset: !floor, polygonOffsetFactor: 2.5, polygonOffsetUnits: 6,
    blending: floor ? CUSTOM_BLENDING : NO_BLENDING, blendEquation: MAX_EQUATION, blendSrc: ONE_FACTOR, blendDst: ONE_FACTOR,
    uniforms: { uPose: { value: pose ?? null }, uWhich: { value: which }, uFloorAt: { value: null } },
    vertexShader: `${person ? SKIN_GLSL : ''} ${floor ? 'attribute vec4 aLamps;' + lampProject : ''}
      void main() {
        vec3 spot = ${person ? '(skinAt(aPose.x) * vec4(position * SPAN, 1.)).xyz' : 'position'};
        vec4 at = modelMatrix * instanceMatrix * vec4(spot, 1.);
        gl_Position = ${floor ? 'castFrom(at.xyz, aLamps)' : 'projectionMatrix * viewMatrix * at'};
      }`,
    fragmentShader: floor ? 'varying float vDark; void main() { gl_FragColor = vec4(vDark); }' : 'void main() { gl_FragColor = vec4(1.); }',
  });
}

/**
 * @param {object} options
 * @param {{mesh: InstancedMesh, pose: object}[]} options.people 行人网格
 * @param {InstancedMesh[]} options.cars 车辆网格
 */
export function createBeams({ scene, renderer, uniforms, people, cars }) {
  const beam = new PerspectiveCamera(58, 1, .25, REACH), flat = new PerspectiveCamera(), beamScene = new Scene(), floorScene = new Scene();
  beam.projectionMatrix.makePerspective(-.25, .25, .062, -.075, .25, REACH);
  beam.projectionMatrixInverse.copy(beam.projectionMatrix).invert();
  const depth = new DepthTexture(...BEAM_SIZE, UnsignedIntType);
  depth.compareFunction = LESS_EQUAL;
  depth.minFilter = depth.magFilter = LinearFilter;
  const beamTarget = new WebGLRenderTarget(...BEAM_SIZE, { depthTexture: depth });
  const floorTarget = new WebGLRenderTarget(FLOOR_SIZE, FLOOR_SIZE, { format: RED_FORMAT, depthBuffer: false });
  const materials = [], followers = [];
  const share = (source, material, into) => {
    const mesh = new InstancedMesh(source.geometry, material, 0);
    mesh.instanceMatrix = source.instanceMatrix;
    mesh.matrixAutoUpdate = mesh.frustumCulled = false;
    mesh.matrix.copy(source.matrixWorld);
    into.add(mesh);
    return mesh;
  };
  const make = (...args) => { const material = casterMaterial(...args); material.uniforms.uFloorAt.value = uniforms.uFloorRect.value; materials.push(material); return material; };
  const follow = (source, material, into) => followers.push({ source, mesh: share(source, material, into) });
  const solid = make('box', -1), carFloor = [0, 1].map(i => make('box', i)), poses = new Map();
  for (const { mesh, pose } of people) {
    if (!poses.has(pose)) poses.set(pose, [-1, 0, 1].map(which => make('person', which, pose)));
    const [front, ...lamps] = poses.get(pose);
    follow(mesh, front, beamScene);
    for (const material of lamps) follow(mesh, material, floorScene);
  }
  for (const mesh of cars) {
    follow(mesh, solid, beamScene);
    for (const material of carFloor) follow(mesh, material, floorScene);
  }
  const walls = new Map();
  /** 登记一批会挡住车灯的墙面或街道设施，随分块生成和回收。 */
  function block(source) {
    const mesh = share(source, solid, beamScene);
    mesh.count = source.count;
    mesh.boundingSphere = source.boundingSphere;
    mesh.frustumCulled = true;
    walls.set(source, mesh);
  }

  // 夜雾里的光柱：两只细长的锥面，贴近镜头和侧看边缘时淡出
  const shaft = new Mesh(new CylinderGeometry(.1, 2.1, 15, 20, 1, true).translate(0, -7.5, 0).rotateX(-Math.PI / 2 - .04), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uOn: { value: 0 } },
    vertexShader: `varying float vDown, vFace, vFar;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        vDown = uv.y; vFace = abs(dot(normalize(normalMatrix * normal), normalize(-eye.xyz))); vFar = -eye.z;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `uniform float uOn; varying float vDown, vFace, vFar;
      void main() { gl_FragColor = vec4(vec3(1., .93, .8) * uOn * .045 * pow(clamp(vDown, 0., 1.), 2.6) * pow(clamp(vFace, 0., 1.), 1.7) * smoothstep(1., 6., vFar), 1.); }`,
  }));
  const shafts = [-.68, .68].map(side => {
    const mesh = side < 0 ? shaft : shaft.clone();
    mesh.position.set(side, .70, 2.2);
    mesh.name = 'street-beam';
    mesh.renderOrder = 5;
    return mesh;
  });
  const nose = new Vector3(), ahead = new Vector3(), clear = new Color();
  let car, turnOf = 0;
  /**
   * 每帧在主画面之前更新。灯光位置每帧都动，两张影子图隔帧轮流重画。
   * @param {boolean} busy 本帧刚重画过路面倒影，影子沿用上一次的，避免一帧里堆太多绘制
   */
  function render(view, dark, busy) {
    if (!car && (car = scene.getObjectByName('roam-car'))) car.add(...shafts);
    shaft.material.uniforms.uOn.value = dark;
    const low = car && view.position.y < 60;
    uniforms.uBeamAt.value.w = low ? dark : 0;
    uniforms.uFloorRect.value.w = view.position.y < 45 ? dark : 0;
    if (!low || dark < .01) return;
    const castBeam = turnOf === 0 || (!busy && turnOf % 2 === 0), castFloor = uniforms.uFloorRect.value.w > 0 && (turnOf < 2 || (!busy && turnOf % 2 === 1));
    if (!busy || turnOf < 2) turnOf++;
    for (const { source, mesh } of followers) { mesh.count = source.count; mesh.visible = source.count > 0; }
    car.updateMatrixWorld();
    nose.set(0, .72, 2.35).applyMatrix4(car.matrixWorld);
    ahead.set(0, .30, 12).applyMatrix4(car.matrixWorld);
    beam.position.copy(nose);
    beam.lookAt(ahead);
    beam.updateMatrixWorld();
    uniforms.uBeamAt.value.set(nose.x, nose.y, nose.z, dark);
    uniforms.uBeamMatrix.value.multiplyMatrices(beam.projectionMatrix, beam.matrixWorldInverse);
    if (!castBeam && !castFloor) return;
    if (castBeam) uniforms.uBeamCast.value.copy(uniforms.uBeamMatrix.value);
    // 地面影子图跟着镜头走，按像素取整避免闪动
    const e = view.matrixWorld.elements, step = FLOOR_SPAN / FLOOR_SIZE, turn = Math.hypot(e[8], e[10]) || 1, half = FLOOR_SPAN / 2;
    const snap = value => Math.round(value / step) * step;
    if (castFloor) uniforms.uFloorRect.value.set(snap(view.position.x - e[8] / turn * half * .82 - half), snap(view.position.z - e[10] / turn * half * .82 - half), 1 / FLOOR_SPAN, uniforms.uFloorRect.value.w);

    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), { autoClear, shadowMap } = renderer, alpha = renderer.getClearAlpha(), autoShadow = shadowMap.autoUpdate;
    renderer.getClearColor(clear);
    try {
      renderer.autoClear = true;
      shadowMap.autoUpdate = false;
      renderer.setClearColor(0, 0);
      if (castBeam) {
        renderer.setRenderTarget(beamTarget);
        renderer.render(beamScene, beam);
      }
      if (castFloor) {
        renderer.setRenderTarget(floorTarget);
        renderer.render(floorScene, flat);
      }
    } finally {
      renderer.setRenderTarget(target, face, mip);
      renderer.setClearColor(clear, alpha);
      renderer.autoClear = autoClear;
      shadowMap.autoUpdate = autoShadow;
    }
  }
  // 环境图和预编译早于第一帧，影子图要先在显卡上建好
  for (const target of [beamTarget, floorTarget]) renderer.initRenderTarget(target);
  uniforms.uBeamDepth.value = depth;
  uniforms.uFloorMap.value = floorTarget.texture;
  return {
    render, block,
    unblock(source) { walls.get(source)?.removeFromParent(); walls.delete(source); },
    dispose() {
      for (const mesh of shafts) mesh.removeFromParent();
      shaft.geometry.dispose();
      shaft.material.dispose();
      for (const material of materials) material.dispose();
      depth.dispose();
      beamTarget.dispose();
      floorTarget.dispose();
    },
  };
}

const LAMP_CELL = 48, lampGrids = new WeakMap(), lampKey = (i, k) => i * 1e4 + k;
/** 路灯按 48 米方格归组，灯头位置只算一次。 */
function lampGrid(lamps) {
  let cells = lampGrids.get(lamps);
  if (cells) return cells;
  lampGrids.set(lamps, cells = new Map());
  for (const { x, z, yaw } of lamps) {
    const lx = x + Math.sin(yaw) * 2.65, lz = z + Math.cos(yaw) * 2.65, key = lampKey(Math.floor(lx / LAMP_CELL), Math.floor(lz / LAMP_CELL));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(lx, lz);
  }
  return cells;
}

/** 每个移动物体最近的两盏路灯。返回 [x1, z1, x2, z2]，48 米内没有灯时给远处坐标。 */
export function nearestLamps(lamps, x, z) {
  let first = Infinity, second = Infinity;
  const found = [1e4, 1e4, 1e4, 1e4], cells = lampGrid(lamps), i = Math.floor(x / LAMP_CELL), k = Math.floor(z / LAMP_CELL);
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let list = cells.get(lampKey(i + a, k + b)) ?? [], n = 0; n < list.length; n += 2) {
    const lx = list[n], lz = list[n + 1], far = (lx - x) ** 2 + (lz - z) ** 2;
    if (far < first) { second = first; found[2] = found[0]; found[3] = found[1]; first = far; found[0] = lx; found[1] = lz; }
    else if (far < second) { second = far; found[2] = lx; found[3] = lz; }
  }
  return found;
}
