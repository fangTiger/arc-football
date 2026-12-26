// 室外场所的背景汽车：沿用原有路线，方盒子车身换成街景的车模。
import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { fetchPack } from '../../world/unpack.js';

const PAINT = [[.30, .012, .016], [.55, .54, .5], [.012, .02, .05], [.16, .17, .18], [.34, .34, .35], [.05, .075, .06]];
const MODELS = ['hatch', 'suv', 'sedan'];

export async function loadCars(base, textures) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const [{ scene }, map, mask] = await Promise.all([fetchPack(base + 'street/cars.pack').then(data => new GLTFLoader().parseAsync(data, '')), ...['cars', 'cars-mask'].map(name => textures.loadAsync(base + 'street/' + name + '.webp'))]);
  map.colorSpace = SRGBColorSpace;
  for (const texture of [map, mask]) { texture.flipY = false; texture.anisotropy = 4; }
  return { models: scene, map, mask, dispose() { map.dispose(); mask.dispose(); scene.traverse(({ geometry }) => geometry?.dispose()); } };
}

function carMaterial({ map, mask }) {
  const material = new MeshStandardMaterial({ map, roughness: 1, metalness: 1, envMapIntensity: 1.6 });
  material.userData.real = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.uCarMask = { value: mask };
    shader.vertexShader = 'attribute vec3 aPaint; varying vec3 vPaint;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = aPaint;');
    shader.fragmentShader = 'uniform sampler2D uCarMask; varying vec3 vPaint;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 skin = texture2D(map, vMapUv).rgb, zone = texture2D(uCarMask, vMapUv).rgb;
        float paint = zone.r, pane = smoothstep(.4, .6, zone.g), lampOn = smoothstep(.4, .6, zone.b);
        float tail = smoothstep(.16, .32, skin.r - max(skin.g, skin.b) * 1.35) * (1. - lampOn), shade = dot(skin, vec3(.333));
        diffuseColor.rgb = mix(mix(skin * .55, vPaint * (.25 + .85 * shade), paint), vec3(.006, .008, .010), pane);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.62, .22, paint), .06, pane);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.12, .35, paint) * (1. - pane);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lampOn * (.08 + .75 * shade * shade) * vec3(3., 2.8, 2.4) + tail * vec3(1.6, .05, .03);');
  };
  material.customProgramCacheKey = () => 'venue-cars-1';
  return material;
}

export const isCar = ({ car, actor }) => Boolean(car) && actor.prop === 'car';

export function createCars({ group, set, scale = .92 }) {
  const cars = group.userData.people.filter(isCar), material = carMaterial(set);
  const meshes = MODELS.map(name => {
    const mesh = new InstancedMesh(set.models.getObjectByName(name).geometry.clone(), material, cars.length);
    mesh.geometry.setAttribute('aPaint', new InstancedBufferAttribute(new Float32Array(cars.length * 3), 3).setUsage(DynamicDrawUsage));
    Object.assign(mesh, { name: 'venue-car', castShadow: true, receiveShadow: true, frustumCulled: false, count: 0, raycast() {} });
    group.add(mesh);
    return mesh;
  });
  const place = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0), size = new Vector3();
  return {
    update() {
      for (const mesh of meshes) mesh.count = 0;
      cars.forEach(({ root, visible, yielding }, i) => {
        if (!visible || yielding) return;
        const mesh = meshes[i % MODELS.length], at = mesh.count++;
        mesh.setMatrixAt(at, place.compose(root.position, turn.setFromAxisAngle(up, root.rotation.y + Math.PI / 2), size.setScalar(root.scale.x * scale)));
        mesh.geometry.attributes.aPaint.setXYZ(at, ...PAINT[i % PAINT.length]);
      });
      for (const mesh of meshes) if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.aPaint.needsUpdate = true;
    },
    count: () => meshes.reduce((sum, mesh) => sum + mesh.count, 0),
    dispose() { for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); } material.dispose(); },
  };
}

// 代表链上交易的车：[车模, 宽、高、长的缩放]，外形尺寸贴近原车身，停靠位置和车灯不用改
const FLEET = { truck: ['lorry', .90, 1.22, 1.13], sports: ['sedan', .97, .82, .98], van: ['van', .78, .92, .80] };

/** 跨链桥的交易车辆：与原车身共用位置和数量，原车身隐去但仍负责点选。 */
export function createFleet({ root, set }) {
  const material = carMaterial(set), pairs = [];
  root.traverse(source => {
    const { vehicle } = source.userData;
    if (!vehicle || !source.isInstancedMesh) return;
    const [name, wide, high, long] = FLEET[vehicle.kind], capacity = source.instanceMatrix.count, { r, g, b } = new Color(vehicle.color);
    const mesh = new InstancedMesh(set.models.getObjectByName(name).geometry.clone().scale(wide, high, long), material, 0);
    mesh.instanceMatrix = source.instanceMatrix;
    mesh.geometry.setAttribute('aPaint', new InstancedBufferAttribute(new Float32Array(Array.from({ length: capacity }, () => [r, g, b]).flat()), 3));
    Object.assign(mesh, { name: 'venue-fleet-' + vehicle.kind, castShadow: true, receiveShadow: true, frustumCulled: false, raycast() {} });
    pairs.push({ source, mesh });
  });
  for (const { source, mesh } of pairs) { source.parent.add(mesh); source.visible = false; }
  return {
    update() { for (const { source, mesh } of pairs) mesh.count = source.count; },
    count: () => 0, // 不计入室内人数
    dispose() { for (const { source, mesh } of pairs) { source.visible = true; mesh.removeFromParent(); mesh.geometry.dispose(); } material.dispose(); },
  };
}
