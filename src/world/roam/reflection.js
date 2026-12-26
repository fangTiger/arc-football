import {
  Color, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Mesh, PerspectiveCamera, Plane, Quaternion, Scene, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { lightPoints } from '../atmos.js';
import { roadSurfaceHeight } from './drive.js';

const BASIC = [320, 200], DETAILED = [768, 432];
const CELL = 72;
const BUILDING_RANGE = 260;
const LIGHT_RANGE = 250;
const NORMAL = new Vector3(0, 1, 0);
const BIAS = new Matrix4().set(
  .5, 0, 0, .5,
  0, .5, 0, .5,
  0, 0, .5, .5,
  0, 0, 0, 1,
);
const key = (x, z) => x * 4096 + z;

function nearbyIndex() {
  const cells = new Map();
  return {
    add(x, z, i) {
      const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ x, z, i });
    },
    query(x, z, range, limit) {
      const candidates = [];
      const limitSq = range * range;
      for (let u = Math.floor((x - range) / CELL); u <= Math.floor((x + range) / CELL); u++) {
        for (let v = Math.floor((z - range) / CELL); v <= Math.floor((z + range) / CELL); v++) {
          for (const { x: px, z: pz, i } of cells.get(key(u, v)) ?? []) {
            const d = (x - px) ** 2 + (z - pz) ** 2;
            if (d < limitSq) candidates.push({ i, d });
          }
        }
      }
      if (candidates.length > limit) candidates.sort((a, b) => a.d - b.d);
      return candidates.slice(0, limit);
    },
  };
}

function copySlice(from, to, index, offset) {
  const size = from.itemSize, start = index * size;
  for (let i = 0; i < size; i++) to.array[offset * size + i] = from.array[start + i];
}

// 同一栋楼沿用原几何、窗灯材质和实例数据。镜面缓冲只提交车周的实例。
function nearbyInstances(source, scene) {
  const capacity = Math.min(source.count, 180);
  if (!capacity) return null;
  const geom = source.geometry.clone();
  const proxy = new InstancedMesh(geom, source.material, capacity);
  proxy.name = source.name;
  proxy.matrix.copy(source.matrixWorld);
  proxy.matrixAutoUpdate = false;
  proxy.frustumCulled = false;
  proxy.instanceMatrix.setUsage(DynamicDrawUsage);
  proxy.renderOrder = source.renderOrder;
  const buffers = [ [source.instanceMatrix, proxy.instanceMatrix] ];
  for (const [name, attr] of Object.entries(source.geometry.attributes)) {
    if (!attr.isInstancedBufferAttribute) continue;
    const subset = new InstancedBufferAttribute(new attr.array.constructor(capacity * attr.itemSize),
      attr.itemSize, attr.normalized, attr.meshPerAttribute).setUsage(DynamicDrawUsage);
    geom.setAttribute(name, subset);
    buffers.push([attr, subset]);
  }
  if (source.instanceColor) {
    proxy.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
    buffers.push([source.instanceColor, proxy.instanceColor]);
  }

  const spatial = nearbyIndex(), center = new Vector3();
  for (let i = 0; i < source.count; i++) {
    center.fromArray(source.instanceMatrix.array, i * 16 + 12).applyMatrix4(source.matrixWorld);
    spatial.add(center.x, center.z, i);
  }
  scene.add(proxy);
  return {
    update(x, z) {
      const near = spatial.query(x, z, BUILDING_RANGE, capacity);
      proxy.count = near.length;
      for (const [original, subset] of buffers) {
        near.forEach(({ i }, j) => copySlice(original, subset, i, j));
        subset.needsUpdate = true;
      }
    },
    dispose() { proxy.dispose(); geom.dispose(); },
  };
}

function localLamps(streetLights, count, scene, height) {
  const max = Math.min(count, 650), spatial = nearbyIndex();
  for (let i = 0; i < count; i++) {
    const offset = i * 7, y = streetLights[offset + 1];
    if (y >= 2 && y <= 32) spatial.add(streetLights[offset], streetLights[offset + 2], offset);
  }
  const lights = lightPoints(new Float32Array(max * 7), { minPx: .85, maxPx: 13, ext: LIGHT_RANGE });
  const { geometry, material } = lights;
  const { position, color, size } = geometry.attributes;
  lights.onBeforeRender = (renderer, mirrorScene, mirror) => {
    material.uniforms.uScale.value = mirror.projectionMatrix.elements[5] * height * .5;
  };
  scene.add(lights);
  return {
    update(x, z) {
      const near = spatial.query(x, z, LIGHT_RANGE, max);
      near.forEach(({ i }, j) => {
        position.setXYZ(j, streetLights[i], streetLights[i + 1], streetLights[i + 2]);
        color.setXYZ(j, streetLights[i + 3] * .9, streetLights[i + 4] * .9, streetLights[i + 5] * .9);
        size.setX(j, streetLights[i + 6] * .85);
      });
      geometry.setDrawRange(0, near.length);
      position.needsUpdate = color.needsUpdate = size.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

function reflectionScene(source, streetLights, lightCount, places, height, streets) {
  const scene = new Scene(), batches = [], single = [], seen = new Set();
  const distantMaterials = new Map();
  // 保持城市标准材质的光源拓扑，借用主场景已预热的着色器。
  const center = new Vector3();
  source.updateMatrixWorld(true);
  const copy = (object, x, z, range, material = object.material) => {
    if (seen.has(object) || !object.isMesh) return;
    seen.add(object);
    const proxy = new Mesh(object.geometry, material);
    proxy.matrix.copy(object.matrixWorld);
    proxy.matrixAutoUpdate = false;
    proxy.renderOrder = object.renderOrder;
    scene.add(proxy);
    single.push({ proxy, x, z, range });
  };
  const behindWindows = material => {
    if (!distantMaterials.has(material)) {
      const copy = material.clone();
      copy.onBeforeCompile = material.onBeforeCompile;
      copy.customProgramCacheKey = material.customProgramCacheKey;
      // 远档保留建筑体量，重合像素由原近档立面和屏幕盖住。
      copy.polygonOffset = true;
      copy.polygonOffsetFactor = 1;
      copy.polygonOffsetUnits = 1;
      distantMaterials.set(material, copy);
    }
    return distantMaterials.get(material);
  };
  for (const { group } of Object.values(places)) {
    if (!group) continue;
    center.setFromMatrixPosition(group.matrixWorld);
    const { x, z } = center;
    // 总览尚在远档时也收录原立面亮窗和 LED 材质。远档的顶点色缺少这两类细节。
    const near = group.getObjectByName('near')?.children ?? [];
    const facades = near.filter(mesh => mesh.isMesh && mesh.material?.userData?.cityFacade).slice(0, 4);
    const screens = near.filter(mesh => mesh.isMesh && mesh.material?.emissiveMap && mesh.material.emissiveIntensity > .25).slice(0, 3);
    const lit = [...facades, ...screens];
    for (const mesh of lit) copy(mesh, x, z, 165);
    for (const mesh of group.getObjectByName('far')?.children ?? []) {
      copy(mesh, x, z, BUILDING_RANGE + 45, lit.length ? behindWindows(mesh.material) : mesh.material);
    }
    group.traverse(object => {
      if (object.userData.sign && !object.isInstancedMesh && !object.isSprite) copy(object, x, z, BUILDING_RANGE + 72);
    });
  }
  source.traverseVisible(object => {
    if (object.isLight) {
      const light = object.clone(false);
      object.matrixWorld.decompose(light.position, light.quaternion, light.scale);
      scene.add(light);
    }
    const facade = object.material?.userData?.cityFacade;
    if (object.isInstancedMesh && (facade || object.name === 'market-signs')) {
      const batch = nearbyInstances(object, scene);
      if (batch) batches.push(batch);
    } else if (object.isMesh && (facade || object.name === 'ledScreens')) {
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
      center.copy(object.geometry.boundingSphere.center).applyMatrix4(object.matrixWorld);
      copy(object, center.x, center.z, BUILDING_RANGE + object.geometry.boundingSphere.radius);
    }
  });
  if (lightCount) batches.push(localLamps(streetLights, lightCount, scene, height));
  // 街景与主场景共用同一组网格，只挂进镜面的绘制列表，不改变原来的父级。
  if (streets) scene.children.push(streets.group);
  return {
    scene,
    update(x, z) {
      for (const batch of batches) batch.update(x, z);
      for (const { proxy, x: px, z: pz, range } of single) {
        proxy.visible = (px - x) ** 2 + (pz - z) ** 2 < range ** 2;
      }
    },
    dispose() {
      for (const batch of batches) batch.dispose();
      for (const material of distantMaterials.values()) material.dispose();
      if (streets) scene.children.splice(scene.children.indexOf(streets.group), 1);
      scene.clear();
    },
  };
}

function mirrorProjection(camera, mirror, height, matrix) {
  const orientation = camera.getWorldQuaternion(new Quaternion());
  const position = camera.getWorldPosition(new Vector3());
  const heading = new Vector3(0, 0, -1).applyQuaternion(orientation).reflect(NORMAL);
  mirror.position.copy(position);
  mirror.position.y = 2 * height - position.y;
  mirror.up.set(0, 1, 0).applyQuaternion(orientation).reflect(NORMAL);
  mirror.lookAt(heading.add(mirror.position));
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);

  // 透视 UV 使用原始近裁面，镜像绘制则以路面为斜裁面。
  matrix.copy(BIAS).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  const plane = new Plane().set(NORMAL, -height).applyMatrix4(mirror.matrixWorldInverse);
  const clip = new Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = mirror.projectionMatrix.elements;
  const corner = new Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  if (Math.abs(clip.dot(corner)) < 1e-5) return false;
  clip.multiplyScalar(2 / clip.dot(corner));
  p[2] = clip.x;
  p[6] = clip.y;
  p[10] = clip.z + .997;
  p[14] = clip.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  return true;
}

export function createRoamReflection({ scene, camera, engine, streetLights = [], lightCount = 0, places = {}, streets }) {
  const [WIDTH, HEIGHT] = streets ? DETAILED : BASIC;
  const mirror = new PerspectiveCamera();
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType });
  target.texture.name = 'roam-road-planar-hdr';
  const uniforms = {
    uRoamMirror: { value: target.texture }, uRoamMirrorMatrix: { value: new Matrix4() },
    uRoamMirrorHeight: { value: .59 }, uRoamMirrorReady: { value: 0 }, uRoamMirrorMood: { value: 1 },
    uRoamMirrorTexel: { value: { x: 1 / WIDTH, y: 1 / HEIGHT } },
  };
  const local = reflectionScene(scene, streetLights, lightCount, places, HEIGHT, streets);
  const previous = camera.userData.renderView, oldClearColor = new Color();
  const stats = { width: WIDTH, height: HEIGHT, bytes: WIDTH * HEIGHT * 12,
    calls: 0, triangles: 0, updates: 0, lastFrame: 0 };
  const lastCamera = new Vector3(Infinity, Infinity, Infinity), lastRotation = new Quaternion();
  let point, height, frame = 0, priorX = Infinity, priorZ = Infinity;
  let active = false, mirrorFov = 0;

  function capture(renderer) {
    frame++;
    if (!active || !point || camera.position.y < height + .5 || camera.position.y > height + 42) {
      uniforms.uRoamMirrorReady.value = 0;
      return;
    }
    const [x, z] = point;
    const traveled = lastCamera.distanceToSquared(camera.position);
    const rotated = 1 - Math.abs(lastRotation.dot(camera.quaternion));
    const age = frame - stats.lastFrame;
    const ready = uniforms.uRoamMirrorReady.value;
    if (ready && age < 3 && traveled < 35 ** 2) return;
    if (ready && age < 8 && traveled < 2.4 ** 2 && rotated < .0007 && Math.abs(camera.fov - mirrorFov) < 1.5) return;
    if (!mirrorProjection(camera, mirror, height, uniforms.uRoamMirrorMatrix.value)) return;
    if ((x - priorX) ** 2 + (z - priorZ) ** 2 > 17 ** 2) {
      local.update(x, z);
      priorX = x;
      priorZ = z;
    }
    mirror.far = camera.far;
    local.scene.environment = scene.environment;
    local.scene.environmentIntensity = scene.environmentIntensity;
    local.scene.fog = scene.fog;
    const currentTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace?.();
    const mip = renderer.getActiveMipmapLevel?.();
    const { autoClear, xr, shadowMap, info } = renderer;
    const xrEnabled = xr.enabled, shadowAuto = shadowMap.autoUpdate;
    renderer.getClearColor(oldClearColor);
    const previousAlpha = renderer.getClearAlpha();
    const { calls, triangles } = info.render;
    try {
      xr.enabled = false;
      shadowMap.autoUpdate = false;
      renderer.autoClear = true;
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.state?.buffers.depth.setMask(true);
      streets?.mirrorNear(point);
      renderer.render(local.scene, mirror);
      uniforms.uRoamMirrorHeight.value = height;
      uniforms.uRoamMirrorReady.value = 1;
      lastCamera.copy(camera.position);
      lastRotation.copy(camera.quaternion);
      mirrorFov = camera.fov;
      Object.assign(stats, { calls: info.render.calls - calls, triangles: info.render.triangles - triangles,
        updates: stats.updates + 1, lastFrame: frame });
    } finally {
      streets?.mirrorNear(null);
      renderer.autoClear = autoClear;
      xr.enabled = xrEnabled;
      shadowMap.autoUpdate = shadowAuto;
      renderer.setClearColor(oldClearColor, previousAlpha);
      renderer.setRenderTarget(currentTarget, face, mip);
    }
  }
  function render(renderer, renderedScene, viewCamera, read, next) {
    if (renderedScene === scene && viewCamera === camera) capture(renderer);
    if (previous) previous(renderer, renderedScene, viewCamera, read, next);
    else next();
  }
  camera.userData.renderView = render;
  return {
    uniforms,
    weather(wetness) { uniforms.uRoamMirrorMood.value = 1 + wetness * .56; },
    update(drive, enabled = true) {
      point = drive.point;
      active = enabled && !drive.road?.y;
      height = roadSurfaceHeight(drive);
    },
    stats: () => ({ ...stats, frame }),
    dispose() {
      if (camera.userData.renderView === render) {
        if (previous) camera.userData.renderView = previous;
        else delete camera.userData.renderView;
      }
      uniforms.uRoamMirrorReady.value = 0;
      target.dispose();
      local.dispose();
    },
  };
}
