import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { keepsExteriorDetail } from './kit.js';

const NEAR = 1100;
const FAR = 1300;
const EMISSIVE_LUMINANCE = .15;

export function updateDetailLod(near, far, distanceSq) {
  if (near.visible ? distanceSq > FAR ** 2 : distanceSq < NEAR ** 2) {
    near.visible = !near.visible;
    far.visible = !near.visible;
  }
}

// 每个子树的包围盒都算到场所局部坐标系，包含实例矩阵和子对象尺度。
function expandBounds(bounds, object, parentMatrix = new THREE.Matrix4()) {
  if (object.matrixAutoUpdate) object.updateMatrix();
  const matrix = new THREE.Matrix4().multiplyMatrices(parentMatrix, object.matrix);
  if (object.geometry) {
    const source = object.isInstancedMesh ? object : object.geometry;
    if (!source.boundingBox) source.computeBoundingBox();
    if (!source.boundingBox.isEmpty()) bounds.union(source.boundingBox.clone().applyMatrix4(matrix));
  }
  for (const child of object.children) expandBounds(bounds, child, matrix);
}

export function classify(group) {
  const near = [], keep = [];
  const bounds = new THREE.Box3(), size = new THREE.Vector3();
  for (const child of group.children) {
    let retain = keepsExteriorDetail(child);
    if (!retain && !child.userData.sign && (child.userData.dynamic || child.isInstancedMesh)) {
      bounds.makeEmpty();
      expandBounds(bounds, child);
      retain = bounds.getSize(size).lengthSq() >= 16 ** 2;
    }
    (retain ? keep : near).push(child);
  }
  return { near, keep };
}

function averageMap(texture, document) {
  if (!texture?.image || !document) return undefined;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 4;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(texture.image, 0, 0, 4, 4);
    const pixels = context.getImageData(0, 0, 4, 4).data;
    const average = new THREE.Color(0, 0, 0), sample = new THREE.Color();
    for (let i = 0; i < pixels.length; i += 4) {
      average.add(sample.setRGB(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255,
        texture.colorSpace || THREE.LinearSRGBColorSpace));
    }
    return average.multiplyScalar(1 / 16);
  } catch {
    // 图像尚未加载或无法读取像素时使用材质原色。
    return undefined;
  }
}

export function buildFar(group, nearChildren) {
  const lit = [], glowing = [];
  for (const object of nearChildren) {
    const { material, geometry } = object;
    if (object.parent !== group || !object.userData.baked || !object.visible || material.visible === false ||
        material.transparent || material.blending === THREE.AdditiveBlending || !material.depthWrite) continue;

    const emissive = material.emissive?.clone().multiplyScalar(material.emissiveIntensity ?? 1);
    const bright = emissive && .2126 * emissive.r + .7152 * emissive.g + .0722 * emissive.b > EMISSIVE_LUMINANCE;
    const unlit = material.isMeshBasicMaterial || bright;
    // 合批几何已在场所坐标系中。仅拷贝远景着色所需的数据。
    const simplified = new THREE.BufferGeometry();
    const position = geometry.getAttribute('position');
    simplified.setAttribute('position', position);
    if (!unlit) {
      const normal = geometry.getAttribute('normal');
      if (normal) simplified.setAttribute('normal', normal);
      else simplified.computeVertexNormals();
    }
    const bakedColors = material.isMeshBasicMaterial && material.vertexColors && geometry.getAttribute('color');
    if (bakedColors) simplified.setAttribute('color', bakedColors);
    else {
      const color = bright ? emissive : material.color?.clone() ?? new THREE.Color();
      const average = !unlit && averageMap(material.map, globalThis.document);
      if (average) color.multiply(average);
      const values = new Float32Array(position.count * 3);
      for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
      simplified.setAttribute('color', new THREE.BufferAttribute(values, 3));
    }
    (unlit ? glowing : lit).push(simplified);
  }
  const far = new THREE.Group();
  far.name = 'far';
  far.visible = false;
  if (lit.length) far.add(new THREE.Mesh(mergeGeometries(lit), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true })));
  if (glowing.length) far.add(new THREE.Mesh(mergeGeometries(glowing), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })));
  return far;
}

export function createVenueLod(id, group) {
  if (id === 'stadium') return undefined;
  const { near: nearChildren, keep } = classify(group);
  const bounds = new THREE.Box3();
  for (const child of group.children) {
    if (!child.userData.exteriorDetail) expandBounds(bounds, child);
  }
  const center = group.localToWorld(bounds.getCenter(new THREE.Vector3()));
  const far = buildFar(group, nearChildren);
  const near = new THREE.Group();
  near.name = 'near';
  for (const child of nearChildren) near.add(child);
  group.add(near, far);
  return {
    near, far,
    info: {
      triangles: far.children.reduce((total, mesh) => total + mesh.geometry.getAttribute('position').count / 3, 0),
      keep: keep.length,
    },
    update(camera) {
      const distanceSq = (camera.x - center.x) ** 2 + (camera.z - center.z) ** 2;
      updateDetailLod(near, far, distanceSq);
    },
  };
}
